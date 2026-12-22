/* =========================================================
   Ruang Kendali Muse — frontend pengganti untuk dashdimsum
   Memakai API yang sama dengan versi lama (/api/*), jadi bisa langsung
   menimpa index.html, styles.css, dan app.js di repo.

   Mode demo (tanpa server): buka dengan ?demo  → contoh: /index.html?demo
   ========================================================= */

const CFG = {
  // Sinkron otomatis tiap 60 detik selama tab terbuka.
  POLL_MS: 60_000,
  // Jeda sebelum persetujuan benar-benar dikirim, supaya salah ketuk bisa dibatalkan.
  UNDO_MS: 5000,
  CHANNELS: ['WhatsApp', 'Email', 'Instagram'],
  CAPTION_MAX: 2200,
  CHECKIN_NOTE: 'Muse membaca perubahan saat check-in berikutnya (tiap jam, menit :00 WIB). Jadi perubahan bisa perlu sampai 1 jam untuk berlaku.',
};

const DEMO = new URLSearchParams(location.search).has('demo');
if (DEMO) await import('./demo.js');

/* ---------------- Kamus tampilan ---------------- */

const STATUS = {
  running: { label: 'Jalan', cls: 'run', icon: 'play' },
  paused: { label: 'Dijeda', cls: 'pause', icon: 'pause' },
  stopped: { label: 'Berhenti', cls: 'stop', icon: 'stop' },
  unknown: { label: 'Belum diketahui', cls: '', icon: 'clock' },
};

const BRAND_DISPLAY = {
  'admin-dj': 'Admin DJ',
  'bikin-jingle': 'Bikin Jingle',
  indovoiceover: 'Indovoiceover',
  'print-pose': 'Print & Pose',
  instadeck: 'Instadeck',
  fluxy: 'Fluxy',
  'muse-chat': 'Muse Chat Umum',
  'muse-spark-1.3': 'Muse Spark (cepat)',
  'muse-image': 'Buat gambar (Muse Image)',
  'muse-video': 'Buat video (Muse Video)',
};
const PROTECTED_COMBOS = ['admin-dj', 'bikin-jingle', 'indovoiceover', 'print-pose', 'instadeck', 'fluxy'];
const STRATEGY_DISPLAY = {
  affinity: 'Satu akun tetap',
  round_robin: 'Bergantian',
  lru: 'Akun paling senggang',
  fusion: 'Semua akun sekaligus',
};
const KIND_DISPLAY = { chat: 'Obrolan & teks', image: 'Pembuatan gambar', video: 'Pembuatan video' };
const KEY_FRIENDLY_NAME = {
  'claude-orchestrator': 'Asisten otomatis (Claude)',
  'dashdimsum-dashboard': 'Dashboard ini',
  ceo: 'CEO', coo: 'COO', cto: 'CTO',
  legacy: 'Kunci utama server',
  admin: 'Admin pengelola',
};
const TASK_STATUS = {
  queued: { label: 'Menunggu giliran', cls: 'info' },
  running: { label: 'Dikerjakan', cls: 'pause' },
  succeeded: { label: 'Selesai', cls: 'run' },
  failed: { label: 'Gagal', cls: 'stop' },
  cancelled: { label: 'Dibatalkan', cls: '' },
};
const WEBHOOK_STATUS = { delivered: 'Masuk dashboard', pending: 'Sedang dikirim', failed: 'Belum terkirim' };

const APPROVE_TEXT = 'DISETUJUI oleh Owner lewat Dashboard. Silakan jalankan sesuai rekomendasi/draf yang diajukan pada permintaan ini, tetap patuhi aturan anti-duplikat dan status campaign.';
const HOLD_TEXT = 'TAHAN DULU sementara sampai ada instruksi lanjutan dari Owner lewat Dashboard.';

const TEMPLATES = [
  { label: 'Laporan hari ini', text: 'Laporkan status pengiriman hari ini (Email & WhatsApp), sisa stok leads di sheet utama dan sheet riset cadangan, serta kendala bila ada.' },
  { label: 'Jalankan kuota harian', text: 'Jalankan pengiriman campaign yang berstatus JALAN hari ini sesuai kuota harian dan aturan anti-duplikat. Bila jalur WA lambat, gunakan jalur cadangan outbox WA di server.' },
  { label: 'Ide caption minggu ini', text: 'Buatkan 3 ide caption penawaran minggu ini untuk calon klien baru, lengkap dengan ajakan bertindak.' },
];

/* ---------------- State ---------------- */

const S = {
  data: emptyData(),
  loaded: false,
  lastSync: 0,
  syncing: false,
  syncError: '',
  pendingRender: false,
};

const UI = {
  view: 'beranda',
  sub: '',
  repFilter: 'all',
  repMuse: '',
  repQ: '',
  mediaQ: '',
  compose: { mode: 'chat', target: '', text: '', idem: '', reply: null, sending: false },
  answers: {},
  answerOpen: {},
  showAnswered: false,
  browserCards: null,
  gwReqRows: null,
  gwFilter: { key: '', combo: '', status: '' },
  expanded: {},
};

const DRAFTS = {};

function emptyData() {
  return {
    agents: [], media: [], results: [], reports: [], activity: [], kanbanMd: '',
    control: { questions: [], answeredQuestions: [], chatReplies: [], inboxTasks: [], inProgressTasks: [], waOutbox: { queued: 0, sent: 0, failed: 0 } },
    drive: null, vm: null, gateway: null,
  };
}

function normalize(raw) {
  const d = { ...emptyData(), ...(raw || {}) };
  d.agents = Array.isArray(d.agents) ? d.agents : [];
  d.media = Array.isArray(d.media) ? d.media : [];
  d.reports = Array.isArray(d.reports) ? d.reports : [];
  d.results = Array.isArray(d.results) ? d.results : [];
  d.activity = Array.isArray(d.activity) ? d.activity : [];
  d.control = { ...emptyData().control, ...(d.control || {}) };
  d.control.waOutbox = { queued: 0, sent: 0, failed: 0, ...(d.control.waOutbox || {}) };
  return d;
}

/* ---------------- Alat bantu DOM ---------------- */

const $ = (id) => document.getElementById(id);

const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected', 'readOnly', 'required', 'multiple', 'files']);

function h(tag, props, ...kids) {
  const n = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'style') n.setAttribute('style', v);
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
      else if (PROPS.has(k)) n[k] = v;
      else n.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const c of kids.flat(Infinity)) {
    if (c === null || c === undefined || c === false || c === '') continue;
    n.append(c instanceof Node ? c : String(c));
  }
  return n;
}

function icon(name, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', `ic ${cls}`.trim());
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', `#i-${name}`);
  s.append(u);
  return s;
}

function btn(label, { cls = '', ic, onClick, type = 'button', title, disabled, ariaLabel } = {}) {
  return h('button', { class: `btn ${cls}`.trim(), type, title, disabled, 'aria-label': ariaLabel, onclick: onClick }, ic ? icon(ic, 'ic-sm') : null, label);
}

function statusPill(st, labelOverride) {
  const s = STATUS[st] || STATUS.unknown;
  return h('span', { class: `status ${s.cls}` }, labelOverride || s.label);
}

function pill(text, cls = '') {
  return h('span', { class: `status plain ${cls}` }, text);
}

function emptyState(ic, title, text, action) {
  return h('div', { class: 'empty' }, icon(ic), h('h3', { text: title }), text ? h('p', { text }) : null, action || null);
}

/* ---------------- Format ---------------- */

function fmtDT(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function rel(iso) {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return 'baru saja';
  if (s < 3600) return `${Math.round(s / 60)} mnt lalu`;
  if (s < 86400) return `${Math.round(s / 3600)} jam lalu`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)} hari lalu`;
  return fmtDT(iso);
}

function fmtSize(n) {
  const b = Number(n || 0);
  if (!b) return '';
  if (b >= 1073741824) return (b / 1073741824).toFixed(1).replace('.', ',') + ' GB';
  if (b >= 1048576) return (b / 1048576).toFixed(1).replace('.', ',') + ' MB';
  return Math.max(1, Math.round(b / 1024)) + ' KB';
}

function initials(name) {
  const words = String(name || 'M').split(/[\s&]+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words.map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

function prettyFileName(name) {
  return String(name || '')
    .replace(/\.(md|txt|json)$/i, '')
    .replace(/^(SELESAI|RENCANA)_/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function greeting() {
  const hr = new Date().getHours();
  if (hr < 11) return 'Selamat pagi';
  if (hr < 15) return 'Selamat siang';
  if (hr < 18) return 'Selamat sore';
  return 'Selamat malam';
}

const isMobile = () => matchMedia('(max-width: 899px)').matches;

/* ---------------- Data turunan ---------------- */

const agents = () => S.data.agents;
const nAgents = () => agents().length || 6;

function statusOf(c) {
  const st = c?.status;
  return STATUS[st] ? st : 'unknown';
}

function agentById(id) {
  if (id === 'all') {
    return { id: 'all', code: `ALL-${nAgents()}`, nama: 'Semua Muse sekaligus', peran: `Terapkan ke ${nAgents()} Muse` };
  }
  return agents().find((a) => a.id === id) || null;
}

function savedCampaign(id) {
  if (id === 'all') {
    const list = agents().map((a) => a.campaign || {});
    const sts = list.map(statusOf);
    const same = (key) => list.length > 0 && list.every((c) => (c[key] || null) === (list[0][key] || null));
    return {
      status: sts.length && sts.every((s) => s === sts[0]) ? sts[0] : 'mixed',
      caption: same('caption') ? list[0].caption || '' : '',
      captionMixed: !same('caption'),
      mediaId: same('mediaId') ? list[0].mediaId || null : null,
      mediaMixed: !same('mediaId'),
      channels: [...CFG.CHANNELS],
      updatedAt: list.map((c) => c.updatedAt).filter(Boolean).sort().pop() || null,
    };
  }
  const a = agentById(id);
  return { status: 'unknown', caption: '', mediaId: null, channels: [...CFG.CHANNELS], updatedAt: null, ...(a?.campaign || {}) };
}

function mediaById(id) {
  if (!id) return null;
  return S.data.media.find((m) => m.id === id) || agents().map((a) => a.campaign?.media).find((m) => m?.id === id) || null;
}

function detectAgent(name, preview = '') {
  const s = `${name} ${String(preview).slice(0, 250)}`.toLowerCase();
  return agents().find((a) =>
    s.startsWith((a.prefix || a.id) + '-') ||
    s.includes(a.id) ||
    (a.fileKey && s.includes(a.fileKey.toLowerCase())) ||
    (a.nama && s.includes(a.nama.toLowerCase()))
  ) || null;
}

function reportCategory(name) {
  return /^RENCANA_/i.test(name) || /akan datang|upcoming|jadwal|rencana/i.test(name) ? 'upcoming' : 'done';
}

function reportCounts(a) {
  const key = (a.fileKey || a.id || '').toUpperCase();
  const mine = S.data.reports.filter((r) => String(r.name || '').toUpperCase().includes(key));
  const done = mine.filter((r) => reportCategory(r.name) === 'done').length;
  return { done, planned: mine.length - done };
}

function friendlyBrand(code) { return code ? BRAND_DISPLAY[code] || code : '—'; }
function friendlyKey(name) { return name ? KEY_FRIENDLY_NAME[name] || name : '—'; }

function driveFolderUrl() {
  const d = S.data.drive || {};
  if (d.folderUrl && /^https:\/\/drive\.google\.com\//.test(d.folderUrl)) return d.folderUrl;
  return d.folderId ? `https://drive.google.com/drive/folders/${encodeURIComponent(d.folderId)}` : null;
}

function gw() { return S.data.gateway || { reachable: false }; }

function chatBrands() {
  const combos = gw().combos || [];
  const list = combos.filter((c) => (c.kind || 'chat') === 'chat').map((c) => ({ val: c.name, label: friendlyBrand(c.name) }));
  return list.length ? list : PROTECTED_COMBOS.map((v) => ({ val: v, label: friendlyBrand(v) }));
}

/* ---------------- API ---------------- */

async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  const init = { credentials: 'same-origin', ...opts, headers };
  if (opts.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(opts.json);
    delete init.json;
  }
  let res;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error('Tidak bisa terhubung ke server. Periksa koneksi internet Anda.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.includes('/api/auth/')) {
    showLogin('Sesi Anda berakhir. Silakan masuk lagi.');
    throw new Error('Sesi berakhir.');
  }
  if (!res.ok) throw new Error(data.error || `Permintaan gagal (kode ${res.status}).`);
  return data;
}

const gwAction = (action, payload = {}) => api('/api/gateway/action', { method: 'POST', json: { action, ...payload } });

/* ---------------- Toast & dialog ---------------- */

let toastTimer;
function toast(msg, { kind = '', action, ms = 3800 } = {}) {
  const t = $('toast');
  clearTimeout(toastTimer);
  t.className = `toast ${kind}`.trim();
  t.replaceChildren(h('span', { text: msg }));
  if (action) {
    t.append(h('button', { type: 'button', text: action.label, onclick: () => { t.hidden = true; action.fn(); } }));
  }
  t.hidden = false;
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? Math.max(ms, CFG.UNDO_MS) : ms);
}
const toastErr = (err) => toast(err?.message || String(err), { kind: 'err', ms: 6000 });

/** Tindakan yang bisa dibatalkan beberapa detik sebelum dikirim. */
function deferred(msg, fn) {
  let cancelled = false;
  const timer = setTimeout(async () => {
    if (cancelled) return;
    try { await fn(); } catch (err) { toastErr(err); }
  }, CFG.UNDO_MS);
  toast(msg, { action: { label: 'Batalkan', fn: () => { cancelled = true; clearTimeout(timer); toast('Dibatalkan. Tidak ada yang dikirim.'); } }, ms: CFG.UNDO_MS });
}

const dlg = $('dialog');
let dlgResolve = null;

function openDialog({ title, body, actions = [], wide = false }) {
  $('dialog-title').textContent = title;
  $('dialog-msg').textContent = '';
  $('dialog-msg').className = 'form-msg';
  const bodyEl = $('dialog-body');
  bodyEl.replaceChildren();
  if (typeof body === 'function') body(bodyEl); else if (body) bodyEl.append(body);
  const foot = $('dialog-foot');
  foot.replaceChildren(...actions.map((a) => {
    const b = btn(a.label, { cls: a.cls || '', ic: a.ic });
    b.addEventListener('click', async () => {
      if (!a.onClick) { closeDialog(a.value ?? false); return; }
      b.disabled = true;
      const msg = $('dialog-msg');
      try {
        const res = await a.onClick(bodyEl);
        if (res !== false) closeDialog(res ?? true);
      } catch (err) {
        msg.textContent = err.message;
        msg.className = 'form-msg err';
      } finally {
        b.disabled = false;
      }
    });
    return b;
  }));
  dlg.classList.toggle('wide', wide);
  if (!dlg.open) dlg.showModal();
  const first = bodyEl.querySelector('input:not([type=hidden]):not([readonly]), textarea, select');
  if (first && !isMobile()) setTimeout(() => first.focus(), 30);
  return new Promise((resolve) => { dlgResolve = resolve; });
}

function closeDialog(value = false) {
  if (dlg.open) dlg.close();
  const r = dlgResolve;
  dlgResolve = null;
  if (r) r(value);
}
dlg.addEventListener('close', () => { if (dlgResolve) { const r = dlgResolve; dlgResolve = null; r(false); } });
dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDialog(false); });
document.querySelector('[data-dialog-close]').addEventListener('click', () => closeDialog(false));
$('dialog-form').addEventListener('submit', (e) => e.preventDefault());

function confirmDialog({ title, text, confirmLabel = 'Ya, lanjutkan', danger = false }) {
  return openDialog({
    title,
    body: h('p', { text }),
    actions: [
      { label: 'Batal', cls: 'btn-ghost', value: false },
      { label: confirmLabel, cls: danger ? 'btn-danger' : 'btn-primary', onClick: async () => true },
    ],
  });
}

/* ---------------- Tema ---------------- */

function applyTheme(pref) {
  localStorage.setItem('rkm_theme', pref);
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if ((localStorage.getItem('rkm_theme') || 'system') === 'system') applyTheme('system');
});

/* ---------------- Masuk & keluar ---------------- */

let pollTimer = null;

function showLogin(message = '') {
  $('view-app').hidden = true;
  $('view-login').hidden = false;
  stopPolling();
  const m = $('login-msg');
  m.textContent = message;
  m.className = message ? 'form-msg err' : 'form-msg';
  setTimeout(() => $('login-password').focus(), 50);
}

function showApp() {
  $('view-login').hidden = true;
  $('view-app').hidden = false;
  startPolling();
}

$('btn-pw-eye').addEventListener('click', (e) => {
  const inp = $('login-password');
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  e.currentTarget.setAttribute('aria-pressed', String(show));
  e.currentTarget.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
  e.currentTarget.querySelector('use').setAttribute('href', show ? '#i-eye-off' : '#i-eye');
});

$('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('btn-login');
  const m = $('login-msg');
  const pw = $('login-password').value;
  if (!pw) { m.textContent = 'Password belum diisi.'; m.className = 'form-msg err'; return; }
  b.disabled = true;
  b.replaceChildren(h('span', { class: 'spinner' }), 'Memeriksa…');
  m.textContent = '';
  try {
    await api('/api/auth/login', { method: 'POST', json: { password: pw } });
    $('login-password').value = '';
    showApp();
    route();
    await refresh({ silent: true });
  } catch (err) {
    m.textContent = err.message.includes('kode 401') ? 'Password salah. Coba lagi.' : err.message;
    m.className = 'form-msg err';
  } finally {
    b.disabled = false;
    b.textContent = 'Masuk';
  }
});

async function logout() {
  if (Object.values(DRAFTS).some((d) => d.dirty)) {
    const ok = await confirmDialog({ title: 'Keluar sekarang?', text: 'Ada perubahan campaign yang belum disimpan. Perubahan itu akan hilang.', confirmLabel: 'Keluar', danger: true });
    if (!ok) return;
  }
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  Object.keys(DRAFTS).forEach(resetDraft);
  S.data = emptyData();
  S.loaded = false;
  showLogin();
}

/* ---------------- Sinkronisasi ---------------- */

async function refresh({ silent = false } = {}) {
  if (S.syncing) return;
  S.syncing = true;
  renderSync();
  try {
    const data = await api('/api/state');
    S.data = normalize(data);
    S.loaded = true;
    S.lastSync = Date.now();
    S.syncError = '';
    syncCleanDrafts();
    if (!silent) toast('Data terbaru sudah dimuat.');
  } catch (err) {
    S.syncError = err.message;
    if (!silent) toastErr(err);
  } finally {
    S.syncing = false;
    renderSafe();
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && !dlg.open) refresh({ silent: true });
  }, CFG.POLL_MS);
}
function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !$('view-app').hidden && Date.now() - S.lastSync > 30_000) refresh({ silent: true });
});
setInterval(() => { if (!$('view-app').hidden) renderSync(); }, 30_000);

/* ---------------- Draf campaign ---------------- */

function getDraft(id) {
  if (!DRAFTS[id]) {
    const s = savedCampaign(id);
    DRAFTS[id] = {
      caption: s.caption || '',
      mediaId: s.mediaId || null,
      channels: Array.isArray(s.channels) && s.channels.length ? [...s.channels] : [...CFG.CHANNELS],
      file: null, previewUrl: null, dims: null, dirty: false,
    };
  }
  return DRAFTS[id];
}
function resetDraft(id) {
  if (DRAFTS[id]?.previewUrl) URL.revokeObjectURL(DRAFTS[id].previewUrl);
  delete DRAFTS[id];
}
function syncCleanDrafts() { Object.keys(DRAFTS).forEach((id) => { if (!DRAFTS[id].dirty) resetDraft(id); }); }
function markDirty(id) {
  const d = getDraft(id);
  const s = savedCampaign(id);
  d.dirty = d.caption !== (s.caption || '') || (d.mediaId || null) !== (s.mediaId || null) || !!d.file ||
    [...d.channels].sort().join() !== [...(s.channels || CFG.CHANNELS)].sort().join();
  updateSavebar(id);
}

window.addEventListener('beforeunload', (e) => {
  if (Object.values(DRAFTS).some((d) => d.dirty)) { e.preventDefault(); e.returnValue = ''; }
});

/* ---------------- Tindakan campaign ---------------- */

async function setStatus(id, next, { undo = true } = {}) {
  const a = agentById(id);
  const name = id === 'all' ? `ke-${nAgents()} Muse` : a?.nama || id;
  const prev = id === 'all' ? null : statusOf(a?.campaign);
  if (id === 'all') {
    const ok = await confirmDialog({
      title: `${STATUS[next].label === 'Jalan' ? 'Jalankan' : STATUS[next].label === 'Dijeda' ? 'Jeda' : 'Hentikan'} campaign ${name}?`,
      text: `Status campaign semua Muse akan menjadi "${STATUS[next].label}". ${CFG.CHECKIN_NOTE}`,
      confirmLabel: next === 'running' ? 'Ya, jalankan semua' : next === 'paused' ? 'Ya, jeda semua' : 'Ya, hentikan semua',
      danger: next !== 'running',
    });
    if (!ok) return false;
  } else if (next === 'stopped') {
    const ok = await confirmDialog({ title: `Hentikan campaign ${name}?`, text: 'Muse berhenti mengirim pesan keluar sampai Anda menjalankannya lagi. Pakai "Jeda" bila hanya ingin menahan sementara.', confirmLabel: 'Ya, hentikan', danger: true });
    if (!ok) return false;
  }
  try {
    await api(`/api/campaigns/${encodeURIComponent(id)}`, { method: 'PATCH', json: { status: next } });
    await refresh({ silent: true });
    const verb = next === 'running' ? 'dijalankan' : next === 'paused' ? 'dijeda' : 'dihentikan';
    if (undo && prev && prev !== 'unknown' && prev !== next) {
      toast(`Campaign ${name} ${verb}.`, { action: { label: 'Urungkan', fn: () => setStatus(id, prev, { undo: false }) } });
    } else {
      toast(`Campaign ${name} ${verb}.`);
    }
    return true;
  } catch (err) {
    toastErr(err);
    return false;
  }
}

async function saveCampaign(id) {
  const d = getDraft(id);
  if (d.caption.length > CFG.CAPTION_MAX) { toast(`Caption terlalu panjang (maksimal ${CFG.CAPTION_MAX.toLocaleString('id-ID')} karakter).`, { kind: 'err' }); return; }
  if (id === 'all') {
    const ok = await confirmDialog({ title: `Simpan ke ${nAgents()} Muse?`, text: 'Caption, gambar/video, dan channel ini akan menimpa campaign semua Muse.', confirmLabel: 'Ya, simpan ke semua' });
    if (!ok) return;
  }
  const bar = document.querySelector('.savebar');
  bar?.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  const label = bar?.querySelector('.label');
  try {
    let mediaId = d.mediaId;
    if (d.file) {
      if (label) label.textContent = 'Mengunggah file…';
      const prog = document.querySelector('[data-upload-progress]');
      if (prog) prog.hidden = false;
      const med = await uploadSingleFile(d.file, { agentId: id, width: d.dims?.width, height: d.dims?.height }, (p) => {
        const fill = document.querySelector('[data-upload-progress] span');
        if (fill) fill.style.width = `${Math.round(p * 100)}%`;
      });
      mediaId = med.id;
    }
    if (label) label.textContent = 'Menyimpan…';
    await api(`/api/campaigns/${encodeURIComponent(id)}`, { method: 'PATCH', json: { caption: d.caption, mediaId, channels: d.channels } });
    resetDraft(id);
    await refresh({ silent: true });
    toast(id === 'all' ? `Campaign ${nAgents()} Muse tersimpan.` : `Campaign ${agentById(id)?.nama || id} tersimpan.`);
  } catch (err) {
    toastErr(err);
    bar?.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    if (label) label.textContent = 'Ada perubahan yang belum disimpan';
  }
}

async function attachMedia(target, mediaId) {
  await api(`/api/campaigns/${encodeURIComponent(target)}`, { method: 'PATCH', json: { mediaId } });
  resetDraft(target);
  await refresh({ silent: true });
}

/* ---------------- Unggah media (3 jalur, sama seperti versi lama) ---------------- */

function probeDims(file) {
  return new Promise((resolve) => {
    const done = (v) => { clearTimeout(timer); resolve(v); };
    const timer = setTimeout(() => done({ width: null, height: null }), 1500);
    const url = URL.createObjectURL(file);
    const fin = (w, hgt) => { URL.revokeObjectURL(url); done({ width: w || null, height: hgt || null }); };
    if ((file.type || '').startsWith('image/')) {
      const img = new Image();
      img.onload = () => fin(img.naturalWidth, img.naturalHeight);
      img.onerror = () => fin();
      img.src = url;
    } else if ((file.type || '').startsWith('video/')) {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => fin(v.videoWidth, v.videoHeight);
      v.onerror = () => fin();
      v.src = url;
    } else fin();
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result || ''); resolve(s.includes(',') ? s.split(',')[1] : s); };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function uploadSingleFile(file, meta = {}, onProgress) {
  const mime = file.type || 'application/octet-stream';
  const init = await api('/api/media/init', { method: 'POST', json: { fileName: file.name, mimeType: mime, size: file.size } });
  let driveFileId = null, driveViewUrl = null, driveDownloadUrl = null, driveError = null, alreadyStagedOnVm = false;

  // Jalur 1: browser → Google Drive langsung (resumable)
  if (init.strategy === 'gdrive_resumable' && init.uploadUrl) {
    try {
      const up = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', init.uploadUrl, true);
        xhr.setRequestHeader('Content-Type', mime);
        xhr.upload.onprogress = (ev) => { if (ev.lengthComputable && onProgress) onProgress(ev.loaded / ev.total); };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve(JSON.parse(xhr.responseText || '{}')) : reject(new Error(`Google Drive menolak (kode ${xhr.status})`)));
        xhr.onerror = () => reject(new Error('Koneksi langsung ke Google Drive gagal'));
        xhr.send(file);
      });
      driveFileId = up.id;
      driveViewUrl = up.webViewLink || `https://drive.google.com/file/d/${up.id}/view`;
      driveDownloadUrl = `https://drive.google.com/uc?export=download&id=${up.id}`;
    } catch (err) { driveError = err.message; }
  }

  // Jalur 2: browser → Google Apps Script
  if (init.strategy === 'apps_script_direct' && init.appsScriptUrl) {
    try {
      onProgress?.(0.2);
      const b64 = await fileToBase64(file);
      onProgress?.(0.5);
      const res = await fetch(init.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'upload', secret: init.bridgeSecret, folderId: init.folderId, fileName: file.name, mimeType: mime, base64Data: b64 }),
      });
      const out = await res.json();
      if (!out?.ok) throw new Error(out?.error || 'Apps Script menolak unggahan');
      driveFileId = out.id; driveViewUrl = out.webViewLink; driveDownloadUrl = out.downloadLink;
      onProgress?.(0.92);
    } catch (err) { driveError = err.message; }
  }

  // Jalur 3 (cadangan): potongan 3 MB ke server vps-dimsum
  if (!driveFileId) {
    const CHUNK = 3 * 1024 * 1024;
    const total = Math.max(1, Math.ceil(file.size / CHUNK));
    for (let i = 0; i < total; i++) {
      const ab = await file.slice(i * CHUNK, Math.min(file.size, (i + 1) * CHUNK)).arrayBuffer();
      const q = new URLSearchParams({ storedName: init.storedName, chunk: String(i) });
      const r = await fetch(`/api/media/stage?${q}`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream' }, body: ab });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || `Gagal mengunggah bagian ${i + 1} dari ${total}`);
      }
      onProgress?.(((i + 1) / total) * 0.9);
    }
    alreadyStagedOnVm = true;
  }

  const fin = await api('/api/media/finalize', {
    method: 'POST',
    json: {
      mediaId: init.mediaId, storedName: init.storedName, localPath: init.localPath,
      fileName: file.name, mimeType: mime, size: file.size,
      width: meta.width || null, height: meta.height || null,
      driveFileId, driveViewUrl, driveDownloadUrl, driveError, alreadyStagedOnVm,
      agentId: meta.agentId || 'all',
    },
  });
  onProgress?.(1);
  return fin.media;
}

function mediaPreview(m, { pendingUrl, pendingType } = {}) {
  const type = pendingType || m?.mimeType || '';
  const src = pendingUrl || null;
  if (type.startsWith('image/')) {
    const img = h('img', { alt: m?.fileName || 'Pratinjau gambar', loading: 'lazy' });
    img.src = src || m.previewUrl || `/api/media/raw?id=${encodeURIComponent(m.id)}`;
    if (!src && m?.previewUrl) img.onerror = () => { img.onerror = null; img.src = `/api/media/raw?id=${encodeURIComponent(m.id)}`; };
    return img;
  }
  if (type.startsWith('video/')) {
    const v = h('video', { preload: 'metadata', muted: true, playsinline: true });
    v.src = src || `/api/media/raw?id=${encodeURIComponent(m.id)}`;
    v.controls = true;
    return v;
  }
  return icon(m || src ? 'file' : 'library');
}

/* ---------------- Navigasi ---------------- */

const NAV = [
  { id: 'beranda', label: 'Beranda', short: 'Beranda', ic: 'home' },
  { id: 'campaign', label: 'Campaign', short: 'Campaign', ic: 'campaign' },
  { id: 'masuk', label: 'Kotak Masuk', short: 'Masuk', ic: 'inbox' },
  { id: 'pustaka', label: 'Media & Laporan', short: 'Pustaka', ic: 'library' },
  { id: 'pengaturan', label: 'Pengaturan', short: 'Atur', ic: 'settings' },
];

function go(path) {
  const target = `#/${path}`;
  if (location.hash === target) route(); else location.hash = target;
}

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const view = NAV.some((n) => n.id === parts[0]) ? parts[0] : 'beranda';
  const changed = view !== UI.view || (parts[1] || '') !== UI.sub;
  UI.view = view;
  UI.sub = decodeURIComponent(parts[1] || '');
  render();
  if (changed) {
    window.scrollTo(0, 0);
    $('main').focus({ preventScroll: true });
    // Geser sub-menu horizontal (HP) supaya item aktif terlihat, tanpa menggulir halaman.
    $('main').querySelectorAll('.settings-nav [aria-current=page], .tabs [aria-selected=true]').forEach((el) => {
      const bar = el.parentElement;
      bar.scrollLeft = el.offsetLeft - (bar.clientWidth - el.offsetWidth) / 2;
    });
  }
}
window.addEventListener('hashchange', route);

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-action]');
  if (!a) return;
  if (a.dataset.action === 'refresh') refresh();
  if (a.dataset.action === 'logout') logout();
});

function renderNav() {
  const q = S.data.control.questions.length;
  const item = (n, cls, short) => h('a', {
    class: cls, href: `#/${n.id}`,
    'aria-current': UI.view === n.id ? 'page' : null,
    'aria-label': n.id === 'masuk' && q ? `${n.label}, ${q} menunggu` : null,
  }, icon(n.ic), h('span', { text: short ? n.short : n.label }), n.id === 'masuk' && q ? h('span', { class: 'count', text: String(q) }) : null);
  $('nav-side').replaceChildren(...NAV.map((n) => item(n, 'nav-item', false)));
  $('nav-bottom').replaceChildren(...NAV.map((n) => item(n, 'tab-item', true)));
  $('topbar-title').textContent = NAV.find((n) => n.id === UI.view)?.label || 'Ruang Kendali';
  document.title = `${q ? `(${q}) ` : ''}${NAV.find((n) => n.id === UI.view)?.label || ''} · Ruang Kendali Muse`;
}

function syncLabel() {
  if (S.syncing) return 'Menyinkronkan…';
  if (S.syncError) return 'Gagal sinkron';
  if (!S.lastSync) return 'Belum sinkron';
  return `Sinkron ${rel(new Date(S.lastSync).toISOString())}`;
}

function renderSync() {
  const box = $('sync-side');
  if (!box) return;
  const cls = S.syncError ? 'bad' : S.syncing ? 'warn' : '';
  const b = h('button', { class: `icon-btn${S.syncing ? ' spinning' : ''}`, type: 'button', 'data-action': 'refresh', 'aria-label': 'Sinkronkan sekarang', title: S.syncError || 'Sinkronkan sekarang' }, icon('refresh', 'ic-sm'));
  box.replaceChildren(h('span', { class: `sync-dot ${cls}` }), h('span', { text: syncLabel() }), b);
  document.querySelector('.topbar [data-action=refresh]')?.classList.toggle('spinning', S.syncing);
}

/* ---------------- Render ---------------- */

function isTyping() {
  const a = document.activeElement;
  return a && $('main').contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
}

function renderSafe() {
  renderNav();
  renderSync();
  if (isTyping() || dlg.open) { S.pendingRender = true; return; }
  render();
}

$('main').addEventListener('focusout', () => {
  setTimeout(() => { if (S.pendingRender && !isTyping() && !dlg.open) render(); }, 250);
});
dlg.addEventListener('close', () => { if (S.pendingRender) setTimeout(render, 50); });

function render() {
  S.pendingRender = false;
  renderNav();
  renderSync();
  const main = $('main');
  const y = window.scrollY;
  let view;
  if (!S.loaded) view = viewLoading();
  else {
    view = ({ beranda: viewHome, campaign: viewCampaign, masuk: viewInbox, pustaka: viewLibrary, pengaturan: viewSettings }[UI.view] || viewHome)();
  }
  main.replaceChildren(view);
  window.scrollTo(0, y);
}

function viewLoading() {
  if (S.syncError) {
    return h('div', null, pageHead('Belum bisa memuat data'),
      h('div', { class: 'panel' }, emptyState('alert', 'Server tidak menjawab', S.syncError, btn('Coba lagi', { cls: 'btn-primary', ic: 'refresh', onClick: () => refresh() }))));
  }
  return h('div', { 'aria-busy': 'true' },
    h('div', { class: 'skeleton', style: 'height:38px;width:240px;margin-bottom:28px' }),
    h('div', { class: 'skeleton', style: 'height:150px;margin-bottom:24px' }),
    h('div', { class: 'skeleton', style: 'height:320px' }));
}

function pageHead(title, sub, actions) {
  return h('div', { class: 'page-head' },
    h('div', null, h('h1', { text: title }), sub ? h('p', { class: 'sub', text: sub }) : null),
    actions ? h('div', { class: 'page-actions' }, actions) : null);
}

function section(title, aside, ...content) {
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', { text: title }), aside ? h('span', { class: 'aside' }, aside) : null),
    ...content);
}

function tabs(items, current, base) {
  return h('div', { class: 'tabs', role: 'tablist' }, items.map((t) =>
    h('a', { class: 'tab', role: 'tab', href: `#/${base}/${t.id}`, 'aria-selected': String(current === t.id) },
      t.label, t.n !== undefined ? h('span', { class: `n${t.hot && t.n ? ' hot' : ''}`, text: String(t.n) }) : null)));
}

/* =========================================================
   BERANDA
   ========================================================= */

function buildTodos() {
  const d = S.data;
  const out = [];
  const qs = d.control.questions;
  if (qs.length) {
    const who = [...new Set(qs.map((q) => detectAgent(q.name, q.preview)?.nama || 'Tim Muse'))];
    out.push({ tone: 'ask', ic: 'hand', title: `${qs.length} permintaan menunggu keputusan Anda`, sub: `Dari ${who.join(', ')}`, href: '#/masuk/setuju' });
  }
  const unknown = agents().filter((a) => statusOf(a.campaign) === 'unknown');
  if (unknown.length) out.push({ tone: 'warn', ic: 'alert', title: `Status campaign ${unknown.length} Muse belum diketahui`, sub: `${unknown.map((a) => a.nama).join(', ')}. Buka Campaign lalu pilih statusnya.`, href: `#/campaign/${unknown[0].id}` });
  const wa = d.control.waOutbox;
  if (wa.failed > 0) out.push({ tone: 'bad', ic: 'alert', title: `${wa.failed} pesan WhatsApp gagal terkirim`, sub: 'Periksa jalur WA di server. Pesan lain tetap jalan.', href: '#/masuk/balasan' });
  const drv = d.drive;
  if (drv && drv.lastError) out.push({ tone: 'bad', ic: 'cloud', title: 'Koneksi Google Drive bermasalah', sub: drv.lastError, href: '#/pengaturan/drive' });
  else if (drv && !drv.configured) out.push({ tone: 'warn', ic: 'cloud', title: 'Google Drive belum terhubung', sub: `${drv.pendingSyncCount || 0} file tersimpan di server dan menunggu disalin ke Drive.`, href: '#/pengaturan/drive' });
  else if (drv?.pendingSyncCount > 0) out.push({ tone: 'warn', ic: 'cloud', title: `${drv.pendingSyncCount} file belum tersalin ke Drive`, sub: 'Buka pustaka media lalu tekan Sinkronkan.', href: '#/pustaka/media' });
  const g = gw();
  if (d.gateway && !g.reachable) out.push({ tone: 'bad', ic: 'link', title: 'Penghubung Muse (gateway) tidak menjawab', sub: 'Chat langsung dan tugas latar belakang tidak bisa dipakai sampai tersambung lagi.', href: '#/pengaturan/akun' });
  const needLogin = (g.accounts || []).filter((a) => a.enabled !== false && (!a.has_cookies || a.status === 'invalid'));
  if (needLogin.length) out.push({ tone: 'warn', ic: 'key', title: `${needLogin.length} akun Muse perlu login ulang`, sub: needLogin.map((a) => a.label || a.id).join(', '), href: '#/pengaturan/akun' });
  const failed = (g.tasks || []).filter((t) => t.status === 'failed');
  if (failed.length) out.push({ tone: 'bad', ic: 'alert', title: `${failed.length} tugas latar belakang gagal`, sub: 'Lihat detail dan kirim ulang bila perlu.', href: '#/masuk/balasan' });
  if (g.status?.lanes?.emergency_low_ram) out.push({ tone: 'bad', ic: 'alert', title: 'Memori server hampir penuh', sub: 'Tugas baru otomatis mengantre supaya server tidak macet.', href: '#/pengaturan/akun' });
  return out;
}

function viewHome() {
  const d = S.data;
  const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  const todos = buildTodos();

  const todoPanel = todos.length
    ? h('div', { class: 'panel todo-list' }, todos.map((t) =>
      h('a', { class: 'todo', href: t.href },
        h('span', { class: `todo-ic ${t.tone === 'bad' ? 'bad' : t.tone === 'ask' ? 'ask' : ''}` }, icon(t.ic)),
        h('span', { class: 'todo-text' }, h('span', { class: 'todo-title', text: t.title }), h('span', { class: 'todo-sub', style: 'display:block', text: t.sub })),
        icon('next', 'chev'))))
    : h('div', { class: 'panel calm' }, h('span', { class: 'todo-ic' }, icon('check')),
      h('div', null, h('div', { class: 'todo-title', text: 'Semua beres.' }), h('div', { class: 'todo-sub', text: 'Tidak ada yang menunggu keputusan Anda. Muse akan menaruh permintaan di Kotak Masuk bila perlu.' })));

  const run = agents().filter((a) => statusOf(a.campaign) === 'running').length;
  const done = d.reports.filter((r) => reportCategory(r.name) === 'done').length;
  const planned = d.reports.length - done;
  const wa = d.control.waOutbox;
  const disk = d.vm?.disk?.availBytes ? fmtSize(d.vm.disk.availBytes) : '—';
  const fact = (label, val, small) => h('div', { class: 'fact' }, h('dt', { text: label }), h('dd', null, String(val), small ? h('small', { text: small }) : null));
  const facts = h('dl', { class: 'facts' },
    fact('Campaign jalan', run, `dari ${agents().length}`),
    fact('Laporan selesai', done, planned ? `· ${planned} rencana` : ''),
    fact('WhatsApp terkirim', wa.sent || 0, wa.queued ? `· ${wa.queued} antre` : ''),
    fact('Media', d.media.length, 'file'),
    fact('Sisa ruang server', disk));

  const rows = agents().map((a) => {
    const c = a.campaign || {};
    const st = statusOf(c);
    const rc = reportCounts(a);
    const toggle = st === 'running'
      ? btn('Jeda', { cls: 'btn-sm', ic: 'pause', onClick: (e) => { e.currentTarget.disabled = true; setStatus(a.id, 'paused'); } })
      : btn('Jalankan', { cls: 'btn-sm', ic: 'play', onClick: (e) => { e.currentTarget.disabled = true; setStatus(a.id, 'running'); } });
    return h('div', { class: 'muse-row' },
      h('div', { class: 'ava', text: initials(a.nama) }),
      h('div', null,
        h('div', { class: 'muse-name', text: a.nama }),
        h('div', { class: 'muse-meta' }, `${rc.done} laporan`, a.lastSeenAt ? ` · check-in ${rel(a.lastSeenAt)}` : '')),
      statusPill(st),
      h('div', { class: `muse-caption${c.caption ? '' : ' is-empty'}`, text: c.caption || 'Belum ada caption campaign' }),
      h('div', { class: 'muse-actions' }, toggle, h('a', { class: 'btn btn-sm btn-ghost', href: `#/campaign/${encodeURIComponent(a.id)}` }, 'Atur', icon('next', 'ic-sm'))));
  });

  return h('div', null,
    pageHead(greeting(), `${today} · ${syncLabel()}`),
    section('Perlu tindakan', todos.length ? `${todos.length} hal` : null, todoPanel),
    section('Ringkasan', null, facts),
    section('Muse', `${agents().length} pekerja`,
      rows.length ? h('div', { class: 'panel muse-list' }, rows) : h('div', { class: 'panel' }, emptyState('users', 'Belum ada Muse terdaftar', 'Server belum mengirim daftar Muse.'))),
  );
}

/* =========================================================
   CAMPAIGN
   ========================================================= */

function viewCampaign() {
  const mobile = isMobile();
  let sel = UI.sub;
  if (sel && sel !== 'all' && !agentById(sel)) sel = '';
  if (!sel && !mobile) sel = agents()[0]?.id || '';

  const list = h('nav', { class: 'panel pick-list', 'aria-label': 'Pilih Muse' },
    agents().map((a) => {
      const st = statusOf(a.campaign);
      return h('a', { class: 'pick', href: `#/campaign/${encodeURIComponent(a.id)}`, 'aria-current': sel === a.id ? 'true' : null },
        h('span', { class: 'ava', text: initials(a.nama) }),
        h('span', { class: 'pick-text' }, h('span', { class: 'pick-name', style: 'display:block', text: a.nama }),
          h('span', { class: 'pick-sub' }, STATUS[st].label, DRAFTS[a.id]?.dirty ? ' · ada draf' : '')),
        h('span', { class: `dot ${STATUS[st].cls}` }),
        mobile ? icon('next', 'chev') : null);
    }),
    h('div', { class: 'pick-sep' }),
    h('a', { class: 'pick', href: '#/campaign/all', 'aria-current': sel === 'all' ? 'true' : null },
      h('span', { class: 'ava all', text: String(nAgents()) }),
      h('span', { class: 'pick-text' }, h('span', { class: 'pick-name', style: 'display:block', text: 'Semua Muse sekaligus' }), h('span', { class: 'pick-sub', text: 'Ubah serentak' })),
      mobile ? icon('next', 'chev') : null));

  if (mobile && !sel) {
    return h('div', null, pageHead('Campaign', 'Pilih Muse untuk mengatur status, caption, gambar, dan channel.'), list);
  }
  const editor = sel ? viewEditor(sel) : h('div', { class: 'panel' }, emptyState('users', 'Belum ada Muse', 'Daftar Muse kosong.'));
  if (mobile) {
    return h('div', null, h('a', { class: 'back-link', href: '#/campaign' }, icon('back', 'ic-sm'), 'Semua Muse'), editor);
  }
  return h('div', null, pageHead('Campaign', 'Atur status, caption, gambar, dan channel tiap Muse.'), h('div', { class: 'split' }, list, editor));
}

function viewEditor(id) {
  const a = agentById(id);
  const s = savedCampaign(id);
  const d = getDraft(id);
  const st = id === 'all' ? s.status : statusOf(s);
  const isAll = id === 'all';

  // Status
  const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Status campaign' },
    ['running', 'paused', 'stopped'].map((v) => {
      const b = h('button', { type: 'button', role: 'radio', 'data-v': v, 'aria-checked': String(st === v) }, icon(STATUS[v].icon, 'ic-sm'), STATUS[v].label);
      b.addEventListener('click', async () => {
        if (st === v && !isAll) return;
        seg.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        const ok = await setStatus(id, v);
        if (!ok) seg.querySelectorAll('button').forEach((x) => { x.disabled = false; });
      });
      return b;
    }));

  // Caption
  const counter = h('div', { class: 'counter' });
  const setCount = () => {
    counter.textContent = `${d.caption.length.toLocaleString('id-ID')} / ${CFG.CAPTION_MAX.toLocaleString('id-ID')}`;
    counter.classList.toggle('over', d.caption.length > CFG.CAPTION_MAX);
  };
  setCount();
  const ta = h('textarea', {
    class: 'textarea', id: 'cap', rows: 6, value: d.caption,
    placeholder: isAll && s.captionMixed ? 'Caption tiap Muse saat ini berbeda. Tulis di sini untuk menyamakan semuanya.' : 'Tulis caption untuk campaign ini…',
  });
  ta.addEventListener('input', () => { d.caption = ta.value; setCount(); markDirty(id); });

  // Media
  const med = d.file ? null : mediaById(d.mediaId);
  const hasMedia = !!(d.file || med);
  const fileInput = h('input', { type: 'file', accept: 'image/*,video/*', hidden: true });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
    d.file = f;
    d.previewUrl = URL.createObjectURL(f);
    d.dims = await probeDims(f);
    markDirty(id);
    render();
  });
  const thumb = h('div', { class: 'thumb' }, hasMedia ? mediaPreview(med, d.file ? { pendingUrl: d.previewUrl, pendingType: d.file.type } : {}) : icon('library'));
  const info = d.file
    ? h('div', { class: 'info' }, h('div', { class: 'fname', text: d.file.name }), h('div', { class: 'small muted' }, `${fmtSize(d.file.size)} · akan diunggah saat disimpan`))
    : med
      ? h('div', { class: 'info' }, h('div', { class: 'fname', text: med.fileName || 'Media campaign' }),
        h('div', { class: 'small muted' }, [med.width && med.height ? `${med.width}×${med.height}` : '', fmtSize(med.size), med.driveStatus === 'synced' ? 'di Google Drive' : 'di server'].filter(Boolean).join(' · ')))
      : h('div', { class: 'info' }, h('div', { class: 'fname', text: isAll && s.mediaMixed ? 'Gambar tiap Muse berbeda' : 'Belum ada gambar atau video' }), h('div', { class: 'small muted', text: 'Tanpa media, Muse memakai materi bawaannya.' }));

  const mediaBtns = h('div', { class: 'btn-row' },
    btn('Pilih dari pustaka', { cls: 'btn-sm', ic: 'library', onClick: () => pickFromLibrary(id) }),
    btn('Unggah file', { cls: 'btn-sm', ic: 'upload', onClick: () => fileInput.click() }),
    hasMedia ? btn('Lepas', { cls: 'btn-sm btn-ghost', ic: 'x', onClick: () => {
      if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
      d.file = null; d.previewUrl = null; d.mediaId = null;
      markDirty(id); render();
    } }) : null,
    fileInput);

  // Channel
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Channel' }, CFG.CHANNELS.map((ch) => {
    const b = h('button', { type: 'button', class: 'chip-toggle', 'aria-pressed': String(d.channels.includes(ch)) }, icon('check'), ch);
    b.addEventListener('click', () => {
      const on = d.channels.includes(ch);
      if (on && d.channels.length === 1) { toast('Minimal satu channel harus aktif.'); return; }
      d.channels = on ? d.channels.filter((x) => x !== ch) : [...d.channels, ch];
      b.setAttribute('aria-pressed', String(!on));
      markDirty(id);
    });
    return b;
  }));

  const head = h('div', { class: 'editor-head' },
    h('div', { class: `ava lg${isAll ? ' all' : ''}`, text: isAll ? String(nAgents()) : initials(a?.nama) }),
    h('div', { style: 'flex:1;min-width:0' },
      h('h2', { text: a?.nama || id }),
      h('div', { class: 'meta' }, isAll ? `Perubahan berlaku untuk ${nAgents()} Muse` : `#${a?.code || ''}${a?.peran ? ` · ${a.peran}` : ''}`, s.updatedAt ? ` · diubah ${rel(s.updatedAt)}` : '')),
    st === 'mixed' ? pill('Status campuran') : statusPill(st));

  const savebar = h('div', { class: 'savebar', id: 'savebar', hidden: !d.dirty },
    h('span', { class: 'label', text: isMobile() ? 'Belum disimpan' : 'Ada perubahan yang belum disimpan' }),
    btn('Batalkan', { cls: 'btn-ghost btn-sm', onClick: () => { resetDraft(id); render(); } }),
    btn(isMobile() ? 'Simpan' : 'Simpan perubahan', { cls: 'btn-primary btn-sm', ic: 'check', onClick: () => saveCampaign(id) }));

  return h('div', { class: 'panel panel-pad' },
    head,
    isAll ? h('div', { class: 'banner', style: 'margin-top:20px' }, icon('alert'), h('div', null, h('strong', { text: 'Mode serentak' }), `Semua yang Anda ubah di sini menimpa campaign ke-${nAgents()} Muse.`)) : null,
    h('div', { class: 'editor-block', style: 'margin-top:8px' },
      h('div', { class: 'block-label' }, h('h3', { text: 'Status' })),
      seg,
      h('p', { class: 'note' }, icon('clock'), CFG.CHECKIN_NOTE)),
    h('div', { class: 'editor-block' },
      h('div', { class: 'block-label' }, h('label', { for: 'cap' }, h('h3', { text: 'Caption' })), h('span', { class: 'hint', text: 'Dipakai Muse untuk pesan WhatsApp, email, dan Instagram' })),
      ta, counter),
    h('div', { class: 'editor-block' },
      h('div', { class: 'block-label' }, h('h3', { text: 'Gambar atau video' })),
      h('div', { class: 'media-current' }, thumb, h('div', { class: 'info', style: 'flex:1;min-width:200px' }, info, mediaBtns)),
      h('div', { class: 'progress', 'data-upload-progress': '', hidden: true }, h('span'))),
    h('div', { class: 'editor-block' },
      h('div', { class: 'block-label' }, h('h3', { text: 'Channel' }), h('span', { class: 'hint', text: 'Ke mana campaign dikirim' })),
      chips),
    savebar);
}

function updateSavebar(id) {
  const bar = $('savebar');
  if (bar) bar.hidden = !getDraft(id).dirty;
}

function pickFromLibrary(target) {
  const items = S.data.media;
  return openDialog({
    title: 'Pilih dari pustaka',
    wide: true,
    body: items.length
      ? h('div', { class: 'pick-grid' }, items.map((m) => h('button', {
        type: 'button', class: 'pick-media', onclick: () => {
          const d = getDraft(target);
          if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
          d.file = null; d.previewUrl = null; d.mediaId = m.id;
          markDirty(target);
          closeDialog(true);
          render();
        },
      }, h('div', { class: 'media-prev' }, mediaPreview(m)), h('span', { class: 'n', text: m.fileName || m.id }))))
      : emptyState('library', 'Pustaka masih kosong', 'Unggah gambar atau video dulu.'),
    actions: [{ label: 'Tutup', cls: 'btn-ghost', value: false }],
  });
}

/* =========================================================
   KOTAK MASUK
   ========================================================= */

function viewInbox() {
  const c = S.data.control;
  const tab = ['setuju', 'kirim', 'balasan'].includes(UI.sub) ? UI.sub : 'setuju';
  const failedTasks = (gw().tasks || []).filter((t) => t.status === 'failed').length;
  return h('div', null,
    pageHead('Kotak Masuk', 'Keputusan yang diminta Muse, pesan ke Muse, dan balasannya.'),
    tabs([
      { id: 'setuju', label: 'Persetujuan', n: c.questions.length, hot: true },
      { id: 'kirim', label: 'Kirim ke Muse' },
      { id: 'balasan', label: 'Balasan & tugas', n: c.chatReplies.length + failedTasks },
    ], tab, 'masuk'),
    tab === 'setuju' ? viewApprovals() : tab === 'kirim' ? viewCompose() : viewReplies());
}

function viewApprovals() {
  const c = S.data.control;
  const list = c.questions.length
    ? h('div', { class: 'panel' }, c.questions.map((q) => approvalItem(q)))
    : h('div', { class: 'panel calm' }, h('span', { class: 'todo-ic' }, icon('check')),
      h('div', null, h('div', { class: 'todo-title', text: 'Tidak ada yang menunggu.' }), h('div', { class: 'todo-sub', text: 'Saat Muse butuh keputusan (misalnya harga khusus atau balasan ke klien), permintaannya muncul di sini.' })));

  const scanBtn = btn('Periksa tombol persetujuan di browser server', { cls: 'btn-sm', ic: 'refresh', onClick: (e) => scanBrowserCards(e.currentTarget) });
  const cards = UI.browserCards;
  const cardsPanel = cards === null ? null : cards.length === 0
    ? h('p', { class: 'note' }, icon('check'), 'Tidak ada tombol persetujuan yang tertahan di browser server.')
    : h('div', { class: 'panel', style: 'margin-top:12px' }, cards.map((cd) => h('div', { class: 'req' },
      h('div', { class: 'req-head' }, pill('Di browser server', 'info'), h('span', { class: 'when', text: cd.url || 'muse.ai' })),
      h('div', { class: 'req-body', text: cd.text || 'Meminta konfirmasi tindakan' }),
      h('div', { class: 'req-actions' },
        btn('Setujui', { cls: 'btn-run', ic: 'check', onClick: (e) => browserDecision(cd, 'approve', e.currentTarget) }),
        btn('Tolak', { cls: 'btn-danger', ic: 'x', onClick: (e) => browserDecision(cd, 'deny', e.currentTarget) })))));

  const answered = c.answeredQuestions;
  return h('div', null,
    list,
    section('Tombol persetujuan di browser server', null,
      h('p', { class: 'muted small', style: 'margin-bottom:12px', text: 'Kadang Muse berhenti di layar muse.ai dan menunggu tombol "Setujui" ditekan. Periksa di sini tanpa membuka laptop.' }),
      scanBtn, cardsPanel),
    answered.length ? section('Riwayat keputusan', `${answered.length} terjawab`,
      h('button', { class: 'text-btn', type: 'button', onclick: () => { UI.showAnswered = !UI.showAnswered; render(); } }, UI.showAnswered ? 'Sembunyikan riwayat' : 'Tampilkan riwayat'),
      UI.showAnswered ? h('div', { class: 'panel feed', style: 'margin-top:12px' }, answered.map((q) => h('div', { class: 'feed-item' },
        h('div', { class: 'feed-top' }, h('span', { class: 'feed-title', text: detectAgent(q.name, q.preview)?.nama || 'Tim Muse' }), h('span', { class: 'feed-time', text: fmtDT(q.updatedAt) })),
        q.preview ? h('div', { class: 'feed-body clamp', text: q.preview }) : h('div', { class: 'feed-body faint mono', text: q.name })))) : null) : null);
}

function approvalItem(q) {
  const ag = detectAgent(q.name, q.preview);
  const key = q.name;
  const open = !!UI.answerOpen[key];

  const send = async (decision, text, b) => {
    const payload = {
      questionFile: q.name, agentId: ag?.id || '',
      // Backend: 'approved' → DISETUJUI; nilai lain ('hold', 'answered') → INSTRUKSI / KEPUTUSAN OWNER.
      decision,
      answerText: text, archiveQuestion: true,
    };
    const label = decision === 'approved' ? 'Persetujuan' : decision === 'hold' ? 'Instruksi tahan' : 'Jawaban';
    b.disabled = true;
    deferred(`${label} untuk ${ag?.nama || 'Muse'} akan dikirim…`, async () => {
      try {
        const out = await api('/api/control/answer', { method: 'POST', json: payload });
        delete UI.answers[key];
        delete UI.answerOpen[key];
        await refresh({ silent: true });
        toast(`${label} terkirim ke ${out.agent || ag?.nama || 'Muse'}.`);
      } finally { b.disabled = false; }
    });
    setTimeout(() => { b.disabled = false; }, CFG.UNDO_MS + 200);
  };

  const ta = h('textarea', { class: 'textarea', rows: 3, value: UI.answers[key] || '', placeholder: 'Tulis keputusan atau jawaban Anda…', 'aria-label': 'Jawaban untuk Muse' });
  ta.addEventListener('input', () => { UI.answers[key] = ta.value; });

  return h('article', { class: 'req' },
    h('div', { class: 'req-head' },
      h('div', { class: 'ava', style: 'width:34px;height:34px;font-size:12.5px', text: initials(ag?.nama || 'TM') }),
      h('div', { style: 'flex:1;min-width:0' }, h('div', { class: 'who', text: ag?.nama || 'Tim Muse' }), h('div', { class: 'when', text: `${rel(q.updatedAt) || fmtDT(q.updatedAt)}` })),
      pill('Menunggu Anda', 'pause')),
    h('div', { class: 'req-body', text: q.preview || '(Isi permintaan kosong)' }),
    h('div', { class: 'req-file mono', text: `Berkas: ${q.name}` }),
    h('div', { class: 'req-actions' },
      btn('Setujui', { cls: 'btn-run', ic: 'check', onClick: (e) => send('approved', APPROVE_TEXT, e.currentTarget) }),
      btn('Tahan dulu', { ic: 'pause', onClick: (e) => send('hold', HOLD_TEXT, e.currentTarget) }),
      btn(open ? 'Tutup jawaban' : 'Tulis jawaban', { cls: 'btn-ghost', ic: 'chat', onClick: () => { UI.answerOpen[key] = !open; render(); } })),
    open ? h('div', { class: 'reply-box' }, ta, h('div', { class: 'req-actions' },
      btn('Kirim jawaban', { cls: 'btn-primary', ic: 'send', onClick: (e) => {
        const v = ta.value.trim();
        if (!v) { toast('Jawaban masih kosong.'); ta.focus(); return; }
        send('answered', v, e.currentTarget);
      } }))) : null);
}

async function scanBrowserCards(b) {
  b.disabled = true;
  try {
    const out = await api('/api/control/browser-approvals');
    UI.browserCards = out.cards || [];
    render();
  } catch (err) { toastErr(err); } finally { b.disabled = false; }
}

async function browserDecision(cd, decision, b) {
  b.disabled = true;
  try {
    const r = await api('/api/control/browser-approvals', { method: 'POST', json: { tabId: cd.tabId, cardIndex: cd.cardIndex, decision } });
    if (!r.ok) throw new Error(r.error || 'Tombol gagal ditekan');
    toast(decision === 'approve' ? `Tombol "${r.clicked}" ditekan di browser server.` : `Ditolak ("${r.clicked}").`);
    const out = await api('/api/control/browser-approvals');
    UI.browserCards = out.cards || [];
    render();
  } catch (err) { toastErr(err); b.disabled = false; }
}

const MODES = [
  { id: 'chat', ic: 'chat', title: 'Pesan', sub: 'Muse membalas lewat tab Balasan pada jadwal berikutnya.' },
  { id: 'task', ic: 'file', title: 'Perintah tugas', sub: 'Dicatat sebagai tugas resmi dari dashboard dan langsung dikerjakan.' },
  { id: 'live', ic: 'bolt', title: 'Chat langsung', sub: 'Balasan muncul di sini dalam hitungan detik.' },
  { id: 'bg', ic: 'clock', title: 'Tugas latar belakang', sub: 'Untuk kerja lama: gambar, video, laporan panjang.' },
];

function viewCompose() {
  const C = UI.compose;
  const usesGw = C.mode === 'live' || C.mode === 'bg';
  const g = gw();
  const gwDown = usesGw && !g.reachable;

  let options;
  if (C.mode === 'live') options = chatBrands();
  else if (C.mode === 'bg') options = [...chatBrands().map((b) => ({ val: b.val, label: `${b.label} — teks & strategi` })), { val: 'muse-image', label: 'Buat gambar baru (Muse Image)' }, { val: 'muse-video', label: 'Buat video baru (Muse Video)' }];
  else options = [...agents().map((a) => ({ val: a.id, label: a.nama })), { val: 'all', label: `Semua ${nAgents()} Muse sekaligus` }];
  if (!options.some((o) => o.val === C.target)) C.target = options[0]?.val || '';

  const modeGroup = h('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Cara mengirim' }, MODES.map((m) =>
    h('button', { type: 'button', class: 'mode', role: 'radio', 'aria-checked': String(C.mode === m.id), onclick: () => { C.mode = m.id; C.reply = null; render(); } },
      icon(m.ic), h('span', null, h('span', { class: 'mode-title', style: 'display:block', text: m.title }), h('span', { class: 'mode-sub', style: 'display:block', text: m.sub })))));

  const sel = h('select', { class: 'select', id: 'cmp-target' }, options.map((o) => h('option', { value: o.val, selected: o.val === C.target, text: o.label })));
  sel.addEventListener('change', () => { C.target = sel.value; });

  const ta = h('textarea', { class: 'textarea', id: 'cmp-text', rows: 5, value: C.text, placeholder: C.mode === 'bg' ? 'Jelaskan pekerjaan yang ingin dikerjakan…' : 'Tulis pesan atau instruksi untuk Muse…' });
  ta.addEventListener('input', () => { C.text = ta.value; });

  const idem = h('input', { class: 'input', id: 'cmp-idem', value: C.idem, placeholder: 'contoh: promo-senin' });
  idem.addEventListener('input', () => { C.idem = idem.value; });

  const submitLabel = { chat: 'Kirim pesan', task: 'Kirim perintah', live: 'Kirim & tunggu balasan', bg: 'Jalankan tugas' }[C.mode];
  const submit = btn(C.sending ? 'Mengirim…' : submitLabel, { cls: 'btn-primary', ic: 'send', disabled: gwDown || C.sending, onClick: () => sendCompose() });

  return h('div', { class: 'panel panel-pad' },
    modeGroup,
    gwDown ? h('div', { class: 'banner bad', style: 'margin-bottom:16px' }, icon('alert'), h('div', null, h('strong', { text: 'Penghubung Muse sedang tidak menjawab' }), 'Pakai "Pesan" atau "Perintah tugas" dulu. Keduanya tetap sampai lewat jalur file server.')) : null,
    h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'cmp-target', text: usesGw ? 'Brand tujuan' : 'Muse tujuan' }), sel),
    h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'cmp-text', text: 'Isi' }), ta),
    C.mode === 'chat' || C.mode === 'task' || C.mode === 'live'
      ? h('div', { class: 'chips', style: 'margin:-4px 0 18px' }, TEMPLATES.map((t) => h('button', { type: 'button', class: 'chip-toggle', onclick: () => { C.text = t.text; ta.value = t.text; ta.focus(); } }, t.label)))
      : null,
    C.mode === 'bg' ? h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'cmp-idem', text: 'Kode anti-dobel (opsional)' }), idem, h('span', { class: 'field-hint', text: 'Kalau tombol tertekan dua kali dengan kode yang sama, tugas hanya dibuat sekali.' })) : null,
    h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap' },
      h('span', { class: 'small faint', text: C.mode === 'bg' ? 'Hasilnya masuk ke Media & Laporan saat selesai.' : 'Pesan ditandai resmi dari dashboard.' }),
      submit),
    C.reply ? h('div', { class: 'reply-out' }, h('h3', { text: C.reply.head }), C.reply.text,
      C.reply.thread ? h('p', { style: 'margin-top:12px' }, h('a', { href: C.reply.thread, target: '_blank', rel: 'noopener' }, 'Buka percakapan di Muse ', icon('external', 'ic-sm'))) : null) : null);
}

async function sendCompose() {
  const C = UI.compose;
  const text = C.text.trim();
  if (!text) { toast('Isi pesan masih kosong.'); $('cmp-text')?.focus(); return; }
  if (C.target === 'all' && (C.mode === 'chat' || C.mode === 'task')) {
    const ok = await confirmDialog({ title: `Kirim ke ${nAgents()} Muse?`, text: 'Pesan yang sama dikirim ke semua Muse.', confirmLabel: 'Ya, kirim ke semua' });
    if (!ok) return;
  }
  C.sending = true;
  render();
  try {
    if (C.mode === 'chat' || C.mode === 'task') {
      const out = await api('/api/control/send', { method: 'POST', json: { targetId: C.target, mode: C.mode, message: text, tryGateway: true } });
      C.text = '';
      toast(`Terkirim ke ${out.targetLabel || 'Muse'}.`);
      refresh({ silent: true });
    } else if (C.mode === 'live') {
      const out = await gwAction('chat_brand', { model: C.target, user: 'CEO', prompt: text });
      const res = out?.result || {};
      C.reply = { head: `Balasan ${friendlyBrand(C.target)}`, text: res?.choices?.[0]?.message?.content || JSON.stringify(res, null, 2), thread: res.thread_url || null };
      C.text = '';
    } else {
      await gwAction('submit_task', { model: C.target, prompt: text, idempotency_key: C.idem.trim() || undefined });
      C.text = '';
      C.idem = '';
      toast('Tugas dijalankan. Hasilnya muncul di tab Balasan & tugas.');
      refresh({ silent: true });
    }
  } catch (err) { toastErr(err); } finally { C.sending = false; render(); }
}

function viewReplies() {
  const c = S.data.control;
  const g = gw();
  const replies = c.chatReplies.slice(0, 30);
  const queue = [...c.inboxTasks.map((t) => ({ ...t, stage: 'Menunggu dibaca' })), ...c.inProgressTasks.slice(0, 12).map((t) => ({ ...t, stage: 'Sedang dikerjakan' }))];
  const wa = c.waOutbox;

  const replyFeed = replies.length
    ? h('div', { class: 'panel feed' }, replies.map((r) => feedItem(`${detectAgent(r.name, r.preview)?.nama || 'Tim Muse'}`, r.updatedAt, r.preview, `r:${r.name}`)))
    : h('div', { class: 'panel' }, emptyState('chat', 'Belum ada balasan', 'Kirim pesan dari tab "Kirim ke Muse". Balasannya muncul di sini.'));

  const queuePanel = h('div', { class: 'panel feed' },
    queue.length ? queue.map((t) => h('div', { class: 'feed-item' }, h('div', { class: 'feed-top' }, h('span', { class: 'feed-title', text: prettyFileName(t.name) || t.name }), pill(t.stage, t.stage === 'Menunggu dibaca' ? 'info' : 'pause'))))
      : h('div', { class: 'feed-item muted', text: 'Antrean kosong. Semua tugas sudah diambil Muse.' }));

  const tasks = g.tasks || [];
  const taskRows = tasks.length ? tasks.map((t) => {
    const ts = TASK_STATUS[t.status] || { label: t.status, cls: '' };
    let out = '—';
    if (t.thread_url) out = h('a', { href: t.thread_url, target: '_blank', rel: 'noopener' }, 'Buka percakapan');
    else if (t.url) out = h('a', { href: t.url, target: '_blank', rel: 'noopener' }, 'Lihat file');
    else if (t.text) out = String(t.text).slice(0, 60);
    return h('tr', null,
      h('td', { 'data-label': 'Tujuan' }, friendlyBrand(t.model), h('div', { class: 'small faint mono', text: (t.id || '').replace('task_', '#').slice(0, 9) })),
      h('td', { 'data-label': 'Jenis', text: KIND_DISPLAY[t.kind] || t.kind || '—' }),
      h('td', { 'data-label': 'Status' }, pill(ts.label, ts.cls)),
      h('td', { 'data-label': 'Durasi', text: t.duration_sec != null ? `${String(t.duration_sec).replace('.', ',')} dtk` : '—' }),
      h('td', { 'data-label': 'Hasil', class: 'wrap' }, out, t.webhook_url ? h('div', { class: 'small faint', text: WEBHOOK_STATUS[t.webhook_status] || 'Menunggu' }) : null),
      h('td', { 'data-label': '' }, t.status === 'queued' || t.status === 'running'
        ? btn('Batalkan', { cls: 'btn-sm btn-ghost', onClick: async (e) => {
          const ok = await confirmDialog({ title: 'Batalkan tugas ini?', text: `Tugas untuk ${friendlyBrand(t.model)} akan dihentikan.`, confirmLabel: 'Ya, batalkan', danger: true });
          if (!ok) return;
          e.currentTarget.disabled = true;
          try { await gwAction('cancel_task', { id: t.id }); await refresh({ silent: true }); toast('Tugas dibatalkan.'); } catch (err) { toastErr(err); }
        } }) : null));
  }) : [h('tr', null, h('td', { class: 'empty-cell', colspan: 6, text: 'Belum ada tugas latar belakang.' }))];

  return h('div', null,
    h('div', { class: 'two-col' },
      h('div', null, h('div', { class: 'section-head' }, h('h2', { text: 'Balasan dari Muse' })), replyFeed),
      h('div', null,
        h('div', { class: 'section-head' }, h('h2', { text: 'Antrean di server' }), h('span', { class: 'aside', text: `${c.inboxTasks.length} baru · ${c.inProgressTasks.length} dikerjakan` })),
        queuePanel,
        h('div', { class: 'section-head', style: 'margin-top:28px' }, h('h2', { text: 'WhatsApp hari ini' }), h('span', { class: 'aside', text: 'Jam kirim 08.00–21.00 WIB' })),
        h('dl', { class: 'facts' },
          h('div', { class: 'fact' }, h('dt', { text: 'Terkirim' }), h('dd', { text: String(wa.sent || 0) })),
          h('div', { class: 'fact' }, h('dt', { text: 'Antre' }), h('dd', { text: String(wa.queued || 0) })),
          h('div', { class: 'fact' }, h('dt', { text: 'Gagal' }), h('dd', { style: wa.failed ? 'color:var(--stop)' : null, text: String(wa.failed || 0) }))))),
    section('Tugas latar belakang', tasks.length ? `${tasks.length} tugas` : null,
      h('div', { class: 'panel table-wrap' }, h('table', { class: 'table stack' },
        h('thead', null, h('tr', null, ['Tujuan', 'Jenis', 'Status', 'Durasi', 'Hasil', ''].map((t) => h('th', { text: t })))),
        h('tbody', null, taskRows)))),
    (g.events || []).length ? section('Notifikasi tugas selesai', null, h('div', { class: 'panel feed' }, g.events.map((ev) =>
      h('div', { class: 'feed-item' }, h('div', { class: 'feed-top' }, h('span', { text: `Tugas ${friendlyBrand(ev.model || ev.kind)} ${(TASK_STATUS[ev.status]?.label || 'selesai').toLowerCase()}` }), h('span', { class: 'feed-time', text: rel(ev.receivedAt) || fmtDT(ev.receivedAt) })))))) : null);
}

function feedItem(title, when, body, key, extra) {
  const long = (body || '').length > 320;
  const open = !!UI.expanded[key];
  return h('div', { class: 'feed-item' },
    h('div', { class: 'feed-top' }, h('span', { class: 'feed-title', text: title }), extra || null, h('span', { class: 'feed-time', text: rel(when) || fmtDT(when) })),
    body ? h('div', { class: `feed-body${long && !open ? ' clamp' : ''}`, text: body }) : null,
    long ? h('button', { class: 'text-btn', type: 'button', onclick: () => { UI.expanded[key] = !open; render(); } }, open ? 'Tutup' : 'Baca selengkapnya') : null);
}

/* =========================================================
   MEDIA & LAPORAN
   ========================================================= */

function viewLibrary() {
  const tab = ['media', 'laporan', 'riwayat'].includes(UI.sub) ? UI.sub : 'media';
  const items = S.data.reports.length + S.data.results.length;
  return h('div', null,
    pageHead('Media & Laporan', 'Materi campaign di Google Drive dan hasil kerja Muse.'),
    tabs([{ id: 'media', label: 'Media', n: S.data.media.length }, { id: 'laporan', label: 'Laporan', n: items }, { id: 'riwayat', label: 'Riwayat' }], tab, 'pustaka'),
    tab === 'media' ? viewMedia() : tab === 'laporan' ? viewReports() : viewHistory());
}

function viewMedia() {
  const drv = S.data.drive || {};
  const q = UI.mediaQ.trim().toLowerCase();
  const items = S.data.media.filter((m) => !q || String(m.fileName || '').toLowerCase().includes(q));
  const folder = driveFolderUrl();

  const search = h('input', { class: 'input', type: 'search', value: UI.mediaQ, placeholder: 'Cari nama file…', 'aria-label': 'Cari media' });
  search.addEventListener('input', () => { UI.mediaQ = search.value; clearTimeout(search._t); search._t = setTimeout(() => { const pos = search.selectionStart; render(); const s2 = document.querySelector('.search input'); if (s2) { s2.focus(); s2.setSelectionRange(pos, pos); } }, 250); });

  const toolbar = h('div', { class: 'toolbar' },
    btn('Unggah', { cls: 'btn-primary', ic: 'upload', onClick: () => uploadDialog() }),
    drv.pendingSyncCount > 0 ? btn(`Sinkronkan ${drv.pendingSyncCount} file ke Drive`, { ic: 'cloud', onClick: (e) => syncDrive(e.currentTarget) }) : null,
    folder ? h('a', { class: 'btn btn-ghost', href: folder, target: '_blank', rel: 'noopener' }, icon('external', 'ic-sm'), 'Buka folder Drive') : null,
    h('span', { class: 'grow' }),
    h('label', { class: 'search' }, icon('search'), search));

  const statusLine = drv.configured
    ? h('p', { class: 'note', style: 'margin:-8px 0 20px' }, icon('cloud'), `Tersambung ke Google Drive (${drv.mode || 'aktif'}). File baru otomatis disalin ke folder campaign.`)
    : h('div', { class: 'banner', style: 'margin-bottom:20px' }, icon('cloud'), h('div', null, h('strong', { text: 'Google Drive belum tersambung' }), 'File tetap tersimpan aman di server. ', h('a', { href: '#/pengaturan/drive' }, 'Sambungkan Drive')));

  const grid = items.length
    ? h('div', { class: 'media-grid' }, items.map((m) => {
      const used = agents().filter((a) => a.campaign?.mediaId === m.id).map((a) => a.nama);
      return h('article', { class: 'media-card' },
        h('div', { class: 'media-prev' }, mediaPreview(m), m.driveStatus === 'synced' ? pill('Di Drive', 'run') : pill('Hanya di server', 'pause')),
        h('div', { class: 'media-body' },
          h('div', { class: 'fname', text: m.fileName || m.id }),
          h('div', { class: 'small faint' }, [m.width && m.height ? `${m.width}×${m.height}` : '', fmtSize(m.size), rel(m.createdAt)].filter(Boolean).join(' · ')),
          h('div', { class: 'small muted', text: used.length ? `Dipakai: ${used.join(', ')}` : 'Belum dipakai campaign' }),
          h('div', { class: 'btn-row' },
            btn('Pasang ke…', { cls: 'btn-sm', onClick: () => attachDialog(m) }),
            m.driveViewUrl ? h('a', { class: 'btn btn-sm btn-ghost', href: m.driveViewUrl, target: '_blank', rel: 'noopener', 'aria-label': `Buka ${m.fileName} di Google Drive` }, icon('external', 'ic-sm'), 'Drive') : null)));
    }))
    : h('div', { class: 'panel' }, q ? emptyState('search', 'Tidak ada yang cocok', `Tidak ada file bernama "${UI.mediaQ}".`) : emptyState('library', 'Belum ada media', 'Unggah gambar atau video untuk dipakai di campaign.', btn('Unggah file', { cls: 'btn-primary', ic: 'upload', onClick: () => uploadDialog() })));

  return h('div', null, toolbar, statusLine, grid);
}

async function syncDrive(b) {
  b.disabled = true;
  try {
    const res = await api('/api/drive/sync', { method: 'POST' });
    await refresh({ silent: true });
    toast(`${res.synced ?? 0} dari ${res.totalPending ?? 0} file tersalin ke Google Drive.`);
  } catch (err) { toastErr(err); b.disabled = false; }
}

function targetOptions(includeLibrary) {
  return [
    ...(includeLibrary ? [{ val: 'library_only', label: 'Simpan di pustaka saja' }] : []),
    ...agents().map((a) => ({ val: a.id, label: `Pasang ke ${a.nama}` })),
    { val: 'all', label: `Pasang ke semua ${nAgents()} Muse` },
  ];
}

function attachDialog(m) {
  return openDialog({
    title: 'Pasang ke campaign',
    body: (b) => {
      const sel = h('select', { class: 'select', id: 'att-t' }, targetOptions(false).map((o) => h('option', { value: o.val, text: o.label.replace('Pasang ke ', '') })));
      const warn = h('div', { class: 'banner', hidden: true }, icon('alert'), h('div', null, `Gambar campaign ke-${nAgents()} Muse akan diganti dengan file ini.`));
      sel.addEventListener('change', () => { warn.hidden = sel.value !== 'all'; });
      b.append(h('p', { text: `"${m.fileName}" akan menjadi gambar/video campaign Muse yang dipilih.` }),
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'att-t', text: 'Pasang ke' }), sel), warn);
    },
    actions: [
      { label: 'Batal', cls: 'btn-ghost', value: false },
      { label: 'Pasang', cls: 'btn-primary', ic: 'check', onClick: async (b) => {
        const t = b.querySelector('#att-t').value;
        await attachMedia(t, m.id);
        toast(`Dipasang ke ${t === 'all' ? `${nAgents()} Muse` : agentById(t)?.nama}.`);
      } },
    ],
  });
}

function uploadDialog() {
  return openDialog({
    title: 'Unggah gambar atau video',
    body: (b) => {
      b.append(
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'up-f', text: 'File' }), h('input', { class: 'input', id: 'up-f', type: 'file', accept: 'image/*,video/*' }),
          h('span', { class: 'field-hint', text: 'Disalin ke Google Drive bila tersambung; kalau tidak, disimpan di server dulu.' })),
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'up-t', text: 'Setelah diunggah' }),
          h('select', { class: 'select', id: 'up-t' }, targetOptions(true).map((o) => h('option', { value: o.val, text: o.label })))),
        h('div', { class: 'progress', id: 'up-p', hidden: true }, h('span')));
    },
    actions: [
      { label: 'Batal', cls: 'btn-ghost', value: false },
      { label: 'Unggah', cls: 'btn-primary', ic: 'upload', onClick: async (b) => {
        const file = b.querySelector('#up-f').files?.[0];
        if (!file) throw new Error('Pilih file dulu.');
        const target = b.querySelector('#up-t').value;
        const prog = b.querySelector('#up-p');
        prog.hidden = false;
        const dims = await probeDims(file);
        const med = await uploadSingleFile(file, { agentId: target === 'library_only' ? 'all' : target, ...dims }, (p) => { prog.firstChild.style.width = `${Math.round(p * 100)}%`; });
        if (target !== 'library_only') await attachMedia(target, med.id);
        else await refresh({ silent: true });
        toast(target === 'library_only' ? `"${file.name}" tersimpan di pustaka.` : `"${file.name}" diunggah dan dipasang.`);
      } },
    ],
  });
}

function viewReports() {
  const all = [
    ...S.data.reports.map((x) => ({ ...x, cat: reportCategory(x.name) })),
    ...S.data.results.map((x) => ({ ...x, cat: 'done' })),
  ].map((x) => ({ ...x, ag: detectAgent(x.name, x.preview) }))
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const q = UI.repQ.trim().toLowerCase();
  const items = all.filter((x) =>
    (UI.repFilter === 'all' || x.cat === UI.repFilter) &&
    (!UI.repMuse || x.ag?.id === UI.repMuse) &&
    (!q || `${x.name} ${x.preview || ''}`.toLowerCase().includes(q)));

  const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Jenis laporan' }, [['all', 'Semua'], ['done', 'Selesai'], ['upcoming', 'Rencana']].map(([v, l]) =>
    h('button', { type: 'button', role: 'radio', 'aria-checked': String(UI.repFilter === v), onclick: () => { UI.repFilter = v; render(); } }, l)));
  const museSel = h('select', { class: 'select', 'aria-label': 'Saring per Muse' }, h('option', { value: '', text: 'Semua Muse' }), agents().map((a) => h('option', { value: a.id, selected: UI.repMuse === a.id, text: a.nama })));
  museSel.addEventListener('change', () => { UI.repMuse = museSel.value; render(); });
  const search = h('input', { class: 'input', type: 'search', value: UI.repQ, placeholder: 'Cari isi laporan…', 'aria-label': 'Cari laporan' });
  search.addEventListener('change', () => { UI.repQ = search.value; render(); });
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { UI.repQ = search.value; render(); } });

  return h('div', null,
    h('div', { class: 'toolbar' }, seg, museSel, h('span', { class: 'grow' }), h('label', { class: 'search' }, icon('search'), search)),
    items.length
      ? h('div', { class: 'panel feed' }, items.map((x) => {
        const long = (x.preview || '').length > 360;
        const key = `rep:${x.name}`;
        const open = !!UI.expanded[key];
        return h('div', { class: 'feed-item' },
          h('div', { class: 'feed-top' },
            h('span', { class: 'feed-title', text: prettyFileName(x.name) || x.name }),
            h('span', { class: 'feed-time', text: rel(x.updatedAt) || fmtDT(x.updatedAt) })),
          h('div', { style: 'display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap' },
            pill(x.cat === 'upcoming' ? 'Rencana' : 'Selesai', x.cat === 'upcoming' ? 'info' : 'run'),
            h('span', { class: 'small muted', text: x.ag?.nama || 'Tim Muse' }),
            h('span', { class: 'small faint mono', text: x.name })),
          x.preview ? h('div', { class: `feed-body${long && !open ? ' clamp' : ''}`, text: x.preview }) : null,
          long ? h('button', { class: 'text-btn', type: 'button', onclick: () => { UI.expanded[key] = !open; render(); } }, open ? 'Tutup' : 'Baca selengkapnya') : null);
      }))
      : h('div', { class: 'panel' }, emptyState('file', 'Belum ada laporan di sini', all.length ? 'Coba ubah saringan di atas.' : 'Muse menaruh laporan SELESAI_ dan RENCANA_ di server; nanti muncul di sini.')));
}

function viewHistory() {
  const act = S.data.activity;
  return h('div', null,
    h('div', { class: 'section-head' }, h('h2', { text: 'Perubahan campaign' })),
    act.length ? h('div', { class: 'panel feed' }, act.map((a) => h('div', { class: 'feed-item' }, h('div', { class: 'feed-top' }, h('span', { text: a.text }), h('span', { class: 'feed-time', text: rel(a.at) || fmtDT(a.at) })))))
      : h('div', { class: 'panel' }, emptyState('clock', 'Belum ada riwayat', 'Setiap perubahan status, caption, dan gambar tercatat di sini.')),
    section('Papan tugas Muse', 'KANBAN.md di server', S.data.kanbanMd ? h('pre', { class: 'raw', text: S.data.kanbanMd }) : h('div', { class: 'panel' }, emptyState('file', 'Papan tugas kosong'))));
}

/* =========================================================
   PENGATURAN
   ========================================================= */

const SETTINGS = [
  { id: 'drive', label: 'Google Drive', ic: 'cloud' },
  { id: 'akun', label: 'Akun Muse', ic: 'key' },
  { id: 'brand', label: 'Jalur brand', ic: 'link' },
  { id: 'akses', label: 'Akses tim', ic: 'users' },
  { id: 'log', label: 'Log aktivitas', ic: 'file' },
  { id: 'protokol', label: 'Protokol Muse', ic: 'copy' },
  { id: 'tampilan', label: 'Tampilan', ic: 'sun' },
];

function viewSettings() {
  const tab = SETTINGS.some((s) => s.id === UI.sub) ? UI.sub : 'drive';
  const nav = h('nav', { class: 'settings-nav', 'aria-label': 'Bagian pengaturan' }, SETTINGS.map((s) =>
    h('a', { class: 'nav-item', href: `#/pengaturan/${s.id}`, 'aria-current': tab === s.id ? 'page' : null }, icon(s.ic, 'ic-sm'), h('span', { text: s.label }))));
  const body = { drive: setDrive, akun: setAccounts, brand: setBrands, akses: setKeys, log: setLog, protokol: setProtocol, tampilan: setTheme }[tab]();
  return h('div', null, pageHead('Pengaturan', 'Koneksi dan hal teknis yang jarang diubah.'), h('div', { class: 'settings' }, nav, h('div', null, body)));
}

function setDrive() {
  const d = S.data.drive || {};
  const st = d.lastError ? pill('Bermasalah', 'stop') : d.configured ? pill('Tersambung', 'run') : pill('Belum tersambung', 'pause');
  const mode = d.mode && !['none', 'env'].includes(d.mode) ? d.mode : 'apps_script';
  const modeSel = h('select', { class: 'select', id: 'drv-mode' },
    [['apps_script', 'Google Apps Script (tanpa Google Cloud)'], ['oauth', 'Google OAuth refresh token (video besar)'], ['service_account', 'Service Account JSON']]
      .map(([v, l]) => h('option', { value: v, selected: v === mode, text: l })));
  const paneScript = h('div', null,
    d.appsScriptTemplate ? h('div', { class: 'field' },
      h('span', { class: 'field-label', text: '1. Salin kode ini ke script.google.com, lalu Deploy sebagai Web App' }),
      h('div', { class: 'code-box' }, h('pre', { class: 'raw', text: d.appsScriptTemplate })),
      h('div', null, btn('Salin kode', { cls: 'btn-sm', ic: 'copy', onClick: () => navigator.clipboard.writeText(d.appsScriptTemplate).then(() => toast('Kode Apps Script disalin.')) }))) : null,
    h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'drv-url', text: `${d.appsScriptTemplate ? '2. ' : ''}URL Web App` }),
      h('input', { class: 'input', id: 'drv-url', type: 'url', placeholder: 'https://script.google.com/macros/s/…/exec' }),
      h('span', { class: 'field-hint', text: 'Kosongkan bila URL yang sudah tersambung tidak diganti.' })));
  const paneOauth = h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'drv-oauth', text: 'JSON OAuth (client_id, client_secret, refresh_token)' }), h('textarea', { class: 'textarea mono', id: 'drv-oauth', rows: 4, spellcheck: 'false' }));
  const paneSa = h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'drv-sa', text: 'Service Account JSON' }), h('textarea', { class: 'textarea mono', id: 'drv-sa', rows: 4, spellcheck: 'false' }),
    h('span', { class: 'field-hint', text: 'Beri email service account akses Editor ke folder Drive campaign.' }));
  const sync = () => { paneScript.hidden = modeSel.value !== 'apps_script'; paneOauth.hidden = modeSel.value !== 'oauth'; paneSa.hidden = modeSel.value !== 'service_account'; };
  modeSel.addEventListener('change', sync);
  sync();
  const msg = h('p', { class: 'form-msg', role: 'status' });
  const save = btn('Uji & simpan', { cls: 'btn-primary', ic: 'check', onClick: async (e) => {
    const b = e.currentTarget;
    const folderId = $('drv-folder').value.trim();
    if (!folderId) { msg.textContent = 'ID folder Drive wajib diisi.'; msg.className = 'form-msg err'; return; }
    b.disabled = true;
    msg.textContent = 'Menguji koneksi ke folder Drive…'; msg.className = 'form-msg';
    try {
      const out = await api('/api/drive/config', { method: 'POST', json: {
        mode: modeSel.value, folderId,
        appsScriptUrl: $('drv-url')?.value.trim() || '',
        oauthJson: $('drv-oauth')?.value.trim() || '',
        serviceAccountJson: $('drv-sa')?.value.trim() || '',
      } });
      msg.textContent = `Tersambung ke folder "${out.folderName || folderId}".`; msg.className = 'form-msg ok';
      await refresh({ silent: true });
      toast('Google Drive tersambung.');
    } catch (err) { msg.textContent = err.message; msg.className = 'form-msg err'; } finally { b.disabled = false; }
  } });

  return h('div', null,
    h('div', { class: 'section-head' }, h('h2', { text: 'Google Drive' }), st),
    h('div', { class: 'panel panel-pad' },
      h('dl', { class: 'kv', style: 'margin-bottom:20px' },
        h('dt', { text: 'Metode' }), h('dd', { text: d.mode || '—' }),
        h('dt', { text: 'Folder' }), h('dd', null, driveFolderUrl() ? h('a', { href: driveFolderUrl(), target: '_blank', rel: 'noopener' }, 'Buka folder ', icon('external', 'ic-sm')) : '—'),
        h('dt', { text: 'Terakhir diuji' }), h('dd', { text: d.lastTestedAt ? fmtDT(d.lastTestedAt) : '—' }),
        h('dt', { text: 'Menunggu disalin' }), h('dd', { text: `${d.pendingSyncCount || 0} file` }),
        d.lastError ? h('dt', { text: 'Kendala' }) : null, d.lastError ? h('dd', { style: 'color:var(--stop)', text: d.lastError }) : null),
      h('div', { class: 'form-grid' },
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'drv-mode', text: 'Metode koneksi' }), modeSel),
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'drv-folder', text: 'ID folder Google Drive' }), h('input', { class: 'input mono', id: 'drv-folder', value: d.folderId || '', placeholder: 'contoh: 1AbC…' }))),
      paneScript, paneOauth, paneSa,
      h('div', { class: 'banner info', style: 'margin:4px 0 16px' }, icon('key'), h('div', null, h('strong', { text: 'Soal keamanan' }), 'Kunci JSON yang ditempel di sini dikirim ke server dan disimpan di sana. Lebih aman disimpan sebagai Environment Variable di Vercel.')),
      msg,
      h('div', { style: 'display:flex;justify-content:flex-end' }, save)));
}

function gwFacts() {
  const g = gw();
  const st = g.status || {};
  const lanes = st.lanes || {};
  const accounts = g.accounts || [];
  const loggedIn = accounts.filter((a) => a.has_cookies).length;
  const mock = st.driver?.driver === 'mock';
  const ram = lanes.free_ram_mb != null ? `${(Number(lanes.free_ram_mb) / 1024).toFixed(1).replace('.', ',')} GB` : '—';
  const f = (l, v, s) => h('div', { class: 'fact' }, h('dt', { text: l }), h('dd', null, v, s ? h('small', { text: s }) : null));
  return h('dl', { class: 'facts', style: 'margin-bottom:28px' },
    f('Penghubung', !g.reachable ? 'Mati' : mock ? 'Simulasi' : 'Aktif'),
    f('Akun login', String(loggedIn), `dari ${accounts.length}`),
    f('Memori bebas', lanes.emergency_low_ram ? 'Penuh' : ram),
    f('Aktivitas 24 jam', String(g.stats?.total ?? 0), g.stats?.errors ? `· ${g.stats.errors} gagal` : ''));
}

function setAccounts() {
  const g = gw();
  const accounts = g.accounts || [];
  return h('div', null,
    h('div', { class: 'section-head' }, h('h2', { text: 'Akun Muse' }), btn('Tambah akun', { cls: 'btn-sm', ic: 'plus', onClick: () => accountDialog(null) })),
    gwFacts(),
    !g.reachable ? h('div', { class: 'banner bad', style: 'margin-bottom:16px' }, icon('alert'), h('div', null, h('strong', { text: 'Penghubung tidak menjawab' }), 'Data di bawah bisa jadi sudah lama.')) : null,
    accounts.length ? h('div', { class: 'panel stack-list' }, accounts.map((a) => {
      const label = a.enabled === false ? ['Nonaktif', ''] : a.status === 'invalid' ? ['Perlu login ulang', 'stop'] : a.status === 'cooling' ? ['Istirahat sebentar', 'pause'] : !a.has_cookies ? ['Belum login', 'pause'] : ['Aktif', 'run'];
      return h('div', { class: 'stack-item' },
        h('div', { class: 'stack-top' }, h('span', { class: 'stack-title', text: a.label || a.id }), pill(label[0], label[1])),
        h('div', { class: 'tags' },
          pill(`Dikerjakan ${a.busy || 0} · antre ${a.queued || 0} · maks ${a.cap || 2}`),
          a.lanes?.warm_reduced ? pill('Dibatasi 1 tugas agar stabil', 'pause') : null),
        a.last_error ? h('p', { class: 'small', style: 'margin-top:10px;color:var(--stop)', text: `Kendala terakhir: ${a.last_error}` }) : null,
        h('div', { class: 'btn-row' },
          btn(a.has_cookies ? 'Perbarui login' : 'Hubungkan login', { cls: 'btn-sm btn-primary', ic: 'key', onClick: () => accountDialog(a) }),
          btn('Cek sisa kuota', { cls: 'btn-sm', onClick: async (e) => { e.currentTarget.disabled = true; try { await gwAction('account_action', { id: a.id, op: 'quota' }); await refresh({ silent: true }); toast(`Kuota ${a.label || a.id} diperbarui.`); } catch (err) { toastErr(err); } } }),
          btn('Segarkan', { cls: 'btn-sm btn-ghost', onClick: async (e) => { e.currentTarget.disabled = true; try { await gwAction('account_action', { id: a.id, op: 'reset' }); await refresh({ silent: true }); toast(`Akun ${a.label || a.id} disegarkan.`); } catch (err) { toastErr(err); } } })));
    })) : h('div', { class: 'panel' }, emptyState('key', 'Belum ada akun Muse', 'Tambahkan akun muse.ai supaya chat langsung dan tugas latar belakang bisa dipakai.')));
}

function accountDialog(existing) {
  return openDialog({
    title: existing ? `Login ${existing.label || existing.id}` : 'Tambah akun Muse',
    body: (b) => b.append(
      h('div', { class: 'banner info', style: 'margin-bottom:16px' }, icon('key'), h('div', null,
        h('strong', { text: 'Cara mengambil login dari muse.ai' }),
        h('ol', { style: 'margin:6px 0 0;padding-left:18px' },
          h('li', { text: 'Di Chrome yang sudah login ke akun Muse ini, pasang ekstensi Cookie-Editor.' }),
          h('li', { text: 'Buka muse.ai, klik ikon Cookie-Editor, lalu tekan Export.' }),
          h('li', { text: 'Tempel hasilnya di kotak bawah, lalu Simpan.' })))),
      h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'acc-l', text: 'Nama akun' }), h('input', { class: 'input', id: 'acc-l', value: existing?.label || '', placeholder: 'contoh: Print & Pose' })),
      h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'acc-c', text: 'Hasil export cookie' }), h('textarea', { class: 'textarea mono', id: 'acc-c', rows: 4, spellcheck: 'false', placeholder: 'Tempel di sini…' }),
        h('span', { class: 'field-hint', text: 'Cookie sama berharganya dengan password. Jangan bagikan ke siapa pun.' }))),
    actions: [
      { label: 'Batal', cls: 'btn-ghost', value: false },
      { label: 'Simpan login', cls: 'btn-primary', ic: 'check', onClick: async (b) => {
        const label = b.querySelector('#acc-l').value.trim();
        const cookies = b.querySelector('#acc-c').value.trim();
        if (!label) throw new Error('Nama akun wajib diisi.');
        if (!existing && !cookies) throw new Error('Tempel hasil export cookie dulu.');
        await gwAction('account_save', { id: existing?.id || null, label, cookies, enabled: true });
        await refresh({ silent: true });
        toast('Login akun Muse tersimpan.');
      } },
    ],
  });
}

function setBrands() {
  const g = gw();
  const combos = g.combos || [];
  return h('div', null,
    h('div', { class: 'section-head' }, h('h2', { text: 'Jalur brand' }), btn('Tambah jalur', { cls: 'btn-sm', ic: 'plus', onClick: () => comboDialog(null) })),
    h('p', { class: 'muted', style: 'margin-bottom:16px', text: 'Tiap brand punya jalur obrolan sendiri supaya konteks pekerjaan tidak tercampur antar usaha.' }),
    combos.length ? h('div', { class: 'panel stack-list' }, combos.map((c) => {
      const pct = c.weekly_used_pct != null ? Math.min(100, Number(c.weekly_used_pct)) : null;
      return h('div', { class: 'stack-item' },
        h('div', { class: 'stack-top' },
          h('div', null, h('div', { class: 'stack-title', text: friendlyBrand(c.name) }), h('div', { class: 'small faint', text: `${KIND_DISPLAY[c.kind] || c.kind || ''} · ${STRATEGY_DISPLAY[c.strategy] || c.strategy || ''}` })),
          h('span', { class: 'small muted', text: `${c.requests_24h || 0} aktivitas hari ini` })),
        h('div', { class: 'quota' },
          h('div', { class: 'quota-bar', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct ?? 0, 'aria-label': 'Kuota mingguan terpakai' },
            h('span', { class: pct >= 95 ? 'full' : pct >= 75 ? 'hi' : '', style: `width:${pct ?? 0}%` })),
          h('div', { class: 'small faint', style: 'margin-top:6px', text: pct != null ? `Kuota mingguan terpakai ${pct}%` : 'Kuota belum dicek' })),
        c.warning ? h('p', { class: 'small', style: 'margin-top:8px;color:var(--pause)', text: 'Mode ini memakai semua akun sekaligus, jadi kuota semua akun ikut terpotong.' }) : null,
        (c.members || []).length ? h('div', { class: 'tags' }, c.members.map((m) => pill(`${m.label}${m.has_cookies ? '' : ' · belum login'}`, m.has_cookies ? 'run' : 'pause'))) : null,
        h('div', { class: 'btn-row' },
          (c.kind || 'chat') === 'chat' ? btn('Chat', { cls: 'btn-sm', ic: 'bolt', onClick: () => { UI.compose.mode = 'live'; UI.compose.target = c.name; go('masuk/kirim'); } }) : null,
          btn('Atur', { cls: 'btn-sm btn-ghost', onClick: () => comboDialog(c) }),
          !PROTECTED_COMBOS.includes(c.name) ? btn('Hapus', { cls: 'btn-sm btn-ghost btn-danger', ic: 'trash', onClick: async () => {
            const ok = await confirmDialog({ title: `Hapus jalur ${friendlyBrand(c.name)}?`, text: 'Akun Muse di dalamnya tetap aman dan tidak ikut terhapus.', confirmLabel: 'Ya, hapus', danger: true });
            if (!ok) return;
            try { await gwAction('combo_delete', { id: c.id }); await refresh({ silent: true }); toast('Jalur dihapus.'); } catch (err) { toastErr(err); }
          } }) : null));
    })) : h('div', { class: 'panel' }, emptyState('link', 'Belum ada jalur brand', g.reachable ? 'Tambahkan jalur untuk tiap usaha.' : 'Penghubung Muse belum menjawab.')));
}

function comboDialog(existing) {
  const accounts = gw().accounts || [];
  return openDialog({
    title: existing ? `Atur jalur ${friendlyBrand(existing.name)}` : 'Tambah jalur brand',
    body: (b) => {
      const strat = h('select', { class: 'select', id: 'cb-s' }, [
        ['affinity', 'Satu akun tetap — percakapan nyambung (disarankan)'],
        ['round_robin', 'Bergantian — bagi rata ke beberapa akun'],
        ['lru', 'Akun paling senggang'],
        ['fusion', 'Semua akun sekaligus — cepat, tapi boros kuota'],
      ].map(([v, l]) => h('option', { value: v, selected: (existing?.strategy || 'affinity') === v, text: l })));
      const warn = h('label', { class: 'check', hidden: strat.value !== 'fusion' }, h('input', { type: 'checkbox', id: 'cb-f', checked: existing?.strategy === 'fusion' }), 'Saya paham kuota semua akun yang dicentang akan ikut terpotong.');
      strat.addEventListener('change', () => { warn.hidden = strat.value !== 'fusion'; });
      b.append(
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'cb-n', text: 'Kode jalur' }), h('input', { class: 'input mono', id: 'cb-n', value: existing?.name || '', placeholder: 'contoh: admin-dj', readOnly: !!existing && PROTECTED_COMBOS.includes(existing.name) })),
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'cb-s', text: 'Cara membagi kerja ke akun' }), strat),
        h('fieldset', { class: 'field', style: 'border:0;padding:0;margin:0 0 16px' }, h('legend', { class: 'field-label', text: 'Akun yang dipakai' }),
          accounts.length ? accounts.map((a) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'cb-acc', value: a.id, checked: existing ? (existing.account_ids || []).includes(a.id) : false }), `${a.label || a.id}${a.has_cookies ? '' : ' (belum login)'}`))
            : h('p', { class: 'small faint', text: 'Belum ada akun. Tambahkan di bagian Akun Muse.' })),
        warn);
    },
    actions: [
      { label: 'Batal', cls: 'btn-ghost', value: false },
      { label: 'Simpan', cls: 'btn-primary', ic: 'check', onClick: async (b) => {
        const name = b.querySelector('#cb-n').value.trim();
        const strategy = b.querySelector('#cb-s').value;
        const fusionOk = b.querySelector('#cb-f').checked;
        if (!name) throw new Error('Kode jalur wajib diisi.');
        if (strategy === 'fusion' && !fusionOk) throw new Error('Centang pernyataan kuota untuk memakai mode "Semua akun sekaligus".');
        await gwAction('combo_save', {
          id: existing?.id || null, name, strategy, kind: existing?.kind || 'chat',
          account_ids: [...b.querySelectorAll('input[name=cb-acc]:checked')].map((x) => x.value),
          allow_fusion: fusionOk,
        });
        await refresh({ silent: true });
        toast('Jalur brand tersimpan.');
      } },
    ],
  });
}

function setKeys() {
  const g = gw();
  const keys = g.keys || [];
  const rows = keys.length ? keys.map((k) => h('tr', null,
    h('td', { 'data-label': 'Pemegang' }, h('div', { style: 'font-weight:600', text: friendlyKey(k.name) }), k.note ? h('div', { class: 'small faint', text: k.note }) : null),
    h('td', { 'data-label': 'Kode', class: 'mono', text: `${k.prefix || ''}…` }),
    h('td', { 'data-label': 'Boleh akses' }, Array.isArray(k.allow) && k.allow.length ? h('div', { class: 'tags', style: 'margin:0' }, k.allow.map((m) => pill(friendlyBrand(m)))) : pill('Semua brand', 'info')),
    h('td', { 'data-label': 'Status' }, pill(k.revoked ? 'Dibekukan' : 'Aktif', k.revoked ? 'stop' : 'run')),
    h('td', { 'data-label': 'Hari ini', text: `${k.usage?.requests_24h || 0}×${k.usage?.errors_24h ? ` · ${k.usage.errors_24h} gagal` : ''}` }),
    h('td', { 'data-label': '' }, h('div', { style: 'display:flex;gap:4px;justify-content:flex-end' },
      btn('Ubah', { cls: 'btn-sm btn-ghost', onClick: () => keyDialog(k) }),
      btn(k.revoked ? 'Aktifkan' : 'Bekukan', { cls: `btn-sm btn-ghost${k.revoked ? '' : ' btn-danger'}`, onClick: async () => {
        if (!k.revoked) {
          const ok = await confirmDialog({ title: `Bekukan akses ${friendlyKey(k.name)}?`, text: 'Pemegang kode ini tidak bisa memakai Muse sampai diaktifkan lagi.', confirmLabel: 'Ya, bekukan', danger: true });
          if (!ok) return;
        }
        try { await gwAction('key_save', { id: k.id, revoked: !k.revoked }); await refresh({ silent: true }); toast(k.revoked ? 'Akses diaktifkan lagi.' : 'Akses dibekukan.'); } catch (err) { toastErr(err); }
      } }))))) : [h('tr', null, h('td', { class: 'empty-cell', colspan: 6, text: 'Belum ada akses tim.' }))];
  return h('div', null,
    h('div', { class: 'section-head' }, h('h2', { text: 'Akses tim' }), btn('Buat akses', { cls: 'btn-sm', ic: 'plus', onClick: () => keyDialog(null) })),
    h('p', { class: 'muted', style: 'margin-bottom:16px', text: 'Atur siapa yang boleh memakai Muse lewat penghubung, dan brand mana saja yang boleh mereka buka.' }),
    h('div', { class: 'panel table-wrap' }, h('table', { class: 'table stack' },
      h('thead', null, h('tr', null, ['Pemegang', 'Kode', 'Boleh akses', 'Status', 'Hari ini', ''].map((t) => h('th', { text: t })))),
      h('tbody', null, rows))));
}

function keyDialog(existing) {
  const brands = (gw().combos || []).length ? gw().combos.map((c) => ({ val: c.name, label: friendlyBrand(c.name) })) : PROTECTED_COMBOS.map((v) => ({ val: v, label: friendlyBrand(v) }));
  const allow = Array.isArray(existing?.allow) ? existing.allow : [];
  return openDialog({
    title: existing ? `Ubah akses ${friendlyKey(existing.name)}` : 'Buat akses baru',
    body: (b) => {
      const box = h('div', { style: 'padding-left:28px', hidden: !allow.length }, brands.map((br) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'k-b', value: br.val, checked: allow.includes(br.val) }), br.label)));
      const rAll = h('input', { type: 'radio', name: 'k-m', value: 'all', checked: !allow.length, onchange: () => { box.hidden = true; } });
      const rSub = h('input', { type: 'radio', name: 'k-m', value: 'custom', checked: !!allow.length, onchange: () => { box.hidden = false; } });
      b.append(
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'k-n', text: 'Nama pemegang' }), h('input', { class: 'input', id: 'k-n', value: existing?.name || '', placeholder: 'contoh: manajer-sales' })),
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'k-o', text: 'Keterangan (opsional)' }), h('input', { class: 'input', id: 'k-o', value: existing?.note || '', placeholder: 'contoh: hanya memantau Admin DJ' })),
        h('fieldset', { style: 'border:0;padding:0;margin:0' }, h('legend', { class: 'field-label', text: 'Brand yang boleh diakses' }),
          h('label', { class: 'check' }, rAll, 'Semua brand'), h('label', { class: 'check' }, rSub, 'Hanya brand tertentu'), box));
    },
    actions: [
      { label: 'Batal', cls: 'btn-ghost', value: false },
      { label: 'Simpan', cls: 'btn-primary', ic: 'check', onClick: async (b) => {
        const name = b.querySelector('#k-n').value.trim();
        if (!name) throw new Error('Nama pemegang wajib diisi.');
        const mode = b.querySelector('input[name=k-m]:checked')?.value || 'all';
        const list = mode === 'all' ? [] : [...b.querySelectorAll('input[name=k-b]:checked')].map((x) => x.value);
        if (mode === 'custom' && !list.length) throw new Error('Centang minimal satu brand, atau pilih "Semua brand".');
        const out = await gwAction('key_save', { id: existing?.id || null, name, note: b.querySelector('#k-o').value.trim(), allow: list });
        await refresh({ silent: true });
        if (out?.result?.api_key) setTimeout(() => showNewKey(out.result.api_key), 80);
        else toast('Hak akses diperbarui.');
      } },
    ],
  });
}

function showNewKey(key) {
  return openDialog({
    title: 'Simpan kode akses ini',
    body: (b) => {
      const inp = h('input', { class: 'input mono', readOnly: true, value: key, onclick: () => inp.select() });
      b.append(h('div', { class: 'banner', style: 'margin-bottom:14px' }, icon('alert'), h('div', null, 'Kode lengkap hanya ditampilkan sekali ini. Salin dan simpan di tempat aman sekarang.')), inp);
    },
    actions: [{ label: 'Salin & tutup', cls: 'btn-primary', ic: 'copy', onClick: async () => { await navigator.clipboard.writeText(key).catch(() => {}); toast('Kode akses disalin.'); } }],
  });
}

function friendlyPath(method, path) {
  const p = String(path || '');
  if (p.includes('/v1/chat/completions') || p.includes('/v1/responses')) return 'Chat langsung';
  if (p === '/v1/tasks' && method === 'POST') return 'Tugas baru';
  if (p.startsWith('/v1/tasks/') && method === 'DELETE') return 'Batalkan tugas';
  if (p.includes('/v1/images')) return 'Buat gambar';
  if (p.includes('/v1/videos')) return 'Buat video';
  if (p === '/v1/models') return 'Cek daftar brand';
  return `${method || ''} ${p}`.trim();
}

function setLog() {
  const g = gw();
  const keys = g.keys || [];
  const combos = g.combos || [];
  const accounts = g.accounts || [];
  const rows = UI.gwReqRows || g.requests || [];
  const F = UI.gwFilter;
  const mk = (id, label, opts, val) => {
    const s = h('select', { class: 'select', id, 'aria-label': label }, opts.map(([v, l]) => h('option', { value: v, selected: v === val, text: l })));
    return s;
  };
  const sKey = mk('lg-k', 'Pemegang akses', [['', 'Semua pemegang'], ...keys.map((k) => [k.id, friendlyKey(k.name)]), ['admin', 'Admin pengelola']], F.key);
  const sCombo = mk('lg-c', 'Brand', [['', 'Semua brand'], ...combos.map((c) => [c.name, friendlyBrand(c.name)])], F.combo);
  const sSt = mk('lg-s', 'Hasil', [['', 'Semua hasil'], ['2xx', 'Berhasil'], ['denied', 'Ditolak (tanpa izin brand)'], ['failed', 'Tugas gagal'], ['5xx', 'Gangguan koneksi']], F.status);
  const accName = (id) => (!id || id === 'anonymous' ? 'Simulasi' : accounts.find((a) => a.id === id)?.label || id);
  const apply = btn('Saring', { cls: 'btn-sm', ic: 'search', onClick: async (e) => {
    UI.gwFilter = { key: sKey.value, combo: sCombo.value, status: sSt.value };
    e.currentTarget.disabled = true;
    try {
      const out = await gwAction('filter_requests', { key_id: sKey.value, combo: sCombo.value, status: sSt.value });
      UI.gwReqRows = out?.result?.data || [];
      render();
    } catch (err) { toastErr(err); e.currentTarget.disabled = false; }
  } });
  const body = rows.length ? rows.map((r) => {
    const outcome = r.denied ? ['Ditolak', 'stop'] : r.status_code >= 200 && r.status_code < 300 ? ['Berhasil', 'run'] : [`Gagal (${r.status_code})`, 'stop'];
    return h('tr', null,
      h('td', { 'data-label': 'Jam', class: 'mono', text: new Date((r.ts || 0) * 1000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) }),
      h('td', { 'data-label': 'Aktivitas', text: friendlyPath(r.method, r.path) }),
      h('td', { 'data-label': 'Brand', text: friendlyBrand(r.combo || r.model) }),
      h('td', { 'data-label': 'Oleh', text: friendlyKey(r.key_name || r.key_id) }),
      h('td', { 'data-label': 'Akun', text: accName(r.account_id) }),
      h('td', { 'data-label': 'Hasil' }, pill(outcome[0], outcome[1])),
      h('td', { 'data-label': 'Waktu', class: 'mono', text: Number(r.latency_ms) >= 1000 ? `${(r.latency_ms / 1000).toFixed(1).replace('.', ',')} dtk` : `${r.latency_ms || 0} ms` }));
  }) : [h('tr', null, h('td', { class: 'empty-cell', colspan: 7, text: 'Belum ada aktivitas yang cocok.' }))];
  return h('div', null,
    h('div', { class: 'section-head' }, h('h2', { text: 'Log aktivitas penghubung' })),
    h('div', { class: 'toolbar' }, sKey, sCombo, sSt, apply, UI.gwReqRows ? btn('Hapus saringan', { cls: 'btn-sm btn-ghost', onClick: () => { UI.gwReqRows = null; UI.gwFilter = { key: '', combo: '', status: '' }; render(); } }) : null),
    h('div', { class: 'panel table-wrap' }, h('table', { class: 'table stack' },
      h('thead', null, h('tr', null, ['Jam', 'Aktivitas', 'Brand', 'Oleh', 'Akun', 'Hasil', 'Waktu'].map((t) => h('th', { text: t })))),
      h('tbody', null, body))));
}

function protocolText(a) {
  const folder = driveFolderUrl() || 'folder Google Drive campaign';
  return `Setiap jam (menit :00 WIB) dan sebelum mengirim campaign Sales/Marketing (Email/WhatsApp/Instagram), baca file \`/data/workspace/campaigns/${a.fileKey}.md\` di VM \`vps-dimsum\`. Jika status **PAUSED / HOLD** atau **STOPPED**, tahan pengiriman keluar sampai kembali **RUNNING**. Jika ada pembaruan Caption atau Image Campaign di Google Drive (${folder}), gunakan versi terbaru tersebut. Tetap kirim laporan \`SELESAI_${a.fileKey}_...\` dan \`RENCANA_${a.fileKey}_...\` ke \`/data/workspace/reports/\`.`;
}

function setProtocol() {
  return h('div', null,
    h('div', { class: 'section-head' }, h('h2', { text: 'Protokol Muse' })),
    h('p', { class: 'muted', style: 'margin-bottom:16px', text: 'Instruksi tetap yang ditempel ke tiap Muse supaya ia patuh pada status campaign di dashboard ini. Salin lalu tempel ke pengaturan Muse bila Muse baru dibuat ulang.' }),
    h('div', { class: 'panel stack-list' }, agents().map((a) => h('div', { class: 'stack-item' },
      h('div', { class: 'stack-top' }, h('div', { style: 'display:flex;gap:12px;align-items:center' }, h('span', { class: 'ava', text: initials(a.nama) }), h('div', null, h('div', { class: 'stack-title', text: a.nama }), h('div', { class: 'small faint mono', text: `${a.fileKey || a.id}.md` }))),
        btn('Salin protokol', { cls: 'btn-sm', ic: 'copy', onClick: () => navigator.clipboard.writeText(protocolText(a)).then(() => toast(`Protokol ${a.nama} disalin.`)) }))))));
}

function setTheme() {
  const cur = localStorage.getItem('rkm_theme') || 'system';
  return h('div', null,
    h('div', { class: 'section-head' }, h('h2', { text: 'Tampilan' })),
    h('div', { class: 'panel panel-pad' },
      h('p', { class: 'field-label', text: 'Tema' }),
      h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Tema' }, [['light', 'Terang', 'sun'], ['dark', 'Gelap', 'moon'], ['system', 'Ikuti perangkat', 'monitor']].map(([v, l, ic]) =>
        h('button', { type: 'button', role: 'radio', 'aria-checked': String(cur === v), onclick: () => { applyTheme(v); render(); } }, icon(ic, 'ic-sm'), l))),
      h('p', { class: 'note' }, icon('clock'), `Data disinkronkan otomatis tiap ${CFG.POLL_MS / 1000} detik selama halaman terbuka.`),
      DEMO ? h('div', { class: 'banner info', style: 'margin-top:16px' }, icon('alert'), h('div', null, h('strong', { text: 'Mode demo aktif' }), 'Semua data contoh dan tidak ada yang dikirim ke server.')) : null));
}

/* ---------------- Mulai ---------------- */

(async function init() {
  if (!location.hash) history.replaceState(null, '', '#/beranda');
  try {
    const auth = await api('/api/auth/check');
    if (auth.authenticated) {
      showApp();
      route();
      await refresh({ silent: true });
    } else showLogin();
  } catch {
    showLogin();
  }
})();
