// Vercel function: the backend on top of a private Vercel Blob store
import { get, put, list, del } from '@vercel/blob';
import { handle } from '../lib/server.mjs';
const access = 'private', store = {
  async read(name, fresh) { const r = await get(name, { access, useCache: !fresh }); return r?.statusCode === 200 ? Buffer.from(await new Response(r.stream).arrayBuffer()) : null; },
  write: (name, body, contentType) => put(name, body, { access, contentType, addRandomSuffix: false, allowOverwrite: true }),
  async list(prefix) { const all = []; let cursor; do { const r = await list({ prefix, cursor }); all.push(...r.blobs.map(b => b.pathname)); cursor = r.cursor; } while (cursor); return all; },
  remove: names => del(names),
};
export default { async fetch(req) { try { return await handle(req, store, process.env.ADMIN_PASSWORD, process.env.RESEND_API_KEY); } catch (e) { console.error(e); return Response.json({ error: 'Penyimpanan sedang tidak bisa dihubungi. Perubahanmu belum tersimpan.' }, { status: 503 }); } } };
