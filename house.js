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
        6: { url: 'tuerchen-6.html', label: 'zum Elfen-Suchbild' },
        8: { url: 'tuerchen-8.html', label: 'zur Wortschlange' },
        10: { url: 'tuerchen-10.html', label: 'zur Geschenke-Rutsche' },
        11: { url: 'tuerchen-11.html', label: 'zum Elfen-Lieferdienst' },
        12: { url: 'tuerchen-12.html', label: 'zum Wichteldorf' },
        14: { url: 'tuerchen-14.html', label: 'zu den Sand-Lastern' },
        15: { url: 'tuerchen-15.html', label: 'zum Krimi im Elfenhaus' },
        18: { url: 'tuerchen-18.html', label: 'zur Schneeballschlacht' },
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
     * Das Haus ist ein Sprite (assets/sprites/house.webp, erzeugt von tools/cut_house.py).
     * Die Scheiben im Sprite sind durchsichtig – ihre Lage (in Bildpixeln) steht hier:
     */
    const HOUSE = {"w": 474, "h": 876, "glass": [[199, 139, 279, 216], [87, 289, 139, 341], [256, 293, 287, 340], [342, 290, 392, 341], [192, 305, 223, 340], [88, 389, 141, 441], [192, 394, 222, 439], [255, 394, 286, 439], [342, 388, 392, 441], [88, 484, 141, 536], [192, 489, 222, 534], [255, 489, 286, 534], [342, 483, 392, 536], [88, 579, 141, 631], [342, 578, 392, 631], [192, 584, 222, 629], [255, 584, 286, 629], [88, 672, 140, 730], [190, 678, 222, 728], [256, 678, 287, 728], [341, 672, 392, 729], [89, 782, 134, 820], [347, 783, 391, 820]], "door": [202, 768, 278, 840], "lamps": [[163, 797], [317, 797]], "bulbs": [[36, 284], [56, 262], [72, 242], [104, 208], [133, 178], [165, 142], [195, 108], [221, 79], [258, 78], [289, 114], [315, 143], [343, 176], [369, 204], [396, 237], [417, 260], [442, 282]], "chimney": [378, 44]};

    // Zahlen-Verteilung wie bei einem echten Adventskalender (5 Etagen à 4 Fenster)
    const GRID = [
        [17, 3, 11, 20],
        [8, 22, 1, 14],
        [12, 5, 19, 9],
        [21, 15, 2, 7],
        [4, 18, 10, 23]
    ];

    function buildLayout() {
        const glass = HOUSE.glass.slice().sort(function (a, b) { return a[1] - b[1]; });
        const round = glass.shift(); // oberstes = Rundfenster im Giebel
        const rows = [];
        glass.forEach(function (w) {
            const cy = (w[1] + w[3]) / 2;
            let row = rows.find(function (r) { return Math.abs(r.cy - cy) < 30; });
            if (!row) { row = { cy: cy, items: [] }; rows.push(row); }
            row.items.push(w);
        });
        rows.sort(function (a, b) { return a.cy - b.cy; });
        rows.forEach(function (r) {
            r.items.sort(function (a, b) { return a[0] - b[0]; });
            // Fenster einer Etage auf gleiche Höhe bringen (Plakette verdeckt eine Bogenspitze)
            const top = Math.min.apply(null, r.items.map(function (w) { return w[1]; }));
            r.items.forEach(function (w) { if (w[2] - w[0] < 40) w[1] = Math.min(w[1], top + 3); });
        });
        const list = [{ day: 24, shape: 'round', box: round, big: true }];
        for (let r = 0; r < 5; r++) {
            rows[r].items.forEach(function (w, c) {
                list.push({ day: GRID[r][c], shape: 'arch', box: w, narrow: c === 1 || c === 2 });
            });
        }
        const ground = rows[5].items;
        list.push({ day: 13, shape: 'arch', box: ground[0] });
        list.push({ day: 6, shape: 'door', box: HOUSE.door });
        list.push({ day: 16, shape: 'arch', box: ground[1] });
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
    /** gemeinsamer AudioContext aus music.js (Musik und Klänge teilen sich einen Context) */
    function getAudio() {
        return window.XmasMusic ? window.XmasMusic.getAudio() : null;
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

    const rooms = {};

    function place(el, box, pad) {
        el.style.left = pct(box[0] - pad, HOUSE.w);
        el.style.top = pct(box[1] - pad, HOUSE.h);
        el.style.width = pct(box[2] - box[0] + pad * 2, HOUSE.w);
        el.style.height = pct(box[3] - box[1] + pad * 2, HOUSE.h);
    }

    function buildWindows() {
        const box = document.getElementById('windows');
        const roomLayer = document.getElementById('rooms');
        LAYOUT.forEach(function (w) {
            const letter = CONTENT[w.day] && CONTENT[w.day].letter;
            const roomHTML = '<span class="elf"></span>' + (letter ? '<span class="win-letter" aria-hidden="true"></span>' : '');

            // Raum hinter der durchsichtigen Scheibe (die Tür ist nicht durchsichtig → Raum im Knopf)
            let room;
            if (w.shape !== 'door') {
                room = document.createElement('span');
                room.className = 'win-room';
                room.innerHTML = roomHTML;
                place(room, w.box, 5);
                room.style.setProperty('--d', -((w.day * 0.73) % 4).toFixed(2) + 's');
                roomLayer.appendChild(room);
            }

            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'win shape-' + w.shape + (w.big ? ' big' : '') + (w.narrow ? ' narrow' : '') +
                (CONTENT[w.day] ? (letter ? ' has-letter' : ' has-content') : '');
            b.dataset.day = w.day;
            place(b, w.box, w.shape === 'door' ? 0 : 2);
            const bw = w.box[2] - w.box[0];
            const bh = w.box[3] - w.box[1];
            b.style.setProperty('--num', (Math.min(bw * 0.62, bh * 0.5) / HOUSE.w * 100).toFixed(2) + 'cqw');
            b.style.setProperty('--d', -((w.day * 0.73) % 4).toFixed(2) + 's');
            b.innerHTML =
                (w.shape === 'door' ? '<span class="win-room">' + roomHTML + '</span>' : '') +
                '<span class="shutter l"></span><span class="shutter r"></span>' +
                '<span class="win-num">' + w.day + '</span>' +
                '<span class="win-tag">heute</span>';
            if (w.shape === 'door') room = b.querySelector('.win-room');
            b.addEventListener('click', function () { onTap(w.day); });
            box.appendChild(b);
            buttons[w.day] = b;
            rooms[w.day] = room;
        });
    }

    /** Lichterkette am Dach, Laternen an der Tür und Rauch – leuchten über dem Sprite */
    function buildLights() {
        const layer = document.getElementById('houseLights');
        HOUSE.bulbs.forEach(function (p, i) {
            const s = document.createElement('span');
            s.className = 'flare bulb-glow';
            s.style.backgroundImage = 'url(assets/sprites/' + (i % 3 === 1 ? 'flare-star' : 'flare-star-warm') + '.webp)';
            s.style.left = pct(p[0], HOUSE.w);
            s.style.top = pct(p[1], HOUSE.h);
            s.style.animationDelay = -((i * 0.53) % 2.4).toFixed(2) + 's';
            layer.appendChild(s);
        });
        HOUSE.lamps.forEach(function (p) {
            const s = document.createElement('span');
            s.className = 'flare steady lamp-glow';
            s.style.backgroundImage = 'url(assets/sprites/flare-warm-big.webp)';
            s.style.left = pct(p[0], HOUSE.w);
            s.style.top = pct(p[1], HOUSE.h);
            layer.appendChild(s);
        });
        const smoke = document.querySelector('.house .smoke');
        if (smoke) {
            smoke.style.left = pct(HOUSE.chimney[0], HOUSE.w);
            smoke.style.top = pct(HOUSE.chimney[1], HOUSE.h);
        }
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
            const room = rooms[day];
            if (room && room.parentNode !== b) {
                room.classList.toggle('is-open', s === 'open');
                room.classList.toggle('is-today', s === 'today');
                room.classList.toggle('is-closed', s === 'closed');
            }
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
        const room = b && rooms[b.dataset.day];
        const elf = room && room.querySelector('.elf');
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
                                const elf = rooms[b.dataset.day] && rooms[b.dataset.day].querySelector('.elf');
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
        // Filmstreifen mit 4 Galopp-Bildern (Hufe in verschiedenen Stellungen), siehe tools/cut_house.py
        const run = document.createElement('div');
        run.className = 'sleigh-run';
        document.getElementById('sleigh').appendChild(run);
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
        buildLights();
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
