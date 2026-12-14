/* SETIA STORE — halaman toko (katalog, keranjang, checkout, lacak pesanan) */
(function () {
  'use strict';
  const S = window.Setia;
  const { $, $$, esc, rupiah, toast, errMsg, busy, safeUrl } = S;
  const CART_KEY = 'setia_cart_v3';
  const LAST_KEY = 'setia_last_order';

  const state = {
    settings: JSON.parse(JSON.stringify(S.DEFAULTS)),
    products: [], categories: [], reviews: [], ratings: {},
    cart: [], cat: 'Semua', session: null, profile: null,
    step: 'cart', form: {}, voucher: null, result: null, loaded: false, error: ''
  };

  /* ---------- keranjang (localStorage) ---------- */
  function loadCart() {
    try {
      const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      state.cart = Array.isArray(raw) ? raw.filter(x => x && Number.isInteger(x.product_id) && Number.isInteger(x.qty) && x.qty > 0)
        .map(x => ({ key: String(x.key || Math.random()), product_id: x.product_id, qty: Math.min(x.qty, 999), note: String(x.note || '').slice(0, 300) })) : [];
    } catch (e) { state.cart = []; }
  }
  function saveCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch (e) { /* penyimpanan penuh/privat */ } }
  const productById = id => state.products.find(p => p.id === id);
  /** Sesuaikan keranjang dengan katalog terbaru (produk nonaktif dihapus, jumlah dibatasi stok). */
  function reconcileCart() {
    const before = JSON.stringify(state.cart);
    state.cart = state.cart.filter(it => productById(it.product_id));
    const used = {};
    for (const it of state.cart) {
      const p = productById(it.product_id);
      if (p.stock != null) {
        const left = Math.max(p.stock - (used[p.id] || 0), 0);
        it.qty = Math.min(it.qty, left);
        used[p.id] = (used[p.id] || 0) + it.qty;
      }
    }
    state.cart = state.cart.filter(it => it.qty > 0);
    if (JSON.stringify(state.cart) !== before) { saveCart(); return true; }
    return false;
  }
  const cartQtyOf = (pid, exceptKey) => state.cart.filter(c => c.product_id === pid && c.key !== exceptKey).reduce((s, c) => s + c.qty, 0);
  const subtotal = () => state.cart.reduce((s, it) => { const p = productById(it.product_id); return s + (p ? p.price * it.qty : 0); }, 0);
  const needsQuote = () => state.cart.some(it => { const p = productById(it.product_id); return p && p.price === 0; });

  function addToCart(pid, qty, note) {
    const p = productById(pid);
    if (!p) return false;
    qty = Math.max(1, Math.min(999, parseInt(qty, 10) || 1));
    note = String(note || '').trim().slice(0, 300);
    const existing = state.cart.find(c => c.product_id === pid && c.note === note);
    const inCart = cartQtyOf(pid);
    if (p.stock != null && inCart + qty > p.stock) {
      toast(p.stock - inCart > 0 ? `Stok ${p.name} tersisa ${p.stock - inCart} lagi.` : `Stok ${p.name} sudah habis / sudah semua di keranjang.`, true);
      return false;
    }
    if (existing) existing.qty = Math.min(999, existing.qty + qty);
    else state.cart.push({ key: Date.now() + '-' + Math.random().toString(36).slice(2, 7), product_id: pid, qty, note });
    saveCart(); state.voucher = null; renderCartCount();
    return true;
  }

  /* ---------- render konten situs ---------- */
  function renderSite() {
    const st = state.settings;
    S.setMeta(st);
    const b = st.brand;
    $('#brand').innerHTML = `${S.brandMark(b)}<span><span class="brand-name">${esc(b.name)}</span><span class="brand-tag">${esc(b.tagline)}</span></span>`;

    const an = st.announcement;
    $('#announce').textContent = an.text || '';
    $('#announce').classList.toggle('hidden', !(an.enabled && an.text));

    const menu = (Array.isArray(st.menu) ? st.menu : []).filter(m => m && m.label);
    $('#menu').innerHTML = menu.map(m => `<a href="${esc(safeUrl(m.href) || '#')}">${esc(m.label)}</a>`).join('');
    $('#mobileMenu').innerHTML = menu.map(m => `<a href="${esc(safeUrl(m.href) || '#')}">${esc(m.label)}</a>`).join('') +
      `<button type="button" data-act="track">Lacak pesanan</button><a href="akun.html">Akun saya</a>`;

    const h = st.hero;
    $('#heroEyebrow').textContent = [h.eyebrow, b.since].filter(Boolean).join(' · ');
    $('#heroTitle').innerHTML = `${esc(h.title)}${h.title_emphasis ? ` <em>${esc(h.title_emphasis)}</em>` : ''}`;
    $('#heroSubtitle').textContent = h.subtitle || '';
    $('#heroCta').textContent = h.cta_text || 'Jelajahi katalog';
    const heroImg = safeUrl(h.image_url);
    $('#heroArt').innerHTML = heroImg
      ? `<img src="${esc(heroImg)}" alt="${esc(b.name)}"><span class="frame" style="border-color:#fff"></span>`
      : `<span class="frame"></span><div class="cap">${esc(b.tagline)}</div><div class="big">${esc(b.logo_text || 'SS')}</div><div class="cap">${esc(b.name)}${b.since ? ' — ' + esc(b.since) : ''}</div>`;
    const stats = (Array.isArray(h.stats) ? h.stats : []).filter(x => x && x.title).slice(0, 3);
    $('#stats').innerHTML = stats.map(x => `<div><strong>${esc(x.title)}</strong><span>${esc(x.text)}</span></div>`).join('');
    $('#stats').classList.toggle('hidden', !stats.length);
    $('#stats').style.gridTemplateColumns = `repeat(${Math.max(stats.length, 1)},1fr)`;

    const c = st.catalog;
    $('#catEyebrow').textContent = c.eyebrow || '';
    $('#catTitle').textContent = c.title || '';
    $('#catSubtitle').textContent = c.subtitle || '';

    const a = st.about;
    $('#tentang').classList.toggle('hidden', !a.enabled);
    $('#aboutEyebrow').textContent = a.eyebrow || '';
    $('#aboutTitle').textContent = a.title || '';
    $('#aboutText').textContent = a.text || '';
    const aImg = safeUrl(a.image_url);
    $('#aboutImg').innerHTML = aImg ? `<img src="${esc(aImg)}" alt="">` : `<span class="big">${esc(b.logo_text || 'SS')}</span>`;
    $('#aboutPoints').innerHTML = (Array.isArray(a.points) ? a.points : []).filter(p => p && p.title)
      .map((p, i) => `<div><i>${String(i + 1).padStart(2, '0')}</i><span><b>${esc(p.title)}</b><br>${esc(p.text)}</span></div>`).join('');

    const r = st.reviews;
    $('#ulasan').classList.toggle('hidden', !r.enabled);
    $('#revEyebrow').textContent = r.eyebrow || '';
    $('#revTitle').textContent = r.title || '';

    const f = st.faq;
    const items = (Array.isArray(f.items) ? f.items : []).filter(x => x && x.q);
    $('#faq').classList.toggle('hidden', !f.enabled || !items.length);
    $('#faqTitle').textContent = f.title || '';
    $('#faqList').innerHTML = items.map(x => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('');

    renderContact();
    renderStoreNotice();
  }

  function socialUrl(v, base) {
    v = String(v || '').trim();
    if (!v) return '';
    if (/^https?:\/\//i.test(v)) return v;
    return base + v.replace(/^@/, '');
  }
  function renderContact() {
    const { contact: ct, brand: b, footer: ft } = state.settings;
    $('#contactBrand').textContent = b.name;
    $('#footerText').textContent = ft.text || '';
    $('#copyright').textContent = ft.copyright || `© ${new Date().getFullYear()} ${b.name}`;
    const wa = S.waLink(ct.whatsapp, `Halo ${b.name}, saya ingin bertanya.`);
    $('#contactCta').innerHTML = (wa ? `<a class="btn solid" href="${esc(wa)}" target="_blank" rel="noopener">Chat WhatsApp</a>` : '') +
      `<a class="btn ghost" href="#katalog">Belanja sekarang</a>`;
    const dd = (label, val, href) => val ? `<div><dt>${esc(label)}</dt><dd>${href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(val)}</a>` : esc(val)}</dd></div>` : '';
    $('#contactList1').innerHTML = dd('Alamat', ct.address, safeUrl(ct.maps_url)) + dd('Jam operasional', ct.hours);
    $('#contactList2').innerHTML =
      dd('WhatsApp', ct.phone_display || (ct.whatsapp ? '+' + S.normPhone(ct.whatsapp) : ''), wa) +
      dd('Email', ct.email, ct.email ? 'mailto:' + ct.email : '') +
      dd('Instagram', ct.instagram ? '@' + String(ct.instagram).replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/$/, '') : '', socialUrl(ct.instagram, 'https://instagram.com/')) +
      dd('TikTok', ct.tiktok ? '@' + String(ct.tiktok).replace(/^@/, '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/i, '').replace(/\/$/, '') : '', socialUrl(ct.tiktok, 'https://www.tiktok.com/@'));
  }
  function renderStoreNotice() {
    const ck = state.settings.checkout;
    let html = '';
    if (state.error) html = `<div class="notice err" style="margin-bottom:22px">${esc(state.error)}</div>`;
    else if (ck.store_open === false) html = `<div class="notice" style="margin-bottom:22px"><b>Toko sedang tutup.</b> ${esc(ck.closed_message || '')}</div>`;
    $('#storeNotice').innerHTML = html;
  }

  /* ---------- katalog ---------- */
  function renderChips() {
    const used = new Set(state.products.map(p => p.category));
    const ordered = state.categories.map(c => c.name).filter(n => used.has(n));
    for (const n of used) if (!ordered.includes(n)) ordered.push(n);
    const cats = ['Semua'].concat(ordered);
    if (!cats.includes(state.cat)) state.cat = 'Semua';
    $('#chips').innerHTML = cats.map(c => `<button type="button" class="chip ${c === state.cat ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
  }
  function stars(n) { const r = Math.round(n); return '★'.repeat(r) + '☆'.repeat(5 - r); }
  function productArt(p, cls = '') {
    const img = safeUrl(p.image_url);
    return img ? `<img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy">` : `<span class="p-symbol ${cls}" aria-hidden="true">${esc(p.symbol || '✦')}</span>`;
  }
  const priceText = p => p.display_price || (p.price > 0 ? rupiah(p.price) : 'Hubungi admin');
  const soldOut = p => p.stock != null && p.stock <= 0;

  function renderProducts() {
    const box = $('#products');
    if (!state.loaded) return;
    const q = ($('#search').value || '').trim().toLowerCase();
    let list = state.products.filter(p => (state.cat === 'Semua' || p.category === state.cat) &&
      (!q || (p.name + ' ' + p.description + ' ' + p.category + ' ' + p.tag).toLowerCase().includes(q)));
    const sort = $('#sort').value;
    const base = (a, b) => (b.featured - a.featured) || (a.sort_order - b.sort_order) || (a.id - b.id);
    const fn = {
      default: base, popular: (a, b) => (b.sold_count - a.sold_count) || base(a, b),
      price_asc: (a, b) => (a.price - b.price) || base(a, b), price_desc: (a, b) => (b.price - a.price) || base(a, b),
      name: (a, b) => a.name.localeCompare(b.name, 'id')
    }[sort] || base;
    list = list.slice().sort(fn);
    if (!list.length) {
      box.innerHTML = `<div class="empty" style="grid-column:1/-1;background:var(--black);border:0">${state.products.length ? 'Produk tidak ditemukan. Coba kata kunci atau kategori lain.' : 'Belum ada produk yang ditampilkan.'}</div>`;
      return;
    }
    box.innerHTML = list.map(p => {
      const rt = state.ratings[p.id];
      return `<article class="product" data-open="${p.id}" tabindex="0" role="button" aria-label="Lihat ${esc(p.name)}">
        <div class="p-art">${p.tag ? `<span class="p-tag">${esc(p.tag)}</span>` : ''}${productArt(p)}${soldOut(p) ? '<span class="p-out">Stok habis</span>' : ''}</div>
        <div class="p-info"><span class="p-cat">${esc(p.category)}</span><h3 class="p-name">${esc(p.name)}</h3>
          ${rt ? `<div class="p-rate"><span class="stars">${stars(rt.avg)}</span> ${rt.avg.toFixed(1)} (${rt.count})</div>` : ''}
          <p class="p-desc">${esc(p.description)}</p>
          <div class="p-foot"><span class="p-price">${esc(priceText(p))}</span>
          <button class="p-add" type="button" data-add="${p.id}" aria-label="Tambah ${esc(p.name)} ke keranjang" ${soldOut(p) ? 'disabled' : ''}>+</button></div>
        </div></article>`;
    }).join('');
  }

  function openProduct(id) {
    const p = productById(id);
    if (!p) return;
    const rt = state.ratings[p.id];
    const revs = state.reviews.filter(r => r.product_id === p.id).slice(0, 3);
    const left = p.stock == null ? null : Math.max(p.stock - cartQtyOf(p.id), 0);
    $('#productModalBox').innerHTML = `
      <div class="modal-head"><span class="eyebrow">${esc(p.category)}</span><button class="icon-btn" type="button" data-close="productModal" aria-label="Tutup">✕</button></div>
      <div class="pm"><div class="pm-art">${productArt(p)}</div>
      <div class="pm-info">
        ${p.tag ? `<span class="badge on">${esc(p.tag)}</span>` : ''}
        <h3>${esc(p.name)}</h3>
        ${rt ? `<div class="small"><span class="stars">${stars(rt.avg)}</span> ${rt.avg.toFixed(1)} dari ${rt.count} ulasan</div>` : ''}
        <div class="pm-price">${esc(priceText(p))}</div>
        <p class="pm-desc">${esc(p.description)}</p>
        ${p.price === 0 ? '<div class="notice" style="margin-bottom:16px">Harga produk ini dikonfirmasi admin setelah pesanan masuk.</div>' : ''}
        ${left != null ? `<p class="small muted">Stok tersedia: ${left}</p>` : ''}
        <form id="pmForm">
          <div class="field"><label for="pmNote">Catatan custom (opsional)</label><textarea id="pmNote" maxlength="300" placeholder="Contoh: nama “RINA”, warna hitam, ukuran 5 cm"></textarea></div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <div class="qty"><button type="button" data-step="-1" aria-label="Kurangi">−</button><input id="pmQty" type="number" min="1" max="${left != null ? Math.max(left, 1) : 999}" value="1" aria-label="Jumlah"><button type="button" data-step="1" aria-label="Tambah">+</button></div>
            <button class="btn solid" style="flex:1" type="submit" ${left === 0 || state.settings.checkout.store_open === false ? 'disabled' : ''}>${left === 0 ? 'Stok habis' : 'Tambah ke keranjang'}</button>
          </div>
        </form>
        ${revs.length ? `<hr class="divider"><div class="eyebrow" style="margin-bottom:10px">Ulasan</div>${revs.map(r => `<div style="margin-bottom:12px"><span class="stars small">${stars(r.rating)}</span><div class="small" style="color:var(--soft)">${esc(r.review_text || '—')}</div><div class="small muted">${esc(maskName(r.customer_name))}</div></div>`).join('')}` : ''}
      </div></div>`;
    S.openLayer('productModal'); $('#overlay').classList.add('show');
    const qty = $('#pmQty');
    $('#productModalBox').querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => {
      const max = parseInt(qty.max, 10) || 999;
      qty.value = Math.max(1, Math.min(max, (parseInt(qty.value, 10) || 1) + Number(b.dataset.step)));
    }));
    $('#pmForm').addEventListener('submit', e => {
      e.preventDefault();
      if (addToCart(p.id, qty.value, $('#pmNote').value)) { closeAll(); toast(`${p.name} ditambahkan ke keranjang.`); openCart(); }
    });
  }

  function maskName(n) {
    const parts = String(n || 'Pelanggan').trim().split(/\s+/);
    return parts.map((w, i) => i === 0 ? w : w[0] + '.').join(' ');
  }

  function renderReviews() {
    const list = state.reviews.slice(0, 6);
    const all = state.reviews;
    if (all.length) {
      const avg = all.reduce((s, r) => s + r.rating, 0) / all.length;
      $('#revSummary').textContent = `Rata-rata ${avg.toFixed(1)} dari 5 · ${all.length} ulasan terverifikasi`;
    } else $('#revSummary').textContent = 'Ulasan terverifikasi dari pelanggan akan tampil di sini.';
    $('#reviews').innerHTML = list.length ? list.map(r => `<article class="review"><span class="stars">${stars(r.rating)}</span>
      <p>“${esc(r.review_text || 'Puas dengan pesanan saya.')}”</p>
      ${r.admin_reply ? `<div class="reply"><b>Balasan toko:</b> ${esc(r.admin_reply)}</div>` : ''}
      <div class="who">${esc(maskName(r.customer_name))}${r.product_name ? ' · ' + esc(r.product_name) : ''} · ${S.fmtDate(r.created_at, false)}</div></article>`).join('')
      : `<div class="empty" style="grid-column:1/-1">Belum ada ulasan. Jadilah yang pertama setelah pesananmu selesai.</div>`;
  }

  /* ---------- drawer keranjang / checkout ---------- */
  function renderCartCount() {
    const n = state.cart.reduce((s, c) => s + c.qty, 0);
    $('#cartCount').textContent = n > 99 ? '99+' : n;
  }
  function openCart() {
    if (state.step === 'done' && !state.result) state.step = 'cart';
    renderDrawer();
    $('#overlay').classList.add('show'); S.openLayer('drawer');
  }
  function closeAll() {
    ['drawer', 'productModal', 'trackModal'].forEach(S.closeLayer);
    $('#overlay').classList.remove('show');
    if (state.step === 'done') { state.step = 'cart'; state.result = null; }
  }
  const shippingOpts = () => (Array.isArray(state.settings.shipping) ? state.settings.shipping : []).filter(s => s && s.id && s.active !== false);
  const paymentOpts = () => (Array.isArray(state.settings.payments) ? state.settings.payments : []).filter(s => s && s.id && s.active !== false);

  function totals() {
    const sub = subtotal();
    const ship = shippingOpts().find(s => s.id === state.form.shipping);
    const fee = ship ? Math.max(Number(ship.fee) || 0, 0) : 0;
    const disc = state.voucher ? Math.min(state.voucher.discount, sub) : 0;
    return { sub, fee, disc, total: Math.max(sub - disc + fee, 0) };
  }

  function renderDrawer() {
    const body = $('#drawerBody'), foot = $('#drawerFoot');
    const steps = n => `<div class="steps">${[1, 2, 3].map(i => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</div>`;
    if (state.step === 'done' && state.result) return renderDone(body, foot, steps);

    if (!state.cart.length) state.step = 'cart';
    if (state.step === 'cart') {
      $('#drawerTitle').textContent = 'Keranjang';
      if (!state.cart.length) {
        body.innerHTML = `${steps(1)}<div class="empty">Keranjangmu masih kosong.<br><br><button class="btn ghost sm" type="button" data-act="shop">Lihat katalog</button></div>`;
        foot.innerHTML = '';
        return;
      }
      body.innerHTML = steps(1) + state.cart.map(it => {
        const p = productById(it.product_id);
        return `<div class="cart-item"><div class="cart-thumb">${productArt(p)}</div>
          <div><h4>${esc(p.name)}</h4><div class="small muted">${esc(priceText(p))}</div>${it.note ? `<div class="note">Catatan: ${esc(it.note)}</div>` : ''}
          <div class="row"><div class="qty"><button type="button" data-qty="${esc(it.key)}" data-d="-1" aria-label="Kurangi">−</button><span>${it.qty}</span><button type="button" data-qty="${esc(it.key)}" data-d="1" aria-label="Tambah">+</button></div>
          <button class="link small" type="button" data-note="${esc(it.key)}">${it.note ? 'Ubah' : 'Tambah'} catatan</button>
          <button class="link small" type="button" data-remove="${esc(it.key)}">Hapus</button></div></div>
          <strong class="small">${p.price ? rupiah(p.price * it.qty) : 'Konfirmasi'}</strong></div>`;
      }).join('') + (state.settings.checkout.notice ? `<div class="notice" style="margin-top:18px">${esc(state.settings.checkout.notice)}</div>` : '');
      const sub = subtotal();
      const minOrder = Number(state.settings.checkout.min_order) || 0;
      const closed = state.settings.checkout.store_open === false;
      const belowMin = minOrder > 0 && sub < minOrder && !needsQuote();
      foot.innerHTML = `<div class="sum-row total" style="border:0;margin:0;padding-top:0"><span>Subtotal</span><span>${rupiah(sub)}${needsQuote() ? ' + konfirmasi' : ''}</span></div>
        ${belowMin ? `<p class="small muted">Minimal belanja ${rupiah(minOrder)}.</p>` : ''}
        ${closed ? `<p class="small">${esc(state.settings.checkout.closed_message || 'Toko sedang tutup.')}</p>` : ''}
        <button class="btn solid block" type="button" data-act="checkout" style="margin-top:10px" ${closed || belowMin || state.error ? 'disabled' : ''}>Lanjut ke checkout</button>`;
      return;
    }

    // langkah 2: formulir checkout
    $('#drawerTitle').textContent = 'Checkout';
    const f = state.form;
    const ships = shippingOpts(), pays = paymentOpts();
    if (!ships.find(s => s.id === f.shipping)) f.shipping = ships[0] ? ships[0].id : '';
    if (!pays.find(s => s.id === f.payment)) f.payment = pays[0] ? pays[0].id : '';
    const ship = ships.find(s => s.id === f.shipping);
    const t = totals();
    body.innerHTML = `${steps(2)}
      <form id="checkoutForm" novalidate>
        ${state.session ? `<p class="small muted" style="margin-top:0">Masuk sebagai ${esc(state.session.user.email)} — pesanan tersimpan di akunmu.</p>` : `<p class="small muted" style="margin-top:0">Punya akun? <a href="akun.html">Masuk</a> agar pesanan tersimpan & bisa unggah bukti bayar. Tanpa akun tetap bisa pesan.</p>`}
        <div class="field"><label for="cName">Nama lengkap *</label><input id="cName" name="name" maxlength="100" required autocomplete="name" value="${esc(f.name || '')}"></div>
        <div class="grid2">
          <div class="field"><label for="cPhone">No. WhatsApp *</label><input id="cPhone" name="phone" maxlength="25" required inputmode="tel" autocomplete="tel" placeholder="08xxxxxxxxxx" value="${esc(f.phone || '')}"></div>
          <div class="field"><label for="cEmail">Email</label><input id="cEmail" name="email" type="email" maxlength="150" autocomplete="email" value="${esc(f.email || '')}"></div>
        </div>
        <div class="label" style="margin:6px 0 10px">Pengiriman *</div>
        ${ships.length ? ships.map(s => `<label class="opt ${s.id === f.shipping ? 'sel' : ''}"><input type="radio" name="shipping" value="${esc(s.id)}" ${s.id === f.shipping ? 'checked' : ''}><span><b>${esc(s.label)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ''}</span><span class="fee">${Number(s.fee) > 0 ? rupiah(s.fee) : (s.needs_address ? 'Cek ongkir' : 'Gratis')}</span></label>`).join('') : '<div class="notice">Belum ada metode pengiriman aktif.</div>'}
        <div class="field ${ship && ship.needs_address ? '' : 'hidden'}" style="margin-top:12px"><label for="cAddress">Alamat lengkap *</label><textarea id="cAddress" name="address" maxlength="1000" placeholder="Jalan, nomor rumah, patokan, kecamatan, kota">${esc(f.address || '')}</textarea></div>
        <div class="field" style="margin-top:12px"><label for="cNotes">Catatan pesanan</label><textarea id="cNotes" name="notes" maxlength="2000" placeholder="Detail custom, deadline, tautan referensi desain, dll.">${esc(f.notes || '')}</textarea></div>
        <div class="label" style="margin:6px 0 10px">Pembayaran *</div>
        ${pays.length ? pays.map(s => `<label class="opt ${s.id === f.payment ? 'sel' : ''}"><input type="radio" name="payment" value="${esc(s.id)}" ${s.id === f.payment ? 'checked' : ''}><span><b>${esc(s.label)}</b></span></label>`).join('') : '<div class="notice">Belum ada metode pembayaran aktif.</div>'}
        <div class="label" style="margin:16px 0 10px">Kode voucher</div>
        <div class="voucher"><input class="input" id="cVoucher" maxlength="30" placeholder="Opsional" value="${esc(f.voucher || '')}" autocomplete="off"><button class="btn ghost sm" type="button" data-act="voucher">Pakai</button></div>
        <div id="voucherMsg" class="small" style="margin-top:6px">${state.voucher ? `Voucher ${esc(state.voucher.code)} dipakai: −${rupiah(state.voucher.discount)}` : ''}</div>
        <div id="checkoutErr" style="margin-top:14px"></div>
      </form>`;
    foot.innerHTML = `
      <div class="sum-row"><span>Subtotal</span><span>${rupiah(t.sub)}</span></div>
      ${t.disc ? `<div class="sum-row"><span>Diskon</span><span>−${rupiah(t.disc)}</span></div>` : ''}
      <div class="sum-row"><span>Ongkir</span><span>${ship && Number(ship.fee) > 0 ? rupiah(t.fee) : (ship && ship.needs_address ? 'Dikonfirmasi admin' : 'Gratis')}</span></div>
      <div class="sum-row total"><span>Total</span><span>${rupiah(t.total)}${needsQuote() ? ' +' : ''}</span></div>
      ${needsQuote() ? '<p class="small muted" style="margin:4px 0 0">Sebagian harga dikonfirmasi admin.</p>' : ''}
      <div style="display:flex;gap:8px;margin-top:12px"><button class="btn ghost" type="button" data-act="back">Kembali</button><button class="btn solid" style="flex:1" type="button" data-act="place" ${ships.length && pays.length ? '' : 'disabled'}>Buat pesanan</button></div>`;
  }

  function payInstructions(payId) {
    const pay = (state.settings.payments || []).find(p => p.id === payId);
    if (!pay) return '';
    const img = safeUrl(pay.image_url);
    return `<div class="pay-box"><div class="eyebrow">Cara bayar · ${esc(pay.label)}</div>${pay.instructions ? `<p>${esc(pay.instructions)}</p>` : ''}${img ? `<img src="${esc(img)}" alt="${esc(pay.label)}">` : ''}</div>`;
  }

  function renderDone(body, foot, steps) {
    const r = state.result;
    $('#drawerTitle').textContent = 'Pesanan dibuat';
    const st = state.settings;
    const msg = `Halo ${st.brand.name}, saya sudah membuat pesanan ${r.order_code} a.n. ${r.customer_name}.\n` +
      r.items.map(i => `• ${i.name} × ${i.quantity}${i.note ? ' (' + i.note + ')' : ''}`).join('\n') +
      `\nTotal: ${rupiah(r.total_amount)}${r.needs_quote ? ' (+ harga yang dikonfirmasi admin)' : ''}\nPengiriman: ${r.shipping_label}\nPembayaran: ${r.payment_label}`;
    const wa = S.waLink(st.contact.whatsapp, msg);
    body.innerHTML = `${steps(3)}
      <div class="eyebrow">Nomor pesanan</div>
      <div class="success-code mono" id="orderCode">${esc(r.order_code)}</div>
      <button class="link small" type="button" data-act="copy">Salin nomor</button>
      <p style="color:var(--soft);line-height:1.7">${esc(st.checkout.success_message || 'Terima kasih! Pesananmu sudah kami terima.')}</p>
      <div class="sum-row"><span>Subtotal</span><span>${rupiah(r.subtotal)}</span></div>
      ${r.discount_amount ? `<div class="sum-row"><span>Diskon</span><span>−${rupiah(r.discount_amount)}</span></div>` : ''}
      <div class="sum-row"><span>Ongkir</span><span>${rupiah(r.shipping_fee)}</span></div>
      <div class="sum-row total"><span>Total bayar</span><span>${rupiah(r.total_amount)}</span></div>
      ${r.needs_quote ? '<p class="small muted">Sebagian harga akan dikonfirmasi admin sebelum pembayaran.</p>' : ''}
      ${payInstructions(r.payment_method)}
      <p class="small muted">Simpan nomor pesanan. Status bisa dicek kapan saja lewat menu <b>Lacak</b>${state.session ? ' atau halaman <a href="akun.html">Akun</a>' : ''}.</p>`;
    foot.innerHTML = `${wa ? `<a class="btn solid block" href="${esc(wa)}" target="_blank" rel="noopener">Konfirmasi via WhatsApp</a>` : ''}
      <div style="display:flex;gap:8px;margin-top:8px">${state.session ? '<a class="btn ghost" style="flex:1" href="akun.html">Lihat di akun</a>' : ''}<button class="btn ghost" style="flex:1" type="button" data-act="close">Selesai</button></div>`;
  }

  function readForm() {
    const fm = $('#checkoutForm');
    if (!fm) return;
    const f = state.form;
    f.name = $('#cName').value; f.phone = $('#cPhone').value; f.email = $('#cEmail').value;
    f.address = $('#cAddress').value; f.notes = $('#cNotes').value; f.voucher = $('#cVoucher').value;
    const sh = fm.querySelector('input[name=shipping]:checked'); if (sh) f.shipping = sh.value;
    const pa = fm.querySelector('input[name=payment]:checked'); if (pa) f.payment = pa.value;
  }

  async function applyVoucher(btn) {
    readForm();
    const code = (state.form.voucher || '').trim().toUpperCase();
    if (!code) { state.voucher = null; renderDrawer(); return; }
    await busy(btn, async () => {
      const { data, error } = await S.sb().rpc('check_voucher', { p_code: code, p_subtotal: subtotal() });
      if (error) { toast(errMsg(error), true); return; }
      if (!data || !data.ok) { state.voucher = null; renderDrawer(); $('#voucherMsg').textContent = (data && data.message) || 'Voucher tidak valid.'; return; }
      state.voucher = { code: data.code, discount: Number(data.discount) || 0 };
      renderDrawer();
      toast('Voucher berhasil dipakai.');
    });
  }

  function validate() {
    const f = state.form;
    const ship = shippingOpts().find(s => s.id === f.shipping);
    const digits = String(f.phone || '').replace(/\D/g, '');
    if ((f.name || '').trim().length < 2) return ['cName', 'Nama wajib diisi (minimal 2 huruf).'];
    if (digits.length < 8 || digits.length > 15) return ['cPhone', 'Nomor WhatsApp tidak valid (8–15 digit).'];
    if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return ['cEmail', 'Format email tidak valid.'];
    if (!ship) return [null, 'Pilih metode pengiriman.'];
    if (ship.needs_address && (f.address || '').trim().length < 10) return ['cAddress', 'Alamat pengiriman wajib diisi lengkap (minimal 10 karakter).'];
    if (!paymentOpts().find(p => p.id === f.payment)) return [null, 'Pilih metode pembayaran.'];
    return null;
  }

  async function placeOrder(btn) {
    readForm();
    const bad = validate();
    if (bad) {
      $('#checkoutErr').innerHTML = `<div class="notice err">${esc(bad[1])}</div>`;
      if (bad[0]) { const el = document.getElementById(bad[0]); if (el) el.focus(); }
      return;
    }
    const f = state.form;
    await busy(btn, async () => {
      const items = state.cart.map(it => ({ product_id: it.product_id, quantity: it.qty, note: it.note }));
      const { data, error } = await S.sb().rpc('place_order', {
        p_items: items,
        p_customer: { name: f.name.trim(), phone: f.phone.trim(), email: (f.email || '').trim(), address: (f.address || '').trim(), notes: (f.notes || '').trim() },
        p_shipping: f.shipping, p_payment: f.payment, p_voucher: state.voucher ? state.voucher.code : null
      });
      if (error) {
        const m = errMsg(error);
        const el = $('#checkoutErr'); if (el) el.innerHTML = `<div class="notice err">${esc(m)}</div>`;
        if (/Stok|tidak tersedia/i.test(m)) loadCatalog().catch(() => {});
        return;
      }
      state.result = data;
      try { localStorage.setItem(LAST_KEY, JSON.stringify({ code: data.order_code, phone: f.phone.trim() })); } catch (e) { /* abaikan */ }
      state.cart = []; saveCart(); state.voucher = null; f.voucher = ''; f.notes = '';
      state.step = 'done';
      renderCartCount(); renderDrawer();
      loadCatalog().catch(() => {});
    });
  }

  /* ---------- lacak pesanan ---------- */
  function openTrack() {
    closeAll();
    try {
      const last = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
      if (last && !$('#tCode').value) { $('#tCode').value = last.code || ''; $('#tPhone').value = last.phone || ''; }
    } catch (e) { /* abaikan */ }
    $('#overlay').classList.add('show'); S.openLayer('trackModal');
    setTimeout(() => $('#tCode').focus(), 50);
  }
  async function track(e) {
    e.preventDefault();
    const code = $('#tCode').value.trim(), phone = $('#tPhone').value.trim();
    const out = $('#trackResult');
    if (!code || !phone) { out.innerHTML = '<div class="notice err">Isi nomor pesanan dan nomor WhatsApp.</div>'; return; }
    await busy(e.submitter || $('#trackForm button'), async () => {
      const { data, error } = await S.sb().rpc('track_order', { p_code: code, p_phone: phone });
      if (error) { out.innerHTML = `<div class="notice err">${esc(errMsg(error))}</div>`; return; }
      if (!data) { out.innerHTML = '<div class="notice err">Pesanan tidak ditemukan. Periksa kembali nomor pesanan dan nomor WhatsApp yang dipakai saat checkout.</div>'; return; }
      const o = data;
      out.innerHTML = `<div class="card">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><span class="mono">${esc(o.order_code)}</span><span>${S.statusBadge(o.status)} ${S.statusBadge(o.payment_status)}</span></div>
        <p class="small muted">${S.fmtDate(o.created_at)} · ${esc(o.shipping_label || '')} · ${esc(o.payment_label || o.payment_method)}</p>
        ${(o.items || []).map(i => `<div class="sum-row"><span>${esc(i.name)} × ${Number(i.quantity)}</span><span>${i.unit_price ? rupiah(i.line_total) : 'Konfirmasi'}</span></div>`).join('')}
        <div class="sum-row total"><span>Total</span><span>${rupiah(o.total_amount)}</span></div>
        ${o.tracking_number ? `<p class="small">No. resi: <b class="mono">${esc(o.tracking_number)}</b></p>` : ''}
        <hr class="divider"><ul class="timeline">${(o.events || []).map(ev => `<li>${esc(ev.message)}<small>${S.fmtDate(ev.created_at)}</small></li>`).join('')}</ul>
        ${o.payment_status === 'Menunggu' && o.status !== 'Dibatalkan' ? payInstructions(o.payment_method) : ''}
      </div>`;
    });
  }

  /* ---------- data ---------- */
  async function loadCatalog() {
    const [p, c] = await Promise.all([
      S.sb().from('products').select('id,name,category,description,price,display_price,image_url,symbol,tag,stock,featured,sort_order,sold_count').eq('active', true),
      S.sb().from('categories').select('name,sort_order').eq('active', true).order('sort_order')
    ]);
    if (p.error) throw p.error;
    state.products = (p.data || []).map(x => Object.assign(x, { price: Number(x.price) || 0, sold_count: Number(x.sold_count) || 0, sort_order: Number(x.sort_order) || 0, featured: x.featured ? 1 : 0 }));
    state.categories = c.error ? [] : (c.data || []);
    state.loaded = true;
    if (reconcileCart()) toast('Keranjang disesuaikan dengan stok/katalog terbaru.');
    renderChips(); renderProducts(); renderCartCount();
    if ($('#drawer').classList.contains('show') && state.step !== 'done') renderDrawer();
  }
  async function loadReviews() {
    const { data, error } = await S.sb().from('product_reviews')
      .select('id,product_id,product_name,customer_name,rating,review_text,admin_reply,created_at')
      .eq('is_published', true).order('created_at', { ascending: false }).limit(300);
    if (error) return;
    state.reviews = data || [];
    state.ratings = {};
    for (const r of state.reviews) {
      if (r.product_id == null) continue;
      const x = state.ratings[r.product_id] || (state.ratings[r.product_id] = { sum: 0, count: 0, avg: 0 });
      x.sum += r.rating; x.count++; x.avg = x.sum / x.count;
    }
    renderReviews(); renderProducts();
  }
  async function loadSession() {
    const { data } = await S.sb().auth.getSession();
    state.session = data.session;
    $('#accountLink').textContent = state.session ? 'Akun saya' : 'Masuk';
    if (state.session) {
      const { data: prof } = await S.sb().from('profiles').select('full_name,phone,address').eq('id', state.session.user.id).maybeSingle();
      state.profile = prof;
      const f = state.form;
      if (prof) { f.name = f.name || prof.full_name; f.phone = f.phone || prof.phone; f.address = f.address || prof.address; }
      f.email = f.email || state.session.user.email;
    }
  }

  /* ---------- event ---------- */
  function bind() {
    $('#search').addEventListener('input', renderProducts);
    $('#sort').addEventListener('change', renderProducts);
    $('#chips').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) { state.cat = b.dataset.cat; renderChips(); renderProducts(); } });
    $('#products').addEventListener('click', e => {
      const add = e.target.closest('[data-add]');
      if (add) { e.stopPropagation(); const p = productById(Number(add.dataset.add)); if (!p) return; if (state.settings.checkout.store_open === false) { toast('Toko sedang tutup.', true); return; } if (addToCart(p.id, 1, '')) toast(`${p.name} ditambahkan ke keranjang.`); return; }
      const card = e.target.closest('[data-open]'); if (card) openProduct(Number(card.dataset.open));
    });
    $('#products').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open]')) { e.preventDefault(); openProduct(Number(e.target.dataset.open)); } });
    $('#cartBtn').addEventListener('click', openCart);
    $('#drawerClose').addEventListener('click', closeAll);
    $('#overlay').addEventListener('click', closeAll);
    document.addEventListener('click', e => {
      const c = e.target.closest('[data-close]'); if (c) closeAll();
      if (e.target.classList && e.target.classList.contains('modal')) closeAll();
      const t = e.target.closest('[data-act="track"]'); if (t) { $('#mobileMenu').classList.remove('show'); openTrack(); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
    $('#trackBtn').addEventListener('click', openTrack);
    $('#heroTrack').addEventListener('click', openTrack);
    $('#trackForm').addEventListener('submit', track);
    $('#burger').addEventListener('click', () => { const m = $('#mobileMenu'); m.classList.toggle('show'); $('#burger').setAttribute('aria-expanded', m.classList.contains('show')); });
    $('#mobileMenu').addEventListener('click', e => { if (e.target.closest('a')) $('#mobileMenu').classList.remove('show'); });

    const drawer = $('#drawer');
    drawer.addEventListener('click', async e => {
      const q = e.target.closest('[data-qty]');
      if (q) {
        const it = state.cart.find(c => c.key === q.dataset.qty); if (!it) return;
        const p = productById(it.product_id); const d = Number(q.dataset.d);
        if (d > 0 && p.stock != null && cartQtyOf(p.id) + 1 > p.stock) { toast(`Stok ${p.name} tersisa ${p.stock}.`, true); return; }
        it.qty = Math.min(999, it.qty + d);
        if (it.qty <= 0) state.cart = state.cart.filter(c => c !== it);
        state.voucher = null; saveCart(); renderCartCount(); renderDrawer(); return;
      }
      const rm = e.target.closest('[data-remove]');
      if (rm) { state.cart = state.cart.filter(c => c.key !== rm.dataset.remove); state.voucher = null; saveCart(); renderCartCount(); renderDrawer(); return; }
      const nt = e.target.closest('[data-note]');
      if (nt) {
        const it = state.cart.find(c => c.key === nt.dataset.note); if (!it) return;
        const row = nt.closest('.cart-item');
        if (row.querySelector('textarea')) return;
        const box = document.createElement('div');
        box.style.gridColumn = '1/-1';
        box.innerHTML = `<div class="field" style="margin:0"><textarea maxlength="300" placeholder="Catatan custom untuk produk ini">${esc(it.note)}</textarea></div><button class="btn sm" type="button" style="margin-top:8px">Simpan catatan</button>`;
        row.appendChild(box);
        box.querySelector('textarea').focus();
        box.querySelector('button').addEventListener('click', () => { it.note = box.querySelector('textarea').value.trim().slice(0, 300); saveCart(); renderDrawer(); });
        return;
      }
      const act = e.target.closest('[data-act]'); if (!act) return;
      const a = act.dataset.act;
      if (a === 'shop') { closeAll(); location.hash = '#katalog'; }
      else if (a === 'checkout') { state.step = 'form'; renderDrawer(); }
      else if (a === 'back') { readForm(); state.step = 'cart'; renderDrawer(); }
      else if (a === 'voucher') applyVoucher(act);
      else if (a === 'place') placeOrder(act);
      else if (a === 'close') closeAll();
      else if (a === 'copy') {
        try { await navigator.clipboard.writeText(state.result.order_code); toast('Nomor pesanan disalin.'); }
        catch (err) { toast('Salin manual: ' + state.result.order_code); }
      }
    });
    drawer.addEventListener('change', e => {
      if (e.target.name === 'shipping' || e.target.name === 'payment') { readForm(); renderDrawer(); }
    });
    drawer.addEventListener('input', e => { if (e.target.closest('#checkoutForm')) { readForm(); if (e.target.id === 'cVoucher' && state.voucher) { state.voucher = null; $('#voucherMsg').textContent = 'Tekan “Pakai” untuk menerapkan voucher.'; } } });
    window.addEventListener('storage', e => { if (e.key === CART_KEY) { loadCart(); reconcileCart(); renderCartCount(); if (drawer.classList.contains('show')) renderDrawer(); } });
  }

  async function init() {
    loadCart(); renderCartCount(); bind(); renderSite();
    if (!S.configured) {
      state.error = 'Toko online sedang disiapkan. Silakan kembali lagi nanti.';
      state.loaded = true; renderSite(); renderProducts(); renderReviews();
      return;
    }
    try {
      state.settings = await S.loadSettings();
      renderSite();
    } catch (e) { console.error(e); }
    try { await loadCatalog(); }
    catch (e) {
      console.error(e);
      state.error = 'Katalog belum bisa dimuat. Periksa koneksi lalu muat ulang halaman.';
      state.loaded = true; renderStoreNotice(); renderProducts();
    }
    loadReviews().catch(console.error);
    loadSession().catch(console.error);
    if (location.hash === '#keranjang') openCart();
    if (location.hash === '#lacak') openTrack();
  }
  init();
})();
