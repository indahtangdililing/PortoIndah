// Page behaviour: opening sheets, simple view, project filters and the hidden things.
import { loadFrames, freeFrames } from './frames.js';
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const sheets = $$('.sheet'), tags = Object.fromEntries($$('.tags a').map(a => [a.dataset.spot, a]));
let room = null, current = null, night = false, booted = false;

/* ---------- Opening and closing sheets (the address bar hash is the source of truth) ---------- */
function route() {
  const hash = decodeURIComponent(location.hash.slice(1));
  const project = hash.startsWith('p-') ? document.getElementById(hash) : null;
  const id = project ? 'projects' : sheets.some(s => s.id === hash) ? hash : null;
  if (project) { filter('all'); project.open = true; }
  if (!root.classList.contains('room')) { project?.scrollIntoView({ behavior: booted ? 'auto' : 'instant' }); return; }
  const before = current;
  current = id;
  sheets.forEach(s => s.classList.toggle('open', s.id === id));
  root.classList.toggle('reading', !!id);
  if (id !== before) room?.focus(id);
  if (id) {
    const sheet = document.getElementById(id);
    if (id !== before) sheet.scrollTop = 0;
    $('h2', sheet).focus({ preventScroll: true });
    if (project) sheet.scrollTop = project.offsetTop - 70;
  } else if (before) tags[before].focus({ preventScroll: true });
}
addEventListener('hashchange', () => { route(); stopDarts(); });
const home = () => { if (location.hash && location.hash !== '#room') location.hash = 'room'; };
addEventListener('keydown', e => {
  if ($('#term').open || !room || !root.classList.contains('room')) return;
  if (e.key === 'Escape') { if (playing) stopDarts(); else home(); }
  if (playing && e.key === 'Enter' && document.activeElement.id !== 'leave') { e.preventDefault(); room.throwCentre(); }
  if (!current && !playing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) room.turn(e.key === 'ArrowLeft' ? -1 : 1);
});
$$('.turn button').forEach(b => b.addEventListener('click', () => room?.turn(+b.dataset.dir)));

/* ---------- Project filters ---------- */
const chips = $$('.filters button');
function filter(f) {
  chips.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f));
  $$('.projects details').forEach(d => { d.hidden = f !== 'all' && !d.dataset.tags.split(' ').includes(f); });
}
$('.filters').hidden = false;
chips.forEach(b => b.addEventListener('click', () => filter(b.dataset.f)));

/* ---------- Day and night ---------- */
function setNight(n) {
  night = n;
  root.classList.toggle('night', n);
  $('meta[name=theme-color]').content = n ? '#14262f' : '#1c5560';
  $('#light').textContent = n ? 'Day' : 'Night';
  $('#light').setAttribute('aria-label', n ? 'Switch to day' : 'Switch to night');
  still.src = n ? still.dataset.night : dayStill;
  if (film) { freeFrames(film.frames); film = null; if (!root.classList.contains('room')) loadFilm(); }
  room?.setNight(n);
}
$('#light').addEventListener('click', () => setNight(!night));

/* ---------- Simple view ---------- */
// The room turns while you scroll through the intro: 33 rendered pictures of it, drawn from one sheet
const intro = $('.intro'), table = $('.turntable'), beats = $$('.beat'), FRAMES = 33, COLS = 6;
const still = $('img', table), dayStill = still.getAttribute('src');
let film = null, shown = 0, drawn = -1, looping = false, introSeen = false;
function loadFilm() {
  if (film || reduced) return;
  const mine = film = {};
  loadFrames(`assets/img/room-turn${night ? '-n' : ''}${innerWidth <= 1000 ? '-s' : ''}.webp`, COLS, COLS, FRAMES).then(f => {
    if (mine !== film) return freeFrames(f); // day or night changed while it was loading
    const c = $('canvas', table);
    film.frames = f; c.width = f[0].width; c.height = f[0].height;
    drawn = -1; scrub(true);
    table.classList.add('ready');
  }).catch(() => { if (mine === film) film = null; });
}
function scrub(jump) {
  const box = intro.getBoundingClientRect(), p = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - innerHeight)));
  beats.forEach((b, i) => b.classList.toggle('on', i === (p < 0.3 ? 0 : p < 0.66 ? 1 : 2)));
  shown = jump === true ? p : shown + (p - shown) * 0.16;
  const f = Math.round(shown * (FRAMES - 1));
  if (f === drawn || !film?.frames) return;
  drawn = f;
  const c = $('canvas', table), g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(film.frames[f], 0, 0);
}

// One object from the room per ability. It turns while you scroll: 24 rendered pictures each.
const cans = $$('.can').map(el => ({ el, box: $('.thing', el), frames: null, last: -1, at: null }));
const stacked = matchMedia('(min-width: 1001px) and (min-height: 640px)');
function loadThing(c) {
  if (c.loading || reduced) return;
  c.loading = true;
  loadFrames(`assets/img/can-${c.el.dataset.can}-turn${innerWidth <= 1000 ? '-s' : ''}.webp`, 6, 4).then(f => { const k = $('canvas', c.box); k.width = k.height = f[0].width; c.last = -1; c.frames = f; }).catch(() => setTimeout(() => { c.loading = false; }, 8000));
}
function turnThings() {
  const vh = innerHeight, top = cans[0].el.parentElement.getBoundingClientRect().top;
  cans.forEach((c, i) => {
    // -1: just coming in, 0: in place, 1: covered by the next one
    const r = stacked.matches ? null : c.el.getBoundingClientRect();
    const p = r ? (vh / 2 - r.top - r.height / 2) / vh : (-top - i * vh * STEP) / (vh * STEP);
    if (p > -2.2) loadThing(c);
    if (p < -1.3 || p > 1.6) return;
    c.at = c.at === null ? p : c.at + (p - c.at) * 0.18;
    c.el.classList.toggle('on', p > -0.35);
    // how far the next one has slid over this one
    const over = r || i === cans.length - 1 ? 0 : Math.min(1, Math.max(0, (p - 1 + 1 / STEP) * STEP));
    c.el.style.setProperty('--over', over.toFixed(3));
    const f = Math.round(Math.min(1, Math.max(0, (c.at + 0.6) / 1.5)) * 23);
    if (!c.frames || f === c.last) return;
    c.last = f;
    const k = $('canvas', c.box), g = k.getContext('2d'), w = k.width;
    g.clearRect(0, 0, w, w); g.drawImage(c.frames[f], 0, 0);
    c.box.classList.add('ready');
  });
}
const STEP = 1.55; // screen heights of scrolling per ability, same as in style.css
let cansSeen = false;
// Moving through the links with the keyboard: bring the ability that holds the link to the front
$('.cans').addEventListener('focusin', e => {
  if (root.classList.contains('room') || reduced || !stacked.matches || !e.target.matches(':focus-visible')) return;
  const i = cans.findIndex(c => c.el.contains(e.target)), box = $('.cans').getBoundingClientRect();
  scrollTo({ top: scrollY + box.top + (i * STEP + 0.2) * innerHeight, behavior: 'instant' });
});
function loop() {
  looping = (introSeen || cansSeen) && !reduced && !root.classList.contains('room');
  if (!looping) return;
  if (introSeen) scrub();
  if (cansSeen) turnThings();
  requestAnimationFrame(loop);
}
new IntersectionObserver(([e]) => { introSeen = e.isIntersecting; if (introSeen && !looping) loop(); }).observe(intro);
new IntersectionObserver(([e]) => { cansSeen = e.isIntersecting; if (cansSeen && !looping) loop(); }, { rootMargin: '60% 0px' }).observe($('.cans'));

// Words of the opening line light up one by one
const lead = $('#about .lead');
lead.innerHTML = lead.textContent.split(' ').map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(' ');

// The menu shows which section you are in
const here = new IntersectionObserver(list => list.forEach(e => tags[e.target.id].classList.toggle('here', e.isIntersecting)), { rootMargin: '-45% 0px -54.9%' });
sheets.forEach(s => here.observe(s));

function setView(simple, save) {
  root.classList.toggle('room', !simple);
  $('#view').textContent = simple ? 'Open the 3D room' : 'Simple view';
  if (save) store.set('view', simple ? 'simple' : 'room');
  if (simple) { stopDarts(); room?.show(false); root.classList.remove('reading', 'loading'); sheets.forEach(s => s.classList.remove('open')); current = null; if (save) scrollTo({ top: 0, behavior: 'instant' }); loadFilm(); if (!looping) loop(); }
  else { scrollTo({ top: 0, behavior: 'instant' }); if (room) { room.show(true); route(); } else start(); }
}
$('#view').addEventListener('click', () => setView(root.classList.contains('room'), true));

/* ---------- Hidden things ---------- */
const secrets = {
  guitar: 'You found the guitar. I wrote a paper on why guitars sound the way they do. <a href="#papers">Read it</a>',
  dart: null,
  granny: 'Granny guards the bed. Those teeth are real enough, so mind your fingers.',
  tank: 'That’s one of my battle bots, <a href="#p-poposhiroyo">PopoShiroyo</a>, on patrol.',
  pc: null,
};
const plushes = { frog: 'Ribbit. The frog dressed up for you.', cinna: 'A puppy dressed as a bear. No further questions.' };
const total = Object.keys(secrets).length;
const found = new Set((store.get('found') || '').split(',').filter(k => k in secrets));
function count() { $('#found').hidden = !found.size; $('#found').textContent = `${found.size} of ${total} hidden things found`; }
let timer;
function toast(html, ms = 6000) {
  const t = $('#toast');
  t.innerHTML = html; t.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), ms);
}
$('#toast').addEventListener('click', e => { if (e.target.closest('a')) $('#toast').classList.remove('on'); });
function secret(id) {
  const fresh = !found.has(id);
  found.add(id); store.set('found', [...found].join(',')); count();
  if (id === 'dart') { playDarts(); } else room.act(id);
  if (id === 'guitar') strum();
  if (id === 'pc') openTerm(); else if (secrets[id]) toast(secrets[id]);
  if (fresh && found.size === total) celebrate = true;
  if (celebrate && id !== 'dart') finish(id === 'pc' ? 400 : 3200);
}
let celebrate = false;
function finish(wait) {
  celebrate = false;
  setTimeout(() => { room.party(); toast('That’s all five! You notice details, and I’d love to work with people like that. <a href="#contact">Say hi</a>', 10000); }, wait);
}

/* ---------- Darts ---------- */
let playing = false;
function playDarts() {
  playing = true;
  root.classList.add('playing');
  room.focus('dart');
  toast('Three darts. Click the board to throw.', 60000);
}
function stopDarts() {
  if (!playing) return;
  playing = false;
  root.classList.remove('playing');
  $('#toast').classList.remove('on');
  room.clearDarts();
  if (!current) room.focus(null);
  if (celebrate) finish(1200);
}
function dartLanded({ points, name, thrown, sum }) {
  const last = points === 0 ? 'Off the board!' : points === 50 ? 'Bullseye! 50 points.' : `${name}, ${points} points.`;
  const cheer = sum >= 100 ? 'Remind me not to bet against you.' : sum >= 45 ? 'Not bad at all.' : 'The wall has seen worse.';
  toast(thrown < 3 ? `${last} ${3 - thrown} left.` : `${last} <b>Total ${sum}.</b> ${cheer} Click the board to go again.`, 60000);
}
$('#leave').addEventListener('click', stopDarts);

// Karplus-Strong plucked strings: a burst of noise looped through a short, softening delay
let audio;
function strum() {
  audio ??= new AudioContext();
  audio.resume();
  [82.41, 123.47, 164.81, 207.65, 246.94, 329.63].forEach((f, i) => {
    const rate = audio.sampleRate, n = rate * 2.4, buf = audio.createBuffer(1, n, rate), d = buf.getChannelData(0), p = Math.round(rate / f);
    for (let j = 0; j < n; j++) d[j] = j < p ? Math.random() * 2 - 1 : (d[j - p] + d[j - p + 1]) * 0.498;
    const src = audio.createBufferSource(), gain = audio.createGain();
    src.buffer = buf; gain.gain.value = 0.11;
    src.connect(gain).connect(audio.destination);
    src.start(audio.currentTime + i * 0.055);
  });
}

/* ---------- Luma_OSjang terminal ---------- */
const term = $('#term'), out = $('#term-out'), input = $('#term-in');
const print = s => { out.append(s + '\n'); out.scrollTop = out.scrollHeight; };
const commands = {
  help: () => 'whoami    who lives here\nls        list projects\nopen X    open about, projects, papers, experience, cv or contact\nhire      the important one\nclear     wipe the screen\nexit      shut down',
  whoami: () => 'Indah Novita Tangdililing, Informatics student at ITB, Bandung.',
  ls: () => $$('.projects summary b').map(b => b.textContent).join('\n'),
  open: x => { if (!tags[x]) return `open: no such place: ${x || '(nothing)'}`; term.close(); location.hash = x; },
  hire: () => commands.open('contact'),
  clear: () => { out.textContent = ''; },
  exit: () => { term.close(); },
};
function openTerm() {
  out.textContent = '';
  print('Luma_OSjang, 32-bit\nLoading kernel... ok\nMounting EXT2... ok\n\nType help to see what you can do.\n');
  term.showModal(); input.focus();
}
$('#term form').addEventListener('submit', e => {
  e.preventDefault();
  const line = input.value.trim();
  input.value = '';
  if (!line) return;
  print(`indah@luma:~$ ${line}`);
  const [cmd, arg] = line.toLowerCase().replace(/^sudo\s+/, '').split(/\s+/);
  const answer = Object.hasOwn(commands, cmd) ? commands[cmd](arg) : `${cmd}: command not found. Try help.`;
  if (answer) print(answer + '\n');
});
$('#term-x').addEventListener('click', () => term.close());

/* ---------- Start ---------- */
const PLACES = ['about', 'projects', 'papers', 'experience', 'cv', 'contact'];
async function start() {
  root.classList.add('loading');
  try {
    const { createRoom } = await import('./room.js');
    room = await createRoom($('#stage'), {
      reduced,
      onPick(id) {
        if (playing) { if (id !== 'dart') stopDarts(); return; }
        if (!id) return current && home();
        if (id in plushes) { room.act(id); toast(plushes[id], 3500); return; }
        if (PLACES.includes(id)) { location.hash = id; return; }
        if (id === 'lamp') { room.act('lamp'); setNight(!night); return; }
        secret(id);
      },
      onDart: dartLanded,
      onHover(id) { for (const k in tags) tags[k].classList.toggle('hot', k === id); },
      onLayout(points) {
        if (innerWidth <= 1000) return;
        for (const k in points) tags[k].classList.toggle('docked', points[k][2]);
        for (const k in points) tags[k].style.transform = `translate(${points[k][0].toFixed(1)}px, ${points[k][1].toFixed(1)}px) translate(-50%, calc(-100% - 8px))`;
      },
    });
    for (const k in tags) {
      tags[k].addEventListener('pointerenter', () => room.hover(k));
      tags[k].addEventListener('pointerleave', () => room.hover(null));
    }
    const hour = new Date().getHours();
    setNight(hour < 6 || hour >= 18);
    await room.open(night);
    count();
    if (!root.classList.contains('room')) { room.show(false); return; }
    root.classList.remove('loading');
    route();
  } catch (err) {
    console.error('The room could not start, showing the simple view instead.', err);
    room = null;
    $('#stage').replaceChildren();
    setView(true);
    $('#view').hidden = true;
  }
}
if (new URLSearchParams(location.search).has('debug')) window.debugRoom = () => room;
setView(store.get('view') === 'simple');
if (!root.classList.contains('room') && location.hash.length > 1) { route(); document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }); }
booted = true;
