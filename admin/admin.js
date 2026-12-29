import { SECTIONS, blank, clean } from '/schema.mjs';
const $ = s => document.querySelector(s), API = '/api/site';
const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };
async function call(act, { body, type = 'application/json', q = '' } = {}) {
  let r; try { r = await fetch(`${API}?do=${act}${q}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': type }, body: type === 'application/json' ? JSON.stringify(body) : body }); } catch { throw new Error('Tidak bisa terhubung. Cek internetmu, lalu coba lagi.'); }
  const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || `Gagal (${r.status}).`), { status: r.status, errors: d.errors }); return d;
}
let data, saved = '', version = '', tab = 'projects', pick = {}, past = [], errors = [], busy = false, timer;

/* ---------- Sign in ---------- */
async function start() {
  try {
    const d = await call('admin'); data = clean(d.data || await (await fetch('/content.json')).json()).data; saved = JSON.stringify(data); version = d.version; past = []; history_(d.history);
    $('#login').hidden = true; $('#app').hidden = false; $('#boot').hidden = true; if (SECTIONS[location.hash.slice(1)]) tab = location.hash.slice(1); tabs(); draw(); state();
  } catch (e) { $('#boot').hidden = true; $('#app').hidden = true; $('#login').hidden = false; $('#why').textContent = e.status === 401 ? '' : e.message; $('#pw').focus(); }
}
$('#login').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; $('#why').textContent = ''; try { await call('login', { body: { password: $('#pw').value } }); $('#pw').value = ''; if (data) { $('#login').hidden = true; $('#app').hidden = false; state('Kamu sudah masuk lagi. Tekan Simpan untuk menyimpan.'); } else await start(); } catch (x) { $('#why').textContent = x.message; } b.disabled = false; };
$('#out').onclick = async () => { if (changed()) return state('Simpan atau urungkan perubahanmu dulu sebelum keluar.', true); await call('logout', { body: {} }).catch(() => {}); location.reload(); };

/* ---------- State, undo, save ---------- */
const changed = () => !!data && JSON.stringify(data) !== saved;
function state(text, bad) { const c = changed(); $('#state').textContent = text || (c ? 'Ada perubahan yang belum disimpan.' : 'Semua sudah tersimpan.'); $('#state').className = bad ? 'bad' : ''; $('#save').disabled = busy || !c; $('#undo').disabled = busy || !past.length; }
const remember = () => { past.push({ d: JSON.stringify(data), tab, pick: { ...pick } }); if (past.length > 60) past.shift(); };
let typing = null; // one undo step per field, not per letter
const touch = key => { if (typing !== key) { remember(); typing = key; } };
$('#undo').onclick = () => { const p = past.pop(); if (!p) return; data = JSON.parse(p.d); tab = p.tab; pick = p.pick; typing = null; errors = []; tabs(); draw(); state(); };
$('#save').onclick = save;
async function save() {
  if (busy || !changed()) return; const c = clean(data); if (c.errors.length) return fail(c.errors);
  busy = true; const sent = JSON.stringify(data); state('Menyimpan…');
  try { const r = await call('save', { body: { data, version } }); version = r.version; if (JSON.stringify(data) === sent) data = r.data; saved = JSON.stringify(r.data); history_(r.history); errors = []; busy = false; typing = null; draw(); state(changed() ? '' : 'Tersimpan. Situs berubah dalam beberapa menit.'); }
  catch (e) { busy = false; if (e.errors) fail(e.errors); else if (e.status === 401) { $('#app').hidden = true; $('#login').hidden = false; $('#why').textContent = 'Sesimu habis. Masuk lagi, perubahanmu masih ada.'; $('#pw').focus(); } else state(e.message, true); }
}
function fail(list) { errors = list; const e = list[0]; tab = e.section; if (e.id) pick[tab] = e.id; tabs(); draw(); state(e.message, true); document.getElementById('f-' + e.field)?.focus(); }
addEventListener('beforeunload', e => { if (changed()) e.preventDefault(); });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } });
function history_(ids) {
  $('#oldwrap').hidden = !ids.length; const when = id => { const [d, t] = id.split('T'), [H, M, S] = t.split('-'); return new Date(`${d}T${H}:${M}:${S}Z`).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }); };
  $('#old').replaceChildren(h('option', { value: '' }, 'Pilih versi'), ...ids.map(id => h('option', { value: id }, when(id))));
}
$('#old').onchange = async e => { const id = e.target.value, name = e.target.selectedOptions[0].textContent; e.target.value = ''; if (!id) return; try { const d = (await call('version', { q: '&id=' + id })).data; remember(); data = clean(d).data; typing = null; errors = []; draw(); state(changed() ? `Versi ${name} dimuat. Tekan Simpan untuk memakainya, atau Urungkan.` : 'Versi itu sama dengan yang sekarang.'); } catch (x) { state(x.message, true); } };

/* ---------- Tabs and list ---------- */
function tabs() { $('#tabs').replaceChildren(...Object.entries(SECTIONS).map(([k, s]) => h('button', { type: 'button', 'aria-current': String(k === tab), onclick: () => { tab = k; history.replaceState(null, '', '#' + k); typing = null; tabs(); draw(); } }, s.label))); $('#tabs [aria-current=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
const S = () => SECTIONS[tab], item = () => S().single ? data[tab] : data[tab].find(x => x.id === pick[tab]);
function draw() { $('main').className = S().single ? 'single' : ''; $('#list').hidden = !!S().single; if (!S().single && !item()) pick[tab] = data[tab][0]?.id; if (!S().single) drawList(); drawForm(); }
function drawList() {
  const L = data[tab], move = (i, d) => { remember(); typing = null; [L[i], L[i + d]] = [L[i + d], L[i]]; drawList(); state(); $('#list').querySelectorAll('li')[i + d].querySelector(d < 0 ? '.up' : '.down').focus(); };
  $('#list').replaceChildren(h('button', { type: 'button', class: 'main', onclick: () => { remember(); typing = null; const id = 'n' + Date.now().toString(36); L.unshift({ id, ...blank(tab) }); pick[tab] = id; draw(); state(); $('#edit input')?.focus(); } }, `Tambah ${S().one}`),
    L.length ? h('ul', {}, L.map((x, i) => h('li', { class: x.id === pick[tab] ? 'on' : '' }, h('button', { type: 'button', class: 'pick', 'aria-current': String(x.id === pick[tab]), onclick: () => { pick[tab] = x.id; typing = null; draw(); if (innerWidth <= 820) $('#edit').scrollIntoView(); } }, h('b', {}, x[S().title] || 'Tanpa judul'), h('span', {}, x[S().sub] || ' ')),
      h('button', { type: 'button', class: 'mv up', disabled: i === 0, 'aria-label': `Naikkan ${x[S().title]}`, title: 'Naikkan', onclick: () => move(i, -1) }, '↑'), h('button', { type: 'button', class: 'mv down', disabled: i === L.length - 1, 'aria-label': `Turunkan ${x[S().title]}`, title: 'Turunkan', onclick: () => move(i, 1) }, '↓')))) : h('p', {}, `Belum ada isi. Tekan "Tambah ${S().one}" untuk mulai.`));
}

/* ---------- Form ---------- */
function drawForm() {
  const x = item(), box = $('#edit'); if (!x) return box.replaceChildren(); const title = h('h2', {}, S().single ? S().label : x[S().title] || `${S().one[0].toUpperCase()}${S().one.slice(1)} baru`);
  const set = (k, v, key) => { if (errors.length) { errors = errors.filter(e => e.field !== k); const f = document.getElementById('f-' + k); f?.classList.remove('bad'); f?.parentElement.querySelector('.err')?.remove(); } touch(key || `${tab}/${x.id}/${k}`); item()[k] = v; if (!S().single && (k === S().title || k === S().sub)) { const b = $('#list .on .pick'); if (b) { b.children[0].textContent = x[S().title] || 'Tanpa judul'; b.children[1].textContent = x[S().sub] || ' '; } if (k === S().title) title.textContent = v || 'Tanpa judul'; } state(); };
  const field = ([k, label, type, o = {}]) => {
    const t = type.replace('!', ''), id = 'f-' + k, er = errors.find(e => e.section === tab && e.field === k && (S().single || e.id === x.id)), cls = er ? 'bad' : null, v = x[k], tail = [o.hint && h('small', {}, o.hint), er && h('p', { class: 'err' }, er.message)];
    if (t === 'check') { const c = h('input', { type: 'checkbox', id, checked: v, onchange: () => set(k, c.checked) }); return h('label', { class: 'c' }, c, label); }
    if (t === 'tags') return h('fieldset', {}, h('legend', {}, label), Object.entries(o.of).map(([a, b]) => { const c = h('input', { type: 'checkbox', checked: v.includes(a), onchange: () => set(k, Object.keys(o.of).filter(y => y === a ? c.checked : item()[k].includes(y))) }); return h('label', { class: 'c' }, c, b); }));
    if (t === 'image') return h('div', { class: 'f' }, h('label', { for: id }, label), picture(k, v, id, o, set), ...tail);
    let e; if (t === 'select') { e = h('select', { id, class: cls, onchange: () => set(k, e.value) }, Object.entries(o.of).map(([a, b]) => h('option', { value: a }, b))); e.value = v; }
    else if (t === 'long' || t === 'lines') { e = h('textarea', { id, class: cls, oninput: () => set(k, t === 'lines' ? e.value.split('\n') : e.value) }); e.value = t === 'lines' ? v.join('\n') : v; }
    else { e = h('input', { type: 'text', id, class: cls, required: type.endsWith('!'), inputmode: t === 'link' ? 'url' : null, oninput: () => set(k, e.value) }); e.value = v; }
    return h('div', { class: 'f' }, h('label', { for: id }, label), e, ...tail);
  };
  box.replaceChildren(title, ...S().fields.map(field), ...(S().single ? [] : [h('div', { class: 'row' }, h('button', { type: 'button', class: 'del', onclick: () => { remember(); typing = null; const L = data[tab], i = L.indexOf(x); L.splice(i, 1); pick[tab] = L[Math.min(i, L.length - 1)]?.id; draw(); state(`"${x[S().title] || 'Tanpa judul'}" dihapus. Tekan Urungkan untuk mengembalikan.`); } }, `Hapus ${S().one}`))]));
}

/* ---------- Pictures: shrunk (and cropped if the frame needs it) here, before they are sent ---------- */
function picture(k, v, id, o, set) {
  const box = h('div', { class: 'pic' }), file = h('input', { type: 'file', accept: 'image/*', id }), where = { tab, id: item().id };
  const rest = src => box.replaceChildren(...(src ? [h('img', { src, alt: 'Gambar sekarang' })] : []), h('div', {}, file, src && !o.ratio ? h('button', { type: 'button', onclick: () => { set(k, ''); rest(''); } }, 'Hapus gambar') : ''));
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return; let bmp; try { bmp = await createImageBitmap(f); } catch { file.value = ''; return state('Gambar ini tidak bisa dibuka. Pakai JPG, PNG, atau WebP.', true); }
    const W = o.ratio ? 880 : Math.min(1400, bmp.width), H = Math.round(o.ratio ? W / o.ratio : W * bmp.height / bmp.width), c = h('canvas', { width: W, height: H, 'aria-label': 'Pratinjau potongan foto' }), g = c.getContext('2d'), fit = Math.max(W / bmp.width, H / bmp.height); let z = 1, x = 0.5, y = 0.5;
    const paint = () => { const w = bmp.width * fit * z, q = bmp.height * fit * z; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(bmp, (W - w) * x, (H - q) * y, w, q); }; paint();
    const zoom = h('input', { type: 'range', min: 1, max: 3, step: 0.01, value: 1, 'aria-label': 'Perbesar', oninput: () => { z = +zoom.value; paint(); } }); let d = null;
    if (o.ratio) { c.onpointerdown = e => { d = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); }; c.onpointerup = c.onpointercancel = () => { d = null; }; c.onpointermove = e => { if (!d) return; const s = W / c.clientWidth, w = bmp.width * fit * z - W, q = bmp.height * fit * z - H, lim = n => Math.min(1, Math.max(0, n)); if (w > 1) x = lim(x - (e.clientX - d[0]) * s / w); if (q > 1) y = lim(y - (e.clientY - d[1]) * s / q); d = [e.clientX, e.clientY]; paint(); }; }
    const use = h('button', { type: 'button', class: 'main', onclick: async () => {
      use.disabled = true; use.textContent = 'Mengunggah…';
      try { const b = await new Promise(r => c.toBlob(r, 'image/webp', 0.86)); if (b?.type !== 'image/webp') throw new Error('Browser ini tidak bisa membuat gambar WebP. Coba lewat Chrome.'); const { url } = await call('photo', { body: b, type: 'image/webp' }); const it = SECTIONS[where.tab].single ? data[where.tab] : data[where.tab].find(q => q.id === where.id); if (it) { remember(); typing = null; it[k] = url; } if (box.isConnected) rest(url); state(); }
      catch (e) { use.disabled = false; use.textContent = 'Pakai gambar ini'; state(e.message, true); }
    } }, 'Pakai gambar ini');
    box.replaceChildren(c, h('div', {}, o.ratio ? h('small', {}, 'Geser foto untuk mengatur posisinya.') : '', o.ratio ? zoom : '', h('div', { class: 'row' }, use, h('button', { type: 'button', onclick: () => { file.value = ''; rest(v); } }, 'Batal'))));
  };
  rest(v); return box;
}
start();
