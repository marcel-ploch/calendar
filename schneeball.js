/* =========================================================
   Türchen 18 – Schneeballschlacht
   Zwei Schneeburgen, dazwischen ein Hügel mit Eis, Bäumen und Schneemann.
   Abwechselnd wird mit der Schleuder geworfen (Schwerkraft, Wind, Luftwiderstand).
   Alles besteht aus Pixeln und lässt sich wegschießen; Eis ist zäh.
   Geschenke in der Luft verwandeln den Ball: Steinkugel, Dynamit oder zehn Schneebälle.

   Modi: gegen den Computer-Elf, zu zweit an einem Handy, online per Link.
   Online: Firebase Realtime Database (REST + Live-Stream), Pfad /schneeball/<RAUM>.
   Beide Geräte rechnen denselben Wurf nach (nur + − × ÷ √, keine Winkelfunktionen →
   auf allen Geräten bitgleich). Nach jedem Wurf vergleichen beide eine Prüfsumme der
   Landschaft; weicht sie ab, schickt der Werfer seine Landschaft.
   ========================================================= */
(function () {
    'use strict';

    const DB = 'https://calendar-d5aac-default-rtdb.europe-west1.firebasedatabase.app';
    const PARAMS = new URLSearchParams(location.search);
    const DEBUG = PARAMS.get('debug') === 'true';

    /* ---------- Welt ---------- */
    const W = 1600, H = 900;          // Weltgröße in Pixeln
    const CELL = 2;                   // Auflösung der Zerstörungs-Karte
    const MW = W / CELL, MH = H / CELL;
    const AIR = 0, SNOW = 1, ICE = 2, CASTLE_A = 3, CASTLE_B = 4, DECO = 5;
    const G = 600;                    // Schwerkraft px/s²
    const VMAX = 980;                 // stärkster Wurf px/s
    const DT = 1 / 120;               // Rechenschritt
    const DRAG = 0.9994;              // Luftwiderstand pro Schritt
    const KO = 0.4;                   // Burg fällt, wenn weniger als 40 % übrig sind
    const SIDES = [{ x: 250, flag: '#dc2626', mat: CASTLE_A }, { x: 1350, flag: '#2563eb', mat: CASTLE_B }];
    // zehn Schneebälle: feste Streuung (keine Winkelfunktionen → überall gleich)
    const SPREAD = [[-120, -40], [-90, 20], [-60, -60], [-30, 10], [-10, -30], [10, 30], [30, -10], [60, 50], [90, -20], [120, 40]];
    const KINDS = {
        snow: { r: 7, hole: 24, ice: 7, wind: 1 },
        stone: { r: 10, hole: 36, ice: 22, wind: 0.35 },
        dyn: { r: 8, hole: 72, ice: 50, wind: 0.6 },
        mini: { r: 5, hole: 17, ice: 5, wind: 1 }
    };
    const ITEMS = { stone: '🪨', dyn: '🧨', ten: '❄️' };
    const ITEM_IMG = { stone: 'item-stein', dyn: 'item-dynamit', ten: 'item-zehn' };
    const WURF_FUSS = [63.3, 76.0, 53.1];   // Fußmitte je Pose (Pixel im 200-px-Bild)

    /* ---------- Zustand ---------- */
    let mat = new Uint8Array(MW * MH);
    let castle0 = [1, 1];             // Burg-Zellen zu Beginn
    let rng = null, seed = 1;
    let mode = 'bot';                 // bot | local | online
    let botLevel = 1;
    let turn = 0;                     // Wurf-Nummer
    let active = 0;                   // wer ist dran (0 = links/rot, 1 = rechts/blau)
    let startSide = 0;
    let round = 0;
    let wind = 0;                     // -10 … 10
    let items = [];
    let shots = [];                   // fliegende Bälle
    let phase = 'menu';               // menu | aim | fly | wait | over
    let elves = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
    let mySide = 0;                   // online: welche Seite ist meine
    let names = ['Du', 'Elf'];
    let winner = -1;

    const stage = document.getElementById('stage');
    const sctx = stage.getContext('2d');
    const wrap = document.getElementById('stageWrap');
    let scale = 1, camX = 0, camTarget = 0, camY = 0, camYTarget = 0, dpr = 1;

    // Bilder
    const IMG = {};
    ['snowman', 'xtree-a', 'tree', 'rocks-a', 'snowpile-big', 'burg-rot', 'burg-blau', 'eiswand', 'panorama',
        'item-stein', 'item-dynamit', 'item-zehn',
        'wurf-rot-1', 'wurf-rot-2', 'wurf-rot-3', 'wurf-blau-1', 'wurf-blau-2', 'wurf-blau-3'].forEach(function (n) {
        const im = new Image(); im.src = 'assets/sprites/' + n + '.webp'; IMG[n] = im;
    });
    function ready(im) { return im.complete && im.naturalWidth > 0; }
    function allLoaded() {
        return Promise.all(Object.keys(IMG).map(function (k) {
            return ready(IMG[k]) ? null : new Promise(function (res) { IMG[k].onload = res; IMG[k].onerror = res; });
        }));
    }

    // Ebenen: unberührte Landschaft (für Wiederherstellung) und aktuelle Landschaft
    const pristine = document.createElement('canvas'); pristine.width = W; pristine.height = H;
    const layer = document.createElement('canvas'); layer.width = W; layer.height = H;
    const pctx = pristine.getContext('2d'), lctx = layer.getContext('2d');
    // dahinter: abgedunkelter Schneeboden, damit Krater wie Mulden aussehen
    const behind = document.createElement('canvas'); behind.width = W; behind.height = H;

    /* ---------- Zufall (mit Startwert, auf allen Geräten gleich) ---------- */
    function mulberry(a) {
        return function () {
            a |= 0; a = a + 0x6D2B79F5 | 0;
            let t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    /* ---------- Landschaft bauen ---------- */
    function stamp(c, ox, oy, val, overwrite) {
        // Zeichnung c (Canvas) an (ox, oy) in Landschaft und Karte übernehmen
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const cx0 = Math.max(0, Math.floor(ox / CELL)), cy0 = Math.max(0, Math.floor(oy / CELL));
        const cx1 = Math.min(MW, Math.ceil((ox + c.width) / CELL)), cy1 = Math.min(MH, Math.ceil((oy + c.height) / CELL));
        for (let cy = cy0; cy < cy1; cy++) {
            for (let cx = cx0; cx < cx1; cx++) {
                const px = Math.floor(cx * CELL + CELL / 2 - ox), py = Math.floor(cy * CELL + CELL / 2 - oy);
                if (px < 0 || py < 0 || px >= c.width || py >= c.height) continue;
                if (d[(py * c.width + px) * 4 + 3] > 110) {
                    const k = cy * MW + cx;
                    if (overwrite || mat[k] === AIR) mat[k] = val;
                }
            }
        }
        pctx.drawImage(c, ox, oy);
    }

    function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }

    // Burg-Bild: 520 × 429, in der Welt halb so groß. Fahne auf dem äußeren Turm,
    // der innere Turm (zur Mitte) trägt den Elf. Blau ist gespiegelt.
    const CASTLE_W = 260, CASTLE_H = 215, TOWER_DX = 94;
    function drawCastle(side) {
        const c = canvas(CASTLE_W, CASTLE_H), g = c.getContext('2d');
        if (side === 1) { g.translate(CASTLE_W, 0); g.scale(-1, 1); }
        g.drawImage(IMG[side === 0 ? 'burg-rot' : 'burg-blau'], 0, 0, CASTLE_W, CASTLE_H);
        return c;
    }

    function drawIceWall(w, h) {
        const c = canvas(w, h); c.getContext('2d').drawImage(IMG.eiswand, 0, 0, c.width, c.height); return c;
    }

    function spriteCanvas(im, w) {
        const h = w * im.naturalHeight / im.naturalWidth;
        const c = canvas(w, h); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c;
    }

    function groundY(x, peak, r0) {
        // Plateaus für die Burgen, Hügel in der Mitte
        const base = 700 + 18 * Math.sin(x / 90 + r0 * 6) + 10 * Math.sin(x / 37 + r0 * 3);
        const plateau = function (cx) { const d = Math.abs(x - cx); return d < 170 ? 1 : d < 260 ? 1 - (d - 170) / 90 : 0; };
        let y = base;
        const p = Math.max(plateau(SIDES[0].x), plateau(SIDES[1].x));
        y = y * (1 - p) + 680 * p;
        const hx = (x - 800) / 260;
        const hill = Math.exp(-hx * hx * 1.6) * (700 - peak);
        return y - hill;
    }

    const world = {};
    function buildWorld(s) {
        seed = s; rng = mulberry(s);
        mat = new Uint8Array(MW * MH);
        pctx.clearRect(0, 0, W, H);
        const r0 = rng(), peak = 400 + rng() * 70;
        world.r0 = r0; world.peak = peak;
        // Boden
        const gc = canvas(W, H), g = gc.getContext('2d');
        g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 4) g.lineTo(x, groundY(x, peak, r0));
        g.lineTo(W, H); g.closePath();
        const grad = g.createLinearGradient(0, 380, 0, H);
        grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.45, '#e6eef9'); grad.addColorStop(1, '#b9cbe4');
        g.fillStyle = grad; g.fill();
        g.save(); g.clip();
        // Schneeschichten
        g.strokeStyle = 'rgba(150,175,210,0.35)'; g.lineWidth = 2;
        for (let k = 1; k < 9; k++) {
            g.beginPath();
            for (let x = 0; x <= W; x += 8) { const y = groundY(x, peak, r0) + k * 26 + 6 * Math.sin(x / 50 + k); x ? g.lineTo(x, y) : g.moveTo(x, y); }
            g.stroke();
        }
        g.restore();
        stamp(gc, 0, 0, SNOW, true);
        const bctx = behind.getContext('2d');
        bctx.globalCompositeOperation = 'source-over'; bctx.clearRect(0, 0, W, H); bctx.drawImage(gc, 0, 0);
        bctx.globalCompositeOperation = 'source-atop'; bctx.fillStyle = 'rgba(40,62,105,0.5)'; bctx.fillRect(0, 0, W, H);
        // Felsen im Hügel (zäh)
        const hillTop = groundY(800, peak, r0);
        const rocks = spriteCanvas(IMG['rocks-a'], 150);
        stamp(rocks, 800 - 75 + (rng() - 0.5) * 80, hillTop + 110, ICE, true);
        // Eiswand auf dem Hügel
        const iw = 56 + Math.round(rng() * 2) * 28, ih = 110 + Math.round(rng() * 2) * 22;
        const ice = drawIceWall(iw, ih);
        stamp(ice, 800 - iw / 2, hillTop - ih + 14, ICE, true);
        world.iw = iw; world.iceTop = hillTop - ih + 14;
        // Bäume und Schneemann
        const t1 = spriteCanvas(IMG['xtree-a'], 92), t2 = spriteCanvas(IMG['tree'], 70), sm = spriteCanvas(IMG['snowman'], 70);
        const tx1 = 800 - 150 - rng() * 40, tx2 = 800 + 120 + rng() * 40;
        stamp(t1, tx1 - 46, groundY(tx1, peak, r0) - t1.height + 10, DECO, false);
        stamp(t2, tx2 - 35, groundY(tx2, peak, r0) - t2.height + 8, DECO, false);
        const smx = rng() < 0.5 ? 560 : 1040;
        stamp(sm, smx - 35, groundY(smx, peak, r0) - sm.height + 8, DECO, false);
        // Schneehaufen vor den Burgen
        const pile = spriteCanvas(IMG['snowpile-big'], 110);
        stamp(pile, 470 - 55, groundY(470, peak, r0) - pile.height + 18, SNOW, false);
        stamp(pile, 1130 - 55, groundY(1130, peak, r0) - pile.height + 18, SNOW, false);
        // Burgen
        castle0 = [0, 0];
        const castles = [];
        for (let s2 = 0; s2 < 2; s2++) {
            const c = drawCastle(s2), cx = SIDES[s2].x;
            stamp(c, cx - CASTLE_W / 2, 680 - CASTLE_H + 6, SIDES[s2].mat, true);
            castles.push(s2);
            elves[s2] = { x: cx + (s2 === 0 ? TOWER_DX : -TOWER_DX), y: 680 - CASTLE_H, vy: 0 };  // fällt auf den Turm zur Mitte
        }
        dropLoose(false);
        castle0 = [countCastle(0), countCastle(1)];
        lctx.clearRect(0, 0, W, H); lctx.drawImage(pristine, 0, 0);
        refresh(0, 0, W, H);
        settleElves();
        items = []; shots = [];
        for (let i = 0; i < 3; i++) spawnItem();
    }

    function countCastle(side) {
        const v = SIDES[side].mat; let n = 0;
        for (let i = 0; i < mat.length; i++) if (mat[i] === v) n++;
        return n;
    }
    function health(side) {
        const f = countCastle(side) / castle0[side];
        return Math.max(0, Math.min(1, (f - KO) / (1 - KO)));
    }

    function spawnItem() {
        const kinds = ['stone', 'dyn', 'ten'];
        for (let tries = 0; tries < 20; tries++) {
            const x = 560 + rng() * 480, y = 120 + rng() * 230;
            const k = kinds[Math.floor(rng() * 3)];
            // frei = über Hügel und Eiswand (aus der Form berechnet, nicht aus Pixeln → überall gleich)
            const free = y + 45 < groundY(x, world.peak, world.r0) && !(Math.abs(x - 800) < world.iw / 2 + 45 && y + 45 > world.iceTop);
            if (free && items.every(function (it) { const dx = it.x - x, dy = it.y - y; return dx * dx + dy * dy > 120 * 120; })) {
                items.push({ x: Math.round(x), y: Math.round(y), kind: k, id: turn * 10 + items.length });
                return;
            }
        }
    }

    function newWind() { wind = Math.round((rng() * 2 - 1) * 10); }

    /* ---------- Karte ---------- */
    function solidAt(x, y) {
        const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
        if (cx < 0 || cx >= MW || cy < 0) return false;
        if (cy >= MH) return true;
        return mat[cy * MW + cx] !== AIR;
    }

    const seenBuf = new Uint8Array(MW * MH), stackBuf = new Int32Array(MW * MH);
    function dropLoose(fx) {
        // alles, was keine Verbindung zum Boden (unterste Zeile) hat, bricht ab
        seenBuf.fill(0);
        let sp = 0;
        const base = (MH - 1) * MW;
        for (let x = 0; x < MW; x++) if (mat[base + x] !== AIR) { seenBuf[base + x] = 1; stackBuf[sp++] = base + x; }
        while (sp) {
            const k = stackBuf[--sp], x = k % MW;
            if (x > 0 && !seenBuf[k - 1] && mat[k - 1] !== AIR) { seenBuf[k - 1] = 1; stackBuf[sp++] = k - 1; }
            if (x < MW - 1 && !seenBuf[k + 1] && mat[k + 1] !== AIR) { seenBuf[k + 1] = 1; stackBuf[sp++] = k + 1; }
            if (k >= MW && !seenBuf[k - MW] && mat[k - MW] !== AIR) { seenBuf[k - MW] = 1; stackBuf[sp++] = k - MW; }
            if (k < base && !seenBuf[k + MW] && mat[k + MW] !== AIR) { seenBuf[k + MW] = 1; stackBuf[sp++] = k + MW; }
        }
        let x0 = MW, y0 = MH, x1 = -1, y1 = -1, n = 0;
        for (let k = 0; k < mat.length; k++) {
            if (mat[k] === AIR || seenBuf[k]) continue;
            const x = k % MW, y = (k - x) / MW;
            if (fx && (n++ % 7) === 0) {
                const m = mat[k];
                parts.push({ x: x * CELL, y: y * CELL, vx: (Math.random() - 0.5) * 60, vy: Math.random() * 30, life: 0.9 + Math.random() * 0.8, r: 1.6 + Math.random() * 1.6,
                    c: m === DECO ? '#4d7c3a' : m === ICE ? '#bfe3f7' : '#f1f6ff' });
            }
            mat[k] = AIR;
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (x1 >= 0 && fx) refresh(x0 * CELL - 4, y0 * CELL - 4, x1 * CELL + CELL + 4, y1 * CELL + CELL + 4);
        return x1 >= 0;
    }

    function carve(x, y, R, Rice) {
        const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
        const rr = Math.ceil(R / CELL), r2 = (R / CELL) * (R / CELL), i2 = (Rice / CELL) * (Rice / CELL);
        for (let j = -rr; j <= rr; j++) {
            const yy = cy + j; if (yy < 0 || yy >= MH) continue;
            for (let i = -rr; i <= rr; i++) {
                const xx = cx + i; if (xx < 0 || xx >= MW) continue;
                const d = i * i + j * j; if (d > r2) continue;
                const k = yy * MW + xx;
                if (mat[k] === ICE && d > i2) continue;
                mat[k] = AIR;
            }
        }
        pctx.save();
        pctx.globalCompositeOperation = 'source-atop';
        pctx.strokeStyle = 'rgba(96,140,200,0.55)'; pctx.lineWidth = 5;
        pctx.beginPath(); pctx.arc(x, y, R + 1.5, 0, 7); pctx.stroke();
        pctx.strokeStyle = 'rgba(255,255,255,0.7)'; pctx.lineWidth = 1.5;
        pctx.beginPath(); pctx.arc(x, y, R + 4.5, 0, 7); pctx.stroke();
        pctx.restore();
        refresh(x - R - 8, y - R - 8, x + R + 8, y + R + 8);
        dropLoose(true);
    }

    const mcan = document.createElement('canvas');
    function refresh(x0, y0, x1, y1) {
        // sichtbare Landschaft im Bereich aus unberührter Landschaft × Karte neu zusammensetzen
        const cx0 = Math.max(0, Math.floor(x0 / CELL)), cy0 = Math.max(0, Math.floor(y0 / CELL));
        const cx1 = Math.min(MW, Math.ceil(x1 / CELL)), cy1 = Math.min(MH, Math.ceil(y1 / CELL));
        const w = cx1 - cx0, h = cy1 - cy0; if (w <= 0 || h <= 0) return;
        mcan.width = w; mcan.height = h;
        const mc = mcan.getContext('2d'), id = mc.createImageData(w, h);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (mat[(cy0 + j) * MW + cx0 + i] !== AIR) id.data[(j * w + i) * 4 + 3] = 255;
        mc.putImageData(id, 0, 0);
        const X = cx0 * CELL, Y = cy0 * CELL, PW = w * CELL, PH = h * CELL;
        lctx.save();
        lctx.beginPath(); lctx.rect(X, Y, PW, PH); lctx.clip();
        lctx.clearRect(X, Y, PW, PH);
        lctx.drawImage(pristine, X, Y, PW, PH, X, Y, PW, PH);
        lctx.globalCompositeOperation = 'destination-in';
        lctx.imageSmoothingEnabled = true;
        lctx.drawImage(mcan, X, Y, PW, PH);
        lctx.restore();
    }

    function checksum() {
        let h = 0x811c9dc5;
        for (let i = 0; i < mat.length; i++) h = Math.imul(h ^ mat[i], 16777619);
        return (h >>> 0).toString(36);
    }
    function encodeMap() {
        const out = []; let v = mat[0], n = 0;
        for (let i = 0; i < mat.length; i++) { if (mat[i] === v) n++; else { out.push(v + ':' + n.toString(36)); v = mat[i]; n = 1; } }
        out.push(v + ':' + n.toString(36));
        return out.join(',');
    }
    function decodeMap(s) {
        let i = 0;
        s.split(',').forEach(function (p) { const q = p.split(':'), v = +q[0], n = parseInt(q[1], 36); mat.fill(v, i, i + n); i += n; });
        refresh(0, 0, W, H);
    }

    /* ---------- Wurf-Physik ---------- */
    function throwOrigin(side) { const e = elves[side]; return { x: e.x + (side === 0 ? 20 : -20), y: e.y - 56 }; }

    function launch(side, vx, vy) {
        const o = throwOrigin(side);
        shots = [{ x: o.x, y: o.y, vx: vx, vy: vy, kind: 'snow', trail: [], side: side }];
        thrownAt[side] = performance.now();
        lastPath[side] = [o.x, o.y]; recSide = side; recN = 0;
        phase = 'fly'; flyTime = 0; settleTimer = 0;
        sfx('whoosh');
    }

    let flyTime = 0, settleTimer = 0;
    const thrownAt = [0, 0];
    const lastPath = [[], []];   // letzte Flugbahn je Seite (für die Zielhilfe)
    let recSide = -1, recN = 0;
    function step() {
        // ein fester Rechenschritt für alle Bälle
        const ax = wind * 6;
        for (let i = 0; i < shots.length; i++) {
            const b = shots[i]; if (b.dead) continue;
            const K = KINDS[b.kind];
            b.vx = (b.vx + ax * K.wind * DT) * DRAG;
            b.vy = (b.vy + G * DT) * DRAG;
            b.x += b.vx * DT; b.y += b.vy * DT;
            if (i === 0 && recSide >= 0 && (++recN % 4) === 0) lastPath[recSide].push(b.x, b.y);
            if (b.x < -200 || b.x > W + 200 || b.y > H + 50) { b.dead = true; continue; }
            // Geschenk eingesammelt?
            if (b.kind === 'snow') {
                for (let k = 0; k < items.length; k++) {
                    const it = items[k], dx = it.x - b.x, dy = it.y - b.y;
                    if (dx * dx + dy * dy < 34 * 34) {
                        items.splice(k, 1);
                        pickup(b, it);
                        break;
                    }
                }
            }
            // Aufprall?
            const r = K.r * 0.7;
            if (solidAt(b.x, b.y) || solidAt(b.x + r, b.y) || solidAt(b.x - r, b.y) || solidAt(b.x, b.y + r) || solidAt(b.x, b.y - r)) {
                b.dead = true;
                impact(b);
            }
        }
        // neue Bälle (zehn auf einmal) erst nach der Schleife anhängen
        if (pending.length) { shots = shots.concat(pending); pending = []; }
    }
    let pending = [];

    function pickup(b, it) {
        popText(it.x, it.y, ITEMS[it.kind]);
        sfx('pling');
        if (it.kind === 'ten') {
            b.dead = true;
            SPREAD.forEach(function (d) { pending.push({ x: b.x, y: b.y, vx: b.vx + d[0], vy: b.vy + d[1], kind: 'mini', trail: [], side: b.side }); });
            toast('❄️ Zehn Schneebälle!');
        } else {
            b.kind = it.kind;
            toast(it.kind === 'stone' ? '🪨 Steinkugel!' : '🧨 Dynamit!');
        }
    }

    function impact(b) {
        const K = KINDS[b.kind];
        carve(b.x, b.y, K.hole, K.ice);
        burst(b.x, b.y, b.kind === 'dyn' ? 46 : b.kind === 'stone' ? 26 : 12, b.kind);
        if (b.kind === 'dyn') { shake = 16; sfx('boom'); flash = 1; }
        else sfx(b.kind === 'stone' ? 'thud' : 'puff');
    }

    function settleElves() {
        // Elfen fallen, wenn unter ihnen alles weggeschossen ist
        for (let s = 0; s < 2; s++) {
            const e = elves[s];
            let n = 0;
            while (!solidAt(e.x, e.y + 1) && !solidAt(e.x - 8, e.y + 1) && !solidAt(e.x + 8, e.y + 1) && e.y < H + 40 && n < 600) { e.y += 1; n++; }
        }
    }

    /* ---------- Spielablauf ---------- */
    let roundTok = 0;
    function startRound(s, first) {
        roundTok++;
        lastPath[0] = []; lastPath[1] = [];
        buildWorld(s);
        startSide = first; active = first; turn = 0; winner = -1;
        newWind();
        phase = 'aim';
        camX = camTarget = clampCam(elves[active].x - viewW() / 2);
        updateHud();
        announceTurn();
        if (isBotTurn()) botThink();
    }

    function isMyTurn() {
        if (phase !== 'aim') return false;
        if (mode === 'bot') return active === 0;
        if (mode === 'online') return active === mySide;
        return true;
    }
    function isBotTurn() { return mode === 'bot' && active === 1 && phase === 'aim'; }

    function endOfShot() {
        settleElves();
        const h0 = health(0), h1 = health(1);
        updateHud();
        const shooter = active;
        let win = -1;
        if (h0 <= 0 && h1 <= 0) win = shooter;
        else if (h1 <= 0) win = 0;
        else if (h0 <= 0) win = 1;
        else if (elves[0].y > H) win = 1;
        else if (elves[1].y > H) win = 0;
        turn++;
        if (win >= 0) { if (mode === 'online') netAfterShot(shooter); gameOver(win); return; }
        // nächster Spieler, neuer Wind, ggf. neues Geschenk
        active = 1 - active;
        newWind();
        if (items.length < 3 && rng() < 0.7) spawnItem();
        if (mode === 'online') { netAfterShot(shooter); setTimeout(onNet, 0); }
        phase = 'aim';
        camTarget = clampCam(elves[active].x - viewW() / 2);
        updateHud();
        announceTurn();
        if (isBotTurn()) botThink();
    }

    function gameOver(win) {
        phase = 'over'; winner = win;
        updateHud();
        const iWon = mode === 'local' ? true : (mode === 'bot' ? win === 0 : win === mySide);
        setTimeout(function () {
            document.getElementById('resultEmoji').textContent = iWon ? '🏆❄️' : '☃️💥';
            document.getElementById('resultTitle').textContent = mode === 'local'
                ? (names[win] + ' gewinnt!')
                : (iWon ? 'Gewonnen!' : 'Verloren!');
            document.getElementById('resultText').textContent = iWon
                ? 'Die Burg ist umgefallen – nach ' + Math.ceil(turn / 2) + ' Würfen. Starker Arm!'
                : (mode === 'bot' ? 'Der Elf hat deine Burg umgeworfen. Revanche?' : 'Deine Burg ist gefallen. Revanche?');
            openModal('resultModal');
            if (iWon && window.celebrateWin) window.celebrateWin();
        }, 900);
    }

    function announceTurn() {
        const who = mode === 'local' ? names[active] : (isMyTurn() ? 'Du' : names[active]);
        toast(who + (who === 'Du' ? ' bist dran' : ' ist dran'));
    }

    /* ---------- Computer-Elf ---------- */
    function simulate(side, vx, vy) {
        // einfacher Probewurf ohne Geschenke; liefert Aufprallpunkt
        const o = throwOrigin(side); let x = o.x, y = o.y;
        const ax = wind * 6;
        for (let n = 0; n < 1200; n++) {
            vx = (vx + ax * DT) * DRAG; vy = (vy + G * DT) * DRAG;
            x += vx * DT; y += vy * DT;
            if (x < -200 || x > W + 200 || y > H) return { x: x, y: y, miss: true };
            if (solidAt(x, y)) return { x: x, y: y };
        }
        return { x: x, y: y, miss: true };
    }

    function botThink() {
        phase = 'wait';
        const target = SIDES[0], tok = roundTok;
        setTimeout(function () {
            if (tok !== roundTok) return;
            let best = null;
            for (let a = 20; a <= 80; a += 2.5) {
                for (let p = 0.35; p <= 1.0001; p += 0.025) {
                    const rad = a * Math.PI / 180, vx = -Math.cos(rad) * p * VMAX, vy = -Math.sin(rad) * p * VMAX;
                    const hit = simulate(1, vx, vy);
                    if (hit.miss) continue;
                    const cx = Math.floor(hit.x / CELL), cy = Math.floor(hit.y / CELL);
                    const onCastle = cy >= 0 && cy < MH && cx >= 0 && cx < MW && mat[cy * MW + cx] === target.mat;
                    const d = onCastle ? 0 : Math.abs(hit.x - target.x) + Math.abs(hit.y - 580) * 0.5 + 40;
                    if (!best || d < best.d) best = { d: d, vx: vx, vy: vy };
                }
            }
            if (!best) best = { vx: -500, vy: -600 };
            const err = [0.13, 0.065, 0.025][botLevel];
            const f = 1 + (Math.random() * 2 - 1) * err, f2 = 1 + (Math.random() * 2 - 1) * err * 0.6;
            const vx = Math.round(best.vx * f * 100) / 100, vy = Math.round(best.vy * f2 * 100) / 100;
            // Zielen sichtbar machen
            botAim = { vx: vx, vy: vy, t: 0 };
            setTimeout(function () { if (tok !== roundTok) return; botAim = null; phase = 'aim'; launch(1, vx, vy); }, 700);
        }, 650);
    }
    let botAim = null;

    /* ---------- Online (Firebase Realtime Database) ---------- */
    const net = { room: null, es: null, data: {}, lastMove: -1, host: false, beat: null, seen: 0, lastPeer: 0 };

    function roomUrl(path) { return DB + '/schneeball/' + net.room + (path ? '/' + path : '') + '.json'; }
    function put(path, val) { return fetch(roomUrl(path), { method: 'PUT', body: JSON.stringify(val) }).catch(function () { toast('⚠️ Keine Verbindung'); }); }
    function patch(path, val) { return fetch(roomUrl(path), { method: 'PATCH', body: JSON.stringify(val) }).catch(function () { toast('⚠️ Keine Verbindung'); }); }

    function makeCode() {
        const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
        for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
        return s;
    }

    function setPath(obj, path, val) {
        const parts = path.split('/').filter(Boolean);
        if (!parts.length) return val;
        let o = obj;
        for (let i = 0; i < parts.length - 1; i++) { if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {}; o = o[parts[i]]; }
        if (val === null) delete o[parts[parts.length - 1]]; else o[parts[parts.length - 1]] = val;
        return obj;
    }

    function listen() {
        if (net.es) net.es.close();
        net.es = new EventSource(roomUrl(''));
        const on = function (kind) {
            return function (ev) {
                const m = JSON.parse(ev.data);
                if (kind === 'put') net.data = setPath(net.data || {}, m.path, m.data) || {};
                else Object.keys(m.data || {}).forEach(function (k) { net.data = setPath(net.data || {}, m.path + '/' + k, m.data[k]) || {}; });
                onNet();
            };
        };
        net.es.addEventListener('put', on('put'));
        net.es.addEventListener('patch', on('patch'));
        net.es.onerror = function () { /* EventSource verbindet sich selbst neu */ };
    }

    function hostGame() {
        if (!DB) return;
        net.room = makeCode(); net.host = true; mySide = 0; net.data = {}; net.lastMove = -1; net.round = -1;
        put('', { neu: Date.now(), host: 1 }).then(function () {
            listen();
            showRoom('host');
        });
    }

    function joinGame(code) {
        net.room = code; net.host = false; mySide = 1; net.data = {}; net.lastMove = -1; net.round = -1;
        listen();
        put('gast', Date.now());
        showRoom('join');
    }

    function shareLink() { return location.origin + location.pathname + '?raum=' + net.room + (DEBUG ? '&debug=true' : ''); }

    function showRoom(kind) {
        const t = document.getElementById('roomText');
        document.getElementById('roomCode').textContent = net.room;
        document.getElementById('roomShare').style.display = kind === 'host' ? '' : 'none';
        t.textContent = kind === 'host'
            ? 'Schick deinem Gegner den Link. Sobald er ihn öffnet, geht es los. Du wirfst von links (rot).'
            : 'Verbinde mit dem Spiel … gleich geht es los. Du wirfst von rechts (blau).';
        closeModals(); openModal('roomModal');
    }

    function startOnlineRound() {
        // nur der Gastgeber legt Startwert und Anfänger fest
        const nr = Math.max(0, net.round || 0) + 1;
        put('runde', { nr: nr, seed: Math.floor(Math.random() * 1e9), first: nr % 2 ? 0 : 1 });
    }

    function onNet() {
        const d = net.data || {};
        // Gast ist da → Gastgeber startet Runde 1
        if (net.host && d.gast && !d.runde) { startOnlineRound(); return; }
        // neue Runde
        if (d.runde && d.runde.nr !== net.round) {
            net.round = d.runde.nr; net.lastMove = -1;
            mode = 'online';
            names = mySide === 0 ? ['Du', 'Gegner'] : ['Gegner', 'Du'];
            closeModals();
            startRound(d.runde.seed, d.runde.first);
            netBeat();
        }
        const g = d.z && d.z[net.round];
        if (!g) return;
        // gegnerischer Wurf
        const nextMove = g.w && g.w[turn];
        if (nextMove && phase === 'aim' && turn > net.lastMove && nextMove.s !== mySide && active === nextMove.s) {
            net.lastMove = turn;
            launch(nextMove.s, nextMove.vx, nextMove.vy);
        }
        // Prüfsumme des Gegners vergleichen (für Würfe, die wir selbst nachgerechnet haben)
        if (g.p) {
            Object.keys(g.p).forEach(function (k) {
                const n = +k, e = g.p[k];
                if (e.s === mySide || net.checked && net.checked[n]) return;
                if (n >= turn) return;   // noch nicht nachgerechnet
                net.checked = net.checked || {}; net.checked[n] = true;
                if (n === turn - 1) {
                    items = e.it ? e.it : []; wind = e.wi; elves[0].y = e.e[0]; elves[1].y = e.e[1];
                    updateHud();
                }
                if (net.hashes && net.hashes[n] && net.hashes[n] !== e.h) {
                    net.need = net.need || {}; net.need[n] = true;
                    put('z/' + net.round + '/r/' + n, 1);
                }
            });
        }
        // angeforderte Landschaft ist da
        if (g.p && net.need) Object.keys(net.need).forEach(function (k) {
            const e = g.p[k];
            if (e && e.m) { delete net.need[k]; decodeMap(e.m); settleElves(); updateHud(); }
        });
        // Gegner bittet um unsere Landschaft
        if (g.r) Object.keys(g.r).forEach(function (k) {
            const n = +k, own = g.p && g.p[n];
            if (own && own.s === mySide && !own.m && net.snap && net.snap[n]) patch('z/' + net.round + '/p/' + n, { m: net.snap[n] });
        });
        // Herzschlag
        const beat = d.b && d.b[1 - mySide];
        if (beat && beat !== net.seenBeat) { net.seenBeat = beat; net.lastPeer = Date.now(); }
    }

    function netSendShot(vx, vy) {
        net.lastMove = turn;
        put('z/' + net.round + '/w/' + turn, { s: mySide, vx: vx, vy: vy });
    }

    function netAfterShot(shooter) {
        const n = turn - 1, h = checksum();
        net.hashes = net.hashes || {}; net.hashes[n] = h;
        if (shooter === mySide) {
            net.snap = net.snap || {}; net.snap[n] = encodeMap();
            // Werfer ist maßgeblich: Geschenke, Wind und Elfen-Positionen mitschicken
            put('z/' + net.round + '/p/' + n, { s: mySide, h: h, it: items.length ? items : 0, wi: wind, e: [elves[0].y, elves[1].y] });
        }
    }

    function netBeat() {
        if (net.beat) clearInterval(net.beat);
        net.lastPeer = Date.now();
        net.beat = setInterval(function () {
            if (mode !== 'online') { clearInterval(net.beat); return; }
            put('b/' + mySide, Date.now());
            if (Date.now() - net.lastPeer > 40000 && phase !== 'over') toast('📡 Gegner ist gerade nicht verbunden …');
        }, 10000);
    }

    function leaveOnline() {
        if (net.es) { net.es.close(); net.es = null; }
        if (net.beat) clearInterval(net.beat);
        net.room = null;
    }

    /* ---------- Darstellung ---------- */
    let parts = [], pops = [], shake = 0, flash = 0;
    const flakes = [];
    for (let i = 0; i < 90; i++) flakes.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.2, s: 20 + Math.random() * 40 });

    // Panorama 1820 × 512: in der Welt 2400 breit, Unterkante hinter dem Boden, verschiebt sich halb so schnell
    const PANO_W = 2400, PANO_H = PANO_W * 512 / 1820, PANO_Y = 760 - PANO_W * 512 / 1820;
    function drawSky() {
        const vw = viewW(), vh = viewH();
        sctx.fillStyle = 'rgb(14,30,62)'; sctx.fillRect(camX - 2, camY - 2, vw + 4, PANO_Y - camY + 4);
        sctx.fillStyle = 'rgb(17,38,81)'; sctx.fillRect(camX - 2, PANO_Y + PANO_H - 2, vw + 4, H);
        // ist mehr Himmel zu sehen, wird das Panorama größer (Unterkante bleibt hinter dem Boden)
        const ph = Math.max(PANO_H, 760 - camY), pw = ph * 1820 / 512, py = 760 - ph;
        const px = camX * 0.5 - (pw - W) / 2 + (W - vw) * 0.25;
        if (ready(IMG.panorama)) sctx.drawImage(IMG.panorama, px, py, pw, ph);
    }

    function viewW() { return stage.width / dpr / scale; }
    function viewH() { return stage.height / dpr / scale; }
    const VIEW_BOTTOM = 800;   // darunter liegt nur Schnee
    function groundCamY() { return VIEW_BOTTOM - viewH(); }
    function clampCamY(y) { const vh = viewH(); return vh >= VIEW_BOTTOM ? VIEW_BOTTOM - vh : Math.max(0, Math.min(VIEW_BOTTOM - vh, y)); }
    function clampCam(x) { const vw = viewW(); return vw >= W ? (W - vw) / 2 : Math.max(0, Math.min(W - vw, x)); }

    function resize() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        const r = wrap.getBoundingClientRect();
        stage.width = Math.round(r.width * dpr); stage.height = Math.round(r.height * dpr);
        // mindestens 850 px Welt in der Breite (Hochformat), höchstens die ganze Welt
        scale = Math.min(r.width / 850, r.height / 600);
        scale = Math.max(scale, r.width / W);
        camX = camTarget = clampCam(camTarget);
        camY = camYTarget = groundCamY();
    }

    function burst(x, y, n, kind) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * (kind === 'dyn' ? 420 : 200);
            parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 0.8 + Math.random() * 0.6, r: 2 + Math.random() * 3,
                c: kind === 'dyn' && i % 3 === 0 ? '#fb923c' : kind === 'stone' && i % 2 ? '#8b8f99' : '#ffffff' });
        }
    }
    function popText(x, y, t) { pops.push({ x: x, y: y, t: t, life: 1.2 }); }

    let toastTimer = null;
    function toast(t) {
        const el = document.getElementById('toast');
        el.textContent = t; el.classList.add('show');
        clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1800);
    }

    function updateHud() {
        document.getElementById('hpA').style.width = (health(0) * 100) + '%';
        document.getElementById('hpB').style.width = (health(1) * 100) + '%';
        document.getElementById('nameA').textContent = names[0];
        document.getElementById('nameB').textContent = names[1];
        const tl = document.getElementById('turnLabel');
        if (phase === 'over') tl.textContent = names[winner] + (names[winner] === 'Du' ? ' hast gewonnen' : ' gewinnt');
        else tl.textContent = (mode === 'local' ? names[active] : (active === (mode === 'online' ? mySide : 0) ? 'Du' : names[active])) + ' ' + (active === 0 ? '🔴' : '🔵');
        const wEl = document.getElementById('wind');
        const a = Math.abs(wind), bars = '▮'.repeat(Math.ceil(a / 2.5));
        wEl.textContent = a === 0 ? 'windstill' : wind < 0 ? '⬅ Wind ' + bars : 'Wind ' + bars + ' ➡';
        const hint = document.getElementById('hint');
        const tall = window.innerHeight > window.innerWidth;
        hint.textContent = mode === 'online' && !isMyTurn() && phase === 'aim' ? 'Warte auf den Wurf deines Gegners …'
            : 'Ziehe vom Elf nach hinten – wie eine Schleuder.' + (tall ? ' Quer gehalten ist das Feld größer.' : '');
    }

    function render(dt) {
        const cw = stage.width, ch = stage.height;
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.fillStyle = '#081226'; sctx.fillRect(0, 0, cw, ch);
        const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
        const s = scale * dpr;
        sctx.setTransform(s, 0, 0, s, (-camX + sx) * s, (-camY + sy) * s);
        drawSky();
        sctx.drawImage(behind, 0, 0);
        sctx.drawImage(layer, 0, 0);

        // Geschenke
        const t = performance.now() / 1000;
        items.forEach(function (it, i) {
            const bob = Math.sin(t * 2 + i) * 5;
            sctx.save();
            sctx.globalAlpha = 0.35; sctx.fillStyle = '#fde68a';
            sctx.beginPath(); sctx.arc(it.x, it.y + bob, 30, 0, 7); sctx.fill();
            sctx.globalAlpha = 1;
            const im = IMG[ITEM_IMG[it.kind]];
            if (ready(im)) {
                const sz = 44, w = im.naturalWidth >= im.naturalHeight ? sz : sz * im.naturalWidth / im.naturalHeight;
                const h = w * im.naturalHeight / im.naturalWidth;
                sctx.drawImage(im, it.x - w / 2, it.y - h / 2 + bob, w, h);
            }
            sctx.restore();
        });

        // Elfen: Pose 1 bereit, 2 ausholen (beim Zielen), 3 werfen (kurz nach dem Loslassen)
        for (let k = 0; k < 2; k++) {
            const e = elves[k];
            const aiming = (aim.on && active === k) || (botAim && k === 1);
            const pose = performance.now() - thrownAt[k] < 450 ? 3 : aiming ? 2 : 1;
            const im = IMG['wurf-' + (k === 0 ? 'rot' : 'blau') + '-' + pose];
            if (!ready(im)) continue;
            const f = 72 / 200, w = im.naturalWidth * f, h = im.naturalHeight * f, foot = WURF_FUSS[pose - 1] * f;
            sctx.save();
            sctx.translate(e.x, e.y + 2);
            if (k === 1) sctx.scale(-1, 1);       // blau schaut nach links
            if (phase === 'aim' && active === k) {
                sctx.fillStyle = 'rgba(253,230,138,0.32)';
                sctx.beginPath(); sctx.ellipse(0, -36, 34, 46, 0, 0, 7); sctx.fill();
            }
            sctx.drawImage(im, -foot, -h, w, h);
            sctx.restore();
        }

        // letzte eigene Bahn (blass), solange gezielt wird
        if (phase === 'aim' && lastPath[active].length > 4 && (aim.on || isMyTurn())) {
            const lp = lastPath[active];
            sctx.save(); sctx.strokeStyle = 'rgba(255,255,255,0.28)'; sctx.lineWidth = 2.5; sctx.setLineDash([8, 8]);
            sctx.beginPath(); for (let i = 0; i < lp.length; i += 2) i ? sctx.lineTo(lp[i], lp[i + 1]) : sctx.moveTo(lp[i], lp[i + 1]);
            sctx.stroke(); sctx.restore();
        }
        // Zielhilfe: Bahn-Anfang, Pfeil (Richtung + Kraft), Etikett
        const aimV = aim.on ? aimVelocity() : (botAim ? { vx: botAim.vx, vy: botAim.vy } : null);
        if (aimV && (phase === 'aim' || phase === 'wait')) {
            const o = throwOrigin(active);
            let x = o.x, y = o.y, vx = aimV.vx, vy = aimV.vy;
            sctx.fillStyle = 'rgba(255,255,255,0.9)';
            for (let n = 1; n <= 54; n++) {
                vx *= DRAG; vy = (vy + G * DT) * DRAG; x += vx * DT; y += vy * DT;
                if (n % 6 === 0) { sctx.globalAlpha = 1 - n / 60; sctx.beginPath(); sctx.arc(x, y, 4, 0, 7); sctx.fill(); }
            }
            sctx.globalAlpha = 1;
            const v = Math.sqrt(aimV.vx * aimV.vx + aimV.vy * aimV.vy), p = Math.min(1, v / VMAX);
            if (v > 1) {
                const ux = aimV.vx / v, uy = aimV.vy / v, L = 34 + 96 * p;
                const col = p > 0.85 ? '#ef4444' : p > 0.55 ? '#f59e0b' : '#22c55e';
                const ex = o.x + ux * L, ey = o.y + uy * L;
                sctx.save();
                sctx.lineCap = 'round';
                sctx.strokeStyle = 'rgba(0,0,0,0.45)'; sctx.lineWidth = 11;
                sctx.beginPath(); sctx.moveTo(o.x, o.y); sctx.lineTo(ex, ey); sctx.stroke();
                sctx.strokeStyle = col; sctx.lineWidth = 7;
                sctx.beginPath(); sctx.moveTo(o.x, o.y); sctx.lineTo(ex - ux * 8, ey - uy * 8); sctx.stroke();
                sctx.fillStyle = col; sctx.strokeStyle = 'rgba(0,0,0,0.45)'; sctx.lineWidth = 2;
                sctx.beginPath(); sctx.moveTo(ex + ux * 10, ey + uy * 10);
                sctx.lineTo(ex - uy * 11 - ux * 6, ey + ux * 11 - uy * 6); sctx.lineTo(ex + uy * 11 - ux * 6, ey - ux * 11 - uy * 6);
                sctx.closePath(); sctx.fill(); sctx.stroke();
                // Etikett: Kraft und Winkel (über dem Horizont, zur Mitte hin positiv)
                const ang = Math.round(Math.atan2(-aimV.vy, Math.abs(aimV.vx)) * 180 / Math.PI);
                const label = Math.round(p * 100) + ' % · ' + ang + '°';
                const fs = Math.max(15, 15 / scale);
                sctx.font = '800 ' + fs + 'px system-ui, sans-serif';
                const tw = sctx.measureText(label).width + fs;
                const lx = o.x - tw / 2, ly = o.y - 96 - fs;
                sctx.fillStyle = 'rgba(11,31,23,0.85)'; sctx.strokeStyle = col; sctx.lineWidth = 2;
                sctx.beginPath(); if (sctx.roundRect) sctx.roundRect(lx, ly, tw, fs * 1.6, fs * 0.8); else sctx.rect(lx, ly, tw, fs * 1.6);
                sctx.fill(); sctx.stroke();
                sctx.fillStyle = '#fde68a'; sctx.textAlign = 'center'; sctx.textBaseline = 'middle';
                sctx.fillText(label, o.x, ly + fs * 0.82);
                sctx.restore();
            }
        }

        // Bälle
        shots.forEach(function (b) {
            if (b.dead) return;
            b.trail.push(b.x, b.y); if (b.trail.length > 40) b.trail.splice(0, 2);
            sctx.strokeStyle = b.kind === 'dyn' ? 'rgba(251,146,60,0.5)' : 'rgba(255,255,255,0.45)';
            sctx.lineWidth = 3; sctx.beginPath();
            for (let i = 0; i < b.trail.length; i += 2) i ? sctx.lineTo(b.trail[i], b.trail[i + 1]) : sctx.moveTo(b.trail[i], b.trail[i + 1]);
            sctx.stroke();
            const r = KINDS[b.kind].r;
            if (b.kind === 'dyn') {
                sctx.save(); sctx.translate(b.x, b.y); sctx.rotate(t * 8);
                sctx.fillStyle = '#b91c1c'; sctx.fillRect(-r, -r * 0.45, r * 2, r * 0.9);
                sctx.fillStyle = '#fde68a'; sctx.fillRect(r - 2, -1, 6, 2);
                sctx.restore();
                sctx.fillStyle = Math.random() < 0.5 ? '#fde047' : '#fb923c';
                sctx.beginPath(); sctx.arc(b.x + (Math.random() - 0.5) * 8, b.y - r, 3, 0, 7); sctx.fill();
            } else if (b.kind === 'stone' && ready(IMG['item-stein'])) {
                sctx.save(); sctx.translate(b.x, b.y); sctx.rotate(t * 6);
                sctx.drawImage(IMG['item-stein'], -r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
                sctx.restore();
            } else {
                const gr = sctx.createRadialGradient(b.x - r * 0.4, b.y - r * 0.4, 1, b.x, b.y, r);
                if (b.kind === 'stone') { gr.addColorStop(0, '#cbd5e1'); gr.addColorStop(1, '#475569'); }
                else { gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b8cbe6'); }
                sctx.fillStyle = gr; sctx.beginPath(); sctx.arc(b.x, b.y, r, 0, 7); sctx.fill();
            }
        });

        // Partikel
        parts = parts.filter(function (p) {
            p.life -= dt; if (p.life <= 0) return false;
            p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
            sctx.globalAlpha = Math.min(1, p.life * 1.5); sctx.fillStyle = p.c;
            sctx.beginPath(); sctx.arc(p.x, p.y, p.r, 0, 7); sctx.fill();
            return true;
        });
        sctx.globalAlpha = 1;
        pops = pops.filter(function (p) {
            p.life -= dt; if (p.life <= 0) return false;
            sctx.globalAlpha = Math.min(1, p.life); sctx.font = '34px system-ui'; sctx.textAlign = 'center';
            sctx.fillText(p.t, p.x, p.y - (1.2 - p.life) * 60);
            return true;
        });
        sctx.globalAlpha = 1;

        // Schneefall (vorne)
        flakes.forEach(function (f) {
            f.y += f.s * dt; f.x += wind * 3 * dt + Math.sin(t + f.r) * 0.2;
            if (f.y > H) { f.y = -5; f.x = Math.random() * W; }
            if (f.x < 0) f.x += W; if (f.x > W) f.x -= W;
            sctx.fillStyle = 'rgba(255,255,255,0.8)'; sctx.beginPath(); sctx.arc(f.x, f.y, f.r, 0, 7); sctx.fill();
        });

        if (flash > 0) {
            sctx.setTransform(1, 0, 0, 1, 0, 0);
            sctx.fillStyle = 'rgba(255,240,200,' + flash * 0.6 + ')'; sctx.fillRect(0, 0, cw, ch);
            flash = Math.max(0, flash - dt * 3);
        }
        shake = Math.max(0, shake - dt * 40);
    }

    /* ---------- Hauptschleife ---------- */
    let last = performance.now(), acc = 0;
    function frame(now) {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (phase === 'fly') {
            acc += dt;
            while (acc >= DT) { step(); acc -= DT; flyTime += DT; }
            const alive = shots.filter(function (b) { return !b.dead; });
            if (alive.length) {
                let mx = 0; alive.forEach(function (b) { mx += b.x; }); mx /= alive.length;
                camTarget = clampCam(mx - viewW() / 2);
                let my = 1e9; alive.forEach(function (b) { my = Math.min(my, b.y); });
                camYTarget = clampCamY(Math.min(groundCamY(), my - viewH() * 0.3));
            } else {
                camYTarget = groundCamY();
                settleTimer += dt;
                if (settleTimer > 0.9) { phase = 'settle'; shots = []; endOfShot(); }
            }
        } else acc = 0;
        if (!drag.on) camX += (camTarget - camX) * Math.min(1, dt * 4);
        if (phase !== 'fly') camYTarget = groundCamY();
        camY += (camYTarget - camY) * Math.min(1, dt * 4);
        render(dt);
        requestAnimationFrame(frame);
    }

    /* ---------- Bedienung ---------- */
    const aim = { on: false, x0: 0, y0: 0, x: 0, y: 0 };
    const drag = { on: false, x: 0, cam: 0 };
    function toWorld(e) {
        const r = stage.getBoundingClientRect();
        const s = scale;
        return { x: (e.clientX - r.left) / s + camX, y: (e.clientY - r.top) / s + camY, sx: e.clientX, sy: e.clientY };
    }
    function aimVelocity() {
        // Zug in Bildschirm-Pixeln: 170 px = volle Kraft
        let dx = aim.x0 - aim.x, dy = aim.y0 - aim.y;
        const len = Math.sqrt(dx * dx + dy * dy), p = Math.min(1, len / 170);
        if (len < 1) return { vx: 0, vy: 0 };
        const v = p * VMAX;
        return { vx: Math.round(dx / len * v * 100) / 100, vy: Math.round(dy / len * v * 100) / 100 };
    }

    stage.addEventListener('pointerdown', function (e) {
        const w = toWorld(e);
        const el = elves[active];
        if (isMyTurn() && Math.abs(w.x - el.x) < 90 && w.y > el.y - 140 && w.y < el.y + 40) {
            aim.on = true; aim.x0 = aim.x = e.clientX; aim.y0 = aim.y = e.clientY;
            getAudio();
        } else {
            drag.on = true; drag.x = e.clientX; drag.cam = camX;
        }
        stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', function (e) {
        if (aim.on) { aim.x = e.clientX; aim.y = e.clientY; }
        else if (drag.on) { camX = camTarget = clampCam(drag.cam - (e.clientX - drag.x) / scale); }
    });
    function playerThrow(vx, vy) {
        if (!isMyTurn()) return false;
        if (mode === 'online') netSendShot(vx, vy);
        launch(active, vx, vy);
        return true;
    }
    function release() {
        if (aim.on) {
            aim.on = false;
            const v = aimVelocity();
            const p = Math.sqrt(v.vx * v.vx + v.vy * v.vy) / VMAX;
            if (p > 0.12) playerThrow(v.vx, v.vy);
        }
        drag.on = false;
    }
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);

    /* ---------- Klang ---------- */
    function getAudio() { return window.__fx && window.__fx.getAudio && window.__fx.getAudio(); }
    function sfx(kind) {
        const ctx = getAudio(); if (!ctx) return;
        const t = ctx.currentTime;
        const len = kind === 'boom' ? 0.9 : kind === 'whoosh' ? 0.35 : 0.22;
        if (kind === 'pling') {
            [880, 1320].forEach(function (f, i) {
                const o = ctx.createOscillator(), g = ctx.createGain();
                o.frequency.value = f; g.gain.setValueAtTime(0.18, t + i * 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.3);
                o.connect(g); g.connect(ctx.destination); o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.32);
            });
            return;
        }
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, kind === 'boom' ? 1.5 : 2.5);
        const src = ctx.createBufferSource(); src.buffer = buf;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass';
        f.frequency.value = kind === 'boom' ? 420 : kind === 'thud' ? 600 : kind === 'whoosh' ? 1800 : 1200;
        const g = ctx.createGain(); g.gain.value = kind === 'boom' ? 0.9 : kind === 'whoosh' ? 0.15 : 0.45;
        src.connect(f); f.connect(g); g.connect(ctx.destination); src.start(t);
    }

    /* ---------- Fenster ---------- */
    function openModal(id) { document.getElementById(id).classList.add('open'); }
    function closeModals() { document.querySelectorAll('.modal-backdrop.open').forEach(function (m) { m.classList.remove('open'); }); }
    document.querySelectorAll('[data-close]').forEach(function (b) {
        b.addEventListener('click', function () { b.closest('.modal-backdrop').classList.remove('open'); });
    });
    document.querySelectorAll('[data-open-menu]').forEach(function (b) { b.addEventListener('click', function () { closeModals(); openMenu(); }); });

    function setLevel(l) {
        botLevel = l;
        document.querySelectorAll('.sb-level button').forEach(function (b) { b.setAttribute('aria-checked', String(+b.dataset.level === l)); });
        try { localStorage.setItem('tuerchen18_level', String(l)); } catch (e) { /* optional */ }
    }
    document.querySelectorAll('.sb-level button').forEach(function (b) { b.addEventListener('click', function () { setLevel(+b.dataset.level); }); });

    function openMenu() {
        document.getElementById('menuClose').style.display = phase === 'menu' || phase === 'over' ? 'none' : '';
        openModal('menuModal');
    }
    document.getElementById('btnMenu').addEventListener('click', openMenu);
    document.getElementById('btnHelp').addEventListener('click', function () { openModal('helpModal'); });

    document.getElementById('playBot').addEventListener('click', function () {
        leaveOnline(); mode = 'bot'; names = ['Du', 'Elf']; closeModals();
        startRound(Math.floor(Math.random() * 1e9), 0);
    });
    document.getElementById('playLocal').addEventListener('click', function () {
        leaveOnline(); mode = 'local'; names = ['Rot', 'Blau']; closeModals();
        startRound(Math.floor(Math.random() * 1e9), 0);
    });
    document.getElementById('playOnline').addEventListener('click', function () { leaveOnline(); hostGame(); });
    document.getElementById('roomShare').addEventListener('click', function () {
        const url = shareLink();
        const text = 'Schneeballschlacht! Wirf meine Schneeburg um ❄️🏰';
        if (navigator.share) navigator.share({ title: 'Schneeballschlacht', text: text, url: url }).catch(function () { /* abgebrochen */ });
        else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Link kopiert'); document.getElementById('roomText').textContent = 'Link kopiert: ' + url; });
        else document.getElementById('roomText').textContent = url;
    });
    document.getElementById('roomCancel').addEventListener('click', function () { leaveOnline(); closeModals(); openMenu(); });
    document.getElementById('resultAgain').addEventListener('click', function () {
        closeModals();
        if (mode === 'online') {
            if (net.host) startOnlineRound(); else { toast('Warte auf deinen Gegner …'); put('nochmal', Date.now()); }
            return;
        }
        startRound(Math.floor(Math.random() * 1e9), 1 - startSide);
    });

    window.addEventListener('resize', resize);

    /* ---------- Start ---------- */
    try { setLevel(+(localStorage.getItem('tuerchen18_level') || 1)); } catch (e) { setLevel(1); }
    resize();
    allLoaded().then(function () {
        buildWorld(12345);
        camX = camTarget = clampCam(800 - viewW() / 2);
        updateHud();
        requestAnimationFrame(frame);
        const code = (PARAMS.get('raum') || '').toUpperCase();
        if (/^[A-Z2-9]{5}$/.test(code)) {
            document.addEventListener('door-opened', function () { resize(); joinGame(code); });
            if (document.getElementById('doorOverlay').classList.contains('done')) joinGame(code);
        } else {
            document.addEventListener('door-opened', function () {
                resize();
                let seen = false;
                try { seen = localStorage.getItem('tuerchen18_hilfe') === '1'; } catch (e) { /* optional */ }
                openMenu();
                if (!seen) { openModal('helpModal'); try { localStorage.setItem('tuerchen18_hilfe', '1'); } catch (e) { /* optional */ } }
            });
        }
    });

    // Gastgeber: Gast möchte Revanche
    setInterval(function () {
        if (mode === 'online' && net.host && phase === 'over' && net.data && net.data.nochmal && net.data.nochmal !== net.reqSeen) {
            net.reqSeen = net.data.nochmal; closeModals(); startOnlineRound();
        }
    }, 1000);

    // Test-Zugriff für automatisierte Prüfungen
    window.__t18 = {
        get phase() { return phase; }, get active() { return active; }, get turn() { return turn; },
        get items() { return items; }, get wind() { return wind; }, health: health, checksum: checksum,
        launch: function (vx, vy) { launch(active, vx, vy); }, playerThrow: playerThrow, toScreen: function (x, y) { const r = stage.getBoundingClientRect(); return { x: r.left + (x - camX) * scale, y: r.top + (y - camY) * scale }; }, get mySide() { return mySide; }, get mode() { return mode; }, start: startRound, elves: elves,
        setMode: function (m) { mode = m; }, simulate: simulate, get net() { return net; }
    };
})();
