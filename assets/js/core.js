/* SETIA STORE — fungsi bersama untuk toko, akun customer, dan admin */
(function () {
  'use strict';

  const DEFAULTS = {
    brand: { name: 'SETIA STORE', tagline: 'GIFT & SOUVENIR', logo_text: 'SS', logo_url: '', since: 'Est. 2019' },
    seo: { title: 'SETIA STORE — Gift & Souvenir', description: 'Souvenir, cetak foto, produk custom, dan layanan kreatif.' },
    announcement: { enabled: false, text: '' },
    menu: [
      { label: 'Katalog', href: '#katalog' }, { label: 'Tentang', href: '#tentang' },
      { label: 'Ulasan', href: '#ulasan' }, { label: 'FAQ', href: '#faq' }, { label: 'Kontak', href: '#kontak' }
    ],
    hero: {
      eyebrow: 'Make it personal', title: 'Hadiah kecil,', title_emphasis: 'cerita besar.',
      subtitle: 'Souvenir, cetak foto, produk custom, dan layanan kreatif untuk momen yang berarti.',
      cta_text: 'Jelajahi katalog', image_url: '', stats: []
    },
    about: { enabled: true, eyebrow: 'Tentang kami', title: '', text: '', image_url: '', points: [] },
    catalog: { eyebrow: 'Koleksi', title: 'Temukan favoritmu.', subtitle: '' },
    reviews: { enabled: true, auto_publish: false, eyebrow: 'Ulasan', title: 'Kata pelanggan kami.' },
    faq: { enabled: true, title: 'Pertanyaan yang sering diajukan.', items: [] },
    contact: { whatsapp: '', phone_display: '', email: '', address: '', maps_url: '', instagram: '', tiktok: '', hours: '' },
    footer: { text: '', copyright: '' },
    checkout: { store_open: true, closed_message: 'Toko sedang tidak menerima pesanan.', min_order: 0, notice: '', success_message: '' },
    shipping: [{ id: 'pickup', label: 'Ambil di toko', fee: 0, needs_address: false, active: true, note: '' }],
    payments: [{ id: 'manual_transfer', label: 'Transfer bank', active: true, instructions: '', image_url: '' }],
    automation: { auto_cancel_hours: 48, low_stock_threshold: 5 }
  };

  const ORDER_STATUSES = ['Baru', 'Dikonfirmasi', 'Diproses', 'Siap diambil', 'Dikirim', 'Selesai', 'Dibatalkan'];
  const PAYMENT_STATUSES = ['Menunggu', 'Menunggu konfirmasi', 'Dibayar', 'Gagal', 'Dikembalikan'];

  const cfg = window.SETIA_CONFIG || {};
  const configured = typeof cfg.SUPABASE_URL === 'string' && /^https?:\/\//.test(cfg.SUPABASE_URL) &&
    typeof cfg.SUPABASE_ANON_KEY === 'string' && cfg.SUPABASE_ANON_KEY.length > 20;
  let client = null;
  function sb() {
    if (!configured) throw new Error('Website belum terhubung ke database. Isi config.js terlebih dahulu.');
    if (!client) {
      if (!window.supabase || !window.supabase.createClient) throw new Error('Pustaka Supabase gagal dimuat.');
      client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
    return client;
  }

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rupiah = n => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const num = n => (Number(n) || 0).toLocaleString('id-ID');
  const TZ = 'Asia/Jakarta';
  const fmtDate = (d, withTime = true) => {
    if (!d) return '—';
    const dt = new Date(d);
    if (isNaN(dt)) return '—';
    return dt.toLocaleString('id-ID', Object.assign({ timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' },
      withTime ? { hour: '2-digit', minute: '2-digit' } : {}));
  };
  /** Tanggal (YYYY-MM-DD) zona WIB, digeser n hari. */
  function wibDate(offsetDays = 0, base) {
    const d = base ? new Date(base) : new Date();
    d.setUTCDate(d.getUTCDate() + offsetDays);
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  }
  function addDays(ymd, n) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + n));
    return dt.toISOString().slice(0, 10);
  }
  const fmtYmd = ymd => {
    if (!ymd) return '—';
    const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
  };

  function normPhone(p) {
    let d = String(p || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('0')) d = '62' + d.slice(1);
    else if (d.startsWith('8')) d = '62' + d;
    return d;
  }
  function waLink(phone, text) {
    const n = normPhone(phone);
    if (!n) return '';
    return 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '');
  }
  /** Hanya izinkan URL http(s) / relatif yang aman untuk href/src. */
  function safeUrl(u) {
    const s = String(u || '').trim();
    if (!s) return '';
    if (/^(https?:)?\/\//i.test(s) || /^(#|\/|\.\/|mailto:|tel:)/i.test(s) || /^[\w\-./]+(\.html)?(#[\w-]*)?$/i.test(s)) {
      if (/^\s*javascript:/i.test(s)) return '';
      return s;
    }
    return '';
  }

  function toast(msg, isErr) {
    let box = $('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast' + (isErr ? ' err' : '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), isErr ? 6000 : 3500);
  }
  /** Ubah error Supabase/PostgREST menjadi pesan yang ramah. */
  function errMsg(e) {
    if (!e) return 'Terjadi kesalahan.';
    const m = e.message || e.error_description || String(e);
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Koneksi internet bermasalah. Periksa jaringan lalu coba lagi.';
    if (/Invalid login credentials/i.test(m)) return 'Email atau password salah.';
    if (/Email not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Buka tautan konfirmasi di email kamu.';
    if (/User already registered/i.test(m)) return 'Email sudah terdaftar. Silakan masuk.';
    if (/Password should be at least/i.test(m)) return 'Password minimal 6 karakter.';
    if (/rate limit|too many/i.test(m)) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
    if (/JWT expired/i.test(m)) return 'Sesi berakhir. Silakan masuk kembali.';
    if (/row-level security|permission denied/i.test(m)) return 'Akses ditolak. Pastikan kamu masuk dengan akun yang benar.';
    if (/duplicate key/i.test(m)) return 'Data dengan nilai yang sama sudah ada.';
    return m;
  }

  /** Dialog konfirmasi tanpa window.confirm (bisa diblokir di beberapa browser). */
  function confirmBox(message, okText = 'Ya, lanjutkan') {
    return new Promise(resolve => {
      const wrap = document.createElement('div');
      wrap.innerHTML = `<div class="overlay show"></div><div class="modal show" role="dialog" aria-modal="true"><div class="modal-box" style="width:min(420px,100%)"><div class="modal-body"><p style="margin:0 0 20px;line-height:1.6">${esc(message)}</p><div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn ghost" data-v="0">Batal</button><button class="btn solid" data-v="1">${esc(okText)}</button></div></div></div></div>`;
      document.body.appendChild(wrap);
      const done = v => { wrap.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') done(false); };
      document.addEventListener('keydown', onKey);
      wrap.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) done(b.dataset.v === '1'); else if (e.target.classList.contains('modal')) done(false); });
      wrap.querySelector('[data-v="1"]').focus();
    });
  }

  /** Kunci tombol saat proses berjalan agar tidak terkirim dua kali. */
  async function busy(btn, fn) {
    if (!btn) return fn();
    if (btn.dataset.busy) return;
    btn.dataset.busy = '1';
    const old = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>';
    try { return await fn(); }
    finally { btn.disabled = false; btn.innerHTML = old; delete btn.dataset.busy; }
  }

  async function loadSettings() {
    const out = JSON.parse(JSON.stringify(DEFAULTS));
    const { data, error } = await sb().from('site_settings').select('key,value');
    if (error) throw error;
    for (const row of data || []) {
      const def = DEFAULTS[row.key];
      if (def && !Array.isArray(def) && typeof def === 'object' && row.value && typeof row.value === 'object' && !Array.isArray(row.value)) {
        out[row.key] = Object.assign({}, def, row.value);
      } else {
        out[row.key] = row.value;
      }
    }
    return out;
  }

  function brandMark(brand) {
    const logo = safeUrl(brand.logo_url);
    return logo ? `<img src="${esc(logo)}" alt="" class="brand-logo">` : `<span class="brand-mark">${esc(brand.logo_text || 'SS')}</span>`;
  }

  function validImage(file, maxMb = 5, allowPdf = false) {
    const ok = ['image/jpeg', 'image/png', 'image/webp'].concat(allowPdf ? ['application/pdf'] : []);
    if (!ok.includes(file.type)) return 'Format berkas harus JPG, PNG, atau WEBP' + (allowPdf ? ' atau PDF' : '') + '.';
    if (file.size > maxMb * 1024 * 1024) return `Ukuran berkas maksimal ${maxMb} MB.`;
    return '';
  }
  function safeFileName(name) {
    const ext = (String(name).match(/\.[a-z0-9]{2,5}$/i) || [''])[0].toLowerCase();
    return Date.now() + '-' + Math.random().toString(36).slice(2, 8) + ext;
  }

  function statusBadge(s) {
    const strong = ['Selesai', 'Dibayar'];
    const dash = ['Dibatalkan', 'Gagal', 'Dikembalikan'];
    return `<span class="badge ${strong.includes(s) ? 'on' : dash.includes(s) ? 'dash' : 'strong'}">${esc(s)}</span>`;
  }

  function downloadFile(name, content, type = 'text/csv;charset=utf-8') {
    const blob = new Blob([type.startsWith('text/csv') ? '﻿' + content : content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function toCsv(rows) {
    return rows.map(r => r.map(v => {
      let s = v == null ? '' : String(v);
      if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; // cegah formula injection di Excel
      return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\r\n');
  }

  function setMeta(settings) {
    if (settings.seo && settings.seo.title) document.title = settings.seo.title;
    const d = document.querySelector('meta[name=description]');
    if (d && settings.seo && settings.seo.description) d.setAttribute('content', settings.seo.description);
  }

  function openLayer(id) { const el = document.getElementById(id); if (el) { el.classList.add('show'); el.setAttribute('aria-hidden', 'false'); } }
  function closeLayer(id) { const el = document.getElementById(id); if (el) { el.classList.remove('show'); el.setAttribute('aria-hidden', 'true'); } }

  window.Setia = {
    DEFAULTS, ORDER_STATUSES, PAYMENT_STATUSES, configured, sb, $, $$, esc, rupiah, num, fmtDate, fmtYmd, wibDate, addDays,
    normPhone, waLink, safeUrl, toast, errMsg, confirmBox, busy, loadSettings, brandMark, validImage, safeFileName,
    statusBadge, downloadFile, toCsv, setMeta, openLayer, closeLayer
  };
})();
