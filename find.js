/**
 * Türchen 6 – Wo stecken die Elfen?
 * Wimmelbild (assets/wimmelbild-6.webp, 1086 × 1448). Verschieben mit einem Finger/Maus,
 * zoomen mit zwei Fingern, Mausrad, Doppeltipp oder den Knöpfen. Antippen einer gesuchten Elfe = gefunden.
 */
(function () {
    'use strict';

    const IMG_W = 1086;
    const IMG_H = 1448;
    const KEY = 'tuerchen6_gefunden';

    // Trefferkreise in Bildpixeln (x, y, Radius) – im Bild vermessen
    const TARGETS = [
        { id: 'mira', name: 'Mira', hint: 'mit rosa Ohrenschützern', x: 455, y: 345, r: 48 },
        { id: 'lotte', name: 'Lotte', hint: 'auf Schlittschuhen', x: 496, y: 912, r: 46 },
        { id: 'bruno', name: 'Bruno', hint: 'mit der langen Liste', x: 873, y: 1240, r: 62 },
        { id: 'pip', name: 'Pip', hint: 'schläft tief und fest', x: 140, y: 1265, r: 95 },
        { id: 'fridolin', name: 'Fridolin', hint: 'steckt im Briefberg', x: 930, y: 776, r: 40 }
    ];

    const viewer = document.getElementById('viewer');
    const stage = document.getElementById('stage');
    const marks = document.getElementById('marks');

    /* ---------- Fortschritt ---------- */
    let found = [];
    try { found = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { found = []; }
    const save = function () { try { localStorage.setItem(KEY, JSON.stringify(found)); } catch (e) { /* optional */ } };

    /* ---------- Ansicht: Verschieben und Zoomen ---------- */
    let scale = 1;
    let tx = 0;
    let ty = 0;
    let minScale = 0.3;
    let maxScale = 3;
    let coverScale = 1;

    function fit() {
        const vw = viewer.clientWidth;
        const vh = viewer.clientHeight;
        // Herauszoomen bis das ganze Bild sichtbar ist; Start füllt den Rahmen (coverScale);
        // höchstens 2,6-fach (mehr wird unscharf)
        minScale = Math.min(vw / IMG_W, vh / IMG_H);
        coverScale = Math.max(vw / IMG_W, vh / IMG_H);
        maxScale = Math.max(coverScale * 1.5, 2.6);
    }

    function clamp() {
        const vw = viewer.clientWidth;
        const vh = viewer.clientHeight;
        scale = Math.min(maxScale, Math.max(minScale, scale));
        const w = IMG_W * scale;
        const h = IMG_H * scale;
        tx = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, tx));
        ty = h <= vh ? (vh - h) / 2 : Math.min(0, Math.max(vh - h, ty));
    }

    function apply() {
        clamp();
        stage.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
    }

    /** Zoom um einen Punkt im Betrachter (px) */
    function zoomAt(factor, cx, cy) {
        const ns = Math.min(maxScale, Math.max(minScale, scale * factor));
        const k = ns / scale;
        tx = cx - (cx - tx) * k;
        ty = cy - (cy - ty) * k;
        scale = ns;
        apply();
    }

    function animateTo(ns, cx, cy, ms) {
        const s0 = scale, x0 = tx, y0 = ty;
        const target = Math.min(maxScale, Math.max(minScale, ns));
        const k = target / s0;
        const x1 = cx - (cx - x0) * k;
        const y1 = cy - (cy - y0) * k;
        const t0 = performance.now();
        (function step(t) {
            const p = Math.min(1, (t - t0) / ms);
            const e = 1 - Math.pow(1 - p, 3);
            scale = s0 + (target - s0) * e;
            tx = x0 + (x1 - x0) * e;
            ty = y0 + (y1 - y0) * e;
            apply();
            if (p < 1) requestAnimationFrame(step);
        })(t0);
    }

    function toImage(clientX, clientY) {
        const r = viewer.getBoundingClientRect();
        return { x: (clientX - r.left - tx) / scale, y: (clientY - r.top - ty) / scale, vx: clientX - r.left, vy: clientY - r.top };
    }

    /* ---------- Gesten ---------- */
    const pointers = new Map();
    let start = null;     // für Tippen-Erkennung
    let pinch = null;
    let lastTap = 0;

    function hideHint() {
        const h = document.getElementById('viewerHint');
        if (h) h.classList.add('gone');
    }

    viewer.addEventListener('pointerdown', function (e) {
        if (e.target.closest('.zoom-btns')) return;
        viewer.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 1) {
            start = { x: e.clientX, y: e.clientY, tx: tx, ty: ty, t: performance.now(), moved: false };
        } else if (pointers.size === 2) {
            const p = Array.from(pointers.values());
            const r = viewer.getBoundingClientRect();
            pinch = {
                d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y),
                cx: (p[0].x + p[1].x) / 2 - r.left,
                cy: (p[0].y + p[1].y) / 2 - r.top,
                scale: scale, tx: tx, ty: ty
            };
            if (start) start.moved = true;
            hideHint();
        }
    });

    viewer.addEventListener('pointermove', function (e) {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size >= 2 && pinch) {
            const p = Array.from(pointers.values());
            const r = viewer.getBoundingClientRect();
            const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
            const cx = (p[0].x + p[1].x) / 2 - r.left;
            const cy = (p[0].y + p[1].y) / 2 - r.top;
            const ns = Math.min(maxScale, Math.max(minScale, pinch.scale * d / pinch.d));
            const k = ns / pinch.scale;
            scale = ns;
            tx = cx - (pinch.cx - pinch.tx) * k;
            ty = cy - (pinch.cy - pinch.ty) * k;
            apply();
        } else if (start) {
            const dx = e.clientX - start.x;
            const dy = e.clientY - start.y;
            if (Math.abs(dx) + Math.abs(dy) > 8) {
                start.moved = true;
                viewer.classList.add('dragging');
                hideHint();
            }
            tx = start.tx + dx;
            ty = start.ty + dy;
            apply();
        }
    });

    function end(e) {
        if (!pointers.has(e.pointerId)) return;
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinch = null;
        if (pointers.size === 0) {
            viewer.classList.remove('dragging');
            if (start && !start.moved && performance.now() - start.t < 450) {
                const now = performance.now();
                const pos = toImage(e.clientX, e.clientY);
                if (now - lastTap < 300 && !hitTest(pos, true)) {
                    // Doppeltipp: hineinzoomen bzw. zurück
                    animateTo(scale < maxScale * 0.7 ? scale * 2 : coverScale, pos.vx, pos.vy, 320);
                    lastTap = 0;
                } else {
                    lastTap = now;
                    tap(pos);
                }
            }
            start = null;
        } else if (pointers.size === 1) {
            const p = Array.from(pointers.values())[0];
            start = { x: p.x, y: p.y, tx: tx, ty: ty, t: performance.now(), moved: true };
        }
    }

    viewer.addEventListener('pointerup', end);
    viewer.addEventListener('pointercancel', end);

    viewer.addEventListener('wheel', function (e) {
        e.preventDefault();
        const r = viewer.getBoundingClientRect();
        zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
        hideHint();
    }, { passive: false });

    document.getElementById('zoomIn').addEventListener('click', function () {
        animateTo(scale * 1.6, viewer.clientWidth / 2, viewer.clientHeight / 2, 260);
        hideHint();
    });
    document.getElementById('zoomOut').addEventListener('click', function () {
        animateTo(scale / 1.6, viewer.clientWidth / 2, viewer.clientHeight / 2, 260);
    });

    /* ---------- Treffer ---------- */
    function hitTest(pos, dryRun) {
        // großzügig: auf dem Handy trifft der Finger nicht pixelgenau
        const tol = 14 / scale;
        for (let i = 0; i < TARGETS.length; i++) {
            const t = TARGETS[i];
            if (found.indexOf(t.id) >= 0) continue;
            if (Math.hypot(pos.x - t.x, pos.y - t.y) <= t.r * 1.15 + tol) {
                if (!dryRun) return t;
                return true;
            }
        }
        return dryRun ? false : null;
    }

    function tap(pos) {
        audio();
        const t = hitTest(pos, false);
        if (t) {
            foundTarget(t, true);
            return;
        }
        const m = document.createElement('span');
        m.className = 'miss';
        m.style.left = pos.x + 'px';
        m.style.top = pos.y + 'px';
        m.style.transform = 'scale(' + (1 / scale) + ')';
        marks.appendChild(m);
        setTimeout(function () { m.remove(); }, 520);
    }

    function ring(t) {
        const r = document.createElement('div');
        r.className = 'found-ring';
        const size = t.r * 2.2;
        r.style.left = (t.x - size / 2) + 'px';
        r.style.top = (t.y - size / 2) + 'px';
        r.style.width = size + 'px';
        r.style.height = size + 'px';
        r.innerHTML = '<span>' + t.name + '</span>';
        marks.appendChild(r);
    }

    function sparkle(t) {
        const flares = ['flare-star', 'flare-star-warm', 'flare-blue', 'flare-warm', 'flare-snow'];
        for (let i = 0; i < 10; i++) {
            const s = document.createElement('span');
            s.className = 'sparkle6';
            s.style.backgroundImage = 'url(assets/sprites/' + flares[i % flares.length] + '.webp)';
            s.style.left = t.x + 'px';
            s.style.top = t.y + 'px';
            const a = (i / 10) * Math.PI * 2;
            const d = t.r * 1.8;
            s.style.setProperty('--x', Math.cos(a) * d + 'px');
            s.style.setProperty('--y', Math.sin(a) * d + 'px');
            marks.appendChild(s);
            setTimeout(function () { s.remove(); }, 1100);
        }
    }

    function foundTarget(t, fresh) {
        if (found.indexOf(t.id) < 0) found.push(t.id);
        ring(t);
        const li = document.querySelector('.target[data-id="' + t.id + '"]');
        if (li) li.classList.add('found');
        document.getElementById('foundCount').textContent = found.length;
        clearHint();
        if (!fresh) return;
        save();
        sparkle(t);
        if (window.__fx && window.__fx.playChime) window.__fx.playChime();
        if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) { /* optional */ } }
        if (found.length === TARGETS.length) {
            toast('🎉 ' + t.name + ' gefunden – das war die letzte Elfe!');
            setTimeout(function () {
                document.getElementById('winModal').classList.add('open');
                if (window.celebrateWin) window.celebrateWin();
            }, 900);
        } else {
            toast('🎉 ' + t.name + ' gefunden! Noch ' + (TARGETS.length - found.length) + '.');
        }
    }

    /* ---------- Tipp ---------- */
    let hintEl = null;
    function clearHint() {
        if (hintEl) { hintEl.remove(); hintEl = null; }
    }

    function giveHint() {
        const open = TARGETS.filter(function (t) { return found.indexOf(t.id) < 0; });
        if (!open.length) return;
        clearHint();
        const t = open[Math.floor(Math.random() * open.length)];
        // Kreis um die Region – nicht genau auf der Elfe, damit noch gesucht werden muss
        const R = 210;
        const ang = Math.random() * Math.PI * 2;
        const off = R * 0.45;
        const cx = Math.min(IMG_W - R * 0.6, Math.max(R * 0.6, t.x + Math.cos(ang) * off));
        const cy = Math.min(IMG_H - R * 0.6, Math.max(R * 0.6, t.y + Math.sin(ang) * off));
        hintEl = document.createElement('div');
        hintEl.className = 'hint-glow';
        hintEl.style.left = (cx - R) + 'px';
        hintEl.style.top = (cy - R) + 'px';
        hintEl.style.width = R * 2 + 'px';
        hintEl.style.height = R * 2 + 'px';
        marks.appendChild(hintEl);
        // Region sichtbar machen
        const vw = viewer.clientWidth;
        const vh = viewer.clientHeight;
        const ns = Math.max(scale, Math.min(maxScale, Math.min(vw, vh) / (R * 2.4)));
        scale = ns;
        tx = vw / 2 - cx * scale;
        ty = vh / 2 - cy * scale;
        apply();
        toast('💡 ' + t.name + ' (' + t.hint + ') versteckt sich in diesem Kreis.');
        setTimeout(clearHint, 9000);
    }

    /* ---------- Hilfsfunktionen ---------- */
    function audio() {
        return window.__fx && window.__fx.getAudio ? window.__fx.getAudio() : null;
    }

    let toastTimer = null;
    function toast(text) {
        const el = document.getElementById('findToast');
        el.textContent = text;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
    }

    function buildList() {
        const ul = document.getElementById('findList');
        ul.innerHTML = '';
        TARGETS.forEach(function (t) {
            const li = document.createElement('li');
            li.className = 'target';
            li.dataset.id = t.id;
            li.innerHTML = '<img src="assets/sprites/elf6-' + t.id + '.webp" alt="" />' + t.name + '<small>' + t.hint + '</small>';
            ul.appendChild(li);
        });
    }

    function createSnow() {
        const box = document.getElementById('snowContainer');
        if (!box) return;
        for (let i = 0; i < 14; i++) {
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
        save();
        marks.innerHTML = '';
        document.querySelectorAll('.target').forEach(function (li) { li.classList.remove('found'); });
        document.getElementById('foundCount').textContent = '0';
        scale = coverScale;
        apply();
    }

    window.addEventListener('DOMContentLoaded', function () {
        createSnow();
        buildList();
        fit();
        scale = coverScale;
        apply();
        TARGETS.forEach(function (t) { if (found.indexOf(t.id) >= 0) foundTarget(t, false); });
        document.getElementById('foundCount').textContent = found.length;

        document.getElementById('hintBtn').addEventListener('click', giveHint);
        document.getElementById('resetBtn').addEventListener('click', function () {
            if (!found.length || window.confirm('Alle gefundenen Elfen zurücksetzen und neu suchen?')) reset();
        });
        document.getElementById('winCloseBtn').addEventListener('click', function () {
            document.getElementById('winModal').classList.remove('open');
        });
        document.getElementById('winHomeBtn').addEventListener('click', function () { location.href = './' + location.search; });

        let rt = null;
        window.addEventListener('resize', function () {
            clearTimeout(rt);
            rt = setTimeout(function () {
                const was = scale <= coverScale * 1.01;
                fit();
                if (was) scale = coverScale;
                apply();
            }, 120);
        });
        // Wenn die Tür aufgeht, Größe neu bestimmen (Layout ist dann sichtbar)
        document.addEventListener('door-opened', function () { fit(); scale = coverScale; apply(); });
    });

    // für Tests
    window.__find = { TARGETS: TARGETS, tapImage: function (x, y) { tap({ x: x, y: y }); }, get found() { return found.slice(); }, reset: reset, hint: giveHint };
})();
