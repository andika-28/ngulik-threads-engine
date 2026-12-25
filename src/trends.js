import { validateTopicTag, detectPillar } from './analyzer.js';

const CACHE_TTL_MS = 15 * 60_000;
let cache = {
  googleDaily: { at: 0, items: [], status: 'idle' },
  nicheNews: { at: 0, items: [], status: 'idle' },
};

const ID_NOISE_WORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'untuk', 'dengan', 'pada', 'adalah',
  'jadi', 'bisa', 'juga', 'tapi', 'kalau', 'karena', 'oleh', 'akan', 'lebih', 'atau',
  'saat', 'dalam', 'sebagai', 'hingga', 'atas', 'tanpa', 'soal', 'kata', 'cara', 'baru',
  'bikin', 'buat', 'tahun', 'hari', 'bulan', 'minggu', '2025', '2026', '2027', 'com', 'news',
]);

function decodeXml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXml(m[1]) : '';
}

function parseTrafficNumber(raw) {
  const s = String(raw || '').toUpperCase().replace(/[,+\s]/g, '');
  const m = s.match(/([\d.]+)([KM]?)/);
  if (!m) return 0;
  let n = parseFloat(m[1]);
  if (Number.isNaN(n)) return 0;
  if (m[2] === 'M') n *= 1_000_000;
  else if (m[2] === 'K') n *= 1_000;
  return Math.round(n);
}

function extractKeywords(text, primary = '') {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00C0-\u024F\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !ID_NOISE_WORDS.has(w));
  const unique = [];
  const pLow = String(primary || '').toLowerCase();
  for (const w of tokens) {
    if (pLow.includes(w) || unique.includes(w)) continue;
    unique.push(w);
    if (unique.length >= 4) break;
  }
  return unique;
}

function safeTopicTag(raw, fallback = 'Guru Pesantren') {
  const clean = String(raw || '').replace(/[#.,:&/\\!?()"'\[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
  const words = clean.split(' ').slice(0, 3).join(' ');
  const res = validateTopicTag(words || fallback);
  return res.value || fallback;
}

function personaFitScore(text) {
  const lower = String(text || '').toLowerCase();
  let score = 0;
  if (/\b(pesantren|santri|guru|madrasah|ustadz|kitab|kurikulum|pendidikan|sekolah|ramadhan|islam|idul|isra|maulid|rapot|hafalan|ngajar)\b/.test(lower)) score += 32;
  if (/\b(ai|coding|ngoding|koding|programmer|software|aplikasi|web|tech|teknologi|digital|laptop|server|api|otomasi|script|windows|linux)\b/.test(lower)) score += 28;
  if (/\b(audio|iem|earphone|headphone|mic|mikrofon|speaker|solder|kabel|gadget|edit|video|konten|kamera|setup|meja kerja|produktivitas)\b/.test(lower)) score += 28;
  if (/\b(tahun baru|libur|akhir tahun|hemat|budget|rekomendasi|tips|cuaca|hujan|listrik|baterai)\b/.test(lower)) score += 14;
  return Math.min(35, score);
}

export function getHijriParts(date) {
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const parts = {};
    for (const p of fmt.formatToParts(date)) parts[p.type] = p.value;
    const monthNames = [
      '', 'Muharram', 'Safar', 'Rabiul Awal', 'Rabiul Akhir', 'Jumadil Awal', 'Jumadil Akhir',
      'Rajab', 'Sya\'ban', 'Ramadhan', 'Syawal', 'Dzulqa\'dah', 'Dzulhijjah',
    ];
    const m = Number(parts.month || 1);
    return {
      day: Number(parts.day || 1),
      month: m,
      monthName: monthNames[m] || String(m),
      year: Number(parts.year || 1448),
      label: `${Number(parts.day || 1)} ${monthNames[m] || m} ${parts.year} H`,
    };
  } catch {
    return { day: 1, month: 1, monthName: '-', year: 1448, label: '-' };
  }
}

const GREGORIAN_MOMENTS = [
  { month: 1, day: 1, title: 'Tahun Baru Masehi & Resolusi Setup', pillar: 'pesantren_tech', tag: 'Resolusi Tahun Baru', kw: 'resolusi tahun baru guru', sec: ['setup meja kerja', 'produktivitas', 'target ngoding'], intent: 'Refleksi awal tahun & rencana alat tempur hemat', angle: 'Target realistis guru pesantren: 1 aplikasi kecil selesai + meja ngulik lebih rapi daripada belanja impulsif.' },
  { month: 1, day: 5, title: 'Awal Semester Genap & Rapikan Perangkat Ajar', pillar: 'ngoding_otomasi', tag: 'Semester Baru', kw: 'persiapan semester genap', sec: ['workflow guru', 'administrasi sekolah', 'template ajar'], intent: 'Persiapan kerja mengajar lebih ringan di awal semester', angle: 'Trik rapihin file perangkat ajar & skrip kecil sebelum kesibukan semester genap mulai.' },
  { month: 1, day: 31, title: 'Harlah NU & Peran Teknologi di Pesantren', pillar: 'pesantren_tech', tag: 'Pesantren Digital', kw: 'harlah NU teknologi pesantren', sec: ['santri digital', 'inovasi pendidikan', 'guru kreatif'], intent: 'Diskusi tradisi keilmuan pesantren bertemu teknologi modern', angle: 'Merawat tradisi kitab kuning sambil membangun sistem administrasi & media belajar modern.' },
  { month: 5, day: 2, title: 'Hari Pendidikan Nasional (Hardiknas)', pillar: 'pesantren_tech', tag: 'Hardiknas', kw: 'hari pendidikan nasional teknologi', sec: ['guru inovatif', 'media pembelajaran', 'pesantren'], intent: 'Refleksi pendidikan Indonesia & efisiensi guru', angle: 'Guru tidak butuh sistem paling mahal — butuh tools sederhana yang menghemat waktu.' },
  { month: 8, day: 17, title: 'HUT RI: Merdeka dari Kerja Manual Berulang', pillar: 'ngoding_otomasi', tag: 'HUT RI', kw: 'otomasi kerja guru indonesia', sec: ['digitalisasi sekolah', 'efisiensi kerja', 'tech lokal'], intent: 'Peringatan 17 Agustus dengan sudut pandang teknologi praktis', angle: 'Cerita kecil bagaimana script sederhana memerdekakan guru dari rekap manual 3 malam.' },
  { month: 10, day: 22, title: 'Hari Santri Nasional × Kreator Teknologi', pillar: 'pesantren_tech', tag: 'Hari Santri', kw: 'hari santri nasional teknologi', sec: ['santri ngoding', 'pesantren digital', 'karya santri'], intent: 'Kebanggaan & cerita santri/guru berkarya di bidang tech & audio', angle: 'Siang ngaji kitab, malam ngoding & nyolder: wajah baru literasi digital di lingkungan pesantren.' },
  { month: 11, day: 25, title: 'Hari Guru Nasional & Isi Tas Tempur Guru', pillar: 'pesantren_tech', tag: 'Hari Guru', kw: 'hari guru nasional alat kerja', sec: ['isi tas guru', 'produktif mengajar', 'laptop budget'], intent: 'Apresiasi guru & cerita alat kerja harian yang paling membantu', angle: 'Bukan kado mahal, 3 alat kecil di tas guru yang paling menyelamatkan jadwal mengajar setiap hari.' },
  { month: 12, day: 22, title: 'Hari Ibu & Belajar Sabar dalam Mengajar', pillar: 'diskusi_santai', tag: 'Hari Ibu', kw: 'refleksi hari ibu guru', sec: ['keteladanan', 'pesan hangat', 'cerita santri'], intent: 'Refleksi emosional hangat yang mudah di-repost & dikomentari', angle: 'Kesabaran seorang ibu itu mirip guru terbaik: teliti, konsisten, dan tetap hangat meski capek.' },
  { month: 12, day: 28, title: 'Refleksi Akhir Tahun: Alat & Kebiasaan Terbaik', pillar: 'diskusi_santai', tag: 'Refleksi Akhir Tahun', kw: 'refleksi akhir tahun setup', sec: ['evaluasi 2026', 'gear terbaik', 'ngulik'], intent: 'Ringkasan pencapaian & alat tempur paling kepakai sepanjang tahun', angle: 'Dari semua yang dibeli dan dikulik tahun ini, 3 kebiasaan & alat murah ini yang paling gak pernah nyesel.' },
  { month: 12, day: 29, title: 'Libur Semester & Bagi Rapot Tanpa Begadang', pillar: 'ngoding_otomasi', tag: 'Bagi Rapot', kw: 'otomasi rapot libur semester', sec: ['rekap nilai', 'web sekolah', 'guru pesantren'], intent: 'Solusi praktis guru saat musim bagi rapot & libur semester', angle: 'Waktu libur semester paling pas buat beresin template & bikin sistem rapot biar tahun depan gak begadang.' },
];

const HIJRI_MOMENTS = [
  { month: 7, day: 27, title: 'Isra Mi\'raj: Disiplin Waktu Shalat & Fokus Kerja', pillar: 'pesantren_tech', tag: 'Isra Miraj', kw: 'isra miraj refleksi guru', sec: ['hikmah isra miraj', 'disiplin waktu', 'santri'], intent: 'Momen keagamaan besar dengan pesan produktivitas & ketenangan', angle: 'Pelajaran paling praktis dari ritme shalat: jeda sejenak di tengah ngoding/ngajar justru bikin solusi lebih cepat ketemu.' },
  { month: 8, day: 15, title: 'Nisfu Sya\'ban: Evaluasi Rutinitas Menjelang Ramadhan', pillar: 'pesantren_tech', tag: 'Nisfu Syaban', kw: 'nisfu syaban persiapan ramadhan', sec: ['jadwal pondok', 'produktivitas islami', 'guru'], intent: 'Persiapan mental, jadwal, dan perangkat konten dakwah menjelang Ramadhan', angle: 'Checklist kecil merapikan file audio, jadwal ngajar & konten edukasi sebelum Ramadhan tiba.' },
  { month: 9, day: 1, title: 'Marhaban Ramadhan: Setup Rekaman Kajian Rumahan', pillar: 'ngedit_konten', tag: 'Ramadhan', kw: 'setup rekaman kajian ramadhan', sec: ['mic murah', 'edit audio', 'dakwah digital'], intent: 'Kebutuhan tinggi konten dakwah & audio jernih saat bulan puasa', angle: 'Mau bikin rekaman kultum/kajian jernih di ruang sempit? Fokus mic dekat mulut & redam gema pakai bantal dulu.' },
  { month: 9, day: 17, title: 'Nuzulul Quran: Audio Nyaman untuk Murojaah & Kajian', pillar: 'nyolder_audio', tag: 'Nuzulul Quran', kw: 'earphone nyaman dengar kajian', sec: ['iem budget', 'audio jernih', 'murojaah'], intent: 'Rekomendasi kenyamanan audio untuk mendengar tilawah & kajian', angle: 'Tips memilih eartips & earphone yang nyaman dipakai lama untuk dengar murojaah tanpa bikin telinga cepat lelah.' },
  { month: 10, day: 1, title: 'Idul Fitri: Rehat dari Layar & Rawat Silaturahmi', pillar: 'diskusi_santai', tag: 'Idul Fitri', kw: 'idul fitri rehat digital', sec: ['lebaran santri', 'detoks layar', 'keluarga'], intent: 'Ucapan hangat & refleksi manusiawi saat Hari Raya', angle: 'Laptop boleh ditutup beberapa hari, solder dimatikan. Saatnya fokus ngobrol langsung tanpa notifikasi.' },
  { month: 1, day: 1, title: 'Tahun Baru Hijriyah: Hijrah ke Alur Kerja Lebih Rapi', pillar: 'pesantren_tech', tag: 'Tahun Baru Islam', kw: 'tahun baru hijriyah produktif', sec: ['1 muharram', 'kebiasaan baik', 'santri'], intent: 'Refleksi hijrah menuju kebiasaan kerja & ibadah yang seimbang', angle: 'Hijrah kecil tahun ini: berhenti menumpuk proyek setengah jadi, fokus 1 hal kecil sampai tuntas.' },
  { month: 3, day: 12, title: 'Maulid Nabi: Keteladanan Mengajar dengan Lembut', pillar: 'pesantren_tech', tag: 'Maulid Nabi', kw: 'maulid nabi metode mengajar', sec: ['guru teladan', 'pesantren', 'edukasi'], intent: 'Refleksi adab & metode pengajaran hangat di era digital', angle: 'Teknologi membantu kecepatan, tapi kelembutan & keteladanan guru tetap tak tergantikan.' },
  { month: 12, day: 10, title: 'Idul Adha: Berbagi Ilmu & Skill Praktis Tanpa Pelit', pillar: 'diskusi_santai', tag: 'Idul Adha', kw: 'idul adha berbagi ilmu', sec: ['qurban', 'pesantren', 'kolaborasi'], intent: 'Refleksi semangat berbagi skill & manfaat nyata', angle: 'Bentuk berbagi paling awet di dunia tech: dokumentasi yang jelas & ilmu praktis yang bisa ditiru orang lain.' },
];

export function getUpcomingMoments(startDateStr = '', daysAhead = 21) {
  const base = (startDateStr && /^\d{4}-\d{2}-\d{2}$/.test(startDateStr))
    ? new Date(`${startDateStr}T00:00:00+07:00`)
    : new Date(Date.now());
  const baseDayMs = Date.UTC(
    Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric' }).format(base)),
    Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', month: '2-digit' }).format(base)) - 1,
    Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', day: '2-digit' }).format(base)),
  );

  const found = [];
  const seen = new Set();

  for (let offset = -2; offset <= daysAhead; offset++) {
    const dt = new Date(baseDayMs + offset * 86400_000);
    const gm = dt.getUTCMonth() + 1;
    const gd = dt.getUTCDate();
    const dateLabel = dt.toISOString().slice(0, 10);
    const hijri = getHijriParts(dt);

    for (const m of GREGORIAN_MOMENTS) {
      if (m.month === gm && m.day === gd && !seen.has(m.title)) {
        seen.add(m.title);
        const timingBonus = offset >= 0 && offset <= 7 ? 20 : (offset < 0 ? 12 : 14);
        found.push({
          id: `cal_g_${m.month}_${m.day}`,
          source: 'calendar',
          source_label: 'Hari Besar / Momen',
          title: m.title,
          pillar: m.pillar,
          content_track: 'organic',
          date_label: dateLabel,
          countdown_label: offset === 0 ? 'Hari Ini' : (offset > 0 ? `H-${offset}` : `H+${Math.abs(offset)}`),
          offset_days: offset,
          traffic_label: 'Momen Nasional',
          viral_score: Math.min(98, 72 + timingBonus),
          score_breakdown: {
            momentum: offset >= 0 && offset <= 7 ? 24 : 18,
            persona_fit: 26,
            discussion: 20,
            timing: timingBonus,
          },
          seo: {
            topic_tag: safeTopicTag(m.tag),
            primary_keyword: m.kw,
            secondary_keywords: m.sec,
            search_intent: m.intent,
          },
          hook_angle: m.angle,
          sample_hook: `${m.title}: ${m.angle}`,
          source_url: '',
        });
      }
    }

    for (const h of HIJRI_MOMENTS) {
      if (h.month === hijri.month && h.day === hijri.day && !seen.has(h.title)) {
        seen.add(h.title);
        const timingBonus = offset >= 0 && offset <= 7 ? 22 : (offset < 0 ? 13 : 16);
        found.push({
          id: `cal_h_${h.month}_${h.day}`,
          source: 'calendar',
          source_label: `Kalender Islam (${hijri.day} ${hijri.monthName})`,
          title: h.title,
          pillar: h.pillar,
          content_track: 'organic',
          date_label: dateLabel,
          countdown_label: offset === 0 ? 'Hari Ini' : (offset > 0 ? `H-${offset}` : `H+${Math.abs(offset)}`),
          offset_days: offset,
          traffic_label: hijri.label,
          viral_score: Math.min(99, 75 + timingBonus),
          score_breakdown: {
            momentum: offset >= 0 && offset <= 10 ? 25 : 19,
            persona_fit: 28,
            discussion: 21,
            timing: timingBonus,
          },
          seo: {
            topic_tag: safeTopicTag(h.tag),
            primary_keyword: h.kw,
            secondary_keywords: h.sec,
            search_intent: h.intent,
          },
          hook_angle: h.angle,
          sample_hook: `${h.title} — ${h.angle}`,
          source_url: '',
        });
      }
    }
  }

  return found.sort((a, b) => Math.abs(a.offset_days) - Math.abs(b.offset_days));
}

export async function fetchGoogleTrendsId({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cache.googleDaily.items.length && now - cache.googleDaily.at < CACHE_TTL_MS) {
    return cache.googleDaily;
  }
  try {
    const res = await fetch('https://trends.google.com/trending/rss?geo=ID', {
      headers: { 'User-Agent': 'NgulikThreads/1.0 (+public-rss)', Accept: 'application/rss+xml, text/xml' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const rawItems = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);
    const items = rawItems.slice(0, 12).map((block, idx) => {
      const title = extractTag(block, 'title');
      const trafficStr = extractTag(block, 'ht:approx_traffic') || 'Trending';
      const trafficNum = parseTrafficNumber(trafficStr);
      const newsTitle = extractTag(block, 'ht:news_item_title');
      const link = extractTag(block, 'ht:news_item_url') || extractTag(block, 'link');
      const combined = `${title} ${newsTitle}`;
      const fit = personaFitScore(combined);
      const isDirectFit = fit >= 24;
      const momentum = trafficNum >= 50000 ? 28 : (trafficNum >= 10000 ? 24 : (trafficNum >= 1000 ? 20 : 16));
      const viralScore = Math.min(96, 40 + momentum + Math.round(fit * 0.75) + (newsTitle ? 8 : 4));
      const pillar = isDirectFit ? detectPillar(combined) : 'diskusi_santai';
      const angle = isDirectFit
        ? `Angkat topik "${title}" dengan sudut pandang nyata dari pengalaman guru pesantren yang juga ngulik teknologi/audio.`
        : `Trend umum (${trafficStr}) — kaitkan secara ringan & jujur dengan rutinitas meja kerja / santri / tips perawatan alat (hindari memaksakan clickbait).`;

      return {
        id: `gt_${idx}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}`,
        source: 'google_trend',
        source_label: 'Google Trends ID',
        title,
        pillar,
        content_track: 'organic',
        date_label: new Date().toISOString().slice(0, 10),
        countdown_label: isDirectFit ? 'Cocok Niche' : 'Trend Umum',
        traffic_label: trafficStr,
        traffic_num: trafficNum,
        viral_score: viralScore,
        score_breakdown: {
          momentum,
          persona_fit: fit,
          discussion: 18,
          timing: 15,
        },
        seo: {
          topic_tag: safeTopicTag(title, 'Trend Hari Ini'),
          primary_keyword: title.toLowerCase(),
          secondary_keywords: extractKeywords(`${newsTitle} guru pesantren tech`, title),
          search_intent: newsTitle ? `Ramai dicari terkait: ${newsTitle.slice(0, 80)}` : 'Lonjakan pencarian Google Indonesia hari ini',
        },
        hook_angle: angle,
        sample_hook: isDirectFit
          ? `Lagi ramai soal ${title} — ternyata dari sudut pandang meja kerja guru pesantren, ada 1 hal praktis yang sering kelewat.`
          : `Lagi ramai di pencarian soal "${title}" (${trafficStr}). Versi santai dari meja ngulik: bagaimana dampaknya buat rutinitas harian kita?`,
        source_url: link,
        news_context: newsTitle,
        is_direct_fit: isDirectFit,
      };
    });

    items.sort((a, b) => (b.is_direct_fit - a.is_direct_fit) || (b.viral_score - a.viral_score));
    cache.googleDaily = { at: now, items, status: 'ok' };
    return cache.googleDaily;
  } catch (err) {
    return { at: now, items: cache.googleDaily.items || [], status: `error:${err.message}` };
  }
}

export async function fetchNicheNewsId({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cache.nicheNews.items.length && now - cache.nicheNews.at < CACHE_TTL_MS) {
    return cache.nicheNews;
  }
  const queries = [
    { key: 'tech', q: '(AI OR coding OR programmer OR earphone OR IEM OR mikrofon OR laptop OR gadget) when:7d', defaultPillar: 'ngoding_otomasi' },
    { key: 'edu', q: '(pesantren OR santri OR guru OR madrasah OR pendidikan) when:7d', defaultPillar: 'pesantren_tech' },
  ];
  const collected = [];
  let okCount = 0;

  for (const grp of queries) {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(grp.q)}&hl=id&gl=ID&ceid=ID:id`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'NgulikThreads/1.0 (+public-rss)' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      okCount++;
      const xml = await res.text();
      const rawItems = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]).slice(0, 6);
      for (let i = 0; i < rawItems.length; i++) {
        const block = rawItems[i];
        const rawTitle = extractTag(block, 'title');
        const splitIdx = rawTitle.lastIndexOf(' - ');
        const cleanTitle = splitIdx > 15 ? rawTitle.slice(0, splitIdx).trim() : rawTitle;
        const sourceName = splitIdx > 15 ? rawTitle.slice(splitIdx + 3).trim() : 'Google News ID';
        const link = extractTag(block, 'link');
        const fit = personaFitScore(cleanTitle);
        const pillar = detectPillar(cleanTitle) || grp.defaultPillar;
        const secKw = extractKeywords(cleanTitle);
        const primaryKw = secKw.slice(0, 2).join(' ') || (grp.key === 'tech' ? 'teknologi harian' : 'guru pesantren');
        const viralScore = Math.min(93, 52 + Math.round(fit * 0.75) + (i < 2 ? 12 : 6));

        collected.push({
          id: `gn_${grp.key}_${i}_${primaryKw.replace(/[^a-z0-9]+/g, '_').slice(0, 18)}`,
          source: 'niche_news',
          source_label: `Berita Trend (${sourceName.slice(0, 20)})`,
          title: cleanTitle,
          pillar,
          content_track: 'organic',
          date_label: new Date().toISOString().slice(0, 10),
          countdown_label: '7 Hari Terakhir',
          traffic_label: 'Google News ID',
          viral_score: viralScore,
          score_breakdown: {
            momentum: i < 2 ? 22 : 17,
            persona_fit: Math.max(fit, 18),
            discussion: 20,
            timing: 18,
          },
          seo: {
            topic_tag: safeTopicTag(primaryKw, grp.key === 'tech' ? 'Tech Harian' : 'Guru Pesantren'),
            primary_keyword: primaryKw,
            secondary_keywords: secKw.slice(0, 4),
            search_intent: `Membahas berita hangat minggu ini dari perspektif praktisi lapangan`,
          },
          hook_angle: `Tanggapi isu "${cleanTitle.slice(0, 70)}" secara hangat, objektif, dan hubungkan dengan pengalaman nyata di meja ngulik/pesantren.`,
          sample_hook: `Baru baca kabar soal "${cleanTitle.slice(0, 72)}" — kalau dilihat dari pengalaman di lapangan, menurutku ada 1 poin penting yang jarang dibahas.`,
          source_url: link,
        });
      }
    } catch {
      // continue to next query
    }
  }

  collected.sort((a, b) => b.viral_score - a.viral_score);
  const dedup = [];
  const seenTitles = new Set();
  for (const item of collected) {
    const key = item.title.toLowerCase().slice(0, 35);
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    dedup.push(item);
  }
  cache.nicheNews = { at: now, items: dedup.slice(0, 8), status: okCount > 0 ? 'ok' : 'error' };
  return cache.nicheNews;
}

const EVERGREEN_TOPICS = [
  {
    id: 'ev_1',
    title: 'Kontras Dua Dunia: Siang Pegang Kitab, Malam Ngoding & Nyolder',
    pillar: 'pesantren_tech',
    viral_score: 91,
    seo: {
      topic_tag: 'Guru Pesantren',
      primary_keyword: 'guru pesantren ngoding',
      secondary_keywords: ['santri digital', 'nyolder malam', 'meja kerja guru'],
      search_intent: 'Pencari cerita unik lintas profesi yang relatable & mudah di-follow',
    },
    hook_angle: 'Gunakan kontras pagi/siang vs malam dalam 2 baris pertama, lalu tutup dengan pertanyaan ke audiens.',
  },
  {
    id: 'ev_2',
    title: 'Jangan Buang IEM / Earphone Mati Sebelah (Cek Solder Dulu)',
    pillar: 'nyolder_audio',
    viral_score: 89,
    seo: {
      topic_tag: 'DIY Audio',
      primary_keyword: 'servis earphone mati sebelah',
      secondary_keywords: ['solder kabel iem', 'jack 3.5mm', 'audio budget'],
      search_intent: 'Solusi hemat memperbaiki earphone rusak tanpa beli baru',
    },
    hook_angle: 'Mulai dengan larangan ringan "Jangan langsung buang...", tunjukkan angka & hasil nyalanya kembali.',
  },
  {
    id: 'ev_3',
    title: 'Audio Jernih > Kamera 4K untuk Video Edukasi & Dakwah',
    pillar: 'ngedit_konten',
    viral_score: 86,
    seo: {
      topic_tag: 'Edit Video',
      primary_keyword: 'tips audio video jernih',
      secondary_keywords: ['mic murah konten', 'rekam ruang sempit', 'konten edukasi'],
      search_intent: 'Cara murah meningkatkan kualitas video dengan fokus suara',
    },
    hook_angle: 'Bandingkan video 1080p audio bening vs 4K suara kresek — penonton langsung setuju & save.',
  },
  {
    id: 'ev_4',
    title: '3 Script Kecil yang Menghemat Jam Kerja Guru Setiap Minggu',
    pillar: 'ngoding_otomasi',
    viral_score: 85,
    seo: {
      topic_tag: 'Ngoding Santai',
      primary_keyword: 'otomasi pekerjaan guru',
      secondary_keywords: ['rekap nilai otomatis', 'tools guru', 'belajar coding pemula'],
      search_intent: 'Ide otomasi sederhana yang realistis untuk pekerja non-IT / pendidik',
    },
    hook_angle: 'Tekankan bahwa "tools receh pribadi" jauh lebih terasa manfaatnya dibanding framework rumit.',
  },
];

export async function getWeeklyTopicRecommendations({ startDateStr = '', forceRefresh = false } = {}) {
  const [googleDaily, nicheNews] = await Promise.all([
    fetchGoogleTrendsId({ forceRefresh }),
    fetchNicheNewsId({ forceRefresh }),
  ]);
  const calendar = getUpcomingMoments(startDateStr, 21);

  const evergreen = EVERGREEN_TOPICS.map((e) => ({
    ...e,
    source: 'evergreen',
    source_label: 'Topik Andalan Persona',
    content_track: 'organic',
    date_label: startDateStr || new Date().toISOString().slice(0, 10),
    countdown_label: 'Evergreen',
    traffic_label: 'Stabil Tinggi',
    score_breakdown: { momentum: 18, persona_fit: 30, discussion: 22, timing: 18 },
    sample_hook: e.title,
    source_url: '',
  }));

  // Take balanced mix: upcoming moments + niche news + top Google Trends ID + evergreen
  const combined = [
    ...calendar.slice(0, 5),
    ...nicheNews.items.slice(0, 5),
    ...googleDaily.items.slice(0, 5),
    ...evergreen,
  ].sort((a, b) => b.viral_score - a.viral_score);

  const hijriToday = getHijriParts(new Date());

  return {
    topics: combined,
    meta: {
      hijri_today: hijriToday.label,
      calendar_count: calendar.length,
      google_trends_count: googleDaily.items.length,
      google_trends_status: googleDaily.status,
      niche_news_count: nicheNews.items.length,
      niche_news_status: nicheNews.status,
      evergreen_count: evergreen.length,
      fetched_at: new Date().toISOString(),
    },
  };
}
