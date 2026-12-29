// What can be edited. The admin page draws its forms from this and the server checks every save against it.
export const FOLDERS = { security: 'Security', systems: 'Systems', web: 'Web and mobile', data: 'Data and AI', algo: 'Algorithms' };
export const STATUS = { reading: 'Reading now', finished: 'Finished', want: 'Want to read' };
export const LOGOS = {"scikitlearn": "scikit-learn", "ai": "AI (jaringan)", "cplusplus": "C++", "lock": "Gembok", "shield": "Perisai", "key": "Kunci", "code": "Kode (lainnya)", "python": "Python", "go": "Go", "typescript": "TypeScript", "javascript": "JavaScript", "openjdk": "Java", "kotlin": "Kotlin", "c": "C", "php": "PHP", "springboot": "Spring Boot", "laravel": "Laravel", "nextdotjs": "Next.js", "react": "React", "nodedotjs": "Node.js", "flutter": "Flutter", "postgresql": "PostgreSQL", "mysql": "MySQL", "redis": "Redis", "docker": "Docker", "linux": "Linux", "git": "Git", "burpsuite": "Burp Suite", "wireshark": "Wireshark", "owasp": "OWASP", "numpy": "NumPy", "pandas": "pandas"};
// [key, label, type, options]; types: text long lines link image tags select check. "!" after the type = required
export const SECTIONS = {
  projects: { label: 'Projects', one: 'project', title: 'name', sub: 'kind', fields: [['name', 'Nama', 'text!'], ['kind', 'Jenis', 'text', { hint: 'Contoh: Auction platform' }], ['summary', 'Ringkasan', 'long'], ['points', 'Poin penting', 'lines', { hint: 'Satu poin per baris' }], ['stack', 'Teknologi', 'text', { hint: 'Pisahkan dengan koma' }], ['tags', 'Folder', 'tags', { of: FOLDERS }], ['featured', 'Tampilkan sebagai unggulan', 'check'], ['link', 'Link', 'link', { hint: 'Kosongkan kalau repo privat' }], ['image', 'Gambar', 'image']] },
  books: { label: 'Buku', one: 'buku', title: 'title', sub: 'author', fields: [['title', 'Judul', 'text!'], ['author', 'Penulis', 'text'], ['status', 'Status', 'select', { of: STATUS }], ['rating', 'Nilai', 'select', { of: { '': 'Tanpa nilai', 5: '5 dari 5', 4: '4 dari 5', 3: '3 dari 5', 2: '2 dari 5', 1: '1 dari 5' } }], ['year', 'Tahun dibaca', 'text'], ['note', 'Review kamu', 'long', { hint: 'Mengambang di sebelah kanan sampul waktu bukunya diambil. Baris kosong memulai paragraf baru.' }], ['cover', 'Sampul (unggah sendiri)', 'image', { ratio: 0.66 }], ['ol', 'Nomor sampul Open Library', 'text', { hint: 'Dipakai kalau tidak ada sampul yang diunggah. Angkanya ada di alamat gambar sampul di openlibrary.org.' }], ['pages', 'Jumlah halaman', 'text', { hint: 'Menentukan tebal bukunya' }], ['link', 'Link', 'link']] },
  photos: { label: 'Galeri foto', one: 'foto', title: 'caption', sub: 'place', fields: [['image', 'Foto', 'image', { ratio: 0.88 }], ['caption', 'Cerita di balik kartu', 'long!', { hint: 'Muncul waktu kartunya dibalik' }], ['place', 'Tempat atau tanggal', 'text']] },
  work: { label: 'Pengalaman kerja', one: 'pengalaman', title: 'role', sub: 'org', fields: [['role', 'Posisi', 'text!'], ['org', 'Perusahaan', 'text!'], ['period', 'Periode', 'text', { hint: 'Contoh: Jun – Aug 2026' }], ['points', 'Yang dikerjakan', 'lines', { hint: 'Satu poin per baris' }], ['stack', 'Teknologi', 'text', { hint: 'Pisahkan dengan koma' }]] },
  skills: { label: 'Skills', one: 'skill', title: 'name', sub: 'logo', fields: [['name', 'Nama', 'text!'], ['logo', 'Logo di kubus', 'select', { of: LOGOS }]] },
  profile: { label: 'Profil dan foto', single: true, fields: [['photo', 'Foto di bingkai', 'image', { ratio: 0.8 }], ['photoAlt', 'Deskripsi foto', 'text', { hint: 'Dibacakan untuk pengunjung yang tidak bisa melihat gambar' }], ['name', 'Nama lengkap', 'text!'], ['story', 'Cerita di cermin', 'long', { hint: 'Diketik pelan-pelan saat pengunjung melihat cermin. Paling enak dibaca kalau di bawah 100 kata.' }]] },
  organisations: { label: 'Leadership', one: 'organisasi', title: 'role', sub: 'org', fields: [['role', 'Jabatan', 'text!'], ['org', 'Organisasi', 'text!'], ['period', 'Periode', 'text'], ['detail', 'Keterangan', 'long']] },
  papers: { label: 'Papers', one: 'paper', title: 'title', sub: 'topic', fields: [['title', 'Judul', 'text!'], ['detail', 'Isi singkat', 'long'], ['topic', 'Topik', 'text'], ['link', 'Link', 'link'], ['image', 'Gambar', 'image']] },
  contact: { label: 'Kontak', one: 'kontak', title: 'label', sub: 'text', fields: [['label', 'Jenis', 'text!'], ['text', 'Tulisan', 'text!'], ['link', 'Link', 'link']] },
};
const LIMIT = { text: 300, long: 3000, link: 600 }, NEW = { text: '', long: '', link: '', image: '', lines: [], tags: [], check: false, select: '' };
export const okLink = v => v === '' || /^(https?:\/\/[^\s<>"']+|mailto:[^\s<>"']+@[^\s<>"']+|\/(?!\/)[\w./()%-]+)$/.test(v);
export const okImage = v => v === '' || /^(\/img\/[\w.-]+|\/api\/site\?img=[\w-]+\.webp)$/.test(v);
export const blank = key => Object.fromEntries(SECTIONS[key].fields.map(([k, , t, o]) => [k, t.startsWith('select') ? Object.keys(o.of)[0] : structuredClone(NEW[t.replace('!', '')])]));
/** Returns { data, errors }: only known fields, right types, safe links. */
export function clean(input) {
  const errors = [], data = {};
  const one = (key, raw, where) => {
    const out = {};
    for (const [k, label, type, o = {}] of SECTIONS[key].fields) {
      const t = type.replace('!', ''), bad = m => errors.push({ section: key, id: raw?.id, field: k, message: `${where}: ${label} ${m}` }); let v = raw?.[k];
      if (t === 'check') out[k] = v === true;
      else if (t === 'lines') out[k] = (Array.isArray(v) ? v : []).map(x => String(x).trim()).filter(Boolean).slice(0, 20).map(x => x.slice(0, 400));
      else if (t === 'tags') out[k] = (Array.isArray(v) ? v : []).filter(x => Object.hasOwn(o.of, x));
      else {
        v = String(v ?? '').trim();
        if (t === 'select') { if (!Object.hasOwn(o.of, v)) v = blank(key)[k]; }
        else if (t === 'link' && !okLink(v)) bad('harus diawali https://');
        else if (t === 'image' && !okImage(v)) bad('tidak dikenali');
        else if (v.length > (LIMIT[t] || 600)) bad(`terlalu panjang (maksimal ${LIMIT[t]} huruf)`);
        if (type.endsWith('!') && !v) bad('belum diisi');
        out[k] = v;
      }
    }
    return out;
  };
  for (const [key, s] of Object.entries(SECTIONS)) {
    if (s.single) { data[key] = one(key, input?.[key], s.label); continue; }
    const seen = new Set(); data[key] = (Array.isArray(input?.[key]) ? input[key] : []).slice(0, 300).map((raw, i) => { let id = String(raw?.id ?? '').replace(/[^\w-]/g, '').slice(0, 60) || `n${i}`; while (seen.has(id)) id += 'x'; seen.add(id); return { id, ...one(key, { ...raw, id }, `${s.label}, "${String(raw?.[s.title] || 'tanpa judul').slice(0, 40)}"`) }; });
  }
  return { data, errors };
}
