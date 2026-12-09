/**
 * Türchen 11 – Elfen-Lieferdienst: 3D-Läufer mit Three.js.
 *
 * Der Elfentrupp läuft eine verschneite Straße mit drei Spuren entlang (eigentlich bewegt sich die Welt
 * auf die Kamera zu) und wirft ständig Geschenke geradeaus:
 *  - links:  lange Reihen von +1-Feldern – durchlaufen sammelt Elfen ein
 *  - Mitte:  Sondergeschenk-Blöcke mit einer Zahl – freischießen schaltet ein wertvolleres Geschenk frei
 *  - rechts: eine Menge Kinder, Eltern und Großeltern – wer unbeschenkt vorbeikommt, kostet Elfen
 * Nach 60 Sekunden kommt rechts der Grinch.
 */
import * as THREE from './assets/vendor/three.module.min.js';

/* ------------------------------------------------------------------ Einstellungen */
const SURVIVE = 60;            // Sekunden bis zum Grinch
const RUN = 12;                // Laufgeschwindigkeit (Welt kommt mit dieser Geschwindigkeit entgegen)
const ROAD = 5;                // halbe Straßenbreite
const SPAWN_Z = -105;          // hier tauchen Familien, Blöcke und +1-Reihen auf
const LANE = 1.75;             // Grenze zwischen den Spuren (|x| < LANE = Mitte)
const START_ELVES = 12;
const MAX_ELVES = 150;
const MAX_ENEMIES = 320;
const MAX_SHOTS = 320;
const BEST_KEY = 'tuerchen11_rekord';
const PANEL_GAP = 1.5;          // Abstand der +1-Felder im Dauerstrom links
const MINI_AT = 20;            // Sekunde, in der der Mini-Grinch kommt
const MINI_HP = 260;

const GIFTS = [
    { name: 'Spielzeugauto', icon: '🚗', dmg: 1, color: 0xef4444 },
    { name: 'Teddybär', icon: '🧸', dmg: 2, color: 0xc2793a },
    { name: 'Baustein-Set', icon: '🧱', dmg: 3, color: 0xfacc15 },
    { name: 'Fahrrad', icon: '🚲', dmg: 4, color: 0x22c55e },
    { name: 'Drohne', icon: '🚁', dmg: 6, color: 0x38bdf8 },
    { name: 'Tablet', icon: '📱', dmg: 8, color: 0xa855f7 },
    { name: 'PS5 mit GTA VI', icon: '🎮', dmg: 12, color: 0x3b82f6 }
];
// Zahl auf dem Sondergeschenk-Block (Treffer-Punkte) für Geschenk 2 … 7
const BLOCK_HP = [24, 50, 90, 140, 210, 300];

const FAMILY = {
    kind: { hp: 1, scale: 1.45, speed: 1.6, hat: 0xdc2626 },
    eltern: { hp: 3, scale: 1.9, speed: 1.3, hat: 0x1e3a8a },
    oma: { hp: 5, scale: 1.8, speed: 0.9, hat: 0xd1d5db }
};
const COATS = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x9333ea, 0xdb2777, 0x0d9488];

/* ------------------------------------------------------------------ Grundgerüst */
const stage = document.getElementById('stage');
let renderer;
try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (e) {
    stage.innerHTML = '<canvas></canvas><p class="runner-nogl">Dein Gerät kann leider kein 3D (WebGL) anzeigen.</p>';
    throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = new THREE.Color(0x0b1733);
scene.background = SKY;
scene.fog = new THREE.Fog(0x14264a, 28, 108);

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
camera.position.set(0, 9.6, 9.6);
camera.lookAt(0, 0, -14);

scene.add(new THREE.HemisphereLight(0x9db8ff, 0x1a2238, 1.25));
const moon = new THREE.DirectionalLight(0xdbe7ff, 0.9);
moon.position.set(-6, 14, 6);
scene.add(moon);
const warm = new THREE.PointLight(0xffb15c, 1.2, 26, 1.6);
warm.position.set(0, 4, 2);
scene.add(warm);

function resize() {
    const w = stage.clientWidth || window.innerWidth;
    const h = stage.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // schmale Handys: etwas weiter weg, damit die ganze Straßenbreite sichtbar ist
    camera.fov = w / h < 0.6 ? 60 : 52;
    camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

/* ------------------------------------------------------------------ Texturen (Canvas) */
function canvasTex(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

// Straße: verschneiter Asphalt mit gelber Mittellinie und Reifenspuren
const roadTex = canvasTex(256, 512, function (g, w, h) {
    g.fillStyle = '#7d8aa3';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(40,50,70,0.12)';
        g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    g.fillStyle = 'rgba(255,255,255,0.25)';
    [40, 52, 204, 216].forEach(function (x) { g.fillRect(x, 0, 5, h); });
    g.fillStyle = '#f8fafc';
    // Spurgrenzen bei x = ±LANE (Straße 10,6 breit → 0,335 / 0,665 der Texturbreite)
    for (let y = 0; y < h; y += 96) { g.fillRect(84, y + 10, 5, 56); g.fillRect(167, y + 10, 5, 56); }
});
roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
roadTex.repeat.set(1, 10);

// Zuckerstangen-Bordstein
const caneTex = canvasTex(64, 64, function (g, w, h) {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#dc2626';
    for (let i = -2; i < 4; i++) {
        g.beginPath();
        g.moveTo(i * 32, h); g.lineTo(i * 32 + 16, h); g.lineTo(i * 32 + 48, 0); g.lineTo(i * 32 + 32, 0);
        g.fill();
    }
});
caneTex.wrapS = caneTex.wrapT = THREE.RepeatWrapping;
caneTex.repeat.set(1, 60);

// Hausfassade mit warm leuchtenden Fenstern
function houseTex(seed) {
    return canvasTex(128, 128, function (g, w, h) {
        g.fillStyle = ['#5b2a1e', '#2f3e5c', '#3b4d3a', '#6b3a2a', '#433457'][seed % 5];
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(0,0,0,0.18)';
        for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 1);
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
                const lit = ((seed * 7 + r * 3 + c) % 5) !== 0;
                g.fillStyle = lit ? '#ffd27a' : '#1e2433';
                g.fillRect(14 + c * 38, 12 + r * 40, 24, 26);
                if (lit) {
                    g.fillStyle = 'rgba(255,170,60,0.8)';
                    g.fillRect(14 + c * 38, 30 + r * 40, 24, 8);
                }
                g.fillStyle = '#e2e8f0';
                g.fillRect(12 + c * 38, 38 + r * 40, 28, 3);
            }
        }
    });
}

// weicher Leuchtpunkt (Schnee, Funken, Laternen)
const dotTex = canvasTex(64, 64, function (g, w) {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
});
const heartTex = canvasTex(64, 64, function (g) {
    g.font = '52px system-ui, "Apple Color Emoji", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('❤️', 32, 36);
});

/* ------------------------------------------------------------------ Umgebung */
const world = new THREE.Group();      // alles, was entgegenkommt
scene.add(world);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 260), new THREE.MeshLambertMaterial({ color: 0xe8eef8 }));
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.02, -90);
scene.add(ground);

const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD * 2 + 0.6, 260), new THREE.MeshLambertMaterial({ map: roadTex }));
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0, -90);
scene.add(road);

[-1, 1].forEach(function (side) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 260), new THREE.MeshLambertMaterial({ map: caneTex }));
    curb.position.set(side * (ROAD + 0.55), 0.17, -90);
    scene.add(curb);
    // Schneewall hinter dem Bordstein
    const bank = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 260), new THREE.MeshLambertMaterial({ color: 0xf8fbff }));
    bank.position.set(side * (ROAD + 2), 0.3, -90);
    scene.add(bank);
});

// Häuser, Bäume, Laternen und Lichterbögen laufen mit der Welt mit und werden hinten wiederverwendet
const props = [];
const houseTexs = [0, 1, 2, 3, 4].map(houseTex);
const roofMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
const treeMat = new THREE.MeshLambertMaterial({ color: 0x166534 });
const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5b3a22 });
const lampMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
const bulbColors = [0xff4d4d, 0x4dff88, 0xffd34d, 0x4db8ff, 0xff7af0];

function makeHouse(i, side) {
    const g = new THREE.Group();
    const w = 5 + (i % 3), h = 4.5 + (i * 1.7 % 3), d = 5;
    const facade = new THREE.MeshLambertMaterial({ map: houseTexs[i % 5], emissive: 0xffffff, emissiveMap: houseTexs[i % 5], emissiveIntensity: 0.35 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), [facade, facade, roofMat, roofMat, facade, facade]);
    body.position.y = h / 2;
    g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.6, 4), roofMat);
    roof.position.y = h + 1.3;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
    g.position.set(side * (ROAD + 7 + (i % 2) * 1.5), 0, 0);
    return g;
}

function makeTree() {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.6, 6), trunkMat);
    trunk.position.y = 0.3;
    g.add(trunk);
    [[1.1, 1.4, 0.9], [0.85, 1.2, 1.7], [0.55, 1.0, 2.4]].forEach(function (c) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(c[0], c[1], 8), treeMat);
        cone.position.y = c[2];
        g.add(cone);
    });
    // ein paar Kugeln
    for (let k = 0; k < 6; k++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color: bulbColors[k % 5] }));
        const a = k * 1.9, y = 0.8 + (k % 3) * 0.7;
        const r = 1.0 - (y - 0.6) * 0.32;
        b.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        g.add(b);
    }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    star.position.y = 3.0;
    g.add(star);
    return g;
}

function makeLamp() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.6, 6), lampMat);
    pole.position.y = 1.8;
    g.add(pole);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xffc06a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(2.2, 2.2, 1);
    glow.position.y = 3.7;
    g.add(glow);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }));
    head.position.y = 3.65;
    g.add(head);
    return g;
}

// Lichterkette als Bogen über die Straße
function makeArch() {
    const g = new THREE.Group();
    const n = 22;
    const geo = new THREE.SphereGeometry(0.11, 6, 6);
    for (let k = 0; k <= n; k++) {
        const x = -ROAD - 0.8 + (ROAD * 2 + 1.6) * k / n;
        const y = 5.6 - Math.pow(x / (ROAD + 0.8), 2) * -0.0 - (1 - Math.pow(x / (ROAD + 0.8), 2)) * 0.9;
        const b = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: bulbColors[k % 5] }));
        b.position.set(x, y, 0);
        g.add(b);
    }
    return g;
}

let propIndex = 0;
for (let z = 10; z > -130; z -= 9) {
    [-1, 1].forEach(function (side) {
        const house = makeHouse(propIndex++, side);
        house.position.z = z + side * 2;
        world.add(house);
        props.push(house);
    });
}
for (let z = 6; z > -130; z -= 18) {
    [-1, 1].forEach(function (side) {
        const tree = makeTree();
        tree.position.set(side * (ROAD + 2.2), 0.5, z + (side > 0 ? 9 : 0));
        world.add(tree); props.push(tree);
        const lamp = makeLamp();
        lamp.position.set(side * (ROAD + 1.1), 0, z - 4.5 + (side > 0 ? 9 : 0));
        world.add(lamp); props.push(lamp);
    });
    const arch = makeArch();
    arch.userData.wrapAt = -2;   // Lichterbögen verschwinden, bevor sie dicht an der Kamera vorbeiziehen
    arch.position.z = z - 9;
    world.add(arch); props.push(arch);
}
const PROP_SPAN = 144;

// Schneefall
const SNOW_N = 700;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(SNOW_N * 3);
for (let i = 0; i < SNOW_N; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 40;
    snowPos[i * 3 + 1] = Math.random() * 16;
    snowPos[i * 3 + 2] = -Math.random() * 90 + 10;
}
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: dotTex, size: 0.22, transparent: true, depthWrite: false, opacity: 0.9 }));
scene.add(snow);

/* ------------------------------------------------------------------ Partikel (Funken, Herzen, Puffs) */
function makeBurst(max, tex, size, additive) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3);
    const col = new Float32Array(max * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
        map: tex, size: size, vertexColors: true, transparent: true, depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    const list = [];
    return {
        add: function (x, y, z, color, n, spread, up) {
            const c = new THREE.Color(color);
            for (let i = 0; i < n; i++) {
                if (list.length >= max) list.shift();
                list.push({
                    x: x, y: y, z: z, c: c,
                    vx: (Math.random() - 0.5) * spread, vy: up * (0.5 + Math.random()), vz: (Math.random() - 0.5) * spread,
                    life: 0.7 + Math.random() * 0.5, age: 0
                });
            }
        },
        update: function (dt, grav) {
            for (let i = list.length - 1; i >= 0; i--) {
                const p = list[i];
                p.age += dt;
                if (p.age > p.life) { list.splice(i, 1); continue; }
                p.vy -= grav * dt;
                p.x += p.vx * dt; p.y += p.vy * dt; p.z += (p.vz + RUN * 0.5) * dt;
            }
            for (let i = 0; i < max; i++) {
                const p = list[i];
                if (p) {
                    const f = 1 - p.age / p.life;
                    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
                    col[i * 3] = p.c.r * f; col[i * 3 + 1] = p.c.g * f; col[i * 3 + 2] = p.c.b * f;
                } else {
                    pos[i * 3 + 1] = -50;
                }
            }
            geo.attributes.position.needsUpdate = true;
            geo.attributes.color.needsUpdate = true;
        },
        clear: function () { list.length = 0; }
    };
}
const sparks = makeBurst(400, dotTex, 0.35, true);
const hearts = makeBurst(80, heartTex, 0.9, false);
const puffs = makeBurst(160, dotTex, 0.8, false);

/* ------------------------------------------------------------------ Elfen (instanziert) */
function inst(geo, color, max) {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: color }), max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
    return m;
}
const elfBody = inst(new THREE.CylinderGeometry(0.15, 0.24, 0.48, 8), 0x16a34a, MAX_ELVES);
const elfBelt = inst(new THREE.CylinderGeometry(0.205, 0.215, 0.07, 8), 0x1f2937, MAX_ELVES);
const elfHead = inst(new THREE.SphereGeometry(0.15, 10, 8), 0xf5c9a6, MAX_ELVES);
const elfHat = inst(new THREE.ConeGeometry(0.15, 0.36, 8), 0xdc2626, MAX_ELVES);
const elfPom = inst(new THREE.SphereGeometry(0.06, 6, 6), 0xffffff, MAX_ELVES);
const elfSack = inst(new THREE.BoxGeometry(0.2, 0.2, 0.2), 0xf59e0b, MAX_ELVES);
const elfParts = [elfBody, elfBelt, elfHead, elfHat, elfPom, elfSack];

/* ------------------------------------------------------------------ Familien (instanziert) */
const famBody = inst(new THREE.CylinderGeometry(0.22, 0.3, 0.72, 10), 0xffffff, MAX_ENEMIES);
const famHead = inst(new THREE.SphereGeometry(0.19, 10, 8), 0xf1c7a1, MAX_ENEMIES);
const famHat = inst(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff, MAX_ENEMIES);
const famScarf = inst(new THREE.TorusGeometry(0.17, 0.05, 6, 12), 0xffffff, MAX_ENEMIES);
const famParts = [famBody, famHead, famHat, famScarf];
famBody.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_ENEMIES * 3), 3);
famHat.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_ENEMIES * 3), 3);
famScarf.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_ENEMIES * 3), 3);

/* ------------------------------------------------------------------ Geschenke (Geschosse) */
const shotBox = inst(new THREE.BoxGeometry(0.3, 0.3, 0.3), 0xffffff, MAX_SHOTS);
shotBox.material.emissive = new THREE.Color(0x222222);
const shotRibbon = inst(new THREE.BoxGeometry(0.32, 0.07, 0.32), 0xfef08a, MAX_SHOTS);
shotBox.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SHOTS * 3), 3);

/* ------------------------------------------------------------------ Grinch */
function makeGrinch() {
    const g = new THREE.Group();
    const fur = new THREE.MeshLambertMaterial({ color: 0x65a30d });
    const red = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), fur);
    body.scale.set(1, 1.25, 0.85);
    body.position.y = 1.4;
    g.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 10), new THREE.MeshLambertMaterial({ color: 0x84cc16 }));
    belly.position.set(0, 1.3, 0.35);
    belly.scale.set(1, 1.2, 0.6);
    g.add(belly);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), fur);
    head.position.y = 3.0;
    head.scale.set(1.1, 0.95, 1);
    g.add(head);
    [-1, 1].forEach(function (s) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
        eye.position.set(s * 0.24, 3.1, 0.52);
        g.add(eye);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0x7f1d1d }));
        pupil.position.set(s * 0.24, 3.1, 0.64);
        g.add(pupil);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.4, 8), fur);
        arm.position.set(s * 1.05, 1.8, 0.1);
        arm.rotation.z = s * 0.9;
        g.add(arm);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.8, 8), fur);
        leg.position.set(s * 0.45, 0.4, 0);
        g.add(leg);
    });
    // breites, fieses Grinsen
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 16, Math.PI), new THREE.MeshBasicMaterial({ color: 0x1f2937 }));
    grin.position.set(0, 2.82, 0.56);
    grin.rotation.z = Math.PI;
    g.add(grin);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.3, 12), red);
    hat.position.set(0.1, 3.85, 0);
    hat.rotation.z = -0.35;
    g.add(hat);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 16), white);
    brim.position.set(0, 3.32, 0);
    brim.rotation.x = Math.PI / 2;
    g.add(brim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), white);
    pom.position.set(0.42, 4.45, 0);
    g.add(pom);
    // Herz, das am Ende wächst
    const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
    heart.position.set(0, 1.9, 0.9);
    heart.scale.set(0.01, 0.01, 1);
    g.add(heart);
    g.userData.heart = heart;
    g.visible = false;
    g.scale.setScalar(1.35);
    scene.add(g);
    return g;
}
const grinchMesh = makeGrinch();
grinchMesh.scale.setScalar(1.45);
const miniMesh = makeGrinch();          // Platzhalter für den Mini-Grinch
miniMesh.scale.setScalar(0.85);
miniMesh.visible = false;

/* ------------------------------------------------------------------ Figuren aus Sprite-Sheets (tools/cut_runner.py)
   Flache Bilder, die immer zur Kamera zeigen. Bis sie geladen sind (oder falls sie fehlen), bleiben die
   einfachen 3D-Platzhalter sichtbar. */
const texLoader = new THREE.TextureLoader();
function stripFrames(name, n, onReady) {
    const frames = [];
    const base = texLoader.load('assets/sprites/runner/' + name + '.webp', function () {
        frames.forEach(function (t) { t.needsUpdate = true; });
        onReady();
    }, undefined, function () { /* fehlt: Platzhalter bleiben */ });
    base.colorSpace = THREE.SRGBColorSpace;
    base.needsUpdate = false;
    for (let i = 0; i < n; i++) {
        const t = base.clone();
        t.needsUpdate = false;
        t.repeat.set(1 / n, 1);
        t.offset.set(i / n, 0);
        frames.push(t);
    }
    return frames;
}

// Elfen: Junge und Mädchen, je 4 Laufbilder – pro Bild ein instanziertes Rechteck
// Alle Zellen haben das Format 2:3, die Füße stehen 4 % über dem unteren Rand
function figurePlane(h) {
    const g = new THREE.PlaneGeometry(h / 1.5, h);
    g.translate(0, h / 2 - h * 0.04, 0);
    return g;
}
const elfPlane = figurePlane(1.15);
const elfSprites = { ready: 0, meshes: [] };
['elf-boy', 'elf-girl'].forEach(function (name, type) {
    const frames = stripFrames(name, 4, function () {
        elfSprites.ready++;
        if (elfSprites.ready === 2) elfSprites.meshes.forEach(function (m) { m.visible = true; });
    });
    frames.forEach(function (tex, f) {
        const m = new THREE.InstancedMesh(elfPlane, new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45 }), MAX_ELVES);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false;
        m.count = 0;
        m.visible = false;                      // erst nach dem Laden zeichnen
        scene.add(m);
        elfSprites.meshes[type * 4 + f] = m;
    });
});

// Grinch: 4 Laufbilder + 4 Posen (brüllen, erschrocken, Herz, winken)
const grPlane = figurePlane(7.6);
const grinchSprite = { ready: 0 };
grinchSprite.walk = stripFrames('grinch-walk', 4, function () { grinchSprite.ready++; });
grinchSprite.poses = stripFrames('grinch-poses', 4, function () { grinchSprite.ready++; });
grinchSprite.mesh = new THREE.Mesh(grPlane, new THREE.MeshBasicMaterial({ map: grinchSprite.walk[0], alphaTest: 0.4 }));
grinchSprite.mesh.visible = false;
scene.add(grinchSprite.mesh);
// Mini-Grinch: dieselben Bilder, kleiner
const miniSprite = new THREE.Mesh(figurePlane(4.3), new THREE.MeshBasicMaterial({ map: grinchSprite.walk[0], alphaTest: 0.4 }));
miniSprite.visible = false;
scene.add(miniSprite);

// Familien: pro Figur 4 Laufbilder. Großeltern nutzen Mutter/Vater, bis ihr Sheet da ist.
const FAM_SPRITES = { girl: 1.75, boy: 1.85, mother: 2.5, father: 2.6, grandma: 2.35, grandpa: 2.5 };
const FAM_VARIANTS = { kind: ['girl', 'boy'], eltern: ['mother', 'father'], oma: ['grandma', 'grandpa'] };
const famSprites = {};
Object.keys(FAM_SPRITES).forEach(function (name) {
    const entry = { ready: false, meshes: [] };
    const geo = figurePlane(FAM_SPRITES[name]);
    const frames = stripFrames(name, 4, function () {
        entry.ready = true;
        entry.meshes.forEach(function (m) { m.visible = true; });
    });
    frames.forEach(function (tex) {
        const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45 }), MAX_ENEMIES);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false;
        m.count = 0;
        m.visible = false;
        scene.add(m);
        entry.meshes.push(m);
    });
    famSprites[name] = entry;
});
// Freude-Posen (beschenkt): happy-a = Mädchen, Junge, Mutter, Vater · happy-b = Oma, Opa
const HAPPY_POSE = { girl: ['happy-a', 0], boy: ['happy-a', 1], mother: ['happy-a', 2], father: ['happy-a', 3], grandma: ['happy-b', 0], grandpa: ['happy-b', 1] };
const happySprites = {};
['happy-a', 'happy-b'].forEach(function (sheet) {
    const frames = stripFrames(sheet, 4, function () {
        Object.keys(HAPPY_POSE).forEach(function (name) {
            if (HAPPY_POSE[name][0] === sheet) { happySprites[name].ready = true; happySprites[name].mesh.visible = true; }
        });
    });
    Object.keys(HAPPY_POSE).forEach(function (name) {
        if (HAPPY_POSE[name][0] !== sheet) return;
        const m = new THREE.InstancedMesh(figurePlane(FAM_SPRITES[name] * 1.08), new THREE.MeshBasicMaterial({ map: frames[HAPPY_POSE[name][1]], alphaTest: 0.45 }), MAX_ENEMIES);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false;
        m.count = 0;
        m.visible = false;
        scene.add(m);
        happySprites[name] = { ready: false, mesh: m, count: 0 };
    });
});

function famNameFor(en) {
    let name = FAM_VARIANTS[en.type][en.variant];
    if (!famSprites[name].ready && en.type === 'oma') name = FAM_VARIANTS.eltern[en.variant];
    return name;
}
function famSpriteFor(en) {
    const name = famNameFor(en);
    return famSprites[name].ready ? famSprites[name] : null;
}

/* ------------------------------------------------------------------ Linke Spur: +1-Felder */
const MAX_PANELS = 160;
const plusTex = canvasTex(256, 128, function (g, w, h) {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, 'rgba(96,165,250,0.95)');
    grd.addColorStop(1, 'rgba(37,99,235,0.95)');
    g.fillStyle = grd;
    g.beginPath();
    g.roundRect(4, 4, w - 8, h - 8, 18);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = '#dbeafe';
    g.stroke();
    g.fillStyle = '#fff';
    g.font = '900 84px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.45)';
    g.shadowBlur = 6;
    g.fillText('+1', w / 2, h / 2 + 4);
});
const panelMat = new THREE.MeshLambertMaterial({ map: plusTex, emissive: 0x1d4ed8, emissiveIntensity: 0.45, transparent: true, opacity: 0.92 });
const panelSideMat = new THREE.MeshLambertMaterial({ color: 0x2563eb, emissive: 0x1e3a8a, emissiveIntensity: 0.4 });
// Box: nur Vorder- und Rückseite tragen die Schrift
const panelMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.9, 1.5, 0.16),
    [panelSideMat, panelSideMat, panelSideMat, panelSideMat, panelMat, panelMat], MAX_PANELS);
panelMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
panelMesh.frustumCulled = false;
panelMesh.count = 0;
scene.add(panelMesh);
const PANEL_X = -(LANE + ROAD) / 2;

/* ------------------------------------------------------------------ Mitte: Sondergeschenk-Blöcke */
const goldTex = canvasTex(128, 128, function (g, w, h) {
    g.fillStyle = '#f2b52e';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 9; i++) {
        const x = (i * 47) % w, y = (i * 29) % h;
        g.beginPath();
        for (let k = 0; k < 10; k++) {
            const r = k % 2 ? 4 : 9, a = k / 10 * Math.PI * 2 - Math.PI / 2;
            g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        g.fill();
    }
});
goldTex.wrapS = goldTex.wrapT = THREE.RepeatWrapping;
const goldMat = new THREE.MeshLambertMaterial({ map: goldTex, emissive: 0x7c4a03, emissiveIntensity: 0.35 });
const ribbonMat = new THREE.MeshLambertMaterial({ color: 0xdc2626, emissive: 0x450a0a, emissiveIntensity: 0.4 });

function iconTex(icon) {
    return canvasTex(256, 256, function (g, w) {
        const grd = g.createRadialGradient(w / 2, w / 2, 10, w / 2, w / 2, w / 2);
        grd.addColorStop(0, 'rgba(255,236,150,0.95)');
        grd.addColorStop(0.55, 'rgba(255,200,60,0.35)');
        grd.addColorStop(1, 'rgba(255,200,60,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, w);
        g.font = '150px system-ui, "Apple Color Emoji", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(icon, w / 2, w / 2 + 10);
    });
}
const giftIconTex = GIFTS.map(function (gf) { return iconTex(gf.icon); });
const bonusIconTex = iconTex('🧝');

function numberLabel() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return {
        tex: tex,
        draw: function (n) {
            const g = c.getContext('2d');
            g.clearRect(0, 0, 256, 128);
            g.font = '900 96px system-ui, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.lineWidth = 14;
            g.strokeStyle = '#3b2405';
            g.strokeText(String(n), 128, 68);
            g.fillStyle = '#fff';
            g.fillText(String(n), 128, 68);
            tex.needsUpdate = true;
        }
    };
}

function makeBlock(offer, hp) {
    const g = new THREE.Group();
    const W = LANE * 2 - 0.5, D = 2.2, H = 1.1;
    for (let k = 0; k < 3; k++) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(W, H - 0.06, D), goldMat);
        box.position.y = H / 2 + k * H;
        g.add(box);
    }
    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, H * 3 + 0.02, D + 0.04), ribbonMat);
    rib1.position.y = H * 1.5;
    g.add(rib1);
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.3, D + 0.04), ribbonMat);
    rib2.position.y = H * 2.5;
    g.add(rib2);
    const label = numberLabel();
    label.draw(hp);
    const num = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: label.tex, transparent: true, depthWrite: false }));
    num.position.set(0, H * 0.9, D / 2 + 0.03);
    g.add(num);
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: offer >= 0 ? giftIconTex[offer] : bonusIconTex, transparent: true, depthWrite: false }));
    icon.scale.set(2.6, 2.6, 1);
    icon.position.y = H * 3 + 1.2;
    g.add(icon);
    g.position.set(0, 0, SPAWN_Z);
    world.add(g);
    return { group: g, label: label, icon: icon, hp: hp, max: hp, offer: offer, z: SPAWN_Z, D: D, shown: hp, dead: 0 };
}

/* ------------------------------------------------------------------ Spielzustand */
let state = 'idle';            // idle | run | boss | won | lost
let time = 0;                  // Spielzeit (s)
let elves = START_ELVES;
let tier = 0;
let px = 0, targetX = 0;       // Truppmitte
let happy = 0;
let shotsAcc = 0, spawnAcc = 0, nextBlock = 5.5, blockCount = 0;
let enemies = [], shots = [], panels = [], blocks = [], elfSlots = [];
let grinch = null;
let mini = null, miniDone = false, panelDist = 0;
let shake = 0;
let roadScroll = 0;

function crowdRadius(n) { return 0.36 * Math.sqrt(Math.max(1, n)) + 0.2; }

function reset() {
    time = 0; elves = START_ELVES; tier = 0; px = 0; targetX = 0; happy = 0;
    shotsAcc = 0; spawnAcc = 0; nextBlock = 5.5; blockCount = 0;
    enemies = []; shots = []; panels = [];
    blocks.forEach(function (b) { world.remove(b.group); });
    blocks = [];
    grinch = null; grinchMesh.visible = false; grinchSprite.mesh.visible = false;
    mini = null; miniDone = false; miniMesh.visible = false; miniSprite.visible = false;
    // +1-Strom von Anfang an bis kurz vor den Trupp
    panelDist = 0;
    for (let z = -6; z > SPAWN_Z; z -= PANEL_GAP) panels.push({ z: z, pop: 0 });
    grinchMesh.userData.heart.scale.set(0.01, 0.01, 1);
    sparks.clear(); hearts.clear(); puffs.clear();
    elfSlots = [];
    updateGiftBadge(false);
    document.querySelector('.hud-bar').classList.remove('boss');
}

/* ------------------------------------------------------------------ Steuerung (Wischen) */
let drag = null;
function clampX(x) {
    const lim = Math.max(0, ROAD - crowdRadius(elves) * 0.6);
    return Math.max(-lim, Math.min(lim, x));
}
stage.addEventListener('pointerdown', function (e) {
    drag = { x: e.clientX, start: targetX };
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* optional */ }
});
stage.addEventListener('pointermove', function (e) {
    if (!drag) return;
    const w = stage.clientWidth || 400;
    targetX = clampX(drag.start + (e.clientX - drag.x) / (w * 0.6) * (ROAD * 2));
});
['pointerup', 'pointercancel'].forEach(function (ev) { stage.addEventListener(ev, function () { drag = null; }); });
window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') targetX = clampX(targetX - 1.5);
    if (e.key === 'ArrowRight') targetX = clampX(targetX + 1.5);
});

/* ------------------------------------------------------------------ Klang */
const lastSound = {};
function sound(kind) {
    const fx = window.__fx;
    const ac = fx && fx.getAudio ? fx.getAudio() : null;
    if (!ac) return;
    const now = ac.currentTime;
    const gap = { throw: 0.09, happy: 0.05, lose: 0.12, plus: 0.05 }[kind] || 0.05;
    if (lastSound[kind] && now - lastSound[kind] < gap) return;
    lastSound[kind] = now;
    const o = ac.createOscillator(), g = ac.createGain();
    let f1 = 600, f2 = 900, dur = 0.08, vol = 0.03, type = 'sine';
    if (kind === 'throw') { f1 = 900 + Math.random() * 200; f2 = 1300; dur = 0.04; vol = 0.01; type = 'triangle'; }
    if (kind === 'happy') { f1 = 1046 + Math.random() * 300; f2 = 1568; dur = 0.12; vol = 0.03; }
    if (kind === 'plus') { f1 = 660 + Math.random() * 80; f2 = 990; dur = 0.07; vol = 0.03; type = 'triangle'; }
    if (kind === 'lose') { f1 = 300; f2 = 140; dur = 0.18; vol = 0.05; type = 'square'; }
    if (kind === 'block') { f1 = 200; f2 = 120; dur = 0.05; vol = 0.025; type = 'square'; }
    if (kind === 'magic') { f1 = 780; f2 = 2093; dur = 0.6; vol = 0.06; }
    if (kind === 'boss') { f1 = 110; f2 = 70; dur = 0.9; vol = 0.08; type = 'sawtooth'; }
    o.type = type;
    o.frequency.setValueAtTime(f1, now);
    o.frequency.exponentialRampToValueAtTime(f2, now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.05);
    o.connect(g).connect(ac.destination);
    o.start(now);
    o.stop(now + dur + 0.08);
}

/* ------------------------------------------------------------------ HUD */
const bubble = document.getElementById('crowdBubble');
const toastEl = document.getElementById('toast11');
let toastTimer = 0;
function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1500);
}

function updateGiftBadge(animate) {
    const gft = GIFTS[tier];
    document.getElementById('giftIcon').textContent = gft.icon;
    document.getElementById('giftName').textContent = gft.name;
    document.getElementById('giftLevel').textContent = 'Geschenk ' + (tier + 1) + ' / ' + GIFTS.length + ' · Wert ' + gft.dmg;
    const b = document.getElementById('giftBadge');
    if (animate) { b.classList.remove('up'); void b.offsetWidth; b.classList.add('up'); }
}

function loadBest() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY) || 'null'); } catch (e) { return null; }
}
function saveBest(rec) { try { localStorage.setItem(BEST_KEY, JSON.stringify(rec)); } catch (e) { /* optional */ } }
function showBest() {
    const b = loadBest();
    document.getElementById('hudBest').textContent = b ? (b.won ? '🏆 Grinch besiegt' : '⏱️ Rekord ' + b.time + ' s') : '';
}

function updateHud() {
    const fill = document.getElementById('hudFill');
    const label = document.getElementById('hudLabel');
    if (grinch && (state === 'boss' || state === 'won')) {
        fill.style.width = Math.max(0, grinch.hp / grinch.max * 100) + '%';
        label.textContent = 'Grinch: noch ' + Math.max(0, Math.ceil(grinch.hp)) + ' Wünsche';
    } else {
        fill.style.width = Math.min(100, time / SURVIVE * 100) + '%';
        label.textContent = Math.min(SURVIVE, Math.floor(time)) + ' / ' + SURVIVE + ' s';
    }
    document.getElementById('hudHappy').textContent = '❤️ ' + happy + ' beschenkt';
}

/* ------------------------------------------------------------------ Spawnen */
const RIGHT_X = [LANE + 0.6, (LANE + ROAD) / 2, ROAD - 0.55];

function spawnFamily(type, x, z) {
    if (enemies.length >= MAX_ENEMIES) return;
    const f = FAMILY[type];
    enemies.push({
        type: type, x: x + (Math.random() - 0.5) * 0.25, z: z, hp: f.hp, max: f.hp, scale: f.scale, speed: f.speed,
        coat: new THREE.Color(COATS[Math.floor(Math.random() * COATS.length)]),
        hat: new THREE.Color(type === 'oma' ? 0xd1d5db : COATS[Math.floor(Math.random() * COATS.length)]),
        phase: Math.random() * 6, flash: 0, happy: 0, variant: Math.random() < 0.5 ? 0 : 1
    });
}

// „Wünsche“ pro Sekunde auf der rechten Spur – steigt über die Minute an
function wishRate(t) { return 7 + t * 0.6 + Math.pow(t / 60, 2) * 18; }

function spawnFamilies(dt, rate) {
    spawnAcc += rate * dt;
    while (spawnAcc >= 3) {
        // eine Reihe mit drei Personen nebeneinander – eine dichte Menschenmenge
        let cost = 0;
        const z = SPAWN_Z - Math.random() * 1.5;
        const busy = (mini && mini.hp > 0 && Math.abs(mini.z - z) < 2.5) || (grinch && grinch.hp > 0 && Math.abs(grinch.z - z) < 3.5);
        for (let k = 0; k < 3; k++) {
            if (busy && k === 1) continue;     // Platz für den Grinch in der Menge
            const r = Math.random();
            let type = 'kind';
            if (time > 8 && r < 0.22) type = 'eltern';
            if (time > 22 && r < 0.08) type = 'oma';
            spawnFamily(type, RIGHT_X[k], z);
            cost += FAMILY[type].hp;
        }
        spawnAcc -= cost;
    }
}

function spawnMini() {
    mini = { x: (LANE + ROAD) / 2, z: SPAWN_Z, hp: MINI_HP, max: MINI_HP, speed: 1.3, flash: 0, bite: 0, roar: 1.2, wonT: 0, label: numberLabel() };
    mini.label.draw(MINI_HP);
    mini.shown = MINI_HP;
    miniLabel.material.map = mini.label.tex;
    miniLabel.visible = true;
    miniMesh.visible = grinchSprite.ready !== 2;
    toast('😼 Ein Mini-Grinch!');
    sound('boss');
}

function spawnBlock() {
    // Angebot: das nächste noch nicht freigeschaltete Geschenk (offene Blöcke mitgezählt)
    const pending = blocks.filter(function (b) { return b.hp > 0 && b.offer >= 0; }).length;
    const offer = tier + 1 + pending;
    if (offer < GIFTS.length) blocks.push(makeBlock(offer, BLOCK_HP[offer - 1]));
    else blocks.push(makeBlock(-1, 80 + blockCount * 20));   // alles freigeschaltet: Bonus-Elfen
    blockCount++;
}

/* ------------------------------------------------------------------ Elfen-Positionen */
function layoutElves(dt, t) {
    const n = Math.min(elves, MAX_ELVES);
    while (elfSlots.length < n) {
        const i = elfSlots.length;
        elfSlots.push({ x: px + (Math.random() - 0.5), z: 2.5, phase: Math.random() * 6, i: i });
    }
    if (elfSlots.length > n) elfSlots.length = n;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.25, 0, 0.18));
    const lean = Math.max(-0.35, Math.min(0.35, (targetX - px) * 0.25));
    q.setFromEuler(new THREE.Euler(0, 0, -lean));
    if (elfSprites.ready === 2) {
        // Sprite-Elfen: nach Typ und Laufbild auf die instanzierten Rechtecke verteilen
        const counts = new Array(8).fill(0);
        for (let i = 0; i < n; i++) {
            const e = elfSlots[i];
            const r = 0.4 * Math.sqrt(i + 0.5), a = i * 2.39996;
            const k = Math.min(1, dt * 8);
            e.x += (px + Math.cos(a) * r - e.x) * k;
            e.z += (Math.sin(a) * r * 0.85 - e.z) * k;
            const type = i % 3 === 1 ? 1 : 0;
            const f = Math.floor(t * 9 + e.phase * 0.64) % 4;
            const mesh = elfSprites.meshes[type * 4 + f];
            const bob = Math.abs(Math.sin(t * 9 + e.phase)) * 0.05;
            p.set(e.x, bob, e.z);
            m.compose(p, camera.quaternion, s);
            mesh.setMatrixAt(counts[type * 4 + f]++, m);
        }
        elfSprites.meshes.forEach(function (mesh, j) { mesh.count = counts[j]; mesh.instanceMatrix.needsUpdate = true; });
        elfParts.forEach(function (mesh) { mesh.count = 0; });
        return;
    }
    for (let i = 0; i < n; i++) {
        const e = elfSlots[i];
        const r = 0.36 * Math.sqrt(i + 0.5), a = i * 2.39996;
        const tx = px + Math.cos(a) * r, tz = Math.sin(a) * r * 0.85;
        const k = Math.min(1, dt * 8);
        e.x += (tx - e.x) * k;
        e.z += (tz - e.z) * k;
        const bob = Math.abs(Math.sin(t * 11 + e.phase)) * 0.12;
        p.set(e.x, 0.24 + bob, e.z); m.compose(p, q, s); elfBody.setMatrixAt(i, m);
        p.set(e.x, 0.3 + bob, e.z); m.compose(p, q, s); elfBelt.setMatrixAt(i, m);
        p.set(e.x - lean * 0.2, 0.62 + bob, e.z); m.compose(p, q, s); elfHead.setMatrixAt(i, m);
        p.set(e.x - lean * 0.25, 0.86 + bob, e.z - 0.03); m.compose(p, q.clone().multiply(tilt), s); elfHat.setMatrixAt(i, m);
        p.set(e.x - lean * 0.25 + 0.06, 1.02 + bob, e.z - 0.12); m.compose(p, q, s); elfPom.setMatrixAt(i, m);
        p.set(e.x + 0.16, 0.5 + bob, e.z + 0.12); m.compose(p, q, s); elfSack.setMatrixAt(i, m);
    }
    elfParts.forEach(function (mesh) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; });
}

let hurtTimer = 0;
function loseElves(n, x, z) {
    n = Math.min(n, elves);
    if (n <= 0) return;
    elves -= n;
    for (let k = 0; k < Math.min(n, 8); k++) {
        const e = elfSlots[elfSlots.length - 1 - k];
        puffs.add(e ? e.x : x, 0.6, e ? e.z : z, 0xffffff, 2, 2.5, 2);
    }
    sound('lose');
    shake = Math.min(0.45, shake + 0.08 + n * 0.015);
    bubble.classList.add('hurt');
    clearTimeout(hurtTimer);
    hurtTimer = setTimeout(function () { bubble.classList.remove('hurt'); }, 250);
    if (elves <= 0) endGame(false);
}

/* ------------------------------------------------------------------ Schleife */
const mtx = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
const white = new THREE.Color(0xffffff), tmpC = new THREE.Color();
const happyTint = new THREE.Color(0xfde68a), omaScarf = new THREE.Color(0x9333ea);
const clock = new THREE.Clock();
const stat = { fired: 0, fam: 0, block: 0, grinch: 0, miss: 0, passed: 0, plus: 0 };
const buckets = new Map();     // Familien nach z-Abschnitten (schnellere Treffer-Suche)

function step(dt, t) {
    const running = state === 'run' || state === 'boss';
    const speed = running || state === 'idle' ? RUN : RUN * 0.3;
    const rad = crowdRadius(elves);

    // Welt kommt entgegen
    roadScroll += speed * dt;
    roadTex.offset.y = roadScroll / 26;
    caneTex.offset.y = roadScroll / 4.3;
    props.forEach(function (o) {
        o.position.z += speed * dt;
        if (o.position.z > (o.userData.wrapAt ?? 16)) o.position.z -= PROP_SPAN;
    });
    for (let i = 0; i < SNOW_N; i++) {
        snowPos[i * 3 + 1] -= dt * (1.2 + (i % 5) * 0.2);
        snowPos[i * 3 + 2] += speed * dt * 0.6;
        snowPos[i * 3] += Math.sin(t + i) * dt * 0.3;
        if (snowPos[i * 3 + 1] < 0 || snowPos[i * 3 + 2] > 12) {
            snowPos[i * 3 + 1] = 8 + Math.random() * 8;
            snowPos[i * 3 + 2] = -Math.random() * 80;
        }
    }
    snowGeo.attributes.position.needsUpdate = true;

    px += (clampX(targetX) - px) * Math.min(1, dt * 10);
    // Welche Spuren berührt der Trupp gerade?
    const inLeft = px - rad * 0.7 < -LANE, inMid = Math.abs(px) < LANE + rad * 0.5;

    if (running) {
        time += dt;
        if (state === 'run') {
            spawnFamilies(dt, wishRate(time));
            if (!mini && !miniDone && time >= MINI_AT) spawnMini();
            if (time >= nextBlock && time < SURVIVE - 8) { spawnBlock(); nextBlock += 9; }
            if (time >= SURVIVE) startBoss();
        } else if (grinch && grinch.hp > 0) {
            spawnFamilies(dt, 10);           // der Grinch kommt mitten in der Menge
        }

        // +1-Felder kommen links ohne Pause
        panelDist += speed * dt;
        while (panelDist >= PANEL_GAP) { panelDist -= PANEL_GAP; panels.push({ z: SPAWN_Z, pop: 0 }); }

        // Geschenke werfen – je mehr Elfen, desto mehr Geschenke
        const rate = Math.min(3 + elves * 0.4, 40);
        shotsAcc += rate * dt;
        while (shotsAcc >= 1 && shots.length < MAX_SHOTS && elfSlots.length) {
            shotsAcc -= 1;
            const e = elfSlots[Math.floor(Math.random() * elfSlots.length)];
            shots.push({ x: e.x, y: 0.75, z: e.z - 0.3, vy: 2.0, rot: Math.random() * 6 });
            stat.fired++;
            sound('throw');
        }
    }

    // Familien in z-Abschnitte einsortieren
    buckets.clear();
    for (let k = 0; k < enemies.length; k++) {
        const en = enemies[k];
        if (en.happy) continue;
        const key = Math.floor(en.z);
        let arr = buckets.get(key);
        if (!arr) { arr = []; buckets.set(key, arr); }
        arr.push(en);
    }

    // Geschenke fliegen
    const gift = GIFTS[tier];
    for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        const z0 = s.z;
        s.z -= 34 * dt;
        s.vy -= 4 * dt;
        s.y = Math.max(0.35, s.y + s.vy * dt);
        s.rot += dt * 8;
        let hit = false;
        // Sondergeschenk-Block in der Mitte
        if (Math.abs(s.x) < LANE - 0.15) {
            for (let k = 0; k < blocks.length && !hit; k++) {
                const b = blocks[k];
                if (b.hp <= 0 || b.z - b.D / 2 > z0 + 0.3 || b.z + b.D / 2 < s.z - 0.3) continue;
                if (b.z < -70) continue;
                hit = true;
                stat.block++;
                b.hp -= gift.dmg;
                sparks.add(s.x, 0.8 + Math.random() * 2, b.z + b.D / 2, 0xfde047, 2, 2, 1.5);
                sound('block');
                if (b.hp <= 0) unlockBlock(b);
            }
        }
        // Familien
        if (!hit) {
            for (let key = Math.floor(s.z - 0.6); key <= Math.floor(z0 + 0.6) && !hit; key++) {
                const arr = buckets.get(key);
                if (!arr) continue;
                for (let k = 0; k < arr.length; k++) {
                    const en = arr[k];
                    if (en.happy || en.hp <= 0) continue;
                    if (en.z < z0 + 0.5 && en.z > s.z - 0.5 && Math.abs(s.x - en.x) < 0.34 * en.scale + 0.14) {
                        en.hp -= gift.dmg;
                        stat.fam++;
                        en.flash = 0.12;
                        hit = true;
                        sparks.add(s.x, 0.9, en.z, gift.color, 2, 2, 1.5);
                        if (en.hp <= 0) {
                            en.happy = 0.001;
                            happy++;
                            if (happy % 3 === 0) hearts.add(en.x, 1.7 * en.scale, en.z, 0xffffff, 1, 0.4, 2.2);
                            sound('happy');
                        }
                        break;
                    }
                }
            }
        }
        // Mini-Grinch
        if (!hit && mini && mini.hp > 0 && mini.z < z0 + 1.2 && mini.z > s.z - 1.2 && Math.abs(s.x - mini.x) < 1.4) {
            mini.hp -= gift.dmg;
            stat.mini = (stat.mini || 0) + 1;
            mini.flash = 0.08;
            hit = true;
            sparks.add(s.x, 1 + Math.random() * 1.5, mini.z + 0.6, gift.color, 2, 2, 1.5);
            if (mini.hp <= 0) beatMini();
        }
        // Grinch
        if (!hit && grinch && grinch.hp > 0 && grinch.z < z0 + 1.8 && grinch.z > s.z - 1.8 && Math.abs(s.x - grinch.x) < 2.3) {
            grinch.hp -= gift.dmg;
            stat.grinch++;
            grinch.flash = 0.08;
            hit = true;
            sparks.add(s.x, 1.5 + Math.random() * 2, grinch.z + 1, gift.color, 3, 3, 1.5);
            if (grinch.hp <= 0) endGame(true);
        }
        if (!hit && s.z < -72) stat.miss++;
        if (hit || s.z < -72) shots.splice(i, 1);
    }

    // +1-Felder links
    let pn = 0;
    for (let k = panels.length - 1; k >= 0; k--) {
        const p = panels[k];
        p.z += speed * dt;
        if (p.pop) {
            p.pop += dt;
            if (p.pop > 0.25) { panels.splice(k, 1); continue; }
        } else if (running && p.z > -0.2 && p.z < 1.2 && inLeft) {
            p.pop = 0.001;
            if (elves < MAX_ELVES) elves++;
            stat.plus++;
            sound('plus');
            sparks.add(PANEL_X, 1, p.z, 0x93c5fd, 3, 3, 2);
        }
        if (p.z > 8) { panels.splice(k, 1); continue; }
    }
    for (let k = 0; k < panels.length && pn < MAX_PANELS; k++) {
        const p = panels[k];
        const sc = p.pop ? 1 + p.pop * 3 : 1;
        pos.set(PANEL_X, 0.85 + (p.pop ? p.pop * 3 : 0), p.z);
        quat.identity();
        scl.set(sc, p.pop ? Math.max(0.01, 1 - p.pop * 4) : 1, 1);
        mtx.compose(pos, quat, scl);
        panelMesh.setMatrixAt(pn++, mtx);
    }
    panelMesh.count = pn;
    panelMesh.instanceMatrix.needsUpdate = true;

    // Sondergeschenk-Blöcke
    for (let k = blocks.length - 1; k >= 0; k--) {
        const b = blocks[k];
        b.z += speed * dt;
        b.group.position.z = b.z;
        if (b.hp > 0 && Math.ceil(b.hp) !== b.shown) { b.shown = Math.ceil(b.hp); b.label.draw(b.shown); }
        b.icon.position.y = 4.5 + Math.sin(t * 3 + k) * 0.18;
        if (b.dead) {
            b.dead += dt;
            b.group.scale.setScalar(Math.max(0.01, 1 - b.dead * 2.5));
            b.group.position.y = b.dead * 4;
            if (b.dead > 0.45) { world.remove(b.group); blocks.splice(k, 1); continue; }
        } else if (b.hp > 0 && running && b.z > -b.D / 2 - rad * 0.5 && inMid) {
            // Trupp läuft in den Block: ein paar Elfen purzeln
            loseElves(Math.max(3, Math.ceil(b.hp / 12)), px, b.z);
            toast('💥 Der Geschenkberg ist umgekippt!');
            b.dead = 0.001;
        }
        if (b.z > 14) { world.remove(b.group); blocks.splice(k, 1); }
    }

    // Familien laufen auf der rechten Spur entgegen
    for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        en.flash = Math.max(0, en.flash - dt);
        if (en.happy) {
            en.happy += dt;
            en.z += speed * dt;
            en.x += dt * 2.5;                       // glücklich zur Seite, Richtung Häuser
            if (en.happy > 1.4 || en.z > 10) enemies.splice(i, 1);
            continue;
        }
        en.z += (speed * (running ? 1 : 0.3) + en.speed) * dt;
        if (running && en.z > -0.4) {
            // unbeschenkt vorbeigekommen: nimmt einen Elfen mit
            stat.passed++;
            loseElves(1, en.x, 0);
            puffs.add(en.x, 0.8, en.z, 0xe2e8f0, 3, 3, 2);
            enemies.splice(i, 1);
            continue;
        }
        if (en.z > 12) enemies.splice(i, 1);
    }

    // Mini-Grinch
    if (mini) updateMini(dt, t, speed, running);

    // Grinch
    if (grinch) {
        grinch.flash = Math.max(0, grinch.flash - dt);
        if (state === 'boss') {
            grinch.z = Math.min(-2.4, grinch.z + grinch.speed * dt);
            if (grinch.z >= -2.45) {
                grinch.bite += dt;
                if (grinch.bite > 0.4) { grinch.bite = 0; loseElves(3, grinch.x, grinch.z); }
            }
        }
        if (grinchSprite.ready === 2) {
            grinchMesh.visible = false;
            const gm = grinchSprite.mesh;
            gm.visible = true;
            gm.position.set(grinch.x, 0, grinch.z);
            gm.quaternion.copy(camera.quaternion);
            let tex;
            if (state === 'won') tex = grinchSprite.poses[grinch.wonT > 2.2 ? 3 : 2];
            else if (grinch.roar > 0 || grinch.bite > 0.2) tex = grinchSprite.poses[0];
            else if (grinch.flash > 0 && grinch.hp < grinch.max * 0.3 && Math.floor(t * 4) % 3 === 0) tex = grinchSprite.poses[1];
            else tex = grinchSprite.walk[Math.floor(t * 6) % 4];
            gm.material.map = tex;
            gm.material.color.setHex(grinch.flash > 0 ? 0xffe4e4 : 0xffffff);
            grinch.roar = Math.max(0, (grinch.roar || 0) - dt);
            if (state === 'won') grinch.wonT = (grinch.wonT || 0) + dt;
        }
        grinchMesh.position.set(grinch.x, Math.abs(Math.sin(t * 5)) * 0.25, grinch.z);
        grinchMesh.rotation.z = Math.sin(t * 5) * 0.06;
        grinchMesh.traverse(function (o) {
            if (o.material && o.material.emissive) o.material.emissive.setHex(grinch.flash > 0 ? 0x666666 : 0x000000);
        });
        if (state === 'won') {
            const h = grinchMesh.userData.heart;
            const sc = Math.min(1.6, h.scale.x + dt * 1.2);
            h.scale.set(sc, sc, 1);
        }
    }

    // Familien zeichnen – als Sprite, wenn geladen, sonst als Platzhalter-Modell
    Object.keys(famSprites).forEach(function (k) { famSprites[k].count = [0, 0, 0, 0]; });
    Object.keys(happySprites).forEach(function (k) { happySprites[k].count = 0; });
    let n = 0;
    const scarfRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
    for (let i = 0; i < enemies.length && n < MAX_ENEMIES; i++) {
        const en = enemies[i];
        if (en.z < -95) continue;
        const fs = famSpriteFor(en);
        const hs = en.happy ? happySprites[famNameFor(en)] : null;
        if (fs && hs && hs.ready) {
            // beschenkt: Jubel-Pose, hüpft mit dem Geschenk zur Seite
            const hop = Math.abs(Math.sin(en.happy * 9)) * 0.6;
            pos.set(en.x, hop, en.z);
            scl.set(1, 1, 1);
            mtx.compose(pos, camera.quaternion, scl);
            hs.mesh.setMatrixAt(hs.count++, mtx);
            continue;
        }
        if (fs) {
            const f = Math.floor(t * 8 + en.phase) % 4;
            const hopS = en.happy ? Math.abs(Math.sin(en.happy * 9)) * 0.6 : 0;
            const sz = en.happy ? 1 + Math.sin(en.happy * 12) * 0.08 : 1;
            pos.set(en.x, hopS, en.z);
            scl.set(sz, sz, sz);
            mtx.compose(pos, camera.quaternion, scl);
            const c = fs.count[f]++;
            fs.meshes[f].setMatrixAt(c, mtx);
            continue;
        }
        const sc = en.scale * (en.happy ? 1 + Math.sin(en.happy * 12) * 0.08 : 1);
        const hop = en.happy ? Math.abs(Math.sin(en.happy * 9)) * 0.5 : Math.abs(Math.sin(t * 9 + en.phase)) * 0.08;
        const wob = Math.sin(t * 9 + en.phase) * 0.08;
        quat.setFromEuler(new THREE.Euler(0, en.happy ? en.happy * 6 : 0, wob));
        scl.set(sc, sc, sc);
        pos.set(en.x, 0.36 * sc + hop, en.z); mtx.compose(pos, quat, scl); famBody.setMatrixAt(n, mtx);
        pos.set(en.x, 0.92 * sc + hop, en.z); mtx.compose(pos, quat, scl); famHead.setMatrixAt(n, mtx);
        pos.set(en.x, 1.0 * sc + hop, en.z); mtx.compose(pos, quat, scl); famHat.setMatrixAt(n, mtx);
        pos.set(en.x, 0.74 * sc + hop, en.z); mtx.compose(pos, scarfRot, scl); famScarf.setMatrixAt(n, mtx);
        tmpC.copy(en.coat);
        if (en.flash > 0) tmpC.lerp(white, 0.7);
        if (en.happy) tmpC.lerp(happyTint, 0.3);
        famBody.setColorAt(n, tmpC);
        famHat.setColorAt(n, en.hat);
        famScarf.setColorAt(n, en.type === 'oma' ? omaScarf : white);
        n++;
    }
    Object.keys(happySprites).forEach(function (k) {
        const hs = happySprites[k];
        hs.mesh.count = hs.count;
        hs.mesh.instanceMatrix.needsUpdate = true;
    });
    Object.keys(famSprites).forEach(function (k) {
        const fs = famSprites[k];
        fs.meshes.forEach(function (m, f) { m.count = fs.count[f]; m.instanceMatrix.needsUpdate = true; });
    });
    famParts.forEach(function (mesh) {
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    // Geschenke zeichnen
    const gc = new THREE.Color(gift.color);
    for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        quat.setFromEuler(new THREE.Euler(s.rot, s.rot * 0.7, 0));
        scl.set(1, 1, 1);
        pos.set(s.x, s.y, s.z);
        mtx.compose(pos, quat, scl);
        shotBox.setMatrixAt(i, mtx);
        shotRibbon.setMatrixAt(i, mtx);
        shotBox.setColorAt(i, gc);
    }
    shotBox.count = shotRibbon.count = shots.length;
    shotBox.instanceMatrix.needsUpdate = shotRibbon.instanceMatrix.needsUpdate = true;
    if (shotBox.instanceColor) shotBox.instanceColor.needsUpdate = true;

    layoutElves(dt, t);
    sparks.update(dt, 4);
    hearts.update(dt, -0.5);
    puffs.update(dt, 1);

    shake = Math.max(0, shake - dt);
    camera.position.x += (px * 0.3 - camera.position.x) * Math.min(1, dt * 3) + (Math.random() - 0.5) * shake * 0.4;
    camera.lookAt(px * 0.2, 0, -14);
    warm.position.x = px;
}

function unlockBlock(b) {
    b.dead = 0.001;
    sparks.add(0, 2, b.z, 0xfde047, 50, 7, 5);
    sound('magic');
    if (b.offer < 0) {
        const add = Math.min(MAX_ELVES - elves, 15);
        elves += add;
        toast('🧝 +' + add + ' Bonus-Elfen!');
    } else if (b.offer > tier) {
        tier = b.offer;
        updateGiftBadge(true);
        toast(GIFTS[tier].icon + ' ' + GIFTS[tier].name + ' freigeschaltet!');
    }
}

function render() {
    const rad = crowdRadius(elves);
    const v = new THREE.Vector3(px, 1.35 + rad * 0.15, -rad * 0.4).project(camera);
    const w = stage.clientWidth, h = stage.clientHeight;
    bubble.style.transform = 'translate(' + ((v.x + 1) / 2 * w) + 'px,' + ((1 - v.y) / 2 * h) + 'px) translate(-50%, -100%)';
    bubble.textContent = elves;
    bubble.style.display = state === 'lost' ? 'none' : '';
    renderer.render(scene, camera);
}

let hudTick = 0, frames = 0, turbo = 1;   // turbo nur für automatische Tests
function loop() {
    frames++;
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    for (let k = 0; k < turbo; k++) step(dt, t + k * dt);
    hudTick += dt;
    if (hudTick > 0.2) { hudTick = 0; updateHud(); }
    render();
    requestAnimationFrame(loop);
}

/* ------------------------------------------------------------------ Ablauf */
function startGame() {
    reset();
    state = 'run';
    document.getElementById('startModal').classList.remove('open');
    document.getElementById('endModal').classList.remove('open');
    toast('Lauf, Elfentrupp! 🎁');
    updateHud();
}

const miniLabel = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
miniLabel.visible = false;
scene.add(miniLabel);

function beatMini() {
    mini.hp = 0;
    miniDone = true;
    happy++;
    const bonus = Math.min(10, MAX_ELVES - elves);
    elves += bonus;
    hearts.add(mini.x, 2.5, mini.z, 0xffffff, 3, 0.8, 2.5);
    toast('💚 Mini-Grinch beschenkt! +10 Elfen');
    sound('magic');
}

function updateMini(dt, t, speed, running) {
    mini.flash = Math.max(0, mini.flash - dt);
    mini.roar = Math.max(0, mini.roar - dt);
    if (mini.hp > 0) {
        if (running) {
            mini.z = Math.min(-1.8, mini.z + (speed + mini.speed) * dt);   // läuft mitten in der Menge mit
            if (mini.z >= -1.85) {
                mini.bite += dt;
                if (mini.bite > 0.5) { mini.bite = 0; loseElves(2, mini.x, mini.z); }
            }
        }
        if (Math.ceil(mini.hp) !== mini.shown) { mini.shown = Math.ceil(mini.hp); mini.label.draw(mini.shown); }
    } else {
        // beschenkt: winkt und zieht ab
        mini.wonT += dt;
        mini.z += speed * dt * 0.6;
        mini.x += dt * 2;
        if (mini.wonT > 2.4 || !running) { mini = null; miniMesh.visible = false; miniSprite.visible = false; miniLabel.visible = false; return; }
    }
    miniLabel.visible = mini.hp > 0;
    miniLabel.position.set(mini.x, 4.9, mini.z);
    miniLabel.quaternion.copy(camera.quaternion);
    if (grinchSprite.ready === 2) {
        miniMesh.visible = false;
        miniSprite.visible = true;
        miniSprite.position.set(mini.x, mini.hp > 0 ? 0 : Math.abs(Math.sin(mini.wonT * 8)) * 0.4, mini.z);
        miniSprite.quaternion.copy(camera.quaternion);
        let tex;
        if (mini.hp <= 0) tex = grinchSprite.poses[mini.wonT > 1.2 ? 3 : 2];
        else if (mini.roar > 0 || mini.bite > 0.25) tex = grinchSprite.poses[0];
        else tex = grinchSprite.walk[Math.floor(t * 7) % 4];
        miniSprite.material.map = tex;
        miniSprite.material.color.setHex(mini.flash > 0 ? 0xffe4e4 : 0xffffff);
    } else {
        miniMesh.position.set(mini.x, Math.abs(Math.sin(t * 6)) * 0.15, mini.z);
    }
}

function startBoss() {
    state = 'boss';
    const hp = 2200;                     // fester Wert – die Stärke kommt aus Elfen und Geschenk
    grinch = { x: (LANE + ROAD) / 2, z: -62, hp: hp, max: hp, speed: 2.2, flash: 0, bite: 0, roar: 1.6, wonT: 0 };
    grinchMesh.visible = grinchSprite.ready !== 2;
    document.querySelector('.hud-bar').classList.add('boss');
    toast('😾 Der Grinch kommt!');
    sound('boss');
}

function endGame(won) {
    if (state === 'won' || state === 'lost') return;
    state = won ? 'won' : 'lost';
    const secs = Math.min(SURVIVE, Math.floor(time));
    const best = loadBest();
    if (won) saveBest({ won: true, time: SURVIVE });
    else if (!best || (!best.won && secs > best.time)) saveBest({ won: false, time: secs });
    showBest();
    const title = document.getElementById('endTitle');
    const text = document.getElementById('endText');
    const emoji = document.getElementById('endEmoji');
    if (won) {
        emoji.textContent = '💚🎁😊';
        title.textContent = 'Der Grinch hat ein Herz bekommen!';
        text.textContent = happy + ' Menschen beschenkt – und sogar der Grinch ist jetzt glücklich. Frohe Weihnachten! 🎄';
        enemies.forEach(function (en) { if (!en.happy) { en.happy = 0.001; happy++; } });
        if (window.celebrateWin) window.celebrateWin();
        else if (window.__fx) { window.__fx.playChime(); window.__fx.launchConfetti(); }
        setTimeout(function () { document.getElementById('endModal').classList.add('open'); }, 2200);
    } else {
        emoji.textContent = '🧝💨';
        title.textContent = grinch ? 'Der Grinch war zu stark!' : 'Alle Elfen sind unterwegs';
        text.textContent = (grinch ? 'Du hast die ganze Minute geschafft – ' : secs + ' Sekunden durchgehalten – ') + happy +
            ' Menschen beschenkt. Tipp: Sammle links Elfen und schieß in der Mitte die Sondergeschenke frei – wertvollere Geschenke machen viel mehr Freude!';
        setTimeout(function () { document.getElementById('endModal').classList.add('open'); }, 900);
    }
    updateHud();
}

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('endRetry').addEventListener('click', startGame);
document.getElementById('endHome').addEventListener('click', function (e) {
    e.preventDefault();
    location.href = './' + location.search;
});
document.addEventListener('visibilitychange', function () { clock.getDelta(); });

reset();
showBest();
updateHud();
requestAnimationFrame(loop);

// für Tests
window.__runner = {
    get state() { return state; }, get time() { return time; }, set time(v) { time = v; },
    get elves() { return elves; }, set elves(v) { elves = v; },
    get tier() { return tier; }, set tier(v) { tier = v; updateGiftBadge(true); },
    get happy() { return happy; }, get enemies() { return enemies.length; },
    get blocks() { return blocks.map(function (b) { return { z: b.z, hp: b.hp, offer: b.offer }; }); },
    get panels() { return panels.length; },
    get panelZ() { const p = panels.filter(function (q) { return !q.pop; }); return p.length ? Math.max.apply(null, p.map(function (q) { return q.z; })) : null; },
    get panelTail() { const p = panels.filter(function (q) { return !q.pop; }); return p.length ? Math.min.apply(null, p.map(function (q) { return q.z; })) : null; },
    get grinch() { return grinch; }, get mini() { return mini && { z: mini.z, hp: mini.hp }; }, get miniDone() { return miniDone; },
    get frames() { return frames; }, set turbo(v) { turbo = v; }, stat: stat,
    start: startGame, setX: function (x) { targetX = clampX(x); }
};
