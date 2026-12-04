/**
 * Hintergrundmusik für den ganzen Adventskalender (Elfenhaus und Türchen-Seiten).
 *
 * Fünf klassische, gemeinfreie Weihnachtslieder als selbst geschriebene MIDI-Sequenzen,
 * alle im selben Stil: Jazz-Harmonien (Rhodes, Neo-Soul-Akkorde) im Electro-Dance-Groove.
 * Alles wird live mit Web-Audio-Synthesizern erzeugt – keine Audiodateien.
 *
 *   1. Jingle Bells                         (4/4)
 *   2. Morgen kommt der Weihnachtsmann      (4/4)
 *   3. Deck the Halls                       (4/4)
 *   4. We Wish You a Merry Christmas        (3/4, Electro-Walzer)
 *   5. Stille Nacht                         (6/8, ruhiger Ausklang)
 * Danach beginnt die Playlist von vorn.
 *
 * Öffentliche Schnittstelle: window.XmasMusic
 */
(function () {
    'use strict';

    /* ---------- gemeinsamer AudioContext für alle Klänge der Seite ---------- */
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

    const Music = (function () {
        const BPM = 118;
        const STEP = 60 / BPM / 4;          // Dauer einer 16tel
        const SWING = 0.18;                 // leichter Swing auf ungeraden 16teln
        const VOLUME = 0.55;

        // Akkord-Voicings (rootless, Rhodes-typisch) + Grundton für den Bass – alles in G-Dur
        const CH = {
            Gmaj9: { bass: 43, v: [59, 62, 66, 69] },
            Em9: { bass: 40, v: [55, 59, 62, 66] },
            Am9: { bass: 45, v: [60, 64, 67, 71] },
            D9sus: { bass: 38, v: [60, 64, 67, 69] },
            Cmaj9: { bass: 36, v: [59, 62, 64, 67] },
            Bm11: { bass: 47, v: [57, 62, 64, 66] },
            E7s9: { bass: 40, v: [56, 62, 67, 71] },
            A13: { bass: 45, v: [55, 61, 66, 71] },
            G69: { bass: 43, v: [57, 62, 64, 71] },
            B7b9: { bass: 47, v: [57, 63, 66, 72] },
            C69: { bass: 36, v: [57, 62, 64, 67] }
        };

        /*
         * Takt-Helfer: chords = 1 oder 2 Akkorde (zweiter ab Taktmitte),
         * mel = [[MIDI, Länge in Vierteln], …] (MIDI null = Pause),
         * meter: 'four' (16 Schritte), 'waltz' (3/4, 12 Schritte), 'six' (6/8, 12 Schritte)
         */
        function bar(chords, mel, opts) {
            return Object.assign({ chords: chords, mel: mel || null, kick: true, roll: false, oct: 0, meter: 'four' }, opts || {});
        }

        function build(rows, opts) {
            return rows.map(function (r) { return bar(r[0], r[1], opts); });
        }

        /* ---------- 1. Jingle Bells (B4=71, A4=69, G4=67, C5=72, D5=74) ---------- */
        const JB = {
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
        function jingleTheme(oct) {
            return build([
                [['Gmaj9'], JB.a], [['Em9'], JB.a], [['Am9', 'D9sus'], JB.b], [['Gmaj9', 'E7s9'], JB.c],
                [['Cmaj9'], JB.d], [['Am9', 'Bm11'], JB.e], [['A13'], JB.f], [['Am9', 'D9sus'], JB.g],
                [['Gmaj9'], JB.a], [['Em9'], JB.a], [['Am9', 'D9sus'], JB.b], [['Gmaj9', 'E7s9'], JB.c],
                [['Cmaj9'], JB.d], [['Am9', 'Bm11'], JB.e], [['Am9', 'D9sus'], JB.h], [['G69'], JB.i]
            ], { oct: oct });
        }
        const JINGLE = [
            bar(['Gmaj9'], null, { kick: false }), bar(['Em9'], null, { kick: false }),
            bar(['Am9']), bar(['D9sus'], null, { roll: true })
        ].concat(jingleTheme(0), [
            bar(['Cmaj9'], null, { kick: false }), bar(['Bm11'], null, { kick: false }),
            bar(['Am9'], null, { kick: false }), bar(['D9sus'], null, { kick: false }),
            bar(['Cmaj9']), bar(['Bm11']), bar(['Am9']), bar(['D9sus'], null, { roll: true })
        ], jingleTheme(12));

        /* ---------- 2. Morgen kommt der Weihnachtsmann (G-Dur, Start G4) ---------- */
        const MK = {
            a1: [[67, 1], [67, 1], [74, 1], [74, 1]],
            a2: [[76, 1], [76, 1], [74, 2]],
            a3: [[72, 1], [72, 1], [71, 1], [71, 1]],
            a4: [[69, 1], [69, 1], [67, 2]],
            b1: [[74, 1], [74, 1], [72, 1], [72, 1]],
            b2: [[71, 1], [71, 1], [69, 2]],
            t1: [[74, 1], [72, 1], [71, 1], [69, 1]],
            t2: [[67, 4]]
        };
        function morgenTheme(oct) {
            return build([
                [['Gmaj9'], MK.a1], [['Cmaj9', 'Gmaj9'], MK.a2], [['Cmaj9', 'Bm11'], MK.a3], [['Am9', 'D9sus'], MK.a4],
                [['Gmaj9', 'Am9'], MK.b1], [['Gmaj9', 'D9sus'], MK.b2], [['Em9', 'Am9'], MK.b1], [['Bm11', 'D9sus'], MK.b2],
                [['Gmaj9'], MK.a1], [['Cmaj9', 'Gmaj9'], MK.a2], [['Cmaj9', 'Bm11'], MK.a3], [['Am9', 'D9sus'], MK.a4],
                [['Cmaj9', 'Bm11'], MK.a3], [['Am9', 'D9sus'], MK.a4], [['Em9', 'A13'], MK.t1], [['Am9', 'D9sus'], MK.t2]
            ], { oct: oct });
        }
        const MORGEN = [
            bar(['Cmaj9'], null, { kick: false }), bar(['D9sus'], null, { roll: true })
        ].concat(morgenTheme(0), [
            bar(['Em9']), bar(['A13']), bar(['Am9']), bar(['D9sus'], null, { roll: true })
        ], morgenTheme(12), [bar(['G69'], [[79, 4]])]);

        /* ---------- 3. Deck the Halls (G-Dur) ---------- */
        const DH = {
            a1: [[74, 1.5], [72, 0.5], [71, 1], [69, 1]],
            a2: [[67, 1], [69, 1], [71, 1], [67, 1]],
            a3: [[69, 0.5], [71, 0.5], [72, 0.5], [69, 0.5], [71, 1.5], [69, 0.5]],
            a4: [[67, 1], [66, 1], [67, 2]],
            b1: [[69, 1.5], [71, 0.5], [72, 1], [69, 1]],
            b2: [[71, 1.5], [72, 0.5], [74, 1], [69, 1]],
            b3: [[71, 0.5], [73, 0.5], [74, 1], [76, 0.5], [78, 0.5], [79, 1]],
            b4: [[78, 1], [76, 1], [74, 2]],
            c3: [[72, 0.5], [72, 0.5], [72, 0.5], [72, 0.5], [71, 1.5], [69, 0.5]]
        };
        function deckTheme(opts) {
            return build([
                [['Gmaj9'], DH.a1], [['Gmaj9', 'Em9'], DH.a2], [['Am9', 'Gmaj9'], DH.a3], [['D9sus', 'G69'], DH.a4],
                [['Gmaj9'], DH.a1], [['Gmaj9', 'Em9'], DH.a2], [['Am9', 'Gmaj9'], DH.a3], [['D9sus', 'G69'], DH.a4],
                [['Am9'], DH.b1], [['Em9', 'D9sus'], DH.b2], [['A13'], DH.b3], [['D9sus'], DH.b4],
                [['Gmaj9'], DH.a1], [['Gmaj9', 'Em9'], DH.a2], [['Cmaj9', 'D9sus'], DH.c3], [['D9sus', 'G69'], DH.a4]
            ], opts);
        }
        const DECK = [
            bar(['Gmaj9'], null, { kick: false }), bar(['Em9'], null, { kick: false }),
            bar(['Am9']), bar(['D9sus'], null, { roll: true })
        ].concat(deckTheme({}), [
            bar(['Cmaj9']), bar(['Bm11']), bar(['Am9']), bar(['D9sus'], null, { roll: true })
        ], deckTheme({}));

        /* ---------- 4. We Wish You a Merry Christmas (3/4, G-Dur) ---------- */
        const WW = [
            [['D9sus'], [[null, 2], [62, 1]]],
            [['Gmaj9'], [[67, 1], [67, 0.5], [69, 0.5], [67, 0.5], [66, 0.5]]],
            [['Cmaj9'], [[64, 1], [64, 1], [64, 1]]],
            [['A13'], [[69, 1], [69, 0.5], [71, 0.5], [69, 0.5], [67, 0.5]]],
            [['D9sus'], [[66, 1], [62, 1], [62, 1]]],
            [['B7b9'], [[71, 1], [71, 0.5], [72, 0.5], [71, 0.5], [69, 0.5]]],
            [['Em9'], [[67, 1], [64, 1], [62, 0.5], [62, 0.5]]],
            [['Cmaj9', 'D9sus'], [[64, 1], [69, 1], [66, 1]]],
            [['Gmaj9'], [[67, 2], [62, 1]]],
            [['Gmaj9'], [[67, 1], [67, 1], [67, 1]]],
            [['D9sus'], [[66, 2], [66, 1]]],
            [['Em9', 'A13'], [[67, 1], [66, 1], [64, 1]]],
            [['D9sus'], [[62, 2], [69, 1]]],
            [['Gmaj9'], [[71, 1], [69, 1], [67, 1]]],
            [['D9sus'], [[74, 1], [62, 1], [62, 0.5], [62, 0.5]]],
            [['Cmaj9', 'D9sus'], [[64, 1], [69, 1], [66, 1]]],
            [['G69'], [[67, 3]]]
        ];
        const WISH = [
            bar(['Gmaj9'], null, { kick: false, meter: 'waltz' }), bar(['Cmaj9'], null, { kick: false, meter: 'waltz' }),
            bar(['Am9'], null, { meter: 'waltz' }), bar(['D9sus'], null, { meter: 'waltz', roll: true })
        ].concat(build(WW, { meter: 'waltz', oct: 0 }), [
            bar(['Cmaj9'], null, { meter: 'waltz' }), bar(['D9sus'], null, { meter: 'waltz', roll: true })
        ], build(WW, { meter: 'waltz', oct: 12 }));

        /* ---------- 5. Stille Nacht (6/8, G-Dur, ruhiger Ausklang) ---------- */
        const SN = [
            [['Gmaj9'], [[74, 1.5], [76, 0.5], [74, 1]]], [['Gmaj9'], [[71, 3]]],
            [['Gmaj9'], [[74, 1.5], [76, 0.5], [74, 1]]], [['Em9'], [[71, 3]]],
            [['D9sus'], [[81, 2], [81, 1]]], [['D9sus'], [[78, 3]]],
            [['Gmaj9'], [[79, 2], [79, 1]]], [['Gmaj9'], [[74, 3]]],
            [['Cmaj9'], [[76, 2], [76, 1]]], [['Cmaj9'], [[79, 1.5], [78, 0.5], [76, 1]]],
            [['Gmaj9'], [[74, 1.5], [76, 0.5], [74, 1]]], [['Em9'], [[71, 3]]],
            [['Cmaj9'], [[76, 2], [76, 1]]], [['Cmaj9'], [[79, 1.5], [78, 0.5], [76, 1]]],
            [['Gmaj9'], [[74, 1.5], [76, 0.5], [74, 1]]], [['Em9'], [[71, 3]]],
            [['D9sus'], [[81, 2], [81, 1]]], [['D9sus'], [[84, 1.5], [81, 0.5], [78, 1]]],
            [['Gmaj9'], [[79, 3]]], [['Em9'], [[83, 3]]],
            [['Gmaj9'], [[79, 1.5], [74, 0.5], [71, 1]]], [['Am9', 'D9sus'], [[74, 1.5], [72, 0.5], [69, 1]]],
            [['G69'], [[67, 3]]], [['G69'], null]
        ];
        const SILENT = [
            bar(['Cmaj9'], null, { kick: false, meter: 'six' }), bar(['D9sus'], null, { kick: false, meter: 'six' })
        ].concat(build(SN, { meter: 'six', kick: false, oct: -12 }), [
            bar(['Cmaj9'], null, { meter: 'six' }), bar(['D9sus'], null, { meter: 'six', roll: true })
        ], build(SN, { meter: 'six', oct: 0 }), [
            bar(['Cmaj9'], null, { meter: 'six', kick: false }), bar(['G69'], null, { meter: 'six', kick: false })
        ]);

        const PLAYLIST = [
            { title: 'Jingle Bells', bars: JINGLE },
            { title: 'Morgen kommt der Weihnachtsmann', bars: MORGEN },
            { title: 'Deck the Halls', bars: DECK },
            { title: 'We Wish You a Merry Christmas', bars: WISH },
            { title: 'Stille Nacht', bars: SILENT }
        ];
        const SONG = [];
        PLAYLIST.forEach(function (s, i) {
            s.start = SONG.length;
            s.bars.forEach(function (b) { b.song = i; SONG.push(b); });
        });

        const STEPS = { four: 16, waltz: 12, six: 12 };

        // Melodie je Takt in 16tel-Schritte umrechnen
        SONG.forEach(function (b) {
            b.steps = STEPS[b.meter];
            b.events = {};
            if (!b.mel) return;
            let pos = 0;
            b.mel.forEach(function (n) {
                const steps = Math.round(n[1] * 4);
                if (n[0] !== null) b.events[pos] = { midi: n[0] + b.oct, len: steps };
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
        // Begleitmuster je Taktart: Rhodes [Schritt, Länge, Anschlag], Bass [Schritt, Intervall, Länge]
        const GROOVE = {
            four: {
                comp: [[0, 3, 1], [6, 2, 0.75], [11, 4, 0.9]],
                bass: [[0, 0, 2], [3, 12, 1], [6, 0, 1.5], [8, 0, 2], [10, 7, 1], [14, 12, 1.5]]
            },
            waltz: {
                comp: [[0, 2, 0.8], [4, 3, 0.85], [8, 3, 0.75]],
                bass: [[0, 0, 3], [6, 7, 1], [8, 12, 2], [11, 7, 1]]
            },
            six: {
                comp: [[0, 5, 0.9], [6, 5, 0.75]],
                bass: [[0, 0, 5], [6, 7, 3], [9, 12, 2]]
            }
        };

        function scheduleStep(b, s, t) {
            const half = b.steps / 2;
            const chord = CH[b.chords[s < half ? 0 : b.chords.length - 1]];
            const swingT = (s % 2) ? t + STEP * SWING : t;
            const g = GROOVE[b.meter];

            // Schlagzeug je Taktart
            if (b.meter === 'four') {
                if (b.kick && s % 4 === 0) kick(t);
                if (s === 4 || s === 12) clap(t, 0.45);
                if (s % 4 === 2) noiseHit(t, 'highpass', 7500, 0.16, 0.14, 0.1);           // Offbeat-Open-Hat
                else noiseHit(swingT, 'highpass', 9000, s % 2 ? 0.05 : 0.08, 0.035, 0);   // Shaker
                if (b.roll && s >= 8) clap(t, 0.12 + (s - 8) * 0.05);                      // Snare-Roll
            } else if (b.meter === 'waltz') {
                if (b.kick && s === 0) kick(t);
                if (s === 4 || s === 8) clap(t, 0.3);
                if (s % 4 === 2) noiseHit(t, 'highpass', 7500, 0.13, 0.12, 0.1);
                else noiseHit(swingT, 'highpass', 9000, s % 2 ? 0.045 : 0.07, 0.035, 0);
                if (b.roll && s >= 6) clap(t, 0.12 + (s - 6) * 0.06);
            } else {
                if (b.kick && (s === 0 || s === 6)) kick(t);
                if (b.kick && s === 6) clap(t, 0.28);
                if (s === 3 || s === 9) noiseHit(t, 'highpass', 7500, 0.1, 0.14, 0.15);
                else if (s % 2 === 0) noiseHit(t, 'highpass', 9500, 0.045, 0.03, 0);
                if (b.roll && s >= 6) clap(t, 0.1 + (s - 6) * 0.05);
            }

            // Rhodes
            g.comp.forEach(function (c) {
                if (c[0] === s) chord.v.forEach(function (m) { rhodes(t, m, c[1] * STEP, c[2]); });
            });

            // Bass
            g.bass.forEach(function (p) {
                if (p[0] === s) bass(t, chord.bass + p[1], p[2] * STEP);
            });

            // Melodie
            const ev = b.events[s];
            if (ev) lead(t, ev.midi, ev.len * STEP);
        }

        function tick() {
            while (nextTime < ctx.currentTime + 0.18) {
                const b = SONG[barIdx];
                scheduleStep(b, step, nextTime);
                nextTime += STEP;
                if (++step >= b.steps) {
                    step = 0;
                    if (++barIdx >= SONG.length) barIdx = 0; // Playlist von vorn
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

        /* Position über Seitenwechsel hinweg merken (Elfenhaus → Türchen und zurück) */
        const POS_KEY = 'adventsmusik_takt';
        function savePos() {
            try { sessionStorage.setItem(POS_KEY, String(barIdx)); } catch (e) { /* optional */ }
        }
        function loadPos() {
            try {
                const v = parseInt(sessionStorage.getItem(POS_KEY) || '', 10);
                if (!isNaN(v) && v >= 0 && v < SONG.length) {
                    // am Anfang des Lieds (oder Taktgruppe) wieder einsetzen, nicht mitten in der Phrase
                    barIdx = v - (v - PLAYLIST[SONG[v].song].start) % 4;
                }
            } catch (e) { /* optional */ }
        }

        function startEngine() {
            if (playing || !ctx) return;
            playing = true;
            step = 0;
            nextTime = ctx.currentTime + 0.08;
            timer = setInterval(tick, 25);
            tick();
            fadeTo(VOLUME, 2.5);
        }

        function stopEngine(fade) {
            if (!playing) return;
            playing = false;
            savePos();
            fadeTo(0, fade || 0.4);
            clearInterval(timer);
            timer = null;
        }

        document.addEventListener('visibilitychange', function () {
            if (!ctx) return;
            if (document.hidden) stopEngine(0.1);
            else if (wantPlay) startEngine();
        });
        window.addEventListener('pagehide', savePos);

        let posLoaded = false;
        return {
            start: function (audio) {
                audio = audio || getAudio();
                if (!audio) return;
                if (!ctx) setupGraph(audio);
                if (!posLoaded) { loadPos(); posLoaded = true; }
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
            },
            /** aktuelles Lied (für Tests / Anzeige) */
            current: function () { return PLAYLIST[SONG[barIdx].song].title; },
            /** zum Testen: an den Anfang eines Lieds springen (0–4) */
            jump: function (i) { barIdx = PLAYLIST[i].start; step = 0; },
            playlist: PLAYLIST.map(function (p) { return p.title; }),
            barCount: SONG.length
        };
    })();

    /* ---------- Musik-Knopf und gemerkte Einstellung ---------- */
    const MUTE_KEY = 'tuerchen3_music_muted';
    function isMuted() {
        try { return localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; }
    }

    function updateButton() {
        const btn = document.getElementById('musicToggle');
        if (!btn) return;
        const on = Music.isOn();
        btn.textContent = on ? '🔊' : (isMuted() ? '🔇' : '🎵');
        btn.classList.toggle('playing', on);
        btn.classList.toggle('waiting', !on && !isMuted());
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.setAttribute('aria-label', on ? 'Musik ausschalten' : 'Musik einschalten');
    }

    function start() {
        Music.start(getAudio());
        updateButton();
    }

    window.addEventListener('DOMContentLoaded', function () {
        const btn = document.getElementById('musicToggle');
        if (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                if (Music.isOn()) {
                    Music.stop();
                    try { localStorage.setItem(MUTE_KEY, '1'); } catch (err) { /* optional */ }
                } else {
                    try { localStorage.setItem(MUTE_KEY, '0'); } catch (err) { /* optional */ }
                    start();
                }
                updateButton();
            });
            updateButton();
        }

        // Seiten mit data-music="gesture" (Elfenhaus): Musik startet bei der ersten Berührung.
        // Browser erlauben Ton erst nach einer Nutzeraktion – ein echtes Autoplay ist nicht möglich.
        if (document.body.dataset.music === 'gesture') {
            const kick = function () {
                ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { document.removeEventListener(ev, kick, true); });
                if (!isMuted() && !Music.isOn()) start();
            };
            ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { document.addEventListener(ev, kick, true); });
        }
    });

    window.XmasMusic = {
        getAudio: getAudio,
        start: start,
        stop: function () { Music.stop(); updateButton(); },
        isOn: Music.isOn,
        isMuted: isMuted,
        duck: Music.duck,
        updateButton: updateButton,
        current: Music.current,
        jump: Music.jump,
        playlist: Music.playlist,
        barCount: Music.barCount
    };
})();
