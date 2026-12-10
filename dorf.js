/* =========================================================
   Wichteldorf – Prototyp (3D-Tycoon im Weihnachts-Setting)
   - Elf per Wischen steuern (Tastatur: Pfeile/WASD)
   - Jedes Haus stellt eine Ware her (kleine Geschenke, Süßigkeiten, geschmückte Tannen, große Geschenke),
     sie erscheint auf der Theke davor → zum Schlitten tragen → Plätzchen
   - Freischalt-Felder: neue Häuser, Helfer-Elfen, Rentier-Turbo
   Modelle: Kenney Holiday Kit (CC0), Quaternius Ultimate Nature Pack (CC0), Elf aus Blender
   ========================================================= */
import * as THREE from './assets/vendor/three.module.min.js';
import { GLTFLoader } from './assets/vendor/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from './assets/vendor/jsm/utils/SkeletonUtils.js';

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9cbe6);
scene.fog = new THREE.Fog(0xb9cbe6, 16, 36);

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
const CAM_OFF = new THREE.Vector3(4.0, 9.0, 8.2);

scene.add(new THREE.HemisphereLight(0xffffff, 0xb7c7e0, 1.5));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.5, far: 34 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.7 ? 42 : 32;
    camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

/* ------------------------------------------------------------------ Boden, Straße */
const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshLambertMaterial({ color: 0xf1f6fc, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* ------------------------------------------------------------------ Modelle laden */
const loader = new GLTFLoader();
const KENNEY = ['cabin-wall', 'cabin-window-a', 'cabin-window-b', 'cabin-doorway', 'cabin-wall-wreath',
    'tree-decorated-snow', 'tree-decorated', 'snowman', 'lantern', 'present-a-cube', 'present-b-cube', 'present-a-round',
    'present-b-round', 'present-a-rectangle', 'present-b-rectangle', 'sled-long', 'reindeer', 'candy-cane-red',
    'candy-cane-green', 'gingerbread-man', 'gingerbread-woman', 'snow-pile', 'wreath-decorated', 'floor-stone'];
const NATURE = ['PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_3', 'PineTree_Snow_4', 'PineTree_Snow_5',
    'CommonTree_Snow_1', 'CommonTree_Snow_2', 'CommonTree_Snow_3', 'BirchTree_Snow_1', 'BirchTree_Snow_2',
    'Bush_Snow_1', 'Bush_Snow_2', 'Rock_Snow_1', 'Rock_Snow_2', 'Rock_Snow_3', 'TreeStump_Snow', 'WoodLog_Snow'];
const T = {}, N = {};
function load(url, tries) {
    // bei wackeligem Netz bis zu 4 Versuche, damit ein einzelnes Modell nicht das ganze Spiel blockiert
    tries = tries || 0;
    return new Promise(function (res, rej) { loader.load(url, res, undefined, rej); }).catch(function (err) {
        if (tries >= 3) throw err;
        return new Promise(function (r) { setTimeout(r, 400 * (tries + 1)); }).then(function () { return load(url, tries + 1); });
    });
}
function prep(obj) {
    obj.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return obj;
}

/* ------------------------------------------------------------------ Kollision
   Hindernisse sind Kreise (Bäume, Deko) oder achsparallele Rechtecke (Häuser, Theken, Schlitten).
   Elfen sind Kreise und werden aus Hindernissen und voneinander herausgeschoben. */
const colliders = [];
const COLLIDE_R = { 'tree-decorated-snow': 0.55, 'snowman': 0.45, 'lantern': 0.15, 'candy-cane-red': 0.12, 'snow-pile': 0.35 };
function addCircle(x, z, r) { const c = { c: true, x: x, z: z, r: r }; colliders.push(c); return c; }
function addBox(x0, z0, x1, z1) { const c = { c: false, x0: x0, z0: z0, x1: x1, z1: z1 }; colliders.push(c); return c; }
function boxDist(c, p) {
    const qx = Math.max(c.x0, Math.min(c.x1, p.x)), qz = Math.max(c.z0, Math.min(c.z1, p.z));
    return Math.hypot(p.x - qx, p.z - qz);
}
const ELF_R = 0.24;
const elves = [];
function collide(e) {
    const p = e.root.position;
    for (const c of colliders) {
        if (c.off) continue;
        if (c.c) {
            const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + ELF_R;
            if (d < min && d > 1e-5) { p.x = c.x + dx / d * min; p.z = c.z + dz / d * min; }
        } else {
            const qx = Math.max(c.x0, Math.min(c.x1, p.x)), qz = Math.max(c.z0, Math.min(c.z1, p.z));
            const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
            if (d < 1e-5) {
                const opts = [[p.x - c.x0, -1, 0], [c.x1 - p.x, 1, 0], [p.z - c.z0, 0, -1], [c.z1 - p.z, 0, 1]];
                opts.sort(function (a, b) { return a[0] - b[0]; });
                p.x += opts[0][1] * (opts[0][0] + ELF_R); p.z += opts[0][2] * (opts[0][0] + ELF_R);
            } else if (d < ELF_R) {
                p.x = qx + dx / d * ELF_R; p.z = qz + dz / d * ELF_R;
            }
        }
    }
    for (const o of elves) {
        if (o === e) continue;
        const dx = p.x - o.root.position.x, dz = p.z - o.root.position.z, d = Math.hypot(dx, dz), min = ELF_R * 1.8;
        if (d < min && d > 1e-5) { p.x += dx / d * (min - d) * 0.5; p.z += dz / d * (min - d) * 0.5; }
    }
}

function put(name, x, z, rot, s, parent) {
    const o = prep(T[name].clone());
    o.position.set(x, 0, z);
    o.rotation.y = rot || 0;
    if (s) o.scale.setScalar(s);
    (parent || scene).add(o);
    if (!parent && COLLIDE_R[name]) addCircle(x, z, COLLIDE_R[name] * (s || 1));
    return o;
}

/* ------------------------------------------------------------------ Waren */
// Jede Ware: Modelle, Größe (längste Seite), liegend oder stehend, Wert in Plätzchen
const PRODUCTS = {
    gift: { models: ['present-a-cube', 'present-b-cube', 'present-a-round'], size: 0.2, value: 5 },
    candy: { models: ['gingerbread-man', 'gingerbread-woman', 'candy-cane-red', 'candy-cane-green'], size: 0.3, flat: true, value: 8 },
    tree: { models: ['tree-decorated'], size: 0.42, value: 15 },
    big: { models: ['present-a-rectangle', 'present-b-round', 'present-b-rectangle'], size: 0.34, value: 25 }
};
const productCache = {};
function productMesh(type) {
    const P = PRODUCTS[type];
    const name = P.models[Math.floor(Math.random() * P.models.length)];
    const inner = prep(T[name].clone());
    if (P.flat) inner.rotation.x = -Math.PI / 2;
    const key = type + ':' + name;
    if (!productCache[key]) {
        const b = new THREE.Box3().setFromObject(inner), sz = new THREE.Vector3(); b.getSize(sz);
        const s = P.size / Math.max(sz.x, sz.y, sz.z);
        productCache[key] = { s: s, h: sz.y * s, y0: -b.min.y * s };
    }
    const c = productCache[key];
    inner.scale.multiplyScalar(c.s);
    inner.position.y = c.y0;
    const o = new THREE.Group();
    o.add(inner);
    o.userData = { type: type, h: c.h };
    o.rotation.y = Math.random() * 0.6 - 0.3;
    scene.add(o);
    return o;
}

/* ------------------------------------------------------------------ Spielzustand */
const S = 1.2;                                   // Kachelgröße der Kenney-Wände
const SLED_X = 5.0, SLED_HOME_Z = 0.4;
const state = { coins: 0, delivered: 0, turbo: 1, sledCap: 16 };
const stations = [];     // Häuser mit Theke: { type, box, pos, front, pile, rate, timer }
let sled = null;
const flyers = [];
const pads = [];
let player = null;
let elfGltf = null;

/* ------------------------------------------------------------------ Spielstand speichern */
const SAVE_KEY = 'tuerchen12_dorf_v2';
let started = false;
let resetting = false;          // nach „Dorf neu beginnen“ nichts mehr speichern
function loadSave() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || null; } catch (e) { return null; }
}
function save() {
    if (!player || resetting) return;
    const done = pads.filter(function (p) { return p.done; }).length;
    const cur = pads.find(function (p) { return p.active; });
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ coins: Math.floor(state.coins), delivered: state.delivered, done: done,
            paid: cur ? Math.floor(cur.paid) : 0 }));
    } catch (e) { /* optional */ }
}
setInterval(save, 3000);
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });

/* ------------------------------------------------------------------ Elfen */
function makeElf(x, z, helper) {
    const root = SkeletonUtils.clone(elfGltf.scene);
    prep(root);
    if (helper) {
        root.traverse(function (o) {
            if (o.isMesh) {
                o.material = o.material.clone();
                if (o.material.name === 'elf_green') o.material.color.setHex(0x2563eb);
                if (o.material.name === 'elf_red') o.material.color.setHex(0xf59e0b);
            }
        });
    }
    root.position.set(x, 0, z);
    root.scale.setScalar(1.25);
    scene.add(root);
    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    elfGltf.animations.forEach(function (clip) { actions[clip.name] = mixer.clipAction(clip); });
    const e = { root: root, mixer: mixer, actions: actions, cur: null, carry: [], max: helper ? 4 : 5, helper: helper,
        speed: helper ? 2.7 : 3.4, cheer: 0, task: 'toPick', slot: elves.length % 3 };
    play(e, 'Idle');
    elves.push(e);
    return e;
}
function play(e, name) {
    if (e.cur === name) return;
    const next = e.actions[name];
    if (!next) return;
    next.reset().fadeIn(0.15).play();
    if (e.cur) e.actions[e.cur].fadeOut(0.15);
    e.cur = name;
}
function moveElf(e, dx, dz, dt) {
    const len = Math.hypot(dx, dz);
    if (len > 0.01) {
        const k = Math.min(1, len);
        e.root.position.x += dx / len * e.speed * k * dt;
        e.root.position.z += dz / len * e.speed * k * dt;
        const want = Math.atan2(dx, dz);
        let d = want - e.root.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        e.root.rotation.y += d * Math.min(1, dt * 12);
    }
    collide(e);
    e.root.position.x = Math.max(-12, Math.min(9, e.root.position.x));
    e.root.position.z = Math.max(-8, Math.min(7.5, e.root.position.z));
    if (e.cheer > 0) play(e, 'Cheer');
    else if (len > 0.01) play(e, e.carry.length ? 'Carry' : 'Walk');
    else play(e, e.carry.length ? 'Carry' : 'Idle');
    // getragene Waren vor dem Bauch stapeln
    const fx = Math.sin(e.root.rotation.y), fz = Math.cos(e.root.rotation.y);
    const bob = e.cur === 'Carry' ? Math.abs(Math.sin(performance.now() / 120)) * 0.02 : 0;
    let y = 0.36 + bob;
    e.carry.forEach(function (p, i) {
        p.position.set(e.root.position.x + fx * 0.28, y, e.root.position.z + fz * 0.28);
        p.rotation.set(0, e.root.rotation.y + (i % 2 ? 0.2 : -0.15), 0);
        y += p.userData.h + 0.005;
    });
}

/* ------------------------------------------------------------------ Häuser */
const SIDE_ROT = { N: Math.PI, S: 0, E: Math.PI / 2, W: -Math.PI / 2 };
const FACE_ROT = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };   // Tür zeigt in diese Richtung
const HOUSES = [
    { type: 'gift', name: 'Geschenkewerkstatt', icon: '🎁', x: -5.6, z: -3.9, face: 'S', roof: 0xc62828, rate: 1.3 },
    { type: 'candy', name: 'Zuckerbäckerei', icon: '🍭', x: -2.0, z: -3.9, face: 'S', roof: 0xe75a9c, rate: 1.6, cost: 60 },
    { type: 'tree', name: 'Tannen-Schmückerei', icon: '🎄', x: 1.6, z: -3.9, face: 'S', roof: 0x2f7d46, rate: 2.2, cost: 150 },
    { type: 'big', name: 'Große-Geschenke-Halle', icon: '🎀', x: -9.4, z: 0.4, face: 'E', roof: 0x2563eb, rate: 2.8, cost: 300 }
];
function signTexture(h) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = '#7a4a26';
    g.beginPath(); g.roundRect(6, 6, 500, 148, 30); g.fill();
    g.strokeStyle = '#fde68a'; g.lineWidth = 8;
    g.beginPath(); g.roundRect(6, 6, 500, 148, 30); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '72px system-ui, sans-serif';
    g.fillText(h.icon, 70, 84);
    g.fillStyle = '#fff7e0';
    g.font = '900 46px system-ui, sans-serif';
    g.fillText(h.name.length > 16 ? h.name.replace('Große-Geschenke-', 'Große Geschenke ') : h.name, 290, 84, 400);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
function roofMesh(color) {
    const g = new THREE.Group();
    const W = 2.9, half = 1.45, rise = 1.0, ang = Math.atan2(rise, half), slope = Math.hypot(half, rise) + 0.12;
    // Giebel (Holz)
    const shape = new THREE.Shape([new THREE.Vector2(-half + 0.1, 0), new THREE.Vector2(half - 0.1, 0), new THREE.Vector2(0, rise - 0.05)]);
    const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: W - 0.5, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color: 0xc8744a }));
    gable.geometry.rotateY(Math.PI / 2);
    gable.geometry.translate(-(W - 0.5) / 2, 0, 0);
    g.add(gable);
    const roofMat = new THREE.MeshLambertMaterial({ color: color }), snowMat = new THREE.MeshLambertMaterial({ color: 0xf8fbff });
    [-1, 1].forEach(function (s) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(W, 0.09, slope), roofMat);
        panel.position.set(0, rise / 2 + 0.02, s * half / 2);
        panel.rotation.x = s * ang;
        g.add(panel);
        const snowP = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.06, slope * 0.8), snowMat);
        snowP.position.set(0, rise / 2 + 0.09, s * half / 2 - s * 0.08);
        snowP.rotation.x = s * ang;
        g.add(snowP);
    });
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.3), new THREE.MeshLambertMaterial({ color: 0x9a3412 }));
    chimney.position.set(0.7, 0.75, -0.35);
    g.add(chimney);
    return prep(g);
}
function buildHouse(h) {
    // 2×2 Kacheln, Kenney-Wände sitzen am Rand ihrer Kachel; Tür zeigt lokal nach +z
    const g = new THREE.Group();
    const H = S / 2;
    put('cabin-wall', -H, -H, SIDE_ROT.N, S, g); put('cabin-window-b', H, -H, SIDE_ROT.N, S, g);
    put('cabin-window-a', -H, -H, SIDE_ROT.W, S, g); put('cabin-wall', -H, H, SIDE_ROT.W, S, g);
    put('cabin-wall', H, -H, SIDE_ROT.E, S, g); put('cabin-window-a', H, H, SIDE_ROT.E, S, g);
    put('cabin-doorway', -H, H, SIDE_ROT.S, S, g); put('cabin-window-a', H, H, SIDE_ROT.S, S, g);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 2.4), new THREE.MeshLambertMaterial({ color: 0x8a5330 }));
    floor.position.y = 0.03;
    g.add(floor);
    const roof = roofMesh(h.roof);
    roof.position.y = S;
    g.add(roof);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.53), new THREE.MeshBasicMaterial({ map: signTexture(h), transparent: true }));
    sign.position.set(0, S + 0.38, 1.47);
    g.add(sign);
    lightString(g, -1.45, 1.45, S + 0.02, 1.5);
    g.position.set(h.x, 0, h.z);
    g.rotation.y = FACE_ROT[h.face];
    scene.add(g);
    return g;
}
function localToWorld(h, lx, lz) {
    const r = FACE_ROT[h.face], c = Math.cos(r), s = Math.sin(r);
    return new THREE.Vector3(h.x + lx * c + lz * s, 0, h.z - lx * s + lz * c);
}
function buildCounter(h) {
    // Theke vor der Tür – dort erscheinen die Waren
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.62), new THREE.MeshLambertMaterial({ color: 0xb7773f }));
    top.position.y = 0.42;
    g.add(top);
    const dark = new THREE.MeshLambertMaterial({ color: 0x7a4a26 });
    [[-0.62, -0.24], [0.62, -0.24], [-0.62, 0.24], [0.62, 0.24]].forEach(function (l) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), dark);
        leg.position.set(l[0], 0.21, l[1]);
        g.add(leg);
    });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.1), new THREE.MeshLambertMaterial({ color: h.roof }));
    stripe.position.set(0, 0.42, 0.28);
    g.add(stripe);
    const p = localToWorld(h, 0, 2.05);
    g.position.copy(p);
    g.rotation.y = FACE_ROT[h.face];
    scene.add(prep(g));
    const ew = h.face === 'S' || h.face === 'N';
    const box = ew ? addBox(p.x - 0.7, p.z - 0.31, p.x + 0.7, p.z + 0.31) : addBox(p.x - 0.31, p.z - 0.7, p.x + 0.31, p.z + 0.7);
    return { group: g, box: box, pos: p };
}
function openHouse(h, animate) {
    const g = buildHouse(h);
    addBox(h.x - 1.25, h.z - 1.25, h.x + 1.25, h.z + 1.25);
    const counter = buildCounter(h);
    const st = { house: h, type: h.type, box: counter.box, pos: counter.pos, counter: counter.group,
        front: localToWorld(h, 0, 2.75), along: localToWorld(h, 1, 0).sub(new THREE.Vector3(h.x, 0, h.z)),
        pile: [], rate: h.rate, timer: 0, max: 12, level: 1, group: g };
    stations.push(st);
    if (h.plot) { scene.remove(h.plot); h.plot = null; }
    if (animate) { g.scale.setScalar(0.01); counter.group.scale.setScalar(0.01); grows.push({ objs: [g, counter.group], t: 0 }); }
    return st;
}
function plotFor(h) {
    // Bauplatz: Holzpflöcke mit roter Schnur
    const g = new THREE.Group();
    const post = new THREE.MeshLambertMaterial({ color: 0x7a4a26 });
    const pts = [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]];
    pts.forEach(function (q) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), post);
        m.position.set(q[0], 0.2, q[1]);
        g.add(m);
    });
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map(function (q) { return new THREE.Vector3(q[0], 0.34, q[1]); })),
        new THREE.LineBasicMaterial({ color: 0xdc2626 }));
    g.add(line);
    g.position.set(h.x, 0, h.z);
    scene.add(prep(g));
    h.plot = g;
}
const grows = [];
function updateGrows(dt) {
    for (let i = grows.length - 1; i >= 0; i--) {
        const g = grows[i];
        g.t = Math.min(1, g.t + dt * 1.6);
        const k = g.t < 1 ? 1 - Math.pow(1 - g.t, 3) * Math.cos(g.t * 9) : 1;
        g.objs.forEach(function (o) { o.scale.setScalar(Math.max(0.01, k)); });
        if (g.t >= 1) grows.splice(i, 1);
    }
}
// Haufen wie ein kleiner Vulkan: Teile fallen an zufällige Stellen, zur Mitte hin höher,
// liegen schräg und verdecken sich gegenseitig. f = Füllstand 0…1
function heapSpot(f, rx, rz, hmax) {
    const a = Math.random() * Math.PI * 2;
    const rn = Math.sqrt(Math.random()) * (1 - 0.45 * f);          // je voller, desto mehr zur Mitte
    const h = hmax * (1 - rn) * (0.25 + 0.75 * f) + Math.random() * 0.03;
    return { x: Math.cos(a) * rn * rx, z: Math.sin(a) * rn * rz, y: h,
        tilt: [(Math.random() - 0.5) * 0.9 * (0.3 + rn), Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.9 * (0.3 + rn)] };
}
function stationSlot(st, i) {
    const q = heapSpot(Math.min(1, i / st.max), 0.55, 0.22, 0.26 + st.max / 60);
    const fwd = localToWorld(st.house, 0, 1).sub(new THREE.Vector3(st.house.x, 0, st.house.z));
    const p = st.pos.clone().add(st.along.clone().multiplyScalar(q.x)).add(fwd.multiplyScalar(q.z));
    p.y = 0.46 + q.y;
    p.tilt = q.tilt;
    return p;
}

/* ------------------------------------------------------------------ Schlitten */
function sledSlot(i) {
    const q = heapSpot(Math.min(1, i / state.sledCap), 0.32, 0.46, 0.45 + state.sledCap / 60);
    const v = new THREE.Vector3(q.x, 0.56 + q.y, 0.11 + q.z);
    v.tilt = q.tilt;
    return v;
}
function sledDeparts() {
    sled.mode = 'leaving';
    sled.v = 0;
    sled.box.off = true;
    const bonus = Math.round(state.sledCap * 1.5) * state.turbo;
    state.coins += bonus;
    toast('🛷 Schlitten fährt los! +' + bonus + ' 🍪');
}
function updateSled(dt, t) {
    const g = sled.group;
    if (sled.mode === 'leaving') {
        sled.v = Math.min(13, sled.v + dt * 7);
        g.position.z -= sled.v * dt;
        if (g.position.z < -26) {
            sled.load.forEach(function (p) { g.remove(p); });
            sled.load = [];
            sled.mode = 'away'; sled.wait = 1.0;
        }
    } else if (sled.mode === 'away') {
        sled.wait -= dt;
        if (sled.wait <= 0) { sled.mode = 'coming'; g.position.z = 26; }
    } else if (sled.mode === 'coming') {
        const d = g.position.z - SLED_HOME_Z;
        g.position.z -= Math.max(1.2, Math.min(13, d * 2.2)) * dt;
        if (g.position.z <= SLED_HOME_Z) { g.position.z = SLED_HOME_Z; sled.mode = 'ready'; sled.box.off = false; }
    }
    const moving = sled.mode === 'leaving' || sled.mode === 'coming';
    sled.deer.forEach(function (d, i) {
        const ph = t * 12 + i * 1.3;
        d.position.y = moving ? Math.abs(Math.sin(ph)) * 0.12 : Math.abs(Math.sin(t * 1.5 + i)) * 0.01;
        d.rotation.x = moving ? Math.sin(ph) * 0.06 : 0;
    });
}

/* ------------------------------------------------------------------ Freischalt-Felder */
function padTexture(pad) {
    const c = pad.canvas, g = c.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(80, 52, 30, 0.85)';
    g.beginPath(); g.roundRect(14, 14, 228, 228, 34); g.fill();
    if (pad.paid > 0) {
        g.save();
        g.beginPath(); g.roundRect(14, 14, 228, 228, 34); g.clip();
        g.fillStyle = 'rgba(132, 204, 22, 0.85)';
        const h = 228 * pad.paid / pad.cost;
        g.fillRect(14, 242 - h, 228, h);
        g.restore();
    }
    g.strokeStyle = '#fff'; g.lineWidth = 10;
    g.beginPath(); g.roundRect(14, 14, 228, 228, 34); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '86px system-ui, sans-serif';
    g.fillText(pad.icon, 128, 92);
    g.fillStyle = '#fff';
    g.font = '900 46px system-ui, sans-serif';
    g.fillText('🍪 ' + Math.max(0, pad.cost - Math.floor(pad.paid)), 128, 188);
    pad.tex.needsUpdate = true;
}
function makePad(def) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(def.x, 0.03, def.z);
    mesh.visible = false;
    scene.add(mesh);
    const pad = Object.assign({ canvas: canvas, tex: tex, mesh: mesh, paid: 0, active: false, done: false }, def);
    padTexture(pad);
    pads.push(pad);
    return pad;
}
function activatePad(pad) {
    pad.active = true;
    pad.mesh.visible = true;
    pad.mesh.scale.setScalar(0.01);
    pad.grow = 0;
    if (pad.onShow) pad.onShow();
}
function unlock(pad, silent) {
    pad.done = true;
    pad.active = false;
    pad.mesh.visible = false;
    pad.onUnlock(silent);
    setTreeLevel(pads.filter(function (p) { return p.done; }).length, !silent);
    const next = pads.find(function (p) { return !p.done && !p.active; });
    if (next) activatePad(next);
    if (silent) return;
    player.cheer = 1.2;
    toast(pad.msg);
    if (window.__fx && window.__fx.playChime) window.__fx.playChime();
    if (!next) {
        setTimeout(function () {
            toast('🎉 Dein Wichteldorf ist fertig!');
            if (window.celebrateWin) window.celebrateWin();
        }, 1200);
    }
    save();
}
function updatePads(dt) {
    pads.forEach(function (pad) {
        if (!pad.active) return;
        if (pad.grow < 1) { pad.grow = Math.min(1, pad.grow + dt * 3); pad.mesh.scale.setScalar(0.01 + pad.grow); }
        const onIt = started && Math.abs(player.root.position.x - pad.x) < 0.65 && Math.abs(player.root.position.z - pad.z) < 0.65;
        if (onIt && state.coins > 0) {
            const pay = Math.min(state.coins, pad.cost * dt / 1.2, pad.cost - pad.paid);
            pad.paid += pay;
            state.coins -= pay;
            padTexture(pad);
            if (pad.paid >= pad.cost - 0.001) unlock(pad);
        }
    });
}

/* ------------------------------------------------------------------ HUD */
const coinsEl = document.getElementById('coins');
const delEl = document.getElementById('delivered');
let shownCoins = -1;
function hud() {
    if (Math.floor(state.coins) !== shownCoins) {
        if (Math.floor(state.coins) > shownCoins && shownCoins >= 0) {
            coinsEl.classList.remove('pop'); void coinsEl.offsetWidth; coinsEl.classList.add('pop');
        }
        shownCoins = Math.floor(state.coins);
        coinsEl.textContent = '🍪 ' + shownCoins;
    }
    const built = pads.filter(function (p) { return p.done; }).length;
    delEl.textContent = '🏘️ ' + built + '/' + pads.length + '  ·  🎁 ' + state.delivered;
}
const toastEl = document.getElementById('toast');
let toastTimer = 0;
function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
}

/* ------------------------------------------------------------------ Steuerung */
const joyEl = document.getElementById('joy');
const joyKnob = joyEl.firstElementChild;
const input = { x: 0, z: 0 };
let joy = null;
function screenToWorld(sx, sy) {
    const a = Math.atan2(CAM_OFF.x, CAM_OFF.z);
    return { x: sx * Math.cos(a) + sy * Math.sin(a), z: -sx * Math.sin(a) + sy * Math.cos(a) };
}
stage.addEventListener('pointerdown', function (e) {
    if (!started) return;
    joy = { id: e.pointerId, x: e.clientX, y: e.clientY };
    joyEl.style.display = 'block';
    joyEl.style.left = e.clientX + 'px';
    joyEl.style.top = e.clientY + 'px';
    joyKnob.style.transform = '';
    document.getElementById('hint').style.opacity = 0;
});
stage.addEventListener('pointermove', function (e) {
    if (!joy || e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.x, dy = e.clientY - joy.y;
    const len = Math.hypot(dx, dy), max = 45;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    joyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    const w = screenToWorld(dx / max, dy / max);
    input.x = w.x; input.z = w.z;
});
['pointerup', 'pointercancel'].forEach(function (ev) {
    stage.addEventListener(ev, function () { joy = null; joyEl.style.display = 'none'; input.x = input.z = 0; });
});
const keys = {};
window.addEventListener('keydown', function (e) { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
function keyInput() {
    if (!started) return null;
    let sx = 0, sy = 0;
    if (keys.arrowleft || keys.a) sx -= 1;
    if (keys.arrowright || keys.d) sx += 1;
    if (keys.arrowup || keys.w) sy -= 1;
    if (keys.arrowdown || keys.s) sy += 1;
    if (!sx && !sy) return null;
    return screenToWorld(sx, sy);
}

/* ------------------------------------------------------------------ Logik */
function pickup(e, dt) {
    e.pickT = (e.pickT || 0) + dt;
    if (e.pickT < 0.14) return;
    for (const st of stations) {
        if (e.carry.length >= e.max) break;
        if (boxDist(st.box, e.root.position) < ELF_R + 0.5 && st.pile.length) {
            e.carry.push(st.pile.pop());
            e.pickT = 0;
            break;
        }
    }
}
function deliver(e, dt) {
    e.dropT = (e.dropT || 0) + dt;
    if (e.dropT < 0.12 || !e.carry.length) return;
    if (sled.mode !== 'ready' || sled.load.length + flyers.length >= state.sledCap) return;
    if (boxDist(sled.box, e.root.position) > ELF_R + 0.5) return;
    e.dropT = 0;
    const item = e.carry.pop();
    const to = sledSlot(sled.load.length + flyers.length).add(sled.group.position);
    flyers.push({ mesh: item, from: item.position.clone(), to: to, t: 0, tilt: to.tilt });
}
function updateFlyers(dt) {
    for (let i = flyers.length - 1; i >= 0; i--) {
        const f = flyers[i];
        f.t += dt * 3.2;
        const k = Math.min(1, f.t);
        f.mesh.position.lerpVectors(f.from, f.to, k);
        f.mesh.position.y += Math.sin(k * Math.PI) * 0.8;
        if (k >= 1) {
            flyers.splice(i, 1);
            sled.group.attach(f.mesh);
            if (f.tilt) f.mesh.rotation.set(f.tilt[0], f.tilt[1], f.tilt[2]);
            sled.load.push(f.mesh);
            state.coins += PRODUCTS[f.mesh.userData.type].value * state.turbo;
            state.delivered++;
            if (sled.load.length >= state.sledCap) sledDeparts();
        }
    }
}
function updateHelper(e, dt) {
    let tgt;
    const pos = e.root.position;
    if (e.task === 'toPick') {
        // Theke mit dem wertvollsten Vorrat
        let best = stations[0], bv = -1;
        stations.forEach(function (st) { const v = st.pile.length * PRODUCTS[st.type].value; if (v > bv) { bv = v; best = st; } });
        tgt = best.front.clone().add(best.along.clone().multiplyScalar((e.slot - 1) * 0.5));
        if (Math.hypot(tgt.x - pos.x, tgt.z - pos.z) < 0.3) {
            moveElf(e, 0, 0, dt);
            pickup(e, dt);
            if (e.carry.length >= e.max) e.task = 'toSled';
            return;
        }
    } else {
        tgt = new THREE.Vector3(SLED_X - 0.78, 0, SLED_HOME_Z + (e.slot - 1) * 0.5);
        if (Math.hypot(tgt.x - pos.x, tgt.z - pos.z) < 0.3) {
            moveElf(e, 0, 0, dt);
            deliver(e, dt);
            if (!e.carry.length) e.task = 'toPick';
            return;
        }
    }
    const dx = tgt.x - pos.x, dz = tgt.z - pos.z, len = Math.hypot(dx, dz);
    moveElf(e, dx / len, dz / len, dt);
}

/* ------------------------------------------------------------------ Wald, Lichterketten, Schneefall */
function fixNature(root) {
    root.traverse(function (o) {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
            if (/^Snow/.test(m.name)) m.color.setHex(0xf2f6fc);
            if (m.name === 'Green') m.color.setHex(0x2f6b3a);
            if (m.name === 'DarkGreen') m.color.setHex(0x245530);
            m.roughness = 0.9; m.metalness = 0;
        });
    });
    root.updateMatrixWorld(true);
    return root;
}
function rng(seed) {
    return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}
function plant(name, list) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    N[name].traverse(function (o) {
        if (!o.isMesh) return;
        const im = new THREE.InstancedMesh(o.geometry, o.material, list.length);
        list.forEach(function (t, i) {
            q.setFromAxisAngle(up, t.r);
            p.set(t.x, 0, t.z); sc.setScalar(t.s);
            m.compose(p, q, sc).multiply(o.matrixWorld);
            im.setMatrixAt(i, m);
        });
        im.castShadow = true; im.receiveShadow = true;
        scene.add(im);
    });
}
const CLEARING = { x0: -11.6, x1: 7.4, z0: -6.6, z1: 7.8 };
function forest() {
    const rand = rng(20261224);
    const groups = {}, placed = [];
    function free(x, z, r) {
        if (x > CLEARING.x0 && x < CLEARING.x1 && z > CLEARING.z0 && z < CLEARING.z1) return false;
        if (Math.abs(x - SLED_X) < 1.5) return false;
        return placed.every(function (o) { return Math.hypot(o.x - x, o.z - z) > (o.r + r) * 0.8; });
    }
    function add(name, x, z, s, r) {
        (groups[name] = groups[name] || []).push({ x: x, z: z, s: s, r: rand() * Math.PI * 2 });
        placed.push({ x: x, z: z, r: r });
        if (x > -14 && x < 10 && z > -9 && z < 9) addCircle(x, z, r * 0.45);
    }
    const TREES = ['PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_3', 'PineTree_Snow_4', 'PineTree_Snow_5',
        'PineTree_Snow_2', 'PineTree_Snow_4', 'CommonTree_Snow_1', 'CommonTree_Snow_2', 'CommonTree_Snow_3', 'BirchTree_Snow_1', 'BirchTree_Snow_2'];
    for (let n = 0, tries = 0; n < 220 && tries < 8000; tries++) {
        const x = -26 + rand() * 46, z = -20 + rand() * 34;
        const s = 0.8 + rand() * 0.55;
        if (!free(x, z, s)) continue;
        add(TREES[Math.floor(rand() * TREES.length)], x, z, s, s);
        n++;
    }
    const SMALL = ['Bush_Snow_1', 'Bush_Snow_2', 'Bush_Snow_1', 'Rock_Snow_1', 'Rock_Snow_2', 'Rock_Snow_3', 'TreeStump_Snow', 'WoodLog_Snow'];
    for (let n = 0, tries = 0; n < 60 && tries < 4000; tries++) {
        const edge = Math.floor(rand() * 4), t = rand();
        let x, z;
        if (edge === 0) { x = CLEARING.x0 + t * (CLEARING.x1 - CLEARING.x0); z = CLEARING.z0 - 0.3 - rand(); }
        else if (edge === 1) { x = CLEARING.x0 + t * (CLEARING.x1 - CLEARING.x0); z = CLEARING.z1 + 0.3 + rand(); }
        else if (edge === 2) { x = CLEARING.x0 - 0.3 - rand(); z = CLEARING.z0 + t * (CLEARING.z1 - CLEARING.z0); }
        else { x = CLEARING.x1 + 0.3 + rand(); z = CLEARING.z0 + t * (CLEARING.z1 - CLEARING.z0); }
        const s = 0.55 + rand() * 0.4;
        if (!free(x, z, 0.6 * s)) continue;
        add(SMALL[Math.floor(rand() * SMALL.length)], x, z, s, 0.6 * s);
        n++;
    }
    Object.keys(groups).forEach(function (name) { plant(name, groups[name]); });
}
const fairy = [];
const BULB_COLS = [0xff4040, 0xffd84a, 0x4ade80, 0x60a5fa];
const bulbMats = BULB_COLS.map(function (c) { return new THREE.MeshBasicMaterial({ color: c }); });
const bulbGeo = new THREE.SphereGeometry(0.075, 8, 6);
const wireMat = new THREE.LineBasicMaterial({ color: 0x1f2937 });
function lightString(parent, x0, x1, y, z) {
    // Lichterkette entlang der Dachkante (lokale Koordinaten des Hauses)
    const n = Math.round((x1 - x0) / 0.3), pts = [];
    for (let i = 0; i <= n; i++) {
        const t = i / n, x = x0 + (x1 - x0) * t, yy = y - Math.abs(Math.sin(t * Math.PI * 3)) * 0.1;
        pts.push(new THREE.Vector3(x, yy, z));
        const b = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
        b.position.set(x, yy - 0.06, z);
        parent.add(b);
    }
    parent.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
}
const SNOW_N = 600;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(SNOW_N * 3);
for (let i = 0; i < SNOW_N; i++) { snowPos[i * 3] = (Math.random() - 0.5) * 26; snowPos[i * 3 + 1] = Math.random() * 10; snowPos[i * 3 + 2] = (Math.random() - 0.5) * 26; }
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.08, transparent: true, opacity: 0.9, depthWrite: false }));
scene.add(snow);
const tmpCol = new THREE.Color();
function updateFestive(dt, t) {
    bulbMats.forEach(function (m, i) {
        const k = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.7));
        m.color.copy(tmpCol.setHex(BULB_COLS[i])).multiplyScalar(k);
    });
    for (let i = 0; i < SNOW_N; i++) {
        snowPos[i * 3 + 1] -= dt * (0.6 + (i % 5) * 0.12);
        snowPos[i * 3] += Math.sin(t * 0.8 + i) * dt * 0.15;
        if (snowPos[i * 3 + 1] < 0) snowPos[i * 3 + 1] = 10;
    }
    snowGeo.attributes.position.needsUpdate = true;
    snow.position.set(Math.round(player.root.position.x), 0, Math.round(player.root.position.z));
}

/* ------------------------------------------------------------------ Kopfsteinpflaster */
let cobbleCanvas = null;
function cobbleCanvasMake() {
    // graue Pflastersteine in versetzten Reihen, dunkle Fugen, ein paar Schneeflocken in den Fugen
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    const rand = rng(1212);
    g.fillStyle = '#5b6270';
    g.fillRect(0, 0, 512, 512);
    const rows = 8, rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
        let x = r % 2 ? -rh * 0.5 : 0;
        while (x < 512) {
            const w = rh * (0.85 + rand() * 0.5);
            const shade = 150 + Math.floor(rand() * 50);
            const tint = Math.floor(rand() * 10);
            for (const ox of [-512, 0, 512]) {             // nahtlos kachelbar: über die Ränder hinaus wiederholen
                const bx = x + ox + 3, by = r * rh + 3, bw = w - 6, bh = rh - 6;
                if (bx > 512 || bx + bw < 0) continue;
                g.fillStyle = 'rgb(' + (shade - tint) + ',' + (shade - tint + 3) + ',' + (shade + 8) + ')';
                g.beginPath(); g.roundRect(bx, by, bw, bh, 12); g.fill();
                // leichte Wölbung: heller oben links, dunkler unten rechts
                const grd = g.createLinearGradient(bx, by, bx + bw, by + bh);
                grd.addColorStop(0, 'rgba(255,255,255,0.22)');
                grd.addColorStop(0.5, 'rgba(255,255,255,0)');
                grd.addColorStop(1, 'rgba(0,0,0,0.22)');
                g.fillStyle = grd;
                g.beginPath(); g.roundRect(bx, by, bw, bh, 12); g.fill();
            }
            x += w;
        }
    }
    // Schnee in den Fugen
    g.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 260; i++) {
        const y = Math.floor(rand() * rows) * rh + (rand() < 0.5 ? 1 : rh - 2), x = rand() * 512;
        g.beginPath(); g.ellipse(x, y, 3 + rand() * 9, 1.5 + rand() * 2.5, 0, 0, Math.PI * 2); g.fill();
    }
    return c;
}
function cobbleMat(w, h) {
    if (!cobbleCanvas) cobbleCanvas = cobbleCanvasMake();
    const tex = new THREE.CanvasTexture(cobbleCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(w / 1.4, h / 1.4);                 // ein Texturfeld ≈ 1,4 m
    tex.anisotropy = 4;
    const bump = new THREE.CanvasTexture(cobbleCanvas);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.copy(tex.repeat);
    return new THREE.MeshStandardMaterial({ map: tex, bumpMap: bump, bumpScale: 2.5, roughness: 0.92, metalness: 0 });
}
function paving(x, z, w, h, y, curb) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cobbleMat(w, h));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    if (curb) {
        const cm = new THREE.MeshStandardMaterial({ color: 0xb8bec8, roughness: 0.85 });
        [-1, 1].forEach(function (s) {
            const k = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, h), cm);
            k.position.set(x + s * (w / 2 + 0.07), 0.045, z);
            k.receiveShadow = true;
            scene.add(k);
        });
    }
}

/* ------------------------------------------------------------------ Prunkschlitten */
function buildSled() {
    const g = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: 0xe0aa2a, metalness: 0.85, roughness: 0.28 });
    const red = new THREE.MeshStandardMaterial({ color: 0xb3121b, metalness: 0.1, roughness: 0.35 });
    const velvet = new THREE.MeshStandardMaterial({ color: 0x6d0f1a, roughness: 0.95 });
    // Kufen: gold, vorne zu einer Schnecke eingerollt
    [-0.42, 0.42].forEach(function (x) {
        const pts = [[1.05, 0.14], [0.85, 0.03], [0.3, 0.0], [-0.6, 0.0], [-1.0, 0.08], [-1.22, 0.32], [-1.2, 0.58], [-1.02, 0.66], [-0.9, 0.52], [-1.0, 0.42], [-1.08, 0.5]]
            .map(function (q) { return new THREE.Vector3(x, q[1], q[0]); });
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.035, 8, false), gold);
        g.add(tube);
        [-0.55, 0.0, 0.6].forEach(function (z) {
            const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 8), gold);
            strut.position.set(x, 0.12, z);
            g.add(strut);
        });
    });
    // Schlittenkörper: Seitenprofil mit hoher Rückenlehne und geschwungenem Bug
    const sh = new THREE.Shape();
    sh.moveTo(0.95, 0.22);
    sh.lineTo(-0.7, 0.22);
    sh.quadraticCurveTo(-0.98, 0.26, -0.95, 0.52);
    sh.quadraticCurveTo(-0.92, 0.72, -0.72, 0.66);
    sh.quadraticCurveTo(-0.6, 0.52, -0.4, 0.52);
    sh.lineTo(0.62, 0.52);
    sh.quadraticCurveTo(0.74, 0.54, 0.76, 0.75);
    sh.quadraticCurveTo(0.8, 1.12, 1.02, 1.08);
    sh.quadraticCurveTo(1.1, 0.95, 1.02, 0.7);
    sh.lineTo(0.95, 0.22);
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.84, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 16 }), red);
    // Profil liegt in (x=z-Richtung, y); Extrusion entlang z → in Breitenrichtung drehen
    body.geometry.rotateY(-Math.PI / 2);
    body.geometry.translate(0.42, 0, 0);
    g.add(body);
    // Ladefläche (Samt) und goldene Zierleisten oben an beiden Seiten
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.03, 1.02), velvet);
    deck.position.set(0, 0.54, 0.11);
    g.add(deck);
    const trimPts = [[-0.94, 0.53], [-0.92, 0.7], [-0.72, 0.68], [-0.4, 0.55], [0.62, 0.55], [0.77, 0.78], [0.82, 1.1], [1.02, 1.1]];
    [-0.45, 0.45].forEach(function (x) {
        const curve = new THREE.CatmullRomCurve3(trimPts.map(function (q) { return new THREE.Vector3(x, q[1], q[0]); }));
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.025, 6, false), gold));
        // Zierranke an der Seitenwand
        const sw = new THREE.CatmullRomCurve3([[-0.5, 0.3], [-0.25, 0.42], [0, 0.3], [0.25, 0.42], [0.5, 0.3]].map(function (q) { return new THREE.Vector3(x * 1.07, q[1], q[0]); }));
        g.add(new THREE.Mesh(new THREE.TubeGeometry(sw, 40, 0.015, 6, false), gold));
    });
    // goldener Stern auf der Rückenlehne (zeigt zur Kamera)
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
        const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.07 : 0.16;
        if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r); else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const starM = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.03, bevelEnabled: false }), gold);
    starM.position.set(0, 0.82, 1.08);
    g.add(starM);
    // Laternen vorne
    [-0.4, 0.4].forEach(function (x) {
        const l = prep(T.lantern.clone());
        l.scale.setScalar(0.32);
        l.position.set(x, 0.5, -0.7);
        g.add(l);
    });
    // zwei Rentiere mit echtem Zuggeschirr: Brustblatt, Bauchgurt mit Sattel, Zaumzeug,
    // Zugstränge zum Schlitten, Deichsel dazwischen und Zügel (Maße passend zum Kenney-Rentier,
    // Kopf zeigt nach -z, Rumpf liegt bei z 0.05–0.45)
    const deer = [];
    const strapMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x5b3418, roughness: 0.8 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5330, roughness: 0.7 });
    function tube(points, r, mat, closed) {
        const c = new THREE.CatmullRomCurve3(points.map(function (q) { return new THREE.Vector3(q[0], q[1], q[2]); }), !!closed);
        return new THREE.Mesh(new THREE.TubeGeometry(c, closed ? 40 : 32, r, 6, !!closed), mat);
    }
    function ring(cx, cy, z, rx, ry, r, mat) {
        const pts = [];
        for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z]); }
        return tube(pts, r, mat, true);
    }
    const SLED_FRONT_Z = -1.02;      // Anhängepunkt vorne am Schlitten (Schlitten-Koordinaten)
    const DEER_Z = -2.0;
    [-0.36, 0.36].forEach(function (x) {
        const d = new THREE.Group();
        const r = prep(T.reindeer.clone());
        r.rotation.y = Math.PI;
        d.add(r);
        // Brustblatt um die Brust, an den Seiten nach hinten
        d.add(tube([[0.24, 0.42, 0.3], [0.235, 0.43, 0.14], [0.17, 0.44, 0.05], [0, 0.45, 0.02], [-0.17, 0.44, 0.05], [-0.235, 0.43, 0.14], [-0.24, 0.42, 0.3]], 0.028, strapMat));
        // Bauchgurt um den Rumpf mit kleinem Sattel und Glöckchen obendrauf
        d.add(ring(0, 0.42, 0.3, 0.255, 0.215, 0.024, strapMat));
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.17), strapMat);
        saddle.position.set(0, 0.635, 0.3);
        d.add(saddle);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), gold);
        knob.position.set(0, 0.68, 0.3);
        d.add(knob);
        // Glöckchen am Brustblatt
        [[0.245, 0.38, 0.16], [-0.245, 0.38, 0.16], [0, 0.39, 0.0]].forEach(function (b) {
            const bell = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), gold);
            bell.position.set(b[0], b[1], b[2]);
            d.add(bell);
        });
        // Zaumzeug um die Schnauze
        d.add(ring(0, 0.69, -0.36, 0.115, 0.12, 0.014, strapMat));
        // Zugstränge (Leder) von den Seiten nach hinten zum Schlitten
        const back = SLED_FRONT_Z - DEER_Z;
        [0.25, -0.25].forEach(function (sx) {
            d.add(tube([[sx, 0.42, 0.3], [sx * 1.02, 0.41, 0.6], [sx * 0.85 - x * 0.25, 0.4, back]], 0.014, leather));
        });
        d.position.set(x, 0, DEER_Z);
        g.add(d);
        deer.push(d);
        // Zügel vom Zaumzeug zurück zum Schlitten
        g.add(tube([[x, 0.7, DEER_Z - 0.34], [x * 0.8, 0.88, DEER_Z + 0.4], [x * 0.5, 0.78, -0.72]], 0.006, leather));
    });
    // Deichsel zwischen den Tieren mit goldener Spitze
    g.add(tube([[0, 0.36, SLED_FRONT_Z + 0.05], [0, 0.42, DEER_Z + 0.4], [0, 0.46, DEER_Z - 0.25]], 0.032, wood));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), gold);
    tip.position.set(0, 0.46, DEER_Z - 0.27);
    g.add(tip);
    // Querholz (Ortscheit) vorne am Schlitten, an dem die Stränge hängen
    g.add(tube([[-0.58, 0.4, SLED_FRONT_Z], [0.58, 0.4, SLED_FRONT_Z]], 0.03, wood));
    prep(g);
    return { group: g, deer: deer };
}

/* ------------------------------------------------------------------ Sterne */
function goldStar(r) {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
        const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
        if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: r * 0.25, bevelEnabled: true, bevelSize: r * 0.06, bevelThickness: r * 0.06, bevelSegments: 1 });
    geo.center();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffb300, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.3 }));
    m.castShadow = true;
    spinners.push(m);
    return m;
}
const spinners = [];

/* ------------------------------------------------------------------ Baum auf dem Dorfplatz
   Wächst mit jeder Ausbaustufe (0–15) und wird immer festlicher geschmückt. */
const TREE_X = -2.0, TREE_Z = 2.0, TREE_MAX = 15;
const tree = { level: 0, scale: 0.5, target: 0.5, bounce: 0, group: null, inner: null, baubles: [], lights: [], garlands: [],
    star: null, bigStar: null, glow: null, gifts: [], collider: null, mats: [], fade: 1 };
function treeScaleFor(level) { return 0.5 + level * 0.1; }          // 0.5 → 2.0 (gut 4,5 m hoch)
function buildPlazaTree() {
    const g = new THREE.Group(), inner = new THREE.Group();
    g.position.set(TREE_X, 0, TREE_Z);
    g.add(inner);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b3f1f, roughness: 0.9 });
    const greens = [0x1f6b3a, 0x237a41, 0x2a8a49, 0x31994f].map(function (c) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true }); });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.9, flatShading: true });
    tree.mats.push(trunkMat, snowMat); greens.forEach(function (m) { tree.mats.push(m); });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.4, 8), trunkMat);
    trunk.position.y = 0.2;
    inner.add(trunk);
    // vier Etagen, jede ein Kegel mit Schneehaube an der Spitze
    const tiers = [[0.78, 0.85, 0.3], [0.62, 0.75, 0.75], [0.46, 0.65, 1.15], [0.3, 0.55, 1.5]];
    tiers.forEach(function (t, i) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(t[0], t[1], 10), greens[i]);
        cone.position.y = t[2] + t[1] / 2;
        cone.rotation.y = i * 0.3;
        inner.add(cone);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(t[0] * 0.42, t[1] * 0.4, 10), snowMat);
        cap.position.y = t[2] + t[1] * 0.82;
        cap.rotation.y = i * 0.3;
        inner.add(cap);
    });
    const top = 2.05;
    // Hilfsfunktion: Punkt auf der Außenhaut des Baumes in Höhe h (0 = unten, 1 = Spitze)
    function surface(h, a, out) {
        const y = 0.3 + h * (top - 0.3);
        const r = (0.78 * (1 - h) + 0.05) * (out || 1.02);
        return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    }
    // Kugeln: werden nach und nach sichtbar
    const rand = rng(424242);
    const baubleCols = [0xd62828, 0xf2b705, 0x2563eb, 0xe5e7eb, 0xc026d3, 0xd62828, 0xf2b705];
    for (let i = 0; i < 48; i++) {
        const c = baubleCols[i % baubleCols.length];
        const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.15, metalness: 0.5, roughness: 0.25 });
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.055 + rand() * 0.02, 10, 8), m);
        b.position.copy(surface(0.05 + rand() * 0.8, rand() * Math.PI * 2, 0.92));
        b.visible = false;
        b.userData.phase = rand() * 6;
        inner.add(b);
        tree.baubles.push(b);
    }
    // Girlanden als Spirale um den Baum
    function spiral(turns, phase, r, mat) {
        const pts = [];
        for (let i = 0; i <= 90; i++) { const h = 0.12 + i / 90 * 0.74; pts.push(surface(h, phase + h * turns * Math.PI * 2, 0.97)); }
        const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, r, 6, false), mat);
        m.visible = false;
        inner.add(m);
        return m;
    }
    tree.garlands.push(spiral(3.2, 0, 0.026, new THREE.MeshStandardMaterial({ color: 0xf6c544, emissive: 0x6b4a00, emissiveIntensity: 0.4, metalness: 0.8, roughness: 0.3 })));
    tree.garlands.push(spiral(2.6, Math.PI, 0.022, new THREE.MeshStandardMaterial({ color: 0xc81e1e, emissive: 0x400000, emissiveIntensity: 0.4, metalness: 0.4, roughness: 0.4 })));
    // Lichterkette: kleine leuchtende Punkte auf einer weiteren Spirale
    const lightCols = [0xfff1b8, 0xffd27a, 0xffb4b4, 0xb4e0ff];
    for (let i = 0; i < 70; i++) {
        const h = 0.03 + i / 70 * 0.86;
        const m = new THREE.MeshBasicMaterial({ color: lightCols[i % lightCols.length] });
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), m);
        l.position.copy(surface(h, 1.3 + h * 4.2 * Math.PI * 2, 1.0));
        l.visible = false;
        l.userData.base = new THREE.Color(lightCols[i % lightCols.length]);
        inner.add(l);
        tree.lights.push(l);
    }
    // kleiner Stern, später großer Stern auf der Spitze
    tree.star = goldStar(0.13);
    tree.star.position.y = top + 0.12;
    tree.star.visible = false;
    inner.add(tree.star);
    tree.bigStar = goldStar(0.26);
    tree.bigStar.material.emissiveIntensity = 1.3;
    tree.bigStar.position.y = top + 0.22;
    tree.bigStar.visible = false;
    inner.add(tree.bigStar);
    // warmes Licht im Baum
    tree.glow = new THREE.PointLight(0xffc970, 0, 7, 1.8);
    tree.glow.position.y = 1.1;
    inner.add(tree.glow);
    // Geschenke unter dem Baum (eigene Gruppe, wachsen nicht mit)
    const giftNames = ['present-a-cube', 'present-b-round', 'present-a-rectangle', 'present-b-cube', 'present-a-round', 'present-b-rectangle', 'present-a-cube', 'present-b-round'];
    giftNames.forEach(function (n, i) {
        const a = i / giftNames.length * Math.PI * 2 + 0.4;
        const o = prep(T[n].clone());
        o.scale.setScalar(0.55 + (i % 3) * 0.08);
        o.rotation.y = a * 2;
        o.userData.a = a;
        o.visible = false;
        g.add(o);
        tree.gifts.push(o);
    });
    prep(inner);
    tree.group = g; tree.inner = inner;
    scene.add(g);
    tree.collider = addCircle(TREE_X, TREE_Z, 0.5);
    // alle Materialien des Baumes (inkl. Schmuck) können durchscheinend werden
    tree.mats = [];
    inner.traverse(function (o) { if (o.isMesh && tree.mats.indexOf(o.material) < 0) tree.mats.push(o.material); });
    tree.mats.forEach(function (m) { m.transparent = true; });
    setTreeLevel(0, false);
}
function setTreeLevel(level, animate) {
    if (!tree.group) return;
    tree.level = level;
    tree.target = treeScaleFor(level);
    if (!animate) tree.scale = tree.target; else tree.bounce = 1;
    const f = level / TREE_MAX;
    const nB = level === 0 ? 0 : Math.round(6 + f * (tree.baubles.length - 6));
    tree.baubles.forEach(function (b, i) { b.visible = i < nB; });
    tree.garlands[0].visible = level >= 3;
    tree.garlands[1].visible = level >= 8;
    const nL = level < 5 ? 0 : Math.round(18 + (level - 5) / (TREE_MAX - 5) * (tree.lights.length - 18));
    tree.lights.forEach(function (l, i) { l.visible = i < nL; });
    tree.star.visible = level >= 12 && level < TREE_MAX;
    tree.bigStar.visible = level >= TREE_MAX;
    tree.glow.intensity = level < 1 ? 0 : 2 + f * 18 + (level >= TREE_MAX ? 14 : 0);
    const nG = Math.floor(level / 2);
    tree.gifts.forEach(function (o, i) { o.visible = i < nG; });
}
function updatePlazaTree(dt, t) {
    if (!tree.group) return;
    // federndes Wachsen
    tree.scale += (tree.target - tree.scale) * Math.min(1, dt * 2.5);
    tree.bounce = Math.max(0, tree.bounce - dt * 1.5);
    const k = tree.scale * (1 + Math.sin(tree.bounce * 14) * 0.06 * tree.bounce);
    tree.inner.scale.set(k, k * (1 + Math.sin(tree.bounce * 14 + 1) * 0.04 * tree.bounce), k);
    // sanftes Wiegen
    tree.inner.rotation.z = Math.sin(t * 0.7) * 0.012;
    tree.inner.rotation.x = Math.sin(t * 0.53 + 1) * 0.01;
    // Kugeln glimmen, Lichter laufen
    tree.baubles.forEach(function (b) { if (b.visible) b.material.emissiveIntensity = 0.12 + 0.18 * (0.5 + 0.5 * Math.sin(t * 2 + b.userData.phase)); });
    tree.lights.forEach(function (l, i) {
        if (!l.visible) return;
        const w = 0.45 + 0.55 * Math.max(0, Math.sin(t * 3 - i * 0.45));
        l.material.color.copy(l.userData.base).multiplyScalar(w);
    });
    if (tree.glow.intensity > 0) tree.glow.intensity += ((tree.level < 1 ? 0 : 2 + tree.level / TREE_MAX * 18 + (tree.level >= TREE_MAX ? 14 : 0)) * (0.9 + 0.1 * Math.sin(t * 1.7)) - tree.glow.intensity) * Math.min(1, dt * 3);
    // Geschenke im Kreis unter dem Baum, Abstand wächst mit dem Baum
    tree.gifts.forEach(function (o) { const r = 0.62 * tree.scale + 0.15; o.position.set(Math.cos(o.userData.a) * r, 0, Math.sin(o.userData.a) * r); });
    tree.collider.r = 0.62 * tree.scale;
    // Steht der Elf hinter dem Baum (von der Kamera aus gesehen), wird der Baum durchscheinend
    const p = player.root.position;
    const dirX = CAM_OFF.x, dirZ = CAM_OFF.z, len = Math.hypot(dirX, dirZ);
    const ux = dirX / len, uz = dirZ / len;
    const tx = TREE_X - p.x, tz = TREE_Z - p.z;
    const along = tx * ux + tz * uz, perp = Math.abs(tx * uz - tz * ux);
    const rayH = 0.7 + along * (CAM_OFF.y / len);
    const hidden = along > 0 && perp < 0.8 * tree.scale + 0.35 && rayH < 2.1 * tree.scale;
    tree.fade += ((hidden ? 0.3 : 1) - tree.fade) * Math.min(1, dt * 6);
    tree.mats.forEach(function (m) { m.opacity = tree.fade; m.depthWrite = tree.fade > 0.95; });
}

/* ------------------------------------------------------------------ Aufbau */
function build() {
    // gepflasterte Straße für den Schlitten, Dorfstraße vor den Häusern und Dorfplatz
    paving(SLED_X, 0, 2.4, 80, 0.010, true);                       // Schlittenstraße mit Bordstein
    paving(-1.6, -1.0, 12.4, 1.9, 0.007);                           // Dorfstraße vor den Theken
    paving(-6.55, 0.3, 1.7, 2.7, 0.005);                            // Abzweig zur Großen-Geschenke-Halle
    paving(SLED_X - 1.55, 0.4, 1.0, 3.0, 0.006);                    // Anschluss zur Ladestelle
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(2.9, 48), cobbleMat(5.8, 5.8));
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(TREE_X, 0.003, TREE_Z);
    plaza.receiveShadow = true;
    scene.add(plaza);

    // großer geschmückter Baum in der Dorfmitte mit Geschenken drunter
    put('tree-decorated-snow', 2.95, -6.0, 0.3, 1.45);
    [['present-a-cube', 3.45, -5.1], ['present-b-round', 2.55, -5.15], ['present-a-rectangle', 3.0, -4.95]].forEach(function (q, k) { put(q[0], q[1], q[2], k, 0.6); });
    // Deko an der Lichtung
    put('snowman', -7.0, 4.2, 0.5, 0.85); put('snowman', 3.0, 4.6, -0.6, 0.75);
    put('tree-decorated-snow', -10.6, -4.6, 0.8, 1.1);
    [-4.3, -1.8, 3.2, 5.7].forEach(function (z) { put('lantern', SLED_X - 1.45, z); });
    put('lantern', -6.6, 2.0); put('lantern', 0.6, 2.6);
    put('candy-cane-red', -4.6, 4.6); put('candy-cane-red', 0.4, 4.8);

    // Häuser: das erste steht schon, die anderen sind Bauplätze
    HOUSES.forEach(function (h, i) { if (i === 0) openHouse(h, false); else plotFor(h); });

    // Prunkschlitten mit zwei Rentieren an der Straße
    const ps = buildSled();
    ps.group.position.set(SLED_X, 0, SLED_HOME_Z);
    scene.add(ps.group);
    const box = addBox(SLED_X - 0.6, SLED_HOME_Z - 2.75, SLED_X + 0.6, SLED_HOME_Z + 1.1);
    sled = { box: box, load: [], group: ps.group, deer: ps.deer, mode: 'ready' };

    forest();
    player = makeElf(-1.0, -0.6, false);

    function housePad(i, cost) {
        const h = HOUSES[i];
        return makePad({ x: h.x, z: h.z, cost: cost, icon: h.icon, msg: h.icon + ' ' + h.name + ' eröffnet!',
            onUnlock: function (silent) { openHouse(h, !silent); } });
    }
    function helperPad(x, z, cost) {
        return makePad({ x: x, z: z, cost: cost, icon: '🧝', msg: '🧝 Ein Helfer-Elf packt mit an!',
            onUnlock: function (silent) { const e = makeElf(x, z, true); if (!silent) e.cheer = 1; } });
    }
    function upgradePad(i, cost) {
        // Ausbaustufe 2: schnellere Herstellung, größerer Vorrat, goldener Stern auf dem Dach
        const h = HOUSES[i];
        const p = localToWorld(h, -1.8, 2.1);
        return makePad({ x: p.x, z: p.z, cost: cost, icon: '⭐', msg: '⭐ ' + h.name + ' ausgebaut – schneller!',
            onUnlock: function () {
                const st = stations.find(function (q) { return q.house === h; });
                if (!st) return;
                st.level = 2; st.rate *= 0.55; st.max = 18;
                const star = goldStar(0.32);
                star.position.set(0, S + 1.18, 0);
                st.group.add(star);
            } });
    }
    helperPad(0.4, 0.4, 40);
    housePad(1, 150);
    upgradePad(0, 250);
    helperPad(-4.4, -0.6, 400);
    housePad(2, 700);
    makePad({ x: SLED_X - 1.65, z: 2.5, cost: 1000, icon: '🛷', msg: '🛷 Großer Schlitten – doppelte Ladung!',
        onUnlock: function () { state.sledCap = 28; } });
    upgradePad(1, 1300);
    helperPad(1.6, -0.6, 1700);
    housePad(3, 2500);
    upgradePad(2, 3200);
    helperPad(0.7, 1.5, 4000);
    makePad({ x: SLED_X - 1.65, z: -2.9, cost: 5500, icon: '🦌', msg: '🦌 Rentier-Turbo: doppelte Plätzchen!',
        onUnlock: function () { state.turbo = 2; } });
    upgradePad(3, 7000);
    helperPad(-5.2, 1.7, 8500);
    makePad({ x: TREE_X, z: TREE_Z + 2.35, cost: 12000, icon: '🌟', msg: '🌟 Der Weihnachtsstern leuchtet über dem Dorf!',
        onUnlock: function () { } });
    buildPlazaTree();
    activatePad(pads[0]);
    // gespeichertes Dorf wiederherstellen
    const sv = loadSave();
    if (sv) {
        for (let i = 0; i < Math.min(sv.done || 0, pads.length); i++) unlock(pads[i], true);
        state.coins = sv.coins || 0;
        state.delivered = sv.delivered || 0;
        const cur = pads.find(function (p) { return p.active; });
        if (cur && sv.paid) { cur.paid = Math.min(cur.cost - 1, sv.paid); padTexture(cur); }
        if (sv.done || sv.delivered) {
            document.getElementById('startBtn').textContent = 'Weiterbauen 🏘️';
            document.getElementById('resetBtn').hidden = false;
        }
    }
}

/* ------------------------------------------------------------------ Schleife */
const clock = new THREE.Clock();
const camPos = new THREE.Vector3();
function loop() {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    stations.forEach(function (st) {
        st.timer += dt;
        if (st.timer >= st.rate && st.pile.length < st.max) {
            st.timer = 0;
            const p = productMesh(st.type);
            const spot = stationSlot(st, st.pile.length);
            p.position.copy(spot);
            p.rotation.set(spot.tilt[0], spot.tilt[1], spot.tilt[2]);
            st.pile.push(p);
        }
    });
    const k = keyInput();
    moveElf(player, k ? k.x : input.x, k ? k.z : input.z, dt);
    pickup(player, dt);
    deliver(player, dt);
    elves.forEach(function (e) {
        e.cheer = Math.max(0, e.cheer - dt);
        if (e.helper) updateHelper(e, dt);
        e.mixer.update(dt);
    });
    updateFlyers(dt);
    updatePads(dt);
    updateGrows(dt);
    updateSled(dt, t);
    updateFestive(dt, t);
    // Sterne zeigen zur Kamera und wiegen sich nur leicht (von der Seite sähen sie wie Balken aus)
    const camYaw = Math.atan2(CAM_OFF.x, CAM_OFF.z);
    spinners.forEach(function (m, i) { m.rotation.y = camYaw - (m.parent ? m.parent.rotation.y : 0) + Math.sin(t * 1.1 + i) * 0.45; });
    updatePlazaTree(dt, t);
    camPos.copy(player.root.position).add(CAM_OFF);
    camera.position.lerp(camPos, Math.min(1, dt * 4));
    camera.lookAt(camera.position.x - CAM_OFF.x, 0.3, camera.position.z - CAM_OFF.z);
    sun.position.set(player.root.position.x + 4, 10, player.root.position.z + 5);
    sun.target.position.copy(player.root.position);
    hud();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
}

Promise.all([load('assets/3d/elf.glb')]
    .concat(KENNEY.map(function (n) { return load('assets/3d/kenney/' + n + '.glb'); }))
    .concat(NATURE.map(function (n) { return load('assets/3d/nature/' + n + '.glb'); })))
    .then(function (res) {
        elfGltf = res[0];
        KENNEY.forEach(function (n, i) { T[n] = res[1 + i].scene; });
        NATURE.forEach(function (n, i) { N[n] = fixNature(res[1 + KENNEY.length + i].scene); });
        build();
        camera.position.copy(player.root.position).add(CAM_OFF);
        document.getElementById('loading').remove();
        loop();
    })
    .catch(function (err) {
        document.getElementById('loading').textContent = 'Fehler beim Laden: ' + err.message;
        console.error(err);
    });

document.getElementById('startBtn').addEventListener('click', function () {
    started = true;
    document.getElementById('startModal').classList.remove('open');
});
document.getElementById('resetBtn').addEventListener('click', function () {
    resetting = true;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* optional */ }
    location.reload();
});

// Test-Hook
window.__werkstatt = {
    state: state, get player() { return player; }, stations: stations, pads: pads, elves: elves, input: input,
    get sled() { return sled && { mode: sled.mode, load: sled.load.length, z: +sled.group.position.z.toFixed(1) }; },
    houses: HOUSES, start: function () { document.getElementById('startBtn').click(); },
    treeLevel: function (l) { setTreeLevel(l, true); }
};
