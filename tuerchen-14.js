/* =========================================================
   Türchen 14 – Sand-Laster
   Das Bild ist Sand. Unter dem Bild liegt eine ovale Straße:
   Auf der oberen Fahrbahn saugen die Laster Sand ihrer Farbe aus
   der untersten Reihe, darüber rieselt alles nach. Höchstens 3
   Laster sind gleichzeitig unterwegs. Unter dem Sand kommt nach
   und nach das Originalbild zum Vorschein. Zwei Bilder nacheinander.
   Die Laster sind die Sprites aus Türchen 11, eingefärbt.
   ========================================================= */
(function () {
    'use strict';
    const LEVELS = window.SANDBILD.sand;
    const KEY = 'tuerchen14_stand';
    const RING = 3;            // Laster gleichzeitig auf der Straße
    const LOT_W = 7, LOT_H = 4; // Parkplatz in Stellplatz-Feldern (ein Laster belegt 2 Felder)
    const LOT_FILL = 12;       // so viele Laster stehen gleichzeitig auf dem Parkplatz
    const DIRS = { up: [0, -1, 0], right: [1, 0, Math.PI / 2], down: [0, 1, Math.PI], left: [-1, 0, -Math.PI / 2] };
    let DRIVE_V = 30;          // Tempo auf der Zufahrt (Zellen/s), wird pro Level gesetzt
    const PARAMS = new URLSearchParams(location.search);
    const DEBUG = PARAMS.get('debug') === 'true';
    const tune = function (k, v) { const x = parseFloat(PARAMS.get(k)); return DEBUG && x > 0 ? x : v; };
    const LAP_SEC = tune('lap', 2.4);      // Sekunden pro Runde
    const FALL = tune('fall', 3);          // Sand rieselt so viele Zellen pro Takt nach
    const INTAKE_F = tune('intake', 0.9);  // Saugbreite relativ zur Laster-Länge

    // Sprite aus Türchen 11 (Draufsicht, Schnauze oben): 85 × 195 px, Ladefläche x 14–71, y 86–187
    const SPRITE_SRC = 'assets/sprites/truck-rot-2.webp';
    const SP = { w: 85, h: 195, bx: 14, bw: 57, by: 86, bh: 101 };

    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const stats = document.getElementById('gameStats');
    const intro = document.getElementById('levelIntro');
    const pic = document.createElement('canvas');
    const pctx = pic.getContext('2d');

    // Level-abhängige Größen (in Zellen)
    let LV, W, H, PAL, NCOL, CAP, TL, TWID, RW, RR, MS, MT, LANE_TOP, LANE_BOT, LOOP, SPEED, GAP, INTAKE, CW, LC, LOT_X, LOT_Y, TOTAL_H, img;
    let LM, ZW, FY, LXL, LXR, BYL, ENTRY_U, MERGE;
    let levelIndex = 0, progress = loadProgress();
    let grid, total, left, trucks, queue, lot, ring, particles, state, cs, dpr, lastT, acc = 0, flash, playTime, planStats, reveal = 0;
    let expTick = 0, expNow = null, jams = 0;
    let baseSprite = null, sprites = [];
    const photos = {};

    function hexToRgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
    function rgb(c, k) { k = k || 1; return 'rgb(' + Math.min(255, c[0] * k | 0) + ',' + Math.min(255, c[1] * k | 0) + ',' + Math.min(255, c[2] * k | 0) + ')'; }

    function loadProgress() {
        try { return Object.assign({ unlocked: 0, done: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
        catch (e) { return { unlocked: 0, done: [] }; }
    }
    function saveProgress() { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* optional */ } }

    function photo(L) {
        if (!photos[L.photo]) { const im = new Image(); im.src = L.photo; photos[L.photo] = im; }
        return photos[L.photo];
    }
    LEVELS.forEach(photo);

    /* ---------- Laster-Sprites einfärben ---------- */
    // Farbe für den Lack etwas kräftiger, damit sich die Laster deutlich unterscheiden
    function vivid(c) {
        const m = (c[0] + c[1] + c[2]) / 3;
        return c.map(function (v) { return Math.max(0, Math.min(255, m + (v - m) * 1.45)); });
    }
    function buildSprites() {
        if (!baseSprite || !PAL) return;
        sprites = PAL.map(function (col0) {
            const col = vivid(col0);
            const c = document.createElement('canvas');
            c.width = SP.w; c.height = SP.h;
            const x = c.getContext('2d');
            x.drawImage(baseSprite, 0, 0, SP.w, SP.h);
            try {
                const d = x.getImageData(0, 0, SP.w, SP.h);
                const p = d.data;
                for (let i = 0; i < p.length; i += 4) {
                    const r = p[i], g = p[i + 1], b = p[i + 2];
                    if (r > g + 35 && r > b + 35) {
                        // roter Lack → Sandfarbe, Helligkeit bleibt erhalten
                        const f = (r * 0.6 + g * 0.3 + b * 0.1) / 128;
                        p[i] = Math.min(255, col[0] * f); p[i + 1] = Math.min(255, col[1] * f); p[i + 2] = Math.min(255, col[2] * f);
                    }
                }
                x.putImageData(d, 0, 0);
            } catch (e) {
                // Pixel nicht lesbar (z. B. lokal per file://): ganzen Laster einfärben
                x.globalCompositeOperation = 'color';
                x.fillStyle = rgb(col);
                x.fillRect(0, 0, SP.w, SP.h);
                x.globalCompositeOperation = 'destination-in';
                x.drawImage(baseSprite, 0, 0, SP.w, SP.h);
            }
            return c;
        });
    }
    (function loadSprite() {
        const im = new Image();
        im.onload = function () { baseSprite = im; buildSprites(); };
        im.src = SPRITE_SRC;
    })();

    /* ---------- Level-Geometrie ---------- */
    function setupLevel(i) {
        levelIndex = i;
        LV = LEVELS[i];
        W = LV.w; H = LV.h;
        PAL = LV.palette.map(hexToRgb);
        NCOL = PAL.length;
        CAP = Math.max(30, Math.round(W * H / 80 / 5) * 5);
        TL = Math.max(7, (W + 14) * 0.1);         // Laster-Länge
        TWID = TL * SP.w / SP.h;                  // Laster-Breite
        RW = TWID + 1.6;                          // Fahrbahnbreite
        RR = TWID * 0.75 + 1.4;                   // Kurvenradius (halber Abstand der Fahrbahnen)
        MS = RR + RW / 2 + 0.6;                   // Rand links/rechts für die Kurven
        MT = 0.8;                                 // Rand oben
        LANE_TOP = H + RW / 2 + 0.3;              // obere Fahrbahn direkt unter dem Bild (saugt)
        LANE_BOT = LANE_TOP + 2 * RR;             // untere Fahrbahn (zurück)
        CW = W + 2 * MS;
        LOOP = 2 * W + 2 * Math.PI * RR;
        SPEED = LOOP / LAP_SEC;
        DRIVE_V = SPEED * 0.8;
        GAP = TL + 1.4;
        INTAKE = Math.round(TL * INTAKE_F);
        // Zufahrt rund um den Parkplatz, mündet links in die Ringstraße
        ZW = TWID + 1.2;                          // Breite der Zufahrt
        LM = ZW + 0.3;                            // Rand um den Parkplatz
        LC = (CW - 2 * LM) / LOT_W;               // Stellplatz-Feld
        LOT_X = LM;
        LOT_Y = MT + LANE_BOT + RW / 2 + LM + 0.6;
        FY = LOT_Y - LM / 2;                      // Zufahrt oben
        BYL = LOT_Y + LOT_H * LC + LM / 2;        // Zufahrt unten
        LXL = LOT_X - LM / 2;                     // Zufahrt links
        LXR = LOT_X + LOT_W * LC + LM / 2;        // Zufahrt rechts
        TOTAL_H = BYL + LM / 2 + 0.3;
        // Einmündung: Mitte der linken Kurve (Fahrtrichtung dort: nach oben)
        ENTRY_U = 2 * W + 1.5 * Math.PI * RR;
        MERGE = { x: MS - RR, y: MT + LANE_BOT - RR };
        pic.width = W; pic.height = H;
        img = pctx.createImageData(W, H);
        buildSprites();
        resize();
    }

    /* ---------- Straße (Bildkoordinaten) ---------- */
    // oben nach rechts (saugt) → Kurve rechts → unten nach links → Kurve links
    function ringXY(u) {
        if (u < W) return { x: u, y: LANE_TOP, a: Math.PI / 2, suck: true };
        u -= W;
        const half = Math.PI * RR;
        if (u < half) { const th = u / RR; return { x: W + RR * Math.sin(th), y: LANE_TOP + RR - RR * Math.cos(th), a: Math.PI / 2 + th }; }
        u -= half;
        if (u < W) return { x: W - u, y: LANE_BOT, a: -Math.PI / 2 };
        u -= W;
        const th = u / RR;
        return { x: -RR * Math.sin(th), y: LANE_BOT - RR + RR * Math.cos(th), a: -Math.PI / 2 + th };
    }

    /** Lässt einen Laster an Position p Sand seiner Farbe aus der untersten Reihe ansaugen. */
    function absorb(g, t, p, onTake) {
        if (!p.suck) return;
        const cx = Math.round(p.x - 0.5);
        for (let k = -INTAKE; k <= INTAKE && t.load < t.cap; k++) {
            const x = cx + k;
            if (x < 0 || x >= W) continue;
            const i = (H - 1) * W + x, v = g[i];
            if (v >= 0 && (v >> 2) === t.color) { g[i] = -1; t.load++; if (onTake) onTake(i, v); }
        }
    }

    /** Wie viele Körner je Farbe liegen gerade in der untersten Reihe? */
    function exposure(g) {
        const exp = new Array(NCOL).fill(0);
        for (let x = 0; x < W; x++) { const v = g[(H - 1) * W + x]; if (v >= 0) exp[v >> 2]++; }
        return exp;
    }

    /* ---------- Sand-Physik ---------- */
    let flip = false;
    function stepSand(g) {
        flip = !flip;
        for (let y = H - 2; y >= 0; y--) {
            const row = y * W;
            for (let k = 0; k < W; k++) {
                const x = flip ? k : W - 1 - k;
                const i = row + x, v = g[i];
                if (v < 0) continue;
                const below = i + W;
                if (g[below] < 0) { g[below] = v; g[i] = -1; continue; }
                // nur an steilen Kanten seitlich abrutschen, damit das Bild lange erkennbar bleibt
                if (y < H - 2 && Math.random() < 0.1) {
                    const d = Math.random() < 0.5 ? -1 : 1;
                    const nx = x + d;
                    if (nx >= 0 && nx < W && g[i + d] < 0 && g[below + d] < 0 && g[below + W + d] < 0) { g[below + d] = v; g[i] = -1; }
                }
            }
        }
    }

    function entryFree(list) {
        for (const t of list) {
            if (t.u == null || t.u < 0) continue;
            const dd = ((t.u - ENTRY_U) % LOOP + LOOP) % LOOP;
            if (dd < GAP || dd > LOOP - GAP) return false;
        }
        return true;
    }

    /* ---------- Level starten ---------- */
    function startLevel(i) {
        setupLevel(i);
        // grid: -1 leer, sonst Farbe*4 + Schattierung (Körnung)
        grid = new Int16Array(W * H);
        const counts = new Array(NCOL).fill(0);
        for (let k = 0; k < W * H; k++) {
            const c = parseInt(LV.data[k], 36);
            grid[k] = c * 4 + (Math.random() * 4 | 0);
            counts[c]++;
        }
        total = left = W * H;
        // Reihenfolge der Laster aus einem unsichtbaren Probelauf: so gibt es immer einen Weg ohne Stau
        const list = planTrucks(grid, counts);
        list.forEach(function (t) { t.state = 'queue'; t.load = 0; t.u = -1; t.idle = 0; });
        trucks = list;
        queue = list.slice();
        lot = [];
        ring = [];
        fillLot();
        particles = [];
        state = 'play';
        flash = 0; jams = 0; playTime = 0; expNow = null; reveal = 0;
        intro.textContent = 'Bild ' + (i + 1) + ' von ' + LEVELS.length + ': ' + LV.name + '. Tippe einen Laster an – er saugt unten am Bild Sand in seiner Farbe ab.';
        renderDots();
        updateStats();
    }

    /** Spielt das Level unsichtbar durch und liefert eine Laster-Reihenfolge, die aufgeht. */
    function planTrucks(g0, counts) {
        const g = Int16Array.from(g0);
        const rem = counts.slice();
        const seq = [], sim = [], deferred = [];
        const lap = LAP_SEC * 60 * 1.05;
        let pending = W * H, step = 0;
        for (; step < 50000 && pending > 0; step++) {
            if (sim.length < RING && step % 6 === 0) {
                const exp = exposure(g);
                const score = function (c) { return exp[c] - sim.filter(function (t) { return t.color === c; }).length * 8 + Math.random() * 2; };
                let best = null, bs = -1e9;
                // zurückgestellte Laster zuerst prüfen, dann neue Laster je Farbe
                deferred.forEach(function (t) { const sc = score(t.color) + 1; if (sc > bs) { bs = sc; best = t; } });
                for (let c = 0; c < NCOL; c++) {
                    if (rem[c] <= 0) continue;
                    const sc = score(c);
                    if (sc > bs) { bs = sc; best = c; }
                }
                if (best !== null && (exp[typeof best === 'number' ? best : best.color] > 0 || sim.length === 0)) {
                    let t;
                    if (typeof best === 'number') {
                        const cap = Math.min(CAP, rem[best]);
                        rem[best] -= cap;
                        t = { color: best, cap: cap, load: 0 };
                    } else {
                        t = best;
                        deferred.splice(deferred.indexOf(t), 1);
                        seq.splice(seq.indexOf(t), 1);
                    }
                    t.u = -1; t.idle = 0;
                    seq.push(t); sim.push(t);
                }
            }
            for (let f = 0; f < FALL; f++) stepSand(g);
            for (const t of sim) {
                if (t.u < 0) { if (!entryFree(sim)) continue; t.u = ENTRY_U; }
                t.u = (t.u + SPEED / 60) % LOOP;
                t.idle++;
                absorb(g, t, ringXY(t.u), function () { pending--; t.idle = 0; });
            }
            for (let k = sim.length - 1; k >= 0; k--) {
                if (sim[k].load >= sim[k].cap) sim.splice(k, 1);
                else if (sim[k].idle > lap) deferred.push(sim.splice(k, 1)[0]);
            }
        }
        // falls der Probelauf nicht fertig wurde: restliche Mengen hinten anhängen
        deferred.forEach(function (t) { const j = seq.indexOf(t); if (j >= 0) seq.splice(j, 1); seq.push(t); });
        rem.forEach(function (n, c) { while (n > 0) { const cap = Math.min(CAP, n); seq.push({ color: c, cap: cap }); n -= cap; } });
        planStats = { trucks: seq.length, unfinished: pending, seconds: Math.round(step / 60) };
        return seq;
    }

    /* ---------- Laster ---------- */
    function onRoad() { return ring.filter(function (t) { return t.state !== 'leave'; }).length; }

    /* ---------- Parkplatz (wie im Päckchen-Spiel) ---------- */
    // Jeder Laster steht in eine Richtung und parkt nur aus, wenn der Weg bis zum Rand frei ist.
    // Neue Laster werden nie auf den Ausfahrweg eines schon stehenden Lasters gestellt – so lässt
    // sich der Parkplatz immer in der geplanten Reihenfolge räumen.
    function cellsOf(t) { const d = DIRS[t.dir]; return [[t.hx, t.hy], [t.hx - d[0], t.hy - d[1]]]; }
    function pathOf(t) {
        const d = DIRS[t.dir], out = [];
        let x = t.hx + d[0], y = t.hy + d[1];
        while (x >= 0 && y >= 0 && x < LOT_W && y < LOT_H) { out.push([x, y]); x += d[0]; y += d[1]; }
        return out;
    }
    function lotAt(x, y) {
        for (const t of lot) for (const c of cellsOf(t)) if (c[0] === x && c[1] === y) return t;
        return null;
    }
    function blockerOf(t) {
        const path = pathOf(t);
        for (let k = 0; k < path.length; k++) { const o = lotAt(path[k][0], path[k][1]); if (o && o !== t) return { t: o, steps: k }; }
        return null;
    }
    function placeTruck(t) {
        const taken = new Set(), onPath = new Set();
        lot.forEach(function (o) {
            cellsOf(o).forEach(function (c) { taken.add(c[0] + ',' + c[1]); });
            pathOf(o).forEach(function (c) { onPath.add(c[0] + ',' + c[1]); });
        });
        const cands = [];
        for (let y = 0; y < LOT_H; y++) for (let x = 0; x < LOT_W; x++) {
            Object.keys(DIRS).forEach(function (dir) {
                const d = DIRS[dir], tx = x - d[0], ty = y - d[1];
                if (tx < 0 || ty < 0 || tx >= LOT_W || ty >= LOT_H) return;
                const a = x + ',' + y, b = tx + ',' + ty;
                if (taken.has(a) || taken.has(b) || onPath.has(a) || onPath.has(b)) return;
                // etwas Knobelei: Plätze bevorzugen, deren Ausfahrt von anderen Lastern verstellt ist
                const probe = { hx: x, hy: y, dir: dir };
                const blocked = pathOf(probe).filter(function (c) { return taken.has(c[0] + ',' + c[1]); }).length;
                cands.push({ x: x, y: y, dir: dir, sc: (blocked ? 0.8 : 0) + Math.random() * 1.6 });
            });
        }
        if (!cands.length) return false;
        cands.sort(function (p, q) { return q.sc - p.sc; });
        const c = cands[Math.random() * Math.min(4, cands.length) | 0];
        t.hx = c.x; t.hy = c.y; t.dir = c.dir; t.state = 'lot'; t.pop = 0; t.bump = null;
        lot.push(t);
        return true;
    }
    // Nachschub: der Laster, dessen Farbe unten gerade am meisten gebraucht wird (sonst der nächste in der Reihe)
    function nextFromQueue() {
        if (!grid) return 0;
        const exp = exposure(grid);
        const busy = new Array(NCOL).fill(0);
        lot.concat(ring).forEach(function (t) { busy[t.color]++; });
        let best = 0, bs = -1e9;
        for (let k = 0; k < Math.min(queue.length, 40); k++) {
            const c = queue[k].color;
            const sc = exp[c] - busy[c] * 10 - k * 0.3;
            if (sc > bs) { bs = sc; best = k; }
        }
        return best;
    }
    function fillLot() {
        while (lot.length < LOT_FILL && queue.length) {
            const k = nextFromQueue();
            if (!placeTruck(queue[k])) break;
            queue.splice(k, 1);
        }
    }

    function launch(t) {
        if (t.state !== 'lot' || t.bump) return;
        const b = blockerOf(t);
        if (b) {
            // verstellt: kurz anfahren und zurückprallen
            t.bump = { time: 0, max: (b.steps + 0.25) * LC };
            intro.textContent = 'Dieser Laster ist zugeparkt – erst muss der Laster davor weg.';
            playBeep(140, 0.1);
            if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) { /* optional */ } }
            return;
        }
        if (onRoad() >= RING) { t.bump = { time: 0, max: 0.2 * LC }; ringFull(); return; }
        lot.splice(lot.indexOf(t), 1);
        t.state = 'drive'; t.route = buildRoute(t); t.dist = 0; t.speed = 0; t.u = -1; t.idle = 0;
        ring.push(t);
        playBeep(320 + t.color * 40, 0.06);
        fillLot();
        updateStats();
    }
    function ringFull() {
        flash = 0.6;
        intro.textContent = 'Es dürfen nur 3 Laster gleichzeitig fahren – warte, bis einer voll ist.';
        playBeep(150, 0.12);
    }
    function sendBack(t) {
        ring.splice(ring.indexOf(t), 1);
        t.state = 'queue'; t.u = -1; t.idle = 0;
        queue.splice(Math.min(2, queue.length), 0, t);
        fillLot();
        jams++;
        flash = 0.7;
        intro.textContent = 'Stau! Ein Laster hat nichts gefunden und fährt zurück auf den Parkplatz.';
        playBeep(150, 0.14);
    }

    function stepTrucks(dt) {
        for (const t of lot) {
            if (t.pop < 1) t.pop = Math.min(1, t.pop + dt * 3);
            if (t.bump) { t.bump.time += dt; if (t.bump.time > 0.34) t.bump = null; }
        }
        for (const t of ring) {
            if (t.state === 'drive') {
                // anfahren, dann zügig über die Zufahrt
                t.speed = Math.min(DRIVE_V, t.speed + DRIVE_V * dt * 2.5);
                t.dist += t.speed * dt;
                if (t.dist >= t.route.len) { t.dist = t.route.len; t.state = 'enter'; }
                continue;
            }
            if (t.state === 'enter') { if (!entryFree(ring)) continue; t.state = 'ring'; t.u = ENTRY_U; }
            if (t.state !== 'ring') continue;
            t.u = (t.u + SPEED * dt) % LOOP;
            absorb(grid, t, ringXY(t.u), function (i, v) {
                left--; t.idle = 0;
                if (particles.length < 400) particles.push({ x: i % W + 0.5, y: (i / W | 0) + 0.5, t: 0, truck: t, c: v >> 2 });
            });
            if (t.load >= t.cap) {
                const p = ringXY(t.u);
                t.state = 'leave'; t.fade = 0; t.lp = { x: p.x, y: p.y, a: p.a };
                playBeep(660, 0.09);
            }
        }
        for (const t of ring) if (t.state === 'leave') { t.fade += dt * 1.6; if (t.fade >= 1) t.state = 'gone'; }
        ring = ring.filter(function (t) { return t.state !== 'gone'; });
        // Stau: Findet ein Laster eine ganze Runde lang nichts, reiht er sich hinten wieder ein
        const rolling = ring.filter(function (t) { return t.state === 'ring'; });
        rolling.forEach(function (t) { t.idle = (t.idle || 0) + dt; });
        // Farbe gerade gar nicht unten → schon nach kurzer Zeit zurück
        if (++expTick % 30 === 0) expNow = exposure(grid);
        const lazy = rolling.filter(function (t) { return t.idle > Math.max(4, LAP_SEC * 1.6) || (t.idle > 3 && expNow && !expNow[t.color]); })
            .sort(function (a, b) { return b.idle - a.idle; })[0];
        if (lazy) sendBack(lazy);
        updateStats();
        if (left === 0 && state === 'play') win();
    }

    function updateStats() {
        stats.textContent = '🏖️ ' + Math.ceil(left / total * 100) + ' % · 🚚 ' + onRoad() + '/' + RING;
    }

    /* ---------- Bilder-Auswahl ---------- */
    function renderDots() {
        const box = document.getElementById('levelDots');
        box.innerHTML = '';
        LEVELS.forEach(function (L, i) {
            const b = document.createElement('button');
            b.type = 'button';
            const done = !!progress.done[i];
            b.className = 'dot' + (i === levelIndex ? ' current' : '') + (done ? ' done' : '');
            b.textContent = done ? '★ ' + (i + 1) : String(i + 1);
            b.setAttribute('aria-label', 'Bild ' + (i + 1) + ': ' + L.name + (done ? ', geschafft' : ''));
            b.disabled = !DEBUG && i > progress.unlocked;
            b.addEventListener('click', function () { if (i !== levelIndex || state !== 'play') startLevel(i); });
            box.appendChild(b);
        });
    }

    /* ---------- Ende ---------- */
    function fmtTime(sec) { const m = Math.floor(sec / 60), r = Math.round(sec % 60); return m + ':' + (r < 10 ? '0' : '') + r + ' Min'; }
    function win() {
        state = 'won';
        progress.done[levelIndex] = true;
        progress.unlocked = Math.max(progress.unlocked, Math.min(LEVELS.length - 1, levelIndex + 1));
        saveProgress();
        renderDots();
        intro.textContent = 'Geschafft! ' + LV.message.join(' ');
        if (window.celebrateWin) window.celebrateWin();
        const how = 'Kein Körnchen Sand mehr übrig – in ' + fmtTime(playTime) + (jams ? ' mit ' + jams + '× Stau.' : ' ganz ohne Stau!');
        const next = levelIndex + 1 < LEVELS.length ? levelIndex + 1 : -1;
        // erst das ganze Bild in Ruhe zeigen, dann der Dialog
        setTimeout(function () {
            if (next >= 0) showResult('🎉', 'Bild ' + (levelIndex + 1) + ' abgefahren!', how + ' Ein zweites Bild wartet schon.', '➜ Zu Bild ' + (next + 1), function () { startLevel(next); });
            else showResult('🏆', 'Alle Bilder geschafft!', how + ' Frohe Weihnachten!', '🏠 Zurück ins Elfenhaus', function () { location.href = './' + location.search; });
        }, 4200);
    }
    function showResult(e, t, txt, mainLabel, mainFn) {
        document.getElementById('resultEmoji').textContent = e;
        document.getElementById('resultTitle').textContent = t;
        document.getElementById('resultText').textContent = txt;
        const main = document.getElementById('resultMain');
        main.textContent = mainLabel;
        main.onclick = function () { closeResult(); mainFn(); };
        document.getElementById('resultModal').classList.add('open');
    }
    function closeResult() { document.getElementById('resultModal').classList.remove('open'); }

    /* ---------- Hinweis ---------- */
    function hint() {
        if (state !== 'play') return;
        const exp = exposure(grid);
        const fronts = lot.filter(function (t) { return !blockerOf(t); });
        let best = null, bs = 0;
        fronts.forEach(function (t) {
            const sc = exp[t.color] - ring.filter(function (r) { return r.color === t.color; }).length * 8;
            if (sc > bs) { bs = sc; best = t; }
        });
        if (best) { best.hintT = 1.5; intro.textContent = 'Dieser Laster findet unten gerade viel Sand in seiner Farbe.'; }
        else intro.textContent = 'Kein freier Laster passt gerade – park einen aus, um an die anderen zu kommen.';
    }

    /* ---------- Zeichnen ---------- */
    function resize() {
        if (!LV) return;
        const wrap = document.getElementById('stageWrap');
        const bw = wrap.clientWidth - 6, bh = wrap.clientHeight - 6;
        cs = Math.max(2, Math.min(bw / CW, bh / TOTAL_H));
        dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.style.width = Math.floor(CW * cs) + 'px';
        canvas.style.height = Math.floor(TOTAL_H * cs) + 'px';
        canvas.width = Math.floor(CW * cs * dpr);
        canvas.height = Math.floor(TOTAL_H * cs * dpr);
    }

    const ease = function (k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };

    /* ---------- Zufahrt: Weg vom Stellplatz bis auf die Ringstraße ---------- */
    function lotScale() { return 2 * LC * 0.9 / TL; }
    function buildRoute(t) {
        const d = DIRS[t.dir];
        const start = { x: LOT_X + (t.hx + 0.5 - d[0] * 0.5) * LC, y: LOT_Y + (t.hy + 0.5 - d[1] * 0.5) * LC };
        // 1) geradeaus aus der Lücke bis auf die Zufahrt
        const out = { x: d[0] ? (d[0] > 0 ? LXR : LXL) : start.x, y: d[1] ? (d[1] > 0 ? BYL : FY) : start.y };
        const wp = [start, out];
        // 2) außen herum bis zur Ecke links oben
        if (t.dir === 'right') wp.push({ x: LXR, y: FY });
        if (t.dir === 'down') wp.push({ x: LXL, y: BYL });
        wp.push({ x: LXL, y: FY });
        // 3) hoch zur Einmündung
        wp.push({ x: LXL, y: FY - LM * 0.6 });
        const pts = [];
        const r = ZW * 0.9;
        const push = function (q) { const l = pts[pts.length - 1]; if (!l || Math.hypot(q.x - l.x, q.y - l.y) > 0.05) pts.push(q); };
        push(wp[0]);
        for (let i = 1; i < wp.length - 1; i++) {
            const A = wp[i - 1], B = wp[i], C = wp[i + 1];
            const l1 = Math.hypot(B.x - A.x, B.y - A.y), l2 = Math.hypot(C.x - B.x, C.y - B.y);
            if (l1 < 0.01) continue;
            const rr = Math.min(r, l1 / 2, l2 / 2);
            const p1 = { x: B.x - (B.x - A.x) / l1 * rr, y: B.y - (B.y - A.y) / l1 * rr };
            const p2 = { x: B.x + (C.x - B.x) / (l2 || 1) * rr, y: B.y + (C.y - B.y) / (l2 || 1) * rr };
            push(p1);
            for (let k = 1; k <= 8; k++) { const u = k / 8, v = 1 - u; push({ x: v * v * p1.x + 2 * u * v * B.x + u * u * p2.x, y: v * v * p1.y + 2 * u * v * B.y + u * u * p2.y }); }
        }
        // sanftes S hinüber in die linke Kurve der Ringstraße
        const P0 = wp[wp.length - 1], P3 = MERGE, dy = P0.y - P3.y;
        const P1 = { x: P0.x, y: P0.y - dy * 0.5 }, P2 = { x: P3.x, y: P3.y + dy * 0.5 };
        for (let k = 0; k <= 12; k++) {
            const u = k / 12, v = 1 - u;
            push({ x: v * v * v * P0.x + 3 * v * v * u * P1.x + 3 * v * u * u * P2.x + u * u * u * P3.x,
                   y: v * v * v * P0.y + 3 * v * v * u * P1.y + 3 * v * u * u * P2.y + u * u * u * P3.y });
        }
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
        const exitLen = Math.hypot(out.x - start.x, out.y - start.y);
        return { pts: pts, cum: cum, len: cum[cum.length - 1], exitLen: exitLen, a0: d[2] };
    }
    function routeAt(R, dist) {
        const P = R.pts, C = R.cum;
        let i = 1;
        while (i < P.length - 1 && C[i] < dist) i++;
        const seg = C[i] - C[i - 1] || 1, k = Math.max(0, Math.min(1, (dist - C[i - 1]) / seg));
        const x = P[i - 1].x + (P[i].x - P[i - 1].x) * k, y = P[i - 1].y + (P[i].y - P[i - 1].y) * k;
        const a = Math.atan2(P[i].x - P[i - 1].x, -(P[i].y - P[i - 1].y));
        // beim Ausparken von Parkplatz- auf Straßengröße schrumpfen
        const f = Math.min(1, dist / Math.max(1, R.exitLen));
        return { x: x, y: y, a: a, scale: lotScale() + (1 - lotScale()) * ease(f) };
    }

    // Position in Canvas-Zellen
    function truckPos(t) {
        if (t.state === 'ring') { const p = ringXY(t.u); return { x: p.x + MS, y: p.y + MT, a: p.a }; }
        if (t.state === 'leave') {
            // fährt in Fahrtrichtung weiter und verblasst
            const d = t.fade * TL * 1.6;
            return { x: t.lp.x + MS + Math.sin(t.lp.a) * d, y: t.lp.y + MT - Math.cos(t.lp.a) * d, a: t.lp.a, fade: t.fade };
        }
        if (t.state === 'drive' || t.state === 'enter') return routeAt(t.route, t.dist);
        if (t.state === 'lot') {
            const d = DIRS[t.dir];
            let off = 0;
            if (t.bump) { const h = 0.17, b = t.bump; off = b.time < h ? b.max * b.time / h : Math.max(0, b.max * (1 - (b.time - h) / h)); }
            const cx = LOT_X + (t.hx + 0.5 - d[0] * 0.5) * LC + d[0] * off;
            const cy = LOT_Y + (t.hy + 0.5 - d[1] * 0.5) * LC + d[1] * off;
            const sc = 2 * LC * 0.9 / TL * (t.state === 'lot' ? 0.6 + 0.4 * ease(t.pop) : 1);
            return { x: cx, y: cy, a: d[2], scale: sc };
        }
        return null;
    }

    function drawTruck(t, p, alpha) {
        const sc = p.scale || 1;
        const s = cs * TL * sc / SP.h; // Sprite-Pixel → Bildschirm
        const fade = p.fade || 0;
        ctx.save();
        ctx.globalAlpha = alpha * (1 - fade);
        ctx.translate(p.x * cs, p.y * cs);
        ctx.rotate(p.a);
        ctx.scale(s, s);
        ctx.translate(-SP.w / 2, -SP.h / 2);
        if (t.hintT > 0) { ctx.shadowColor = '#fde047'; ctx.shadowBlur = 40 * (t.hintT % 0.5 < 0.25 ? 1 : 0.4); }
        const spr = sprites[t.color];
        if (spr) ctx.drawImage(spr, 0, 0);
        else { ctx.fillStyle = rgb(PAL[t.color]); ctx.fillRect(4, 4, SP.w - 8, SP.h - 8); }
        ctx.shadowBlur = 0;
        // Ladefläche in der Laster-Farbe, damit man die Farbe sofort erkennt
        const col = vivid(PAL[t.color]);
        ctx.fillStyle = rgb(col, 0.75);
        ctx.fillRect(SP.bx, SP.by, SP.bw, SP.bh);
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 3;
        ctx.strokeRect(SP.bx + 1.5, SP.by + 1.5, SP.bw - 3, SP.bh - 3);
        // Ladefläche füllt sich von hinten mit Sand (Körnung)
        const f = t.load / t.cap;
        if (f > 0) {
            const hh = SP.bh * f;
            ctx.fillStyle = rgb(PAL[t.color]);
            ctx.fillRect(SP.bx + 3, SP.by + SP.bh - hh, SP.bw - 6, hh - 3);
            ctx.fillStyle = 'rgba(0,0,0,.16)';
            for (let k = 0; k < 9; k++) ctx.fillRect(SP.bx + 4 + (k * 23) % (SP.bw - 10), SP.by + SP.bh - hh + ((k * 37) % Math.max(1, hh - 8)), 5, 5);
            ctx.fillStyle = 'rgba(255,255,255,.25)';
            ctx.fillRect(SP.bx + 3, SP.by + SP.bh - hh, SP.bw - 6, Math.min(6, hh));
        }
        ctx.restore();
        // Restmenge als Plakette, immer aufrecht (Mitte der Ladefläche)
        const off = (SP.by + SP.bh / 2 - SP.h / 2) * s;
        const bx = p.x * cs - Math.sin(p.a) * off, by = p.y * cs + Math.cos(p.a) * off;
        const r = Math.max(7, TWID * cs * 0.36 * Math.min(sc, 1.25));
        ctx.save();
        ctx.globalAlpha = alpha * (1 - fade);
        ctx.fillStyle = 'rgba(15,23,42,.82)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '800 ' + (r * 1.05) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(t.cap - t.load, bx, by + 0.5);
        ctx.restore();
    }

    function zufahrtPath() {
        ctx.beginPath();
        const s = cs;
        ctx.moveTo(LXL * s, BYL * s); ctx.lineTo(LXR * s, BYL * s); ctx.lineTo(LXR * s, FY * s); ctx.lineTo(LXL * s, FY * s); ctx.closePath();
        const P0 = { x: LXL, y: FY - LM * 0.6 }, dy = P0.y - MERGE.y;
        ctx.moveTo(LXL * s, FY * s); ctx.lineTo(P0.x * s, P0.y * s);
        ctx.bezierCurveTo(P0.x * s, (P0.y - dy * 0.5) * s, MERGE.x * s, (MERGE.y + dy * 0.5) * s, MERGE.x * s, MERGE.y * s);
    }
    function roadPath() {
        const s = cs;
        ctx.beginPath();
        ctx.moveTo(MS * s, (MT + LANE_TOP) * s);
        ctx.lineTo((MS + W) * s, (MT + LANE_TOP) * s);
        ctx.arc((MS + W) * s, (MT + LANE_TOP + RR) * s, RR * s, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(MS * s, (MT + LANE_BOT) * s);
        ctx.arc(MS * s, (MT + LANE_TOP + RR) * s, RR * s, Math.PI / 2, Math.PI * 1.5);
        ctx.closePath();
    }

    function draw(dt) {
        const s = cs;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0d241b'; ctx.fillRect(0, 0, CW * s, TOTAL_H * s);
        // Straße
        ctx.strokeStyle = flash > 0 ? 'rgb(' + (58 + flash * 90 | 0) + ',40,40)' : '#3a3f45';
        ctx.lineWidth = RW * s;
        roadPath(); ctx.stroke();
        ctx.strokeStyle = 'rgba(229,217,182,.4)'; ctx.lineWidth = 0.3 * s; ctx.setLineDash([2.2 * s, 1.8 * s]);
        roadPath(); ctx.stroke();
        ctx.setLineDash([]);
        // Zufahrt um den Parkplatz und Einmündung in die Ringstraße
        ctx.strokeStyle = '#3a3f45'; ctx.lineWidth = ZW * s; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        zufahrtPath(); ctx.stroke();
        ctx.strokeStyle = 'rgba(229,217,182,.3)'; ctx.lineWidth = 0.25 * s; ctx.setLineDash([1.6 * s, 1.6 * s]);
        zufahrtPath(); ctx.stroke();
        ctx.setLineDash([]); ctx.lineCap = 'butt';
        // Saug-Zone markieren
        ctx.fillStyle = 'rgba(253,230,138,.18)';
        ctx.fillRect(MS * s, (MT + H) * s, W * s, 0.35 * s);
        // Originalbild unter dem Sand: kommt beim Abtragen zum Vorschein, am Ende ganz
        const ox = MS * s, oy = MT * s;
        const ph = photo(LV);
        ctx.fillStyle = '#0d241b'; ctx.fillRect(ox, oy, W * s, H * s);
        if (ph.complete && ph.naturalWidth) {
            ctx.globalAlpha = 0.9 + 0.1 * reveal;
            ctx.drawImage(ph, ox, oy, W * s, H * s);
            ctx.globalAlpha = 1;
        }
        // Sandbild
        if (left > 0) {
            const d = img.data;
            for (let i = 0; i < W * H; i++) {
                const v = grid[i], o = i * 4;
                if (v < 0) { d[o + 3] = 0; continue; }
                const c = PAL[v >> 2], k = 0.92 + (v & 3) * 0.04;
                d[o] = Math.min(255, c[0] * k); d[o + 1] = Math.min(255, c[1] * k); d[o + 2] = Math.min(255, c[2] * k); d[o + 3] = 255;
            }
            pctx.putImageData(img, 0, 0);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(pic, ox, oy, W * s, H * s);
            ctx.imageSmoothingEnabled = true;
        }
        if (reveal > 0) {
            // goldener Rahmen um das fertige Bild
            ctx.strokeStyle = 'rgba(251,191,36,' + reveal + ')'; ctx.lineWidth = 0.6 * s;
            ctx.strokeRect(ox, oy, W * s, H * s);
        }
        // Infeld
        ctx.fillStyle = 'rgba(253,230,138,.6)'; ctx.font = '700 ' + Math.max(10, RR * 0.7 * s) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🚚 ' + onRoad() + ' / ' + RING + ' unterwegs', (MS + W / 2) * s, (MT + LANE_TOP + RR) * s);
        // Parkplatz
        ctx.fillStyle = '#2f3439';
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(LOT_X * s, LOT_Y * s, LOT_W * LC * s, LOT_H * LC * s, 1.5 * s) : ctx.rect(LOT_X * s, LOT_Y * s, LOT_W * LC * s, LOT_H * LC * s); ctx.fill();
        ctx.strokeStyle = 'rgba(229,217,182,.18)'; ctx.lineWidth = Math.max(1, 0.25 * s);
        for (let x = 1; x < LOT_W; x++) { ctx.beginPath(); ctx.moveTo((LOT_X + x * LC) * s, LOT_Y * s); ctx.lineTo((LOT_X + x * LC) * s, (LOT_Y + LOT_H * LC) * s); ctx.stroke(); }
        for (let y = 1; y < LOT_H; y++) { ctx.beginPath(); ctx.moveTo(LOT_X * s, (LOT_Y + y * LC) * s); ctx.lineTo((LOT_X + LOT_W * LC) * s, (LOT_Y + y * LC) * s); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(253,230,138,.55)'; ctx.lineWidth = Math.max(1.5, 0.35 * s); ctx.setLineDash([1.6 * s, 1.2 * s]);
        ctx.strokeRect(LOT_X * s, LOT_Y * s, LOT_W * LC * s, LOT_H * LC * s);
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(253,230,138,.6)'; ctx.font = '700 ' + Math.max(10, s * 1.8) + 'px system-ui';
        ctx.fillText('🅿️ Laster antippen zum Ausparken' + (queue.length ? ' · noch ' + queue.length + ' warten' : ''), CW * s / 2, BYL * s);
        // Laster: Parkplatz zuerst, dann die fahrenden obendrauf
        const order = lot.concat(ring);
        for (const t of order) {
            const p = truckPos(t);
            if (!p) continue;
            if (t.hintT > 0) t.hintT -= dt;
            drawTruck(t, p, 1);
        }
        // fliegende Körner
        for (const q of particles) {
            const tp = truckPos(q.truck);
            const tx = tp ? tp.x : CW / 2, ty = tp ? tp.y : MT + H;
            const k = Math.min(1, q.t / 0.2);
            const px = q.x + MS + (tx - q.x - MS) * k, py = q.y + MT + (ty - q.y - MT) * k;
            ctx.fillStyle = rgb(PAL[q.c]);
            ctx.fillRect(px * s - s * 0.5, py * s - s * 0.5, s, s);
        }
    }

    /* ---------- Schleife ---------- */
    function frame(now) {
        const dt = Math.min(0.05, (now - (lastT || now)) / 1000);
        lastT = now;
        if (state === 'play' || state === 'won') {
            acc += dt;
            while (acc > 1 / 60) { acc -= 1 / 60; for (let f = 0; f < FALL; f++) stepSand(grid); stepTrucks(1 / 60); if (state === 'play') playTime += 1 / 60; }
        }
        if (state === 'won' && reveal < 1) reveal = Math.min(1, reveal + dt / 1.2);
        particles.forEach(function (q) { q.t += dt; });
        particles = particles.filter(function (q) { return q.t < 0.2; });
        if (flash > 0) flash = Math.max(0, flash - dt * 0.8);
        draw(dt);
        requestAnimationFrame(frame);
    }

    /* ---------- Eingabe ---------- */
    canvas.addEventListener('pointerdown', function (e) {
        if (state !== 'play') return;
        const r = canvas.getBoundingClientRect();
        const x = (e.clientX - r.left) / cs, y = (e.clientY - r.top) / cs;
        const cx = Math.floor((x - LOT_X) / LC), cy = Math.floor((y - LOT_Y) / LC);
        if (cx < 0 || cy < 0 || cx >= LOT_W || cy >= LOT_H) return;
        const t = lotAt(cx, cy);
        if (t) launch(t);
    });

    /* ---------- Ton ---------- */
    function playBeep(f, len) {
        const a = window.__fx && window.__fx.getAudio && window.__fx.getAudio();
        if (!a) return;
        const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.08);
        o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + len + 0.1);
    }

    /* ---------- Knöpfe ---------- */
    const help = document.getElementById('helpModal');
    document.querySelectorAll('[data-close]').forEach(function (b) {
        b.addEventListener('click', function () { b.closest('.modal-backdrop').classList.remove('open'); });
    });
    document.getElementById('btnHelp').addEventListener('click', function () { help.classList.add('open'); });
    document.getElementById('btnRestart').addEventListener('click', function () { startLevel(levelIndex); });
    document.getElementById('btnHint').addEventListener('click', hint);
    document.getElementById('resultRetry').addEventListener('click', function () { closeResult(); startLevel(levelIndex); });
    window.addEventListener('resize', resize);
    // Anleitung beim ersten Öffnen des Türchens
    document.addEventListener('door-opened', function () {
        let seen = false;
        try { seen = localStorage.getItem('tuerchen14_hilfe') === '1'; } catch (e) { /* optional */ }
        if (!seen) {
            help.classList.add('open');
            try { localStorage.setItem('tuerchen14_hilfe', '1'); } catch (e) { /* optional */ }
        }
        resize();
    });

    // Test-Zugriff für automatisierte Prüfungen
    window.__t14 = {
        get state() { return state; }, get left() { return left; }, get time() { return playTime; }, get jams() { return jams; },
        get level() { return levelIndex; }, start: startLevel,
        lot: function () { return lot; }, queue: function () { return queue; }, isFree: function (t) { return !blockerOf(t); }, ring: function () { return ring; }, launch: function (t) { launch(t); },
        exposure: function () { return exposure(grid); }, RING: RING, plan: function () { return planStats; },
        onRoad: onRoad, clearAll: function () { grid.fill(-1); left = 0; }
    };

    // erstes noch nicht geschafftes Bild
    const first = progress.done[0] && !progress.done[1] && progress.unlocked >= 1 ? 1 : 0;
    startLevel(first);
    requestAnimationFrame(frame);
})();
