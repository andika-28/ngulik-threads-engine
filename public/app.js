/* NgulikThreads Engine — Simplified Beginner-First SPA (XSS-safe via esc()) */

const state = {
  tab: 'overview',
  ideasTrack: 'organic',       // 'organic' | 'affiliate'
  studioTrack: 'organic',      // 'organic' | 'affiliate'
  scheduleSubtab: 'queue',     // 'queue' | 'playbook' | 'logs'
  settingsSubtab: 'api',       // 'api' | 'guide' | 'persona'
  bootstrap: null,
  swipes: [],
  gear: [],
  drafts: [],
  analytics: null,
  logs: [],
  playbook: [],
  playbookPhase: 'follower_first',
  playbookStartDate: '',
  playbookSlots: null,
  trendsData: null,
  trendsFilter: 'all',
  trendsLoading: false,
  inlinePreviews: {}, // key -> { loading, engine, variations, idx, main_text, reply_text, error }
  selfTestResult: null,
  discoveryStatus: null,
  discoveryChecking: false,
  radarLoading: false,
  lastRadarResult: null,
  patternSource: null,
  patternData: null,
  patternLoading: false,
  patternError: '',
  editingSecret: { gemini: false, openai: false, threads_secret: false, threads_token: false },
  swipeFilters: { pillar: 'all', hook_type: 'all', source_type: 'all', q: '', starred: false },
  queueTrack: 'all',
  queueStatus: 'all',
  analyticsTrack: 'all',
  analyticsFilters: {
    sort: 'views_desc',
    q: '',
    pillar: 'all',
    hook: 'all',
    link: 'all',
    period: 'all',
  },
  studio: {
    swipe_id: '',
    source_text: '',
    pillar: 'pesantren_tech',
    gear_id: '',
    angle_note: '',
    seo: null,
    topic_title: '',
    variations: [],
    selectedIdx: 0,
    main_text: '',
    replies_text: '',
    topic_tag: 'Guru Pesantren',
    reply_control: 'everyone',
    scheduled_local: '',
    engine: '',
    warning: '',
    liveScore: null,
  },
};

const TAB_META = {
  overview: ['Beranda', 'Ikuti langkah 1 → 2 → 3 → 4 untuk menumbuhkan follower organik dengan rapi.'],
  ideas: ['1. Cari Ide & Contekan', 'Pilih tab Organik (cari follower) atau Affiliate (rekomendasi alat).'],
  studio: ['2. Tulis Postingan', 'Mode default 100% Organik (tanpa jualan/link) untuk mempercepat pertumbuhan follower.'],
  schedule: ['3. Jadwal & Otomasi', 'Susun rencana 7 hari, cek antrean tayang, dan jalankan tes mesin otomasi.'],
  analytics: ['4. Data & Performa', 'Baca hook pemenang, jam tayang terbaik WIB, dan bedakan hasil Organik vs Affiliate.'],
  gear: ['Gudang Alat Tempur Harian', 'Menu khusus Affiliate — tidak mengganggu alur konten Organik harianmu.'],
  settings: ['API & Panduan Setup', 'Atur kunci Gemini AI, koneksi resmi Meta Threads API, dan panduan lengkap pemula.'],
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString('id-ID');
}

function fmtDateTimeWib(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d) + ' WIB';
}

function utf8Len(str) {
  return new TextEncoder().encode(String(str || '')).length;
}

function toast(message, type = 'success') {
  const box = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

async function copyText(text, label = 'Teks') {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${label} berhasil disalin.`);
  } catch {
    toast('Gagal menyalin otomatis, blok & salin manual.', 'warn');
  }
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.auth_required) {
    window.location.href = '/login';
    throw new Error('Sesi berakhir, mengalihkan ke halaman login...');
  }
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function openModal(title, htmlContent, onBind) {
  document.getElementById('modal-title').textContent = title;
  const body = document.getElementById('modal-body');
  body.innerHTML = htmlContent;
  document.getElementById('modal-backdrop').classList.remove('hidden');
  if (typeof onBind === 'function') onBind(body);
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.add('hidden');
}

function hookLabel(k) {
  return state.bootstrap?.labels?.hooks?.[k] || k || '—';
}

function pillarLabel(k) {
  return state.bootstrap?.labels?.pillars?.[k] || k || '—';
}

function trackBadge(track) {
  return track === 'affiliate'
    ? '<span class="badge badge-amber">AFFILIATE</span>'
    : '<span class="badge badge-emerald">ORGANIK</span>';
}

function defaultScheduleInput() {
  const d = new Date(Date.now() + 7 * 3600_000 + 3600_000 * 3);
  return d.toISOString().slice(0, 16);
}

function localWibToIso(localStr) {
  if (!localStr) return '';
  if (localStr.includes('+') || localStr.endsWith('Z')) return localStr;
  return `${localStr.slice(0, 16)}:00+07:00`;
}

function isoToLocalWibInput(iso) {
  if (!iso) return defaultScheduleInput();
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return defaultScheduleInput();
  const wib = new Date(d.getTime() + 7 * 3600_000);
  return wib.toISOString().slice(0, 16);
}

function wibTodayDateStr(offsetDays = 0) {
  const wib = new Date(Date.now() + 7 * 3600_000 + offsetDays * 86400_000);
  return wib.toISOString().slice(0, 10);
}

function futureWibPreset(minutesFromNow) {
  const wib = new Date(Date.now() + 7 * 3600_000 + minutesFromNow * 60_000);
  return wib.toISOString().slice(0, 16);
}

// --- SVG Charts ---
function renderTrendSvg(snapshots) {
  if (!snapshots || snapshots.length < 2) {
    return '<div class="empty-state">Butuh minimal 2 hari snapshot data untuk grafik tren.</div>';
  }
  const w = 620, h = 216, padL = 48, padR = 46, padT = 22, padB = 30;
  const maxViews = Math.max(...snapshots.map((s) => s.views_24h || 0), 10);
  const rawMinFol = Math.min(...snapshots.map((s) => s.followers_count || 0));
  const rawMaxFol = Math.max(...snapshots.map((s) => s.followers_count || 0));
  const folPad = rawMaxFol === rawMinFol ? Math.max(5, Math.round(rawMaxFol * 0.1)) : Math.max(2, Math.round((rawMaxFol - rawMinFol) * 0.18));
  const minFol = Math.max(0, rawMinFol - folPad);
  const maxFol = rawMaxFol + folPad;
  const xStep = (w - padL - padR) / Math.max(snapshots.length - 1, 1);

  const yViews = (v) => padT + (h - padT - padB) * (1 - v / maxViews);
  const yFol = (f) => padT + (h - padT - padB) * (1 - (f - minFol) / Math.max(maxFol - minFol, 1));
  const viewCoords = snapshots.map((s, i) => ({ x: padL + i * xStep, y: yViews(s.views_24h || 0), v: s.views_24h || 0 }));
  const folCoords = snapshots.map((s, i) => ({ x: padL + i * xStep, y: yFol(s.followers_count || 0), f: s.followers_count || 0 }));
  const viewPts = viewCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const areaD = `M${padL},${h - padB} L${viewPts.join(' L')} L${(padL + (snapshots.length - 1) * xStep).toFixed(1)},${h - padB} Z`;
  const folPts = folCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const labelIdxs = snapshots.length <= 7
    ? snapshots.map((_, i) => i)
    : [0, Math.floor(snapshots.length / 2), snapshots.length - 1];
  const xLabels = [...new Set(labelIdxs)].map((idx) => {
    const lbl = (snapshots[idx].snapshot_date || '').slice(5);
    return `<text x="${(padL + idx * xStep).toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="var(--muted)" font-size="10.5" font-family="var(--font-mono)">${esc(lbl)}</text>`;
  }).join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Grafik tren views dan follower">
      <defs>
        <linearGradient id="gViews" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--cyan)" stop-opacity="0.30" />
          <stop offset="100%" stop-color="var(--cyan)" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${padT}" x2="${w - padR}" y2="${padT}" stroke="var(--border)" stroke-dasharray="3,3" />
      <line x1="${padL}" y1="${(padT + h - padB) / 2}" x2="${w - padR}" y2="${(padT + h - padB) / 2}" stroke="var(--border)" stroke-dasharray="3,3" />
      <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="var(--border-strong)" />
      <path d="${areaD}" fill="url(#gViews)" />
      <polyline points="${viewPts.join(' ')}" fill="none" stroke="var(--cyan)" stroke-width="2.4" />
      <polyline points="${folPts}" fill="none" stroke="var(--emerald)" stroke-width="2.4" stroke-dasharray="6,4" />
      ${viewCoords.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.4" fill="var(--cyan)"><title>${fmtNum(p.v)} views</title></circle>`).join('')}
      ${folCoords.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.4" fill="var(--emerald)"><title>${fmtNum(p.f)} followers</title></circle>`).join('')}
      <text x="${padL - 7}" y="${padT + 4}" text-anchor="end" fill="var(--cyan)" font-size="10" font-family="var(--font-mono)">${fmtNum(maxViews)}</text>
      <text x="${padL - 7}" y="${h - padB}" text-anchor="end" fill="var(--muted)" font-size="10" font-family="var(--font-mono)">0</text>
      <text x="${w - padR + 7}" y="${padT + 4}" text-anchor="start" fill="var(--emerald)" font-size="10" font-family="var(--font-mono)">${fmtNum(maxFol)}</text>
      <text x="${w - padR + 7}" y="${h - padB}" text-anchor="start" fill="var(--emerald)" font-size="10" font-family="var(--font-mono)">${fmtNum(minFol)}</text>
      ${xLabels}
    </svg>
    <div class="chart-legend">
      <span><span class="legend-dot" style="background:var(--cyan);"></span>Views harian (sumbu kiri)</span>
      <span><span class="legend-dot" style="background:var(--emerald);"></span>Followers (sumbu kanan: ${fmtNum(rawMinFol)} → ${fmtNum(rawMaxFol)})</span>
    </div>
  `;
}

function renderBarList(items, colorClass = '') {
  if (!items || !items.length) return '<div class="small-muted">Belum ada data cukup.</div>';
  const max = Math.max(...items.map((x) => x.avgViews || 0), 1);
  return items.map((x) => `
    <div class="bar-row">
      <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(x.label)}">${esc(x.label)}</div>
      <div class="bar-track"><div class="bar-fill ${colorClass}" style="width:${Math.max(4, Math.round((x.avgViews / max) * 100))}%"></div></div>
      <div class="mono" style="text-align:right;font-size:11.5px;">${fmtNum(x.avgViews)}</div>
    </div>
  `).join('');
}

function renderHourBars(hoursInput) {
  // Always normalize to full 24-hour WIB slots (00..23) inside a responsive SVG (never overflows card!)
  const byHour = new Map((hoursInput || []).map((h) => [Number(h.hour), h]));
  const hours = Array.from({ length: 24 }, (_, hr) => {
    const f = byHour.get(hr);
    return f || { hour: hr, label: `${String(hr).padStart(2, '0')}:00`, count: 0, avgViews: 0 };
  });
  const activeCount = hours.filter((h) => h.count > 0).length;
  if (!activeCount) return '<div class="empty-state">Belum ada data jam tayang.</div>';

  const maxViews = Math.max(...hours.map((h) => h.avgViews || 0), 1);
  const bestHour = [...hours].sort((a, b) => (b.avgViews || 0) - (a.avgViews || 0))[0];

  const w = 620, h = 216, padL = 12, padR = 12, padT = 26, padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const slotW = plotW / 24;
  const barW = Math.max(10, slotW - 6);

  const barsSvg = hours.map((hr, i) => {
    const x = padL + i * slotW + (slotW - barW) / 2;
    const isBest = hr.count > 0 && hr.hour === bestHour.hour && hr.avgViews > 0;
    const hasPost = hr.count > 0;
    const bh = hasPost ? Math.max(10, Math.round((hr.avgViews / maxViews) * plotH)) : 4;
    const y = padT + plotH - bh;
    const fill = !hasPost ? 'var(--border)' : (isBest ? 'url(#gBestBar)' : 'var(--emerald)');
    const showVal = hasPost && (hr.avgViews >= maxViews * 0.08 || isBest);
    const valTxt = hr.avgViews >= 1000 ? `${(hr.avgViews / 1000).toFixed(1)}k` : String(hr.avgViews);
    return `
      <g>
        <title>${hr.label} WIB — ${hr.count} post · rata-rata ${fmtNum(hr.avgViews)} views</title>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3.5" fill="${fill}" opacity="${hasPost ? '0.96' : '0.45'}" />
        ${showVal ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="${isBest ? 'var(--amber)' : 'var(--muted)'}" font-size="9.2" font-weight="${isBest ? '700' : '500'}" font-family="var(--font-mono)">${esc(valTxt)}</text>` : ''}
        <text x="${(x + barW / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="${hasPost ? 'var(--text)' : 'var(--muted)'}" font-size="9.5" font-weight="${isBest ? '700' : '400'}" font-family="var(--font-mono)">${String(hr.hour).padStart(2, '0')}</text>
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Slot jam tayang 24 jam WIB">
      <defs>
        <linearGradient id="gBestBar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--amber)" />
          <stop offset="100%" stop-color="var(--emerald)" />
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="var(--border-strong)" />
      ${barsSvg}
    </svg>
    <div class="chart-legend">
      <span><span class="legend-dot" style="background:var(--amber);"></span>Terbaik: <strong>${esc(bestHour.label)} WIB</strong> (${fmtNum(bestHour.avgViews)} views avg)</span>
      <span><span class="legend-dot" style="background:var(--emerald);"></span>Slot aktif (${activeCount}/24 jam)</span>
      <span><span class="legend-dot" style="background:var(--border-strong);"></span>Belum ada post</span>
    </div>
  `;
}

// --- Data Loaders ---
async function loadAnalyticsOnly() {
  const qs = state.analyticsTrack !== 'all' ? `?track=${encodeURIComponent(state.analyticsTrack)}` : '';
  state.analytics = await api(`/api/analytics${qs}`);
}

async function loadAllData() {
  const anQs = state.analyticsTrack !== 'all' ? `?track=${encodeURIComponent(state.analyticsTrack)}` : '';
  const [boot, swipes, gear, drafts, analytics, logs] = await Promise.all([
    api('/api/bootstrap'),
    api('/api/swipes'),
    api('/api/gear'),
    api('/api/drafts'),
    api(`/api/analytics${anQs}`),
    api('/api/logs?limit=80'),
  ]);
  state.bootstrap = boot;
  state.swipes = swipes.items || [];
  state.gear = gear.items || [];
  state.drafts = drafts.items || [];
  state.analytics = analytics;
  state.logs = logs.items || [];
  if (!state.playbook.length) {
    state.playbookPhase = boot.settings?.account_phase || 'follower_first';
  }
  if (!state.playbookSlots) {
    const savedSlots = boot.settings?.posting_slots_wib;
    state.playbookSlots = Array.isArray(savedSlots) && savedSlots.length ? [...savedSlots] : ['05:45', '12:30', '20:15'];
  }
  if (!state.playbookStartDate) {
    state.playbookStartDate = wibTodayDateStr(0);
  }
  updateChrome();
  renderCurrentTab();
}

function activeAiLabel(s) {
  if (!s) return { text: 'AI: Mode Lokal', cls: 'dry' };
  if (s.ai_provider === 'gemini' && s.has_gemini_key) return { text: `AI: Gemini Aktif (${s.gemini_key_preview})`, cls: 'live' };
  if (s.ai_provider === 'openai' && s.has_openai_key) return { text: `AI: OpenAI Aktif`, cls: 'live' };
  return { text: 'AI: Mode Lokal (Gratis)', cls: 'dry' };
}

function updateChrome() {
  const b = state.bootstrap;
  if (!b) return;
  document.getElementById('badge-ideas').textContent = b.counts.swipes ?? 0;
  document.getElementById('badge-gear').textContent = b.counts.gear ?? 0;
  document.getElementById('badge-queue').textContent = (b.counts.drafts_scheduled || 0) + (b.counts.drafts_ready || 0);

  const aiPill = document.getElementById('ai-pill');
  const aiInfo = activeAiLabel(b.settings);
  aiPill.classList.remove('live', 'dry');
  aiPill.classList.add(aiInfo.cls);
  document.getElementById('ai-pill-text').textContent = aiInfo.text;

  const pill = document.getElementById('worker-pill');
  const pillTxt = document.getElementById('worker-pill-text');
  pill.classList.remove('live', 'dry');
  if (b.worker.enabled && !b.worker.dry_run) {
    pill.classList.add('live');
    pillTxt.textContent = 'Otomasi: LIVE Aktif';
  } else if (b.worker.enabled && b.worker.dry_run) {
    pill.classList.add('dry');
    pillTxt.textContent = 'Otomasi: DRY-RUN Aktif';
  } else {
    pillTxt.textContent = b.settings.has_threads_token ? 'Otomasi: Siap · Jeda' : 'Otomasi: Simulasi';
  }

  const logoutBtn = document.getElementById('btn-logout');
  if (logoutBtn) {
    if (b.auth?.authenticated) {
      logoutBtn.classList.remove('hidden');
      logoutBtn.textContent = `Keluar (${b.auth.user?.username || 'admin'})`;
    } else {
      logoutBtn.classList.add('hidden');
    }
  }
}

function switchTab(tab, opts = {}) {
  // Legacy tab alias mapping
  if (tab === 'swipe_organic') { tab = 'ideas'; state.ideasTrack = 'organic'; }
  else if (tab === 'swipe_affiliate') { tab = 'ideas'; state.ideasTrack = 'affiliate'; }
  else if (tab === 'studio_organic') { tab = 'studio'; state.studioTrack = 'organic'; }
  else if (tab === 'studio_affiliate') { tab = 'studio'; state.studioTrack = 'affiliate'; }
  else if (tab === 'playbook') { tab = 'schedule'; state.scheduleSubtab = 'playbook'; }
  else if (tab === 'queue') { tab = 'schedule'; state.scheduleSubtab = 'queue'; }
  else if (tab === 'guide') { tab = 'settings'; state.settingsSubtab = 'guide'; }

  if (opts.ideasTrack) state.ideasTrack = opts.ideasTrack;
  if (opts.studioTrack) state.studioTrack = opts.studioTrack;
  if (opts.scheduleSubtab) state.scheduleSubtab = opts.scheduleSubtab;
  if (opts.settingsSubtab) state.settingsSubtab = opts.settingsSubtab;

  state.tab = tab;
  document.querySelectorAll('.nav-item').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
  const meta = TAB_META[tab] || TAB_META.overview;
  document.getElementById('page-title').textContent = meta[0];
  document.getElementById('page-subtitle').textContent = meta[1];
  renderCurrentTab();
}

function renderCurrentTab() {
  switch (state.tab) {
    case 'overview': renderOverview(); break;
    case 'ideas': renderIdeas(); break;
    case 'studio': renderStudio(); break;
    case 'schedule': renderSchedule(); break;
    case 'analytics': renderAnalytics(); break;
    case 'gear': renderGear(); break;
    case 'settings': renderSettings(); break;
  }
}

// --- TAB: BERANDA (OVERVIEW + BEGINNER CHECKLIST) ---
function renderOverview() {
  const el = document.getElementById('tab-overview');
  const b = state.bootstrap;
  const a = b?.analytics;
  if (!b || !a) return;
  const s = b.settings;
  const hasGeminiReady = s.ai_provider === 'gemini' && s.has_gemini_key;
  const hasOpenAiReady = s.ai_provider === 'openai' && s.has_openai_key;
  const aiReady = hasGeminiReady || hasOpenAiReady;
  const hasToken = Boolean(s.has_threads_token);
  const hasDraft = (b.counts.drafts_total || 0) > 0;
  const workerOn = Boolean(b.worker.enabled);

  el.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="card-head">
        <div>
          <h2>Checklist Pemula — Status Mesinmu Sekarang</h2>
          <span class="card-note">Klik kotak mana saja untuk langsung melengkapi langkahnya.</span>
        </div>
        <button class="btn btn-sm btn-secondary" id="ov-open-guide" type="button">Buka Panduan Otomasi Threads</button>
      </div>
      <div class="check-grid" style="margin-bottom:0;">
        <div class="check-card ${aiReady ? 'done' : ''}" data-go-settings="api">
          <div class="check-title">${aiReady ? '✓' : '1.'} AI Penulis (${hasGeminiReady ? 'Gemini' : (hasOpenAiReady ? 'OpenAI' : 'Lokal')})</div>
          <div class="check-desc">${hasGeminiReady ? `Tersimpan & aktif (${esc(s.gemini_key_preview)})` : (hasOpenAiReady ? 'OpenAI aktif' : 'Opsional — saat ini mode lokal.')}</div>
        </div>
        <div class="check-card ${hasToken ? 'done' : ''}" data-go-settings="guide">
          <div class="check-title">${hasToken ? '✓' : '2.'} Koneksi Threads API</div>
          <div class="check-desc">${hasToken ? `Terhubung ${s.threads_username ? `@${esc(s.threads_username)}` : ''}` : 'Belum terhubung — klik untuk panduan.'}</div>
        </div>
        <div class="check-card ${hasDraft ? 'done' : ''}" data-go="studio">
          <div class="check-title">${hasDraft ? '✓' : '3.'} Buat Post Pertama</div>
          <div class="check-desc">${hasDraft ? `${b.counts.drafts_total} draf / jadwal tersedia.` : 'Klik untuk bikin post organik 1 menit.'}</div>
        </div>
        <div class="check-card ${workerOn ? 'done' : ''}" data-go="schedule">
          <div class="check-title">${workerOn ? '✓' : '4.'} Mesin Otomasi</div>
          <div class="check-desc">${workerOn ? `Aktif (${b.worker.dry_run ? 'Mode Dry-Run Aman' : 'LIVE'})` : 'Klik untuk tes & aktifkan otomatis.'}</div>
        </div>
      </div>
    </div>

    ${a.usingDemo ? `
      <div class="banner banner-amber">
        <div><strong>Data Simulasi Aktif:</strong> Grafik memakai contoh 14 hari. Klik hapus jika sudah siap pakai data asli akunmu.</div>
        <button class="btn btn-sm btn-secondary" id="ov-clear-demo" type="button">Hapus Simulasi</button>
      </div>
    ` : ''}

    <div class="grid-kpi">
      <div class="kpi emerald">
        <div class="kpi-label">Followers Terpantau</div>
        <div class="kpi-value">${fmtNum(a.followersNow)}</div>
        <div class="kpi-sub">${a.followersDelta >= 0 ? '+' : ''}${fmtNum(a.followersDelta)} perubahan</div>
      </div>
      <div class="kpi cyan">
        <div class="kpi-label">Total Views</div>
        <div class="kpi-value">${fmtNum(a.totals.views)}</div>
        <div class="kpi-sub">Rata-rata ${fmtNum(a.avgViews)} views / post</div>
      </div>
      <div class="kpi amber">
        <div class="kpi-label">Ide Contekan Siap Pakai</div>
        <div class="kpi-value">${b.counts.swipes_organic} <span style="font-size:13px;color:var(--muted);">+ ${b.counts.swipes_affiliate} aff</span></div>
        <div class="kpi-sub">Dipisah rapi Organik vs Affiliate</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Jadwal Antre / Terbit</div>
        <div class="kpi-value">${b.counts.drafts_scheduled} <span style="font-size:13px;color:var(--muted);">/ ${b.counts.drafts_published}</span></div>
        <div class="kpi-sub">Mode: ${b.worker.dry_run ? 'Dry-Run (Simulasi)' : 'LIVE'}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <h2>Mulai Cepat (Fase 1 · Fokus Follower)</h2>
          <span class="badge badge-emerald">0% Jualan</span>
        </div>
        <div class="stack">
          <button class="btn btn-primary" data-go="ideas" type="button">Langkah 1 — Pilih Ide Organik (${b.counts.swipes_organic})</button>
          <button class="btn btn-secondary" data-go="studio" type="button">Langkah 2 — Tulis Post Pakai ${hasGeminiReady ? 'Gemini AI' : 'ATM'}</button>
          <button class="btn btn-secondary" data-go="schedule" data-sub="playbook" type="button">Langkah 3 — Susun Jadwal 7 Hari Otomatis</button>
          ${!a.postsCount ? '<button class="btn btn-amber" id="ov-load-demo" type="button">Lihat Contoh Grafik Analitik (Simulasi)</button>' : '<button class="btn btn-secondary" data-go="analytics" type="button">Langkah 4 — Baca Data &amp; Performa</button>'}
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2>Tren Views &amp; Follower</h2>
          <span class="badge ${a.usingDemo ? 'badge-amber' : 'badge-muted'}">${a.usingDemo ? 'Simulasi' : (hasToken ? 'Live API' : 'Belum Sinkron')}</span>
        </div>
        <div class="chart-box">${renderTrendSvg(a.snapshots)}</div>
      </div>
    </div>
  `;

  el.querySelector('#ov-open-guide').addEventListener('click', () => switchTab('settings', { settingsSubtab: 'guide' }));
  el.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.go, btn.dataset.sub ? { scheduleSubtab: btn.dataset.sub } : {}));
  });
  el.querySelectorAll('[data-go-settings]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab('settings', { settingsSubtab: btn.dataset.goSettings }));
  });
  el.querySelector('#ov-load-demo')?.addEventListener('click', async () => {
    await api('/api/analytics/demo', { method: 'POST' });
    toast('Contoh grafik simulasi dimuat.');
    await loadAllData();
  });
  el.querySelector('#ov-clear-demo')?.addEventListener('click', async () => {
    await api('/api/analytics/demo', { method: 'DELETE' });
    toast('Data simulasi dibersihkan.');
    await loadAllData();
  });
}

// --- TAB: 1. CARI IDE & CONTEKAN ---
function swipeSourceLabel(s) {
  if (s.source_type === 'keyword_api') return 'API Keyword';
  if (s.source_type === 'profile_api') return 'API Profil';
  if (s.source_type === 'bulk_import') return 'Impor';
  if (s.source_type === 'own_winner') return 'Pemenang Akun';
  if (s.is_builtin || s.source_type === 'builtin') return 'Bawaan';
  return 'Manual';
}

function isApiSwipe(s) {
  return s.source_type === 'keyword_api' || s.source_type === 'profile_api';
}

async function fetchPatternSummary(source) {
  state.patternSource = source;
  state.patternLoading = true;
  state.patternError = '';
  try {
    const res = await api(`/api/swipes/patterns?source=${encodeURIComponent(source)}`);
    state.patternData = res.patterns || null;
  } catch (err) {
    state.patternError = err.message;
    state.patternData = null;
  } finally {
    state.patternLoading = false;
    if (state.tab === 'ideas') renderIdeas();
  }
}

function renderPatternSummaryHtml(p, source) {
  if (state.patternLoading) {
    return '<div class="small-muted" style="padding:10px 0;">Membaca pola postingan...</div>';
  }
  if (state.patternError) {
    return `<div class="banner banner-rose" style="margin:8px 0 0;">${esc(state.patternError)}</div>`;
  }
  if (!p || !p.totalPosts) {
    if (source === 'api') {
      return '<div class="small-muted" style="padding:10px 0;">Belum ada postingan dari API Threads. Klik <strong>Cek Izin API</strong> lalu <strong>Ambil Pola dari API Threads</strong> di atas. Sambil menunggu izin Meta aktif, kamu bisa lihat tab <strong>Akun Sendiri</strong> atau <strong>Semua Referensi</strong>.</div>';
    }
    return '<div class="small-muted" style="padding:10px 0;">Belum ada postingan pada kategori ini untuk dibaca polanya.</div>';
  }
  return `
    <div class="banner banner-emerald" style="margin:8px 0 10px;"><span>${esc(p.takeaway)}</span></div>
    <div class="pattern-kpi-grid">
      <div class="pattern-kpi"><div class="pattern-kpi-label">Total Post</div><div class="pattern-kpi-val">${fmtNum(p.totalPosts)}</div></div>
      <div class="pattern-kpi"><div class="pattern-kpi-label">Rata-rata Huruf</div><div class="pattern-kpi-val">${fmtNum(p.avgChars)}</div></div>
      <div class="pattern-kpi"><div class="pattern-kpi-label">Rata-rata Baris</div><div class="pattern-kpi-val">${esc(p.avgLines)}</div></div>
      <div class="pattern-kpi"><div class="pattern-kpi-label">Pakai Tanya (?)</div><div class="pattern-kpi-val">${p.questionRate}%</div></div>
      <div class="pattern-kpi"><div class="pattern-kpi-label">Format Daftar</div><div class="pattern-kpi-val">${p.listRate}%</div></div>
    </div>
    <div class="grid-2" style="gap:12px;">
      <div>
        <div class="small-muted" style="font-weight:700;margin-bottom:6px;">Hook Teratas</div>
        <div class="stack" style="gap:5px;">
          ${(p.topHooks || []).map((h) => `
            <div class="space-between" style="font-size:12.5px;">
              <span>${esc(h.label)}</span>
              <span class="badge badge-cyan">${h.count} post (${h.pct}%)</span>
            </div>
          `).join('') || '<span class="small-muted">—</span>'}
        </div>
      </div>
      <div>
        <div class="small-muted" style="font-weight:700;margin-bottom:6px;">Kata Kunci Paling Sering</div>
        <div class="row" style="gap:6px;">
          ${(p.topKeywords || []).map((k) => `<span class="kw-chip">${esc(k.word)} <b>${k.count}</b></span>`).join('') || '<span class="small-muted">—</span>'}
        </div>
      </div>
    </div>
    ${p.sampleOpeners?.length ? `
      <details style="margin-top:10px;">
        <summary class="small-muted" style="cursor:pointer;font-weight:600;">Lihat ${p.sampleOpeners.length} contoh kalimat pembuka</summary>
        <ul style="margin:6px 0 0;padding-left:18px;font-size:12.5px;color:var(--muted);">
          ${p.sampleOpeners.map((op) => `<li style="margin-bottom:4px;">"${esc(op)}"</li>`).join('')}
        </ul>
      </details>
    ` : ''}
  `;
}

function renderDiscoveryBannerHtml(ds) {
  if (!ds) return '';
  const kwOk = Boolean(ds.keyword_search?.ok);
  const pfOk = Boolean(ds.profile_discovery?.ok);
  const needPerm = !kwOk || !pfOk;
  const code10 = [ds.keyword_search?.code, ds.profile_discovery?.code].some((c) => Number(c) === 10 || Number(c) === 403);
  return `
    <div style="margin:10px 0 12px;">
      <div class="row" style="gap:8px;margin-bottom:${needPerm ? '8px' : '0'};">
        <span class="badge ${kwOk ? 'badge-emerald' : 'badge-rose'}">threads_keyword_search: ${kwOk ? 'AKTIF ✓' : `BELUM DIIZINKAN${ds.keyword_search?.code ? ` (code ${ds.keyword_search.code})` : ''}`}</span>
        <span class="badge ${pfOk ? 'badge-emerald' : 'badge-rose'}">threads_profile_discovery: ${pfOk ? 'AKTIF ✓' : `BELUM DIIZINKAN${ds.profile_discovery?.code ? ` (code ${ds.profile_discovery.code})` : ''}`}</span>
      </div>
      ${needPerm ? `
        <div class="banner banner-rose" style="margin-bottom:0;flex-direction:column;align-items:flex-start;gap:6px;">
          <div><strong>Izin baca postingan publik Threads belum aktif pada token saat ini.</strong> ${code10 ? 'Meta mengembalikan code 10 / HTTP 403 (akses belum diizinkan).' : ''}</div>
          <div class="small-muted" style="color:var(--text);">
            <strong>Cara mengaktifkan (resmi Meta):</strong>
            1) Buka <code>developers.facebook.com</code> → App kamu → <strong>Use Cases → Threads API → Permissions</strong>.
            2) Tambahkan izin <code>threads_keyword_search</code> dan <code>threads_profile_discovery</code> (untuk akun publik luas perlu App Review Meta).
            3) Generate ulang Long-Lived Token lalu simpan di menu <strong>API &amp; Panduan Setup</strong>.
          </div>
          ${!kwOk && ds.keyword_search?.error ? `<div class="small-muted">Detail keyword: ${esc(ds.keyword_search.error)}</div>` : ''}
          ${!pfOk && ds.profile_discovery?.error ? `<div class="small-muted">Detail profil: ${esc(ds.profile_discovery.error)}</div>` : ''}
        </div>
      ` : '<div class="banner banner-emerald" style="margin-bottom:0;">Kedua izin API resmi Meta sudah aktif! Kamu siap memindai pola postingan publik.</div>'}
    </div>
  `;
}

function renderIdeas() {
  const el = document.getElementById('tab-ideas');
  const track = state.ideasTrack;
  const isAff = track === 'affiliate';
  const f = state.swipeFilters;
  const sCfg = state.bootstrap?.settings || {};
  const orgCount = state.swipes.filter((s) => (s.content_track || 'organic') === 'organic').length;
  const affCount = state.swipes.filter((s) => s.content_track === 'affiliate').length;
  const apiCount = state.swipes.filter(isApiSwipe).length;
  const ownCount = state.bootstrap?.counts?.my_posts ?? 0;

  if (!state.patternSource) {
    state.patternSource = apiCount > 0 ? 'api' : 'own';
  }
  if (!state.patternData && !state.patternLoading && !state.patternError) {
    fetchPatternSummary(state.patternSource);
  }

  const trackItems = state.swipes.filter((s) => (s.content_track || 'organic') === track);
  const filtered = trackItems.filter((s) => {
    if (f.pillar !== 'all' && s.pillar !== f.pillar) return false;
    if (f.hook_type !== 'all' && s.hook_type !== f.hook_type) return false;
    if (f.source_type && f.source_type !== 'all') {
      if (f.source_type === 'api' && !isApiSwipe(s)) return false;
      else if (f.source_type === 'builtin' && !(s.is_builtin || s.source_type === 'builtin')) return false;
      else if (f.source_type !== 'api' && f.source_type !== 'builtin' && s.source_type !== f.source_type) return false;
    }
    if (f.starred && !s.is_starred) return false;
    if (f.q && !(`${s.text} ${s.author_handle} ${s.topic_tag}`.toLowerCase().includes(f.q.toLowerCase()))) return false;
    return true;
  });

  const pillars = state.bootstrap?.labels?.pillars || {};
  const hooks = state.bootstrap?.labels?.hooks || {};
  const radResult = state.lastRadarResult;

  el.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="space-between" style="margin-bottom:12px;">
        <div class="seg-tabs" role="tablist">
          <button class="seg-tab ${!isAff ? 'active' : ''}" data-it="organic" type="button">Organik · Cari Follower (${orgCount})</button>
          <button class="seg-tab ${isAff ? 'active affiliate' : ''}" data-it="affiliate" type="button">Affiliate · Review Alat (${affCount})</button>
        </div>
        <div class="row">
          <button class="btn btn-sm ${isAff ? 'btn-amber' : 'btn-primary'}" id="sw-btn-add" type="button">+ Tempel Post / URL</button>
          <button class="btn btn-sm btn-secondary" id="sw-btn-bulk" type="button">Impor Banyak (CSV/Teks)</button>
          <button class="btn btn-sm btn-secondary" id="sw-btn-radar" type="button">↓ Radar Pola API</button>
        </div>
      </div>

      <div class="form-grid-4">
        <div class="field" style="margin:0;"><label>Cari kata / akun</label><input type="text" id="sw-q" placeholder="solder, IEM, santri..." value="${esc(f.q)}" /></div>
        <div class="field" style="margin:0;">
          <label>Topik / Pilar</label>
          <select id="sw-pillar"><option value="all">Semua Topik</option>${Object.entries(pillars).map(([k, v]) => `<option value="${esc(k)}" ${f.pillar === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
        </div>
        <div class="field" style="margin:0;">
          <label>Jenis Hook</label>
          <select id="sw-hook"><option value="all">Semua Hook</option>${Object.entries(hooks).map(([k, v]) => `<option value="${esc(k)}" ${f.hook_type === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
        </div>
        <div class="field" style="margin:0;">
          <label>Sumber</label>
          <select id="sw-source">
            <option value="all" ${f.source_type === 'all' ? 'selected' : ''}>Semua Sumber</option>
            <option value="api" ${f.source_type === 'api' ? 'selected' : ''}>Dari API Threads (${apiCount})</option>
            <option value="builtin" ${f.source_type === 'builtin' ? 'selected' : ''}>Blueprint Bawaan</option>
            <option value="manual" ${f.source_type === 'manual' ? 'selected' : ''}>Manual / Tempel</option>
            <option value="bulk_import" ${f.source_type === 'bulk_import' ? 'selected' : ''}>Impor Banyak</option>
            <option value="own_winner" ${f.source_type === 'own_winner' ? 'selected' : ''}>Pemenang Akun</option>
          </select>
        </div>
      </div>
    </div>

    <div class="card radar-panel" id="radar-panel" style="margin-bottom:16px;">
      <div class="space-between" style="margin-bottom:8px;">
        <div class="row" style="gap:8px;">
          <h2 style="margin:0;font-size:15.5px;">Radar Pola API Threads (Resmi Meta)</h2>
          <span class="badge ${apiCount > 0 ? 'badge-emerald' : 'badge-muted'}">${apiCount} post dari API</span>
        </div>
        <div class="row" style="gap:8px;">
          <button class="btn btn-sm btn-secondary" id="rad-check-perm" type="button" ${state.discoveryChecking ? 'disabled' : ''}>${state.discoveryChecking ? 'Mengecek...' : 'Cek Izin API'}</button>
          <button class="btn btn-sm btn-primary" id="rad-run-now" type="button" ${state.radarLoading ? 'disabled' : ''}>${state.radarLoading ? 'Memindai...' : '↻ Ambil Pola dari API Threads'}</button>
        </div>
      </div>
      <div class="small-muted" style="margin-bottom:10px;">
        Baca pola postingan publik lewat API resmi Meta (<code>keyword_search</code> &amp; <code>profile_lookup</code>) — aman tanpa scraping ilegal. Pengaturan keyword &amp; akun tersimpan otomatis saat dipindai.
      </div>

      ${renderDiscoveryBannerHtml(state.discoveryStatus)}

      <div class="form-grid-4" style="margin-bottom:10px;">
        <div class="field" style="margin:0;">
          <label>Kata Kunci (pisah koma)</label>
          <input type="text" id="rad-kw" value="${esc((sCfg.radar_keywords || []).join(', '))}" placeholder="ngoding guru, solder pemula" />
        </div>
        <div class="field" style="margin:0;">
          <label>Urutan Pencarian</label>
          <select id="rad-sort">
            <option value="TOP">TOP (Paling Ramai)</option>
            <option value="RECENT">RECENT (Terbaru)</option>
          </select>
        </div>
        <div class="field" style="margin:0;">
          <label>Limit per Kata/Akun</label>
          <input type="number" id="rad-limit" min="5" max="50" value="15" />
        </div>
        <div class="field" style="margin:0;">
          <label>Akun Publik (tanpa @)</label>
          <input type="text" id="rad-users" value="${esc((sCfg.radar_usernames || []).join(', '))}" placeholder="meta, threads" />
        </div>
      </div>

      <div class="row" style="margin-bottom:10px;justify-content:space-between;">
        <label class="row" style="gap:7px;font-size:12.5px;color:var(--muted);cursor:pointer;">
          <input type="checkbox" id="rad-auto" ${sCfg.radar_auto_enabled ? 'checked' : ''} style="width:auto;" />
          <span>Aktifkan Auto-Radar berkala (setiap ${esc(sCfg.radar_interval_minutes || 180)} menit)</span>
        </label>
        <span class="small-muted">Tip: kalau izin belum aktif, kamu tetap bisa tempel post manual lewat <strong>+ Tempel Post / URL</strong>.</span>
      </div>

      ${radResult ? `
        <div class="banner ${radResult.errors?.length && !radResult.inserted ? 'banner-amber' : 'banner-emerald'}" style="margin-bottom:10px;flex-direction:column;align-items:flex-start;gap:4px;">
          <div><strong>Hasil Radar:</strong> ${radResult.inserted || 0} post baru disimpan dari ${radResult.scanned || 0} hasil dipindai.</div>
          ${radResult.errors?.length ? `<div class="small-muted" style="color:var(--text);">${radResult.errors.slice(0, 3).map((e) => esc(e)).join(' · ')}</div>` : ''}
        </div>
      ` : ''}

      <hr class="divider" style="margin:12px 0;" />
      <div class="space-between" style="margin-bottom:6px;">
        <strong style="font-size:13.5px;">Ringkasan Pola Postingan</strong>
        <div class="seg-tabs">
          <button class="seg-tab ${state.patternSource === 'api' ? 'active' : ''}" data-pat-src="api" type="button">Dari API Threads (${apiCount})</button>
          <button class="seg-tab ${state.patternSource === 'own' ? 'active' : ''}" data-pat-src="own" type="button">Akun Sendiri (${ownCount})</button>
          <button class="seg-tab ${state.patternSource === 'all' ? 'active' : ''}" data-pat-src="all" type="button">Semua Referensi (${state.swipes.length})</button>
        </div>
      </div>
      ${renderPatternSummaryHtml(state.patternData, state.patternSource)}
    </div>

    ${filtered.length ? `
      <div class="grid-2">
        ${filtered.map((s) => `
          <article class="swipe-card">
            <div class="space-between">
              <div class="row" style="gap:6px;">
                ${trackBadge(s.content_track || 'organic')}
                <span class="badge badge-muted">${esc(pillarLabel(s.pillar))}</span>
                <span class="badge badge-cyan">${esc(hookLabel(s.hook_type))}</span>
              </div>
              <span class="mono" style="font-weight:800;color:var(--emerald);font-size:13px;">${s.viral_score}/100</span>
            </div>
            <p class="swipe-text">${esc(s.text)}</p>
            <div class="space-between" style="margin-top:auto;">
              <span class="swipe-meta">${esc(s.author_handle || '—')} · ${esc(swipeSourceLabel(s))}</span>
              <div class="row" style="gap:6px;">
                <button class="btn btn-sm ${isAff ? 'btn-amber' : 'btn-primary'}" data-atm-id="${esc(s.id)}" type="button">→ Tulis di Studio</button>
                <button class="btn-ghost-sm" data-move-track="${esc(s.id)}" type="button" title="Pindah kategori">⇄ ${isAff ? 'Organik' : 'Affiliate'}</button>
                ${!s.is_builtin ? `<button class="btn-ghost-sm" data-del-swipe="${esc(s.id)}" type="button">🗑</button>` : ''}
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    ` : '<div class="empty-state">Tidak ada ide yang cocok dengan filter ini.</div>'}
  `;

  el.querySelectorAll('[data-it]').forEach((b) => b.addEventListener('click', () => { state.ideasTrack = b.dataset.it; renderIdeas(); }));
  el.querySelector('#sw-q').addEventListener('change', (e) => { state.swipeFilters.q = e.target.value; renderIdeas(); });
  el.querySelector('#sw-pillar').addEventListener('change', (e) => { state.swipeFilters.pillar = e.target.value; renderIdeas(); });
  el.querySelector('#sw-hook').addEventListener('change', (e) => { state.swipeFilters.hook_type = e.target.value; renderIdeas(); });
  el.querySelector('#sw-source').addEventListener('change', (e) => { state.swipeFilters.source_type = e.target.value; renderIdeas(); });

  el.querySelector('#rad-check-perm').addEventListener('click', async () => {
    state.discoveryChecking = true;
    renderIdeas();
    try {
      state.discoveryStatus = await api('/api/swipes/discovery-status');
      const okBoth = state.discoveryStatus.keyword_search?.ok && state.discoveryStatus.profile_discovery?.ok;
      toast(okBoth ? 'Kedua izin API Threads aktif!' : 'Sebagian/semua izin API Threads belum aktif.', okBoth ? 'success' : 'warn');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      state.discoveryChecking = false;
      renderIdeas();
    }
  });
  el.querySelector('#rad-auto').addEventListener('change', async (e) => {
    try {
      await api('/api/settings', { method: 'PUT', body: JSON.stringify({ radar_auto_enabled: e.target.checked }) });
      if (state.bootstrap?.settings) state.bootstrap.settings.radar_auto_enabled = e.target.checked;
      toast(`Auto-Radar ${e.target.checked ? 'diaktifkan' : 'dimatikan'}.`);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  el.querySelector('#rad-run-now').addEventListener('click', async () => {
    const keywords = el.querySelector('#rad-kw').value.split(',').map((x) => x.trim()).filter(Boolean);
    const usernames = el.querySelector('#rad-users').value.split(',').map((x) => x.trim().replace(/^@+/, '')).filter(Boolean);
    const search_type = el.querySelector('#rad-sort').value;
    const limit = Math.min(Math.max(Number(el.querySelector('#rad-limit').value) || 15, 5), 50);
    const radar_auto_enabled = el.querySelector('#rad-auto').checked;
    state.radarLoading = true;
    renderIdeas();
    try {
      const res = await api('/api/swipes/radar', {
        method: 'POST',
        body: JSON.stringify({ keywords, usernames, search_type, limit, radar_auto_enabled, save_defaults: true }),
      });
      state.lastRadarResult = res;
      if (res.inserted > 0) {
        state.patternSource = 'api';
        state.patternData = res.patterns || null;
      }
      toast(`Radar selesai: ${res.inserted || 0} post baru dari ${res.scanned || 0} hasil.`, res.errors?.length ? 'warn' : 'success');
      await loadAllData();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      state.radarLoading = false;
      renderIdeas();
    }
  });
  el.querySelectorAll('[data-pat-src]').forEach((b) => {
    b.addEventListener('click', () => { fetchPatternSummary(b.dataset.patSrc); });
  });

  el.querySelectorAll('[data-atm-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = state.swipes.find((x) => x.id === btn.dataset.atmId);
      if (!s) return;
      state.studioTrack = track;
      state.studio.swipe_id = s.id;
      state.studio.source_text = s.text;
      state.studio.pillar = isAff ? 'alat_tempur' : (s.pillar === 'alat_tempur' ? 'pesantren_tech' : s.pillar);
      state.studio.variations = [];
      switchTab('studio', { studioTrack: track });
    });
  });
  el.querySelectorAll('[data-move-track]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextTrack = isAff ? 'organic' : 'affiliate';
      await api(`/api/swipes/${btn.dataset.moveTrack}`, { method: 'PATCH', body: JSON.stringify({ content_track: nextTrack }) });
      toast(`Dipindahkan ke ${nextTrack === 'affiliate' ? 'Affiliate' : 'Organik'}.`);
      await loadAllData();
    });
  });
  el.querySelectorAll('[data-del-swipe]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/swipes/${btn.dataset.delSwipe}`, { method: 'DELETE' });
      state.patternData = null;
      toast('Referensi dihapus.');
      await loadAllData();
    });
  });
  el.querySelector('#sw-btn-add').addEventListener('click', () => openAddSwipeModal(track));
  el.querySelector('#sw-btn-bulk').addEventListener('click', openBulkSwipeModal);
  el.querySelector('#sw-btn-radar').addEventListener('click', () => {
    const panel = el.querySelector('#radar-panel');
    panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.querySelector('#rad-kw')?.focus({ preventScroll: true });
  });
}

function openAddSwipeModal(defaultTrack = 'organic') {
  openModal('Tempel 1 Postingan / URL Referensi', `
    <div class="form-grid-2">
      <div class="field">
        <label>Masuk ke Tab</label>
        <select id="m-sw-track">
          <option value="organic" ${defaultTrack === 'organic' ? 'selected' : ''}>Organik (Cari Follower)</option>
          <option value="affiliate" ${defaultTrack === 'affiliate' ? 'selected' : ''}>Affiliate (Review Alat)</option>
        </select>
      </div>
      <div class="field"><label>Topic Tag</label><input type="text" id="m-sw-tag" placeholder="Audio / Ngoding" /></div>
    </div>
    <div class="field">
      <label>URL Threads Publik (opsional)</label>
      <div class="row" style="flex-wrap:nowrap;">
        <input type="url" id="m-sw-url" placeholder="https://www.threads.net/@akun/post/..." />
        <button class="btn btn-secondary btn-sm" id="m-sw-fetch" type="button" style="white-space:nowrap;">Baca URL</button>
      </div>
      <span class="small-muted" id="m-sw-fetch-note">Jika Threads meminta login, cukup tempel teks postingannya di bawah.</span>
    </div>
    <div class="field"><label>Isi Postingan</label><textarea id="m-sw-text" rows="5" placeholder="Tempel teks postingan di sini..."></textarea></div>
    <div class="form-grid-3">
      <div class="field"><label>Akun (@handle)</label><input type="text" id="m-sw-author" placeholder="@kreator" /></div>
      <div class="field"><label>Views</label><input type="number" id="m-sw-views" value="0" /></div>
      <div class="field"><label>Likes</label><input type="number" id="m-sw-likes" value="0" /></div>
    </div>
    <div class="row" style="justify-content:flex-end;">
      <button class="btn btn-primary" id="m-sw-save" type="button">Simpan &amp; Analisis</button>
    </div>
  `, (box) => {
    box.querySelector('#m-sw-fetch').addEventListener('click', async () => {
      const url = box.querySelector('#m-sw-url').value.trim();
      if (!url) return;
      const note = box.querySelector('#m-sw-fetch-note');
      note.textContent = 'Membaca preview publik...';
      try {
        const res = await api('/api/swipes/fetch-url', { method: 'POST', body: JSON.stringify({ url }) });
        if (res.author_handle) box.querySelector('#m-sw-author').value = res.author_handle;
        if (res.text) box.querySelector('#m-sw-text').value = res.text;
        note.textContent = res.note || 'Selesai.';
      } catch (err) { note.textContent = err.message; }
    });
    box.querySelector('#m-sw-save').addEventListener('click', async () => {
      try {
        await api('/api/swipes', {
          method: 'POST',
          body: JSON.stringify({
            content_track: box.querySelector('#m-sw-track').value,
            source_url: box.querySelector('#m-sw-url').value.trim(),
            text: box.querySelector('#m-sw-text').value.trim(),
            author_handle: box.querySelector('#m-sw-author').value.trim(),
            views: Number(box.querySelector('#m-sw-views').value || 0),
            likes: Number(box.querySelector('#m-sw-likes').value || 0),
            topic_tag: box.querySelector('#m-sw-tag').value.trim(),
          }),
        });
        closeModal();
        toast('Ide postingan disimpan!');
        await loadAllData();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

function openBulkSwipeModal() {
  openModal('Impor Banyak (Teks / CSV / JSON)', `
    <p class="small-muted">Pisahkan tiap postingan dengan baris <code>---</code> atau tempel CSV (kolom <code>text,author,views,likes</code>).</p>
    <textarea id="m-bulk-raw" rows="9" class="mono" placeholder="@kreator\nSiang ngajar, malam ngoding...\n---\n@akun2\nTips solder pemula..."></textarea>
    <div class="row" style="justify-content:flex-end;margin-top:10px;"><button class="btn btn-primary" id="m-bulk-go" type="button">Proses Impor</button></div>
  `, (box) => {
    box.querySelector('#m-bulk-go').addEventListener('click', async () => {
      try {
        const res = await api('/api/swipes/bulk', { method: 'POST', body: JSON.stringify({ raw: box.querySelector('#m-bulk-raw').value }) });
        closeModal();
        toast(`Masuk ${res.inserted} baru (${res.duplicates} duplikat dilewati).`);
        await loadAllData();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

function openRadarModal() {
  const s = state.bootstrap?.settings || {};
  openModal('Radar Threads API (Keyword Resmi)', `
    <div class="banner banner-cyan"><span>Membutuhkan izin resmi Meta <code>threads_keyword_search</code> di tab API &amp; Panduan Setup.</span></div>
    <div class="field"><label>Kata Kunci (pisah koma)</label><input type="text" id="m-rad-kw" value="${esc((s.radar_keywords || []).join(', '))}" /></div>
    <div class="row" style="justify-content:flex-end;"><button class="btn btn-amber" id="m-rad-run" type="button">Pindai Sekarang</button></div>
  `, (box) => {
    box.querySelector('#m-rad-run').addEventListener('click', async () => {
      try {
        const keywords = box.querySelector('#m-rad-kw').value.split(',').map((x) => x.trim()).filter(Boolean);
        const res = await api('/api/swipes/radar', { method: 'POST', body: JSON.stringify({ keywords, limit: 15 }) });
        closeModal();
        toast(`Radar selesai: ${res.inserted} post baru.`, res.errors?.length ? 'warn' : 'success');
        await loadAllData();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// --- TAB: 2. TULIS POSTINGAN (STUDIO) ---
function renderStudio() {
  const el = document.getElementById('tab-studio');
  const track = state.studioTrack;
  const isAff = track === 'affiliate';
  const st = state.studio;
  const s = state.bootstrap?.settings || {};
  const pillars = state.bootstrap?.labels?.pillars || {};
  const pillarOptions = isAff ? Object.entries(pillars) : Object.entries(pillars).filter(([k]) => k !== 'alat_tempur');
  if (!isAff && st.pillar === 'alat_tempur') st.pillar = 'pesantren_tech';

  const repliesArr = st.replies_text.split(/\n---\n/).map((r) => r.trim()).filter(Boolean);
  const bytes = utf8Len(st.main_text);
  const handle = s.persona_handle || '@guru.ngulik';
  const sim = st.liveScore?.similarity;
  const aiStatus = activeAiLabel(s);

  el.innerHTML = `
    <div class="space-between" style="margin-bottom:14px;">
      <div class="seg-tabs">
        <button class="seg-tab ${!isAff ? 'active' : ''}" data-st-track="organic" type="button">Mode Organik · 0% Jualan</button>
        <button class="seg-tab ${isAff ? 'active affiliate' : ''}" data-st-track="affiliate" type="button">Mode Affiliate · Link di Balasan #1</button>
      </div>
      <span class="badge ${aiStatus.cls === 'live' ? 'badge-emerald' : 'badge-amber'}">${esc(aiStatus.text)}</span>
    </div>

    <div class="grid-studio">
      <div class="stack">
        <div class="card">
          <div class="card-head">
            <h2>1. Ide / Referensi ${isAff ? '(Affiliate)' : '(Organik)'}</h2>
            <button class="btn btn-secondary btn-sm" id="st-pick-random" type="button">Acak Ide ${isAff ? 'Affiliate' : 'Organik'}</button>
          </div>
          <div class="field">
            <label>Tempel postingan yang mau dicontek polanya (atau biarkan kosong untuk ide baru)</label>
            <textarea id="st-source" rows="3" placeholder="Opsional — tempel teks referensi di sini...">${esc(st.source_text)}</textarea>
          </div>
          <div class="${isAff ? 'form-grid-2' : 'form-grid-2'}">
            <div class="field">
              <label>Topik / Pilar</label>
              <select id="st-pillar">${pillarOptions.map(([k, v]) => `<option value="${esc(k)}" ${st.pillar === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
            </div>
            ${isAff ? `
              <div class="field">
                <label>Pilih Alat dari Gudang</label>
                <select id="st-gear">
                  <option value="">— Pilih Alat —</option>
                  ${state.gear.map((g) => `<option value="${esc(g.id)}" ${st.gear_id === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}
                </select>
              </div>
            ` : `
              <div class="field">
                <label>Cerita Singkatmu (opsional)</label>
                <input type="text" id="st-angle" value="${esc(st.angle_note)}" placeholder="cth: habis ngajar langsung nyolder IEM" />
              </div>
            `}
          </div>
          ${isAff ? `<div class="field"><label>Pengalaman Pemakaian (opsional)</label><input type="text" id="st-angle" value="${esc(st.angle_note)}" placeholder="cth: dipakai 3 bulan buat servis kabel IEM" /></div>` : ''}
          <button class="btn ${isAff ? 'btn-amber' : 'btn-primary'}" id="st-generate" type="button">✦ Buat 3 Pilihan Tulisan (${s.ai_provider === 'gemini' && s.has_gemini_key ? 'Gemini AI' : 'ATM Lokal'})</button>
          ${st.warning ? `<div class="banner banner-amber" style="margin-top:10px;margin-bottom:0;">${esc(st.warning)}</div>` : ''}
        </div>

        ${st.variations.length ? `
          <div class="card">
            <div class="card-head"><h2>2. Pilih Salah Satu</h2><span class="badge badge-cyan">${esc(st.engine)}</span></div>
            <div class="stack">
              ${st.variations.map((v, idx) => `
                <div class="variation-card ${idx === st.selectedIdx ? 'selected' : ''}" data-var-idx="${idx}">
                  <div class="space-between" style="margin-bottom:5px;">
                    <strong>${esc(v.style)}</strong>
                    <div class="row" style="gap:6px;">
                      <span class="badge badge-emerald">Skor ${v.viral_score}</span>
                      <span class="badge ${v.similarity_score >= 50 ? 'badge-rose' : (v.similarity_score >= 30 ? 'badge-amber' : 'badge-cyan')}">Mirip ${v.similarity_score}%</span>
                    </div>
                  </div>
                  <div class="swipe-text" style="font-size:13px;">${esc(v.main_text)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="card">
          <div class="card-head">
            <h2>3. Edit &amp; Jadwalkan</h2>
            <span class="mono" style="font-size:12px;color:${bytes > 500 ? 'var(--rose)' : 'var(--muted)'};" id="st-byte-counter">${bytes} / 500 byte UTF-8</span>
          </div>
          <div class="field">
            <label>Post Utama</label>
            <textarea id="st-main" rows="5" placeholder="Tulis atau klik 'Buat 3 Pilihan Tulisan' di atas...">${esc(st.main_text)}</textarea>
          </div>
          <div class="field">
            <label>${isAff ? 'Balasan #1 (Link & minus jujur otomatis aman di sini)' : 'Balasan #1 / Lanjutan Utas (opsional)'}</label>
            <textarea id="st-replies" rows="3" placeholder="Pisahkan multi-balasan dengan baris ---">${esc(st.replies_text)}</textarea>
          </div>
          <div class="form-grid-3">
            <div class="field"><label>Topic Tag</label><input type="text" id="st-tag" value="${esc(st.topic_tag)}" /></div>
            <div class="field">
              <label>Yang Boleh Balas</label>
              <select id="st-reply-ctrl">
                <option value="everyone" ${st.reply_control === 'everyone' ? 'selected' : ''}>Semua Orang</option>
                <option value="followers_only" ${st.reply_control === 'followers_only' ? 'selected' : ''}>Follower Saja</option>
              </select>
            </div>
            <div class="field"><label>Jam Tayang (WIB)</label><input type="datetime-local" id="st-sched" value="${esc(st.scheduled_local || defaultScheduleInput())}" /></div>
          </div>

          <div class="row" style="margin-bottom:12px;">
            <span class="small-muted">Ubah cepat:</span>
            <button class="btn-ghost-sm" data-rw="lebih_santai" type="button">Lebih santai</button>
            <button class="btn-ghost-sm" data-rw="lebih_pendek" type="button">Lebih pendek</button>
            <button class="btn-ghost-sm" data-rw="pancing_komen" type="button">Pancing komen</button>
            <button class="btn-ghost-sm" data-rw="jadi_utas" type="button">Jadi utas</button>
            ${isAff ? '<button class="btn-ghost-sm" data-rw="selipkan_gear" type="button">+ Link Alat</button>' : ''}
          </div>

          <div class="row">
            <button class="btn ${isAff ? 'btn-amber' : 'btn-primary'}" id="st-save-sched" type="button">Simpan &amp; Jadwalkan</button>
            <button class="btn btn-secondary" id="st-save-draft" type="button">Simpan Draf</button>
            <button class="btn btn-secondary" id="st-copy" type="button">Salin</button>
          </div>
        </div>
      </div>

      <div class="stack" style="position:sticky;top:20px;">
        <div class="card">
          <div class="card-head">
            <h3>Tampilan di Threads</h3>
            <span id="pv-sim-badge" class="badge ${sim ? (sim.level === 'danger' ? 'badge-rose' : (sim.level === 'warn' ? 'badge-amber' : 'badge-emerald')) : 'badge-muted'}">${sim ? `${esc(sim.label)} (${sim.percent}%)` : 'Guard Anti-Copy'}</span>
          </div>
          <div class="threads-preview">
            <div class="tp-item">
              <div class="tp-avatar-col"><div class="tp-avatar">GN</div>${repliesArr.length ? '<div class="tp-line"></div>' : ''}</div>
              <div>
                <div class="tp-head"><span class="tp-handle">${esc(handle.replace(/^@/, ''))}</span><span class="small-muted">baru saja</span>${st.topic_tag ? `<span class="tp-tag">› ${esc(st.topic_tag)}</span>` : ''}${trackBadge(track)}</div>
                <div class="tp-body" id="pv-main">${esc(st.main_text || 'Hasil tulisanmu tampil di sini...')}</div>
                <div class="tp-actions"><span>♡</span><span>💬</span><span>↻</span><span>➤</span></div>
              </div>
            </div>
            ${repliesArr.map((r, i) => `
              <div class="tp-item">
                <div class="tp-avatar-col"><div class="tp-avatar" style="width:28px;height:28px;font-size:10.5px;">${i + 2}</div>${i < repliesArr.length - 1 ? '<div class="tp-line"></div>' : ''}</div>
                <div>
                  <div class="tp-head"><span class="tp-handle">${esc(handle.replace(/^@/, ''))}</span><span class="small-muted">balasan #${i + 1}</span></div>
                  <div class="tp-body">${esc(r)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h3>Skor Kualitas</h3></div>
          <div id="st-score-body">${renderScoreBody(st.liveScore)}</div>
        </div>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-st-track]').forEach((b) => b.addEventListener('click', () => {
    state.studioTrack = b.dataset.stTrack;
    state.studio.pillar = state.studioTrack === 'affiliate' ? 'alat_tempur' : 'pesantren_tech';
    state.studio.variations = [];
    renderStudio();
  }));

  const syncFields = () => {
    st.source_text = el.querySelector('#st-source').value;
    st.pillar = el.querySelector('#st-pillar').value;
    st.gear_id = isAff ? (el.querySelector('#st-gear')?.value || '') : '';
    st.angle_note = el.querySelector('#st-angle').value;
    st.main_text = el.querySelector('#st-main').value;
    st.replies_text = el.querySelector('#st-replies').value;
    st.topic_tag = el.querySelector('#st-tag').value;
    st.reply_control = el.querySelector('#st-reply-ctrl').value;
    st.scheduled_local = el.querySelector('#st-sched').value;
  };

  let timer;
  const liveCheck = () => {
    syncFields();
    const b = utf8Len(st.main_text);
    const ctr = el.querySelector('#st-byte-counter');
    if (ctr) { ctr.textContent = `${b} / 500 byte UTF-8`; ctr.style.color = b > 500 ? 'var(--rose)' : 'var(--muted)'; }
    const pv = el.querySelector('#pv-main');
    if (pv) pv.textContent = st.main_text || 'Hasil tulisanmu tampil di sini...';
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!st.main_text.trim()) return;
      try {
        st.liveScore = await api('/api/studio/score', {
          method: 'POST',
          body: JSON.stringify({
            main_text: st.main_text,
            thread_replies: st.replies_text.split(/\n---\n/).map((r) => r.trim()).filter(Boolean),
            topic_tag: st.topic_tag,
            source_text: st.source_text,
          }),
        });
        const sb = el.querySelector('#st-score-body');
        if (sb) sb.innerHTML = renderScoreBody(st.liveScore);
        const badge = el.querySelector('#pv-sim-badge');
        if (badge && st.liveScore.similarity) {
          const s2 = st.liveScore.similarity;
          badge.className = `badge ${s2.level === 'danger' ? 'badge-rose' : (s2.level === 'warn' ? 'badge-amber' : 'badge-emerald')}`;
          badge.textContent = `${s2.label} (${s2.percent}%)`;
        }
      } catch { /* skip */ }
    }, 350);
  };
  el.querySelector('#st-source').addEventListener('input', liveCheck);
  el.querySelector('#st-main').addEventListener('input', liveCheck);
  el.querySelector('#st-replies').addEventListener('input', liveCheck);
  el.querySelector('#st-tag').addEventListener('input', liveCheck);

  el.querySelector('#st-pick-random').addEventListener('click', () => {
    const pool = state.swipes.filter((x) => (x.content_track || 'organic') === track);
    if (!pool.length) return;
    const p = pool[Math.floor(Math.random() * pool.length)];
    st.swipe_id = p.id;
    st.source_text = p.text;
    st.pillar = isAff ? 'alat_tempur' : (p.pillar === 'alat_tempur' ? 'pesantren_tech' : p.pillar);
    renderStudio();
  });

  el.querySelector('#st-generate').addEventListener('click', async () => {
    syncFields();
    const btn = el.querySelector('#st-generate');
    btn.disabled = true;
    btn.textContent = 'Sedang menulis 3 pilihan...';
    try {
      const res = await api('/api/studio/generate', {
        method: 'POST',
        body: JSON.stringify({
          content_track: track,
          mode: isAff ? 'gear_review' : 'organic',
          swipe_id: st.swipe_id,
          source_text: st.source_text,
          pillar: st.pillar,
          gear_id: isAff ? st.gear_id : '',
          angle_note: st.angle_note,
          seo: st.seo || null,
          topic_title: st.topic_title || '',
        }),
      });
      st.variations = res.variations || [];
      st.engine = res.engine || '';
      st.warning = res.warning || '';
      st.selectedIdx = 0;
      if (st.variations[0]) {
        const v = st.variations[0];
        st.main_text = v.main_text;
        st.replies_text = (v.thread_replies || []).join('\n---\n');
        st.topic_tag = v.topic_tag || '';
        st.liveScore = { total: v.viral_score, breakdown: v.score_breakdown, reasons: v.reasons, similarity: v.similarity };
      }
      toast(`Berhasil! 3 variasi dibuat pakai ${st.engine}.`);
      renderStudio();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = '✦ Buat 3 Pilihan Tulisan';
    }
  });

  el.querySelectorAll('[data-var-idx]').forEach((card) => {
    card.addEventListener('click', () => {
      const idx = Number(card.dataset.varIdx);
      const v = st.variations[idx];
      if (!v) return;
      st.selectedIdx = idx;
      st.main_text = v.main_text;
      st.replies_text = (v.thread_replies || []).join('\n---\n');
      st.topic_tag = v.topic_tag || st.topic_tag;
      st.liveScore = { total: v.viral_score, breakdown: v.score_breakdown, reasons: v.reasons, similarity: v.similarity };
      renderStudio();
    });
  });

  el.querySelectorAll('[data-rw]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      syncFields();
      if (!st.main_text.trim()) return toast('Isi post utama dulu.', 'warn');
      try {
        const res = await api('/api/studio/rewrite', {
          method: 'POST',
          body: JSON.stringify({
            main_text: st.main_text,
            thread_replies: st.replies_text.split(/\n---\n/).map((r) => r.trim()).filter(Boolean),
            action: btn.dataset.rw,
            gear_id: isAff ? st.gear_id : '',
            source_text: st.source_text,
          }),
        });
        st.main_text = res.main_text;
        st.replies_text = (res.thread_replies || []).join('\n---\n');
        st.liveScore = { total: res.viral_score, breakdown: res.score_breakdown, reasons: res.reasons, similarity: res.similarity };
        renderStudio();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  const saveDraft = async (status) => {
    syncFields();
    if (!st.main_text.trim()) return toast('Teks post utama wajib diisi.', 'warn');
    try {
      await api('/api/drafts', {
        method: 'POST',
        body: JSON.stringify({
          content_track: track,
          swipe_id: st.swipe_id,
          gear_id: isAff ? st.gear_id : '',
          mode: isAff ? 'gear_review' : 'organic',
          pillar: st.pillar,
          topic_tag: st.topic_tag,
          reply_control: st.reply_control,
          main_text: st.main_text,
          thread_replies: st.replies_text.split(/\n---\n/).map((r) => r.trim()).filter(Boolean),
          source_text: st.source_text,
          status,
          scheduled_at: status === 'scheduled' ? localWibToIso(st.scheduled_local || defaultScheduleInput()) : '',
        }),
      });
      toast(status === 'scheduled' ? 'Masuk ke menu 3. Jadwal & Otomasi!' : 'Tersimpan sebagai Draf.');
      await loadAllData();
    } catch (err) { toast(err.message, 'error'); }
  };

  el.querySelector('#st-save-sched').addEventListener('click', () => saveDraft('scheduled'));
  el.querySelector('#st-save-draft').addEventListener('click', () => saveDraft('draft'));
  el.querySelector('#st-copy').addEventListener('click', () => {
    syncFields();
    const full = [st.main_text, ...st.replies_text.split(/\n---\n/).map((r) => r.trim()).filter(Boolean).map((r, i) => `\n[Balasan #${i + 1}]\n${r}`)].join('\n');
    copyText(full, 'Post + balasan');
  });
}

function renderScoreBody(scored) {
  if (!scored) return '<div class="small-muted">Ketik atau buat tulisan untuk melihat skor.</div>';
  const rows = Object.values(scored.breakdown || {}).map((m) => `
    <div class="bar-row" style="grid-template-columns:125px minmax(0,1fr) 38px;">
      <span>${esc(m.label)}</span>
      <div class="bar-track"><div class="bar-fill ${m.score / m.max >= 0.75 ? '' : (m.score / m.max >= 0.5 ? 'amber' : 'rose')}" style="width:${Math.round((m.score / m.max) * 100)}%"></div></div>
      <span class="mono" style="text-align:right;font-size:11px;">${m.score}/${m.max}</span>
    </div>
  `).join('');
  return `
    <div class="score-ring-wrap">
      <div class="score-big">${scored.total}</div>
      <div class="small-muted">dari 100 · Target ≥ 75</div>
    </div>
    ${rows}
  `;
}

// --- TAB: 3. JADWAL & OTOMASI (UNIFIED QUEUE + PLAYBOOK + LOGS + SELF-TEST) ---
function renderSchedule() {
  const el = document.getElementById('tab-schedule');
  const s = state.bootstrap?.settings || {};
  const w = state.bootstrap?.worker || {};
  const sub = state.scheduleSubtab;

  el.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="space-between" style="margin-bottom:12px;">
        <div>
          <h2 style="margin:0;font-size:16px;">Status Mesin Otomasi: ${w.enabled ? (w.dry_run ? 'AKTIF (Dry-Run Aman)' : 'AKTIF (LIVE ke Threads)') : 'DIJEDA'}</h2>
          <span class="small-muted">
            ${w.scheduled_count ? `${w.scheduled_count} post antre · Berikutnya: ${fmtDateTimeWib(w.next_scheduled_at)}` : 'Belum ada post di antrean jadwal.'}
            ${s.has_threads_token ? ' · Token Threads Tersimpan ✓' : ' · Token Threads belum diisi (aman mode Simulasi)'}
          </span>
        </div>
        <div class="row">
          <button class="btn btn-sm btn-secondary" id="sc-selftest" type="button">Tes Mesin Otomasi</button>
          <button class="btn btn-sm btn-secondary" id="sc-run-due" type="button">Jalankan Jatuh Tempo</button>
          <button class="btn btn-sm ${w.enabled ? 'btn-danger' : 'btn-primary'}" id="sc-toggle-worker" type="button">${w.enabled ? 'Jeda Otomasi' : 'Aktifkan Otomasi'}</button>
        </div>
      </div>

      ${state.selfTestResult ? `
        <div class="stack" style="gap:8px;margin-bottom:12px;">
          ${state.selfTestResult.checks.map((c) => `
            <div class="selftest-row ${c.ok ? 'ok' : (c.optional ? 'opt' : 'fail')}">
              <span style="font-weight:800;">${c.ok ? '✓' : (c.optional ? '!' : '×')}</span>
              <div><strong>${esc(c.label)}</strong><div class="small-muted">${esc(c.detail)}</div></div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <div class="space-between">
        <div class="seg-tabs">
          <button class="seg-tab ${sub === 'queue' ? 'active' : ''}" data-sc-sub="queue" type="button">Antrean Tayang (${state.drafts.length})</button>
          <button class="seg-tab ${sub === 'playbook' ? 'active' : ''}" data-sc-sub="playbook" type="button">Rencana 7 Hari</button>
          <button class="seg-tab ${sub === 'logs' ? 'active' : ''}" data-sc-sub="logs" type="button">Log Mesin (${state.logs.length})</button>
        </div>
        <button class="btn-ghost-sm" id="sc-open-guide" type="button">? Panduan Koneksi Threads</button>
      </div>
    </div>

    <div id="sc-body"></div>
  `;

  el.querySelectorAll('[data-sc-sub]').forEach((b) => b.addEventListener('click', () => { state.scheduleSubtab = b.dataset.scSub; renderSchedule(); }));
  el.querySelector('#sc-open-guide').addEventListener('click', () => switchTab('settings', { settingsSubtab: 'guide' }));

  el.querySelector('#sc-toggle-worker').addEventListener('click', async () => {
    const next = !w.enabled;
    await api('/api/settings', { method: 'PUT', body: JSON.stringify({ automation_enabled: next }) });
    toast(next ? `Mesin otomasi DIAKTIFKAN (${s.automation_dry_run ? 'DRY-RUN' : 'LIVE'}).` : 'Mesin otomasi dijeda.');
    await loadAllData();
  });

  el.querySelector('#sc-selftest').addEventListener('click', async () => {
    const btn = el.querySelector('#sc-selftest');
    btn.disabled = true;
    btn.textContent = 'Menguji...';
    try {
      state.selfTestResult = await api('/api/automation/self-test', { method: 'POST' });
      toast(state.selfTestResult.ok ? 'Semua komponen inti otomasi SIAP!' : 'Ada bagian yang perlu dicek.', state.selfTestResult.ok ? 'success' : 'warn');
      await loadAllData();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Tes Mesin Otomasi';
    }
  });

  el.querySelector('#sc-run-due').addEventListener('click', async () => {
    try {
      const r = await api('/api/worker/run-due', { method: 'POST' });
      if (r.processed > 0) toast(`Berhasil memproses ${r.processed} post jatuh tempo!`);
      else if (r.skipped === 'belum_jatuh_tempo') toast(`Belum ada yang jatuh tempo. Berikutnya: ${fmtDateTimeWib(r.nextScheduledAt)}`, 'warn');
      else if (r.skipped === 'antrean_kosong') toast('Antrean jadwal masih kosong.', 'warn');
      else toast(`Dilewati: ${r.skipped || 'tidak ada jadwal'}`, 'warn');
      await loadAllData();
    } catch (err) { toast(err.message, 'error'); }
  });

  const body = el.querySelector('#sc-body');
  if (sub === 'queue') renderQueueBody(body, Boolean(s.automation_dry_run));
  else if (sub === 'playbook') renderPlaybookBody(body);
  else renderLogsBody(body);
}

function renderQueueBody(container, dry) {
  const autoDel = state.bootstrap?.settings?.auto_delete_published !== false;
  const dryRunCount = state.drafts.filter((d) => d.status === 'published' && d.is_dry_run).length;
  const livePubCount = state.drafts.filter((d) => d.status === 'published' && !d.is_dry_run).length;
  const trackPool = state.drafts.filter((d) => state.queueTrack === 'all' || (d.content_track || 'organic') === state.queueTrack);
  const filtered = trackPool.filter((d) => state.queueStatus === 'all' || d.status === state.queueStatus);

  container.innerHTML = `
    ${dryRunCount > 0 ? `
      <div class="banner banner-amber">
        <div>
          <strong>${dryRunCount} post masih berstatus SIMULASI (Dry-Run)</strong> — post ini <strong>belum tayang ke akun Threads asli</strong>.
          ${dry ? 'Matikan Mode Dry-Run dulu di API &amp; Panduan Setup bila siap tayang asli.' : 'Klik tombol di kanan untuk mengembalikan semua ke antrean <strong>TERJADWAL LIVE</strong> (waktu lewat otomatis digeser ke slot jam berikutnya).'}
        </div>
        <button class="btn btn-sm btn-amber" id="q-restore-all" type="button">↺ Pulihkan Semua (${dryRunCount}) ke Jadwal</button>
      </div>
    ` : ''}

    <div class="auto-del-bar">
      <div class="row" style="gap:8px;">
        <button class="btn btn-sm ${autoDel ? 'btn-primary' : 'btn-secondary'}" id="q-toggle-autodel" type="button">
          ${autoDel ? '✓ Auto-Hapus Terpost: ON' : 'Auto-Hapus Terpost: OFF'}
        </button>
        ${livePubCount > 0 ? `<button class="btn btn-sm btn-danger" id="q-clear-published" type="button">🗑 Bersihkan Terpost (${livePubCount})</button>` : ''}
      </div>
      <span class="small-muted">Post yang sudah tayang otomatis dihapus dari antrean agar tidak menumpuk. Riwayat performa &amp; proteksi anti-duplikat 7 hari tetap aman di <strong>4. Data &amp; Performa</strong>.</span>
    </div>

    <div class="row" style="margin-bottom:12px;">
      <button class="btn btn-sm ${state.queueTrack === 'all' ? 'btn-primary' : 'btn-secondary'}" data-qt="all" type="button">Semua (${state.drafts.length})</button>
      <button class="btn btn-sm ${state.queueTrack === 'organic' ? 'btn-primary' : 'btn-secondary'}" data-qt="organic" type="button">Organik (${state.drafts.filter((d) => (d.content_track || 'organic') === 'organic').length})</button>
      <button class="btn btn-sm ${state.queueTrack === 'affiliate' ? 'btn-amber' : 'btn-secondary'}" data-qt="affiliate" type="button">Affiliate (${state.drafts.filter((d) => d.content_track === 'affiliate').length})</button>
      <select id="q-status" style="width:auto;margin-left:auto;">
        <option value="all" ${state.queueStatus === 'all' ? 'selected' : ''}>Semua Status</option>
        <option value="scheduled" ${state.queueStatus === 'scheduled' ? 'selected' : ''}>Terjadwal</option>
        <option value="draft" ${state.queueStatus === 'draft' ? 'selected' : ''}>Draf</option>
        <option value="published" ${state.queueStatus === 'published' ? 'selected' : ''}>Terbit / Simulasi</option>
        <option value="failed" ${state.queueStatus === 'failed' ? 'selected' : ''}>Gagal</option>
      </select>
    </div>
    ${filtered.length ? `
      <div class="stack">
        ${filtered.map((d) => {
          const isRealLive = d.status === 'published' && !d.is_dry_run;
          return `
          <article class="card">
            <div class="space-between" style="margin-bottom:8px;">
              <div class="row" style="gap:6px;">
                ${trackBadge(d.content_track || 'organic')}
                <span class="badge ${isRealLive ? 'badge-emerald' : (d.is_dry_run ? 'badge-amber' : (d.status === 'failed' ? 'badge-rose' : 'badge-cyan'))}">${esc(d.status.toUpperCase())}${d.is_dry_run ? ' · SIMULASI' : ''}</span>
                ${d.scheduled_at ? `<span class="mono small-muted">◷ ${esc(fmtDateTimeWib(d.scheduled_at))}</span>` : '<span class="small-muted">Belum dijadwalkan</span>'}
              </div>
              <div class="row" style="gap:6px;">
                ${!isRealLive ? `<button class="btn btn-sm btn-secondary" data-resched-id="${esc(d.id)}" type="button">◷ Atur Waktu</button>` : ''}
                ${!isRealLive ? `<button class="btn btn-sm ${dry ? 'btn-amber' : 'btn-primary'}" data-pub-id="${esc(d.id)}" type="button">${dry ? 'Uji Dry-Run' : (d.is_dry_run ? 'Tayangkan LIVE' : 'Terbitkan LIVE')}</button>` : ''}
                ${d.published_permalink ? `<a class="btn btn-sm btn-secondary" href="${esc(d.published_permalink)}" target="_blank" rel="noreferrer">Buka Post ↗</a>` : ''}
                <button class="btn-ghost-sm" data-del-drf="${esc(d.id)}" type="button">🗑</button>
              </div>
            </div>
            <p class="swipe-text">${esc(d.main_text)}</p>
            ${d.thread_replies?.length ? `<div class="small-muted" style="margin-top:8px;border-left:2px solid var(--emerald);padding-left:10px;"><strong>Balasan #1:</strong> ${esc(d.thread_replies[0])}</div>` : ''}
            ${d.publish_error ? `<div class="small-muted" style="color:var(--rose);margin-top:6px;">Error: ${esc(d.publish_error)}</div>` : ''}
          </article>
        `;
        }).join('')}
      </div>
    ` : '<div class="empty-state">Belum ada post di filter ini. Buat di menu <strong>2. Tulis Postingan</strong> atau tab <strong>Rencana 7 Hari</strong>.</div>'}
  `;

  container.querySelector('#q-toggle-autodel')?.addEventListener('click', async () => {
    try {
      const next = !autoDel;
      await api('/api/settings', { method: 'PUT', body: JSON.stringify({ auto_delete_published: next }) });
      if (state.bootstrap?.settings) state.bootstrap.settings.auto_delete_published = next;
      toast(`Auto-Hapus Terpost ${next ? 'diaktifkan' : 'dimatikan'}.`);
      renderSchedule();
    } catch (err) { toast(err.message, 'error'); }
  });
  container.querySelector('#q-clear-published')?.addEventListener('click', async () => {
    try {
      const r = await api('/api/drafts/clear-published', { method: 'POST', body: JSON.stringify({}) });
      toast(`${r.deleted} post terbit dibersihkan dari antrean (data performa tetap aman).`);
      await loadAllData();
    } catch (err) { toast(err.message, 'error'); }
  });
  container.querySelector('#q-restore-all')?.addEventListener('click', async () => {
    try {
      const r = await api('/api/drafts/restore-dry-run', { method: 'POST', body: JSON.stringify({ reassign_slots: true }) });
      toast(`${r.restored} post dikembalikan & disusun ulang rapi ke slot WIB berikutnya!`);
      await loadAllData();
    } catch (err) { toast(err.message, 'error'); }
  });
  container.querySelectorAll('[data-qt]').forEach((b) => b.addEventListener('click', () => { state.queueTrack = b.dataset.qt; renderSchedule(); }));
  container.querySelector('#q-status').addEventListener('change', (e) => { state.queueStatus = e.target.value; renderSchedule(); });
  container.querySelectorAll('[data-resched-id]').forEach((b) => {
    b.addEventListener('click', () => {
      const d = state.drafts.find((x) => x.id === b.dataset.reschedId);
      if (!d) return;
      openRescheduleModal(d);
    });
  });
  container.querySelectorAll('[data-pub-id]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        const res = await api(`/api/drafts/${b.dataset.pubId}/publish`, { method: 'POST', body: JSON.stringify({}) });
        toast(res.result.dryRun
          ? 'Uji Dry-Run selesai (belum tayang ke akun asli).'
          : (res.result.autoDeleted ? 'Berhasil tayang LIVE & otomatis dihapus dari antrean!' : 'Berhasil tayang LIVE di Threads!'));
        await loadAllData();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
  container.querySelectorAll('[data-del-drf]').forEach((b) => {
    b.addEventListener('click', async () => {
      await api(`/api/drafts/${b.dataset.delDrf}`, { method: 'DELETE' });
      toast('Draf dihapus.');
      await loadAllData();
    });
  });
}

function openRescheduleModal(draft) {
  const initLocal = isoToLocalWibInput(draft.scheduled_at);
  const today = wibTodayDateStr(0);
  const tomorrow = wibTodayDateStr(1);
  openModal('Atur Waktu Tayang Post (WIB)', `
    <p class="small-muted" style="margin-top:0;">${esc((draft.main_text || '').slice(0, 110))}…</p>
    <div class="field">
      <label>Tanggal &amp; Jam Tayang (WIB)</label>
      <input type="datetime-local" id="mr-dt" value="${esc(initLocal)}" />
    </div>
    <div class="row" style="margin-bottom:14px;">
      <span class="small-muted">Preset cepat:</span>
      <button class="btn-ghost-sm" data-preset="${futureWibPreset(2)}" type="button">+2 menit</button>
      <button class="btn-ghost-sm" data-preset="${futureWibPreset(60)}" type="button">+1 jam</button>
      <button class="btn-ghost-sm" data-preset="${today}T12:30" type="button">Hari ini 12:30</button>
      <button class="btn-ghost-sm" data-preset="${today}T20:15" type="button">Hari ini 20:15</button>
      <button class="btn-ghost-sm" data-preset="${tomorrow}T05:45" type="button">Besok 05:45</button>
    </div>
    <div class="row" style="justify-content:flex-end;">
      <button class="btn btn-primary" id="mr-save" type="button">Simpan &amp; Jadwalkan</button>
    </div>
  `, (box) => {
    box.querySelectorAll('[data-preset]').forEach((p) => {
      p.addEventListener('click', () => { box.querySelector('#mr-dt').value = p.dataset.preset; });
    });
    box.querySelector('#mr-save').addEventListener('click', async () => {
      const val = box.querySelector('#mr-dt').value;
      if (!val) return toast('Pilih tanggal & jam terlebih dahulu.', 'warn');
      try {
        await api(`/api/drafts/${draft.id}/reschedule`, {
          method: 'POST',
          body: JSON.stringify({ scheduled_at: localWibToIso(val), reset_status: true }),
        });
        closeModal();
        toast(`Dijadwalkan ke ${fmtDateTimeWib(localWibToIso(val))}!`);
        await loadAllData();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

function trendSourceBadge(src, label) {
  if (src === 'calendar') return `<span class="badge badge-emerald">${esc(label || 'Hari Besar')}</span>`;
  if (src === 'google_trend') return `<span class="badge badge-amber">${esc(label || 'Google Trends ID')}</span>`;
  if (src === 'niche_news') return `<span class="badge badge-cyan">${esc(label || 'Berita Trend')}</span>`;
  return `<span class="badge badge-muted">${esc(label || 'Evergreen')}</span>`;
}

async function loadWeeklyTrends(forceRefresh = false) {
  state.trendsLoading = true;
  if (state.tab === 'schedule' && state.scheduleSubtab === 'playbook') renderSchedule();
  try {
    const dt = state.playbookStartDate || wibTodayDateStr(0);
    state.trendsData = await api(`/api/trends/weekly?start_date=${encodeURIComponent(dt)}&refresh=${forceRefresh ? '1' : '0'}`);
  } catch (err) {
    toast(`Gagal memuat Google Trends: ${err.message}`, 'warn');
  } finally {
    state.trendsLoading = false;
    if (state.tab === 'schedule' && state.scheduleSubtab === 'playbook') renderSchedule();
  }
}

async function generateInlinePreview(key, { topic_title, hook_angle, source_text, pillar, content_track, seo, gear_id }) {
  state.inlinePreviews[key] = { loading: true, variations: [], idx: 0, main_text: '', reply_text: '', engine: '', error: '' };
  renderSchedule();
  try {
    const res = await api('/api/studio/generate', {
      method: 'POST',
      body: JSON.stringify({
        content_track: content_track || 'organic',
        mode: content_track === 'affiliate' ? 'gear_review' : 'organic',
        source_text: source_text || topic_title || '',
        pillar: pillar || 'pesantren_tech',
        gear_id: content_track === 'affiliate' ? (gear_id || '') : '',
        angle_note: [topic_title, hook_angle].filter(Boolean).join(' — '),
        seo: seo || null,
        topic_title: topic_title || '',
      }),
    });
    const vars = res.variations || [];
    const first = vars[0] || { main_text: '', thread_replies: [], viral_score: 0 };
    state.inlinePreviews[key] = {
      loading: false,
      engine: res.engine || 'local-atm',
      variations: vars,
      idx: 0,
      main_text: first.main_text || '',
      reply_text: (first.thread_replies || []).join('\n---\n'),
      topic_tag: seo?.topic_tag || first.topic_tag || '',
      viral_score: first.viral_score || 0,
      error: '',
    };
  } catch (err) {
    state.inlinePreviews[key] = { loading: false, variations: [], idx: 0, main_text: '', reply_text: '', engine: '', error: err.message };
  }
  if (state.tab === 'schedule' && state.scheduleSubtab === 'playbook') renderSchedule();
}

function renderInlinePreviewBox(key) {
  const pv = state.inlinePreviews[key];
  if (!pv) return '';
  if (pv.loading) {
    return `<div class="draft-preview-box"><span class="small-muted">✦ Gemini sedang meramu 3 draf utas + balasan #1...</span></div>`;
  }
  if (pv.error) {
    return `<div class="draft-preview-box" style="border-color:var(--rose);"><span class="small-muted" style="color:var(--rose);">Gagal: ${esc(pv.error)}</span></div>`;
  }
  const activeVar = pv.variations[pv.idx] || {};
  const bytes = utf8Len(pv.main_text);
  return `
    <div class="draft-preview-box" data-pv-key="${esc(key)}">
      <div class="draft-preview-head">
        <span class="badge badge-cyan">${esc(pv.engine)} · ${esc(activeVar.style || `Variasi ${pv.idx + 1}`)}</span>
        <span class="mono" style="color:${bytes > 500 ? 'var(--rose)' : 'var(--muted)'};" data-pv-bytes="${esc(key)}">${bytes}/500 B</span>
      </div>
      <div>
        <div class="draft-preview-label"><span>Post Utama</span><span style="color:var(--emerald);">Skor ${activeVar.viral_score || pv.viral_score || 0}</span></div>
        <textarea data-pv-main="${esc(key)}" rows="4">${esc(pv.main_text)}</textarea>
      </div>
      <div>
        <div class="draft-preview-label"><span>Balasan #1 (Utas)</span></div>
        <textarea class="reply-ta" data-pv-reply="${esc(key)}" rows="2">${esc(pv.reply_text)}</textarea>
      </div>
      <div class="row" style="gap:5px;">
        <button class="btn btn-sm btn-primary" data-pv-save="${esc(key)}" type="button">✓ Simpan &amp; Jadwalkan</button>
        ${pv.variations.length > 1 ? `<button class="btn-ghost-sm" data-pv-next="${esc(key)}" type="button">↻ Variasi ${pv.idx + 1}/${pv.variations.length}</button>` : ''}
        <button class="btn-ghost-sm" data-pv-studio="${esc(key)}" type="button">Edit di Studio</button>
        <button class="btn-ghost-sm" data-pv-close="${esc(key)}" type="button" title="Tutup preview">×</button>
      </div>
    </div>
  `;
}

function renderPlaybookBody(container) {
  const orgCount = state.playbook.filter((s) => (s.content_track || 'organic') === 'organic').length;
  const affCount = state.playbook.filter((s) => s.content_track === 'affiliate').length;
  const slots = state.playbookSlots || ['05:45', '12:30', '20:15'];

  // Auto-load trends once when user opens Rencana 7 Hari
  if (!state.trendsData && !state.trendsLoading) {
    setTimeout(() => loadWeeklyTrends(false), 10);
  }

  const allTopics = state.trendsData?.topics || [];
  const tMeta = state.trendsData?.meta || {};
  const filteredTopics = allTopics.filter((t) => state.trendsFilter === 'all' || t.source === state.trendsFilter);

  container.innerHTML = `
    <div class="card" style="margin-bottom:14px;">
      <div class="form-grid-3" style="margin-bottom:12px;">
        <div class="field" style="margin:0;">
          <label>Mode Rencana</label>
          <select id="pb-phase">
            <option value="follower_first" ${state.playbookPhase === 'follower_first' ? 'selected' : ''}>Fase 1: Cari Follower (100% Organik)</option>
            <option value="hybrid" ${state.playbookPhase === 'hybrid' ? 'selected' : ''}>Fase 2: Hibrida (80% Organik / 20% Affiliate)</option>
            <option value="affiliate_push" ${state.playbookPhase === 'affiliate_push' ? 'selected' : ''}>Fase 3: Kampanye Affiliate (50/50)</option>
          </select>
        </div>
        <div class="field" style="margin:0;">
          <label>Tanggal Mulai (WIB)</label>
          <input type="date" id="pb-start" value="${esc(state.playbookStartDate || wibTodayDateStr(0))}" />
        </div>
        <div class="field" style="margin:0;">
          <label>Jam Post Harian (WIB · 1–4 slot)</label>
          <div class="row" style="gap:6px;">
            ${slots.map((t, i) => `
              <div class="row" style="gap:2px;flex-wrap:nowrap;">
                <input type="time" data-slot-i="${i}" value="${esc(t)}" style="width:98px;padding:7px 8px;" />
                ${slots.length > 1 ? `<button class="btn-ghost-sm" data-del-slot="${i}" type="button" title="Hapus jam" style="padding:4px 6px;">×</button>` : ''}
              </div>
            `).join('')}
            ${slots.length < 4 ? '<button class="btn-ghost-sm" id="pb-add-slot" type="button">+ Jam</button>' : ''}
          </div>
        </div>
      </div>

      <div class="space-between">
        <div class="row">
          <button class="btn btn-primary" id="pb-gen" type="button">Susun Rencana 7 Hari (${slots.length * 7} post)</button>
          ${state.playbook.length ? '<button class="btn btn-amber" id="pb-queue-all" type="button">Masukkan Semua ke Antrean</button>' : ''}
        </div>
        ${state.playbook.length ? `<span class="small-muted"><strong style="color:var(--emerald);">${orgCount} Organik</strong> · <strong style="color:var(--amber);">${affCount} Affiliate</strong></span>` : ''}
      </div>
    </div>

    <!-- Topik Pilihan Viral & SEO (Google Trends ID + Hari Besar + Hijriyah) -->
    <div class="card" style="margin-bottom:14px;">
      <div class="card-head">
        <div>
          <h3>Topik Pilihan Mingguan — Google Trends ID &amp; Hari Besar</h3>
          <span class="card-note">
            ${tMeta.hijri_today ? `Hari ini: <strong>${esc(tMeta.hijri_today)}</strong> · ` : ''}
            ${tMeta.google_trends_count || 0} Google Trends · ${tMeta.niche_news_count || 0} Berita Niche · ${tMeta.calendar_count || 0} Momen/Hari Besar
          </span>
        </div>
        <button class="btn btn-sm btn-secondary" id="tr-refresh" type="button">${state.trendsLoading ? 'Mengambil...' : '↻ Refresh Trend'}</button>
      </div>
      <div class="row" style="margin-bottom:12px;">
        <button class="btn btn-sm ${state.trendsFilter === 'all' ? 'btn-primary' : 'btn-secondary'}" data-tf="all" type="button">Semua (${allTopics.length})</button>
        <button class="btn btn-sm ${state.trendsFilter === 'calendar' ? 'btn-primary' : 'btn-secondary'}" data-tf="calendar" type="button">Hari Besar (${allTopics.filter((x) => x.source === 'calendar').length})</button>
        <button class="btn btn-sm ${state.trendsFilter === 'google_trend' ? 'btn-amber' : 'btn-secondary'}" data-tf="google_trend" type="button">Google Trends ID (${allTopics.filter((x) => x.source === 'google_trend').length})</button>
        <button class="btn btn-sm ${state.trendsFilter === 'niche_news' ? 'btn-secondary' : 'btn-secondary'}" data-tf="niche_news" type="button" style="${state.trendsFilter === 'niche_news' ? 'border-color:var(--cyan);color:var(--cyan);' : ''}">Berita Niche (${allTopics.filter((x) => x.source === 'niche_news').length})</button>
        <button class="btn btn-sm ${state.trendsFilter === 'evergreen' ? 'btn-primary' : 'btn-secondary'}" data-tf="evergreen" type="button">Evergreen (${allTopics.filter((x) => x.source === 'evergreen').length})</button>
      </div>
      ${state.trendsLoading && !allTopics.length ? '<div class="empty-state">Mengambil Google Trends Indonesia &amp; kalender hari besar...</div>' : `
        ${filteredTopics.length ? `
          <div class="trend-grid">
            ${filteredTopics.slice(0, 12).map((t) => `
              <article class="trend-card">
                <div class="space-between" style="flex-wrap:nowrap;">
                  <div class="row" style="gap:5px;">
                    ${trendSourceBadge(t.source, t.source_label)}
                    <span class="badge badge-muted">${esc(t.countdown_label || t.traffic_label || '')}</span>
                  </div>
                  <span class="viral-pill ${t.viral_score < 75 ? 'mid' : ''}">Viral ${t.viral_score}</span>
                </div>
                <div style="font-weight:700;font-size:13.5px;line-height:1.35;">${esc(t.title)}</div>
                <div class="small-muted" style="line-height:1.45;">${esc(t.hook_angle)}</div>
                <div class="seo-box">
                  <div><strong>SEO Tag:</strong> ${esc(t.seo?.topic_tag || '—')} ${t.traffic_label ? `· <span style="color:var(--amber);">${esc(t.traffic_label)}</span>` : ''}</div>
                  <div><strong>Keyword Utama:</strong> ${esc(t.seo?.primary_keyword || '—')}</div>
                  ${t.seo?.secondary_keywords?.length ? `<div class="small-muted">Turunan: ${esc(t.seo.secondary_keywords.join(', '))}</div>` : ''}
                </div>
                <div class="row" style="margin-top:auto;gap:6px;">
                  <button class="btn btn-sm btn-primary" data-tr-preview="${esc(t.id)}" type="button">✦ Lihat Draf Utas</button>
                  <button class="btn btn-sm btn-secondary" data-tr-studio="${esc(t.id)}" type="button">Studio</button>
                  <button class="btn-ghost-sm" data-tr-plan="${esc(t.id)}" type="button">+ Jadwalkan</button>
                </div>
                ${renderInlinePreviewBox(`tr:${t.id}`)}
              </article>
            `).join('')}
          </div>
        ` : '<div class="empty-state">Belum ada topik di filter ini. Klik <strong>↻ Refresh Trend</strong>.</div>'}
      `}
    </div>

    ${state.playbook.length ? `
      <div class="plan-grid">
        ${state.playbook.map((slot, idx) => `
          <div class="plan-card">
            <div class="space-between">
              <span class="badge ${slot.content_track === 'affiliate' ? 'badge-amber' : 'badge-emerald'}">${esc(slot.goal)}</span>
              <span class="viral-pill ${(slot.viral_score || 0) < 75 ? 'mid' : ''}">Viral ${slot.viral_score || 78}</span>
            </div>
            <div class="row" style="gap:5px;">
              ${trackBadge(slot.content_track || 'organic')}
              ${slot.topic_source ? trendSourceBadge(slot.topic_source, slot.topic_source_label) : `<span class="badge badge-muted">${esc(slot.pillar_label)}</span>`}
            </div>
            <div class="field" style="margin:2px 0;">
              <label style="font-size:11px;">Waktu Tayang (WIB)</label>
              <input type="datetime-local" data-pb-dt="${idx}" value="${esc(isoToLocalWibInput(slot.scheduled_at))}" style="padding:6px 8px;font-size:12px;" />
            </div>
            <div style="font-weight:600;font-size:12.5px;line-height:1.35;">${esc(slot.topic_title || slot.swipe_preview || 'Post orisinal baru')}</div>
            ${slot.seo?.primary_keyword ? `<div class="seo-box"><strong>Tag:</strong> ${esc(slot.seo.topic_tag)} · <strong>SEO:</strong> ${esc(slot.seo.primary_keyword)}</div>` : ''}
            <div class="row" style="margin-top:auto;gap:6px;">
              <button class="btn btn-sm btn-primary" data-pb-preview="${idx}" type="button">✦ Lihat Draf Utas</button>
              <button class="btn btn-sm btn-secondary" data-pb-idx="${idx}" type="button">Jadwalkan Langsung</button>
            </div>
            ${renderInlinePreviewBox(`pb:${idx}`)}
          </div>
        `).join('')}
      </div>
    ` : '<div class="empty-state">Atur jam tayang &amp; tanggal mulai di atas, lalu klik <strong>Susun Rencana 7 Hari</strong> — otomatis dipasangkan dengan Topik Pilihan &amp; SEO!</div>'}
  `;

  const syncSlotInputs = () => {
    container.querySelectorAll('[data-slot-i]').forEach((inp) => {
      const i = Number(inp.dataset.slotI);
      if (inp.value) state.playbookSlots[i] = inp.value;
    });
    state.playbookStartDate = container.querySelector('#pb-start').value;
    state.playbookPhase = container.querySelector('#pb-phase').value;
  };

  container.querySelector('#tr-refresh')?.addEventListener('click', () => loadWeeklyTrends(true));
  container.querySelectorAll('[data-tf]').forEach((b) => b.addEventListener('click', () => { state.trendsFilter = b.dataset.tf; renderSchedule(); }));

  // Inline Preview triggers (Topik Pilihan & Rencana 7 Hari)
  container.querySelectorAll('[data-tr-preview]').forEach((b) => {
    b.addEventListener('click', () => {
      const t = allTopics.find((x) => x.id === b.dataset.trPreview);
      if (!t) return;
      generateInlinePreview(`tr:${t.id}`, {
        topic_title: t.title,
        hook_angle: t.hook_angle,
        source_text: t.sample_hook || t.title,
        pillar: t.pillar,
        content_track: t.content_track || 'organic',
        seo: t.seo,
      });
    });
  });

  container.querySelectorAll('[data-pb-preview]').forEach((b) => {
    b.addEventListener('click', () => {
      const idx = Number(b.dataset.pbPreview);
      const slot = state.playbook[idx];
      if (!slot) return;
      generateInlinePreview(`pb:${idx}`, {
        topic_title: slot.topic_title || slot.swipe_preview || '',
        hook_angle: slot.hook_angle || slot.goal || '',
        source_text: slot.topic_title || slot.swipe_preview || '',
        pillar: slot.pillar,
        content_track: slot.content_track || 'organic',
        seo: slot.seo,
        gear_id: slot.gear_id || '',
      });
    });
  });

  // Live edit sync + byte counter inside inline preview boxes
  container.querySelectorAll('[data-pv-main]').forEach((ta) => {
    ta.addEventListener('input', () => {
      const key = ta.dataset.pvMain;
      if (!state.inlinePreviews[key]) return;
      state.inlinePreviews[key].main_text = ta.value;
      const bEl = container.querySelector(`[data-pv-bytes="${key}"]`);
      if (bEl) {
        const bytes = utf8Len(ta.value);
        bEl.textContent = `${bytes}/500 B`;
        bEl.style.color = bytes > 500 ? 'var(--rose)' : 'var(--muted)';
      }
    });
  });
  container.querySelectorAll('[data-pv-reply]').forEach((ta) => {
    ta.addEventListener('input', () => {
      const key = ta.dataset.pvReply;
      if (state.inlinePreviews[key]) state.inlinePreviews[key].reply_text = ta.value;
    });
  });
  container.querySelectorAll('[data-pv-next]').forEach((b) => {
    b.addEventListener('click', () => {
      const pv = state.inlinePreviews[b.dataset.pvNext];
      if (!pv || !pv.variations.length) return;
      pv.idx = (pv.idx + 1) % pv.variations.length;
      const v = pv.variations[pv.idx];
      pv.main_text = v.main_text || '';
      pv.reply_text = (v.thread_replies || []).join('\n---\n');
      renderSchedule();
    });
  });
  container.querySelectorAll('[data-pv-close]').forEach((b) => {
    b.addEventListener('click', () => { delete state.inlinePreviews[b.dataset.pvClose]; renderSchedule(); });
  });
  container.querySelectorAll('[data-pv-studio]').forEach((b) => {
    b.addEventListener('click', () => {
      const key = b.dataset.pvStudio;
      const pv = state.inlinePreviews[key];
      if (!pv) return;
      let metaObj = {};
      if (key.startsWith('tr:')) metaObj = allTopics.find((x) => `tr:${x.id}` === key) || {};
      else if (key.startsWith('pb:')) metaObj = state.playbook[Number(key.slice(3))] || {};
      state.studioTrack = metaObj.content_track === 'affiliate' ? 'affiliate' : 'organic';
      state.studio.source_text = metaObj.sample_hook || metaObj.title || metaObj.topic_title || '';
      state.studio.topic_title = metaObj.title || metaObj.topic_title || '';
      state.studio.pillar = metaObj.pillar === 'alat_tempur' && state.studioTrack === 'organic' ? 'pesantren_tech' : (metaObj.pillar || 'pesantren_tech');
      state.studio.seo = metaObj.seo || null;
      state.studio.topic_tag = pv.topic_tag || metaObj.seo?.topic_tag || '';
      state.studio.variations = pv.variations || [];
      state.studio.selectedIdx = pv.idx || 0;
      state.studio.main_text = pv.main_text || '';
      state.studio.replies_text = pv.reply_text || '';
      state.studio.engine = pv.engine || '';
      switchTab('studio', { studioTrack: state.studioTrack });
    });
  });
  container.querySelectorAll('[data-pv-save]').forEach((b) => {
    b.addEventListener('click', async () => {
      const key = b.dataset.pvSave;
      const pv = state.inlinePreviews[key];
      if (!pv || !pv.main_text.trim()) return toast('Teks post utama kosong.', 'warn');
      let schedIso = '';
      let metaObj = {};
      if (key.startsWith('tr:')) {
        metaObj = allTopics.find((x) => `tr:${x.id}` === key) || {};
        const slotTime = slots[0] || '12:30';
        const targetDate = metaObj.source === 'calendar' && metaObj.date_label >= wibTodayDateStr(0) ? metaObj.date_label : wibTodayDateStr(1);
        schedIso = `${targetDate}T${slotTime}:00+07:00`;
      } else if (key.startsWith('pb:')) {
        const idx = Number(key.slice(3));
        metaObj = state.playbook[idx] || {};
        const dtVal = container.querySelector(`[data-pb-dt="${idx}"]`)?.value;
        schedIso = dtVal ? localWibToIso(dtVal) : metaObj.scheduled_at;
      }
      b.disabled = true; b.textContent = 'Menyimpan...';
      try {
        await api('/api/drafts', {
          method: 'POST',
          body: JSON.stringify({
            content_track: metaObj.content_track || 'organic',
            gear_id: metaObj.content_track === 'affiliate' ? (metaObj.gear_id || '') : '',
            mode: metaObj.content_track === 'affiliate' ? 'gear_review' : 'organic',
            pillar: metaObj.pillar || 'pesantren_tech',
            topic_tag: pv.topic_tag || metaObj.seo?.topic_tag || '',
            main_text: pv.main_text.trim(),
            thread_replies: pv.reply_text.split(/\n---\n/).map((r) => r.trim()).filter(Boolean),
            status: 'scheduled',
            scheduled_at: schedIso || localWibToIso(defaultScheduleInput()),
            notes: `Preview Utas: ${metaObj.title || metaObj.topic_title || ''}`,
          }),
        });
        delete state.inlinePreviews[key];
        toast(`Draf utas disimpan & dijadwalkan ke ${fmtDateTimeWib(schedIso)}!`);
        await loadAllData();
      } catch (err) {
        toast(err.message, 'error');
        b.disabled = false; b.textContent = '✓ Simpan & Jadwalkan';
      }
    });
  });

  container.querySelectorAll('[data-tr-studio]').forEach((b) => {
    b.addEventListener('click', () => {
      const t = allTopics.find((x) => x.id === b.dataset.trStudio);
      if (!t) return;
      state.studioTrack = t.content_track === 'affiliate' ? 'affiliate' : 'organic';
      state.studio.source_text = t.sample_hook || t.title;
      state.studio.topic_title = t.title;
      state.studio.topic_tag = t.seo?.topic_tag || state.studio.topic_tag;
      state.studio.pillar = t.pillar === 'alat_tempur' && state.studioTrack === 'organic' ? 'pesantren_tech' : (t.pillar || 'pesantren_tech');
      state.studio.angle_note = t.hook_angle || '';
      state.studio.seo = t.seo || null;
      state.studio.variations = [];
      toast(`Topik "${t.title.slice(0, 40)}..." dimuat ke Studio beserta SEO-nya!`);
      switchTab('studio', { studioTrack: state.studioTrack });
    });
  });

  container.querySelectorAll('[data-tr-plan]').forEach((b) => {
    b.addEventListener('click', async () => {
      const t = allTopics.find((x) => x.id === b.dataset.trPlan);
      if (!t) return;
      const slotTime = slots[0] || '12:30';
      const targetDate = t.source === 'calendar' && t.date_label >= wibTodayDateStr(0) ? t.date_label : wibTodayDateStr(1);
      const schedIso = `${targetDate}T${slotTime}:00+07:00`;
      b.disabled = true; b.textContent = 'Menjadwalkan...';
      try {
        await api('/api/playbook/queue', {
          method: 'POST',
          body: JSON.stringify({
            scheduled_at: schedIso,
            pillar: t.pillar,
            content_track: t.content_track || 'organic',
            goal: t.source_label,
            topic_title: t.title,
            hook_angle: t.hook_angle,
            viral_score: t.viral_score,
            seo: t.seo,
          }),
        });
        toast(`Topik trend dijadwalkan ke ${fmtDateTimeWib(schedIso)}!`);
        await loadAllData();
      } catch (err) {
        toast(err.message, 'error');
        b.disabled = false; b.textContent = '+ Jadwalkan';
      }
    });
  });

  container.querySelector('#pb-phase').addEventListener('change', (e) => { state.playbookPhase = e.target.value; });
  container.querySelector('#pb-start').addEventListener('change', (e) => {
    state.playbookStartDate = e.target.value;
    loadWeeklyTrends(false);
  });
  container.querySelectorAll('[data-slot-i]').forEach((inp) => inp.addEventListener('change', syncSlotInputs));
  container.querySelector('#pb-add-slot')?.addEventListener('click', () => {
    syncSlotInputs();
    if (state.playbookSlots.length < 4) state.playbookSlots.push('16:00');
    renderSchedule();
  });
  container.querySelectorAll('[data-del-slot]').forEach((b) => {
    b.addEventListener('click', () => {
      syncSlotInputs();
      state.playbookSlots.splice(Number(b.dataset.delSlot), 1);
      renderSchedule();
    });
  });

  container.querySelectorAll('[data-pb-dt]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const i = Number(inp.dataset.pbDt);
      if (state.playbook[i] && inp.value) {
        state.playbook[i].scheduled_at = localWibToIso(inp.value);
      }
    });
  });

  container.querySelector('#pb-gen').addEventListener('click', async () => {
    syncSlotInputs();
    const btn = container.querySelector('#pb-gen');
    btn.disabled = true; btn.textContent = 'Menyusun rencana & SEO...';
    try {
      const r = await api('/api/playbook/generate', {
        method: 'POST',
        body: JSON.stringify({
          phase: state.playbookPhase,
          start_date: state.playbookStartDate,
          slots_wib: state.playbookSlots,
          trend_topics: allTopics,
        }),
      });
      state.playbook = r.plan || [];
      if (state.bootstrap?.settings) state.bootstrap.settings.posting_slots_wib = [...state.playbookSlots];
      toast(`Rencana ${state.playbook.length} slot tersusun lengkap dengan skor viral & SEO!`);
      renderSchedule();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Susun Rencana 7 Hari';
    }
  });

  container.querySelectorAll('[data-pb-idx]').forEach((b) => {
    b.addEventListener('click', async () => {
      const idx = Number(b.dataset.pbIdx);
      const slot = state.playbook[idx];
      const dtVal = container.querySelector(`[data-pb-dt="${idx}"]`)?.value;
      if (dtVal) slot.scheduled_at = localWibToIso(dtVal);
      b.disabled = true; b.textContent = 'Memproses...';
      try {
        await api('/api/playbook/queue', { method: 'POST', body: JSON.stringify(slot) });
        toast(`Masuk antrean: ${fmtDateTimeWib(slot.scheduled_at)}`);
        await loadAllData();
      } catch (err) { toast(err.message, 'error'); b.disabled = false; b.textContent = 'Generate & Jadwalkan'; }
    });
  });

  container.querySelector('#pb-queue-all')?.addEventListener('click', async () => {
    const btn = container.querySelector('#pb-queue-all');
    btn.disabled = true; btn.textContent = 'Menjadwalkan (sabar ya)...';
    let ok = 0;
    for (let i = 0; i < state.playbook.length; i++) {
      const slot = state.playbook[i];
      const dtVal = container.querySelector(`[data-pb-dt="${i}"]`)?.value;
      if (dtVal) slot.scheduled_at = localWibToIso(dtVal);
      try {
        await api('/api/playbook/queue', { method: 'POST', body: JSON.stringify(slot) });
        ok++;
        if (i < state.playbook.length - 1) await new Promise((r) => setTimeout(r, 700));
      } catch { /* skip */ }
    }
    toast(`${ok} slot masuk ke Antrean Tayang!`);
    state.scheduleSubtab = 'queue';
    await loadAllData();
  });
}

function renderLogsBody(container) {
  container.innerHTML = `
    <div class="card">
      <div class="card-head"><h3>Riwayat Aktivitas Mesin</h3><button class="btn-ghost-sm" id="q-clear-logs" type="button">Bersihkan Log</button></div>
      <div class="log-list">
        ${state.logs.length ? state.logs.map((l) => `
          <div class="log-row ${esc(l.level)}">
            <span class="log-time">${esc(fmtDateTimeWib(l.created_at))}</span>
            <span><strong>[${esc(l.event_type)}]</strong> ${esc(l.message)}</span>
          </div>
        `).join('') : '<div class="small-muted">Belum ada aktivitas.</div>'}
      </div>
    </div>
  `;
  container.querySelector('#q-clear-logs').addEventListener('click', async () => {
    await api('/api/logs', { method: 'DELETE' });
    await loadAllData();
  });
}

// --- TAB: 4. DATA & PERFORMA ---
function renderAnalytics() {
  const el = document.getElementById('tab-analytics');
  const sum = state.analytics?.summary;
  const posts = state.analytics?.posts || [];
  const tStats = state.analytics?.track_stats || { organic_count: 0, affiliate_count: 0 };
  const demoCount = Number(state.analytics?.demo_count || 0);
  const realCount = Number(state.analytics?.real_count || 0);
  if (!sum) return;

  const username = state.bootstrap?.settings?.threads_username || '';

  el.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="analytics-toolbar">
        <div class="row">
          <button class="btn btn-sm ${state.analyticsTrack === 'all' ? 'btn-primary' : 'btn-secondary'}" data-at="all" type="button">Semua (${tStats.organic_count + tStats.affiliate_count})</button>
          <button class="btn btn-sm ${state.analyticsTrack === 'organic' ? 'btn-primary' : 'btn-secondary'}" data-at="organic" type="button">Organik (${tStats.organic_count})</button>
          <button class="btn btn-sm ${state.analyticsTrack === 'affiliate' ? 'btn-amber' : 'btn-secondary'}" data-at="affiliate" type="button">Affiliate (${tStats.affiliate_count})</button>
          <span class="badge ${sum.usingDemo ? 'badge-amber' : 'badge-emerald'}">${sum.usingDemo ? 'DATA SIMULASI' : `DATA ASLI ${username ? `@${esc(username)}` : 'AKUN'}`}</span>
        </div>
        <div class="row">
          <button class="btn btn-sm btn-primary" id="an-sync" type="button">↻ Sinkron Threads API</button>
          <button class="btn btn-sm btn-secondary" id="an-import" type="button">Impor CSV</button>
          ${demoCount > 0
            ? `<button class="btn btn-sm btn-danger" id="an-clear-demo" type="button">Hapus Simulasi (${demoCount})</button>`
            : (realCount === 0 ? '<button class="btn btn-sm btn-amber" id="an-load-demo" type="button">Uji Data Simulasi</button>' : '')}
        </div>
      </div>
    </div>

    <div class="grid-kpi">
      <div class="kpi emerald">
        <div class="kpi-label">Followers ${username ? `@${esc(username)}` : ''}</div>
        <div class="kpi-value">${fmtNum(sum.followersNow)}</div>
        <div class="kpi-sub">${sum.followersDelta >= 0 ? '+' : ''}${fmtNum(sum.followersDelta)} perubahan snapshot</div>
      </div>
      <div class="kpi cyan">
        <div class="kpi-label">Total Views Post</div>
        <div class="kpi-value">${fmtNum(sum.totals.views)}</div>
        <div class="kpi-sub">Rata-rata ${fmtNum(sum.avgViews)} views / post</div>
      </div>
      <div class="kpi amber">
        <div class="kpi-label">Avg Engagement Rate</div>
        <div class="kpi-value">${sum.avgER}%</div>
        <div class="kpi-sub">${fmtNum(sum.totals.likes)} likes · ${fmtNum(sum.totals.replies)} reply · ${fmtNum(sum.totals.reposts)} repost</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Total Post Dianalisis</div>
        <div class="kpi-value">${fmtNum(sum.postsCount)}</div>
        <div class="kpi-sub">${tStats.organic_count} organik · ${tStats.affiliate_count} affiliate</div>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px;">
      <div class="card">
        <div class="card-head"><h3>Tren Views &amp; Follower</h3><span class="card-note">${sum.snapshots?.length || 0} hari snapshot</span></div>
        <div class="chart-box">${renderTrendSvg(sum.snapshots)}</div>
      </div>
      <div class="card">
        <div class="card-head"><h3>Jam Tayang Terbaik (00–23 WIB)</h3><span class="card-note">Rata-rata views per slot</span></div>
        <div class="chart-box">${renderHourBars(sum.byHour24Wib || sum.byHourWib)}</div>
      </div>
    </div>

    <div class="grid-3" style="margin-bottom:16px;">
      <div class="card">
        <div class="card-head"><h3>Hook Pemenang</h3><span class="card-note">Views avg</span></div>
        ${renderBarList(sum.byHook, '')}
      </div>
      <div class="card">
        <div class="card-head"><h3>Performa Pilar</h3><span class="card-note">Views avg</span></div>
        ${renderBarList(sum.byPillar, 'cyan')}
      </div>
      <div class="card">
        <div class="card-head"><h3>Efek Link &amp; Panjang Post</h3></div>
        <div class="stack" style="gap:10px;">
          <div class="form-grid-2">
            <div style="padding:10px;border-radius:9px;background:var(--bg-soft);border:1px solid var(--border);"><div class="small-muted">Tanpa link (${sum.linkImpact.withoutLinkCount})</div><div class="mono" style="font-size:18px;font-weight:800;color:var(--emerald);">${fmtNum(sum.linkImpact.withoutLinkAvgViews)}</div></div>
            <div style="padding:10px;border-radius:9px;background:var(--bg-soft);border:1px solid var(--border);"><div class="small-muted">Ada link (${sum.linkImpact.withLinkCount})</div><div class="mono" style="font-size:18px;font-weight:800;color:var(--rose);">${fmtNum(sum.linkImpact.withLinkAvgViews)}</div></div>
          </div>
          ${renderBarList(sum.byLength, 'amber')}
        </div>
      </div>
    </div>

    <div class="card">
      ${(() => {
        const af = state.analyticsFilters;
        const pillars = state.bootstrap?.labels?.pillars || {};
        const hooks = state.bootstrap?.labels?.hooks || {};
        const sortLabels = {
          views_desc: 'Views Terbanyak',
          newest: 'Terbaru',
          oldest: 'Terlama',
          er_desc: 'Rating / ER% Tertinggi',
          conv_desc: 'Skor Diskusi Tertinggi',
          likes_desc: 'Likes Terbanyak',
          replies_desc: 'Reply Terbanyak',
          reposts_desc: 'Repost Terbanyak',
          views_asc: 'Views Terendah',
        };
        const nowMs = Date.now();
        const filteredRows = posts.filter((p) => {
          if (af.pillar !== 'all' && p.pillar !== af.pillar) return false;
          if (af.hook !== 'all' && p.hook_type !== af.hook) return false;
          if (af.link === 'with' && !p.has_link_in_body) return false;
          if (af.link === 'without' && p.has_link_in_body) return false;
          if (af.period === '7d' || af.period === '30d') {
            const days = af.period === '7d' ? 7 : 30;
            const t = p.posted_at ? new Date(p.posted_at).getTime() : 0;
            if (!t || (nowMs - t) > days * 86400_000) return false;
          }
          if (af.q) {
            const q = af.q.toLowerCase();
            if (!String(p.text || '').toLowerCase().includes(q) && !String(p.topic_tag || '').toLowerCase().includes(q)) return false;
          }
          return true;
        });
        const sortedRows = [...filteredRows].sort((a, b) => {
          switch (af.sort) {
            case 'newest': return (new Date(b.posted_at || 0).getTime()) - (new Date(a.posted_at || 0).getTime());
            case 'oldest': return (new Date(a.posted_at || 0).getTime()) - (new Date(b.posted_at || 0).getTime());
            case 'er_desc': return (b.engagement_rate || 0) - (a.engagement_rate || 0) || (b.views || 0) - (a.views || 0);
            case 'conv_desc': return (b.conversation_score || 0) - (a.conversation_score || 0) || (b.replies_count || 0) - (a.replies_count || 0);
            case 'likes_desc': return (b.likes || 0) - (a.likes || 0);
            case 'replies_desc': return (b.replies_count || 0) - (a.replies_count || 0);
            case 'reposts_desc': return (b.reposts || 0) - (a.reposts || 0);
            case 'views_asc': return (a.views || 0) - (b.views || 0);
            case 'views_desc':
            default: return (b.views || 0) - (a.views || 0);
          }
        });
        const hasActiveFilter = af.q || af.pillar !== 'all' || af.hook !== 'all' || af.link !== 'all' || af.period !== 'all' || af.sort !== 'views_desc';
        return `
          <div class="card-head">
            <div>
              <h3>Daftar Postingan (${sortedRows.length}${sortedRows.length !== posts.length ? ` / ${posts.length}` : ''})</h3>
              <span class="card-note">${sum.usingDemo ? 'Data Simulasi' : `Asli dari ${username ? `@${esc(username)}` : 'Threads API'}`} · urut: <strong>${esc(sortLabels[af.sort] || 'Views Terbanyak')}</strong></span>
            </div>
            ${hasActiveFilter ? '<button class="btn-ghost-sm" id="af-reset" type="button">↺ Reset Filter</button>' : ''}
          </div>

          <div class="row" style="margin-bottom:12px;gap:8px;">
            <input type="text" id="af-q" placeholder="Cari kata di postingan..." value="${esc(af.q)}" style="flex:1;min-width:170px;padding:7px 10px;font-size:12.5px;" />
            <select id="af-sort" style="width:auto;padding:7px 10px;font-size:12.5px;" aria-label="Urutkan postingan">
              <option value="views_desc" ${af.sort === 'views_desc' ? 'selected' : ''}>Urut: Views Terbanyak</option>
              <option value="newest" ${af.sort === 'newest' ? 'selected' : ''}>Urut: Terbaru</option>
              <option value="oldest" ${af.sort === 'oldest' ? 'selected' : ''}>Urut: Terlama</option>
              <option value="er_desc" ${af.sort === 'er_desc' ? 'selected' : ''}>Urut: Rating / ER% Tertinggi</option>
              <option value="conv_desc" ${af.sort === 'conv_desc' ? 'selected' : ''}>Urut: Skor Diskusi Tertinggi</option>
              <option value="likes_desc" ${af.sort === 'likes_desc' ? 'selected' : ''}>Urut: Likes Terbanyak</option>
              <option value="replies_desc" ${af.sort === 'replies_desc' ? 'selected' : ''}>Urut: Reply Terbanyak</option>
              <option value="reposts_desc" ${af.sort === 'reposts_desc' ? 'selected' : ''}>Urut: Repost Terbanyak</option>
              <option value="views_asc" ${af.sort === 'views_asc' ? 'selected' : ''}>Urut: Views Terendah</option>
            </select>
            <select id="af-period" style="width:auto;padding:7px 10px;font-size:12.5px;" aria-label="Filter periode">
              <option value="all" ${af.period === 'all' ? 'selected' : ''}>Semua Waktu</option>
              <option value="7d" ${af.period === '7d' ? 'selected' : ''}>7 Hari Terakhir</option>
              <option value="30d" ${af.period === '30d' ? 'selected' : ''}>30 Hari Terakhir</option>
            </select>
            <select id="af-pillar" style="width:auto;padding:7px 10px;font-size:12.5px;" aria-label="Filter pilar">
              <option value="all" ${af.pillar === 'all' ? 'selected' : ''}>Semua Pilar</option>
              ${Object.entries(pillars).map(([k, v]) => `<option value="${esc(k)}" ${af.pillar === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
            <select id="af-hook" style="width:auto;padding:7px 10px;font-size:12.5px;" aria-label="Filter hook">
              <option value="all" ${af.hook === 'all' ? 'selected' : ''}>Semua Hook</option>
              ${Object.entries(hooks).map(([k, v]) => `<option value="${esc(k)}" ${af.hook === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
            <select id="af-link" style="width:auto;padding:7px 10px;font-size:12.5px;" aria-label="Filter link">
              <option value="all" ${af.link === 'all' ? 'selected' : ''}>Semua Link</option>
              <option value="without" ${af.link === 'without' ? 'selected' : ''}>Tanpa Link</option>
              <option value="with" ${af.link === 'with' ? 'selected' : ''}>Ada Link di Post</option>
            </select>
          </div>

          ${sortedRows.length ? `
            <div class="table-wrap"><table>
              <thead><tr><th>Postingan</th><th>Jalur / Pilar / Hook</th><th style="text-align:right;">Views</th><th style="text-align:right;">Likes</th><th style="text-align:right;">Reply</th><th style="text-align:right;">Repost</th><th style="text-align:right;">ER%</th><th style="text-align:right;">Diskusi</th><th>Aksi</th></tr></thead>
              <tbody>
                ${sortedRows.map((p) => `
                  <tr>
                    <td style="max-width:340px;">
                      <div style="white-space:pre-wrap;font-size:12.5px;">${esc((p.text || '').slice(0, 150))}${(p.text || '').length > 150 ? '…' : ''}</div>
                      <div class="small-muted">${esc(fmtDateTimeWib(p.posted_at))}${p.has_link_in_body ? ' · <span style="color:var(--rose)">Link di body</span>' : ''}${p.permalink ? ` · <a href="${esc(p.permalink)}" target="_blank" rel="noreferrer" style="color:var(--cyan);">Buka ↗</a>` : ''}</div>
                    </td>
                    <td>${trackBadge(p.content_track || 'organic')} <span class="badge badge-muted">${esc(pillarLabel(p.pillar))}</span><br/><span class="small-muted">${esc(hookLabel(p.hook_type))}</span></td>
                    <td class="num">${fmtNum(p.views)}</td>
                    <td class="num">${fmtNum(p.likes)}</td>
                    <td class="num">${fmtNum(p.replies_count)}</td>
                    <td class="num">${fmtNum(p.reposts)}</td>
                    <td class="num" style="color:var(--emerald);">${p.engagement_rate}%</td>
                    <td class="num" style="color:var(--amber);">${p.conversation_score || 0}</td>
                    <td><button class="btn-ghost-sm" data-promote="${esc(p.id)}" type="button" style="white-space:nowrap;">Jadikan Ide</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>
          ` : '<div class="empty-state">Tidak ada postingan yang cocok dengan filter ini. Klik <strong>↺ Reset Filter</strong>.</div>'}
        `;
      })()}
    </div>
  `;

  el.querySelector('#af-q')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { state.analyticsFilters.q = e.target.value; renderAnalytics(); }
  });
  el.querySelector('#af-q')?.addEventListener('change', (e) => { state.analyticsFilters.q = e.target.value; renderAnalytics(); });
  el.querySelector('#af-sort')?.addEventListener('change', (e) => { state.analyticsFilters.sort = e.target.value; renderAnalytics(); });
  el.querySelector('#af-period')?.addEventListener('change', (e) => { state.analyticsFilters.period = e.target.value; renderAnalytics(); });
  el.querySelector('#af-pillar')?.addEventListener('change', (e) => { state.analyticsFilters.pillar = e.target.value; renderAnalytics(); });
  el.querySelector('#af-hook')?.addEventListener('change', (e) => { state.analyticsFilters.hook = e.target.value; renderAnalytics(); });
  el.querySelector('#af-link')?.addEventListener('change', (e) => { state.analyticsFilters.link = e.target.value; renderAnalytics(); });
  el.querySelector('#af-reset')?.addEventListener('click', () => {
    state.analyticsFilters = { sort: 'views_desc', q: '', pillar: 'all', hook: 'all', link: 'all', period: 'all' };
    renderAnalytics();
  });

  el.querySelectorAll('[data-at]').forEach((b) => b.addEventListener('click', async () => { state.analyticsTrack = b.dataset.at; await loadAnalyticsOnly(); renderAnalytics(); }));
  el.querySelector('#an-sync').addEventListener('click', async () => {
    try { const r = await api('/api/analytics/sync', { method: 'POST' }); toast(`Sinkron selesai: ${r.syncedCount} post.`); await loadAllData(); }
    catch (err) { toast(err.message, 'warn'); }
  });
  el.querySelector('#an-load-demo')?.addEventListener('click', async () => { await api('/api/analytics/demo', { method: 'POST' }); toast('Data simulasi dimuat.'); await loadAllData(); });
  el.querySelector('#an-clear-demo')?.addEventListener('click', async () => { await api('/api/analytics/demo', { method: 'DELETE' }); toast('Data simulasi dihapus.'); await loadAllData(); });
  el.querySelector('#an-import').addEventListener('click', () => {
    openModal('Impor Analitik CSV', `
      <textarea id="m-an-raw" rows="7" class="mono" placeholder="text,views,likes,replies,reposts,posted_at\n..."></textarea>
      <div class="row" style="justify-content:flex-end;margin-top:10px;"><button class="btn btn-primary" id="m-an-go" type="button">Impor</button></div>
    `, (box) => {
      box.querySelector('#m-an-go').addEventListener('click', async () => {
        try { const r = await api('/api/analytics/import', { method: 'POST', body: JSON.stringify({ raw: box.querySelector('#m-an-raw').value }) }); closeModal(); toast(`${r.imported} post diimpor.`); await loadAllData(); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  });
  el.querySelectorAll('[data-promote]').forEach((b) => b.addEventListener('click', async () => {
    try { await api(`/api/analytics/promote/${b.dataset.promote}`, { method: 'POST' }); toast('Masuk ke menu 1. Cari Ide & Contekan!'); await loadAllData(); }
    catch (err) { toast(err.message, 'error'); }
  }));
}

// --- TAB: GUDANG ALAT TEMPUR (AFFILIATE) ---
function renderGear() {
  const el = document.getElementById('tab-gear');
  el.innerHTML = `
    <div class="banner banner-amber">
      <div><strong>Zona Opsional Affiliate:</strong> Pakai saat follower sudah siap. Konten harianmu di menu <strong>2. Tulis Postingan → Mode Organik</strong> tetap bersih tanpa jualan.</div>
      <div class="row">
        <button class="btn btn-sm btn-secondary" id="gr-go-studio" type="button">Buka Studio Affiliate</button>
        <button class="btn btn-sm btn-amber" id="gr-add" type="button">+ Tambah Alat</button>
      </div>
    </div>
    <div class="grid-3">
      ${state.gear.map((g) => `
        <article class="swipe-card">
          <div class="space-between"><span class="badge badge-amber">${esc(g.category)}</span><span class="badge badge-emerald">${esc(g.verdict || 'OK')}</span></div>
          <h3 style="margin:0;font-size:15px;">${esc(g.name)}</h3>
          <div class="mono" style="font-size:12px;color:var(--cyan);">${esc(g.price_range || '—')}</div>
          <div class="small-muted">${esc(g.usage_note)}</div>
          <div style="font-size:12px;"><strong>+</strong> ${esc(g.pros || '—')}</div>
          <div style="font-size:12px;color:var(--amber);"><strong>−</strong> ${esc(g.cons || '—')}</div>
          <div class="row" style="margin-top:auto;">
            <button class="btn btn-sm btn-amber" data-gear-atm="${esc(g.id)}" type="button">Tulis Review</button>
            <button class="btn-ghost-sm" data-gear-edit="${esc(g.id)}" type="button">Edit</button>
            <button class="btn-ghost-sm" data-gear-del="${esc(g.id)}" type="button">🗑</button>
          </div>
        </article>
      `).join('')}
    </div>
  `;
  el.querySelector('#gr-go-studio').addEventListener('click', () => switchTab('studio', { studioTrack: 'affiliate' }));
  el.querySelector('#gr-add').addEventListener('click', () => openGearModal(null));
  el.querySelectorAll('[data-gear-edit]').forEach((b) => b.addEventListener('click', () => openGearModal(state.gear.find((x) => x.id === b.dataset.gearEdit))));
  el.querySelectorAll('[data-gear-del]').forEach((b) => b.addEventListener('click', async () => { await api(`/api/gear/${b.dataset.gearDel}`, { method: 'DELETE' }); await loadAllData(); }));
  el.querySelectorAll('[data-gear-atm]').forEach((b) => b.addEventListener('click', () => { state.studio.gear_id = b.dataset.gearAtm; state.studio.pillar = 'alat_tempur'; switchTab('studio', { studioTrack: 'affiliate' }); }));
}

function openGearModal(gear) {
  openModal(gear ? 'Edit Alat Tempur' : 'Tambah Alat Tempur', `
    <div class="form-grid-2"><div class="field"><label>Nama Alat</label><input type="text" id="mg-name" value="${esc(gear?.name || '')}" /></div><div class="field"><label>Kategori</label><input type="text" id="mg-cat" value="${esc(gear?.category || 'Audio')}" /></div></div>
    <div class="form-grid-2"><div class="field"><label>Harga</label><input type="text" id="mg-price" value="${esc(gear?.price_range || '')}" /></div><div class="field"><label>Verdict</label><input type="text" id="mg-verdict" value="${esc(gear?.verdict || 'Worth It')}" /></div></div>
    <div class="field"><label>Pengalaman pakai</label><textarea id="mg-usage" rows="2">${esc(gear?.usage_note || '')}</textarea></div>
    <div class="field"><label>Kelebihan (+)</label><input type="text" id="mg-pros" value="${esc(gear?.pros || '')}" /></div>
    <div class="field"><label>Kekurangan Jujur (−)</label><input type="text" id="mg-cons" value="${esc(gear?.cons || '')}" /></div>
    <div class="field"><label>Link Produk / Affiliate</label><input type="url" id="mg-url" value="${esc(gear?.affiliate_url || '')}" /></div>
    <div class="row" style="justify-content:flex-end;"><button class="btn btn-amber" id="mg-save" type="button">Simpan</button></div>
  `, (box) => {
    box.querySelector('#mg-save').addEventListener('click', async () => {
      const payload = {
        name: box.querySelector('#mg-name').value.trim(), category: box.querySelector('#mg-cat').value.trim(),
        price_range: box.querySelector('#mg-price').value.trim(), verdict: box.querySelector('#mg-verdict').value.trim(),
        usage_note: box.querySelector('#mg-usage').value.trim(), pros: box.querySelector('#mg-pros').value.trim(),
        cons: box.querySelector('#mg-cons').value.trim(), affiliate_url: box.querySelector('#mg-url').value.trim(),
      };
      try {
        if (gear) await api(`/api/gear/${gear.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else await api('/api/gear', { method: 'POST', body: JSON.stringify(payload) });
        closeModal(); toast('Gudang alat diperbarui.'); await loadAllData();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// --- TAB: API & PANDUAN SETUP ---
function secretFieldHtml({ id, label, saved, preview, editKey, inputId, placeholder, testBtnId = '', testLabel = '' }) {
  const showInput = !saved || state.editingSecret[editKey];
  return `
    <div class="field">
      <label>${esc(label)}</label>
      ${saved && !state.editingSecret[editKey] ? `
        <div class="secret-saved-box">
          <span>✓ Tersimpan: <span class="secret-val">${esc(preview)}</span></span>
          <div class="row" style="gap:6px;">
            ${testBtnId ? `<button class="btn btn-sm btn-primary" id="${testBtnId}" type="button">${esc(testLabel || 'Tes')}</button>` : ''}
            <button class="btn-ghost-sm" data-edit-sec="${editKey}" type="button">Ganti</button>
            <button class="btn-ghost-sm" data-clear-sec="${id}" type="button" style="color:var(--rose);">Hapus</button>
          </div>
        </div>
      ` : `
        <div class="row" style="flex-wrap:nowrap;">
          <input type="password" id="${inputId}" placeholder="${esc(placeholder)}" />
          ${testBtnId ? `<button class="btn btn-sm btn-secondary" id="${testBtnId}" type="button" style="white-space:nowrap;">${esc(testLabel || 'Tes')}</button>` : ''}
          ${saved ? `<button class="btn-ghost-sm" data-cancel-sec="${editKey}" type="button">Batal</button>` : ''}
        </div>
      `}
    </div>
  `;
}

function renderSettings() {
  const el = document.getElementById('tab-settings');
  const s = state.bootstrap?.settings || {};
  const sub = state.settingsSubtab;

  el.innerHTML = `
    <div class="seg-tabs" style="margin-bottom:16px;">
      <button class="seg-tab ${sub === 'api' ? 'active' : ''}" data-ss="api" type="button">Koneksi &amp; API Key</button>
      <button class="seg-tab ${sub === 'guide' ? 'active' : ''}" data-ss="guide" type="button">Panduan Otomasi Threads</button>
      <button class="seg-tab ${sub === 'persona' ? 'active' : ''}" data-ss="persona" type="button">Persona &amp; Jadwal</button>
    </div>
    <div id="set-body"></div>
  `;
  el.querySelectorAll('[data-ss]').forEach((b) => b.addEventListener('click', () => { state.settingsSubtab = b.dataset.ss; renderSettings(); }));

  const body = el.querySelector('#set-body');
  if (sub === 'guide') renderGuideBody(body, s);
  else if (sub === 'persona') renderPersonaBody(body, s);
  else renderApiBody(body, s);
}

function renderApiBody(body, s) {
  body.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <h2>1. Kunci AI Penulis (Gemini / OpenAI)</h2>
          <span class="badge ${s.has_gemini_key && s.ai_provider === 'gemini' ? 'badge-emerald' : 'badge-muted'}">${s.has_gemini_key ? 'Gemini Tersimpan ✓' : 'Belum Ada Key'}</span>
        </div>
        <div class="field">
          <label>AI yang Dipakai untuk Menulis</label>
          <select id="set-ai-prov">
            <option value="gemini" ${s.ai_provider === 'gemini' ? 'selected' : ''}>Google Gemini API (Disarankan)</option>
            <option value="openai" ${s.ai_provider === 'openai' ? 'selected' : ''}>OpenAI-Compatible (OpenAI / Groq / OpenRouter)</option>
            <option value="local" ${s.ai_provider === 'local' ? 'selected' : ''}>Mode ATM Lokal (Gratis &amp; Offline)</option>
          </select>
        </div>
        ${secretFieldHtml({
          id: 'gemini_api_key',
          label: 'Gemini API Key',
          saved: s.has_gemini_key,
          preview: s.gemini_key_preview,
          editKey: 'gemini',
          inputId: 'set-gem-key',
          placeholder: 'Tempel AIza... dari aistudio.google.com',
          testBtnId: 'btn-test-gemini',
          testLabel: 'Tes Gemini',
        })}
        <div class="field"><label>Model Gemini</label><input type="text" id="set-gem-mod" value="${esc(s.gemini_model || 'gemini-2.5-flash')}" /></div>
        <hr class="divider" />
        ${secretFieldHtml({
          id: 'openai_api_key',
          label: 'OpenAI-Compatible API Key (opsional)',
          saved: s.has_openai_key,
          preview: s.openai_key_preview,
          editKey: 'openai',
          inputId: 'set-oai-key',
          placeholder: 'sk-... (opsional)',
        })}
        <div class="form-grid-2">
          <div class="field"><label>OpenAI Model</label><input type="text" id="set-oai-mod" value="${esc(s.openai_model || 'gpt-4o-mini')}" /></div>
          <div class="field"><label>Base URL</label><input type="text" id="set-oai-base" value="${esc(s.openai_base_url || 'https://api.openai.com/v1')}" /></div>
        </div>
        <div class="small-muted" id="ai-test-out">Kunci tersimpan aman di SQLite lokal komputer ini (tidak dikirim ulang utuh ke browser).</div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2>2. Koneksi Resmi Meta Threads</h2>
          <button class="btn-ghost-sm" id="set-test-th" type="button">Cek Koneksi &amp; Kuota</button>
        </div>
        ${secretFieldHtml({
          id: 'threads_access_token',
          label: 'Threads User Access Token',
          saved: s.has_threads_token,
          preview: s.threads_token_preview,
          editKey: 'threads_token',
          inputId: 'set-th-tok',
          placeholder: 'Tempel token THQ... / THAA...',
        })}
        <div class="form-grid-2">
          <div class="field"><label>Threads App ID (untuk OAuth)</label><input type="text" id="set-th-appid" value="${esc(s.threads_app_id || '')}" /></div>
          <div class="field"><label>Threads User ID</label><input type="text" id="set-th-uid" value="${esc(s.threads_user_id || '')}" placeholder="Terisi otomatis" /></div>
        </div>
        ${secretFieldHtml({
          id: 'threads_app_secret',
          label: 'Threads App Secret (untuk OAuth)',
          saved: s.has_threads_secret,
          preview: s.threads_secret_preview,
          editKey: 'threads_secret',
          inputId: 'set-th-secret',
          placeholder: 'Opsional jika pakai User Token langsung',
        })}
        <div class="field"><label>OAuth Redirect URI</label><input type="text" id="set-th-redir" value="${esc(s.threads_redirect_uri || '')}" /></div>
        <div class="row" style="margin-bottom:10px;">
          <button class="btn btn-sm btn-secondary" id="set-oauth" type="button">Login OAuth Meta</button>
          <button class="btn btn-sm btn-secondary" id="set-open-guide2" type="button">Baca Panduan Langkah demi Langkah</button>
        </div>
        <hr class="divider" />
        <div class="switch-row">
          <div><strong>Mode Dry-Run (Simulasi Aman)</strong><div class="small-muted">Matikan hanya setelah token Threads terhubung &amp; siap tayang asli.</div></div>
          <input type="checkbox" id="set-dry" ${s.automation_dry_run ? 'checked' : ''} />
        </div>
        <div class="switch-row">
          <div><strong>Aktifkan Mesin Otomasi</strong><div class="small-muted">Jalankan jadwal jatuh tempo &amp; sinkron otomatis tiap interval.</div></div>
          <input type="checkbox" id="set-auto-on" ${s.automation_enabled ? 'checked' : ''} />
        </div>
        <div class="small-muted" id="th-test-out">${s.threads_username ? `Terhubung: @${esc(s.threads_username)}` : 'Belum terhubung ke akun Threads asli.'}</div>
      </div>
    </div>
    <div class="row" style="margin-top:16px;justify-content:flex-end;">
      <a class="btn btn-secondary" href="/api/export">Download Backup JSON</a>
      <button class="btn btn-primary" id="set-save-api" type="button">Simpan Pengaturan API</button>
    </div>
  `;

  body.querySelectorAll('[data-edit-sec]').forEach((b) => b.addEventListener('click', () => { state.editingSecret[b.dataset.editSec] = true; renderSettings(); }));
  body.querySelectorAll('[data-cancel-sec]').forEach((b) => b.addEventListener('click', () => { state.editingSecret[b.dataset.cancelSec] = false; renderSettings(); }));
  body.querySelectorAll('[data-clear-sec]').forEach((b) => b.addEventListener('click', async () => {
    const k = b.dataset.clearSec;
    await api('/api/settings', { method: 'PUT', body: JSON.stringify({ [`clear_${k}`]: true }) });
    toast(`Kunci ${k} dihapus.`);
    await loadAllData();
  }));
  body.querySelector('#set-open-guide2').addEventListener('click', () => { state.settingsSubtab = 'guide'; renderSettings(); });

  body.querySelector('#btn-test-gemini')?.addEventListener('click', async () => {
    const out = body.querySelector('#ai-test-out');
    out.textContent = 'Menguji koneksi ke Google Gemini API...';
    const typedKey = body.querySelector('#set-gem-key')?.value?.trim() || '';
    const model = body.querySelector('#set-gem-mod').value.trim();
    try {
      const r = await api('/api/ai/test', {
        method: 'POST',
        body: JSON.stringify({ ai_provider: 'gemini', gemini_api_key: typedKey, gemini_model: model }),
      });
      if (r.ok) {
        out.textContent = `✓ Gemini Aktif (${r.model}, ${r.latencyMs} ms): "${r.reply}"`;
        toast(`Tes Gemini BERHASIL (${r.latencyMs} ms)!`);
      } else {
        out.textContent = `× Gemini Gagal: ${r.error}`;
        toast(`Tes Gemini gagal: ${r.error}`, 'error');
      }
    } catch (err) { out.textContent = err.message; toast(err.message, 'error'); }
  });

  body.querySelector('#set-test-th').addEventListener('click', async () => {
    const out = body.querySelector('#th-test-out');
    out.textContent = 'Mengecek koneksi Meta Threads API...';
    try {
      const r = await api('/api/threads/status');
      if (r.connected) {
        const q = r.quota ? ` · Kuota 24j: ${r.quota.quota_usage}/${r.quota.config?.quota_total || 250}` : '';
        out.textContent = `✓ Terhubung ke @${r.profile?.username || r.profile?.id}${q}`;
        toast('Meta Threads API aktif!');
      } else {
        out.textContent = `Belum terhubung: ${r.message}`;
        toast(r.message, 'warn');
      }
    } catch (err) { out.textContent = err.message; toast(err.message, 'error'); }
  });

  body.querySelector('#set-oauth').addEventListener('click', async () => {
    try { const r = await api('/api/threads/oauth/url'); window.open(r.url, '_blank', 'noopener'); }
    catch (err) { toast(err.message, 'error'); }
  });

  body.querySelector('#set-save-api').addEventListener('click', async () => {
    const patch = {
      ai_provider: body.querySelector('#set-ai-prov').value,
      gemini_model: body.querySelector('#set-gem-mod').value.trim(),
      openai_model: body.querySelector('#set-oai-mod').value.trim(),
      openai_base_url: body.querySelector('#set-oai-base').value.trim(),
      threads_app_id: body.querySelector('#set-th-appid').value.trim(),
      threads_user_id: body.querySelector('#set-th-uid').value.trim(),
      threads_redirect_uri: body.querySelector('#set-th-redir').value.trim(),
      automation_dry_run: body.querySelector('#set-dry').checked,
      automation_enabled: body.querySelector('#set-auto-on').checked,
    };
    const gk = body.querySelector('#set-gem-key')?.value?.trim();
    const ok = body.querySelector('#set-oai-key')?.value?.trim();
    const ts = body.querySelector('#set-th-secret')?.value?.trim();
    const tt = body.querySelector('#set-th-tok')?.value?.trim();
    if (gk) patch.gemini_api_key = gk;
    if (ok) patch.openai_api_key = ok;
    if (ts) patch.threads_app_secret = ts;
    if (tt) patch.threads_access_token = tt;

    try {
      await api('/api/settings', { method: 'PUT', body: JSON.stringify(patch) });
      state.editingSecret = { gemini: false, openai: false, threads_secret: false, threads_token: false };
      toast('Pengaturan API disimpan & langsung aktif!');
      await loadAllData();
    } catch (err) { toast(err.message, 'error'); }
  });
}

function renderGuideBody(body, s) {
  const redirectUri = s.threads_redirect_uri || 'http://127.0.0.1:3456/api/threads/oauth/callback';
  const hasToken = Boolean(s.has_threads_token);
  const hasGemini = Boolean(s.has_gemini_key);
  const workerOn = Boolean(state.bootstrap?.worker?.enabled);

  body.innerHTML = `
    <div class="card">
      <div class="card-head">
        <div>
          <h2>Panduan Lengkap Otomasi Threads (Langkah demi Langkah)</h2>
          <span class="card-note">Gunakan API resmi Meta — aman, legal, dan tanpa risiko suspend dari bot ilegal.</span>
        </div>
        <button class="btn btn-sm btn-primary" id="gd-go-api" type="button">Buka Form API Key</button>
      </div>
      <div class="stack">
        <div class="guide-step ${hasGemini ? 'done' : ''}">
          <div class="guide-num">${hasGemini ? '✓' : '1'}</div>
          <div>
            <h4>Siapkan AI Penulis (Gemini) — ${hasGemini ? 'SUDAH AKTIF' : 'Opsional'}</h4>
            <p>${hasGemini ? `Kunci Gemini kamu sudah tersimpan (<strong>${esc(s.gemini_key_preview)}</strong>). Buka tab <strong>Koneksi &amp; API Key</strong> → klik <strong>Tes Gemini</strong> untuk memastikan nyambung.` : 'Ambil API Key gratis di aistudio.google.com, lalu tempel di tab Koneksi &amp; API Key.'}</p>
          </div>
        </div>

        <div class="guide-step ${s.threads_app_id ? 'done' : ''}">
          <div class="guide-num">${s.threads_app_id ? '✓' : '2'}</div>
          <div>
            <h4>Buat Meta App untuk Threads API (Gratis, ±5 menit)</h4>
            <p>1. Buka <strong>developers.facebook.com</strong> → login Facebook → klik <strong>My Apps → Create App</strong>.</p>
            <p>2. Pilih Use Case: <strong>Access the Threads API</strong> (jangan salah pilih Instagram/Facebook biasa).</p>
            <p>3. Masuk menu <strong>Use cases → Customize</strong>, pastikan izin berikut aktif:</p>
            <div class="copy-chip">threads_basic, threads_content_publish, threads_manage_insights</div>
          </div>
        </div>

        <div class="guide-step ${hasToken ? 'done' : ''}">
          <div class="guide-num">${hasToken ? '✓' : '3'}</div>
          <div>
            <h4>Daftarkan Akun Threads sebagai "Threads Tester" (Wajib!)</h4>
            <p>1. Di Meta App → <strong>App roles → Roles → Add People</strong> → pilih <strong>Threads Tester</strong> → masukkan username Threads-mu.</p>
            <p>2. Buka aplikasi/web <strong>Threads</strong> di HP → <strong>Pengaturan → Akun → Undangan situs web (Website permissions) → Undangan penguji</strong> → klik <strong>Terima / Accept</strong>.</p>
            <p class="small-muted">Catatan: Selama belum Accept undangan ini, token tidak bisa dibuat / ditolak Meta.</p>
          </div>
        </div>

        <div class="guide-step ${hasToken ? 'done' : ''}">
          <div class="guide-num">${hasToken ? '✓' : '4'}</div>
          <div>
            <h4>Ambil Token &amp; Hubungkan ke NgulikThreads (Pilih Cara Termudah)</h4>
            <p><strong>Cara A — Paling Cepat (Tanpa OAuth):</strong> Di menu <em>Use cases → Access the Threads API → Settings</em>, klik <strong>Generate Access Token</strong> di samping akun tester kamu → salin token → tempel ke kolom <strong>Threads User Access Token</strong> di tab <em>Koneksi &amp; API Key</em>.</p>
            <p><strong>Cara B — Login OAuth (Token 60 Hari):</strong> Isi <strong>Redirect Callback URL</strong> di Meta App dengan alamat persis ini:</p>
            <div class="copy-chip"><span>${esc(redirectUri)}</span><button class="btn-ghost-sm" id="gd-copy-uri" type="button">Salin URL</button></div>
            <p class="small-muted">Lalu isi App ID &amp; App Secret di tab <em>Koneksi &amp; API Key</em> → klik <strong>Login OAuth Meta</strong>.</p>
          </div>
        </div>

        <div class="guide-step ${workerOn ? 'done' : ''}">
          <div class="guide-num">${workerOn ? '✓' : '5'}</div>
          <div>
            <h4>Tes Dulu, Baru Nyalakan Otomasi LIVE</h4>
            <p>1. Di menu <strong>3. Jadwal &amp; Otomasi</strong>, klik <strong>Tes Mesin Otomasi</strong> — pastikan semua cek inti hijau (✓).</p>
            <p>2. Selama <strong>Mode Dry-Run</strong> aktif, semua tombol terbit hanya simulasi aman (tidak mengirim ke akun asli).</p>
            <p>3. Setelah <strong>Cek Koneksi &amp; Kuota</strong> berhasil, matikan <strong>Dry-Run</strong> lalu aktifkan sakelar <strong>Mesin Otomasi</strong>.</p>
          </div>
        </div>

        <div class="guide-step">
          <div class="guide-num">!</div>
          <div>
            <h4>Penting: Syarat Otomasi Lokal di Windows</h4>
            <p>Karena server berjalan di komputer lokal (<code>127.0.0.1:3456</code>), otomasi terjadwal aktif <strong>selama jendela terminal / <code>START.bat</code> terbuka dan laptop tidak sleep</strong>.</p>
            <p class="small-muted">Jika nanti mau posting otomatis 24 jam nonstop walau laptop mati, aplikasi Node ini sangat ringan dan bisa dipasang di VPS Linux (misal systemd / pm2).</p>
          </div>
        </div>
      </div>
    </div>
  `;

  body.querySelector('#gd-go-api').addEventListener('click', () => { state.settingsSubtab = 'api'; renderSettings(); });
  body.querySelector('#gd-copy-uri').addEventListener('click', () => copyText(redirectUri, 'Redirect URI'));
}

function renderPersonaBody(body, s) {
  const auth = state.bootstrap?.auth || {};
  body.innerHTML = `
    <div class="stack">
      <div class="card">
        <div class="card-head">
          <h2>Akun Login &amp; Keamanan Dashboard</h2>
          <span class="badge ${auth.has_admin ? 'badge-emerald' : 'badge-amber'}">${auth.has_admin ? `Login Aktif (${esc(auth.user?.username || 'admin')})` : 'Belum Dikunci'}</span>
        </div>
        ${auth.has_admin ? `
          <div class="form-grid-3">
            <div class="field"><label>Password Saat Ini</label><input type="password" id="sec-old-pw" placeholder="••••••••" autocomplete="current-password" /></div>
            <div class="field"><label>Password Baru (min 8 karakter)</label><input type="password" id="sec-new-pw" placeholder="Minimal 8 karakter" autocomplete="new-password" /></div>
            <div class="field" style="justify-content:flex-end;">
              <button class="btn btn-primary" id="sec-change-pw" type="button">Ganti Password</button>
            </div>
          </div>
          <div class="small-muted">Mengganti password akan otomatis keluar dari perangkat lain.</div>
        ` : `
          <div class="form-grid-3">
            <div class="field"><label>Username Admin</label><input type="text" id="sec-setup-user" placeholder="admin" /></div>
            <div class="field"><label>Password (min 8 karakter)</label><input type="password" id="sec-setup-pw" placeholder="Minimal 8 karakter" autocomplete="new-password" /></div>
            <div class="field" style="justify-content:flex-end;">
              <button class="btn btn-primary" id="sec-setup-btn" type="button">Aktifkan Login</button>
            </div>
          </div>
          <div class="small-muted">Setelah diaktifkan, membuka dashboard akan meminta username &amp; password (disimpan dengan hash <code>scrypt</code> + cookie <code>HttpOnly</code>).</div>
        `}
      </div>

      <div class="card">
        <div class="card-head"><h2>Persona, Gaya Bahasa &amp; Jam Tayang</h2></div>
      <div class="form-grid-2">
        <div class="field"><label>Nama Persona</label><input type="text" id="set-pname" value="${esc(s.persona_name || '')}" /></div>
        <div class="field"><label>Handle Akun</label><input type="text" id="set-phandle" value="${esc(s.persona_handle || '')}" /></div>
      </div>
      <div class="field"><label>Bio Singkat</label><textarea id="set-pbio" rows="2">${esc(s.persona_bio || '')}</textarea></div>
      <div class="field"><label>Gaya Bahasa (Voice)</label><textarea id="set-pvoice" rows="2">${esc(s.persona_voice || '')}</textarea></div>
      <div class="form-grid-2">
        <div class="field"><label>Kosakata Khas</label><input type="text" id="set-psig" value="${esc(s.persona_signature_words || '')}" /></div>
        <div class="field"><label>Kata yang Dihindari</label><input type="text" id="set-pavoid" value="${esc(s.persona_avoid_words || '')}" /></div>
      </div>
      <div class="form-grid-3">
        <div class="field"><label>3 Jam Tayang WIB</label><input type="text" id="set-slots" value="${esc((s.posting_slots_wib || []).join(', '))}" /></div>
        <div class="field"><label>Maks Post / Hari</label><input type="number" id="set-maxday" value="${s.automation_max_posts_per_day || 5}" min="1" max="20" /></div>
        <div class="field"><label>Jeda Antar Post (Menit)</label><input type="number" id="set-cooldown" value="${s.automation_min_cooldown_minutes || 45}" min="5" max="720" /></div>
      </div>
      <div class="row" style="justify-content:flex-end;">
        <button class="btn btn-primary" id="set-save-persona" type="button">Simpan Persona</button>
      </div>
      </div>
    </div>
  `;
  body.querySelector('#sec-setup-btn')?.addEventListener('click', async () => {
    try {
      const username = body.querySelector('#sec-setup-user').value.trim();
      const password = body.querySelector('#sec-setup-pw').value;
      await api('/api/auth/setup', { method: 'POST', body: JSON.stringify({ username, password }) });
      toast('Login admin berhasil diaktifkan!');
      await loadAllData();
    } catch (err) { toast(err.message, 'error'); }
  });
  body.querySelector('#sec-change-pw')?.addEventListener('click', async () => {
    try {
      const current_password = body.querySelector('#sec-old-pw').value;
      const new_password = body.querySelector('#sec-new-pw').value;
      await api('/api/auth/change-password', { method: 'POST', body: JSON.stringify({ current_password, new_password }) });
      toast('Password berhasil diganti!');
      body.querySelector('#sec-old-pw').value = '';
      body.querySelector('#sec-new-pw').value = '';
    } catch (err) { toast(err.message, 'error'); }
  });
  body.querySelector('#set-save-persona').addEventListener('click', async () => {
    try {
      await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          persona_name: body.querySelector('#set-pname').value.trim(),
          persona_handle: body.querySelector('#set-phandle').value.trim(),
          persona_bio: body.querySelector('#set-pbio').value.trim(),
          persona_voice: body.querySelector('#set-pvoice').value.trim(),
          persona_signature_words: body.querySelector('#set-psig').value.trim(),
          persona_avoid_words: body.querySelector('#set-pavoid').value.trim(),
          posting_slots_wib: body.querySelector('#set-slots').value.split(',').map((x) => x.trim()).filter(Boolean),
          automation_max_posts_per_day: Number(body.querySelector('#set-maxday').value || 5),
          automation_min_cooldown_minutes: Number(body.querySelector('#set-cooldown').value || 45),
        }),
      });
      toast('Persona & jadwal default disimpan.');
      await loadAllData();
    } catch (err) { toast(err.message, 'error'); }
  });
}

// --- Boot ---
function tickClock() {
  const txt = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(new Date()).replace(/\./g, ':');
  document.getElementById('wib-clock').textContent = `${txt} WIB`;
}

document.querySelectorAll('.nav-item').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
document.getElementById('btn-quick-write').addEventListener('click', () => switchTab('studio', { studioTrack: 'organic' }));
document.getElementById('btn-open-guide').addEventListener('click', () => switchTab('settings', { settingsSubtab: 'guide' }));
document.getElementById('btn-theme-toggle').addEventListener('click', () => {
  const root = document.documentElement;
  const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  root.setAttribute('data-theme', next);
  localStorage.setItem('ngulik_theme', next);
});
document.getElementById('btn-logout')?.addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login';
});
document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-backdrop').addEventListener('click', (e) => { if (e.target.id === 'modal-backdrop') closeModal(); });

const savedTheme = localStorage.getItem('ngulik_theme');
if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.setAttribute('data-theme', savedTheme);

tickClock();
setInterval(tickClock, 1000);

const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('tab')) state.tab = urlParams.get('tab');
if (urlParams.get('oauth') === 'ok') toast('Akun Threads berhasil terhubung via OAuth!');

loadAllData().then(() => {
  if (state.tab !== 'overview') switchTab(state.tab);
}).catch((err) => toast(`Gagal memuat awal: ${err.message}`, 'error'));
