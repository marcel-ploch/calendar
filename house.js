/**
 * Adventskalender – Das Elfenhaus
 * 24 Fensterchen: kommende sind mit Holzläden verschlossen (die Zahl leuchtet durch),
 * vergangene sind offen (rötlicher Schein, ab und zu huscht der Schatten einer Elfe vorbei).
 */
(function () {
    'use strict';

    const YEAR = 2026;
    const OPENED_KEY = 'elfenhaus_geoeffnet';

    /** Fenster mit eigenem Inhalt – weitere Türchen hier eintragen. */
    const CONTENT = {
        1: { letter: true, label: 'hier gab es einen Brief' },
        2: { letter: true, label: 'hier gab es einen Brief' },
        3: { url: 'tuerchen-3.html', label: 'zum Weihnachtsrätsel' },
        5: { url: 'tuerchen-5.html', label: 'zum Geschenke-Verlade-Spiel' },
        4: {
            letter: true,
            label: 'Brief mit Gedicht lesen',
            poem: [
                'Vier Kerzen, kalte Luft vorm Fenster,',
                'ein Hauch von Zimt und Tannenschein –',
                'mit dir ist Ruhe, Zartheit, Wohlbefinden,',
                'kurz genießen, träumen, ganz allein im Sein.'
            ]
        }
    };

    /* ---------- Handgeschriebener Brief ---------- */
    function showLetter(day) {
        const box = document.getElementById('letter');
        const poem = document.getElementById('letterPoem');
        document.getElementById('letterDate').textContent = day + '. Dezember';
        poem.innerHTML = '';
        CONTENT[day].poem.forEach(function (line, i) {
            const span = document.createElement('span');
            span.className = 'letter-line';
            span.textContent = line;
            span.style.animationDelay = (0.7 + i * 1.5) + 's';
            span.style.setProperty('--tilt', (i % 2 ? 0.6 : -0.5) + 'deg');
            poem.appendChild(span);
        });
        box.classList.add('open');
        box.querySelector('.letter-close').focus({ preventScroll: true });
    }

    function hideLetter() {
        document.getElementById('letter').classList.remove('open');
    }

    function letterText(day) {
        return '💌 Am ' + day + '. Dezember gab es einen Brief für dich!';
    }

    /*
     * Lage der Fenster im Haus (Koordinaten der Zeichnung: 400 × 800).
     * Spaltenmitten 74 / 158 / 242 / 326, Stockwerke beginnen bei 236, 323, 409, 495, 581.
     */
    const COLS = [74, 158, 242, 326];
    const FLOORS = [236, 323, 409, 495, 581];
    const GRID = [
        [17, 3, 11, 20],
        [8, 22, 1, 14],
        [12, 5, 19, 9],
        [21, 15, 2, 7],
        [4, 18, 10, 23]
    ];
    const SHAPES = [
        ['arch', 'rect', 'rect', 'arch'],
        ['rect', 'arch', 'arch', 'rect'],
        ['round', 'rect', 'rect', 'round'],
        ['rect', 'arch', 'arch', 'rect'],
        ['arch', 'rect', 'rect', 'arch']
    ];

    function buildLayout() {
        const list = [{ day: 24, shape: 'round', x: 156, y: 104, w: 88, h: 88, big: true }];
        GRID.forEach(function (row, r) {
            row.forEach(function (day, c) {
                const shape = SHAPES[r][c];
                const w = shape === 'round' ? 54 : 52;
                const h = shape === 'round' ? 54 : 58;
                list.push({ day: day, shape: shape, x: COLS[c] - w / 2, y: FLOORS[r] + (shape === 'round' ? 11 : 8), w: w, h: h });
            });
        });
        list.push({ day: 13, shape: 'arch', x: COLS[0] - 26, y: 680, w: 52, h: 54 });
        list.push({ day: 6, shape: 'door', x: 168, y: 672, w: 64, h: 76 });
        list.push({ day: 16, shape: 'arch', x: COLS[3] - 26, y: 680, w: 52, h: 54 });
        return list;
    }

    const LAYOUT = buildLayout();

    /* ---------- Datum ---------- */
    // ?debug=true: alle Fenster lassen sich öffnen (auch online), ?heute=N simuliert zusätzlich einen Tag
    const PARAMS = new URLSearchParams(location.search);
    const DEBUG = PARAMS.get('debug') === 'true';

    /** Debug-Parameter an Links zu den Türchen weitergeben */
    function withParams(url) {
        return DEBUG ? url + location.search : url;
    }

    /** Kleines Abzeichen, damit man sieht, dass der Debug-Modus aktiv ist. */
    function showDebugBadge() {
        const b = document.createElement('div');
        b.textContent = '🛠 DEBUG';
        b.setAttribute('aria-hidden', 'true');
        b.style.cssText = 'position:fixed;left:50%;bottom:calc(6px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:200;' +
            'padding:3px 10px;border-radius:999px;background:#7c2d12;color:#fff;font:700 11px system-ui,sans-serif;letter-spacing:.06em;opacity:.85;pointer-events:none';
        document.body.appendChild(b);
    }

    function now() {
        // Zum Testen (nur lokal): ?heute=12 simuliert den 12. Dezember
        const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
        const p = new URLSearchParams(location.search).get('heute');
        if ((local || DEBUG) && p) return new Date(YEAR, 11, parseInt(p, 10), 12, 0, 0);
        return new Date();
    }

    /** 0 = vor Dezember, 1–24 = Tag im Advent, 25 = danach (alles offen) */
    function currentDay() {
        const d = now();
        if (d.getFullYear() < YEAR || (d.getFullYear() === YEAR && d.getMonth() < 11)) return 0;
        if (d.getFullYear() > YEAR) return 25;
        return Math.min(d.getDate(), 25);
    }

    function daysUntil(day) {
        const target = new Date(YEAR, 11, day, 0, 0, 0).getTime();
        const n = now();
        const start = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
        return Math.round((target - start) / 86400000);
    }

    function loadOpened() {
        try { return JSON.parse(localStorage.getItem(OPENED_KEY) || '[]'); } catch (e) { return []; }
    }

    function saveOpened(list) {
        try { localStorage.setItem(OPENED_KEY, JSON.stringify(list)); } catch (e) { /* optional */ }
    }

    function stateOf(day, today) {
        if (day < today) return 'open';
        if (day === today) return loadOpened().indexOf(day) >= 0 ? 'open' : 'today';
        return 'closed';
    }

    /* ---------- Klang ---------- */
    let audio = null;

    function getAudio() {
        try {
            if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
            if (audio.state === 'suspended') audio.resume();
        } catch (e) { audio = null; }
        return audio;
    }

    function playChime() {
        const ctx = getAudio();
        if (!ctx) return;
        const t = ctx.currentTime + 0.02;
        [1318.5, 1568, 2093, 2637].forEach(function (f, i) {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = 'sine';
            o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, t + i * 0.09);
            g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.09 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 1.2);
            o.connect(g).connect(ctx.destination);
            o.start(t + i * 0.09);
            o.stop(t + i * 0.09 + 1.3);
        });
    }

    function playKnock() {
        const ctx = getAudio();
        if (!ctx) return;
        const t = ctx.currentTime + 0.01;
        [0, 0.13].forEach(function (offset) {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(190, t + offset);
            o.frequency.exponentialRampToValueAtTime(70, t + offset + 0.09);
            g.gain.setValueAtTime(0.35, t + offset);
            g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.12);
            o.connect(g).connect(ctx.destination);
            o.start(t + offset);
            o.stop(t + offset + 0.14);
        });
    }

    /* ---------- Hinweis-Blase ---------- */
    let toastTimer = null;

    function toast(text) {
        const el = document.getElementById('toast');
        el.textContent = text;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2800);
    }

    const ELF_LINES = [
        'Psst … hier wohnt Elfe Fridolin.',
        'Hier wird fleißig gebastelt und geklebt.',
        'Riechst du das? Hier backen die Elfen Plätzchen.',
        'Hier wird gerade Geschenkpapier gefaltet.',
        'Elfe Mira übt hier heimlich Weihnachtslieder.',
        'Hier zählt eine Elfe die Tage bis Heiligabend.'
    ];

    /* ---------- Fenster bauen ---------- */
    const pct = function (v, total) { return (v / total * 100).toFixed(3) + '%'; };
    const buttons = {};

    function buildWindows() {
        const box = document.getElementById('windows');
        LAYOUT.forEach(function (w) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'win shape-' + w.shape + (w.big ? ' big' : '') + (CONTENT[w.day] ? (CONTENT[w.day].letter ? ' has-letter' : ' has-content') : '');
            b.dataset.day = w.day;
            b.style.left = pct(w.x, 400);
            b.style.top = pct(w.y, 800);
            b.style.width = pct(w.w, 400);
            b.style.height = pct(w.h, 800);
            b.style.setProperty('--tilt', (((w.day * 37) % 7) - 3) * 0.45 + 'deg');
            b.style.setProperty('--d', -((w.day * 0.73) % 4).toFixed(2) + 's');
            b.innerHTML =
                '<span class="win-room"><span class="elf"></span>' +
                (CONTENT[w.day] && CONTENT[w.day].letter ? '<span class="win-letter" aria-hidden="true"></span>' : '') +
                '</span>' +
                '<span class="win-glass"></span>' +
                '<span class="shutter l"></span><span class="shutter r"></span>' +
                '<span class="win-num">' + w.day + '</span>' +
                '<span class="win-sill"></span>' +
                '<span class="win-tag">heute</span>';
            b.addEventListener('click', function () { onTap(w.day); });
            box.appendChild(b);
            buttons[w.day] = b;
        });
    }

    function label(day, state) {
        if (state === 'closed') {
            const n = daysUntil(day);
            return 'Fenster ' + day + ', verschlossen – öffnet ' + (n === 1 ? 'morgen' : 'in ' + n + ' Tagen');
        }
        if (state === 'today') return 'Fenster ' + day + ', heute – jetzt öffnen';
        return 'Fenster ' + day + ', offen' + (CONTENT[day] ? ' – ' + CONTENT[day].label : '');
    }

    let today = -1;

    function updateStates() {
        today = currentDay();
        Object.keys(buttons).forEach(function (k) {
            const day = parseInt(k, 10);
            const b = buttons[day];
            const s = stateOf(day, today);
            b.classList.toggle('is-open', s === 'open');
            b.classList.toggle('is-today', s === 'today');
            b.classList.toggle('is-closed', s === 'closed');
            b.setAttribute('aria-label', label(day, s));
        });
        updateHeader();
    }

    function updateHeader() {
        const el = document.getElementById('today');
        if (today === 0) {
            const n = daysUntil(1);
            el.textContent = '🔒 Noch ' + n + (n === 1 ? ' Tag' : ' Tage') + ' bis zum ersten Fenster';
        } else if (today >= 25) {
            el.textContent = '🎄 Frohe Weihnachten! Alle Fenster sind offen.';
        } else if (today === 24) {
            el.textContent = '🎄 Heute ist Heiligabend!';
        } else {
            const left = 24 - today;
            el.textContent = today + '. Dezember · noch ' + left + (left === 1 ? ' Tag' : ' Tage') + ' bis Heiligabend';
        }
    }

    /* ---------- Antippen ---------- */
    function onTap(day) {
        const b = buttons[day];
        const s = stateOf(day, today);

        if (s === 'closed' && DEBUG) {
            // Debug: Inhalt trotz Sperre zeigen
            if (CONTENT[day] && CONTENT[day].url) { location.href = withParams(CONTENT[day].url); return; }
            if (CONTENT[day] && CONTENT[day].poem) { showLetter(day); return; }
            if (CONTENT[day] && CONTENT[day].letter) { toast(letterText(day)); return; }
            toast('🛠 Debug: Fenster ' + day + ' hat noch keinen Inhalt.');
            return;
        }

        if (s === 'closed') {
            playKnock();
            b.classList.remove('rattle');
            void b.offsetWidth;
            b.classList.add('rattle');
            setTimeout(function () { b.classList.remove('rattle'); }, 500);
            const n = daysUntil(day);
            toast('🔒 Fenster ' + day + ' öffnet sich ' + (n === 1 ? 'morgen' : 'in ' + n + ' Tagen') + '.');
            return;
        }

        if (s === 'today') {
            const list = loadOpened();
            if (list.indexOf(day) < 0) list.push(day);
            saveOpened(list);
            playChime();
            updateStates();
            sparkle(b);
            setTimeout(function () { runElf(b); }, 1500);
            if (CONTENT[day] && CONTENT[day].url) {
                setTimeout(function () { location.href = withParams(CONTENT[day].url); }, 2200);
            } else if (CONTENT[day] && CONTENT[day].poem) {
                setTimeout(function () { showLetter(day); }, 1700);
            } else if (CONTENT[day] && CONTENT[day].letter) {
                setTimeout(function () { toast(letterText(day)); }, 900);
            } else {
                toast('✨ Fenster ' + day + ' ist offen!');
            }
            return;
        }

        if (CONTENT[day] && CONTENT[day].url) {
            location.href = withParams(CONTENT[day].url);
            return;
        }
        if (CONTENT[day] && CONTENT[day].poem) {
            runElf(b);
            showLetter(day);
            return;
        }
        if (CONTENT[day] && CONTENT[day].letter) {
            runElf(b);
            toast(letterText(day));
            return;
        }
        runElf(b);
        toast('🧝 ' + ELF_LINES[day % ELF_LINES.length]);
    }

    function sparkle(b) {
        const house = document.getElementById('house');
        const hr = house.getBoundingClientRect();
        const r = b.getBoundingClientRect();
        const cx = r.left + r.width / 2 - hr.left;
        const cy = r.top + r.height / 2 - hr.top;
        for (let i = 0; i < 16; i++) {
            const s = document.createElement('span');
            s.className = 'spark';
            const a = Math.random() * Math.PI * 2;
            const dist = 30 + Math.random() * 50;
            s.style.left = cx + 'px';
            s.style.top = cy + 'px';
            s.style.setProperty('--x', Math.cos(a) * dist + 'px');
            s.style.setProperty('--y', Math.sin(a) * dist + 'px');
            s.style.animationDelay = Math.random() * 0.25 + 's';
            house.appendChild(s);
            setTimeout(function () { s.remove(); }, 1500);
        }
    }

    /* ---------- Elfen-Schatten ---------- */
    const ELF_SVG =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 50">' +
        '<g fill="#2a0505">' +
        // Bild 1: großer Schritt
        '<path d="M10 15 L28 15 L8 3 Z"/><circle cx="7" cy="3" r="2.6"/>' +
        '<circle cx="19" cy="19.5" r="6"/><path d="M14 18 L6.5 14 L14 22 Z"/><circle cx="25.5" cy="20.5" r="1.7"/>' +
        '<path d="M15 24 L24 24 L27 37 L12 37 Z"/>' +
        '<path d="M22 26 L31 31 L29.5 33 L21 29.5 Z"/><path d="M17 26 L9 31 L10.5 33 L18.5 29.5 Z"/>' +
        '<path d="M20 36 L29 43 L33.5 43 L33.5 46 L27 46 L18 39 Z"/><path d="M16 36 L11 43 L6 43 L6 46 L12 46 L19 39 Z"/>' +
        '</g>' +
        '<g fill="#2a0505" transform="translate(40 -1.5)">' +
        // Bild 2: Beine kreuzen
        '<path d="M10 15 L28 15 L9 4 Z"/><circle cx="8" cy="4" r="2.6"/>' +
        '<circle cx="19" cy="19.5" r="6"/><path d="M14 18 L6.5 14 L14 22 Z"/><circle cx="25.5" cy="20.5" r="1.7"/>' +
        '<path d="M15 24 L24 24 L26 37 L13 37 Z"/>' +
        '<path d="M22 26 L27 33 L25 34.5 L20.5 29.5 Z"/><path d="M17 26 L13 33 L15 34.5 L19 29.5 Z"/>' +
        '<path d="M17 36 L18.5 47 L25 47 L25 44.5 L22 44.5 L21.5 36 Z"/><path d="M19 36 L14 42 L16.5 44 L22.5 38 Z"/>' +
        '</g></svg>';

    function runElf(b, opts) {
        const elf = b && b.querySelector('.elf');
        if (!elf || elf.classList.contains('run')) return;
        opts = opts || {};
        const back = opts.back !== undefined ? opts.back : Math.random() < 0.5;
        elf.classList.toggle('back', back);
        elf.classList.toggle('small', Math.random() < 0.3);
        elf.style.setProperty('--dur', (opts.dur || 1.1 + Math.random() * 0.9).toFixed(2) + 's');
        elf.classList.add('run');
        const done = function (e) {
            if (e.animationName !== 'elfRun' && e.animationName !== 'elfRunBack') return;
            elf.removeEventListener('animationend', done);
            elf.classList.remove('run');
        };
        elf.addEventListener('animationend', done);
    }

    function scheduleElves() {
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) return;
        (function next() {
            setTimeout(function () {
                if (!document.hidden) {
                    const open = Object.keys(buttons).filter(function (k) { return buttons[k].classList.contains('is-open'); });
                    if (open.length) {
                        const b = buttons[open[Math.floor(Math.random() * open.length)]];
                        const back = Math.random() < 0.5;
                        runElf(b, { back: back });
                        // manchmal jagt eine zweite Elfe hinterher
                        if (Math.random() < 0.25) {
                            setTimeout(function () {
                                const elf = b.querySelector('.elf');
                                if (elf) elf.classList.remove('run');
                                runElf(b, { back: back, dur: 0.9 });
                            }, 1300);
                        }
                    }
                }
                next();
            }, 2200 + Math.random() * 3800);
        })();
    }

    /* ---------- Weihnachtsmann fliegt vorbei ---------- */
    function buildSleigh() {
        const C = '#040817';
        let deer = '';
        let legsA = '';
        let legsB = '';
        [96, 146, 196, 246].forEach(function (x, i) {
            const y = 34 - i * 1.5;
            deer +=
                '<ellipse cx="' + (x + 16) + '" cy="' + y + '" rx="14" ry="6.5"/>' +
                '<path d="M' + (x + 26) + ' ' + (y - 3) + ' L' + (x + 33) + ' ' + (y - 13) + ' L' + (x + 37) + ' ' + (y - 11) + ' L' + (x + 31) + ' ' + (y + 1) + 'z"/>' +
                '<ellipse cx="' + (x + 37) + '" cy="' + (y - 13) + '" rx="5.5" ry="3.2" transform="rotate(-12 ' + (x + 37) + ' ' + (y - 13) + ')"/>' +
                '<path d="M' + (x + 1) + ' ' + (y - 3) + ' l-5 -3 l2 5z"/>' +
                '<path d="M' + (x + 34) + ' ' + (y - 15) + ' l-3 -8 M' + (x + 32.5) + ' ' + (y - 19) + ' l-5 -1 M' + (x + 33.5) + ' ' + (y - 21) + ' l2 -4 M' + (x + 36) + ' ' + (y - 15) + ' l1 -8 M' + (x + 36.5) + ' ' + (y - 19.5) + ' l4 -2" stroke="' + C + '" stroke-width="1.4" stroke-linecap="round" fill="none"/>';
            legsA +=
                '<path d="M' + (x + 25) + ' ' + (y + 4) + ' l9 6 M' + (x + 22) + ' ' + (y + 5) + ' l6 8 M' + (x + 8) + ' ' + (y + 4) + ' l-10 5 M' + (x + 10) + ' ' + (y + 5) + ' l-7 8"/>';
            legsB +=
                '<path d="M' + (x + 25) + ' ' + (y + 4) + ' l2 7 l4 1 M' + (x + 22) + ' ' + (y + 5) + ' l1 8 M' + (x + 8) + ' ' + (y + 4) + ' l1 7 l-4 2 M' + (x + 10) + ' ' + (y + 5) + ' l3 8"/>';
        });
        const svg =
            '<svg viewBox="0 0 300 64" aria-hidden="true">' +
            '<g fill="' + C + '">' +
            // Zügel
            '<path d="M60 27 Q160 40 283 19" stroke="' + C + '" stroke-width="1" fill="none"/>' +
            // Schlitten mit Kufe
            '<path d="M10 42 Q6 24 20 22 L28 22 L32 31 L62 31 Q71 31 70 39 L66 47 L16 47 Q10 47 10 42Z"/>' +
            '<path d="M3 55 L64 55 Q76 55 78 47" stroke="' + C + '" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
            '<path d="M20 47 V55 M56 47 V55" stroke="' + C + '" stroke-width="2"/>' +
            // Geschenkesack
            '<circle cx="24" cy="19" r="9.5"/><path d="M21 10 l2 -5 l3 5z"/>' +
            // Weihnachtsmann
            '<path d="M36 31 Q35 19 45 19 Q54 20 53 31Z"/>' +
            '<circle cx="46" cy="15" r="5.2"/>' +
            '<path d="M41 13 Q46 6 55 4 Q53 9 51 12Z"/><circle cx="56" cy="4" r="2"/>' +
            '<path d="M42 17 Q46 25 51 18Z"/>' +
            '<path d="M50 23 L61 27" stroke="' + C + '" stroke-width="3" stroke-linecap="round"/>' +
            deer +
            '</g>' +
            '<g class="legs-a" stroke="' + C + '" stroke-width="2.2" stroke-linecap="round" fill="none">' + legsA + '</g>' +
            '<g class="legs-b" stroke="' + C + '" stroke-width="2.2" stroke-linecap="round" fill="none">' + legsB + '</g>' +
            '<circle class="rudolph-nose" cx="' + (246 + 42.5) + '" cy="' + (34 - 4.5 - 13 + 1.2) + '" r="1.7" fill="#ff3b3b"/>' +
            '</svg>';
        document.getElementById('sleigh').innerHTML = svg;
    }

    function flySleigh() {
        const el = document.getElementById('sleigh');
        if (!el || el.classList.contains('fly')) return;
        const w = window.innerWidth;
        const sw = el.getBoundingClientRect().width || 260;
        const rtl = Math.random() < 0.5;
        // auf Höhe des Dachs fliegen, damit das Haus den Schlitten verdeckt
        const hr = document.getElementById('house').getBoundingClientRect();
        const sh = el.getBoundingClientRect().height || 50;
        const lo = Math.max(hr.top - sh * 0.3, 0);
        const hi = Math.max(hr.top + hr.height * 0.26, lo + 40);
        const y0 = lo + Math.random() * (hi - lo);
        const y1 = lo + Math.random() * (hi - lo);
        const ym = Math.max(Math.min(y0, y1) - 15 - Math.random() * 25, lo - 30);
        el.style.setProperty('--x0', (rtl ? w + 20 : -sw - 20) + 'px');
        el.style.setProperty('--x1', (rtl ? -sw - 20 : w + 20) + 'px');
        el.style.setProperty('--y0', y0 + 'px');
        el.style.setProperty('--y1', y1 + 'px');
        el.style.setProperty('--ym', ym + 'px');
        el.style.setProperty('--r0', (rtl ? 4 : -4) + 'deg');
        el.style.setProperty('--r1', (rtl ? -3 : 3) + 'deg');
        el.style.setProperty('--fly', (Math.max(8, w / 75) + Math.random() * 3).toFixed(1) + 's');
        el.classList.toggle('rtl', rtl);
        el.classList.add('fly');
        el.addEventListener('animationend', function done(e) {
            if (e.animationName !== 'sleighFly') return;
            el.removeEventListener('animationend', done);
            el.classList.remove('fly');
        });
    }

    function scheduleSleigh() {
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) return;
        (function next(first) {
            const wait = first ? 7000 + Math.random() * 9000 : 30000 + Math.random() * 45000;
            setTimeout(function () {
                if (!document.hidden) flySleigh();
                next(false);
            }, wait);
        })(true);
    }

    /* ---------- Deko ---------- */
    function buildRoofLights() {
        const g = document.getElementById('roofLights');
        const ns = 'http://www.w3.org/2000/svg';
        const colors = ['#f87171', '#fde047', '#4ade80', '#60a5fa', '#f472b6'];
        let wire = '';
        const pts = [];
        // entlang beider Dachkanten, leicht unterhalb des Schnees
        const segs = [[[14, 236], [200, 22]], [[200, 22], [386, 236]]];
        segs.forEach(function (s, si) {
            const n = 9;
            for (let i = si === 0 ? 0 : 1; i <= n; i++) {
                const t = i / n;
                pts.push([s[0][0] + (s[1][0] - s[0][0]) * t, s[0][1] + (s[1][1] - s[0][1]) * t + 10]);
            }
        });
        pts.forEach(function (p, i) {
            if (i === 0) { wire += 'M' + p[0] + ' ' + p[1]; return; }
            const q = pts[i - 1];
            wire += ' Q' + ((p[0] + q[0]) / 2) + ' ' + ((p[1] + q[1]) / 2 + 9) + ' ' + p[0] + ' ' + p[1];
        });
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', wire);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', '#1f2937');
        path.setAttribute('stroke-width', '1.5');
        g.appendChild(path);
        pts.forEach(function (p, i) {
            const c = document.createElementNS(ns, 'ellipse');
            c.setAttribute('cx', p[0]);
            c.setAttribute('cy', p[1] + 4);
            c.setAttribute('rx', 3.4);
            c.setAttribute('ry', 4.6);
            c.setAttribute('fill', colors[i % colors.length]);
            c.setAttribute('class', 'bulb');
            c.style.animationDelay = (i % 3) * 0.8 + 's';
            c.style.filter = 'drop-shadow(0 0 4px ' + colors[i % colors.length] + ')';
            g.appendChild(c);
        });
    }

    function buildSky() {
        const stars = document.getElementById('stars');
        for (let i = 0; i < 45; i++) {
            const s = document.createElement('span');
            s.style.left = Math.random() * 100 + '%';
            s.style.top = Math.random() * 45 + '%';
            s.style.animationDelay = Math.random() * 3 + 's';
            if (Math.random() < 0.2) { s.style.width = s.style.height = '3px'; }
            stars.appendChild(s);
        }
        const snow = document.getElementById('snow');
        const glyphs = ['❄', '❅', '•', '❆'];
        for (let i = 0; i < 26; i++) {
            const f = document.createElement('span');
            f.className = 'flake';
            f.textContent = glyphs[i % glyphs.length];
            f.style.left = Math.random() * 100 + '%';
            f.style.fontSize = 8 + Math.random() * 10 + 'px';
            f.style.animationDuration = 9 + Math.random() * 10 + 's';
            f.style.animationDelay = -Math.random() * 18 + 's';
            f.style.opacity = 0.35 + Math.random() * 0.5;
            snow.appendChild(f);
        }
    }

    /* ---------- Start ---------- */
    document.documentElement.style.setProperty('--elf', 'url("data:image/svg+xml,' + encodeURIComponent(ELF_SVG) + '")');

    window.addEventListener('DOMContentLoaded', function () {
        if (DEBUG) showDebugBadge();
        buildSky();
        buildRoofLights();
        buildWindows();
        updateStates();
        scheduleElves();
        buildSleigh();
        scheduleSleigh();
        const letter = document.getElementById('letter');
        letter.addEventListener('click', function (e) {
            if (e.target === letter || e.target.closest('[data-close]')) hideLetter();
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideLetter(); });
        // um Mitternacht das nächste Fenster freigeben
        setInterval(function () { if (currentDay() !== today) updateStates(); }, 30000);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden && currentDay() !== today) updateStates();
        });
    });

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js').catch(function () { /* offline-Modus optional */ });
        });
    }

    // für Tests
    window.__elfenhaus = { runElf: function (d) { runElf(buttons[d]); }, currentDay: currentDay, flySleigh: flySleigh };
})();
