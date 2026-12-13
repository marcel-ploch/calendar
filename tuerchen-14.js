/* =========================================================
   Türchen 14 – Sand-Laster
   Das Bild ist Sand. Laster drehen auf einer Ringstraße Runden
   um das Bild und saugen Sand ihrer Farbe an, wo er an die Straße
   grenzt: unten, an den Seiten und oben an der Sandoberfläche.
   Auf den Ring passen nur 5 Laster. Zwei Bilder nacheinander.
   Die Laster sind die Sprites aus Türchen 11, eingefärbt.
   ========================================================= */
(function () {
    'use strict';
    const LEVELS = window.SANDBILD.sand;
    const KEY = 'tuerchen14_stand';
    const RING = 5;            // Laster gleichzeitig auf dem Ring
    const LANES = 3;           // Warteschlangen
    const QUEUE_ROWS = 3;      // sichtbare Laster je Warteschlange
    const LAP_SEC = 5.2;       // Sekunden pro Runde
    const QSCALE = 1.5;        // Laster in der Warteschlange größer zeichnen
    const PARAMS = new URLSearchParams(location.search);
    const DEBUG = PARAMS.get('debug') === 'true';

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
    let LV, W, H, PAL, NCOL, CAP, TL, TWID, RW, R, M, LB, LS, LOOP, SPEED, GAP, INTAKE, CW, QUEUE_Y, QUEUE_ROW_H, TOTAL_H, img;
    let levelIndex = 0, progress = loadProgress();
    let grid, total, left, trucks, lanes, ring, particles, state, cs, dpr, lastT, acc = 0, flash, playTime, planStats;
    let expTick = 0, expNow = null, jams = 0;
    let baseSprite = null, sprites = [];

    function hexToRgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
    function rgb(c, k) { k = k || 1; return 'rgb(' + Math.min(255, c[0] * k | 0) + ',' + Math.min(255, c[1] * k | 0) + ',' + Math.min(255, c[2] * k | 0) + ')'; }

    function loadProgress() {
        try { return Object.assign({ unlocked: 0, done: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
        catch (e) { return { unlocked: 0, done: [] }; }
    }
    function saveProgress() { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* optional */ } }

    /* ---------- Laster-Sprites einfärben ---------- */
    function buildSprites() {
        if (!baseSprite) return;
        sprites = PAL.map(function (col) {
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
        CW = W + 14;
        TL = Math.max(7, CW * 0.1);               // Laster-Länge
        TWID = TL * SP.w / SP.h;                  // Laster-Breite
        RW = TWID + 2;                            // Fahrbahnbreite
        R = RW / 2 + 0.6;                         // Fahrbahnmitte vom Bildrand
        M = R + RW / 2 + 0.8;                     // Rand um das Bild
        CW = W + 2 * M;
        LB = W + 2 * R; LS = H + 2 * R;
        LOOP = 2 * (LB + LS);
        SPEED = LOOP / LAP_SEC;
        GAP = TL + 1.6;
        INTAKE = Math.round(TL * 0.4);
        QUEUE_ROW_H = TL * QSCALE + 1.2;
        QUEUE_Y = M + H + M + 3.5;
        TOTAL_H = QUEUE_Y + QUEUE_ROWS * QUEUE_ROW_H;
        pic.width = W; pic.height = H;
        img = pctx.createImageData(W, H);
        buildSprites();
        resize();
    }

    /* ---------- Ring-Geometrie (Bildkoordinaten) ---------- */
    // unten nach rechts → rechts hoch → oben nach links → links runter
    function ringXY(u) {
        if (u < LB) return { x: -R + u, y: H + R, side: 'b' };
        u -= LB;
        if (u < LS) return { x: W + R, y: H + R - u, side: 'r' };
        u -= LS;
        if (u < LB) return { x: W + R - u, y: -R, side: 't' };
        u -= LB;
        return { x: -R, y: -R + u, side: 'l' };
    }

    /** Lässt einen Laster an Position p Sand seiner Farbe aus g ansaugen. */
    function absorb(g, t, p, onTake) {
        const cx = Math.round(p.x - 0.5), cy = Math.round(p.y - 0.5);
        for (let k = -INTAKE; k <= INTAKE && t.load < t.cap; k++) {
            let i = -1;
            if (p.side === 'b') { const x = cx + k; if (x >= 0 && x < W) i = (H - 1) * W + x; }
            else if (p.side === 't') { const x = cx + k; if (x >= 0 && x < W) for (let y = 0; y < H; y++) if (g[y * W + x] >= 0) { i = y * W + x; break; } }
            else if (p.side === 'r') { const y = cy + k; if (y >= 0 && y < H) for (let x = W - 1; x >= 0; x--) if (g[y * W + x] >= 0) { i = y * W + x; break; } }
            else { const y = cy + k; if (y >= 0 && y < H) for (let x = 0; x < W; x++) if (g[y * W + x] >= 0) { i = y * W + x; break; } }
            if (i < 0) continue;
            const v = g[i];
            if (v >= 0 && (v >> 2) === t.color) { g[i] = -1; t.load++; if (onTake) onTake(i, v); }
        }
    }

    function exposure(g) {
        const exp = new Array(NCOL).fill(0);
        const add = function (i) { if (i >= 0 && g[i] >= 0) exp[g[i] >> 2]++; };
        for (let x = 0; x < W; x++) {
            add((H - 1) * W + x);
            for (let y = 0; y < H; y++) if (g[y * W + x] >= 0) { add(y * W + x); break; }
        }
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) if (g[y * W + x] >= 0) { add(y * W + x); break; }
            for (let x = W - 1; x >= 0; x--) if (g[y * W + x] >= 0) { add(y * W + x); break; }
        }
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
            if (t.u < GAP || t.u > LOOP - GAP) return false;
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
        lanes = [[], [], []];
        list.forEach(function (t, k) { t.state = 'queue'; t.load = 0; t.u = -1; t.idle = 0; lanes[k % LANES].push(t); });
        trucks = list;
        ring = [];
        particles = [];
        state = 'play';
        flash = 0; jams = 0; playTime = 0; expNow = null;
        intro.textContent = 'Bild ' + (i + 1) + ' von ' + LEVELS.length + ': ' + LV.name + '. Tippe einen Laster an – er fährt ums Bild und saugt Sand in seiner Farbe an.';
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
        for (; step < 40000 && pending > 0; step++) {
            if (sim.length < RING && step % 6 === 0) {
                const exp = exposure(g);
                const score = function (c) { return exp[c] - sim.filter(function (t) { return t.color === c; }).length * 15 + Math.random() * 4; };
                let best = null, bs = -1e9;
                // zurückgestellte Laster zuerst prüfen, dann neue Laster je Farbe
                deferred.forEach(function (t) { const sc = score(t.color) + 2; if (sc > bs) { bs = sc; best = t; } });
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
            stepSand(g);
            for (const t of sim) {
                if (t.u < 0) { if (!entryFree(sim)) continue; t.u = 0; }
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
        rem.forEach(function (n, c) { while (n > 0) { const cap = Math.min(CAP, n); seq.push({ color: c, cap: cap }); n -= cap; } });
        planStats = { trucks: seq.length, unfinished: pending, seconds: Math.round(step / 60) };
        return seq;
    }

    /* ---------- Laster ---------- */
    function launch(t) {
        if (ring.length >= RING) { ringFull(); return; }
        for (const l of lanes) { const j = l.indexOf(t); if (j >= 0) l.splice(j, 1); }
        t.state = 'enter'; t.u = -1; t.idle = 0;
        ring.push(t);
        playBeep(320 + t.color * 40, 0.06);
        updateStats();
    }
    function ringFull() {
        flash = 0.6;
        intro.textContent = 'Der Ring ist voll – warte, bis ein Laster voll ist und wegfährt.';
        playBeep(150, 0.12);
    }
    function sendBack(t) {
        ring.splice(ring.indexOf(t), 1);
        let best = lanes[0];
        lanes.forEach(function (l) { if (l.length < best.length) best = l; });
        t.state = 'queue'; t.u = -1; t.idle = 0;
        best.push(t);
        jams++;
        flash = 0.7;
        intro.textContent = 'Stau! Ein Laster hat nichts gefunden und stellt sich hinten wieder an.';
        playBeep(150, 0.14);
    }

    function stepTrucks(dt) {
        for (const t of ring) {
            if (t.state === 'enter') { if (!entryFree(ring)) continue; t.state = 'ring'; t.u = 0; }
            if (t.state !== 'ring') continue;
            t.u = (t.u + SPEED * dt) % LOOP;
            absorb(grid, t, ringXY(t.u), function (i, v) {
                left--; t.idle = 0;
                if (particles.length < 400) particles.push({ x: i % W + 0.5, y: (i / W | 0) + 0.5, t: 0, truck: t, c: v >> 2 });
            });
            if (t.load >= t.cap) { t.state = 'leave'; t.fade = 0; t.lp = ringXY(t.u); playBeep(660, 0.09); }
        }
        for (const t of ring) if (t.state === 'leave') { t.fade += dt * 2.2; if (t.fade >= 1) t.state = 'gone'; }
        ring = ring.filter(function (t) { return t.state !== 'gone'; });
        // Stau: Findet ein Laster eine ganze Runde lang nichts, reiht er sich hinten wieder ein
        const rolling = ring.filter(function (t) { return t.state === 'ring'; });
        rolling.forEach(function (t) { t.idle = (t.idle || 0) + dt; });
        // Farbe gar nicht mehr erreichbar → schon nach kurzer Zeit zurück
        if (++expTick % 30 === 0) expNow = exposure(grid);
        const lazy = rolling.filter(function (t) { return t.idle > LAP_SEC * 1.05 || (t.idle > 1.5 && expNow && !expNow[t.color]); })
            .sort(function (a, b) { return b.idle - a.idle; })[0];
        if (lazy) sendBack(lazy);
        updateStats();
        if (left === 0 && state === 'play') win();
    }

    function updateStats() {
        stats.textContent = '🏖️ ' + Math.ceil(left / total * 100) + ' % · 🔄 ' + ring.length + '/' + RING;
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
        intro.textContent = 'Geschafft! Das ganze Bild ist abgefahren.';
        if (window.celebrateWin) window.celebrateWin();
        const how = 'Kein Körnchen Sand mehr übrig – in ' + fmtTime(playTime) + (jams ? ' mit ' + jams + '× Stau.' : ' ganz ohne Stau!');
        const next = levelIndex + 1 < LEVELS.length ? levelIndex + 1 : -1;
        setTimeout(function () {
            if (next >= 0) showResult('🎉', 'Bild ' + (levelIndex + 1) + ' abgefahren!', how + ' Ein zweites Bild wartet schon.', '➜ Zu Bild ' + (next + 1), function () { startLevel(next); });
            else showResult('🏆', 'Alle Bilder geschafft!', how + ' Frohe Weihnachten!', '🏠 Zurück ins Elfenhaus', function () { location.href = './' + location.search; });
        }, 2600);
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
        const fronts = lanes.map(function (l) { return l[0]; }).filter(Boolean);
        let best = null, bs = 0;
        fronts.forEach(function (t) {
            const sc = exp[t.color] - ring.filter(function (r) { return r.color === t.color; }).length * 15;
            if (sc > bs) { bs = sc; best = t; }
        });
        if (best) { best.hintT = 1.5; intro.textContent = 'Dieser Laster findet gerade viel Sand in seiner Farbe.'; }
        else intro.textContent = 'Gerade passt keiner gut – warte, bis die Laster auf dem Ring Platz schaffen.';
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

    const ANGLE = { b: Math.PI / 2, r: 0, t: -Math.PI / 2, l: Math.PI };

    // Position in Canvas-Zellen
    function truckPos(t) {
        if (t.state === 'ring') { const p = ringXY(t.u); return { x: p.x + M, y: p.y + M, a: ANGLE[p.side] }; }
        if (t.state === 'leave') return { x: t.lp.x + M, y: t.lp.y + M, a: ANGLE[t.lp.side], fade: t.fade };
        if (t.state === 'enter') return null;
        for (let l = 0; l < LANES; l++) {
            const j = lanes[l].indexOf(t);
            if (j >= 0) return { x: (l + 0.5) * CW / LANES, y: QUEUE_Y + (j + 0.5) * QUEUE_ROW_H, a: 0, depth: j, scale: QSCALE };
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
        ctx.scale(s * (1 + fade * 0.5), s * (1 + fade * 0.5));
        ctx.translate(-SP.w / 2, -SP.h / 2);
        if (t.hintT > 0) { ctx.shadowColor = '#fde047'; ctx.shadowBlur = 40 * (t.hintT % 0.5 < 0.25 ? 1 : 0.4); }
        const spr = sprites[t.color];
        if (spr) ctx.drawImage(spr, 0, 0);
        else { ctx.fillStyle = rgb(PAL[t.color]); ctx.fillRect(4, 4, SP.w - 8, SP.h - 8); }
        ctx.shadowBlur = 0;
        // leere Ladefläche zart in der Laster-Farbe, damit man die Farbe sofort erkennt
        ctx.fillStyle = rgb(PAL[t.color]);
        ctx.globalAlpha *= 0.45;
        ctx.fillRect(SP.bx, SP.by, SP.bw, SP.bh);
        ctx.globalAlpha /= 0.45;
        // Ladefläche füllt sich von hinten mit Sand
        const f = t.load / t.cap;
        if (f > 0) {
            const hh = SP.bh * f;
            ctx.fillStyle = rgb(PAL[t.color]);
            ctx.fillRect(SP.bx, SP.by + SP.bh - hh, SP.bw, hh);
            ctx.fillStyle = 'rgba(0,0,0,.14)';
            for (let k = 0; k < 9; k++) ctx.fillRect(SP.bx + (k * 23) % SP.bw, SP.by + SP.bh - hh + ((k * 37) % Math.max(1, hh - 6)), 5, 5);
            ctx.fillStyle = 'rgba(255,255,255,.22)';
            ctx.fillRect(SP.bx, SP.by + SP.bh - hh, SP.bw, Math.min(6, hh));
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

    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        if (h <= 0 || w <= 0) return;
        r = Math.min(r, w / 2, h / 2);
        ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }

    function draw(dt) {
        const s = cs;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0d241b'; ctx.fillRect(0, 0, CW * s, TOTAL_H * s);
        // Ringstraße
        ctx.strokeStyle = flash > 0 ? 'rgb(' + (58 + flash * 90 | 0) + ',40,40)' : '#3a3f45';
        ctx.lineWidth = RW * s;
        roundRect((M - R) * s, (M - R) * s, (W + 2 * R) * s, (H + 2 * R) * s, R * s); ctx.stroke();
        ctx.strokeStyle = 'rgba(229,217,182,.45)'; ctx.lineWidth = 0.35 * s; ctx.setLineDash([2.5 * s, 2 * s]);
        const e = R + RW / 2 - 0.5;
        roundRect((M - e) * s, (M - e) * s, (W + 2 * e) * s, (H + 2 * e) * s, e * s); ctx.stroke();
        ctx.setLineDash([]);
        // verborgene Botschaft unter dem Sand
        const ox = M * s, oy = M * s;
        const g = ctx.createRadialGradient(ox + W * s / 2, oy + H * s / 2, 0, ox + W * s / 2, oy + H * s / 2, Math.max(W, H) * s * 0.7);
        g.addColorStop(0, '#2c5240'); g.addColorStop(1, '#0d241b');
        ctx.fillStyle = g; ctx.fillRect(ox, oy, W * s, H * s);
        ctx.fillStyle = '#fde68a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const fs = Math.min(W * s / 6.5, H * s / 4.2);
        LV.message.forEach(function (m, i) {
            const want = i === 1 ? fs : fs * 0.75;
            ctx.font = '800 ' + want + 'px Georgia, serif';
            const k = Math.min(1, W * s * 0.88 / ctx.measureText(m).width);
            ctx.font = '800 ' + want * k + 'px Georgia, serif';
            ctx.fillText(m, ox + W * s / 2, oy + H * s / 2 + (i - 1) * fs * 1.15);
        });
        // Sandbild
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
        // Einfahrt markieren
        ctx.fillStyle = 'rgba(253,230,138,.85)'; ctx.font = '800 ' + RW * 0.7 * s + 'px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('➜', (M - R) * s, (M + H + R) * s);
        // Warteschlangen
        ctx.fillStyle = 'rgba(253,230,138,.6)'; ctx.font = '700 ' + Math.max(10, s * 1.9) + 'px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('Warteschlange – vorderste antippen · Ring ' + ring.length + '/' + RING, CW * s / 2, (QUEUE_Y - 1.6) * s);
        for (const t of trucks) {
            if (t.state === 'gone' || t.state === 'enter') continue;
            const p = truckPos(t);
            if (!p || (p.depth != null && p.depth >= QUEUE_ROWS)) continue;
            if (t.hintT > 0) t.hintT -= dt;
            drawTruck(t, p, p.depth ? 0.6 - p.depth * 0.15 : 1);
        }
        // fliegende Körner
        for (const q of particles) {
            const tp = truckPos(q.truck);
            const tx = tp ? tp.x : CW / 2, ty = tp ? tp.y : M;
            const k = Math.min(1, q.t / 0.2);
            const px = q.x + M + (tx - q.x - M) * k, py = q.y + M + (ty - q.y - M) * k;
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
            while (acc > 1 / 60) { acc -= 1 / 60; stepSand(grid); stepTrucks(1 / 60); if (state === 'play') playTime += 1 / 60; }
        }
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
        if (y < QUEUE_Y - 3) return;
        const l = Math.max(0, Math.min(LANES - 1, Math.floor(x / (CW / LANES))));
        if (lanes[l][0]) launch(lanes[l][0]);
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
        lanes: function () { return lanes; }, ring: function () { return ring; }, launch: function (t) { launch(t); },
        exposure: function () { return exposure(grid); }, RING: RING, plan: function () { return planStats; },
        clearAll: function () { grid.fill(-1); left = 0; }
    };

    // erstes noch nicht geschafftes Bild
    const first = progress.done[0] && !progress.done[1] && progress.unlocked >= 1 ? 1 : 0;
    startLevel(first);
    requestAnimationFrame(frame);
})();
