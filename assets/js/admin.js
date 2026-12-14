/* SETIA STORE — dashboard admin */
(function () {
  'use strict';
  const S = window.Setia;
  const { $, $$, esc, rupiah, num, toast, errMsg, busy, safeUrl } = S;
  const st = {
    user: null, settings: JSON.parse(JSON.stringify(S.DEFAULTS)), orders: [], products: [], categories: [], vouchers: [],
    reviews: [], customers: [], report: null, reportRange: null, newCount: 0, loaded: {}, poll: null
  };

  /* =================== util =================== */
  function openModal(html, narrow) {
    $('#modalBox').className = 'modal-box' + (narrow ? '' : ' wide');
    $('#modalBox').innerHTML = html;
    S.openLayer('modal'); $('#overlay').classList.add('show');
  }
  function closeModal() { S.closeLayer('modal'); $('#overlay').classList.remove('show'); }
  const head = (title, sub) => `<div class="modal-head"><div>${sub ? `<div class="eyebrow">${esc(sub)}</div>` : ''}<div style="font:500 20px/1.3 var(--serif);margin-top:4px">${esc(title)}</div></div><button class="icon-btn" type="button" data-close aria-label="Tutup">✕</button></div>`;
  const pgSafe = s => String(s || '').replace(/[,()*:%\\]/g, ' ').trim();
  const isoStartWib = ymd => new Date(ymd + 'T00:00:00+07:00').toISOString();
  const isoEndWib = ymd => new Date(S.addDays(ymd, 1) + 'T00:00:00+07:00').toISOString();
  function productThumb(p, size = 44) {
    const img = p && safeUrl(p.image_url);
    return `<div class="thumb" style="width:${size}px;height:${size}px">${img ? `<img src="${esc(img)}" alt="">` : `<span style="font-size:${Math.round(size / 2.3)}px">${esc((p && p.symbol) || '✦')}</span>`}</div>`;
  }

  /* =================== navigasi =================== */
  const loaders = {
    overview: loadOverview, orders: loadOrders, products: loadProducts, categories: loadCategories, vouchers: loadVouchers,
    reviews: loadReviews, customers: loadCustomers, reports: () => st.report ? renderReport() : runPreset('30'),
    content: renderContent, system: loadSystem
  };
  let current = 'overview';
  function goto(panel, force) {
    current = panel;
    $$('#nav button').forEach(b => b.classList.toggle('active', b.dataset.panel === panel));
    $$('.panel').forEach(p => p.classList.toggle('active', p.id === 'p-' + panel));
    $('#side').classList.remove('show');
    if (history.replaceState) history.replaceState(null, '', '#' + panel);
    const keep = panel === 'content' || panel === 'reports'; // jangan buang editan/rentang yang sedang dibuka
    if (force || !st.loaded[panel] || !keep) { st.loaded[panel] = true; Promise.resolve(loaders[panel]()).catch(e => { console.error(e); toast(errMsg(e), true); }); }
  }

  /* =================== ringkasan =================== */
  async function loadOverview() {
    const today = S.wibDate(0), from30 = S.addDays(today, -29), monthStart = today.slice(0, 8) + '01';
    const [rep, mrep, pend, prods] = await Promise.all([
      S.sb().rpc('admin_report', { p_from: from30, p_to: today }),
      S.sb().rpc('admin_report', { p_from: monthStart, p_to: today }),
      S.sb().from('customer_orders').select('id,order_code,customer_name,total_amount,status,payment_status,created_at,payment_method')
        .or('status.eq.Baru,payment_status.eq.Menunggu konfirmasi').neq('status', 'Dibatalkan').order('created_at', { ascending: false }).limit(50),
      S.sb().from('products').select('id,name,stock,image_url,symbol,active').not('stock', 'is', null).eq('active', true).order('stock')
    ]);
    if (rep.error) throw rep.error;
    const r = rep.data, m = mrep.data || { summary: {} };
    const todayRow = (r.daily || []).find(d => d.date === today) || { orders: 0, gross: 0, paid: 0 };
    const pendingOrders = pend.data || [];
    const newOnes = pendingOrders.filter(o => o.status === 'Baru');
    const verify = pendingOrders.filter(o => o.payment_status === 'Menunggu konfirmasi');
    $('#ovSub').textContent = 'Kondisi toko per ' + S.fmtYmd(today) + ' (WIB).';
    $('#ovKpis').innerHTML = [
      ['Omzet hari ini', rupiah(todayRow.gross), `${num(todayRow.orders)} pesanan · dibayar ${rupiah(todayRow.paid)}`, true],
      ['Omzet bulan ini', rupiah(m.summary.gross), `${num(m.summary.orders_live)} pesanan · dibayar ${rupiah(m.summary.revenue_paid)}`],
      ['Pesanan baru', num(newOnes.length), 'menunggu dikonfirmasi'],
      ['Cek pembayaran', num(verify.length), 'bukti bayar masuk']
    ].map(k => `<div class="kpi ${k[3] ? 'inv' : ''}"><small>${k[0]}</small><strong>${k[1]}</strong><span>${k[2]}</span></div>`).join('');
    barChart($('#ovChart'), (r.daily || []).map(d => ({ label: d.date, value: Number(d.gross), orders: d.orders, paid: d.paid })), 'day');
    const todo = verify.map(o => ({ o, why: 'Verifikasi pembayaran' })).concat(newOnes.filter(o => !verify.includes(o)).map(o => ({ o, why: 'Pesanan baru' })));
    $('#ovTodo').innerHTML = todo.length ? todo.slice(0, 10).map(({ o, why }) => `<div class="list-row"><div><b class="mono small">${esc(o.order_code)}</b> · ${esc(o.customer_name)}<div class="small muted">${why} · ${S.fmtDate(o.created_at)}</div></div><div style="display:flex;gap:8px;align-items:center"><b class="small">${rupiah(o.total_amount)}</b><button class="btn sm" type="button" data-order="${esc(o.id)}">Buka</button></div></div>`).join('')
      : '<p class="muted small" style="margin:0">Semua pesanan sudah ditangani. ✓</p>';
    const th = Number((st.settings.automation || {}).low_stock_threshold) || 0;
    const low = (prods.data || []).filter(p => p.stock <= th);
    $('#ovStock').innerHTML = low.length ? low.map(p => `<div class="list-row"><div class="prod-row">${productThumb(p, 36)}<span>${esc(p.name)}</span></div><span class="badge ${p.stock <= 0 ? 'on' : 'strong'}">${p.stock <= 0 ? 'Habis' : 'Sisa ' + p.stock}</span></div>`).join('')
      : `<p class="muted small" style="margin:0">Tidak ada stok di bawah ${th}. Produk tanpa angka stok dianggap tak terbatas.</p>`;
    renderStoreToggle();
    setNewCount(newOnes.length);
  }
  function renderStoreToggle() {
    const open = (st.settings.checkout || {}).store_open !== false;
    $('#storeToggle').textContent = open ? 'Toko: BUKA' : 'Toko: TUTUP';
    $('#storeToggle').className = 'btn sm ' + (open ? 'ghost' : 'solid');
  }
  async function toggleStore(btn) {
    const ck = Object.assign({}, st.settings.checkout);
    const open = ck.store_open !== false;
    if (!(await S.confirmBox(open ? 'Tutup toko? Customer tidak bisa membuat pesanan sampai dibuka lagi.' : 'Buka toko dan terima pesanan lagi?', open ? 'Tutup toko' : 'Buka toko'))) return;
    ck.store_open = !open;
    await busy(btn, async () => {
      const { error } = await S.sb().from('site_settings').upsert({ key: 'checkout', value: ck }, { onConflict: 'key' });
      if (error) return toast(errMsg(error), true);
      st.settings.checkout = ck; toast(ck.store_open ? 'Toko dibuka.' : 'Toko ditutup.');
    });
    renderStoreToggle();
    if (st.loaded.content) renderContent();
  }
  function setNewCount(n) {
    st.newCount = n;
    $('#newCount').textContent = n; $('#newCount').classList.toggle('hidden', !n);
    document.title = (n ? `(${n}) ` : '') + 'Dashboard Admin — ' + st.settings.brand.name;
  }

  /* =================== grafik batang (SVG) =================== */
  function groupSeries(rows) {
    if (rows.length <= 62) return { rows, unit: 'day' };
    const unit = rows.length <= 190 ? 'week' : 'month';
    const map = new Map();
    for (const r of rows) {
      let k;
      if (unit === 'month') k = r.label.slice(0, 7);
      else { const [y, m, d] = r.label.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d)); const dow = (dt.getUTCDay() + 6) % 7; k = S.addDays(r.label, -dow); }
      const x = map.get(k) || { label: k, value: 0, orders: 0, paid: 0 };
      x.value += r.value; x.orders += Number(r.orders) || 0; x.paid += Number(r.paid) || 0; map.set(k, x);
    }
    return { rows: Array.from(map.values()), unit };
  }
  function labelFor(l, unit, short) {
    if (unit === 'month') { const [y, m] = l.split('-').map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('id-ID', { timeZone: 'UTC', month: short ? 'short' : 'long', year: short ? '2-digit' : 'numeric' }); }
    const [y, m, d] = l.split('-').map(Number);
    const s = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short' });
    return unit === 'week' ? (short ? s : 'Minggu ' + s) : s;
  }
  function barChart(el, raw, _unit) {
    const { rows, unit } = groupSeries(raw);
    if (!rows.length) { el.innerHTML = '<div class="empty">Belum ada data.</div>'; return; }
    const W = Math.max(Math.round(el.clientWidth || 900), 300), H = W < 600 ? 220 : 240, pl = 56, pr = 10, pt = 14, pb = 30;
    const max = Math.max(...rows.map(r => r.value), 1);
    const step = niceStep(max);
    const top = Math.ceil(max / step) * step;
    const iw = W - pl - pr, ih = H - pt - pb;
    const bw = iw / rows.length, gap = Math.min(4, bw * 0.25);
    const y = v => pt + ih - (v / top) * ih;
    let grid = '';
    for (let v = 0; v <= top; v += step) grid += `<line class="axis" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke-width="1"/><text x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${shortRp(v)}</text>`;
    const every = Math.ceil(rows.length / Math.max(Math.floor(W / 80), 3));
    let bars = '', labels = '';
    rows.forEach((r, i) => {
      const x = pl + i * bw + gap / 2, w = Math.max(bw - gap, 1), h = Math.max(ih - (y(r.value) - pt), r.value > 0 ? 2 : 0);
      const rx = Math.min(4, w / 2);
      // batang dengan ujung atas membulat, menempel di garis dasar
      bars += h > 0 ? `<path class="bar" data-i="${i}" d="M${x},${pt + ih} V${pt + ih - h + rx} Q${x},${pt + ih - h} ${x + rx},${pt + ih - h} H${x + w - rx} Q${x + w},${pt + ih - h} ${x + w},${pt + ih - h + rx} V${pt + ih} Z"/>` : '';
      bars += `<rect data-i="${i}" x="${pl + i * bw}" y="${pt}" width="${bw}" height="${ih}" fill="transparent"/>`;
      if (i % every === 0) labels += `<text x="${x + w / 2}" y="${H - 10}" text-anchor="middle">${esc(labelFor(r.label, unit, true))}</text>`;
    });
    el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik penjualan">${grid}${bars}${labels}</svg>`;
    const tip = $('#tip'), svg = el.querySelector('svg');
    svg.addEventListener('mousemove', e => {
      const t = e.target.closest('[data-i]'); if (!t) { tip.style.display = 'none'; return; }
      const r = rows[Number(t.dataset.i)];
      $$('.bar.hl', svg).forEach(b => b.classList.remove('hl'));
      const bar = svg.querySelector(`.bar[data-i="${t.dataset.i}"]`); if (bar) bar.classList.add('hl');
      tip.innerHTML = `<b>${esc(labelFor(r.label, unit, false))}</b><br>Omzet: ${rupiah(r.value)}<br>Dibayar: ${rupiah(r.paid)}<br>Pesanan: ${num(r.orders)}`;
      tip.style.display = 'block';
      const tx = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
      tip.style.left = tx + 'px'; tip.style.top = (e.clientY - tip.offsetHeight - 10) + 'px';
    });
    svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; $$('.bar.hl', svg).forEach(b => b.classList.remove('hl')); });
  }
  function niceStep(max) {
    const raw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  }
  function shortRp(v) {
    if (v >= 1e9) return (v / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' M';
    if (v >= 1e6) return (v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    if (v >= 1e3) return (v / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 0 }) + ' rb';
    return String(v);
  }

  /* =================== pesanan =================== */
  async function loadOrders() {
    const body = $('#ordersBody');
    body.innerHTML = '<tr><td colspan="6" class="loading"><span class="spinner"></span></td></tr>';
    let q = S.sb().from('customer_orders').select('*').order('created_at', { ascending: false }).limit(1000);
    const s = pgSafe($('#fSearch').value);
    if (s) q = q.or(`order_code.ilike.*${s}*,customer_name.ilike.*${s}*,phone.ilike.*${s}*`);
    if ($('#fStatus').value) q = q.eq('status', $('#fStatus').value);
    if ($('#fPay').value) q = q.eq('payment_status', $('#fPay').value);
    if ($('#fFrom').value) q = q.gte('created_at', isoStartWib($('#fFrom').value));
    if ($('#fTo').value) q = q.lt('created_at', isoEndWib($('#fTo').value));
    const { data, error } = await q;
    if (error) { body.innerHTML = `<tr><td colspan="6">${esc(errMsg(error))}</td></tr>`; return; }
    st.orders = data || [];
    renderOrders();
  }
  function renderOrders() {
    const rows = st.orders;
    $('#ordersInfo').textContent = rows.length >= 1000 ? 'Menampilkan 1.000 pesanan terbaru. Gunakan filter tanggal untuk melihat yang lebih lama.' : `${num(rows.length)} pesanan.`;
    $('#ordersBody').innerHTML = rows.length ? rows.map(o => `<tr data-order="${esc(o.id)}" style="cursor:pointer">
      <td><b class="mono">${esc(o.order_code)}</b><div class="small muted">${S.fmtDate(o.created_at)}</div></td>
      <td>${esc(o.customer_name)}<div class="small muted">${esc(o.phone)}</div>${o.user_id ? '<span class="badge" style="margin-top:4px">Akun</span>' : ''}</td>
      <td class="small">${(o.items || []).slice(0, 3).map(i => esc(i.name) + ' × ' + Number(i.quantity)).join('<br>')}${(o.items || []).length > 3 ? `<br><span class="muted">+${o.items.length - 3} lainnya</span>` : ''}</td>
      <td class="num"><b>${rupiah(o.total_amount)}</b></td>
      <td>${S.statusBadge(o.status)}</td>
      <td>${S.statusBadge(o.payment_status)}<div class="small muted" style="margin-top:4px">${esc(o.payment_label || o.payment_method)}</div>${o.payment_proof_path ? '<div class="small">📎 bukti</div>' : ''}</td></tr>`).join('')
      : '<tr><td colspan="6"><div class="empty" style="border:0">Tidak ada pesanan.</div></td></tr>';
  }

  function waTemplate(o) {
    const b = st.settings.brand.name;
    const map = {
      'Baru': `Halo ${o.customer_name}, terima kasih sudah memesan di ${b}. Pesanan ${o.order_code} sudah kami terima. Kami akan segera mengonfirmasi detailnya.`,
      'Dikonfirmasi': `Halo ${o.customer_name}, pesanan ${o.order_code} sudah dikonfirmasi. Total: ${rupiah(o.total_amount)}.`,
      'Diproses': `Halo ${o.customer_name}, pesanan ${o.order_code} sedang kami kerjakan.`,
      'Siap diambil': `Halo ${o.customer_name}, pesanan ${o.order_code} sudah siap diambil di toko.`,
      'Dikirim': `Halo ${o.customer_name}, pesanan ${o.order_code} sudah dikirim.${o.tracking_number ? ' No. resi: ' + o.tracking_number : ''}`,
      'Selesai': `Halo ${o.customer_name}, pesanan ${o.order_code} selesai. Terima kasih! Kami tunggu ulasanmu.`,
      'Dibatalkan': `Halo ${o.customer_name}, pesanan ${o.order_code} dibatalkan.${o.cancel_reason ? ' Alasan: ' + o.cancel_reason : ''}`
    };
    let msg = map[o.status] || '';
    if (o.payment_status === 'Menunggu' && o.status !== 'Dibatalkan') msg += `\n\nTotal yang perlu dibayar: ${rupiah(o.total_amount)}.`;
    return msg;
  }

  async function openOrder(id) {
    openModal('<div class="loading"><span class="spinner"></span></div>');
    const [{ data: o, error }, { data: ev }, { data: nt }] = await Promise.all([
      S.sb().from('customer_orders').select('*').eq('id', id).single(),
      S.sb().from('order_events').select('*').eq('order_id', id).order('created_at'),
      S.sb().from('order_notes').select('note').eq('order_id', id).maybeSingle()
    ]);
    const adminNote = (nt && nt.note) || '';
    if (error) { closeModal(); return toast(errMsg(error), true); }
    let proof = '';
    if (o.payment_proof_path) {
      const { data } = await S.sb().storage.from('payment-proofs').createSignedUrl(o.payment_proof_path, 3600);
      if (data && data.signedUrl) proof = data.signedUrl;
    }
    const isPdf = /\.pdf$/i.test(o.payment_proof_path || '');
    const wa = S.waLink(o.phone, waTemplate(o));
    openModal(`${head(o.order_code, 'Pesanan · ' + S.fmtDate(o.created_at))}
      <div class="modal-body"><div class="cols">
        <div>
          <div class="card" style="margin-bottom:14px">
            ${(o.items || []).map(i => `<div class="list-row"><div><b>${esc(i.name)}</b><div class="small muted">${i.unit_price ? rupiah(i.unit_price) : 'Harga dikonfirmasi'} × ${Number(i.quantity)}</div>${i.note ? `<div class="small">Catatan: ${esc(i.note)}</div>` : ''}</div><b class="small">${rupiah(i.line_total)}</b></div>`).join('')}
            <div class="list-row"><span>Subtotal</span><span>${rupiah(o.subtotal || o.total_amount)}</span></div>
            ${Number(o.discount_amount) ? `<div class="list-row"><span>Diskon ${o.voucher_code ? '(' + esc(o.voucher_code) + ')' : ''}</span><span>−${rupiah(o.discount_amount)}</span></div>` : ''}
            <div class="list-row"><span>Ongkir · ${esc(o.shipping_label || o.fulfillment)}</span><span>${rupiah(o.shipping_fee)}</span></div>
            <div class="list-row" style="font-weight:700;font-size:16px"><span>Total</span><span>${rupiah(o.total_amount)}</span></div>
          </div>
          <div class="card" style="margin-bottom:14px"><div class="small" style="display:grid;gap:7px">
            <div><span class="muted">Nama:</span> <b>${esc(o.customer_name)}</b> ${o.user_id ? '<span class="badge">Akun terdaftar</span>' : '<span class="badge dash">Tamu</span>'}</div>
            <div><span class="muted">WhatsApp:</span> ${esc(o.phone)}</div>
            ${o.email ? `<div><span class="muted">Email:</span> ${esc(o.email)}</div>` : ''}
            ${o.address ? `<div><span class="muted">Alamat:</span> ${esc(o.address)}</div>` : ''}
            <div><span class="muted">Pembayaran:</span> ${esc(o.payment_label || o.payment_method)}</div>
            ${o.notes ? `<div><span class="muted">Catatan customer:</span> <span style="white-space:pre-line">${esc(o.notes)}</span></div>` : ''}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">${wa ? `<a class="btn solid sm" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp customer</a>` : ''}<button class="btn ghost sm" type="button" data-invoice="${esc(o.id)}">Cetak nota</button></div></div>
          ${proof ? `<div class="card" style="margin-bottom:14px"><div class="eyebrow" style="margin-bottom:10px">Bukti pembayaran</div>${isPdf ? '' : `<a href="${esc(proof)}" target="_blank" rel="noopener"><img class="proof" src="${esc(proof)}" alt="Bukti pembayaran"></a>`}<p class="small"><a href="${esc(proof)}" target="_blank" rel="noopener">Buka berkas ↗</a></p></div>` : ''}
        </div>
        <div>
          <form class="card" id="orderForm" style="margin-bottom:14px">
            <div class="field"><label for="oStatus">Status pesanan</label><select id="oStatus">${S.ORDER_STATUSES.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
            <div class="field"><label for="oPay">Status pembayaran</label><select id="oPay">${S.PAYMENT_STATUSES.map(s => `<option ${s === o.payment_status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
            <div class="field"><label for="oResi">No. resi / info pengiriman</label><input id="oResi" maxlength="80" value="${esc(o.tracking_number || '')}"></div>
            <div class="field ${o.status === 'Dibatalkan' ? '' : 'hidden'}" id="cancelWrap"><label for="oCancel">Alasan pembatalan</label><input id="oCancel" maxlength="200" value="${esc(o.cancel_reason || '')}"></div>
            <div class="field"><label for="oNote">Catatan internal admin</label><textarea id="oNote" maxlength="2000">${esc(adminNote)}</textarea><span class="hint">Tersimpan terpisah, tidak bisa dibaca customer.</span></div>
            <div class="grid2" style="gap:8px">
              <div class="field" style="margin:0"><label for="oShip">Ongkir (Rp)</label><input id="oShip" type="number" min="0" value="${Number(o.shipping_fee) || 0}"></div>
              <div class="field" style="margin:0"><label for="oTotal">Total (Rp)</label><input id="oTotal" type="number" min="0" value="${Number(o.total_amount) || 0}"></div>
            </div>
            <span class="hint" style="display:block;margin:6px 0 12px">Ubah ongkir/total hanya bila harga dikonfirmasi ulang (mis. produk custom atau ongkir ekspedisi). Total otomatis = subtotal − diskon + ongkir.</span>
            <button class="btn solid block" type="submit">Simpan perubahan</button>
          </form>
          <div class="eyebrow" style="margin-bottom:12px">Riwayat</div>
          <ul class="timeline">${(ev || []).map(e => `<li>${esc(e.message)}<small>${S.fmtDate(e.created_at)} · ${esc(e.actor)}</small></li>`).join('')}</ul>
          <button class="btn danger sm" type="button" data-delorder="${esc(o.id)}" style="margin-top:10px">Hapus pesanan</button>
        </div>
      </div></div>`);
    const recompute = () => { const sub = Number(o.subtotal || 0) - Number(o.discount_amount || 0); $('#oTotal').value = Math.max(sub + (Number($('#oShip').value) || 0), 0); };
    $('#oShip').addEventListener('input', recompute);
    $('#oStatus').addEventListener('change', () => $('#cancelWrap').classList.toggle('hidden', $('#oStatus').value !== 'Dibatalkan'));
    $('#orderForm').addEventListener('submit', e => {
      e.preventDefault();
      const upd = {
        status: $('#oStatus').value, payment_status: $('#oPay').value, tracking_number: $('#oResi').value.trim(),
        shipping_fee: Math.max(0, Math.round(Number($('#oShip').value) || 0)),
        total_amount: Math.max(0, Math.round(Number($('#oTotal').value) || 0)),
        cancel_reason: $('#oStatus').value === 'Dibatalkan' ? ($('#oCancel').value.trim() || 'Dibatalkan admin') : ''
      };
      busy(e.submitter, async () => {
        if (upd.status === 'Dibatalkan' && o.status !== 'Dibatalkan' && !(await S.confirmBox('Batalkan pesanan ini? Stok & kuota voucher dikembalikan otomatis.', 'Batalkan pesanan'))) return;
        const { error } = await S.sb().from('customer_orders').update(upd).eq('id', o.id);
        if (error) return toast(errMsg(error), true);
        const note = $('#oNote').value.trim();
        if (note !== adminNote) {
          const n = await S.sb().from('order_notes').upsert({ order_id: o.id, note, updated_at: new Date().toISOString() }, { onConflict: 'order_id' });
          if (n.error) return toast('Status tersimpan, tetapi catatan gagal disimpan: ' + errMsg(n.error), true);
        }
        toast('Pesanan diperbarui.');
        await openOrder(o.id);
        refreshAfterOrderChange();
      });
    });
  }
  function refreshAfterOrderChange() {
    if (st.loaded.orders) loadOrders().catch(console.error);
    if (st.loaded.overview) loadOverview().catch(console.error);
    if (st.loaded.products) loadProducts().catch(console.error);
    if (st.report) runReport(st.reportRange.from, st.reportRange.to).catch(console.error);
  }
  async function deleteOrder(id) {
    if (!(await S.confirmBox('Hapus pesanan ini secara permanen? Data tidak bisa dikembalikan dan tidak masuk laporan. Untuk pesanan batal, sebaiknya gunakan status “Dibatalkan”.', 'Hapus permanen'))) return;
    const { data: o } = await S.sb().from('customer_orders').select('status').eq('id', id).single();
    if (o && o.status !== 'Dibatalkan') {
      // kembalikan stok dulu dengan membatalkan
      const c = await S.sb().from('customer_orders').update({ status: 'Dibatalkan', cancel_reason: 'Dihapus admin' }).eq('id', id);
      if (c.error) return toast(errMsg(c.error), true);
    }
    const { error } = await S.sb().from('customer_orders').delete().eq('id', id);
    if (error) return toast(errMsg(error), true);
    closeModal(); toast('Pesanan dihapus.'); refreshAfterOrderChange();
  }

  async function printInvoice(id) {
    const { data: o, error } = await S.sb().from('customer_orders').select('*').eq('id', id).single();
    if (error) return toast(errMsg(error), true);
    const b = st.settings.brand, c = st.settings.contact;
    const w = window.open('', '_blank');
    if (!w) return toast('Izinkan pop-up untuk mencetak nota.', true);
    w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Nota ${esc(o.order_code)}</title><style>
      body{font:13px/1.6 Georgia,serif;color:#000;max-width:720px;margin:30px auto;padding:0 20px}
      h1{font-size:26px;letter-spacing:.1em;margin:0}table{width:100%;border-collapse:collapse;margin:20px 0}
      th,td{padding:8px 6px;border-bottom:1px solid #ccc;text-align:left}th{font:600 10px Arial;letter-spacing:.12em;text-transform:uppercase}
      .r{text-align:right}.top{display:flex;justify-content:space-between;border-bottom:3px double #000;padding-bottom:14px}
      .muted{color:#555}.tot td{font-weight:700;font-size:15px;border-top:2px solid #000}@media print{button{display:none}}</style></head><body>
      <div class="top"><div><h1>${esc(b.name)}</h1><div class="muted">${esc(b.tagline)}</div><div class="muted">${esc(c.address || '')}${c.whatsapp ? ' · WA +' + esc(c.whatsapp) : ''}</div></div>
      <div class="r"><b>NOTA PESANAN</b><br>${esc(o.order_code)}<br><span class="muted">${S.fmtDate(o.created_at)}</span></div></div>
      <p><b>Kepada:</b> ${esc(o.customer_name)} · ${esc(o.phone)}${o.address ? '<br>' + esc(o.address) : ''}</p>
      <table><thead><tr><th>Produk</th><th class="r">Harga</th><th class="r">Qty</th><th class="r">Jumlah</th></tr></thead><tbody>
      ${(o.items || []).map(i => `<tr><td>${esc(i.name)}${i.note ? `<br><span class="muted">${esc(i.note)}</span>` : ''}</td><td class="r">${rupiah(i.unit_price)}</td><td class="r">${Number(i.quantity)}</td><td class="r">${rupiah(i.line_total)}</td></tr>`).join('')}
      <tr><td colspan="3" class="r">Subtotal</td><td class="r">${rupiah(o.subtotal || o.total_amount)}</td></tr>
      ${Number(o.discount_amount) ? `<tr><td colspan="3" class="r">Diskon</td><td class="r">−${rupiah(o.discount_amount)}</td></tr>` : ''}
      <tr><td colspan="3" class="r">Ongkir (${esc(o.shipping_label || o.fulfillment)})</td><td class="r">${rupiah(o.shipping_fee)}</td></tr>
      <tr class="tot"><td colspan="3" class="r">TOTAL</td><td class="r">${rupiah(o.total_amount)}</td></tr></tbody></table>
      <p>Pembayaran: ${esc(o.payment_label || o.payment_method)} — <b>${esc(o.payment_status)}</b><br>Status: ${esc(o.status)}</p>
      <p class="muted" style="margin-top:40px;text-align:center">Terima kasih telah berbelanja di ${esc(b.name)}.</p>
      <button onclick="print()">Cetak</button></body></html>`);
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* abaikan */ } }, 300);
  }

  function ordersCsv() {
    const rows = [['Kode', 'Tanggal (WIB)', 'Nama', 'WhatsApp', 'Email', 'Item', 'Subtotal', 'Diskon', 'Voucher', 'Ongkir', 'Total', 'Pengiriman', 'Alamat', 'Pembayaran', 'Status bayar', 'Status', 'Resi', 'Catatan']];
    for (const o of st.orders) rows.push([o.order_code, S.fmtDate(o.created_at), o.customer_name, o.phone, o.email || '',
      (o.items || []).map(i => `${i.name} x${i.quantity}${i.note ? ' (' + i.note + ')' : ''}`).join('; '), o.subtotal, o.discount_amount, o.voucher_code || '',
      o.shipping_fee, o.total_amount, o.shipping_label || o.fulfillment, o.address, o.payment_label || o.payment_method, o.payment_status, o.status, o.tracking_number || '', o.notes]);
    S.downloadFile(`pesanan-${S.wibDate(0)}.csv`, S.toCsv(rows));
  }

  /* =================== produk =================== */
  async function loadProducts() {
    const [p, c] = await Promise.all([
      S.sb().from('products').select('*').order('sort_order').order('id'),
      S.sb().from('categories').select('*').order('sort_order').order('name')
    ]);
    if (p.error) throw p.error;
    st.products = p.data || []; st.categories = c.data || [];
    const cats = Array.from(new Set(st.categories.map(x => x.name).concat(st.products.map(x => x.category))));
    const cur = $('#pCat').value;
    $('#pCat').innerHTML = '<option value="">Semua kategori</option>' + cats.map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
    renderProducts();
  }
  function renderProducts() {
    const q = $('#pSearch').value.trim().toLowerCase(), cat = $('#pCat').value, stt = $('#pState').value;
    const th = Number((st.settings.automation || {}).low_stock_threshold) || 0;
    const list = st.products.filter(p => (!q || (p.name + ' ' + p.description).toLowerCase().includes(q)) && (!cat || p.category === cat) && (!stt || (stt === 'on') === p.active));
    $('#productsBody').innerHTML = list.length ? list.map(p => `<tr>
      <td><div class="prod-row">${productThumb(p)}<div><b>${esc(p.name)}</b>${p.featured ? ' <span class="badge on">Unggulan</span>' : ''}${p.tag ? ` <span class="badge">${esc(p.tag)}</span>` : ''}<div class="small muted">${esc(p.display_price || '')}</div></div></div></td>
      <td class="small">${esc(p.category)}</td>
      <td class="num"><input class="input" style="width:120px;text-align:right;padding:8px" type="number" min="0" value="${Number(p.price)}" data-price="${p.id}" aria-label="Harga ${esc(p.name)}"></td>
      <td class="num">${p.stock == null ? '<span class="muted">∞</span>' : `<span class="${p.stock <= th ? 'badge on' : ''}">${p.stock}</span>`}</td>
      <td class="num">${num(p.sold_count)}</td>
      <td><button class="btn sm ${p.active ? '' : 'ghost'}" type="button" data-toggle="${p.id}">${p.active ? 'Aktif' : 'Nonaktif'}</button></td>
      <td><div class="inline-actions"><button class="btn ghost sm" type="button" data-edit="${p.id}">Edit</button><button class="btn ghost sm" type="button" data-delprod="${p.id}" aria-label="Hapus">✕</button></div></td></tr>`).join('')
      : '<tr><td colspan="7"><div class="empty" style="border:0">Tidak ada produk.</div></td></tr>';
  }
  async function quickPrice(input) {
    const id = Number(input.dataset.price), p = st.products.find(x => x.id === id);
    const v = Math.round(Number(input.value));
    if (!p || !(v >= 0) || v === Number(p.price)) { if (p) input.value = p.price; return; }
    const autoDisplay = !p.display_price || p.display_price === rupiah(p.price) || p.display_price === 'Mulai ' + rupiah(p.price);
    const upd = { price: v };
    if (autoDisplay) upd.display_price = p.display_price && p.display_price.startsWith('Mulai') ? 'Mulai ' + rupiah(v) : rupiah(v);
    const { error } = await S.sb().from('products').update(upd).eq('id', id);
    if (error) { input.value = p.price; return toast(errMsg(error), true); }
    Object.assign(p, upd); renderProducts();
    toast(`Harga ${p.name} → ${rupiah(v)}${autoDisplay ? '' : '. Periksa juga teks “tampilan harga”.'}`);
  }
  function productForm(p) {
    const isNew = !p;
    p = p || { name: '', category: (st.categories[0] || {}).name || 'Lainnya', description: '', price: 0, display_price: '', image_url: '', symbol: '✦', tag: '', stock: null, featured: false, sort_order: (st.products.length + 1), active: true };
    const cats = Array.from(new Set(st.categories.map(c => c.name).concat([p.category])));
    openModal(`${head(isNew ? 'Produk baru' : p.name, isNew ? 'Tambah produk' : 'Edit produk')}
      <form class="modal-body" id="prodForm">
        <div class="grid2">
          <div class="field"><label for="fpName">Nama produk *</label><input id="fpName" required maxlength="120" value="${esc(p.name)}"></div>
          <div class="field"><label for="fpCat">Kategori</label><select id="fpCat">${cats.map(c => `<option ${c === p.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
          <div class="field"><label for="fpPrice">Harga (Rp) *</label><input id="fpPrice" type="number" min="0" step="1" required value="${Number(p.price)}"><span class="hint">0 = harga dikonfirmasi admin.</span></div>
          <div class="field"><label for="fpDisplay">Tampilan harga</label><input id="fpDisplay" maxlength="60" value="${esc(p.display_price)}" placeholder="Otomatis, mis. Mulai Rp13.000"></div>
          <div class="field"><label for="fpStock">Stok</label><input id="fpStock" type="number" min="0" step="1" value="${p.stock == null ? '' : Number(p.stock)}" placeholder="Kosong = tak terbatas"><span class="hint">Berkurang otomatis setiap ada pesanan.</span></div>
          <div class="field"><label for="fpSort">Urutan tampil</label><input id="fpSort" type="number" step="1" value="${Number(p.sort_order) || 0}"></div>
          <div class="field"><label for="fpTag">Label kecil</label><input id="fpTag" maxlength="24" value="${esc(p.tag)}" placeholder="Custom, Favorit, Baru…"></div>
          <div class="field"><label for="fpSymbol">Ikon (jika tanpa foto)</label><input id="fpSymbol" maxlength="4" value="${esc(p.symbol)}"></div>
        </div>
        <div class="field"><label for="fpDesc">Deskripsi</label><textarea id="fpDesc" maxlength="2000">${esc(p.description)}</textarea></div>
        <div class="field"><span class="label">Foto produk</span><div class="img-field"><div class="preview" id="fpPrev">${safeUrl(p.image_url) ? `<img src="${esc(safeUrl(p.image_url))}" alt="">` : 'Tidak ada'}</div>
          <input class="input" id="fpImg" value="${esc(p.image_url || '')}" placeholder="URL gambar atau unggah →">
          <label class="btn ghost sm">Unggah<input type="file" id="fpFile" accept="image/jpeg,image/png,image/webp" hidden></label></div><span class="hint">JPG/PNG/WEBP maks. 5 MB. Rasio persegi paling rapi.</span></div>
        <label class="check" style="margin:6px 0"><input type="checkbox" id="fpActive" ${p.active ? 'checked' : ''}> Tampilkan di toko</label>
        <label class="check" style="margin:6px 0 18px"><input type="checkbox" id="fpFeat" ${p.featured ? 'checked' : ''}> Produk unggulan (tampil paling depan)</label>
        <button class="btn solid block" type="submit">${isNew ? 'Tambah produk' : 'Simpan perubahan'}</button>
      </form>`);
    const prev = () => { const u = safeUrl($('#fpImg').value); $('#fpPrev').innerHTML = u ? `<img src="${esc(u)}" alt="">` : 'Tidak ada'; };
    $('#fpImg').addEventListener('input', prev);
    $('#fpFile').addEventListener('change', async e => {
      const file = e.target.files[0]; if (!file) return;
      const bad = S.validImage(file, 5); if (bad) { e.target.value = ''; return toast(bad, true); }
      const lbl = e.target.closest('label'); lbl.firstChild.textContent = 'Mengunggah…';
      const name = 'products/' + S.safeFileName(file.name);
      const up = await S.sb().storage.from('product-images').upload(name, file, { contentType: file.type });
      lbl.firstChild.textContent = 'Unggah';
      if (up.error) return toast('Unggah gagal: ' + errMsg(up.error), true);
      $('#fpImg').value = S.sb().storage.from('product-images').getPublicUrl(name).data.publicUrl; prev();
    });
    $('#prodForm').addEventListener('submit', e => {
      e.preventDefault();
      const price = Math.round(Number($('#fpPrice').value));
      const stockRaw = $('#fpStock').value.trim();
      if (!$('#fpName').value.trim()) return toast('Nama produk wajib diisi.', true);
      if (!(price >= 0)) return toast('Harga harus angka 0 atau lebih.', true);
      if (stockRaw !== '' && !(Number(stockRaw) >= 0)) return toast('Stok harus angka 0 atau lebih.', true);
      if ($('#fpImg').value.trim() && !safeUrl($('#fpImg').value)) return toast('URL gambar tidak valid.', true);
      const payload = {
        name: $('#fpName').value.trim(), category: $('#fpCat').value, price,
        display_price: $('#fpDisplay').value.trim() || (price > 0 ? rupiah(price) : 'Hubungi admin'),
        stock: stockRaw === '' ? null : Math.round(Number(stockRaw)), sort_order: Math.round(Number($('#fpSort').value) || 0),
        tag: $('#fpTag').value.trim(), symbol: $('#fpSymbol').value.trim() || '✦', description: $('#fpDesc').value.trim(),
        image_url: $('#fpImg').value.trim() || null, active: $('#fpActive').checked, featured: $('#fpFeat').checked
      };
      busy(e.submitter, async () => {
        const r = isNew ? await S.sb().from('products').insert(payload) : await S.sb().from('products').update(payload).eq('id', p.id);
        if (r.error) return toast(errMsg(r.error), true);
        closeModal(); toast(isNew ? 'Produk ditambahkan.' : 'Produk disimpan.'); await loadProducts();
      });
    });
  }
  async function toggleProduct(id) {
    const p = st.products.find(x => x.id === id); if (!p) return;
    const { error } = await S.sb().from('products').update({ active: !p.active }).eq('id', id);
    if (error) return toast(errMsg(error), true);
    p.active = !p.active; renderProducts(); toast(p.active ? 'Produk ditampilkan.' : 'Produk disembunyikan.');
  }
  async function deleteProduct(id) {
    const p = st.products.find(x => x.id === id); if (!p) return;
    if (!(await S.confirmBox(`Hapus “${p.name}” permanen? Riwayat pesanan tetap aman. Jika hanya ingin menyembunyikan, gunakan tombol Aktif/Nonaktif.`, 'Hapus produk'))) return;
    const { error } = await S.sb().from('products').delete().eq('id', id);
    if (error) return toast(errMsg(error), true);
    toast('Produk dihapus.'); await loadProducts();
  }

  /* =================== kategori =================== */
  async function loadCategories() {
    const [c, p] = await Promise.all([S.sb().from('categories').select('*').order('sort_order').order('name'), S.sb().from('products').select('category')]);
    if (c.error) throw c.error;
    st.categories = c.data || [];
    const counts = {}; (p.data || []).forEach(x => { counts[x.category] = (counts[x.category] || 0) + 1; });
    $('#catBody').innerHTML = st.categories.length ? st.categories.map(c => `<tr>
      <td><input class="input" style="padding:8px" maxlength="60" value="${esc(c.name)}" data-catname="${c.id}" aria-label="Nama kategori"></td>
      <td class="num"><input class="input" style="width:80px;padding:8px;text-align:right" type="number" value="${Number(c.sort_order)}" data-catsort="${c.id}" aria-label="Urutan"></td>
      <td class="num">${counts[c.name] || 0}</td>
      <td><button class="btn sm ${c.active ? '' : 'ghost'}" type="button" data-cattoggle="${c.id}">${c.active ? 'Tampil' : 'Disembunyikan'}</button></td>
      <td><button class="btn ghost sm" type="button" data-catdel="${c.id}" data-n="${counts[c.name] || 0}">Hapus</button></td></tr>`).join('')
      : '<tr><td colspan="5"><div class="empty" style="border:0">Belum ada kategori.</div></td></tr>';
  }
  async function updateCategory(id, patch, okMsg) {
    const { error } = await S.sb().from('categories').update(patch).eq('id', id);
    if (error) { toast(errMsg(error), true); return loadCategories(); }
    toast(okMsg); await loadCategories(); st.loaded.products = false;
  }

  /* =================== voucher =================== */
  async function loadVouchers() {
    const { data, error } = await S.sb().from('vouchers').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    st.vouchers = data || [];
    const now = Date.now();
    $('#vouchersBody').innerHTML = st.vouchers.length ? st.vouchers.map(v => {
      const expired = v.ends_at && new Date(v.ends_at).getTime() < now, full = v.quota != null && v.used >= v.quota;
      return `<tr><td><b class="mono">${esc(v.code)}</b><div class="small muted">${esc(v.description)}</div></td>
      <td>${v.kind === 'percent' ? v.value + '%' + (v.max_discount ? ` (maks ${rupiah(v.max_discount)})` : '') : rupiah(v.value)}</td>
      <td class="num">${rupiah(v.min_subtotal)}</td><td class="num">${num(v.used)}${v.quota != null ? ' / ' + num(v.quota) : ''}</td>
      <td class="small">${v.starts_at ? S.fmtDate(v.starts_at, false) : '—'} s/d ${v.ends_at ? S.fmtDate(v.ends_at, false) : '—'}</td>
      <td>${!v.active ? '<span class="badge dash">Nonaktif</span>' : expired ? '<span class="badge dash">Berakhir</span>' : full ? '<span class="badge dash">Habis</span>' : '<span class="badge on">Aktif</span>'}</td>
      <td><div class="inline-actions"><button class="btn ghost sm" type="button" data-vedit="${esc(v.code)}">Edit</button><button class="btn ghost sm" type="button" data-vdel="${esc(v.code)}">✕</button></div></td></tr>`;
    }).join('') : '<tr><td colspan="7"><div class="empty" style="border:0">Belum ada voucher.</div></td></tr>';
  }
  const toDateInput = ts => ts ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(ts)) : '';
  function voucherForm(v) {
    const isNew = !v;
    v = v || { code: '', description: '', kind: 'percent', value: 10, min_subtotal: 0, max_discount: null, quota: null, starts_at: null, ends_at: null, active: true };
    openModal(`${head(isNew ? 'Voucher baru' : v.code, 'Voucher')}
      <form class="modal-body" id="vForm">
        <div class="grid2">
          <div class="field"><label for="vCode">Kode *</label><input id="vCode" required maxlength="30" value="${esc(v.code)}" ${isNew ? '' : 'disabled'} style="text-transform:uppercase" placeholder="HEMAT10"></div>
          <div class="field"><label for="vKind">Jenis</label><select id="vKind"><option value="percent" ${v.kind === 'percent' ? 'selected' : ''}>Persen (%)</option><option value="fixed" ${v.kind === 'fixed' ? 'selected' : ''}>Potongan tetap (Rp)</option></select></div>
          <div class="field"><label for="vValue">Nilai *</label><input id="vValue" type="number" min="1" required value="${Number(v.value)}"></div>
          <div class="field"><label for="vMax">Maks. potongan (Rp, untuk %)</label><input id="vMax" type="number" min="1" value="${v.max_discount ?? ''}" placeholder="Tanpa batas"></div>
          <div class="field"><label for="vMin">Minimal belanja (Rp)</label><input id="vMin" type="number" min="0" value="${Number(v.min_subtotal)}"></div>
          <div class="field"><label for="vQuota">Kuota pemakaian</label><input id="vQuota" type="number" min="0" value="${v.quota ?? ''}" placeholder="Tanpa batas"></div>
          <div class="field"><label for="vStart">Mulai</label><input id="vStart" type="date" value="${toDateInput(v.starts_at)}"></div>
          <div class="field"><label for="vEnd">Berakhir</label><input id="vEnd" type="date" value="${toDateInput(v.ends_at)}"></div>
        </div>
        <div class="field"><label for="vDesc">Keterangan</label><input id="vDesc" maxlength="160" value="${esc(v.description)}"></div>
        <label class="check" style="margin:6px 0 18px"><input type="checkbox" id="vActive" ${v.active ? 'checked' : ''}> Aktif</label>
        <button class="btn solid block" type="submit">Simpan voucher</button>
      </form>`, true);
    $('#vForm').addEventListener('submit', e => {
      e.preventDefault();
      const code = $('#vCode').value.trim().toUpperCase();
      const kind = $('#vKind').value, value = Math.round(Number($('#vValue').value));
      if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return toast('Kode 3–30 karakter: huruf, angka, - atau _.', true);
      if (!(value > 0) || (kind === 'percent' && value > 100)) return toast('Nilai diskon tidak valid (persen 1–100).', true);
      const s = $('#vStart').value, en = $('#vEnd').value;
      if (s && en && en < s) return toast('Tanggal berakhir harus setelah tanggal mulai.', true);
      const payload = {
        kind, value, description: $('#vDesc').value.trim(), min_subtotal: Math.max(0, Math.round(Number($('#vMin').value) || 0)),
        max_discount: $('#vMax').value ? Math.max(1, Math.round(Number($('#vMax').value))) : null,
        quota: $('#vQuota').value !== '' ? Math.max(0, Math.round(Number($('#vQuota').value))) : null,
        starts_at: s ? isoStartWib(s) : null, ends_at: en ? new Date(new Date(isoEndWib(en)).getTime() - 1000).toISOString() : null,
        active: $('#vActive').checked
      };
      busy(e.submitter, async () => {
        const r = isNew ? await S.sb().from('vouchers').insert(Object.assign({ code }, payload)) : await S.sb().from('vouchers').update(payload).eq('code', v.code);
        if (r.error) return toast(/duplicate/i.test(r.error.message) ? 'Kode voucher sudah ada.' : errMsg(r.error), true);
        closeModal(); toast('Voucher disimpan.'); await loadVouchers();
      });
    });
  }

  /* =================== ulasan =================== */
  async function loadReviews() {
    let q = S.sb().from('product_reviews').select('*').order('created_at', { ascending: false }).limit(500);
    const f = $('#rFilter').value;
    if (f === 'pending') q = q.eq('is_published', false);
    if (f === 'pub') q = q.eq('is_published', true);
    const { data, error } = await q;
    if (error) throw error;
    st.reviews = data || [];
    $('#reviewsList').innerHTML = st.reviews.length ? st.reviews.map(r => `<div class="card">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b>${esc(r.customer_name)}</b> · <span class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span><div class="small muted">${esc(r.product_name || '')} · ${S.fmtDate(r.created_at)} ${r.is_verified ? '· ✓ terverifikasi' : ''}</div></div>
      <span class="badge ${r.is_published ? 'on' : ''}">${r.is_published ? 'Tayang' : 'Belum tayang'}</span></div>
      <p style="margin:12px 0;color:var(--soft);line-height:1.7">${esc(r.review_text || '(tanpa teks)')}</p>
      <div class="field" style="margin-bottom:10px"><label for="rep_${esc(r.id)}">Balasan toko (tampil publik)</label><input id="rep_${esc(r.id)}" maxlength="600" value="${esc(r.admin_reply || '')}"></div>
      <div class="inline-actions"><button class="btn sm ${r.is_published ? 'ghost' : 'solid'}" type="button" data-rpub="${esc(r.id)}">${r.is_published ? 'Sembunyikan' : 'Tayangkan'}</button><button class="btn ghost sm" type="button" data-rreply="${esc(r.id)}">Simpan balasan</button><button class="btn ghost sm" type="button" data-rdel="${esc(r.id)}">Hapus</button></div></div>`).join('')
      : '<div class="empty">Belum ada ulasan.</div>';
  }

  /* =================== pelanggan =================== */
  async function loadCustomers() {
    const { data, error } = await S.sb().rpc('admin_customers');
    if (error) throw error;
    st.customers = data || [];
    renderCustomers();
  }
  function renderCustomers() {
    const q = $('#cSearch').value.trim().toLowerCase();
    const list = st.customers.filter(c => !q || [c.name, c.phone, c.email].join(' ').toLowerCase().includes(q));
    $('#custBody').innerHTML = list.length ? list.map(c => {
      const wa = S.waLink(c.phone, `Halo ${c.name || ''}, `);
      return `<tr><td><b>${esc(c.name || '—')}</b></td><td class="small">${c.phone ? (wa ? `<a href="${esc(wa)}" target="_blank" rel="noopener">${esc(c.phone)}</a>` : esc(c.phone)) : '—'}<div class="muted">${esc(c.email || '')}</div></td>
      <td>${c.registered ? '<span class="badge on">Terdaftar</span>' : '<span class="badge dash">Tamu</span>'}</td><td class="num">${num(c.orders)}</td><td class="num">${rupiah(c.total_spent)}</td><td class="small">${S.fmtDate(c.last_order)}</td></tr>`;
    }).join('') : '<tr><td colspan="6"><div class="empty" style="border:0">Belum ada pelanggan.</div></td></tr>';
  }

  /* =================== laporan =================== */
  function presetRange(p) {
    const t = S.wibDate(0);
    const monthStart = t.slice(0, 8) + '01';
    if (p === 'today') return [t, t];
    if (p === 'yesterday') return [S.addDays(t, -1), S.addDays(t, -1)];
    if (p === '7') return [S.addDays(t, -6), t];
    if (p === '30') return [S.addDays(t, -29), t];
    if (p === 'month') return [monthStart, t];
    if (p === 'lastmonth') { const end = S.addDays(monthStart, -1); return [end.slice(0, 8) + '01', end]; }
    if (p === 'year') return [t.slice(0, 4) + '-01-01', t];
    return [S.addDays(t, -29), t];
  }
  function runPreset(p) { const [a, b] = presetRange(p); $('#rFrom').value = a; $('#rTo').value = b; return runReport(a, b); }
  async function runReport(from, to, snapshotData, title) {
    const out = $('#repOut');
    if (!snapshotData) {
      if (!from || !to) return toast('Pilih rentang tanggal.', true);
      if (to < from) return toast('Tanggal akhir harus setelah tanggal awal.', true);
      out.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
      const { data, error } = await S.sb().rpc('admin_report', { p_from: from, p_to: to });
      if (error) { out.innerHTML = `<div class="notice err">${esc(errMsg(error))}</div>`; return; }
      st.report = data; st.reportTitle = from === to ? 'Laporan ' + S.fmtYmd(from) : `Laporan ${S.fmtYmd(from)} – ${S.fmtYmd(to)}`;
    } else { st.report = snapshotData; st.reportTitle = title; }
    st.reportRange = { from: st.report.from, to: st.report.to };
    renderReport();
  }
  function hbars(rows, valKey, fmt, labelKey = 'name') {
    if (!rows || !rows.length) return '<p class="muted small" style="margin:0">Belum ada data.</p>';
    const max = Math.max(...rows.map(r => Number(r[valKey]) || 0), 1);
    return rows.map(r => `<div class="hbar"><span>${esc(r[labelKey])}</span><div class="track"><div class="fill" style="width:${Math.max(((Number(r[valKey]) || 0) / max) * 100, 0.5)}%"></div></div><span class="v">${fmt(r)}</span></div>`).join('');
  }
  function renderReport() {
    const r = st.report; if (!r) return;
    const s = r.summary || {};
    $('#printTitle').textContent = st.reportTitle; $('#printBrand').textContent = st.settings.brand.name;
    $('#repSub').textContent = `${st.reportTitle} · dibuat ${S.fmtDate(r.generated_at)} WIB`;
    const conv = s.orders_live ? Math.round((s.orders_paid / s.orders_live) * 100) : 0;
    $('#repOut').innerHTML = `
      <div class="kpis">
        <div class="kpi inv"><small>Omzet (pesanan aktif)</small><strong>${rupiah(s.gross)}</strong><span>${num(s.orders_live)} pesanan · rata-rata ${rupiah(s.avg_order)}</span></div>
        <div class="kpi"><small>Sudah dibayar</small><strong>${rupiah(s.revenue_paid)}</strong><span>${num(s.orders_paid)} pesanan · ${conv}%</span></div>
        <div class="kpi"><small>Belum dibayar</small><strong>${rupiah(s.unpaid)}</strong><span>piutang berjalan</span></div>
        <div class="kpi"><small>Produk terjual</small><strong>${num(s.items_sold)}</strong><span>${num(s.customers)} pelanggan unik</span></div>
      </div>
      <div class="kpis">
        <div class="kpi"><small>Pesanan selesai</small><strong>${num(s.orders_completed)}</strong><span>dari ${num(s.orders_total)} total</span></div>
        <div class="kpi"><small>Dibatalkan</small><strong>${num(s.orders_cancelled)}</strong><span>tidak dihitung omzet</span></div>
        <div class="kpi"><small>Diskon & ongkir</small><strong>${rupiah(s.discount)}</strong><span>ongkir ${rupiah(s.shipping)}</span></div>
        <div class="kpi"><small>Akun baru</small><strong>${num(s.new_accounts)}</strong><span>dikembalikan ${rupiah(s.refunded)}</span></div>
      </div>
      <div class="card" style="margin-bottom:18px"><h3>Tren penjualan</h3><div id="repChart"></div></div>
      <div class="cols-2" style="margin-bottom:18px">
        <div class="card"><h3>Produk terlaris</h3><div class="table-wrap" style="border:0"><table class="table" style="min-width:0"><thead><tr><th>Produk</th><th class="num">Qty</th><th class="num">Pendapatan</th></tr></thead><tbody>${(r.top_products || []).map(p => `<tr><td>${esc(p.name)}</td><td class="num">${num(p.qty)}</td><td class="num">${rupiah(p.revenue)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Belum ada data.</td></tr>'}</tbody></table></div></div>
        <div class="card"><h3>Per kategori</h3>${hbars(r.by_category, 'revenue', x => rupiah(x.revenue))}</div>
      </div>
      <div class="cols-2" style="margin-bottom:18px">
        <div class="card"><h3>Metode pembayaran</h3>${hbars(r.by_payment, 'amount', x => `${num(x.orders)} · ${rupiah(x.amount)}`)}</div>
        <div class="card"><h3>Status pembayaran</h3>${hbars(r.by_payment_status, 'orders', x => `${num(x.orders)} · ${rupiah(x.amount)}`)}</div>
      </div>
      <div class="cols-2" style="margin-bottom:18px">
        <div class="card"><h3>Status pesanan</h3>${hbars(r.by_status, 'orders', x => num(x.orders))}</div>
        <div class="card"><h3>Pengiriman</h3>${hbars(r.by_shipping, 'orders', x => `${num(x.orders)} · ongkir ${rupiah(x.fee)}`)}</div>
      </div>
      <div class="card"><h3>Pelanggan teratas</h3><div class="table-wrap" style="border:0"><table class="table" style="min-width:0"><thead><tr><th>Nama</th><th>WhatsApp</th><th class="num">Pesanan</th><th class="num">Nilai</th></tr></thead><tbody>${(r.top_customers || []).map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.phone)}</td><td class="num">${num(c.orders)}</td><td class="num">${rupiah(c.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Belum ada data.</td></tr>'}</tbody></table></div></div>`;
    barChart($('#repChart'), (r.daily || []).map(d => ({ label: d.date, value: Number(d.gross), orders: d.orders, paid: d.paid })));
  }
  function reportCsv() {
    const r = st.report; if (!r) return toast('Tampilkan laporan terlebih dahulu.', true);
    const s = r.summary;
    const rows = [[st.settings.brand.name + ' — ' + st.reportTitle], ['Dibuat', S.fmtDate(r.generated_at)], [],
      ['RINGKASAN'], ['Omzet (pesanan aktif)', s.gross], ['Sudah dibayar', s.revenue_paid], ['Belum dibayar', s.unpaid], ['Dikembalikan', s.refunded],
      ['Subtotal produk', s.subtotal], ['Total diskon', s.discount], ['Total ongkir', s.shipping], ['Rata-rata per pesanan', s.avg_order],
      ['Total pesanan', s.orders_total], ['Pesanan aktif', s.orders_live], ['Pesanan dibayar', s.orders_paid], ['Pesanan selesai', s.orders_completed], ['Pesanan batal', s.orders_cancelled],
      ['Produk terjual', s.items_sold], ['Pelanggan unik', s.customers], ['Akun baru', s.new_accounts], [],
      ['HARIAN'], ['Tanggal', 'Pesanan', 'Omzet', 'Dibayar'], ...(r.daily || []).map(d => [d.date, d.orders, d.gross, d.paid]), [],
      ['PRODUK TERLARIS'], ['Produk', 'Qty', 'Pendapatan'], ...(r.top_products || []).map(p => [p.name, p.qty, p.revenue]), [],
      ['KATEGORI'], ['Kategori', 'Qty', 'Pendapatan'], ...(r.by_category || []).map(p => [p.name, p.qty, p.revenue]), [],
      ['METODE PEMBAYARAN'], ['Metode', 'Pesanan', 'Nilai'], ...(r.by_payment || []).map(p => [p.name, p.orders, p.amount]), [],
      ['STATUS PESANAN'], ['Status', 'Pesanan', 'Nilai'], ...(r.by_status || []).map(p => [p.name, p.orders, p.amount])];
    S.downloadFile(`laporan-${r.from}_${r.to}.csv`, S.toCsv(rows));
  }
  async function reportOrdersCsv(btn) {
    const r = st.report; if (!r) return toast('Tampilkan laporan terlebih dahulu.', true);
    await busy(btn, async () => {
      const { data, error } = await S.sb().from('customer_orders').select('*').gte('created_at', isoStartWib(r.from)).lt('created_at', isoEndWib(r.to)).order('created_at').limit(10000);
      if (error) return toast(errMsg(error), true);
      const keep = st.orders; st.orders = data || []; ordersCsv(); st.orders = keep;
    });
  }
  async function loadSnapshots() {
    const kind = $('#snapKind').value;
    const { data, error } = await S.sb().from('report_snapshots').select('id,kind,period_start,period_end,created_at,data->summary').eq('kind', kind).order('period_start', { ascending: false }).limit(120);
    if (error) { $('#snapBody').innerHTML = `<tr><td colspan="6">${esc(errMsg(error))}</td></tr>`; return; }
    $('#snapBody').innerHTML = (data || []).length ? data.map(x => {
      const s = x.summary || {};
      const label = kind === 'bulanan' ? labelFor(x.period_start.slice(0, 7), 'month', false) : S.fmtYmd(x.period_start);
      return `<tr><td><b>${esc(label)}</b></td><td class="num">${num(s.orders_live)}</td><td class="num">${rupiah(s.gross)}</td><td class="num">${rupiah(s.revenue_paid)}</td><td class="small muted">${S.fmtDate(x.created_at)}</td><td><button class="btn ghost sm" type="button" data-snap="${x.id}" data-label="${esc(label)}">Lihat</button></td></tr>`;
    }).join('') : '<tr><td colspan="6"><div class="empty" style="border:0">Belum ada arsip. Arsip dibuat otomatis untuk hari/bulan yang sudah lewat.</div></td></tr>';
  }

  /* =================== konten & sistem =================== */
  function renderContent() {
    window.SetiaContent.render($('#contentEditor'), st.settings, key => {
      if (key === 'checkout') renderStoreToggle();
      if (key === 'brand') applyBrand();
    });
  }
  async function loadSystem() {
    const { data, error } = await S.sb().rpc('admin_list_admins');
    if (error) throw error;
    $('#adminsList').innerHTML = (data || []).map(a => `<div class="list-row"><div>${esc(a.email)}${a.user_id === st.user.id ? ' <span class="badge on">Kamu</span>' : ''}<div class="small muted">sejak ${S.fmtDate(a.created_at, false)}</div></div>${a.user_id === st.user.id ? '' : `<button class="btn ghost sm" type="button" data-rmadmin="${esc(a.user_id)}" data-email="${esc(a.email)}">Cabut</button>`}</div>`).join('');
  }
  async function runMaintenance(silent) {
    const { data, error } = await S.sb().rpc('admin_run_maintenance');
    if (error) { if (!silent) toast(errMsg(error), true); return; }
    const msg = `Terakhir dijalankan ${S.fmtDate(new Date())}: ${data.cancelled} pesanan dibatalkan otomatis, ${data.snapshots} laporan diperbarui.`;
    $('#maintInfo').textContent = msg;
    if (!silent) toast('Otomatisasi selesai dijalankan.');
    if (data.cancelled > 0) { toast(`${data.cancelled} pesanan belum dibayar dibatalkan otomatis.`); refreshAfterOrderChange(); }
  }

  /* =================== polling pesanan baru =================== */
  async function poll() {
    if (document.hidden) return;
    const { count, error } = await S.sb().from('customer_orders').select('id', { count: 'exact', head: true }).eq('status', 'Baru');
    if (error || count == null) return;
    if (count > st.newCount) {
      toast(`🔔 ${count - st.newCount} pesanan baru masuk!`);
      if (st.loaded.orders) loadOrders().catch(console.error);
      if (current === 'overview') loadOverview().catch(console.error);
    }
    setNewCount(count);
  }

  /* =================== event =================== */
  function bind() {
    $('#nav').addEventListener('click', e => { const b = e.target.closest('[data-panel]'); if (b) goto(b.dataset.panel); });
    $('#menuBtn').addEventListener('click', () => $('#side').classList.toggle('show'));
    $('#logoutBtn').addEventListener('click', async () => { await S.sb().auth.signOut(); location.replace('admin.html'); });
    $('#storeToggle').addEventListener('click', e => toggleStore(e.currentTarget));
    $('#fStatus').innerHTML += S.ORDER_STATUSES.map(s => `<option>${s}</option>`).join('');
    $('#fPay').innerHTML += S.PAYMENT_STATUSES.map(s => `<option>${s}</option>`).join('');
    let t;
    $('#fSearch').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => loadOrders().catch(console.error), 350); });
    ['#fStatus', '#fPay', '#fFrom', '#fTo'].forEach(id => $(id).addEventListener('change', () => loadOrders().catch(console.error)));
    $('#ordersCsv').addEventListener('click', ordersCsv);
    $('#addProduct').addEventListener('click', async () => { if (!st.categories.length) await loadProducts(); productForm(null); });
    ['#pSearch', '#pCat', '#pState'].forEach(id => $(id).addEventListener(id === '#pSearch' ? 'input' : 'change', renderProducts));
    $('#productsBody').addEventListener('change', e => { if (e.target.dataset.price) quickPrice(e.target); });
    $('#productsBody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.price) e.target.blur(); });
    $('#catForm').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('#catName').value.trim(); if (!name) return;
      busy(e.submitter, async () => {
        const { error } = await S.sb().from('categories').insert({ name, sort_order: st.categories.length + 1 });
        if (error) return toast(/duplicate/i.test(error.message) ? 'Kategori sudah ada.' : errMsg(error), true);
        $('#catName').value = ''; toast('Kategori ditambahkan.'); await loadCategories(); st.loaded.products = false;
      });
    });
    $('#catBody').addEventListener('change', e => {
      const n = e.target.dataset.catname, s = e.target.dataset.catsort;
      if (n) { const v = e.target.value.trim(); if (!v) return loadCategories(); updateCategory(Number(n), { name: v }, 'Nama kategori diperbarui (produk ikut berubah).'); }
      if (s) updateCategory(Number(s), { sort_order: Math.round(Number(e.target.value) || 0) }, 'Urutan disimpan.');
    });
    $('#addVoucher').addEventListener('click', () => voucherForm(null));
    $('#rFilter').addEventListener('change', () => loadReviews().catch(console.error));
    $('#cSearch').addEventListener('input', renderCustomers);
    $('#custCsv').addEventListener('click', () => {
      const rows = [['Nama', 'WhatsApp', 'Email', 'Akun', 'Pesanan', 'Total dibayar', 'Terakhir order']].concat(st.customers.map(c => [c.name, c.phone, c.email, c.registered ? 'Terdaftar' : 'Tamu', c.orders, c.total_spent, S.fmtDate(c.last_order)]));
      S.downloadFile(`pelanggan-${S.wibDate(0)}.csv`, S.toCsv(rows));
    });
    $('#repTabs').addEventListener('click', e => {
      const b = e.target.closest('[data-rt]'); if (!b) return;
      $$('#repTabs button').forEach(x => x.classList.toggle('active', x === b));
      const auto = b.dataset.rt === 'auto';
      $('#repLive').classList.toggle('hidden', auto); $('#repAuto').classList.toggle('hidden', !auto);
      if (auto) loadSnapshots();
    });
    $('#repLive').addEventListener('click', e => { const b = e.target.closest('[data-preset]'); if (b) busy(b, () => runPreset(b.dataset.preset)); });
    $('#repRun').addEventListener('click', e => busy(e.currentTarget, () => runReport($('#rFrom').value, $('#rTo').value)));
    $('#repCsv').addEventListener('click', reportCsv);
    $('#repOrdersCsv').addEventListener('click', e => reportOrdersCsv(e.currentTarget));
    $('#repPrint').addEventListener('click', () => { if (!st.report) return toast('Tampilkan laporan terlebih dahulu.', true); window.print(); });
    $('#snapKind').addEventListener('change', loadSnapshots);
    $('#snapRefresh').addEventListener('click', e => busy(e.currentTarget, async () => { await runMaintenance(true); await loadSnapshots(); toast('Arsip laporan diperbarui.'); }));
    $('#runMaint').addEventListener('click', e => busy(e.currentTarget, () => runMaintenance(false)));
    $('#addAdminForm').addEventListener('submit', e => {
      e.preventDefault();
      busy(e.submitter, async () => {
        const { error } = await S.sb().rpc('admin_add_admin', { p_email: $('#newAdmin').value.trim() });
        if (error) return toast(errMsg(error), true);
        $('#newAdmin').value = ''; toast('Admin ditambahkan.'); await loadSystem();
      });
    });

    document.addEventListener('click', async e => {
      const el = e.target.closest('[data-order],[data-close],[data-invoice],[data-delorder],[data-edit],[data-toggle],[data-delprod],[data-cattoggle],[data-catdel],[data-vedit],[data-vdel],[data-rpub],[data-rreply],[data-rdel],[data-snap],[data-rmadmin],[data-reload]');
      if (!el) { if (e.target.id === 'overlay' || e.target.id === 'modal') closeModal(); return; }
      const d = el.dataset;
      if (d.order !== undefined && !e.target.closest('a')) return openOrder(d.order);
      if (d.close !== undefined) return closeModal();
      if (d.invoice) return printInvoice(d.invoice);
      if (d.delorder) return deleteOrder(d.delorder);
      if (d.edit) return productForm(st.products.find(p => p.id === Number(d.edit)));
      if (d.toggle) return busy(el, () => toggleProduct(Number(d.toggle)));
      if (d.delprod) return deleteProduct(Number(d.delprod));
      if (d.cattoggle) { const c = st.categories.find(x => x.id === Number(d.cattoggle)); return updateCategory(c.id, { active: !c.active }, c.active ? 'Kategori disembunyikan.' : 'Kategori ditampilkan.'); }
      if (d.catdel) {
        if (Number(d.n) > 0) return toast('Kategori masih dipakai produk. Pindahkan produknya dulu atau sembunyikan kategori.', true);
        if (!(await S.confirmBox('Hapus kategori ini?', 'Hapus'))) return;
        const { error } = await S.sb().from('categories').delete().eq('id', Number(d.catdel));
        if (error) return toast(errMsg(error), true);
        toast('Kategori dihapus.'); return loadCategories();
      }
      if (d.vedit) return voucherForm(st.vouchers.find(v => v.code === d.vedit));
      if (d.vdel) {
        if (!(await S.confirmBox(`Hapus voucher ${d.vdel}? Pesanan yang sudah memakainya tetap aman.`, 'Hapus'))) return;
        const { error } = await S.sb().from('vouchers').delete().eq('code', d.vdel);
        if (error) return toast(errMsg(error), true);
        toast('Voucher dihapus.'); return loadVouchers();
      }
      if (d.rpub) {
        const r = st.reviews.find(x => x.id === d.rpub);
        return busy(el, async () => { const { error } = await S.sb().from('product_reviews').update({ is_published: !r.is_published }).eq('id', r.id); if (error) return toast(errMsg(error), true); toast(r.is_published ? 'Ulasan disembunyikan.' : 'Ulasan ditayangkan.'); await loadReviews(); });
      }
      if (d.rreply) {
        const v = document.getElementById('rep_' + d.rreply).value.trim();
        return busy(el, async () => { const { error } = await S.sb().from('product_reviews').update({ admin_reply: v }).eq('id', d.rreply); if (error) return toast(errMsg(error), true); toast('Balasan disimpan.'); });
      }
      if (d.rdel) {
        if (!(await S.confirmBox('Hapus ulasan ini permanen?', 'Hapus'))) return;
        const { error } = await S.sb().from('product_reviews').delete().eq('id', d.rdel);
        if (error) return toast(errMsg(error), true);
        toast('Ulasan dihapus.'); return loadReviews();
      }
      if (d.snap) {
        const { data, error } = await S.sb().from('report_snapshots').select('data').eq('id', Number(d.snap)).single();
        if (error) return toast(errMsg(error), true);
        await runReport(null, null, data.data, 'Arsip ' + d.label);
        $('#repOut').scrollIntoView({ behavior: 'smooth' });
        return;
      }
      if (d.rmadmin) {
        if (!(await S.confirmBox(`Cabut akses admin ${d.email}?`, 'Cabut akses'))) return;
        const { error } = await S.sb().rpc('admin_remove_admin', { p_user: d.rmadmin });
        if (error) return toast(errMsg(error), true);
        toast('Akses admin dicabut.'); return loadSystem();
      }
      if (d.reload) return busy(el, () => loaders[d.reload]());
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
  }

  function applyBrand() {
    const b = st.settings.brand;
    $('#sideBrand').innerHTML = `${S.brandMark(b)}<span><b>${esc(b.name)}</b><small>ADMIN</small></span>`;
    $('#loginBrand').textContent = b.name;
    setNewCount(st.newCount);
  }

  /* =================== mulai =================== */
  let bound = false;
  async function start() {
    const { data } = await S.sb().auth.getSession();
    if (!data.session) return showLogin();
    const adm = await S.sb().rpc('is_admin');
    if (adm.error || adm.data !== true) {
      await S.sb().auth.signOut();
      return showLogin('Akun ini bukan admin. Daftarkan UUID akun di tabel admin_users (lihat ADMIN_SETUP.sql).');
    }
    st.user = data.session.user;
    try { st.settings = await S.loadSettings(); } catch (e) { console.error(e); }
    applyBrand();
    $('#whoami').textContent = st.user.email;
    $('#bootLoading').classList.add('hidden'); $('#loginView').classList.add('hidden'); $('#appView').classList.remove('hidden');
    if (!bound) { bind(); bound = true; }
    const h = location.hash.replace('#', '');
    goto(loaders[h] ? h : 'overview');
    runMaintenance(true).then(() => { if (current === 'overview') loadOverview().catch(console.error); });
    clearInterval(st.poll); st.poll = setInterval(() => poll().catch(() => {}), 60000);
  }
  function showLogin(msg) {
    $('#bootLoading').classList.add('hidden'); $('#appView').classList.add('hidden'); $('#loginView').classList.remove('hidden');
    $('#loginMsg').innerHTML = msg ? `<div class="notice err" style="margin-bottom:16px">${esc(msg)}</div>` : '';
  }
  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.submitter, async () => {
      const { error } = await S.sb().auth.signInWithPassword({ email: $('#aEmail').value.trim(), password: $('#aPass').value });
      if (error) return showLogin(errMsg(error));
      await start();
    });
  });
  if (!S.configured) showLogin('Isi config.js dengan Project URL dan publishable key Supabase terlebih dahulu.');
  else start().catch(e => { console.error(e); showLogin(errMsg(e)); });
})();
