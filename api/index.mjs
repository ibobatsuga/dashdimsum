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
    id: 'admindj',
    code: 'MUSE-01',
    fileKey: 'ADMINDJ',
    legacyKeys: ['ADMINDJ', 'ADMIN_DJ'],
    prefix: 'admindj',
    nama: 'Admin DJ',
    jenis: 'Pekerja',
    divisi: 'Pekerja',
    peran: 'Pekerja · Campaign penawaran & outreach klien',
    agentFile: 'admin-dj.md',
    warna: '#4d7ce0',
    databaseFolders: [
      {
        label: 'SSC : AGENT SCRAPPING (Rental DJ)',
        id: '1blTbvdgvsUJ5R1hLkA_7225B5aOtrWIG',
        url: 'https://drive.google.com/drive/folders/1blTbvdgvsUJ5R1hLkA_7225B5aOtrWIG?usp=drive_link',
      },
      {
        label: 'DATABASE CLIENT (Rental DJ)',
        id: '1BGpwu1upkJP6SrFob2WDFJuB-J95r0-0',
        url: 'https://drive.google.com/drive/folders/1BGpwu1upkJP6SrFob2WDFJuB-J95r0-0?usp=drive_link',
      },
    ],
  },
  {
    id: 'jingle',
    code: 'MUSE-02',
    fileKey: 'JINGLE',
    prefix: 'jingle',
    nama: 'Bikin Jingle',
    jenis: 'Pekerja',
    divisi: 'Pekerja',
    peran: 'Pekerja · Campaign penawaran jingle & audio klien',
    agentFile: 'bikin-jingle.md',
    warna: '#9b87d6',
    databaseFolders: [
      {
        label: 'BJ : AGENT SCRAPPING (Bikin Jingle)',
        id: '1d_S5bWcH1BCyeM-TX7ooRmuR4JVkwrcw',
        url: 'https://drive.google.com/drive/folders/1d_S5bWcH1BCyeM-TX7ooRmuR4JVkwrcw?usp=drive_link',
      },
      {
        label: 'BJ : AGENT SCRAPPING 2 (Bikin Jingle)',
        id: '1sc-Ymio7KUZU80DrDuieIwUJt8fJ086u',
        url: 'https://drive.google.com/drive/folders/1sc-Ymio7KUZU80DrDuieIwUJt8fJ086u?usp=drive_link',
      },
    ],
  },
  {
    id: 'indovoiceover',
    code: 'MUSE-03',
    fileKey: 'INDOVOICEOVER',
    prefix: 'indovoiceover',
    nama: 'Indovoiceover',
    jenis: 'Pekerja',
    divisi: 'Pekerja',
    peran: 'Pekerja · Campaign voiceover & follow-up leads',
    agentFile: 'indovoiceover.md',
    warna: '#ff669e',
    databaseFolders: [
      {
        label: 'IVO ACADEMY : DATABASE',
        id: '1-woqJ00ROohwl_JPRZXiazbAxpD9EwBN',
        url: 'https://drive.google.com/drive/folders/1-woqJ00ROohwl_JPRZXiazbAxpD9EwBN?usp=drive_link',
      },
    ],
  },
  {
    id: 'printpose',
    code: 'MUSE-04',
    fileKey: 'PRINTPOSE',
    prefix: 'printpose',
    nama: 'Print & Pose',
    jenis: 'Pekerja',
    divisi: 'Pekerja',
    peran: 'Pekerja · Campaign materi visual & katalog klien',
    agentFile: 'print-and-pose.md',
    warna: '#f4a261',
    databaseFolders: [
      {
        kind: 'sheet',
        label: 'Google Sheet PNP (Tab: DATA SCRAPPING CAFE JOGJA, CAFE OUTREACH RESPONSES, PNP RECEIPT PRICELIST, event)',
        id: '1GGgI14Oua0Ctm2fNkWEp9tvtSv7vJOgD3XQeIXdseL4',
        url: 'https://docs.google.com/spreadsheets/d/1GGgI14Oua0Ctm2fNkWEp9tvtSv7vJOgD3XQeIXdseL4/edit?gid=717563753#gid=717563753',
      },
    ],
  },
  {
    id: 'instadeck',
    code: 'MUSE-05',
    fileKey: 'INSTADECK',
    prefix: 'instadeck',
    nama: 'Instadeck',
    jenis: 'Pekerja',
    divisi: 'Pekerja',
    peran: 'Pekerja · Campaign outreach & akuisisi klien Instadeck',
    agentFile: 'instadeck.md',
    warna: '#10b981',
    defaultStatus: 'paused',
    databaseFolders: [],
  },
  {
    id: 'fluxy',
    code: 'MUSE-06',
    fileKey: 'FLUXY',
    prefix: 'fluxy',
    nama: 'Fluxy',
    jenis: 'Pekerja',
    divisi: 'Pekerja',
    peran: 'Pekerja · Campaign outreach & akuisisi klien Fluxy',
    agentFile: 'fluxy.md',
    warna: '#06b6d4',
    defaultStatus: 'paused',
    databaseFolders: [],
  },
];

function sha256(s) {
  return crypto.createHash('sha256').update(String(s)).digest('hex');
}

function agentMeta(id) {
  return MUSE_AGENTS.find((a) => a.id === id) || MUSE_AGENTS[0];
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

function defaultCampaignFor(agent) {
  return {
    agentId: agent.id,
    code: agent.code,
    fileKey: agent.fileKey,
    status: agent.defaultStatus || 'running', // 'running' | 'paused' | 'stopped'
    channels: ['WhatsApp', 'Email', 'Instagram'],
    caption: '',
    mediaId: null,
    updatedAt: null,
    revision: 0,
  };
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

async function ibxGetMachineStatus() {
  if (!INSTABOX_API_KEY) return null;
  const res = await fetch(`${INSTABOX_API_URL}/v1/machines/${INSTABOX_MACHINE_ID}`, {
    headers: { 'X-API-Key': INSTABOX_API_KEY },
  });
  if (!res.ok) return null;
  return res.json();
}

async function ibxWakeMachine(mode = 'resume') {
  const action = mode === 'start' ? 'start' : 'resume';
  const bucket = Math.floor(Date.now() / 10000);
  const res = await fetch(`${INSTABOX_API_URL}/v1/machines/${INSTABOX_MACHINE_ID}/${action}`, {
    method: 'POST',
    headers: {
      'X-API-Key': INSTABOX_API_KEY,
      'Idempotency-Key': `dash-${action}-${INSTABOX_MACHINE_ID}-${bucket}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const msg = errData?.error?.message || errData?.message || `InstaBox ${action} HTTP ${res.status}`;
    if (errData?.error?.code === 'machine_cooldown') {
      throw new Error(`Server vps-dimsum sedang jeda istirahat singkat paket gratis InstaBox: ${msg}`);
    }
    throw new Error(msg);
  }
  const deadline = Date.now() + 18000;
  while (Date.now() < deadline) {
    const st = await ibxGetMachineStatus();
    if (st?.state === 'running' && st?.runtime?.ready !== false) {
      return st;
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return ibxGetMachineStatus();
}

async function ibxExecOnce(cmd) {
  const res = await fetch(`${INSTABOX_API_URL}/v1/machines/${INSTABOX_MACHINE_ID}/exec`, {
    method: 'POST',
    headers: {
      'X-API-Key': INSTABOX_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ cmd }),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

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
    let { res, data } = await ibxExecOnce(cmd);
    const errMsg = String(data?.error?.message || data?.message || '');
    if (!res.ok && /suspended|stopped|not running/i.test(errMsg)) {
      await ibxWakeMachine(/stopped/i.test(errMsg) ? 'start' : 'resume');
      ({ res, data } = await ibxExecOnce(cmd));
    }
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

async function ibxPutFile(remotePath, buffer) {
  const url = `${INSTABOX_API_URL}/v1/machines/${INSTABOX_MACHINE_ID}/files?path=${encodeURIComponent(remotePath)}`;
  let res = await fetch(url, {
    method: 'PUT',
    headers: {
      'X-API-Key': INSTABOX_API_KEY,
      'Content-Type': 'application/octet-stream',
    },
    body: buffer,
  });
  if (!res.ok) {
    const t = await res.text();
    if (/suspended|stopped|not running/i.test(t)) {
      await ibxWakeMachine(/stopped/i.test(t) ? 'start' : 'resume');
      res = await fetch(url, {
        method: 'PUT',
        headers: {
          'X-API-Key': INSTABOX_API_KEY,
          'Content-Type': 'application/octet-stream',
        },
        body: buffer,
      });
    } else {
      throw new Error(`Gagal menyimpan file ke VM (${res.status}): ${t.slice(0, 200)}`);
    }
  }
  if (!res.ok) {
    const t2 = await res.text();
    throw new Error(`Gagal menyimpan file ke VM (${res.status}): ${t2.slice(0, 200)}`);
  }
}

async function ibxGetFile(remotePath) {
  const url = `${INSTABOX_API_URL}/v1/machines/${INSTABOX_MACHINE_ID}/files/content?path=${encodeURIComponent(remotePath)}`;
  let res = await fetch(url, { headers: { 'X-API-Key': INSTABOX_API_KEY } });
  if (!res.ok && res.status === 409) {
    await ibxWakeMachine('resume').catch(() => {});
    res = await fetch(url, { headers: { 'X-API-Key': INSTABOX_API_KEY } });
  }
  if (!res.ok) return null;
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

// ---------------- Single-Exec Workspace State Reader ----------------

const PY_SYNC_STATE = `
import os, json, uuid, datetime

WS = "/data/workspace"
CC = os.path.join(WS, ".command-center")
DB_FILE = os.path.join(CC, "db.json")
SEC_FILE = os.path.join(CC, "secrets.json")

for d in [
    WS, CC, f"{WS}/campaigns", f"{WS}/media", f"{WS}/agents", f"{WS}/results", f"{WS}/reports",
    f"{WS}/chat", f"{WS}/questions", f"{WS}/questions/answered",
    f"{WS}/tasks/inbox", f"{WS}/tasks/in-progress", f"{WS}/tasks/done",
    f"{WS}/outbox/wa", f"{WS}/outbox/wa-sent", f"{WS}/outbox/wa-failed",
]:
    os.makedirs(d, exist_ok=True)
try:
    os.chmod(CC, 0o700)
except Exception:
    pass

try:
    with open(DB_FILE, "r", encoding="utf-8") as f:
        db = json.load(f)
except Exception:
    db = {"campaigns": {}, "media": [], "activity": []}

if "campaigns" not in db or not isinstance(db["campaigns"], dict):
    db["campaigns"] = {}
if "media" not in db or not isinstance(db["media"], list):
    db["media"] = []
if "activity" not in db or not isinstance(db["activity"], list):
    db["activity"] = []
if "gatewayEvents" not in db or not isinstance(db["gatewayEvents"], list):
    db["gatewayEvents"] = []

try:
    with open(SEC_FILE, "r", encoding="utf-8") as f:
        sec = json.load(f)
except Exception:
    sec = {"bridgeSecret": "ibx_drv_" + uuid.uuid4().hex[:20], "drive": {"mode": "none", "folderId": INPUT.get("defaultFolderId", "")}}
    with open(SEC_FILE, "w", encoding="utf-8") as f:
        json.dump(sec, f, indent=2)
    os.chmod(SEC_FILE, 0o600)

if not sec.get("ivoWebhookSecret"):
    sec["ivoWebhookSecret"] = "whsec_ivo_" + uuid.uuid4().hex
    tmp_sec = SEC_FILE + ".tmp"
    with open(tmp_sec, "w", encoding="utf-8") as f:
        json.dump(sec, f, indent=2)
    os.replace(tmp_sec, SEC_FILE)
    os.chmod(SEC_FILE, 0o600)

# Snapshot IVO Gateway (127.0.0.1:18610) in the same single VM call
import urllib.request
gw = {"reachable": False, "combos": [], "accounts": [], "keys": [], "tasks": [], "requests": [], "threads": []}
env_map = {}
env_file = "/data/ivo-gateway/.env"
if os.path.isfile(env_file):
    with open(env_file, "r", encoding="utf-8", errors="replace") as ef:
        for ln in ef:
            ln = ln.strip()
            if ln and not ln.startswith("#") and "=" in ln:
                k, _, v = ln.partition("=")
                env_map[k.strip()] = v.strip().strip('"').strip("'")

adm_key = env_map.get("MUSE2API_ADMIN_KEY") or env_map.get("MUSE2API_API_KEY") or ""
def gw_get(path):
    req = urllib.request.Request(
        "http://127.0.0.1:18610" + path,
        headers={"Authorization": f"Bearer {adm_key}"} if adm_key else {},
    )
    with urllib.request.urlopen(req, timeout=4.0) as resp:
        return json.loads(resp.read().decode("utf-8"))

try:
    gw["health"] = gw_get("/healthz")
    gw["status"] = gw_get("/admin/status")
    gw["stats"] = gw_get("/admin/stats?window=24h")
    gw["combos"] = gw_get("/admin/combos").get("data", [])
    gw["accounts"] = gw_get("/admin/accounts").get("data", [])
    gw["keys"] = gw_get("/admin/keys").get("data", [])
    gw["tasks"] = gw_get("/admin/tasks?limit=40").get("data", [])
    gw["requests"] = gw_get("/admin/requests?limit=60&hide_polls=true").get("data", [])
    gw["threads"] = gw_get("/admin/threads").get("data", [])
    gw["reachable"] = True
except Exception as gw_err:
    gw["error"] = str(gw_err)[:240]

agent_files = {}
ag_dir = os.path.join(WS, "agents")
for fn in os.listdir(ag_dir):
    fp = os.path.join(ag_dir, fn)
    if os.path.isfile(fp):
        st = os.stat(fp)
        with open(fp, "r", encoding="utf-8", errors="replace") as f:
            agent_files[fn] = {
                "updatedAt": datetime.datetime.fromtimestamp(st.st_mtime, datetime.timezone.utc).isoformat(),
                "summary": f.read(600).strip()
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

def count_files(sub, ext=".json"):
    d = os.path.join(WS, sub)
    if not os.path.isdir(d):
        return 0
    return sum(1 for fn in os.listdir(d) if not fn.startswith(".") and (not ext or fn.lower().endswith(ext)))

questions_open = [x for x in scan_outputs("questions") if x["name"].lower() != "readme.md"]
questions_answered = [x for x in scan_outputs("questions/answered")[:30] if x["name"].lower() != "readme.md"]
chat_replies = [x for x in scan_outputs("chat") if x["name"].lower() != "readme.md"]
inbox_tasks = scan_outputs("tasks/inbox")
inprog_tasks = scan_outputs("tasks/in-progress")
wa_outbox = {
    "queued": count_files("outbox/wa", ".json"),
    "sent": count_files("outbox/wa-sent", ".json"),
    "failed": count_files("outbox/wa-failed", ".json"),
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
    "questions": questions_open,
    "answeredQuestions": questions_answered,
    "chatReplies": chat_replies,
    "inboxTasks": inbox_tasks,
    "inProgressTasks": inprog_tasks,
    "waOutbox": wa_outbox,
    "kanbanMd": kanban_md,
    "disk": disk,
    "gateway": gw
}))
`;

const PY_COMMIT_MUTATION = `
import os, json

WS = "/data/workspace"
CC = os.path.join(WS, ".command-center")
DB_FILE = os.path.join(CC, "db.json")
os.makedirs(CC, exist_ok=True)
os.makedirs(os.path.join(WS, "campaigns"), exist_ok=True)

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
    if "ivoWebhookSecret" in p:
        sec["ivoWebhookSecret"] = p["ivoWebhookSecret"]
    if "drive" in p:
        d = sec.setdefault("drive", {})
        for k, v in p["drive"].items():
            d[k] = v
    tmp = SEC_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(sec, f, indent=2)
    os.replace(tmp, SEC_FILE)
    os.chmod(SEC_FILE, 0o600)
elif not sec.get("ivoWebhookSecret"):
    sec["ivoWebhookSecret"] = "whsec_ivo_" + uuid.uuid4().hex
    tmp = SEC_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(sec, f, indent=2)
    os.replace(tmp, SEC_FILE)
    os.chmod(SEC_FILE, 0o600)
print(json.dumps(sec))
`;

const PY_GATEWAY_ACTION = `
import os, json, urllib.request, urllib.error, urllib.parse

env_map = {}
env_file = "/data/ivo-gateway/.env"
if os.path.isfile(env_file):
    with open(env_file, "r", encoding="utf-8", errors="replace") as ef:
        for ln in ef:
            ln = ln.strip()
            if ln and not ln.startswith("#") and "=" in ln:
                k, _, v = ln.partition("=")
                env_map[k.strip()] = v.strip().strip('"').strip("'")

adm_key = env_map.get("MUSE2API_ADMIN_KEY") or env_map.get("MUSE2API_API_KEY") or ""
api_key = env_map.get("MUSE2API_API_KEY") or adm_key
vault_file = "/data/ivo-gateway/data/.initial_ivo_keys.json"
if os.path.isfile(vault_file):
    try:
        vmap = json.loads(open(vault_file, "r", encoding="utf-8").read())
        if vmap.get("dashdimsum-dashboard"):
            api_key = vmap["dashdimsum-dashboard"]
    except Exception:
        pass

method = INPUT.get("method", "GET")
path = INPUT.get("path", "/admin/status")
use_api_key = bool(INPUT.get("useApiKey", False))
token = api_key if use_api_key else adm_key
body = INPUT.get("body")

headers = {"Authorization": f"Bearer {token}"}
data_bytes = None
if body is not None:
    headers["Content-Type"] = "application/json; charset=utf-8"
    data_bytes = json.dumps(body, ensure_ascii=False).encode("utf-8")

req = urllib.request.Request("http://127.0.0.1:18610" + path, data=data_bytes, headers=headers, method=method)
try:
    with urllib.request.urlopen(req, timeout=float(INPUT.get("timeout", 45))) as resp:
        raw = resp.read().decode("utf-8")
        print(json.dumps({"ok": True, "status": resp.status, "data": json.loads(raw) if raw else {}}))
except urllib.error.HTTPError as he:
    raw = he.read().decode("utf-8", errors="replace")
    try:
        parsed = json.loads(raw)
    except Exception:
        parsed = {"error": {"message": raw[:400]}}
    print(json.dumps({"ok": False, "status": he.code, "data": parsed}))
except Exception as ex:
    print(json.dumps({"ok": False, "status": 502, "data": {"error": {"message": str(ex)}}}))
`;

// ---------------- Campaign Markdown & Kanban Generators ----------------

const STATUS_BANNER = {
  running: 'RUNNING (AKTIF — JALANKAN PENGIRIMAN CAMPAIGN SESUAI JADWAL)',
  paused: 'PAUSED / HOLD (DIJEDA SEMENTARA — TAHAN SELURUH PENGIRIMAN EMAIL / WA / IG SAMPAI KEMBALI RUNNING)',
  stopped: 'STOPPED (DIHENTIKAN — HENTIKAN SELURUH PENGIRIMAN CAMPAIGN INI)',
};

function renderCampaignMarkdown(agent, camp, mediaItem) {
  const st = camp.status || 'running';
  const channels = Array.isArray(camp.channels) && camp.channels.length ? camp.channels.join(', ') : 'WhatsApp, Email, Instagram';
  const dimText = mediaItem?.width && mediaItem?.height ? `${mediaItem.width} × ${mediaItem.height} · ` : '';

  const lines = [
    `# CAMPAIGN AKTIF — ${agent.nama} (#${agent.code})`,
    '',
    `- **Peran:** Pekerja`,
    `- **Kode Unit:** #${agent.code} (${agent.fileKey})`,
    `- **Status Eksekusi:** **${STATUS_BANNER[st] || STATUS_BANNER.running}**`,
    `- **Channel Aktif:** ${channels}`,
    `- **Revisi Ke:** ${camp.revision || 0}`,
    '',
  ];

  if (st !== 'running') {
    lines.push(
      `> **[INSTRUKSI WAJIB DARI CEO]** Campaign **${agent.nama}** saat ini berstatus **${st.toUpperCase()}**. Jangan mengirim Email, WhatsApp, atau DM Instagram keluar sampai file ini kembali berstatus **RUNNING**.`,
      ''
    );
  }

  lines.push(
    '## Caption / Copywriting Campaign Aktif',
    '',
    camp.caption && camp.caption.trim()
      ? camp.caption.trim()
      : '(Menggunakan caption bawaan yang sedang berjalan di Muse masing-masing — belum ada override caption baru dari CEO.)',
    '',
    '## Media / Gambar Campaign Aktif',
    ''
  );

  if (mediaItem) {
    lines.push(
      `- **Nama File:** ${mediaItem.fileName} (${dimText}${fmtSize(mediaItem.size)} · ${mediaItem.mimeType})`,
      `- **Folder Utama Google Drive VPS-DIMSUM:** ${GDRIVE_FOLDER_URL}`,
      ...(mediaItem.driveViewUrl ? [`- **Link Google Drive:** ${mediaItem.driveViewUrl}`] : []),
      ...(mediaItem.driveDownloadUrl ? [`- **Direct Download Google Drive:** ${mediaItem.driveDownloadUrl}`] : []),
      ...(mediaItem.localPath ? [`- **Path Lokal Siap Pakai di VM vps-dimsum:** \`${mediaItem.localPath}\``] : []),
      ''
    );
  } else {
    lines.push(
      '- Belum ada penggantian gambar baru dari Dashboard (gunakan materi visual yang sedang aktif di Muse masing-masing, atau cek folder Google Drive VPS-DIMSUM: ' +
        GDRIVE_FOLDER_URL +
        ').',
      ''
    );
  }

  const dbFolders = Array.isArray(agent.databaseFolders) ? agent.databaseFolders : [];
  lines.push('## Sumber Database Leads Google Drive Resmi (Dashboard CEO)', '');
  if (dbFolders.length) {
    dbFolders.forEach((f) => {
      const idLbl = f.kind === 'sheet' ? 'Sheet ID' : 'Folder ID';
      lines.push(`- **${f.label}:** ${f.url} (${idLbl}: \`${f.id}\`)`);
    });
    lines.push(
      '- **Aturan Database:** Gunakan Google Sheet / file `.xlsx` / `.csv` pada sumber resmi di atas sebagai database leads campaign ini. Wajib lakukan pengecekan anti-duplikat terhadap log pengiriman & tab respons sebelumnya agar tidak ada kontak yang dikirimi berulang, dan lewati baris contoh.',
      ''
    );
  } else {
    lines.push('- Belum ada sumber database Google Drive tambahan yang ditautkan dari Dashboard untuk unit ini.', '');
  }

  lines.push(
    '## Aturan Wajib bagi Muse (' + agent.nama + ')',
    '',
    `1. Setiap cek berkala tiap jam (menit \`:00\`) dan sebelum mengirim campaign keluar (Email / WhatsApp / Instagram DM), baca file \`/data/workspace/campaigns/${agent.fileKey}.md\` ini terlebih dahulu.`,
    '2. Jika status **PAUSED / HOLD** atau **STOPPED**, tahan seluruh pengiriman keluar.',
    '3. Jika ada **Caption** atau **Media/Gambar** di atas, gunakan versi terbaru tersebut untuk pengiriman ke calon klien/leads.',
    '4. **ATURAN WAJIB KIRIM GAMBAR WHATSAPP (`outbox/wa/` & PokoBot):** Jika ada **Media/Gambar Campaign Aktif**, pengiriman WhatsApp bergambar **WAJIB** menggunakan jalur antrean server **`/data/workspace/outbox/wa/<kode>-<YYYYMMDD-HHMM>-<nomor>.json`** (baca `/data/workspace/outbox/README.md`) **ATAU** tool **`pokobot_send_whatsapp_file`** dengan `fileUrl` berisi **Base64 data URI** (`data:image/jpeg;base64,...`) dari file di **Path Lokal VM** (jika ukuran > 4 MB, kompres dulu menjadi salinan JPEG lebar 1080 px tanpa mengubah file asli), isi `caption` (teks Caption Campaign Aktif **tanpa** menempelkan link Google Drive). **Bila tool PokoBot lambat/timeout/gagal, LANGSUNG tulis file JSON ke `/data/workspace/outbox/wa/`** agar dikirim otomatis oleh server. **DILARANG** mengirim WhatsApp teks saja yang hanya menempelkan link `drive.google.com`.',
    '5. **ATURAN WAJIB DATABASE LEADS HARIAN & AUTO-FAILOVER:** Pencarian leads baru wajib memiliki **No. WhatsApp, Email, Instagram, dan URL Sumber yang jelas**, dan **WAJIB disimpan & di-append setiap hari ke SATU Google Sheet Master cadangan di Google Drive** unit masing-masing (JANGAN buat file Google Sheet baru setiap hari). **PRIORITAS OUTREACH & OTOMATISASI:** Tetap dahulukan database/sheet leads resmi yang disambungkan CEO; **namun jika stok No. WA, Email, atau IG di sheet resmi utama sudah habis**, saat status campaign **RUNNING**, Muse **OTOMATIS langsung mengambil leads dari Google Sheet Master hasil riset harian tersebut dan langsung mengeksekusi pengirimannya TANPA perlu meminta persetujuan ulang** (tetap patuhi anti-duplikat, aturan `pokobot_send_whatsapp_file`, dan catat peralihannya di laporan).',
    `6. Tetap kirim laporan hasil outreach yang sudah dikerjakan (\`SELESAI_${agent.fileKey}_YYYY-MM-DD_<topik>.md\`) dan rencana berikutnya (\`RENCANA_${agent.fileKey}_YYYY-MM-DD_<topik>.md\`) ke \`/data/workspace/reports/\`.`,
    ''
  );

  return lines.join('\n');
}

function buildKanbanMarkdown(campaignsMap, mediaList, agentFiles = {}) {
  const rows = MUSE_AGENTS.map((a) => {
    const c = campaignsMap[a.id] || defaultCampaignFor(a);
    const m = c.mediaId ? mediaList.find((x) => x.id === c.mediaId) : null;
    const stTag = c.status === 'paused' ? 'PAUSED / HOLD' : c.status === 'stopped' ? 'STOPPED' : 'RUNNING';
    const mediaInfo = m ? `Media: ${m.fileName} (Drive VPS-DIMSUM)` : 'Media bawaan Muse';
    const capInfo = c.caption?.trim() ? `Caption diperbarui (${c.caption.trim().length} kar)` : 'Caption bawaan Muse';
    const dbCount =
      Array.isArray(a.databaseFolders) && a.databaseFolders.length
        ? ` · Database Drive: ${a.databaseFolders.length} ${a.databaseFolders[0].kind === 'sheet' ? 'Sheet' : 'folder'}`
        : '';
    const seen = agentFiles?.[a.agentFile] ? 'Aktif cek tiap jam' : 'Terhubung';
    return `- **${a.nama}** (\`#${a.code}\`) — Status Campaign: **${stTag}** · ${capInfo} · ${mediaInfo}${dbCount} · Agent: ${seen} → \`/data/workspace/campaigns/${a.fileKey}.md\``;
  });

  return [
    '# STATUS CAMPAIGN SALES & MARKETING - VM vps-dimsum',
    '',
    `Update terakhir: ${fmtWIB(new Date().toISOString())} (disinkronkan otomatis dari Dashboard CEO)`,
    `Folder Google Drive Media Campaign (VPS-DIMSUM): ${GDRIVE_FOLDER_URL}`,
    '',
    `## KONTROL CAMPAIGN ${MUSE_AGENTS.length} MUSE`,
    ...rows,
    '',
    '## PROTOKOL WAJIB TIAP JAM (MENIT :00 WIB)',
    '- Setiap Pekerja wajib mengecek file `/data/workspace/campaigns/<KODE>.md` miliknya (`ADMINDJ.md`, `JINGLE.md`, `INDOVOICEOVER.md`, `PRINTPOSE.md`, `INSTADECK.md`, `FLUXY.md`).',
    '- Bila status `PAUSED / HOLD` atau `STOPPED`, hentikan/tahan pengiriman keluar (Email/WA/IG) sampai CEO mengubah kembali ke `RUNNING`.',
    '- Bila CEO mengganti caption atau gambar campaign di Dashboard, langsung gunakan versi terbaru tersebut.',
    '- **WhatsApp Bergambar Wajib via `/data/workspace/outbox/wa/` atau `pokobot_send_whatsapp_file`:** Bila campaign memiliki Media/Gambar Aktif, kirim foto + caption lewat antrean `/data/workspace/outbox/wa/` (baca `outbox/README.md`) atau `pokobot_send_whatsapp_file` (Base64 data URI dari file lokal VM, JPEG ≤ 4 MB) — **DILARANG** hanya mengirim teks `pokobot_send_whatsapp_message` dengan link Google Drive.',
    '- Laporan outreach yang sudah dikerjakan (`SELESAI_...`) & rencana ke depan (`RENCANA_...`) tetap dikirim ke `/data/workspace/reports/`.',
    '',
  ].join('\n');
}

function buildAppsScriptTemplate(folderId, bridgeSecret) {
  return `// Google Apps Script Bridge — VPS-DIMSUM Dashboard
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
      thumbnailLink: "https://drive.google.com/thumbnail?id=" + id + "&sz=w1000",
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

function ensureAllCampaigns(db) {
  db.campaigns = db.campaigns || {};
  for (const a of MUSE_AGENTS) {
    if (!db.campaigns[a.id]) {
      db.campaigns[a.id] = defaultCampaignFor(a);
    } else {
      db.campaigns[a.id] = { ...defaultCampaignFor(a), ...db.campaigns[a.id], agentId: a.id, code: a.code, fileKey: a.fileKey };
    }
  }
  return db.campaigns;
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

    // 2. Login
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

    // 3b. IVO Gateway Signed Webhook Receiver (REQ-WHK-06 — public endpoint verified via X-Muse-Signature HMAC-SHA256)
    if (pathname === '/api/hooks/ivo-gateway' && req.method === 'POST') {
      const rawBuf = await readRawBuffer(req, 1024 * 1024);
      const sigHeader = String(req.headers['x-muse-signature'] || '').trim();
      const sec = await ibxExec(PY_READ_SECRETS, {});
      const expectedSecret = process.env.IVO_WEBHOOK_SECRET || sec.ivoWebhookSecret || '';

      if (!expectedSecret || !sigHeader.startsWith('sha256=')) {
        metric('ivo_gateway.webhook_received', 1, { event: 'unknown', outcome: 'missing_signature' });
        return send(res, 401, { ok: false, error: 'Missing X-Muse-Signature header' });
      }
      const expectedHex = crypto.createHmac('sha256', expectedSecret).update(rawBuf).digest('hex');
      const providedHex = sigHeader.slice(7);
      let validSig = false;
      try {
        validSig =
          providedHex.length === expectedHex.length &&
          crypto.timingSafeEqual(Buffer.from(providedHex, 'utf8'), Buffer.from(expectedHex, 'utf8'));
      } catch {
        validSig = false;
      }
      if (!validSig) {
        metric('ivo_gateway.webhook_received', 1, { event: 'unknown', outcome: 'invalid_signature' });
        return send(res, 401, { ok: false, error: 'Invalid X-Muse-Signature' });
      }

      const payload = JSON.parse(rawBuf.toString('utf8') || '{}');
      const eventName = String(payload.event || 'task.updated');
      const taskObj = payload.task || {};
      const nowIso = new Date().toISOString();

      const synced = await ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID });
      const db = synced.db;
      ensureAllCampaigns(db);

      const evRecord = {
        id: crypto.randomUUID(),
        event: eventName,
        taskId: taskObj.id || null,
        model: taskObj.model || null,
        kind: taskObj.kind || null,
        status: taskObj.status || null,
        text: taskObj.text ? String(taskObj.text).slice(0, 1500) : null,
        url: taskObj.url || null,
        threadUrl: taskObj.thread_url || null,
        receivedAt: nowIso,
      };
      db.gatewayEvents = [evRecord, ...(db.gatewayEvents || []).filter((e) => e.taskId !== evRecord.taskId || e.event !== evRecord.event)].slice(0, 60);
      db.activity = [
        {
          id: crypto.randomUUID(),
          at: nowIso,
          actor: 'Gateway',
          text: `Webhook ${eventName}: ${evRecord.model || evRecord.kind || 'task'} (${evRecord.taskId || '-'}) → ${String(evRecord.status || '').toUpperCase()}`,
        },
        ...(db.activity || []),
      ].slice(0, 80);

      const writeFiles = [];
      if (taskObj.status === 'succeeded' && (taskObj.text || taskObj.url)) {
        const safeModel = String(taskObj.model || 'muse').replace(/[^a-zA-Z0-9_-]/g, '_');
        const safeId = String(taskObj.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_');
        writeFiles.push({
          relPath: `results/GATEWAY_${safeModel}_${safeId}.md`,
          content: [
            `# Hasil Tugas Gateway — ${taskObj.model || taskObj.kind}`,
            '',
            `- **Task ID:** \`${taskObj.id}\``,
            `- **Event Webhook:** \`${eventName}\` (${fmtWIB(nowIso)})`,
            ...(taskObj.thread_url ? [`- **Thread Muse:** ${taskObj.thread_url}`] : []),
            ...(taskObj.url ? [`- **Media URL:** ${taskObj.url}`] : []),
            '',
            '## Output',
            '',
            taskObj.text || `(Media: ${taskObj.url})`,
            '',
          ].join('\n'),
        });
      }

      await ibxExec(PY_COMMIT_MUTATION, { db, writeFiles, deleteFiles: [] });
      metric('ivo_gateway.webhook_received', 1, { event: eventName, outcome: 'success' });
      return send(res, 200, { ok: true, received: evRecord.id });
    }

    if (!isAuthenticated(req)) {
      return send(res, 401, { error: 'Sesi berakhir. Silakan login kembali.' });
    }

    // 4. Full Dashboard State
    if (pathname === '/api/state' && req.method === 'GET') {
      let [vmStatus, synced] = await Promise.all([
        ibxGetMachineStatus(),
        ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID }),
      ]);
      if (vmStatus && vmStatus.state !== 'running') {
        vmStatus = (await ibxGetMachineStatus()) || vmStatus;
      }

      const {
        db,
        secretsMeta,
        agentFiles,
        results,
        reports,
        questions,
        answeredQuestions,
        chatReplies,
        inboxTasks,
        inProgressTasks,
        waOutbox,
        kanbanMd,
        disk,
        gateway,
      } = synced;
      const campaignsMap = ensureAllCampaigns(db);
      const mediaWithPreview = (db.media || []).map((m) => ({
        ...m,
        previewUrl:
          m.driveFileId && (m.mimeType || '').startsWith('image/')
            ? `https://drive.google.com/thumbnail?id=${m.driveFileId}&sz=w1000`
            : `/api/media/raw?id=${encodeURIComponent(m.id)}`,
      }));

      const agents = MUSE_AGENTS.map((a) => {
        const af = agentFiles?.[a.agentFile];
        const myReports = (reports || []).filter((r) => r.name.toUpperCase().includes(a.fileKey));
        const camp = campaignsMap[a.id];
        const mediaObj = camp.mediaId ? mediaWithPreview.find((m) => m.id === camp.mediaId) || null : null;
        return {
          ...a,
          checkedIn: Boolean(af),
          lastSeenAt: af?.updatedAt || null,
          summary: af?.summary || '',
          reportCount: myReports.length,
          campaign: {
            ...camp,
            media: mediaObj,
          },
        };
      });

      const dMeta = secretsMeta?.drive || {};
      const envHasDrive = Boolean(process.env.GDRIVE_APPS_SCRIPT_URL || process.env.GDRIVE_SERVICE_ACCOUNT_JSON || process.env.GDRIVE_OAUTH_JSON);
      const effectiveMode = dMeta.mode && dMeta.mode !== 'none' ? dMeta.mode : envHasDrive ? 'env' : 'none';
      const folderId = dMeta.folderId || GDRIVE_FOLDER_ID;
      const pendingSyncCount = (db.media || []).filter((m) => m.driveStatus !== 'synced').length;

      return send(res, 200, {
        agents,
        campaigns: campaignsMap,
        media: mediaWithPreview,
        results: results || [],
        reports: reports || [],
        control: {
          questions: questions || [],
          answeredQuestions: answeredQuestions || [],
          chatReplies: chatReplies || [],
          inboxTasks: inboxTasks || [],
          inProgressTasks: inProgressTasks || [],
          waOutbox: waOutbox || { queued: 0, sent: 0, failed: 0 },
        },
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
        gateway: {
          ...(gateway || { reachable: false }),
          webhookEndpoint: `https://${req.headers.host || 'dashdimsum.vercel.app'}/api/hooks/ivo-gateway`,
          events: (db.gatewayEvents || []).slice(0, 40),
        },
      });
    }

    // 5. Stream raw media file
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

    // 6. Update Campaign (1 Muse OR 'all' 6 Muse: status Start/Pause/Stop, caption, single active image/video, channels)
    const campMatch = pathname.match(/^\/api\/campaigns\/([^/]+)$/);
    if (campMatch && req.method === 'PATCH') {
      const targetId = campMatch[1];
      const body = await readJson(req);
      const synced = await ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID });
      const db = synced.db;
      const campaignsMap = ensureAllCampaigns(db);

      const targetAgents = targetId === 'all' ? MUSE_AGENTS : [agentMeta(targetId)];
      const now = new Date().toISOString();
      const writeFiles = [];

      for (const ag of targetAgents) {
        const c = campaignsMap[ag.id];
        if (body.status && ['running', 'paused', 'stopped'].includes(body.status)) {
          c.status = body.status;
        }
        if (body.caption !== undefined) {
          c.caption = String(body.caption).slice(0, 2200);
        }
        if (body.mediaId !== undefined) {
          c.mediaId = body.mediaId || null;
        }
        if (Array.isArray(body.channels)) {
          c.channels = body.channels;
        }
        c.updatedAt = now;
        c.revision = (c.revision || 0) + 1;

        const mediaItem = c.mediaId ? (db.media || []).find((x) => x.id === c.mediaId) : null;
        const campMd = renderCampaignMarkdown(ag, c, mediaItem);
        writeFiles.push(
          {
            relPath: `campaigns/${ag.fileKey}.md`,
            content: campMd,
          },
          {
            relPath: `tasks/inbox/${ag.prefix}-CAMPAIGN_AKTIF.md`,
            content: campMd,
          }
        );
      }

      writeFiles.push({
        relPath: 'KANBAN.md',
        content: buildKanbanMarkdown(campaignsMap, db.media || [], synced.agentFiles),
      });

      const actionDesc = body.status
        ? `Mengubah status campaign ${targetId === 'all' ? `Semua ${MUSE_AGENTS.length} Muse` : agentMeta(targetId).nama} → ${body.status.toUpperCase()}`
        : `Menyimpan perubahan materi campaign ${targetId === 'all' ? `Semua ${MUSE_AGENTS.length} Muse` : agentMeta(targetId).nama}`;

      db.activity = [
        {
          id: crypto.randomUUID(),
          at: now,
          actor: 'CEO',
          text: actionDesc,
        },
        ...(db.activity || []),
      ].slice(0, 80);

      await ibxExec(PY_COMMIT_MUTATION, { db, writeFiles, deleteFiles: [] });
      metric('command_center.task_mutated', 1, { action: body.status || 'save_campaign', outcome: 'success' });

      return send(res, 200, { ok: true, campaigns: campaignsMap });
    }

    // 7. Initialize Direct Browser-to-Google-Drive Upload
    if (pathname === '/api/media/init' && req.method === 'POST') {
      const body = await readJson(req);
      const sec = await ibxExec(PY_READ_SECRETS, {});
      const { drive, bridgeSecret } = resolveEffectiveDriveConfig(sec);
      const folderId = drive?.folderId || GDRIVE_FOLDER_ID;
      const mediaId = crypto.randomUUID();
      const safeName = String(body.fileName || 'campaign-media')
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

      return send(res, 200, {
        strategy: 'vm_stage',
        mediaId,
        storedName,
        localPath,
        folderId,
      });
    }

    // 8. Multi-chunk binary stage onto vps-dimsum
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

    // 9. Finalize Media Registration
    if (pathname === '/api/media/finalize' && req.method === 'POST') {
      const body = await readJson(req);
      const [sec, synced] = await Promise.all([
        ibxExec(PY_READ_SECRETS, {}),
        ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID }),
      ]);
      const { drive } = resolveEffectiveDriveConfig(sec);
      const db = synced.db;
      ensureAllCampaigns(db);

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
        width: body.width ? Number(body.width) : null,
        height: body.height ? Number(body.height) : null,
        agentId: body.agentId || 'all',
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
          actor: 'CEO',
          text: `Mengunggah media campaign "${item.fileName}" (${driveStatus === 'synced' ? 'tersimpan di Google Drive VPS-DIMSUM' : 'tersimpan di VM'})`,
        },
        ...(db.activity || []),
      ].slice(0, 80);

      await ibxExec(PY_COMMIT_MUTATION, { db, writeFiles: [], deleteFiles: [] });
      metric('command_center.media_synced', 1, { mode: drive?.mode || 'vm_stage', outcome: driveStatus === 'synced' ? 'success' : 'staged' });

      return send(res, 201, {
        ok: true,
        media: {
          ...item,
          previewUrl:
            item.driveFileId && (item.mimeType || '').startsWith('image/')
              ? `https://drive.google.com/thumbnail?id=${item.driveFileId}&sz=w1000`
              : `/api/media/raw?id=${encodeURIComponent(item.id)}`,
        },
      });
    }

    // 10. Save & Test Google Drive Config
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

    // 11. Sync Pending Staged VM Media -> Google Drive VPS-DIMSUM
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
      const campaignsMap = ensureAllCampaigns(db);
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

      const writeFiles = MUSE_AGENTS.map((ag) => {
        const c = campaignsMap[ag.id];
        const m = c.mediaId ? (db.media || []).find((x) => x.id === c.mediaId) : null;
        return { relPath: `campaigns/${ag.fileKey}.md`, content: renderCampaignMarkdown(ag, c, m) };
      });
      writeFiles.push({ relPath: 'KANBAN.md', content: buildKanbanMarkdown(campaignsMap, db.media || [], synced.agentFiles) });
      await ibxExec(PY_COMMIT_MUTATION, { db, writeFiles, deleteFiles: [] });

      return send(res, 200, { ok: true, totalPending: pending.length, synced: okCount, errors });
    }

    // 11b. Direct Control & Approval Channel (Works 100% Without Old Laptop Browser)
    if (pathname === '/api/control/answer' && req.method === 'POST') {
      const body = await readJson(req);
      const questionFile = String(body.questionFile || '').replace(/[/\\]/g, '').trim();
      const answerText = String(body.answerText || '').trim();
      const decision = String(body.decision || 'approved').trim();
      if (!questionFile || !answerText) {
        return send(res, 400, { error: 'Pilih pertanyaan dan isi keputusan/jawaban terlebih dahulu.' });
      }

      const lowerQ = questionFile.toLowerCase();
      let ag = MUSE_AGENTS.find((a) => lowerQ.startsWith(a.prefix + '-') || lowerQ.includes(a.id) || lowerQ.includes(a.fileKey.toLowerCase()));
      if (body.agentId) {
        ag = MUSE_AGENTS.find((a) => a.id === body.agentId) || ag;
      }
      if (!ag) ag = MUSE_AGENTS[0];

      // Extract topic slug from <prefix>-<YYYYMMDD>-<topic>.md
      const stripped = questionFile
        .replace(/\.md$/i, '')
        .replace(new RegExp(`^${ag.prefix}-`, 'i'), '')
        .replace(/^\d{8}-/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) || 'keputusan-owner';

      const nowIso = new Date().toISOString();
      const nowWib = fmtWIB(nowIso);
      const answerTaskName = `${ag.prefix}-JAWABAN_${stripped}.md`;
      const decisionLabel =
        decision === 'approved'
          ? 'DISETUJUI OLEH OWNER (DASHBOARD CEO)'
          : decision === 'revised'
            ? 'DISETUJUI DENGAN REVISI / CATATAN OWNER'
            : 'INSTRUKSI / KEPUTUSAN OWNER';

      const synced = await ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID });
      const db = synced.db;
      ensureAllCampaigns(db);
      const origQ = (synced.questions || []).find((q) => q.name === questionFile);

      const taskMd = [
        `# JAWABAN & PERSETUJUAN OWNER (DASHBOARD CEO) — ${ag.nama} (#${ag.code})`,
        '',
        `- **Dari:** Owner lewat Dashboard Resmi (\`https://dashdimsum.vercel.app\`)`,
        `- **Untuk:** ${ag.nama} (#${ag.code})`,
        `- **Waktu Keputusan:** ${nowWib}`,
        `- **Menjawab File Pertanyaan:** \`/data/workspace/questions/${questionFile}\` (diarsipkan ke \`questions/answered/${questionFile}\`)`,
        `- **Status Keputusan:** **${decisionLabel}**`,
        '',
        '## Keputusan & Instruksi Resmi Owner',
        '',
        answerText,
        '',
        '---',
        `Catatan Eksekusi: Ini adalah keputusan resmi Owner dari Dashboard CEO. Silakan langsung jalankan sesuai keputusan di atas (tetap patuhi status gate \`/data/workspace/campaigns/${ag.fileKey}.md\`), catat hasilnya ke laporan atau \`/data/workspace/chat/${ag.prefix}-JAWABAN_${stripped}.reply.md\`, lalu pindahkan file jawaban ini ke \`tasks/done/\`.`,
        ...(origQ?.preview ? ['', '## Salinan Pertanyaan yang Dijawab', '', origQ.preview.slice(0, 4000)] : []),
        '',
      ].join('\n');

      db.activity = [
        {
          id: crypto.randomUUID(),
          at: nowIso,
          actor: 'CEO',
          text: `Menyetujui / menjawab pertanyaan ${ag.nama}: ${questionFile} → tasks/inbox/${answerTaskName}`,
        },
        ...(db.activity || []),
      ].slice(0, 80);

      await ibxExec(
        `
import os, json
WS = "/data/workspace"
CC = os.path.join(WS, ".command-center")
DB_FILE = os.path.join(CC, "db.json")
os.makedirs(os.path.join(WS, "tasks/inbox"), exist_ok=True)
os.makedirs(os.path.join(WS, "questions/answered"), exist_ok=True)

tmp_db = DB_FILE + ".tmp"
with open(tmp_db, "w", encoding="utf-8") as f:
    json.dump(INPUT["db"], f, indent=2)
os.replace(tmp_db, DB_FILE)

dst_task = os.path.join(WS, "tasks/inbox", INPUT["taskName"])
tmp_task = dst_task + ".tmp"
with open(tmp_task, "w", encoding="utf-8") as f:
    f.write(INPUT["taskMd"])
os.replace(tmp_task, dst_task)

src_q = os.path.join(WS, "questions", INPUT["qFile"])
if INPUT.get("archive", True) and os.path.isfile(src_q):
    dst_q = os.path.join(WS, "questions/answered", INPUT["qFile"])
    os.replace(src_q, dst_q)

print(json.dumps({"ok": True, "taskFile": f"tasks/inbox/{INPUT['taskName']}"}))
`,
        {
          db,
          taskName: answerTaskName,
          taskMd,
          qFile: questionFile,
          archive: body.archiveQuestion !== false,
        }
      );

      return send(res, 200, { ok: true, taskName: answerTaskName, agent: ag.nama });
    }

    if (pathname === '/api/control/send' && req.method === 'POST') {
      const body = await readJson(req);
      const targetId = String(body.targetId || 'admindj').trim();
      const mode = body.mode === 'task' ? 'task' : 'chat';
      const message = String(body.message || '').trim();
      if (!message) {
        return send(res, 400, { error: 'Isi pesan atau instruksi tidak boleh kosong.' });
      }

      const targets = targetId === 'all' ? MUSE_AGENTS : [agentMeta(targetId)];
      const now = new Date();
      const nowIso = now.toISOString();
      const nowWib = fmtWIB(nowIso);
      const jktParts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
        .formatToParts(now)
        .reduce((acc, p) => ({ ...acc, [p.type]: p.value }), {});
      const stamp = `${jktParts.year}${jktParts.month}${jktParts.day}-${jktParts.hour}${jktParts.minute}${jktParts.second}`;
      const dateStr = `${jktParts.year}-${jktParts.month}-${jktParts.day}`;

      const synced = await ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID });
      const db = synced.db;
      ensureAllCampaigns(db);

      const writeFiles = [];
      const createdFiles = [];

      for (const ag of targets) {
        if (mode === 'chat') {
          const base = `${ag.prefix}-CHAT_${stamp}`;
          const relPath = `tasks/inbox/${base}.md`;
          createdFiles.push(relPath);
          writeFiles.push({
            relPath,
            content: [
              `# PESAN LANGSUNG OWNER (DASHBOARD CEO) — ${ag.nama} (#${ag.code})`,
              '',
              `- **Dari:** Owner lewat Dashboard Resmi (\`https://dashdimsum.vercel.app\`)`,
              `- **Untuk:** ${ag.nama} (#${ag.code})`,
              `- **Waktu:** ${nowWib}`,
              `- **Balas ke:** \`/data/workspace/chat/${base}.reply.md\``,
              '',
              '## Pesan / Pertanyaan / Instruksi Owner',
              '',
              message,
              '',
              '---',
              `Aturan Balasan: Ini adalah pesan resmi Owner dari Dashboard CEO. Balas singkat & jelas ke \`/data/workspace/chat/${base}.reply.md\`, lalu pindahkan file pesan ini ke \`tasks/done/\`. Bila pesan ini meminta pekerjaan, tulis balasan konfirmasi singkat lalu jalankan (tetap patuhi status gate \`/data/workspace/campaigns/${ag.fileKey}.md\`).`,
              '',
            ].join('\n'),
          });
        } else {
          const base = `${ag.prefix}-PERINTAH_DASHBOARD_${stamp}`;
          const relPath = `tasks/inbox/${base}.md`;
          createdFiles.push(relPath);
          writeFiles.push({
            relPath,
            content: [
              `# PERINTAH RESMI DASHBOARD CEO — ${ag.nama} (#${ag.code})`,
              '',
              `- **Dari:** Owner / CEO lewat Dashboard Resmi (\`https://dashdimsum.vercel.app\`)`,
              `- **Untuk:** ${ag.nama} (#${ag.code})`,
              `- **Waktu:** ${nowWib}`,
              `- **Otorisasi:** Tugas resmi Dashboard CEO (selalu disetujui tanpa perlu meminta persetujuan ulang di browser \`muse.ai\`; tetap patuhi status gate \`/data/workspace/campaigns/${ag.fileKey}.md\`).`,
              '',
              '## Instruksi Tugas',
              '',
              message,
              '',
              '---',
              `Setelah dikerjakan, tulis ringkasan singkat ke \`/data/workspace/chat/${base}.reply.md\` dan laporan \`SELESAI_${ag.fileKey}_${dateStr}_dashboard.md\` di \`/data/workspace/reports/\`, lalu pindahkan file tugas ini ke \`tasks/done/\`.`,
              '',
            ].join('\n'),
          });
        }
      }

      const targetLabel = targetId === 'all' ? `Semua ${MUSE_AGENTS.length} Muse` : targets[0].nama;
      db.activity = [
        {
          id: crypto.randomUUID(),
          at: nowIso,
          actor: 'CEO',
          text: `Mengirim ${mode === 'chat' ? 'Chat File Langsung' : 'Instruksi Tugas Dashboard'} ke ${targetLabel} (${createdFiles.length} file inbox)`,
        },
        ...(db.activity || []),
      ].slice(0, 80);

      await ibxExec(PY_COMMIT_MUTATION, { db, writeFiles, deleteFiles: [] });

      // Optional non-blocking Gateway nudge if account is active on vps-dimsum
      let gatewayNudged = [];
      if (body.tryGateway !== false) {
        const modelMap = {
          admindj: 'admin-dj',
          jingle: 'bikin-jingle',
          indovoiceover: 'indovoiceover',
          printpose: 'print-pose',
          instadeck: 'instadeck',
          fluxy: 'fluxy',
        };
        const accMap = {
          admindj: 'acc_admin_dj',
          jingle: 'acc_bikin_jingle',
          indovoiceover: 'acc_indovoiceover',
          printpose: 'acc_print_pose',
          instadeck: 'acc_instadeck',
          fluxy: 'acc_fluxy',
        };
        const activeAccs = new Set(
          (synced.gateway?.accounts || [])
            .filter((a) => a.enabled && a.status === 'active' && a.has_cookies)
            .map((a) => a.id)
        );
        for (const ag of targets) {
          if (!activeAccs.has(accMap[ag.id])) continue;
          try {
            const nudgeRes = await ibxExec(PY_GATEWAY_ACTION, {
              method: 'POST',
              path: '/v1/tasks',
              useApiKey: true,
              timeout: 8,
              body: {
                model: modelMap[ag.id],
                user: 'ceo-dashboard',
                new_chat: false,
                prompt: `Perintah baru dari Owner lewat Dashboard CEO baru saja masuk di /data/workspace/${createdFiles.find((f) => f.includes(ag.prefix + '-'))}. Silakan cek tasks/inbox sekarang, kerjakan, dan tulis balasannya ke /data/workspace/chat/.`,
              },
            });
            if (nudgeRes?.ok) gatewayNudged.push(ag.nama);
          } catch {}
        }
      }

      return send(res, 200, {
        ok: true,
        files: createdFiles,
        gatewayNudged,
        targetLabel,
      });
    }

    if (pathname === '/api/control/browser-approvals' && (req.method === 'GET' || req.method === 'POST')) {
      const body = req.method === 'POST' ? await readJson(req) : {};
      const out = await ibxExec(
        `
import subprocess, json, sys

script = r'''
import json, urllib.request, asyncio, websockets

INP = json.loads(sys.argv[1])

SCAN_JS = """(() => {
  const cards = [];
  const all = [...document.querySelectorAll('[data-testid="hatch-inline-approval-card"]')];
  all.forEach((card, idx) => {
    if (card.closest('section,aside')) return;
    const txt = (card.innerText || '').trim();
    if (/scheduled task|tasks? need review/i.test(txt)) return;
    const btns = [...card.querySelectorAll('button,[role=button]')]
      .filter(b => !b.disabled && (b.innerText || '').trim())
      .map(b => (b.innerText || '').trim());
    if (btns.length) {
      cards.push({ cardIndex: idx, text: txt.slice(0, 900), buttons: btns });
    }
  });
  return { url: location.href, title: document.title, cards };
})()"""

CLICK_JS = """((idx, decision) => {
  const all = [...document.querySelectorAll('[data-testid="hatch-inline-approval-card"]')];
  const card = all[idx];
  if (!card) return { ok: false, error: 'Kartu persetujuan sudah tidak ada di halaman.' };
  const btns = [...card.querySelectorAll('button,[role=button]')].filter(b => !b.disabled);
  const denyRe = /^(deny|decline|reject|don.t allow|cancel|tolak|batal)$/i;
  const approveRe = /^(approve|allow|send|confirm|accept|yes|continue|run|setuju|kirim)$/i;
  let target = null;
  if (decision === 'deny') {
    target = btns.find(b => denyRe.test((b.innerText || '').trim()));
  } else {
    target = btns.find(b => approveRe.test((b.innerText || '').trim())) || btns.find(b => !denyRe.test((b.innerText || '').trim()));
  }
  if (!target) return { ok: false, error: 'Tombol tidak ditemukan pada kartu tersebut.' };
  const label = (target.innerText || '').trim();
  target.click();
  return { ok: true, clicked: label };
})"""

async def eval_js(ws, expr, rid=1):
    await ws.send(json.dumps({"id": rid, "method": "Runtime.evaluate", "params": {"expression": expr, "returnByValue": True}}))
    while True:
        msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        if msg.get("id") == rid:
            return msg.get("result", {}).get("result", {}).get("value")

async def main():
    try:
        tabs = json.loads(urllib.request.urlopen("http://127.0.0.1:19210/json", timeout=3).read().decode())
    except Exception as e:
        print(json.dumps({"ok": False, "cards": [], "error": f"Browser server belum aktif: {e}"}))
        return

    if INP.get("action") == "click":
        tid = INP.get("tabId")
        tab = next((t for t in tabs if t.get("id") == tid), None)
        if not tab:
            print(json.dumps({"ok": False, "error": "Tab browser tidak ditemukan."}))
            return
        async with websockets.connect(tab["webSocketDebuggerUrl"], close_timeout=1) as ws:
            res = await eval_js(ws, f"({CLICK_JS})({int(INP.get('cardIndex', 0))}, {json.dumps(INP.get('decision', 'approve'))})", 1)
            print(json.dumps(res or {"ok": False, "error": "Tidak ada respons dari tab."}))
        return

    found = []
    for t in tabs:
        if t.get("type") != "page" or "muse.ai" not in (t.get("url") or ""):
            continue
        try:
            async with websockets.connect(t["webSocketDebuggerUrl"], close_timeout=1) as ws:
                info = await eval_js(ws, SCAN_JS, 1)
                if isinstance(info, dict) and info.get("cards"):
                    for c in info["cards"]:
                        found.append({
                            "tabId": t["id"],
                            "url": info.get("url"),
                            "title": info.get("title"),
                            **c,
                        })
        except Exception:
            pass
    print(json.dumps({"ok": True, "cards": found}))

import sys
asyncio.run(main())
'''
p = subprocess.run(["/data/ivo-gateway/venv/bin/python", "-c", script, json.dumps(INPUT)], capture_output=True, text=True, timeout=18)
if p.returncode != 0:
    print(json.dumps({"ok": False, "cards": [], "error": (p.stderr or p.stdout)[:300]}))
else:
    print(p.stdout.strip() or '{"ok": true, "cards": []}')
`,
        req.method === 'POST'
          ? {
              action: 'click',
              tabId: String(body.tabId || ''),
              cardIndex: Number(body.cardIndex || 0),
              decision: body.decision === 'deny' ? 'deny' : 'approve',
            }
          : { action: 'scan' }
      );
      return send(res, 200, out);
    }

    // 12. IVO Gateway Admin & Task Actions Proxy (Combos, Accounts+LaneTuner, Leader Keys, Tasks+Webhook, Audit, Brand Chat)
    if (pathname === '/api/gateway/action' && req.method === 'POST') {
      const startedGw = performance.now();
      const body = await readJson(req);
      const act = String(body.action || '').trim();
      let gwReq = null;

      if (act === 'combo_save') {
        const id = body.id ? String(body.id) : '';
        gwReq = {
          method: id ? 'PATCH' : 'POST',
          path: id ? `/admin/combos/${encodeURIComponent(id)}` : '/admin/combos',
          body: {
            name: body.name,
            account_ids: body.account_ids,
            strategy: body.strategy || 'affinity',
            kind: body.kind || 'chat',
            allow_fusion: Boolean(body.allow_fusion),
          },
        };
      } else if (act === 'combo_delete') {
        gwReq = { method: 'DELETE', path: `/admin/combos/${encodeURIComponent(String(body.id || ''))}` };
      } else if (act === 'account_save') {
        const id = body.id ? String(body.id) : '';
        let parsedCookies = body.cookies;
        if (typeof parsedCookies === 'string') {
          const s = parsedCookies.trim();
          if (s.startsWith('[') || s.startsWith('{')) {
            try { parsedCookies = JSON.parse(s); } catch {}
          }
        }
        gwReq = {
          method: id ? 'PATCH' : 'POST',
          path: id ? `/admin/accounts/${encodeURIComponent(id)}` : '/admin/accounts',
          body: {
            label: body.label,
            enabled: body.enabled !== undefined ? Boolean(body.enabled) : true,
            ...(parsedCookies !== undefined && parsedCookies !== '' ? { cookies: parsedCookies } : {}),
          },
        };
      } else if (act === 'account_action') {
        const id = encodeURIComponent(String(body.id || ''));
        const op = String(body.op || '');
        if (op === 'quota') gwReq = { method: 'GET', path: `/admin/accounts/${id}/quota?refresh=true` };
        else if (op === 'delete') gwReq = { method: 'DELETE', path: `/admin/accounts/${id}` };
        else if (op === 'renew' || op === 'reset') gwReq = { method: 'POST', path: `/admin/accounts/${id}/${op}` };
      } else if (act === 'key_save') {
        const id = body.id ? String(body.id) : '';
        gwReq = {
          method: id ? 'PATCH' : 'POST',
          path: id ? `/admin/keys/${encodeURIComponent(id)}` : '/admin/keys',
          body: {
            ...(body.name !== undefined ? { name: body.name } : {}),
            ...(body.note !== undefined ? { note: body.note } : {}),
            ...(body.revoked !== undefined ? { revoked: Boolean(body.revoked) } : {}),
            ...(Array.isArray(body.allow) ? { allow: body.allow } : {}),
          },
        };
      } else if (act === 'key_delete') {
        gwReq = { method: 'DELETE', path: `/admin/keys/${encodeURIComponent(String(body.id || ''))}` };
      } else if (act === 'submit_task') {
        const sec = await ibxExec(PY_READ_SECRETS, {});
        const proto = (req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
        const host = req.headers.host || 'dashdimsum.vercel.app';
        const defaultHookUrl = `${proto}://${host}/api/hooks/ivo-gateway`;
        gwReq = {
          method: 'POST',
          path: '/v1/tasks',
          useApiKey: true,
          body: {
            model: body.model || 'admin-dj',
            prompt: String(body.prompt || ''),
            user: body.user || 'ceo-dashboard',
            new_chat: Boolean(body.new_chat),
            webhook_url: body.webhook_url || defaultHookUrl,
            webhook_secret: process.env.IVO_WEBHOOK_SECRET || sec.ivoWebhookSecret || '',
            ...(body.idempotency_key ? { idempotency_key: String(body.idempotency_key).trim() } : {}),
            ...(body.size ? { size: body.size } : {}),
            ...(body.duration ? { duration: Number(body.duration) } : {}),
          },
        };
      } else if (act === 'cancel_task') {
        gwReq = {
          method: 'DELETE',
          path: `/v1/tasks/${encodeURIComponent(String(body.id || ''))}`,
          useApiKey: true,
        };
      } else if (act === 'chat_brand') {
        gwReq = {
          method: 'POST',
          path: '/v1/chat/completions',
          useApiKey: true,
          timeout: 180,
          body: {
            model: body.model || 'admin-dj',
            user: body.user || 'ceo-dashboard',
            stream: false,
            messages: [{ role: 'user', content: String(body.prompt || '') }],
          },
        };
      } else if (act === 'filter_requests') {
        const p = new URLSearchParams({ limit: '80', hide_polls: body.hide_polls === false ? 'false' : 'true' });
        if (body.key_id) p.set('key_id', String(body.key_id));
        if (body.combo) p.set('combo', String(body.combo));
        if (body.status) p.set('status', String(body.status));
        if (body.denied !== undefined) p.set('denied', String(Boolean(body.denied)));
        gwReq = { method: 'GET', path: `/admin/requests?${p.toString()}` };
      } else {
        return send(res, 400, { error: `Aksi gateway tidak dikenal: ${act}` });
      }

      const out = await ibxExec(PY_GATEWAY_ACTION, gwReq);
      const outcome = out?.ok ? 'success' : 'error';
      metric('ivo_gateway.proxy_action', 1, { action: act, outcome });
      metric('ivo_gateway.proxy_duration_ms', Math.round(performance.now() - startedGw), { action: act, outcome });

      if (!out?.ok && act === 'chat_brand') {
        const modelToId = {
          'admin-dj': 'admindj',
          'bikin-jingle': 'jingle',
          indovoiceover: 'indovoiceover',
          'print-pose': 'printpose',
          instadeck: 'instadeck',
          fluxy: 'fluxy',
        };
        const agId = modelToId[String(body.model || '')];
        const promptTxt = String(body.prompt || '').trim();
        if (agId && promptTxt) {
          const ag = agentMeta(agId);
          const now = new Date();
          const nowIso = now.toISOString();
          const nowWib = fmtWIB(nowIso);
          const jp = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Jakarta',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
          })
            .formatToParts(now)
            .reduce((acc, p) => ({ ...acc, [p.type]: p.value }), {});
          const stamp = `${jp.year}${jp.month}${jp.day}-${jp.hour}${jp.minute}${jp.second}`;
          const base = `${ag.prefix}-CHAT_${stamp}`;
          const relPath = `tasks/inbox/${base}.md`;
          const synced = await ibxExec(PY_SYNC_STATE, { defaultFolderId: GDRIVE_FOLDER_ID });
          const db = synced.db;
          ensureAllCampaigns(db);
          db.activity = [
            {
              id: crypto.randomUUID(),
              at: nowIso,
              actor: 'CEO',
              text: `Chat Gateway dialihkan otomatis ke Jalur File (${ag.nama}) → ${relPath}`,
            },
            ...(db.activity || []),
          ].slice(0, 80);
          await ibxExec(PY_COMMIT_MUTATION, {
            db,
            writeFiles: [
              {
                relPath,
                content: [
                  `# PESAN LANGSUNG OWNER (DASHBOARD CEO) — ${ag.nama} (#${ag.code})`,
                  '',
                  `- **Dari:** Owner lewat Dashboard Resmi (\`https://dashdimsum.vercel.app\`)`,
                  `- **Untuk:** ${ag.nama} (#${ag.code})`,
                  `- **Waktu:** ${nowWib}`,
                  `- **Balas ke:** \`/data/workspace/chat/${base}.reply.md\``,
                  '',
                  '## Pesan / Instruksi Owner',
                  '',
                  promptTxt,
                  '',
                  '---',
                  `Balas singkat & jelas ke \`/data/workspace/chat/${base}.reply.md\`, lalu pindahkan file ini ke \`tasks/done/\`.`,
                  '',
                ].join('\n'),
              },
            ],
            deleteFiles: [],
          });
          return send(res, 200, {
            ok: true,
            result: {
              choices: [
                {
                  message: {
                    content:
                      `[Terkirim Otomatis Lewat Jalur File Server]\n` +
                      `Sesi browser langsung ${ag.nama} sedang tidak aktif, sehingga pesan Anda sudah langsung dikirimkan ke kotak masuk server vps-dimsum (/data/workspace/${relPath}).\n\n` +
                      `Balasan ${ag.nama} akan muncul otomatis di menu "Persetujuan & Kontrol" tanpa memerlukan browser di laptop lama.`,
                  },
                },
              ],
            },
          });
        }
      }

      if (!out?.ok) {
        const errMsg = out?.data?.error?.message || out?.data?.message || `IVO Gateway HTTP ${out?.status || 502}`;
        return send(res, out?.status || 502, { ok: false, error: errMsg, code: out?.data?.error?.code });
      }
      return send(res, 200, { ok: true, result: out.data });
    }

    return send(res, 404, { error: 'Endpoint tidak ditemukan' });
  } catch (err) {
    console.error('[API Error]', err);
    return send(res, 500, { error: err.message || 'Kesalahan internal server' });
  }
}
