/* =========================================================
   Türchen 15 – Krimi im Elfenhaus
   Logikrätsel: Jede Zeile und jede Spalte hat genau eine Figur.
   Aus den Aussagen der Verdächtigen ergibt sich, wo alle standen –
   und wer als Einziger mit dem Gegenstand im Raum war.
   Die Fälle (mit geprüft eindeutiger Lösung) kommen aus
   assets/krimi/faelle.js, erzeugt von tools/make_krimi.py.
   ========================================================= */
(function () {
    'use strict';
    const DATA = window.KRIMI;
    const CASES = DATA.faelle;
    const FIG = DATA.figuren;
    const KEY = 'tuerchen15_krimi';
    const DEBUG = new URLSearchParams(location.search).get('debug') === 'true';

    const STAND = { '.': 1, c: 1, s: 1, b: 1 };
    const ROOM_COLORS = ['#f6e7b8', '#f9d5c5', '#cfe8d5', '#ddd3f0', '#cfe1f3', '#f3d1dc', '#e8dcc6'];
    const WIN_SIDE = { N: [-1, 0], S: [1, 0], W: [0, -1], E: [0, 1] };

    const board = document.getElementById('board');
    const ctx = board.getContext('2d');
    const cardsEl = document.getElementById('cards');
    const statusEl = document.getElementById('status');
    const accuseBtn = document.getElementById('btnAccuse');

    // Endtexte je Fall
    const ENDE = {
        plaetzchen: function (n) { return n + ' konnte nicht widerstehen – die Plätzchen dufteten einfach zu gut. Zur Strafe backt ' + n + ' heute ein neues Blech für alle!'; },
        glocke: function (n) { return n + ' wollte die Glocke nur heimlich polieren, damit sie an Heiligabend besonders hell klingt. Rudolph ist trotzdem erleichtert.'; },
        stern: function (n) { return n + ' hatte den Stern abgenommen, um ihn mit Goldstaub neu zu bemalen – als Überraschung. Jetzt strahlt er heller als je zuvor auf der Baumspitze!'; }
    };

    const imgs = {};
    function img(src) {
        if (!imgs[src]) { const im = new Image(); im.onload = function () { dirty = true; }; im.src = src; imgs[src] = im; }
        return imgs[src];
    }
    ['tree', 'gift-rot', 'gift-gold', 'holly'].forEach(function (n) { img('assets/sprites/' + n + '.webp'); });
    Object.keys(FIG).forEach(function (k) { img(FIG[k].bild); });
    CASES.forEach(function (c) { img(spriteSrc(c.gegenstand.sprite)); });
    function spriteSrc(n) { return 'assets/sprites/' + n + '.webp'; }

    let progress = loadProgress();
    let ci = 0, C, N, tokens, item, st, selected = null, mode = 'place', dirty = true;
    let cell = 40, ox = 0, oy = 0, dpr = 1, roomColor = {}, roomLabelCell = {};
    let flash = null;   // {r,c,t} kurzer roter Blitz bei ungültigem Feld

    function loadProgress() {
        try { return Object.assign({ cases: {}, done: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
        catch (e) { return { cases: {}, done: [] }; }
    }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* optional */ } }

    /* ---------- Fall laden ---------- */
    function startCase(i) {
        ci = i; C = CASES[i]; N = C.rooms.length;
        item = C.gegenstand.id;
        tokens = C.figuren.concat([item]);
        st = progress.cases[C.id] || (progress.cases[C.id] = { pos: {}, marks: [], hints: 0, locked: [], solved: false });
        selected = null;
        // Raumfarben und Platz für das Raum-Schild (erste Zelle oben links)
        roomColor = {}; roomLabelCell = {};
        let k = 0;
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const id = C.rooms[r][c];
            if (!(id in roomColor)) { roomColor[id] = ROOM_COLORS[k++ % ROOM_COLORS.length]; roomLabelCell[id] = [r, c]; }
        }
        document.getElementById('caseTitle').textContent = 'Fall ' + (i + 1) + ': ' + C.titel;
        document.getElementById('caseIntro').textContent = C.intro;
        renderDots();
        renderCards();
        resize();
        update();
    }

    function renderDots() {
        const el = document.getElementById('caseDots');
        el.innerHTML = '';
        CASES.forEach(function (c, i) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'dot' + (i === ci ? ' current' : '') + (progress.done.indexOf(c.id) >= 0 ? ' done' : '');
            b.textContent = progress.done.indexOf(c.id) >= 0 ? '✓ ' + (i + 1) : 'Fall ' + (i + 1);
            b.disabled = !DEBUG && i > 0 && progress.done.indexOf(CASES[i - 1].id) < 0;
            b.addEventListener('click', function () { startCase(i); });
            el.appendChild(b);
        });
    }

    function nameOf(t) { return t === item ? C.gegenstand.name : FIG[t].name; }
    function photoOf(t) { return t === item ? spriteSrc(C.gegenstand.sprite) : FIG[t].bild; }

    const trayEl = document.getElementById('tray');
    function renderTray() {
        trayEl.innerHTML = '';
        tokens.forEach(function (t) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'chip' + (t === item ? ' item' : '');
            b.dataset.t = t;
            const contain = t === item || FIG[t].bild.indexOf('elf6') < 0;
            b.innerHTML = '<span class="chip-photo' + (contain ? ' contain' : '') + '" style="background-image:url(' + photoOf(t) + ')"></span><span class="chip-name">' + nameOf(t) + '</span>';
            b.addEventListener('click', function () { select(t); });
            trayEl.appendChild(b);
        });
    }

    function renderCards() {
        renderTray();
        cardsEl.innerHTML = '';
        tokens.forEach(function (t) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 's-card' + (t === item ? ' item' : '');
            b.dataset.t = t;
            const contain = t === item || FIG[t].bild.indexOf('elf6') < 0;
            const clues = (C.hinweise[t] || []);
            b.innerHTML = '<span class="s-photo' + (contain ? ' contain' : '') + '" style="background-image:url(' + photoOf(t) + ')"></span>' +
                '<span class="s-body"><span class="s-name">' + nameOf(t) + '</span>' +
                (clues.length ? clues.map(function (h) { return '<span class="s-clue">' + h + '</span>'; }).join('')
                    : '<span class="s-clue"><i>' + (t === item ? 'Wo lag ' + (C.gegenstand.nom.indexOf('Der') === 0 ? 'er' : 'sie') + ' nur?' : 'schweigt.') + '</i></span>') +
                '</span>';
            b.querySelector('.s-name').style.display = 'block';
            b.querySelectorAll('.s-clue').forEach(function (x) { x.style.display = 'block'; });
            b.addEventListener('click', function () { select(t); });
            cardsEl.appendChild(b);
        });
        const rule = document.createElement('div');
        rule.className = 'rule-card';
        rule.innerHTML = '🔎 <b>Der Täter</b> war als Einziger mit ' + (C.gegenstand.nom.indexOf('Der') === 0 ? 'dem ' : 'der ') + C.gegenstand.name +
            ' im selben Raum. Jede Zeile und jede Spalte hat genau eine Figur.';
        cardsEl.appendChild(rule);
    }

    function select(t) {
        selected = t;
        if (t && mode !== 'place') setMode('place');
        document.querySelectorAll('.s-card, .chip').forEach(function (b) { b.classList.toggle('selected', b.dataset.t === t); });
        dirty = true;
        update();
    }

    function setMode(m) {
        mode = m;
        document.getElementById('modePlace').classList.toggle('active', m === 'place');
        document.getElementById('modeMark').classList.toggle('active', m === 'mark');
        document.getElementById('modePlace').setAttribute('aria-checked', m === 'place');
        document.getElementById('modeMark').setAttribute('aria-checked', m === 'mark');
        if (m === 'mark') { selected = null; document.querySelectorAll('.s-card, .chip').forEach(function (b) { b.classList.remove('selected'); }); }
        dirty = true;
        update();
    }

    /* ---------- Spiellogik ---------- */
    function at(r, c) {
        for (const t of tokens) { const p = st.pos[t]; if (p && p[0] === r && p[1] === c) return t; }
        return null;
    }
    function markIdx(r, c) { return st.marks.indexOf(r * N + c); }
    function conflicts() {
        const bad = {};
        tokens.forEach(function (a) {
            const p = st.pos[a]; if (!p) return;
            tokens.forEach(function (b) {
                if (a === b) return;
                const q = st.pos[b]; if (!q) return;
                if (p[0] === q[0] || p[1] === q[1]) bad[a] = true;
            });
        });
        return bad;
    }
    function placedCount() { return tokens.filter(function (t) { return st.pos[t]; }).length; }

    function tapCell(r, c) {
        if (st.solved) return;
        const here = at(r, c);
        if (mode === 'mark') {
            if (here) return;
            const i = markIdx(r, c);
            if (i >= 0) st.marks.splice(i, 1); else st.marks.push(r * N + c);
            save(); dirty = true; return;
        }
        if (!selected) {
            if (here) select(here);
            return;
        }
        if (here === selected) {         // gleiche Figur nochmal antippen: wieder wegnehmen
            if (st.locked.indexOf(selected) >= 0) return;
            delete st.pos[selected]; select(null); save(); update(); return;
        }
        if (here) {                      // andere Figur: diese auswählen
            select(here); return;
        }
        if (!STAND[C.furn[r][c]]) { flash = { r: r, c: c, t: performance.now() }; say('Dort kann niemand stehen.', true); dirty = true; return; }
        if (st.locked.indexOf(selected) >= 0) { say('Diese Figur ist schon sicher platziert 📌', false); return; }
        const i = markIdx(r, c);
        if (i >= 0) st.marks.splice(i, 1);
        st.pos[selected] = [r, c];
        // nächste noch freie Figur vorwählen
        const next = tokens.find(function (t) { return !st.pos[t]; });
        select(next || null);
        save();
        update();
    }

    let sayTimer = 0;
    function say(msg, warn) {
        statusEl.textContent = msg;
        statusEl.classList.toggle('warn', !!warn);
        clearTimeout(sayTimer);
        sayTimer = setTimeout(update, 2200);
    }

    function update() {
        const bad = conflicts();
        const n = placedCount();
        document.querySelectorAll('.s-card, .chip').forEach(function (b) {
            b.classList.toggle('placed', !!st.pos[b.dataset.t]);
            b.classList.toggle('locked', st.locked.indexOf(b.dataset.t) >= 0);
        });
        const nBad = Object.keys(bad).length;
        if (st.solved) { statusEl.textContent = '✓ Fall gelöst'; statusEl.classList.remove('warn'); }
        else if (nBad) { statusEl.textContent = 'Zwei Figuren teilen sich eine Zeile oder Spalte'; statusEl.classList.add('warn'); }
        else if (selected) { statusEl.textContent = 'Wohin kommt ' + nameOf(selected) + '?'; statusEl.classList.remove('warn'); }
        else { statusEl.textContent = n + ' von ' + tokens.length + ' gesetzt'; statusEl.classList.remove('warn'); }
        const ready = n === tokens.length && !nBad && !st.solved;
        accuseBtn.disabled = !ready;
        accuseBtn.classList.toggle('ready', ready);
        dirty = true;
    }

    function hint() {
        if (st.solved) return;
        // erste Figur, die falsch oder gar nicht steht, richtig hinstellen und festpinnen
        const wrong = tokens.filter(function (t) {
            const p = st.pos[t], s = C.loesung[t];
            return !p || p[0] !== s[0] || p[1] !== s[1];
        }).filter(function (t) { return t !== item; });
        const pick = wrong.length ? wrong : tokens.filter(function (t) {
            const p = st.pos[t], s = C.loesung[t]; return !p || p[0] !== s[0] || p[1] !== s[1];
        });
        if (!pick.length) { say('Alles steht richtig – jetzt anklagen!', false); return; }
        const t = pick[Math.floor(Math.random() * pick.length)];
        const s = C.loesung[t];
        // wer auf dem Zielfeld steht, wird zurückgenommen
        const other = at(s[0], s[1]);
        if (other) delete st.pos[other];
        st.pos[t] = [s[0], s[1]];
        const mi = markIdx(s[0], s[1]); if (mi >= 0) st.marks.splice(mi, 1);
        if (st.locked.indexOf(t) < 0) st.locked.push(t);
        st.hints++;
        save();
        select(null);
        say('💡 ' + nameOf(t) + ' steht jetzt sicher richtig.', false);
    }

    function openAccuse() {
        const wrong = tokens.filter(function (t) {
            const p = st.pos[t], s = C.loesung[t]; return p[0] !== s[0] || p[1] !== s[1];
        }).length;
        const modal = document.getElementById('accuseModal');
        const title = document.getElementById('accuseTitle');
        const list = document.getElementById('accuseList');
        list.innerHTML = '';
        title.textContent = 'Wer hat ' + (C.gegenstand.nom.indexOf('Der') === 0 ? 'den ' : 'die ') + C.gegenstand.name + ' genommen?';
        C.figuren.forEach(function (t) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'accuse-pick';
            const contain = FIG[t].bild.indexOf('elf6') < 0;
            b.innerHTML = '<span class="s-photo' + (contain ? ' contain' : '') + '" style="display:block;background-image:url(' + FIG[t].bild + ')"></span>' + FIG[t].name;
            b.addEventListener('click', function () { modal.classList.remove('open'); judge(t, wrong); });
            list.appendChild(b);
        });
        modal.classList.add('open');
    }

    function judge(t, wrong) {
        const thief = C.taeter;
        const box = document.getElementById('resultModal');
        const main = document.getElementById('resultMain');
        if (wrong === 0 && t === thief) {
            st.solved = true;
            if (progress.done.indexOf(C.id) < 0) progress.done.push(C.id);
            save();
            if (window.celebrateWin) window.celebrateWin();
            document.getElementById('resultEmoji').textContent = '🕵️‍♀️🎉';
            document.getElementById('resultTitle').textContent = FIG[thief].name + ' war es!';
            document.getElementById('resultText').textContent = ENDE[C.id](FIG[thief].name) +
                (st.hints ? ' (' + st.hints + (st.hints === 1 ? ' Tipp' : ' Tipps') + ' benutzt)' : ' Ganz ohne Tipp – Meisterdetektivin!');
            const last = ci === CASES.length - 1;
            main.textContent = last ? '🏠 Zurück zum Elfenhaus' : '➜ Fall ' + (ci + 2);
            main.onclick = function () {
                box.classList.remove('open');
                if (last) location.href = './' + location.search;
                else startCase(ci + 1);
            };
            if (last && CASES.every(function (c) { return progress.done.indexOf(c.id) >= 0; })) {
                document.getElementById('resultText').textContent += ' Alle drei Fälle gelöst – du bist die beste Detektivin am ganzen Nordpol! ❤️';
            }
            renderDots();
            update();
        } else {
            document.getElementById('resultEmoji').textContent = '🤔';
            if (wrong > 0) {
                document.getElementById('resultTitle').textContent = 'Hmm, nicht ganz …';
                document.getElementById('resultText').textContent = 'Deine Skizze passt noch nicht zu allen Aussagen: ' +
                    (wrong === 1 ? 'eine Figur steht' : wrong + ' Figuren stehen') + ' noch an der falschen Stelle. Lies die Hinweise nochmal genau!';
            } else {
                document.getElementById('resultTitle').textContent = 'Falsche Spur!';
                document.getElementById('resultText').textContent = 'Alle stehen richtig – aber ' + FIG[t].name +
                    ' war nicht allein mit ' + (C.gegenstand.nom.indexOf('Der') === 0 ? 'dem ' : 'der ') + C.gegenstand.name + '. Schau, wer im selben Raum war!';
            }
            main.textContent = 'Weiter ermitteln';
            main.onclick = function () { box.classList.remove('open'); };
        }
        box.classList.add('open');
    }

    /* ---------- Zeichnen ---------- */
    function resize() {
        const wrap = board.parentElement;
        const w = Math.min(wrap.clientWidth || 360, 480);
        dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const pad = Math.round(w * 0.045);
        cell = (w - 2 * pad) / N;
        ox = pad; oy = pad;
        board.style.height = w + 'px';
        board.width = Math.round(w * dpr);
        board.height = Math.round(w * dpr);
        dirty = true;
    }

    function rr(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    function same(r, c, ch) { return r >= 0 && c >= 0 && r < N && c < N && C.furn[r][c] === ch; }
    function sprite(src, x, y, s) {
        const im = img(src);
        if (!im.complete || !im.naturalWidth) return;
        const k = Math.min(s / im.naturalWidth, s / im.naturalHeight);
        const w = im.naturalWidth * k, h = im.naturalHeight * k;
        ctx.drawImage(im, x + (s - w) / 2, y + (s - h) / 2, w, h);
    }

    function drawFurniture(r, c) {
        const ch = C.furn[r][c];
        const x = ox + c * cell, y = oy + r * cell, s = cell;
        const m = s * 0.1;
        ctx.save();
        if (ch === 'c') {   // Teppich, angrenzende Teppiche verschmelzen
            const l = same(r, c - 1, 'c') ? 0 : m, rt = same(r, c + 1, 'c') ? 0 : m;
            const t = same(r - 1, c, 'c') ? 0 : m, b = same(r + 1, c, 'c') ? 0 : m;
            ctx.fillStyle = '#b8483e';
            ctx.fillRect(x + l, y + t, s - l - rt, s - t - b);
            ctx.strokeStyle = '#f3c77a'; ctx.lineWidth = Math.max(1, s * 0.035);
            ctx.setLineDash([s * 0.08, s * 0.06]);
            ctx.strokeRect(x + l + s * 0.08, y + t + s * 0.08, s - l - rt - s * 0.16, s - t - b - s * 0.16);
            ctx.setLineDash([]);
        } else if (ch === 's') {   // Sessel von oben (wie im Rätselbuch): Lehne, Armlehnen, Sitz
            ctx.lineWidth = Math.max(1, s * 0.03); ctx.strokeStyle = '#7a6a58';
            ctx.fillStyle = '#efe6d8';
            rr(x + s * 0.17, y + s * 0.16, s * 0.66, s * 0.22, s * 0.09); ctx.fill(); ctx.stroke();        // Lehne
            rr(x + s * 0.17, y + s * 0.3, s * 0.15, s * 0.5, s * 0.07); ctx.fill(); ctx.stroke();          // Armlehne links
            rr(x + s * 0.68, y + s * 0.3, s * 0.15, s * 0.5, s * 0.07); ctx.fill(); ctx.stroke();          // Armlehne rechts
            ctx.fillStyle = '#ffffff';
            rr(x + s * 0.32, y + s * 0.36, s * 0.36, s * 0.42, s * 0.07); ctx.fill(); ctx.stroke();        // Sitz
        } else if (ch === 'b') {   // Bett (oberes Feld mit Kissen)
            const top = !same(r - 1, c, 'b'), bot = !same(r + 1, c, 'b');
            ctx.fillStyle = '#7a4f2e';
            rr(x + s * 0.12, y + (top ? s * 0.1 : -1), s * 0.76, s - (top ? s * 0.1 : -1) - (bot ? s * 0.1 : -1), s * 0.08); ctx.fill();
            ctx.fillStyle = '#5b8fd1';
            ctx.fillRect(x + s * 0.17, y + (top ? s * 0.42 : 0), s * 0.66, s - (top ? s * 0.42 : 0) - (bot ? s * 0.16 : 0));
            if (top) { ctx.fillStyle = '#fffaf0'; rr(x + s * 0.22, y + s * 0.16, s * 0.56, s * 0.22, s * 0.08); ctx.fill(); }
            ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = s * 0.03;
            ctx.beginPath(); ctx.moveTo(x + s * 0.17, y + (top ? s * 0.5 : s * 0.15)); ctx.lineTo(x + s * 0.83, y + (top ? s * 0.5 : s * 0.15)); ctx.stroke();
        } else if (ch === 'T') {   // Tisch
            const l = same(r, c - 1, 'T') ? 0 : m, rt = same(r, c + 1, 'T') ? 0 : m;
            const t = same(r - 1, c, 'T') ? 0 : m, b = same(r + 1, c, 'T') ? 0 : m;
            ctx.fillStyle = '#b07a4a';
            rr(x + l, y + t, s - l - rt, s - t - b, (l && t) ? s * 0.08 : 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(x + l + s * 0.06, y + t + s * 0.06, s - l - rt - s * 0.12, s * 0.08);
            ctx.fillStyle = '#fffaf0';   // Teller
            ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.16, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#d6c3a5'; ctx.lineWidth = s * 0.025; ctx.stroke();
        } else if (ch === 'O') {   // Ofen / Kamin
            ctx.fillStyle = '#5b5552'; rr(x + m, y + m, s - 2 * m, s - 2 * m, s * 0.06); ctx.fill();
            ctx.fillStyle = '#2b2725'; rr(x + s * 0.25, y + s * 0.35, s * 0.5, s * 0.42, s * 0.1); ctx.fill();
            const g = ctx.createRadialGradient(x + s / 2, y + s * 0.62, 1, x + s / 2, y + s * 0.62, s * 0.25);
            g.addColorStop(0, '#ffe08a'); g.addColorStop(0.6, '#f97316'); g.addColorStop(1, 'rgba(249,115,22,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + s / 2, y + s * 0.62, s * 0.2, 0, Math.PI * 2); ctx.fill();
        } else if (ch === 'R') {   // Regal mit Büchern
            ctx.fillStyle = '#7a4f2e'; ctx.fillRect(x + m, y + m, s - 2 * m, s - 2 * m);
            const cols = ['#c0392b', '#2e7d4f', '#e3a73a', '#3b6fb6', '#8e5aa8'];
            for (let row = 0; row < 2; row++) {
                const by = y + m + s * 0.06 + row * (s - 2 * m) / 2;
                for (let i = 0; i < 5; i++) {
                    ctx.fillStyle = cols[(i + row * 2 + r + c) % 5];
                    ctx.fillRect(x + m + s * 0.06 + i * s * 0.14, by, s * 0.11, (s - 2 * m) / 2 - s * 0.1);
                }
            }
        } else if (ch === 'X') {
            sprite('assets/sprites/tree.webp', x - s * 0.05, y - s * 0.12, s * 1.1);
        } else if (ch === 'G') {
            sprite('assets/sprites/' + ((r + c) % 2 ? 'gift-gold' : 'gift-rot') + '.webp', x + s * 0.1, y + s * 0.1, s * 0.8);
        } else if (ch === 'P') {
            sprite('assets/sprites/holly.webp', x + s * 0.05, y + s * 0.15, s * 0.9);
        }
        ctx.restore();
    }

    function drawToken(t, r, c, bad, isSel) {
        const x = ox + (c + 0.5) * cell, y = oy + (r + 0.5) * cell, R = cell * 0.42;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = cell * 0.12; ctx.shadowOffsetY = cell * 0.04;
        ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fillStyle = t === item ? '#fff4d6' : '#dbeafe'; ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, R - 1, 0, Math.PI * 2); ctx.clip();
        const im = img(photoOf(t));
        if (im.complete && im.naturalWidth) {
            const cover = FIG[t] && FIG[t].bild.indexOf('elf6') >= 0;
            if (cover) {
                ctx.drawImage(im, x - R, y - R, 2 * R, 2 * R);
            } else {
                sprite(photoOf(t), x - R * 0.8, y - R * 0.8, R * 1.6);
            }
        }
        ctx.restore();
        ctx.lineWidth = Math.max(2, cell * 0.07);
        ctx.strokeStyle = bad ? '#dc2626' : isSel ? '#f59e0b' : (t === item ? '#d4a017' : '#fffaf0');
        ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke();
        if (st.locked.indexOf(t) >= 0) {
            ctx.font = Math.round(cell * 0.3) + 'px sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('📌', x + R * 0.75, y - R * 0.75);
        }
        // Namensschild
        ctx.font = '800 ' + Math.max(8, Math.round(cell * 0.2)) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const label = nameOf(t);
        const tw = ctx.measureText(label).width + cell * 0.14;
        ctx.fillStyle = bad ? '#dc2626' : 'rgba(59,42,30,0.88)';
        rr(x - tw / 2, y + R * 0.62, tw, cell * 0.26, cell * 0.1); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillText(label, x, y + R * 0.62 + cell * 0.135);
    }

    function draw(now) {
        const w = board.width / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, w);
        const G = cell * N;
        // Papier-Schatten des Hauses
        ctx.fillStyle = 'rgba(80,50,20,0.15)';
        ctx.fillRect(ox + 3, oy + 4, G, G);
        // Raumböden
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            ctx.fillStyle = roomColor[C.rooms[r][c]];
            ctx.fillRect(ox + c * cell, oy + r * cell, cell + 0.5, cell + 0.5);
        }
        // Zeile/Spalte der Auswahl dezent hervorheben
        if (selected && st.pos[selected]) {
            const p = st.pos[selected];
            ctx.fillStyle = 'rgba(245,158,11,0.13)';
            ctx.fillRect(ox, oy + p[0] * cell, G, cell);
            ctx.fillRect(ox + p[1] * cell, oy, cell, G);
        }
        // Kacheln
        ctx.strokeStyle = 'rgba(80,50,20,0.16)'; ctx.lineWidth = 1;
        for (let i = 1; i < N; i++) {
            ctx.beginPath(); ctx.moveTo(ox + i * cell, oy); ctx.lineTo(ox + i * cell, oy + G); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(ox, oy + i * cell); ctx.lineTo(ox + G, oy + i * cell); ctx.stroke();
        }
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) drawFurniture(r, c);
        // Notiz-Kreuze
        ctx.strokeStyle = 'rgba(91,70,54,0.55)'; ctx.lineWidth = Math.max(1.5, cell * 0.05); ctx.lineCap = 'round';
        st.marks.forEach(function (k) {
            const r = Math.floor(k / N), c = k % N;
            const x = ox + c * cell, y = oy + r * cell, a = cell * 0.3;
            ctx.beginPath(); ctx.moveTo(x + a, y + a); ctx.lineTo(x + cell - a, y + cell - a);
            ctx.moveTo(x + cell - a, y + a); ctx.lineTo(x + a, y + cell - a); ctx.stroke();
        });
        // Wände zwischen Räumen und außen
        ctx.strokeStyle = '#3b2a1e'; ctx.lineCap = 'square';
        ctx.lineWidth = Math.max(2.5, cell * 0.09);
        ctx.beginPath();
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const x = ox + c * cell, y = oy + r * cell, id = C.rooms[r][c];
            if (c + 1 < N && C.rooms[r][c + 1] !== id) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
            if (r + 1 < N && C.rooms[r + 1][c] !== id) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
        }
        ctx.stroke();
        ctx.lineWidth = Math.max(4, cell * 0.14);
        ctx.strokeRect(ox, oy, G, G);
        // Fenster
        C.windows.forEach(function (wd) {
            const r = wd[0], c = wd[1], d = WIN_SIDE[wd[2]];
            const x = ox + c * cell, y = oy + r * cell, L = cell * 0.66, off = (cell - L) / 2;
            ctx.lineCap = 'butt';
            const seg = function () {
                ctx.beginPath();
                if (d[0]) { const yy = d[0] < 0 ? y : y + cell; ctx.moveTo(x + off, yy); ctx.lineTo(x + off + L, yy); }
                else { const xx = d[1] < 0 ? x : x + cell; ctx.moveTo(xx, y + off); ctx.lineTo(xx, y + off + L); }
                ctx.stroke();
            };
            ctx.strokeStyle = '#fbf3e4'; ctx.lineWidth = Math.max(4, cell * 0.14); seg();
            ctx.strokeStyle = '#7cc3ee'; ctx.lineWidth = Math.max(2, cell * 0.07); seg();
        });
        // Raumschilder
        ctx.font = '800 ' + Math.max(7, Math.round(cell * 0.17)) + 'px system-ui, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        Object.keys(roomLabelCell).forEach(function (id) {
            const p = roomLabelCell[id];
            const label = C.raumnamen[id].toUpperCase();
            const x = ox + p[1] * cell + cell * 0.1, y = oy + p[0] * cell + cell * 0.12;
            const tw = ctx.measureText(label).width + cell * 0.14;
            ctx.fillStyle = 'rgba(255,250,240,0.92)';
            rr(x, y, tw, cell * 0.24, cell * 0.12); ctx.fill();
            ctx.strokeStyle = 'rgba(59,42,30,0.55)'; ctx.lineWidth = 1; ctx.stroke();
            ctx.fillStyle = '#3b2a1e';
            ctx.fillText(label, x + cell * 0.07, y + cell * 0.125);
        });
        // Kompass
        ctx.fillStyle = '#7f1d1d';
        ctx.font = '900 ' + Math.round(ox * 0.62) + 'px Georgia, serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('N', ox + G - ox * 0.2, oy * 0.48);
        ctx.beginPath(); ctx.moveTo(ox + G - ox * 0.9, oy * 0.75); ctx.lineTo(ox + G - ox * 0.9, oy * 0.2);
        ctx.lineTo(ox + G - ox * 1.15, oy * 0.45); ctx.moveTo(ox + G - ox * 0.9, oy * 0.2); ctx.lineTo(ox + G - ox * 0.65, oy * 0.45);
        ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 2; ctx.stroke();
        // ungültiges Feld kurz rot
        if (flash) {
            const a = 1 - (now - flash.t) / 500;
            if (a <= 0) flash = null;
            else { ctx.fillStyle = 'rgba(220,38,38,' + (0.45 * a) + ')'; ctx.fillRect(ox + flash.c * cell, oy + flash.r * cell, cell, cell); dirty = true; }
        }
        // Figuren
        const bad = conflicts();
        tokens.forEach(function (t) {
            const p = st.pos[t];
            if (p) drawToken(t, p[0], p[1], bad[t], t === selected);
        });
        // Lösung: Raum des Gegenstands golden umrahmen
        if (st.solved) {
            const ir = C.rooms[C.loesung[item][0]][C.loesung[item][1]];
            ctx.fillStyle = 'rgba(253,224,71,0.0)';
            ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = Math.max(3, cell * 0.1);
            ctx.setLineDash([cell * 0.2, cell * 0.12]);
            ctx.beginPath();
            for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
                if (C.rooms[r][c] !== ir) continue;
                const x = ox + c * cell, y = oy + r * cell;
                if (r === 0 || C.rooms[r - 1][c] !== ir) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
                if (r === N - 1 || C.rooms[r + 1][c] !== ir) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
                if (c === 0 || C.rooms[r][c - 1] !== ir) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
                if (c === N - 1 || C.rooms[r][c + 1] !== ir) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
            }
            ctx.stroke(); ctx.setLineDash([]);
        }
    }

    function frame(now) {
        if (dirty) { dirty = false; draw(now); }
        requestAnimationFrame(frame);
    }

    /* ---------- Eingabe ---------- */
    board.addEventListener('click', function (e) {
        const rect = board.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (board.width / dpr) / rect.width;
        const y = (e.clientY - rect.top) * (board.height / dpr) / rect.height;
        const c = Math.floor((x - ox) / cell), r = Math.floor((y - oy) / cell);
        if (r < 0 || c < 0 || r >= N || c >= N) return;
        tapCell(r, c);
    });
    document.getElementById('modePlace').addEventListener('click', function () { setMode('place'); });
    document.getElementById('modeMark').addEventListener('click', function () { setMode('mark'); });
    document.getElementById('btnHint').addEventListener('click', hint);
    document.getElementById('btnAccuse').addEventListener('click', openAccuse);
    document.getElementById('btnRestart').addEventListener('click', function () {
        if (!confirm('Diesen Fall von vorn beginnen?')) return;
        delete progress.cases[C.id];
        progress.done = progress.done.filter(function (id) { return id !== C.id; });
        save();
        startCase(ci);
    });
    document.getElementById('btnHelp').addEventListener('click', function () { document.getElementById('helpModal').classList.add('open'); });
    document.querySelectorAll('[data-close]').forEach(function (b) {
        b.addEventListener('click', function () { b.closest('.modal-backdrop').classList.remove('open'); });
    });
    window.addEventListener('resize', resize);

    document.addEventListener('door-opened', function () {
        let seen = false;
        try { seen = localStorage.getItem('tuerchen15_krimi_hilfe') === '1'; } catch (e) { /* optional */ }
        if (!seen) {
            document.getElementById('helpModal').classList.add('open');
            try { localStorage.setItem('tuerchen15_krimi_hilfe', '1'); } catch (e) { /* optional */ }
        }
        resize();
    });

    // Test-Zugriff für automatisierte Prüfungen
    window.__t15 = {
        get caseIndex() { return ci; }, get state() { return st; }, cases: CASES,
        start: startCase, tap: tapCell, select: select, accuse: function (t) { judge(t, tokens.filter(function (k) { const p = st.pos[k], s = C.loesung[k]; return !p || p[0] !== s[0] || p[1] !== s[1]; }).length); }
    };

    // erster noch nicht gelöster Fall
    let first = CASES.findIndex(function (c) { return progress.done.indexOf(c.id) < 0; });
    startCase(first < 0 ? 0 : first);
    requestAnimationFrame(frame);
})();
