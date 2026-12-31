import crypto from 'node:crypto';

export const HOOK_LABELS = {
  kontras_identitas: 'Kontras Identitas',
  pengakuan_jujur: 'Pengakuan Jujur',
  list_angka: 'List / Angka Spesifik',
  anti_hype: 'Anti-Hype / Jangan Beli',
  masalah_solusi: 'Masalah → Solusi',
  cerita_pendek: 'Cerita Singkat',
  unpopular_opinion: 'Opini / Hot Take Sehat',
  rekomendasi_jujur: 'Rekomendasi + Minus Jujur',
  pertanyaan_terbuka: 'Pertanyaan Pemantik',
  before_after: 'Before → After',
};

export const PILLAR_LABELS = {
  pesantren_tech: 'Pesantren × Tech',
  ngoding_otomasi: 'Ngoding & Otomasi',
  nyolder_audio: 'Nyolder & Audio',
  ngedit_konten: 'Ngedit & Produksi',
  alat_tempur: 'Alat Tempur Harian',
  diskusi_santai: 'Diskusi & Hot Take',
};

const ID_STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'untuk', 'dengan', 'pada', 'adalah',
  'jadi', 'bisa', 'juga', 'tapi', 'kalau', 'kalo', 'aja', 'saja', 'ada', 'gak', 'nggak',
  'tidak', 'udah', 'sudah', 'lagi', 'akan', 'buat', 'bikin', 'sama', 'atau', 'karena',
  'cuma', 'hanya', 'banget', 'bgt', 'nih', 'sih', 'kok', 'deh', 'ya', 'dong', 'kan',
  'gue', 'gw', 'aku', 'saya', 'kamu', 'kalian', 'kita', 'nya', 'lebih', 'paling', 'sangat',
  'saat', 'waktu', 'dalam', 'terus', 'lalu', 'sampai', 'biar', 'agar', 'supaya', 'oleh',
  'masih', 'belum', 'pern', 'pernah', 'sekarang', 'hari', 'orang', 'hal', 'satu', 'dua',
]);

export function utf8ByteLength(str) {
  return Buffer.byteLength(String(str || ''), 'utf8');
}

export function charStats(text) {
  const s = String(text || '');
  const codePoints = Array.from(s).length;
  const utf8Bytes = utf8ByteLength(s);
  const lines = s.split(/\r?\n/).length;
  const nonEmptyLines = s.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
  const urls = extractUrls(s);
  return {
    codePoints,
    utf8Bytes,
    limit: 500,
    isOverLimit: utf8Bytes > 500,
    lines,
    nonEmptyLines,
    urlCount: urls.length,
    urls,
  };
}

export function extractUrls(text) {
  const matches = String(text || '').match(/https?:\/\/[^\s<>"{}|\\^`\[\]]+/gi);
  if (!matches) return [];
  return [...new Set(matches.map((u) => u.replace(/[.,;!?)]+$/, '')))];
}

export function validateTopicTag(tag) {
  const clean = String(tag || '').trim().replace(/^#+/, '');
  if (!clean) return { valid: true, value: '', error: '' };
  if (clean.length > 50) {
    return { valid: false, value: clean.slice(0, 50), error: 'Topic tag maksimal 50 karakter.' };
  }
  if (clean.includes('.') || clean.includes('&')) {
    return {
      valid: false,
      value: clean.replace(/[.&]/g, ' ').replace(/\s+/g, ' ').trim(),
      error: 'Topic tag Threads tidak boleh mengandung titik (.) atau tanda ampersand (&).',
    };
  }
  return { valid: true, value: clean, error: '' };
}

export function detectHookType(text) {
  const s = String(text || '').trim();
  const firstLine = (s.split(/\r?\n/).find((l) => l.trim()) || s).toLowerCase();
  const lower = s.toLowerCase();

  if (/\b(jangan|stop|gak usah|nggak usah|batal beli|overrated|jangan asal)\b/.test(firstLine)) {
    return 'anti_hype';
  }
  if (/\b(siang|pagi)\b.*\b(malam|malem|subuh)\b|\b(guru pesantren|santri|ustadz|pondok)\b.*\b(ngoding|solder|audio|edit|server|koding)\b/.test(lower)) {
    return 'kontras_identitas';
  }
  if (/\b(dulu|awalnya|sebelumnya)\b.*\b(sekarang|akhirnya|ternyata|kini)\b/.test(lower)) {
    return 'before_after';
  }
  if (/\b(jujur|ngaku|pengakuan|kesalahan|nyesel|baru sadar|ternyata selama ini)\b/.test(firstLine)) {
    return 'pengakuan_jujur';
  }
  if (/\b(unpopular opinion|opini|menurutku|menurut saya|kayaknya cuma aku|kontroversial|bilang gini)\b/.test(firstLine)) {
    return 'unpopular_opinion';
  }
  if (/^\s*\d+\s+(alat|barang|tools?|tips|trik|kesalahan|alasan|hal|rekomendasi|app|gear|rekom)\b/.test(firstLine) || (s.match(/(^|\n)\s*(\d+[.)]|[-•])\s+/g) || []).length >= 2) {
    return 'list_angka';
  }
  if (/\b(minus|kekurangan|kelebihan|worth it|rekomendasi|review)\b/.test(lower) && /\b(rp|rb|ribu|juta|budget|harga)\b/.test(lower)) {
    return 'rekomendasi_jujur';
  }
  if (firstLine.endsWith('?') || /\b(kalian tim|gimana menurut|ada yang sama|mending mana|pilihan kalian)\b/.test(firstLine)) {
    return 'pertanyaan_terbuka';
  }
  if (/\b(masalah|capek|ribet|sering|error|rusak|noise|putus|lemot)\b/.test(firstLine) && /\b(solusi|caranya|trik|coba|akhirnya|bisa beres|tips)\b/.test(lower)) {
    return 'masalah_solusi';
  }
  return 'cerita_pendek';
}

export function detectPillar(text) {
  const lower = String(text || '').toLowerCase();
  const scores = {
    pesantren_tech: 0,
    ngoding_otomasi: 0,
    nyolder_audio: 0,
    ngedit_konten: 0,
    alat_tempur: 0,
    diskusi_santai: 0,
  };

  const matchCount = (regex) => (lower.match(regex) || []).length;

  scores.pesantren_tech += matchCount(/\b(pesantren|pondok|santri|kitab|madrasah|ngajar|rapot|kurikulum|ustadz|kelas|guru)\b/g) * 2;
  scores.ngoding_otomasi += matchCount(/\b(ngoding|koding|coding|script|api|database|node|python|web|aplikasi|bug|debug|otomasi|server|vps|git|ai|deploy|localhost)\b/g) * 2;
  scores.nyolder_audio += matchCount(/\b(solder|nyolder|timah|flux|pcb|kabel|iem|earphone|headphone|dac|ampli|amp|speaker|multimeter|audio|jack|tuning|noise|freq|eq)\b/g) * 2;
  scores.ngedit_konten += matchCount(/\b(ngedit|edit|capcut|premiere|davinci|remotion|video|render|timeline|mic|rekam|audio|voice|podcast|caption|konten|warna|grading)\b/g) * 2;
  scores.alat_tempur += matchCount(/\b(alat tempur|rekomendasi|worth it|budget|murah|under|rp|ribu|rb|harga|checkout|link|keyboard|mouse|hub|stand|lampu|meja kerja|review|minus)\b/g) * 2;
  scores.diskusi_santai += matchCount(/\b(tim mana|mending|menurut kalian|setuju gak|gimana|opini|share dong|spill|kalian pakai)\b/g) * 1.5;

  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (sorted[0][1] <= 0) return 'diskusi_santai';
  return sorted[0][0];
}

export function detectContentTrack({ text = '', pillar = '', gearId = '', mode = '', replies = [] } = {}) {
  if (gearId || mode === 'gear_review' || mode === 'affiliate') return 'affiliate';
  if (mode === 'organic' || mode === 'follower') return 'organic';
  const combined = `${text}\n${Array.isArray(replies) ? replies.join('\n') : ''}`.toLowerCase();
  const hasAffUrl = /shopee|tokopedia|s\.shopee|tokopedia\.link|affiliate|bit\.ly|s\.id/.test(combined);
  if (hasAffUrl) return 'affiliate';
  if (pillar === 'alat_tempur' && /\b(link|checkout|review jujur|rekomendasi|under|ribu|rp|worth it|beli)\b/.test(combined)) {
    return 'affiliate';
  }
  return 'organic';
}

export function extractStructureBlueprint(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const blueprint = [];
  const first = lines[0];
  blueprint.push({
    slot: 'Hook Pembuka',
    role: HOOK_LABELS[detectHookType(text)] || 'Pancingan Awal',
    pattern: first.length > 90 ? `${first.slice(0, 87)}...` : first,
  });

  if (lines.length >= 3) {
    const middleLines = lines.slice(1, -1);
    const hasList = middleLines.some((l) => /^(\d+[.)]|[-•✓✅❌])/.test(l));
    if (hasList) {
      const count = middleLines.filter((l) => /^(\d+[.)]|[-•✓✅❌])/.test(l)).length;
      blueprint.push({
        slot: 'Isi Inti (Scannable List)',
        role: `${count} poin ringkas berurutan`,
        pattern: 'Daftar singkat 1 baris per poin agar nyaman di-scroll di HP',
      });
    } else {
      blueprint.push({
        slot: 'Isi Inti / Cerita',
        role: `${middleLines.length} blok penjelasan / fakta spesifik`,
        pattern: 'Detail nyata (angka, alat, waktu, atau kejadian spesifik) tanpa basa-basi',
      });
    }
  } else if (lines.length === 2) {
    blueprint.push({
      slot: 'Isi / Punchline',
      role: '1 kalimat penegas / insight inti',
      pattern: 'Langsung ke poin atau twist yang bikin orang manggut-manggut',
    });
  }

  if (lines.length >= 2) {
    const last = lines[lines.length - 1];
    const isQuestion = last.includes('?') || /\b(kalian|gimana|spill|share|komen|balasan|tim mana)\b/i.test(last);
    blueprint.push({
      slot: isQuestion ? 'CTA Diskusi (Reply Bait)' : 'Penutup / Bridge Utas',
      role: isQuestion ? 'Mengundang balasan ringan' : 'Merangkum atau mengarahkan ke balasan pertama',
      pattern: last.length > 90 ? `${last.slice(0, 87)}...` : last,
    });
  }

  return blueprint;
}

export function tokenizeWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^a-z0-9\u00C0-\u024F\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !ID_STOPWORDS.has(w));
}

function makeNgrams(tokens, n = 2) {
  const grams = new Set();
  for (let i = 0; i <= tokens.length - n; i++) {
    grams.add(tokens.slice(i, i + n).join(' '));
  }
  return grams;
}

export function computeSimilarity(sourceText, draftText) {
  if (!sourceText || !draftText) return { score: 0, percent: 0, level: 'safe', label: 'Orisinal' };
  const t1 = tokenizeWords(sourceText);
  const t2 = tokenizeWords(draftText);
  if (!t1.length || !t2.length) return { score: 0, percent: 0, level: 'safe', label: 'Orisinal' };

  const s1 = new Set(t1);
  const s2 = new Set(t2);
  let uniOverlap = 0;
  for (const w of s1) if (s2.has(w)) uniOverlap++;
  const uniJaccard = uniOverlap / Math.max(new Set([...s1, ...s2]).size, 1);

  const b1 = makeNgrams(t1, 2);
  const b2 = makeNgrams(t2, 2);
  let biOverlap = 0;
  for (const g of b1) if (b2.has(g)) biOverlap++;
  const biJaccard = (b1.size && b2.size) ? biOverlap / Math.max(new Set([...b1, ...b2]).size, 1) : 0;

  // Weighted blend penalizing copied 2-word phrases more heavily
  const raw = Math.min(1, uniJaccard * 0.55 + biJaccard * 0.9);
  const percent = Math.round(raw * 100);
  if (percent >= 50) return { score: raw, percent, level: 'danger', label: 'Terlalu mirip — rombak lagi!' };
  if (percent >= 30) return { score: raw, percent, level: 'warn', label: 'Cukup mirip — tambah cerita asli' };
  return { score: raw, percent, level: 'safe', label: 'Aman & Orisinal (ATM)' };
}

export function calculateMetrics({ views = 0, likes = 0, replies = 0, reposts = 0, quotes = 0 }) {
  const v = Math.max(Number(views || 0), 0);
  const l = Math.max(Number(likes || 0), 0);
  const r = Math.max(Number(replies || 0), 0);
  const rp = Math.max(Number(reposts || 0), 0);
  const q = Math.max(Number(quotes || 0), 0);
  const totalEng = l + r + rp + q;
  const er = v > 0 ? Number(((totalEng / v) * 100).toFixed(2)) : 0;
  // Threads favors replies & quote discussions strongly
  const convWeighted = r * 3 + q * 2.5 + rp * 2 + l;
  const conversationScore = v > 0 ? Number(((convWeighted / v) * 100).toFixed(2)) : 0;
  return { totalEng, er, conversationScore };
}

export function scorePost({ mainText, replies = [], topicTag = '', sourceText = '', avoidWords = [] }) {
  const text = String(mainText || '').trim();
  const stats = charStats(text);
  const lower = text.toLowerCase();
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const firstLine = lines[0] || '';
  const allReplyText = (Array.isArray(replies) ? replies : []).join('\n');
  const reasons = [];

  // 1. Hook (0-18)
  let hook = 9;
  const hookType = detectHookType(text);
  if (firstLine.length >= 22 && firstLine.length <= 115) hook += 3;
  if (/\d/.test(firstLine)) hook += 2;
  if (/kontras_identitas|pengakuan_jujur|anti_hype|unpopular_opinion|before_after/.test(hookType)) hook += 4;
  else if (/list_angka|masalah_solusi|rekomendasi_jujur|pertanyaan_terbuka/.test(hookType)) hook += 2.5;
  hook = Math.min(18, Math.round(hook));
  if (hook >= 15) reasons.push(`Hook kuat (${HOOK_LABELS[hookType]}) langsung menghentikan jempol.`);
  else reasons.push('Baris pertama bisa dibuat lebih spesifik dengan kontras, angka, atau pengakuan jujur.');

  // 2. Relatability (0-16)
  let relatability = 8;
  const personaHits = (lower.match(/\b(santri|pesantren|pondok|guru|ngajar|malam|subuh|ngoding|solder|nyolder|iem|mic|ngedit|meja kerja|budget|kantong|pemula|alat tempur|error|kabel|kopi)\b/g) || []).length;
  relatability += Math.min(6, personaHits * 1.5);
  if (/\b(aku|saya|gue|kita|kalian|teman|rekan)\b/.test(lower)) relatability += 2;
  relatability = Math.min(16, Math.round(relatability));
  if (relatability >= 13) reasons.push('Nuansa personal Guru Pesantren × Tech/Audio terasa hidup.');

  // 3. Curiosity Gap (0-14)
  let curiosity = 6;
  if (/\b(ternyata|rahasia|jarang|cuma|tapi|padahal|ujungnya|hasilnya|minusnya|jebakan|salah kaprah|bonus)\b/.test(lower)) curiosity += 4;
  if (replies.length > 0) curiosity += 2.5;
  if (/:$/.test(firstLine.trim()) || /\.\.\./.test(firstLine)) curiosity += 1.5;
  curiosity = Math.min(14, Math.round(curiosity));

  // 4. Scannability (0-14)
  let scannability = 6;
  if (stats.codePoints >= 110 && stats.codePoints <= 390) scannability += 4;
  else if (stats.codePoints >= 70 && stats.codePoints <= 480) scannability += 2;
  if (stats.lines >= 3) scannability += 3;
  if (/(\n\s*(\d+[.)]|[-•✓✅❌]))/.test(text)) scannability += 2;
  if (stats.isOverLimit) {
    scannability -= 6;
    reasons.push(`Melebihi batas Threads (${stats.utf8Bytes}/500 byte UTF-8). Pecah ke balasan utas!`);
  }
  scannability = Math.max(0, Math.min(14, Math.round(scannability)));

  // 5. Conversation / Reply Bait (0-16)
  let conversation = 6;
  if (text.includes('?') || allReplyText.includes('?')) conversation += 5;
  if (/\b(kalian|gimana|tim mana|mending|spill|share|pengalaman|pernah|setuju|komen|tulis)\b/.test(lower)) conversation += 3.5;
  if (replies.length >= 1) conversation += 1.5;
  conversation = Math.min(16, Math.round(conversation));
  if (conversation >= 13) reasons.push('Ada pancingan balasan yang disukai algoritma Threads.');
  else reasons.push('Tambahkan 1 pertanyaan ringan di akhir agar orang terdorong membalas.');

  // 6. Authenticity / Anti Hard-Sell (0-12)
  let authenticity = 11;
  const hardSellMatches = (lower.match(/\b(beli sekarang|buruan|checkout sekarang|stok terbatas|diskon gede|link di bio|wajib punya|dijamin|auto kaya|pasti viral)\b/g) || []).length;
  authenticity -= hardSellMatches * 3;
  for (const w of avoidWords) {
    if (w && lower.includes(String(w).toLowerCase())) authenticity -= 2;
  }
  if (/\b(minus|kekurangan|jujur|bukan buat semua|kurangnya)\b/.test(lower)) authenticity += 1;
  authenticity = Math.max(0, Math.min(12, Math.round(authenticity)));
  if (authenticity < 8) reasons.push('Nada agak terasa jualan/klise. Sebutkan minus jujur atau pengalaman pribadi.');

  // 7. Link Safety & Format (0-10)
  let linkSafety = 10;
  if (stats.urlCount > 0) {
    linkSafety -= 6;
    reasons.push('Ada link di post utama — rawan menurunkan jangkauan organik. Pindahkan ke Balasan Pertama!');
  }
  if (stats.urlCount > 5) linkSafety = 0;
  const tagCheck = validateTopicTag(topicTag);
  if (!tagCheck.valid) linkSafety -= 2;
  if (replies.length > 0 && extractUrls(allReplyText).length > 0 && stats.urlCount === 0) {
    reasons.push('Posisi link aman di Balasan Pertama (reach post utama tetap bersih).');
  }
  linkSafety = Math.max(0, linkSafety);

  const total = Math.max(0, Math.min(100, hook + relatability + curiosity + scannability + conversation + authenticity + linkSafety));
  const similarity = sourceText ? computeSimilarity(sourceText, text) : null;

  return {
    total,
    hook_type: hookType,
    pillar: detectPillar(text),
    char_stats: stats,
    breakdown: {
      hook: { score: hook, max: 18, label: 'Hook Pembuka' },
      relatability: { score: relatability, max: 16, label: 'Persona & Relatable' },
      curiosity: { score: curiosity, max: 14, label: 'Curiosity Gap' },
      scannability: { score: scannability, max: 14, label: 'Enak Di-scan' },
      conversation: { score: conversation, max: 16, label: 'Pancingan Komen' },
      authenticity: { score: authenticity, max: 12, label: 'Anti Hard-Sell' },
      linkSafety: { score: linkSafety, max: 10, label: 'Posisi Link Aman' },
    },
    reasons,
    similarity,
  };
}

export function analyzeSwipePost(post) {
  const scored = scorePost({
    mainText: post.text,
    replies: post.replies || [],
    topicTag: post.topic_tag || '',
  });
  const metrics = calculateMetrics({
    views: post.views,
    likes: post.likes,
    replies: post.replies_count,
    reposts: post.reposts,
    quotes: post.quotes,
  });
  const structure = extractStructureBlueprint(post.text);
  // Blend structural score with actual engagement if provided
  let viralScore = scored.total;
  if (post.views >= 1000) {
    const perfBonus = Math.min(20, Math.round(metrics.er * 2.5));
    viralScore = Math.min(100, Math.round(scored.total * 0.65 + 25 + perfBonus));
  }
  return {
    hook_type: scored.hook_type,
    pillar: post.pillar || scored.pillar,
    content_track: post.content_track || detectContentTrack({
      text: post.text,
      pillar: post.pillar || scored.pillar,
      replies: post.replies || [],
    }),
    structure,
    viral_score: viralScore,
    analysis: {
      breakdown: scored.breakdown,
      reasons: scored.reasons,
      char_stats: scored.char_stats,
      metrics,
    },
  };
}

function parseCompactNumber(raw) {
  if (raw == null || raw === '') return 0;
  const s = String(raw).trim().toLowerCase().replace(/,/g, '.');
  const m = s.match(/([\d.]+)\s*(rb|k|m|jt)?/i);
  if (!m) return 0;
  let num = parseFloat(m[1]);
  if (Number.isNaN(num)) return 0;
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'rb' || unit === 'k') num *= 1000;
  else if (unit === 'jt' || unit === 'm') num *= 1000000;
  return Math.round(num);
}

function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function parseBulkSwipeInput(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return [];

  // 1. JSON array or object
  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.posts) ? parsed.posts : [parsed]);
      return arr
        .map((item) => ({
          text: String(item.text || item.content || item.main_text || '').trim(),
          author_handle: String(item.author_handle || item.username || item.handle || '').trim(),
          source_url: String(item.source_url || item.permalink || item.url || '').trim(),
          topic_tag: String(item.topic_tag || '').trim(),
          views: parseCompactNumber(item.views),
          likes: parseCompactNumber(item.likes),
          replies_count: parseCompactNumber(item.replies_count ?? item.replies),
          reposts: parseCompactNumber(item.reposts),
          quotes: parseCompactNumber(item.quotes),
          shares: parseCompactNumber(item.shares),
          posted_at: String(item.posted_at || item.timestamp || '').trim(),
          replies: Array.isArray(item.thread_replies) ? item.thread_replies : (Array.isArray(item.replies) ? item.replies : []),
        }))
        .filter((x) => x.text.length >= 10);
    } catch {
      // fall through to text/CSV parsing
    }
  }

  // 2. CSV detection (first line has commas and header keywords)
  const allLines = raw.split(/\r?\n/);
  const firstLine = allLines[0].toLowerCase();
  if (allLines.length >= 2 && firstLine.includes(',') && /(text|konten|post|caption|isi)/.test(firstLine)) {
    const headers = parseCsvLine(allLines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, ''));
    const findIdx = (names) => headers.findIndex((h) => names.includes(h));
    const idxText = findIdx(['text', 'konten', 'post', 'caption', 'isi', 'maintext']);
    const idxAuthor = findIdx(['author', 'handle', 'username', 'authorhandle', 'akun']);
    const idxUrl = findIdx(['url', 'permalink', 'link', 'sourceurl']);
    const idxViews = findIdx(['views', 'view', 'tayangan']);
    const idxLikes = findIdx(['likes', 'like', 'suka']);
    const idxReplies = findIdx(['replies', 'reply', 'repliescount', 'komentar', 'balasan']);
    const idxReposts = findIdx(['reposts', 'repost']);
    const idxQuotes = findIdx(['quotes', 'quote']);
    const idxTag = findIdx(['topictag', 'tag', 'topik']);
    const idxDate = findIdx(['postedat', 'timestamp', 'date', 'tanggal']);

    if (idxText >= 0) {
      const results = [];
      for (let i = 1; i < allLines.length; i++) {
        if (!allLines[i].trim()) continue;
        const cols = parseCsvLine(allLines[i]);
        const text = (cols[idxText] || '').trim();
        if (text.length < 10) continue;
        results.push({
          text,
          author_handle: idxAuthor >= 0 ? cols[idxAuthor] || '' : '',
          source_url: idxUrl >= 0 ? cols[idxUrl] || '' : '',
          topic_tag: idxTag >= 0 ? cols[idxTag] || '' : '',
          views: idxViews >= 0 ? parseCompactNumber(cols[idxViews]) : 0,
          likes: idxLikes >= 0 ? parseCompactNumber(cols[idxLikes]) : 0,
          replies_count: idxReplies >= 0 ? parseCompactNumber(cols[idxReplies]) : 0,
          reposts: idxReposts >= 0 ? parseCompactNumber(cols[idxReposts]) : 0,
          quotes: idxQuotes >= 0 ? parseCompactNumber(cols[idxQuotes]) : 0,
          posted_at: idxDate >= 0 ? cols[idxDate] || '' : '',
          replies: [],
        });
      }
      if (results.length) return results;
    }
  }

  // 3. Freeform blocks separated by `---`
  const blocks = raw.split(/\r?\n\s*---+\s*\r?\n/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((block) => {
    let author = '';
    let url = '';
    let views = 0, likes = 0, repliesCount = 0, reposts = 0;
    const bodyLines = [];
    const replies = [];
    let inReply = false;

    for (const line of block.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!author && /^@[a-zA-Z0-9._]{2,}$/.test(trimmed)) {
        author = trimmed;
        continue;
      }
      if (!url && /^https?:\/\/(www\.)?threads\.(net|com)\/\S+$/i.test(trimmed)) {
        url = trimmed;
        continue;
      }
      const statMatch = trimmed.match(/([\d.,]+(?:k|rb|m|jt)?)\s*(views?|tayangan|likes?|suka|repl(?:y|ies)|balasan|reposts?)/gi);
      if (statMatch && trimmed.length < 80 && !/[a-z]{8,}/i.test(trimmed.replace(/(views?|tayangan|likes?|suka|replies|reply|balasan|reposts?)/gi, ''))) {
        for (const token of statMatch) {
          if (/views?|tayangan/i.test(token)) views = parseCompactNumber(token);
          else if (/likes?|suka/i.test(token)) likes = parseCompactNumber(token);
          else if (/repl|balasan/i.test(token)) repliesCount = parseCompactNumber(token);
          else if (/repost/i.test(token)) reposts = parseCompactNumber(token);
        }
        continue;
      }
      if (/^(balasan|reply)\s*(\d+)?\s*:/i.test(trimmed)) {
        inReply = true;
        const content = trimmed.replace(/^(balasan|reply)\s*(\d+)?\s*:/i, '').trim();
        if (content) replies.push(content);
        continue;
      }
      if (inReply) {
        if (replies.length) replies[replies.length - 1] += `\n${line}`;
      } else {
        bodyLines.push(line);
      }
    }

    return {
      text: bodyLines.join('\n').trim(),
      author_handle: author,
      source_url: url,
      views,
      likes,
      replies_count: repliesCount,
      reposts,
      quotes: 0,
      replies,
    };
  }).filter((x) => x.text.length >= 10);
}

export function computeAnalyticsSummary(myPosts = [], snapshots = [], swipePosts = []) {
  const realPosts = myPosts.filter((p) => !p.is_demo);
  const activePosts = realPosts.length > 0 ? realPosts : myPosts;
  const usingDemo = realPosts.length === 0 && myPosts.some((p) => p.is_demo);

  const realSnaps = snapshots.filter((s) => !s.is_demo);
  const activeSnaps = realSnaps.length > 0 ? realSnaps : snapshots;

  const totals = activePosts.reduce((acc, p) => {
    acc.views += p.views || 0;
    acc.likes += p.likes || 0;
    acc.replies += p.replies_count || 0;
    acc.reposts += p.reposts || 0;
    acc.quotes += p.quotes || 0;
    acc.shares += p.shares || 0;
    return acc;
  }, { views: 0, likes: 0, replies: 0, reposts: 0, quotes: 0, shares: 0 });

  const avgViews = activePosts.length ? Math.round(totals.views / activePosts.length) : 0;
  const avgER = activePosts.length
    ? Number((activePosts.reduce((s, p) => s + (p.engagement_rate || 0), 0) / activePosts.length).toFixed(2))
    : 0;
  const avgConv = activePosts.length
    ? Number((activePosts.reduce((s, p) => s + (p.conversation_score || 0), 0) / activePosts.length).toFixed(2))
    : 0;

  const latestSnap = activeSnaps[activeSnaps.length - 1] || null;
  const firstSnap = activeSnaps[0] || null;
  const followersNow = latestSnap?.followers_count || 0;
  const followersDelta = (latestSnap && firstSnap && activeSnaps.length >= 2)
    ? (latestSnap.followers_count - firstSnap.followers_count)
    : 0;

  // Group helper
  const groupStats = (items, keyFn) => {
    const map = new Map();
    for (const p of items) {
      const k = keyFn(p);
      if (!map.has(k)) map.set(k, { key: k, count: 0, views: 0, eng: 0, replies: 0, erSum: 0, convSum: 0 });
      const b = map.get(k);
      b.count++;
      b.views += p.views || 0;
      b.eng += (p.likes || 0) + (p.replies_count || 0) + (p.reposts || 0) + (p.quotes || 0);
      b.replies += p.replies_count || 0;
      b.erSum += p.engagement_rate || 0;
      b.convSum += p.conversation_score || 0;
    }
    return [...map.values()].map((b) => ({
      key: b.key,
      count: b.count,
      avgViews: Math.round(b.views / b.count),
      totalViews: b.views,
      avgReplies: Number((b.replies / b.count).toFixed(1)),
      avgER: Number((b.erSum / b.count).toFixed(2)),
      avgConv: Number((b.convSum / b.count).toFixed(2)),
    })).sort((a, b) => b.avgViews - a.avgViews);
  };

  const byHook = groupStats(activePosts, (p) => p.hook_type || 'cerita_pendek').map((x) => ({
    ...x,
    label: HOOK_LABELS[x.key] || x.key,
  }));

  const byPillar = groupStats(activePosts, (p) => p.pillar || 'diskusi_santai').map((x) => ({
    ...x,
    label: PILLAR_LABELS[x.key] || x.key,
  }));

  const byLength = groupStats(activePosts, (p) => {
    const c = p.char_count || Array.from(p.text || '').length;
    if (c < 160) return 'pendek';
    if (c <= 320) return 'sedang';
    return 'panjang';
  }).map((x) => ({
    ...x,
    label: x.key === 'pendek' ? 'Pendek (<160)' : (x.key === 'sedang' ? 'Pas (160–320)' : 'Panjang (320–500)'),
  }));

  // Hour buckets in WIB
  const hourMap = new Map();
  for (const p of activePosts) {
    if (!p.posted_at) continue;
    const d = new Date(p.posted_at);
    if (Number.isNaN(d.getTime())) continue;
    const hourStr = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }).format(d);
    const hour = hourStr === '24' ? 0 : Number(hourStr);
    if (!hourMap.has(hour)) hourMap.set(hour, { hour, count: 0, views: 0, erSum: 0 });
    const h = hourMap.get(hour);
    h.count++;
    h.views += p.views || 0;
    h.erSum += p.engagement_rate || 0;
  }
  const byHourWib = [...hourMap.values()]
    .map((h) => ({
      hour: h.hour,
      label: `${String(h.hour).padStart(2, '0')}:00`,
      count: h.count,
      avgViews: Math.round(h.views / h.count),
      avgER: Number((h.erSum / h.count).toFixed(2)),
    }))
    .sort((a, b) => a.hour - b.hour);

  // Full 24-hour slot map (00..23 WIB) so charts never look incomplete
  const byHour24Wib = Array.from({ length: 24 }, (_, hour) => {
    const found = hourMap.get(hour);
    return found
      ? {
          hour,
          label: `${String(hour).padStart(2, '0')}:00`,
          count: found.count,
          avgViews: Math.round(found.views / found.count),
          totalViews: found.views,
          avgER: Number((found.erSum / found.count).toFixed(2)),
        }
      : { hour, label: `${String(hour).padStart(2, '0')}:00`, count: 0, avgViews: 0, totalViews: 0, avgER: 0 };
  });

  // Link placement comparison
  const withLink = activePosts.filter((p) => p.has_link_in_body);
  const withoutLink = activePosts.filter((p) => !p.has_link_in_body);
  const linkImpact = {
    withLinkCount: withLink.length,
    withLinkAvgViews: withLink.length ? Math.round(withLink.reduce((s, p) => s + (p.views || 0), 0) / withLink.length) : 0,
    withoutLinkCount: withoutLink.length,
    withoutLinkAvgViews: withoutLink.length ? Math.round(withoutLink.reduce((s, p) => s + (p.views || 0), 0) / withoutLink.length) : 0,
  };

  const topPosts = [...activePosts].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 6);

  // Generate actionable insights
  const insights = [];
  if (!activePosts.length) {
    insights.push('Belum ada data postingan akun. Hubungkan Threads API untuk sinkron otomatis, impor CSV/JSON, atau aktifkan Data Simulasi untuk mencoba analitik.');
  } else {
    if (byHook[0]) {
      insights.push(`Hook pemenang saat ini: "${byHook[0].label}" (rata-rata ${byHook[0].avgViews.toLocaleString('id-ID')} views, ER ${byHook[0].avgER}%). Perbanyak 40% konten pakai pola ini.`);
    }
    if (byPillar[0]) {
      insights.push(`Pilar terkuat: "${byPillar[0].label}" (${byPillar[0].avgViews.toLocaleString('id-ID')} views/post). Jadikan jangkar pertumbuhan follower mingguan.`);
    }
    const bestHour = [...byHourWib].sort((a, b) => b.avgViews - a.avgViews)[0];
    if (bestHour) {
      insights.push(`Jam tayang WIB paling nendang: sekitar ${bestHour.label} WIB (${bestHour.avgViews.toLocaleString('id-ID')} views rata-rata).`);
    }
    if (linkImpact.withLinkCount > 0 && linkImpact.withoutLinkCount > 0 && linkImpact.withoutLinkAvgViews > linkImpact.withLinkAvgViews * 1.15) {
      const ratio = (linkImpact.withoutLinkAvgViews / Math.max(linkImpact.withLinkAvgViews, 1)).toFixed(1);
      insights.push(`Post tanpa link di badan utama mendapat ${ratio}x lebih banyak views! Selalu taruh link alat tempur di Balasan Pertama.`);
    }
  }

  return {
    usingDemo,
    postsCount: activePosts.length,
    swipeCount: swipePosts.length,
    totals,
    avgViews,
    avgER,
    avgConv,
    followersNow,
    followersDelta,
    snapshots: activeSnaps,
    byHook,
    byPillar,
    byLength,
    byHourWib,
    byHour24Wib,
    linkImpact,
    topPosts,
    insights,
  };
}

export function summarizePostPatterns(posts = []) {
  const list = Array.isArray(posts) ? posts.filter((p) => String(p.text || '').trim().length > 0) : [];
  if (!list.length) {
    return {
      totalPosts: 0,
      avgChars: 0,
      avgLines: 0,
      questionRate: 0,
      listRate: 0,
      linkRate: 0,
      topHooks: [],
      topPillars: [],
      topKeywords: [],
      sampleOpeners: [],
      takeaway: 'Belum ada postingan pada kategori ini untuk dibaca polanya.',
    };
  }

  let charSum = 0;
  let lineSum = 0;
  let qCount = 0;
  let listCount = 0;
  let linkCount = 0;
  const hookCounts = new Map();
  const pillarCounts = new Map();
  const wordCounts = new Map();
  const openers = [];

  for (const p of list) {
    const text = String(p.text || '').trim();
    const cs = charStats(text);
    charSum += cs.codePoints;
    lineSum += cs.nonEmptyLines;
    if (text.includes('?')) qCount++;
    if (/(\n\s*(\d+[.)]|[-•✓✅❌]))/.test(text)) listCount++;
    if (cs.urlCount > 0) linkCount++;

    const hk = p.hook_type || detectHookType(text);
    hookCounts.set(hk, (hookCounts.get(hk) || 0) + 1);
    const pl = p.pillar || detectPillar(text);
    pillarCounts.set(pl, (pillarCounts.get(pl) || 0) + 1);

    for (const w of tokenizeWords(text)) {
      wordCounts.set(w, (wordCounts.get(w) || 0) + 1);
    }

    const first = (text.split(/\r?\n/).find((l) => l.trim()) || '').trim();
    if (first && openers.length < 5) {
      openers.push(first.length > 90 ? `${first.slice(0, 87)}…` : first);
    }
  }

  const n = list.length;
  const topHooks = [...hookCounts.entries()]
    .map(([key, count]) => ({ key, label: HOOK_LABELS[key] || key, count, pct: Math.round((count / n) * 100) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const topPillars = [...pillarCounts.entries()]
    .map(([key, count]) => ({ key, label: PILLAR_LABELS[key] || key, count, pct: Math.round((count / n) * 100) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const topKeywords = [...wordCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word, count]) => ({ word, count }));

  const avgChars = Math.round(charSum / n);
  const avgLines = Number((lineSum / n).toFixed(1));
  const questionRate = Math.round((qCount / n) * 100);
  const listRate = Math.round((listCount / n) * 100);
  const linkRate = Math.round((linkCount / n) * 100);

  const mainHook = topHooks[0]?.label || 'Cerita Singkat';
  const takeaway = `Pola dominan dari ${n} post: Hook "${mainHook}" (${topHooks[0]?.pct || 0}%), panjang rata-rata ~${avgChars} karakter (${avgLines} baris), ${questionRate}% memakai pertanyaan pemantik komen, dan ${listRate}% berbentuk daftar.`;

  return {
    totalPosts: n,
    avgChars,
    avgLines,
    questionRate,
    listRate,
    linkRate,
    topHooks,
    topPillars,
    topKeywords,
    sampleOpeners: openers,
    takeaway,
  };
}

export function deterministicId(prefix, seed) {
  return `${prefix}_${crypto.createHash('sha1').update(String(seed)).digest('hex').slice(0, 12)}`;
}
