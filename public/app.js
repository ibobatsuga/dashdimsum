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

function makePlaceholderLandscapeSvg() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 64 52');
  s.setAttribute('class', 'camp-thumb-placeholder');
  s.setAttribute('aria-hidden', 'true');
  const sun = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  sun.setAttribute('cx', '44');
  sun.setAttribute('cy', '15');
  sun.setAttribute('r', '5.5');
  sun.setAttribute('fill', 'currentColor');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M6 44 23 22l13 15 8-9 14 16H6z');
  path.setAttribute('fill', 'currentColor');
  s.append(sun, path);
  return s;
}

const STATUS_LABEL = {
  running: 'Running',
  paused: 'Pause / Hold',
  stopped: 'Stopped',
};

const STATE = {
  agents: [],
  campaigns: {},
  media: [],
  results: [],
  reports: [],
  control: {
    questions: [],
    answeredQuestions: [],
    chatReplies: [],
    inboxTasks: [],
    inProgressTasks: [],
    waOutbox: { queued: 0, sent: 0, failed: 0 },
  },
  browserCards: [],
  kanbanMd: '',
  activity: [],
  drive: null,
  vm: null,
  gateway: null,
  gwTab: 'combos',
  selectedAgent: 'admindj',
  acTab: 'all',
  currentView: 'overview',
};

// Per-Muse unsaved draft state in Action Center
const DRAFTS = {};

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
    const n = STATE.agents.length || 6;
    return {
      id: 'all',
      code: `ALL-${n}`,
      nama: 'Semua Muse (Gabungan)',
      jenis: `${n} Pekerja`,
      divisi: `${n} Pekerja`,
      peran: `Pekerja · Kontrol serentak seluruh ${n} Muse`,
      warna: '#2d3748',
    };
  }
  return (
    STATE.agents.find((a) => a.id === id) ||
    STATE.agents[0] || {
      id,
      code: 'MUSE-01',
      nama: id,
      jenis: 'Pekerja',
      divisi: 'Pekerja',
      peran: 'Pekerja',
      warna: '#3b6fd4',
    }
  );
}

function getSavedCampaignFor(agentId) {
  if (agentId === 'all') {
    const list = STATE.agents.map((a) => a.campaign || { status: 'running', caption: '', mediaId: null, channels: ['WhatsApp', 'Email', 'Instagram'] });
    const allRunning = list.length > 0 && list.every((c) => c.status === 'running');
    const allStopped = list.length > 0 && list.every((c) => c.status === 'stopped');
    const firstCap = list[0]?.caption || '';
    const sameCap = list.length > 0 && list.every((c) => (c.caption || '') === firstCap);
    const firstMed = list[0]?.mediaId || null;
    const sameMed = list.length > 0 && list.every((c) => (c.mediaId || null) === firstMed);
    return {
      agentId: 'all',
      code: `ALL-${STATE.agents.length || 6}`,
      status: allRunning ? 'running' : allStopped ? 'stopped' : 'paused',
      caption: sameCap ? firstCap : '',
      mediaId: sameMed ? firstMed : null,
      channels: ['WhatsApp', 'Email', 'Instagram'],
      updatedAt: list.map((c) => c.updatedAt).filter(Boolean).sort().pop() || null,
    };
  }
  const ag = STATE.agents.find((a) => a.id === agentId);
  return (
    ag?.campaign || {
      agentId,
      code: ag?.code || 'MUSE-01',
      status: 'running',
      caption: '',
      mediaId: null,
      channels: ['WhatsApp', 'Email', 'Instagram'],
      updatedAt: null,
    }
  );
}

function getDraftFor(agentId) {
  if (!DRAFTS[agentId]) {
    const saved = getSavedCampaignFor(agentId);
    DRAFTS[agentId] = {
      caption: saved.caption || '',
      mediaId: saved.mediaId || null,
      channels: Array.isArray(saved.channels) && saved.channels.length ? [...saved.channels] : ['WhatsApp', 'Email', 'Instagram'],
      pendingFile: null,
      pendingPreviewUrl: null,
      pendingDims: null,
      dirty: false,
    };
  }
  return DRAFTS[agentId];
}

function resetDraftFor(agentId) {
  if (DRAFTS[agentId]?.pendingPreviewUrl) {
    URL.revokeObjectURL(DRAFTS[agentId].pendingPreviewUrl);
  }
  delete DRAFTS[agentId];
}

function syncCleanDraftsFromState() {
  Object.keys(DRAFTS).forEach((id) => {
    if (!DRAFTS[id].dirty) {
      resetDraftFor(id);
    }
  });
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

function probeMediaDimensions(file) {
  return new Promise((resolve) => {
    const done = (val) => {
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => done({ width: null, height: null }), 1500);
    const url = URL.createObjectURL(file);

    if ((file.type || '').startsWith('image/')) {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || null;
        const h = img.naturalHeight || null;
        URL.revokeObjectURL(url);
        done({ width: w, height: h });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        done({ width: null, height: null });
      };
      img.src = url;
    } else if ((file.type || '').startsWith('video/')) {
      const vid = document.createElement('video');
      vid.preload = 'metadata';
      vid.onloadedmetadata = () => {
        const w = vid.videoWidth || null;
        const h = vid.videoHeight || null;
        URL.revokeObjectURL(url);
        done({ width: w, height: h });
      };
      vid.onerror = () => {
        URL.revokeObjectURL(url);
        done({ width: null, height: null });
      };
      vid.src = url;
    } else {
      URL.revokeObjectURL(url);
      done({ width: null, height: null });
    }
  });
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
applyTheme(localStorage.getItem('dcc_theme') || 'dark');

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
    await refreshState(true);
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
  kontrol: 'Persetujuan & Kontrol Muse',
  media: 'Media Library',
  laporan: 'Outreach & Report',
  tim: 'Directory',
  gateway: 'Gateway',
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
    syncCleanDraftsFromState();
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
  const n = STATE.agents.length || 6;
  const keepFilter = $('f-agent').value;
  $('f-agent').replaceChildren(
    new Option(`Semua Muse (${n})`, ''),
    ...STATE.agents.map((a) => new Option(a.nama, a.id))
  );
  $('f-agent').value = keepFilter;

  const keepUploadTarget = $('u-agent').value;
  $('u-agent').replaceChildren(
    ...STATE.agents.map((a) => new Option(`Pasang ke ${a.nama} (#${a.code})`, a.id)),
    new Option(`Pasang ke Semua ${n} Muse Serentak (#ALL-${n})`, 'all'),
    new Option('Simpan ke Pustaka Google Drive Saja', 'library_only')
  );
  if (keepUploadTarget) $('u-agent').value = keepUploadTarget;
  else if (STATE.selectedAgent) $('u-agent').value = STATE.selectedAgent;

  const ctrlSel = $('ctrl-target');
  if (ctrlSel) {
    const keepCtrl = ctrlSel.value;
    ctrlSel.replaceChildren(
      ...STATE.agents.map((a) => new Option(`${a.nama} (#${a.code})`, a.id)),
      new Option(`Semua ${n} Muse Serentak (#ALL-${n})`, 'all')
    );
    if (keepCtrl && ([...STATE.agents.map((a) => a.id), 'all']).includes(keepCtrl)) {
      ctrlSel.value = keepCtrl;
    }
  }
}

function getFilteredAgents() {
  const fa = $('f-agent').value;
  const fs = $('f-status').value;
  const fc = $('f-channel').value;
  const fm = $('f-media').value;
  const fq = $('f-q').value.trim().toLowerCase();

  const activeFilters = [fa, fs, fc, fm, fq].filter(Boolean).length;
  $('f-count').textContent = String(activeFilters);

  return STATE.agents.filter((a) => {
    const c = a.campaign || { status: 'running', caption: '', mediaId: null, channels: [] };
    if (STATE.acTab === 'running' && c.status !== 'running') return false;
    if (STATE.acTab === 'paused' && c.status === 'running') return false;
    if (fa && a.id !== fa) return false;
    if (fs && c.status !== fs) return false;
    if (fc && !(c.channels || []).includes(fc)) return false;
    if (fm === 'with' && !c.mediaId) return false;
    if (fm === 'without' && c.mediaId) return false;
    if (fq) {
      const hay = `${a.nama} ${a.code} ${a.divisi} ${a.peran} ${c.caption || ''} ${c.media?.fileName || ''}`.toLowerCase();
      if (!hay.includes(fq.replace(/^#/, ''))) return false;
    }
    return true;
  });
}

['f-agent', 'f-status', 'f-channel', 'f-media'].forEach((id) =>
  $(id).addEventListener('change', () => {
    if (id === 'f-agent' && $('f-agent').value) {
      STATE.selectedAgent = $('f-agent').value;
    }
    renderOverview();
  })
);
$('f-q').addEventListener('input', () => renderOverview());

document.querySelectorAll('[data-ac]').forEach((btn) => {
  btn.addEventListener('click', () => {
    STATE.acTab = btn.dataset.ac;
    document.querySelectorAll('[data-ac]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    renderActionCenter();
  });
});

$('btn-select-all-muse').addEventListener('click', () => {
  STATE.selectedAgent = 'all';
  renderActionCenter();
  $('c-caption').focus();
});

function renderAll() {
  const drvOk = Boolean(STATE.drive?.configured && !STATE.drive?.lastError);
  $('drive-dot').classList.toggle('ok', drvOk);
  const qCount = (STATE.control?.questions || []).length;
  const navBadge = $('nav-q-badge');
  const railDot = $('rail-q-dot');
  if (navBadge) {
    navBadge.hidden = qCount === 0;
    navBadge.textContent = String(qCount);
  }
  if (railDot) {
    railDot.hidden = qCount === 0;
  }
  renderOverview();
  renderControlCenter();
  renderMediaLibrary();
  renderOutputsAndLogs();
  renderTeamDirectory();
  renderGateway();
}

// ---------------- Overview Rendering ----------------

function renderOverview() {
  renderOverviewChart();
  renderProductivityStems();
  renderActionCenter();
}

function renderOverviewChart() {
  const runningN = STATE.agents.filter((a) => (a.campaign?.status || 'running') === 'running').length;
  const holdN = STATE.agents.filter((a) => a.campaign?.status === 'paused' || a.campaign?.status === 'stopped').length;
  const reportsN = (STATE.reports || []).length;

  const series = [
    ...STATE.agents.map((a) => ({
      key: a.id,
      short: a.nama,
      full: `${a.nama} (${STATUS_LABEL[a.campaign?.status || 'running']})`,
      val: (a.reportCount || 0) + ((a.campaign?.status || 'running') === 'running' ? 1 : 0),
      unit: 'aktivitas',
      isAgent: true,
    })),
    { key: '_running', short: 'Running', full: 'Campaign Jalan', val: runningN, unit: 'muse', isAgent: false },
    { key: '_hold', short: 'Hold/Stop', full: 'Campaign Dijeda/Stop', val: holdN, unit: 'muse', isAgent: false },
    { key: '_reports', short: 'Laporan', full: 'Laporan Outreach', val: reportsN, unit: 'laporan', isAgent: false },
    { key: '_media', short: 'Media', full: 'Media Drive VPS-DIMSUM', val: STATE.media.length, unit: 'file', isAgent: false },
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
      } else if (item.key === '_reports') {
        switchView('laporan');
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
  bub.append(el('span', null, item.full), el('b', null, `${item.val} ${item.unit || ''}`));
  bub.style.left = `${col.offsetLeft + col.offsetWidth / 2}px`;
  bub.style.top = `${Math.max(36, bar.offsetTop - 8)}px`;
  plot.append(bub);
}

function renderProductivityStems() {
  const totalMuse = Math.max(4, STATE.agents.length);
  const runningN = STATE.agents.filter((a) => (a.campaign?.status || 'running') === 'running').length;
  const pausedN = STATE.agents.filter((a) => a.campaign?.status === 'paused').length;
  const stoppedN = STATE.agents.filter((a) => a.campaign?.status === 'stopped').length;
  const mediaN = STATE.media.length;
  const reportsN = (STATE.reports || []).length;

  $('stat-running').textContent = `${runningN}/${totalMuse}`;
  $('stat-reports-pill').textContent = `${reportsN} laporan`;

  const availDisk = STATE.vm?.disk ? fmtSize(STATE.vm.disk.availBytes) : '16 GB';
  const drvText = STATE.drive?.configured
    ? 'Google Drive VPS-DIMSUM terhubung'
    : `Drive belum di-link (${STATE.drive?.pendingSyncCount || 0} antre sync)`;
  $('stat-vm-sub').textContent = `VM vps-dimsum aktif · Sisa /data ${availDisk} · ${drvText}`;

  const stems = [
    { label: 'Running', n: runningN, pct: Math.round((runningN / totalMuse) * 100), color: 'var(--blue)', bg: 'var(--blue-soft)' },
    { label: 'Hold', n: pausedN, pct: Math.round((pausedN / totalMuse) * 100), color: 'var(--orange-bar)', bg: 'var(--orange-soft)' },
    { label: 'Stop', n: stoppedN, pct: Math.round((stoppedN / totalMuse) * 100), color: 'var(--pink-bar)', bg: 'var(--pink-soft)' },
    { label: 'Media', n: mediaN, pct: Math.min(100, mediaN * 25), color: 'var(--purple-bar)', bg: 'var(--purple-soft)' },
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

// ---------------- Action Center & Campaign Control ----------------

function countAgentReports(fileKey) {
  const mine = (STATE.reports || []).filter((r) => r.name.toUpperCase().includes(fileKey));
  const done = mine.filter((r) => detectReportCategory(r.name, r.preview) === 'done').length;
  return { done, total: mine.length };
}

async function quickSetCampaignStatus(targetId, nextStatus, triggerBtn = null) {
  if (triggerBtn) triggerBtn.disabled = true;
  try {
    await api(`/api/campaigns/${encodeURIComponent(targetId)}`, {
      method: 'PATCH',
      json: { status: nextStatus },
    });
    const labelName = targetId === 'all' ? `Semua ${STATE.agents.length || 6} Muse` : agentById(targetId).nama;
    await refreshState(true);
    toast(
      nextStatus === 'running'
        ? `Campaign ${labelName} dijalankan (Running)`
        : nextStatus === 'paused'
          ? `Campaign ${labelName} ditahan sementara (Pause / Hold)`
          : `Campaign ${labelName} dihentikan (Stopped)`
    );
  } catch (err) {
    toast(err.message);
  } finally {
    if (triggerBtn) triggerBtn.disabled = false;
  }
}

function renderActionCenter() {
  const visibleAgents = getFilteredAgents();
  const allSaved = getSavedCampaignFor('all');
  const totalDoneRep = (STATE.reports || []).filter((r) => detectReportCategory(r.name, r.preview) === 'done').length;
  const totalRep = (STATE.reports || []).length;

  const rows = [
    ...visibleAgents.map((a) => {
      const rep = countAgentReports(a.fileKey);
      return {
        id: a.id,
        nama: a.nama,
        peran: a.peran,
        warna: a.warna,
        status: a.campaign?.status || 'running',
        ratio: `${rep.done}/${rep.total}`,
      };
    }),
    {
      id: 'all',
      nama: 'Semua Muse (Gabungan)',
      peran: `Pekerja · Kontrol serentak campaign ${STATE.agents.length || 6} Muse`,
      warna: '#2d3748',
      status: allSaved.status,
      ratio: `${totalDoneRep}/${totalRep}`,
    },
  ];

  // Keep selectedAgent valid
  if (STATE.selectedAgent !== 'all' && !STATE.agents.some((a) => a.id === STATE.selectedAgent)) {
    STATE.selectedAgent = STATE.agents[0]?.id || 'admindj';
  }

  const listEl = $('people-list');
  listEl.replaceChildren(
    ...rows.map((r) => {
      const isSelected = STATE.selectedAgent === r.id;
      const isRunning = r.status === 'running';
      const row = el('div', 'person-row' + (isSelected ? ' on' : ''));
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(isSelected));
      row.tabIndex = 0;

      const ava = el('div', 'ava', initials(r.nama));
      ava.style.background = r.warna;

      const textWrap = el('div', 'person-text');
      textWrap.append(el('div', 'person-name', r.nama), el('div', 'person-sub muted', r.peran));

      const toggleBtn = el('button', 'camp-toggle-btn');
      toggleBtn.type = 'button';
      toggleBtn.title = isRunning ? `Pause / Hold campaign ${r.nama}` : `Start campaign ${r.nama}`;
      toggleBtn.append(svgIcon(isRunning ? 'pause' : 'play'));
      const stack = el('span', 'ct-stack');
      stack.append(el('span', 'ct-top', isRunning ? 'Pause' : 'Start'), el('span', 'ct-sub', 'Campaign'));
      toggleBtn.append(stack);

      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        STATE.selectedAgent = r.id;
        quickSetCampaignStatus(r.id, isRunning ? 'paused' : 'running', toggleBtn);
      });

      const num = el('span', 'person-num', r.ratio);
      num.title = 'Laporan Selesai / Total Laporan';

      row.append(ava, textWrap, toggleBtn, num);

      const selectThis = () => {
        STATE.selectedAgent = r.id;
        renderOverview();
      };
      row.addEventListener('click', selectThis);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectThis();
        }
      });
      return row;
    })
  );

  renderCampaignDetailPanel();
}

function renderCampaignDetailPanel() {
  const selId = STATE.selectedAgent;
  const meta = agentById(selId);
  const draft = getDraftFor(selId);

  $('p-ava').textContent = initials(meta.nama);
  $('p-ava').style.background = meta.warna || 'rgba(255,255,255,0.22)';
  $('p-name').textContent = meta.nama;
  $('p-role').textContent = meta.peran;
  $('p-divisi').textContent = meta.divisi || 'Pekerja';
  $('p-code').textContent = `#${meta.code}`;

  // Caption textarea & counter
  const capEl = $('c-caption');
  if (document.activeElement !== capEl || capEl.value !== draft.caption) {
    capEl.value = draft.caption;
  }
  updateCaptionCounter();

  // Image Campaign Box
  renderCampaignMediaBox(draft);

  // Channels & Unsaved badge
  document.querySelectorAll('[data-chan]').forEach((btn) => {
    const on = (draft.channels || []).includes(btn.dataset.chan);
    btn.setAttribute('aria-pressed', String(on));
  });

  $('c-dirty-indicator').hidden = !draft.dirty;
}

function updateCaptionCounter() {
  const len = ($('c-caption').value || '').length;
  $('c-char-count').textContent = `${len.toLocaleString('id-ID')} / 2.200`;
}

function resolveDraftMediaDisplay(draft) {
  if (draft.pendingFile) {
    const dims =
      draft.pendingDims?.width && draft.pendingDims?.height
        ? `${draft.pendingDims.width} × ${draft.pendingDims.height} · `
        : '';
    return {
      hasMedia: true,
      isPending: true,
      fileName: draft.pendingFile.name,
      metaText: `${dims}${fmtSize(draft.pendingFile.size)} (siap di-save ke Drive)`,
      previewUrl: draft.pendingPreviewUrl,
      isVideo: (draft.pendingFile.type || '').startsWith('video/'),
      driveUrl: GDRIVE_FOLDER_URL,
    };
  }
  if (draft.mediaId) {
    const m = STATE.media.find((x) => x.id === draft.mediaId);
    if (m) {
      const dims = m.width && m.height ? `${m.width} × ${m.height} · ` : '';
      return {
        hasMedia: true,
        isPending: false,
        fileName: m.fileName,
        metaText: `${dims}${fmtSize(m.size)}`,
        previewUrl: m.previewUrl || `/api/media/raw?id=${encodeURIComponent(m.id)}`,
        rawUrl: `/api/media/raw?id=${encodeURIComponent(m.id)}`,
        isVideo: (m.mimeType || '').startsWith('video/'),
        driveUrl: m.driveViewUrl || GDRIVE_FOLDER_URL,
      };
    }
  }
  return {
    hasMedia: false,
    isPending: false,
    fileName: '',
    metaText: '',
    previewUrl: null,
    isVideo: false,
    driveUrl: GDRIVE_FOLDER_URL,
  };
}

function renderCampaignMediaBox(draft) {
  const info = resolveDraftMediaDisplay(draft);
  const thumb = $('c-thumb-box');
  thumb.replaceChildren();

  if (info.hasMedia && info.previewUrl) {
    if (info.isVideo) {
      const v = document.createElement('video');
      v.src = info.rawUrl || info.previewUrl;
      v.muted = true;
      v.playsInline = true;
      thumb.append(v);
    } else {
      const img = document.createElement('img');
      img.src = info.previewUrl;
      img.alt = info.fileName;
      img.onerror = () => {
        if (info.rawUrl && img.src !== location.origin + info.rawUrl) {
          img.src = info.rawUrl;
        } else {
          thumb.replaceChildren(makePlaceholderLandscapeSvg());
        }
      };
      thumb.append(img);
    }
  } else {
    thumb.append(makePlaceholderLandscapeSvg());
  }

  const nameEl = $('c-img-name');
  nameEl.hidden = !info.hasMedia;
  nameEl.textContent = info.fileName;
  nameEl.title = info.fileName || '';
  $('btn-img-preview').disabled = !info.hasMedia;
  $('btn-img-delete').disabled = !info.hasMedia;
}

// Event Listeners inside Campaign Panel
$('btn-focus-edit').addEventListener('click', () => {
  const cap = $('c-caption');
  cap.focus();
  cap.setSelectionRange(cap.value.length, cap.value.length);
});

$('c-caption').addEventListener('input', () => {
  const draft = getDraftFor(STATE.selectedAgent);
  draft.caption = $('c-caption').value;
  draft.dirty = true;
  $('c-dirty-indicator').hidden = false;
  updateCaptionCounter();
});

document.querySelectorAll('[data-chan]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const draft = getDraftFor(STATE.selectedAgent);
    const ch = btn.dataset.chan;
    const set = new Set(draft.channels || []);
    if (set.has(ch) && set.size > 1) set.delete(ch);
    else set.add(ch);
    draft.channels = [...set];
    draft.dirty = true;
    renderCampaignDetailPanel();
  });
});

$('btn-img-upload').addEventListener('click', () => $('c-file').click());

$('c-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;

  const draft = getDraftFor(STATE.selectedAgent);
  if (draft.pendingPreviewUrl) URL.revokeObjectURL(draft.pendingPreviewUrl);

  const dims = await probeMediaDimensions(file);
  draft.pendingFile = file;
  draft.pendingPreviewUrl = URL.createObjectURL(file);
  draft.pendingDims = dims;
  draft.dirty = true;
  renderCampaignDetailPanel();
  toast(`File "${file.name}" dipilih — klik Save Campaign untuk menerapkan`);
});

function openActiveMediaPreview() {
  const draft = getDraftFor(STATE.selectedAgent);
  const info = resolveDraftMediaDisplay(draft);
  if (!info.hasMedia) return;

  $('mp-heading').textContent = info.fileName;
  $('mp-meta').textContent = info.metaText;
  $('mp-drive-link').href = info.driveUrl || GDRIVE_FOLDER_URL;

  const stage = $('mp-stage');
  stage.replaceChildren();
  if (info.isVideo) {
    const v = document.createElement('video');
    v.src = info.rawUrl || info.previewUrl;
    v.controls = true;
    v.autoplay = true;
    stage.append(v);
  } else {
    const img = document.createElement('img');
    img.src = info.previewUrl;
    img.alt = info.fileName;
    if (info.rawUrl) {
      img.onerror = () => {
        img.onerror = null;
        img.src = info.rawUrl;
      };
    }
    stage.append(img);
  }
  openModal('modal-preview');
}

$('btn-img-preview').addEventListener('click', openActiveMediaPreview);
$('c-thumb-box').addEventListener('click', () => {
  const draft = getDraftFor(STATE.selectedAgent);
  if (resolveDraftMediaDisplay(draft).hasMedia) openActiveMediaPreview();
  else $('c-file').click();
});

$('btn-img-delete').addEventListener('click', () => {
  const draft = getDraftFor(STATE.selectedAgent);
  if (draft.pendingPreviewUrl) URL.revokeObjectURL(draft.pendingPreviewUrl);
  draft.pendingFile = null;
  draft.pendingPreviewUrl = null;
  draft.pendingDims = null;
  draft.mediaId = null;
  draft.dirty = true;
  renderCampaignDetailPanel();
  toast('Gambar dihapus dari draft — klik Save Campaign untuk menyimpan');
});

$('btn-camp-discard').addEventListener('click', () => {
  resetDraftFor(STATE.selectedAgent);
  renderCampaignDetailPanel();
  toast('Edit dibatalkan — kembali ke konten campaign yang tersimpan');
});

$('btn-camp-save').addEventListener('click', async () => {
  const targetId = STATE.selectedAgent;
  const draft = getDraftFor(targetId);
  const saveBtn = $('btn-camp-save');
  const discardBtn = $('btn-camp-discard');
  const saveLbl = $('btn-camp-save-lbl');

  saveBtn.disabled = true;
  discardBtn.disabled = true;
  saveLbl.textContent = 'Menyimpan...';

  try {
    let finalMediaId = draft.mediaId;

    if (draft.pendingFile) {
      $('c-upload-wrap').hidden = false;
      $('c-upload-fill').style.width = '8%';
      $('c-upload-txt').textContent = `Mengunggah "${draft.pendingFile.name}" ke Google Drive VPS-DIMSUM...`;

      const med = await uploadSingleFile(
        draft.pendingFile,
        {
          agentId: targetId,
          width: draft.pendingDims?.width || null,
          height: draft.pendingDims?.height || null,
        },
        (p) => {
          $('c-upload-fill').style.width = `${Math.max(8, Math.round(p * 100))}%`;
        }
      );
      finalMediaId = med.id;
    }

    $('c-upload-txt').textContent = 'Menyinkronkan campaign ke vps-dimsum...';
    await api(`/api/campaigns/${encodeURIComponent(targetId)}`, {
      method: 'PATCH',
      json: {
        caption: draft.caption,
        mediaId: finalMediaId,
        channels: draft.channels,
      },
    });

    resetDraftFor(targetId);
    await refreshState(true);
    const labelName = targetId === 'all' ? `Semua ${STATE.agents.length || 6} Muse` : agentById(targetId).nama;
    toast(`Campaign ${labelName} berhasil disimpan & disinkronkan!`);
  } catch (err) {
    toast('Gagal menyimpan campaign: ' + err.message);
  } finally {
    $('c-upload-wrap').hidden = true;
    saveBtn.disabled = false;
    discardBtn.disabled = false;
    saveLbl.textContent = 'Save Campaign';
  }
});

// ---------------- Media Library (Google Drive VPS-DIMSUM) ----------------

function renderMediaLibrary() {
  const d = STATE.drive || {};
  $('drive-banner-desc').textContent = d.configured
    ? `Terhubung aktif (${d.mode}) ke folder Google Drive VPS-DIMSUM (${d.folderId}). Setiap upload baru otomatis tersimpan di Google Drive & /data/workspace/media.`
    : `Mode staging VM aktif (${d.pendingSyncCount || 0} file menunggu sync). Klik "Koneksi Drive" bila ingin menautkan ulang Google Drive.`;

  const grid = $('media-grid');
  if (!STATE.media.length) {
    const empty = el('div', 'card');
    empty.append(
      el('h3', null, 'Belum ada gambar / video campaign yang diunggah'),
      el('p', 'muted small', 'Unggah gambar dari panel Edit Campaign di Overview atau klik tombol "Upload Media Baru" di atas.')
    );
    grid.replaceChildren(empty);
    return;
  }

  grid.replaceChildren(
    ...STATE.media.map((m) => {
      const card = el('article', 'media-card');
      const prev = el('div', 'media-preview');

      if ((m.mimeType || '').startsWith('image/')) {
        const img = document.createElement('img');
        img.src = m.previewUrl;
        img.alt = m.fileName;
        img.loading = 'lazy';
        img.onerror = () => {
          img.onerror = null;
          img.src = `/api/media/raw?id=${encodeURIComponent(m.id)}`;
        };
        prev.append(img);
      } else if ((m.mimeType || '').startsWith('video/')) {
        const vid = document.createElement('video');
        vid.src = `/api/media/raw?id=${encodeURIComponent(m.id)}`;
        vid.controls = true;
        vid.preload = 'metadata';
        prev.append(vid);
      } else {
        prev.append(svgIcon('clip', 'width:40px;height:40px;color:var(--blue)'));
      }

      const body = el('div', 'media-body');
      const syncChip = el(
        'span',
        `chip ${m.driveStatus === 'synced' ? 'c-done' : 'c-paused'}`,
        m.driveStatus === 'synced' ? 'Tersimpan di Google Drive' : 'Tersimpan di VM'
      );
      syncChip.style.alignSelf = 'flex-start';

      const usedBy = STATE.agents.filter((a) => a.campaign?.mediaId === m.id).map((a) => a.nama);
      const dims = m.width && m.height ? `${m.width} × ${m.height} · ` : '';

      body.append(
        syncChip,
        el('div', 'task-title', m.fileName),
        el('div', 'muted small', `${dims}${fmtSize(m.size)} · ${fmtDT(m.createdAt)}`),
        el('div', 'small', usedBy.length ? `Aktif dipakai oleh: ${usedBy.join(', ')}` : 'Tersedia di pustaka Drive VPS-DIMSUM')
      );

      const acts = el('div', 'task-actions');
      acts.style.marginTop = 'auto';

      const openA = el('a', 'btn btn-sm btn-ghost', 'Buka di Drive');
      openA.href = m.driveViewUrl || GDRIVE_FOLDER_URL;
      openA.target = '_blank';
      openA.rel = 'noopener';

      const targetAg = STATE.selectedAgent === 'all' ? 'Semua Muse' : agentById(STATE.selectedAgent).nama;
      const useBtn = el('button', 'btn btn-sm btn-blue', `Pakai di ${targetAg}`);
      useBtn.type = 'button';
      useBtn.addEventListener('click', async () => {
        useBtn.disabled = true;
        try {
          await api(`/api/campaigns/${encodeURIComponent(STATE.selectedAgent)}`, {
            method: 'PATCH',
            json: { mediaId: m.id },
          });
          resetDraftFor(STATE.selectedAgent);
          await refreshState(true);
          switchView('overview');
          toast(`"${m.fileName}" dipasang sebagai Image Campaign ${targetAg}`);
        } catch (err) {
          toast(err.message);
        } finally {
          useBtn.disabled = false;
        }
      });

      acts.append(openA, useBtn);
      body.append(acts);
      card.append(prev, body);
      return card;
    })
  );
}

// ---------------- Reports, Kanban & Team Directory ----------------

let repFilter = 'all';

function detectReportCategory(name) {
  if (name.toUpperCase().startsWith('RENCANA_') || /akan datang|upcoming|jadwal|rencana/i.test(name)) return 'upcoming';
  return 'done';
}

function detectReportAgent(name, preview = '') {
  const s = `${name} ${preview.slice(0, 250)}`.toLowerCase();
  if (s.includes('admindj') || s.includes('admin dj') || s.includes('admin_dj')) return 'Admin DJ';
  if (s.includes('jingle')) return 'Bikin Jingle';
  if (s.includes('indovoiceover') || s.includes('voiceover')) return 'Indovoiceover';
  if (s.includes('printpose') || s.includes('print')) return 'Print & Pose';
  if (s.includes('instadeck')) return 'Instadeck';
  if (s.includes('fluxy')) return 'Fluxy';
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
    ...(STATE.reports || []).map((x) => ({
      ...x,
      folder: 'reports',
      cat: detectReportCategory(x.name),
      muse: detectReportAgent(x.name, x.preview),
    })),
    ...(STATE.results || []).map((x) => ({
      ...x,
      folder: 'results',
      cat: 'done',
      muse: detectReportAgent(x.name, x.preview),
    })),
  ].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const combined = allItems.filter((item) => repFilter === 'all' || item.cat === repFilter);

  $('outputs-list').replaceChildren(
    ...(combined.length
      ? combined.map((item) => {
          const box = el('div', 'task-card');
          const top = el('div');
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
      : [el('p', 'muted small', 'Belum ada laporan pada kategori ini di /data/workspace/reports.')])
  );

  $('kanban-raw').textContent = STATE.kanbanMd || 'KANBAN.md kosong.';

  $('activity-list').replaceChildren(
    ...(STATE.activity.length
      ? STATE.activity.map((ac) => {
          const row = el('div', 'file-row');
          row.append(el('span', null, ac.text), el('span', 'muted small', fmtDT(ac.at)));
          return row;
        })
      : [el('p', 'muted small', 'Belum ada riwayat perubahan campaign.')])
  );
}

function makeMetaPill(iconName, k, v) {
  const p = el('div', 'meta-pill');
  const mi = el('span', 'mi');
  mi.append(svgIcon(iconName));
  const txt = el('div');
  txt.append(el('div', 'mk', k), el('div', 'mv', v));
  p.append(mi, txt);
  return p;
}

function renderTeamDirectory() {
  $('muse-grid').replaceChildren(
    ...STATE.agents.map((a) => {
      const c = a.campaign || { status: 'running', channels: ['WhatsApp', 'Email', 'Instagram'] };
      const st = c.status || 'running';
      const rep = countAgentReports(a.fileKey);
      const card = el('div', 'card');

      const head = el('div', 'panel-who');
      head.style.justifyContent = 'space-between';
      const left = el('div', 'panel-who');
      const ava = el('div', 'ava', initials(a.nama));
      ava.style.background = a.warna;
      const tWrap = el('div');
      tWrap.append(el('h2', null, a.nama), el('div', 'muted small', `#${a.code} · ${a.divisi}`));
      left.append(ava, tWrap);

      const chipCls = st === 'running' ? 'c-running' : st === 'paused' ? 'c-paused' : 'c-stopped';
      head.append(left, el('span', `chip ${chipCls}`, STATUS_LABEL[st]));

      const pRole = el('p', 'muted', a.peran);
      pRole.style.margin = '12px 0';

      const stats = el('div', 'task-meta');
      stats.append(
        makeMetaPill('send', 'Channel', (c.channels || ['WA', 'Email', 'IG']).join(', ')),
        makeMetaPill('doc', 'Laporan', `${rep.done} selesai · ${rep.total - rep.done} rencana`),
        makeMetaPill('clock', 'Check-in VM', a.lastSeenAt ? fmtDT(a.lastSeenAt) : 'Aktif tiap jam')
      );

      const acts = el('div', 'task-actions');
      const bOpen = el('button', 'btn btn-blue btn-sm', 'Atur Campaign');
      bOpen.type = 'button';
      bOpen.addEventListener('click', () => {
        STATE.selectedAgent = a.id;
        switchView('overview');
      });

      const bCopy = el('button', 'btn btn-ghost btn-sm', 'Salin Protokol Muse');
      bCopy.type = 'button';
      bCopy.addEventListener('click', () => {
        const prompt = `Setiap jam (menit :00 WIB) dan sebelum mengirim campaign Sales/Marketing (Email/WhatsApp/Instagram), baca file \`/data/workspace/campaigns/${a.fileKey}.md\` di VM \`vps-dimsum\`. Jika status **PAUSED / HOLD** atau **STOPPED**, tahan pengiriman keluar sampai kembali **RUNNING**. Jika ada pembaruan Caption atau Image Campaign di Google Drive VPS-DIMSUM (${GDRIVE_FOLDER_URL}), gunakan versi terbaru tersebut. Tetap kirim laporan \`SELESAI_${a.fileKey}_...\` dan \`RENCANA_${a.fileKey}_...\` ke \`/data/workspace/reports/\`.`;
        navigator.clipboard.writeText(prompt);
        toast(`Protokol sinkronisasi ${a.nama} disalin`);
      });

      acts.append(bOpen, bCopy);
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

async function uploadSingleFile(file, meta = {}, onProgress) {
  const init = await api('/api/media/init', {
    method: 'POST',
    json: {
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
    },
  });

  let driveFileId = null;
  let driveViewUrl = null;
  let driveDownloadUrl = null;
  let driveError = null;
  let alreadyStagedOnVm = false;

  // Strategy 1: Direct Browser -> Google Drive Resumable Upload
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
        xhr.onerror = () => reject(new Error('Koneksi langsung ke Google Drive gagal'));
        xhr.send(file);
      });
      driveFileId = uploaded.id;
      driveViewUrl = uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;
      driveDownloadUrl = `https://drive.google.com/uc?export=download&id=${uploaded.id}`;
    } catch (err) {
      driveError = err.message;
    }
  }

  // Strategy 2: Direct Browser -> Google Apps Script Web App (CORS text/plain)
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

  // Strategy 3: Multi-Chunk Streaming into vps-dimsum (/data/workspace/media)
  if (!driveFileId) {
    const CHUNK_SIZE = 3 * 1024 * 1024;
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
      width: meta.width || null,
      height: meta.height || null,
      driveFileId,
      driveViewUrl,
      driveDownloadUrl,
      driveError,
      alreadyStagedOnVm,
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
  $('mp-stage').replaceChildren();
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

// Standalone Media Upload Modal
function openStandaloneUploadModal() {
  $('form-upload-only').reset();
  populateSelects();
  $('u-bar').hidden = true;
  setMsg($('u-msg'), '');
  openModal('modal-upload');
}

$('btn-open-upload-modal').addEventListener('click', openStandaloneUploadModal);
$('btn-top-upload').addEventListener('click', openStandaloneUploadModal);

$('form-upload-only').addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = $('u-files').files?.[0];
  if (!file) return;
  const target = $('u-agent').value;
  const btn = $('btn-submit-upload');
  const msg = $('u-msg');
  btn.disabled = true;
  $('u-bar').hidden = false;

  try {
    setMsg(msg, `Mengunggah "${file.name}" ke Google Drive VPS-DIMSUM...`);
    const dims = await probeMediaDimensions(file);
    const med = await uploadSingleFile(
      file,
      {
        agentId: target === 'library_only' ? 'all' : target,
        width: dims.width,
        height: dims.height,
      },
      (p) => {
        $('u-fill').style.width = `${Math.round(p * 100)}%`;
      }
    );

    if (target !== 'library_only') {
      setMsg(msg, 'Memasang media ke campaign aktif...');
      await api(`/api/campaigns/${encodeURIComponent(target)}`, {
        method: 'PATCH',
        json: { mediaId: med.id },
      });
      resetDraftFor(target);
    }

    closeModals();
    await refreshState(true);
    toast(
      target === 'library_only'
        ? `"${file.name}" tersimpan di Google Drive VPS-DIMSUM`
        : `"${file.name}" diunggah & dipasang ke campaign!`
    );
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

// Google Drive Bridge Settings Modal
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
  $('gas-template').textContent = d.appsScriptTemplate || '';
  syncDrivePanes();
  setMsg(
    $('drv-msg'),
    d.configured
      ? `Terhubung aktif (${d.mode})${d.lastTestedAt ? ` · Terverifikasi ${fmtDT(d.lastTestedAt)}` : ''}`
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

// ---------------- Direct Control & Approval Center (Tanpa Browser Laptop Lama) ----------------

const MUSE_GMAIL_HINT = {
  admindj: 'sundayspinc@gmail.com',
  jingle: 'bikinjingleindonesia@gmail.com',
  indovoiceover: 'academy.indovoiceover@gmail.com',
  printpose: 'pnpstudio2026@gmail.com',
  instadeck: 'Akun Instadeck (aktif di server vps-dimsum)',
  fluxy: 'Akun Fluxy (aktif di server vps-dimsum)',
};

const MUSE_GW_ACC = {
  admindj: 'acc_admin_dj',
  jingle: 'acc_bikin_jingle',
  indovoiceover: 'acc_indovoiceover',
  printpose: 'acc_print_pose',
  instadeck: 'acc_instadeck',
  fluxy: 'acc_fluxy',
};

function detectAgentObjFromFilename(name, preview = '') {
  const s = `${name} ${preview.slice(0, 200)}`.toLowerCase();
  return (
    STATE.agents.find(
      (a) =>
        s.startsWith((a.prefix || a.id) + '-') ||
        s.includes(a.id) ||
        s.includes((a.fileKey || '').toLowerCase()) ||
        s.includes((a.nama || '').toLowerCase())
    ) || null
  );
}

function renderControlCenter() {
  const ctrl = STATE.control || {};
  const questions = ctrl.questions || [];
  const answered = ctrl.answeredQuestions || [];
  const replies = ctrl.chatReplies || [];
  const inbox = ctrl.inboxTasks || [];
  const inProg = ctrl.inProgressTasks || [];
  const wa = ctrl.waOutbox || { queued: 0, sent: 0, failed: 0 };

  const kpiBox = $('ctrl-kpis');
  if (kpiBox) {
    const items = [
      {
        title: 'Menunggu Persetujuan Anda',
        val: `${questions.length} Permintaan`,
        sub: questions.length
          ? 'Langsung setujui atau jawab di bawah tanpa buka browser lama'
          : 'Semua pertanyaan Muse sudah terjawab',
      },
      {
        title: 'Balasan Chat Muse',
        val: `${replies.length} Balasan`,
        sub: 'Tersimpan di /data/workspace/chat/ server vps-dimsum',
      },
      {
        title: 'Antrean Tugas di Server',
        val: `${inbox.length} Baru · ${inProg.length} Jalan`,
        sub: 'Dieksekusi otomatis oleh jadwal rutin Muse',
      },
      {
        title: 'Jalur WA Server (WAHA)',
        val: `${wa.sent || 0} Terkirim · ${wa.queued || 0} Antre`,
        sub: `Berjalan langsung dari server (08.00–21.00 WIB) · ${wa.failed || 0} kendala`,
      },
    ];
    kpiBox.replaceChildren(
      ...items.map((d) => {
        const c = el('div', 'card');
        c.append(el('div', 'muted small', d.title), el('div', 'gw-kpi-val', d.val), el('div', 'muted small', d.sub));
        return c;
      })
    );
  }

  if ($('ctrl-answered-count')) {
    $('ctrl-answered-count').textContent = String(answered.length);
  }

  // 1. Open Questions / Approval Requests
  const qList = $('ctrl-questions-list');
  if (qList) {
    if (!questions.length) {
      const empty = el('div', 'file-row');
      empty.append(
        el('span', null, 'Tidak ada permintaan persetujuan yang tertahan saat ini. Semua Muse berjalan sesuai aturan campaign.'),
        el('span', 'chip c-done', 'Bersih')
      );
      qList.replaceChildren(empty);
    } else {
      qList.replaceChildren(
        ...questions.map((q) => {
          const ag = detectAgentObjFromFilename(q.name, q.preview);
          const card = el('div', 'q-approval-card');

          const head = el('div');
          head.style.display = 'flex';
          head.style.justifyContent = 'space-between';
          head.style.alignItems = 'flex-start';
          head.style.gap = '10px';
          head.style.flexWrap = 'wrap';

          const left = el('div');
          left.append(
            el('div', 'task-title', q.name),
            el('div', 'muted small', `${ag ? `${ag.nama} (#${ag.code})` : 'Tim Muse'} · ${fmtDT(q.updatedAt)} · ${fmtSize(q.size)}`)
          );
          head.append(left, el('span', 'chip c-paused', 'Menunggu Keputusan CEO'));
          card.append(head);

          const body = el('div', 'code-block', q.preview || '(File kosong)');
          body.style.maxHeight = '320px';
          body.style.overflowY = 'auto';
          body.style.whiteSpace = 'pre-wrap';
          card.append(body);

          const replyBox = el('div', 'q-reply-box');
          const ta = el('textarea', 'in');
          ta.rows = 3;
          ta.placeholder = 'Tulis keputusan / jawaban Anda di sini, atau klik tombol persetujuan cepat di bawah...';

          const presets = el('div');
          presets.style.display = 'flex';
          presets.style.gap = '8px';
          presets.style.flexWrap = 'wrap';

          const bPresetOk = el('button', 'btn btn-sm btn-ghost', 'Isi: Setujui Rekomendasi / Draf Muse');
          bPresetOk.type = 'button';
          bPresetOk.onclick = () => {
            ta.value =
              'DISETUJUI oleh Owner lewat Dashboard CEO. Silakan jalankan sesuai rekomendasi/draf yang diajukan pada file pertanyaan ini, tetap patuhi aturan anti-duplikat dan status gate campaign.';
            ta.focus();
          };

          const bPresetHold = el('button', 'btn btn-sm btn-ghost', 'Isi: Tahan Sementara');
          bPresetHold.type = 'button';
          bPresetHold.onclick = () => {
            ta.value = 'TAHAN DULU sementara sampai ada instruksi lanjutan dari Owner lewat Dashboard.';
            ta.focus();
          };
          presets.append(bPresetOk, bPresetHold);

          const foot = el('div');
          foot.style.display = 'flex';
          foot.style.justifyContent = 'flex-end';
          foot.style.gap = '8px';
          foot.style.flexWrap = 'wrap';

          const bSendAns = el('button', 'btn btn-blue btn-sm');
          bSendAns.type = 'button';
          bSendAns.append(svgIcon('check', 'width:15px;height:15px'), 'Setujui & Kirim Jawaban ke Muse');
          bSendAns.onclick = async () => {
            const val = ta.value.trim();
            if (!val) {
              toast('Klik salah satu tombol isi cepat atau tulis keputusan Anda terlebih dahulu.');
              ta.focus();
              return;
            }
            bSendAns.disabled = true;
            try {
              const out = await api('/api/control/answer', {
                method: 'POST',
                json: {
                  questionFile: q.name,
                  agentId: ag?.id || '',
                  decision: 'approved',
                  answerText: val,
                  archiveQuestion: true,
                },
              });
              await refreshState(true);
              toast(`Keputusan terkirim ke ${out.agent} (tasks/inbox/${out.taskName})`);
            } catch (err) {
              toast(err.message);
            } finally {
              bSendAns.disabled = false;
            }
          };

          foot.append(bSendAns);
          replyBox.append(presets, ta, foot);
          card.append(replyBox);
          return card;
        })
      );
    }
  }

  // 2. Answered History
  const ansList = $('ctrl-answered-list');
  if (ansList) {
    ansList.replaceChildren(
      ...(answered.length
        ? answered.map((q) => {
            const row = el('div', 'file-row');
            row.append(
              el('span', null, `${q.name} (${detectReportAgent(q.name, q.preview)})`),
              el('span', 'muted small', fmtDT(q.updatedAt))
            );
            return row;
          })
        : [el('p', 'muted small', 'Belum ada arsip pertanyaan yang dijawab.')])
    );
  }

  // 3. Chat Replies from Muse (/data/workspace/chat/*.reply.md)
  const repBox = $('ctrl-replies-list');
  if (repBox) {
    repBox.replaceChildren(
      ...(replies.length
        ? replies.slice(0, 20).map((r) => {
            const box = el('div', 'task-card');
            const top = el('div');
            top.style.display = 'flex';
            top.style.justifyContent = 'space-between';
            top.style.gap = '8px';
            top.append(
              el('strong', null, `${detectReportAgent(r.name, r.preview)} — ${r.name}`),
              el('span', 'muted small', fmtDT(r.updatedAt))
            );
            const body = el('div', 'task-body', r.preview || '');
            body.style.whiteSpace = 'pre-wrap';
            box.append(top, body);
            return box;
          })
        : [el('p', 'muted small', 'Belum ada balasan di /data/workspace/chat/. Kirim pesan dari formulir di kiri untuk mulai mengobrol lewat file.')])
    );
  }

  // 4. Inbox & In-Progress Tasks Queue
  if ($('ctrl-inbox-pill')) {
    $('ctrl-inbox-pill').textContent = `${inbox.length} di inbox · ${inProg.length} dikerjakan`;
  }
  const qTasksBox = $('ctrl-tasks-queue');
  if (qTasksBox) {
    const merged = [
      ...inbox.map((t) => ({ ...t, stage: 'Menunggu Dibaca Muse (inbox)' })),
      ...inProg.slice(0, 12).map((t) => ({ ...t, stage: 'Sedang Aktif (in-progress)' })),
    ];
    qTasksBox.replaceChildren(
      ...(merged.length
        ? merged.map((t) => {
            const row = el('div', 'file-row');
            row.append(
              el('span', null, `${t.name}`),
              el('span', `chip ${t.stage.includes('inbox') ? 'c-paused' : 'c-in-progress'}`, t.stage)
            );
            return row;
          })
        : [el('p', 'muted small', 'Antrean inbox bersih — semua tugas sudah diambil oleh Muse.')])
    );
  }

  // 5. 6-Muse Control Channel Matrix
  const matrix = $('ctrl-muse-matrix');
  if (matrix) {
    const gwAccs = STATE.gateway?.accounts || [];
    matrix.replaceChildren(
      ...STATE.agents.map((a) => {
        const card = el('div', 'card');
        const st = a.campaign?.status || 'running';
        const gwAcc = gwAccs.find((x) => x.id === MUSE_GW_ACC[a.id]);
        const has15mReply = replies.some((r) => r.name.toLowerCase().startsWith((a.prefix || a.id) + '-'));
        const pendingQ = questions.filter((q) => detectAgentObjFromFilename(q.name, q.preview)?.id === a.id).length;

        const head = el('div');
        head.style.display = 'flex';
        head.style.justifyContent = 'space-between';
        head.style.alignItems = 'center';
        head.style.gap = '8px';
        head.append(
          el('strong', null, `${a.nama} (#${a.code})`),
          el('span', `chip ${st === 'running' ? 'c-running' : 'c-paused'}`, STATUS_LABEL[st])
        );
        card.append(head);

        const chips = el('div');
        chips.style.display = 'flex';
        chips.style.flexWrap = 'wrap';
        chips.style.gap = '6px';
        chips.style.marginTop = '10px';
        chips.append(
          el('span', 'chip c-done', has15mReply ? 'Chat File 15m + Campaign Aktif' : 'Jalur File Campaign & Inbox Aktif'),
          el(
            'span',
            `chip ${gwAcc?.status === 'active' ? 'c-done' : 'c-in-progress'}`,
            gwAcc?.status === 'active' ? 'Browser Server: Login Aktif' : 'Browser Server: Mode File (Tanpa Browser)'
          )
        );
        if (pendingQ > 0) {
          chips.append(el('span', 'chip c-paused', `${pendingQ} Pertanyaan Menunggu`));
        }
        card.append(chips);

        card.append(
          el(
            'div',
            'muted small',
            `Check-in terakhir di VM: ${a.lastSeenAt ? fmtDT(a.lastSeenAt) : 'Aktif'} · Login OTP Gmail: ${MUSE_GMAIL_HINT[a.id] || '-'}`
          )
        );

        const acts = el('div', 'task-actions');
        acts.style.marginTop = '10px';
        const bMsg = el('button', 'btn btn-sm btn-blue', 'Kirim Perintah / Chat');
        bMsg.type = 'button';
        bMsg.onclick = () => {
          if ($('ctrl-target')) $('ctrl-target').value = a.id;
          $('ctrl-message')?.focus();
        };
        const bCamp = el('button', 'btn btn-sm btn-ghost', 'Edit Campaign');
        bCamp.type = 'button';
        bCamp.onclick = () => {
          STATE.selectedAgent = a.id;
          switchView('overview');
        };
        acts.append(bMsg, bCamp);
        card.append(acts);
        return card;
      })
    );
  }
}

$('btn-toggle-answered')?.addEventListener('click', () => {
  const w = $('ctrl-answered-wrap');
  if (w) w.hidden = !w.hidden;
});

document.querySelectorAll('[data-quick-msg]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const ta = $('ctrl-message');
    if (ta) {
      ta.value = btn.dataset.quickMsg;
      ta.focus();
    }
  });
});

$('form-ctrl-send')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('btn-ctrl-submit');
  const msgEl = $('ctrl-message');
  if (!msgEl?.value.trim()) return;
  btn.disabled = true;
  try {
    const out = await api('/api/control/send', {
      method: 'POST',
      json: {
        targetId: $('ctrl-target').value,
        mode: $('ctrl-mode').value,
        message: msgEl.value.trim(),
        tryGateway: true,
      },
    });
    msgEl.value = '';
    await refreshState(true);
    const nudgeNote = out.gatewayNudged?.length ? ` + dipicu langsung di browser server (${out.gatewayNudged.join(', ')})` : '';
    toast(`Terkirim ke ${out.targetLabel} lewat Jalur File Server${nudgeNote}!`);
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
  }
});

async function scanServerBrowserApprovals() {
  const btn = $('btn-scan-browser-cards');
  const box = $('ctrl-browser-cards');
  if (!box) return;
  if (btn) btn.disabled = true;
  try {
    const out = await api('/api/control/browser-approvals');
    const cards = out.cards || [];
    box.hidden = false;
    if (!cards.length) {
      const okRow = el('div', 'file-row');
      okRow.append(
        el('span', null, 'Tidak ada tombol/kartu persetujuan yang sedang tertahan di browser server vps-dimsum saat ini.'),
        el('span', 'chip c-done', '0 Tertahan')
      );
      box.replaceChildren(okRow);
      toast('Browser server vps-dimsum diperiksa: tidak ada kartu persetujuan tertahan');
      return;
    }
    box.replaceChildren(
      ...cards.map((c) => {
        const wrap = el('div', 'q-approval-card');
        wrap.append(
          el('strong', null, `Kartu Persetujuan Langsung di Browser Server (${c.url || 'muse.ai'})`),
          el('div', 'code-block', c.text || 'Meminta konfirmasi tindakan')
        );
        const acts = el('div', 'task-actions');
        const bOk = el('button', 'btn btn-blue btn-sm', 'Setujui di Browser Server (Approve / Send)');
        bOk.type = 'button';
        bOk.onclick = async () => {
          bOk.disabled = true;
          try {
            const r = await api('/api/control/browser-approvals', {
              method: 'POST',
              json: { tabId: c.tabId, cardIndex: c.cardIndex, decision: 'approve' },
            });
            if (!r.ok) throw new Error(r.error || 'Gagal menekan tombol');
            toast(`Berhasil menekan "${r.clicked}" di browser server!`);
            await scanServerBrowserApprovals();
          } catch (err) {
            toast(err.message);
          } finally {
            bOk.disabled = false;
          }
        };
        const bNo = el('button', 'btn btn-ghost btn-sm', 'Tolak (Deny)');
        bNo.type = 'button';
        bNo.onclick = async () => {
          bNo.disabled = true;
          try {
            const r = await api('/api/control/browser-approvals', {
              method: 'POST',
              json: { tabId: c.tabId, cardIndex: c.cardIndex, decision: 'deny' },
            });
            if (!r.ok) throw new Error(r.error || 'Gagal menolak');
            toast(`Kartu ditolak ("${r.clicked}")`);
            await scanServerBrowserApprovals();
          } catch (err) {
            toast(err.message);
          } finally {
            bNo.disabled = false;
          }
        };
        acts.append(bOk, bNo);
        wrap.append(acts);
        return wrap;
      })
    );
  } catch (err) {
    toast(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}

$('btn-scan-browser-cards')?.addEventListener('click', scanServerBrowserApprovals);

// ---------------- IVO Gateway Unified View (Bahasa Ramah Pengguna Awam) ----------------

const GW_PANES = ['combos', 'chat', 'tasks', 'accounts', 'keys', 'requests'];

const BRAND_DISPLAY = {
  'admin-dj': 'Admin DJ',
  'bikin-jingle': 'Bikin Jingle',
  indovoiceover: 'Indovoiceover',
  'print-pose': 'Print & Pose',
  instadeck: 'Instadeck',
  fluxy: 'Fluxy',
  'muse-chat': 'Muse Chat Umum',
  'muse-spark-1.3': 'Muse Spark (Cepat)',
  'muse-image': 'Buat Gambar (Muse Image)',
  'muse-video': 'Buat Video (Muse Video)',
};

const STRATEGY_DISPLAY = {
  affinity: 'Connect',
  round_robin: 'Giliran Bergantian',
  lru: 'Pilih Akun Paling Senggang',
  fusion: 'Semua Akun Sekaligus (Boros Kuota)',
};

const KIND_DISPLAY = {
  chat: 'Obrolan & Teks',
  image: 'Pembuatan Gambar',
  video: 'Pembuatan Video',
};

const KEY_FRIENDLY_NAME = {
  'claude-orchestrator': 'Asisten Otomatis (Claude)',
  'dashdimsum-dashboard': 'Dashboard Utama CEO',
  'om-bobi': 'Om Bobi',
  ceo: 'CEO',
  coo: 'COO',
  cto: 'CTO',
  legacy: 'Kunci Utama Server',
  admin: 'Admin Pengelola',
};

const TASK_STATUS_DISPLAY = {
  queued: 'Menunggu Giliran',
  running: 'Sedang Dikerjakan',
  succeeded: 'Selesai',
  failed: 'Gagal',
  cancelled: 'Dibatalkan',
};

const WEBHOOK_STATUS_DISPLAY = {
  delivered: 'Sudah Masuk Dashboard',
  pending: 'Sedang Dikirim',
  failed: 'Belum Terkirim',
};

function friendlyBrand(code) {
  if (!code) return '—';
  return BRAND_DISPLAY[code] || code;
}

function friendlyKeyName(name) {
  if (!name) return '—';
  return KEY_FRIENDLY_NAME[name] || name;
}

function friendlyActivityPath(method, path) {
  const p = String(path || '');
  if (p.includes('/v1/chat/completions') || p.includes('/v1/responses')) return 'Chat Langsung';
  if (p === '/v1/tasks' && method === 'POST') return 'Titip Tugas Baru';
  if (p.startsWith('/v1/tasks/') && method === 'DELETE') return 'Batalkan Tugas';
  if (p.includes('/v1/images')) return 'Buat Gambar';
  if (p.includes('/v1/videos')) return 'Buat Video';
  if (p === '/v1/models') return 'Cek Daftar Brand';
  return `${method || ''} ${p}`.trim();
}

function friendlyDurationMs(ms) {
  const n = Number(ms || 0);
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace('.', ',')} detik`;
  return `${n} ms`;
}

function switchGatewayTab(tab) {
  STATE.gwTab = GW_PANES.includes(tab) ? tab : 'combos';
  GW_PANES.forEach((p) => {
    const node = $(`gwp-${p}`);
    if (node) node.hidden = p !== STATE.gwTab;
  });
  document.querySelectorAll('[data-gwtab]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.gwtab === STATE.gwTab));
  });
}

document.querySelectorAll('[data-gwtab]').forEach((b) => {
  b.addEventListener('click', () => switchGatewayTab(b.dataset.gwtab));
});

async function gwAction(action, payload = {}) {
  return api('/api/gateway/action', {
    method: 'POST',
    json: { action, ...payload },
  });
}

function openGatewayModal(title, renderBodyFn, buttons) {
  $('mgw-heading').textContent = title;
  const body = $('mgw-body');
  const foot = $('mgw-foot');
  body.replaceChildren();
  foot.replaceChildren();
  setMsg($('mgw-msg'), '');
  renderBodyFn(body);
  buttons.forEach((btnCfg) => {
    const b = el('button', `btn ${btnCfg.cls || 'btn-ghost'}`, btnCfg.label);
    b.type = 'button';
    b.addEventListener('click', async () => {
      if (btnCfg.onClick) {
        b.disabled = true;
        try {
          const ok = await btnCfg.onClick();
          if (ok !== false) closeModals();
        } catch (err) {
          setMsg($('mgw-msg'), err.message, 'err');
        } finally {
          b.disabled = false;
        }
      } else {
        closeModals();
      }
    });
    foot.append(b);
  });
  openModal('modal-gw');
}

function renderGateway() {
  const gw = STATE.gateway || { reachable: false };
  const st = gw.status || {};
  const stats = gw.stats || {};
  const lanes = st.lanes || {};
  const combos = gw.combos || [];
  const accounts = gw.accounts || [];
  const keys = gw.keys || [];
  const tasks = gw.tasks || [];
  const requests = gw.requests || [];
  const events = gw.events || [];

  const loggedInCount = accounts.filter((a) => a.has_cookies).length;
  const isMockDriver = st.driver?.driver === 'mock';
  const ramGb = lanes.free_ram_mb != null ? (Number(lanes.free_ram_mb) / 1024).toFixed(1).replace('.', ',') : '—';

  // 4 Kartu Ringkasan Atas (Bahasa Awam)
  const kpiBox = $('gw-kpis');
  if (kpiBox) {
    const kpiData = [
      {
        title: 'Status Penghubung Muse',
        val: !gw.reachable ? 'Sedang Mati' : isMockDriver ? 'Aktif (Mode Simulasi)' : 'Aktif & Terhubung',
        sub: !gw.reachable
          ? 'Sedang menyambungkan ulang ke server vps-dimsum'
          : isMockDriver
            ? 'Siap dipakai uji coba · Hubungkan login akun Muse untuk live'
            : 'Terhubung langsung ke browser Muse',
      },
      {
        title: 'Jalur Perusahaan',
        val: `${combos.length} Perusahaan`,
        sub: `${loggedInCount} dari ${accounts.length} akun Muse sudah login`,
      },
      {
        title: 'Kesehatan & Memori Server',
        val: lanes.emergency_low_ram ? 'Memori Penuh' : 'Lega & Aman',
        sub: lanes.emergency_low_ram
          ? 'Tugas baru otomatis mengantre agar server tidak macet'
          : `Sisa memori ${ramGb} GB · Maks ${lanes.max_lanes || 4} tugas bersamaan/akun`,
      },
      {
        title: 'Aktivitas 24 Jam Terakhir',
        val: `${stats.total ?? 0} Aktivitas`,
        sub: `${keys.filter((k) => !k.revoked).length} akses tim aktif · ${stats.errors ?? 0} kendala`,
      },
    ];
    kpiBox.replaceChildren(
      ...kpiData.map((d) => {
        const c = el('div', 'card');
        c.append(el('div', 'muted small', d.title), el('div', 'gw-kpi-val', d.val), el('div', 'muted small', d.sub));
        return c;
      })
    );
  }

  // 1. Kartu 6 Perusahaan (Combos)
  const combosBox = $('gw-combos-list');
  if (combosBox) {
    combosBox.replaceChildren(
      ...(combos.length
        ? combos.map((c) => {
            const card = el('div', 'card');
            const head = el('div');
            head.style.display = 'flex';
            head.style.justifyContent = 'space-between';
            head.style.alignItems = 'flex-start';
            head.style.gap = '8px';
            const titleWrap = el('div');
            titleWrap.append(
              el('strong', null, friendlyBrand(c.name)),
              el('div', 'muted small', KIND_DISPLAY[c.kind] || c.kind)
            );
            head.append(titleWrap, el('span', 'chip c-running', STRATEGY_DISPLAY[c.strategy] || c.strategy));
            card.append(head);

            if (c.warning) {
              card.append(el('div', 'gw-warn-box', 'Mode ini menjalankan semua akun sekaligus sehingga kuota semua akun ikut terpakai.'));
            }

            const pct = c.weekly_used_pct != null ? Math.min(100, Number(c.weekly_used_pct)) : 0;
            const qbar = el('div', 'gw-qbar');
            const fill = el('span');
            fill.style.width = `${pct || 6}%`;
            qbar.append(fill);
            card.append(
              qbar,
              el(
                'div',
                'muted small',
                `Kuota mingguan terpakai: ${c.weekly_used_pct != null ? c.weekly_used_pct + '%' : 'Belum dicek'} · ${c.requests_24h || 0} aktivitas hari ini`
              )
            );

            const memWrap = el('div');
            memWrap.style.display = 'flex';
            memWrap.style.flexWrap = 'wrap';
            memWrap.style.gap = '6px';
            memWrap.style.marginTop = '10px';
            (c.members || []).forEach((m) => {
              memWrap.append(
                el(
                  'span',
                  `chip ${m.has_cookies ? 'c-done' : 'c-paused'}`,
                  `${m.label}: ${m.has_cookies ? 'Sudah Login' : 'Belum Login Muse'}`
                )
              );
            });
            card.append(memWrap);

            const acts = el('div', 'task-actions');
            acts.style.marginTop = '12px';
            if (c.kind === 'chat') {
              const bChat = el('button', 'btn btn-sm btn-blue', 'Chat Sekarang');
              bChat.type = 'button';
              bChat.onclick = () => {
                switchGatewayTab('chat');
                if ($('gwc-model')) $('gwc-model').value = c.name;
                $('gwc-prompt')?.focus();
              };
              acts.append(bChat);
            }
            const bEdit = el('button', 'btn btn-sm btn-ghost', 'Pengaturan');
            bEdit.type = 'button';
            bEdit.onclick = () => openGwComboModal(c, accounts);
            acts.append(bEdit);
            if (!['admin-dj', 'bikin-jingle', 'indovoiceover', 'print-pose', 'instadeck', 'fluxy'].includes(c.name)) {
              const bDel = el('button', 'btn btn-sm btn-ghost', 'Hapus');
              bDel.type = 'button';
              bDel.onclick = () => confirmDeleteCombo(c);
              acts.append(bDel);
            }
            card.append(acts);
            return card;
          })
        : [el('p', 'muted small', 'Belum ada jalur perusahaan yang terdaftar.')])
    );
  }

  // 2. Akun Login Muse
  const accBox = $('gw-accounts-list');
  if (accBox) {
    accBox.replaceChildren(
      ...(accounts.length
        ? accounts.map((a) => {
            const card = el('div', 'card');
            const head = el('div');
            head.style.display = 'flex';
            head.style.justifyContent = 'space-between';
            head.style.alignItems = 'center';
            const statusText = !a.enabled
              ? 'Dinonaktifkan'
              : a.status === 'invalid'
                ? 'Perlu Login Ulang'
                : a.status === 'cooling'
                  ? 'Sedang Istirahat Sebentar'
                  : 'Aktif';
            head.append(
              el('strong', null, a.label || a.id),
              el('span', `chip ${a.enabled && a.status === 'active' ? 'c-done' : 'c-paused'}`, statusText)
            );
            card.append(head);

            const chips = el('div');
            chips.style.display = 'flex';
            chips.style.flexWrap = 'wrap';
            chips.style.gap = '6px';
            chips.style.marginTop = '10px';
            chips.append(
              el(
                'span',
                `chip ${a.has_cookies ? 'c-done' : 'c-paused'}`,
                a.has_cookies ? 'Sudah Terhubung ke Muse' : 'Belum Login (Tempel Sesi)'
              ),
              el(
                'span',
                'chip c-in-progress',
                `Sedang kerja: ${a.busy || 0} · Antre: ${a.queued || 0} (Max. ${a.cap || 2} Task)`
              )
            );
            card.append(chips);

            if (a.lanes?.warm_reduced) {
              card.append(el('div', 'gw-warn-box', 'Batas kerja otomatis sedang diturunkan ke 1 tugas berurutan agar akun tetap stabil.'));
            }
            if (a.last_error) {
              card.append(el('div', 'gw-warn-box', `Catatan kendala terakhir: ${a.last_error}`));
            }

            const acts = el('div', 'task-actions');
            acts.style.marginTop = '12px';
            const bCookie = el('button', 'btn btn-sm btn-blue', a.has_cookies ? 'Perbarui Login' : 'Hubungkan Login');
            bCookie.type = 'button';
            bCookie.onclick = () => openGwAccountModal(a);
            const bQuota = el('button', 'btn btn-sm btn-ghost', 'Cek Sisa Kuota');
            bQuota.type = 'button';
            bQuota.onclick = async () => {
              await gwAction('account_action', { id: a.id, op: 'quota' });
              await refreshState(true);
              toast(`Sisa kuota ${a.label || a.id} berhasil diperbarui`);
            };
            const bReset = el('button', 'btn btn-sm btn-ghost', 'Segarkan Akun');
            bReset.type = 'button';
            bReset.onclick = async () => {
              await gwAction('account_action', { id: a.id, op: 'reset' });
              await refreshState(true);
              toast(`Status akun ${a.label || a.id} disegarkan`);
            };
            acts.append(bCookie, bQuota, bReset);
            card.append(acts);
            return card;
          })
        : [el('p', 'muted small', 'Belum ada akun Muse yang ditambahkan.')])
    );
  }

  // 3. Hak Akses Tim (API Keys)
  const keysBody = $('gw-keys-tbody');
  if (keysBody) {
    keysBody.replaceChildren(
      ...(keys.length
        ? keys.map((k) => {
            const tr = document.createElement('tr');
            const tdName = el('td');
            tdName.append(
              el('strong', null, friendlyKeyName(k.name)),
              k.note ? el('div', 'muted small', k.note) : ''
            );
            const tdPref = el('td', 'gw-mono', `${k.prefix}…`);
            const tdAllow = el('td');
            if (Array.isArray(k.allow) && k.allow.length) {
              k.allow.forEach((m) => tdAllow.append(el('span', 'chip c-in-progress', friendlyBrand(m)), ' '));
            } else {
              tdAllow.append(el('span', 'chip c-done', 'Semua 6 Perusahaan'));
            }
            const tdStatus = el('td');
            tdStatus.append(el('span', `chip ${k.revoked ? 'c-stopped' : 'c-done'}`, k.revoked ? 'Dibekukan' : 'Aktif'));
            const tdReq = el('td', null, `${k.usage?.requests_24h || 0} kali`);
            const tdErr = el('td', null, String(k.usage?.errors_24h || 0));
            const tdAct = el('td');
            const rowAct = el('div');
            rowAct.style.display = 'flex';
            rowAct.style.gap = '6px';
            const bAllow = el('button', 'btn btn-sm btn-ghost', 'Ubah Hak Brand');
            bAllow.type = 'button';
            bAllow.onclick = () => openGwKeyModal(k, combos);
            const bRev = el('button', 'btn btn-sm btn-ghost', k.revoked ? 'Aktifkan Lagi' : 'Bekukan');
            bRev.type = 'button';
            bRev.onclick = async () => {
              await gwAction('key_save', { id: k.id, revoked: !k.revoked });
              await refreshState(true);
              toast(`Akses ${friendlyKeyName(k.name)} ${k.revoked ? 'diaktifkan kembali' : 'dibekukan sementara'}`);
            };
            rowAct.append(bAllow, bRev);
            tdAct.append(rowAct);
            tr.append(tdName, tdPref, tdAllow, tdStatus, tdReq, tdErr, tdAct);
            return tr;
          })
        : [el('tr', null, '')])
    );
  }

  // 4. Dropdown Pilihan Perusahaan (Chat & Titip Tugas)
  const chatBrandOptions = combos.length
    ? combos.filter((c) => c.kind === 'chat').map((c) => ({ val: c.name, label: friendlyBrand(c.name) }))
    : [
        { val: 'admin-dj', label: 'Admin DJ' },
        { val: 'bikin-jingle', label: 'Bikin Jingle' },
        { val: 'indovoiceover', label: 'Indovoiceover' },
        { val: 'print-pose', label: 'Print & Pose' },
        { val: 'instadeck', label: 'Instadeck' },
        { val: 'fluxy', label: 'Fluxy' },
      ];

  const taskTargetOptions = [
    ...chatBrandOptions.map((b) => ({ val: b.val, label: `${b.label} — Teks & Strategi` })),
    { val: 'muse-image', label: 'Buat Gambar Baru (Muse Image)' },
    { val: 'muse-video', label: 'Buat Video Baru (Muse Video)' },
  ];

  const chatSel = $('gwc-model');
  if (chatSel) {
    const prev = chatSel.value;
    chatSel.replaceChildren(...chatBrandOptions.map((o) => new Option(o.label, o.val)));
    if (prev && chatBrandOptions.some((o) => o.val === prev)) chatSel.value = prev;
  }

  const taskSel = $('gwt-model');
  if (taskSel) {
    const prev = taskSel.value;
    taskSel.replaceChildren(...taskTargetOptions.map((o) => new Option(o.label, o.val)));
    if (prev && taskTargetOptions.some((o) => o.val === prev)) taskSel.value = prev;
  }

  // Tabel Daftar Tugas
  const tasksBody = $('gw-tasks-tbody');
  if (tasksBody) {
    tasksBody.replaceChildren(
      ...(tasks.length
        ? tasks.map((t) => {
            const tr = document.createElement('tr');
            const tdId = el('td', 'gw-mono', (t.id || '').replace('task_', '#').slice(0, 9));
            tdId.title = t.id || '';
            const tdMod = el('td');
            tdMod.append(el('strong', null, friendlyBrand(t.model)));
            const tdKind = el('td', null, KIND_DISPLAY[t.kind] || t.kind || '-');
            const tdSt = el('td');
            tdSt.append(
              el(
                'span',
                `chip ${t.status === 'succeeded' ? 'c-done' : t.status === 'failed' ? 'c-stopped' : 'c-in-progress'}`,
                TASK_STATUS_DISPLAY[t.status] || t.status
              )
            );
            const tdWh = el('td');
            tdWh.append(
              t.webhook_url
                ? el(
                    'span',
                    `chip ${t.webhook_status === 'delivered' ? 'c-done' : t.webhook_status === 'failed' ? 'c-stopped' : 'c-paused'}`,
                    WEBHOOK_STATUS_DISPLAY[t.webhook_status] || 'Menunggu'
                  )
                : el('span', 'muted', '—')
            );
            const tdDur = el('td', null, t.duration_sec != null ? `${String(t.duration_sec).replace('.', ',')} detik` : '—');
            const tdOut = el('td');
            if (t.thread_url) {
              const a = el('a', null, 'Buka Percakapan');
              a.href = t.thread_url;
              a.target = '_blank';
              a.rel = 'noopener';
              tdOut.append(a);
            } else if (t.url) {
              const a = el('a', null, 'Lihat File Media');
              a.href = t.url;
              a.target = '_blank';
              a.rel = 'noopener';
              tdOut.append(a);
            } else {
              tdOut.textContent = (t.text || '').slice(0, 45) || '—';
            }
            const tdAct = el('td');
            if (t.status === 'queued' || t.status === 'running') {
              const bc = el('button', 'btn btn-sm btn-ghost', 'Batalkan');
              bc.type = 'button';
              bc.onclick = async () => {
                await gwAction('cancel_task', { id: t.id });
                await refreshState(true);
                toast('Tugas berhasil dibatalkan');
              };
              tdAct.append(bc);
            }
            tr.append(tdId, tdMod, tdKind, tdSt, tdWh, tdDur, tdOut, tdAct);
            return tr;
          })
        : [
            (() => {
              const tr = document.createElement('tr');
              const td = el('td', 'muted small', 'Belum ada tugas yang dititipkan.');
              td.colSpan = 8;
              tr.append(td);
              return tr;
            })(),
          ])
    );
  }

  const evBox = $('gw-events-list');
  if (evBox) {
    evBox.replaceChildren(
      ...(events.length
        ? events.map((ev) => {
            const r = el('div', 'file-row');
            const stLabel = TASK_STATUS_DISPLAY[ev.status] || ev.status || 'Selesai';
            r.append(
              el('span', null, `Tugas ${friendlyBrand(ev.model || ev.kind)} telah ${stLabel.toLowerCase()} dan tersimpan di Hasil & Laporan`),
              el('span', 'muted small', fmtDT(ev.receivedAt))
            );
            return r;
          })
        : [el('p', 'muted small', 'Belum ada notifikasi tugas baru.')])
    );
  }

  // 5. Filter & Tabel Riwayat Aktivitas
  if ($('gwr-key') && $('gwr-combo')) {
    const prevK = $('gwr-key').value;
    const prevC = $('gwr-combo').value;
    $('gwr-key').replaceChildren(
      new Option('Semua Pemegang Akses', ''),
      ...keys.map((k) => new Option(friendlyKeyName(k.name), k.id)),
      new Option('Admin Pengelola', 'admin')
    );
    $('gwr-combo').replaceChildren(
      new Option('Semua Perusahaan', ''),
      ...combos.map((c) => new Option(friendlyBrand(c.name), c.name))
    );
    $('gwr-key').value = prevK;
    $('gwr-combo').value = prevC;
  }
  renderGatewayRequestsTable(requests, accounts);
}

function renderGatewayRequestsTable(rows, accounts = STATE.gateway?.accounts || []) {
  const tbody = $('gw-req-tbody');
  if (!tbody) return;
  const accName = (id) => {
    if (!id || id === 'anonymous') return 'Simulasi';
    const found = accounts.find((a) => a.id === id);
    return found ? found.label || found.id : id;
  };
  tbody.replaceChildren(
    ...(rows.length
      ? rows.map((r) => {
          const tr = document.createElement('tr');
          if (r.denied) tr.className = 'gw-denied-row';
          const outcomeText = r.denied
            ? 'Ditolak (Tidak Punya Izin Brand)'
            : r.status_code >= 200 && r.status_code < 300
              ? 'Berhasil'
              : `Gagal (${r.status_code})`;
          tr.append(
            el('td', 'gw-mono', new Date((r.ts || 0) * 1000).toLocaleTimeString('id-ID')),
            el('td', null, friendlyActivityPath(r.method, r.path)),
            el('td', null, friendlyBrand(r.combo || r.model)),
            el('td', null, friendlyKeyName(r.key_name || r.key_id)),
            el('td', null, accName(r.account_id)),
            el('td', null, outcomeText),
            el('td', 'gw-mono', friendlyDurationMs(r.latency_ms))
          );
          return tr;
        })
      : [
          (() => {
            const tr = document.createElement('tr');
            const td = el('td', 'muted small', 'Belum ada catatan aktivitas yang sesuai saringan.');
            td.colSpan = 7;
            tr.append(td);
            return tr;
          })(),
        ])
  );
}

function confirmDeleteCombo(combo) {
  openGatewayModal(
    `Hapus Jalur ${friendlyBrand(combo.name)}?`,
    (body) => {
      body.append(
        el('p', 'small', `Jalur "${friendlyBrand(combo.name)}" akan dihapus. Akun Muse di dalamnya tetap aman dan tidak ikut terhapus.`)
      );
    },
    [
      { label: 'Batal', cls: 'btn-ghost' },
      {
        label: 'Ya, Hapus',
        cls: 'btn-blue',
        onClick: async () => {
          await gwAction('combo_delete', { id: combo.id });
          await refreshState(true);
          toast(`Jalur ${friendlyBrand(combo.name)} dihapus`);
          return true;
        },
      },
    ]
  );
}

function openGwComboModal(existing, accounts) {
  openGatewayModal(
    existing ? `Pengaturan Jalur — ${friendlyBrand(existing.name)}` : 'Tambah Jalur Perusahaan Baru',
    (body) => {
      const l1 = el('label', 'lbl', 'Kode / Nama Jalur Brand');
      const iName = el('input', 'in');
      iName.id = 'mgw-cname';
      iName.value = existing?.name || '';
      iName.placeholder = 'Contoh: admin-dj';

      const l2 = el('label', 'lbl', 'Cara Pembagian Kerja ke Akun Muse');
      const iStrat = el('select', 'in');
      iStrat.id = 'mgw-cstrat';
      [
        ['affinity', 'Connect — Pakai 1 akun tetap agar percakapan nyambung (Disarankan)'],
        ['round_robin', 'Giliran Bergantian — Bagi rata pekerjaan ke beberapa akun'],
        ['lru', 'Akun Paling Senggang — Pilih akun yang paling lama istirahat'],
        ['fusion', 'Semua Akun Sekaligus — Paling cepat, tapi memotong kuota semua akun'],
      ].forEach(([val, text]) => {
        const o = new Option(text, val);
        if ((existing?.strategy || 'affinity') === val) o.selected = true;
        iStrat.append(o);
      });

      const l3 = el('label', 'lbl', 'Pilih Akun Muse yang Dipakai untuk Brand Ini');
      const accWrap = el('div');
      accWrap.style.display = 'flex';
      accWrap.style.flexDirection = 'column';
      accWrap.style.gap = '8px';
      accounts.forEach((a) => {
        const lb = el('label', 'small');
        lb.style.display = 'flex';
        lb.style.gap = '8px';
        lb.style.alignItems = 'center';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.name = 'mgw-cacc';
        chk.value = a.id;
        chk.checked = existing ? existing.account_ids.includes(a.id) : false;
        lb.append(chk, `${a.label || a.id} (${a.has_cookies ? 'Sudah Login' : 'Belum Login'})`);
        accWrap.append(lb);
      });

      const lf = el('label', 'small');
      lf.style.display = 'flex';
      lf.style.gap = '8px';
      lf.style.marginTop = '12px';
      const chkF = document.createElement('input');
      chkF.type = 'checkbox';
      chkF.id = 'mgw-cfusion';
      chkF.checked = existing?.strategy === 'fusion';
      lf.append(chkF, 'Saya mengerti bila memilih "Semua Akun Sekaligus", kuota seluruh akun yang dicentang akan ikut terpotong.');

      body.append(l1, iName, l2, iStrat, l3, accWrap, lf);
    },
    [
      { label: 'Batal', cls: 'btn-ghost' },
      {
        label: 'Simpan Pengaturan',
        cls: 'btn-blue',
        onClick: async () => {
          const ids = Array.from(document.querySelectorAll('input[name=mgw-cacc]:checked')).map((x) => x.value);
          await gwAction('combo_save', {
            id: existing?.id || null,
            name: $('mgw-cname').value.trim(),
            strategy: $('mgw-cstrat').value,
            kind: existing?.kind || 'chat',
            account_ids: ids,
            allow_fusion: $('mgw-cfusion').checked,
          });
          await refreshState(true);
          toast('Pengaturan jalur perusahaan disimpan');
          return true;
        },
      },
    ]
  );
}

function openGwAccountModal(existing) {
  openGatewayModal(
    existing ? `Hubungkan Login Muse — ${existing.label || existing.id}` : 'Tambah Akun Login Muse Baru',
    (body) => {
      const stepsBox = el('div', 'gw-warn-box');
      stepsBox.style.marginTop = '0';
      stepsBox.append(
        el('strong', null, 'Cara mudah mengambil login dari muse.ai (cukup 30 detik):'),
        el('div', 'small', '1. Di Chrome tempat akun Muse perusahaan ini sudah login, pasang ekstensi gratis "Cookie-Editor".'),
        el('div', 'small', '2. Buka halaman muse.ai, klik ikon Cookie-Editor di pojok kanan atas Chrome → klik tombol "Export" (otomatis tersalin).'),
        el('div', 'small', '3. Klik kotak di bawah ini → Paste (Ctrl+V / Cmd+V) → klik Simpan Login!')
      );

      const l1 = el('label', 'lbl', 'Nama Perusahaan / Akun');
      const iLbl = el('input', 'in');
      iLbl.id = 'mgw-alabel';
      iLbl.value = existing?.label || '';
      iLbl.placeholder = 'Contoh: Print & Pose';

      const l2 = el('label', 'lbl', 'Tempel Hasil Export Cookie muse.ai di Sini');
      const iCk = el('textarea', 'in');
      iCk.id = 'mgw-acookies';
      iCk.rows = 4;
      iCk.placeholder = 'Langsung Paste (Ctrl+V / Cmd+V) hasil Export dari Cookie-Editor di sini...';
      body.append(stepsBox, l1, iLbl, l2, iCk);
    },
    [
      { label: 'Batal', cls: 'btn-ghost' },
      {
        label: 'Simpan Login',
        cls: 'btn-blue',
        onClick: async () => {
          await gwAction('account_save', {
            id: existing?.id || null,
            label: $('mgw-alabel').value.trim(),
            cookies: $('mgw-acookies').value.trim(),
            enabled: true,
          });
          await refreshState(true);
          toast('Login akun Muse berhasil disimpan');
          return true;
        },
      },
    ]
  );
}

function openGwKeyModal(existing, combos = STATE.gateway?.combos || []) {
  const brandList = combos.length
    ? combos.map((c) => ({ val: c.name, label: friendlyBrand(c.name) }))
    : [
        { val: 'admin-dj', label: 'Admin DJ' },
        { val: 'bikin-jingle', label: 'Bikin Jingle' },
        { val: 'indovoiceover', label: 'Indovoiceover' },
        { val: 'print-pose', label: 'Print & Pose' },
        { val: 'instadeck', label: 'Instadeck' },
        { val: 'fluxy', label: 'Fluxy' },
      ];

  openGatewayModal(
    existing ? `Atur Hak Akses — ${friendlyKeyName(existing.name)}` : 'Buat Akses Baru untuk Tim / Pimpinan',
    (body) => {
      const l1 = el('label', 'lbl', 'Nama Pemegang Akses');
      const iN = el('input', 'in');
      iN.id = 'mgw-kname';
      iN.value = existing?.name || '';
      iN.placeholder = 'Contoh: manajer-sales';

      const l2 = el('label', 'lbl', 'Keterangan Jabatan / Kegunaan (Opsional)');
      const iNote = el('input', 'in');
      iNote.id = 'mgw-knote';
      iNote.value = existing?.note || '';
      iNote.placeholder = 'Contoh: Memantau divisi Admin DJ saja';

      const l3 = el('label', 'lbl', 'Perusahaan Mana Saja yang Boleh Diakses?');
      const currentAllow = Array.isArray(existing?.allow) ? existing.allow : [];
      const isRestricted = currentAllow.length > 0;

      const modeWrap = el('div');
      modeWrap.style.display = 'flex';
      modeWrap.style.flexDirection = 'column';
      modeWrap.style.gap = '8px';
      modeWrap.style.marginTop = '4px';

      const rAllLbl = el('label', 'small');
      rAllLbl.style.display = 'flex';
      rAllLbl.style.gap = '8px';
      rAllLbl.style.alignItems = 'center';
      const rAll = document.createElement('input');
      rAll.type = 'radio';
      rAll.name = 'mgw-kmode';
      rAll.value = 'all';
      rAll.checked = !isRestricted;
      rAllLbl.append(rAll, 'Boleh akses semua 6 perusahaan (Akses Penuh)');

      const rSubLbl = el('label', 'small');
      rSubLbl.style.display = 'flex';
      rSubLbl.style.gap = '8px';
      rSubLbl.style.alignItems = 'center';
      const rSub = document.createElement('input');
      rSub.type = 'radio';
      rSub.name = 'mgw-kmode';
      rSub.value = 'custom';
      rSub.checked = isRestricted;
      rSubLbl.append(rSub, 'Batasi hanya ke perusahaan tertentu yang dicentang:');

      const chkBoxWrap = el('div');
      chkBoxWrap.style.display = 'grid';
      chkBoxWrap.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
      chkBoxWrap.style.gap = '8px';
      chkBoxWrap.style.padding = '10px 12px';
      chkBoxWrap.style.borderRadius = '12px';
      chkBoxWrap.style.background = 'var(--surface-subtle)';
      chkBoxWrap.hidden = !isRestricted;

      brandList.forEach((b) => {
        const lb = el('label', 'small');
        lb.style.display = 'flex';
        lb.style.gap = '8px';
        lb.style.alignItems = 'center';
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.name = 'mgw-kbrand';
        c.value = b.val;
        c.checked = currentAllow.includes(b.val);
        lb.append(c, b.label);
        chkBoxWrap.append(lb);
      });

      rAll.onchange = () => { chkBoxWrap.hidden = true; };
      rSub.onchange = () => { chkBoxWrap.hidden = false; };

      modeWrap.append(rAllLbl, rSubLbl, chkBoxWrap);
      body.append(l1, iN, l2, iNote, l3, modeWrap);
    },
    [
      { label: 'Batal', cls: 'btn-ghost' },
      {
        label: 'Simpan Hak Akses',
        cls: 'btn-blue',
        onClick: async () => {
          const mode = document.querySelector('input[name=mgw-kmode]:checked')?.value || 'all';
          const allow =
            mode === 'all'
              ? []
              : Array.from(document.querySelectorAll('input[name=mgw-kbrand]:checked')).map((x) => x.value);
          if (mode === 'custom' && allow.length === 0) {
            throw new Error('Centang minimal 1 perusahaan, atau pilih "Boleh akses semua 6 perusahaan".');
          }
          const out = await gwAction('key_save', {
            id: existing?.id || null,
            name: $('mgw-kname').value.trim(),
            note: $('mgw-knote').value.trim(),
            allow,
          });
          await refreshState(true);
          if (out?.result?.api_key) {
            setTimeout(() => {
              openGatewayModal(
                'Simpan Kode Akses Baru Ini',
                (b2) => {
                  b2.append(
                    el('div', 'gw-warn-box', 'Salin kode di bawah sekarang. Demi keamanan, kode lengkap ini hanya ditampilkan satu kali ini saja.'),
                    (() => {
                      const inp = el('input', 'in gw-mono');
                      inp.readOnly = true;
                      inp.value = out.result.api_key;
                      inp.onclick = () => inp.select();
                      return inp;
                    })()
                  );
                },
                [
                  {
                    label: 'Salin Kode & Tutup',
                    cls: 'btn-blue',
                    onClick: async () => {
                      await navigator.clipboard.writeText(out.result.api_key).catch(() => {});
                      toast('Kode akses berhasil disalin');
                      return true;
                    },
                  },
                ]
              );
            }, 60);
          } else {
            toast('Hak akses berhasil diperbarui');
          }
          return true;
        },
      },
    ]
  );
}

$('btn-gw-new-combo')?.addEventListener('click', () => openGwComboModal(null, STATE.gateway?.accounts || []));
$('btn-gw-new-acc')?.addEventListener('click', () => openGwAccountModal(null));
$('btn-gw-new-key')?.addEventListener('click', () => openGwKeyModal(null, STATE.gateway?.combos || []));

$('btn-gwr-filter')?.addEventListener('click', async () => {
  try {
    const out = await gwAction('filter_requests', {
      key_id: $('gwr-key').value,
      combo: $('gwr-combo').value,
      status: $('gwr-status').value,
    });
    renderGatewayRequestsTable(out?.result?.data || []);
    toast('Riwayat aktivitas berhasil disaring');
  } catch (err) {
    toast(err.message);
  }
});

$('form-gw-task')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('btn-gwt-submit');
  btn.disabled = true;
  try {
    await gwAction('submit_task', {
      model: $('gwt-model').value,
      prompt: $('gwt-prompt').value.trim(),
      idempotency_key: $('gwt-idem').value.trim() || undefined,
    });
    $('gwt-prompt').value = '';
    await refreshState(true);
    toast('Tugas berhasil dijalankan! Hasilnya akan otomatis masuk begitu selesai.');
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
  }
});

$('form-gw-chat')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('btn-gwc-send');
  const origLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Menunggu balasan Muse...';
  try {
    const chosenBrand = $('gwc-model').value;
    const out = await gwAction('chat_brand', {
      model: chosenBrand,
      user: $('gwc-user').value.trim() || 'CEO',
      prompt: $('gwc-prompt').value.trim(),
    });
    const res = out?.result || {};
    const txt = res?.choices?.[0]?.message?.content || JSON.stringify(res, null, 2);
    $('gwc-output-card').hidden = false;
    $('gwc-out-head').textContent = `Balasan dari ${friendlyBrand(chosenBrand)}`;
    $('gwc-out-text').textContent = txt;
    if (res.thread_url) {
      $('gwc-out-thread').hidden = false;
      $('gwc-out-thread').href = res.thread_url;
    } else {
      $('gwc-out-thread').hidden = true;
    }
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
    btn.replaceChildren(svgIcon('send'), origLabel || 'Kirim Pesan');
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
