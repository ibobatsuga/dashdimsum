const GDRIVE_FOLDER_URL = 'https://drive.google.com/drive/folders/13gd4ud4YdFth9FLFZaPjwztvewQ4PSlP';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
};
const svgIcon = (name, style = '') => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'i');
  if (style) s.setAttribute('style', style);
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', `#i-${name}`);
  s.append(u);
  return s;
};

const STAGE_LABEL = {
  inbox: 'Inbox',
  'in-progress': 'Dikerjakan',
  done: 'Selesai',
  cancelled: 'Dibatalkan',
};

const STATE = {
  agents: [],
  tasks: [],
  media: [],
  results: [],
  reports: [],
  kanbanMd: '',
  activity: [],
  drive: null,
  vm: null,
  selectedAgent: 'kalcer',
  acTab: 'all',
  currentView: 'overview',
};

let pendingTaskFiles = [];
let editingMediaIds = [];

// ---------------- Utilities ----------------

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    t.hidden = true;
  }, 3600);
}

function setMsg(node, text, kind = '') {
  node.textContent = text || '';
  node.className = 'msg' + (kind ? ` ${kind}` : '');
}

function fmtDT(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function fmtDate(d) {
  if (!d) return 'Tanpa batas';
  try {
    return new Date(d + 'T00:00:00').toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return d;
  }
}

function fmtSize(n) {
  const b = Number(n || 0);
  if (b >= 1073741824) return (b / 1073741824).toFixed(1) + ' GB';
  if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
  return Math.max(1, Math.round(b / 1024)) + ' KB';
}

function initials(name) {
  return String(name || 'M')
    .split(/[\s&]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function agentById(id) {
  if (id === 'all') {
    return {
      id: 'all',
      code: 'ALL-4',
      nama: 'Semua Muse (4 Agent)',
      jenis: 'Tim Gabungan',
      divisi: 'Seluruh Unit',
      peran: 'ADMIN DJ KALCER · Bikin Jingle · Indovoiceover · Print & Pose',
      warna: '#4d7ce0',
    };
  }
  return STATE.agents.find((a) => a.id === id) || STATE.agents[0] || { id, code: 'MUSE', nama: id, jenis: 'Muse', divisi: 'Operasi', peran: '', warna: '#4d7ce0' };
}

async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.json);
  }
  const res = await fetch(path, { credentials: 'same-origin', ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.includes('/api/auth/')) {
    showLogin();
    throw new Error('Sesi habis, silakan login kembali.');
  }
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status})`);
  }
  return data;
}

// ---------------- Theme ----------------

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('dcc_theme', theme);
  $('btn-theme-dark').classList.toggle('theme-active', theme === 'dark');
  $('btn-theme-light').classList.toggle('theme-active', theme === 'light');
}
$('btn-theme-dark').addEventListener('click', () => applyTheme('dark'));
$('btn-theme-light').addEventListener('click', () => applyTheme('light'));
applyTheme(localStorage.getItem('dcc_theme') || 'light');

// ---------------- Auth ----------------

function showLogin() {
  $('view-app').hidden = true;
  $('view-login').hidden = false;
  setTimeout(() => $('login-password').focus(), 40);
}

function showApp() {
  $('view-login').hidden = true;
  $('view-app').hidden = false;
}

$('btn-pw-eye').addEventListener('click', () => {
  const inp = $('login-password');
  inp.type = inp.type === 'password' ? 'text' : 'password';
});

$('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('btn-login');
  btn.disabled = true;
  setMsg($('login-msg'), 'Memverifikasi akses...');
  try {
    await api('/api/auth/login', { method: 'POST', json: { password: $('login-password').value } });
    $('login-password').value = '';
    setMsg($('login-msg'), '');
    showApp();
    await refreshState();
  } catch (err) {
    setMsg($('login-msg'), err.message, 'err');
  } finally {
    btn.disabled = false;
  }
});

$('btn-logout').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  showLogin();
});

// ---------------- Navigation ----------------

const VIEW_TITLES = {
  overview: 'Command Overview',
  tugas: 'Manajemen Tugas & Kanban',
  media: 'Media Klien & Google Drive VPS-DIMSUM',
  laporan: 'Hasil Kerja & Laporan Muse',
  tim: 'Direktori 4 Muse (vps-dimsum)',
};

function switchView(view) {
  if (!VIEW_TITLES[view]) view = 'overview';
  STATE.currentView = view;
  Object.keys(VIEW_TITLES).forEach((v) => {
    $(`sec-${v}`).hidden = v !== view;
  });
  document.querySelectorAll('[data-view]').forEach((b) => {
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('page-title').textContent = VIEW_TITLES[view];
  history.replaceState(null, '', `#${view}`);
  if (view === 'overview') requestAnimationFrame(renderOverviewChart);
}

document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.goto)));

// ---------------- State Load & Render ----------------

async function refreshState(silent = false) {
  const btn = $('btn-refresh');
  btn.disabled = true;
  try {
    const data = await api('/api/state');
    Object.assign(STATE, data);
    populateSelects();
    renderAll();
    if (!silent) toast('Tersinkron dengan vps-dimsum');
  } catch (err) {
    toast('Gagal memuat: ' + err.message);
  } finally {
    btn.disabled = false;
  }
}

$('btn-refresh').addEventListener('click', () => refreshState(false));

function populateSelects() {
  const keepFilter = $('f-agent').value;
  $('f-agent').replaceChildren(
    new Option('Semua Muse (4)', ''),
    ...STATE.agents.map((a) => new Option(a.nama, a.id))
  );
  $('f-agent').value = keepFilter;

  const keepTaskAg = $('t-agent').value;
  $('t-agent').replaceChildren(
    new Option('Semua 4 Muse (Broadcast Serentak)', 'all'),
    ...STATE.agents.map((a) => new Option(`${a.nama} — ${a.jenis}`, a.id))
  );
  if (keepTaskAg) $('t-agent').value = keepTaskAg;

  $('u-agent').replaceChildren(
    new Option('Semua Muse (Akses Bersama)', 'all'),
    ...STATE.agents.map((a) => new Option(`${a.nama} — ${a.jenis}`, a.id))
  );

  const activeTasks = STATE.tasks.filter((t) => t.stage !== 'cancelled');
  $('r-task-select').replaceChildren(
    ...(activeTasks.length
      ? activeTasks.map((t) => new Option(`#${t.code} [${agentById(t.agentId).nama}] ${t.title} (${STAGE_LABEL[t.stage]})`, t.id))
      : [new Option('Belum ada tugas untuk direvisi', '')])
  );
}

function getFilteredTasks() {
  const fa = $('f-agent').value;
  const fs = $('f-stage').value;
  const fp = $('f-prio').value;
  const fm = $('f-media').value;
  const fq = $('f-q').value.trim().toLowerCase();

  const activeFilters = [fa, fs, fp, fm, fq].filter(Boolean).length;
  $('f-count').textContent = String(activeFilters);

  return STATE.tasks.filter((t) => {
    if (t.stage === 'cancelled') return false;
    if (fa && t.agentId !== fa) return false;
    if (fs && t.stage !== fs) return false;
    if (fp && t.priority !== fp) return false;
    const hasMed = (t.mediaIds || []).length > 0;
    if (fm === 'with' && !hasMed) return false;
    if (fm === 'without' && hasMed) return false;
    if (fq) {
      const hay = `${t.code} ${t.title} ${t.instructions || ''} ${t.leadName || ''} ${t.leadContact || ''}`.toLowerCase();
      if (!hay.includes(fq.replace(/^#/, ''))) return false;
    }
    return true;
  });
}

['f-agent', 'f-stage', 'f-prio', 'f-media'].forEach((id) =>
  $(id).addEventListener('change', () => {
    if (id === 'f-agent' && $('f-agent').value) STATE.selectedAgent = $('f-agent').value;
    renderOverview();
  })
);
$('f-q').addEventListener('input', () => renderOverview());

function renderAll() {
  const drvOk = Boolean(STATE.drive?.configured && !STATE.drive?.lastError);
  $('drive-dot').classList.toggle('ok', drvOk);
  renderOverview();
  renderKanban();
  renderMediaLibrary();
  renderOutputsAndLogs();
  renderTeamDirectory();
}

// ---------------- Overview Rendering (Axentra Signature UI) ----------------

function renderOverview() {
  renderOverviewChart();
  renderProductivityStems();
  renderActionCenter();
}

function renderOverviewChart() {
  const validTasks = STATE.tasks.filter((t) => t.stage !== 'cancelled');
  const series = [
    ...STATE.agents.map((a) => ({
      key: a.id,
      short: a.nama.replace('ADMIN ', ''),
      full: a.nama,
      val: validTasks.filter((t) => t.agentId === a.id).length,
      isAgent: true,
    })),
    { key: '_inbox', short: 'Inbox', full: 'Antrean Inbox', val: validTasks.filter((t) => t.stage === 'inbox').length, isAgent: false },
    { key: '_prog', short: 'Jalan', full: 'Sedang Dikerjakan', val: validTasks.filter((t) => t.stage === 'in-progress').length, isAgent: false },
    { key: '_done', short: 'Selesai', full: 'Tugas Selesai', val: validTasks.filter((t) => t.stage === 'done').length, isAgent: false },
    { key: '_media', short: 'Media', full: 'File Media Drive', val: STATE.media.length, isAgent: false },
  ];

  const maxVal = Math.max(4, ...series.map((s) => s.val));
  const ceil = Math.ceil(maxVal / 4) * 4;
  $('y-axis').replaceChildren(...[4, 3, 2, 1, 0].map((k) => el('span', null, String((ceil / 4) * k))));

  const plot = $('plot');
  plot.replaceChildren();

  series.forEach((item) => {
    const isSelected = item.isAgent && STATE.selectedAgent === item.key;
    const col = el('button', 'bar-col' + (isSelected ? ' on' : ''));
    col.type = 'button';
    col.setAttribute('aria-label', `${item.full}: ${item.val}`);
    const bar = el('div', 'bar');
    const pct = Math.max(12, Math.round((item.val / ceil) * 100));
    bar.style.height = `${pct}%`;
    col.append(bar, el('span', 'bar-label', item.short));

    col.addEventListener('click', () => {
      if (item.isAgent) {
        STATE.selectedAgent = item.key;
        renderOverview();
      } else if (item.key === '_media') {
        switchView('media');
      } else {
        switchView('tugas');
      }
    });
    col.addEventListener('mouseenter', () => showChartBubble(col, item));
    col.addEventListener('mouseleave', () => {
      const activeCol = plot.querySelector('.bar-col.on') || plot.firstElementChild;
      const activeItem = series.find((s) => s.key === STATE.selectedAgent) || series[0];
      showChartBubble(activeCol, activeItem);
    });
    plot.append(col);
  });

  requestAnimationFrame(() => {
    const activeCol = plot.querySelector('.bar-col.on') || plot.firstElementChild;
    const activeItem = series.find((s) => s.key === STATE.selectedAgent) || series[0];
    showChartBubble(activeCol, activeItem);
  });
}

function showChartBubble(col, item) {
  const plot = $('plot');
  plot.querySelectorAll('.bubble').forEach((b) => b.remove());
  if (!col || !item) return;
  const bar = col.querySelector('.bar');
  if (!bar) return;
  const bub = el('div', 'bubble');
  const unit = item.key === '_media' ? 'file' : 'tugas';
  bub.append(el('span', null, item.full), el('b', null, `${item.val} ${unit}`));
  bub.style.left = `${col.offsetLeft + col.offsetWidth / 2}px`;
  bub.style.top = `${Math.max(36, bar.offsetTop - 8)}px`;
  plot.append(bub);
}

function renderProductivityStems() {
  const valid = STATE.tasks.filter((t) => t.stage !== 'cancelled');
  const inboxN = valid.filter((t) => t.stage === 'inbox').length;
  const progN = valid.filter((t) => t.stage === 'in-progress').length;
  const doneN = valid.filter((t) => t.stage === 'done').length;
  const mediaN = STATE.media.length;

  $('stat-total').textContent = String(valid.length);
  $('stat-done-pill').textContent = `${doneN} selesai`;

  const availDisk = STATE.vm?.disk ? fmtSize(STATE.vm.disk.availBytes) : '16 GB';
  const drvText = STATE.drive?.configured
    ? 'Google Drive VPS-DIMSUM terhubung'
    : `Drive belum di-link (${STATE.drive?.pendingSyncCount || 0} antre sync)`;
  $('stat-vm-sub').textContent = `VM vps-dimsum aktif · Sisa /data ${availDisk} · ${drvText}`;

  const denom = Math.max(1, valid.length + mediaN);
  const stems = [
    { label: 'Inbox', n: inboxN, pct: Math.round((inboxN / Math.max(1, valid.length)) * 100), color: 'var(--blue)', bg: 'var(--blue-soft)' },
    { label: 'Jalan', n: progN, pct: Math.round((progN / Math.max(1, valid.length)) * 100), color: 'var(--pink-bar)', bg: 'var(--pink-soft)' },
    { label: 'Selesai', n: doneN, pct: Math.round((doneN / Math.max(1, valid.length)) * 100), color: 'var(--orange-bar)', bg: 'var(--orange-soft)' },
    { label: 'Media', n: mediaN, pct: Math.min(100, Math.round((mediaN / denom) * 100)), color: 'var(--purple-bar)', bg: 'var(--purple-soft)' },
  ];

  $('stems-grid').replaceChildren(
    ...stems.map((s) => {
      const wrap = el('div', 'stem-item');
      const track = el('div', 'stem-track');
      const line = el('div', 'stem-line');
      line.style.height = `${Math.max(26, Math.min(96, s.pct + 22))}%`;
      const dot = el('span', 'stem-dot');
      dot.style.background = s.color;
      line.append(dot);

      const badge = el('span', 'stem-badge', `${s.n}`);
      badge.style.background = s.bg;
      badge.style.color = s.color;
      track.append(line, badge);

      const lbl = el('div', 'stem-label', s.label);
      const bar = el('div', 'stem-bar');
      bar.style.background = s.color;
      wrap.append(track, lbl, bar);
      return wrap;
    })
  );
}

function renderActionCenter() {
  const filtered = getFilteredTasks();

  const rows = [
    ...STATE.agents,
    {
      id: 'all',
      code: 'ALL-4',
      nama: 'Semua Muse (Gabungan)',
      jenis: '4 Agent',
      divisi: 'Seluruh Unit',
      peran: 'Pantau seluruh tugas lintas Muse',
      warna: '#1e1e1e',
    },
  ];

  $('people-list').replaceChildren(
    ...rows.map((a) => {
      const mine = a.id === 'all' ? filtered : filtered.filter((t) => t.agentId === a.id);
      const activeCount = mine.filter((t) => t.stage === 'inbox' || t.stage === 'in-progress').length;
      const btn = el('button', 'person-row' + (STATE.selectedAgent === a.id ? ' on' : ''));
      btn.type = 'button';

      const ava = el('div', 'ava', initials(a.nama));
      ava.style.background = a.warna || '#4d7ce0';

      const info = el('div', null);
      info.append(el('div', 'person-name', a.nama), el('div', 'muted small', a.peran || a.jenis));

      const roleBadge = el('span', 'role-pill', a.id === 'kalcer' ? 'Koordinator' : a.id === 'all' ? 'Gabungan' : 'Pekerja');
      const num = el('span', 'person-num', `${activeCount}/${mine.length}`);
      num.title = `${activeCount} aktif dari ${mine.length} tugas`;

      btn.append(ava, info, roleBadge, num);
      btn.addEventListener('click', () => {
        STATE.selectedAgent = a.id;
        renderOverview();
      });
      return btn;
    })
  );

  // Right Blue Detail Panel
  const sel = agentById(STATE.selectedAgent);
  $('p-ava').textContent = initials(sel.nama);
  $('p-name').textContent = sel.nama;
  $('p-role').textContent = sel.peran || sel.jenis;
  $('p-divisi').textContent = sel.divisi || sel.jenis;
  $('p-code').textContent = `#${sel.code || 'MUSE'}`;
  $('p-assign-btn').onclick = () => openTaskModal({ agentId: sel.id });

  let list = sel.id === 'all' ? filtered : filtered.filter((t) => t.agentId === sel.id);
  if (STATE.acTab === 'active') list = list.filter((t) => t.stage === 'inbox' || t.stage === 'in-progress');
  if (STATE.acTab === 'done') list = list.filter((t) => t.stage === 'done');

  $('panel-list').replaceChildren(
    ...(list.length
      ? list.map((t) => renderTaskCard(t, { showAgent: sel.id === 'all' }))
      : [
          el(
            'div',
            'panel-empty',
            `Belum ada tugas pada tab ini untuk ${sel.nama}. Klik "+ Beri Tugas" di kanan atas panel biru untuk mengirim perintah atau materi foto/video klien.`
          ),
        ])
  );
}

document.querySelectorAll('[data-ac]').forEach((btn) => {
  btn.addEventListener('click', () => {
    STATE.acTab = btn.dataset.ac;
    document.querySelectorAll('[data-ac]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    renderActionCenter();
  });
});

// ---------------- Reusable Task Card ----------------

function makeMetaPill(iconName, label, value) {
  const p = el('div', 'meta-pill');
  const mi = el('span', 'mi');
  mi.append(svgIcon(iconName));
  const txt = el('div');
  txt.append(el('div', 'mk', label), el('div', 'mv', value));
  p.append(mi, txt);
  return p;
}

function renderTaskCard(task, { showAgent = true } = {}) {
  const card = el('article', 'task-card');
  const top = el('div', 'task-top');

  const ico = el('div', `task-ico bg-${task.stage}`);
  const icName = task.stage === 'done' ? 'check' : task.stage === 'in-progress' ? 'send' : 'clock';
  ico.append(svgIcon(icName, 'width:18px;height:18px'));

  const mid = el('div');
  mid.append(el('div', 'task-title', `#${task.code} · ${task.title}`));
  const agLabel = showAgent ? `${agentById(task.agentId).nama} · ` : '';
  const leadLabel = task.leadName ? `Klien: ${task.leadName}${task.leadChannel ? ` (${task.leadChannel})` : ''} · ` : '';
  const snippet = (task.instructions || '').split('\n').find((l) => l.trim()) || 'Tanpa catatan tambahan';
  mid.append(el('div', 'task-sub', agLabel + leadLabel + snippet.slice(0, 110)));

  const badge = el('span', `chip c-${task.stage}`, STAGE_LABEL[task.stage] || task.stage);
  top.append(ico, mid, badge);
  card.append(top);

  // Expandable full instruction
  const body = el('div', 'task-body', task.instructions || '(Tanpa instruksi tambahan)');
  body.hidden = true;
  const toggleBtn = el('button', 'text-link', 'Lihat detail instruksi');
  toggleBtn.type = 'button';
  toggleBtn.addEventListener('click', () => {
    body.hidden = !body.hidden;
    toggleBtn.textContent = body.hidden ? 'Lihat detail instruksi' : 'Sembunyikan instruksi';
  });
  card.append(toggleBtn, body);

  // Attached Media Strip (Google Drive VPS-DIMSUM)
  const attachedMedia = (task.mediaIds || []).map((id) => STATE.media.find((m) => m.id === id)).filter(Boolean);
  if (attachedMedia.length > 0) {
    const strip = el('div', 'media-strip');
    attachedMedia.forEach((m) => {
      const href = m.driveViewUrl || m.previewUrl || GDRIVE_FOLDER_URL;
      const a = el('a', 'media-chip');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.append(
        svgIcon('clip', 'width:14px;height:14px;color:var(--blue)'),
        el('span', null, `${m.fileName} (${m.driveStatus === 'synced' ? 'Drive VPS-DIMSUM' : 'Tersimpan di VM'})`),
        svgIcon('ext', 'width:13px;height:13px')
      );
      strip.append(a);
    });
    card.append(strip);
  }

  // Latest refinement notice
  if (task.refinements && task.refinements.length > 0) {
    const lastRev = task.refinements[task.refinements.length - 1];
    card.append(
      el('div', 'refine-box', `Revisi v${lastRev.version} (${fmtDT(lastRev.at)}): ${lastRev.note}`)
    );
  }

  // Agent completion note
  if (task.agentNote) {
    card.append(el('div', 'result-box', `Laporan Muse:\n${task.agentNote}`));
  }

  // Axentra Meta Pills
  const meta = el('div', 'task-meta');
  meta.append(makeMetaPill('cal', 'Deadline', fmtDate(task.deadline)));
  meta.append(makeMetaPill('flag', 'Prioritas', (task.priority || 'normal').toUpperCase()));
  meta.append(makeMetaPill('users', 'Calon Klien / Leads', task.leadName ? `${task.leadName}${task.leadContact ? ` · ${task.leadContact}` : ''}` : 'Umum / Internal'));
  meta.append(makeMetaPill('folder', 'Google Drive', attachedMedia.length ? `${attachedMedia.length} file di VPS-DIMSUM` : 'Tanpa media'));
  card.append(meta);

  // Action Buttons: Refine, Replace/Edit, Quick Stage Move, Copy Trigger Prompt, Cancel
  const actions = el('div', 'task-actions');

  const btnRefine = el('button', 'btn btn-ai btn-sm');
  btnRefine.type = 'button';
  btnRefine.append(svgIcon('spark', 'width:14px;height:14px;color:var(--indigo)'), document.createTextNode('Revisi Tugas'));
  btnRefine.addEventListener('click', () => openRefineModal(task.id));

  const btnEdit = el('button', 'btn btn-sm');
  btnEdit.type = 'button';
  btnEdit.append(svgIcon('edit', 'width:14px;height:14px'), document.createTextNode('Ganti Tugas'));
  btnEdit.addEventListener('click', () => openTaskModal({ editTask: task }));

  const btnPrompt = el('button', 'btn btn-ghost btn-sm');
  btnPrompt.type = 'button';
  btnPrompt.append(svgIcon('copy', 'width:14px;height:14px'), document.createTextNode('Salin Perintah Chat'));
  btnPrompt.addEventListener('click', () => {
    const ag = agentById(task.agentId);
    const pText = `Cek dan kerjakan Tugas #${task.code} (${task.title}) untuk ${ag.nama} di \`/data/workspace/tasks/${task.stage}/${task.fileName}\` pada vps-dimsum.${
      attachedMedia.length ? ` Ambil materi gambar/video klien dari link Google Drive VPS-DIMSUM (${GDRIVE_FOLDER_URL}) yang tercantum di dalam file tugas tersebut.` : ''
    }`;
    navigator.clipboard.writeText(pText);
    toast(`Perintah pemicu untuk ${ag.nama} disalin ke clipboard`);
  });

  actions.append(btnRefine, btnEdit, btnPrompt);

  if (task.stage !== 'done') {
    const btnDone = el('button', 'btn btn-ghost btn-sm', 'Tandai Selesai');
    btnDone.type = 'button';
    btnDone.addEventListener('click', async () => {
      await api(`/api/tasks/${task.id}`, { method: 'PATCH', json: { stage: 'done' } });
      await refreshState(true);
      toast(`Tugas #${task.code} ditandai selesai`);
    });
    actions.append(btnDone);
  } else {
    const btnReopen = el('button', 'btn btn-ghost btn-sm', 'Kembalikan ke Inbox');
    btnReopen.type = 'button';
    btnReopen.addEventListener('click', async () => {
      await api(`/api/tasks/${task.id}`, { method: 'PATCH', json: { stage: 'inbox' } });
      await refreshState(true);
      toast(`Tugas #${task.code} dikembalikan ke Inbox`);
    });
    actions.append(btnReopen);
  }

  const btnCancel = el('button', 'btn btn-danger btn-sm', 'Batalkan');
  btnCancel.type = 'button';
  btnCancel.addEventListener('click', async () => {
    if (!confirm(`Batalkan Tugas #${task.code} "${task.title}"?`)) return;
    await api(`/api/tasks/${task.id}`, { method: 'DELETE' });
    await refreshState(true);
    toast(`Tugas #${task.code} dibatalkan`);
  });
  actions.append(btnCancel);

  card.append(actions);
  return card;
}

// ---------------- Kanban Board View ----------------

function renderKanban() {
  const inbox = STATE.tasks.filter((t) => t.stage === 'inbox');
  const prog = STATE.tasks.filter((t) => t.stage === 'in-progress');
  const done = STATE.tasks.filter((t) => t.stage === 'done');

  $('k-count-inbox').textContent = String(inbox.length);
  $('k-count-prog').textContent = String(prog.length);
  $('k-count-done').textContent = String(done.length);

  $('k-list-inbox').replaceChildren(...(inbox.length ? inbox.map((t) => renderTaskCard(t)) : [el('p', 'muted small', 'Belum ada tugas di Inbox.')]));
  $('k-list-prog').replaceChildren(...(prog.length ? prog.map((t) => renderTaskCard(t)) : [el('p', 'muted small', 'Tidak ada tugas yang sedang diklaim.')]));
  $('k-list-done').replaceChildren(...(done.length ? done.map((t) => renderTaskCard(t)) : [el('p', 'muted small', 'Belum ada arsip selesai.')]));
}

// ---------------- Media & Google Drive Library ----------------

function renderMediaLibrary() {
  const d = STATE.drive || {};
  $('drive-banner-desc').textContent = d.configured
    ? `Terhubung ke Google Drive folder VPS-DIMSUM (${d.mode}). Semua upload baru otomatis tersimpan di Drive & siap diambil oleh ke-4 Muse.`
    : `Mode saat ini: Staging VM (/data/workspace/media). Klik "Koneksi Drive" untuk mengaktifkan push otomatis ke folder Google Drive VPS-DIMSUM (${d.pendingSyncCount || 0} file menunggu sync).`;

  const grid = $('media-grid');
  if (!STATE.media.length) {
    grid.replaceChildren(
      el(
        'div',
        'card muted',
        'Belum ada gambar atau video yang diunggah. Klik "Upload Gambar / Video Klien" atau lampirkan langsung saat membuat perintah tugas baru.'
      )
    );
    return;
  }

  grid.replaceChildren(
    ...STATE.media.map((m) => {
      const card = el('div', 'media-card');
      const prev = el('div', 'media-preview');
      const isVideo = (m.mimeType || '').startsWith('video/');
      const isImage = (m.mimeType || '').startsWith('image/');

      if (isVideo) {
        const vid = document.createElement('video');
        vid.controls = true;
        vid.preload = 'metadata';
        vid.src = `/api/media/raw?id=${encodeURIComponent(m.id)}`;
        prev.append(vid);
      } else if (isImage) {
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.alt = m.fileName;
        img.src = m.previewUrl;
        img.onerror = () => {
          img.src = `/api/media/raw?id=${encodeURIComponent(m.id)}`;
        };
        prev.append(img);
      } else {
        prev.append(svgIcon('doc', 'width:42px;height:42px;color:var(--blue)'));
      }

      const body = el('div', 'media-body');
      const topRow = el('div', null);
      topRow.style.display = 'flex';
      topRow.style.justifyContent = 'space-between';
      topRow.style.gap = '8px';
      topRow.append(
        el('div', 'task-title', m.fileName),
        el('span', `chip ${m.driveStatus === 'synced' ? 'c-done' : 'c-inbox'}`, m.driveStatus === 'synced' ? 'Di Drive' : 'Di VM')
      );

      const metaTxt = el(
        'div',
        'muted small',
        `${fmtSize(m.size)} · ${fmtDT(m.createdAt)}${m.leadName ? ` · Klien: ${m.leadName}` : ''}`
      );
      body.append(topRow, metaTxt);
      if (m.captionNote) body.append(el('div', 'small', m.captionNote));
      if (m.driveError) body.append(el('div', 'small', `Catatan Drive: ${m.driveError}`));

      const acts = el('div', 'task-actions');
      acts.style.marginTop = 'auto';

      const targetUrl = m.driveViewUrl || GDRIVE_FOLDER_URL;
      const openA = el('a', 'btn btn-sm btn-ghost', 'Buka Drive');
      openA.href = targetUrl;
      openA.target = '_blank';
      openA.rel = 'noopener';

      const useBtn = el('button', 'btn btn-sm btn-blue', '+ Tugaskan ke Muse');
      useBtn.type = 'button';
      useBtn.addEventListener('click', () => {
        openTaskModal({
          agentId: (m.assignedAgents && m.assignedAgents[0]) || STATE.selectedAgent,
          preattachedMediaIds: [m.id],
          prefillLeadName: m.leadName,
          prefillLeadContact: m.leadContact,
          prefillLeadChannel: m.leadChannel,
        });
      });

      acts.append(openA, useBtn);
      body.append(acts);
      card.append(prev, body);
      return card;
    })
  );
}

// ---------------- Outputs, Kanban Raw & Team Directory ----------------

let repFilter = 'all';

function detectReportCategory(name, preview = '') {
  const s = `${name} ${preview.slice(0, 200)}`.toLowerCase();
  if (name.toUpperCase().startsWith('RENCANA_') || /akan datang|upcoming|jadwal|rencana/i.test(name)) return 'upcoming';
  return 'done';
}

function detectReportAgent(name, preview = '') {
  const s = `${name} ${preview.slice(0, 250)}`.toLowerCase();
  if (s.includes('kalcer')) return 'ADMIN DJ KALCER';
  if (s.includes('jingle')) return 'Bikin Jingle';
  if (s.includes('indovoiceover') || s.includes('voiceover')) return 'Indovoiceover';
  if (s.includes('printpose') || s.includes('print')) return 'Print & Pose';
  return 'Tim Muse';
}

document.querySelectorAll('[data-rep]').forEach((btn) => {
  btn.addEventListener('click', () => {
    repFilter = btn.dataset.rep;
    document.querySelectorAll('[data-rep]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    renderOutputsAndLogs();
  });
});

function renderOutputsAndLogs() {
  const allItems = [
    ...(STATE.reports || []).map((x) => ({ ...x, folder: 'reports', cat: detectReportCategory(x.name, x.preview), muse: detectReportAgent(x.name, x.preview) })),
    ...(STATE.results || []).map((x) => ({ ...x, folder: 'results', cat: 'done', muse: detectReportAgent(x.name, x.preview) })),
  ].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const combined = allItems.filter((item) => repFilter === 'all' || item.cat === repFilter);

  $('outputs-list').replaceChildren(
    ...(combined.length
      ? combined.map((item) => {
          const box = el('div', 'task-card');
          const top = el('div', null);
          top.style.display = 'flex';
          top.style.justifyContent = 'space-between';
          top.style.alignItems = 'flex-start';
          top.style.gap = '10px';

          const left = el('div');
          left.append(
            el('div', 'task-title', item.name),
            el('div', 'muted small', `${item.muse} · /data/workspace/${item.folder} · ${fmtSize(item.size)} · ${fmtDT(item.updatedAt)}`)
          );
          const chip = el(
            'span',
            `chip ${item.cat === 'upcoming' ? 'c-in-progress' : 'c-done'}`,
            item.cat === 'upcoming' ? 'Akan Datang' : 'Sudah Dikerjakan'
          );
          top.append(left, chip);
          box.append(top);

          if (item.preview) {
            const body = el('div', 'task-body', item.preview);
            const isLong = item.preview.length > 360;
            if (isLong) {
              body.hidden = true;
              const tog = el('button', 'text-link', 'Buka isi laporan lengkap');
              tog.type = 'button';
              tog.addEventListener('click', () => {
                body.hidden = !body.hidden;
                tog.textContent = body.hidden ? 'Buka isi laporan lengkap' : 'Tutup isi laporan';
              });
              box.append(tog, body);
            } else {
              box.append(body);
            }
          }
          return box;
        })
      : [el('p', 'muted small', 'Belum ada laporan pada kategori ini di /data/workspace/reports atau /data/workspace/results.')])
  );

  $('kanban-raw').textContent = STATE.kanbanMd || 'KANBAN.md kosong.';

  $('activity-list').replaceChildren(
    ...(STATE.activity.length
      ? STATE.activity.map((ac) => {
          const row = el('div', 'file-row');
          row.append(el('span', null, ac.text), el('span', 'muted small', fmtDT(ac.at)));
          return row;
        })
      : [el('p', 'muted small', 'Belum ada riwayat aktivitas.')])
  );
}

function renderTeamDirectory() {
  $('muse-grid').replaceChildren(
    ...STATE.agents.map((a) => {
      const mine = STATE.tasks.filter((t) => t.agentId === a.id && t.stage !== 'cancelled');
      const card = el('div', 'card');
      const head = el('div', 'panel-who');
      const ava = el('div', 'ava', initials(a.nama));
      ava.style.background = a.warna;
      const tWrap = el('div');
      tWrap.append(el('h2', null, a.nama), el('div', 'muted small', `${a.code} · ${a.jenis}`));
      head.append(ava, tWrap);

      const pRole = el('p', 'muted', a.peran);
      pRole.style.margin = '12px 0';

      const stats = el('div', 'task-meta');
      stats.append(
        makeMetaPill('clock', 'Inbox', String(mine.filter((t) => t.stage === 'inbox').length)),
        makeMetaPill('send', 'Jalan', String(mine.filter((t) => t.stage === 'in-progress').length)),
        makeMetaPill('check', 'Selesai', String(mine.filter((t) => t.stage === 'done').length))
      );

      const acts = el('div', 'task-actions');
      const bNew = el('button', 'btn btn-blue btn-sm', '+ Beri Tugas');
      bNew.type = 'button';
      bNew.addEventListener('click', () => openTaskModal({ agentId: a.id }));

      const bSyncPrompt = el('button', 'btn btn-ghost btn-sm', 'Salin Prompt Akses Drive');
      bSyncPrompt.type = 'button';
      bSyncPrompt.addEventListener('click', () => {
        const prompt = `Peranmu di vps-dimsum adalah **${a.nama}** (${a.jenis}). Semua perintah baru dari Dimsum Command Center masuk ke \`/data/workspace/tasks/inbox/\` dengan awalan \`${a.prefix}-\`. Gambar & video yang harus dikirimkan ke calon klien/leads tersimpan di Google Drive folder **VPS-DIMSUM** (${GDRIVE_FOLDER_URL}) dan juga disalin di \`/data/workspace/media/\`. Setiap mengambil tugas: pindahkan dulu dengan \`mv\` dari \`inbox\` ke \`in-progress\`, ambil media klien sesuai link di dalam file tugas, konfirmasi sebelum kirim keluar ke klien, lalu pindahkan ke \`done\` saat tuntas.`;
        navigator.clipboard.writeText(prompt);
        toast(`Prompt sinkronisasi Drive untuk ${a.nama} disalin`);
      });

      acts.append(bNew, bSyncPrompt);
      card.append(head, pRole, stats, acts);
      return card;
    })
  );
}

// ---------------- Upload Engine (Direct Google Drive Resumable / Apps Script / Multi-Chunk VM) ----------------

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      resolve(res.includes(',') ? res.split(',')[1] : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function uploadSingleFile(file, meta, onProgress) {
  const init = await api('/api/media/init', {
    method: 'POST',
    json: {
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      subfolderName: meta.subfolderName || '',
    },
  });

  let driveFileId = null;
  let driveViewUrl = null;
  let driveDownloadUrl = null;
  let driveError = null;
  let alreadyStagedOnVm = false;

  // Strategy 1: Direct Browser -> Google Drive Resumable Upload (Unlimited size, bypasses Vercel 4.5MB limit!)
  if (init.strategy === 'gdrive_resumable' && init.uploadUrl) {
    try {
      const uploaded = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', init.uploadUrl, true);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && onProgress) onProgress(ev.loaded / ev.total);
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(JSON.parse(xhr.responseText || '{}'));
          } else {
            reject(new Error(`Google Drive HTTP ${xhr.status}`));
          }
        };
        xhr.onerror = () => reject(new Error('Koneksi langsung ke Google Drive gagal (CORS/jaringan)'));
        xhr.send(file);
      });
      driveFileId = uploaded.id;
      driveViewUrl = uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;
      driveDownloadUrl = `https://drive.google.com/uc?export=download&id=${uploaded.id}`;
    } catch (err) {
      driveError = err.message;
    }
  }

  // Strategy 2: Direct Browser -> Google Apps Script Web App (CORS text/plain, bypasses Vercel 4.5MB limit up to ~36MB!)
  if (init.strategy === 'apps_script_direct' && init.appsScriptUrl) {
    try {
      if (onProgress) onProgress(0.2);
      const b64 = await fileToBase64(file);
      if (onProgress) onProgress(0.5);
      const gasRes = await fetch(init.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'upload',
          secret: init.bridgeSecret,
          folderId: init.folderId,
          subfolderName: init.subfolderName || '',
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data: b64,
        }),
      });
      const out = await gasRes.json();
      if (!out?.ok) throw new Error(out?.error || 'Apps Script menolak upload');
      driveFileId = out.id;
      driveViewUrl = out.webViewLink;
      driveDownloadUrl = out.downloadLink;
      if (onProgress) onProgress(0.92);
    } catch (err) {
      driveError = err.message;
    }
  }

  // Strategy 3 (or fallback if Drive errored / not yet linked): Multi-Chunk Streaming into vps-dimsum (/data/workspace/media)
  if (!driveFileId) {
    const CHUNK_SIZE = 3 * 1024 * 1024; // 3 MB per chunk (well below Vercel 4.5 MB limit)
    const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
    for (let idx = 0; idx < totalChunks; idx++) {
      const slice = file.slice(idx * CHUNK_SIZE, Math.min(file.size, (idx + 1) * CHUNK_SIZE));
      const ab = await slice.arrayBuffer();
      const q = new URLSearchParams({ storedName: init.storedName, chunk: String(idx) });
      const r = await fetch(`/api/media/stage?${q.toString()}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: ab,
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || `Gagal mengunggah bagian ${idx + 1}/${totalChunks}`);
      }
      if (onProgress) onProgress(((idx + 1) / totalChunks) * 0.9);
    }
    alreadyStagedOnVm = true;
  }

  const fin = await api('/api/media/finalize', {
    method: 'POST',
    json: {
      mediaId: init.mediaId,
      storedName: init.storedName,
      localPath: init.localPath,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      driveFileId,
      driveViewUrl,
      driveDownloadUrl,
      driveError,
      alreadyStagedOnVm,
      leadName: meta.leadName || '',
      leadContact: meta.leadContact || '',
      leadChannel: meta.leadChannel || '',
      captionNote: meta.captionNote || '',
      agentId: meta.agentId || 'all',
    },
  });
  if (onProgress) onProgress(1);
  return fin.media;
}

// ---------------- Modals Management ----------------

function openModal(id) {
  $(id).hidden = false;
}
function closeModals() {
  document.querySelectorAll('.scrim').forEach((s) => {
    s.hidden = true;
  });
}
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModals));
document.querySelectorAll('.scrim').forEach((s) =>
  s.addEventListener('click', (e) => {
    if (e.target === s) closeModals();
  })
);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModals();
});

// 1. Create / Replace Task Modal
function openTaskModal({
  agentId = 'kalcer',
  editTask = null,
  preattachedMediaIds = [],
  prefillLeadName = '',
  prefillLeadContact = '',
  prefillLeadChannel = '',
} = {}) {
  $('form-task').reset();
  pendingTaskFiles = [];
  renderPendingTaskFiles();
  setMsg($('task-msg'), '');
  $('task-upload-bar').hidden = true;

  if (editTask) {
    $('mt-heading').textContent = `Ganti / Perbarui Tugas #${editTask.code}`;
    $('btn-save-task-lbl').textContent = 'Simpan Perubahan Tugas';
    $('t-edit-id').value = editTask.id;
    // Remove 'all' option when editing a single existing task
    $('t-agent').replaceChildren(...STATE.agents.map((a) => new Option(`${a.nama} — ${a.jenis}`, a.id)));
    $('t-agent').value = editTask.agentId;
    $('wrap-broadcast-mode').hidden = true;
    $('wrap-stage').hidden = false;
    $('t-stage').value = editTask.stage === 'cancelled' ? 'inbox' : editTask.stage;
    $('t-prio').value = editTask.priority || 'normal';
    $('t-deadline').value = editTask.deadline || '';
    $('t-title').value = editTask.title || '';
    $('t-instructions').value = editTask.instructions || '';
    $('t-lead-name').value = editTask.leadName || '';
    $('t-lead-contact').value = editTask.leadContact || '';
    $('t-lead-channel').value = editTask.leadChannel || '';
    editingMediaIds = [...(editTask.mediaIds || [])];
  } else {
    $('mt-heading').textContent = 'Beri Perintah Baru untuk Muse';
    $('btn-save-task-lbl').textContent = 'Kirim Perintah';
    $('t-edit-id').value = '';
    populateSelects();
    $('t-agent').value = agentId || 'kalcer';
    $('wrap-broadcast-mode').hidden = $('t-agent').value !== 'all';
    $('wrap-stage').hidden = true;
    $('t-lead-name').value = prefillLeadName;
    $('t-lead-contact').value = prefillLeadContact;
    $('t-lead-channel').value = prefillLeadChannel;
    editingMediaIds = [...preattachedMediaIds];
  }

  renderExistingMediaPicker();
  openModal('modal-task');
}

$('t-agent').addEventListener('change', () => {
  $('wrap-broadcast-mode').hidden = $('t-agent').value !== 'all' || Boolean($('t-edit-id').value);
});

$('btn-new-task').addEventListener('click', () => openTaskModal({ agentId: STATE.selectedAgent }));
$('rail-new-task').addEventListener('click', () => openTaskModal({ agentId: STATE.selectedAgent }));
$('btn-broadcast-all').addEventListener('click', () => openTaskModal({ agentId: 'all' }));

function renderExistingMediaPicker() {
  const wrap = $('existing-media-picker');
  const list = $('existing-media-list');
  if (!editingMediaIds.length) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  list.replaceChildren(
    ...editingMediaIds.map((id, idx) => {
      const m = STATE.media.find((x) => x.id === id);
      const row = el('div', 'file-row');
      row.append(el('span', null, m ? `${m.fileName} (${fmtSize(m.size)})` : id));
      const rm = el('button', 'btn btn-danger btn-sm', 'Lepas');
      rm.type = 'button';
      rm.addEventListener('click', () => {
        editingMediaIds.splice(idx, 1);
        renderExistingMediaPicker();
      });
      row.append(rm);
      return row;
    })
  );
}

const taskDrop = $('task-drop');
taskDrop.addEventListener('click', () => $('t-files').click());
['dragenter', 'dragover'].forEach((ev) =>
  taskDrop.addEventListener(ev, (e) => {
    e.preventDefault();
    taskDrop.classList.add('over');
  })
);
['dragleave', 'drop'].forEach((ev) =>
  taskDrop.addEventListener(ev, (e) => {
    e.preventDefault();
    taskDrop.classList.remove('over');
  })
);
taskDrop.addEventListener('drop', (e) => {
  pendingTaskFiles.push(...e.dataTransfer.files);
  renderPendingTaskFiles();
});
$('t-files').addEventListener('change', (e) => {
  pendingTaskFiles.push(...e.target.files);
  e.target.value = '';
  renderPendingTaskFiles();
});

function renderPendingTaskFiles() {
  $('task-file-queue').replaceChildren(
    ...pendingTaskFiles.map((f, i) => {
      const r = el('div', 'file-row');
      r.append(el('span', null, `${f.name} · ${fmtSize(f.size)}`));
      const rm = el('button', 'btn btn-danger btn-sm', 'Hapus');
      rm.type = 'button';
      rm.addEventListener('click', () => {
        pendingTaskFiles.splice(i, 1);
        renderPendingTaskFiles();
      });
      r.append(rm);
      return r;
    })
  );
}

$('btn-smart-structure').addEventListener('click', async () => {
  const btn = $('btn-smart-structure');
  btn.disabled = true;
  try {
    const mediaNames = [
      ...editingMediaIds.map((id) => STATE.media.find((m) => m.id === id)?.fileName).filter(Boolean),
      ...pendingTaskFiles.map((f) => f.name),
    ];
    const res = await api('/api/refine-preview', {
      method: 'POST',
      json: {
        agentId: $('t-agent').value,
        title: $('t-title').value,
        instructions: $('t-instructions').value,
        leadName: $('t-lead-name').value,
        leadContact: $('t-lead-contact').value,
        leadChannel: $('t-lead-channel').value,
        deadline: $('t-deadline').value,
        mediaNames,
      },
    });
    $('t-instructions').value = res.refined;
    toast('Struktur brief dipertajam');
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
  }
});

$('form-task').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('btn-save-task');
  const msg = $('task-msg');
  btn.disabled = true;

  try {
    const uploadedIds = [];
    if (pendingTaskFiles.length > 0) {
      $('task-upload-bar').hidden = false;
      for (let i = 0; i < pendingTaskFiles.length; i++) {
        const f = pendingTaskFiles[i];
        setMsg(msg, `Mengunggah (${i + 1}/${pendingTaskFiles.length}) ${f.name}...`);
        const med = await uploadSingleFile(
          f,
          {
            leadName: $('t-lead-name').value,
            leadContact: $('t-lead-contact').value,
            leadChannel: $('t-lead-channel').value,
            captionNote: $('t-title').value,
            agentId: $('t-agent').value,
          },
          (p) => {
            const overall = ((i + p) / pendingTaskFiles.length) * 100;
            $('task-upload-fill').style.width = `${Math.round(overall)}%`;
          }
        );
        uploadedIds.push(med.id);
      }
    }

    const editId = $('t-edit-id').value;
    const payload = {
      agentId: $('t-agent').value,
      broadcastMode: $('t-broadcast-mode').value,
      priority: $('t-prio').value,
      deadline: $('t-deadline').value || null,
      title: $('t-title').value.trim(),
      instructions: $('t-instructions').value.trim(),
      leadName: $('t-lead-name').value.trim(),
      leadContact: $('t-lead-contact').value.trim(),
      leadChannel: $('t-lead-channel').value,
      mediaIds: [...editingMediaIds, ...uploadedIds],
    };

    setMsg(msg, 'Menyimpan ke vps-dimsum...');
    if (editId) {
      payload.stage = $('t-stage').value;
      await api(`/api/tasks/${editId}`, { method: 'PATCH', json: payload });
      toast('Tugas berhasil diganti & diperbarui di vps-dimsum');
    } else {
      await api('/api/tasks', { method: 'POST', json: payload });
      toast(payload.agentId === 'all' ? 'Perintah dikirim ke semua 4 Muse!' : 'Perintah baru terkirim ke Inbox vps-dimsum!');
    }

    closeModals();
    await refreshState(true);
  } catch (err) {
    setMsg(msg, err.message, 'err');
  } finally {
    btn.disabled = false;
  }
});

// 2. Refine Task Modal
function openRefineModal(taskId = null) {
  populateSelects();
  const sel = $('r-task-select');
  if (taskId) sel.value = taskId;
  syncRefineFormFromTask();
  $('r-note').value = '';
  $('r-files').value = '';
  $('r-upload-bar').hidden = true;
  setMsg($('r-msg'), '');
  openModal('modal-refine');
}

function syncRefineFormFromTask() {
  const t = STATE.tasks.find((x) => x.id === $('r-task-select').value);
  $('r-instructions').value = t ? t.instructions || '' : '';
}

$('r-task-select').addEventListener('change', syncRefineFormFromTask);
$('btn-quick-refine').addEventListener('click', () => openRefineModal());

$('btn-refine-auto').addEventListener('click', async () => {
  const t = STATE.tasks.find((x) => x.id === $('r-task-select').value);
  if (!t) return;
  const mediaNames = (t.mediaIds || []).map((id) => STATE.media.find((m) => m.id === id)?.fileName).filter(Boolean);
  const res = await api('/api/refine-preview', {
    method: 'POST',
    json: {
      agentId: t.agentId,
      title: t.title,
      instructions: ($('r-note').value ? `${$('r-instructions').value}\n\nCatatan tambahan: ${$('r-note').value}` : $('r-instructions').value),
      leadName: t.leadName,
      leadContact: t.leadContact,
      leadChannel: t.leadChannel,
      deadline: t.deadline,
      mediaNames,
    },
  });
  $('r-instructions').value = res.refined;
  toast('Instruksi tugas dipertajam');
});

$('form-refine').addEventListener('submit', async (e) => {
  e.preventDefault();
  const taskId = $('r-task-select').value;
  if (!taskId) return;
  const task = STATE.tasks.find((x) => x.id === taskId);
  const btn = $('btn-submit-refine');
  const msg = $('r-msg');
  btn.disabled = true;

  try {
    const files = [...$('r-files').files];
    const addMediaIds = [];
    if (files.length > 0) {
      $('r-upload-bar').hidden = false;
      for (let i = 0; i < files.length; i++) {
        setMsg(msg, `Mengunggah media revisi (${i + 1}/${files.length})...`);
        const med = await uploadSingleFile(
          files[i],
          {
            leadName: task?.leadName || '',
            leadContact: task?.leadContact || '',
            leadChannel: task?.leadChannel || '',
            captionNote: $('r-note').value || 'Revisi tugas',
            agentId: task?.agentId || 'all',
          },
          (p) => {
            $('r-upload-fill').style.width = `${Math.round(((i + p) / files.length) * 100)}%`;
          }
        );
        addMediaIds.push(med.id);
      }
    }

    setMsg(msg, 'Menyimpan revisi tugas ke vps-dimsum...');
    await api(`/api/tasks/${taskId}/refine`, {
      method: 'POST',
      json: {
        refineNote: $('r-note').value.trim(),
        instructions: $('r-instructions').value.trim(),
        addMediaIds,
        requeueToInbox: $('r-requeue').checked,
      },
    });
    closeModals();
    await refreshState(true);
    toast('Revisi tugas tersimpan & disinkronkan ke Muse');
  } catch (err) {
    setMsg(msg, err.message, 'err');
  } finally {
    btn.disabled = false;
  }
});

// 3. Standalone Media Upload Modal
$('btn-open-upload-modal').addEventListener('click', () => {
  $('form-upload-only').reset();
  populateSelects();
  $('u-bar').hidden = true;
  setMsg($('u-msg'), '');
  openModal('modal-upload');
});

$('form-upload-only').addEventListener('submit', async (e) => {
  e.preventDefault();
  const files = [...$('u-files').files];
  if (!files.length) return;
  const btn = $('btn-submit-upload');
  const msg = $('u-msg');
  btn.disabled = true;
  $('u-bar').hidden = false;

  try {
    for (let i = 0; i < files.length; i++) {
      setMsg(msg, `Mengunggah (${i + 1}/${files.length}) ${files[i].name}...`);
      await uploadSingleFile(
        files[i],
        {
          agentId: $('u-agent').value,
          leadName: $('u-lead').value.trim(),
          leadContact: $('u-contact').value.trim(),
          captionNote: $('u-note').value.trim(),
        },
        (p) => {
          $('u-fill').style.width = `${Math.round(((i + p) / files.length) * 100)}%`;
        }
      );
    }
    closeModals();
    await refreshState(true);
    switchView('media');
    toast(`${files.length} file berhasil diunggah`);
  } catch (err) {
    setMsg(msg, err.message, 'err');
  } finally {
    btn.disabled = false;
  }
});

$('btn-sync-drive').addEventListener('click', async () => {
  const btn = $('btn-sync-drive');
  btn.disabled = true;
  try {
    const res = await api('/api/drive/sync', { method: 'POST' });
    await refreshState(true);
    toast(`Sync selesai: ${res.synced}/${res.totalPending} file tersinkron ke Google Drive VPS-DIMSUM`);
  } catch (err) {
    toast(err.message);
    openDriveModal();
  } finally {
    btn.disabled = false;
  }
});

// 4. Google Drive Bridge Settings Modal
function syncDrivePanes() {
  const m = $('drv-mode').value;
  $('drv-pane-script').hidden = m !== 'apps_script';
  $('drv-pane-oauth').hidden = m !== 'oauth';
  $('drv-pane-sa').hidden = m !== 'service_account';
}
$('drv-mode').addEventListener('change', syncDrivePanes);

function openDriveModal() {
  const d = STATE.drive || {};
  $('drv-mode').value = d.mode && d.mode !== 'none' && d.mode !== 'env' ? d.mode : 'apps_script';
  $('drv-folder').value = d.folderId || '13gd4ud4YdFth9FLFZaPjwztvewQ4PSlP';
  $('drv-subfolder').checked = Boolean(d.createTaskSubfolder);
  $('gas-template').textContent = d.appsScriptTemplate || '';
  syncDrivePanes();
  setMsg(
    $('drv-msg'),
    d.configured
      ? `Status aktif (${d.mode})${d.lastTestedAt ? ` · Terverifikasi ${fmtDT(d.lastTestedAt)}` : ''}`
      : 'Belum terhubung. Salin kode Apps Script di atas ke script.google.com lalu tempel Web App URL-nya.',
    d.configured ? 'ok' : ''
  );
  openModal('modal-drive');
}

$('btn-drive-settings').addEventListener('click', openDriveModal);
$('btn-config-drive-2').addEventListener('click', openDriveModal);

$('btn-copy-gas').addEventListener('click', () => {
  navigator.clipboard.writeText($('gas-template').textContent);
  toast('Kode Google Apps Script disalin ke clipboard!');
});

$('form-drive').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('btn-save-drv');
  const msg = $('drv-msg');
  btn.disabled = true;
  setMsg(msg, 'Menguji koneksi ke folder Google Drive VPS-DIMSUM...');
  try {
    const out = await api('/api/drive/config', {
      method: 'POST',
      json: {
        mode: $('drv-mode').value,
        folderId: $('drv-folder').value.trim(),
        createTaskSubfolder: $('drv-subfolder').checked,
        appsScriptUrl: $('drv-script-url').value.trim(),
        oauthJson: $('drv-oauth-json').value.trim(),
        serviceAccountJson: $('drv-sa-json').value.trim(),
      },
    });
    setMsg(msg, `Berhasil terhubung ke folder "${out.folderName}"!`, 'ok');
    await refreshState(true);
    toast('Google Drive VPS-DIMSUM berhasil terhubung!');
  } catch (err) {
    setMsg(msg, err.message, 'err');
  } finally {
    btn.disabled = false;
  }
});

// ---------------- Bootstrap ----------------

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (STATE.currentView === 'overview' && STATE.agents.length) renderOverviewChart();
  }, 180);
});

(async function init() {
  const hash = location.hash.replace('#', '');
  if (VIEW_TITLES[hash]) switchView(hash);
  try {
    const auth = await api('/api/auth/check');
    if (auth.authenticated) {
      showApp();
      await refreshState(true);
    } else {
      showLogin();
    }
  } catch {
    showLogin();
  }
})();
