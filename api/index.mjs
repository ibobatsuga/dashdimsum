import crypto from 'node:crypto';
import { metric } from '@vercel/functions';

const INSTABOX_API_URL = process.env.INSTABOX_API_URL || 'https://api.instabox.sh';
const INSTABOX_API_KEY = process.env.INSTABOX_API_KEY || '';
const INSTABOX_MACHINE_ID = process.env.INSTABOX_MACHINE_ID || 'm_agrbnvbwgqn6xocpyw7tubxtjm';
const ENV_PASSWORD = process.env.DASHBOARD_PASSWORD || '';
const FALLBACK_PW_HASH = '5d1c80c5323c15b0dc48d3fb244a4494b3debba4b4ce485e11070b4320e85da0';
const SESSION_SECRET = process.env.SESSION_SECRET || sha256('dashdimsum-session-' + FALLBACK_PW_HASH + '-' + INSTABOX_MACHINE_ID);
const GDRIVE_FOLDER_ID = process.env.GDRIVE_FOLDER_ID || '13gd4ud4YdFth9FLFZaPjwztvewQ4PSlP';
const GDRIVE_FOLDER_URL = `https://drive.google.com/drive/folders/${GDRIVE_FOLDER_ID}`;
const WORKSPACE_DIR = '/data/workspace';

const MUSE_AGENTS = [
  {
    id: 'kalcer',
    code: 'MUSE-01',
    prefix: 'kalcer',
    nama: 'ADMIN DJ KALCER',
    jenis: 'Koordinator Utama',
    divisi: 'Koordinasi & Laporan',
    peran: 'Koordinator VM vps-dimsum · Lapor ke SundaySpin',
    agentFile: 'admin-dj-kalcer.md',
    warna: '#4d7ce0',
  },
  {
    id: 'jingle',
    code: 'MUSE-02',
    prefix: 'jingle',
    nama: 'Bikin Jingle',
    jenis: 'Pekerja Audio',
    divisi: 'Jingle & Musik',
    peran: 'Produksi jingle, aransemen & materi audio klien',
    agentFile: 'bikin-jingle.md',
    warna: '#9b87d6',
  },
  {
    id: 'indovoiceover',
    code: 'MUSE-03',
    prefix: 'indovoiceover',
    nama: 'Indovoiceover',
    jenis: 'Pekerja Voiceover',
    divisi: 'Voiceover & Narasi',
    peran: 'Produksi voiceover, dubbing & follow-up leads VO',
    agentFile: 'indovoiceover.md',
    warna: '#ff669e',
  },
  {
    id: 'printpose',
    code: 'MUSE-04',
    prefix: 'printpose',
    nama: 'Print & Pose',
    jenis: 'Pekerja Visual & Leads',
    divisi: 'Print, Pose & Promo',
    peran: 'Materi visual, katalog & pengiriman aset ke calon klien',
    agentFile: 'print-and-pose.md',
    warna: '#f4a261',
  },
];

function sha256(s) {
  return crypto.createHash('sha256').update(String(s)).digest('hex');
}

function agentMeta(id) {
  return MUSE_AGENTS.find((a) => a.id === id) || MUSE_AGENTS[0];
}

function slugify(s) {
  return (
    String(s || 'tugas')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'tugas'
  );
}

function fmtWIB(iso) {
  if (!iso) return '-';
  try {
    return (
      new Date(iso).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' WIB'
    );
  } catch {
    return iso;
  }
}

function fmtSize(bytes) {
  const n = Number(bytes || 0);
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
  return Math.max(1, Math.round(n / 1024)) + ' KB';
}

// ---------------- Auth Helpers ----------------

function createSessionToken() {
  const exp = Date.now() + 14 * 24 * 3600 * 1000;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(String(exp)).digest('hex');
  return `${exp}.${sig}`;
}

function isAuthenticated(req) {
  const auth = req.headers['authorization'] || '';
  let tok = '';
  if (auth.startsWith('Bearer ')) {
    tok = auth.slice(7).trim();
  } else {
    const cookie = req.headers['cookie'] || '';
    const m = cookie.match(/(?:^|;\s*)dcc_session=([^;]+)/);
    if (m) tok = decodeURIComponent(m[1]);
  }
  if (!tok || !tok.includes('.')) return false;
  const [expStr, sig] = tok.split('.');
  const exp = Number(expStr);
  if (!exp || Date.now() > exp) return false;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(expStr).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

// ---------------- InstaBox Remote Bridge ----------------

async function ibxExec(pythonScript, inputObj = {}) {
  if (!INSTABOX_API_KEY) {
    throw new Error('INSTABOX_API_KEY belum diset di Environment Variables Vercel.');
  }
  const started = performance.now();
  const payloadB64 = Buffer.from(JSON.stringify(inputObj), 'utf8').toString('base64');
  const scriptB64 = Buffer.from(pythonScript, 'utf8').toString('base64');
  const cmd = `python3 -c "import base64,json; s=base64.b64decode('${scriptB64}').decode(); d=json.loads(base64.b64decode('${payloadB64}').decode()); exec(s, {'INPUT': d})"`;

  let outcome = 'success';
  try {
    const res = await fetch(`${INSTABOX_API_URL}/v1/machines/${INSTABOX_MACHINE_ID}/exec`, {
      method: 'POST',
      headers: {
        'X-API-Key': INSTABOX_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ cmd }),
    });
    const data = await res.json();
    if (!res.ok) {
      outcome = 'error';
      throw new Error(data?.error?.message || data?.message || `InstaBox HTTP ${res.status}`);
    }
    if (data.exitCode !== 0) {
      outcome = 'error';
      throw new Error((data.stderr || data.stdout || `Exec exit ${data.exitCode}`).slice(0, 400));
    }
    return JSON.parse(data.stdout || '{}');
  } catch (err) {
    outcome = 'error';
    throw err;
  } finally {
    metric('command_center.instabox_duration_ms', Math.round(performance.now() - started), { outcome });
  }
}

async function ibxGetMachineStatus() {
  if (!INSTABOX_API_KEY) return null;
  const res = await fetch(`${INSTABOX_API_URL}/v1/machines/${INSTABOX_MACHINE_ID}`, {
    headers: { 'X-API-Key': INSTABOX_API_KEY },
  });
  if (!res.ok) return null;
  return res.json();
}

async function ibxPutFile(remotePath, buffer) {
  const res = await fetch(
    `${INSTABOX_API_URL}/v1/machines/${INSTABOX_MACHINE_ID}/files?path=${encodeURIComponent(remotePath)}`,
    {
      method: 'PUT',
      headers: {
        'X-API-Key': INSTABOX_API_KEY,
        'Content-Type': 'application/octet-stream',
      },
      body: buffer,
    }
  );
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gagal menyimpan file ke VM (${res.status}): ${t.slice(0, 200)}`);
  }
}

async function ibxGetFile(remotePath) {
  const res = await fetch(
    `${INSTABOX_API_URL}/v1/machines/${INSTABOX_MACHINE_ID}/files/content?path=${encodeURIComponent(remotePath)}`,
    {
      headers: { 'X-API-Key': INSTABOX_API_KEY },
    }
  );
  if (!res.ok) return null;
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

// ---------------- VM State Read/Write Script (Single 80ms Exec) ----------------

const PY_SYNC_STATE = `
import os, json, uuid, time, datetime

WS = "/data/workspace"
CC = os.path.join(WS, ".command-center")
DB_FILE = os.path.join(CC, "db.json")
SEC_FILE = os.path.join(CC, "secrets.json")

for d in [WS, CC, f"{WS}/media", f"{WS}/tasks/inbox", f"{WS}/tasks/in-progress", f"{WS}/tasks/done", f"{WS}/tasks/cancelled", f"{WS}/agents", f"{WS}/results", f"{WS}/reports"]:
    os.makedirs(d, exist_ok=True)
try:
    os.chmod(CC, 0o700)
except Exception:
    pass

try:
    with open(DB_FILE, "r", encoding="utf-8") as f:
        db = json.load(f)
except Exception:
    db = {"nextCode": 1, "tasks": [], "media": [], "activity": []}

try:
    with open(SEC_FILE, "r", encoding="utf-8") as f:
        sec = json.load(f)
except Exception:
    sec = {"bridgeSecret": "ibx_drv_" + uuid.uuid4().hex[:20], "drive": {"mode": "none", "folderId": INPUT.get("defaultFolderId", "")}}
    with open(SEC_FILE, "w", encoding="utf-8") as f:
        json.dump(sec, f, indent=2)
    os.chmod(SEC_FILE, 0o600)

dirty = False
found = {}
for st in ["inbox", "in-progress", "done"]:
    st_dir = os.path.join(WS, "tasks", st)
    for name in os.listdir(st_dir):
        if not name.endswith(".md") or name.upper() == "README.MD":
            continue
        fp = os.path.join(st_dir, name)
        if os.path.isfile(fp):
            stat = os.stat(fp)
            with open(fp, "r", encoding="utf-8", errors="replace") as fh:
                content = fh.read()
            mtime = datetime.datetime.fromtimestamp(stat.st_mtime, datetime.timezone.utc).isoformat()
            found[name] = {"stage": st, "content": content, "mtime": mtime}

for t in db.get("tasks", []):
    if t.get("stage") == "cancelled":
        continue
    hit = found.pop(t.get("fileName", ""), None)
    if hit:
        if hit["stage"] != t.get("stage"):
            prev = t.get("stage")
            t["stage"] = hit["stage"]
            t["updatedAt"] = hit["mtime"]
            if hit["stage"] == "done" and not t.get("completedAt"):
                t["completedAt"] = hit["mtime"]
            db.setdefault("activity", []).insert(0, {
                "id": str(uuid.uuid4()),
                "at": hit["mtime"],
                "actor": t.get("agentId", "Muse"),
                "text": f"Tugas #{t.get('code')} ({t.get('title')}) pindah dari {prev} ke {hit['stage']}"
            })
            dirty = True
        idx = hit["content"].rfind("pindahkan file tugas ini ke")
        if idx != -1:
            nl = hit["content"].find("\\n", idx)
            if nl != -1:
                tail = hit["content"][nl+1:].replace("## Catatan Hasil Muse", "").strip()
                if tail and tail != t.get("agentNote", ""):
                    t["agentNote"] = tail
                    dirty = True

def infer_agent(fname, body):
    low = fname.lower()
    if low.startswith("indovoiceover-") or "vo-" in low or "indovoiceover" in body.lower():
        return "indovoiceover"
    if low.startswith("printpose-") or "print" in low or "print & pose" in body.lower():
        return "printpose"
    if low.startswith("jingle-") or "jingle" in low or "bikin jingle" in body.lower():
        return "jingle"
    return "kalcer"

for fname, info in found.items():
    code = db.get("nextCode", 1)
    db["nextCode"] = code + 1
    first_line = info["content"].splitlines()[0] if info["content"].splitlines() else fname
    title = first_line.lstrip("# ").strip() or fname[:-3]
    db.setdefault("tasks", []).insert(0, {
        "id": str(uuid.uuid4()),
        "code": code,
        "fileName": fname,
        "agentId": infer_agent(fname, info["content"]),
        "title": title,
        "instructions": info["content"],
        "priority": "normal",
        "deadline": None,
        "leadName": "",
        "leadContact": "",
        "leadChannel": "",
        "stage": info["stage"],
        "mediaIds": [],
        "refinements": [],
        "replacedCount": 0,
        "agentNote": "",
        "source": "vm",
        "createdAt": info["mtime"],
        "updatedAt": info["mtime"],
        "completedAt": info["mtime"] if info["stage"] == "done" else None,
    })
    dirty = True

if dirty:
    db["activity"] = db.get("activity", [])[:80]
    tmp = DB_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(db, f, indent=2)
    os.replace(tmp, DB_FILE)

agent_files = {}
ag_dir = os.path.join(WS, "agents")
for fn in os.listdir(ag_dir):
    fp = os.path.join(ag_dir, fn)
    if os.path.isfile(fp):
        st = os.stat(fp)
        with open(fp, "r", encoding="utf-8", errors="replace") as f:
            agent_files[fn] = {
                "updatedAt": datetime.datetime.fromtimestamp(st.st_mtime, datetime.timezone.utc).isoformat(),
                "summary": f.read(500).strip()
            }

def scan_outputs(sub):
    arr = []
    d = os.path.join(WS, sub)
    for fn in os.listdir(d):
        if fn.startswith("."): continue
        fp = os.path.join(d, fn)
        if os.path.isfile(fp):
            st = os.stat(fp)
            prev = ""
            if fn.lower().endswith((".md", ".txt", ".json", ".csv", ".log")) and st.st_size <= 262144:
                with open(fp, "r", encoding="utf-8", errors="replace") as fh:
                    prev = fh.read(16000)
            arr.append({
                "name": fn,
                "size": st.st_size,
                "updatedAt": datetime.datetime.fromtimestamp(st.st_mtime, datetime.timezone.utc).isoformat(),
                "preview": prev
            })
    arr.sort(key=lambda x: x["updatedAt"], reverse=True)
    return arr

kanban_md = ""
try:
    with open(os.path.join(WS, "KANBAN.md"), "r", encoding="utf-8", errors="replace") as f:
        kanban_md = f.read(8000)
except Exception:
    pass

stv = os.statvfs(WS)
disk = {
    "totalBytes": stv.f_frsize * stv.f_blocks,
    "availBytes": stv.f_frsize * stv.f_bavail,
    "usedBytes": stv.f_frsize * (stv.f_blocks - stv.f_bavail)
}

print(json.dumps({
    "db": db,
    "secretsMeta": {
        "bridgeSecret": sec.get("bridgeSecret", ""),
        "drive": {
            "mode": sec.get("drive", {}).get("mode", "none"),
            "folderId": sec.get("drive", {}).get("folderId") or INPUT.get("defaultFolderId", ""),
            "createTaskSubfolder": bool(sec.get("drive", {}).get("createTaskSubfolder", False)),
            "appsScriptUrl": sec.get("drive", {}).get("appsScriptUrl", ""),
            "hasOauth": bool(sec.get("drive", {}).get("oauth", {}) and sec.get("drive", {}).get("oauth", {}).get("refresh_token")),
            "serviceAccountEmail": (sec.get("drive", {}).get("serviceAccount") or {}).get("client_email", ""),
            "lastTestedAt": sec.get("drive", {}).get("lastTestedAt"),
            "lastError": sec.get("drive", {}).get("lastError")
        }
    },
    "agentFiles": agent_files,
    "results": scan_outputs("results"),
    "reports": scan_outputs("reports"),
    "kanbanMd": kanban_md,
    "disk": disk
}))
`;

const PY_COMMIT_MUTATION = `
import os, json

WS = "/data/workspace"
CC = os.path.join(WS, ".command-center")
DB_FILE = os.path.join(CC, "db.json")
os.makedirs(CC, exist_ok=True)

db = INPUT["db"]
tmp = DB_FILE + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    json.dump(db, f, indent=2)
os.replace(tmp, DB_FILE)

for rel in INPUT.get("deleteFiles", []):
    fp = os.path.join(WS, rel)
    try:
        if os.path.exists(fp):
            os.remove(fp)
    except Exception:
        pass

for item in INPUT.get("writeFiles", []):
    fp = os.path.join(WS, item["relPath"])
    os.makedirs(os.path.dirname(fp), exist_ok=True)
    t = fp + ".tmp"
    with open(t, "w", encoding="utf-8") as f:
        f.write(item["content"])
    os.replace(t, fp)

print(json.dumps({"ok": True}))
`;

const PY_READ_SECRETS = `
import os, json, uuid
SEC_FILE = "/data/workspace/.command-center/secrets.json"
os.makedirs(os.path.dirname(SEC_FILE), exist_ok=True)
try:
    with open(SEC_FILE, "r", encoding="utf-8") as f:
        sec = json.load(f)
except Exception:
    sec = {"bridgeSecret": "ibx_drv_" + uuid.uuid4().hex[:20], "drive": {"mode": "none"}}
if INPUT.get("patch"):
    p = INPUT["patch"]
    if "passwordHash" in p:
        sec["passwordHash"] = p["passwordHash"]
    if "drive" in p:
        d = sec.setdefault("drive", {})
        for k, v in p["drive"].items():
            d[k] = v
    tmp = SEC_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(sec, f, indent=2)
    os.replace(tmp, SEC_FILE)
    os.chmod(SEC_FILE, 0o600)
print(json.dumps(sec))
`;

// ---------------- Markdown Generators ----------------

function renderTaskMarkdown(task, allMedia) {
  const agent = agentMeta(task.agentId);
  const mediaList = (task.mediaIds || [])
    .map((mid) => allMedia.find((m) => m.id === mid))
    .filter(Boolean);

  const lines = [
    `# TUGAS #${task.code} — ${task.title}`,
    '',
    `- **Kode Tugas:** #${task.code}`,
    `- **Untuk Muse:** ${agent.nama} (${agent.jenis})`,
    `- **Prioritas:** ${(task.priority || 'normal').toUpperCase()}`,
    `- **Deadline:** ${task.deadline || '-'}`,
    `- **Dibuat:** ${fmtWIB(task.createdAt)}`,
    `- **Diperbarui:** ${fmtWIB(task.updatedAt)}`,
  ];

  if (task.leadName || task.leadContact || task.leadChannel) {
    lines.push(
      '',
      '## Target Calon Klien / Leads',
      '',
      `- **Nama Calon Klien / Brand:** ${task.leadName || '-'}`,
      `- **Kontak / Handle Tujuan:** ${task.leadContact || '-'}`,
      `- **Channel Pengiriman:** ${task.leadChannel || '-'}`
    );
  }

  if (task.replacedCount > 0 || (task.refinements && task.refinements.length > 0)) {
    lines.push(
      '',
      `> **[PERHATIAN UNTUK MUSE]** Tugas ini telah diperbarui / di-refine pada ${fmtWIB(task.updatedAt)}. Pastikan memakai instruksi dan aset terbaru di bawah ini.`
    );
  }

  lines.push('', '## Instruksi Tugas', '', task.instructions || '(Tanpa instruksi tambahan)');

  if (mediaList.length > 0) {
    lines.push(
      '',
      '## Lampiran Gambar / Video untuk Dikirim ke Calon Klien / Leads',
      '',
      `- **Folder Utama Google Drive VPS-DIMSUM:** ${GDRIVE_FOLDER_URL}`,
      ''
    );
    mediaList.forEach((m, idx) => {
      lines.push(`### ${idx + 1}. ${m.fileName} (${fmtSize(m.size)} · ${m.mimeType})`);
      if (m.driveStatus === 'synced' && m.driveViewUrl) {
        lines.push(`- **Link Google Drive (VPS-DIMSUM):** ${m.driveViewUrl}`);
        lines.push(`- **Direct Download Google Drive:** ${m.driveDownloadUrl}`);
      } else {
        lines.push(`- **Folder Google Drive VPS-DIMSUM:** ${GDRIVE_FOLDER_URL}`);
      }
      if (m.localPath) {
        lines.push(`- **Path Lokal Siap Pakai di VM vps-dimsum:** \`${m.localPath}\``);
      }
      if (m.captionNote) {
        lines.push(`- **Catatan / Caption Pengiriman:** ${m.captionNote}`);
      }
      lines.push('');
    });
  }

  if (task.refinements && task.refinements.length > 0) {
    lines.push('## Riwayat Refinement / Revisi Tugas', '');
    for (const r of task.refinements) {
      lines.push(`- **[Revisi v${r.version} · ${fmtWIB(r.at)}]** ${r.note}`);
    }
    lines.push('');
  }

  lines.push(
    '## Protokol Eksekusi Muse',
    '',
    `1. Klaim tugas secara atomik dengan \`mv\` dari \`/data/workspace/tasks/inbox/${task.fileName}\` ke \`/data/workspace/tasks/in-progress/${task.fileName}\`.`,
    `2. Ambil gambar/video yang ditugaskan dari folder Google Drive **VPS-DIMSUM** (${GDRIVE_FOLDER_URL}) atau langsung dari \`/data/workspace/media/\`.`,
    '3. Sesuai `COORDINATOR.md`: pengiriman keluar (WhatsApp/DM/Email ke calon klien) wajib dikonfirmasi ke user di chat masing-masing sebelum dieksekusi.',
    `4. Simpan hasil di \`/data/workspace/results/\`, lalu setelah selesai pindahkan file ini ke \`/data/workspace/tasks/done/${task.fileName}\` beserta ringkasan hasil di bawah garis ini.`,
    ''
  );

  if (task.agentNote) {
    lines.push('## Catatan Hasil Muse', '', task.agentNote, '');
  }

  return lines.join('\n');
}

function buildKanbanMarkdown(db, agentFiles = {}) {
  const inbox = (db.tasks || []).filter((t) => t.stage === 'inbox');
  const inProg = (db.tasks || []).filter((t) => t.stage === 'in-progress');
  const done = (db.tasks || []).filter((t) => t.stage === 'done').slice(0, 20);

  const fmtRow = (t) => {
    const ag = agentMeta(t.agentId).nama;
    const mCount = (t.mediaIds || []).length;
    const lead = t.leadName ? ` · Klien: ${t.leadName}` : '';
    const med = mCount ? ` · ${mCount} media Drive VPS-DIMSUM` : '';
    return `- **#${t.code}** [${ag}] ${t.title} *(Prio: ${t.priority}${lead}${med})* → \`${t.fileName}\``;
  };

  return [
    '# KANBAN BOARD - VM vps-dimsum (InstaBox)',
    '',
    `Update terakhir: ${fmtWIB(new Date().toISOString())} (sinkron otomatis dengan Dimsum Command Center)`,
    `Folder Google Drive Media Leads (VPS-DIMSUM): ${GDRIVE_FOLDER_URL}`,
    '',
    '## TIM MUSE DI VM INI (4 MUSE)',
    ...MUSE_AGENTS.map((a) => {
      const active = Boolean(agentFiles[a.agentFile]) || a.id === 'kalcer' || a.id === 'jingle';
      return `- **${a.nama}** (${a.jenis}) — ${active ? 'Aktif' : 'Siap menerima tugas'}`;
    }),
    '',
    '## MASUK / INBOX - tugas baru di folder tasks/inbox',
    ...(inbox.length ? inbox.map(fmtRow) : ['- (belum ada tugas di inbox)']),
    '',
    '## SEDANG DIKERJAKAN - tasks/in-progress',
    ...(inProg.length ? inProg.map(fmtRow) : ['- (kosong)']),
    '',
    '## SELESAI - tasks/done',
    ...(done.length ? done.map(fmtRow) : ['- 2026-11-29: Dimsum Command Center & 4 Muse siap']),
    '',
    '## ATURAN SINGKAT',
    '- Klaim hanya tugas sesuai peranmu dengan `mv` atomik dari `inbox` ke `in-progress`.',
    `- Gambar & video untuk dikirim ke calon klien/leads tersedia di Google Drive **VPS-DIMSUM** (${GDRIVE_FOLDER_URL}) dan \`/data/workspace/media/\`.`,
    '- Jangan pasang cron/polling <= 30 menit agar VM tetap bisa auto-suspend saat idle.',
    '',
  ].join('\n');
}

function buildAppsScriptTemplate(folderId, bridgeSecret) {
  return `// Google Apps Script Bridge — VPS-DIMSUM Command Center
// Langkah pasang (1 menit, cukup sekali):
// 1. Buka https://script.google.com -> klik "New project" -> hapus kode bawaan & tempel kode ini.
// 2. Klik tombol biru "Deploy" -> "New deployment" -> klik ikon roda gigi -> pilih "Web app".
// 3. Isi Execute as: "Me" dan Who has access: "Anyone" -> klik "Deploy" & Authorize akun Google pemilik folder VPS-DIMSUM.
// 4. Salin Web App URL (https://script.google.com/macros/s/.../exec) lalu tempel di kolom Pengaturan Google Drive Dashboard.

const FOLDER_ID = "${folderId}";
const BRIDGE_SECRET = "${bridgeSecret}";

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");
    if (payload.secret !== BRIDGE_SECRET) {
      return jsonOut({ ok: false, error: "Secret tidak cocok" });
    }
    const rootFolder = DriveApp.getFolderById(payload.folderId || FOLDER_ID);
    if (payload.action === "ping") {
      return jsonOut({ ok: true, folderName: rootFolder.getName(), folderUrl: rootFolder.getUrl() });
    }
    let targetFolder = rootFolder;
    if (payload.subfolderName) {
      const it = rootFolder.getFoldersByName(payload.subfolderName);
      targetFolder = it.hasNext() ? it.next() : rootFolder.createFolder(payload.subfolderName);
    }
    const bytes = Utilities.base64Decode(payload.base64Data);
    const blob = Utilities.newBlob(bytes, payload.mimeType || "application/octet-stream", payload.fileName);
    const file = targetFolder.createFile(blob);
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {}
    const id = file.getId();
    return jsonOut({
      ok: true,
      id: id,
      name: file.getName(),
      webViewLink: "https://drive.google.com/file/d/" + id + "/view?usp=drivesdk",
      downloadLink: "https://drive.google.com/uc?export=download&id=" + id,
      thumbnailLink: "https://drive.google.com/thumbnail?id=" + id + "&sz=w800",
      folderUrl: targetFolder.getUrl()
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}`;
}

// ---------------- Google Drive Helpers ----------------

function resolveEffectiveDriveConfig(vmSec) {
  const vmDrive = vmSec?.drive || {};
  if (vmDrive.mode && vmDrive.mode !== 'none') return { drive: vmDrive, bridgeSecret: vmSec.bridgeSecret };
  if (process.env.GDRIVE_APPS_SCRIPT_URL) {
    return {
      drive: { mode: 'apps_script', folderId: GDRIVE_FOLDER_ID, appsScriptUrl: process.env.GDRIVE_APPS_SCRIPT_URL },
      bridgeSecret: vmSec?.bridgeSecret || '',
    };
  }
  if (process.env.GDRIVE_SERVICE_ACCOUNT_JSON) {
    return {
      drive: { mode: 'service_account', folderId: GDRIVE_FOLDER_ID, serviceAccount: JSON.parse(process.env.GDRIVE_SERVICE_ACCOUNT_JSON) },
      bridgeSecret: vmSec?.bridgeSecret || '',
    };
  }
  if (process.env.GDRIVE_OAUTH_JSON) {
    return {
      drive: { mode: 'oauth', folderId: GDRIVE_FOLDER_ID, oauth: JSON.parse(process.env.GDRIVE_OAUTH_JSON) },
      bridgeSecret: vmSec?.bridgeSecret || '',
    };
  }
  return { drive: vmDrive, bridgeSecret: vmSec?.bridgeSecret || '' };
}

async function getGoogleAccessToken(driveCfg) {
  if (driveCfg.mode === 'oauth' && driveCfg.oauth?.refresh_token) {
    const params = new URLSearchParams({
      client_id: driveCfg.oauth.client_id,
      client_secret: driveCfg.oauth.client_secret,
      refresh_token: driveCfg.oauth.refresh_token,
      grant_type: 'refresh_token',
    });
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const d = await r.json();
    if (!r.ok || !d.access_token) throw new Error(d.error_description || d.error || 'Gagal refresh token Google OAuth');
    return d.access_token;
  }
  if (driveCfg.mode === 'service_account' && driveCfg.serviceAccount?.private_key) {
    const sa = driveCfg.serviceAccount;
    const now = Math.floor(Date.now() / 1000);
    const hdr = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const clm = Buffer.from(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/drive',
        aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      })
    ).toString('base64url');
    const unsigned = `${hdr}.${clm}`;
    const sig = crypto.sign('RSA-SHA256', Buffer.from(unsigned), sa.private_key).toString('base64url');
    const params = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${sig}`,
    });
    const r = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const d = await r.json();
    if (!r.ok || !d.access_token) throw new Error(d.error_description || d.error || 'Gagal autentikasi Service Account');
    return d.access_token;
  }
  throw new Error('Google Drive belum dikonfigurasi');
}

async function postAppsScript(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'manual',
  });
  if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
    const r2 = await fetch(res.headers.get('location'), { method: 'GET', redirect: 'follow' });
    return JSON.parse(await r2.text());
  }
  return JSON.parse(await res.text());
}

function buildSmartRefinedBrief({ agentId, title, instructions, leadName, leadContact, leadChannel, mediaNames = [], deadline }) {
  const ag = agentMeta(agentId === 'all' ? 'kalcer' : agentId);
  const roleGuide = {
    kalcer: 'Koordinasikan pembagian kerja tim Muse, verifikasi kesiapan materi di `/data/workspace`, dan susun ringkasan progres untuk SundaySpin.',
    jingle: 'Pastikan kualitas produksi audio/jingle jernih, durasi presisi, hook kuat di 3 detik awal, dan format file siap kirim ke klien.',
    indovoiceover: 'Pastikan intonasi voiceover natural Bahasa Indonesia, artikulasi nama brand/produk jelas, tempo sesuai brief, dan bebas noise.',
    printpose: 'Pastikan visual/materi Print & Pose tajam, proporsi rapi sesuai identitas klien, dan siap dikirimkan ke calon klien/leads.',
  }[ag.id];

  const parts = [
    '### Tujuan Utama',
    instructions?.trim() ? instructions.trim() : `Selesaikan tugas "${title || 'Tugas Baru'}" sesuai tanggung jawab ${ag.nama}.`,
    '',
    `### Standar Kualitas (${ag.nama})`,
    `- ${roleGuide}`,
  ];

  if (leadName || leadContact || leadChannel) {
    parts.push(
      '',
      '### Detail Pengiriman ke Calon Klien / Leads',
      `- **Calon Klien / Brand:** ${leadName || '(Sesuai daftar leads)'}`,
      `- **Kontak / Handle:** ${leadContact || '-'}`,
      `- **Channel:** ${leadChannel || 'WhatsApp / Instagram DM'}`,
      `- **Protokol Kirim:** Ambil gambar/video dari folder Google Drive **VPS-DIMSUM** (${GDRIVE_FOLDER_URL}), siapkan pesan pengantar yang sopan & relevan, lalu konfirmasi di chat sebelum eksekusi kirim keluar.`
    );
  }

  if (mediaNames.length > 0) {
    parts.push(
      '',
      '### Aset Gambar / Video yang Ditugaskan',
      ...mediaNames.map((n) => `- Gunakan file **${n}** dari link Google Drive VPS-DIMSUM pada lampiran tugas (atau dari \`/data/workspace/media/\`).`)
    );
  }

  parts.push(
    '',
    '### Deliverable & Kriteria Selesai',
    `- Simpan file/bukti hasil di \`/data/workspace/results/\`${deadline ? ` sebelum **${deadline}**` : ''}.`,
    '- Pindahkan file tugas dari `in-progress` ke `done` dan tulis catatan ringkas hasilnya di bagian bawah file.'
  );

  return parts.join('\n');
}

// ---------------- Body Readers ----------------

async function readRawBuffer(req, maxBytes = 4.2 * 1024 * 1024) {
  const chunks = [];
  let len = 0;
  for await (const ch of req) {
    len += ch.length;
    if (len > maxBytes) throw new Error('Ukuran chunk melebihi batas fungsi serverless');
    chunks.push(ch);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const buf = await readRawBuffer(req);
  const str = buf.toString('utf8');
  return str ? JSON.parse(str) : {};
}

function send(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

function stageRelPath(stage, fileName) {
  const sub = ['inbox', 'in-progress', 'done', 'cancelled'].includes(stage) ? stage : 'inbox';
  return `tasks/${sub}/${fileName}`;
}

// ---------------- Main Vercel Serverless Handler ----------------

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // 1. Auth Check
    if (pathname === '/api/auth/check' && req.method === 'GET') {
      return send(res, 200, { authenticated: isAuthenticated(req) });
    }

    // 2. Login (env/hash password + optional custom override stored in VM)
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await readJson(req);
      const pw = String(body.password || body.passcode || '').trim();
      let valid = ENV_PASSWORD ? pw === ENV_PASSWORD : sha256('dashdimsum::' + pw) === FALLBACK_PW_HASH;
      if (!valid && INSTABOX_API_KEY) {
        try {
          const sec = await ibxExec(PY_READ_SECRETS, {});
          if (sec.passwordHash && sha256(pw) === sec.passwordHash) valid = true;
        } catch {}
      }
      if (!valid) {
        return send(res, 401, { error: 'Password salah. Silakan coba lagi.' });
      }
      const token = createSessionToken();
      const secure = (req.headers['x-forwarded-proto'] || 'https').includes('https') ? '; Secure' : '';
      return send(
        res,
        200,
        { ok: true, token },
        {
          'Set-Cookie': `dcc_session=${encodeURIComponent(token)}; Path=/; Max-Age=${14 * 86400}; HttpOnly; SameSite=Lax${secure}`,
        }
      );
    }

    // 3. Logout
    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'dcc_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' });
    }

    // Require Auth for all routes below
    if (!isAuthenticated(req)) {
      return send(res, 401, { error: 'Sesi berakhir. Silakan login kembali.' });
    }

    // 4. Non-waking VM status check
    if (pathname === '/api/vm/status' && req.method === 'GET') {
      const m = await ibxGetMachineStatus();
      return send(res, 200, {
        name: m?.name || 'vps-dimsum',
        machineId: INSTABOX_MACHINE_ID,
        state: m?.state || 'unknown',
        ready: Boolean(m?.runtime?.ready),
        autoSuspendAfterSeconds: m?.autoSuspendAfterSeconds || 1800,
      });
    }

    // 5. Full State Sync
    if (pathname === '/api/state' && req.method === 'GET') {
      const [vmStatus, synced] = await Promise.all([
        ibxGetMachineStatus(),
        ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID }),
      ]);

      const { db, secretsMeta, agentFiles, results, reports, kanbanMd, disk } = synced;
      const agents = MUSE_AGENTS.map((a) => {
        const af = agentFiles?.[a.agentFile];
        const checkedIn = Boolean(af) || a.id === 'kalcer' || a.id === 'jingle';
        return {
          ...a,
          checkedIn,
          lastSeenAt: af?.updatedAt || null,
          summary: af?.summary || '',
        };
      });

      const dMeta = secretsMeta?.drive || {};
      const envHasDrive = Boolean(process.env.GDRIVE_APPS_SCRIPT_URL || process.env.GDRIVE_SERVICE_ACCOUNT_JSON || process.env.GDRIVE_OAUTH_JSON);
      const effectiveMode = dMeta.mode && dMeta.mode !== 'none' ? dMeta.mode : envHasDrive ? 'env' : 'none';
      const folderId = dMeta.folderId || GDRIVE_FOLDER_ID;
      const pendingSyncCount = (db.media || []).filter((m) => m.driveStatus !== 'synced').length;

      return send(res, 200, {
        agents,
        tasks: db.tasks || [],
        media: (db.media || []).map((m) => ({
          ...m,
          previewUrl:
            m.driveFileId && (m.mimeType || '').startsWith('image/')
              ? `https://drive.google.com/thumbnail?id=${m.driveFileId}&sz=w800`
              : m.driveViewUrl || `/api/media/raw?id=${encodeURIComponent(m.id)}`,
        })),
        results: results || [],
        reports: reports || [],
        kanbanMd: kanbanMd || '',
        activity: (db.activity || []).slice(0, 30),
        drive: {
          configured: effectiveMode !== 'none',
          mode: effectiveMode,
          folderId,
          folderUrl: `https://drive.google.com/drive/folders/${folderId}`,
          createTaskSubfolder: Boolean(dMeta.createTaskSubfolder),
          appsScriptUrlMasked: dMeta.appsScriptUrl ? dMeta.appsScriptUrl.slice(0, 48) + '...' : '',
          hasOauth: Boolean(dMeta.hasOauth),
          serviceAccountEmail: dMeta.serviceAccountEmail || '',
          lastTestedAt: dMeta.lastTestedAt,
          lastError: dMeta.lastError,
          pendingSyncCount,
          appsScriptTemplate: buildAppsScriptTemplate(folderId, secretsMeta?.bridgeSecret || 'ibx_drv_dimsum'),
        },
        vm: {
          name: vmStatus?.name || 'vps-dimsum',
          machineId: INSTABOX_MACHINE_ID,
          state: vmStatus?.state || 'running',
          workspaceDir: WORKSPACE_DIR,
          disk,
        },
      });
    }

    // 6. Stream staged raw media from VM (fallback preview/download when needed)
    if (pathname === '/api/media/raw' && req.method === 'GET') {
      const id = url.searchParams.get('id') || '';
      const synced = await ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID });
      const m = (synced.db?.media || []).find((x) => x.id === id);
      if (!m) return send(res, 404, { error: 'Media tidak ditemukan' });
      if (m.driveDownloadUrl && !m.localPath) {
        res.writeHead(302, { Location: m.driveDownloadUrl });
        return res.end();
      }
      const buf = await ibxGetFile(m.localPath);
      if (!buf) {
        if (m.driveViewUrl) {
          res.writeHead(302, { Location: m.driveViewUrl });
          return res.end();
        }
        return send(res, 404, { error: 'File belum tersedia di VM' });
      }
      res.writeHead(200, {
        'Content-Type': m.mimeType || 'application/octet-stream',
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=3600',
      });
      return res.end(buf);
    }

    // 7. Smart Refine Preview
    if (pathname === '/api/refine-preview' && req.method === 'POST') {
      const body = await readJson(req);
      return send(res, 200, { refined: buildSmartRefinedBrief(body) });
    }

    // 8. Initialize Direct Browser-to-Google-Drive Upload (Bypasses Vercel 4.5 MB limit!)
    if (pathname === '/api/media/init' && req.method === 'POST') {
      const body = await readJson(req);
      const sec = await ibxExec(PY_READ_SECRETS, {});
      const { drive, bridgeSecret } = resolveEffectiveDriveConfig(sec);
      const folderId = drive?.folderId || GDRIVE_FOLDER_ID;
      const mediaId = crypto.randomUUID();
      const safeName = String(body.fileName || 'media')
        .replace(/[^\w.\- ()]+/g, '_')
        .slice(-120);
      const storedName = `${Date.now()}-${safeName}`;
      const localPath = `${WORKSPACE_DIR}/media/${storedName}`;

      if (drive?.mode === 'oauth' || drive?.mode === 'service_account') {
        const token = await getGoogleAccessToken(drive);
        const reqOrigin = req.headers.origin || `https://${req.headers.host}`;
        const initRes = await fetch(
          'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,webViewLink',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              Origin: reqOrigin,
              'Content-Type': 'application/json; charset=utf-8',
              'X-Upload-Content-Type': body.mimeType || 'application/octet-stream',
              ...(body.size ? { 'X-Upload-Content-Length': String(body.size) } : {}),
            },
            body: JSON.stringify({
              name: body.fileName || safeName,
              parents: [folderId],
            }),
          }
        );
        if (!initRes.ok) {
          const errText = await initRes.text();
          throw new Error(`Google Drive menolak inisiasi upload (${initRes.status}): ${errText.slice(0, 200)}`);
        }
        return send(res, 200, {
          strategy: 'gdrive_resumable',
          mediaId,
          storedName,
          localPath,
          folderId,
          uploadUrl: initRes.headers.get('location'),
        });
      }

      if (drive?.mode === 'apps_script' && drive.appsScriptUrl) {
        return send(res, 200, {
          strategy: 'apps_script_direct',
          mediaId,
          storedName,
          localPath,
          folderId,
          appsScriptUrl: drive.appsScriptUrl,
          bridgeSecret,
          subfolderName: drive.createTaskSubfolder && body.subfolderName ? body.subfolderName : '',
        });
      }

      // Fallback when Google Drive bridge isn't linked yet: stage <=3.8MB via /api/media/stage into /data/workspace/media
      return send(res, 200, {
        strategy: 'vm_stage',
        mediaId,
        storedName,
        localPath,
        folderId,
      });
    }

    // 9. Stage binary file (supports multi-chunk append so large videos >4MB work seamlessly on Vercel!)
    if (pathname === '/api/media/stage' && req.method === 'PUT') {
      const storedName = (url.searchParams.get('storedName') || '').replace(/[^a-zA-Z0-9._\- ()]/g, '_');
      const chunkIndex = Number(url.searchParams.get('chunk') || '0');
      if (!storedName) return send(res, 400, { error: 'storedName wajib diisi' });
      const buf = await readRawBuffer(req, 4.1 * 1024 * 1024);
      const remotePath = `${WORKSPACE_DIR}/media/${storedName}`;
      if (chunkIndex === 0) {
        await ibxPutFile(remotePath, buf);
      } else {
        const tmpChunkPath = `${WORKSPACE_DIR}/media/.chunk_${Date.now()}_${chunkIndex}`;
        await ibxPutFile(tmpChunkPath, buf);
        await ibxExec(
          `
import os
with open(INPUT["src"], "rb") as s, open(INPUT["dst"], "ab") as d:
    d.write(s.read())
os.remove(INPUT["src"])
print('{"ok": true}')
`,
          { src: tmpChunkPath, dst: remotePath }
        );
      }
      return send(res, 200, { ok: true, localPath: remotePath, chunk: chunkIndex, bytes: buf.length });
    }

    // 10. Finalize Media Registration (+ set public reader permission + mirror from Drive into VM /data/workspace/media)
    if (pathname === '/api/media/finalize' && req.method === 'POST') {
      const body = await readJson(req);
      const [sec, synced] = await Promise.all([
        ibxExec(PY_READ_SECRETS, {}),
        ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID }),
      ]);
      const { drive } = resolveEffectiveDriveConfig(sec);
      const db = synced.db;

      let driveFileId = body.driveFileId || null;
      let driveViewUrl = body.driveViewUrl || (driveFileId ? `https://drive.google.com/file/d/${driveFileId}/view` : null);
      let driveDownloadUrl = body.driveDownloadUrl || (driveFileId ? `https://drive.google.com/uc?export=download&id=${driveFileId}` : null);
      let driveStatus = driveFileId ? 'synced' : 'local_only';

      if (driveFileId && (drive?.mode === 'oauth' || drive?.mode === 'service_account')) {
        try {
          const token = await getGoogleAccessToken(drive);
          await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}/permissions?supportsAllDrives=true`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: 'reader', type: 'anyone' }),
          });
        } catch {}
      }

      const localPath = body.localPath || `${WORKSPACE_DIR}/media/${body.storedName || body.fileName}`;

      // Mirror Drive file onto /data/workspace/media in vps-dimsum if uploaded directly from browser to Google Drive
      if (driveDownloadUrl && !body.alreadyStagedOnVm) {
        try {
          await ibxExec(
            `
import subprocess, os
os.makedirs("/data/workspace/media", exist_ok=True)
subprocess.run(["curl", "-fsSL", "-m", "45", INPUT["url"], "-o", INPUT["dest"]], check=False)
print('{"ok": true}')
`,
            { url: driveDownloadUrl, dest: localPath }
          );
        } catch {}
      }

      const item = {
        id: body.mediaId || crypto.randomUUID(),
        storedName: body.storedName || body.fileName,
        fileName: body.fileName,
        localPath,
        mimeType: body.mimeType || 'application/octet-stream',
        size: Number(body.size || 0),
        leadName: String(body.leadName || '').trim(),
        leadContact: String(body.leadContact || '').trim(),
        leadChannel: String(body.leadChannel || '').trim(),
        captionNote: String(body.captionNote || '').trim(),
        assignedAgents:
          body.agentId && body.agentId !== 'all' ? [body.agentId] : MUSE_AGENTS.map((a) => a.id),
        driveStatus,
        driveFileId,
        driveViewUrl,
        driveDownloadUrl,
        driveError: body.driveError || null,
        createdAt: new Date().toISOString(),
        syncedAt: driveFileId ? new Date().toISOString() : null,
      };

      db.media = [item, ...(db.media || [])];
      db.activity = [
        {
          id: crypto.randomUUID(),
          at: item.createdAt,
          actor: 'Dashboard',
          text: `Upload media "${item.fileName}" (${driveStatus === 'synced' ? 'tersimpan di Google Drive VPS-DIMSUM' : 'tersimpan di VM'})`,
        },
        ...(db.activity || []),
      ].slice(0, 80);

      await ibxExec(PY_COMMIT_MUTATION, { db, writeFiles: [], deleteFiles: [] });
      metric('command_center.media_synced', 1, { mode: drive?.mode || 'vm_stage', outcome: driveStatus === 'synced' ? 'success' : 'staged' });

      return send(res, 201, { ok: true, media: item });
    }

    // 11. Create Task (for 1 Muse OR Broadcast to All 4 Muse)
    if (pathname === '/api/tasks' && req.method === 'POST') {
      const body = await readJson(req);
      const title = String(body.title || '').trim();
      if (!title) return send(res, 400, { error: 'Judul perintah/tugas wajib diisi.' });

      const synced = await ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID });
      const db = synced.db;

      const targetAgent = String(body.agentId || 'kalcer').trim();
      const broadcastMode = String(body.broadcastMode || 'each');
      const recipientIds =
        targetAgent === 'all'
          ? broadcastMode === 'coordinator'
            ? ['kalcer']
            : MUSE_AGENTS.map((a) => a.id)
          : [agentMeta(targetAgent).id];

      const now = new Date().toISOString();
      const mediaIds = Array.isArray(body.mediaIds) ? body.mediaIds : [];
      const created = [];
      const writeFiles = [];

      for (const aid of recipientIds) {
        const ag = agentMeta(aid);
        const code = db.nextCode || 1;
        db.nextCode = code + 1;
        const fileName = `${ag.prefix}-T${String(code).padStart(3, '0')}-${slugify(title)}.md`;
        const task = {
          id: crypto.randomUUID(),
          code,
          fileName,
          agentId: ag.id,
          title,
          instructions:
            targetAgent === 'all' && broadcastMode === 'coordinator'
              ? `[PERINTAH UNTUK SEMUA 4 MUSE — KOORDINASIKAN OLEH ADMIN DJ KALCER]\n\n${String(body.instructions || '').trim()}`
              : String(body.instructions || '').trim(),
          priority: ['tinggi', 'normal', 'rendah'].includes(body.priority) ? body.priority : 'normal',
          deadline: body.deadline ? String(body.deadline).trim() : null,
          leadName: String(body.leadName || '').trim(),
          leadContact: String(body.leadContact || '').trim(),
          leadChannel: String(body.leadChannel || '').trim(),
          stage: 'inbox',
          mediaIds,
          refinements: [],
          replacedCount: 0,
          agentNote: '',
          source: 'dashboard',
          createdAt: now,
          updatedAt: now,
          completedAt: null,
        };
        db.tasks = [task, ...(db.tasks || [])];
        created.push(task);
        writeFiles.push({
          relPath: stageRelPath('inbox', fileName),
          content: renderTaskMarkdown(task, db.media || []),
        });
      }

      db.activity = [
        {
          id: crypto.randomUUID(),
          at: now,
          actor: 'Dashboard',
          text: `Memberi ${created.length > 1 ? `perintah ke semua 4 Muse` : `Tugas #${created[0].code} ke ${agentMeta(created[0].agentId).nama}`}: "${title}"`,
        },
        ...(db.activity || []),
      ].slice(0, 80);

      writeFiles.push({
        relPath: 'KANBAN.md',
        content: buildKanbanMarkdown(db, synced.agentFiles),
      });

      await ibxExec(PY_COMMIT_MUTATION, { db, writeFiles, deleteFiles: [] });
      metric('command_center.task_mutated', 1, { action: 'create', outcome: 'success' });

      return send(res, 201, { ok: true, tasks: created });
    }

    // 12. Update / Replace / Reassign / Move / Cancel Task
    const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
    if (taskMatch && (req.method === 'PATCH' || req.method === 'DELETE')) {
      const taskId = taskMatch[1];
      const body = req.method === 'PATCH' ? await readJson(req) : { stage: 'cancelled' };
      const synced = await ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID });
      const db = synced.db;
      const task = (db.tasks || []).find((t) => t.id === taskId);
      if (!task) return send(res, 404, { error: 'Tugas tidak ditemukan.' });

      const oldFile = task.fileName;
      const deleteFiles = ['inbox', 'in-progress', 'done', 'cancelled'].map((s) => stageRelPath(s, oldFile));

      if (body.agentId && body.agentId !== task.agentId) {
        const ag = agentMeta(body.agentId);
        task.agentId = ag.id;
        task.fileName = `${ag.prefix}-T${String(task.code).padStart(3, '0')}-${slugify(body.title || task.title)}.md`;
      } else if (body.title && body.title.trim() && body.title.trim() !== task.title) {
        const ag = agentMeta(task.agentId);
        task.fileName = `${ag.prefix}-T${String(task.code).padStart(3, '0')}-${slugify(body.title)}.md`;
      }

      if (body.title !== undefined && String(body.title).trim()) task.title = String(body.title).trim();
      if (body.instructions !== undefined) task.instructions = String(body.instructions).trim();
      if (body.priority && ['tinggi', 'normal', 'rendah'].includes(body.priority)) task.priority = body.priority;
      if (body.deadline !== undefined) task.deadline = body.deadline ? String(body.deadline).trim() : null;
      if (body.leadName !== undefined) task.leadName = String(body.leadName).trim();
      if (body.leadContact !== undefined) task.leadContact = String(body.leadContact).trim();
      if (body.leadChannel !== undefined) task.leadChannel = String(body.leadChannel).trim();
      if (Array.isArray(body.mediaIds)) task.mediaIds = body.mediaIds;
      if (body.stage && ['inbox', 'in-progress', 'done', 'cancelled'].includes(body.stage)) {
        task.stage = body.stage;
        if (body.stage === 'done' && !task.completedAt) task.completedAt = new Date().toISOString();
      }

      task.replacedCount = (task.replacedCount || 0) + 1;
      task.updatedAt = new Date().toISOString();

      if (task.fileName !== oldFile) {
        for (const s of ['inbox', 'in-progress', 'done', 'cancelled']) {
          deleteFiles.push(stageRelPath(s, task.fileName));
        }
      }

      const writeFiles = [
        {
          relPath: stageRelPath(task.stage, task.fileName),
          content: renderTaskMarkdown(task, db.media || []),
        },
        {
          relPath: 'KANBAN.md',
          content: buildKanbanMarkdown(db, synced.agentFiles),
        },
      ];

      db.activity = [
        {
          id: crypto.randomUUID(),
          at: task.updatedAt,
          actor: 'Dashboard',
          text:
            req.method === 'DELETE' || task.stage === 'cancelled'
              ? `Membatalkan Tugas #${task.code} (${task.title})`
              : `Mengganti/memperbarui Tugas #${task.code} → ${agentMeta(task.agentId).nama} [${task.stage}]`,
        },
        ...(db.activity || []),
      ].slice(0, 80);

      await ibxExec(PY_COMMIT_MUTATION, { db, writeFiles, deleteFiles });
      metric('command_center.task_mutated', 1, { action: req.method === 'DELETE' ? 'cancel' : 'update', outcome: 'success' });

      return send(res, 200, { ok: true, task });
    }

    // 13. Refine Task
    const refMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/refine$/);
    if (refMatch && req.method === 'POST') {
      const taskId = refMatch[1];
      const body = await readJson(req);
      const synced = await ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID });
      const db = synced.db;
      const task = (db.tasks || []).find((t) => t.id === taskId);
      if (!task) return send(res, 404, { error: 'Tugas tidak ditemukan.' });

      const refineNote = String(body.refineNote || '').trim();
      const hasInstUpdate = body.instructions !== undefined && String(body.instructions).trim() !== '';
      const addMediaIds = Array.isArray(body.addMediaIds) ? body.addMediaIds : [];
      const requeue = Boolean(body.requeueToInbox);

      if (!refineNote && !hasInstUpdate && addMediaIds.length === 0) {
        return send(res, 400, { error: 'Masukkan catatan refinement, perbarui instruksi, atau tambahkan media baru.' });
      }

      if (hasInstUpdate) task.instructions = String(body.instructions).trim();
      if (addMediaIds.length > 0) {
        task.mediaIds = [...new Set([...(task.mediaIds || []), ...addMediaIds])];
      }

      task.refinements = task.refinements || [];
      const version = task.refinements.length + 1;
      const now = new Date().toISOString();
      task.refinements.push({
        version,
        at: now,
        note: refineNote || `Instruksi dipertajam${addMediaIds.length ? ` (+${addMediaIds.length} media baru)` : ''}`,
      });

      const deleteFiles = [];
      if (requeue && task.stage !== 'inbox') {
        for (const s of ['in-progress', 'done', 'cancelled']) {
          deleteFiles.push(stageRelPath(s, task.fileName));
        }
        task.stage = 'inbox';
      }

      task.updatedAt = now;
      db.activity = [
        {
          id: crypto.randomUUID(),
          at: now,
          actor: 'Dashboard',
          text: `Refine Tugas #${task.code} (Revisi v${version})${requeue ? ' → dikembalikan ke Inbox' : ''}`,
        },
        ...(db.activity || []),
      ].slice(0, 80);

      await ibxExec(PY_COMMIT_MUTATION, {
        db,
        deleteFiles,
        writeFiles: [
          { relPath: stageRelPath(task.stage, task.fileName), content: renderTaskMarkdown(task, db.media || []) },
          { relPath: 'KANBAN.md', content: buildKanbanMarkdown(db, synced.agentFiles) },
        ],
      });
      metric('command_center.task_mutated', 1, { action: 'refine', outcome: 'success' });

      return send(res, 200, { ok: true, task });
    }

    // 14. Save & Test Google Drive Config
    if (pathname === '/api/drive/config' && req.method === 'POST') {
      const body = await readJson(req);
      const sec = await ibxExec(PY_READ_SECRETS, {});
      const drivePatch = {
        ...(sec.drive || {}),
        mode: body.mode || sec.drive?.mode || 'apps_script',
        folderId: String(body.folderId || sec.drive?.folderId || GDRIVE_FOLDER_ID).trim(),
        createTaskSubfolder: Boolean(body.createTaskSubfolder),
      };
      if (body.appsScriptUrl && body.appsScriptUrl.trim()) {
        drivePatch.appsScriptUrl = body.appsScriptUrl.trim();
      }
      if (body.oauthJson && body.oauthJson.trim()) {
        const p = JSON.parse(body.oauthJson);
        drivePatch.oauth = {
          client_id: p.client_id,
          client_secret: p.client_secret,
          refresh_token: p.refresh_token || p.token?.refresh_token,
        };
      }
      if (body.serviceAccountJson && body.serviceAccountJson.trim()) {
        const p = JSON.parse(body.serviceAccountJson);
        drivePatch.serviceAccount = {
          client_email: p.client_email,
          private_key: p.private_key,
          token_uri: p.token_uri,
        };
      }

      // Test connection immediately
      try {
        let folderName = 'VPS-DIMSUM';
        if (drivePatch.mode === 'apps_script') {
          if (!drivePatch.appsScriptUrl) throw new Error('Masukkan Web App URL Google Apps Script terlebih dahulu.');
          const ping = await postAppsScript(drivePatch.appsScriptUrl, {
            action: 'ping',
            secret: sec.bridgeSecret,
            folderId: drivePatch.folderId,
          });
          if (!ping?.ok) throw new Error(ping?.error || 'Apps Script gagal mengakses folder');
          folderName = ping.folderName || folderName;
        } else if (drivePatch.mode === 'oauth' || drivePatch.mode === 'service_account') {
          const token = await getGoogleAccessToken(drivePatch);
          const r = await fetch(
            `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(drivePatch.folderId)}?supportsAllDrives=true&fields=id,name,capabilities(canAddChildren)`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          const d = await r.json();
          if (!r.ok) throw new Error(d?.error?.message || `HTTP ${r.status}`);
          if (d.capabilities && d.capabilities.canAddChildren === false) {
            throw new Error(`Akun hanya punya akses lihat ke "${d.name}". Beri izin Editor ke folder tersebut.`);
          }
          folderName = d.name || folderName;
        }
        drivePatch.lastTestedAt = new Date().toISOString();
        drivePatch.lastError = null;
        await ibxExec(PY_READ_SECRETS, { patch: { drive: drivePatch } });
        return send(res, 200, { ok: true, folderName });
      } catch (err) {
        drivePatch.lastError = err.message;
        await ibxExec(PY_READ_SECRETS, { patch: { drive: drivePatch } });
        return send(res, 400, { ok: false, error: err.message });
      }
    }

    // 15. Sync Pending Staged VM Media -> Google Drive VPS-DIMSUM
    if (pathname === '/api/drive/sync' && req.method === 'POST') {
      const [sec, synced] = await Promise.all([
        ibxExec(PY_READ_SECRETS, {}),
        ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID }),
      ]);
      const { drive, bridgeSecret } = resolveEffectiveDriveConfig(sec);
      if (!drive?.mode || drive.mode === 'none') {
        return send(res, 400, { error: 'Sambungkan Google Drive di menu Pengaturan terlebih dahulu.' });
      }

      const db = synced.db;
      const pending = (db.media || []).filter((m) => m.driveStatus !== 'synced' && m.localPath);
      let okCount = 0;
      const errors = [];

      for (const m of pending) {
        try {
          const buf = await ibxGetFile(m.localPath);
          if (!buf) throw new Error('File lokal tidak ditemukan di VM');

          if (drive.mode === 'apps_script' && drive.appsScriptUrl) {
            const out = await postAppsScript(drive.appsScriptUrl, {
              action: 'upload',
              secret: bridgeSecret,
              folderId: drive.folderId || GDRIVE_FOLDER_ID,
              fileName: m.fileName,
              mimeType: m.mimeType,
              base64Data: buf.toString('base64'),
            });
            if (!out?.ok) throw new Error(out?.error || 'Upload Apps Script gagal');
            m.driveFileId = out.id;
            m.driveViewUrl = out.webViewLink;
            m.driveDownloadUrl = out.downloadLink;
            m.driveStatus = 'synced';
            m.driveError = null;
            m.syncedAt = new Date().toISOString();
            okCount++;
          } else {
            const token = await getGoogleAccessToken(drive);
            const initRes = await fetch(
              'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,webViewLink',
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${token}`,
                  'Content-Type': 'application/json; charset=utf-8',
                  'X-Upload-Content-Type': m.mimeType || 'application/octet-stream',
                  'X-Upload-Content-Length': String(buf.length),
                },
                body: JSON.stringify({ name: m.fileName, parents: [drive.folderId || GDRIVE_FOLDER_ID] }),
              }
            );
            if (!initRes.ok) throw new Error(`Inisiasi gagal (${initRes.status})`);
            const putRes = await fetch(initRes.headers.get('location'), {
              method: 'PUT',
              headers: { 'Content-Length': String(buf.length), 'Content-Type': m.mimeType || 'application/octet-stream' },
              body: buf,
            });
            const up = await putRes.json();
            if (!putRes.ok || !up.id) throw new Error(up?.error?.message || 'Upload gagal');
            try {
              await fetch(`https://www.googleapis.com/drive/v3/files/${up.id}/permissions?supportsAllDrives=true`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: 'reader', type: 'anyone' }),
              });
            } catch {}
            m.driveFileId = up.id;
            m.driveViewUrl = up.webViewLink || `https://drive.google.com/file/d/${up.id}/view`;
            m.driveDownloadUrl = `https://drive.google.com/uc?export=download&id=${up.id}`;
            m.driveStatus = 'synced';
            m.driveError = null;
            m.syncedAt = new Date().toISOString();
            okCount++;
          }
        } catch (err) {
          m.driveStatus = 'error';
          m.driveError = err.message;
          errors.push(`${m.fileName}: ${err.message}`);
        }
      }

      // Rewrite active tasks with newly synced Google Drive links
      const writeFiles = [];
      for (const t of db.tasks || []) {
        if ((t.stage === 'inbox' || t.stage === 'in-progress') && (t.mediaIds || []).length > 0) {
          writeFiles.push({ relPath: stageRelPath(t.stage, t.fileName), content: renderTaskMarkdown(t, db.media || []) });
        }
      }
      writeFiles.push({ relPath: 'KANBAN.md', content: buildKanbanMarkdown(db, synced.agentFiles) });
      await ibxExec(PY_COMMIT_MUTATION, { db, writeFiles, deleteFiles: [] });

      return send(res, 200, { ok: true, totalPending: pending.length, synced: okCount, errors });
    }

    return send(res, 404, { error: 'Endpoint tidak ditemukan' });
  } catch (err) {
    console.error('[API Error]', err);
    return send(res, 500, { error: err.message || 'Kesalahan internal server' });
  }
}
