/**
 * Türchen 10 – Geschenke-Rutsche: Physik und Level (ohne Darstellung, auch in Node testbar).
 *
 * Welt: 100 × 160 Einheiten. Teilchen (Geschenke, Schneebälle, Kohle) fallen, rollen und stapeln sich
 * (Verlet-Integration, Kreis-Kollisionen gegen Teilchen, Wände und Stifte). Stifte (Zuckerstangen)
 * werden beim Ziehen entlang ihrer Achse herausgeschoben.
 *
 * Zonen: Sack (sammelt), Feuer (verbrennt Geschenke und Kohle, Schnee löscht es), Schredder (zerstört alles).
 */
(function (root) {
    'use strict';

    const W = 100;
    const H = 160;
    const R = 1.7;          // Teilchenradius
    const WALL = 1.2;       // halbe Wanddicke
    const PIN = 1.4;        // halbe Stiftdicke
    const G = 220;          // Schwerkraft (Einheiten/s²)
    const PIN_SPEED = 140;  // Einheiten/s beim Herausziehen

    /* ------------------------------------------------------------------ Level */
    // Gemeinsame Teile: Trichter zum Sack unten in der Mitte
    const FUNNEL = [[6, 126, 36, 144], [94, 126, 64, 144]];
    const SACK = { x0: 34, x1: 66, y: 145 };

    const LEVELS = [
        {
            name: 'Zwei Wege',
            intro: 'Eine Weiche, ein Schredder und ein Feuer – welche Stange zuerst?',
            need: 0.7,
            walls: [
                [36, 10, 36, 44], [64, 10, 64, 44],             // Geschenke Mitte
                [4, 10, 4, 40], [26, 10, 26, 40],               // Schnee links oben
                [28, 44, 28, 84],                               // Trennwand linker Kanal
                [70, 78, 20, 96],                               // feste Rutsche nach links
                [70, 74, 70, 112], [70, 112, 98, 112],          // rechter Schacht zum Schredder
                [2, 116, 38, 144],                              // vom Feuer zum Sack
                [64, 128, 64, 144], [64, 128, 70, 118]
            ],
            pins: [
                { id: 'G', a: [34, 44], b: [70, 44], head: 'b' },
                { id: 'S', a: [0, 40], b: [30, 40], head: 'a' },
                { id: 'W', a: [32, 56], b: [74, 70], head: 'a' }
            ],
            fills: [
                { type: 'gift', rect: [38, 12, 62, 42], n: 44 },
                { type: 'snow', rect: [6, 14, 24, 38], n: 22 }
            ],
            fire: { rect: [4, 98, 28, 112] },
            shredder: { rect: [72, 96, 98, 112] },
            sack: SACK,
            solution: 'S, W, dann G'
        },
        {
            name: 'Kohle raus!',
            intro: 'Unter den Geschenken liegt Kohle. Die gehört in den Schredder – nicht in den Sack!',
            need: 0.75,
            walls: [
                [30, 12, 30, 76], [62, 12, 62, 52],             // Kammer, rechts unten ein Tor
                [63, 78, 90, 94], [96, 84, 96, 108],            // Rutsche zum Schredder
                [72, 108, 96, 108]
            ].concat(FUNNEL),
            pins: [
                { id: 'A', a: [24, 66], b: [66, 76], head: 'a' },   // schräger Boden (nach rechts)
                { id: 'C', a: [24, 46], b: [66, 46], head: 'a' },   // Zwischenboden unter den Geschenken
                { id: 'B', a: [62, 50], b: [62, 76], head: 'a' }    // Tor rechts unten
            ],
            fills: [
                { type: 'gift', rect: [32, 14, 60, 44], n: 40 },
                { type: 'coal', rect: [32, 50, 60, 64], n: 20 }
            ],
            fire: null,
            shredder: { rect: [72, 90, 96, 108] },
            sack: SACK,
            solution: 'B, dann A, dann C'
        },
        {
            name: 'Über Kreuz',
            intro: 'Zwei Stangen liegen übereinander – die untere klemmt, bis die obere draußen ist.',
            need: 0.7,
            walls: [
                [38, 8, 38, 46], [62, 8, 62, 46],               // Kammer Mitte (Geschenke oben, Kohle unten)
                [6, 4, 6, 30], [26, 4, 26, 30],                 // Schnee links oben
                [4, 36, 31, 52],                                // Rutsche vom Schnee zur Kreuzung
                [2, 78, 44, 92], [62, 78, 56, 92],               // Trichter in den Kanal
                [44, 92, 44, 126], [56, 92, 56, 126],            // Kanal mit Feuer
                [36, 126, 44, 126], [56, 126, 64, 126],
                [36, 126, 36, 144], [64, 126, 64, 144],
                [96, 60, 96, 98], [62, 98, 96, 98]               // Schredder-Schacht rechts
            ],
            pins: [
                { id: 'F', a: [34, 40], b: [66, 40], head: 'a' },               // Boden unter den Geschenken
                { id: 'P', a: [32, 54], b: [68, 74], head: 'a' },               // fällt nach rechts ab
                { id: 'Q', a: [68, 54], b: [32, 74], head: 'a', over: ['P'] },  // liegt über P
                { id: 'S', a: [2, 32], b: [30, 32], head: 'a' }
            ],
            fills: [
                { type: 'gift', rect: [40, 10, 60, 38], n: 40 },
                { type: 'coal', rect: [42, 44, 58, 58], n: 12 },
                { type: 'snow', rect: [8, 8, 24, 30], n: 20 }
            ],
            fire: { rect: [44, 102, 56, 116] },
            shredder: { rect: [64, 80, 94, 98] },
            sack: SACK,
            solution: 'Q, P, S, dann F'
        },
        {
            name: 'Alle Bereiche',
            intro: 'Kohle unter Geschenken, Schnee und ein Feuer. Was muss zuerst ins Feuer?',
            need: 0.7,
            walls: [
                [4, 10, 4, 42], [24, 10, 24, 42],               // Geschenke links
                [40, 10, 40, 42], [60, 10, 60, 42],             // Schnee Mitte
                [76, 10, 76, 62], [96, 10, 96, 62],             // rechts: Geschenke über Kohle
                [2, 66, 44, 90], [98, 66, 56, 90],              // großer Trichter
                [44, 90, 44, 126], [56, 90, 56, 126],           // Kanal mit Feuer
                [36, 126, 44, 126], [56, 126, 64, 126],
                [36, 126, 36, 144], [64, 126, 64, 144]
            ],
            pins: [
                { id: 'G1', a: [0, 42], b: [26, 42], head: 'a' },
                { id: 'S', a: [38, 42], b: [64, 42], head: 'b' },
                { id: 'G2', a: [74, 36], b: [100, 36], head: 'b' },
                { id: 'K', a: [74, 62], b: [100, 62], head: 'b' }
            ],
            fills: [
                { type: 'gift', rect: [6, 14, 22, 40], n: 22 },
                { type: 'snow', rect: [42, 20, 58, 40], n: 16 },
                { type: 'gift', rect: [78, 12, 94, 34], n: 22 },
                { type: 'coal', rect: [78, 40, 94, 60], n: 16 }
            ],
            fire: { rect: [44, 102, 56, 116] },
            shredder: null,
            sack: SACK,
            solution: 'K, dann S, dann G1 und G2'
        },
        {
            name: 'Das Schnee-Regal',
            intro: 'Die Schnee-Stange liegt quer über dem Kohle-Tor. Der Schnee muss zuerst raus – aber darf er schon ins Feuer?',
            need: 0.7,
            walls: [
                [4, 8, 4, 42], [24, 8, 24, 42],                 // Geschenke links
                [40, 6, 40, 48], [60, 6, 60, 48],               // Schnee Mitte (oben S, darunter Regal H)
                [96, 6, 96, 60], [76, 6, 76, 20],               // rechte Kammer
                [78, 68, 98, 60],                               // schräger Boden zum Tor
                [2, 66, 44, 90], [98, 72, 56, 90],              // Trichter
                [44, 90, 44, 126], [56, 90, 56, 126],           // Kanal mit Feuer
                [36, 126, 44, 126], [56, 126, 64, 126],
                [36, 126, 36, 144], [64, 126, 64, 144]
            ],
            pins: [
                { id: 'G1', a: [0, 44], b: [26, 44], head: 'a' },
                { id: 'S', a: [38, 28], b: [99, 28], head: 'b', over: ['K'] },
                { id: 'H', a: [36, 50], b: [62, 50], head: 'a' },
                { id: 'G2', a: [78, 24], b: [100, 24], head: 'b' },
                { id: 'K', a: [76, 20], b: [76, 70], head: 'b' }
            ],
            fills: [
                { type: 'gift', rect: [6, 12, 22, 42], n: 22 },
                { type: 'snow', rect: [42, 8, 58, 26], n: 14 },
                { type: 'gift', rect: [78, 6, 94, 22], n: 16 },
                { type: 'coal', rect: [79, 32, 94, 58], n: 14 }
            ],
            fire: { rect: [44, 102, 56, 116] },
            shredder: null,
            sack: SACK,
            solution: 'S, K, H, dann G1 und G2'
        }
    ];

    /* ------------------------------------------------------------------ Hilfsfunktionen */
    function closest(px, py, x1, y1, x2, y2) {
        const dx = x2 - x1, dy = y2 - y1;
        const l2 = dx * dx + dy * dy || 1e-9;
        let t = ((px - x1) * dx + (py - y1) * dy) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        return [x1 + dx * t, y1 + dy * t];
    }

    function inRect(x, y, r) { return x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; }

    /* ------------------------------------------------------------------ Simulation */
    function Sim(levelIndex, seed) {
        const L = LEVELS[levelIndex];
        this.level = L;
        this.index = levelIndex;
        this.walls = L.walls.map(function (w) { return w.slice(); });
        this.pins = L.pins.map(function (p) {
            const head = p.head === 'a' ? p.a : p.b;
            const tail = p.head === 'a' ? p.b : p.a;
            const len = Math.hypot(head[0] - tail[0], head[1] - tail[1]);
            return {
                id: p.id, a: p.a.slice(), b: p.b.slice(), head: p.head, over: (p.over || []).slice(),
                dir: [(head[0] - tail[0]) / len, (head[1] - tail[1]) / len],
                len: len, off: 0, state: 'in'
            };
        });
        this.fire = L.fire ? { rect: L.fire.rect.slice(), on: true } : null;
        this.shredder = L.shredder ? { rect: L.shredder.rect.slice() } : null;
        this.sack = L.sack;
        this.p = [];
        let s = seed || 7;
        const rnd = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
        const self = this;
        L.fills.forEach(function (f) {
            const r = f.rect;
            const dx = R * 2.05;
            const dy = R * 1.8;
            let count = 0;
            for (let y = r[3] - R; y > r[1] + R && count < f.n; y -= dy) {
                const row = Math.round((r[3] - y) / dy);
                for (let x = r[0] + R + (row % 2 ? R : 0); x < r[2] - R && count < f.n; x += dx) {
                    self.p.push({ x: x, y: y, px: x, py: y, t: f.type, alive: true, hue: Math.floor(rnd() * 5), rot: rnd() * 6.28 });
                    count++;
                }
            }
        });
        this.total = { gift: 0, coal: 0, snow: 0 };
        this.p.forEach(function (q) { self.total[q.t]++; });
        this.stats = { sack: { gift: 0, coal: 0, snow: 0 }, burned: 0, shredded: 0, lost: 0 };
        this.events = [];
        this.time = 0;
        this.quiet = 0;
        this.still = 0;
        this.pulled = 0;
    }

    Sim.prototype.pinSegment = function (pin) {
        return [pin.a[0] + pin.dir[0] * pin.off, pin.a[1] + pin.dir[1] * pin.off,
            pin.b[0] + pin.dir[0] * pin.off, pin.b[1] + pin.dir[1] * pin.off];
    };

    /** Stangen, die quer über dieser liegen und noch stecken – solange gibt es eine Sperre. */
    Sim.prototype.blockers = function (id) {
        return this.pins.filter(function (q) { return q.state !== 'out' && q.over.indexOf(id) >= 0; })
            .map(function (q) { return q.id; });
    };

    Sim.prototype.pull = function (id) {
        const pin = this.pins.find(function (q) { return q.id === id; });
        if (!pin || pin.state !== 'in') return false;
        if (this.blockers(id).length) {
            this.events.push({ type: 'blocked', id: id, by: this.blockers(id) });
            return false;
        }
        pin.state = 'moving';
        this.pulled++;
        this.quiet = 0;
        return true;
    };

    Sim.prototype.collideSeg = function (q, x1, y1, x2, y2, h) {
        const c = closest(q.x, q.y, x1, y1, x2, y2);
        let dx = q.x - c[0], dy = q.y - c[1];
        let d = Math.hypot(dx, dy);
        const min = R + h;
        if (d >= min) return;
        if (d < 1e-6) { dx = 0; dy = -1; d = 1e-6; }
        const nx = dx / d, ny = dy / d;
        const push = min - d;
        q.x += nx * push;
        q.y += ny * push;
        // Reibung: Tangentialgeschwindigkeit etwas dämpfen
        const vx = q.x - q.px, vy = q.y - q.py;
        const vn = vx * nx + vy * ny;
        const tx = vx - vn * nx, ty = vy - vn * ny;
        q.px += tx * 0.04;
        q.py += ty * 0.04;
    };

    Sim.prototype.step = function (dt) {
        const self = this;
        this.time += dt;
        // Stifte bewegen
        this.pins.forEach(function (pin) {
            if (pin.state !== 'moving') return;
            pin.off += PIN_SPEED * dt;
            if (pin.off > pin.len + 6) { pin.state = 'out'; }
        });
        // Integration
        const ps = this.p;
        let maxV = 0;
        for (let i = 0; i < ps.length; i++) {
            const q = ps[i];
            if (!q.alive) continue;
            let vx = (q.x - q.px) * 0.996;
            let vy = (q.y - q.py) * 0.996 + G * dt * dt;
            const v = Math.hypot(vx, vy);
            const lim = R * 0.8;
            if (v > lim) { vx *= lim / v; vy *= lim / v; }
            q.px = q.x; q.py = q.y;
            q.x += vx; q.y += vy;
            if (v > maxV) maxV = v;
        }
        // Kollisionen (mehrere Durchläufe)
        const cell = R * 2;
        for (let it = 0; it < 4; it++) {
            const grid = new Map();
            for (let i = 0; i < ps.length; i++) {
                const q = ps[i];
                if (!q.alive) continue;
                const key = Math.floor(q.x / cell) + ',' + Math.floor(q.y / cell);
                let arr = grid.get(key);
                if (!arr) { arr = []; grid.set(key, arr); }
                arr.push(i);
            }
            for (let i = 0; i < ps.length; i++) {
                const q = ps[i];
                if (!q.alive) continue;
                const cx = Math.floor(q.x / cell), cy = Math.floor(q.y / cell);
                for (let gx = cx - 1; gx <= cx + 1; gx++) {
                    for (let gy = cy - 1; gy <= cy + 1; gy++) {
                        const arr = grid.get(gx + ',' + gy);
                        if (!arr) continue;
                        for (let k = 0; k < arr.length; k++) {
                            const j = arr[k];
                            if (j <= i) continue;
                            const o = ps[j];
                            let dx = o.x - q.x, dy = o.y - q.y;
                            const d2 = dx * dx + dy * dy;
                            if (d2 >= 4 * R * R) continue;
                            let d = Math.sqrt(d2);
                            if (d < 1e-6) { dx = 0.01; dy = 0; d = 0.01; }
                            const push = (2 * R - d) / 2;
                            const nx = dx / d, ny = dy / d;
                            q.x -= nx * push; q.y -= ny * push;
                            o.x += nx * push; o.y += ny * push;
                        }
                    }
                }
            }
            for (let i = 0; i < ps.length; i++) {
                const q = ps[i];
                if (!q.alive) continue;
                for (let w = 0; w < this.walls.length; w++) {
                    const s = this.walls[w];
                    this.collideSeg(q, s[0], s[1], s[2], s[3], WALL);
                }
                for (let k = 0; k < this.pins.length; k++) {
                    const pin = this.pins[k];
                    if (pin.state === 'out') continue;
                    const s = this.pinSegment(pin);
                    this.collideSeg(q, s[0], s[1], s[2], s[3], PIN);
                }
                if (q.x < R) q.x = R;
                if (q.x > W - R) q.x = W - R;
                if (q.y < R) q.y = R;
            }
        }
        // Zonen
        for (let i = 0; i < ps.length; i++) {
            const q = ps[i];
            if (!q.alive) continue;
            if (q.y > this.sack.y && q.x >= this.sack.x0 && q.x <= this.sack.x1) {
                q.alive = false;
                this.stats.sack[q.t]++;
                this.events.push({ type: 'sack', t: q.t, x: q.x, y: q.y });
                continue;
            }
            if (q.y > H + 4) {
                q.alive = false;
                if (q.t === 'gift') this.stats.lost++;
                continue;
            }
            if (this.fire && this.fire.on && inRect(q.x, q.y, this.fire.rect)) {
                q.alive = false;
                if (q.t === 'snow') {
                    this.fire.on = false;
                    this.events.push({ type: 'extinguish', x: q.x, y: q.y });
                } else {
                    if (q.t === 'gift') this.stats.burned++;
                    this.events.push({ type: 'burn', t: q.t, x: q.x, y: q.y });
                }
                continue;
            }
            if (this.shredder && inRect(q.x, q.y, this.shredder.rect)) {
                q.alive = false;
                if (q.t === 'gift') this.stats.shredded++;
                this.events.push({ type: 'shred', t: q.t, x: q.x, y: q.y });
            }
        }
        // „ruhig“: höchstens 2 Teilchen bewegen sich noch merklich (liegende Teilchen zittern minimal)
        let movingCount = 0;
        for (let i = 0; i < ps.length; i++) {
            const q = ps[i];
            if (q.alive && Math.hypot(q.x - q.px, q.y - q.py) > 0.03) movingCount++;
        }
        const moving = this.pins.some(function (pin) { return pin.state === 'moving'; });
        if (movingCount <= 2 && !moving) this.quiet += dt; else this.quiet = 0;
        if (movingCount === 0 && !moving) this.still += dt; else this.still = 0;
    };

    /** Alles liegt still (oder ist weg) */
    Sim.prototype.settled = function () {
        return this.quiet > 0.8 || !this.p.some(function (q) { return q.alive; });
    };

    /** Wirklich alles liegt (für die Auswertung im Spiel; nach 4 s „fast ruhig“ reicht es auch) */
    Sim.prototype.calm = function () {
        return this.still > 0.5 || this.quiet > 4 || !this.p.some(function (q) { return q.alive; });
    };

    Sim.prototype.result = function () {
        const gifts = this.total.gift;
        const got = this.stats.sack.gift;
        const share = gifts ? got / gifts : 0;
        const coal = this.stats.sack.coal;
        const ok = share >= this.level.need && coal === 0;
        let stars = 0;
        if (ok) stars = share >= 0.95 ? 3 : share >= 0.85 ? 2 : 1;
        return { ok: ok, share: share, got: got, gifts: gifts, coal: coal, stars: stars, burned: this.stats.burned, shredded: this.stats.shredded };
    };

    /** Alle Stifte gezogen (oder keiner mehr sinnvoll) und alles ruhig → Ende */
    Sim.prototype.finished = function () {
        const allOut = this.pins.every(function (pin) { return pin.state !== 'in'; });
        const giftsLeft = this.p.some(function (q) { return q.alive && q.t === 'gift'; });
        return this.settled() && (allOut || !giftsLeft);
    };

    const api = { LEVELS: LEVELS, Sim: Sim, W: W, H: H, R: R, WALL: WALL, PIN: PIN };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.PinsEngine = api;
})(this);
