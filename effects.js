/**
 * Sound (Web Audio), Konfetti, Türchen-Animation und Service Worker.
 * Alles ohne externe Dateien, damit die PWA auch offline vollständig funktioniert.
 */
(function () {
    let audioCtx = null;

    function getAudio() {
        try {
            if (!audioCtx) {
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) return null;
                audioCtx = new Ctx();
            }
            if (audioCtx.state === 'suspended') audioCtx.resume();
            return audioCtx;
        } catch (e) {
            return null;
        }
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

    /* =====================================================================
     * Hintergrundmusik: „Jingle Bells“ (traditionell, gemeinfrei) als
     * selbst geschriebene MIDI-Sequenz – Jazz-Harmonien im Electro-Dance-Groove.
     * Alles wird live mit Web-Audio-Synthesizern erzeugt.
     * ===================================================================== */
    const Music = (function () {
        const BPM = 118;
        const STEP = 60 / BPM / 4;          // Dauer einer 16tel
        const SWING = 0.18;                 // leichter Swing auf ungeraden 16teln
        const VOLUME = 0.55;

        // Akkord-Voicings (rootless, Rhodes-typisch) + Grundton für den Bass
        const CH = {
            Gmaj9: { bass: 43, v: [59, 62, 66, 69] },
            Em9: { bass: 40, v: [55, 59, 62, 66] },
            Am9: { bass: 45, v: [60, 64, 67, 71] },
            D9sus: { bass: 38, v: [60, 64, 67, 69] },
            Cmaj9: { bass: 36, v: [59, 62, 64, 67] },
            Bm11: { bass: 47, v: [57, 62, 64, 66] },
            E7s9: { bass: 40, v: [56, 62, 67, 71] },
            A13: { bass: 45, v: [55, 61, 66, 71] },
            G69: { bass: 43, v: [57, 62, 64, 71] }
        };

        // Melodie (MIDI-Note, Länge in Vierteln). B4=71, A4=69, G4=67, C5=72, D5=74
        const M = {
            a: [[71, 1], [71, 1], [71, 2]],
            b: [[71, 1], [74, 1], [67, 1.5], [69, 0.5]],
            c: [[71, 4]],
            d: [[72, 1], [72, 1], [72, 1.5], [72, 0.5]],
            e: [[72, 1], [71, 1], [71, 1], [71, 0.5], [71, 0.5]],
            f: [[71, 1], [69, 1], [69, 1], [71, 1]],
            g: [[69, 2], [74, 2]],
            h: [[74, 1], [74, 1], [72, 1], [69, 1]],
            i: [[67, 4]]
        };

        function bar(chords, mel, opts) {
            return Object.assign({ chords: chords, mel: mel || null, kick: true, roll: false, oct: 0 }, opts || {});
        }

        function theme(oct) {
            const o = { oct: oct };
            return [
                bar(['Gmaj9'], M.a, o), bar(['Em9'], M.a, o), bar(['Am9', 'D9sus'], M.b, o), bar(['Gmaj9', 'E7s9'], M.c, o),
                bar(['Cmaj9'], M.d, o), bar(['Am9', 'Bm11'], M.e, o), bar(['A13'], M.f, o), bar(['Am9', 'D9sus'], M.g, o),
                bar(['Gmaj9'], M.a, o), bar(['Em9'], M.a, o), bar(['Am9', 'D9sus'], M.b, o), bar(['Gmaj9', 'E7s9'], M.c, o),
                bar(['Cmaj9'], M.d, o), bar(['Am9', 'Bm11'], M.e, o), bar(['Am9', 'D9sus'], M.h, o), bar(['G69'], M.i, o)
            ];
        }

        const INTRO = [
            bar(['Gmaj9'], null, { kick: false }), bar(['Em9'], null, { kick: false }),
            bar(['Am9']), bar(['D9sus'], null, { roll: true })
        ];
        const BREAK = [
            bar(['Cmaj9'], null, { kick: false }), bar(['Bm11'], null, { kick: false }),
            bar(['Am9'], null, { kick: false }), bar(['D9sus'], null, { kick: false }),
            bar(['Cmaj9']), bar(['Bm11']), bar(['Am9']), bar(['D9sus'], null, { roll: true })
        ];
        const SONG = INTRO.concat(theme(0), BREAK, theme(12));
        const LOOP_START = INTRO.length;

        // Melodie je Takt in 16tel-Schritte umrechnen
        SONG.forEach(function (b) {
            b.events = {};
            if (!b.mel) return;
            let pos = 0;
            b.mel.forEach(function (n) {
                const steps = Math.round(n[1] * 4);
                b.events[pos] = { midi: n[0] + b.oct, len: steps };
                pos += steps;
            });
        });

        let ctx = null, out = null, master = null, reverbSend = null, delaySend = null, noise = null;
        let timer = null, barIdx = 0, step = 0, nextTime = 0;
        let playing = false, wantPlay = false;

        const hz = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

        function setupGraph(audio) {
            ctx = audio;
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -14;
            comp.ratio.value = 4;
            comp.connect(ctx.destination);

            out = ctx.createGain();       // Lautstärke / Mute / Ducking
            out.gain.value = 0;
            out.connect(comp);

            master = ctx.createGain();
            master.gain.value = 1;
            master.connect(out);

            // Hall aus generierter Impulsantwort
            const len = Math.floor(ctx.sampleRate * 2.4);
            const ir = ctx.createBuffer(2, len, ctx.sampleRate);
            for (let ch = 0; ch < 2; ch++) {
                const d = ir.getChannelData(ch);
                for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
            }
            const conv = ctx.createConvolver();
            conv.buffer = ir;
            const revGain = ctx.createGain();
            revGain.gain.value = 0.5;
            conv.connect(revGain);
            revGain.connect(master);
            reverbSend = ctx.createGain();
            reverbSend.connect(conv);

            // Punktiertes Achtel-Delay mit Filter in der Rückkopplung
            const delay = ctx.createDelay(2);
            delay.delayTime.value = STEP * 3;
            const fb = ctx.createGain();
            fb.gain.value = 0.32;
            const dlp = ctx.createBiquadFilter();
            dlp.type = 'lowpass';
            dlp.frequency.value = 2600;
            delay.connect(dlp);
            dlp.connect(fb);
            fb.connect(delay);
            const dOut = ctx.createGain();
            dOut.gain.value = 0.35;
            dlp.connect(dOut);
            dOut.connect(master);
            delaySend = ctx.createGain();
            delaySend.connect(delay);

            noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
            const nd = noise.getChannelData(0);
            for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        }

        function env(g, t, peak, attack, decay, sustain, end) {
            const atk = t + attack;
            const stop = Math.max(end, atk + 0.01);
            const decEnd = Math.min(atk + decay, stop);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(peak, atk);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * sustain), decEnd);
            g.gain.exponentialRampToValueAtTime(0.0001, stop + 0.12);
        }

        /* ---------- Instrumente ---------- */
        function kick(t) {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.frequency.setValueAtTime(150, t);
            o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
            g.gain.setValueAtTime(0.95, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
            o.connect(g); g.connect(master);
            o.start(t); o.stop(t + 0.4);
        }

        function noiseHit(t, type, freq, peak, decay, rev) {
            const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
            s.buffer = noise;
            f.type = type; f.frequency.value = freq;
            g.gain.setValueAtTime(peak, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
            s.connect(f); f.connect(g); g.connect(master);
            if (rev) { const r = ctx.createGain(); r.gain.value = rev; g.connect(r); r.connect(reverbSend); }
            s.start(t, Math.random() * 0.5); s.stop(t + decay + 0.02);
        }

        function clap(t, peak) {
            const p = peak || 0.5;
            noiseHit(t, 'bandpass', 1400, p * 0.7, 0.03, 0);
            noiseHit(t + 0.012, 'bandpass', 1400, p * 0.7, 0.03, 0);
            noiseHit(t + 0.024, 'bandpass', 1300, p, 0.18, 0.35);
        }

        function rhodes(t, midi, dur, vel) {
            const f = hz(midi);
            const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
            car.frequency.value = f;
            mod.frequency.value = f;
            mg.gain.setValueAtTime(f * 2.2, t);
            mg.gain.exponentialRampToValueAtTime(f * 0.15, t + 0.45);
            mod.connect(mg); mg.connect(car.frequency);
            // Glöckchen-Anteil (typischer E-Piano-Anschlag)
            const bell = ctx.createOscillator(), bg = ctx.createGain();
            bell.frequency.value = f * 4;
            bg.gain.setValueAtTime(0.25 * vel, t);
            bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
            bell.connect(bg); bg.connect(g);
            env(g, t, 0.09 * vel, 0.006, 0.5, 0.45, t + dur);
            car.connect(g); g.connect(master);
            const r = ctx.createGain(); r.gain.value = 0.5; g.connect(r); r.connect(reverbSend);
            [car, mod, bell].forEach(function (o) { o.start(t); o.stop(t + dur + 0.15); });
        }

        function bass(t, midi, dur) {
            const o = ctx.createOscillator(), sub = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
            o.type = 'sawtooth'; o.frequency.value = hz(midi);
            sub.type = 'sine'; sub.frequency.value = hz(midi - 12);
            f.type = 'lowpass'; f.Q.value = 6;
            f.frequency.setValueAtTime(900, t);
            f.frequency.exponentialRampToValueAtTime(180, t + 0.18);
            env(g, t, 0.28, 0.005, 0.15, 0.6, t + dur);
            o.connect(f); f.connect(g);
            const sg = ctx.createGain(); sg.gain.value = 0.9; sub.connect(sg); sg.connect(g);
            g.connect(master);
            o.start(t); sub.start(t); o.stop(t + dur + 0.15); sub.stop(t + dur + 0.15);
        }

        function lead(t, midi, dur) {
            const f = hz(midi);
            const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
            o1.type = 'square'; o2.type = 'sawtooth';
            o1.frequency.value = f; o2.frequency.value = f; o2.detune.value = 9;
            // Verzögertes Vibrato für Jazz-Feeling
            const lfo = ctx.createOscillator(), lg = ctx.createGain();
            lfo.frequency.value = 5.2;
            lg.gain.setValueAtTime(0, t);
            lg.gain.linearRampToValueAtTime(dur > 0.4 ? f * 0.012 : 0, t + Math.min(dur, 0.6));
            lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
            lp.type = 'lowpass'; lp.Q.value = 3;
            lp.frequency.setValueAtTime(800, t);
            lp.frequency.exponentialRampToValueAtTime(3200, t + 0.05);
            lp.frequency.exponentialRampToValueAtTime(1600, t + 0.4);
            env(g, t, 0.075, 0.01, 0.2, 0.7, t + dur * 0.92);
            o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
            const d = ctx.createGain(); d.gain.value = 0.6; g.connect(d); d.connect(delaySend);
            const r = ctx.createGain(); r.gain.value = 0.4; g.connect(r); r.connect(reverbSend);
            [o1, o2, lfo].forEach(function (o) { o.start(t); o.stop(t + dur + 0.2); });
        }

        /* ---------- Sequencer ---------- */
        const COMP = [[0, 3, 1], [6, 2, 0.75], [11, 4, 0.9]];       // Rhodes-Stabs: [Schritt, Länge, Anschlag]
        const BASS = [[0, 0, 2], [3, 12, 1], [6, 0, 1.5], [8, 0, 2], [10, 7, 1], [14, 12, 1.5]]; // [Schritt, Intervall, Länge]

        function scheduleStep(b, s, t) {
            const chord = CH[b.chords[s < 8 ? 0 : b.chords.length - 1]];
            const swingT = (s % 2) ? t + STEP * SWING : t;

            // Drums
            if (b.kick && s % 4 === 0) kick(t);
            if (s === 4 || s === 12) clap(t, 0.45);
            if (s % 4 === 2) noiseHit(t, 'highpass', 7500, 0.16, 0.14, 0.1);           // Offbeat-Open-Hat
            else noiseHit(swingT, 'highpass', 9000, s % 2 ? 0.05 : 0.08, 0.035, 0);   // Shaker
            if (b.roll && s >= 8) clap(t, 0.12 + (s - 8) * 0.05);                      // Snare-Roll / Build-up

            // Rhodes
            COMP.forEach(function (c) {
                if (c[0] === s) chord.v.forEach(function (m) { rhodes(t, m, c[1] * STEP, c[2]); });
            });

            // Bass
            BASS.forEach(function (p) {
                if (p[0] === s) bass(t, chord.bass + p[1], p[2] * STEP);
            });

            // Melodie
            const ev = b.events[s];
            if (ev) lead(t, ev.midi, ev.len * STEP);
        }

        function tick() {
            while (nextTime < ctx.currentTime + 0.18) {
                scheduleStep(SONG[barIdx], step, nextTime);
                nextTime += STEP;
                if (++step === 16) {
                    step = 0;
                    if (++barIdx >= SONG.length) barIdx = LOOP_START;
                }
            }
        }

        function fadeTo(value, seconds) {
            if (!ctx) return;
            const now = ctx.currentTime;
            out.gain.cancelScheduledValues(now);
            out.gain.setValueAtTime(out.gain.value, now);
            out.gain.linearRampToValueAtTime(value, now + seconds);
        }

        function startEngine() {
            if (playing || !ctx) return;
            playing = true;
            nextTime = ctx.currentTime + 0.08;
            timer = setInterval(tick, 25);
            tick();
            fadeTo(VOLUME, 2.5);
        }

        function stopEngine(fade) {
            if (!playing) return;
            playing = false;
            fadeTo(0, fade || 0.4);
            clearInterval(timer);
            timer = null;
        }

        document.addEventListener('visibilitychange', function () {
            if (!ctx) return;
            if (document.hidden) stopEngine(0.1);
            else if (wantPlay) startEngine();
        });

        return {
            start: function (audio) {
                if (!audio) return;
                if (!ctx) setupGraph(audio);
                wantPlay = true;
                if (!document.hidden) startEngine();
            },
            stop: function () {
                wantPlay = false;
                stopEngine(0.6);
            },
            isOn: function () { return wantPlay; },
            duck: function (seconds) {
                if (!playing) return;
                const now = ctx.currentTime;
                out.gain.cancelScheduledValues(now);
                out.gain.setValueAtTime(out.gain.value, now);
                out.gain.linearRampToValueAtTime(VOLUME * 0.12, now + 0.15);
                out.gain.setValueAtTime(VOLUME * 0.12, now + seconds);
                out.gain.linearRampToValueAtTime(VOLUME, now + seconds + 2);
            }
        };
    })();

    const MUTE_KEY = 'tuerchen3_music_muted';
    function isMusicMuted() {
        try { return localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; }
    }
    function updateMusicButton() {
        const btn = document.getElementById('musicToggle');
        if (!btn) return;
        const on = Music.isOn();
        btn.textContent = on ? '🔊' : '🔇';
        btn.classList.toggle('playing', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.setAttribute('aria-label', on ? 'Musik ausschalten' : 'Musik einschalten');
    }
    window.addEventListener('DOMContentLoaded', function () {
        const btn = document.getElementById('musicToggle');
        if (!btn) return;
        btn.addEventListener('click', function () {
            if (Music.isOn()) {
                Music.stop();
                try { localStorage.setItem(MUTE_KEY, '1'); } catch (e) { /* optional */ }
            } else {
                Music.start(getAudio());
                try { localStorage.setItem(MUTE_KEY, '0'); } catch (e) { /* optional */ }
            }
            updateMusicButton();
        });
    });
    window.__music = Music; // für Tests in den DevTools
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
        const emojis = ['✨', '⭐', '❄️', '✨', '🌟'];
        for (let i = 0; i < 14; i++) {
            const s = document.createElement('span');
            s.className = 'sparkle';
            s.textContent = emojis[i % emojis.length];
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

    window.addEventListener('DOMContentLoaded', function () {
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
                setTimeout(function () { Music.start(audio); updateMusicButton(); }, 1800);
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
