/* =========================================================
   Mode demo: meniru /api/* di browser dengan data contoh.
   Aktif hanya bila URL memuat ?demo. Tidak ada yang dikirim ke server.
   ========================================================= */

const now = Date.now();
const ago = (min) => new Date(now - min * 60_000).toISOString();

function swatch(label, hue) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 55% 62%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 60% 42%)"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><circle cx="310" cy="80" r="38" fill="rgba(255,255,255,.35)"/><path d="M0 240 120 150l90 70 70-50 120 90H0z" fill="rgba(0,0,0,.18)"/><text x="28" y="270" font-family="Arial, sans-serif" font-size="28" font-weight="700" fill="#fff">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const AG = [
  ['admindj', 'Admin DJ', 'ADMINDJ', 'running', 'Kelas DJ akhir pekan dibuka lagi! Slot terbatas 8 orang per batch. Balas pesan ini untuk jadwal.', 'm1', 12],
  ['jingle', 'Bikin Jingle', 'JINGLE', 'running', 'Jingle 30 detik untuk brand Anda, revisi sampai cocok. Promo Desember: gratis voice over.', 'm2', 25],
  ['indovoiceover', 'Indovoiceover', 'INDOVOICEOVER', 'paused', '', null, 70],
  ['printpose', 'Print & Pose', 'PRINTPOSE', 'running', 'Photobooth untuk acara kantor akhir tahun, cetak instan dan template custom.', 'm3', 8],
  ['instadeck', 'Instadeck', 'INSTADECK', 'stopped', 'Template pitch deck siap pakai untuk UMKM.', null, 190],
  ['fluxy', 'Fluxy', 'FLUXY', 'running', '', null, 40],
];

const state = {
  agents: AG.map(([id, nama, fileKey, status, caption, mediaId, seen], i) => ({
    id, nama, fileKey, prefix: id, code: `MUSE-0${i + 1}`, divisi: 'Pekerja', peran: 'Sales & Marketing',
    lastSeenAt: ago(seen),
    campaign: { agentId: id, status, caption, mediaId, channels: i === 4 ? ['Email'] : ['WhatsApp', 'Email', 'Instagram'].slice(0, i % 2 ? 2 : 3), updatedAt: ago(seen * 3) },
  })),
  media: [
    { id: 'm1', fileName: 'kelas-dj-weekend.jpg', mimeType: 'image/jpeg', size: 482113, width: 1080, height: 1350, createdAt: ago(60 * 26), driveStatus: 'synced', driveViewUrl: '#', previewUrl: swatch('Kelas DJ', 260) },
    { id: 'm2', fileName: 'promo-jingle-desember.png', mimeType: 'image/png', size: 911022, width: 1080, height: 1080, createdAt: ago(60 * 50), driveStatus: 'synced', driveViewUrl: '#', previewUrl: swatch('Jingle', 20) },
    { id: 'm3', fileName: 'photobooth-kantor.jpg', mimeType: 'image/jpeg', size: 640400, width: 1200, height: 900, createdAt: ago(60 * 5), driveStatus: 'pending', previewUrl: swatch('Photobooth', 160) },
    { id: 'm4', fileName: 'deck-umkm-cover.png', mimeType: 'image/png', size: 300120, width: 1600, height: 900, createdAt: ago(60 * 80), driveStatus: 'synced', driveViewUrl: '#', previewUrl: swatch('Pitch deck', 300) },
  ],
  reports: [
    { name: 'SELESAI_ADMINDJ_2026-12-21.md', size: 2100, updatedAt: ago(90), preview: 'Terkirim 42 email dan 18 WhatsApp ke leads kelas DJ.\nBalasan masuk: 6 (3 minta jadwal, 2 tanya harga, 1 tidak tertarik).\nStok leads tersisa: 214 di sheet utama.' },
    { name: 'RENCANA_ADMINDJ_2026-12-22.md', size: 900, updatedAt: ago(80), preview: 'Besok: follow-up 6 balasan, kirim batch baru 40 email pukul 09.00.' },
    { name: 'SELESAI_JINGLE_2026-12-21.md', size: 1800, updatedAt: ago(200), preview: 'Terkirim 30 email ke agensi iklan. 2 minta contoh portofolio.' },
    { name: 'SELESAI_PRINTPOSE_2026-12-21.md', size: 1500, updatedAt: ago(300), preview: 'Terkirim 25 WhatsApp ke HRD perusahaan. 4 balasan positif, 1 minta penawaran resmi.' },
    { name: 'RENCANA_FLUXY_2026-12-22.md', size: 700, updatedAt: ago(30), preview: 'Menyiapkan caption baru karena caption campaign masih kosong.' },
  ],
  results: [],
  activity: [
    { text: 'Campaign Indovoiceover dijeda dari dashboard', at: ago(70) },
    { text: 'Gambar campaign Print & Pose diganti: photobooth-kantor.jpg', at: ago(300) },
    { text: 'Caption Bikin Jingle diperbarui', at: ago(60 * 20) },
  ],
  kanbanMd: '# KANBAN\n\n## Sedang dikerjakan\n- [ ] Admin DJ — follow-up 6 balasan\n- [ ] Fluxy — siapkan caption baru\n\n## Selesai hari ini\n- [x] Print & Pose — batch WA HRD\n- [x] Bikin Jingle — batch email agensi',
  control: {
    questions: [
      { name: 'printpose-2026-12-22-harga-khusus.md', size: 820, updatedAt: ago(18), preview: 'Klien PT Sinar Jaya minta harga khusus photobooth untuk 3 acara (Jan–Mar).\n\nRekomendasi Muse: beri diskon 12% bila kontrak 3 acara sekaligus dan DP 30%.\n\nSetujui rekomendasi ini?' },
      { name: 'admindj-2026-12-22-balasan-klien.md', size: 610, updatedAt: ago(55), preview: 'Draf balasan untuk calon murid yang tanya cicilan:\n\n"Halo Kak, kelas DJ bisa dicicil 2x tanpa bunga. Pembayaran pertama saat daftar, kedua di pertemuan ke-4."\n\nBoleh dikirim?' },
    ],
    answeredQuestions: [
      { name: 'jingle-2026-12-20-revisi.md', updatedAt: ago(60 * 30), preview: 'Klien minta revisi ke-4 gratis. Disetujui satu kali lagi.' },
    ],
    chatReplies: [
      { name: 'admindj-2026-12-22.reply.md', updatedAt: ago(40), preview: 'Laporan hari ini: 42 email dan 18 WhatsApp terkirim. Tidak ada kendala. Sisa leads 214.' },
      { name: 'fluxy-2026-12-22.reply.md', updatedAt: ago(120), preview: 'Siap. Caption baru akan saya ajukan lewat permintaan persetujuan sebelum jam 15.00.' },
    ],
    inboxTasks: [{ name: 'fluxy-caption-baru.md' }],
    inProgressTasks: [{ name: 'admindj-followup-balasan.md' }],
    waOutbox: { queued: 3, sent: 41, failed: 2 },
  },
  drive: { configured: true, mode: 'apps_script', folderId: 'DEMO-FOLDER-ID', pendingSyncCount: 1, lastTestedAt: ago(60 * 24), appsScriptTemplate: 'function doPost(e) {\n  // contoh kode Apps Script (mode demo)\n}' },
  vm: { disk: { availBytes: 14.9 * 1024 ** 3 } },
  gateway: {
    reachable: true,
    status: { driver: { driver: 'browser' }, lanes: { free_ram_mb: 2900, max_lanes: 4 } },
    stats: { total: 37, errors: 1 },
    combos: [
      { id: 'c1', name: 'admin-dj', kind: 'chat', strategy: 'affinity', weekly_used_pct: 42, requests_24h: 9, account_ids: ['acc_admin_dj'], members: [{ label: 'Admin DJ', has_cookies: true }] },
      { id: 'c2', name: 'bikin-jingle', kind: 'chat', strategy: 'affinity', weekly_used_pct: 81, requests_24h: 14, account_ids: ['acc_bikin_jingle'], members: [{ label: 'Bikin Jingle', has_cookies: true }] },
      { id: 'c3', name: 'print-pose', kind: 'chat', strategy: 'affinity', weekly_used_pct: null, requests_24h: 0, account_ids: ['acc_print_pose'], members: [{ label: 'Print & Pose', has_cookies: false }] },
      { id: 'c4', name: 'muse-image', kind: 'image', strategy: 'round_robin', weekly_used_pct: 20, requests_24h: 2, account_ids: ['acc_admin_dj', 'acc_bikin_jingle'], members: [{ label: 'Admin DJ', has_cookies: true }, { label: 'Bikin Jingle', has_cookies: true }] },
    ],
    accounts: [
      { id: 'acc_admin_dj', label: 'Admin DJ', enabled: true, status: 'active', has_cookies: true, busy: 1, queued: 0, cap: 2 },
      { id: 'acc_bikin_jingle', label: 'Bikin Jingle', enabled: true, status: 'cooling', has_cookies: true, busy: 0, queued: 1, cap: 2, lanes: { warm_reduced: true } },
      { id: 'acc_print_pose', label: 'Print & Pose', enabled: true, status: 'invalid', has_cookies: false, busy: 0, queued: 0, cap: 2, last_error: 'Sesi login kedaluwarsa' },
    ],
    keys: [
      { id: 'k1', name: 'dashdimsum-dashboard', prefix: 'sk_dash', allow: [], revoked: false, usage: { requests_24h: 28, errors_24h: 0 } },
      { id: 'k2', name: 'coo', note: 'Memantau Print & Pose', prefix: 'sk_coo1', allow: ['print-pose'], revoked: false, usage: { requests_24h: 3, errors_24h: 1 } },
    ],
    tasks: [
      { id: 'task_9f31ab02', model: 'muse-image', kind: 'image', status: 'succeeded', duration_sec: 48.2, url: '#', webhook_url: 'x', webhook_status: 'delivered' },
      { id: 'task_77de10c4', model: 'admin-dj', kind: 'chat', status: 'running' },
      { id: 'task_12aa9e7f', model: 'print-pose', kind: 'chat', status: 'failed', text: 'Akun belum login' },
    ],
    requests: [
      { ts: now / 1000 - 600, method: 'POST', path: '/v1/chat/completions', combo: 'admin-dj', key_name: 'dashdimsum-dashboard', account_id: 'acc_admin_dj', status_code: 200, latency_ms: 4200 },
      { ts: now / 1000 - 1800, method: 'POST', path: '/v1/tasks', combo: 'print-pose', key_name: 'coo', account_id: 'acc_print_pose', status_code: 502, latency_ms: 900 },
      { ts: now / 1000 - 3600, method: 'POST', path: '/v1/chat/completions', combo: 'bikin-jingle', key_name: 'coo', denied: true, status_code: 403, latency_ms: 12 },
    ],
    events: [{ model: 'muse-image', status: 'succeeded', receivedAt: ago(35) }],
  },
};

let authed = sessionStorage.getItem('demo_auth') === '1';
const staged = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const nameOf = (id) => state.agents.find((a) => a.id === id)?.nama || id;
const log = (text) => state.activity.unshift({ text, at: new Date().toISOString() });

const realFetch = window.fetch.bind(window);

window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);
  await wait(180 + Math.random() * 220);
  const p = url.pathname;
  const method = (init.method || 'GET').toUpperCase();
  let body = {};
  if (typeof init.body === 'string') { try { body = JSON.parse(init.body); } catch { body = {}; } }

  if (p === '/api/auth/check') return json({ authenticated: authed });
  if (p === '/api/auth/login') {
    if (!body.password) return json({ error: 'Password wajib diisi.' }, 400);
    authed = true; sessionStorage.setItem('demo_auth', '1');
    return json({ ok: true });
  }
  if (p === '/api/auth/logout') { authed = false; sessionStorage.removeItem('demo_auth'); return json({ ok: true }); }
  if (!authed) return json({ error: 'Sesi berakhir. Silakan login kembali.' }, 401);

  if (p === '/api/state') return json(structuredClone(state));

  if (p.startsWith('/api/campaigns/') && method === 'PATCH') {
    const id = decodeURIComponent(p.split('/').pop());
    const targets = id === 'all' ? state.agents : state.agents.filter((a) => a.id === id);
    targets.forEach((a) => {
      a.campaign = { ...a.campaign, ...body, updatedAt: new Date().toISOString() };
    });
    if (body.status) log(`Campaign ${id === 'all' ? 'semua Muse' : nameOf(id)} → ${body.status}`);
    else log(`Campaign ${id === 'all' ? 'semua Muse' : nameOf(id)} diperbarui`);
    return json({ ok: true });
  }

  if (p === '/api/control/answer') {
    state.control.questions = state.control.questions.filter((q) => q.name !== body.questionFile);
    state.control.answeredQuestions.unshift({ name: body.questionFile, updatedAt: new Date().toISOString(), preview: body.answerText });
    return json({ ok: true, agent: nameOf(body.agentId), taskName: 'answer.md' });
  }
  if (p === '/api/control/send') {
    state.control.inboxTasks.push({ name: `${body.targetId}-${body.mode}-${Date.now()}.md` });
    return json({ ok: true, targetLabel: body.targetId === 'all' ? 'semua Muse' : nameOf(body.targetId), gatewayNudged: [] });
  }
  if (p === '/api/control/browser-approvals') {
    if (method === 'GET') return json({ cards: [{ tabId: 1, cardIndex: 0, url: 'muse.ai/chat/admin-dj', text: 'Muse ingin mengirim 40 email batch baru. Lanjutkan?' }] });
    return json({ ok: true, clicked: body.decision === 'approve' ? 'Approve' : 'Deny' });
  }

  if (p === '/api/media/init') {
    const id = `m${Date.now()}`;
    return json({ strategy: 'vm_stage', mediaId: id, storedName: `${id}-${body.fileName}`, localPath: `/data/workspace/media/${id}` });
  }
  if (p === '/api/media/stage') {
    const key = url.searchParams.get('storedName');
    (staged[key] ||= []).push(init.body);
    return json({ ok: true });
  }
  if (p === '/api/media/finalize') {
    const blob = new Blob(staged[body.storedName] || [], { type: body.mimeType });
    const m = { id: body.mediaId, fileName: body.fileName, mimeType: body.mimeType, size: body.size, width: body.width, height: body.height, createdAt: new Date().toISOString(), driveStatus: 'pending', previewUrl: URL.createObjectURL(blob) };
    state.media.unshift(m);
    state.drive.pendingSyncCount += 1;
    return json({ media: m });
  }
  if (p === '/api/drive/sync') {
    const n = state.drive.pendingSyncCount;
    state.media.forEach((m) => { m.driveStatus = 'synced'; m.driveViewUrl ||= '#'; });
    state.drive.pendingSyncCount = 0;
    return json({ synced: n, totalPending: n });
  }
  if (p === '/api/drive/config') {
    state.drive = { ...state.drive, configured: true, mode: body.mode, folderId: body.folderId, lastTestedAt: new Date().toISOString(), lastError: null };
    return json({ ok: true, folderName: 'Campaign (demo)' });
  }

  if (p === '/api/gateway/action') {
    const g = state.gateway;
    switch (body.action) {
      case 'chat_brand':
        await wait(900);
        return json({ result: { choices: [{ message: { content: `(Demo) Balasan dari ${body.model}:\n\nBaik, berikut 3 ide caption:\n1. Akhir tahun, saatnya tampil beda.\n2. Slot terbatas, amankan sekarang.\n3. Tanya dulu, gratis konsultasi.` } }] } });
      case 'submit_task':
        g.tasks.unshift({ id: `task_${Math.random().toString(16).slice(2, 10)}`, model: body.model, kind: body.model === 'muse-image' ? 'image' : body.model === 'muse-video' ? 'video' : 'chat', status: 'queued' });
        return json({ result: { ok: true } });
      case 'cancel_task':
        g.tasks.forEach((t) => { if (t.id === body.id) t.status = 'cancelled'; });
        return json({ result: { ok: true } });
      case 'account_save': {
        const ex = g.accounts.find((a) => a.id === body.id);
        if (ex) Object.assign(ex, { label: body.label, has_cookies: ex.has_cookies || !!body.cookies, status: 'active', last_error: null });
        else g.accounts.push({ id: `acc_${Date.now()}`, label: body.label, enabled: true, status: 'active', has_cookies: !!body.cookies, busy: 0, queued: 0, cap: 2 });
        return json({ result: { ok: true } });
      }
      case 'account_action': return json({ result: { ok: true } });
      case 'combo_save': {
        const ex = g.combos.find((c) => c.id === body.id);
        const members = body.account_ids.map((id) => { const a = g.accounts.find((x) => x.id === id); return { label: a?.label || id, has_cookies: !!a?.has_cookies }; });
        if (ex) Object.assign(ex, { strategy: body.strategy, account_ids: body.account_ids, members, warning: body.strategy === 'fusion' });
        else g.combos.push({ id: `c${Date.now()}`, name: body.name, kind: body.kind, strategy: body.strategy, account_ids: body.account_ids, members, requests_24h: 0 });
        return json({ result: { ok: true } });
      }
      case 'combo_delete': g.combos = g.combos.filter((c) => c.id !== body.id); return json({ result: { ok: true } });
      case 'key_save': {
        const ex = g.keys.find((k) => k.id === body.id);
        if (ex) { Object.assign(ex, Object.fromEntries(Object.entries(body).filter(([k]) => k !== 'action' && k !== 'id'))); return json({ result: { ok: true } }); }
        g.keys.push({ id: `k${Date.now()}`, name: body.name, note: body.note, allow: body.allow, prefix: 'sk_new', revoked: false, usage: { requests_24h: 0, errors_24h: 0 } });
        return json({ result: { ok: true, api_key: 'sk_demo_' + Math.random().toString(36).slice(2, 18) } });
      }
      case 'filter_requests':
        return json({ result: { data: g.requests.filter((r) => (!body.combo || r.combo === body.combo) && (!body.status || (body.status === 'denied' ? r.denied : body.status === '2xx' ? r.status_code < 300 : r.status_code >= 500))) } });
      default: return json({ error: `Aksi ${body.action} tidak dikenal (demo)` }, 400);
    }
  }
  return json({ error: `Endpoint ${p} belum ada di mode demo` }, 404);
};

console.info('[demo] Mode demo aktif: /api/* ditiru di browser.');
