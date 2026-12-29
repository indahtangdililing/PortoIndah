// Local copy of the site: static files + the same backend as on Vercel, saving into ./data
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { handle } from './lib/server.mjs';
const dir = import.meta.dirname, port = +process.argv[2] || 5173, base = path.resolve(process.env.DATA_DIR || path.join(dir, 'data'));
if (fs.existsSync(path.join(dir, '.env'))) process.loadEnvFile(path.join(dir, '.env'));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
const OK = /^(index\.html|room\.js|room\.css|schema\.mjs|content\.json|[a-z-]+\.(webp|glb)|admin\/(index\.html|admin\.(js|css))|fonts\/[\w-]+\.woff2|assets\/(icon\.svg|img\/share\.jpg)|img\/[\w-]+\.webp|cv\/[\w-]+\.pdf)$/;
const at = n => { const p = path.resolve(base, n); if (!p.startsWith(base + path.sep)) throw new Error('path'); return p; };
const store = { read: async n => fs.existsSync(at(n)) ? fs.readFileSync(at(n)) : null, async write(n, b) { fs.mkdirSync(path.dirname(at(n)), { recursive: true }); fs.writeFileSync(at(n), b); }, list: async p => fs.existsSync(at(p)) ? fs.readdirSync(at(p)).map(f => p + f) : [], async remove(a) { a.forEach(n => fs.rmSync(at(n), { force: true })); } };
http.createServer(async (q, s) => {
  try {
    const u = new URL(q.url, `http://${q.headers.host || '127.0.0.1'}`);
    if (u.pathname === '/api/site') {
      const parts = []; let n = 0; for await (const c of q) { if ((n += c.length) > 5e6) { s.writeHead(413); return s.end(); } parts.push(c); }
      const r = await handle(new Request(u, { method: q.method, headers: q.headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(parts) }), store, process.env.ADMIN_PASSWORD, process.env.RESEND_API_KEY); s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer()));
    }
    let f = decodeURIComponent(u.pathname).slice(1) || 'index.html'; if (/^admin\/?$/.test(f)) f = 'admin/index.html';
    if (!OK.test(f) || !fs.existsSync(path.join(dir, f))) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': T[path.extname(f)], 'cache-control': 'no-cache' }); fs.createReadStream(path.join(dir, f)).pipe(s);
  } catch (e) { console.error(e); if (!s.headersSent) s.writeHead(500); s.end(); }
}).listen(port, '127.0.0.1', () => console.log('ready http://127.0.0.1:' + port));
