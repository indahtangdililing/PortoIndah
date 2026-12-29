// Small animator. The room only draws when something moves, so every movement goes through here.
const live = new Set(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = { io: k => k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, out: k => 1 - (1 - k) ** 3, in: k => k * k, back: k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, line: k => k };
/** fn gets 0..1. Same key: the new movement replaces the old one. Resolves true at the end, false if replaced. */
export function run(ms, fn, { delay = 0, ease = 'io', key = null, idle = false } = {}) {
  if (key) stop(key);
  return new Promise(done => { live.add({ t: performance.now() + (still ? 0 : delay), ms: still ? 0 : ms, fn, ease: EASE[ease], key, done, idle }); });
}
export function stop(key) { for (const a of live) if (a.key === key) { live.delete(a); a.done(false); } }
export const busy = () => [...live].some(a => !a.idle), calm = still;
export function advance(now) { if (!live.size) return false; for (const a of [...live]) { if (!live.has(a)) continue; const k = a.ms ? (now - a.t) / a.ms : (now >= a.t ? 1 : -1); if (k < 0) continue; a.fn(k >= 1 ? 1 : a.ease(k)); if (k >= 1) { live.delete(a); a.done(true); } } return true; }
