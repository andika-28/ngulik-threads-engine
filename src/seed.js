import { analyzeSwipePost, calculateMetrics, deterministicId, detectHookType, detectPillar, extractUrls, charStats } from './analyzer.js';
import { textFingerprint } from './db.js';

export const BUILTIN_SWIPE_BLUEPRINTS = [
  // --- PESANTREN x TECH (6) ---
  {
    pillar: 'pesantren_tech',
    topic_tag: 'Guru Pesantren',
    author_handle: 'Blueprint Bawaan',
    text: 'Siang: pegang kitab, ngoreksi bacaan santri, urus jadwal kelas.\nMalam: buka terminal, ngoding web rapot, nyolder kabel IEM yang putus sebelah.\n\nTernyata dua dunia ini gak bertabrakan. Malah sama-sama butuh sabar dan teliti.\n\nDi sini ada juga yang siang profesinya "serius", malamnya tukang ngulik?',
    replies: ['Alat yang paling sering nemenin mode malam cuma lampu meja warm, solder suhu stabil, dan secangkir kopi tubruk. Gak perlu meja aesthetic mahal.'],
  },
  {
    pillar: 'pesantren_tech',
    topic_tag: 'Pesantren Digital',
    author_handle: 'Blueprint Bawaan',
    text: 'Dulu rekap nilai & administrasi pondok bisa makan 3 malam begadang.\nSekarang bikin alat bantu web sendiri, cukup 25 menit beres sebelum jam ngaji.\n\nGuru gak harus jadi software engineer.\nCukup ngerti cara memangkas kerjaan berulang pakai teknologi sederhana.',
    replies: ['Kalau teman-teman guru mau lihat alur sederhananya (tanpa server ribet), komen "mau" ya nanti aku pecah jadi catatan santai.'],
  },
  {
    pillar: 'pesantren_tech',
    topic_tag: 'Ngajar dan Ngulik',
    author_handle: 'Blueprint Bawaan',
    text: 'Jujur, hal yang paling sering bikin santri melongo bukan pas lihat coding.\n\nTapi pas lihat kabel audio yang tadinya mati total, dibuka, disolder ulang 5 menit, lalu nyala normal lagi.\n\nSkill "bisa memperbaiki sendiri" itu makin langka di zaman semua serba beli baru.',
    replies: ['Bonusnya: mereka jadi paham barang rusak belum tentu harus langsung dibuang.'],
  },
  {
    pillar: 'pesantren_tech',
    topic_tag: 'Guru Ngoding',
    author_handle: 'Blueprint Bawaan',
    text: '3 kesamaan antara ngajar kitab dan debugging kode:\n\n1. Kalau loncat satu baris, maknanya bisa melenceng jauh.\n2. Solusinya sering ketemu justru setelah istirahat sejenak.\n3. Ego tinggi bikin masalah sederhana terasa 10x lebih rumit.\n\nSetuju gak yang pernah ngalamin salah satu?',
    replies: ['Nomor 3 paling sering kejadian pas jam 11 malam, padahal cuma kurang satu tanda titik koma atau salah pasang kutip.'],
  },
  {
    pillar: 'pesantren_tech',
    topic_tag: 'Meja Kerja Guru',
    author_handle: 'Blueprint Bawaan',
    text: 'Banyak yang mengira guru pesantren cuma butuh spidol dan buku cetak.\n\nIsi tas harianku: buku catatan santri, laptop lawas yang udah di-upgrade SSD, obeng presisi mini, IEM budget, dan kabel converter cadangan.\n\nSiap ngajar pagi, siap benerin proyektor siang.',
    replies: ['Serius, punya 1 obeng presisi + flashdisk bootable di tas guru itu penyelamat banget pas ujian atau rapat mendadak.'],
  },
  {
    pillar: 'pesantren_tech',
    topic_tag: 'Teknologi Sederhana',
    author_handle: 'Blueprint Bawaan',
    text: 'Jangan buru-buru beli sistem mahal buat lembaga pendidikan kecil.\n\nSering kali masalah utamanya bukan kurang aplikasi canggih, tapi alur kerjanya belum rapi.\n\nRapikan dulu di kertas 1 halaman, baru otomatiskan.\n\nDi tempat kalian sekarang masih serba manual atau udah pakai sistem?',
    replies: ['Prinsipku: kalau guru paling senior masih nyaman pakainya, baru boleh disebut berhasil.'],
  },

  // --- NGODING & OTOMASI (5) ---
  {
    pillar: 'ngoding_otomasi',
    topic_tag: 'Ngoding Santai',
    author_handle: 'Blueprint Bawaan',
    text: 'Aturan ngoding malamku sejak ngajar pagi:\n\n- Maksimal 90 menit fokus tanpa distraksi.\n- Satu fitur kecil selesai jauh lebih bernilai daripada rencana besar yang mangkrak.\n- Jam 22.30 wajib commit & tidur.\n\nProduktif gak harus begadang sampai subuh.',
    replies: ['Soalnya kalau subuh ngantuk di depan kelas, yang rugi bukan cuma kita tapi satu ruangan.'],
  },
  {
    pillar: 'ngoding_otomasi',
    topic_tag: 'Otomasi Harian',
    author_handle: 'Blueprint Bawaan',
    text: 'Pengakuan jujur:\nHampir 70% script yang aku tulis gak pernah dilihat orang lain.\n\nCuma dipakai sendiri buat rekap data, rapihin file CSV, bikin soal latihan, dan cek jadwal.\n\nJustru "tools receh pribadi" gini yang paling kerasa manfaatnya tiap hari.',
    replies: ['Kalian pernah bikin skrip atau template kecil apa yang diam-diam ngirit waktu berjam-jam?'],
  },
  {
    pillar: 'ngoding_otomasi',
    topic_tag: 'Tips Coding Pemula',
    author_handle: 'Blueprint Bawaan',
    text: 'Berhenti ngejar belajar 5 framework sekaligus.\n\nKalau masih awal, cukup kuasai 1 alur utuh:\n1. Ambil data dari form/tabel.\n2. Simpan rapi.\n3. Tampilkan lagi dalam format enak dibaca.\n\nDari situ kamu udah bisa bikin aplikasi kepakai buat sekolah, toko, atau komunitas.',
    replies: ['Banyak proyek gagal bukan karena kurang teknologi baru, tapi gak pernah beres sampai tahap dipakai manusia beneran.'],
  },
  {
    pillar: 'ngoding_otomasi',
    topic_tag: 'AI Coding',
    author_handle: 'Blueprint Bawaan',
    text: 'Opini mungkin agak beda:\nBikin aplikasi pakai bantuan AI itu boleh banget, tapi tetap wajib ngerti cara baca error dan struktur datanya.\n\nAI bikin ngebut di awal.\nPemahaman dasar yang nyelametin pas aplikasi dipakai beneran.\n\nTim "yang penting jalan dulu" atau "wajib paham dalemannya"?',
    replies: ['Paling sehat di tengah: jalan dulu biar semangat, lalu bedah bagian pentingnya pelan-pelan.'],
  },
  {
    pillar: 'ngoding_otomasi',
    topic_tag: 'Workflow Guru',
    author_handle: 'Blueprint Bawaan',
    text: 'Dulu sering banget bingung nyari file perangkat ajar yang versinya "Final_Revisi2_FIX_Banget".\n\nSolusinya ternyata bukan aplikasi berbayar, cuma disiplin penamaan:\nYYYY-MM-DD_Mapel_Kelas_Versi\n\nHidup langsung lebih tenang 80%.',
    replies: ['Kalau udah ditambah backup rutin seminggu sekali ke drive/harddisk luar, makin aman dari drama laptop ngambek.'],
  },

  // --- NYOLDER & AUDIO (5) ---
  {
    pillar: 'nyolder_audio',
    topic_tag: 'DIY Audio',
    author_handle: 'Blueprint Bawaan',
    text: 'Jangan langsung buang earphone/IEM yang mati sebelah.\n\n8 dari 10 kasus yang lewat di mejaku bukan drivernya jebol.\nCuma jack 3.5mm putus dalam atau timah di konektor lepas.\n\nModal solder + jack baru belasan ribu, suara balik bening lagi.',
    replies: ['Plus ada rasa puas tersendiri pas colok ulang dan dua-duanya langsung bunyi balance.'],
  },
  {
    pillar: 'nyolder_audio',
    topic_tag: 'Solder Pemula',
    author_handle: 'Blueprint Bawaan',
    text: 'Kesalahan pemula pas baru belajar nyolder (aku juga dulu gini):\n\n1. Beli solder termurah tanpa kontrol suhu — panas gak stabil.\n2. Pelit flux, padahal flux itu kunci hasil solder mengkilap.\n3. Panasin timah dulu, bukan kaki komponennya.\n\nUbah 3 ini doang, hasil solderan langsung beda kelas.',
    replies: ['Paling penting lagi: ruangan wajib ada ventilasi/kipas buang kecil supaya asap flux gak kehisap langsung.'],
  },
  {
    pillar: 'nyolder_audio',
    topic_tag: 'Audio Enthusiast',
    author_handle: 'Blueprint Bawaan',
    text: 'Dulu aku pikir audio enak itu wajib jutaan.\n\nSetelah nyobain beberapa IEM budget 100–300 ribuan + eartips yang pas di telinga + sedikit EQ:\nTernyata selisih paling gede itu di fit telinga & kualitas rekaman, bukan semata harga.\n\nSetuju gak, kuping gak selalu butuh gear mahal?',
    replies: ['Ganti eartips yang ukurannya pas kadang lebih berasa perubahannya dibanding ganti kabel mahal.'],
  },
  {
    pillar: 'nyolder_audio',
    topic_tag: 'Cek Audio Harian',
    author_handle: 'Blueprint Bawaan',
    text: 'Urutan upgrade audio paling masuk akal buat yang lagi nabung:\n\n1. Eartips / earpad yang nyaman.\n2. Posisi speaker / akustik ruangan sederhana.\n3. Sumber file / setting EQ ringan.\n4. Baru upgrade DAC atau driver.\n\nBanyak orang lompat ke nomor 4 padahal nomor 1–3 belum beres.',
    replies: ['Sama kayak ngajar: kalau ruangannya bergema parah, mic mahal pun tetap terdengar kurang nyaman.'],
  },
  {
    pillar: 'nyolder_audio',
    topic_tag: 'Meja Solder',
    author_handle: 'Blueprint Bawaan',
    text: 'Suara paling menenangkan di malam hari buatku cuma dua:\nBunyi "cesss" waktu ujung solder nyentuh spons lembab, sama gitar akustik pelan lewat IEM.\n\nHobi receh tapi ampuh banget buat nglepas penat setelah seharian ngurus banyak kepala.',
    replies: ['Kalau teman-teman di sini, kegiatan "reset otak" malamnya biasanya ngapain?'],
  },

  // --- NGEDIT & PRODUKSI (5) ---
  {
    pillar: 'ngedit_konten',
    topic_tag: 'Edit Video',
    author_handle: 'Blueprint Bawaan',
    text: 'Orang sering fokus ke resolusi kamera 4K.\nPadahal penonton lebih betah nonton video 1080p yang audionya jernih daripada 4K tapi suaranya kresek & bergema.\n\nInvestasi pertama buat konten edukasi/dakwah bukan kamera mahal.\nTapi mic yang dekat ke mulut.',
    replies: ['Ditambah kompresi ringan + high-pass filter 80Hz di editor, suara langsung lebih rapat dan enak didengar di HP.'],
  },
  {
    pillar: 'ngedit_konten',
    topic_tag: 'Tips Audio Video',
    author_handle: 'Blueprint Bawaan',
    text: 'Trik ngedit suara di ruangan sempit biar gak terdengar "di dalam kaleng":\n\n- Jangan rekam terlalu dekat tembok kosong.\n- Taruh bantal / selimut / gorden di depan arah bicara.\n- Turunkan sedikit noise reduction (jangan 100% nanti suara kayak robot).\n\nGratis, tapi efeknya kerasa banget.',
    replies: ['Kalau tetap ada dengung kipas atau AC, cukup rekam 5 detik hening di awal untuk sample noise profile.'],
  },
  {
    pillar: 'ngedit_konten',
    topic_tag: 'Ngedit Cepat',
    author_handle: 'Blueprint Bawaan',
    text: 'Biar gak makan 4 jam cuma buat 1 video pendek:\n\n1. Bikin 1 template teks & warna tetap.\n2. Potong jeda napas panjang dulu sebelum kasih efek.\n3. Simpan musik latar favorit di 1 folder.\n\nKonsisten tayang selalu menang lawan sempurna tapi cuma sebulan sekali.',
    replies: ['Khusus yang sibuk kerja/ngajar, sistem template ini beneran nyelametin kewarasan.'],
  },
  {
    pillar: 'ngedit_konten',
    topic_tag: 'Produksi Konten',
    author_handle: 'Blueprint Bawaan',
    text: 'Jujur, dulu aku ngedit satu video sampai ganti font 7 kali dan nunggu render berkali-kali.\n\nTernyata yang paling banyak disimpan penonton justru video polos 45 detik yang materinya langsung kena sasaran.\n\nPengalaman kalian juga gitu gak?',
    replies: ['Efek transisi berlebihan kadang malah bikin penonton capek sebelum masuk ke inti pembahasan.'],
  },
  {
    pillar: 'ngedit_konten',
    topic_tag: 'Setup Rekaman',
    author_handle: 'Blueprint Bawaan',
    text: 'Checklist 1 menit sebelum pencet tombol rekam:\n\n- Mode pesawat / senyap aktif.\n- Kipas angin dimatikan sementara.\n- Cek jarak mic (sekitar 1 jengkal).\n- Tes rekam 5 detik lalu dengar pakai earphone.\n\nLebih baik telat 1 menit daripada ngulang rekaman 20 menit.',
    replies: ['Nomor 4 wajib banget. Pernah ngomong panjang ternyata kabel mic belum masuk penuh — nyeseknya sampai besok.'],
  },

  // --- ALAT TEMPUR HARIAN (5) ---
  {
    pillar: 'alat_tempur',
    topic_tag: 'Alat Tempur Harian',
    author_handle: 'Blueprint Bawaan',
    text: '3 alat tempur di bawah 150 ribu yang justru paling sering aku pakai tiap hari (bukan yang mahal):\n\n1. Stand laptop lipat aluminium — leher gak gampang pegal.\n2. Obeng presisi set mini — dari kencangin kacamata sampai bongkar casing.\n3. Multimeter digital ringkas — cek baterai, kabel putus, adaptor sehat atau gak.\n\nAda yang sama gak? Barang murah justru kepakai terus.',
    replies: ['Kalau butuh referensi tipe yang kupakai sehari-hari + minus jujurnya, aku taruh catatannya di balasan ini biar rapi (tambahkan link asli di Gudang Alat).'],
  },
  {
    pillar: 'alat_tempur',
    topic_tag: 'Rekomendasi Gear',
    author_handle: 'Blueprint Bawaan',
    text: 'Review jujur setelah pakai alat kerja harian beberapa bulan:\n\nKelebihan: ringkas, gampang dibawa di tas, hemat tempat di meja kecil.\nKekurangan: kabel bawaannya agak kaku dan kurang panjang kalau stopkontak jauh.\n\nBuat pemula/guru yang butuh fungsi tanpa drama, masih sangat worth it.\nBuat profesional berat, sebaiknya nabung ke kelas atasnya.',
    replies: ['Format ulasan plus minus gini yang selalu aku pakai sebelum rekomendasiin barang apa pun. Biar gak ada yang kecewa setelah checkout.'],
  },
  {
    pillar: 'alat_tempur',
    topic_tag: 'Jangan Asal Beli',
    author_handle: 'Blueprint Bawaan',
    text: 'Jangan asal beli USB hub murah kalau sering colok harddisk eksternal atau flashdisk data penting.\n\nPengalaman pahit: arus gak stabil bikin copy file gagal di tengah jalan.\nMending naik dikit ke yang bodinya adem & konektornya seret gak goyang.\n\nData berharga jauh lebih mahal dari selisih harga hub.',
    replies: ['Apalagi kalau dipakai simpan arsip sekolah atau proyek video yang belum dibackup.'],
  },
  {
    pillar: 'alat_tempur',
    topic_tag: 'Setup Meja Kerja',
    author_handle: 'Blueprint Bawaan',
    text: 'Upgrade meja kerja paling kerasa tapi sering disepelein:\n\nBukan keyboard mekanikal baru atau lampu RGB.\nTapi lampu meja yang cahayanya cukup & gak mantul ke layar.\n\nMata gak cepat lelah, fokus ngoding dan nyolder malam jadi jauh lebih lama.',
    replies: ['Kalau meja kerja sempit, lampu model jepit atau lightbar di atas monitor jauh lebih hemat tempat.'],
  },
  {
    pillar: 'alat_tempur',
    topic_tag: 'Budget Gear',
    author_handle: 'Blueprint Bawaan',
    text: 'Prinsip beliku buat alat tempur harian:\n\n- Barang yang dipakai tiap hari & nyangkut kenyamanan (kursi, monitor, mic): utamakan kualitas.\n- Barang yang dipakai sesekali (aksesoris lucu, casing tambahan): cukup yang fungsional & ramah kantong.\n\nKalau versi kalian, alat apa yang paling gak pernah nyesel dibeli?',
    replies: ['Jawabanku pribadi: kursi kerja yang beneran nyangga punggung + obeng set bagus. Awet bertahun-tahun.'],
  },

  // --- DISKUSI & HOT TAKE (4) ---
  {
    pillar: 'diskusi_santai',
    topic_tag: 'Meja Ngulik',
    author_handle: 'Blueprint Bawaan',
    text: 'Cek ombak malam ini.\n\nDi sini lebih banyak:\nA. Tukang ngoding / web / otomasi\nB. Tukang audio / IEM / speaker\nC. Tukang nyolder / DIY elektronik\nD. Tukang ngedit / bikin konten\nE. Guru / pendidik yang suka ngulik semuanya\n\nKomen hurufnya, pengen kenal circle yang sefrekuensi di Threads!',
    replies: ['Aku sendiri E + campur sedikit A, B, C, D. Gak jago banget di satu hal, tapi seneng banget bisa semua sedikit-sedikit.'],
  },
  {
    pillar: 'diskusi_santai',
    topic_tag: 'Audio vs Kabel',
    author_handle: 'Blueprint Bawaan',
    text: 'Pertanyaan damai sebelum tidur:\nBuat harian di jalan atau kerja fokus, kalian tim TWS tanpa kabel atau masih setia IEM kabel?\n\nAku masih tim kabel karena gak pernah drama baterai habis sebelah dan gampang diservis.',
    replies: ['Walau harus jujur, TWS menang telak kalau lagi lari-lari atau gak mau ribet kabel nyangkut resleting jaket.'],
  },
  {
    pillar: 'diskusi_santai',
    topic_tag: 'Alat Ngulik',
    author_handle: 'Blueprint Bawaan',
    text: 'Sebutkan 1 barang di bawah 100 ribu di meja kerja kalian yang kalau hilang besok bakal langsung bikin bingung.\n\nKalau aku: pinset ujung bengkok + dongle DAC kecil.',
    replies: ['Siapa tahu jawaban di komentar jadi daftar alat tempur baru buat teman-teman lain!'],
  },
  {
    pillar: 'diskusi_santai',
    topic_tag: 'Produktif Santai',
    author_handle: 'Blueprint Bawaan',
    text: 'Kalian lebih fokus ngulik kapan?\n\nPagi habis subuh waktu rumah masih sepi, atau malam di atas jam 9 waktu semua kerjaan udah beres?\n\nKalau aku: ngoding enak pagi, nyolder & ngedit enak malam.',
    replies: ['Yang penting jangan dua-duanya dipaksain terus sampai lupa jaga tidur.'],
  },
];

export const BUILTIN_GEAR_STARTERS = [
  {
    name: 'Solder Adjustable Suhu + Tip Cadangan',
    category: 'Solder & DIY',
    price_range: 'Rp85.000 – Rp180.000',
    usage_note: 'Dipakai buat reparasi jack 3.5mm IEM, ganti kabel mic, dan proyek elektronik kecil malam hari.',
    pros: 'Suhu stabil, cepat panas, jauh lebih enak daripada solder colok langsung.',
    cons: 'Kabel bawaan biasanya agak pendek; tetap wajib pakai flux & kipas ventilasi.',
    verdict: 'Worth It (Wajib Pemula)',
    affiliate_url: '',
    product_url: '',
  },
  {
    name: 'IEM Budget Harian (Dual/Single Dynamic)',
    category: 'Audio',
    price_range: 'Rp120.000 – Rp280.000',
    usage_note: 'Monitoring editing suara video, dengar kajian/podcast, dan nemenin ngoding malam.',
    pros: 'Suara jernih, kabel lepas-pasang (detachable) gampang diganti kalau putus.',
    cons: 'Eartips bawaan kadang kurang pas di telinga — sisihkan budget kecil buat eartips nyaman.',
    verdict: 'Andalan Harian',
    affiliate_url: '',
    product_url: '',
  },
  {
    name: 'USB Dongle DAC Ringkas (3.5mm)',
    category: 'Audio',
    price_range: 'Rp75.000 – Rp190.000',
    usage_note: 'Biar IEM kabel tetap jalan bersih di HP tanpa port audio dan laptop yang portnya noisy.',
    pros: 'Hissing turun drastis, ringan, masuk kantong baju.',
    cons: 'Kabel mungil rawan ketekuk di saku kalau gak pakai pouch kecil.',
    verdict: 'Worth It',
    affiliate_url: '',
    product_url: '',
  },
  {
    name: 'Obeng Presisi Set Mini + Pinset Bengkok',
    category: 'Solder & DIY',
    price_range: 'Rp60.000 – Rp140.000',
    usage_note: 'Penyelamat di tas guru: kencangin kacamata, bongkar laptop/mouse, pegang komponen kecil.',
    pros: 'Satu kotak kecil kepakai buat hampir semua urusan rumah & kelas.',
    cons: 'Versi terlalu murah ujung mata obengnya gampang aus kalau dipaksa baut keras.',
    verdict: 'Wajib di Tas',
    affiliate_url: '',
    product_url: '',
  },
  {
    name: 'Stand Laptop Aluminium Lipat',
    category: 'Meja Kerja',
    price_range: 'Rp55.000 – Rp120.000',
    usage_note: 'Ngoding dan ngedit lebih lama tanpa bikin leher menunduk terus.',
    pros: 'Kokoh, aliran udara laptop jadi lebih adem, mudah dilipat masuk tas.',
    cons: 'Harus dipasangkan keyboard/mouse eksternal kalau mau ngetik panjang lebih nyaman.',
    verdict: 'Best Value',
    affiliate_url: '',
    product_url: '',
  },
  {
    name: 'Multimeter Digital Ringkas',
    category: 'Solder & DIY',
    price_range: 'Rp70.000 – Rp165.000',
    usage_note: 'Mode continuity (bip) buat cek kabel putus, ukur tegangan adaptor & baterai.',
    pros: 'Hemat waktu banget — gak nebak-nebak mana kabel yang rusak.',
    cons: 'Probe bawaan kadang kaku; cukup buat harian & hobi audio.',
    verdict: 'Recommended',
    affiliate_url: '',
    product_url: '',
  },
];

export function seedInitialData(db) {
  const now = new Date().toISOString();

  // Seed built-in swipe blueprints if not present
  const existingSwipes = db.prepare('SELECT COUNT(*) as c FROM swipe_posts WHERE is_builtin = 1').get().c;
  if (existingSwipes === 0) {
    const insertSwipe = db.prepare(`
      INSERT OR IGNORE INTO swipe_posts (
        id, source_type, source_url, author_handle, topic_tag, pillar, content_track, text, replies_json,
        views, likes, replies_count, reposts, quotes, shares, posted_at,
        hook_type, structure_json, analysis_json, viral_score, fingerprint, is_builtin, is_starred, is_demo, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, ?)
    `);
    for (let i = 0; i < BUILTIN_SWIPE_BLUEPRINTS.length; i++) {
      const item = BUILTIN_SWIPE_BLUEPRINTS[i];
      const analyzed = analyzeSwipePost({ ...item, views: 0, likes: 0, replies_count: 0, reposts: 0, quotes: 0 });
      insertSwipe.run(
        deterministicId('swp_bi', `${i}_${item.text.slice(0, 30)}`),
        'builtin',
        '',
        item.author_handle,
        item.topic_tag,
        item.pillar || analyzed.pillar,
        analyzed.content_track,
        item.text,
        JSON.stringify(item.replies || []),
        0, 0, 0, 0, 0, 0,
        '',
        analyzed.hook_type,
        JSON.stringify(analyzed.structure),
        JSON.stringify(analyzed.analysis),
        analyzed.viral_score,
        textFingerprint(item.text),
        now,
      );
    }
  }

  // Seed starter gear vault if empty
  const existingGear = db.prepare('SELECT COUNT(*) as c FROM gear_items').get().c;
  if (existingGear === 0) {
    const insertGear = db.prepare(`
      INSERT OR IGNORE INTO gear_items (
        id, name, category, price_range, usage_note, pros, cons, verdict, affiliate_url, product_url, times_promoted, is_builtin, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
    `);
    for (let i = 0; i < BUILTIN_GEAR_STARTERS.length; i++) {
      const g = BUILTIN_GEAR_STARTERS[i];
      insertGear.run(
        deterministicId('gear_bi', g.name),
        g.name, g.category, g.price_range, g.usage_note, g.pros, g.cons, g.verdict, g.affiliate_url, g.product_url, now,
      );
    }
  }
}

/**
 * Loads clearly labeled DEMO analytics (is_demo = 1) so users can test charts & Growth Intelligence
 * before connecting their real Meta Threads API token.
 */
export function loadDemoAnalytics(db) {
  const now = Date.now();
  const isoNow = new Date(now).toISOString();

  const insertSnap = db.prepare(`
    INSERT OR REPLACE INTO account_snapshots (
      id, snapshot_date, followers_count, views_24h, likes_24h, replies_24h, reposts_24h, quotes_24h, posts_count, source, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo', 1, ?)
  `);

  let followers = 340;
  for (let d = 13; d >= 0; d--) {
    const dt = new Date(now - d * 86400_000);
    const dateStr = dt.toISOString().slice(0, 10);
    const spike = d === 5 || d === 2 ? 48 : (d === 9 ? 29 : 14);
    followers += spike;
    const views24h = 2200 + ((14 - d) * 380) + (d === 5 ? 6400 : (d === 2 ? 8900 : 600));
    insertSnap.run(
      deterministicId('snap_demo', dateStr),
      dateStr,
      followers,
      views24h,
      Math.round(views24h * 0.042),
      Math.round(views24h * 0.011),
      Math.round(views24h * 0.008),
      Math.round(views24h * 0.003),
      20 - Math.floor(d * 1.1),
      isoNow,
    );
  }

  const demoPosts = [
    { text: 'Siang: pegang kitab & ngajar santri.\nMalam: buka terminal, ngoding aplikasi rapot, nyolder kabel IEM yang putus sebelah.\n\nTernyata dua dunia ini gak bertabrakan. Malah sama-sama butuh sabar.\n\nAda yang sama, siang "serius", malam tukang ngulik?', views: 18400, likes: 712, replies: 124, reposts: 96, quotes: 21, hour: 20, daysAgo: 2, tag: 'Guru Pesantren' },
    { text: 'Jangan langsung buang earphone/IEM yang mati sebelah.\n\n8 dari 10 kasus di mejaku cuma jack putus atau timah lepas.\nModal solder & jack belasan ribu, suara balik normal.\n\nKalian pernah nyelametin barang rusak sendiri juga?', views: 14200, likes: 540, replies: 88, reposts: 112, quotes: 14, hour: 20, daysAgo: 5, tag: 'DIY Audio' },
    { text: '3 alat tempur di bawah 150 ribu yang justru paling sering kepakai di meja guru:\n1. Stand laptop aluminium\n2. Obeng presisi mini\n3. Multimeter digital ringkas\n\nCatatan minus & linknya aku taruh di balasan pertama biar rapi.', views: 9800, likes: 388, replies: 56, reposts: 67, quotes: 9, hour: 12, daysAgo: 4, tag: 'Alat Tempur Harian' },
    { text: 'Dulu rekap administrasi pondok makan 3 malam.\nSekarang bikin tools web sendiri, 25 menit beres.\nGuru gak harus jadi senior dev, cukup ngerti cara memangkas kerjaan berulang.', views: 11600, likes: 431, replies: 64, reposts: 81, quotes: 11, hour: 6, daysAgo: 6, tag: 'Pesantren Digital' },
    { text: 'Kesalahan pemula pas belajar nyolder:\n1. Solder tanpa pengatur suhu\n2. Pelit flux\n3. Panasin timah dulu, bukan kakinya\n\nBenerin 3 ini, hasil solder langsung mengkilap.', views: 8700, likes: 315, replies: 43, reposts: 74, quotes: 7, hour: 21, daysAgo: 8, tag: 'Solder Pemula' },
    { text: 'Jujur, penonton lebih betah nonton 1080p audio jernih daripada 4K tapi suaranya kresek.\nUpgrade pertama buat video edukasi itu mic dekat mulut, bukan kamera mahal.', views: 7900, likes: 294, replies: 39, reposts: 52, quotes: 6, hour: 12, daysAgo: 7, tag: 'Edit Video' },
    { text: 'Cek dongle DAC budget buat harian: https://example.com/demo-link-di-badan-post (contoh perbandingan reach link di body)', views: 1450, likes: 32, replies: 4, reposts: 3, quotes: 1, hour: 15, daysAgo: 9, tag: 'Audio' },
    { text: 'Cek ombak: kalian tim TWS atau masih setia IEM kabel buat kerja fokus?\nAku masih tim kabel — anti lupa ngecas dan gampang diservis.', views: 6500, likes: 192, replies: 108, reposts: 19, quotes: 16, hour: 20, daysAgo: 3, tag: 'Audio' },
    { text: 'Pengakuan jujur: 70% script yang kubikin gak pernah di-upload.\nCuma dipakai sendiri buat rapihin CSV, bikin soal, dan cek jadwal.\nTapi itu yang paling ngirit waktu.', views: 6200, likes: 245, replies: 37, reposts: 41, quotes: 5, hour: 5, daysAgo: 10, tag: 'Ngoding Santai' },
    { text: 'Upgrade meja kerja paling kerasa bukan keyboard RGB, tapi lampu meja yang cahayanya nyaman & gak mantul layar.', views: 5400, likes: 208, replies: 29, reposts: 33, quotes: 4, hour: 12, daysAgo: 11, tag: 'Setup Meja Kerja' },
    { text: 'Jangan asal beli USB hub murah kalau sering colok harddisk data penting. Arus gak stabil bikin file corrupt di tengah copy.', views: 7100, likes: 263, replies: 47, reposts: 58, quotes: 6, hour: 6, daysAgo: 12, tag: 'Alat Tempur Harian' },
    { text: 'Kalian lebih fokus ngulik pagi habis subuh atau malam di atas jam 9?', views: 4300, likes: 138, replies: 82, reposts: 9, quotes: 7, hour: 21, daysAgo: 1, tag: 'Meja Ngulik' },
  ];

  const insertPost = db.prepare(`
    INSERT OR REPLACE INTO my_threads_posts (
      id, threads_media_id, text, media_type, permalink, topic_tag, pillar, content_track, hook_type,
      posted_at, views, likes, replies_count, reposts, quotes, shares,
      engagement_rate, conversation_score, char_count, has_link_in_body, source, is_demo, last_synced_at
    ) VALUES (?, ?, ?, 'TEXT_POST', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo', 1, ?)
  `);

  for (let i = 0; i < demoPosts.length; i++) {
    const p = demoPosts[i];
    const dt = new Date(now - p.daysAgo * 86400_000);
    // set WIB hour -> UTC hour (-7)
    dt.setUTCHours((p.hour - 7 + 24) % 24, 15, 0, 0);
    const stats = charStats(p.text);
    const m = calculateMetrics({ views: p.views, likes: p.likes, replies: p.replies, reposts: p.reposts, quotes: p.quotes });
    const hasLink = extractUrls(p.text).length > 0;
    const pillar = detectPillar(p.text);
    const track = (hasLink || (pillar === 'alat_tempur' && /link|alat tempur|cek /i.test(p.text))) ? 'affiliate' : 'organic';
    insertPost.run(
      deterministicId('mp_demo', `demo_${i}`),
      `demo_media_${i}`,
      p.text,
      p.tag,
      pillar,
      track,
      detectHookType(p.text),
      dt.toISOString(),
      p.views,
      p.likes,
      p.replies,
      p.reposts,
      p.quotes,
      Math.round(p.reposts * 0.4),
      m.er,
      m.conversationScore,
      stats.codePoints,
      hasLink ? 1 : 0,
      isoNow,
    );
  }

  return { snapshots: 14, posts: demoPosts.length };
}

export function clearDemoAnalytics(db) {
  const s = db.prepare('DELETE FROM account_snapshots WHERE is_demo = 1').run().changes;
  const p = db.prepare('DELETE FROM my_threads_posts WHERE is_demo = 1').run().changes;
  return { deletedSnapshots: s, deletedPosts: p };
}
