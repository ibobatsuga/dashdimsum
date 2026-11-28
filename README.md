# Dimsum Command Center (`dashdimsum`)

Command Center operasional untuk **vps-dimsum** (`m_agrbnvbwgqn6xocpyw7tubxtjm`), menghubungkan tim **4 Muse** dengan pengelolaan tugas (`inbox`, `in-progress`, `done`) dan pengiriman aset gambar/video calon klien ke folder Google Drive **VPS-DIMSUM**.

## Fitur Utama
- **Login Proteksi Password:** Autentikasi sesi berbasis cookie `HttpOnly` bertanda tangan HMAC.
- **Perintah untuk 4 Muse & Broadcast:** Kirim tugas ke `ADMIN DJ KALCER`, `Bikin Jingle`, `Indovoiceover`, `Print & Pose`, atau seluruh 4 Muse sekaligus.
- **Ganti & Pindah Tugas Atomik:** Edit instruksi, ubah prioritas/deadline, pindah tugas antar-Muse, atau ubah status langsung ke `/data/workspace/tasks/` & `KANBAN.md`.
- **Refine Task Iteratif:** Pertajam struktur brief secara otomatis atau kirim catatan revisi (`v1, v2, ...`) beserta media tambahan dan kembalikan ke `Inbox`.
- **Upload Gambar & Video ke Google Drive `VPS-DIMSUM`:** Mendukung upload langsung ke folder `13gd4ud4YdFth9FLFZaPjwztvewQ4PSlP` (via Google Apps Script Bridge, Google OAuth Resumable Upload hingga 5 GB, atau Service Account) sekaligus mirror ke `/data/workspace/media/` di dalam VM agar langsung dapat diakses seluruh Muse.
