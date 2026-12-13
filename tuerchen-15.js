/* =========================================================
   Türchen 15 – Fäden ziehen (zwei Bilder nacheinander)
   Das Bild ist aus Wollfäden gelegt. Ein angetippter Faden
   gleitet in Richtung seiner Spitze hinaus, wenn der Weg frei ist.
   Erzeugung „von außen nach innen“: Jeder Faden bekommt eine
   Spitze, deren Weg zum Rand nur über bereits entfernte Fäden
   führt – so ist jedes Bild garantiert lösbar.
   ========================================================= */
(function () {
    'use strict';
    const LEVELS = window.SANDBILD.faeden;
    const KEY = 'tuerchen15_stand';
    const DEBUG = new URLSearchParams(location.search).get('debug') === 'true';
    let LV, W, H, PAL;
    let levelIndex = 0, progress = loadProgress();
    const HEARTS = 5;
    const MIN_LEN = 6, MAX_LEN = 16;
    const SLIDE_SPEED = 38; // Zellen pro Sekunde
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const stats = document.getElementById('gameStats');
    const intro = document.getElementById('levelIntro');
    const cache = document.createElement('canvas');
    const cctx = cache.getContext('2d');

    let threads, occ, hearts, state, cs, dpr, lastT, dirty, moving, bumps, remaining;

    function hexToRgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
    function rgb(c, k) { k = k || 1; return 'rgb(' + Math.min(255, c[0] * k | 0) + ',' + Math.min(255, c[1] * k | 0) + ',' + Math.min(255, c[2] * k | 0) + ')'; }
    const photos = {};
    function photo(L) {
        if (!photos[L.photo]) { const im = new Image(); im.src = L.photo; photos[L.photo] = im; }
        return photos[L.photo];
    }
    LEVELS.forEach(photo);

    function loadProgress() {
        try { return Object.assign({ unlocked: 0, done: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
        catch (e) { return { unlocked: 0, done: [] }; }
    }
    function saveProgress() { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* optional */ } }
    const colorAt = function (x, y) { return parseInt(LV.data[y * W + x], 36); };
    const inside = function (x, y) { return x >= 0 && y >= 0 && x < W && y < H; };

    /* ---------- Fäden erzeugen ---------- */
    function generate() {
        const filled = new Uint8Array(W * H).fill(1);
        let count = W * H;
        const list = [];
        function rayClear(x, y, d) {
            x += d[0]; y += d[1];
            while (inside(x, y)) { if (filled[y * W + x]) return false; x += d[0]; y += d[1]; }
            return true;
        }
        function freeN(x, y) {
            let n = 0;
            for (const d of DIRS) { const a = x + d[0], b = y + d[1]; if (inside(a, b) && filled[b * W + a]) n++; }
            return n;
        }
        while (count > 0) {
            // mögliche Spitzen sammeln; bevorzugt Ecken mit Platz für einen geraden Hals,
            // damit keine einzelnen Zellen übrig bleiben (Warnsdorff-Prinzip)
            let cands = [];
            for (let i = 0; i < W * H; i++) {
                if (!filled[i]) continue;
                const x = i % W, y = i / W | 0;
                for (const d of DIRS) {
                    if (!rayClear(x, y, d)) continue;
                    const bx = x - d[0], by = y - d[1];
                    const neck = inside(bx, by) && filled[by * W + bx];
                    cands.push({ x: x, y: y, d: d, score: (neck ? 0 : 10) + freeN(x, y) + Math.random() * 1.5 });
                }
            }
            cands.sort(function (p, q) { return p.score - q.score; });
            cands = cands.slice(0, Math.max(1, cands.length / 6 | 0));
            const pickH = cands[Math.random() * cands.length | 0];
            const hx = pickH.x, hy = pickH.y, d = pickH.d;
            // Körper von der Spitze rückwärts wachsen lassen, immer zur Zelle mit den wenigsten freien Nachbarn
            const cells = [[hx, hy]];
            filled[hy * W + hx] = 0;
            const target = MIN_LEN + (Math.random() * (MAX_LEN - MIN_LEN + 1) | 0);
            let dir = [-d[0], -d[1]];
            while (cells.length < target) {
                const [tx, ty] = cells[cells.length - 1];
                let best = null, bs = 1e9;
                for (const nd of DIRS) {
                    const nx = tx + nd[0], ny = ty + nd[1];
                    if (!inside(nx, ny) || !filled[ny * W + nx]) continue;
                    if (cells.length === 1 && (nd[0] !== dir[0] || nd[1] !== dir[1])) continue; // gerader Hals hinter der Spitze
                    const straight = nd[0] === dir[0] && nd[1] === dir[1];
                    filled[ny * W + nx] = 0;
                    const sc = freeN(nx, ny) - (straight ? 0.8 : 0) + Math.random() * 1.2;
                    filled[ny * W + nx] = 1;
                    if (sc < bs) { bs = sc; best = nd; }
                }
                if (!best) break;
                dir = best;
                const nx = tx + dir[0], ny = ty + dir[1];
                cells.push([nx, ny]);
                filled[ny * W + nx] = 0;
            }
            count -= cells.length;
            list.push({ cells: cells, dir: d, removed: false });
        }
        return list;
    }

    function startLevel(i) {
        levelIndex = i;
        LV = LEVELS[i];
        W = LV.w; H = LV.h;
        PAL = LV.palette.map(hexToRgb);
        reset();
        resize();
        renderDots();
    }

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

    function reset() {
        threads = generate();
        occ = new Int16Array(W * H).fill(-1);
        threads.forEach(function (t, id) { t.id = id; t.cells.forEach(function (c) { occ[c[1] * W + c[0]] = id; }); });
        hearts = HEARTS;
        state = 'play';
        moving = []; bumps = [];
        remaining = threads.length;
        dirty = true;
        intro.textContent = 'Bild ' + (levelIndex + 1) + ' von ' + LEVELS.length + ': ' + LV.name + '. Tippe einen Faden an – er gleitet in Richtung seiner Spitze hinaus.';
        updateStats();
    }

    function blockerOf(t) {
        let [x, y] = t.cells[0];
        let steps = 0;
        x += t.dir[0]; y += t.dir[1];
        while (inside(x, y)) {
            const o = occ[y * W + x];
            if (o >= 0 && o !== t.id) return { id: o, steps: steps };
            x += t.dir[0]; y += t.dir[1]; steps++;
        }
        return null;
    }

    function tapThread(t) {
        if (t.removed || state !== 'play') return;
        if (bumps.some(function (b) { return b.t === t; })) return;
        const b = blockerOf(t);
        if (!b) {
            // frei: sofort aus dem Raster nehmen, Gleiten nur noch Animation
            t.removed = true; remaining--;
            t.cells.forEach(function (c) { occ[c[1] * W + c[0]] = -1; });
            const far = Math.max(W, H) + t.cells.length + 2;
            moving.push({ t: t, p: 0, far: far });
            dirty = true;
            playPluck(t);
            updateStats();
            if (remaining === 0) setTimeout(win, 500);
        } else {
            hearts--;
            bumps.push({ t: t, p: 0, max: Math.max(0.35, b.steps + 0.35), time: 0, blocker: threads[b.id] });
            dirty = true;
            playBump();
            if (navigator.vibrate) { try { navigator.vibrate(50); } catch (e) { /* optional */ } }
            updateStats();
            if (hearts <= 0) lose();
        }
    }

    function updateStats() {
        stats.textContent = '🧶 ' + remaining + ' Fäden · ' + '❤️'.repeat(Math.max(0, hearts)) + '🤍'.repeat(HEARTS - Math.max(0, hearts));
    }

    /* ---------- Ende ---------- */
    function win() {
        if (state !== 'play') return;
        state = 'won';
        progress.done[levelIndex] = true;
        progress.unlocked = Math.max(progress.unlocked, Math.min(LEVELS.length - 1, levelIndex + 1));
        saveProgress();
        renderDots();
        intro.textContent = 'Geschafft! ' + LV.message.join(' ');
        dirty = true;
        if (window.celebrateWin) window.celebrateWin();
        const lost = HEARTS - hearts;
        const how = lost ? 'Mit ' + lost + ' verlorenen ' + (lost === 1 ? 'Herz' : 'Herzen') + '.' : 'Ganz ohne Fehltipp!';
        const next = levelIndex + 1 < LEVELS.length ? levelIndex + 1 : -1;
        setTimeout(function () {
            if (next >= 0) showResult('🎉', 'Bild ' + (levelIndex + 1) + ' aufgeribbelt!', how + ' Ein zweites Bild wartet schon.', '➜ Zu Bild ' + (next + 1), function () { startLevel(next); });
            else showResult('🏆', 'Alle Bilder geschafft!', how + ' Frohe Weihnachten!', '🏠 Zurück ins Elfenhaus', function () { location.href = './' + location.search; });
        }, 4000);
    }
    function lose() {
        state = 'lost';
        setTimeout(function () {
            showResult('🧶', 'Verheddert!', 'Keine Herzen mehr. Schau genau, wohin die Spitzen zeigen.', '↺ Nochmal versuchen', function () { reset(); });
        }, 900);
    }
    function showResult(e, t, txt, mainLabel, mainFn) {
        document.getElementById('resultEmoji').textContent = e;
        document.getElementById('resultTitle').textContent = t;
        document.getElementById('resultText').textContent = txt;
        const main = document.getElementById('resultMain');
        main.textContent = mainLabel;
        main.onclick = function () { closeResult(); mainFn(); };
        document.getElementById('resultRetry').style.display = state === 'lost' ? 'none' : '';
        document.getElementById('resultModal').classList.add('open');
    }
    function closeResult() { document.getElementById('resultModal').classList.remove('open'); }
    function hint() {
        const free = threads.filter(function (t) { return !t.removed && !blockerOf(t); });
        if (!free.length) return;
        const t = free[Math.random() * free.length | 0];
        t.hintT = 1.6; dirty = true;
        intro.textContent = 'Dieser Faden kann raus.';
    }

    /* ---------- Zeichnen ---------- */
    function resize() {
        const wrap = document.getElementById('stageWrap');
        const bw = wrap.clientWidth - 6, bh = wrap.clientHeight - 6;
        cs = Math.max(4, Math.min(bw / W, bh / H));
        dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.style.width = Math.floor(W * cs) + 'px';
        canvas.style.height = Math.floor(H * cs) + 'px';
        canvas.width = cache.width = Math.floor(W * cs * dpr);
        canvas.height = cache.height = Math.floor(H * cs * dpr);
        dirty = true;
    }

    // Punkte entlang des verlängerten Pfads: Spitze voraus über den Strahl, Körper folgt
    function pathPoints(t, offset) {
        const n = t.cells.length;
        const pts = [];
        for (let k = 0; k < n; k++) {
            // Position k entlang Pfad: Index i = k - offset (negativ = auf dem Strahl vor der Spitze)
            const s = k - offset;
            if (s >= 0) {
                const i0 = Math.floor(s), f = s - i0;
                const a = t.cells[Math.min(n - 1, i0)], b = t.cells[Math.min(n - 1, i0 + 1)];
                pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, t.cells[k]]);
            } else {
                const h = t.cells[0];
                pts.push([h[0] - t.dir[0] * s, h[1] - t.dir[1] * s, t.cells[k]]);
            }
        }
        return pts;
    }

    function drawThread(c, t, offset, glow) {
        const s = cs;
        const pts = pathPoints(t, offset);
        const P = function (p) { return [(p[0] + 0.5) * s, (p[1] + 0.5) * s]; };
        c.lineCap = 'round'; c.lineJoin = 'round';
        // dunkle Kontur
        c.strokeStyle = glow ? 'rgba(253,224,71,.95)' : 'rgba(20,12,6,.55)';
        c.lineWidth = s * (glow ? 1.0 : 0.88);
        c.beginPath();
        pts.forEach(function (p, i) { const q = P(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); });
        if (pts.length === 1) { const q = P(pts[0]); c.lineTo(q[0] + 0.01, q[1]); }
        c.stroke();
        // farbige Wolle je Zelle
        c.lineWidth = s * 0.7;
        for (let i = 0; i < pts.length; i++) {
            const a = P(pts[i]), b = P(pts[Math.min(pts.length - 1, i + 1)]);
            const prev = P(pts[Math.max(0, i - 1)]);
            const col = PAL[colorAt(pts[i][2][0], pts[i][2][1])];
            c.strokeStyle = rgb(col);
            c.beginPath();
            c.moveTo((a[0] + prev[0]) / 2, (a[1] + prev[1]) / 2);
            c.lineTo(a[0], a[1]);
            c.lineTo((a[0] + b[0]) / 2 + 0.01, (a[1] + b[1]) / 2);
            c.stroke();
            // Glanz / Wollstreifen
            c.strokeStyle = rgb(col, 1.18);
            c.lineWidth = s * 0.1;
            c.beginPath();
            c.moveTo(a[0] - s * 0.16, a[1] - s * 0.16); c.lineTo(a[0] + s * 0.06, a[1] - s * 0.22);
            c.stroke();
            c.lineWidth = s * 0.7;
        }
        // Spitze
        const h = P(pts[0]);
        const dx = t.dir[0], dy = t.dir[1];
        // große weiße Pfeilspitze mit dunklem Rand: zeigt klar, wohin der Faden gleitet
        const tipX = h[0] + dx * s * 0.78, tipY = h[1] + dy * s * 0.78;
        const bxp = h[0] - dx * s * 0.18, byp = h[1] - dy * s * 0.18;
        c.fillStyle = '#fffaf0';
        c.strokeStyle = 'rgba(20,12,6,.85)'; c.lineWidth = Math.max(1, s * 0.11); c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(tipX, tipY);
        c.lineTo(bxp - dy * s * 0.46, byp + dx * s * 0.46);
        c.lineTo(bxp + dy * s * 0.46, byp - dx * s * 0.46);
        c.closePath(); c.fill(); c.stroke();
    }

    function drawBackground(c) {
        const s = cs;
        const g = c.createRadialGradient(W * s / 2, H * s / 2, 0, W * s / 2, H * s / 2, Math.max(W, H) * s * 0.7);
        g.addColorStop(0, '#2c5240'); g.addColorStop(1, '#0d241b');
        c.fillStyle = g; c.fillRect(0, 0, W * s, H * s);
        // Originalbild unter den Fäden: kommt beim Abräumen zum Vorschein, am Ende ganz
        const ph = photo(LV);
        if (ph.complete && ph.naturalWidth) {
            c.globalAlpha = state === 'won' ? 1 : 0.9;
            c.drawImage(ph, 0, 0, W * s, H * s);
            c.globalAlpha = 1;
        } else ph.onload = function () { dirty = true; };
        if (state === 'won') {
            c.strokeStyle = '#fbbf24'; c.lineWidth = Math.max(2, s * 0.25);
            c.strokeRect(0, 0, W * s, H * s);
        }
    }

    function redrawCache() {
        cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawBackground(cctx);
        const busy = new Set(bumps.map(function (b) { return b.t; }));
        // Untergrund je belegter Zelle in gedämpfter Bildfarbe, damit keine Lücken das Bild zerreißen
        for (let i = 0; i < W * H; i++) {
            const o = occ[i];
            if (o < 0 || busy.has(threads[o]) || threads[o].hintT > 0) continue;
            cctx.fillStyle = rgb(PAL[parseInt(LV.data[i], 36)], 0.5);
            cctx.fillRect((i % W) * cs - 0.3, (i / W | 0) * cs - 0.3, cs + 0.6, cs + 0.6);
        }
        threads.forEach(function (t) { if (!t.removed && !busy.has(t) && !(t.hintT > 0)) drawThread(cctx, t, 0, false); });
        dirty = false;
    }

    function draw(dt) {
        if (dirty) redrawCache();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(cache, 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        threads.forEach(function (t) {
            if (t.hintT > 0 && !t.removed) {
                t.hintT -= dt;
                drawThread(ctx, t, 0, t.hintT % 0.4 < 0.2);
                if (t.hintT <= 0) dirty = true;
            }
        });
        bumps.forEach(function (b) {
            drawThread(ctx, b.t, b.p, false);
            ctx.fillStyle = 'rgba(220,38,38,' + Math.max(0, 0.5 - b.time) + ')';
            const h = b.t.cells[0];
            ctx.beginPath(); ctx.arc((h[0] + 0.5 + b.t.dir[0] * b.p) * cs, (h[1] + 0.5 + b.t.dir[1] * b.p) * cs, cs * 0.9, 0, Math.PI * 2); ctx.fill();
        });
        moving.forEach(function (m) { drawThread(ctx, m.t, m.p, false); });
    }

    function frame(now) {
        const dt = Math.min(0.05, (now - (lastT || now)) / 1000);
        lastT = now;
        moving.forEach(function (m) { m.p += SLIDE_SPEED * dt * (1 + m.p / 20); });
        moving = moving.filter(function (m) { return m.p < m.far; });
        bumps.forEach(function (b) {
            b.time += dt;
            const half = 0.18;
            b.p = b.time < half ? b.max * (b.time / half) : Math.max(0, b.max * (1 - (b.time - half) / half));
        });
        const before = bumps.length;
        bumps = bumps.filter(function (b) { return b.time < 0.36; });
        if (bumps.length !== before) dirty = true;
        draw(dt);
        requestAnimationFrame(frame);
    }

    /* ---------- Eingabe ---------- */
    canvas.addEventListener('pointerdown', function (e) {
        if (state !== 'play') return;
        const r = canvas.getBoundingClientRect();
        const fx = (e.clientX - r.left) / cs, fy = (e.clientY - r.top) / cs;
        // nächstgelegene belegte Zelle im Umkreis von ~1 Zelle; ein freier Faden direkt daneben
        // gewinnt gegen einen blockierten, damit knappe Fehltipps kein Herz kosten
        let best = -1, bd = 1e9;
        const free = new Map();
        for (let y = Math.floor(fy - 1.2); y <= fy + 1.2; y++) {
            for (let x = Math.floor(fx - 1.2); x <= fx + 1.2; x++) {
                if (!inside(x, y)) continue;
                const o = occ[y * W + x];
                if (o < 0) continue;
                let d = (x + 0.5 - fx) ** 2 + (y + 0.5 - fy) ** 2;
                if (!free.has(o)) free.set(o, !blockerOf(threads[o]));
                if (!free.get(o)) d += 1.1;
                if (d < bd) { bd = d; best = o; }
            }
        }
        if (best >= 0) tapThread(threads[best]);
    });

    /* ---------- Ton ---------- */
    function tone(f1, f2, len, type, vol) {
        const a = window.__fx && window.__fx.getAudio && window.__fx.getAudio();
        if (!a) return;
        const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
        o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + len);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.05);
        o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + len + 0.08);
    }
    function playPluck(t) { tone(500 + colorAt(t.cells[0][0], t.cells[0][1]) * 30, 900, 0.12, 'triangle', 0.1); }
    function playBump() { tone(160, 70, 0.14, 'square', 0.08); }

    /* ---------- Knöpfe ---------- */
    document.querySelectorAll('[data-close]').forEach(function (b) {
        b.addEventListener('click', function () { b.closest('.modal-backdrop').classList.remove('open'); });
    });
    document.getElementById('btnHelp').addEventListener('click', function () { document.getElementById('helpModal').classList.add('open'); });
    document.getElementById('btnRestart').addEventListener('click', function () { reset(); });
    document.getElementById('btnHint').addEventListener('click', hint);
    document.getElementById('resultRetry').addEventListener('click', function () { closeResult(); reset(); });
    window.addEventListener('resize', resize);
    // Anleitung beim ersten Öffnen des Türchens
    document.addEventListener('door-opened', function () {
        let seen = false;
        try { seen = localStorage.getItem('tuerchen15_hilfe') === '1'; } catch (e) { /* optional */ }
        if (!seen) {
            document.getElementById('helpModal').classList.add('open');
            try { localStorage.setItem('tuerchen15_hilfe', '1'); } catch (e) { /* optional */ }
        }
        resize();
    });

    // Test-Zugriff für automatisierte Prüfungen
    window.__t15 = {
        get state() { return state; }, get remaining() { return remaining; }, get count() { return threads.length; },
        get level() { return levelIndex; }, start: startLevel,
        solveStep: function () { const t = threads.find(function (x) { return !x.removed && !blockerOf(x); }); if (t) tapThread(t); return !!t; },
        freeCount: function () { return threads.filter(function (x) { return !x.removed && !blockerOf(x); }).length; }
    };

    // erstes noch nicht geschafftes Bild
    startLevel(progress.done[0] && !progress.done[1] && progress.unlocked >= 1 ? 1 : 0);
    requestAnimationFrame(frame);
})();
