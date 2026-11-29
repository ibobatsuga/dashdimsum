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
  kanbanMd: '',
  activity: [],
  drive: null,
  vm: null,
  selectedAgent: 'kalcer',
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
    return {
      id: 'all',
      code: 'ALL-4',
      nama: 'Semua Muse (Gabungan)',
      jenis: '4 Perusahaan',
      divisi: 'Seluruh 4 Unit',
      peran: 'Kontrol serentak campaign seluruh 4 Muse',
      warna: '#2d3748',
    };
  }
  return (
    STATE.agents.find((a) => a.id === id) ||
    STATE.agents[0] || {
      id,
      code: 'MUSE-01',
      nama: id,
      jenis: 'Muse',
      divisi: 'Campaign',
      peran: '',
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
      code: 'ALL-4',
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
  media: 'Pustaka Media & Google Drive VPS-DIMSUM',
  laporan: 'Hasil Outreach & Laporan Muse',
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
  const keepFilter = $('f-agent').value;
  $('f-agent').replaceChildren(
    new Option('Semua Muse (4)', ''),
    ...STATE.agents.map((a) => new Option(a.nama, a.id))
  );
  $('f-agent').value = keepFilter;

  const keepUploadTarget = $('u-agent').value;
  $('u-agent').replaceChildren(
    ...STATE.agents.map((a) => new Option(`Pasang ke ${a.nama} (#${a.code})`, a.id)),
    new Option('Pasang ke Semua 4 Muse Serentak (#ALL-4)', 'all'),
    new Option('Simpan ke Pustaka Google Drive Saja', 'library_only')
  );
  if (keepUploadTarget) $('u-agent').value = keepUploadTarget;
  else if (STATE.selectedAgent) $('u-agent').value = STATE.selectedAgent;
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
  renderOverview();
  renderMediaLibrary();
  renderOutputsAndLogs();
  renderTeamDirectory();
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
      short: a.nama.replace('ADMIN ', ''),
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
    const labelName = targetId === 'all' ? 'Semua 4 Muse' : agentById(targetId).nama;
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
      peran: 'Pantau & kontrol seluruh campaign lintas 4 Muse',
      warna: '#2d3748',
      status: allSaved.status,
      ratio: `${totalDoneRep}/${totalRep}`,
    },
  ];

  // Keep selectedAgent valid
  if (STATE.selectedAgent !== 'all' && !STATE.agents.some((a) => a.id === STATE.selectedAgent)) {
    STATE.selectedAgent = STATE.agents[0]?.id || 'kalcer';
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
  const saved = getSavedCampaignFor(selId);
  const draft = getDraftFor(selId);

  $('p-ava').textContent = initials(meta.nama);
  $('p-ava').style.background = meta.warna || 'rgba(255,255,255,0.22)';
  $('p-name').textContent = meta.nama;
  $('p-role').textContent = meta.peran;
  $('p-divisi').textContent = meta.divisi;
  $('p-code').textContent = `#${meta.code}`;

  // Status Pills (Running / Pause / Stop)
  document.querySelectorAll('[data-set-status]').forEach((btn) => {
    const active = btn.dataset.setStatus === (saved.status || 'running');
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  // Caption textarea & counter
  const capEl = $('c-caption');
  if (document.activeElement !== capEl || capEl.value !== draft.caption) {
    capEl.value = draft.caption;
  }
  updateCaptionCounter();

  // Image Campaign Box
  renderCampaignMediaBox(draft);

  // Channels & Footer info
  document.querySelectorAll('[data-chan]').forEach((btn) => {
    const on = (draft.channels || []).includes(btn.dataset.chan);
    btn.setAttribute('aria-pressed', String(on));
  });

  $('c-dirty-indicator').hidden = !draft.dirty;
  $('c-saved-at').textContent = saved.updatedAt
    ? `Terakhir diperbarui CEO: ${fmtDT(saved.updatedAt)}`
    : `Status: ${STATUS_LABEL[saved.status || 'running']} · Sinkron tiap jam`;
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
    fileName: 'Belum ada gambar baru',
    metaText: 'Menggunakan visual aktif Muse · Klik upload untuk ganti',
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

  $('c-img-name').textContent = info.fileName;
  $('c-img-meta').textContent = info.metaText;
  $('btn-img-preview').disabled = !info.hasMedia;
  $('btn-img-delete').disabled = !info.hasMedia;
}

// Event Listeners inside Campaign Panel
$('btn-focus-edit').addEventListener('click', () => {
  const cap = $('c-caption');
  cap.focus();
  cap.setSelectionRange(cap.value.length, cap.value.length);
});

document.querySelectorAll('[data-set-status]').forEach((btn) => {
  btn.addEventListener('click', () => {
    quickSetCampaignStatus(STATE.selectedAgent, btn.dataset.setStatus, btn);
  });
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
    const labelName = targetId === 'all' ? 'Semua 4 Muse' : agentById(targetId).nama;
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
