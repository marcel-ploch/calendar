/**
 * Türchen 5 – Geschenke-Verladung
 *
 * Lastwagen stehen auf einem verschneiten Parkplatz (Draufsicht). Antippen: Ist der Weg nach vorne frei,
 * fährt der Lastwagen über die Ringstraße an eine freie Laderampe. Die Geschenke auf dem Förderband werden
 * der Reihe nach in den Lastwagen ihrer Farbe geladen. Volle Lastwagen fahren los.
 *
 * Jedes Level wird aus einem festen Startwert erzeugt und ist garantiert lösbar:
 *  - Lastwagen werden so platziert, dass es eine Ausfahr-Reihenfolge gibt (umgekehrte Platzierungsreihenfolge).
 *  - Die Geschenke-Reihenfolge entsteht aus einer Simulation genau einer solchen Lösung.
 */
(function () {
    'use strict';

    /* ---------- Geometrie (Einheit u = eine Parkplatz-Zelle) ---------- */
    const COLS = 6;
    const ROWS = 7;
    const LOT_X = 0.8;
    const LOT_Y = 4.75;
    const TOP_LANE = 4.35;
    const LEFT_LANE = 0.42;
    const RIGHT_LANE = 7.18;
    const BOTTOM_LANE = 12.18;
    const BAY_X = [1.55, 3.05, 4.55, 6.05];
    const BAY_TOP = 1.35;
    const BELT_Y = 0.78;
    const BELT_FRONT_X = 0.75;
    const BELT_STEP = 0.58;
    const BELT_VISIBLE = 9;
    const SPEED = 8.5; // u pro Sekunde

    const SIZES = {
        2: { cap: 8, name: 'kleiner' },
        3: { cap: 16, name: 'großer' },
        4: { cap: 20, name: 'langer' }
    };

    const COLORS = {
        rot: { c: '#d62f2f', d: '#931b1b', name: 'rot' },
        gruen: { c: '#1f9d55', d: '#12623a', name: 'grün' },
        blau: { c: '#2f6fd6', d: '#1d4790', name: 'blau' },
        gold: { c: '#f2b71f', d: '#a97a08', name: 'gold' },
        lila: { c: '#8b4fd1', d: '#5a2f91', name: 'lila' }
    };
    const COLOR_ORDER = ['rot', 'gruen', 'blau', 'gold', 'lila'];

    const LEVELS = [
        { n: 6, colors: 3, active: 2, weights: [0.5, 0.35, 0.15], seed: 1205 },
        { n: 9, colors: 4, active: 3, weights: [0.4, 0.38, 0.22], seed: 51225 },
        { n: 11, colors: 5, active: 3, weights: [0.36, 0.4, 0.24], seed: 241205 }
    ];

    const LEVEL_KEY = 'tuerchen5_level';
    const HELP_KEY = 'tuerchen5_hilfe_gesehen';

    /* ---------- Zufall mit Startwert ---------- */
    function mulberry32(a) {
        return function () {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /* ---------- Parkplatz-Logik ---------- */
    const DIRS = {
        up: { dx: 0, dy: -1, a: 0 },
        right: { dx: 1, dy: 0, a: 90 },
        down: { dx: 0, dy: 1, a: 180 },
        left: { dx: -1, dy: 0, a: 270 }
    };

    function cellsOf(t) {
        const out = [];
        const vertical = t.dir === 'up' || t.dir === 'down';
        for (let i = 0; i < t.L; i++) out.push(vertical ? [t.col, t.row + i] : [t.col + i, t.row]);
        return out;
    }

    /** Zellen vor dem Lastwagen bis zum Rand des Parkplatzes */
    function pathOf(t) {
        const out = [];
        if (t.dir === 'up') for (let r = t.row - 1; r >= 0; r--) out.push([t.col, r]);
        if (t.dir === 'down') for (let r = t.row + t.L; r < ROWS; r++) out.push([t.col, r]);
        if (t.dir === 'left') for (let c = t.col - 1; c >= 0; c--) out.push([c, t.row]);
        if (t.dir === 'right') for (let c = t.col + t.L; c < COLS; c++) out.push([c, t.row]);
        return out;
    }

    function makeGrid() {
        const g = [];
        for (let r = 0; r < ROWS; r++) g.push(new Array(COLS).fill(null));
        return g;
    }

    function firstBlocker(t, grid) {
        const p = pathOf(t);
        for (let i = 0; i < p.length; i++) {
            const o = grid[p[i][1]][p[i][0]];
            if (o && o !== t) return o;
        }
        return null;
    }

    function pickWeighted(rng, weights) {
        const x = rng();
        let acc = 0;
        for (let i = 0; i < weights.length; i++) {
            acc += weights[i];
            if (x < acc) return i + 2;
        }
        return 2 + weights.length - 1;
    }

    function generateLevel(cfg) {
        for (let attempt = 0; attempt < 400; attempt++) {
            const rng = mulberry32(cfg.seed + attempt * 7919);
            const grid = makeGrid();
            const trucks = [];
            const dirs = Object.keys(DIRS);
            for (let i = 0; i < cfg.n; i++) {
                let placed = false;
                for (let tries = 0; tries < 400 && !placed; tries++) {
                    const L = pickWeighted(rng, cfg.weights);
                    const dir = dirs[Math.floor(rng() * 4)];
                    const vertical = dir === 'up' || dir === 'down';
                    const maxC = vertical ? COLS - 1 : COLS - L;
                    const maxR = vertical ? ROWS - L : ROWS - 1;
                    const t = { L: L, dir: dir, col: Math.floor(rng() * (maxC + 1)), row: Math.floor(rng() * (maxR + 1)) };
                    const cells = cellsOf(t);
                    if (cells.some(function (c) { return grid[c[1]][c[0]]; })) continue;
                    if (firstBlocker(t, grid)) continue; // beim Platzieren muss der Weg frei sein → lösbar
                    cells.forEach(function (c) { grid[c[1]][c[0]] = t; });
                    trucks.push(t);
                    placed = true;
                }
                if (!placed) break;
            }
            if (trucks.length < cfg.n) continue;

            // Farben: jede Farbe mindestens einmal
            const palette = COLOR_ORDER.slice(0, cfg.colors);
            const colorList = palette.slice();
            while (colorList.length < trucks.length) colorList.push(palette[Math.floor(rng() * palette.length)]);
            for (let i = colorList.length - 1; i > 0; i--) {
                const j = Math.floor(rng() * (i + 1));
                const tmp = colorList[i]; colorList[i] = colorList[j]; colorList[j] = tmp;
            }
            trucks.forEach(function (t, i) { t.id = i; t.color = colorList[i]; t.cap = SIZES[t.L].cap; });

            // eine zufällige gültige Ausfahr-Reihenfolge
            const g2 = makeGrid();
            trucks.forEach(function (t) { cellsOf(t).forEach(function (c) { g2[c[1]][c[0]] = t; }); });
            const left = trucks.slice();
            const order = [];
            while (left.length) {
                const free = left.filter(function (t) { return !firstBlocker(t, g2); });
                const t = free[Math.floor(rng() * free.length)];
                order.push(t.id);
                cellsOf(t).forEach(function (c) { g2[c[1]][c[0]] = null; });
                left.splice(left.indexOf(t), 1);
            }

            // Geschenke-Reihenfolge aus genau dieser Lösung simulieren
            const queue = [];
            const active = [];
            const pending = order.slice();
            while (pending.length || active.length) {
                while (active.length < cfg.active && pending.length) {
                    const t = trucks[pending.shift()];
                    active.push({ color: t.color, rem: t.cap });
                }
                const a = active[Math.floor(rng() * active.length)];
                const k = Math.min(a.rem, 1 + Math.floor(rng() * 3));
                for (let i = 0; i < k; i++) queue.push(a.color);
                a.rem -= k;
                if (!a.rem) active.splice(active.indexOf(a), 1);
            }
            return { trucks: trucks, queue: queue, order: order };
        }
        throw new Error('Level konnte nicht erzeugt werden');
    }

    /* ---------- Darstellung ---------- */
    let u = 50;
    const SVG_W = 40;
    const svgH = function (L) { return Math.round(SVG_W * (L - 0.12) / 0.82); };
    const truckW = function () { return 0.82; };
    const truckH = function (L) { return L - 0.12; };
    const bayScale = function (L) { return Math.min(1, 2.4 / truckH(L)); };
    const bayCenterY = function (L) { return BAY_TOP + 0.22 + truckH(L) * bayScale(L) / 2; };

    function slotLayout(L, cap) {
        const H = svgH(L);
        const top = 34;
        const inner = H - top - 3;
        const rows = cap / 2;
        const sh = inner / rows;
        const out = [];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < 2; c++) out.push({ x: 4 + c * 16.5, y: top + r * sh + 0.8, w: 15, h: sh - 1.6 });
        }
        return out;
    }

    function truckSVG(t) {
        const H = svgH(t.L);
        const col = COLORS[t.color];
        const wheels = [];
        const axles = [10, H - 22];
        if (t.L >= 3) axles.push(H - 40);
        if (t.L >= 4) axles.push(H * 0.55);
        axles.forEach(function (y) {
            wheels.push('<rect x="-3" y="' + y + '" width="5" height="12" rx="2" fill="#111827"/>');
            wheels.push('<rect x="38" y="' + y + '" width="5" height="12" rx="2" fill="#111827"/>');
        });
        const slots = slotLayout(t.L, t.cap).map(function (s, i) {
            const cx = s.x + s.w / 2;
            const cy = s.y + s.h / 2;
            return '<rect class="slot" x="' + s.x + '" y="' + s.y.toFixed(2) + '" width="' + s.w + '" height="' + s.h.toFixed(2) + '" rx="1.6" fill="#aeb9c8"/>' +
                '<g class="slot-gift" data-i="' + i + '">' +
                '<rect x="' + s.x + '" y="' + s.y.toFixed(2) + '" width="' + s.w + '" height="' + s.h.toFixed(2) + '" rx="1.6" fill="' + col.c + '" stroke="' + col.d + '" stroke-width=".8"/>' +
                '<path d="M' + cx + ' ' + s.y.toFixed(2) + 'v' + s.h.toFixed(2) + 'M' + s.x + ' ' + cy.toFixed(2) + 'h' + s.w + '" stroke="#fff7d6" stroke-width="1.6"/>' +
                '</g>';
        }).join('');
        const gid = 'cab' + t.id + '_' + level;
        return '<svg viewBox="0 0 ' + SVG_W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
            '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/>' +
            '<stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>' +
            wheels.join('') +
            // Höhe/Seitenwände (2,5D): versetzter dunkler Körper unter Aufbau und Führerhaus
            '<rect x="2.6" y="32" width="40" height="' + (H - 29) + '" rx="3" fill="#2b3340" opacity=".55"/>' +
            '<rect x="3.5" y="4" width="37" height="26" rx="8" fill="' + col.d + '"/>' +
            // Ladefläche (offener Container, leicht erhöht wirkend)
            '<rect x="0" y="29" width="40" height="' + (H - 29) + '" rx="3" fill="#e6ebf2"/>' +
            '<rect x="0" y="29" width="3" height="' + (H - 29) + '" fill="#ffffff" opacity=".8"/>' +
            '<rect x="37" y="29" width="3" height="' + (H - 29) + '" fill="#9aa6b6"/>' +
            '<rect x="0" y="29" width="40" height="3.2" fill="' + col.c + '"/>' +
            '<rect x="0" y="' + (H - 3) + '" width="40" height="3" fill="' + col.d + '"/>' +
            '<rect x="3" y="32.5" width="34" height="' + (H - 35.5) + '" rx="1.5" fill="#c3ccd8"/>' +
            slots +
            // Kupplung
            '<rect x="14" y="25" width="12" height="5" fill="#374151"/>' +
            // Führerhaus
            '<rect x="1.5" y="1" width="37" height="26" rx="8" fill="' + col.c + '"/>' +
            '<rect x="1.5" y="1" width="37" height="26" rx="8" fill="url(#' + gid + ')"/>' +
            '<rect x="5" y="4.5" width="30" height="8" rx="3" fill="#1e293b"/>' +
            '<path d="M8 6 L14 6 L11 11 L6 11Z" fill="#fff" opacity=".35"/>' +
            '<path d="M6 17 q7 -5 15 -1 q8 -4 13 1 q2 5 -3 7 h-22 q-5 -2 -3 -7z" fill="#f8fbff"/>' +
            '<circle cx="7" cy="1.8" r="1.8" fill="#fff4b0"/><circle cx="33" cy="1.8" r="1.8" fill="#fff4b0"/>' +
            '<rect x="-2" y="9" width="3.5" height="5" rx="1" fill="' + col.d + '"/><rect x="38.5" y="9" width="3.5" height="5" rx="1" fill="' + col.d + '"/>' +
            '</svg>';
    }

    function tf(x, y, a, s) {
        const w = truckW() * u;
        return 'translate(' + (x * u - w / 2).toFixed(2) + 'px,' + (y * u).toFixed(2) + 'px) rotate(' + a + 'deg) scale(' + (s || 1) + ')';
    }

    function lotCenter(t) {
        const vertical = t.dir === 'up' || t.dir === 'down';
        return vertical ?
            { x: LOT_X + t.col + 0.5, y: LOT_Y + t.row + t.L / 2 } :
            { x: LOT_X + t.col + t.L / 2, y: LOT_Y + t.row + 0.5 };
    }

    /* ---------- Spielzustand ---------- */
    const board = document.getElementById('board');
    let level = 0;
    let state = null;
    let giftSeq = 0;

    function el(tag, cls, parent) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (parent) parent.appendChild(e);
        return e;
    }

    function buildStatic() {
        board.innerHTML = '';
        const shop = el('div', 'workshop', board);
        el('div', 'belt', shop);
        const door = el('div', 'workshop-door', shop);
        door.id = 'beltCount';
        const lights = el('div', 'lights-row', board);
        ['#f87171', '#fde047', '#4ade80', '#60a5fa', '#f472b6', '#fde047', '#4ade80', '#f87171', '#60a5fa', '#f472b6', '#fde047', '#4ade80'].forEach(function (c, i) {
            const b = el('i', '', lights);
            b.style.background = c;
            b.style.boxShadow = '0 0 6px ' + c;
            b.style.animationDelay = (i % 3) * 0.7 + 's';
        });
        BAY_X.forEach(function (x, i) {
            const b = el('div', 'bay', board);
            b.style.left = 'calc(var(--u) * ' + x + ')';
            b.style.top = 'calc(var(--u) * ' + BAY_TOP + ')';
            el('span', '', b).textContent = 'Rampe ' + (i + 1);
        });
        el('div', 'road', board);
        const lot = el('div', 'lot', board);
        lot.style.left = 'calc(var(--u) * ' + LOT_X + ')';
        lot.style.top = 'calc(var(--u) * ' + LOT_Y + ')';
        lot.style.width = 'calc(var(--u) * ' + COLS + ')';
        lot.style.height = 'calc(var(--u) * ' + ROWS + ')';
        [['🎄', 0.08, 2.2], ['🎄', 7.05, 2.2], ['⛄', 0.05, 3.0]].forEach(function (d) {
            const e = el('span', 'deco', board);
            e.textContent = d[0];
            e.style.left = 'calc(var(--u) * ' + d[1] + ')';
            e.style.top = 'calc(var(--u) * ' + d[2] + ')';
        });
    }

    function startLevel(n) {
        level = n;
        try { localStorage.setItem(LEVEL_KEY, String(n)); } catch (e) { /* optional */ }
        const data = generateLevel(LEVELS[n]);
        buildStatic();
        const grid = makeGrid();
        state = {
            trucks: data.trucks.map(function (t) {
                return { id: t.id, L: t.L, dir: t.dir, col: t.col, row: t.row, color: t.color, cap: t.cap, fill: 0, incoming: 0, next: 0, st: 'lot', bay: -1, el: null };
            }),
            queue: data.queue.map(function (c) { return { id: ++giftSeq, color: c, el: null }; }),
            order: data.order,
            grid: grid,
            bays: [null, null, null, null],
            total: data.queue.length,
            loaded: 0,
            driving: 0,
            flying: 0,
            over: false,
            pumpTimer: null,
            firstMove: n === 0
        };
        state.trucks.forEach(function (t) {
            cellsOf(t).forEach(function (c) { grid[c[1]][c[0]] = t; });
            const b = el('button', 'truck', board);
            b.type = 'button';
            b.innerHTML = truckSVG(t);
            b.setAttribute('aria-label', SIZES[t.L].name + ' Lastwagen, ' + COLORS[t.color].name + ', ' + t.cap + ' Plätze');
            b.addEventListener('click', function () { tap(t); });
            t.el = b;
        });
        if (state.firstMove) {
            const h = el('div', 'board-hint', board);
            h.id = 'boardHint';
            h.textContent = '👆 Tippe einen Lastwagen an';
        }
        document.getElementById('levelTag').textContent = 'Level ' + (n + 1) + ' / ' + LEVELS.length;
        layout();
        renderBelt(true);
        updateProgress();
    }

    function placeTruck(t) {
        const w = truckW() * u;
        const h = truckH(t.L) * u;
        t.el.style.width = w + 'px';
        t.el.style.height = h + 'px';
        t.el.style.marginTop = (-h / 2) + 'px';
        if (t.st === 'lot') {
            const c = lotCenter(t);
            t.el.style.transform = tf(c.x, c.y, DIRS[t.dir].a, 1);
        } else if (t.st === 'bay') {
            t.el.style.transform = tf(BAY_X[t.bay], bayCenterY(t.L), 0, bayScale(t.L));
        }
    }

    function layout() {
        const wrap = document.getElementById('boardWrap');
        const availW = Math.max(240, wrap.clientWidth);
        const availH = Math.max(380, window.innerHeight - 175);
        u = Math.max(30, Math.min(availW / 7.6, availH / 12.65, 72));
        board.style.setProperty('--u', u + 'px');
        if (!state) return;
        state.trucks.forEach(function (t) { if (t.el && t.st !== 'driving' && t.st !== 'gone') placeTruck(t); });
        renderBelt(true);
    }

    /* ---------- Förderband ---------- */
    function giftEl(g) {
        const e = el('div', 'gift', board);
        e.style.setProperty('--c', COLORS[g.color].c);
        e.style.setProperty('--cd', COLORS[g.color].d);
        return e;
    }

    function beltPos(i) {
        return { x: BELT_FRONT_X + i * BELT_STEP, y: BELT_Y };
    }

    function renderBelt(instant) {
        const q = state.queue;
        for (let i = 0; i < q.length; i++) {
            const g = q[i];
            if (i >= BELT_VISIBLE) {
                if (g.el) { g.el.remove(); g.el = null; }
                continue;
            }
            const p = beltPos(i);
            if (!g.el) {
                g.el = giftEl(g);
                // kommt aus der Werkstatt-Tür
                g.el.style.transition = 'none';
                g.el.style.transform = 'translate(' + (6.6 * u) + 'px,' + (p.y * u) + 'px) scale(.4)';
                void g.el.offsetWidth;
                g.el.style.transition = instant ? 'none' : '';
            }
            g.el.style.transform = 'translate(' + (p.x * u) + 'px,' + (p.y * u) + 'px)';
        }
        const rest = Math.max(0, q.length - BELT_VISIBLE);
        const door = document.getElementById('beltCount');
        if (door) door.innerHTML = rest ? '<small>🎁</small>+' + rest : '🎁';
    }

    function updateProgress() {
        document.getElementById('progressTag').textContent = '🎁 ' + state.loaded + ' / ' + state.total;
    }

    /* ---------- Klang ---------- */
    function audio() {
        return window.__fx && window.__fx.getAudio ? window.__fx.getAudio() : null;
    }

    function tone(type, f1, f2, dur, vol, delay) {
        const ctx = audio();
        if (!ctx) return;
        const t = ctx.currentTime + (delay || 0) + 0.01;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f1, t);
        if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + dur + 0.05);
    }

    const sfx = {
        plop: function () { tone('sine', 660 + Math.random() * 220, 1250, 0.09, 0.05); },
        thud: function () { tone('triangle', 150, 60, 0.14, 0.25); },
        go: function () { tone('square', 220, 330, 0.18, 0.03); },
        horn: function () { tone('square', 392, 0, 0.16, 0.035); tone('square', 494, 0, 0.22, 0.035, 0.18); }
    };

    /* ---------- Hinweis ---------- */
    let toastTimer = null;
    function toast(text) {
        const t = document.getElementById('gameToast');
        t.textContent = text;
        t.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
    }

    /* ---------- Antippen eines Lastwagens ---------- */
    function restartAnim(e, cls) {
        e.classList.remove(cls);
        void e.offsetWidth;
        e.classList.add(cls);
        setTimeout(function () { e.classList.remove(cls); }, 750);
    }

    function tap(t) {
        if (!state || state.over || t.st !== 'lot') return;
        audio();
        const blocker = firstBlocker(t, state.grid);
        if (blocker) {
            sfx.thud();
            restartAnim(t.el, 'bump');
            restartAnim(blocker.el, 'blocker');
            if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) { /* optional */ } }
            return;
        }
        const bay = state.bays.indexOf(null);
        if (bay < 0) {
            sfx.thud();
            restartAnim(t.el, 'bump');
            toast('🚧 Alle Rampen sind belegt – warte, bis ein Lastwagen voll ist.');
            return;
        }
        const hint = document.getElementById('boardHint');
        if (hint) hint.remove();

        state.bays[bay] = t;
        t.bay = bay;
        cellsOf(t).forEach(function (c) { state.grid[c[1]][c[0]] = null; });
        t.st = 'driving';
        state.driving++;
        t.el.classList.add('driving');
        sfx.go();
        drive(t, routeToBay(t, bay), function () {
            t.st = 'bay';
            state.driving--;
            t.el.classList.remove('driving');
            t.el.classList.add('in-bay');
            placeTruck(t);
            pump();
        });
    }

    function unwrap(prev, target) {
        let a = target;
        while (a - prev > 180) a -= 360;
        while (a - prev < -180) a += 360;
        return a;
    }

    function routeToBay(t, bay) {
        const c = lotCenter(t);
        const pts = [{ x: c.x, y: c.y, a: DIRS[t.dir].a, s: 1 }];
        function go(x, y, heading) {
            const last = pts[pts.length - 1];
            if (heading !== undefined) {
                const na = unwrap(last.a, heading);
                if (na !== last.a) pts.push({ x: last.x, y: last.y, a: na, s: last.s, turn: true });
            }
            const l2 = pts[pts.length - 1];
            pts.push({ x: x, y: y, a: l2.a, s: l2.s });
        }
        const bx = BAY_X[bay];
        if (t.dir === 'up') {
            go(c.x, TOP_LANE);
        } else if (t.dir === 'down') {
            go(c.x, BOTTOM_LANE);
            const side = c.x < LOT_X + COLS / 2 ? LEFT_LANE : RIGHT_LANE;
            go(side, BOTTOM_LANE, side === LEFT_LANE ? 270 : 90);
            go(side, TOP_LANE, 0);
        } else if (t.dir === 'left') {
            go(LEFT_LANE, c.y);
            go(LEFT_LANE, TOP_LANE, 0);
        } else {
            go(RIGHT_LANE, c.y);
            go(RIGHT_LANE, TOP_LANE, 0);
        }
        const cur = pts[pts.length - 1];
        if (Math.abs(bx - cur.x) > 0.01) go(bx, TOP_LANE, bx > cur.x ? 90 : 270);
        go(bx, bayCenterY(t.L), 0);
        pts[pts.length - 1].s = bayScale(t.L);
        return pts;
    }

    function drive(t, pts, done) {
        let total = 0;
        const dist = [0];
        for (let i = 1; i < pts.length; i++) {
            const d = pts[i].turn ? 0.45 : Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
            total += d;
            dist.push(total);
        }
        const frames = pts.map(function (p, i) {
            const f = { transform: tf(p.x, p.y, p.a, p.s), offset: total ? dist[i] / total : i / (pts.length - 1) };
            if (p.opacity !== undefined) f.opacity = p.opacity;
            return f;
        });
        if (frames[0].opacity === undefined && frames[frames.length - 1].opacity !== undefined) frames[0].opacity = 1;
        const anim = t.el.animate(frames, { duration: Math.max(500, total / SPEED * 1000), easing: 'ease-in-out', fill: 'forwards' });
        anim.onfinish = function () {
            t.el.style.transform = frames[frames.length - 1].transform;
            anim.cancel();
            done();
        };
    }

    /* ---------- Beladen ---------- */
    function setBelt(on) {
        board.classList.toggle('belt-on', on);
    }

    function pump() {
        if (state.pumpTimer || state.over) return;
        step();
    }

    function step() {
        state.pumpTimer = null;
        if (!state.queue.length) { setBelt(false); return; }
        const color = state.queue[0].color;
        const t = state.bays.find(function (b) { return b && b.st === 'bay' && b.color === color && b.fill + b.incoming < b.cap; });
        if (!t) {
            setBelt(false);
            setTimeout(checkStuck, 700);
            return;
        }
        setBelt(true);
        const g = state.queue.shift();
        t.incoming++;
        state.flying++;
        flyGift(g, t, t.next++);
        renderBelt(false);
        state.pumpTimer = setTimeout(step, 150);
    }

    function flyGift(g, t, slotIndex) {
        if (!g.el) g.el = giftEl(g);
        const e = g.el;
        e.classList.add('flying');
        const slot = slotLayout(t.L, t.cap)[slotIndex];
        const k = truckW() / SVG_W; // u pro SVG-Einheit
        const s = bayScale(t.L);
        const H = svgH(t.L);
        const tx = BAY_X[t.bay] + (slot.x + slot.w / 2 - SVG_W / 2) * k * s;
        const ty = bayCenterY(t.L) + (slot.y + slot.h / 2 - H / 2) * k * s;
        const from = beltPos(0);
        const mid = { x: (from.x + tx) / 2, y: Math.min(from.y, ty) - 0.6 };
        const anim = e.animate([
            { transform: 'translate(' + from.x * u + 'px,' + from.y * u + 'px) scale(1)' },
            { transform: 'translate(' + mid.x * u + 'px,' + mid.y * u + 'px) scale(1.15) rotate(12deg)', offset: 0.5 },
            { transform: 'translate(' + tx * u + 'px,' + ty * u + 'px) scale(.62)' }
        ], { duration: 420, easing: 'ease-in' });
        anim.onfinish = function () {
            e.remove();
            g.el = null;
            const gift = t.el.querySelector('.slot-gift[data-i="' + slotIndex + '"]');
            if (gift) gift.classList.add('on');
            t.incoming--;
            t.fill++;
            state.flying--;
            state.loaded++;
            updateProgress();
            sfx.plop();
            if (t.fill === t.cap) depart(t);
            else if (!state.pumpTimer) pump();
        };
    }

    function depart(t) {
        state.bays[t.bay] = null;
        t.st = 'leaving';
        t.el.classList.add('driving');
        sfx.horn();
        const bx = BAY_X[t.bay];
        const pts = [
            { x: bx, y: bayCenterY(t.L), a: 0, s: bayScale(t.L) },
            { x: bx, y: TOP_LANE, a: 0, s: 1 },
            { x: bx, y: TOP_LANE, a: 90, s: 1, turn: true },
            { x: 8.6, y: TOP_LANE, a: 90, s: 1, opacity: 1 },
            { x: 9.6, y: TOP_LANE, a: 90, s: 1, opacity: 0 }
        ];
        setTimeout(function () {
            drive(t, pts, function () {
                t.st = 'gone';
                t.el.remove();
                checkWin();
                pump();
            });
        }, 250);
        pump();
    }

    function checkStuck() {
        if (!state || state.over || state.pumpTimer || state.driving || state.flying || !state.queue.length) return;
        const color = state.queue[0].color;
        const full = state.bays.every(function (b) { return b && b.st === 'bay'; });
        const match = state.bays.some(function (b) { return b && b.color === color; });
        if (full && !match) {
            state.over = true;
            setTimeout(function () { openModal('loseModal'); }, 400);
        }
    }

    function checkWin() {
        if (state.over || state.queue.length) return;
        if (!state.trucks.every(function (t) { return t.st === 'gone'; })) return;
        state.over = true;
        const last = level === LEVELS.length - 1;
        setTimeout(function () {
            document.getElementById('winEmoji').textContent = last ? '🎅🚚🎄' : '🚚✨';
            document.getElementById('winTitle').textContent = last ? 'Alle Geschenke sind unterwegs!' : 'Level ' + (level + 1) + ' geschafft!';
            document.getElementById('winText').textContent = last ?
                'Dank dir sind alle Lastwagen beladen – der Weihnachtsmann kann pünktlich losfahren. Die Elfen jubeln! ✨' :
                'Alle ' + state.total + ' Geschenke sind verladen. 🎁 Bereit für mehr Lastwagen?';
            document.getElementById('winNextBtn').textContent = last ? '🏠 Zurück zum Elfenhaus' : 'Weiter zu Level ' + (level + 2);
            openModal('winModal');
            if (last) {
                if (window.celebrateWin) window.celebrateWin();
                try { localStorage.setItem(LEVEL_KEY, '0'); } catch (e) { /* optional */ }
            } else {
                if (window.__fx) { window.__fx.playChime(); window.__fx.launchConfetti(); }
                try { localStorage.setItem(LEVEL_KEY, String(level + 1)); } catch (e) { /* optional */ }
            }
        }, 500);
    }

    /* ---------- Fenster ---------- */
    function openModal(id) { document.getElementById(id).classList.add('open'); }
    function closeModal(id) { document.getElementById(id).classList.remove('open'); }

    function createSnow() {
        const box = document.getElementById('snowContainer');
        if (!box) return;
        for (let i = 0; i < 18; i++) {
            const f = document.createElement('div');
            f.className = 'snowflake';
            f.textContent = i % 3 ? '❄' : '•';
            f.style.left = Math.random() * 100 + 'vw';
            f.style.fontSize = 8 + Math.random() * 10 + 'px';
            f.style.animationDuration = 9 + Math.random() * 10 + 's';
            f.style.animationDelay = -Math.random() * 15 + 's';
            box.appendChild(f);
        }
    }

    window.addEventListener('DOMContentLoaded', function () {
        createSnow();
        let saved = 0;
        try { saved = parseInt(localStorage.getItem(LEVEL_KEY) || '0', 10) || 0; } catch (e) { /* optional */ }
        startLevel(Math.min(Math.max(saved, 0), LEVELS.length - 1));

        document.getElementById('restartBtn').addEventListener('click', function () { startLevel(level); });
        document.getElementById('helpBtn').addEventListener('click', function () { openModal('helpModal'); });
        document.getElementById('helpModal').addEventListener('click', function (e) {
            if (e.target.id === 'helpModal' || e.target.closest('[data-close]')) closeModal('helpModal');
        });
        document.getElementById('loseRetryBtn').addEventListener('click', function () { closeModal('loseModal'); startLevel(level); });
        document.getElementById('winReplayBtn').addEventListener('click', function () { closeModal('winModal'); startLevel(level); });
        document.getElementById('winNextBtn').addEventListener('click', function () {
            closeModal('winModal');
            if (level === LEVELS.length - 1) { location.href = './'; return; }
            startLevel(level + 1);
        });

        let resizeTimer = null;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(layout, 120);
        });

        // Anleitung einmalig nach dem Öffnen der Tür
        document.addEventListener('door-opened', function () {
            let seen = false;
            try { seen = localStorage.getItem(HELP_KEY) === '1'; } catch (e) { /* optional */ }
            if (!seen) {
                openModal('helpModal');
                try { localStorage.setItem(HELP_KEY, '1'); } catch (e) { /* optional */ }
            }
        });
    });

    // für Tests
    window.__game = {
        get state() { return state; },
        get level() { return level; },
        startLevel: startLevel,
        tap: function (id) { tap(state.trucks[id]); },
        generateLevel: generateLevel,
        LEVELS: LEVELS
    };
})();
