/**
 * Türchen 10 – Ab in den Sack! Darstellung und Bedienung zur Simulation aus pins-engine.js.
 */
(function () {
    'use strict';

    const E = window.PinsEngine;
    const LEVELS = E.LEVELS;
    const KEY = 'tuerchen10_stand_v2';   // v2: neue Level-Reihenfolge
    const SPEED = 1.8;                     // Zeitraffer der Simulation (Ergebnisse bleiben gleich)
    const DT = 1 / 120;

    const canvas = document.getElementById('pinsCanvas');
    const ctx = canvas.getContext('2d');
    let scale = 4;          // Pixel pro Welt-Einheit
    let dpr = 1;
    let sim = null;
    let levelIndex = 0;
    let acc = 0;
    let last = 0;
    let fx = [];            // Effekt-Partikel (Funken, Rauch, Schnipsel)
    let done = false;
    let shown = false;

    const GIFT_COLORS = [['#dc2626', '#fde68a'], ['#16a34a', '#fecaca'], ['#2563eb', '#fde68a'], ['#9333ea', '#fde68a'], ['#f59e0b', '#dc2626']];

    /* ---------- Grafiken (tools/cut_pins.py) – fehlt eine, wird wie bisher gezeichnet ---------- */
    const SPRITE_NAMES = ['background', 'gift-red', 'gift-green', 'gift-blue', 'gift-purple', 'gift-orange',
        'snow-1', 'snow-2', 'coal-1', 'coal-2', 'cane-tile', 'cane-tip', 'ring', 'ring-glow', 'plank', 'snowcap',
        'icicles', 'fireplace', 'logs', 'logs-out', 'flames', 'shredder', 'gear', 'sleigh', 'sack', 'smoke', 'steam', 'spark'];
    const GIFT_SPRITES = ['gift-red', 'gift-green', 'gift-blue', 'gift-purple', 'gift-orange'];
    const SPR = {};
    SPRITE_NAMES.forEach(function (n) {
        const img = new Image();
        img.decoding = 'async';
        img.src = 'assets/sprites/pins/' + n + '.webp';
        SPR[n] = img;
    });
    function spr(n) {
        const i = SPR[n];
        return i && i.complete && i.naturalWidth ? i : null;
    }

    // Lage der Öffnungen in den Grafiken (Anteile von Breite/Höhe, ausgemessen)
    const FIRE_OPENING = [0.29, 0.38, 0.71, 0.88];
    const SACK_RIM = 0.45;      // vordere Sackkante (Mitte) in Anteilen der Höhe

    /** Bild in drei Teilen strecken: Enden bleiben unverzerrt, nur die Mitte wird lang gezogen. */
    function draw3(img, x, y, w, h, endFrac) {
        const sw = img.naturalWidth, sh = img.naturalHeight;
        const se = Math.round(sw * endFrac);
        const de = Math.min(w / 2, se * h / sh);
        ctx.drawImage(img, 0, 0, se, sh, x, y, de, h);
        ctx.drawImage(img, se, 0, sw - 2 * se, sh, x + de, y, w - 2 * de, h);
        ctx.drawImage(img, sw - se, 0, se, sh, x + w - de, y, de, h);
    }

    /** Kachel entlang der x-Achse wiederholen (für Zuckerstange und Eiszapfen). */
    function tileX(img, x, y, w, h) {
        const tw = img.naturalWidth * h / img.naturalHeight;
        for (let px = 0; px < w - 0.01; px += tw) {
            const dw = Math.min(tw, w - px);
            ctx.drawImage(img, 0, 0, img.naturalWidth * dw / tw, img.naturalHeight, x + px, y, dw + 0.05, h);
        }
    }


    /* ---------- Fortschritt ---------- */
    function loadState() {
        try { return Object.assign({ unlocked: 0, stars: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
        catch (e) { return { unlocked: 0, stars: [] }; }
    }
    function saveState(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* optional */ } }
    let state = loadState();

    /* ---------- Größe ---------- */
    function resize() {
        const wrap = document.getElementById('stageWrap');
        const availW = wrap.clientWidth;
        const availH = wrap.clientHeight;
        scale = Math.max(2, Math.min(availW / E.W, availH / E.H));
        dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.style.width = E.W * scale + 'px';
        canvas.style.height = E.H * scale + 'px';
        canvas.width = Math.round(E.W * scale * dpr);
        canvas.height = Math.round(E.H * scale * dpr);
    }

    /* ---------- Level ---------- */
    function startLevel(i) {
        levelIndex = i;
        sim = new E.Sim(i, 7 + i);
        fx = [];
        done = false;
        shown = false;
        acc = 0;
        document.getElementById('levelIntro').textContent = 'Level ' + (i + 1) + ': ' + LEVELS[i].name + ' – ' + LEVELS[i].intro;
        renderDots();
        updateStats();
        // Anfangsstapel ohne Anzeige setzen
        for (let t = 0; t < 1.5 && !sim.settled(); t += DT) sim.step(DT);
        sim.events.length = 0;
        sim.quiet = 0;
    }

    function renderDots() {
        const box = document.getElementById('levelDots');
        box.innerHTML = '';
        LEVELS.forEach(function (L, i) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'dot' + (i === levelIndex ? ' current' : '') + (state.stars[i] ? ' done' : '');
            b.textContent = state.stars[i] ? '★'.repeat(state.stars[i]) : String(i + 1);
            b.setAttribute('aria-label', 'Level ' + (i + 1) + (state.stars[i] ? ', ' + state.stars[i] + ' Sterne' : ''));
            b.disabled = i > state.unlocked;
            b.addEventListener('click', function () { startLevel(i); });
            box.appendChild(b);
        });
    }

    let noteUntil = 0;
    function flashNote(text) {
        const el = document.getElementById('pinsStats');
        el.textContent = text;
        el.classList.add('note');
        noteUntil = performance.now() + 2200;
        setTimeout(function () { if (performance.now() >= noteUntil - 5) { el.classList.remove('note'); updateStats(); } }, 2250);
    }

    /** Obere (kreuzende) Stangen zuletzt zeichnen, damit sie sichtbar über den unteren liegen. */
    function pinsByLayer() {
        return sim.pins.slice().sort(function (a, b) { return a.over.length - b.over.length; });
    }

    function updateStats() {
        if (performance.now() < noteUntil) return;
        const r = sim.result();
        const need = Math.ceil(sim.level.need * r.gifts);
        document.getElementById('pinsStats').textContent = '🎁 ' + r.got + ' / ' + r.gifts + ' im Sack · Ziel ' + need;
    }

    /* ---------- Bedienung ---------- */
    function toWorld(e) {
        const r = canvas.getBoundingClientRect();
        return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale];
    }

    function distSeg(px, py, s) {
        const dx = s[2] - s[0], dy = s[3] - s[1];
        const l2 = dx * dx + dy * dy || 1e-9;
        let t = ((px - s[0]) * dx + (py - s[1]) * dy) / l2;
        t = Math.max(0, Math.min(1, t));
        return Math.hypot(px - (s[0] + dx * t), py - (s[1] + dy * t));
    }

    canvas.addEventListener('pointerdown', function (e) {
        if (!sim || done) return;
        audio();
        const p = toWorld(e);
        let best = null;
        let bestD = 7;
        sim.pins.forEach(function (pin) {
            if (pin.state !== 'in') return;
            const s = sim.pinSegment(pin);
            const head = pin.head === 'a' ? [s[0], s[1]] : [s[2], s[3]];
            const d = Math.min(distSeg(p[0], p[1], s), Math.hypot(p[0] - head[0], p[1] - head[1]) - 2);
            if (d < bestD) { bestD = d; best = pin; }
        });
        if (best) {
            const by = sim.blockers(best.id);
            if (by.length) {
                // klemmt: Stange ruckelt, die darüberliegende blinkt kurz auf
                best.wiggle = 0.45;
                sim.pins.forEach(function (q) { if (by.indexOf(q.id) >= 0) q.flash = 1.2; });
                sound('blocked');
                flashNote('🔒 ' + best.id + ' klemmt – ' + by.join(' und ') + ' liegt darüber');
                if (navigator.vibrate) { try { navigator.vibrate([30, 40, 30]); } catch (err) { /* optional */ } }
                return;
            }
            sim.pull(best.id);
            sound('pull');
            if (navigator.vibrate) { try { navigator.vibrate(20); } catch (err) { /* optional */ } }
        }
    });

    /* ---------- Klang ---------- */
    function audio() { return window.__fx && window.__fx.getAudio ? window.__fx.getAudio() : null; }
    let lastSound = {};
    function sound(kind) {
        const ctxA = audio();
        if (!ctxA) return;
        const now = ctxA.currentTime;
        if (lastSound[kind] && now - lastSound[kind] < 0.07) return;
        lastSound[kind] = now;
        const o = ctxA.createOscillator();
        const g = ctxA.createGain();
        let f1 = 600, f2 = 900, dur = 0.08, vol = 0.04, type = 'sine';
        if (kind === 'pull') { f1 = 300; f2 = 700; dur = 0.18; vol = 0.06; type = 'triangle'; }
        if (kind === 'sack') { f1 = 880 + Math.random() * 300; f2 = 1500; dur = 0.07; vol = 0.035; }
        if (kind === 'burn') { f1 = 160; f2 = 60; dur = 0.2; vol = 0.05; type = 'sawtooth'; }
        if (kind === 'shred') { f1 = 90; f2 = 50; dur = 0.12; vol = 0.06; type = 'square'; }
        if (kind === 'blocked') { f1 = 140; f2 = 110; dur = 0.16; vol = 0.07; type = 'square'; }
        if (kind === 'steam') { f1 = 1200; f2 = 300; dur = 0.6; vol = 0.05; type = 'sawtooth'; }
        o.type = type;
        o.frequency.setValueAtTime(f1, now);
        o.frequency.exponentialRampToValueAtTime(f2, now + dur);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(vol, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        o.connect(g).connect(ctxA.destination);
        o.start(now);
        o.stop(now + dur + 0.05);
    }

    /* ---------- Effekte ---------- */
    function spawn(kind, x, y, n) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = 8 + Math.random() * 22;
            fx.push({
                kind: kind, x: x, y: y,
                vx: Math.cos(a) * v * (kind === 'smoke' || kind === 'steam' ? 0.3 : 1),
                vy: Math.sin(a) * v - (kind === 'smoke' || kind === 'steam' ? 14 : 10),
                life: kind === 'steam' ? 1.6 : kind === 'smoke' ? 1.1 : 0.6,
                age: 0,
                c: kind === 'spark' ? (Math.random() < 0.5 ? '#fbbf24' : '#f97316') : kind === 'bit' ? GIFT_COLORS[i % 5][0] : '#fff'
            });
        }
    }

    function handleEvents() {
        sim.events.forEach(function (ev) {
            if (ev.type === 'sack') { if (ev.t === 'gift') { spawn('glint', ev.x, ev.y, 2); sound('sack'); } }
            else if (ev.type === 'burn') { spawn('spark', ev.x, ev.y, 6); spawn('smoke', ev.x, ev.y, 2); sound('burn'); }
            else if (ev.type === 'shred') { spawn('bit', ev.x, ev.y, 7); sound('shred'); }
            else if (ev.type === 'extinguish') { spawn('steam', ev.x, ev.y, 18); sound('steam'); }
        });
        if (sim.events.length) updateStats();
        sim.events.length = 0;
    }

    /* ---------- Zeichnen ---------- */
    function line(x1, y1, x2, y2) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }

    function drawBackground(t) {
        const g = ctx.createLinearGradient(0, 0, 0, E.H);
        g.addColorStop(0, '#0b1733');
        g.addColorStop(0.6, '#13284a');
        g.addColorStop(1, '#1d3557');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, E.W, E.H);
        // Holzvertäfelung unten, Sterne oben
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        for (let i = 0; i < 26; i++) {
            const x = (i * 37.3) % 100, y = (i * 23.7) % 60;
            const a = 0.3 + 0.3 * Math.sin(t * 2 + i);
            ctx.globalAlpha = a;
            ctx.fillRect(x, y, 0.4, 0.4);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(0, 152);
        ctx.quadraticCurveTo(25, 146, 50, 151);
        ctx.quadraticCurveTo(75, 156, 100, 149);
        ctx.lineTo(100, 160);
        ctx.lineTo(0, 160);
        ctx.fill();
    }

    function drawWalls() {
        ctx.lineCap = 'round';
        sim.walls.forEach(function (w) {
            ctx.strokeStyle = '#3f2412';
            ctx.lineWidth = E.WALL * 2 + 0.8;
            line(w[0], w[1], w[2], w[3]);
            ctx.strokeStyle = '#8a5530';
            ctx.lineWidth = E.WALL * 2;
            line(w[0], w[1], w[2], w[3]);
            ctx.strokeStyle = '#b07a48';
            ctx.lineWidth = 0.6;
            line(w[0], w[1] - 0.5, w[2], w[3] - 0.5);
            // Schnee auf (fast) waagrechten Kanten
            const dx = w[2] - w[0], dy = w[3] - w[1];
            if (Math.abs(dy) < Math.abs(dx) * 0.9) {
                ctx.strokeStyle = '#f8fbff';
                ctx.lineWidth = 1.1;
                line(w[0] + dx * 0.04, w[1] - 1.2 + dy * 0.04, w[2] - dx * 0.04, w[3] - 1.2 - dy * 0.04);
            }
        });
    }

    function drawPins(t) {
        pinsByLayer().forEach(function (pin) {
            if (pin.state === 'out') return;
            const s = sim.pinSegment(pin);
            ctx.lineCap = 'round';
            // Leuchten um ziehbare Stangen
            if (pin.state === 'in') {
                ctx.strokeStyle = 'rgba(253, 224, 71,' + (0.25 + 0.2 * Math.sin(t * 4)) + ')';
                ctx.lineWidth = E.PIN * 2 + 2.2;
                line(s[0], s[1], s[2], s[3]);
            }
            ctx.strokeStyle = '#fff7f7';
            ctx.lineWidth = E.PIN * 2;
            line(s[0], s[1], s[2], s[3]);
            ctx.save();
            ctx.setLineDash([1.6, 1.6]);
            ctx.lineDashOffset = 0;
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = E.PIN * 2;
            ctx.lineCap = 'butt';
            line(s[0], s[1], s[2], s[3]);
            ctx.restore();
            // Griff (goldener Ring) am Kopfende
            const hx = pin.head === 'a' ? s[0] : s[2];
            const hy = pin.head === 'a' ? s[1] : s[3];
            // Griff immer im sichtbaren Bereich halten (Stangen am Rand)
            const gx = Math.max(2.6, Math.min(E.W - 2.6, hx + pin.dir[0] * 2.4));
            const gy = Math.max(2.6, Math.min(E.H - 2.6, hy + pin.dir[1] * 2.4));
            ctx.beginPath();
            ctx.arc(gx, gy, 2.3, 0, Math.PI * 2);
            ctx.strokeStyle = '#b45309';
            ctx.lineWidth = 1.3;
            ctx.stroke();
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 0.6;
            ctx.stroke();
            // Buchstabe der Stange
            ctx.fillStyle = '#fef3c7';
            ctx.font = 'bold 2.6px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(pin.id, gx, gy + 0.1);
        });
    }

    function drawParticle(q) {
        if (q.t === 'gift') {
            const c = GIFT_COLORS[q.hue];
            const s = E.R * 1.75;
            ctx.save();
            ctx.translate(q.x, q.y);
            ctx.rotate(q.rot * 0.25);
            ctx.fillStyle = c[0];
            ctx.fillRect(-s / 2, -s / 2, s, s);
            ctx.fillStyle = c[1];
            ctx.fillRect(-s * 0.1, -s / 2, s * 0.2, s);
            ctx.fillRect(-s / 2, -s * 0.1, s, s * 0.2);
            ctx.fillStyle = 'rgba(255,255,255,0.25)';
            ctx.fillRect(-s / 2, -s / 2, s, s * 0.25);
            ctx.restore();
        } else if (q.t === 'snow') {
            ctx.beginPath();
            ctx.arc(q.x, q.y, E.R * 0.98, 0, Math.PI * 2);
            ctx.fillStyle = '#f8fbff';
            ctx.fill();
            ctx.beginPath();
            ctx.arc(q.x + 0.4, q.y + 0.5, E.R * 0.6, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(147, 197, 253, 0.45)';
            ctx.fill();
        } else {
            ctx.beginPath();
            ctx.moveTo(q.x - 1.6, q.y - 0.4);
            ctx.lineTo(q.x - 0.6, q.y - 1.6);
            ctx.lineTo(q.x + 1.2, q.y - 1.2);
            ctx.lineTo(q.x + 1.7, q.y + 0.6);
            ctx.lineTo(q.x + 0.3, q.y + 1.6);
            ctx.lineTo(q.x - 1.4, q.y + 1.1);
            ctx.closePath();
            ctx.fillStyle = '#1f2125';
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.fillRect(q.x - 0.6, q.y - 0.9, 0.6, 0.4);
        }
    }

    function drawFire(t) {
        const f = sim.fire;
        if (!f) return;
        const r = f.rect;
        // Kamin aus Ziegeln
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(r[0] - 1.4, r[1] - 1.4, r[2] - r[0] + 2.8, r[3] - r[1] + 2.8);
        ctx.fillStyle = '#1c1210';
        ctx.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 0.25;
        for (let y = r[1] - 1.4; y < r[3] + 1.4; y += 1.6) line(r[0] - 1.4, y, r[0], y), line(r[2], y, r[2] + 1.4, y);
        // Holzscheite
        ctx.fillStyle = '#5b3a22';
        ctx.fillRect(r[0] + 1, r[3] - 2.2, r[2] - r[0] - 2, 1.6);
        if (f.on) {
            const w = r[2] - r[0];
            const n = Math.max(3, Math.round(w / 3));
            for (let i = 0; i < n; i++) {
                const cx = r[0] + (i + 0.5) * w / n;
                const h = (r[3] - r[1]) * (0.55 + 0.3 * Math.sin(t * 9 + i * 1.7));
                const g = ctx.createLinearGradient(cx, r[3], cx, r[3] - h);
                g.addColorStop(0, '#fde047');
                g.addColorStop(0.5, '#f97316');
                g.addColorStop(1, 'rgba(220,38,38,0)');
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.moveTo(cx - w / n * 0.6, r[3] - 1);
                ctx.quadraticCurveTo(cx - w / n * 0.2, r[3] - h * 0.6, cx + Math.sin(t * 7 + i) * 0.8, r[3] - h);
                ctx.quadraticCurveTo(cx + w / n * 0.2, r[3] - h * 0.6, cx + w / n * 0.6, r[3] - 1);
                ctx.fill();
            }
            // warmer, runder Lichtschein
            const fcx = (r[0] + r[2]) / 2, fcy = (r[1] + r[3]) / 2;
            const fr = (r[2] - r[0]) * (0.95 + 0.08 * Math.sin(t * 5));
            const glow = ctx.createRadialGradient(fcx, fcy, 0, fcx, fcy, fr);
            glow.addColorStop(0, 'rgba(255, 200, 90, 0.5)');
            glow.addColorStop(0.5, 'rgba(255, 140, 40, 0.18)');
            glow.addColorStop(1, 'rgba(255, 120, 30, 0)');
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(fcx, fcy, fr, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        } else {
            ctx.fillStyle = 'rgba(148,163,184,0.35)';
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.arc((r[0] + r[2]) / 2 + Math.sin(t + i) * 2, r[1] + 3 - ((t * 4 + i * 3) % 8), 1.5 + i * 0.4, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    function drawShredder(t) {
        const s = sim.shredder;
        if (!s) return;
        const r = s.rect;
        ctx.fillStyle = '#475569';
        ctx.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
        // Warnstreifen
        ctx.save();
        ctx.beginPath();
        ctx.rect(r[0], r[1], r[2] - r[0], 1.6);
        ctx.clip();
        for (let x = r[0] - 4; x < r[2] + 4; x += 2.4) {
            ctx.fillStyle = (Math.round((x - r[0]) / 2.4) % 2) ? '#1f2937' : '#facc15';
            ctx.beginPath();
            ctx.moveTo(x, r[1] + 1.6); ctx.lineTo(x + 1.2, r[1]); ctx.lineTo(x + 2.4, r[1]); ctx.lineTo(x + 1.2, r[1] + 1.6);
            ctx.fill();
        }
        ctx.restore();
        // zwei rotierende Walzen mit Zähnen
        const cy = (r[1] + r[3]) / 2 + 1;
        const rad = Math.min((r[2] - r[0]) / 4.6, (r[3] - r[1]) / 2.4);
        [-1, 1].forEach(function (side, k) {
            const cx = (r[0] + r[2]) / 2 + side * rad * 1.05;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate((k ? -1 : 1) * t * 6);
            ctx.fillStyle = '#cbd5e1';
            ctx.beginPath();
            for (let i = 0; i < 16; i++) {
                const a = i / 16 * Math.PI * 2;
                const rr = i % 2 ? rad : rad * 0.72;
                ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
            }
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#64748b';
            ctx.beginPath();
            ctx.arc(0, 0, rad * 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });
    }

    function drawSack() {
        const sk = sim.sack;
        const cx = (sk.x0 + sk.x1) / 2;
        const w = sk.x1 - sk.x0;
        // Schlitten: roter Kasten mit goldenen Kufen unter dem Sack
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.moveTo(sk.x0 - 4, sk.y + 9);
        ctx.lineTo(sk.x1 + 4, sk.y + 9);
        ctx.quadraticCurveTo(sk.x1 + 6, sk.y + 9, sk.x1 + 5, sk.y + 13);
        ctx.lineTo(sk.x0 - 3, sk.y + 13);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 0.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sk.x0 - 6, sk.y + 14.4);
        ctx.lineTo(sk.x1 + 4, sk.y + 14.4);
        ctx.quadraticCurveTo(sk.x1 + 8, sk.y + 14.4, sk.x1 + 7.5, sk.y + 11);
        ctx.stroke();
        line(sk.x0, sk.y + 13, sk.x0, sk.y + 14.4);
        line(sk.x1, sk.y + 13, sk.x1, sk.y + 14.4);
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.moveTo(sk.x0 + 1, sk.y - 1);
        ctx.quadraticCurveTo(sk.x0 - 4, sk.y + 10, cx - w * 0.3, sk.y + 13);
        ctx.lineTo(cx + w * 0.3, sk.y + 13);
        ctx.quadraticCurveTo(sk.x1 + 4, sk.y + 10, sk.x1 - 1, sk.y - 1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.beginPath();
        ctx.ellipse(cx - w * 0.18, sk.y + 5, w * 0.12, 3, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1;
        line(sk.x0 + 1, sk.y + 0.5, sk.x1 - 1, sk.y + 0.5);
        // Anzahl im Sack
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 4px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🎁 ' + sim.stats.sack.gift, cx, sk.y + 7);
    }

    /* ---------- Zeichnen mit Grafiken ---------- */
    function sBackground() {
        const bg = spr('background');
        if (!bg) return false;
        ctx.drawImage(bg, 0, 0, E.W, E.H);
        // etwas abdunkeln, damit Geschenke und Stangen vor der Wand gut lesbar bleiben
        ctx.fillStyle = 'rgba(6, 14, 34, 0.5)';
        ctx.fillRect(0, 0, E.W, E.H);
        return true;
    }

    function sWalls() {
        const plank = spr('plank'), cap = spr('snowcap'), ice = spr('icicles');
        if (!plank || !cap || !ice) return false;
        const T = E.WALL * 2 + 0.7;
        sim.walls.forEach(function (w) {
            let x1 = w[0], y1 = w[1], x2 = w[2], y2 = w[3];
            if (x2 < x1 || (x2 === x1 && y2 < y1)) { x1 = w[2]; y1 = w[3]; x2 = w[0]; y2 = w[1]; }
            const len = Math.hypot(x2 - x1, y2 - y1);
            const ang = Math.atan2(y2 - y1, x2 - x1);
            const flat = Math.abs(y2 - y1) < Math.abs(x2 - x1) * 0.3;
            ctx.save();
            ctx.translate(x1, y1);
            ctx.rotate(ang);
            draw3(plank, -T * 0.4, -T / 2, len + T * 0.8, T, 0.16);
            if (flat) {
                if (Math.abs(y2 - y1) < 0.5 && len > 12) {
                    ctx.globalAlpha = 0.9;
                    tileX(ice, len * 0.12, T / 2 - 0.4, len * 0.76, 2.1);
                    ctx.globalAlpha = 1;
                }
                draw3(cap, -T * 0.3, -T / 2 - 1.3, len + T * 0.6, 2.1, 0.2);
            }
            ctx.restore();
        });
        return true;
    }

    function sFire(t) {
        const f = sim.fire;
        if (!f) return true;
        const fp = spr('fireplace'), logs = spr('logs'), out = spr('logs-out'), fl = spr('flames');
        if (!fp || !logs || !out || !fl) return false;
        const r = f.rect;
        const w = r[2] - r[0], h = r[3] - r[1];
        // Kamin als 9-Teile-Rahmen: Öffnung genau über der Feuerzone, Rahmen in fester Stärke
        const side = Math.max(3, Math.min(6, w * 0.22));
        const top = side * 1.7, bot = side * 0.7;
        const sw = fp.naturalWidth, sh = fp.naturalHeight;
        const sx = [0, FIRE_OPENING[0] * sw, FIRE_OPENING[2] * sw, sw];
        const sy = [0, FIRE_OPENING[1] * sh, FIRE_OPENING[3] * sh, sh];
        const dx = [r[0] - side, r[0], r[2], r[2] + side];
        const dy = [r[1] - top, r[1], r[3], r[3] + bot];
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                ctx.drawImage(fp, sx[i], sy[j], sx[i + 1] - sx[i], sy[j + 1] - sy[j],
                    dx[i], dy[j], dx[i + 1] - dx[i] + 0.05, dy[j + 1] - dy[j] + 0.05);
            }
        }
        // Holzscheite
        const lw = Math.min(w * 0.86, h * 1.1);
        const lh = lw * (f.on ? logs.naturalHeight / logs.naturalWidth : out.naturalHeight / out.naturalWidth);
        const lx = (r[0] + r[2]) / 2 - lw / 2;
        if (f.on) {
            // mehrere Flammen nebeneinander, jede mit eigenem Takt
            const n = Math.max(1, Math.round(w / (h * 0.8)));
            const cw = fl.naturalWidth / 4, ch = fl.naturalHeight;
            const fw = Math.min(w / n * 1.05, h * 0.9 * cw / ch);
            for (let i = 0; i < n; i++) {
                const frame = (Math.floor(t * 9 + i * 1.7)) % 4;
                const fh = fw * ch / cw * (0.92 + 0.1 * Math.sin(t * 11 + i * 2.3));
                const cx = r[0] + (i + 0.5) * w / n;
                ctx.drawImage(fl, frame * cw, 0, cw, ch, cx - fw / 2, r[3] - lh * 0.45 - fh, fw, fh);
            }
            ctx.drawImage(logs, lx, r[3] - lh, lw, lh);
            const fcx = (r[0] + r[2]) / 2, fcy = (r[1] + r[3]) / 2;
            const fr = w * (0.95 + 0.08 * Math.sin(t * 5));
            const glow = ctx.createRadialGradient(fcx, fcy, 0, fcx, fcy, fr);
            glow.addColorStop(0, 'rgba(255, 200, 90, 0.42)');
            glow.addColorStop(0.5, 'rgba(255, 140, 40, 0.15)');
            glow.addColorStop(1, 'rgba(255, 120, 30, 0)');
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(fcx, fcy, fr, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        } else {
            ctx.drawImage(out, lx, r[3] - lh, lw, lh);
            const st = spr('steam');
            if (st) {
                for (let i = 0; i < 2; i++) {
                    const k = (t * 0.35 + i * 0.5) % 1;
                    ctx.globalAlpha = 0.5 * (1 - k);
                    const s = 2.5 + k * 4;
                    ctx.drawImage(st, (r[0] + r[2]) / 2 - s / 2 + Math.sin(t + i * 3) * 1.5, r[3] - lh - k * h * 0.9 - s / 2, s, s);
                }
                ctx.globalAlpha = 1;
            }
        }
        return true;
    }

    function sShredder(t) {
        const s = sim.shredder;
        if (!s) return true;
        const body = spr('shredder'), gear = spr('gear');
        if (!body || !gear) return false;
        const r = s.rect;
        const w = r[2] - r[0], h = r[3] - r[1];
        // Zahnräder hinter dem Gehäuse, sie schauen oben heraus und „kauen“
        const rad = w * 0.19;
        [-1, 1].forEach(function (side, k) {
            ctx.save();
            ctx.translate((r[0] + r[2]) / 2 + side * rad * 1.02, r[1] + h * 0.16);
            ctx.rotate((k ? -1 : 1) * t * 4);
            ctx.drawImage(gear, -rad, -rad, rad * 2, rad * 2);
            ctx.restore();
        });
        ctx.drawImage(body, r[0] - 0.6, r[1] + h * 0.12, w + 1.2, h * 0.92);
        return true;
    }

    // Schlitten und Rückseite des Sacks (hinter den Teilchen)
    function sackBox() {
        const sk = sim.sack;
        const cx = (sk.x0 + sk.x1) / 2;
        const w = (sk.x1 - sk.x0) * 1.12;
        const h = 19;
        return { x: cx - w / 2, y: sk.y - SACK_RIM * h, w: w, h: h, cx: cx };
    }

    function sSackBack() {
        const sack = spr('sack'), sl = spr('sleigh');
        if (!sack || !sl) return false;
        const b = sackBox();
        // Schlitten breit und gut sichtbar, der Sack sitzt hinten auf der Ladefläche
        const slw = 84, slh = 34;
        ctx.drawImage(sl, b.cx - slw * 0.47, E.H - slh + 1.5, slw, slh);
        ctx.drawImage(sack, b.x, b.y, b.w, b.h);
        return true;
    }

    // Vorderseite des Sacks über den Teilchen: alles unterhalb der vorderen Randkante
    function sSackFront() {
        const sack = spr('sack');
        if (!sack) return false;
        const b = sackBox();
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(b.x - 1, b.y + b.h * 0.22);
        ctx.quadraticCurveTo(b.cx, b.y + b.h * 0.68, b.x + b.w + 1, b.y + b.h * 0.22);
        ctx.lineTo(b.x + b.w + 1, b.y + b.h + 1);
        ctx.lineTo(b.x - 1, b.y + b.h + 1);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(sack, b.x, b.y, b.w, b.h);
        ctx.restore();
        // Anzahl im Sack
        ctx.font = 'bold 3.6px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = 'rgba(60, 20, 10, 0.85)';
        ctx.strokeText('🎁 ' + sim.stats.sack.gift, b.cx, b.y + b.h * 0.74);
        ctx.fillStyle = '#fef3c7';
        ctx.fillText('🎁 ' + sim.stats.sack.gift, b.cx, b.y + b.h * 0.74);
        return true;
    }

    function sPins(t) {
        const tile = spr('cane-tile'), tip = spr('cane-tip'), ring = spr('ring'), glow = spr('ring-glow');
        if (!tile || !tip || !ring || !glow) return false;
        const T = E.PIN * 2;
        pinsByLayer().forEach(function (pin) {
            if (pin.state === 'out') return;
            const s = sim.pinSegment(pin);
            const locked = pin.state === 'in' && sim.blockers(pin.id).length > 0;
            // klemmende Stange ruckelt kurz vor und zurück
            const wob = pin.wiggle > 0 ? Math.sin(t * 70) * 0.8 * (pin.wiggle / 0.45) : 0;
            // vom Schwanz zum Kopf (Griff)
            const hx = (pin.head === 'a' ? s[0] : s[2]) + pin.dir[0] * wob, hy = (pin.head === 'a' ? s[1] : s[3]) + pin.dir[1] * wob;
            const tx = (pin.head === 'a' ? s[2] : s[0]) + pin.dir[0] * wob, ty = (pin.head === 'a' ? s[3] : s[1]) + pin.dir[1] * wob;
            const len = Math.hypot(hx - tx, hy - ty);
            const ang = Math.atan2(hy - ty, hx - tx);
            ctx.save();
            ctx.translate(tx, ty);
            ctx.rotate(ang);
            if (pin.flash > 0) {
                ctx.strokeStyle = 'rgba(255, 255, 255,' + Math.min(0.85, pin.flash) * (0.6 + 0.4 * Math.sin(t * 18)) + ')';
                ctx.lineWidth = T + 2.6;
                ctx.lineCap = 'round';
                line(0, 0, len, 0);
            } else if (pin.state === 'in' && !locked) {
                ctx.strokeStyle = 'rgba(253, 224, 71,' + (0.22 + 0.18 * Math.sin(t * 4)) + ')';
                ctx.lineWidth = T + 1.8;
                ctx.lineCap = 'round';
                line(0, 0, len, 0);
            }
            // Schatten unter oben liegenden Stangen – zeigt, wer über wem liegt
            if (pin.over.length) {
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
                ctx.lineWidth = T + 0.4;
                ctx.lineCap = 'round';
                line(0.5, 0.9, len + 0.5, 0.9);
            }
            // abgerundete Spitze am Schwanzende (gespiegelt), dann der gekachelte Schaft
            const tipW = Math.min(len * 0.5, T * tip.naturalWidth / tip.naturalHeight * 0.45);
            ctx.save();
            ctx.scale(-1, 1);
            ctx.drawImage(tip, tip.naturalWidth * 0.55, 0, tip.naturalWidth * 0.45, tip.naturalHeight, -tipW, -T / 2, tipW, T);
            ctx.restore();
            tileX(tile, tipW - 0.05, -T / 2, len - tipW + 0.05, T);
            ctx.restore();

            // Griff: goldener Ring mit Schleife, bleibt aufrecht
            const gx = Math.max(2.8, Math.min(E.W - 2.8, hx + pin.dir[0] * 2.4));
            const gy = Math.max(2.8, Math.min(E.H - 2.8, hy + pin.dir[1] * 2.4));
            const d = 5.4;
            if (locked) ctx.globalAlpha = 0.75;                                   // Ring-Durchmesser
            const rw = d, rh = d * ring.naturalHeight / ring.naturalWidth;
            const ringCy = rh - rw / 2;                       // Kreismitte liegt unten im Bild
            if (pin.state === 'in' && !locked) {
                ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 4);
                const gd = d * 1.75;
                ctx.drawImage(glow, gx - gd / 2, gy - gd * 0.56, gd, gd * glow.naturalHeight / glow.naturalWidth);
                ctx.globalAlpha = 1;
            }
            ctx.drawImage(ring, gx - rw / 2, gy - ringCy, rw, rh);
            ctx.font = 'bold 2.3px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = 0.6;
            ctx.strokeStyle = '#78350f';
            ctx.strokeText(pin.id, gx, gy + 0.15);
            ctx.fillStyle = '#fff7d6';
            ctx.fillText(pin.id, gx, gy + 0.15);
            ctx.globalAlpha = 1;
            if (locked) {
                ctx.font = '2.6px system-ui, sans-serif';
                ctx.fillText('🔒', gx + 2.6, gy + 2.2);
            }
        });
        return true;
    }

    function sParticle(q, i) {
        let img, w, h;
        if (q.t === 'gift') {
            img = spr(GIFT_SPRITES[q.hue % 5]);
            if (!img) return false;
            w = E.R * 2.05;
            h = w * img.naturalHeight / img.naturalWidth;
        } else {
            img = spr(q.t === 'snow' ? (i % 3 ? 'snow-1' : 'snow-2') : (i % 4 ? 'coal-1' : 'coal-2'));
            if (!img) return false;
            w = h = E.R * 2.1;
        }
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(q.t === 'gift' ? q.rot * 0.25 : q.rot);
        ctx.drawImage(img, -w / 2, -h / 2 - (q.t === 'gift' ? 0.15 : 0), w, h);
        ctx.restore();
        return true;
    }

    function drawFx(dt) {
        fx = fx.filter(function (p) {
            p.age += dt;
            if (p.age > p.life) return false;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.kind === 'spark' || p.kind === 'bit') p.vy += 60 * dt;
            const a = 1 - p.age / p.life;
            ctx.globalAlpha = a;
            const puff = (p.kind === 'smoke' || p.kind === 'steam') && spr(p.kind);
            const spark = p.kind === 'spark' && spr('spark');
            if (puff) {
                const s = 2 + p.age * 6;
                ctx.globalAlpha = a * 0.8;
                ctx.drawImage(puff, p.x - s / 2, p.y - s / 2, s, s);
            } else if (spark) {
                ctx.drawImage(spark, p.x - 0.8, p.y - 0.8, 1.6, 1.7);
            } else if (p.kind === 'smoke' || p.kind === 'steam') {
                ctx.fillStyle = p.kind === 'steam' ? 'rgba(226,232,240,0.8)' : 'rgba(71,85,105,0.7)';
                ctx.beginPath();
                ctx.arc(p.x, p.y, 1 + p.age * 3, 0, Math.PI * 2);
                ctx.fill();
            } else if (p.kind === 'glint') {
                ctx.fillStyle = '#fde047';
                ctx.fillRect(p.x - 0.4, p.y - 0.4, 0.8, 0.8);
            } else {
                ctx.fillStyle = p.c;
                ctx.fillRect(p.x - 0.35, p.y - 0.35, p.kind === 'bit' ? 0.9 : 0.6, p.kind === 'bit' ? 0.5 : 0.6);
            }
            ctx.globalAlpha = 1;
            return true;
        });
    }

    function draw(t, dt) {
        ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
        sim.pins.forEach(function (p) {
            p.wiggle = Math.max(0, (p.wiggle || 0) - dt);
            p.flash = Math.max(0, (p.flash || 0) - dt);
        });
        // Mit Grafiken: Kamin und Schredder liegen über den Wänden (sie verdecken die Zonen-Wände),
        // der Sack hat eine Rückseite hinter und eine Vorderseite über den Teilchen.
        if (!sBackground()) drawBackground(t);
        const sackSprite = sSackBack();
        if (!sWalls()) drawWalls();
        if (!sFire(t)) drawFire(t);
        if (!sShredder(t)) drawShredder(t);
        if (!sackSprite) drawSack();
        sim.p.forEach(function (q, i) { if (q.alive && !sParticle(q, i)) drawParticle(q); });
        if (sackSprite) sSackFront();
        if (!sPins(t)) drawPins(t);
        drawFx(dt);
    }

    /* ---------- Ergebnis ---------- */
    function showResult() {
        shown = true;
        const r = sim.result();
        const need = Math.ceil(sim.level.need * r.gifts);
        const stars = document.getElementById('resultStars');
        stars.innerHTML = [1, 2, 3].map(function (i) {
            const on = i <= r.stars;
            return '<img src="assets/sprites/pins/star-' + (on ? 'on' : 'off') + '.webp" alt="' + (on ? '★' : '☆') + '" class="' + (on ? 'on' : 'off') + '" style="animation-delay:' + (i * 0.18) + 's">';
        }).join('');
        const title = document.getElementById('resultTitle');
        const text = document.getElementById('resultText');
        const main = document.getElementById('resultMain');
        const lastLevel = levelIndex === LEVELS.length - 1;
        if (r.ok) {
            state.stars[levelIndex] = Math.max(state.stars[levelIndex] || 0, r.stars);
            state.unlocked = Math.max(state.unlocked, Math.min(levelIndex + 1, LEVELS.length - 1));
            saveState(state);
            title.textContent = lastLevel ? 'Alle Geschenke sind verladen!' : 'Geschafft!';
            text.textContent = r.got + ' von ' + r.gifts + ' Geschenken sind im Sack.' + (lastLevel ? ' Der Weihnachtsmann kann starten – danke für deine Hilfe! 🎅' : '');
            main.textContent = lastLevel ? '🏠 Zum Elfenhaus' : 'Weiter zu Level ' + (levelIndex + 2);
            if (lastLevel && window.celebrateWin) window.celebrateWin();
            else if (window.__fx) { window.__fx.playChime(); window.__fx.launchConfetti(); }
        } else {
            stars.innerHTML = '';
            title.textContent = r.coal ? 'Oh nein, Kohle im Sack!' : 'Das hat nicht gereicht';
            text.textContent = r.coal ?
                'Kohle gibt es nur für Unartige – die muss ins Feuer oder in den Schredder. Versuch eine andere Reihenfolge!' :
                'Nur ' + r.got + ' von ' + r.gifts + ' Geschenken im Sack (Ziel: ' + need + ').' +
                (r.burned ? ' ' + r.burned + ' sind verbrannt.' : '') + (r.shredded ? ' ' + r.shredded + ' wurden geschreddert.' : '');
            main.textContent = '↺ Nochmal versuchen';
        }
        document.getElementById('resultRetry').hidden = !r.ok;
        main.dataset.action = r.ok ? (lastLevel ? 'home' : 'next') : 'retry';
        document.getElementById('resultModal').classList.add('open');
        renderDots();
    }

    /* ---------- Schleife ---------- */
    function loop(ts) {
        const t = ts / 1000;
        let dt = last ? Math.min(0.05, t - last) : 0;
        last = t;
        if (sim) {
            acc += dt * SPEED;
            while (acc >= DT) {
                sim.step(DT);
                acc -= DT;
            }
            handleEvents();
            draw(t, dt);
            if (!done && sim.pulled > 0) {
                const giftsLeft = sim.p.some(function (q) { return q.alive && q.t === 'gift'; });
                const coalIn = sim.stats.sack.coal > 0;
                // Ziel nicht mehr erreichbar (zu viele verbrannt/geschreddert) → gleich auswerten
                const r = sim.result();
                const lostAll = sim.stats.burned + sim.stats.shredded + sim.stats.lost;
                const hopeless = r.gifts - lostAll < Math.ceil(sim.level.need * r.gifts);
                if ((sim.finished() || ((coalIn || hopeless || !giftsLeft) && sim.settled())) && sim.calm()) {
                    done = true;
                    setTimeout(showResult, 500);
                }
            }
        }
        requestAnimationFrame(loop);
    }

    function createSnow() {
        const box = document.getElementById('snowContainer');
        if (!box) return;
        for (let i = 0; i < 12; i++) {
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

    window.addEventListener('DOMContentLoaded', function () {
        createSnow();
        resize();
        startLevel(Math.min(state.unlocked, LEVELS.length - 1));
        requestAnimationFrame(loop);

        window.addEventListener('resize', function () { resize(); });
        document.addEventListener('door-opened', function () {
            resize();
            let seen = false;
            try { seen = localStorage.getItem('tuerchen10_hilfe') === '1'; } catch (e) { /* optional */ }
            if (!seen) {
                document.getElementById('helpModal').classList.add('open');
                try { localStorage.setItem('tuerchen10_hilfe', '1'); } catch (e) { /* optional */ }
            }
        });
        document.getElementById('pinsRestart').addEventListener('click', function () { startLevel(levelIndex); });
        document.getElementById('pinsHelp').addEventListener('click', function () { document.getElementById('helpModal').classList.add('open'); });
        document.getElementById('helpModal').addEventListener('click', function (e) {
            if (e.target.id === 'helpModal' || e.target.closest('[data-close]')) document.getElementById('helpModal').classList.remove('open');
        });
        document.getElementById('resultMain').addEventListener('click', function () {
            const a = this.dataset.action;
            document.getElementById('resultModal').classList.remove('open');
            if (a === 'home') location.href = './' + location.search;
            else if (a === 'next') startLevel(levelIndex + 1);
            else startLevel(levelIndex);
        });
        document.getElementById('resultRetry').addEventListener('click', function () {
            document.getElementById('resultModal').classList.remove('open');
            startLevel(levelIndex);
        });
    });

    // für Tests
    window.__pins = {
        get sim() { return sim; },
        startLevel: startLevel,
        pull: function (id) { return sim.pull(id); },
        get state() { return state; }
    };
})();
