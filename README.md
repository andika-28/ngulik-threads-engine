# NgulikThreads Engine

Mesin otomasi, **ATM (Amati · Tiru Strukturnya · Modifikasi)**, **analitik data Threads**, dan **penjadwal utas** berbasis web lokal untuk persona:

> **Guru Pesantren × Tech & Audio Enthusiast**  
> *Siang ngajar di pesantren, malam ngoding, nyolder & ngedit — sambil bagi-bagi rekomendasi alat tempur harian.*

Berjalan langsung di **Node.js v22+ / v24** tanpa perlu `npm install` dependensi eksternal (memakai `node:sqlite`, `node:http`, dan native `fetch`).

---

## Struktur Menu Pemula (`1 → 2 → 3 → 4`)

1. **Beranda**
   - Checklist kesiapan 4 langkah (*AI Penulis*, *Koneksi Threads API*, *Buat Post Pertama*, *Mesin Otomasi*) dan grafik tren views & follower.
2. **1. Cari Ide & Contekan** *(terpisah `Organik · Cari Follower` vs `Affiliate · Review Alat`)*
   - **30 Blueprint Bawaan** berbahasa Indonesia khusus 6 pilar: *Pesantren × Tech*, *Ngoding & Otomasi*, *Nyolder & Audio*, *Ngedit & Produksi*, *Alat Tempur Harian*, dan *Diskusi & Hot Take*.
   - **Tempel 1 Post / Baca URL Publik** (OpenGraph aman, tanpa bypass login/CAPTCHA).
   - **Impor Massal (Teks `---` / CSV / JSON)** dengan deduplikasi otomatis.
   - **Radar Meta Threads API resmi**: `GET /v1.0/keyword_search` & `/profile_posts` (perlu Meta App Review untuk hasil lintas akun publik).
   - Tombol pindah kategori 1 klik (`⇄ Organik` / `⇄ Affiliate`).
3. **2. Tulis Postingan (Studio ATM)** *(tab `Mode Organik · 0% Jualan` vs `Mode Affiliate · Link di Balasan #1`)*
   - Menghasilkan **3 variasi orisinal** lewat **Google Gemini AI** (`gemini-2.5-flash`), **OpenAI-Compatible** (OpenAI, Groq, OpenRouter, Ollama), atau **Mode ATM Lokal (offline tanpa API key)**.
   - **Guard Anti-Copy**, **Penghitung byte UTF-8 (`xxx / 500`)**, **Skor Kualitas 7 metrik**, **preview realistis Threads**, dan tulis ulang cepat (*Lebih santai*, *Lebih pendek*, *Pancing komen*, *Jadi utas*, *+ Link Alat*).
4. **3. Jadwal & Otomasi** *(tab `Antrean Tayang`, `Rencana 7 Hari`, `Log Mesin`)*
   - **Playbook 7 Hari** dengan 3 mode: **Fase 1: Cari Follower (100% Organik / 0 Affiliate)**, **Fase 2: Hibrida (80/20)**, dan **Fase 3: Kampanye Affiliate (50/50)**.
   - Tombol **`Tes Mesin Otomasi`** (cek SQLite, Background Worker, AI Gemini, pipeline dry-run post + rantai balasan, dan koneksi Meta Threads API).
   - Background worker otomatis menerbitkan jadwal jatuh tempo (`POST /{user_id}/threads` → `threads_publish`) lengkap dengan **rantai balasan `reply_to_id`**.
   - **Default aman: Mode Dry-Run (Simulasi)** + cek kuota `threads_publishing_limit` (250 post/24 jam, reset otomatis tiap 24 jam) + batas post/hari + jeda cooldown + blokir duplikat 7 hari.
5. **4. Data & Performa** *(filter `Semua | Organik | Affiliate`)*
   - Sinkron resmi via Meta Threads Graph API (`threads_insights`, daftar post, dan insights per post), impor CSV/JSON, **Uji Data Simulasi**, grafik jam tayang terbaik WIB, hook pemenang, perbandingan views link di badan post vs balasan, dan tombol **Jadikan Ide**.
6. **Gudang Alat Tempur** *(Zona Opsional Affiliate)*
   - Simpan fakta asli produk, pengalaman pakai, kelebihan, **kekurangan jujur**, dan link affiliate (otomatis ditaruh di **Balasan Pertama `#1`**).
7. **API & Panduan Setup** *(tab `Koneksi & API Key`, `Panduan Otomasi Threads`, `Persona & Jadwal`)*
   - Status kunci tersimpan jelas (`✓ Tersimpan`), tombol **`Tes Gemini`**, `Ganti`, `Hapus`, validasi agar URL tidak tertempel ke kolom token, dan panduan langkah demi langkah koneksi Meta Threads API.

---

## Cara Menjalankan (Windows)

1. Klik dua kali **`START.bat`**, **atau** jalankan dari terminal:
   ```powershell
   npm start
   ```
2. Buka **`http://127.0.0.1:3456`** di browser.

Untuk menjalankan test otomatis:
```powershell
npm test
```

*(Catatan: selama memakai server lokal di Windows, otomasi terjadwal aktif selama jendela `START.bat` tetap terbuka dan komputer tidak sleep.)*

---

## Menghubungkan Meta Threads API Resmi

Panduan interaktif tersedia langsung di aplikasi pada tombol **`Panduan Threads`**. Ringkasan:

1. Buka [Meta for Developers](https://developers.facebook.com/) → buat App → pilih Use Case **Access the Threads API**.
2. Aktifkan izin: `threads_basic`, `threads_content_publish`, `threads_manage_insights` *(opsional: `threads_keyword_search`, `threads_profile_discovery`)*.
3. Tambahkan akun Threads sebagai **Threads Tester** di *App roles → Roles*, lalu **Accept** undangan di aplikasi Threads (*Pengaturan → Akun → Undangan situs web / penguji*).
4. Generate **User Access Token** (diawali `TH...` / `THAA...`, masa aktif token panjang 60 hari) — **atau** gunakan Login OAuth dengan Redirect URI:
   `http://127.0.0.1:3456/api/threads/oauth/callback`
5. Tempel ke tab **`API & Panduan Setup → Koneksi & API Key`** → klik **`Cek Koneksi & Kuota`** → jalankan **`Tes Mesin Otomasi`**.

> **Catatan keamanan:** Database lokal (`data/*.sqlite`), file `.env`, API key Gemini/OpenAI, dan token Threads masuk ke `.gitignore` dan **tidak** pernah ikut ter-commit ke GitHub.

---

## Catatan Kuota Meta Threads API

- **Kuota `250 / 24 jam`**: batas posting harian resmi Meta yang **reset otomatis setiap 24 jam** (bukan masa aktif aplikasi). Untuk akun sehat 2–5 post/hari, pemakaian hanya ~1–2%.
- **Token panjang (Long-lived)**: berlaku **60 hari** dan dapat diperpanjang kembali sebelum habis.
