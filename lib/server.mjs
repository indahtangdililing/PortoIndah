// The whole backend: reads content for the site; sign-in, save, photos and history for /admin.
// `store` is { read(name, fresh) -> Buffer|null, write(name, buffer, type), list(prefix) -> [name], remove([name]) }
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { clean } from '../schema.mjs';
import first from '../content.json' with { type: 'json' };
const NOW = 'content/current.json', OLD = 'content/history/', KEEP = 40, DAYS = 14, MIN = 14;
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const sign = (pw, exp) => createHmac('sha256', createHash('sha256').update('porto-session:' + pw).digest()).update(String(exp)).digest('base64url');
const sent = []; // messages sent by this instance: [time, visitor]
const line = (v, n) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);
/** A visitor's message, sent with Resend. It only ever goes to the address in the saved contacts. */
async function mail(req, key, content) {
  if (!key) return json({ error: 'off' }, 503);
  const text = await req.text(); if (text.length > 2e4) return json({ error: 'That message is too long.' }, 413);
  let m; try { m = JSON.parse(text); } catch { return json({ error: 'The message could not be read.' }, 400); }
  if (m?.website) return json({ ok: true }); // a field people cannot see: only bots fill it in
  const name = line(m?.name, 100), email = line(m?.email, 200), body = String(m?.message ?? '').trim().slice(0, 6000);
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(email)) return json({ error: 'Please check your email address.' }, 422);
  if (!body) return json({ error: 'Write a message first.' }, 422);
  const now = Date.now(), who = line((req.headers.get('x-forwarded-for') || '').split(',')[0], 60); while (sent.length && sent[0][0] < now - 6e5) sent.shift();
  if (sent.length >= 20 || sent.filter(s => s[1] === who).length >= 3) return json({ error: 'That is a lot of messages. Please try again in 10 minutes.' }, 429);
  const to = content.contact.find(c => /^mailto:/.test(c.link))?.link.slice(7).split('?')[0]; if (!to) return json({ error: 'off' }, 503);
  sent.push([now, who]);
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: 'Portfolio <onboarding@resend.dev>', to: [to], reply_to: email, subject: `Portfolio: message from ${name || email}`, text: `${body}\n\n${name}\n${email}` }), signal: AbortSignal.timeout(9000) }).catch(e => e);
  if (r.ok) return json({ ok: true });
  sent.pop(); console.error('mail', r.status || r.message, r.text ? (await r.text()).slice(0, 300) : ''); return json({ error: 'off' }, 502);
}
const misses = []; // wrong passwords seen by this instance
function signedIn(req, pw) {
  const m = /(?:^|;\s*)porto=(\d+)\.([\w-]+)/.exec(req.headers.get('cookie') || ''); return !!m && +m[1] > Date.now() && same(m[2], sign(pw, m[1]));
}
export async function handle(req, store, pw = '', key = '') {
  const url = new URL(req.url), q = url.searchParams, act = q.get('do'), https = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  const cookie = (v, age) => ({ 'set-cookie': `porto=${v}; Path=/api/; HttpOnly; SameSite=Strict; Max-Age=${age}${https ? '; Secure' : ''}` });
  const current = async () => { const b = await store.read(NOW, true); return b ? JSON.parse(b.toString('utf8')) : null; };
  if (req.method === 'GET' && !act) {
    const img = q.get('img');
    if (img !== null) { if (!/^[\w-]+\.webp$/.test(img)) return json({ error: 'not found' }, 404); const b = await store.read('photos/' + img); return b ? new Response(b, { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } }) : json({ error: 'not found' }, 404); }
    const c = await current().catch(() => null); // storage trouble: the page falls back to the content it shipped with
    return c ? json({ data: c.data }, 200, { 'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' }) : new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } }); // nothing saved yet
  }
  if (req.method === 'POST' && act === 'mail') {
    const from = req.headers.get('origin'); if (!from || new URL(from).host !== (req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host)) return json({ error: 'off' }, 403);
    return mail(req, key, (await current().catch(() => null))?.data || first);
  }
  if (pw.length < MIN) return json({ error: `Panel belum aktif: isi ADMIN_PASSWORD, minimal ${MIN} karakter.` }, 503);
  if (req.method === 'POST') {
    const from = req.headers.get('origin'); if (!from || new URL(from).host !== (req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host)) return json({ error: 'Permintaan ditolak.' }, 403);
    if (act === 'login') {
      while (misses.length && misses[0] < Date.now() - 6e5) misses.shift();
      if (misses.length >= 8) return json({ error: 'Terlalu banyak percobaan. Coba lagi 10 menit lagi.' }, 429);
      const { password } = await req.json().catch(() => ({}));
      if (typeof password !== 'string' || !same(password, pw)) { misses.push(Date.now()); await new Promise(r => setTimeout(r, 600)); return json({ error: 'Password salah.' }, 401); }
      const exp = Date.now() + DAYS * 864e5; return json({ ok: true }, 200, cookie(`${exp}.${sign(pw, exp)}`, DAYS * 86400));
    }
    if (act === 'logout') return json({ ok: true }, 200, cookie('', 0));
  }
  if (!signedIn(req, pw)) return json({ error: 'Silakan masuk dulu.' }, 401);
  if (req.method === 'GET' && act === 'admin') { const c = await current(); return json({ data: c?.data || null, version: c?.version || '', history: (await store.list(OLD)).sort().reverse().slice(0, KEEP).map(n => n.slice(OLD.length, -5)) }); }
  if (req.method === 'GET' && act === 'version') { const id = q.get('id') || ''; if (!/^[\w-]+$/.test(id)) return json({ error: 'Versi tidak ditemukan.' }, 404); const b = await store.read(`${OLD}${id}.json`); return b ? json({ data: JSON.parse(b.toString('utf8')).data }) : json({ error: 'Versi tidak ditemukan.' }, 404); }
  if (req.method === 'POST' && act === 'save') {
    const text = await req.text(); if (text.length > 1e6) return json({ error: 'Isinya terlalu besar.' }, 413);
    let body; try { body = JSON.parse(text); } catch { return json({ error: 'Data tidak terbaca.' }, 400); }
    const { data, errors } = clean(body.data); if (errors.length) return json({ error: errors[0].message, errors }, 422);
    const c = await current(); if ((c?.version || '') !== (body.version || '')) return json({ error: 'Isi situs sudah diubah dari tab atau perangkat lain. Muat ulang halaman ini dulu.' }, 409);
    const version = new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomBytes(2).toString('hex'), out = Buffer.from(JSON.stringify({ version, data }));
    await store.write(`${OLD}${version}.json`, out, 'application/json'); await store.write(NOW, out, 'application/json');
    const names = (await store.list(OLD)).sort(); if (names.length > KEEP) await store.remove(names.slice(0, -KEEP));
    return json({ ok: true, version, data, history: names.slice(-KEEP).reverse().map(n => n.slice(OLD.length, -5)) });
  }
  if (req.method === 'POST' && act === 'photo') {
    const b = Buffer.from(await req.arrayBuffer());
    if (b.length > 4e6) return json({ error: 'Gambar terlalu besar.' }, 413);
    if (b.length < 16 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return json({ error: 'File ini bukan gambar WebP.' }, 415);
    const name = randomBytes(9).toString('base64url') + '.webp'; await store.write('photos/' + name, b, 'image/webp'); return json({ url: '/api/site?img=' + name });
  }
  return json({ error: 'not found' }, 404);
}
