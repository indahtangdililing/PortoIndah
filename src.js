import { WebGLRenderer, Scene, PerspectiveCamera, Color, TextureLoader, SRGBColorSpace, MeshBasicMaterial, MeshLambertMaterial, DoubleSide, HemisphereLight, DirectionalLight, Group, Raycaster, Vector2, Vector3, PlaneGeometry, Mesh, RingGeometry, CircleGeometry, LinearMipmapLinearFilter, MathUtils, Quaternion, Matrix4 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { furnish } from './scenes.js'; import { hide, EGGS } from './eggs.js'; import { openPanel, isOpen, moving as cardMoves } from './panels.js'; import { advance, busy } from './tween.js'; import { h, torn } from './dom.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

const { PI, sin, cos, min, max, abs, hypot, atan2, exp } = Math, $ = s => document.querySelector(s);
const canvas = $('#c'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, Q = new URLSearchParams(location.search);
const EYE = 1.52, SPEED = 1.75, R = 0.2, HEAD = 1;               // HEAD: the layer only the mirror sees

/* ---------- Scene ---------- */
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let ratio = min(devicePixelRatio, 1.75);
const scene = new Scene(); scene.background = new Color('#e6f0f5');
const camera = new PerspectiveCamera(62, 1, 0.03, 30); camera.rotation.order = 'YXZ';
const me = { x: 0.9, z: 0.55, yaw: 1.05, pitch: -0.08, tyaw: 1.05, tpitch: -0.08, path: [], step: 0, swing: 0, talk: 0, talkTo: 0 };
let dirty = true, frames = 0;
function size() {
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 0.8 ? 76 : 62; camera.updateProjectionMatrix(); mirror.getRenderTarget().setSize(Math.round(innerWidth * ratio * 0.9), Math.round(innerHeight * ratio * 0.9)); dirty = true;
}
addEventListener('resize', size);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl = new TextureLoader();
const room = new Group(), avatar = new Group(), parts = {}, solid = []; scene.add(room, avatar);
let content = null, arrive = null, S = {}, eggs = null; const byName = {};
async function getContent() {
  try { const r = await fetch('/api/site', { signal: AbortSignal.timeout(5000) }); if (r.status === 200) { const d = (await r.json()).data; if (d?.projects) return d; } } catch { /* the content that came with the site is used instead */ }
  return (await fetch('/content.json')).json();
}
async function open() {
  const asked = getContent();
  const [r, a] = await Promise.all([loader.loadAsync('room.glb'), loader.loadAsync('avatar.glb')]), mats = {};
  await Promise.all('floor shell desk closet bed things kitchen inside'.split(' ').map(async g => {
    const t = await tl.loadAsync(`${g}.webp`); t.colorSpace = SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.minFilter = LinearMipmapLinearFilter;
    mats[g] = new MeshBasicMaterial({ map: t, side: DoubleSide }); if (g === 'inside') mats[g].color.setScalar(1.28);
  }));
  r.scene.updateMatrixWorld(true);
  r.scene.traverse(o => { if (o.isMesh) { const n = (o.name || o.parent.name).split('_'); o.material = mats[n[0]]; o.userData.id = n[0] === 'inside' || /^door/.test(n[1]) ? 'closet' : n[1] || null; byName[(o.name || o.parent.name)] = o; o.matrixAutoUpdate = false; solid.push(o); } });
  room.add(r.scene);
  a.scene.traverse(o => { if (o.isMesh) { const m = o.material; o.material = new MeshLambertMaterial({ color: m.color }); } });
  for (const n of ['body', 'head', 'armL', 'armR', 'thighL', 'thighR', 'shinL', 'shinR']) parts[n] = a.scene.getObjectByName(n);
  avatar.add(a.scene);
  for (const s of 'LR') parts['thigh' + s].attach(parts['shin' + s]);
  parts.head.traverse(o => o.layers.set(HEAD));
  // the figure is the only thing lit live; the colours follow the baked daylight: windows at +z, warm floor
  const sky = new HemisphereLight('#ffffff', '#d3cbc6', 4.0), sun = new DirectionalLight('#fff6ec', 0.7); sun.position.set(0.8, 1.6, 2.4); scene.add(sky, sun);
  [sky, sun].forEach(l => l.layers.enable(HEAD));
  [content] = await Promise.all([asked, document.fonts.load('62px "Young Serif"').catch(() => {}), document.fonts.load('600 34px "Hanken Grotesk"').catch(() => {})]); S = furnish({ room, solid, content, tl, touch: () => { dirty = true; }, named: n => byName[n], me, warm: t => renderer.initTexture(t) }); byName.desk_cv.visible = false; solid.splice(solid.indexOf(byName.desk_cv), 1); eggs = hide({ room, scene, camera, S, D: content, go, open: card });
  scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.map) renderer.initTexture(m.map); }); // everything is on the graphics card before the door opens
  pose(0); size(); await renderer.compileAsync(scene, camera); const id = location.hash.slice(1); if (PLACES[id]) go(id); else if (!Q.has('room')) { await Promise.race([S.face, new Promise(r => setTimeout(r, 3000))]); hello(); } $('#load').classList.add('off'); requestAnimationFrame(tick); window.ready = true;
}

/* ---------- Mirror ---------- */
const mirror = new Reflector(new PlaneGeometry(0.55, 1.4), { color: 0x858a88, multisample: 4 });
mirror.position.set(-2.4735, 1.37, -1.86); mirror.rotation.y = PI / 2; scene.add(mirror);
mirror.getReflectionCamera(camera).layers.enable(HEAD); size();

/* ---------- Walking ---------- */
// furniture as boxes on the floor: x0, z0, x1, z1
const WALLS = [[-2.5, -0.95, -1.62, 1.42], [0.18, -2.5, 2.5, -1.16], [1.72, -1.2, 2.5, 0.1], [-0.66, 1.94, 0.76, 2.5], [-2.45, 1.98, -1.32, 2.5], [-1.42, 0.7, -0.88, 1.26], [0.42, -1.2, 0.84, -0.88], [-0.86, -2.5, -0.44, -2.05], [-2.42, -1.3, -2.06, -0.95], [0.2, 0.76, 0.52, 1.14]];
const free = (x, z) => abs(x) < 2.5 - R && abs(z) < 2.5 - R && !WALLS.some(([a, b, c, d]) => x > a - R && x < c + R && z > b - R && z < d + R);
const N = 50, cell = v => min(N - 1, max(0, Math.floor((v + 2.5) / 0.1))), at = i => (i + 0.5) * 0.1 - 2.5;
const open_ = Array.from({ length: N * N }, (_, i) => free(at(i % N), at(Math.floor(i / N))));
const clearLine = (a, b) => { const d = hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 0.04); for (let i = 0; i <= n; i++) if (!free(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
function nearest(x, z) { let best = null, bd = 1e9; open_.forEach((o, i) => { if (!o) return; const d = hypot(at(i % N) - x, at(Math.floor(i / N)) - z); if (d < bd) { bd = d; best = i; } }); return best; }
function route(x, z) {
  const goal = free(x, z) ? [x, z] : null, s = nearest(me.x, me.z), g = nearest(x, z), from = new Int32Array(N * N).fill(-1), q = [s]; from[s] = s;
  if (goal && clearLine([me.x, me.z], goal)) return [goal];
  for (let h = 0; h < q.length && from[g] < 0; h++) { const c = q[h], cx = c % N, cz = Math.floor(c / N);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const X = cx + dx, Z = cz + dz, k = Z * N + X; if (X < 0 || Z < 0 || X >= N || Z >= N || from[k] >= 0 || !open_[k] || (dx && dz && !(open_[cz * N + X] && open_[Z * N + cx]))) continue; from[k] = c; q.push(k); } }
  if (from[g] < 0) return [];
  const p = [goal || [at(g % N), at(Math.floor(g / N))]]; for (let c = g; c !== s; c = from[c]) p.unshift([at(c % N), at(Math.floor(c / N))]);
  const out = []; let a = [me.x, me.z], i = 0; while (i < p.length) { let j = p.length - 1; while (j > i && !clearLine(a, p[j])) j--; out.push(a = p[j]); i = j + 1; } return out;
}
const angle = a => atan2(sin(a), cos(a));
function face(x, y, z, fx = me.x, fz = me.z) { const dx = x - fx, dz = z - fz; me.tyaw = me.yaw + angle(atan2(-dx, -dz) - me.yaw); me.tpitch = atan2(y - EYE, hypot(dx, dz)); }

/* ---------- Places ---------- */
const PLACES = {
  mirror: ['About me', [-1.72, -1.86], [-2.47, 1.42, -1.86]], projects: ['Projects', [-1.38, 0.34], [-2.15, 1.0, 0.36]], experience: ['Work', [-1.05, 0.3], [-2.47, 1.9, 0.33]], closet: ['Skills', [0.62, -0.5], [1.9, 1.35, -0.5]],
  papers: ['Papers', [0.0, -1.0], [0.72, 1.85, -2.4]], books: ['Books', [-0.62, 1.15], [-1.8, 0.4, 2.14]], contact: ['Contact', [-1.38, -0.2], [-1.86, 0.8, -0.2]], phone: ['Send an email', [-1.38, -0.5], [-2.06, 0.88, -0.56]], dart: ['Darts', [1.0, -0.9], [2.44, 1.9, -1.98]], photos: ['Gallery', [-1.33, 1.66], [-2.44, 1.55, 1.93]], about: ['About me', [-1.72, -1.86], [-2.47, 1.42, -1.86]] };
let after = null;
function go(id) {
  if (id === 'about') id = 'mirror'; if (F.id === id) return; const [, p, l] = PLACES[id]; leave(true); me.path = route(...p); const e = me.path.at(-1) || [me.x, me.z]; let d = 0, q = [me.x, me.z]; for (const w of me.path) { d += hypot(w[0] - q[0], w[1] - q[1]); q = w; } me.hurry = max(1, d / 1.1 / SPEED); after = l; arrive = id; mark(id);
  if (still) { [me.x, me.z] = e; me.path = []; face(...l); me.yaw = me.tyaw; me.pitch = me.tpitch; after = null; } hint(); dirty = true;
}

/* ---------- Standing in front of something: the camera leaves the body and lines up with it ---------- */
const F = { id: null, place: null, stops: [], i: 0, pose: null, fly: null, ready: false }, stage = $('#stage'), M4 = new Matrix4(), soft = k => k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
const tall = () => innerWidth / innerHeight < 0.8, half = () => Math.tan(camera.fov * PI / 360);
const usable = () => { const many = F.stops.length > 1, low = tall(); return { w: innerWidth - (many && !low ? 148 : 28), h: innerHeight - 24 - ($('nav').offsetHeight + 28) - (low ? 50 : 0) - (many && low ? 56 : 0), top: 16 + (low ? 50 : 0) }; };
function fit(p) { // straight on, as large as the free part of the window allows
  if (p.pose) return p.pose(); const U = usable(), k = min(p.w ? U.w / p.w : 1e9, p.h ? U.h / p.h : 1e9, p.most ? p.most / p.w : 1e9), d = innerHeight / 2 / half() / k, mid = U.top + U.h / 2 - innerHeight / 2, right = new Vector3().crossVectors(p.u, p.n);
  return { p: p.c.clone().addScaledVector(p.n, d).addScaledVector(p.u, mid / k), q: new Quaternion().setFromRotationMatrix(M4.makeBasis(right, p.u, p.n)) };
}
const T3 = new Vector3(), px = p => { T3.copy(p).project(camera); return [(T3.x + 1) * innerWidth / 2, (1 - T3.y) * innerHeight / 2]; };
function rect(s) { const right = new Vector3().crossVectors(s.u, s.n), a = px(s.c.clone().addScaledVector(right, -s.w / 2).addScaledVector(s.u, s.h / 2)), b = px(s.c.clone().addScaledVector(right, s.w / 2).addScaledVector(s.u, -s.h / 2)); return [a[0], a[1], b[0] - a[0], b[1] - a[1]]; }
function fly(to, ms, done, delay = 0) { F.fly = { p: camera.position.clone(), q: camera.quaternion.clone(), to, t: performance.now() + (still ? 0 : delay), ms: still ? 1 : ms, done }; F.ready = false; dirty = true; }
/** whatever lies on the picture fades before the camera moves; returns how long to wait */
function wipe() { const old = [...stage.children].filter(e => !e.matches('.sr')); stage.querySelectorAll(':scope > .sr').forEach(e => e.remove()); label(null); if (!old.length) return 0; old.forEach(e => { e.classList.add('bye'); e.inert = true; }); setTimeout(() => old.forEach(e => e.remove()), still ? 0 : 240); return old.some(e => e.matches('.surface, .bubble')) ? 190 : 0; }
function label(text, x, y) { const t = $('#tip'); t.classList.toggle('on', !!text); if (text) { t.firstElementChild.textContent = text; t.style.left = `${x}px`; t.style.top = `${y}px`; } }
const card = (id, from) => openPanel(id, content, { rect: from, go, onclose: () => { if (F.id) leave(); else canvas.focus({ preventScroll: true }); } });
const ctx = { camera, hint: t => eggs[t ? 'say' : 'hush'](t, 4000), stage, px, rect, usable, tall, label, open: (id, r) => { if (F.id === id) card(id, r); }, leave: () => leave() };
function enter(id) { F.id = id; F.place = S[id]; F.stops = F.place.stops(tall()); F.i = 0; F.shape = tall(); eggs.near(true); document.body.classList.add('near'); if (id !== 'dart') history.replaceState(null, '', '#' + id); mark(id); F.place.before?.(); step(0, 1050); }
function step(i, ms = 700) { F.place.moved?.(); F.i = i; const wait = wipe(); F.pose = fit(F.stops[i]); buttons(); fly(() => F.pose, ms, settle, wait); }
function settle() { F.ready = true; camera.updateMatrixWorld(); F.place.arrive(F.i, ctx); const first = stage.querySelector(':scope > .sr:not(.bye)'); if (first && !isOpen()) { first.tabIndex = -1; first.focus({ preventScroll: true }); } }
function buttons() {
  const n = F.stops.length, bar = $('#ways'), side = $('#sides'), b = (cls, name, text, i, off) => h('button', { type: 'button', class: cls, 'aria-label': name, disabled: off, onclick: () => step(i) }, h('span', {}, text));
  if (!bar.firstChild) { bar.append(h('button', { type: 'button', class: 'back', onclick: () => leave() }, h('span', {}, 'Back to the room'))); torn(bar.firstChild, 3); } bar.classList.add('on'); bar.inert = false;
  side.replaceChildren(...(n > 1 ? [b('prev', 'Previous', '‹', F.i - 1, F.i === 0), b('next', 'Next', '›', F.i + 1, F.i === n - 1)] : [])); [...side.children].forEach((e, i) => torn(e, i + 9));
}
/** the first thing a visitor sees: the portrait on the wall and a welcome; the button steps back into the room */
function hello() {
  const FW = 0.62, FH = 0.76, C = new Vector3(-0.72, 2.03, -2.4645), pose = () => { const W = innerWidth, H = innerHeight, k = tall() ? min(H * 0.52 / FH, W * 0.8 / FW) : min(H * 0.8 / FH, W * 0.4 / FW), d = H / 2 / half() / k, ox = tall() ? 0 : -W * 0.23, oy = tall() ? H * 0.17 : 0; return { p: new Vector3(C.x - ox / k, C.y - oy / k, C.z + d), q: new Quaternion() }; };
  F.id = 'hello'; F.stops = [{ pose }]; F.i = 0; F.shape = tall(); F.pose = pose(); document.body.classList.add('hello'); $('nav').inert = true;
  F.place = { ms: 2200, arrive() { const go = h('button', { type: 'button', class: 'start', onclick: () => leave() }, h('span', {}, 'Start exploring')), t = h('h1', { tabindex: '-1' }, 'Welcome to my room'); stage.append(h('section', { class: 'welcome' }, t, go)); torn(go, 6); t.focus({ preventScroll: true }); }, depart() { document.body.classList.remove('hello'); $('nav').inert = false; } };
  F.ready = true; F.place.arrive(); dirty = true;
}
function leave(quick) {
  if (!F.id) return; const wait = wipe(), ms = F.place.ms || 850; F.place.depart(); F.id = F.place = null; eggs.near(false); document.body.classList.remove('near'); $('#ways').classList.remove('on'); $('#ways').inert = true; $('#sides').replaceChildren(); history.replaceState(null, '', location.pathname + location.search); mark(null);
  fly(() => null, quick === true ? 600 : ms, () => { F.fly = null; }, wait); if (quick !== true) canvas.focus({ preventScroll: true });
}
let later = 0; addEventListener('resize', () => { if (!F.id) return; if (tall() !== F.shape && F.id !== 'hello') { leave(); return; } F.pose = fit(F.stops[F.i]); if (!F.ready) return; clearTimeout(later); later = setTimeout(() => { if (!F.id || isOpen()) return; if (F.id === 'mirror') F.place.depart(); stage.replaceChildren(); fly(() => F.pose, 1, settle); }, 160); });

const nav = $('nav div'), mark = id => nav.querySelectorAll('button').forEach(b => { if (b.dataset.id !== id) return b.removeAttribute('aria-current'); b.setAttribute('aria-current', 'true'); nav.scrollTo({ left: b.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' }); });
for (const id of ['mirror', 'projects', 'experience', 'closet', 'contact']) nav.append(h('button', { type: 'button', 'data-id': id, onclick: () => go(id) }, h('span', {}, PLACES[id][0])));
torn($('nav'), 1); torn($('#help'), 2); torn($('#tip'), 5); $('#ways').inert = true;
if (matchMedia('(pointer: coarse)').matches) $('#help').textContent = 'Drag to look. Tap the floor to walk.';
const hint = () => $('#help').classList.add('off');

/* ---------- Input ---------- */
const keys = new Set(), MOVE = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr' };
addEventListener('keydown', e => { if (isOpen()) return; if (e.key === 'Escape' && F.id && !e.defaultPrevented) { if (!F.place.back?.()) leave(); return; } if (F.id) { if (F.place.back && /^Arrow(Left|Right)$/.test(e.code)) { const b = stage.querySelector(e.code === 'ArrowRight' ? '.turn.next' : '.turn.prev'); if (b) { b.click(); return; } } if (F.ready && F.stops.length > 1 && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) { const i = F.i + (e.code === 'ArrowRight' ? 1 : -1); if (F.stops[i]) step(i); } return; } if (MOVE[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) { keys.add(MOVE[e.code]); me.path = []; after = arrive = null; hint(); dirty = true; e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(MOVE[e.code])); addEventListener('blur', () => keys.clear());
const ray = new Raycaster(), v2 = new Vector2(), ring = new Mesh(new RingGeometry(0.1, 0.135, 40), new MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.9, depthWrite: false })); ring.rotation.x = -PI / 2; ring.visible = false; scene.add(ring);
const shadow = new Mesh(new CircleGeometry(0.34, 32), new MeshBasicMaterial({ color: '#1a0703', transparent: true, opacity: 0.34, depthWrite: false })); shadow.rotation.x = -PI / 2; shadow.position.y = 0.006; scene.add(shadow);
{ // soft edge for the shadow
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  tl.load(c.toDataURL(), t => { shadow.material.alphaMap = t; shadow.material.needsUpdate = true; dirty = true; });
}
function pick(e) {
  v2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(v2, camera);
  const h = ray.intersectObjects([...solid, mirror], false)[0]; if (!h) return {};
  if (h.object === mirror) return { id: 'mirror', p: h.point };
  const g = h.object.material.map && Object.entries({ closet: 1, floor: 1 }).find(([k]) => (h.object.name || h.object.parent.name).startsWith(k))?.[0];
  const id = h.object.userData.id || (g !== 'floor' ? g : null);
  return { id: PLACES[id] || EGGS.includes(id) ? id : null, floor: g === 'floor' || h.point.y < 0.06, p: h.point };
}
let down = null, last = 0;
canvas.addEventListener('pointerdown', e => { if (F.id) { if (!F.ready || F.id === 'hello') return; const { id } = pick(e); if (F.place.back?.()) return; if (F.id === 'dart' && (id === F.id || !id)) F.place.tap(ray); else if (id !== F.id) leave(); return; } down = { x: e.clientX, y: e.clientY, far: 0 }; canvas.setPointerCapture(e.pointerId); canvas.focus({ preventScroll: true }); });
canvas.addEventListener('pointermove', e => {
  if (down) {
    const dx = e.clientX - down.x, dy = e.clientY - down.y; down.far += abs(dx) + abs(dy); down.x = e.clientX; down.y = e.clientY;
    if (down.far > 5) { const k = camera.fov * PI / 180 / innerHeight * 1.25; canvas.classList.add('drag'); me.tyaw += dx * k; me.tpitch = MathUtils.clamp(me.tpitch + dy * k, -1.42, 1.2); after = arrive = null; $('#tip').classList.remove('on'); hint(); dirty = true; }
  } else if (F.id) { canvas.classList.toggle('hot', F.id === 'dart'); } else if (e.pointerType === 'mouse' && performance.now() - last > 60) {
    last = performance.now(); const { id, floor } = pick(e), t = $('#tip'); canvas.classList.toggle('hot', !!id || !!floor); t.classList.toggle('on', !!id && !EGGS.includes(id));
    if (id && !EGGS.includes(id)) { t.firstChild.textContent = PLACES[id][0]; t.style.left = e.clientX + 'px'; t.style.top = e.clientY + 'px'; }
  }
});
const up = e => { canvas.classList.remove('drag'); if (down && down.far <= 5 && e.type === 'pointerup') { const { id, floor, p } = pick(e); if (EGGS.includes(id)) { hint(); eggs.find(id); } else if (id) go(id); else if (floor) { after = arrive = null; me.path = route(p.x, p.z); const g = me.path.at(-1); if (g) { ring.position.set(g[0], 0.03, g[1]); ring.visible = true; } if (still && g) { [me.x, me.z] = g; me.path = []; } hint(); dirty = true; } } down = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

/* ---------- The figure ---------- */
function pose(sw) {
  const s = sin(me.step), a = 0.5 * sw;
  for (const [k, q] of [['L', 1], ['R', -1]]) { parts['thigh' + k].rotation.x = -s * q * a; parts['shin' + k].rotation.x = max(0, -cos(me.step) * q) * 0.75 * sw; parts['arm' + k].rotation.x = s * q * a * 0.8; parts['arm' + k].rotation.z = q * 0.03; }
  avatar.rotation.y = me.yaw + PI; const f = 0.1 + 0.17 * min(1, max(0, -me.pitch) / 1.2); avatar.position.set(me.x + sin(me.yaw) * f, abs(s) * -0.012 * sw, me.z + cos(me.yaw) * f);
  const T = me.talk, w = performance.now() / 1000; parts.head.rotation.x = -me.pitch * 0.55 * (1 - T) + T * (sin(w * 8.3) * 0.035 + sin(w * 3.1) * 0.03); parts.head.rotation.z = T * sin(w * 2.3) * 0.05; parts.head.rotation.y = T * sin(w * 1.7) * 0.07;
  parts.armR.rotation.x -= T * (0.95 + sin(w * 3.4) * 0.2); parts.armL.rotation.x -= T * (0.28 + sin(w * 2.6 + 1) * 0.12); shadow.position.x = avatar.position.x; shadow.position.z = avatar.position.z;
}

/* ---------- Every frame ---------- */
let t0 = 0, slow = 0, hist = []; const Q0 = new Quaternion();
function tick(now) {
  requestAnimationFrame(tick);
  const raw = now - t0, dt = min(0.05, raw / 1000); t0 = now;
  let vx = 0, vz = 0;
  const go1 = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0), go2 = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), T = (keys.has('tl') ? 1 : 0) - (keys.has('tr') ? 1 : 0);
  if (T) me.tyaw += T * 1.9 * dt;
  if (go1 || go2) { const l = hypot(go1, go2), sy = sin(me.yaw), cy = cos(me.yaw); vx = (-sy * go1 + cy * go2) / l; vz = (-cy * go1 - sy * go2) / l; }
  else if (me.path.length) {
    const [gx, gz] = me.path[0], dx = gx - me.x, dz = gz - me.z, d = hypot(dx, dz);
    if (d < 0.03) { me.path.shift(); if (!me.path.length) ring.visible = false; } else { const k = me.path.length === 1 ? min(1, d / 0.35 + 0.12) : 1; vx = dx / d * k; vz = dz / d * k; if (!after && d > 0.5 && !down) me.tyaw = me.yaw + angle(atan2(-dx, -dz) - me.yaw); }
  } else ring.visible = false;
  if (after) { const e = me.path.at(-1) || [me.x, me.z]; face(...after, e[0], e[1]); if (!me.path.length && abs(me.tyaw - me.yaw) + abs(me.tpitch - me.pitch) < 0.02) after = null; }
  if (arrive && !me.path.length) { const id = arrive; arrive = null; if (after) { face(...after); me.yaw = me.tyaw; me.pitch = me.tpitch; after = null; } keys.clear(); enter(id); }
  if (!me.path.length) me.hurry = 1;
  me.vx = (me.vx || 0) + (vx * SPEED * (me.hurry || 1) - (me.vx || 0)) * (1 - exp(-dt * 11)); me.vz = (me.vz || 0) + (vz * SPEED * (me.hurry || 1) - (me.vz || 0)) * (1 - exp(-dt * 11));
  const nx = me.x + me.vx * dt, nz = me.z + me.vz * dt; if (free(nx, me.z)) me.x = nx; else me.vx = 0; if (free(me.x, nz)) me.z = nz; else me.vz = 0;
  const v = hypot(me.vx, me.vz), turn = me.tyaw - me.yaw, tilt = me.tpitch - me.pitch, ease = after || me.path.length ? 5 : 22;
  me.yaw += turn * (1 - exp(-dt * ease)); me.pitch += tilt * (1 - exp(-dt * ease));
  me.step += v * dt * 5.2; me.swing += (min(1, v / SPEED) - me.swing) * (1 - exp(-dt * 9)); 
  const moving = v > 0.004 || abs(turn) > 1e-4 || abs(tilt) > 1e-4 || me.swing > 0.004;
  if (advance(now)) dirty = true;
  if (abs(me.talkTo - me.talk) > 0.002 || me.talk > 0.002) { me.talk += (me.talkTo - me.talk) * (1 - exp(-dt * 6)); if (!me.talkTo && me.talk < 0.004) me.talk = 0; dirty = true; }
  if (eggs?.night) eggs.shade();
  if (moving || dirty || F.fly) {
    dirty = false; frames++; pose(me.swing); camera.position.set(me.x, EYE, me.z); camera.rotation.set(me.pitch, me.yaw, 0);
    if (F.fly) { const f = F.fly, k = MathUtils.clamp((now - f.t) / f.ms, 0, 1), e = soft(k), t = f.to(); if (!t) { T3.copy(camera.position); Q0.copy(camera.quaternion); } else { T3.copy(t.p); Q0.copy(t.q); } camera.position.lerpVectors(f.p, T3, e); camera.quaternion.slerpQuaternions(f.q, Q0, e); if (k === 1) { F.fly = null; dirty = true; f.done(); } }
    else if (F.id && F.pose) { camera.position.copy(F.pose.p); camera.quaternion.copy(F.pose.q); } shadow.visible = avatar.visible = !(F.id || F.fly) || F.id === 'mirror' || hypot(camera.position.x - me.x, camera.position.z - me.z) < 0.12; // the body does not stand in the picture
    renderer.info.reset(); renderer.render(scene, camera);
    // weak devices get fewer pixels instead of a stutter
    if (moving && raw < 200) { hist.push(raw); if (hist.length >= 45) { const m = hist.sort((a, b) => a - b)[22]; hist = []; slow = m > 21 ? slow + 1 : 0; if (slow > 1 && ratio > 0.8 && !Q.has('fixed')) { ratio = max(0.8, ratio * 0.82); slow = 0; size(); } } }
  }
  if (Q.has('fps')) { $('#fps').hidden = false; tick.n = (tick.n || 0) + 1; if (now - (tick.t || 0) > 500) { $('#fps').textContent = `${Math.round(tick.n * 1000 / (now - (tick.t || 0)))} fps\n${renderer.info.render.calls} draws\n${(renderer.info.render.triangles / 1000) | 0}k tris\n${ratio.toFixed(2)}x`; tick.t = now; tick.n = 0; } }
}
renderer.info.autoReset = false;
window.debug = { me, go, F, step, leave, S: () => S, eggs: () => eggs, scene: () => scene, get settled() { return !!F.id && F.ready && !busy() && !cardMoves(); }, get away() { return !F.id && !F.fly && !busy() && !cardMoves(); }, renderer, camera, set: (x, z, yaw, pitch) => { Object.assign(me, { x, z, yaw, tyaw: yaw, pitch, tpitch: pitch, path: [] }); after = null; dirty = true; }, free, route, get frames() { return frames; }, get ratio() { return ratio; }, touch() { dirty = true; } };
open().catch(e => { console.error(e); $('#load').textContent = 'The room could not be opened.'; });
