/* SETIA STORE — dashboard customer */
(function () {
  'use strict';
  const S = window.Setia;
  const { $, $$, esc, rupiah, toast, errMsg, busy, safeUrl } = S;
  const ACTIVE = ['Baru', 'Dikonfirmasi', 'Diproses', 'Siap diambil', 'Dikirim'];
  const st = { settings: JSON.parse(JSON.stringify(S.DEFAULTS)), user: null, profile: null, orders: [], reviews: [], products: {}, recovery: false };

  /* ---------- tampilan auth ---------- */
  function showAuth(mode) {
    $('#bootLoading').classList.add('hidden');
    $('#appView').classList.add('hidden');
    $('#authView').classList.remove('hidden');
    switchAuth(mode || 'login');
  }
  function switchAuth(mode) {
    $$('#authTabs button').forEach(b => b.classList.toggle('active', b.dataset.auth === mode));
    $('#authTabs').classList.toggle('hidden', mode === 'reset');
    $$('[data-form]').forEach(f => f.classList.toggle('hidden', f.dataset.form !== mode));
    $('#authMsg').innerHTML = '';
  }
  const authMsg = (m, err) => { $('#authMsg').innerHTML = `<div class="notice ${err ? 'err' : ''}" style="margin-bottom:16px">${esc(m)}</div>`; };

  function bindAuth() {
    $('#authTabs').addEventListener('click', e => { const b = e.target.closest('[data-auth]'); if (b) switchAuth(b.dataset.auth); });
    $('#loginForm').addEventListener('submit', e => {
      e.preventDefault();
      busy(e.submitter, async () => {
        const { error } = await S.sb().auth.signInWithPassword({ email: $('#lEmail').value.trim(), password: $('#lPass').value });
        if (error) return authMsg(errMsg(error), true);
        await boot();
      });
    });
    $('#registerForm').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#rName').value.trim(), phone = $('#rPhone').value.trim();
      if (name.length < 2) return authMsg('Nama minimal 2 huruf.', true);
      const digits = phone.replace(/\D/g, '');
      if (digits.length < 8 || digits.length > 15) return authMsg('Nomor WhatsApp tidak valid (8–15 digit).', true);
      if ($('#rPass').value.length < 8) return authMsg('Password minimal 8 karakter.', true);
      busy(e.submitter, async () => {
        const { data, error } = await S.sb().auth.signUp({
          email: $('#rEmail').value.trim(), password: $('#rPass').value,
          options: { data: { full_name: name, phone }, emailRedirectTo: location.origin + location.pathname }
        });
        if (error) return authMsg(errMsg(error), true);
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return authMsg('Email sudah terdaftar. Silakan masuk atau reset password.', true);
        if (!data.session) { switchAuth('login'); authMsg('Akun dibuat! Buka email kamu dan klik tautan konfirmasi, lalu masuk di sini.'); return; }
        await boot();
      });
    });
    $('#forgotForm').addEventListener('submit', e => {
      e.preventDefault();
      busy(e.submitter, async () => {
        const { error } = await S.sb().auth.resetPasswordForEmail($('#fEmail').value.trim(), { redirectTo: location.origin + location.pathname });
        if (error) return authMsg(errMsg(error), true);
        authMsg('Jika email terdaftar, tautan reset password sudah dikirim. Periksa kotak masuk / spam.');
      });
    });
    $('#resetForm').addEventListener('submit', e => {
      e.preventDefault();
      if ($('#nPass').value.length < 8) return authMsg('Password minimal 8 karakter.', true);
      busy(e.submitter, async () => {
        const { error } = await S.sb().auth.updateUser({ password: $('#nPass').value });
        if (error) return authMsg(errMsg(error), true);
        st.recovery = false;
        history.replaceState(null, '', location.pathname);
        toast('Password berhasil diganti.');
        await boot();
      });
    });
  }

  /* ---------- data ---------- */
  async function loadOrders() {
    const { data, error } = await S.sb().from('customer_orders').select('*').order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    st.orders = data || [];
  }
  async function loadReviews() {
    const { data, error } = await S.sb().from('product_reviews').select('*').eq('user_id', st.user.id).order('created_at', { ascending: false });
    if (!error) st.reviews = data || [];
  }
  async function loadProducts() {
    const { data } = await S.sb().from('products').select('id,name,image_url,symbol');
    st.products = {}; (data || []).forEach(p => { st.products[p.id] = p; });
  }
  async function refresh() {
    await Promise.all([loadOrders(), loadReviews()]);
    renderAll();
  }

  /* ---------- render ---------- */
  function thumb(item) {
    const p = st.products[item.product_id];
    const img = p && safeUrl(p.image_url);
    return `<div class="thumb">${img ? `<img src="${esc(img)}" alt="">` : `<span>${esc((p && p.symbol) || '✦')}</span>`}</div>`;
  }
  function orderCard(o) {
    const items = Array.isArray(o.items) ? o.items : [];
    return `<button type="button" class="order-card" data-order="${esc(o.id)}">
      <div><div class="mono small">${esc(o.order_code)}</div>
        <div style="font:500 17px/1.35 var(--serif);margin:6px 0">${esc(items.map(i => i.name + ' × ' + i.quantity).join(', ') || '—')}</div>
        <div class="small muted">${S.fmtDate(o.created_at)} · ${esc(o.shipping_label || (o.fulfillment === 'delivery' ? 'Dikirim' : 'Ambil sendiri'))}</div></div>
      <div style="text-align:right;display:grid;gap:6px;justify-items:end"><b>${rupiah(o.total_amount)}</b>${S.statusBadge(o.status)}${S.statusBadge(o.payment_status)}</div>
    </button>`;
  }
  const needsPayment = o => o.status !== 'Dibatalkan' && o.status !== 'Selesai' && ['Menunggu', 'Gagal'].includes(o.payment_status) && !['cash_pickup', 'cod'].includes(o.payment_method);
  function pendingReviewItems() {
    const out = [];
    for (const o of st.orders.filter(x => x.status === 'Selesai')) {
      for (const i of (o.items || [])) {
        if (i.product_id == null) continue;
        if (!st.reviews.some(r => r.order_id === o.id && Number(r.product_id) === Number(i.product_id)) && !out.some(x => x.o.id === o.id && x.i.product_id === i.product_id)) out.push({ o, i });
      }
    }
    return out;
  }

  function renderAll() {
    const p = st.profile || {};
    const first = (p.full_name || st.user.email).split(/\s+/)[0];
    $('#greet').textContent = 'Halo, ' + first + '.';
    $('#whoami').textContent = st.user.email;
    const live = st.orders.filter(o => o.status !== 'Dibatalkan');
    const spent = live.filter(o => o.payment_status === 'Dibayar').reduce((s, o) => s + Number(o.total_amount), 0);
    $('#kpis').innerHTML = [
      ['Total pesanan', S.num(st.orders.length), 'sepanjang waktu'],
      ['Sedang berjalan', S.num(st.orders.filter(o => ACTIVE.includes(o.status)).length), 'menunggu / diproses'],
      ['Selesai', S.num(st.orders.filter(o => o.status === 'Selesai').length), 'pesanan diterima'],
      ['Total belanja', rupiah(spent), 'pembayaran terkonfirmasi']
    ].map((k, i) => `<div class="kpi ${i === 3 ? 'inv' : ''}"><small>${k[0]}</small><strong>${k[1]}</strong><span>${k[2]}</span></div>`).join('');
    $('#recentOrders').innerHTML = st.orders.length ? `<div class="order-list">${st.orders.slice(0, 4).map(orderCard).join('')}</div>`
      : `<div class="empty">Belum ada pesanan.<br><br><a class="btn ghost sm" href="index.html#katalog">Mulai belanja</a></div>`;
    const todo = [];
    st.orders.filter(needsPayment).forEach(o => todo.push(`<div class="list-row"><span>Bayar pesanan <b class="mono">${esc(o.order_code)}</b> — ${rupiah(o.total_amount)}</span><button class="btn sm" type="button" data-order="${esc(o.id)}">Bayar</button></div>`));
    const pr = pendingReviewItems();
    if (pr.length) todo.push(`<div class="list-row"><span>${pr.length} produk menunggu ulasanmu</span><button class="btn sm" type="button" data-goto="reviews">Ulas</button></div>`);
    if (!p.phone || !p.full_name) todo.push(`<div class="list-row"><span>Lengkapi profil agar checkout lebih cepat</span><button class="btn sm" type="button" data-goto="profile">Lengkapi</button></div>`);
    $('#todo').innerHTML = todo.join('') || '<p class="muted small" style="margin:0">Tidak ada yang perlu dilakukan. 👌</p>';
    renderOrders(); renderReviewsPanel(); renderProfile();
  }

  function renderOrders() {
    const f = $('#oFilter').value, q = $('#oSearch').value.trim().toLowerCase();
    const list = st.orders.filter(o => (!f || (f === 'active' ? ACTIVE.includes(o.status) : o.status === f)) &&
      (!q || (o.order_code + ' ' + (o.items || []).map(i => i.name).join(' ')).toLowerCase().includes(q)));
    $('#orderList').innerHTML = list.length ? list.map(orderCard).join('') : `<div class="empty">${st.orders.length ? 'Tidak ada pesanan yang cocok.' : 'Belum ada pesanan. Pesanan yang dibuat saat masuk ke akun ini akan muncul di sini.'}</div>`;
  }

  function stars(n) { return '★'.repeat(n) + '☆'.repeat(5 - n); }
  function renderReviewsPanel() {
    const pr = pendingReviewItems();
    $('#pendingReviews').innerHTML = pr.length ? pr.map(({ o, i }) => `<div class="list-row"><div class="prod-row">${thumb(i)}<div><b>${esc(i.name)}</b><div class="small muted mono">${esc(o.order_code)}</div></div></div><button class="btn sm" type="button" data-review="${esc(o.id)}|${Number(i.product_id)}">Tulis ulasan</button></div>`).join('')
      : '<p class="muted small" style="margin:0">Tidak ada produk yang menunggu ulasan.</p>';
    $('#myReviews').innerHTML = st.reviews.length ? st.reviews.map(r => `<div class="list-row" style="align-items:flex-start"><div><b>${esc(r.product_name || 'Produk')}</b> <span class="stars small">${stars(r.rating)}</span><div class="small" style="color:var(--soft);margin-top:4px">${esc(r.review_text || '—')}</div>${r.admin_reply ? `<div class="small muted" style="margin-top:6px">Balasan toko: ${esc(r.admin_reply)}</div>` : ''}</div><span class="badge ${r.is_published ? 'on' : ''}">${r.is_published ? 'Tayang' : 'Ditinjau'}</span></div>`).join('')
      : '<p class="muted small" style="margin:0">Belum ada ulasan.</p>';
  }

  function renderProfile() {
    const p = st.profile || {};
    $('#pName').value = p.full_name || ''; $('#pPhone').value = p.phone || ''; $('#pEmail').value = st.user.email; $('#pAddress').value = p.address || '';
  }

  /* ---------- detail pesanan ---------- */
  async function openOrder(id) {
    const o = st.orders.find(x => x.id === id);
    if (!o) return;
    const box = $('#orderModalBox');
    box.innerHTML = `<div class="loading"><span class="spinner"></span></div>`;
    S.openLayer('orderModal'); $('#overlay').classList.add('show');
    const { data: ev } = await S.sb().from('order_events').select('created_at,message').eq('order_id', o.id).order('created_at');
    let proofUrl = '';
    if (o.payment_proof_path) {
      const { data } = await S.sb().storage.from('payment-proofs').createSignedUrl(o.payment_proof_path, 600);
      proofUrl = data && data.signedUrl ? data.signedUrl : '';
    }
    const pay = (st.settings.payments || []).find(p => p.id === o.payment_method);
    const canUpload = o.status !== 'Dibatalkan' && o.status !== 'Selesai' && ['Menunggu', 'Gagal', 'Menunggu konfirmasi'].includes(o.payment_status);
    const canCancel = o.status === 'Baru' && ['Menunggu', 'Gagal'].includes(o.payment_status);
    const wa = S.waLink(st.settings.contact.whatsapp, `Halo ${st.settings.brand.name}, saya ingin menanyakan pesanan ${o.order_code}.`);
    const reviewable = o.status === 'Selesai' ? (o.items || []).filter(i => i.product_id != null && !st.reviews.some(r => r.order_id === o.id && Number(r.product_id) === Number(i.product_id))) : [];
    box.innerHTML = `
      <div class="modal-head"><div><div class="eyebrow">Pesanan</div><div class="mono" style="font-size:18px;margin-top:6px">${esc(o.order_code)}</div></div><button class="icon-btn" type="button" data-close aria-label="Tutup">✕</button></div>
      <div class="modal-body">
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">${S.statusBadge(o.status)} ${S.statusBadge(o.payment_status)}</div>
        <div class="cols">
          <div>
            ${(o.items || []).map(i => `<div class="list-row"><div class="prod-row">${thumb(i)}<div><b>${esc(i.name)}</b><div class="small muted">${i.unit_price ? rupiah(i.unit_price) : 'Harga dikonfirmasi'} × ${Number(i.quantity)}</div>${i.note ? `<div class="small muted">Catatan: ${esc(i.note)}</div>` : ''}</div></div><b class="small">${i.unit_price ? rupiah(i.line_total) : '—'}</b></div>`).join('')}
            <div style="margin-top:10px">
              <div class="sum-row list-row" style="border:0;padding:3px 0"><span>Subtotal</span><span>${rupiah(o.subtotal || o.total_amount)}</span></div>
              ${Number(o.discount_amount) ? `<div class="list-row" style="border:0;padding:3px 0"><span>Diskon${o.voucher_code ? ' (' + esc(o.voucher_code) + ')' : ''}</span><span>−${rupiah(o.discount_amount)}</span></div>` : ''}
              <div class="list-row" style="border:0;padding:3px 0"><span>Ongkir</span><span>${rupiah(o.shipping_fee)}</span></div>
              <div class="list-row" style="border-top:1px solid var(--line);font-weight:700;font-size:16px"><span>Total</span><span>${rupiah(o.total_amount)}</span></div>
            </div>
            <hr class="divider">
            <div class="small" style="display:grid;gap:6px">
              <div><span class="muted">Pengiriman:</span> ${esc(o.shipping_label || o.fulfillment)}</div>
              ${o.address ? `<div><span class="muted">Alamat:</span> ${esc(o.address)}</div>` : ''}
              ${o.tracking_number ? `<div><span class="muted">No. resi:</span> <b class="mono">${esc(o.tracking_number)}</b></div>` : ''}
              <div><span class="muted">Pembayaran:</span> ${esc(o.payment_label || o.payment_method)}</div>
              ${o.notes ? `<div><span class="muted">Catatan:</span> ${esc(o.notes)}</div>` : ''}
              ${o.cancel_reason ? `<div><span class="muted">Alasan batal:</span> ${esc(o.cancel_reason)}</div>` : ''}
            </div>
            ${reviewable.length ? `<hr class="divider"><div class="eyebrow" style="margin-bottom:10px">Beri ulasan</div>${reviewable.map(i => `<div class="list-row"><span>${esc(i.name)}</span><button class="btn sm" type="button" data-review="${esc(o.id)}|${Number(i.product_id)}">Tulis ulasan</button></div>`).join('')}` : ''}
          </div>
          <div>
            ${needsPayment(o) && pay ? `<div class="card" style="margin-bottom:14px"><div class="eyebrow">Cara bayar · ${esc(pay.label)}</div><p class="small" style="white-space:pre-line;line-height:1.7;color:var(--soft)">${esc(pay.instructions || '')}</p>${safeUrl(pay.image_url) ? `<img src="${esc(safeUrl(pay.image_url))}" alt="" style="max-width:220px;background:#fff;padding:6px">` : ''}</div>` : ''}
            ${canUpload ? `<form class="card" id="proofForm" style="margin-bottom:14px"><div class="eyebrow" style="margin-bottom:10px">${o.payment_proof_path ? 'Ganti bukti pembayaran' : 'Unggah bukti pembayaran'}</div><div class="field"><input type="file" id="proofFile" accept="image/jpeg,image/png,image/webp,application/pdf" required><span class="hint">JPG, PNG, WEBP, atau PDF. Maks 5 MB.</span></div><button class="btn solid block" type="submit">Kirim bukti</button></form>` : ''}
            ${proofUrl ? `<p class="small"><a href="${esc(proofUrl)}" target="_blank" rel="noopener">Lihat bukti pembayaran yang dikirim ↗</a></p>` : ''}
            <div class="eyebrow" style="margin:16px 0 12px">Riwayat</div>
            <ul class="timeline">${(ev || []).map(e => `<li>${esc(e.message)}<small>${S.fmtDate(e.created_at)}</small></li>`).join('') || '<li>Pesanan dibuat<small>' + S.fmtDate(o.created_at) + '</small></li>'}</ul>
            <div style="display:grid;gap:8px;margin-top:10px">
              ${wa ? `<a class="btn ghost block" href="${esc(wa)}" target="_blank" rel="noopener">Hubungi admin</a>` : ''}
              ${canCancel ? `<button class="btn danger block" type="button" id="cancelOrder">Batalkan pesanan</button>` : ''}
            </div>
          </div>
        </div>
      </div>`;
    const pf = $('#proofForm');
    if (pf) pf.addEventListener('submit', e => {
      e.preventDefault();
      const file = $('#proofFile').files[0];
      if (!file) return toast('Pilih berkas bukti pembayaran.', true);
      const bad = S.validImage(file, 5, true); if (bad) return toast(bad, true);
      busy(e.submitter, async () => {
        const path = `${st.user.id}/${o.id}/${S.safeFileName(file.name)}`;
        const up = await S.sb().storage.from('payment-proofs').upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) return toast('Unggah gagal: ' + errMsg(up.error), true);
        const { error } = await S.sb().rpc('submit_payment_proof', { p_id: o.id, p_path: path });
        if (error) return toast(errMsg(error), true);
        toast('Bukti pembayaran terkirim. Admin akan memverifikasi.');
        await refresh(); openOrder(o.id);
      });
    });
    const cb = $('#cancelOrder');
    if (cb) cb.addEventListener('click', async () => {
      if (!(await S.confirmBox('Batalkan pesanan ' + o.order_code + '? Tindakan ini tidak bisa diurungkan sendiri.', 'Batalkan pesanan'))) return;
      busy(cb, async () => {
        const { error } = await S.sb().rpc('cancel_my_order', { p_id: o.id, p_reason: 'Dibatalkan oleh customer' });
        if (error) return toast(errMsg(error), true);
        toast('Pesanan dibatalkan.');
        await refresh(); openOrder(o.id);
      });
    });
  }

  function openReview(orderId, productId) {
    const o = st.orders.find(x => x.id === orderId);
    const it = o && (o.items || []).find(i => Number(i.product_id) === productId);
    if (!it) return;
    let rating = 5;
    const box = $('#orderModalBox');
    box.innerHTML = `<div class="modal-head"><div><div class="eyebrow">Ulasan</div><div style="font:500 20px/1.3 var(--serif);margin-top:6px">${esc(it.name)}</div></div><button class="icon-btn" type="button" data-close aria-label="Tutup">✕</button></div>
      <form class="modal-body" id="reviewForm">
        <div class="field"><span class="label">Rating</span><div class="star-input" id="starInput">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-star="${n}" class="on" aria-label="${n} bintang">★</button>`).join('')}</div></div>
        <div class="field"><label for="revText">Ceritakan pengalamanmu</label><textarea id="revText" maxlength="1500" placeholder="Kualitas produk, pelayanan, ketepatan waktu…"></textarea></div>
        <button class="btn solid block" type="submit">Kirim ulasan</button>
        <p class="hint" style="margin-top:10px">Ulasan terverifikasi dari pesanan ${esc(o.order_code)}. Ulasan akan tampil di toko setelah ditinjau.</p>
      </form>`;
    S.openLayer('orderModal'); $('#overlay').classList.add('show');
    $('#starInput').addEventListener('click', e => {
      const b = e.target.closest('[data-star]'); if (!b) return;
      rating = Number(b.dataset.star);
      $$('#starInput button').forEach(x => x.classList.toggle('on', Number(x.dataset.star) <= rating));
    });
    $('#reviewForm').addEventListener('submit', e => {
      e.preventDefault();
      busy(e.submitter, async () => {
        const { data, error } = await S.sb().rpc('submit_review', { p_order: orderId, p_product: productId, p_rating: rating, p_text: $('#revText').value });
        if (error) return toast(errMsg(error), true);
        toast(data && data.published ? 'Terima kasih! Ulasanmu sudah tayang.' : 'Terima kasih! Ulasanmu akan tampil setelah ditinjau.');
        closeModal(); await refresh();
      });
    });
  }

  function closeModal() { S.closeLayer('orderModal'); $('#overlay').classList.remove('show'); }

  /* ---------- event aplikasi ---------- */
  function goto(panel) {
    $$('#nav button').forEach(b => b.classList.toggle('active', b.dataset.panel === panel));
    $$('.panel').forEach(p => p.classList.toggle('active', p.id === 'p-' + panel));
    $('#side').classList.remove('show');
    window.scrollTo(0, 0);
  }
  function bindApp() {
    $('#nav').addEventListener('click', e => { const b = e.target.closest('[data-panel]'); if (b) goto(b.dataset.panel); });
    $('#menuBtn').addEventListener('click', () => $('#side').classList.toggle('show'));
    $('#logoutBtn').addEventListener('click', async () => { await S.sb().auth.signOut(); location.replace('akun.html'); });
    $('#oFilter').addEventListener('change', renderOrders);
    $('#oSearch').addEventListener('input', renderOrders);
    document.addEventListener('click', e => {
      const o = e.target.closest('[data-order]'); if (o) { openOrder(o.dataset.order); return; }
      const r = e.target.closest('[data-review]'); if (r) { const [oid, pid] = r.dataset.review.split('|'); openReview(oid, Number(pid)); return; }
      const g = e.target.closest('[data-goto]'); if (g) { goto(g.dataset.goto); return; }
      if (e.target.closest('[data-close]') || e.target.id === 'overlay' || e.target.id === 'orderModal') closeModal();
      const rl = e.target.closest('[data-reload]'); if (rl) busy(rl, () => refresh().catch(err => toast(errMsg(err), true)));
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
    window.addEventListener('hashchange', () => {
      const h = location.hash.replace('#', '');
      if (['home', 'orders', 'reviews', 'profile'].includes(h)) { closeModal(); goto(h); refresh().catch(err => toast(errMsg(err), true)); }
    });
    // data selalu segar saat customer kembali ke tab ini
    document.addEventListener('visibilitychange', () => { if (!document.hidden && st.user) refresh().catch(() => {}); });
    $('#profileForm').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#pName').value.trim();
      if (name.length < 2) return toast('Nama minimal 2 huruf.', true);
      const ph = $('#pPhone').value.trim();
      if (ph && (ph.replace(/\D/g, '').length < 8 || ph.replace(/\D/g, '').length > 15)) return toast('Nomor WhatsApp tidak valid.', true);
      busy(e.submitter, async () => {
        const { data, error } = await S.sb().from('profiles').update({ full_name: name, phone: ph, address: $('#pAddress').value.trim() }).eq('id', st.user.id).select().single();
        if (error) return toast(errMsg(error), true);
        st.profile = data; renderAll(); toast('Profil tersimpan.');
      });
    });
    $('#passForm').addEventListener('submit', e => {
      e.preventDefault();
      const a = $('#pPass1').value, b = $('#pPass2').value;
      if (a.length < 8) return toast('Password minimal 8 karakter.', true);
      if (a !== b) return toast('Ulangi password tidak sama.', true);
      busy(e.submitter, async () => {
        const { error } = await S.sb().auth.updateUser({ password: a });
        if (error) return toast(errMsg(error), true);
        e.target.reset(); toast('Password berhasil diganti.');
      });
    });
  }

  let appBound = false;
  async function boot() {
    const { data } = await S.sb().auth.getSession();
    if (!data.session) return showAuth('login');
    if (st.recovery) return showAuth('reset');
    st.user = data.session.user;
    try {
      await S.sb().rpc('claim_my_orders').then(() => {}, () => {});
      const [{ data: prof }, adm] = await Promise.all([
        S.sb().from('profiles').select('*').eq('id', st.user.id).maybeSingle(),
        S.sb().rpc('is_admin')
      ]);
      st.profile = prof || { full_name: (st.user.user_metadata || {}).full_name || '', phone: '', address: '' };
      $('#adminLink').classList.toggle('hidden', !(adm && adm.data === true));
      await Promise.all([loadOrders(), loadReviews(), loadProducts()]);
    } catch (e) {
      console.error(e); toast(errMsg(e), true);
    }
    $('#bootLoading').classList.add('hidden');
    $('#authView').classList.add('hidden');
    $('#appView').classList.remove('hidden');
    if (!appBound) { bindApp(); appBound = true; }
    renderAll();
    const h = location.hash.replace('#', '');
    if (['orders', 'reviews', 'profile'].includes(h)) goto(h);
  }

  async function init() {
    bindAuth();
    if (!S.configured) { showAuth('login'); authMsg('Sistem akun belum terhubung ke database. Hubungi admin toko.', true); return; }
    st.recovery = /type=recovery/.test(location.hash);
    S.sb().auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') { st.recovery = true; showAuth('reset'); } });
    try { st.settings = await S.loadSettings(); } catch (e) { console.error(e); }
    const b = st.settings.brand;
    $('#sideBrand').innerHTML = `${S.brandMark(b)}<span><b>${esc(b.name)}</b><small>AKUN SAYA</small></span>`;
    $('#authBrand').textContent = '← ' + b.name;
    document.title = 'Akun Pelanggan — ' + b.name;
    await boot();
  }
  init();
})();
