// The laptop: a small desktop in the style of the 1990s. Same content as the site, shown as folders and files.
import { FOLDERS } from './schema.mjs'; import { h, link, img, list, split } from './dom.js';
export const folders = D => [['featured', 'Best work', p => p.featured], ...Object.entries(FOLDERS).map(([k, l]) => [k, l, p => p.tags.includes(k)]), ['all', 'All projects', () => true]].filter(([, , f]) => D.projects.some(f));
export function desktop(D, leave, { quick = false, open: first = null } = {}) {
  const F = folders(D), os = h('div', { class: 'os' }), desk = h('div', { class: 'osdesk' }), tasks = h('div', { class: 'tasks' }), wins = new Map(); let top = 1;
  const front = w => { w.style.zIndex = ++top; for (const [k, v] of wins) { v.win.classList.toggle('on', v.win === w); v.task.setAttribute('aria-pressed', v.win === w); } };
  const close = k => { const v = wins.get(k); if (!v) return; v.win.remove(); v.task.remove(); wins.delete(k); const last = [...wins.values()].sort((a, b) => b.win.style.zIndex - a.win.style.zIndex)[0]; if (last) { front(last.win); last.win.querySelector('[data-focus]')?.focus({ preventScroll: true }); } else desk.querySelector('button')?.focus({ preventScroll: true }); };
  const open = (k, title, cls, body, status) => {
    if (wins.has(k)) { front(wins.get(k).win); return; }
    const bar = h('div', { class: 'bar' }, h('i', { class: cls === 'file' ? 'ico doc' : 'ico folder', 'aria-hidden': 'true' }), h('h2', {}, title), h('button', { type: 'button', 'aria-label': `Close ${title}`, onclick: () => close(k) }, h('i', { class: 'x', 'aria-hidden': 'true' })));
    const win = h('section', { class: `oswin ${cls} new`, 'aria-label': title, onpointerdown: () => front(win) }, bar, body, h('footer', {}, status)), task = h('button', { type: 'button', onclick: () => { front(win); win.querySelector('[data-focus]')?.focus({ preventScroll: true }); } }, title);
    let d = null; bar.addEventListener('pointerdown', e => { if (e.target.closest('button') || os.clientWidth < 640) return; d = [e.clientX - win.offsetLeft, e.clientY - win.offsetTop]; bar.setPointerCapture(e.pointerId); }); bar.addEventListener('pointermove', e => { if (d) { win.style.left = `${Math.min(desk.clientWidth - 80, Math.max(-60, e.clientX - d[0]))}px`; win.style.top = `${Math.min(desk.clientHeight - 30, Math.max(0, e.clientY - d[1]))}px`; } }); bar.addEventListener('pointerup', () => { d = null; });
    wins.set(k, { win, task }); desk.append(win); tasks.append(task); front(win); win.querySelector('[data-focus]')?.focus({ preventScroll: true });
  };
  const file = p => open('p-' + p.id, p.name, 'file', h('div', { class: 'page', tabindex: '0', 'data-focus': true }, h('h3', {}, p.name), h('p', { class: 'dim' }, p.kind), h('p', {}, p.summary), list(p.points), p.stack && h('p', {}, h('b', {}, 'Made with: '), p.stack), h('p', {}, link(p.link, 'Open the project') || 'The code is private. Ask me for a walkthrough.'), img(p.image, `Screenshot of ${p.name}`)), 'Read only');
  const folder = id => {
    const [, label, f] = F.find(x => x[0] === id), L = D.projects.filter(f);
    open('f-' + id, label, 'dir', h('div', { class: 'rows' }, h('div', { class: 'cols', 'aria-hidden': 'true' }, h('span', {}, 'Name'), h('span', {}, 'Type'), h('span', {}, 'Made with')), L.map((p, i) => h('button', { type: 'button', 'data-focus': i === 0, onclick: () => file(p) }, h('span', {}, h('i', { class: 'ico doc', 'aria-hidden': 'true' }), p.name), h('span', {}, p.kind), h('span', {}, split(p.stack).slice(0, 3).join(', '))))), `${L.length} files`);
  };
  const menu = h('div', { class: 'menu', hidden: true }, h('b', { 'aria-hidden': 'true' }, 'Indah'), h('div', {}, F.map(([id, l]) => h('button', { type: 'button', onclick: () => { menu.hidden = true; folder(id); } }, h('i', { class: 'ico folder', 'aria-hidden': 'true' }), l)), h('hr'), h('button', { type: 'button', onclick: leave }, h('i', { class: 'ico off', 'aria-hidden': 'true' }), 'Leave the laptop')));
  const start = h('button', { type: 'button', class: 'start', onclick: () => { menu.hidden = !menu.hidden; if (!menu.hidden) { menu.style.zIndex = 9999; menu.querySelector('button').focus(); } } }, h('i', { class: 'ico pc', 'aria-hidden': 'true' }), 'Start'), clock = h('time', {}, new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
  os.addEventListener('pointerdown', e => { if (!menu.contains(e.target) && !start.contains(e.target)) menu.hidden = true; }); os.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { menu.hidden = true; start.focus(); e.stopPropagation(); } });
  desk.append(h('div', { class: 'icons' }, F.map(([id, l]) => h('button', { type: 'button', onclick: () => folder(id) }, h('i', { class: 'ico folder', 'aria-hidden': 'true' }), h('span', {}, l)))));
  os.append(desk, menu, h('div', { class: 'taskbar' }, start, tasks, clock)); 
  // switching on: light, start-up screen, desktop, first window
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, boot = h('div', { class: 'boot', role: 'status' }, h('div', {}, h('i', { class: 'ico pc', 'aria-hidden': 'true' }), h('b', {}, 'Indah'), h('span', { class: 'blocks', 'aria-hidden': 'true' }, Array.from({ length: 12 }, (_, i) => h('i', { style: { '--i': i } }))), h('p', {}, 'Starting up')));
  const ready = () => { os.classList.add('up'); if (D.wanted) { const p = D.projects.find(x => x.id === D.wanted); D.wanted = null; if (p) { file(p); return; } } if (F[0]) folder(F[0][0]); };
  os.classList.add('dark'); if (quick) boot.classList.add('quick'); os.append(boot); const total = still ? 0 : quick ? 420 : 2100;
  setTimeout(() => { if (!os.isConnected) return; os.classList.remove('dark'); boot.classList.add('gone'); setTimeout(() => boot.remove(), still ? 0 : 480); setTimeout(() => os.isConnected && ready(), still ? 0 : 430); }, total);
  return os;
}
