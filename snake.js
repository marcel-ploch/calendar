/**
 * Türchen 8 – Die Wortschlange
 * 6×6-Gitter (erzeugt mit tools/make_wordsnake.py): Wörter laufen als Schlange durch benachbarte Felder,
 * auch schräg. Wischen = Wort nachfahren (Loslassen prüft); Tippen geht auch (Feld für Feld, letztes
 * Feld nochmal antippen prüft). Zurückwischen nimmt den letzten Buchstaben weg.
 */
(function () {
    'use strict';

    const N = 6;
    const GRID = ['HR★BEI', 'EUIETK', '★NS★H★', 'NLICLI', 'TFNÄ★E', 'SEEHBE'];
    const WORDS = [
        { w: 'LIEBE', c: '#dc2626', path: [[3, 4], [3, 5], [4, 5], [5, 4], [5, 5]] },
        { w: 'RUHE', c: '#2563eb', path: [[0, 1], [1, 1], [0, 0], [1, 0]] },
        { w: 'BESINNLICHKEIT', c: '#d97706', path: [[0, 3], [1, 3], [2, 2], [1, 2], [2, 1], [3, 0], [3, 1], [3, 2], [3, 3], [2, 4], [1, 5], [0, 4], [0, 5], [1, 4]] },
        { w: 'FEST', c: '#16a34a', path: [[4, 1], [5, 1], [5, 0], [4, 0]] },
        { w: 'NÄHE', c: '#9333ea', path: [[4, 2], [4, 3], [5, 3], [5, 2]] }
    ];
    const KEY = 'tuerchen8_gefunden';

    const board = document.getElementById('board8');
    const gridEl = document.getElementById('grid8');
    const svg = document.getElementById('paths8');
    const cells = [];
    let found = [];
    try { found = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { found = []; }
    const save = function () { try { localStorage.setItem(KEY, JSON.stringify(found)); } catch (e) { /* optional */ } };

    const letterAt = function (r, k) { return Array.from(GRID[r])[k]; };
    const usedCell = {};

    /* ---------- Aufbau ---------- */
    function build() {
        gridEl.innerHTML = '';
        cells.length = 0;
        for (let r = 0; r < N; r++) {
            cells.push([]);
            for (let k = 0; k < N; k++) {
                const ch = letterAt(r, k);
                const d = document.createElement('div');
                d.className = 'cell' + (ch === '★' ? ' star' : '');
                d.dataset.r = r;
                d.dataset.k = k;
                d.setAttribute('role', 'gridcell');
                if (ch === '★') d.innerHTML = '<img src="assets/sprites/l-star.webp" alt="" />';
                else d.textContent = ch;
                d.style.setProperty('--d', ((r * 7 + k * 3) % 10) * -0.26 + 's');
                const img = d.querySelector('img');
                if (img) img.style.animationDelay = ((r * 7 + k * 3) % 10) * -0.26 + 's';
                gridEl.appendChild(d);
                cells[r].push(d);
            }
        }
        const list = document.getElementById('wordList');
        list.innerHTML = '';
        WORDS.forEach(function (o) {
            const li = document.createElement('li');
            li.textContent = o.w;
            li.dataset.w = o.w;
            li.style.setProperty('--wc', o.c);
            list.appendChild(li);
        });
    }

    /* ---------- Pfade zeichnen (SVG, in Zellen-Einheiten) ---------- */
    function centre(r, k) {
        // Grid: 6 Spalten mit 3,5 % Abstand → in Prozent der SVG-Fläche
        const gap = 3.5;
        const size = (100 - gap * (N - 1)) / N;
        return [k * (size + gap) + size / 2, r * (size + gap) + size / 2];
    }

    function polyline(path, color, width, opacity, id) {
        const pts = path.map(function (p) { const c = centre(p[0], p[1]); return c[0] + ',' + c[1]; }).join(' ');
        let el = id ? svg.querySelector('#' + id) : null;
        if (!el) {
            el = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
            if (id) el.id = id;
            svg.appendChild(el);
        }
        el.setAttribute('points', pts);
        el.setAttribute('stroke', color);
        el.setAttribute('stroke-width', width);
        el.setAttribute('opacity', opacity);
        return el;
    }

    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');

    function markFound(o, fresh) {
        o.path.forEach(function (p) {
            const c = cells[p[0]][p[1]];
            c.classList.add('used');
            c.style.setProperty('--wc', o.c);
            usedCell[p[0] + ',' + p[1]] = true;
        });
        polyline(o.path, o.c, 7, 0.55);
        const li = document.querySelector('.word-list li[data-w="' + o.w + '"]');
        if (li) li.classList.add('found');
        if (found.indexOf(o.w) < 0) found.push(o.w);
        if (!fresh) return;
        save();
        if (window.__fx && window.__fx.playChime) window.__fx.playChime();
        if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) { /* optional */ } }
        if (found.length === WORDS.length) {
            toast('🎉 ' + cap(o.w) + ' – das war das letzte Wort!');
            setTimeout(function () {
                document.getElementById('winModal').classList.add('open');
                if (window.celebrateWin) window.celebrateWin();
            }, 900);
        } else {
            toast('✨ ' + cap(o.w) + ' gefunden! Noch ' + (WORDS.length - found.length) + '.');
        }
    }

    const cap = function (w) { return w.charAt(0) + w.slice(1).toLowerCase(); };

    /* ---------- Auswahl ---------- */
    let sel = [];
    let dragging = false;
    let moved = false;

    function showSel() {
        cells.forEach(function (row) { row.forEach(function (c) { c.classList.remove('sel'); }); });
        sel.forEach(function (p) { cells[p[0]][p[1]].classList.add('sel'); });
        if (sel.length > 1) polyline(sel, '#fbbf24', 9, 0.85, 'selLine');
        else { const l = svg.querySelector('#selLine'); if (l) l.remove(); }
        document.getElementById('current').textContent = sel.length ? sel.map(function (p) { return letterAt(p[0], p[1]); }).join('') : ' ';
    }

    function clearSel() {
        sel = [];
        showSel();
    }

    const adjacent = function (a, b) { return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1; };
    const same = function (a, b) { return a && b && a[0] === b[0] && a[1] === b[1]; };
    const selectable = function (p) { return letterAt(p[0], p[1]) !== '★' && !usedCell[p[0] + ',' + p[1]]; };

    /** Zelle unter dem Finger – nur im inneren Bereich, damit schräge Züge sauber gelingen */
    function cellAt(x, y, strict) {
        const el = document.elementFromPoint(x, y);
        const c = el && el.closest ? el.closest('.cell') : null;
        if (!c) return null;
        if (strict) {
            const r = c.getBoundingClientRect();
            const dx = (x - (r.left + r.width / 2)) / (r.width / 2);
            const dy = (y - (r.top + r.height / 2)) / (r.height / 2);
            if (dx * dx + dy * dy > 0.72) return null;
        }
        return [parseInt(c.dataset.r, 10), parseInt(c.dataset.k, 10)];
    }

    function extend(p) {
        if (!p || !selectable(p)) return;
        const last = sel[sel.length - 1];
        if (same(p, last)) return;
        if (same(p, sel[sel.length - 2])) { sel.pop(); showSel(); return; } // zurückwischen
        if (last && !adjacent(p, last)) return;
        if (sel.some(function (q) { return same(q, p); })) return;
        sel.push(p);
        showSel();
    }

    function check() {
        if (sel.length < 2) { clearSel(); return; }
        const word = sel.map(function (p) { return letterAt(p[0], p[1]); }).join('');
        const rev = word.split('').reverse().join('');
        const hit = WORDS.find(function (o) {
            if (found.indexOf(o.w) >= 0) return false;
            if (o.path.length !== sel.length) return false;
            const fwd = o.path.every(function (p, i) { return same(p, sel[i]); });
            const bwd = o.path.every(function (p, i) { return same(p, sel[sel.length - 1 - i]); });
            return fwd || bwd;
        });
        if (hit) {
            clearSel();
            markFound(hit, true);
            return;
        }
        const known = WORDS.find(function (o) { return o.w === word || o.w === rev; });
        if (known && found.indexOf(known.w) < 0) toast('Richtiges Wort – aber es schlängelt sich anders durchs Gitter!');
        else if (known) toast(cap(known.w) + ' hast du schon gefunden.');
        board.classList.remove('shake');
        void board.offsetWidth;
        board.classList.add('shake');
        clearSel();
    }

    /** Beim Tippen: ist die Auswahl schon genau ein Wort? Dann sofort werten */
    function autoCheckTap() {
        const match = WORDS.some(function (o) {
            return found.indexOf(o.w) < 0 && o.path.length === sel.length &&
                (o.path.every(function (p, i) { return same(p, sel[i]); }) ||
                    o.path.every(function (p, i) { return same(p, sel[sel.length - 1 - i]); }));
        });
        if (match) check();
    }

    board.addEventListener('pointerdown', function (e) {
        const p = cellAt(e.clientX, e.clientY, false);
        if (!p) return;
        try { board.setPointerCapture(e.pointerId); } catch (err) { /* optional */ }
        audio();
        dragging = true;
        moved = false;
        if (!selectable(p)) {
            if (letterAt(p[0], p[1]) === '★') toast('⭐ Ein Weihnachtsstern – der gehört zu keinem Wort.');
            dragging = false;
            return;
        }
        const last = sel[sel.length - 1];
        // Tipp-Modus: benachbartes Feld verlängert, letztes Feld nochmal = prüfen
        if (same(p, last) && sel.length > 1) { check(); dragging = false; return; }
        if (last && adjacent(p, last) && !sel.some(function (q) { return same(q, p); })) {
            sel.push(p);
        } else {
            sel = [p];
        }
        showSel();
    });

    board.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        const p = cellAt(e.clientX, e.clientY, true);
        if (!p) return;
        const before = sel.length;
        extend(p);
        if (sel.length !== before) moved = true;
    });

    function up() {
        if (!dragging) return;
        dragging = false;
        if (moved) check();
        else autoCheckTap();
    }
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', up);

    /* ---------- Tipp ---------- */
    let hintLevel = {};
    function hint() {
        const open = WORDS.filter(function (o) { return found.indexOf(o.w) < 0; });
        if (!open.length) return;
        const o = open[0];
        hintLevel[o.w] = Math.min((hintLevel[o.w] || 0) + 1, o.path.length - 1);
        const n = hintLevel[o.w];
        o.path.slice(0, n).forEach(function (p) {
            const c = cells[p[0]][p[1]];
            c.classList.remove('hint');
            void c.offsetWidth;
            c.classList.add('hint');
        });
        toast('💡 ' + cap(o.w) + ' beginnt hier' + (n > 1 ? ' – die ersten ' + n + ' Buchstaben leuchten.' : '.'));
    }

    /* ---------- Hilfsfunktionen ---------- */
    function audio() { return window.__fx && window.__fx.getAudio ? window.__fx.getAudio() : null; }

    let toastTimer = null;
    function toast(text) {
        const el = document.getElementById('snakeToast');
        el.textContent = text;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
    }

    function createSnow() {
        const box = document.getElementById('snowContainer');
        if (!box) return;
        for (let i = 0; i < 16; i++) {
            const f = document.createElement('div');
            f.className = 'snowflake';
            f.textContent = i % 3 ? '❄' : '•';
            f.style.left = Math.random() * 100 + 'vw';
            f.style.fontSize = 8 + Math.random() * 9 + 'px';
            f.style.animationDuration = 9 + Math.random() * 10 + 's';
            f.style.animationDelay = -Math.random() * 15 + 's';
            box.appendChild(f);
        }
    }

    function reset() {
        found = [];
        hintLevel = {};
        save();
        Object.keys(usedCell).forEach(function (k) { delete usedCell[k]; });
        svg.innerHTML = '';
        build();
        clearSel();
    }

    window.addEventListener('DOMContentLoaded', function () {
        createSnow();
        build();
        WORDS.forEach(function (o) { if (found.indexOf(o.w) >= 0) markFound(o, false); });
        document.getElementById('hintBtn8').addEventListener('click', hint);
        document.getElementById('resetBtn8').addEventListener('click', function () {
            if (!found.length || window.confirm('Alle gefundenen Wörter zurücksetzen?')) reset();
        });
        document.getElementById('winCloseBtn8').addEventListener('click', function () {
            document.getElementById('winModal').classList.remove('open');
        });
        document.getElementById('winHomeBtn8').addEventListener('click', function () { location.href = './' + location.search; });
    });

    // für Tests
    window.__snake = { WORDS: WORDS, get found() { return found.slice(); }, reset: reset, cellCenter: function (r, k) { const b = cells[r][k].getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; } };
})();
