/**
 * Sound (Web Audio), Konfetti, Türchen-Animation und Service Worker.
 * Alles ohne externe Dateien, damit die PWA auch offline vollständig funktioniert.
 */
(function () {
    /** gemeinsamer AudioContext aus music.js */
    function getAudio() {
        return window.XmasMusic ? window.XmasMusic.getAudio() : null;
    }

    /** Einzelner Blechbläser-ähnlicher Ton (Sägezahn + Tiefpass + Hüllkurve). */
    function brassNote(ctx, freq, start, dur, gainLevel) {
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc2.type = 'square';
        osc.frequency.value = freq;
        osc2.frequency.value = freq * 1.003;

        filter.type = 'lowpass';
        filter.Q.value = 2;
        filter.frequency.setValueAtTime(freq * 1.5, start);
        filter.frequency.linearRampToValueAtTime(freq * 6, start + 0.06);
        filter.frequency.exponentialRampToValueAtTime(freq * 3, start + dur);

        const peak = gainLevel || 0.18;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.03);
        gain.gain.setValueAtTime(peak * 0.85, start + Math.max(0.04, dur - 0.08));
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        osc2.start(start);
        osc.stop(start + dur + 0.05);
        osc2.stop(start + dur + 0.05);
    }

    /** Feierliche Fanfare: ta-ta-ta-taaa, ta-taaaaa (mit Schlussakkord). */
    function playFanfare() {
        const ctx = getAudio();
        if (!ctx) return;
        const t = ctx.currentTime + 0.05;
        const G4 = 392.0, C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5;
        const seq = [
            [G4, 0.0, 0.14], [G4, 0.16, 0.14], [G4, 0.32, 0.14], [C5, 0.48, 0.5],
            [G4, 1.02, 0.2], [C5, 1.24, 0.22], [E5, 1.48, 0.22]
        ];
        seq.forEach(function (n) { brassNote(ctx, n[0], t + n[1], n[2], 0.16); });
        // Schlussakkord
        [C5, E5, G5, C6].forEach(function (f) { brassNote(ctx, f, t + 1.72, 1.4, 0.09); });
    }

    /** Kurzes Glöckchen-Glitzern beim Öffnen des Türchens. */
    function playChime() {
        const ctx = getAudio();
        if (!ctx) return;
        const t = ctx.currentTime + 0.02;
        [1318.5, 1568, 2093, 2637].forEach(function (f, i) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = f;
            const s = t + i * 0.09;
            gain.gain.setValueAtTime(0.0001, s);
            gain.gain.exponentialRampToValueAtTime(0.12, s + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, s + 0.8);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(s);
            osc.stop(s + 0.85);
        });
    }

    /* ---------- Konfetti ---------- */
    const COLORS = ['#f59e0b', '#fde68a', '#dc2626', '#16a34a', '#22c55e', '#ffffff', '#fbbf24', '#b91c1c'];
    let particles = [];
    let rafId = null;

    function launchConfetti() {
        const canvas = document.getElementById('confettiCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const W = window.innerWidth;
        const H = window.innerHeight;
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        function burst(x, y, count, angleMin, angleMax, speedMin, speedMax) {
            for (let i = 0; i < count; i++) {
                const a = angleMin + Math.random() * (angleMax - angleMin);
                const v = speedMin + Math.random() * (speedMax - speedMin);
                particles.push({
                    x: x, y: y,
                    vx: Math.cos(a) * v,
                    vy: Math.sin(a) * v,
                    w: 6 + Math.random() * 6,
                    h: 8 + Math.random() * 8,
                    rot: Math.random() * Math.PI,
                    vr: (Math.random() - 0.5) * 0.35,
                    tilt: Math.random() * Math.PI,
                    vt: 0.05 + Math.random() * 0.12,
                    color: COLORS[(Math.random() * COLORS.length) | 0],
                    shape: Math.random() < 0.25 ? 'circle' : 'rect',
                    life: 0
                });
            }
        }

        const speed = Math.max(12, Math.min(22, H / 40));
        // Zwei Kanonen unten links/rechts
        burst(0, H, 110, -Math.PI * 0.45, -Math.PI * 0.2, speed * 0.6, speed * 1.15);
        burst(W, H, 110, -Math.PI * 0.8, -Math.PI * 0.55, speed * 0.6, speed * 1.15);
        // Zweite Welle von oben
        setTimeout(function () {
            for (let i = 0; i < 5; i++) {
                burst(Math.random() * W, -10, 30, Math.PI * 0.3, Math.PI * 0.7, 1, 4);
            }
        }, 700);
        // Dritte Welle zum Schlussakkord
        setTimeout(function () {
            burst(W / 2, H * 0.45, 140, 0, Math.PI * 2, 4, speed * 0.9);
        }, 1700);

        if (rafId) return;
        function frame() {
            ctx.clearRect(0, 0, W, H);
            particles.forEach(function (p) {
                p.life++;
                p.vy += 0.32;
                p.vx *= 0.985;
                p.vy *= 0.985;
                p.x += p.vx + Math.sin(p.tilt) * 0.6;
                p.y += p.vy;
                p.rot += p.vr;
                p.tilt += p.vt;

                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.scale(1, Math.cos(p.tilt));
                ctx.fillStyle = p.color;
                if (p.shape === 'circle') {
                    ctx.beginPath();
                    ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                }
                ctx.restore();
            });
            particles = particles.filter(function (p) {
                return p.y < H + 40 && p.life < 600;
            });
            if (particles.length) {
                rafId = requestAnimationFrame(frame);
            } else {
                rafId = null;
                ctx.clearRect(0, 0, W, H);
            }
        }
        rafId = requestAnimationFrame(frame);
    }

    /* ---------- Hintergrundmusik: siehe music.js (window.XmasMusic) ---------- */
    const Music = {
        start: function () { if (window.XmasMusic) window.XmasMusic.start(); },
        duck: function (sec) { if (window.XmasMusic) window.XmasMusic.duck(sec); }
    };
    function isMusicMuted() { return window.XmasMusic ? window.XmasMusic.isMuted() : true; }
    function updateMusicButton() { if (window.XmasMusic) window.XmasMusic.updateButton(); }
    window.__fx = { getAudio: getAudio, playChime: playChime, launchConfetti: launchConfetti };

    /** Wird vom Rätsel aufgerufen, sobald alles gelöst ist. */
    window.celebrateWin = function () {
        Music.duck(3.6);
        playFanfare();
        launchConfetti();
        if (navigator.vibrate) {
            try { navigator.vibrate([80, 60, 80, 60, 200]); } catch (e) { /* optional */ }
        }
    };

    /* ---------- Türchen ---------- */
    function spawnSparkles(frame) {
        // Lichtfunken aus dem Licht-Bogen statt Emojis
        const flares = ['flare-star', 'flare-star-warm', 'flare-blue', 'flare-warm', 'flare-snow'];
        for (let i = 0; i < 14; i++) {
            const s = document.createElement('span');
            s.className = 'sparkle sparkle-flare';
            s.style.backgroundImage = 'url(assets/sprites/' + flares[i % flares.length] + '.webp)';
            const a = (i / 14) * Math.PI * 2;
            const d = 90 + Math.random() * 70;
            s.style.left = '50%';
            s.style.top = '50%';
            s.style.setProperty('--dx', Math.cos(a) * d + 'px');
            s.style.setProperty('--dy', Math.sin(a) * d + 'px');
            s.style.animationDelay = (0.9 + Math.random() * 0.4) + 's';
            frame.appendChild(s);
            setTimeout(function () { s.remove(); }, 3000);
        }
    }

    /* ---------- Sperre bis zum Tag des Türchens ---------- */
    // Türnummer kommt aus <body data-door="…">, Standard ist Türchen 3
    const DOOR = parseInt((document.body && document.body.dataset.door) || document.documentElement.dataset.door || '3', 10) || 3;
    const UNLOCK_AT = new Date(2026, 11, DOOR, 0, 0, 0); // DOOR. Dezember 2026, 0:00 Uhr Ortszeit
    // Zum Testen (nur lokal): ?heute=5 simuliert den 5. Dezember
    // ?debug=true hebt die Sperre auf (auch online); zusammen mit ?heute=N lässt sich ein Tag simulieren
    const PARAMS = new URLSearchParams(location.search);
    const DEBUG = PARAMS.get('debug') === 'true';
    const TEST_DAY = (DEBUG || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) ? parseInt(PARAMS.get('heute') || '', 10) : NaN;
    const nowMs = function () { return isNaN(TEST_DAY) ? Date.now() : new Date(2026, 11, TEST_DAY, 12, 0, 0).getTime(); };
    const isDoorLocked = function () {
        if (DEBUG && isNaN(TEST_DAY)) return false;
        return nowMs() < UNLOCK_AT.getTime();
    };

    /** Kleines Abzeichen, damit man sieht, dass der Debug-Modus aktiv ist. */
    function showDebugBadge() {
        const b = document.createElement('div');
        b.textContent = '🛠 DEBUG';
        b.setAttribute('aria-hidden', 'true');
        b.style.cssText = 'position:fixed;left:50%;bottom:calc(6px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:200;' +
            'padding:3px 10px;border-radius:999px;background:#7c2d12;color:#fff;font:700 11px system-ui,sans-serif;letter-spacing:.06em;opacity:.85;pointer-events:none';
        document.body.appendChild(b);
    }


    /** Dumpfes Klopfen/Klappern, wenn das verschlossene Türchen angetippt wird. */
    function playKnock() {
        const ctx = getAudio();
        if (!ctx) return;
        const t = ctx.currentTime + 0.01;
        [0, 0.13].forEach(function (offset) {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(190, t + offset);
            o.frequency.exponentialRampToValueAtTime(70, t + offset + 0.09);
            g.gain.setValueAtTime(0.35, t + offset);
            g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.13);
            o.connect(g);
            g.connect(ctx.destination);
            o.start(t + offset);
            o.stop(t + offset + 0.15);
        });
    }

    function formatCountdown(ms) {
        const total = Math.max(0, Math.floor(ms / 1000));
        const d = Math.floor(total / 86400);
        const h = Math.floor((total % 86400) / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        const parts = [];
        if (d) parts.push(d + (d === 1 ? ' Tag' : ' Tage'));
        if (d || h) parts.push(h + ' Std.');
        parts.push(m + ' Min.');
        if (!d) parts.push(s + ' Sek.');
        return 'Noch ' + parts.join(' ');
    }

    /** Licht-Deko rund um das Türchen und im Kopf der Seite (Sprites, leuchten über lights.css) */
    function decorate() {
        const S = 'assets/sprites/';
        const img = function (src, cls, parent) {
            const i = document.createElement('img');
            i.src = S + src + '.webp';
            i.alt = '';
            i.className = cls;
            i.setAttribute('aria-hidden', 'true');
            parent.appendChild(i);
            return i;
        };
        const board = document.querySelector('.advent-board');
        if (board) {
            img('l-garland-a', 'board-garland garland-glow', board);
            img('l-lantern-hang', 'board-lantern left lantern-glow', board);
            img('l-lantern-hang', 'board-lantern right lantern-glow', board);
        }
        const face = document.querySelector('.door-face');
        if (face) img('l-wreath', 'door-wreath', face);
        const overlay = document.getElementById('doorOverlay');
        if (overlay) {
            img('ltree-c', 'overlay-tree left tree-glow', overlay);
            img('ltree-e', 'overlay-tree right tree-glow', overlay);
        }
        // Rätsel-Seite: Lichterkette im Kopf statt der gezeichneten
        const head = document.querySelector('.top');
        const lights = document.getElementById('lights');
        if (head && lights) {
            const g = document.createElement('div');
            g.className = 'header-garland';
            g.setAttribute('aria-hidden', 'true');
            img('l-garland-e', 'garland-glow', g);
            img('l-garland-b', 'garland-glow', g);
            head.insertBefore(g, lights);
            lights.style.display = 'none';
        }
    }

    window.addEventListener('DOMContentLoaded', function () {
        decorate();
        if (DEBUG) {
            showDebugBadge();
            // Debug-Modus beim Zurückgehen ins Elfenhaus beibehalten
            document.querySelectorAll('a.home-link').forEach(function (a) { a.href = './' + location.search; });
        }
        const overlay = document.getElementById('doorOverlay');
        const frame = document.getElementById('doorFrame');
        const leaf = document.getElementById('doorLeaf');
        if (!overlay || !frame || !leaf) return;

        const lockBox = document.getElementById('doorLock');
        const countdown = document.getElementById('doorCountdown');
        let lockTimer = null;

        function updateLock() {
            if (isDoorLocked()) {
                overlay.classList.add('locked');
                leaf.setAttribute('aria-label', 'Türchen ' + DOOR + ' ist noch verschlossen – es öffnet sich am ' + DOOR + '. Dezember');
                if (countdown) countdown.textContent = formatCountdown(UNLOCK_AT.getTime() - nowMs());
                return;
            }
            // Freigeschaltet (auch live, wenn die Seite über Mitternacht offen ist)
            overlay.classList.remove('locked');
            leaf.setAttribute('aria-label', 'Türchen ' + DOOR + ' öffnen');
            if (lockTimer) {
                clearInterval(lockTimer);
                lockTimer = null;
                overlay.classList.add('just-unlocked');
            }
        }

        updateLock();
        if (isDoorLocked()) lockTimer = setInterval(updateLock, 1000);

        function rattle() {
            playKnock();
            leaf.classList.remove('rattle');
            void leaf.offsetWidth;
            leaf.classList.add('rattle');
            if (lockBox) {
                lockBox.classList.remove('nudge');
                void lockBox.offsetWidth;
                lockBox.classList.add('nudge');
            }
            if (navigator.vibrate) { try { navigator.vibrate([40, 30, 40]); } catch (e) { /* optional */ } }
        }

        let opened = false;
        function openDoor() {
            if (opened) return;
            if (isDoorLocked()) {
                rattle();
                return;
            }
            opened = true;
            const audio = getAudio(); // Audio im Nutzer-Gesten-Kontext freischalten (iOS/Safari)
            if (!isMusicMuted()) {
                // läuft die Musik schon (vom Elfenhaus aus gestartet), einfach weiterspielen
                setTimeout(function () { Music.start(audio); updateMusicButton(); }, window.XmasMusic && window.XmasMusic.isOn() ? 0 : 1800);
            }
            setTimeout(function () {
                const btn = document.getElementById('musicToggle');
                if (btn) btn.classList.add('visible');
                updateMusicButton();
            }, 4600);
            leaf.classList.add('opening');
            overlay.classList.add('opening');
            frame.classList.add('open');
            playChime();
            spawnSparkles(frame);
            setTimeout(function () {
                leaf.blur();
                overlay.classList.add('done');
                overlay.inert = true;
                document.dispatchEvent(new CustomEvent('door-opened'));
            }, 4200);
        }

        leaf.addEventListener('click', openDoor);
        frame.addEventListener('click', openDoor);
    });

    /* ---------- Service Worker (Offline / installierbar) ---------- */
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js').catch(function (err) {
                console.warn('Service Worker Registrierung fehlgeschlagen', err);
            });
        });
    }
})();
