# Arsitektur, Menu & Workflow Konektivitas Dashboard — `vps-dimsum`

- **URL Produksi Dashboard:** https://dashdimsum.vercel.app
- **Repositori GitHub:** https://github.com/ibobatsuga/dashdimsum
- **Folder Google Drive (`VPS-DIMSUM`):** https://drive.google.com/drive/folders/13gd4ud4YdFth9FLFZaPjwztvewQ4PSlP?usp=drive_link
- **Mesin VM InstaBox:** `vps-dimsum` (`m_agrbnvbwgqn6xocpyw7tubxtjm`)
- **Waktu Pengecekan Live:** Rabu, 2 Desember 2026 · 09:31 WIB

---

## 1. Kondisi Live Sistem & 4 Pekerja (Muse)

- **Status VM `vps-dimsum`:** `running` (`ready: true`), 4 vCPU / 8 GB RAM, ruang simpan persisten `/data` terpakai **4,0 GB dari 19,5 GB** (sisa ~15,5 GB), `oomKills: 0`, *auto-suspend* aktif saat *idle* 30 menit (`autoSuspendAfterSeconds: 1800`, `maxRunMinutes: 480`).
- **Konektivitas Google Drive (`VPS-DIMSUM`):** Terhubung aktif melalui `apps_script` (`0` antrean gagal) dengan **3 file media campaign** tersinkron di Google Drive sekaligus di `/data/workspace/media/`.
- **Total Laporan Masuk:** **40 file laporan** (`SELESAI_*` & `RENCANA_*`) tersimpan di `/data/workspace/reports/` dan tampil langsung di Dashboard.

| Kode | Pekerja (Muse) | Status Campaign | Materi Campaign Aktif | Check-in Terakhir (WIB) | Laporan | Kondisi Operasional Terkini |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `#MUSE-01` | **Admin DJ** | **RUNNING** | Caption (356 kar) + `df383248-...JPG` | 02 Des, 07:58 | 8 | Aktif; Gmail, IG, Sheets terhubung; memproses cek konektivitas & antrean tes di `in-progress`/`inbox`. |
| `#MUSE-02` | **Bikin Jingle** | **PAUSED / HOLD** | Default | 02 Des, 08:56 | 10 | Aktif & patuh menahan seluruh kirim keluar karena status `PAUSED`; Gmail & Drive terhubung. |
| `#MUSE-03` | **Indovoiceover** | **RUNNING** | Caption (628 kar) + `WhatsApp Image...jpeg` | 02 Des, 08:21 | 13 | Aktif; sudah mengirim **56 dari 8.664 email** leads. |
| `#MUSE-04` | **Print & Pose** | **RUNNING** | Caption (486 kar) + `Feed 16.png` | 02 Des, 08:55 | 9 | Aktif; 6 layanan terhubung (VM, Dashboard, Drive, WA PokoBot, Gmail, IG); menunggu daftar leads baru. |

> **Catatan Operasional dari Laporan Live Hari Ini:**
> 1. **Indovoiceover (`#MUSE-03`):** 56 email sudah berhasil terkirim, tetapi penulisan status kembali ke Google Sheets (`Mailing Loop - Indovoiceover` baris 3–63) tertahan *approval card*. Pemegang Muse Indovoiceover disarankan menyetujui izin *update* Google Sheets satu kali (*durable*) agar baris yang sudah terkirim tidak terkirim ulang pada batch berikutnya.
> 2. **Antrean Tugas Tes Pukul 09:09 WIB:** Terdapat tugas `*-tes-wa-email.md` di `/data/workspace/tasks/inbox/` yang baru masuk pukul 09:09 WIB dan akan diklaim otomatis oleh masing-masing Muse pada siklus cek jam berikutnya (`:00` WIB).

---

## 2. Arsitektur End-to-End

Sistem menggunakan pola **Shared Workspace & File-Gate Architecture** di atas VM `vps-dimsum`. Dengan arsitektur ini, Dashboard CEO dan ke-4 Muse dapat membaca serta memperbarui status secara asinkron, aman (*atomic file replace*), dan hemat kuota VM.

```mermaid
flowchart TD
    CEO["Browser CEO (dashdimsum.vercel.app)"]
    SPA["Frontend SPA (Vercel CDN)"]
    API["Serverless API (api/index.mjs)"]
    GAS["Google Apps Script Bridge"]
    GDRV["Google Drive Folder VPS-DIMSUM"]

    subgraph VM["VM InstaBox: vps-dimsum (/data/workspace)"]
        DB[".command-center/db.json & secrets.json"]
        CAMP["campaigns/{ADMINDJ,JINGLE,INDOVOICEOVER,PRINTPOSE}.md"]
        TASKS["tasks/{inbox,in-progress,done}/"]
        MEDIA["media/ (Mirror Lokal Gambar & Video)"]
        REP["reports/ & results/ (40 Laporan SELESAI_ & RENCANA_)"]
        AG["agents/ (Heartbeat Absen 4 Pekerja) & KANBAN.md"]
    end

    subgraph MUSES["4 Pekerja (Muse Scheduled Tasks Tiap Jam :00 WIB)"]
        M1["Admin DJ (#MUSE-01)"]
        M2["Bikin Jingle (#MUSE-02)"]
        M3["Indovoiceover (#MUSE-03)"]
        M4["Print & Pose (#MUSE-04)"]
    end

    OUT["Channel Eksternal: WhatsApp (PokoBot), Gmail, Instagram DM, Google Sheets"]

    CEO -->|HTTPS + Cookie HttpOnly| SPA
    SPA -->|/api/state & /api/campaigns| API
    CEO -->|Direct Upload CORS text/plain| GAS
    GAS -->|Simpan File| GDRV
    GDRV -->|Mirror via API Finalize| MEDIA
    API -->|InstaBox REST /exec & /files| DB
    API -->|Tulis Atomik| CAMP
    API -->|Sinyal Update| TASKS
    API -->|Baca Status & Laporan| REP
    API -->|Baca Heartbeat| AG

    CAMP <-->|Cek Gate & Materi| MUSES
    TASKS <-->|Klaim mv inbox -> in-progress -> done| MUSES
    MEDIA -->|Ambil Aset Siap Kirim| MUSES
    GDRV -.->|Akses Cadangan Link Drive| MUSES
    MUSES -->|Tulis Laporan & Absen| REP
    MUSES -->|Update Heartbeat| AG
    MUSES -->|Kirim Campaign saat RUNNING| OUT
```

### Komponen Kode & Penyimpanan

| Lapisan | Lokasi / File | Peran Utama |
| :--- | :--- | :--- |
| **Frontend UI** | `public/index.html`, `public/styles.css`, `public/app.js` | Antarmuka SPA kontrol campaign CEO, manajemen draft per pekerja, pratinjau media, dan pemantauan laporan. |
| **Serverless API** | `api/index.mjs` | Autentikasi HMAC-SHA256 (`dcc_session`), sinkronisasi satu eksekusi ke InstaBox VM, dan manajemen bridge Google Drive. |
| **Database & Kredensial VM** | `/data/workspace/.command-center/` | Menyimpan `db.json` (status campaign, daftar media, log aktivitas) dan `secrets.json` (`chmod 600`, konfigurasi bridge Drive). |
| **File Gate Campaign** | `/data/workspace/campaigns/*.md` | `ADMINDJ.md`, `JINGLE.md`, `INDOVOICEOVER.md`, `PRINTPOSE.md` sebagai acuan wajib status `RUNNING` / `PAUSED` / `STOPPED`, caption, dan media aktif. |
| **Antrean Tugas & Sinyal** | `/data/workspace/tasks/{inbox,in-progress,done}/` | Menampung sinyal instan `<prefix>-CAMPAIGN_AKTIF.md` dari Dashboard maupun tugas ad-hoc/verifikasi. |
| **Mirror Media Lokal** | `/data/workspace/media/` | Salinan lokal dari setiap gambar/video yang diunggah ke Google Drive **VPS-DIMSUM** agar siap dilampirkan Muse ke WA/Email/IG. |
| **Laporan & Heartbeat** | `/data/workspace/reports/`, `results/`, `agents/` | Tempat ke-4 Muse mengirim laporan `SELESAI_*`, `RENCANA_*`, aset olahan (misal kompresi gambar WA), dan jam aktif terakhir. |

---

## 3. Struktur Menu & Fitur Dashboard

### A. Toolbar Atas & Rail Navigasi Samping
- **Pintasan Folder Drive VPS-DIMSUM:** Membuka folder bersama Google Drive di tab baru.
- **Tombol `Upload ke Drive`:** Mengunggah gambar/video baru ke Google Drive dan langsung memasangnya ke pekerja tertentu (atau seluruh 4 pekerja sekaligus).
- **Ikon `Pengaturan Google Drive`:** Mengatur koneksi *Apps Script Web App*, *OAuth Refresh Token*, atau *Service Account* (dilengkapi indikator titik hijau saat terhubung).
- **Ikon `Sinkronkan dari VM` (`Refresh`):** Menarik pembaruan status, *heartbeat*, dan laporan terbaru dari `vps-dimsum`.
- **Mode Tampilan & Sesi:** Sakelar *Dark Mode* / *Light Mode* di rail kiri bawah serta tombol *Logout* di kanan atas.

### B. Empat Menu Utama

1. **`Overview` (Pusat Kontrol Campaign)**
   - **Kartu `Performa Campaign & Aktivitas Muse`:** Grafik batang interaktif perbandingan aktivitas ke-4 Pekerja (`Admin DJ`, `Bikin Jingle`, `Indovoiceover`, `Print & Pose`) serta ringkasan jumlah `Running`, `Hold/Stop`, `Laporan`, dan `Media`.
   - **Kartu `Status Campaign & Media`:** Menampilkan metrik utama (`3/4 campaign jalan`, `40 laporan`), sisa kapasitas `/data` di VM, status koneksi Google Drive, serta 4 indikator batang (`Running`, `Hold`, `Stop`, `Media`).
   - **Baris `Filter Aktif`:** Filter cepat berdasarkan Pekerja, Status Campaign, Channel (`WhatsApp`, `Email`, `Instagram`), ketersediaan gambar/video, dan pencarian kata kunci.
   - **`Action Center` (Master–Detail):**
     - **Daftar Kiri:** Menampilkan ke-4 Pekerja + `Semua Muse (Gabungan)`, masing-masing dilengkapi tombol cepat **`Pause Campaign` / `Start Campaign`** (langsung mengubah status di VM dalam 1 klik) serta rasio laporan `Selesai/Total`.
     - **Panel Biru Kanan (`Edit Campaign (Konten Aktif)`):**
       - **`Caption Campaign`:** Editor teks langsung hingga `2.200` karakter.
       - **`Image Campaign`:** Kotak pratinjau `1:1` (`140 × 140 px`), judul file 1 baris (hanya tampil bila gambar aktif tersedia), tombol bundar **Preview (`👁`)** & **Hapus (`🗑`)**, serta tombol **`↑ Ganti / Upload Image`**.
       - **Bar Bawah:** Pilihan chip channel aktif (`WhatsApp`, `Email`, `Instagram`) di kiri, serta tombol **`Discard`** dan **`Save Campaign`** di kanan.
2. **`Media & Drive`**
   - Menampilkan galeri seluruh gambar dan video campaign yang tersimpan di Google Drive **VPS-DIMSUM** beserta status sinkronisasinya.
   - Menunjukkan pekerja mana yang sedang memakai suatu media, tombol **Buka di Drive**, tombol 1-klik **`Pakai di <Nama Pekerja>`**, dan tombol **Sync Media ke Drive**.
3. **`Hasil & Laporan`**
   - **Kolom Kiri:** Daftar seluruh laporan dari `/data/workspace/reports/` dan `/data/workspace/results/` dengan tab filter **`Semua`**, **`Sudah Dikerjakan`** (`SELESAI_*`), dan **`Akan Datang`** (`RENCANA_*`).
   - **Kolom Kanan:** Tampilan *live* isi `KANBAN.md` dari VM serta daftar **Riwayat Perubahan Campaign**.
4. **`Tim Muse`**
   - Kartu direktori ke-4 Pekerja yang memuat status campaign saat ini, channel aktif, jumlah laporan selesai & rencana, jam *check-in* terakhir di VM, tombol **Atur Campaign**, dan tombol **Salin Protokol Muse**.

---

## 4. Workflow Konektivitas Dua Arah dengan 4 Muse

```mermaid
sequenceDiagram
    actor CEO as CEO (Dashboard)
    participant API as Vercel API
    participant DRV as Google Drive VPS-DIMSUM
    participant VM as VM vps-dimsum (/data/workspace)
    participant MUSE as 4 Pekerja (Muse :00 WIB)
    participant CH as WA / Email / IG Leads

    Note over CEO,VM: Arah 1 — Kontrol Status & Pembaruan Konten Campaign
    CEO->>DRV: 1. Upload Image Campaign baru (Apps Script Bridge)
    DRV-->>CEO: File ID & Link Drive
    CEO->>API: 2. Klik Pause/Start atau Save Campaign
    API->>VM: 3. Mirror media ke /data/workspace/media/
    API->>VM: 4. Tulis atomik db.json, campaigns/<KODE>.md, KANBAN.md & sinyal inbox

    Note over VM,CH: Siklus Eksekusi 4 Muse (Tiap Jam :00 WIB & Pre-Send Check)
    MUSE->>VM: 5. Baca campaigns/<KODE>.md & klaim sinyal di tasks/inbox/
    alt Status PAUSED / HOLD atau STOPPED
        MUSE->>MUSE: Tahan seluruh pengiriman keluar
    else Status RUNNING (Dashboard Always-Approve)
        MUSE->>VM: Ambil Caption & Image Campaign terbaru (/data/workspace/media/)
        MUSE->>CH: Kirim batch outreach (WhatsApp / Gmail / Instagram DM)
    end

    Note over VM,CEO: Arah 2 — Pelaporan Balik & Monitoring
    MUSE->>VM: 6. Update agents/<nama>.md & tulis reports/SELESAI_... / RENCANA_...
    CEO->>API: 7. Buka / Refresh Dashboard (GET /api/state)
    API->>VM: 8. Baca state gabungan dalam 1 eksekusi
    VM-->>CEO: Tampilkan status live, rasio laporan & isi laporan terbaru
```

### Rincian Aturan Operasi yang Dijalankan 4 Muse

1. **Jadwal Bangun Serentak Tiap 1 Jam (Menit `:00` WIB) & Laporan Harian `07:30` WIB**
   - Keempat Muse menjalankan pemeriksaan berkala tiap jam pada menit `:00` WIB (sehingga setelah selesai, VM memiliki jeda > 30 menit untuk *auto-suspend* dan bebas *cooldown*) serta mengirim laporan konektivitas harian pukul `07:30` WIB.
2. **Kepatuhan Penuh pada Gate `campaigns/<KODE>.md`**
   - **`RUNNING`:** Berlaku aturan *Dashboard Always-Approve* — pengiriman keluar sesuai campaign Dashboard (WhatsApp via PokoBot, Email via Gmail, DM via Instagram) langsung dieksekusi tanpa meminta konfirmasi manual berulang di chat.
   - **`PAUSED / HOLD` atau `STOPPED`:** Seluruh pengiriman campaign keluar langsung ditahan hingga status dikembalikan ke `RUNNING` dari Dashboard.
3. **Pergantian Materi Otomatis**
   - Ketika nomor revisi pada `campaigns/<KODE>.md` bertambah, Muse menghentikan pemakaian caption/gambar lama dan langsung memakai **Caption Campaign** serta **Image Campaign** terbaru dari `/data/workspace/media/` atau folder Google Drive **VPS-DIMSUM** (termasuk membuat salinan terkompresi otomatis untuk WhatsApp bila ukuran gambar asli > 5 MB).
4. **Klaim Atomik & Standar Penamaan Laporan**
   - Setiap sinyal/tugas di `/data/workspace/tasks/inbox/<prefix>-*.md` dipindahkan secara atomik dengan `mv` ke `in-progress/` saat mulai dikerjakan dan ke `done/` saat selesai.
   - Hasil kerja ditulis ke `/data/workspace/reports/SELESAI_<KODE>_YYYY-MM-DD_<ringkas>.md` (tampil di tab **Sudah Dikerjakan**) dan agenda berikutnya ditulis ke `RENCANA_<KODE>_YYYY-MM-DD_<ringkas>.md` (tampil di tab **Akan Datang**).
