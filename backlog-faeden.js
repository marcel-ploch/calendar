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
    const glass = document.createElement('canvas');   // Ebene für die Glas-Fäden
    const gctx = glass.getContext('2d');

    let threads, occ, hearts, state, cs, dpr, lastT, dirty, moving, bumps, remaining;

    // Reduzierte, festliche Fadenfarben: jeder Faden bekommt eine davon (nächste zur Bildfarbe)
    const FARBEN = ['#f2e8d5', '#c8372d', '#2e7d4f', '#e3a73a', '#8c5f43'];
    const ABGLEICH = ['#f2e8d5', '#c8372d', '#2e7d4f', '#e3a73a', '#4a3226']; // zum Zuordnen der Bildfarben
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
        const F = ABGLEICH.map(hexToRgb);
        threads.forEach(function (t, id) {
            t.id = id;
            const sum = [0, 0, 0];
            t.cells.forEach(function (c) {
                occ[c[1] * W + c[0]] = id;
                const q = PAL[colorAt(c[0], c[1])];
                sum[0] += q[0]; sum[1] += q[1]; sum[2] += q[2];
            });
            const n = t.cells.length, m = [sum[0] / n, sum[1] / n, sum[2] / n];
            let best = 0, bd = 1e9;
            F.forEach(function (f, k) { const d = (f[0] - m[0]) ** 2 + (f[1] - m[1]) ** 2 + (f[2] - m[2]) ** 2; if (d < bd) { bd = d; best = k; } });
            t.col = FARBEN[best];
            t.dark = best === 4;
        });
        hearts = HEARTS;
        state = 'play';
        moving = []; bumps = [];
        remaining = threads.length;
        dirty = true;
        intro.textContent = 'Bild ' + (levelIndex + 1) + ' von ' + LEVELS.length + ': ' + LV.name + '. Drück auf einen Faden, die Lupe zeigt ihn – loslassen, und er gleitet hinaus.';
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
        canvas.width = cache.width = glass.width = Math.floor(W * cs * dpr);
        canvas.height = cache.height = glass.height = Math.floor(H * cs * dpr);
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

    // Fäden als Glas: helle Kante, getönter durchscheinender Kern; alle zusammen auf einer Ebene,
    // die dann halbdurchsichtig auf das Bild gelegt wird
    function drawThreads(c, items) {
        const s = cs;
        gctx.setTransform(1, 0, 0, 1, 0, 0);
        gctx.clearRect(0, 0, glass.width, glass.height);
        gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        gctx.lineCap = 'round'; gctx.lineJoin = 'round';
        const edge = Math.max(1.2, s * 0.08);
        items.forEach(function (it) {
            const pts = pathPoints(it.t, it.offset);
            const line = function (w) {
                gctx.lineWidth = w;
                gctx.beginPath();
                pts.forEach(function (p, i) { const x = (p[0] + 0.5) * s, y = (p[1] + 0.5) * s; if (i) gctx.lineTo(x, y); else gctx.moveTo(x, y); });
                if (pts.length === 1) gctx.lineTo((pts[0][0] + 0.5) * s + 0.01, (pts[0][1] + 0.5) * s);
                gctx.stroke();
            };
            gctx.strokeStyle = it.glow ? '#fde047' : '#ffffff';
            line(s * (it.glow ? 0.8 : 0.66));
            gctx.globalCompositeOperation = 'destination-out';
            line(s * 0.66 - edge * 2);
            gctx.globalCompositeOperation = 'source-over';
            gctx.globalAlpha = 0.85;
            gctx.strokeStyle = it.t.col;
            line(s * 0.66 - edge * 2);
            gctx.globalAlpha = 1;
        });
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = 0.7;
        c.drawImage(glass, 0, 0);
        c.restore();
        items.forEach(function (it) { drawHead(c, it.t, it.offset); });
    }
    function drawThread(c, t, offset, glow) { drawThreads(c, [{ t: t, offset: offset, glow: glow }]); }

    // Spitze: Dreieck in Fadenfarbe, darin ein heller Winkel (deckend, damit die Richtung klar bleibt)
    function drawHead(c, t, offset) {
        const s = cs;
        const p0 = pathPoints(t, offset)[0];
        const h = [(p0[0] + 0.5) * s, (p0[1] + 0.5) * s];
        const dx = t.dir[0], dy = t.dir[1];
        const tipX = h[0] + dx * s * 0.62, tipY = h[1] + dy * s * 0.62;
        const bx = h[0] - dx * s * 0.12, by = h[1] - dy * s * 0.12;
        c.fillStyle = t.col;
        c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = Math.max(1, s * 0.07); c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(tipX, tipY);
        c.lineTo(bx - dy * s * 0.44, by + dx * s * 0.44);
        c.lineTo(bx + dy * s * 0.44, by - dx * s * 0.44);
        c.closePath(); c.fill(); c.stroke();
        c.strokeStyle = t.dark ? '#f2e8d5' : '#1d2b24'; c.lineWidth = Math.max(1, s * 0.1); c.lineCap = 'round';
        const mx = h[0] + dx * s * 0.2, my = h[1] + dy * s * 0.2;
        c.beginPath();
        c.moveTo(mx - dx * s * 0.2 - dy * s * 0.2, my - dy * s * 0.2 + dx * s * 0.2);
        c.lineTo(mx, my);
        c.lineTo(mx - dx * s * 0.2 + dy * s * 0.2, my - dy * s * 0.2 - dx * s * 0.2);
        c.stroke();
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
        // ruhiger dunkler Untergrund unter den Fäden; das Bild zeigt sich erst, wenn Fäden weg sind
        // Milchglas: unter den Fäden liegt das Bild weichgezeichnet und leicht abgedunkelt
        cctx.save();
        cctx.beginPath();
        let any = false;
        for (let i = 0; i < W * H; i++) {
            const o = occ[i];
            if (o < 0 || busy.has(threads[o]) || threads[o].hintT > 0) continue;
            cctx.rect((i % W) * cs - 0.3, (i / W | 0) * cs - 0.3, cs + 0.6, cs + 0.6);
            any = true;
        }
        if (any) {
            cctx.clip();
            const ph = photo(LV);
            if (ph.complete && ph.naturalWidth) {
                cctx.filter = 'blur(' + Math.max(1, cs * 0.22) + 'px) saturate(1.2)';
                cctx.drawImage(ph, -cs, -cs, (W + 2) * cs, (H + 2) * cs);
                cctx.filter = 'none';
            }
            cctx.fillStyle = 'rgba(14,30,22,.22)';
            cctx.fillRect(0, 0, W * cs, H * cs);
        }
        cctx.restore();
        drawThreads(cctx, threads.filter(function (t) { return !t.removed && !busy.has(t) && !(t.hintT > 0); }).map(function (t) { return { t: t, offset: 0, glow: false }; }));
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
        // gezielter Faden: Rest abdunkeln, Faden leuchtet gelb
        if (aim && aim.id >= 0 && !threads[aim.id].removed) {
            const t = threads[aim.id];
            const strokePts = function (pts) {
                ctx.beginPath();
                pts.forEach(function (p, i) { const x = (p[0] + 0.5) * cs, y = (p[1] + 0.5) * cs; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
                if (pts.length === 1) ctx.lineTo((pts[0][0] + 0.5) * cs + 0.01, (pts[0][1] + 0.5) * cs);
                ctx.stroke();
            };
            ctx.fillStyle = 'rgba(5,12,9,.55)';
            ctx.fillRect(0, 0, W * cs, H * cs);
            ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            // Richtung bis zum Rand (neutral – verrät nicht, ob etwas im Weg ist)
            const h = t.cells[0];
            ctx.strokeStyle = 'rgba(255,255,255,.55)';
            ctx.lineWidth = Math.max(2, cs * 0.14); ctx.setLineDash([cs * 0.45, cs * 0.4]);
            strokePts([h, [h[0] + t.dir[0] * Math.max(W, H), h[1] + t.dir[1] * Math.max(W, H)]]);
            ctx.setLineDash([]);
            // ausgewählter Faden: gelber Schein, kräftig und deckend
            const pts = pathPoints(t, 0);
            ctx.save();
            ctx.shadowColor = 'rgba(253,224,71,.95)'; ctx.shadowBlur = cs * 1.6;
            ctx.strokeStyle = '#fde047'; ctx.lineWidth = cs * 1.0;
            strokePts(pts);
            ctx.restore();
            ctx.strokeStyle = t.col; ctx.lineWidth = cs * 0.66;
            strokePts(pts);
            drawHead(ctx, t, 0);
        }
        drawLoupe();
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
    // Faden unter dem Finger: nächstgelegene belegte Zelle (die Lupe zeigt genau, welche das ist)
    function pick(fx, fy) {
        let best = -1, bd = 1e9;
        for (let y = Math.floor(fy - 1.2); y <= fy + 1.2; y++) {
            for (let x = Math.floor(fx - 1.2); x <= fx + 1.2; x++) {
                if (!inside(x, y)) continue;
                const o = occ[y * W + x];
                if (o < 0) continue;
                let d = (x + 0.5 - fx) ** 2 + (y + 0.5 - fy) ** 2;
                if (d < bd) { bd = d; best = o; }
            }
        }
        return best;
    }

    /* ---------- Zielen mit Lupe: drücken → Faden leuchtet + Lupe, loslassen → ziehen ---------- */
    const LOUPE = 132, ZOOM = 2.4;
    const loupe = document.createElement('canvas');
    loupe.className = 'thread-loupe';
    Object.assign(loupe.style, {
        position: 'fixed', width: LOUPE + 'px', height: LOUPE + 'px', borderRadius: '50%',
        pointerEvents: 'none', display: 'none', zIndex: 50,
        border: '3px solid rgba(255,255,255,.85)', boxShadow: '0 8px 24px rgba(0,0,0,.45), inset 0 0 0 1px rgba(0,0,0,.2)',
        background: '#0d241b'
    });
    document.body.appendChild(loupe);
    const lctx = loupe.getContext('2d');
    canvas.style.touchAction = 'none';
    let aim = null; // { id, cx, cy, fx, fy }

    function aimAt(e) {
        const r = canvas.getBoundingClientRect();
        const fx = (e.clientX - r.left) / cs, fy = (e.clientY - r.top) / cs;
        const id = (fx >= -0.5 && fy >= -0.5 && fx <= W + 0.5 && fy <= H + 0.5) ? pick(fx, fy) : -1;
        aim = { id: id, cx: e.clientX, cy: e.clientY, fx: fx, fy: fy };
    }
    function drawLoupe() {
        if (!aim || aim.pointerType === 'mouse') { loupe.style.display = 'none'; return; }
        const d = window.devicePixelRatio || 1;
        if (loupe.width !== LOUPE * d) { loupe.width = loupe.height = LOUPE * d; }
        // über dem Finger, am Rand nach unten/seitlich ausweichen
        let lx = aim.cx - LOUPE / 2, ly = aim.cy - LOUPE - 46;
        if (ly < 8) ly = aim.cy + 46;
        lx = Math.max(8, Math.min(window.innerWidth - LOUPE - 8, lx));
        loupe.style.left = lx + 'px'; loupe.style.top = ly + 'px'; loupe.style.display = 'block';
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.fillStyle = '#0d241b'; lctx.fillRect(0, 0, loupe.width, loupe.height);
        const src = LOUPE / ZOOM * dpr;
        lctx.drawImage(canvas, aim.fx * cs * dpr - src / 2, aim.fy * cs * dpr - src / 2, src, src, 0, 0, loupe.width, loupe.height);
        // Fadenkreuz
        lctx.strokeStyle = 'rgba(255,255,255,.6)'; lctx.lineWidth = d;
        const m = loupe.width / 2;
        lctx.beginPath(); lctx.arc(m, m, 5 * d, 0, Math.PI * 2); lctx.stroke();
    }
    canvas.addEventListener('pointerdown', function (e) {
        if (state !== 'play') return;
        e.preventDefault();
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* optional */ }
        aimAt(e); aim.pointerType = e.pointerType;
    });
    canvas.addEventListener('pointermove', function (e) {
        if (!aim) return;
        const pt = aim.pointerType;
        aimAt(e); aim.pointerType = pt;
    });
    canvas.addEventListener('pointerup', function (e) {
        if (!aim) return;
        const pt = aim.pointerType;
        aimAt(e);
        const id = aim.id;
        aim = null; loupe.style.display = 'none';
        if (id >= 0 && state === 'play') tapThread(threads[id]);
    });
    canvas.addEventListener('pointercancel', function () { aim = null; loupe.style.display = 'none'; });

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
