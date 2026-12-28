// The room. Every picture is a finished render of the 3D model (made in Blender), so the browser only
// has to draw images: four corners, the turns between them, and a close-up for every place in the menu.
// Units are metres, floor at y = 0. Side 1 is at z = -2.5, side 2 at x = 2.5, side 3 at z = 2.5, side 4 at x = -2.5.
const { PI, sin, cos, min, max, abs, round, hypot } = Math;
import { loadFrames, freeFrames } from './frames.js';
const DIR = 'assets/room/';
const TURN = PI / 2, STEPS = 16, TILES = 4;      // pictures per quarter turn, tiles per row in a turn sheet
const VIEW = { h: 6.9, w: 6.9 * 8 / 7, el: 0.5, at: [0, 0.93, 0] }; // what a corner picture shows, in metres
const DIST = VIEW.h / (2 * Math.tan(PI / 15));
const OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]];  // the way each side faces outside

// at = position, tag = where the label points, code = grey value in the id pictures,
// side = the wall it hangs on, look = camera direction and size of its close-up
const THINGS = {
  about: { code: 1, side: 0, at: [-0.72, 2.03, -2.47], tag: [-0.72, 2.6, -2.45], az: 0.14, fit: [1.35, 1.35], shot: [4.32, 2.025] },
  papers: { code: 2, side: 0, at: [0.85, 1.9, -2.35], tag: [0.85, 2.2, -2.35], az: 0.12, fit: [1.45, 1.45], shot: [4.64, 2.175] },
  experience: { code: 3, side: 3, at: [-2.45, 2.1, 0.33], tag: [-2.45, 2.7, 0.33], az: 1.45, fit: [1.95, 1.1], shot: [4.6, 2.2] },
  projects: { code: 4, at: [-2.1, 1, 0.38], tag: [-2.2, 1.46, 0.45], az: 1.4, fit: [1.05, 1.05], shot: [3.36, 1.575] },
  cv: { code: 5, at: [-1.96, 0.82, 1.02], tag: [-1.96, 0.9, 1.02], az: 1.36, fit: [1, 1], shot: [3.2, 1.5] },
  contact: { code: 6, at: [-2.06, 0.9, -0.56], tag: [-2.0, 1.1, -0.92], az: 1.2, fit: [0.95, 0.95], shot: [3.04, 1.425] },
  lamp: { code: 7, at: [-2.33, 1.05, 1.13] },
  guitar: { code: 8, side: 0, at: [-0.66, 0.5, -2.25] },
  dart: { code: 9, side: 1, at: [2.45, 1.92, -1.98], az: -PI / 2 + 0.001, fit: [1, 1], shot: [3.2, 1.5] },
  frog: { code: 10, at: [0.62, 0.85, -1.93] },
  granny: { code: 11, at: [1.08, 0.85, -1.92] },
  cinna: { code: 12, at: [1.58, 0.8, -1.85] },
  tank: { code: 13, at: [0.35, 0.12, 0.95], ry: 0.5 },
  pc: { code: 14, at: [-2.02, 0.3, -0.42] },
};
const NAMES = Object.keys(THINGS);
const DART = { R: 0.27, order: [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5], rings: [0.06, 0.13, 0.55, 0.65, 0.9, 1] };

function score(x, y) {
  const r = hypot(x, y) / DART.R, [bull, outer, t1, t2, d1, d2] = DART.rings;
  if (r <= bull) return [50, 'Bullseye'];
  if (r <= outer) return [25, 'Outer bull'];
  if (r > d2) return [0, 'Miss'];
  const n = DART.order[round((Math.atan2(x, y) + PI * 2) / (PI / 10)) % 20];
  if (r > t1 && r <= t2) return [n * 3, `Triple ${n}`];
  if (r > d1) return [n * 2, `Double ${n}`];
  return [n, `${n}`];
}

// Where a point of the room lands in a corner picture, in metres from the middle of that picture
function project([x, y, z], az) {
  const sa = sin(az), ca = cos(az), se = sin(VIEW.el), ce = cos(VIEW.el);
  const px = x - VIEW.at[0], py = y - VIEW.at[1], pz = z - VIEW.at[2];
  const depth = DIST - (px * sa * ce + py * se + pz * ca * ce), k = DIST / depth;
  return [(px * ca - pz * sa) * k, (-px * sa * se + py * ce - pz * ca * se) * k];
}

const mod = (a, n) => ((a % n) + n) % n;
const ease = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const step = (a, b, t) => { t = min(1, max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

const cache = new Map();
// Pictures load once. `now` holds the image as soon as it can be drawn.
function load(name) {
  let e = cache.get(name);
  if (e) return e;
  if (/-(turn|mid)-/.test(name)) {
    e = { now: null };
    e.ready = loadFrames(DIR + name, TILES, TILES).then(f => { if (cache.get(name) === e) e.now = f; else freeFrames(f); });
    e.ready.catch(() => setTimeout(() => cache.get(name) === e && cache.delete(name), 8000));
    cache.set(name, e);
    return e;
  }
  const img = new Image();
  if (!cache.size) img.fetchPriority = 'high'; // the first picture opens the room
  img.src = DIR + name;
  e = { now: null };
  e.ready = img.decode().then(() => (e.now = img));
  e.ready.catch(() => setTimeout(() => cache.delete(name), 8000)); // try again later, not on every frame
  cache.set(name, e);
  return e;
}
const get = name => load(name).now;
// Turn pictures take the most memory, so only the ones next to the current corner stay
function keepFrames(names) {
  for (const [name, e] of cache) if (/-(turn|mid)-/.test(name) && !names.includes(name)) { cache.delete(name); freeFrames(e.now); }
}

export async function createRoom(stage, { reduced, onPick, onHover, onLayout, onDart }) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  const small = () => W <= 1000;
  let W = 1, H = 1, dpr = 1, dirty = true, running = true, wanted = true, ready = false;
  let night = false, light = 0;          // light: 0 = day, 1 = night, in between while it changes
  let pos = 0, goal = 0, trip = null; // which corner we look from, as a number that keeps counting, and the turn going on
  let focusId = null, shown = null, zoom = 0, base = 0; // shown = the close-up on screen, zoom 0 to 1
  let partyUntil = 0, clock = 0, hot = null, glow = 0, last = null;
  const drag = { on: false, moved: 0 }, acts = {};
  const corner = () => mod(round(pos), 4), azOf = p => PI / 4 + p * TURN;
  const mode = () => (night ? 'n' : 'd');
  const sideOpen = (s, p) => sin(azOf(p)) * OUT[s][0] + cos(azOf(p)) * OUT[s][1] <= 0.1;
  const open = (id, p = goal) => THINGS[id].side === undefined || sideOpen(THINGS[id].side, round(p));

  /* ---------- Where things go on screen ---------- */
  let home = { x: 0, y: 0, k: 1 };       // middle of the room picture and pixels per metre
  function layout() {
    W = stage.clientWidth || innerWidth; H = stage.clientHeight || innerHeight;
    dpr = min(devicePixelRatio || 1, 2);
    canvas.width = round(W * dpr); canvas.height = round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const narrow = W <= 1000, top = W > 600 ? 262 : 175;
    const [x, y, w, h] = narrow ? [0, top, W, H - top - 180] : [W * 0.33, 14, W * 0.67, H - 74];
    home = { x: x + w / 2, y: y + h / 2, k: min(w / (narrow ? 7.75 : 7.9), h / 6.8) };
    dirty = true;
  }
  function closeUp(id) {
    const t = THINGS[id], sheet = min(560, W * 0.46) + 16;
    const [w, h] = id === 'dart' ? [W, H] : W <= 1000 ? [W, H * 0.34] : [W - sheet, H];
    const x = w / 2, y = h / 2, k = min(w / t.fit[0], h / t.fit[1]);
    // never show the edge of the picture beside the sheet
    return { x, y, k: max(k, y * 2 / t.shot[1], x * 2 / t.shot[0]) };
  }
  const spot = (p, at = pos) => { const [x, y] = project(p, azOf(at)); return [home.x + x * home.k, home.y - y * home.k]; };

  /* ---------- Cut-outs: the objects that glow or move, taken from the picture itself ---------- */
  const ids = {}, cuts = new Map();
  function idMap(v) {
    if (ids[v]) return ids[v];
    const img = get(`id-${v}.png`);
    if (!img) return null;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const q = c.getContext('2d', { willReadFrequently: true });
    q.drawImage(img, 0, 0);
    const rgba = q.getImageData(0, 0, c.width, c.height).data, code = new Uint8Array(c.width * c.height), box = {};
    for (let i = 0; i < code.length; i++) {
      const n = code[i] = round(rgba[i * 4] / 16);
      if (!n) continue;
      const x = i % c.width, y = (i / c.width) | 0, b = box[n] ??= [x, y, x, y];
      if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y;
    }
    return (ids[v] = { w: c.width, h: c.height, code, box });
  }
  function cut(id, v) {
    const key = id + v + mode();
    if (cuts.has(key)) return cuts.get(key);
    const m = idMap(v), pic = get(`${mode()}-${v}.webp`), b = m?.box[THINGS[id].code];
    if (!b || !pic) return null;
    const n = THINGS[id].code, w = b[2] - b[0] + 5, h = b[3] - b[1] + 5, s = pic.naturalWidth / m.w;
    const mask = document.createElement('canvas'); mask.width = w; mask.height = h;
    const q = mask.getContext('2d'), d = q.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = b[0] - 2 + x, Y = b[1] - 2 + y;
      if (X >= 0 && Y >= 0 && X < m.w && Y < m.h && m.code[Y * m.w + X] === n) d.data[(y * w + x) * 4 + 3] = 255;
    }
    q.putImageData(d, 0, 0);
    const make = draw => { const c = document.createElement('canvas'); c.width = w * s; c.height = h * s; const e = c.getContext('2d'); e.imageSmoothingQuality = 'high'; e.drawImage(mask, 0, 0, c.width, c.height); e.globalCompositeOperation = 'source-in'; draw(e, c); return c; };
    const out = {
      pic: make(e => e.drawImage(pic, -(b[0] - 2) * s, -(b[1] - 2) * s)),
      gold: make((e, c) => { e.fillStyle = '#ffd27a'; e.fillRect(0, 0, c.width, c.height); }),
      // position and size as a share of the whole picture
      x: (b[0] - 2) / m.w, y: (b[1] - 2) / m.h, w: w / m.w, h: h / m.h,
    };
    cuts.set(key, out);
    return out;
  }

  /* ---------- Drawing ---------- */
  function roomRect(z) { const w = VIEW.w * z.k, h = VIEW.h * z.k; return [z.x - w / 2, z.y - h / 2, w, h]; }
  // One picture of the turn. Always a single one: blending two poses makes the edges of the room pulse.
  // The `turn` sheets hold 15 poses per quarter, the `mid` sheets the 16 poses halfway between them.
  function frame(p, m, rect, alpha) {
    const q = Math.floor(p + 1e-6), f = (p - q) * STEPS, v = mod(q, 4), half = round(f * 2);
    g.globalAlpha = alpha;
    const mid = half % 2 && !small() ? get(`${m}-mid-${v}.webp`) : null, n = round(f);
    if (mid) g.drawImage(mid[(half - 1) / 2], ...rect);
    else if (n % STEPS === 0) { const pic = get(`${m}-${mod(n ? q + 1 : q, 4)}.webp`); if (pic) g.drawImage(pic, ...rect); }
    else {
      const sheet = get(`${m}-turn-${v}.webp`);
      if (sheet) g.drawImage(sheet[n - 1], ...rect);
      else { // still downloading: fade from one corner to the next
        const u = step(0.3, 0.7, p - q);
        for (const [c, a] of [[v, 1 - u], [mod(v + 1, 4), u]]) { const pic = a > 0.004 && get(`${m}-${c}.webp`); if (pic) { g.globalAlpha = alpha * a; g.drawImage(pic, ...rect); } }
      }
    }
    g.globalAlpha = 1;
  }
  const place = (c, [x, y, w, h], dx = 0, dy = 0) => [x + c.x * w + dx, y + c.y * h + dy, c.w * w, c.h * h];

  function drawHome(alpha, z) {
    const rect = roomRect(z), still = abs(pos - round(pos)) < 0.004, v = corner();
    if (light < 1) frame(pos, 'd', rect, alpha);
    if (light > 0) frame(pos, 'n', rect, alpha * light);
    if (!still || zoom > 0 || (light > 0 && light < 1)) return;
    animate(v, rect);
    if (glow > 0.01 && hot && !(hot in acts)) {
      const c = cut(hot, v);
      if (c) {
        g.save();
        const r = place(c, rect);
        g.globalAlpha = glow; g.shadowColor = '#ffc64a'; g.shadowBlur = 9 * dpr; g.drawImage(c.gold, ...r);
        g.shadowBlur = 0; g.globalAlpha = 1; g.drawImage(c.pic, ...r);
        g.globalCompositeOperation = 'soft-light'; g.globalAlpha = glow * 0.4; g.drawImage(c.gold, ...r);
        g.restore();
      }
    }
  }
  // Small reactions: the picture of the empty spot covers the object, and its cut-out moves on top
  const MOVES = {
    guitar: p => ({ turn: sin(p * 40) * 0.022 * (1 - p), foot: 1 }),
    frog: p => ({ up: abs(sin(p * PI * 3)) * 0.26 * (1 - p) }),
    cinna: p => ({ turn: sin(p * PI * 6) * 0.2 * (1 - p), foot: 1 }),
    granny: p => ({ turn: sin(p * 46) * 0.07 * (1 - p), up: sin(p * PI) * 0.06, foot: 1 }),
    tank: p => { const d = sin(p * PI) ** 2 * 0.62; return { go: [sin(0.5) * d, 0, cos(0.5) * d], up: abs(sin(p * 60)) * 0.004 }; },
  };
  const LENGTH = { tank: 2.8, guitar: 1.6 };
  function animate(v, rect) {
    const gap = get(`${mode()}-gap-${v}.webp`), busy = Object.keys(acts).filter(id => gap && cut(id, v));
    if (!busy.length) return;
    for (const id of busy) clearSpot(cut(id, v), gap, rect);
    // neighbours that stood partly inside the cleared spot go back where they were
    for (const id in MOVES) if (!busy.includes(id)) { const c = cut(id, v); if (c) g.drawImage(c.pic, ...place(c, rect)); }
    for (const id of busy) move(id, cut(id, v), rect);
  }
  function clearSpot(c, gap, rect) {
    const pad = 0.35, s = gap.naturalWidth;
    const a = [max(0, c.x - c.w * pad), max(0, c.y - c.h * pad), c.w * (1 + 2 * pad), c.h * (1 + 2 * pad)];
    g.drawImage(gap, a[0] * s, a[1] * gap.naturalHeight, a[2] * s, a[3] * gap.naturalHeight, rect[0] + a[0] * rect[2], rect[1] + a[1] * rect[3], a[2] * rect[2], a[3] * rect[3]);
  }
  function move(id, c, rect) {
    const [x, y, w, h] = place(c, rect), b = MOVES[id](acts[id]);
    let dx = 0, dy = -(b.up || 0) * home.k * 0.88;
    if (b.go) { const p = THINGS[id].at, [x0, y0] = spot(p), [x1, y1] = spot(p.map((q, i) => q + b.go[i])); dx += x1 - x0; dy += y1 - y0; }
    g.save();
    const lift = b.up || 0;
    g.fillStyle = `rgb(20 6 10 / ${0.34 / (1 + lift * 8)})`; g.filter = `blur(${3 * dpr}px)`;
    g.beginPath(); g.ellipse(x + w / 2 + dx, y + h * 0.93 + dy + lift * home.k * 0.88, w * 0.42, h * 0.09, 0, 0, 7); if (id !== 'guitar') g.fill();
    g.filter = 'none';
    g.translate(x + w / 2 + dx, y + h * (b.foot ? 0.95 : 0.5) + dy); g.rotate(b.turn || 0);
    g.drawImage(c.pic, -w / 2, -h * (b.foot ? 0.95 : 0.5), w, h);
    g.restore();
  }
  // Fairy lights hang on sides 1 and 4
  const bulbs = [0, 3].flatMap(n => Array.from({ length: 10 }, (_, i) => { const t = (i * 4 + 2) / 40, u = -2.4 + t * 4.8, y = 2.9 - abs(sin(t * PI * 5)) * 0.13; return { side: n, p: n ? [-2.43, y, u] : [u, y, -2.43], hue: (i + n * 4) * 34 }; }));
  function drawParty() {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const b of bulbs) {
      if (!sideOpen(b.side, round(pos))) continue;
      const [x, y] = spot(b.p), r = home.k * (0.34 + 0.1 * sin(clock * 9 + b.hue)), c = g.createRadialGradient(x, y, 0, x, y, r), hue = (b.hue + clock * 220) % 360;
      c.addColorStop(0, `hsl(${hue} 100% 80%)`); c.addColorStop(0.14, `hsl(${hue} 100% 58% / .75)`); c.addColorStop(1, `hsl(${hue} 100% 50% / 0)`);
      g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.restore();
  }

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.clearRect(0, 0, W, H);
    if (!shown || zoom === 0) { drawHome(1, home); if (partyUntil) drawParty(); return; }
    // Zooming in: both pictures grow around the object, and one fades into the other on the way
    const t = THINGS[shown], to = closeUp(shown), e = ease(zoom), [sx, sy] = spot(t.at, base);
    const k = home.k * (to.k / home.k) ** e, blend = open(shown, base) ? step(0.3, 0.78, e) : step(0, 0.5, e);
    const x = sx + (to.x - sx) * e, y = sy + (to.y - sy) * e, pic = get(`${mode()}-${shown}.webp`);
    if (blend < 1 || !pic) { const [px, py] = project(t.at, azOf(base)); drawHome(1, { x: x - px * k, y: y + py * k, k }); }
    if (pic) {
      const w = t.shot[0] * k, h = t.shot[1] * k;
      if (blend === 1) g.clearRect(0, 0, W, H);
      g.globalAlpha = blend; g.drawImage(pic, x - w / 2, y - h / 2, w, h); g.globalAlpha = 1;
    }
    if (shown === 'dart' && zoom === 1) drawDarts(to);
  }

  /* ---------- Darts: three throws, and nobody has a perfectly steady hand ---------- */
  const darts = [];
  let sum = 0, fly = null;
  const board = z => [z.x, z.y];
  function throwAt(x, y) {
    if (fly || shown !== 'dart' || zoom < 1) return;
    if (darts.length === 3) { darts.length = 0; sum = 0; }
    const z = closeUp('dart'), [cx, cy] = board(z), shake = () => (Math.random() + Math.random() - 1) * 0.05;
    const px = (x - cx) / z.k, py = (cy - y) / z.k;
    if (hypot(px, py) > 0.42) return;
    fly = { x: px + shake(), y: py + shake(), k: 0, a: shake() * 4, n: darts.length };
  }
  function drawDarts(z) {
    const [cx, cy] = board(z);
    for (const d of fly ? [...darts, fly] : darts) {
      const pic = get(`dart-${d.n}.webp`);
      if (!pic) continue;
      const u = 1 - (d.k ?? 1), grow = 1 + u * 5, s = 0.2 * z.k * grow;
      const x = cx + (d.x + u * 0.25) * z.k, y = cy - (d.y - u * 0.55 + sin((1 - u) * PI) * 0.12) * z.k;
      g.save();
      g.translate(x + z.k * 0.02 * (1 + u * 6), y + z.k * 0.03 * (1 + u * 6)); g.filter = `blur(${2 + u * 10}px)`; g.globalAlpha = 0.4 * (1 - u * 0.7); g.fillStyle = '#000';
      g.beginPath(); g.ellipse(0, 0, s * 0.16, s * 0.12, 0.5, 0, 7); g.fill(); g.restore();
      // the tip of the dart sits in the middle of its picture
      g.save(); g.translate(x, y); g.rotate(d.a); g.drawImage(pic, -s / 2, -s / 2, s, s); g.restore();
    }
  }

  /* ---------- Labels: if the wall of a place is folded away, its label waits in a row below the room ---------- */
  const tagged = NAMES.filter(id => THINGS[id].tag), dock = {};
  function labels(dt) {
    const out = {}, mid = W * 0.665, gap = min(112, W * 0.62 / tagged.length);
    tagged.forEach((id, i) => {
      const want = open(id) ? 0 : 1;
      dock[id] ??= want;
      if (dock[id] !== want) { dock[id] += (want - dock[id]) * (reduced ? 1 : 1 - Math.exp(-dt * 9)); if (abs(want - dock[id]) < 0.002) dock[id] = want; dirty = true; }
      const [x, y] = spot(THINGS[id].tag), d = dock[id];
      out[id] = [x + (mid + (i - 2.5) * gap - x) * d, y + (H - 74 - y) * d, d > 0.5];
    });
    onLayout(out);
  }

  /* ---------- Picking ---------- */
  function pick(x, y) {
    if (shown && zoom > 0.5) { const z = closeUp(shown), t = THINGS[shown]; return abs(x - z.x) < t.fit[0] * z.k * 0.42 && abs(y - z.y) < t.fit[1] * z.k * 0.42 ? shown : null; }
    if (abs(pos - round(pos)) > 0.02) return null;
    const m = idMap(corner());
    if (!m) return null;
    const [rx, ry, rw, rh] = roomRect(home), ix = round((x - rx) / rw * m.w), iy = round((y - ry) / rh * m.h);
    // look a little around the pointer, so small objects are easy to hit
    const reach = round(7 / rw * m.w);
    for (const r of [0, reach / 2 | 0, reach]) for (const [a, b] of r ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) {
      const X = ix + a * r, Y = iy + b * r;
      if (X >= 0 && Y >= 0 && X < m.w && Y < m.h) { const n = m.code[Y * m.w + X]; if (n) return NAMES[n - 1] ?? null; }
    }
    return null;
  }
  function setHot(id) {
    const cursor = id && !(focusId && focusId !== 'dart');
    stage.classList.toggle('hot', !!cursor);
    if (id === hot) return;
    if (id) { hot = id; glow = 0; }
    onHover(id);
    setHot.on = !!id; dirty = true;
  }
  canvas.addEventListener('pointerdown', e => { Object.assign(drag, { on: true, moved: 0, x: e.clientX }); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (drag.on) {
      const dx = e.clientX - drag.x;
      drag.moved += abs(dx); drag.x = e.clientX;
      if (!focusId && zoom === 0 && drag.moved > 6) { goal -= dx * 0.0045; setHot(null); warm(); }
      dirty = true;
    }
    if (e.pointerType === 'mouse') { last = [e.clientX, e.clientY]; if (!drag.on) setHot(pick(...last)); }
  });
  canvas.addEventListener('pointerleave', () => { last = null; setHot(null); });
  const settle = () => { drag.on = false; goal = round(goal); dirty = true; };
  canvas.addEventListener('pointercancel', settle);
  canvas.addEventListener('pointerup', e => {
    if (!drag.on) return;
    const click = drag.moved < 8;
    settle();
    if (!click) return;
    const id = pick(e.clientX, e.clientY);
    if (focusId === 'dart' && id === 'dart') throwAt(e.clientX, e.clientY); else onPick(id);
  });

  /* ---------- The loop: draws only when something changed ---------- */
  let prev = 0;
  function tick(ms) {
    if (!running) return;
    requestAnimationFrame(tick);
    const dt = min(0.05, (ms - prev) / 1000 || 0.016), before = pos;
    prev = ms; clock = ms / 1000;
    if (pos !== goal) {
      const d = goal - pos;
      if (reduced) pos = goal;
      else if (drag.on) { pos = abs(d) < 0.002 ? goal : pos + d * min(1, dt * 18); trip = null; }
      else {
        // even speed with a soft start and stop, so no picture stays up long enough to look like a stutter
        if (!trip || trip.to !== goal) trip = { from: pos, to: goal, t: 0, long: min(1.8, 0.35 + 0.75 * abs(d)) };
        trip.t = min(1, trip.t + dt / trip.long);
        pos = trip.from + (trip.to - trip.from) * (trip.t - sin(trip.t * PI * 2) / (PI * 2) * 0.55);
        if (trip.t === 1) { pos = goal; trip = null; }
      }
      dirty = true;
      if (pos === goal && last && !drag.on) setHot(pick(...last));
    }
    const want = focusId ? 1 : 0;
    if (shown && zoom !== want && (want === 0 || get(`${mode()}-${shown}.webp`))) {
      zoom = reduced ? want : min(1, max(0, zoom + (want ? dt : -dt) / 1.05));
      if (zoom === 0) { shown = null; if (last) setHot(pick(...last)); }
      dirty = true;
    }
    const dark = night ? 1 : 0;
    if (light !== dark && get(`${mode()}-${corner()}.webp`)) { light = reduced ? dark : min(1, max(0, light + (dark - light > 0 ? dt : -dt) / 0.6)); dirty = true; }
    for (const id in acts) {
      acts[id] = min(1, acts[id] + dt / (LENGTH[id] || 1));
      if (acts[id] === 1) delete acts[id];
      dirty = true;
    }
    const g2 = setHot.on ? 1 : 0;
    if (glow !== g2) { glow = reduced ? g2 : glow + (g2 - glow) * min(1, dt * 12); if (abs(glow - g2) < 0.01) glow = g2; if (!glow) hot = null; dirty = true; }
    if (fly) {
      fly.k = reduced ? 1 : min(1, fly.k + dt / 0.3);
      if (fly.k === 1) { const [points, name] = score(fly.x, fly.y); darts.push(fly); fly = null; sum += points; onDart({ points, name, thrown: darts.length, sum }); }
      dirty = true;
    }
    if (partyUntil) { if (clock > partyUntil) partyUntil = 0; dirty = true; }
    if (!dirty) return;
    dirty = false;
    if (before !== pos || zoom === 0) labels(dt);
    draw();
  }

  /* ---------- Loading: the corner you see comes first, everything else follows quietly ---------- */
  const redraw = p => p.then(() => { dirty = true; }, () => {});
  function want(names) { return names.reduce((p, n) => p.then(() => redraw(load(n).ready)), Promise.resolve()); }
  let warmed = '';
  function warm() {
    const m = mode(), v = mod(round(goal), 4), key = m + v;
    if (!ready || warmed === key) return;
    warmed = key;
    const l = mod(v - 1, 4), r = mod(v + 1, 4), at = mod(Math.floor(pos), 4);
    keepFrames([v, l, at].flatMap(c => [`${m}-turn-${c}.webp`, `${m}-mid-${c}.webp`]));
    want([`id-${v}.png`, `${m}-turn-${v}.webp`, `${m}-turn-${l}.webp`, `${m}-${r}.webp`, `${m}-${l}.webp`, `id-${r}.png`, `id-${l}.png`, `${m}-gap-${v}.webp`, ...(small() ? [] : [`${m}-mid-${v}.webp`, `${m}-mid-${l}.webp`])]);
    want([...tagged.map(id => `${m}-${id}.webp`)]).then(() => want([`${m}-dart.webp`, 'dart-0.webp', 'dart-1.webp', 'dart-2.webp']));
  }

  const near = az => { const v = round((az - PI / 4) / TURN); return goal + mod(v - goal + 2, 4) - 2; };
  const api = {
    focus(id) {
      setHot(null); last = null;
      focusId = id;
      if (id) {
        load(`${mode()}-${id}.webp`); shown = id;
        const there = near(THINGS[id].az);
        base = open(id) && zoom === 0 ? round(goal) : there;
        pos = goal = base; trip = null;
        if (reduced && get(`${mode()}-${id}.webp`)) zoom = 1;
      }
      warm(); dirty = true;
    },
    turn(dir) { goal = round(goal) + dir; setHot(null); warm(); dirty = true; },
    throwCentre() { const z = closeUp('dart'); throwAt(...board(z)); },
    clearDarts() { darts.length = 0; sum = 0; fly = null; dirty = true; },
    act(id) { if (MOVES[id] && !reduced) { load(`${mode()}-gap-${corner()}.webp`); acts[id] = 0; } dirty = true; },
    hover: setHot,
    setNight(n) {
      night = n;
      redraw(load(`${mode()}-${corner()}.webp`).ready);
      if (shown) redraw(load(`${mode()}-${shown}.webp`).ready);
      if (!ready) light = n ? 1 : 0;
      warm(); dirty = true;
    },
    party() { partyUntil = performance.now() / 1000 + (reduced ? 0.1 : 9); },
    show(on) { wanted = on; on ? (layout(), play()) : pause(); },
    where(id) {
      if (id === 'dart' && shown === 'dart') return board(closeUp('dart'));
      const m = idMap(corner()), b = m?.box[THINGS[id].code];
      if (!b) return spot(THINGS[id].at);
      // the pixel of the object closest to the middle of its box
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, [rx, ry, rw, rh] = roomRect(home); let best = [cx, cy], far = Infinity;
      for (let y = b[1]; y <= b[3]; y++) for (let x = b[0]; x <= b[2]; x++) if (m.code[y * m.w + x] === THINGS[id].code) { const d = hypot(x - cx, y - cy); if (d < far) { far = d; best = [x, y]; } }
      return [rx + best[0] / m.w * rw, ry + best[1] / m.h * rh];
    },
    // the first picture has to be there before the room opens
    async open(n) { night = n; light = n ? 1 : 0; await load(`${mode()}-${corner()}.webp`).ready; ready = true; dirty = true; labels(1); draw(); warm(); },
  };
  function pause() { running = false; }
  function play() { if (!running && wanted && !document.hidden) { running = true; dirty = true; requestAnimationFrame(tick); } }
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  addEventListener('resize', layout);
  layout();
  stage.append(canvas);
  requestAnimationFrame(tick);
  return api;
}
