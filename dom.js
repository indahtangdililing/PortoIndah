import { okLink, okImage } from './schema.mjs';
export const okHref = v => !!v && okLink(v);
export const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') Object.entries(v).forEach(([a, b]) => e.style.setProperty(a, b)); else e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat().filter(k => k != null && k !== false && k !== '')); return e; };
export const link = (href, text, cls) => href && okLink(href) ? h('a', { href, class: cls, ...(/^(https?:|\/)/.test(href) ? { target: '_blank', rel: 'noopener' } : {}) }, text) : null;
export const img = (src, alt = '') => src && okImage(src) ? h('img', { src, alt, decoding: 'async' }) : null;
export const list = items => items?.length ? h('ul', {}, items.map(x => h('li', {}, x))) : null;
export const split = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
export const hash = s => [...String(s)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Gives an element ragged paper edges; the shapes are redrawn when its size changes. */
export function torn(el, seed = 1) {
  el.classList.add('torn'); const draw = () => {
    const W = el.offsetWidth, H = el.offsetHeight; if (!W) return; let r = seed * 9301 + 7; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    const edge = (len, step) => { const a = []; for (let p = 0; p < len; p += step * (0.5 + rnd())) a.push([p, rnd() * rnd()]); return a; };
    const t = edge(W, 9), b = edge(W, 9), l = edge(H, 8), g = edge(H, 8), shape = (d, o) => 'polygon(' + [...t.map(([p, v]) => [p, d + v * 6]), ...g.map(([p, v]) => [W + 2 * o - d - v * 5, p]), ...b.reverse().map(([p, v]) => [p, H + 2 * o - d - v * 6]), ...l.reverse().map(([p, v]) => [d + v * 5, p])].map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join() + ')'; b.reverse(); l.reverse();
    el.style.setProperty('--outer', shape(0, 5)); el.style.setProperty('--inner', shape(2, 3));
  }; new ResizeObserver(draw).observe(el); draw(); return el;
}
