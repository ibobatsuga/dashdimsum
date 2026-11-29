# Dashboard — Campaign Control Center (`dashdimsum`)

Executive Campaign Control Center untuk **vps-dimsum** (`m_agrbnvbwgqn6xocpyw7tubxtjm`), mengelola campaign Sales & Marketing **4 Pekerja** (`Admin DJ`, `Bikin Jingle`, `Indovoiceover`, `Print & Pose`) beserta sinkronisasi media ke Google Drive **VPS-DIMSUM**.

## Fitur Utama
- **Login Proteksi Password:** Autentikasi sesi berbasis cookie `HttpOnly` bertanda tangan HMAC.
- **Kontrol Campaign 4 Pekerja:** Start / Pause campaign langsung per pekerja (`Admin DJ`, `Bikin Jingle`, `Indovoiceover`, `Print & Pose`) maupun serentak seluruh 4 pekerja.
- **Edit Konten Campaign Aktif:** Ubah `Caption Campaign` dan `Image Campaign` yang langsung disinkronkan ke `/data/workspace/campaigns/*.md` serta `KANBAN.md`.
- **Upload Gambar & Video ke Google Drive `VPS-DIMSUM`:** Mendukung upload langsung ke folder `13gd4ud4YdFth9FLFZaPjwztvewQ4PSlP` sekaligus mirror ke `/data/workspace/media/` di dalam VM.
