import { HOOK_LABELS, PILLAR_LABELS, scorePost, detectHookType, detectPillar, validateTopicTag } from './analyzer.js';

const PILLAR_CONTEXT = {
  pesantren_tech: {
    label: 'Pesantren × Tech',
    topicTag: 'Guru Pesantren',
    scenes: [
      'habis jam ngajar di kelas & ngoreksi tugas santri',
      'waktu rehat antara sesi ngaji & urus administrasi pondok',
      'malam hari setelah kegiatan pesantren tenang',
    ],
    bridges: [
      'bikin sistem rapot & jadwal sederhana biar gak begadang tiap akhir semester',
      'nyiapin perangkat ajar & media audio-visual yang gampang dipakai guru lain',
      'nerapin kebiasaan teliti ala ngaji ke cara ngoding dan ngerjain proyek kecil',
    ],
    ctas: [
      'Di sini ada juga yang kerja utamanya non-tech, tapi hobi ngulik teknologi buat meringankan kerjaan?',
      'Kalau tempat kalian, bagian administrasi atau pembelajaran mana yang paling pengen dirapikan pakai tools sederhana?',
      'Menurut kalian, skill teknologi paling kepakai buat guru zaman sekarang itu apa?',
    ],
  },
  ngoding_otomasi: {
    label: 'Ngoding & Otomasi',
    topicTag: 'Ngoding Santai',
    scenes: [
      'pas debugging skrip kecil jam setengah 10 malam',
      'waktu nyari cara memangkas kerjaan rekap file yang berulang tiap minggu',
      'pas bikin tools web lokal tanpa server ribet buat dipakai sendiri',
    ],
    bridges: [
      'nyederhanain alur kerja dari 2 jam manual jadi cukup 10 menit sekali klik',
      'fokus bikin 1 fitur kecil yang beneran kepakai daripada nunggu proyek besar sempurna',
      'belajar baca pesan error pelan-pelan biar gak gampang panik pas kode ngambek',
    ],
    ctas: [
      'Kalian pernah bikin skrip atau template kecil apa yang diam-diam ngirit waktu paling banyak?',
      'Tim ngoding pagi habis subuh atau malam habis semua urusan beres?',
      'Fitur kecil apa yang lagi kalian bangun minggu ini?',
    ],
  },
  nyolder_audio: {
    label: 'Nyolder & Audio',
    topicTag: 'DIY Audio',
    scenes: [
      'pas meja solder nyala tipis buat nyelametin kabel IEM yang mati sebelah',
      'waktu ngetes suara hasil rekaman pakai earphone budget andalan',
      'pas cek jalur kabel putus pakai mode bip multimeter di meja kecil',
    ],
    bridges: [
      'benerin barang yang tadinya mau dibuang cuma modal timah, flux, & kesabaran 10 menit',
      'milih eartips yang pas & setup nyaman dulu sebelum tergoda upgrade gear mahal',
      'rawat konektor & kabel audio biar awet dipakai bertahun-tahun tanpa drama',
    ],
    ctas: [
      'Kalian tim TWS praktis atau masih setia IEM kabel yang gampang diservis?',
      'Barang elektronik terakhir apa yang berhasil kalian selamatkan sendiri sebelum beli baru?',
      'Di meja solder kalian, 1 alat kecil apa yang paling gak boleh hilang?',
    ],
  },
  ngedit_konten: {
    label: 'Ngedit & Produksi',
    topicTag: 'Edit Video',
    scenes: [
      'pas ngedit video materi pendek di sela waktu ngajar & istirahat',
      'waktu ngatur EQ & noise gate suara rekaman di ruangan kecil yang bergema',
      'pas potong jeda napas & pasang subtitle rapi pakai template tetap',
    ],
    bridges: [
      'utamain suara jernih di dekat mulut daripada sibuk ngejar resolusi kamera tinggi',
      'bikin 1 preset font & audio standar biar gak makan 3 jam buat 1 konten',
      'rekam tes 5 detik dulu sebelum ngomong panjang biar gak ngulang dari nol',
    ],
    ctas: [
      'Kalau bikin video edukasi, bagian mana yang paling sering makan waktu: rekam, potong, atau ngerapihin audio?',
      'Kalian lebih betah nonton konten polos yang jelas atau yang penuh transisi cepat?',
      'Software edit favorit kalian buat kerja cepat di HP atau laptop apa?',
    ],
  },
  alat_tempur: {
    label: 'Alat Tempur Harian',
    topicTag: 'Alat Tempur Harian',
    scenes: [
      'setelah berbulan-bulan bawa alat ini keluar-masuk tas guru & meja ngulik',
      'pas dibandingin langsung dengan opsi mahal yang ternyata gak selalu lebih praktis',
      'waktu cek ulang barang-barang budget di bawah 200 ribu yang justru kepakai tiap hari',
    ],
    bridges: [
      'ceritain kelebihan sekaligus minus jujurnya supaya gak ada yang salah beli',
      'fokus ke alat yang beneran menghemat tenaga, bukan sekadar estetik difoto',
      'taruh catatan link alat tempur di balasan pertama biar post utama tetap bersih & enak dibaca',
    ],
    ctas: [
      '1 alat tempur murah di meja kerja kalian yang paling gak pernah nyesel dibeli apa?',
      'Kalau dikasih budget Rp150 ribu buat upgrade setup kerja, kalian bakal ambil apa dulu?',
      'Ada alat yang lagi pengen kalian tanyakan minus jujurnya? Tulis di bawah ya.',
    ],
  },
  diskusi_santai: {
    label: 'Diskusi & Hot Take',
    topicTag: 'Meja Ngulik',
    scenes: [
      'pas rehat sejenak sambil beresin meja kerja yang penuh kabel & catatan',
      'waktu ngeliat tren setup mahal padahal kerjaan inti bisa jalan dengan alat sederhana',
      'pas malam tenang sebelum nutup laptop & tidur tepat waktu',
    ],
    bridges: [
      'ngajak ngobrol santai soal kebiasaan ngulik yang sering gak disadari',
      'ngebahas kompromi nyata antara fungsi, harga, dan ketahanan harian',
      'buka ruang berbagi rekomendasi nyata dari pengalaman sesama pengguna',
    ],
    ctas: [
      'Kalau versi kalian sendiri gimana? Lebih milih praktis langsung pakai atau senang ngulik sendiri?',
      'Drop 1 kebiasaan kecil yang paling ngubah kenyamanan kerja harian kalian.',
      'Tim "rawat yang ada sampai tuntas" atau "upgrade kalau udah terasa pelan"?',
    ],
  },
};

function pick(arr, seedOffset = 0) {
  return arr[Math.abs(seedOffset) % arr.length];
}

function formatGearMention(gear) {
  if (!gear) return null;
  const pros = (gear.pros || 'ringkas & kepakai harian').replace(/\.$/, '');
  const cons = (gear.cons || 'tetap sesuaikan sama kebutuhan harian').replace(/\.$/, '');
  const price = gear.price_range ? ` (${gear.price_range})` : '';
  return {
    summary: `${gear.name}${price}`,
    pros,
    cons,
    replyLine: gear.affiliate_url
      ? `Buat yang tanya alat tempur yang kupakai:\n${gear.name}${price}\nMinus jujur: ${cons}.\nLink cek detail: ${gear.affiliate_url}`
      : `Catatan jujur ${gear.name}${price}:\n+ ${pros}\n- ${cons}\n(Simpan link produk di menu Gudang Alat supaya otomatis muncul di sini.)`,
  };
}

function buildLocalVariations({ sourceText, pillar, gear, angleNote, avoidWords, settings }) {
  const ctx = PILLAR_CONTEXT[pillar] || PILLAR_CONTEXT.pesantren_tech;
  const sourceHook = sourceText ? detectHookType(sourceText) : 'kontras_identitas';
  const seed = (sourceText || '').length + (pillar || '').length * 7;
  const gearInfo = formatGearMention(gear);
  const tag = validateTopicTag(ctx.topicTag).value || 'Meja Ngulik';
  const topicSuffix = angleNote ? angleNote.trim().replace(/\.$/, '') : '';

  const v1Body = gearInfo
    ? [
        `Selama ${pick(ctx.scenes, seed)}, aku makin yakin satu hal soal ${gearInfo.summary}:`,
        '',
        `Gak semua alat tempur harus mahal buat beneran membantu kerjaan harian.`,
        `✓ Plusnya: ${gearInfo.pros}.`,
        `– Minusnya: ${gearInfo.cons}.`,
        topicSuffix ? `Catatan tambahan: ${topicSuffix}.` : '',
        '',
        pick(ctx.ctas, seed),
      ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim()
    : [
        `Siang urus kelas & santri, malam lanjut ngulik di meja kerja.`,
        `Pas ${pick(ctx.scenes, seed)}, baru kerasa:`,
        '',
        `Kuncinya bukan alat paling mahal, tapi kebiasaan ${pick(ctx.bridges, seed)}.`,
        topicSuffix ? `Yang lagi aku praktekin: ${topicSuffix}.` : '',
        '',
        pick(ctx.ctas, seed),
      ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim();

  const v1Reply = gearInfo
    ? gearInfo.replyLine
    : `Catatan kecil: aku usahain konsisten pakai pola kerja sederhana dulu sebelum belanja alat baru. Hasilnya lebih awet dan gak numpuk barang nganggur.`;

  const v2Body = gearInfo
    ? [
        `3 alasan jujur kenapa ${gearInfo.summary} masih stay di tas harianku:`,
        '',
        `1. Dipakai langsung saat ${pick(ctx.scenes, seed + 1)}.`,
        `2. ${gearInfo.pros}.`,
        `3. Tetap punya catatan minus: ${gearInfo.cons}.`,
        topicSuffix ? `\nFokusku sekarang: ${topicSuffix}.` : '',
        '',
        `Detail & minus lengkapnya aku taruh di balasan pertama biar post ini tetap ringan dibaca.`,
      ].filter(Boolean).join('\n').replace(/\n{3,}/g, '\n\n').trim()
    : [
        `3 hal yang berubah setelah aku ubah cara ${ctx.label.toLowerCase()}:`,
        '',
        `1. Mulai dari masalah nyata: ${pick(ctx.scenes, seed + 1)}.`,
        `2. Fokus pada ${pick(ctx.bridges, seed + 1)}.`,
        `3. Berhenti ngejar alat hype yang gak nambah kenyamanan.`,
        topicSuffix ? `\nBonus praktik: ${topicSuffix}.` : '',
        '',
        pick(ctx.ctas, seed + 1),
      ].filter(Boolean).join('\n').replace(/\n{3,}/g, '\n\n').trim();

  const v2Reply = gearInfo
    ? gearInfo.replyLine
    : `Kalau butuh breakdown langkah singkatnya dari nol, komen aja bagian mana yang paling bikin bingung ya. Nanti aku bikin utas lanjutannya.`;

  const v3Body = [
    `Pengakuan jujur dari guru pesantren yang hobi ngoding, nyolder & ngedit:`,
    '',
    gearInfo
      ? `Dulu aku pikir ${gearInfo.summary} cuma pelengkap. Ternyata justru bantu banget buat ${pick(ctx.bridges, seed + 2)}.`
      : `Dulu aku sering terlalu ribet cari cara paling canggih. Ternyata yang paling awet justru ${pick(ctx.bridges, seed + 2)}.`,
    topicSuffix ? `\nIntinya: ${topicSuffix}.` : '',
    '',
    pick(ctx.ctas, seed + 2),
  ].filter(Boolean).join('\n').replace(/\n{3,}/g, '\n\n').trim();

  const v3Reply = gearInfo
    ? gearInfo.replyLine
    : `Sama-sama belajar: kalau kamu punya tips atau alternatif lebih hemat kantong, spill di kolom komentar biar bisa saling contek cara kerjanya.`;

  const candidates = [
    { style: 'Kontras & Hangat', main_text: v1Body, thread_replies: [v1Reply], topic_tag: tag },
    { style: 'List Praktis (3 Poin)', main_text: v2Body, thread_replies: [v2Reply], topic_tag: tag },
    { style: 'Pengakuan Jujur + Diskusi', main_text: v3Body, thread_replies: [v3Reply], topic_tag: tag },
  ];

  return candidates.map((c) => {
    const trimmedMain = enforceLimit(c.main_text);
    const scored = scorePost({
      mainText: trimmedMain,
      replies: c.thread_replies,
      topicTag: c.topic_tag,
      sourceText,
      avoidWords,
    });
    return {
      ...c,
      main_text: trimmedMain,
      hook_type: scored.hook_type,
      source_hook: sourceHook,
      pillar: pillar || scored.pillar,
      viral_score: scored.total,
      similarity_score: scored.similarity?.percent || 0,
      similarity: scored.similarity,
      score_breakdown: scored.breakdown,
      reasons: scored.reasons,
      char_stats: scored.char_stats,
      engine_used: 'local-atm',
    };
  });
}

function enforceLimit(text) {
  const s = String(text || '').trim();
  if (Buffer.byteLength(s, 'utf8') <= 495) return s;
  const lines = s.split('\n');
  let out = '';
  for (const line of lines) {
    const next = out ? `${out}\n${line}` : line;
    if (Buffer.byteLength(next, 'utf8') <= 490) out = next;
    else break;
  }
  return out || s.slice(0, 460);
}

function buildLlmPrompt({ sourceText, pillar, gear, angleNote, mode, settings, topWinningHooks, seo = null, topicTitle = '' }) {
  const pillarLabel = PILLAR_LABELS[pillar] || pillar;
  const hookHints = (topWinningHooks || []).slice(0, 3).map((h) => `${h.label} (${h.avgViews} views)`).join(', ');
  const gearBlock = gear
    ? `\nDATA ALAT TEMPUR (gunakan HANYA fakta ini, JANGAN mengarang spesifikasi/harga):\n- Nama: ${gear.name}\n- Kategori: ${gear.category}\n- Harga: ${gear.price_range || 'sesuai toko'}\n- Dipakai untuk: ${gear.usage_note}\n- Kelebihan: ${gear.pros}\n- Kekurangan jujur: ${gear.cons}\n- Link (WAJIB TARUH DI thread_replies[0], DILARANG di main_text): ${gear.affiliate_url || '(belum diisi, jangan buat URL palsu)'}\n`
    : '';
  const seoBlock = seo?.primary_keyword
    ? `\nTARGET SEO THREADS:\n- Topik pilihan: ${topicTitle || seo.primary_keyword}\n- Keyword utama (selipkan natural 1x di post utama): "${seo.primary_keyword}"\n- Keyword turunan (pilih 1-2 yang pas & natural): ${(seo.secondary_keywords || []).join(', ')}\n- Topic tag wajib dipakai: "${seo.topic_tag || ''}"\n`
    : '';

  return `Kamu adalah penulis Threads Indonesia kelas atas untuk persona berikut:
- Nama persona: ${settings.persona_name}
- Bio: ${settings.persona_bio}
- Gaya bahasa: ${settings.persona_voice}
- Kosakata khas (pakai secukupnya): ${settings.persona_signature_words}
- Frasa yang HARUS DIHINDARI: ${settings.persona_avoid_words}
- Topik / Pilar target: ${pillarLabel}
${hookHints ? `- Pola hook terbaik di data akun sejauh ini: ${hookHints}` : ''}
${angleNote ? `- Sudut pandang / ide tambahan dari user: ${angleNote}` : ''}
${seoBlock}${gearBlock}

TUGAS (Metode ATM — Amati, Tiru STRUKTURNYA, Modifikasi 100% menjadi ORISINAL):
${sourceText ? `Amati struktur, ritme baris, jenis hook, dan pancingan diskusi dari postingan referensi berikut:\n"""\n${sourceText}\n"""\nDILARANG menyalin kalimat/frasa mentah dari referensi (kemiripan harus rendah < 25%). Ambil POLA-nya saja dan tulis ulang 100% segar dalam dunia Guru Pesantren × Tech & Audio (ngoding, nyolder, ngedit, alat tempur harian).` : `Buat 3 ide postingan Threads orisinal untuk pilar "${pillarLabel}".`}

MODE: ${mode === 'gear_review' || mode === 'affiliate'
  ? 'AFFILIATE / Rekomendasi alat tempur jujur (sebut plus & minus, link HANYA di balasan pertama)'
  : 'ORGANIK / CARI FOLLOWER (100% NON-AFFILIATE: DILARANG jualan, DILARANG selipkan link produk/checkout, fokus pada value, relatability, cerita autentik, dan alasan orang mau follow)'}

ATURAN KETAT:
1. main_text WAJIB <= 470 karakter UTF-8, spasi paragraf enak di-scan di HP, bahasa Indonesia natural (tidak kaku AI, tidak berlebihan emoji).
2. DILARANG menaruh URL http/https di main_text! Semua link atau detail tambahan ditaruh di thread_replies[0].
3. Hindari klaim lebay / hard-sell. Beri pancingan komentar ringan di akhir.
4. topic_tag: 1 tag singkat 1-3 kata, TANPA tanda titik (.), TANPA &, TANPA #.
5. Kembalikan HANYA JSON valid dengan format persis:
{
  "variations": [
    {
      "style": "Nama gaya singkat",
      "main_text": "Isi post utama",
      "thread_replies": ["Isi balasan pertama"],
      "topic_tag": "Guru Pesantren"
    }
  ]
}
Buat tepat 3 variasi berbeda sudut pandang.`;
}

function extractJsonPayload(text) {
  const s = String(text || '').trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : s;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return JSON.parse(candidate.slice(start, end + 1));
  }
  return JSON.parse(candidate);
}

async function callGemini(prompt, settings) {
  const model = settings.gemini_model || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.gemini_api_key)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.85,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const out = parts.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('\n').trim()
    || parts[parts.length - 1]?.text || '';
  return extractJsonPayload(out);
}

export async function testAiProvider(settings = {}, override = {}) {
  const provider = override.ai_provider || settings.ai_provider || 'local';
  const start = Date.now();
  if (provider === 'local') {
    return { ok: true, provider: 'local', model: 'local-atm', latencyMs: 0, reply: 'Mode ATM Lokal aktif (tanpa API key).' };
  }
  if (provider === 'gemini') {
    const key = override.gemini_api_key || settings.gemini_api_key || '';
    const model = override.gemini_model || settings.gemini_model || 'gemini-2.5-flash';
    if (!key) return { ok: false, provider: 'gemini', model, error: 'Gemini API Key masih kosong.' };
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'Balas tepat 2 kata: Gemini Siap' }] }] }),
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try { msg = JSON.parse(text)?.error?.message || msg; } catch { /* ignore */ }
      return { ok: false, provider: 'gemini', model, latencyMs: Date.now() - start, error: msg };
    }
    const data = JSON.parse(text);
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const reply = parts.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join(' ').trim() || 'OK';
    return { ok: true, provider: 'gemini', model, latencyMs: Date.now() - start, reply: reply.slice(0, 120) };
  }
  if (provider === 'openai') {
    const key = override.openai_api_key || settings.openai_api_key || '';
    const model = override.openai_model || settings.openai_model || 'gpt-4o-mini';
    const base = String(override.openai_base_url || settings.openai_base_url || 'https://api.openai.com/v1').replace(/\/+$/, '');
    if (!key) return { ok: false, provider: 'openai', model, error: 'OpenAI API Key masih kosong.' };
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: 'Balas 2 kata: AI Siap' }] }),
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, provider: 'openai', model, latencyMs: Date.now() - start, error: `HTTP ${res.status}: ${text.slice(0, 160)}` };
    const data = JSON.parse(text);
    return { ok: true, provider: 'openai', model, latencyMs: Date.now() - start, reply: (data?.choices?.[0]?.message?.content || 'OK').slice(0, 120) };
  }
  return { ok: false, provider, error: 'Provider AI tidak dikenal.' };
}

async function callOpenAiCompatible(prompt, settings) {
  const base = String(settings.openai_base_url || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = settings.openai_model || 'gpt-4o-mini';
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.openai_api_key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.85,
      messages: [
        { role: 'system', content: 'Kamu penulis Threads Bahasa Indonesia autentik. Selalu balas dengan JSON valid saja.' },
        { role: 'user', content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenAI-compatible API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const out = data?.choices?.[0]?.message?.content || '';
  return extractJsonPayload(out);
}

export async function generateAtmVariations({
  sourceText = '',
  pillar = 'pesantren_tech',
  gear = null,
  angleNote = '',
  mode = 'atm',
  settings = {},
  topWinningHooks = [],
  seo = null,
  topicTitle = '',
}) {
  const avoidWords = String(settings.persona_avoid_words || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

  const isOrganicOnly = mode === 'organic' || (!gear && mode !== 'gear_review' && mode !== 'affiliate');
  const activeGear = isOrganicOnly ? null : gear;
  const track = isOrganicOnly ? 'organic' : 'affiliate';

  const chosenProvider = settings.ai_provider || 'local';
  const canUseGemini = chosenProvider === 'gemini' && Boolean(settings.gemini_api_key);
  const canUseOpenAi = chosenProvider === 'openai' && Boolean(settings.openai_api_key);

  let warning = '';
  if (canUseGemini || canUseOpenAi) {
    try {
      const prompt = buildLlmPrompt({ sourceText, pillar, gear: activeGear, angleNote, mode: isOrganicOnly ? 'organic' : 'gear_review', settings, topWinningHooks, seo, topicTitle });
      const rawJson = canUseGemini
        ? await callGemini(prompt, settings)
        : await callOpenAiCompatible(prompt, settings);
      const list = Array.isArray(rawJson?.variations) ? rawJson.variations : [];
      if (list.length > 0) {
        const engine = canUseGemini ? 'gemini' : 'openai';
        const variations = list.slice(0, 3).map((item, idx) => {
          const cleanTag = validateTopicTag(item.topic_tag || PILLAR_CONTEXT[pillar]?.topicTag || '').value;
          const mainText = enforceLimit(item.main_text || '');
          const replies = Array.isArray(item.thread_replies)
            ? item.thread_replies.map((r) => String(r || '').trim()).filter(Boolean)
            : [];
          const scored = scorePost({ mainText, replies, topicTag: cleanTag, sourceText, avoidWords });
          return {
            style: String(item.style || `Variasi ${idx + 1}`),
            main_text: mainText,
            thread_replies: replies,
            topic_tag: cleanTag,
            hook_type: scored.hook_type,
            pillar: pillar || scored.pillar,
            content_track: track,
            viral_score: scored.total,
            similarity_score: scored.similarity?.percent || 0,
            similarity: scored.similarity,
            score_breakdown: scored.breakdown,
            reasons: scored.reasons,
            char_stats: scored.char_stats,
            engine_used: engine,
          };
        });
        return { variations, engine, content_track: track, warning: '' };
      }
      warning = 'Output AI kosong, dialihkan ke Mode ATM Lokal.';
    } catch (err) {
      warning = `Provider AI gagal (${err.message}). Dialihkan otomatis ke Mode ATM Lokal.`;
    }
  }

  const variations = buildLocalVariations({ sourceText, pillar, gear: activeGear, angleNote, avoidWords, settings })
    .map((v) => ({ ...v, content_track: track }));
  return { variations, engine: 'local-atm', content_track: track, warning };
}

export function quickRewrite({ mainText, replies = [], action = 'lebih_santai', gear = null, sourceText = '', avoidWords = [] }) {
  let nextMain = String(mainText || '').trim();
  let nextReplies = Array.isArray(replies) ? [...replies] : [];

  if (action === 'lebih_santai') {
    nextMain = nextMain
      .replace(/\bSaya\b/g, 'Aku')
      .replace(/\bsaya\b/g, 'aku')
      .replace(/\btidak\b/g, 'gak')
      .replace(/\bsudah\b/g, 'udah')
      .replace(/\bmembuat\b/g, 'bikin')
      .replace(/\bsangat\b/g, 'banget');
    if (!nextMain.includes('?')) nextMain += '\n\nKalau versi kalian gimana?';
  } else if (action === 'lebih_pendek') {
    const lines = nextMain.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    nextMain = lines.slice(0, Math.min(3, lines.length)).join('\n\n');
  } else if (action === 'pancing_komen') {
    if (!nextMain.includes('?')) {
      nextMain += '\n\nKalian tim mana nih? Cerita singkat di komentar, siapa tahu jadi referensi bareng.';
    }
  } else if (action === 'jadi_utas') {
    const parts = nextMain.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      nextMain = `${parts[0]}\n\n(Utas singkat 1/${parts.length})`;
      nextReplies = [
        ...parts.slice(1).map((p, i) => `${p}\n\n(${i + 2}/${parts.length})`),
        ...nextReplies,
      ];
    } else {
      nextReplies.unshift('Lanjutannya di sini: detail pengalaman & minus jujurnya ada di poin praktis yang aku pakai sehari-hari.');
    }
  } else if (action === 'selipkan_gear' && gear) {
    const g = formatGearMention(gear);
    if (g && !nextReplies.some((r) => r.includes(gear.name))) {
      nextReplies.unshift(g.replyLine);
    }
  }

  nextMain = enforceLimit(nextMain);
  const scored = scorePost({ mainText: nextMain, replies: nextReplies, sourceText, avoidWords });
  return {
    main_text: nextMain,
    thread_replies: nextReplies,
    viral_score: scored.total,
    score_breakdown: scored.breakdown,
    similarity_score: scored.similarity?.percent || 0,
    similarity: scored.similarity,
    reasons: scored.reasons,
    char_stats: scored.char_stats,
  };
}

/**
 * Generates a balanced 7-day posting plan tailored to WIB slots & account phase:
 * - 'follower_first' (default): 100% Organic / 0% Affiliate
 * - 'hybrid': ~80% Organic / ~20% Affiliate
 * - 'affiliate_push': ~50% Organic / ~50% Affiliate
 */
export function generateWeeklyPlan({ swipePosts = [], gearItems = [], settings = {}, analyticsSummary = null, phase = null, startDateStr = '', customSlots = null, trendTopics = [] }) {
  const activePhase = phase || settings.account_phase || 'follower_first';
  const rawSlots = Array.isArray(customSlots) && customSlots.length
    ? customSlots
    : (Array.isArray(settings.posting_slots_wib) && settings.posting_slots_wib.length
      ? settings.posting_slots_wib
      : ['05:45', '12:30', '20:15']);
  const slots = rawSlots
    .map((x) => String(x || '').trim())
    .filter((x) => /^\d{2}:\d{2}$/.test(x))
    .slice(0, 4);
  if (!slots.length) slots.push('05:45', '12:30', '20:15');

  const patterns = {
    follower_first: [
      { dayOffset: 0, slotIdx: 0, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Relatable' },
      { dayOffset: 0, slotIdx: 1, pillar: 'ngoding_otomasi', track: 'organic', goal: 'Save & Edukasi' },
      { dayOffset: 0, slotIdx: 2, pillar: 'nyolder_audio', track: 'organic', goal: 'Reach & Story' },
      { dayOffset: 1, slotIdx: 0, pillar: 'ngedit_konten', track: 'organic', goal: 'Save & Follow' },
      { dayOffset: 1, slotIdx: 1, pillar: 'diskusi_santai', track: 'organic', goal: 'Conversation' },
      { dayOffset: 1, slotIdx: 2, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Identity' },
      { dayOffset: 2, slotIdx: 0, pillar: 'ngoding_otomasi', track: 'organic', goal: 'Save & Edukasi' },
      { dayOffset: 2, slotIdx: 1, pillar: 'nyolder_audio', track: 'organic', goal: 'Tips Praktis' },
      { dayOffset: 2, slotIdx: 2, pillar: 'diskusi_santai', track: 'organic', goal: 'Conversation' },
      { dayOffset: 3, slotIdx: 0, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Story' },
      { dayOffset: 3, slotIdx: 1, pillar: 'ngedit_konten', track: 'organic', goal: 'Save & Tips' },
      { dayOffset: 3, slotIdx: 2, pillar: 'nyolder_audio', track: 'organic', goal: 'Reach & Relatable' },
      { dayOffset: 4, slotIdx: 0, pillar: 'ngoding_otomasi', track: 'organic', goal: 'Workflow' },
      { dayOffset: 4, slotIdx: 1, pillar: 'pesantren_tech', track: 'organic', goal: 'Save & Follow' },
      { dayOffset: 4, slotIdx: 2, pillar: 'diskusi_santai', track: 'organic', goal: 'Conversation' },
      { dayOffset: 5, slotIdx: 0, pillar: 'nyolder_audio', track: 'organic', goal: 'Save & DIY' },
      { dayOffset: 5, slotIdx: 1, pillar: 'ngedit_konten', track: 'organic', goal: 'Save & Tips' },
      { dayOffset: 5, slotIdx: 2, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Story' },
      { dayOffset: 6, slotIdx: 0, pillar: 'ngoding_otomasi', track: 'organic', goal: 'Save & Edukasi' },
      { dayOffset: 6, slotIdx: 1, pillar: 'diskusi_santai', track: 'organic', goal: 'Conversation' },
      { dayOffset: 6, slotIdx: 2, pillar: 'pesantren_tech', track: 'organic', goal: 'Refleksi Mingguan' },
    ],
    hybrid: [
      { dayOffset: 0, slotIdx: 0, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Relatable' },
      { dayOffset: 0, slotIdx: 1, pillar: 'alat_tempur', track: 'affiliate', goal: 'Monetisasi Halus' },
      { dayOffset: 0, slotIdx: 2, pillar: 'nyolder_audio', track: 'organic', goal: 'Reach & Story' },
      { dayOffset: 1, slotIdx: 0, pillar: 'ngoding_otomasi', track: 'organic', goal: 'Save & Edukasi' },
      { dayOffset: 1, slotIdx: 1, pillar: 'diskusi_santai', track: 'organic', goal: 'Conversation' },
      { dayOffset: 1, slotIdx: 2, pillar: 'ngedit_konten', track: 'organic', goal: 'Save & Follow' },
      { dayOffset: 2, slotIdx: 0, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Identity' },
      { dayOffset: 2, slotIdx: 1, pillar: 'alat_tempur', track: 'affiliate', goal: 'Monetisasi Halus' },
      { dayOffset: 2, slotIdx: 2, pillar: 'diskusi_santai', track: 'organic', goal: 'Conversation' },
      { dayOffset: 3, slotIdx: 0, pillar: 'ngoding_otomasi', track: 'organic', goal: 'Save & Edukasi' },
      { dayOffset: 3, slotIdx: 1, pillar: 'nyolder_audio', track: 'organic', goal: 'Save & Follow' },
      { dayOffset: 3, slotIdx: 2, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Relatable' },
      { dayOffset: 4, slotIdx: 0, pillar: 'ngedit_konten', track: 'organic', goal: 'Save & Tips' },
      { dayOffset: 4, slotIdx: 1, pillar: 'alat_tempur', track: 'affiliate', goal: 'Monetisasi Halus' },
      { dayOffset: 4, slotIdx: 2, pillar: 'nyolder_audio', track: 'organic', goal: 'Conversation' },
      { dayOffset: 5, slotIdx: 0, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Story' },
      { dayOffset: 5, slotIdx: 1, pillar: 'ngoding_otomasi', track: 'organic', goal: 'Tips Praktis' },
      { dayOffset: 5, slotIdx: 2, pillar: 'diskusi_santai', track: 'organic', goal: 'Conversation' },
      { dayOffset: 6, slotIdx: 0, pillar: 'alat_tempur', track: 'affiliate', goal: 'Review Mingguan' },
      { dayOffset: 6, slotIdx: 1, pillar: 'ngedit_konten', track: 'organic', goal: 'Workflow' },
      { dayOffset: 6, slotIdx: 2, pillar: 'pesantren_tech', track: 'organic', goal: 'Refleksi Mingguan' },
    ],
    affiliate_push: [
      { dayOffset: 0, slotIdx: 0, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Relatable' },
      { dayOffset: 0, slotIdx: 1, pillar: 'alat_tempur', track: 'affiliate', goal: 'Review Alat' },
      { dayOffset: 0, slotIdx: 2, pillar: 'alat_tempur', track: 'affiliate', goal: 'List Under 150rb' },
      { dayOffset: 1, slotIdx: 0, pillar: 'nyolder_audio', track: 'organic', goal: 'Save & DIY' },
      { dayOffset: 1, slotIdx: 1, pillar: 'alat_tempur', track: 'affiliate', goal: 'Review Jujur' },
      { dayOffset: 1, slotIdx: 2, pillar: 'diskusi_santai', track: 'organic', goal: 'Conversation' },
      { dayOffset: 2, slotIdx: 0, pillar: 'ngoding_otomasi', track: 'organic', goal: 'Save & Edukasi' },
      { dayOffset: 2, slotIdx: 1, pillar: 'alat_tempur', track: 'affiliate', goal: 'Komparasi Budget' },
      { dayOffset: 2, slotIdx: 2, pillar: 'alat_tempur', track: 'affiliate', goal: 'Spill Setup' },
      { dayOffset: 3, slotIdx: 0, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Story' },
      { dayOffset: 3, slotIdx: 1, pillar: 'alat_tempur', track: 'affiliate', goal: 'Review Alat' },
      { dayOffset: 3, slotIdx: 2, pillar: 'nyolder_audio', track: 'organic', goal: 'Conversation' },
      { dayOffset: 4, slotIdx: 0, pillar: 'ngedit_konten', track: 'organic', goal: 'Save & Tips' },
      { dayOffset: 4, slotIdx: 1, pillar: 'alat_tempur', track: 'affiliate', goal: 'Review Jujur' },
      { dayOffset: 4, slotIdx: 2, pillar: 'alat_tempur', track: 'affiliate', goal: 'Checklist Tas' },
      { dayOffset: 5, slotIdx: 0, pillar: 'pesantren_tech', track: 'organic', goal: 'Reach & Relatable' },
      { dayOffset: 5, slotIdx: 1, pillar: 'alat_tempur', track: 'affiliate', goal: 'Rekomendasi Akhir Pekan' },
      { dayOffset: 5, slotIdx: 2, pillar: 'diskusi_santai', track: 'organic', goal: 'Conversation' },
      { dayOffset: 6, slotIdx: 0, pillar: 'alat_tempur', track: 'affiliate', goal: 'Best Buy Minggu Ini' },
      { dayOffset: 6, slotIdx: 1, pillar: 'ngedit_konten', track: 'organic', goal: 'Workflow' },
      { dayOffset: 6, slotIdx: 2, pillar: 'pesantren_tech', track: 'organic', goal: 'Refleksi Mingguan' },
    ],
  };

  const planPattern = patterns[activePhase] || patterns.follower_first;

  // Start date in WIB (custom YYYY-MM-DD or tomorrow)
  let startDate;
  if (startDateStr && /^\d{4}-\d{2}-\d{2}$/.test(startDateStr)) {
    const [sy, sm, sd] = startDateStr.split('-').map(Number);
    startDate = new Date(Date.UTC(sy, sm - 1, sd));
  } else {
    const now = new Date();
    const baseWib = new Date(now.getTime() + 7 * 3600_000);
    startDate = new Date(Date.UTC(baseWib.getUTCFullYear(), baseWib.getUTCMonth(), baseWib.getUTCDate() + 1));
  }

  // Expand/map daily pattern cleanly to match 1..4 user-selected slots per day
  const dayGroups = [];
  for (let d = 0; d < 7; d++) {
    const dayItems = planPattern.filter((p) => p.dayOffset === d);
    for (let sIdx = 0; sIdx < slots.length; sIdx++) {
      const tpl = dayItems[sIdx % dayItems.length];
      dayGroups.push({ ...tpl, dayOffset: d, slotIdx: sIdx });
    }
  }

  const usedSwipes = new Set();
  const usedTopics = new Set();
  let gearCursor = 0;

  return dayGroups.map((entry) => {
    const dt = new Date(startDate.getTime() + entry.dayOffset * 86400_000);
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    const dateLabel = `${yyyy}-${mm}-${dd}`;
    const timeStr = slots[entry.slotIdx];
    const scheduledWib = `${dateLabel}T${timeStr}:00+07:00`;

    // Match best viral/SEO topic (calendar moments matching exact day first, then unused niche/Google trends)
    let chosenTopic = null;
    if (Array.isArray(trendTopics) && trendTopics.length) {
      if (entry.slotIdx === 0) {
        chosenTopic = trendTopics.find((t) => t.source === 'calendar' && t.date_label === dateLabel && !usedTopics.has(t.id));
      }
      if (!chosenTopic) {
        chosenTopic = trendTopics.find((t) => !usedTopics.has(t.id) && t.pillar === entry.pillar);
      }
      if (!chosenTopic) {
        chosenTopic = trendTopics.find((t) => !usedTopics.has(t.id));
      }
      if (chosenTopic) usedTopics.add(chosenTopic.id);
    }

    // Match swipe by both track and pillar first so organic slots never pull affiliate swipes
    const trackPool = swipePosts.filter((s) => (s.content_track || 'organic') === entry.track);
    let candidates = trackPool.filter((s) => s.pillar === entry.pillar && !usedSwipes.has(s.id));
    if (!candidates.length) candidates = trackPool.filter((s) => s.pillar === entry.pillar);
    if (!candidates.length) candidates = trackPool.filter((s) => !usedSwipes.has(s.id));
    if (!candidates.length) candidates = trackPool.length ? trackPool : swipePosts;
    const chosenSwipe = candidates[0] || null;
    if (chosenSwipe) usedSwipes.add(chosenSwipe.id);

    const chosenGear = (entry.track === 'affiliate' && gearItems.length)
      ? gearItems[gearCursor++ % gearItems.length]
      : null;

    const topHookNote = analyticsSummary?.byHook?.[0]
      ? `Pola menang akun: ${analyticsSummary.byHook[0].label}`
      : '';

    return {
      scheduled_at: scheduledWib,
      date_label: dateLabel,
      time_wib: timeStr,
      pillar: chosenTopic?.pillar && entry.track === 'organic' ? chosenTopic.pillar : entry.pillar,
      pillar_label: PILLAR_LABELS[chosenTopic?.pillar && entry.track === 'organic' ? chosenTopic.pillar : entry.pillar] || entry.pillar,
      content_track: entry.track,
      goal: entry.goal,
      swipe_id: chosenSwipe?.id || '',
      swipe_preview: chosenTopic ? chosenTopic.title : (chosenSwipe ? chosenSwipe.text.slice(0, 95) : ''),
      topic_title: chosenTopic?.title || '',
      topic_source: chosenTopic?.source || '',
      topic_source_label: chosenTopic?.source_label || '',
      traffic_label: chosenTopic?.traffic_label || '',
      viral_score: chosenTopic?.viral_score || chosenSwipe?.viral_score || 78,
      seo: chosenTopic?.seo || null,
      hook_angle: chosenTopic?.hook_angle || '',
      hook_type: chosenSwipe?.hook_type || 'kontras_identitas',
      gear_id: chosenGear?.id || '',
      gear_name: chosenGear?.name || '',
      note: topHookNote,
      phase: activePhase,
    };
  });
}
