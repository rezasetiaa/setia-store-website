/* SETIA STORE — editor konten website (dipakai dashboard admin) */
(function () {
  'use strict';
  const S = window.Setia;
  const { esc, toast, errMsg, busy } = S;

  // Definisi seluruh pengaturan yang bisa diubah admin.
  const T = (key, label, extra) => Object.assign({ key, label, type: 'text' }, extra || {});
  const SCHEMA = [
    { key: 'brand', title: 'Identitas toko', desc: 'Nama, slogan, dan logo.', fields: [
      T('name', 'Nama toko', { max: 60 }), T('tagline', 'Slogan singkat', { max: 60 }),
      T('logo_text', 'Teks logo (jika tanpa gambar)', { max: 4 }), T('logo_url', 'Gambar logo (opsional)', { type: 'image' }),
      T('since', 'Tahun berdiri', { max: 30, hint: 'Contoh: Est. 2019' })] },
    { key: 'seo', title: 'SEO & judul tab', desc: 'Yang tampil di Google dan tab browser.', fields: [
      T('title', 'Judul halaman', { max: 80 }), T('description', 'Deskripsi', { type: 'textarea', max: 300 })] },
    { key: 'announcement', title: 'Pengumuman atas', desc: 'Bar pengumuman di paling atas website.', fields: [
      T('enabled', 'Tampilkan pengumuman', { type: 'bool' }), T('text', 'Teks pengumuman', { max: 160 })] },
    { key: 'menu', title: 'Menu navigasi', desc: 'Urutan & tautan menu di header.', root: 'list', item: [
      T('label', 'Label', { max: 30 }), T('href', 'Tautan', { hint: '#katalog, #tentang, #ulasan, #faq, #kontak, akun.html, atau URL https://' })], newItem: { label: 'Menu baru', href: '#katalog' } },
    { key: 'hero', title: 'Bagian utama (hero)', desc: 'Judul besar di halaman depan.', fields: [
      T('eyebrow', 'Teks kecil di atas judul', { max: 60 }), T('title', 'Judul baris 1', { max: 60 }), T('title_emphasis', 'Judul baris 2 (miring)', { max: 60 }),
      T('subtitle', 'Deskripsi', { type: 'textarea', max: 400 }), T('cta_text', 'Teks tombol', { max: 30 }), T('image_url', 'Gambar (opsional, ditampilkan hitam-putih)', { type: 'image' }),
      T('stats', 'Poin keunggulan (maks. 3)', { type: 'list', max: 3, item: [T('title', 'Judul', { max: 30 }), T('text', 'Keterangan', { max: 60 })], newItem: { title: 'Baru', text: '' } })] },
    { key: 'catalog', title: 'Judul katalog', desc: 'Teks di atas daftar produk.', fields: [
      T('eyebrow', 'Teks kecil', { max: 40 }), T('title', 'Judul', { max: 80 }), T('subtitle', 'Deskripsi', { max: 200 })] },
    { key: 'about', title: 'Tentang kami', desc: 'Bagian putih “Tentang”.', fields: [
      T('enabled', 'Tampilkan bagian ini', { type: 'bool' }), T('eyebrow', 'Teks kecil', { max: 40 }), T('title', 'Judul', { max: 120 }),
      T('text', 'Isi', { type: 'textarea', max: 1500 }), T('image_url', 'Gambar (opsional)', { type: 'image' }),
      T('points', 'Poin', { type: 'list', max: 6, item: [T('title', 'Judul', { max: 50 }), T('text', 'Keterangan', { max: 120 })], newItem: { title: 'Poin baru', text: '' } })] },
    { key: 'reviews', title: 'Ulasan', desc: 'Bagian ulasan pelanggan.', fields: [
      T('enabled', 'Tampilkan bagian ulasan', { type: 'bool' }),
      T('auto_publish', 'Tayangkan ulasan baru otomatis (tanpa moderasi)', { type: 'bool' }),
      T('eyebrow', 'Teks kecil', { max: 40 }), T('title', 'Judul', { max: 80 })] },
    { key: 'faq', title: 'FAQ', desc: 'Pertanyaan yang sering diajukan.', fields: [
      T('enabled', 'Tampilkan FAQ', { type: 'bool' }), T('title', 'Judul', { max: 80 }),
      T('items', 'Daftar pertanyaan', { type: 'list', max: 30, item: [T('q', 'Pertanyaan', { max: 160 }), T('a', 'Jawaban', { type: 'textarea', max: 1000 })], newItem: { q: 'Pertanyaan baru?', a: '' } })] },
    { key: 'contact', title: 'Kontak', desc: 'WhatsApp admin dipakai untuk tombol konfirmasi pesanan.', fields: [
      T('whatsapp', 'Nomor WhatsApp admin', { hint: 'Contoh 081234567890 — otomatis diubah ke format 62.' }), T('phone_display', 'Nomor yang ditampilkan (opsional)'),
      T('email', 'Email'), T('address', 'Alamat', { type: 'textarea', max: 300 }), T('maps_url', 'Tautan Google Maps'),
      T('instagram', 'Instagram (username atau URL)'), T('tiktok', 'TikTok (username atau URL)'), T('hours', 'Jam operasional', { max: 120 })] },
    { key: 'footer', title: 'Footer', desc: 'Teks di bagian bawah.', fields: [
      T('text', 'Deskripsi singkat', { type: 'textarea', max: 300 }), T('copyright', 'Teks hak cipta', { max: 120 })] },
    { key: 'checkout', title: 'Checkout & status toko', desc: 'Buka/tutup toko, minimal belanja, pesan setelah order.', fields: [
      T('store_open', 'Toko menerima pesanan', { type: 'bool' }), T('closed_message', 'Pesan saat toko tutup', { max: 200 }),
      T('min_order', 'Minimal belanja (Rp, 0 = tanpa minimal)', { type: 'number', min: 0 }),
      T('notice', 'Catatan di keranjang', { type: 'textarea', max: 400 }), T('success_message', 'Pesan setelah pesanan dibuat', { type: 'textarea', max: 400 })] },
    { key: 'shipping', title: 'Metode pengiriman', desc: 'Ongkir otomatis ditambahkan ke total.', root: 'list', item: [
      T('id', 'Kode unik', { hint: 'huruf kecil/angka/_, jangan diubah setelah dipakai', slug: true }), T('label', 'Nama', { max: 60 }),
      T('fee', 'Ongkir (Rp)', { type: 'number', min: 0 }), T('needs_address', 'Wajib isi alamat', { type: 'bool' }),
      T('active', 'Aktif', { type: 'bool' }), T('note', 'Keterangan', { max: 160 })], newItem: { id: 'kirim_baru', label: 'Pengiriman baru', fee: 0, needs_address: true, active: true, note: '' } },
    { key: 'payments', title: 'Metode pembayaran', desc: 'Instruksi tampil ke customer setelah checkout. Kode cash_pickup/cod tidak dibatalkan otomatis.', root: 'list', item: [
      T('id', 'Kode unik', { hint: 'contoh: manual_transfer, qris, cash_pickup', slug: true }), T('label', 'Nama', { max: 60 }), T('active', 'Aktif', { type: 'bool' }),
      T('instructions', 'Instruksi pembayaran (no. rekening, a.n., dll.)', { type: 'textarea', max: 1000 }), T('image_url', 'Gambar (mis. QRIS)', { type: 'image' })],
      newItem: { id: 'metode_baru', label: 'Metode baru', active: true, instructions: '', image_url: '' } },
    { key: 'automation', title: 'Otomatisasi', desc: 'Aturan yang berjalan sendiri.', fields: [
      T('auto_cancel_hours', 'Batalkan otomatis pesanan belum dibayar setelah (jam, 0 = mati)', { type: 'number', min: 0 }),
      T('low_stock_threshold', 'Peringatan stok menipis jika stok ≤', { type: 'number', min: 0 })] }
  ];

  let ctx = null; // { container, settings, onSaved }
  const work = {}; // salinan yang sedang diedit per key

  const clone = v => JSON.parse(JSON.stringify(v));
  function getAt(obj, path) { return path.reduce((o, k) => (o == null ? undefined : o[k]), obj); }
  function setAt(obj, path, val) { let o = obj; for (let i = 0; i < path.length - 1; i++) o = o[path[i]]; o[path[path.length - 1]] = val; }

  function fieldHtml(f, val, path) {
    const p = esc(JSON.stringify(path));
    const id = 'cf_' + path.join('_');
    const hint = f.hint ? `<span class="hint">${esc(f.hint)}</span>` : '';
    if (f.type === 'bool') return `<label class="check" style="margin:4px 0 14px"><input type="checkbox" data-path="${p}" data-type="bool" ${val ? 'checked' : ''}> ${esc(f.label)}</label>`;
    if (f.type === 'textarea') return `<div class="field wide"><label for="${id}">${esc(f.label)}</label><textarea id="${id}" data-path="${p}" ${f.max ? `maxlength="${f.max}"` : ''}>${esc(val ?? '')}</textarea>${hint}</div>`;
    if (f.type === 'number') return `<div class="field"><label for="${id}">${esc(f.label)}</label><input id="${id}" type="number" step="1" ${f.min != null ? `min="${f.min}"` : ''} data-path="${p}" data-type="number" value="${esc(val ?? 0)}">${hint}</div>`;
    if (f.type === 'image') {
      const u = S.safeUrl(val);
      return `<div class="field wide"><label for="${id}">${esc(f.label)}</label><div class="img-field"><div class="preview">${u ? `<img src="${esc(u)}" alt="">` : 'Tidak ada'}</div>
        <input class="input" id="${id}" data-path="${p}" value="${esc(val ?? '')}" placeholder="URL gambar atau unggah →">
        <label class="btn ghost sm">Unggah<input type="file" accept="image/jpeg,image/png,image/webp" data-upload="${p}" hidden></label>
        ${u ? `<button class="btn ghost sm" type="button" data-clear="${p}">Hapus</button>` : ''}</div>${hint}</div>`;
    }
    if (f.type === 'list') return listHtml(f.item, Array.isArray(val) ? val : [], path, f.label, f.max);
    return `<div class="field"><label for="${id}">${esc(f.label)}</label><input id="${id}" data-path="${p}" ${f.slug ? 'data-slug="1"' : ''} ${f.max ? `maxlength="${f.max}"` : ''} value="${esc(val ?? '')}">${hint}</div>`;
  }
  function listHtml(itemFields, arr, path, label, max) {
    const p = esc(JSON.stringify(path));
    return `<div class="field wide"><span class="label">${esc(label || 'Daftar')}</span>
      ${arr.map((it, i) => `<div class="list-item"><div class="li-tools">
          <button type="button" title="Naik" data-move="${p}" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" title="Turun" data-move="${p}" data-i="${i}" data-d="1" ${i === arr.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" title="Hapus" data-del="${p}" data-i="${i}">✕</button></div>
          <div class="small muted" style="margin-bottom:8px">#${i + 1}</div>
          ${itemFields.map(f => fieldHtml(f, it ? it[f.key] : undefined, path.concat([i, f.key]))).join('')}</div>`).join('')}
      ${!max || arr.length < max ? `<button class="btn ghost sm" type="button" data-add="${p}">+ Tambah</button>` : ''}</div>`;
  }

  function groupBody(g) {
    const v = work[g.key];
    if (g.root === 'list') return listHtml(g.item, v, [], 'Daftar');
    return g.fields.map(f => fieldHtml(f, v[f.key], [f.key])).join('');
  }
  function newItemFor(g, path) {
    if (g.root === 'list' && path.length === 0) return clone(g.newItem);
    const f = g.fields.find(x => x.key === path[0]);
    return clone(f.newItem);
  }

  function renderGroup(g, open) {
    const el = document.querySelector(`[data-group="${g.key}"]`);
    const html = `<summary><span><b>${esc(g.title)}</b><small>${esc(g.desc)}</small></span></summary>
      <div class="set-body">${groupBody(g)}
      <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn solid sm" type="button" data-save="${g.key}">Simpan ${esc(g.title.toLowerCase())}</button><button class="btn ghost sm" type="button" data-reset="${g.key}">Batalkan perubahan</button></div></div>`;
    if (el) { el.innerHTML = html; if (open) el.open = true; }
    return `<details class="set-group" data-group="${g.key}">${html}</details>`;
  }

  function validate(g, v) {
    if (g.key === 'shipping' || g.key === 'payments') {
      if (!v.length) return 'Minimal harus ada satu metode.';
      const ids = new Set();
      for (const it of v) {
        if (!/^[a-z0-9_]{2,30}$/.test(it.id || '')) return `Kode "${it.id || ''}" tidak valid. Gunakan huruf kecil, angka, atau _ (2–30 karakter).`;
        if (ids.has(it.id)) return `Kode "${it.id}" dipakai lebih dari sekali.`;
        ids.add(it.id);
        if (!String(it.label || '').trim()) return 'Nama metode wajib diisi.';
        if (g.key === 'shipping' && (!(Number(it.fee) >= 0) || !Number.isFinite(Number(it.fee)))) return 'Ongkir harus angka 0 atau lebih.';
      }
      if (!v.some(x => x.active !== false)) return 'Minimal satu metode harus aktif.';
    }
    if (g.key === 'menu') for (const m of v) if (!String(m.label || '').trim()) return 'Label menu wajib diisi.';
    if (g.key === 'brand' && !String(v.name || '').trim()) return 'Nama toko wajib diisi.';
    if (g.key === 'contact' && v.whatsapp && (String(v.whatsapp).replace(/\D/g, '').length < 8)) return 'Nomor WhatsApp tidak valid.';
    return '';
  }
  function normalize(g, v) {
    if (g.key === 'shipping') v.forEach(s => { s.fee = Math.max(0, Math.round(Number(s.fee) || 0)); s.active = s.active !== false; s.needs_address = !!s.needs_address; });
    if (g.key === 'payments') v.forEach(s => { s.active = s.active !== false; });
    if (g.key === 'checkout') v.min_order = Math.max(0, Math.round(Number(v.min_order) || 0));
    if (g.key === 'automation') { v.auto_cancel_hours = Math.max(0, Math.round(Number(v.auto_cancel_hours) || 0)); v.low_stock_threshold = Math.max(0, Math.round(Number(v.low_stock_threshold) || 0)); }
    if (g.key === 'contact' && v.whatsapp) v.whatsapp = S.normPhone(v.whatsapp);
    return v;
  }

  async function save(key, btn) {
    const g = SCHEMA.find(x => x.key === key);
    const v = normalize(g, clone(work[key]));
    const bad = validate(g, v);
    if (bad) return toast(bad, true);
    await busy(btn, async () => {
      const { error } = await S.sb().from('site_settings').upsert({ key, value: v }, { onConflict: 'key' });
      if (error) return toast(errMsg(error), true);
      ctx.settings[key] = clone(v); work[key] = clone(v);
      renderGroup(g, true);
      toast(`${g.title} tersimpan & langsung tampil di website.`);
      if (ctx.onSaved) ctx.onSaved(key, v);
    });
  }

  function bind(container) {
    container.addEventListener('input', e => {
      const t = e.target; if (!t.dataset.path) return;
      const grp = t.closest('[data-group]').dataset.group;
      let val = t.dataset.type === 'bool' ? t.checked : t.dataset.type === 'number' ? (t.value === '' ? 0 : Number(t.value)) : t.value;
      if (t.dataset.slug) { val = String(val).toLowerCase().replace(/[^a-z0-9_]/g, '_'); if (val !== t.value) t.value = val; }
      setAt(work, [grp].concat(JSON.parse(t.dataset.path)), val);
      const prev = t.closest('.img-field'); if (prev) { const u = S.safeUrl(val); prev.querySelector('.preview').innerHTML = u ? `<img src="${esc(u)}" alt="">` : 'Tidak ada'; }
    });
    container.addEventListener('change', async e => {
      const t = e.target;
      if (t.dataset.type === 'bool') t.dispatchEvent(new Event('input', { bubbles: true }));
      if (!t.dataset.upload) return;
      const file = t.files[0]; if (!file) return;
      const bad = S.validImage(file, 5); if (bad) { toast(bad, true); t.value = ''; return; }
      const grpEl = t.closest('[data-group]'); const grp = grpEl.dataset.group;
      const g = SCHEMA.find(x => x.key === grp);
      const path = JSON.parse(t.dataset.upload);
      const label = t.closest('label'); label.firstChild.textContent = 'Mengunggah…';
      const name = 'site/' + S.safeFileName(file.name);
      const up = await S.sb().storage.from('product-images').upload(name, file, { contentType: file.type, upsert: false });
      if (up.error) { toast('Unggah gagal: ' + errMsg(up.error), true); label.firstChild.textContent = 'Unggah'; return; }
      const url = S.sb().storage.from('product-images').getPublicUrl(name).data.publicUrl;
      setAt(work, [grp].concat(path), url);
      renderGroup(g, true);
      toast('Gambar terunggah. Klik Simpan untuk menerapkan.');
    });
    container.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const grpEl = b.closest('[data-group]'); if (!grpEl) return;
      const grp = grpEl.dataset.group; const g = SCHEMA.find(x => x.key === grp);
      if (b.dataset.save) return save(grp, b);
      if (b.dataset.reset) { work[grp] = clone(ctx.settings[grp] ?? S.DEFAULTS[grp]); renderGroup(g, true); return; }
      if (b.dataset.clear) { setAt(work, [grp].concat(JSON.parse(b.dataset.clear)), ''); renderGroup(g, true); return; }
      const pathAttr = b.dataset.add || b.dataset.del || b.dataset.move;
      if (pathAttr === undefined) return;
      const path = JSON.parse(pathAttr);
      let arr = path.length ? getAt(work[grp], path) : work[grp];
      if (!Array.isArray(arr)) { arr = []; if (path.length) setAt(work[grp], path, arr); else work[grp] = arr; }
      const i = Number(b.dataset.i);
      if (b.dataset.add !== undefined) arr.push(newItemFor(g, path));
      else if (b.dataset.del !== undefined) arr.splice(i, 1);
      else { const j = i + Number(b.dataset.d); if (j >= 0 && j < arr.length) [arr[i], arr[j]] = [arr[j], arr[i]]; }
      renderGroup(g, true);
    });
  }

  window.SetiaContent = {
    render(container, settings, onSaved) {
      ctx = { container, settings, onSaved };
      for (const g of SCHEMA) {
        const cur = settings[g.key] ?? S.DEFAULTS[g.key];
        work[g.key] = clone(g.root === 'list' ? (Array.isArray(cur) ? cur : []) : Object.assign({}, S.DEFAULTS[g.key] || {}, cur || {}));
      }
      container.innerHTML = SCHEMA.map(g => renderGroup(g)).join('');
      if (!container.dataset.bound) { bind(container); container.dataset.bound = '1'; }
    }
  };
})();
