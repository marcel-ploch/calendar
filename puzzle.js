/**
 * Türchen 3 – Weihnachts-Kreuzworträtsel
 * Eingabe über eine eigene Bildschirmtastatur (oder die echte Tastatur am Rechner).
 * Fertig ausgefüllte Wörter werden automatisch geprüft.
 */
(function () {
    'use strict';

    function showFatalError(err) {
        const banner = document.getElementById('errorBanner');
        if (banner) {
            banner.textContent = 'Beim Laden des Rätsels ist ein Fehler aufgetreten: ' + (err && err.message ? err.message : String(err));
            banner.classList.remove('hidden');
        }
        console.error(err);
    }

    window.addEventListener('error', function (e) {
        if (e && e.error) showFatalError(e.error);
    });

    const STORAGE_KEY = 'weihnachts_kreuzwortraetsel_v3';
    const GRID_SIZE = 13;

    /**
     * 10 verkreuzte Wörter. Die drei Sonderwörter LIEBE, SELINA und MARCEL hängen zusammen:
     * LIEBE kreuzt SELINA bei „E“, SELINA kreuzt MARCEL bei „A“.
     */
    const WORDS = [
        { id: '1-across', number: 1, direction: 'across', word: 'GLOCKE', row: 1, col: 1, special: false,
          clue: 'Sie erklingt an Heiligabend besonders feierlich und läutet das Fest ein.',
          hint: 'Ein metallenes Klanginstrument aus Bronze oder Messing, das oft auch am Schlitten hängt.' },
        { id: '2-down', number: 2, direction: 'down', word: 'ENGEL', row: 1, col: 6, special: false,
          clue: 'Himmlischer Bote mit Flügeln, der oft an der Krippe oder auf der Baumspitze steht.',
          hint: 'Verkündet in der Weihnachtsgeschichte den Hirten die frohe Botschaft.' },
        { id: '3-across', number: 3, direction: 'across', word: 'LIEBE', row: 5, col: 6, special: true,
          clue: 'Welches tiefe Gefühl der Zuneigung und Verbundenheit ist das Herzstück von Weihnachten?',
          hint: 'Man spürt es füreinander – im Advent spricht man oft vom „Fest der …“.' },
        { id: '4-down', number: 4, direction: 'down', word: 'SELINA', row: 4, col: 8, special: true,
          clue: 'Welcher weibliche Vorname leitet sich von der Mondgöttin Selene ab und bedeutet „die Mondgleiche“?',
          hint: 'Ein weiblicher Vorname mit 6 Buchstaben, der auf „-ina“ endet und an den Mond erinnert.' },
        { id: '5-across', number: 5, direction: 'across', word: 'MARCEL', row: 9, col: 7, special: true,
          clue: 'Welcher männliche Vorname stammt vom römischen Gott Mars ab und bedeutet „dem Mars geweiht“?',
          hint: 'Ein männlicher Vorname mit 6 Buchstaben, dessen Anfang an den römischen Kriegsgott erinnert.' },
        { id: '6-down', number: 6, direction: 'down', word: 'KERZEN', row: 5, col: 11, special: false,
          clue: 'Sie spenden im Advent warmes Licht auf dem Kranz und am Weihnachtsbaum.',
          hint: 'Wachslichter mit Docht, von denen an jedem Adventssonntag eine weitere leuchtet.' },
        { id: '7-across', number: 7, direction: 'across', word: 'SCHNEE', row: 4, col: 1, special: false,
          clue: 'Weiße Winterpracht, die vielen zu Weihnachten besonders gut gefällt.',
          hint: 'Wenn es zu den Feiertagen weiß ist, spricht man von „Weißen Weihnachten“.' },
        { id: '8-down', number: 8, direction: 'down', word: 'STOLLE', row: 4, col: 1, special: false,
          clue: 'Traditionelles, längliches Weihnachtsgebäck mit Rosinen und reichlich Puderzucker.',
          hint: 'Ein festliches Hefegebäck aus der Adventszeit (bekannt u. a. als Christ-…).' },
        { id: '9-across', number: 9, direction: 'across', word: 'FLOCKE', row: 7, col: 0, special: false,
          clue: 'Einzelner, feiner Eiskristall, der leise vom Winterhimmel schwebt.',
          hint: 'Jeder einzelne Eiskristall davon ist einzigartig und sechseckig geformt.' },
        { id: '10-down', number: 10, direction: 'down', word: 'KRIPPE', row: 7, col: 4, special: false,
          clue: 'Nachbildung des Stalls von Bethlehem mit Maria, Josef und dem Kind.',
          hint: 'Ursprünglich ein Futtertrog im Stall, in dem das Jesuskind lag.' }
    ];

    const BAUBLE_COLORS = ['#dc2626', '#16a34a', '#e5e7eb', '#dc2626', '#16a34a', '#60a5fa', '#e5e7eb'];
    const GOLD = '#f59e0b';

    /* ---------- Datenmodell ---------- */
    const cells = {};          // "r,c" -> Zelle
    const byId = {};
    let minR = GRID_SIZE, maxR = 0, minC = GRID_SIZE, maxC = 0;

    WORDS.forEach(function (w) {
        byId[w.id] = w;
        w.cells = [];
        for (let i = 0; i < w.word.length; i++) {
            const r = w.direction === 'across' ? w.row : w.row + i;
            const c = w.direction === 'across' ? w.col + i : w.col;
            const key = r + ',' + c;
            let cell = cells[key];
            if (!cell) {
                cell = cells[key] = { r: r, c: c, letter: w.word[i], user: '', number: null, special: false, words: [], el: null };
            } else if (cell.letter !== w.word[i]) {
                throw new Error('Kreuzungskonflikt bei (' + r + ',' + c + ')');
            }
            if (i === 0) cell.number = w.number;
            if (w.special) cell.special = true;
            cell.words.push(w.id);
            w.cells.push(cell);
            minR = Math.min(minR, r); maxR = Math.max(maxR, r);
            minC = Math.min(minC, c); maxC = Math.max(maxC, c);
        }
    });

    const solved = new Set();
    let activeId = WORDS[0].id;
    let focusIdx = 0;
    let hintStep = 0;
    let celebrated = false;

    const active = function () { return byId[activeId]; };
    const isLocked = function (cell) { return cell.words.some(function (id) { return solved.has(id); }); };
    const isFilled = function (w) { return w.cells.every(function (c) { return c.user; }); };
    const isCorrect = function (w) { return w.cells.every(function (c) { return c.user === c.letter; }); };

    /* ---------- Speichern ---------- */
    function load() {
        try {
            const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
            if (!Array.isArray(parsed)) return;
            Object.keys(cells).forEach(function (key) {
                const cell = cells[key];
                const v = parsed[cell.r] && parsed[cell.r][cell.c];
                if (typeof v === 'string' && /^[A-Z]$/.test(v)) cell.user = v;
            });
        } catch (e) { /* optional */ }
    }

    function save() {
        try {
            const snap = Array.from({ length: GRID_SIZE }, function () { return Array(GRID_SIZE).fill(''); });
            Object.keys(cells).forEach(function (key) { snap[cells[key].r][cells[key].c] = cells[key].user; });
            localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
        } catch (e) { /* optional */ }
    }

    /* ---------- Aufbau ---------- */
    function buildLights() {
        const svg = document.getElementById('lights');
        if (!svg) return;
        const colors = ['#ef4444', '#fbbf24', '#22c55e', '#f8fafc', '#ef4444', '#fbbf24', '#22c55e', '#60a5fa', '#ef4444', '#fbbf24'];
        let d = 'M0 4';
        for (let x = 0; x < 400; x += 40) d += ' Q' + (x + 20) + ' 22 ' + (x + 40) + ' 4';
        let html = '<path class="wire" d="' + d + '"/>';
        colors.forEach(function (col, i) {
            const x = 20 + i * 40;
            html += '<rect class="cap" x="' + (x - 2.5) + '" y="11" width="5" height="4" rx="1"/>' +
                '<ellipse class="bulb" cx="' + x + '" cy="21" rx="4.5" ry="7" fill="currentColor" style="color:' + col +
                ';animation-delay:' + (i * 0.37).toFixed(2) + 's"/>';
        });
        svg.innerHTML = html;
    }

    function buildBaubles() {
        const box = document.getElementById('baubles');
        let k = 0;
        WORDS.forEach(function (w) {
            const b = document.createElement('span');
            b.className = 'bauble';
            b.dataset.wordId = w.id;
            b.style.setProperty('--c', w.special ? GOLD : BAUBLE_COLORS[k++ % BAUBLE_COLORS.length]);
            box.appendChild(b);
        });
    }

    function buildGrid() {
        const grid = document.getElementById('grid');
        grid.style.gridTemplateColumns = 'repeat(' + (maxC - minC + 1) + ', minmax(0, 1fr))';
        for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
                const cell = cells[r + ',' + c];
                if (!cell) {
                    const empty = document.createElement('div');
                    empty.className = 'cell';
                    grid.appendChild(empty);
                    continue;
                }
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'cell tile' + (cell.special ? ' special' : '');
                if (cell.number !== null) {
                    const n = document.createElement('span');
                    n.className = 'num';
                    n.textContent = cell.number;
                    btn.appendChild(n);
                }
                const l = document.createElement('span');
                l.className = 'letter';
                btn.appendChild(l);
                btn.addEventListener('click', function () { tapCell(cell); });
                cell.el = btn;
                grid.appendChild(btn);
            }
        }
    }

    function buildKeyboard() {
        const kb = document.getElementById('keyboard');
        ['QWERTZUIOP', 'ASDFGHJKL', 'YXCVBNM⌫'].forEach(function (row) {
            const rowEl = document.createElement('div');
            rowEl.className = 'kb-row';
            Array.from(row).forEach(function (ch) {
                const key = document.createElement('button');
                key.type = 'button';
                key.className = 'key' + (ch === '⌫' ? ' wide' : '');
                key.textContent = ch;
                key.dataset.key = ch === '⌫' ? 'Backspace' : ch;
                key.setAttribute('aria-label', ch === '⌫' ? 'Löschen' : ch);
                key.addEventListener('click', function () {
                    if (ch === '⌫') backspace(); else typeLetter(ch);
                });
                rowEl.appendChild(key);
            });
            kb.appendChild(rowEl);
        });
    }

    function buildClueList() {
        const ul = document.getElementById('clueList');
        WORDS.forEach(function (w) {
            const li = document.createElement('li');
            li.className = 'clue-item' + (w.special ? ' special' : '');
            li.dataset.wordId = w.id;
            li.innerHTML = '<span class="ci-num"></span><span class="ci-text"></span><span class="ci-mark"></span>';
            li.querySelector('.ci-num').textContent = w.number + (w.direction === 'across' ? ' →' : ' ↓');
            li.querySelector('.ci-text').textContent = w.clue + ' (' + w.word.length + ')';
            li.addEventListener('click', function () {
                select(w.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
            ul.appendChild(li);
        });
    }

    function createSnow() {
        const box = document.getElementById('snowContainer');
        for (let i = 0; i < 18; i++) {
            const f = document.createElement('div');
            f.className = 'snowflake';
            f.textContent = '❄';
            f.style.left = (Math.random() * 100) + 'vw';
            f.style.fontSize = (Math.random() * 10 + 9) + 'px';
            f.style.animationDuration = (Math.random() * 9 + 10) + 's';
            f.style.animationDelay = (-Math.random() * 18) + 's';
            box.appendChild(f);
        }
    }

    /* ---------- Darstellung ---------- */
    function render() {
        const w = active();
        const focusCell = w.cells[focusIdx];

        Object.keys(cells).forEach(function (key) {
            const cell = cells[key];
            const el = cell.el;
            el.querySelector('.letter').textContent = cell.user;
            el.classList.toggle('in-word', cell.words.indexOf(activeId) !== -1);
            el.classList.toggle('focus', cell === focusCell);
            el.classList.toggle('solved', isLocked(cell));
            el.setAttribute('aria-label', 'Zeile ' + (cell.r + 1) + ', Spalte ' + (cell.c + 1) + ': ' + (cell.user || 'leer'));
        });

        document.getElementById('clueTag').textContent = w.number + ' ' + (w.direction === 'across' ? 'waagerecht' : 'senkrecht') + ' · ' + w.word.length + ' Buchstaben';
        document.getElementById('specialTag').classList.toggle('hidden', !w.special);
        document.getElementById('clueText').textContent = w.clue;

        const hintBtn = document.getElementById('hintBtn');
        if (solved.has(w.id)) {
            hintBtn.hidden = true;
        } else {
            hintBtn.hidden = false;
            hintBtn.textContent = hintStep === 0 ? '💡 Tipp' : hintStep === 1 ? '💡 Noch ein Tipp' : '🔤 Buchstabe aufdecken';
        }

        document.querySelectorAll('.bauble').forEach(function (b) {
            b.classList.toggle('lit', solved.has(b.dataset.wordId));
        });
        document.getElementById('baubles').setAttribute('aria-label', solved.size + ' von ' + WORDS.length + ' Wörtern gelöst');

        document.querySelectorAll('.clue-item').forEach(function (li) {
            const done = solved.has(li.dataset.wordId);
            li.classList.toggle('solved', done);
            li.querySelector('.ci-mark').textContent = done ? '✓' : '';
        });

        keepFocusVisible(focusCell);
    }

    /** Scrollt so, dass das aktive Feld nicht unter der Frage/Tastatur verschwindet. */
    function keepFocusVisible(cell) {
        if (!cell || !cell.el) return;
        requestAnimationFrame(function () {
            const rect = cell.el.getBoundingClientRect();
            const dockTop = document.querySelector('.dock').getBoundingClientRect().top;
            const margin = 12;
            if (rect.bottom > dockTop - margin) {
                window.scrollBy({ top: rect.bottom - dockTop + margin + rect.height, behavior: 'smooth' });
            } else if (rect.top < margin) {
                window.scrollBy({ top: rect.top - margin - rect.height, behavior: 'smooth' });
            }
        });
    }

    function setHint(html) {
        const box = document.getElementById('hintText');
        if (html) {
            box.innerHTML = html;
            box.classList.remove('hidden');
        } else {
            box.innerHTML = '';
            box.classList.add('hidden');
        }
    }

    /* ---------- Auswahl ---------- */
    function firstOpenIndex(w) {
        for (let i = 0; i < w.cells.length; i++) {
            if (!w.cells[i].user && !isLocked(w.cells[i])) return i;
        }
        return 0;
    }

    function select(id, idx) {
        if (id !== activeId) {
            hintStep = 0;
            setHint('');
        }
        activeId = id;
        focusIdx = typeof idx === 'number' ? idx : firstOpenIndex(active());
        render();
    }

    function nextUnsolvedFrom(id) {
        const start = WORDS.findIndex(function (w) { return w.id === id; });
        for (let k = 1; k <= WORDS.length; k++) {
            const w = WORDS[(start + k) % WORDS.length];
            if (!solved.has(w.id)) return w.id;
        }
        return null;
    }

    function step(delta) {
        const i = WORDS.findIndex(function (w) { return w.id === activeId; });
        select(WORDS[(i + delta + WORDS.length) % WORDS.length].id);
    }

    function tapCell(cell) {
        const w = active();
        const idxInActive = w.cells.indexOf(cell);
        if (idxInActive !== -1) {
            if (idxInActive === focusIdx && cell.words.length > 1) {
                const other = byId[cell.words.find(function (id) { return id !== activeId; })];
                select(other.id, other.cells.indexOf(cell));
            } else {
                focusIdx = idxInActive;
                render();
            }
            return;
        }
        const preferred = cell.words.find(function (id) { return !solved.has(id); }) || cell.words[0];
        select(preferred, byId[preferred].cells.indexOf(cell));
    }

    /* ---------- Eingabe ---------- */
    function evaluate(cell) {
        let justSolvedActive = false;
        cell.words.forEach(function (id) {
            const w = byId[id];
            if (solved.has(id) || !isFilled(w)) return;
            if (isCorrect(w)) {
                markSolved(w, true);
                if (id === activeId) justSolvedActive = true;
            } else {
                flashWrong(w);
            }
        });
        return justSolvedActive;
    }

    function typeLetter(letter) {
        const w = active();
        const cell = w.cells[focusIdx];
        if (!isLocked(cell)) {
            cell.user = letter;
            save();
        }
        const solvedNow = evaluate(cell);
        if (solvedNow) {
            render();
            setTimeout(function () {
                const next = nextUnsolvedFrom(w.id);
                if (next && activeId === w.id) select(next);
            }, 650);
            return;
        }
        if (focusIdx < w.cells.length - 1) focusIdx++;
        render();
    }

    function backspace() {
        const w = active();
        let cell = w.cells[focusIdx];
        if (cell.user && !isLocked(cell)) {
            cell.user = '';
        } else if (focusIdx > 0) {
            focusIdx--;
            cell = w.cells[focusIdx];
            if (!isLocked(cell)) cell.user = '';
        }
        save();
        render();
    }

    function markSolved(w, animate) {
        solved.add(w.id);
        if (animate) {
            w.cells.forEach(function (c, i) {
                c.el.style.setProperty('--delay', (i * 0.06) + 's');
                c.el.classList.remove('just-solved');
                void c.el.offsetWidth;
                c.el.classList.add('just-solved');
            });
            if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) { /* optional */ } }
        }
        checkWin(!animate);
    }

    function flashWrong(w) {
        w.cells.forEach(function (c) {
            c.el.classList.remove('wrong');
            void c.el.offsetWidth;
            c.el.classList.add('wrong');
            setTimeout(function () { c.el.classList.remove('wrong'); }, 700);
        });
        if (navigator.vibrate) { try { navigator.vibrate([30, 40, 30]); } catch (e) { /* optional */ } }
    }

    function checkWin(isInitial) {
        if (solved.size !== WORDS.length || celebrated) return;
        celebrated = true;
        if (isInitial) return; // bereits früher gelöst – nicht erneut feiern
        setTimeout(function () {
            if (typeof window.celebrateWin === 'function') window.celebrateWin();
            setTimeout(function () { document.getElementById('winModal').classList.add('open'); }, 500);
        }, 600);
    }

    function useHint() {
        const w = active();
        if (solved.has(w.id)) return;
        if (hintStep === 0) {
            setHint('<strong>💡</strong> ' + w.hint);
            hintStep = 1;
        } else if (hintStep === 1) {
            const middle = Array(Math.max(0, w.word.length - 2)).fill('_').join(' ');
            setHint('<strong>🔤 Anfang &amp; Ende:</strong> <span class="pattern">' + w.word[0] + ' ' + middle + ' ' + w.word[w.word.length - 1] + '</span>');
            hintStep = 2;
        } else {
            let idx = focusIdx;
            const ok = function (c) { return !isLocked(c) && c.user !== c.letter; };
            if (!ok(w.cells[idx])) idx = w.cells.findIndex(ok);
            if (idx === -1) return;
            const cell = w.cells[idx];
            cell.user = cell.letter;
            focusIdx = idx;
            save();
            setHint('<strong>✨ Aufgedeckt:</strong> „' + cell.letter + '“');
            if (evaluate(cell)) {
                render();
                setTimeout(function () {
                    const next = nextUnsolvedFrom(w.id);
                    if (next && activeId === w.id) select(next);
                }, 650);
                return;
            }
            if (focusIdx < w.cells.length - 1) focusIdx++;
        }
        render();
    }

    function reset() {
        if (!window.confirm('Rätsel wirklich neu starten? Alle Eingaben werden gelöscht.')) return;
        Object.keys(cells).forEach(function (k) { cells[k].user = ''; });
        solved.clear();
        celebrated = false;
        save();
        hintStep = 0;
        setHint('');
        select(WORDS[0].id, 0);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    /* ---------- Echte Tastatur (Rechner) ---------- */
    function blockedByOverlay() {
        const overlay = document.getElementById('doorOverlay');
        const modal = document.getElementById('winModal');
        return (overlay && !overlay.classList.contains('done')) || (modal && modal.classList.contains('open'));
    }

    function flashKey(name) {
        const key = document.querySelector('.key[data-key="' + name + '"]');
        if (!key) return;
        key.classList.add('pressed');
        setTimeout(function () { key.classList.remove('pressed'); }, 120);
    }

    document.addEventListener('keydown', function (e) {
        if (blockedByOverlay() || e.metaKey || e.ctrlKey || e.altKey) return;
        const k = e.key;
        if (/^[a-zA-Z]$/.test(k)) {
            e.preventDefault();
            flashKey(k.toUpperCase());
            typeLetter(k.toUpperCase());
        } else if (k === 'Backspace' || k === 'Delete') {
            e.preventDefault();
            flashKey('Backspace');
            backspace();
        } else if (k === 'Enter' || k === 'Tab') {
            e.preventDefault();
            step(e.shiftKey ? -1 : 1);
        } else if (k === 'ArrowRight' || k === 'ArrowDown') {
            e.preventDefault();
            focusIdx = Math.min(active().cells.length - 1, focusIdx + 1);
            render();
        } else if (k === 'ArrowLeft' || k === 'ArrowUp') {
            e.preventDefault();
            focusIdx = Math.max(0, focusIdx - 1);
            render();
        }
    });

    /* ---------- Start ---------- */
    window.addEventListener('DOMContentLoaded', function () {
        try {
            createSnow();
            buildLights();
            buildBaubles();
            buildGrid();
            buildKeyboard();
            buildClueList();
            load();
            WORDS.forEach(function (w) { if (isCorrect(w)) markSolved(w, false); });

            document.getElementById('prevBtn').addEventListener('click', function () { step(-1); });
            document.getElementById('nextBtn').addEventListener('click', function () { step(1); });
            document.getElementById('hintBtn').addEventListener('click', useHint);
            document.getElementById('resetBtn').addEventListener('click', reset);
            document.getElementById('replayWinBtn').addEventListener('click', function () {
                if (typeof window.celebrateWin === 'function') window.celebrateWin();
            });
            document.getElementById('closeWinBtn').addEventListener('click', function () {
                document.getElementById('winModal').classList.remove('open');
            });

            const firstOpen = WORDS.find(function (w) { return !solved.has(w.id); });
            select((firstOpen || WORDS[0]).id);
        } catch (err) {
            showFatalError(err);
        }
    });
})();
