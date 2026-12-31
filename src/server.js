import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PUBLIC_DIR, SERVER_CONFIG, maskSecret, nowWibParts } from './config.js';
import {
  authenticateUser,
  bootstrapAdminFromEnv,
  buildClearSessionCookie,
  buildSessionCookie,
  changeAdminPassword,
  checkRateLimit,
  clearLoginFailures,
  consumeOAuthState,
  countAdmins,
  createAdminUser,
  createOAuthState,
  createSession,
  deleteSessionByReq,
  getClientIp,
  getSessionFromReq,
  isAuthRequired,
  recordLoginFailure,
} from './auth.js';
import {
  getDb,
  getSettings,
  saveSettings,
  logEvent,
  newId,
  textFingerprint,
  listSwipePosts,
  listGearItems,
  listDrafts,
  listMyPosts,
  listSnapshots,
  listLogs,
  serializeDraftRow,
  serializeSwipeRow,
} from './db.js';
import {
  HOOK_LABELS,
  PILLAR_LABELS,
  analyzeSwipePost,
  calculateMetrics,
  charStats,
  computeAnalyticsSummary,
  computeSimilarity,
  detectContentTrack,
  detectHookType,
  detectPillar,
  extractUrls,
  parseBulkSwipeInput,
  scorePost,
  summarizePostPatterns,
  validateTopicTag,
} from './analyzer.js';
import { generateAtmVariations, generateWeeklyPlan, quickRewrite, testAiProvider } from './remixer.js';
import { getWeeklyTopicRecommendations } from './trends.js';
import {
  ThreadsApiClient,
  buildOAuthAuthorizeUrl,
  exchangeCodeForLongLivedToken,
  fetchPublicThreadsMeta,
} from './threadsClient.js';
import {
  AutomationWorker,
  publishDraftNow,
  runKeywordRadar,
  syncAccountAnalytics,
} from './worker.js';
import { clearDemoAnalytics, loadDemoAnalytics, seedInitialData } from './seed.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function publicSettings(settings) {
  return {
    ...settings,
    gemini_api_key: '',
    openai_api_key: '',
    threads_app_secret: '',
    threads_access_token: '',
    has_gemini_key: Boolean(settings.gemini_api_key),
    gemini_key_preview: maskSecret(settings.gemini_api_key),
    has_openai_key: Boolean(settings.openai_api_key),
    openai_key_preview: maskSecret(settings.openai_api_key),
    has_threads_secret: Boolean(settings.threads_app_secret),
    threads_secret_preview: maskSecret(settings.threads_app_secret),
    has_threads_token: Boolean(settings.threads_access_token),
    threads_token_preview: maskSecret(settings.threads_access_token),
  };
}

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

function readJsonBody(req, maxBytes = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Ukuran body melebihi batas (5 MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Format JSON tidak valid.'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, res) {
  const cleanRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const fullPath = path.resolve(PUBLIC_DIR, cleanRel);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    const fallback = path.join(PUBLIC_DIR, 'index.html');
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    });
    fs.createReadStream(fallback).pipe(res);
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(fullPath).pipe(res);
}

function insertSwipeItem(db, item, sourceType = 'manual') {
  const text = String(item.text || '').trim();
  if (text.length < 10) return { inserted: false, reason: 'terlalu_pendek' };
  const analyzed = analyzeSwipePost({
    text,
    replies: item.replies || [],
    topic_tag: item.topic_tag || '',
    pillar: item.pillar || '',
    content_track: item.content_track || '',
    views: item.views || 0,
    likes: item.likes || 0,
    replies_count: item.replies_count || 0,
    reposts: item.reposts || 0,
    quotes: item.quotes || 0,
  });
  const id = newId('swp');
  const nowIso = new Date().toISOString();
  const fp = textFingerprint(text);
  const res = db.prepare(`
    INSERT OR IGNORE INTO swipe_posts (
      id, source_type, source_url, author_handle, topic_tag, pillar, content_track, text, replies_json,
      views, likes, replies_count, reposts, quotes, shares, posted_at,
      hook_type, structure_json, analysis_json, viral_score, fingerprint, is_builtin, is_starred, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?)
  `).run(
    id,
    sourceType,
    String(item.source_url || '').trim(),
    String(item.author_handle || '').trim(),
    validateTopicTag(item.topic_tag || '').value,
    item.pillar || analyzed.pillar,
    item.content_track || analyzed.content_track,
    text,
    JSON.stringify(Array.isArray(item.replies) ? item.replies : []),
    Number(item.views || 0),
    Number(item.likes || 0),
    Number(item.replies_count || 0),
    Number(item.reposts || 0),
    Number(item.quotes || 0),
    Number(item.shares || 0),
    String(item.posted_at || '').trim(),
    analyzed.hook_type,
    JSON.stringify(analyzed.structure),
    JSON.stringify(analyzed.analysis),
    analyzed.viral_score,
    fp,
    nowIso,
  );
  if (res.changes === 0) return { inserted: false, reason: 'duplikat' };
  const row = db.prepare('SELECT * FROM swipe_posts WHERE id = ?').get(id);
  return { inserted: true, item: serializeSwipeRow(row) };
}

export function createAppServer({ db = getDb(), startWorker = false } = {}) {
  seedInitialData(db);
  bootstrapAdminFromEnv(db);
  const worker = new AutomationWorker(db);
  if (startWorker) worker.start();

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = reqUrl.pathname;
    const method = (req.method || 'GET').toUpperCase();

    // Public health check (minimal payload, no secrets)
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'ngulik-threads-engine' });
    }

    // Public Auth Endpoints
    if (pathname === '/api/auth/status' && method === 'GET') {
      const authReq = isAuthRequired(db);
      const session = getSessionFromReq(db, req);
      return sendJson(res, 200, {
        auth_required: authReq,
        has_admin: countAdmins(db) > 0,
        authenticated: Boolean(session),
        user: session ? { username: session.username } : null,
      });
    }

    if (pathname === '/api/auth/setup' && method === 'POST') {
      try {
        if (countAdmins(db) > 0) {
          return sendJson(res, 403, { error: 'Akun admin sudah dibuat. Silakan login.' });
        }
        const body = await readJsonBody(req);
        const user = createAdminUser(db, { username: body.username, password: body.password });
        const sess = createSession(db, user.id, req);
        logEvent('auth_setup', `Akun admin "${user.username}" berhasil dibuat.`, 'success', {}, db);
        return sendJson(res, 201, { ok: true, user: { username: user.username } }, {
          'Set-Cookie': buildSessionCookie(sess.token, req),
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message || 'Gagal membuat akun admin.' });
      }
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      try {
        const ip = getClientIp(req);
        const limit = checkRateLimit(ip);
        if (!limit.allowed) {
          return sendJson(res, 429, { error: `Terlalu banyak percobaan login. Coba lagi dalam ${Math.ceil(limit.retryAfterSec / 60)} menit.` });
        }
        const body = await readJsonBody(req);
        const user = authenticateUser(db, { username: body.username, password: body.password });
        if (!user) {
          recordLoginFailure(ip);
          return sendJson(res, 401, { error: 'Username atau password salah.' });
        }
        clearLoginFailures(ip);
        const sess = createSession(db, user.id, req);
        logEvent('auth_login', `Admin "${user.username}" masuk.`, 'info', {}, db);
        return sendJson(res, 200, { ok: true, user: { username: user.username } }, {
          'Set-Cookie': buildSessionCookie(sess.token, req),
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message || 'Gagal login.' });
      }
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      deleteSessionByReq(db, req);
      return sendJson(res, 200, { ok: true }, {
        'Set-Cookie': buildClearSessionCookie(req),
      });
    }

    // Serve login page & public stylesheet
    if (pathname === '/login' && method === 'GET') {
      return serveStatic('/login.html', res);
    }

    // Auth gate (applies whenever admin exists or AUTH_REQUIRED=true)
    const authReq = isAuthRequired(db);
    const session = getSessionFromReq(db, req);
    const isOAuthCallback = pathname === '/api/threads/oauth/callback' && method === 'GET';
    const isPublicAsset = pathname === '/styles.css' || pathname === '/login.html';

    if (authReq && !session && !isOAuthCallback && !isPublicAsset) {
      if (pathname.startsWith('/api/')) {
        return sendJson(res, 401, { error: 'Silakan login terlebih dahulu.', auth_required: true });
      }
      res.writeHead(302, { Location: '/login', 'Cache-Control': 'no-store' });
      res.end();
      return;
    }

    if (!pathname.startsWith('/api/')) {
      return serveStatic(pathname, res);
    }

    try {
      // --- Change Password (requires active session) ---
      if (pathname === '/api/auth/change-password' && method === 'POST') {
        if (!session) return sendJson(res, 401, { error: 'Silakan login terlebih dahulu.' });
        const body = await readJsonBody(req);
        const user = changeAdminPassword(db, session.userId, {
          currentPassword: body.current_password,
          newPassword: body.new_password,
        });
        const newSess = createSession(db, user.id, req);
        logEvent('auth_password_changed', `Password admin "${user.username}" diperbarui.`, 'info', {}, db);
        return sendJson(res, 200, { ok: true }, {
          'Set-Cookie': buildSessionCookie(newSess.token, req),
        });
      }

      // --- Bootstrap ---
      if (pathname === '/api/bootstrap' && method === 'GET') {
        const settings = getSettings(db);
        const swipes = listSwipePosts({ limit: 500 }, db);
        const gear = listGearItems(db);
        const drafts = listDrafts({ limit: 500 }, db);
        const myPosts = listMyPosts({ limit: 500 }, db);
        const snaps = listSnapshots(db);
        const analytics = computeAnalyticsSummary(myPosts, snaps, swipes);

        return sendJson(res, 200, {
          now_wib: nowWibParts(),
          auth: {
            auth_required: authReq,
            has_admin: countAdmins(db) > 0,
            authenticated: Boolean(session),
            user: session ? { username: session.username } : null,
          },
          settings: publicSettings(settings),
          worker: worker.getStatus(),
          labels: { hooks: HOOK_LABELS, pillars: PILLAR_LABELS },
          counts: {
            swipes: swipes.length,
            swipes_organic: swipes.filter((s) => (s.content_track || 'organic') === 'organic').length,
            swipes_affiliate: swipes.filter((s) => s.content_track === 'affiliate').length,
            swipes_custom: swipes.filter((s) => !s.is_builtin).length,
            gear: gear.length,
            drafts_total: drafts.length,
            drafts_organic: drafts.filter((d) => (d.content_track || 'organic') === 'organic').length,
            drafts_affiliate: drafts.filter((d) => d.content_track === 'affiliate').length,
            drafts_scheduled: drafts.filter((d) => d.status === 'scheduled').length,
            drafts_ready: drafts.filter((d) => d.status === 'ready').length,
            drafts_published: drafts.filter((d) => d.status === 'published').length,
            my_posts: myPosts.length,
            my_posts_organic: myPosts.filter((p) => (p.content_track || 'organic') === 'organic').length,
            my_posts_affiliate: myPosts.filter((p) => p.content_track === 'affiliate').length,
          },
          analytics,
        });
      }

      // --- Settings ---
      if (pathname === '/api/settings' && method === 'GET') {
        return sendJson(res, 200, { settings: publicSettings(getSettings(db)) });
      }
      if (pathname === '/api/settings' && method === 'PUT') {
        const body = await readJsonBody(req);
        const current = getSettings(db);
        const patch = { ...body };
        // Preserve secrets if client sent blank string
        for (const secKey of ['gemini_api_key', 'openai_api_key', 'threads_app_secret', 'threads_access_token']) {
          if (body[`clear_${secKey}`]) {
            patch[secKey] = '';
          } else if (patch[secKey] === '' || patch[secKey] === undefined) {
            delete patch[secKey];
          }
          delete patch[`clear_${secKey}`];
        }
        if (patch.automation_max_posts_per_day !== undefined) {
          patch.automation_max_posts_per_day = Math.min(Math.max(Number(patch.automation_max_posts_per_day) || 3, 1), 20);
        }
        if (patch.automation_min_cooldown_minutes !== undefined) {
          patch.automation_min_cooldown_minutes = Math.min(Math.max(Number(patch.automation_min_cooldown_minutes) || 45, 5), 720);
        }
        if (patch.threads_access_token && /^https?:\/\//i.test(patch.threads_access_token)) {
          return sendJson(res, 400, {
            error: 'Yang kamu tempel adalah URL (Redirect URI), bukan Threads Access Token. Token resmi Meta Threads biasanya panjang (100+ karakter) dan dimulai dengan TH... atau THAA...',
          });
        }
        if (patch.gemini_api_key && /^https?:\/\//i.test(patch.gemini_api_key)) {
          return sendJson(res, 400, {
            error: 'Yang kamu tempel adalah URL, bukan Gemini API Key (biasanya dimulai dengan AIza...).',
          });
        }
        if (patch.threads_app_secret && patch.threads_app_secret.includes('•')) {
          return sendJson(res, 400, {
            error: 'Yang kamu tempel masih tanda sensor (••••). Klik tombol "Tampilkan" dulu di Meta Dashboard lalu salin kode asli.',
          });
        }
        if (patch.posting_slots_wib !== undefined && Array.isArray(patch.posting_slots_wib)) {
          patch.posting_slots_wib = patch.posting_slots_wib
            .map((x) => String(x || '').trim())
            .filter((x) => /^\d{2}:\d{2}$/.test(x))
            .slice(0, 4);
        }
        const updated = saveSettings(patch, db);
        if (patch.automation_enabled !== undefined && patch.automation_enabled !== current.automation_enabled) {
          logEvent('automation_toggle', `Mesin otomasi ${updated.automation_enabled ? 'DIAKTIFKAN' : 'DIJEDA'} (${updated.automation_dry_run ? 'DRY-RUN' : 'LIVE'}).`, 'info', {}, db);
          if (updated.automation_enabled) worker.triggerNow();
        }
        return sendJson(res, 200, { settings: publicSettings(updated), worker: worker.getStatus() });
      }

      // --- AI Provider Test ---
      if (pathname === '/api/ai/test' && method === 'POST') {
        const body = await readJsonBody(req);
        const settings = getSettings(db);
        const result = await testAiProvider(settings, {
          ai_provider: body.ai_provider || settings.ai_provider,
          gemini_api_key: body.gemini_api_key || '',
          gemini_model: body.gemini_model || '',
          openai_api_key: body.openai_api_key || '',
          openai_model: body.openai_model || '',
          openai_base_url: body.openai_base_url || '',
        });
        logEvent('ai_test', `Tes AI (${result.provider}/${result.model || '-'}): ${result.ok ? 'BERHASIL' : `GAGAL - ${result.error}`}`, result.ok ? 'success' : 'error', { latencyMs: result.latencyMs || 0 }, db);
        return sendJson(res, 200, result);
      }

      // --- Automation End-to-End Self Test ---
      if (pathname === '/api/automation/self-test' && method === 'POST') {
        const settings = getSettings(db);
        const checks = [];

        // 1. Database writable
        checks.push({ id: 'db', label: 'Database SQLite Lokal', ok: true, detail: 'Siap baca & tulis data.' });

        // 2. Worker timer active
        const ws = worker.getStatus();
        checks.push({
          id: 'worker',
          label: 'Background Worker Timer',
          ok: Boolean(ws.timer_active),
          detail: ws.timer_active
            ? (ws.enabled ? `Aktif (cek tiap 30 detik, mode ${ws.dry_run ? 'DRY-RUN' : 'LIVE'}).` : 'Timer siap — aktifkan sakelar "Aktifkan Mesin Otomasi" bila ingin jalan otomatis.')
            : 'Timer nonaktif.',
        });

        // 3. AI check
        const aiRes = await testAiProvider(settings);
        checks.push({
          id: 'ai',
          label: `Mesin Penulis AI (${aiRes.provider})`,
          ok: Boolean(aiRes.ok),
          detail: aiRes.ok ? `Terhubung (${aiRes.model}, ${aiRes.latencyMs || 0} ms): "${aiRes.reply}"` : aiRes.error,
        });

        // 4. Dry-run pipeline test (create temp draft -> publish dry-run -> verify reply -> remove temp draft)
        const testId = newId('selftest');
        const nowIso = new Date().toISOString();
        let pipelineOk = false;
        let pipelineDetail = '';
        try {
          db.prepare(`
            INSERT INTO draft_posts (
              id, swipe_id, gear_id, mode, pillar, content_track, hook_type, topic_tag, reply_control,
              main_text, thread_replies_json, media_urls_json, similarity_score, viral_score, score_breakdown_json,
              char_count, status, scheduled_at, notes, created_at, updated_at
            ) VALUES (?, '', '', 'organic', 'pesantren_tech', 'organic', 'kontras_identitas', 'Guru Pesantren', 'everyone', ?, ?, '[]', 0, 88, '{}', 60, 'scheduled', ?, 'selftest', ?, ?)
          `).run(
            testId,
            '[SELFTEST] Simulasi publikasi post utama NgulikThreads.',
            JSON.stringify(['[SELFTEST] Simulasi balasan pertama otomatis.']),
            new Date(Date.now() - 5000).toISOString(),
            nowIso,
            nowIso,
          );
          const pubOut = await publishDraftNow(testId, db, { forceDryRun: true });
          const after = db.prepare('SELECT status, published_reply_ids_json FROM draft_posts WHERE id = ?').get(testId);
          pipelineOk = after?.status === 'published' && JSON.parse(after.published_reply_ids_json || '[]').length === 1;
          pipelineDetail = pipelineOk
            ? `Sukses simulasi post utama + 1 balasan berantai (ID: ${pubOut.id}). Draft uji dibersihkan otomatis.`
            : 'Status publikasi uji tidak sesuai.';
        } catch (err) {
          pipelineDetail = err.message;
        } finally {
          db.prepare('DELETE FROM draft_posts WHERE id = ?').run(testId);
        }
        checks.push({ id: 'pipeline', label: 'Pipeline Publikasi & Rantai Balasan (Dry-Run)', ok: pipelineOk, detail: pipelineDetail });

        // 5. Threads API check (honest status)
        if (!settings.threads_access_token) {
          checks.push({
            id: 'threads_api',
            label: 'Koneksi Resmi Meta Threads API',
            ok: false,
            optional: true,
            detail: 'Belum diisi. Mode Dry-Run tetap jalan penuh. Ikuti "Panduan Otomasi Threads" untuk mulai tayang otomatis ke akun asli.',
          });
        } else if (/^https?:\/\//i.test(settings.threads_access_token)) {
          checks.push({
            id: 'threads_api',
            label: 'Koneksi Resmi Meta Threads API',
            ok: false,
            detail: 'Yang tersimpan di kolom Access Token adalah URL (sepertinya Redirect URI), bukan token Meta. Klik Hapus lalu isi Token asli dari Meta (dimulai TH... / THAA...).',
          });
        } else {
          try {
            const client = new ThreadsApiClient(settings);
            const me = await client.getMe();
            let quotaTxt = '';
            try {
              const q = await client.getPublishingLimit();
              quotaTxt = ` · Kuota 24j: ${q.quota_usage}/${q.config?.quota_total || 250}`;
            } catch { /* optional */ }
            checks.push({ id: 'threads_api', label: 'Koneksi Resmi Meta Threads API', ok: true, detail: `Terhubung ke @${me.username || me.id}${quotaTxt}` });
          } catch (err) {
            checks.push({ id: 'threads_api', label: 'Koneksi Resmi Meta Threads API', ok: false, detail: err.message });
          }
        }

        const coreOk = checks.filter((c) => !c.optional).every((c) => c.ok);
        logEvent('automation_selftest', `Self-test mesin otomasi: ${coreOk ? 'SEMUA KOMPONEN INTI SIAP' : 'PERLU CEK'}.`, coreOk ? 'success' : 'warn', { checks: checks.map((c) => ({ id: c.id, ok: c.ok })) }, db);
        return sendJson(res, 200, { ok: coreOk, checks });
      }

      // --- Swipe Bank ---
      if (pathname === '/api/swipes' && method === 'GET') {
        const items = listSwipePosts({
          pillar: reqUrl.searchParams.get('pillar') || 'all',
          track: reqUrl.searchParams.get('track') || 'all',
          hook_type: reqUrl.searchParams.get('hook_type') || 'all',
          source_type: reqUrl.searchParams.get('source_type') || 'all',
          starred: reqUrl.searchParams.get('starred') || '',
          q: reqUrl.searchParams.get('q') || '',
          limit: reqUrl.searchParams.get('limit') || 200,
        }, db);
        return sendJson(res, 200, { items });
      }
      if (pathname === '/api/swipes' && method === 'POST') {
        const body = await readJsonBody(req);
        const r = insertSwipeItem(db, body, body.source_type || 'manual');
        if (!r.inserted) {
          return sendJson(res, 409, { error: r.reason === 'duplikat' ? 'Postingan serupa sudah ada di Bank Contekan.' : 'Teks minimal 10 karakter.' });
        }
        return sendJson(res, 201, { item: r.item });
      }
      if (pathname === '/api/swipes/bulk' && method === 'POST') {
        const body = await readJsonBody(req);
        const parsed = parseBulkSwipeInput(body.raw || '');
        let inserted = 0;
        let duplicates = 0;
        for (const p of parsed) {
          const r = insertSwipeItem(db, p, 'bulk_import');
          if (r.inserted) inserted++;
          else if (r.reason === 'duplikat') duplicates++;
        }
        logEvent('bulk_import', `Impor massal selesai: ${inserted} post baru, ${duplicates} duplikat dilewati.`, 'success', { parsed: parsed.length, inserted, duplicates }, db);
        return sendJson(res, 200, { parsed: parsed.length, inserted, duplicates });
      }
      if (pathname === '/api/swipes/fetch-url' && method === 'POST') {
        const body = await readJsonBody(req);
        const meta = await fetchPublicThreadsMeta(body.url || '');
        return sendJson(res, 200, meta);
      }
      if (pathname === '/api/swipes/discovery-status' && method === 'GET') {
        const client = new ThreadsApiClient(getSettings(db));
        const status = await client.checkDiscoveryPermissions();
        return sendJson(res, 200, status);
      }
      if (pathname === '/api/swipes/patterns' && method === 'GET') {
        const src = reqUrl.searchParams.get('source') || 'api';
        let rows = [];
        if (src === 'own') {
          rows = listMyPosts({ limit: 200, includeDemo: false }, db);
        } else if (src === 'api') {
          rows = listSwipePosts({ source_type: 'api', limit: 200 }, db);
        } else {
          rows = listSwipePosts({ limit: 300 }, db);
        }
        return sendJson(res, 200, { source: src, patterns: summarizePostPatterns(rows) });
      }
      if (pathname === '/api/swipes/radar' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.save_defaults) {
          const patch = {};
          if (Array.isArray(body.keywords)) patch.radar_keywords = body.keywords;
          if (Array.isArray(body.usernames)) patch.radar_usernames = body.usernames;
          if (body.radar_auto_enabled !== undefined) patch.radar_auto_enabled = Boolean(body.radar_auto_enabled);
          if (body.radar_interval_minutes !== undefined) patch.radar_interval_minutes = Math.max(Number(body.radar_interval_minutes) || 180, 30);
          saveSettings(patch, db);
        }
        const result = await runKeywordRadar(db, {
          keywords: body.keywords,
          usernames: body.usernames,
          searchType: body.search_type || 'TOP',
          limit: Number(body.limit || 15),
        });
        const apiPosts = listSwipePosts({ source_type: 'api', limit: 200 }, db);
        return sendJson(res, 200, { ...result, patterns: summarizePostPatterns(apiPosts) });
      }
      if (pathname.startsWith('/api/swipes/') && (method === 'PATCH' || method === 'DELETE')) {
        const id = pathname.split('/')[3];
        if (method === 'DELETE') {
          db.prepare('DELETE FROM swipe_posts WHERE id = ?').run(id);
          return sendJson(res, 200, { deleted: true });
        }
        const body = await readJsonBody(req);
        const existing = db.prepare('SELECT * FROM swipe_posts WHERE id = ?').get(id);
        if (!existing) return sendJson(res, 404, { error: 'Swipe post tidak ditemukan.' });
        const nextStar = body.is_starred !== undefined ? (body.is_starred ? 1 : 0) : existing.is_starred;
        const nextPillar = body.pillar || existing.pillar;
        const nextTrack = (body.content_track === 'organic' || body.content_track === 'affiliate') ? body.content_track : (existing.content_track || 'organic');
        const nextTag = body.topic_tag !== undefined ? validateTopicTag(body.topic_tag).value : existing.topic_tag;
        db.prepare('UPDATE swipe_posts SET is_starred = ?, pillar = ?, content_track = ?, topic_tag = ? WHERE id = ?').run(nextStar, nextPillar, nextTrack, nextTag, id);
        return sendJson(res, 200, { item: serializeSwipeRow(db.prepare('SELECT * FROM swipe_posts WHERE id = ?').get(id)) });
      }

      // --- Gear Vault (Gudang Alat Tempur) ---
      if (pathname === '/api/gear' && method === 'GET') {
        return sendJson(res, 200, { items: listGearItems(db) });
      }
      if (pathname === '/api/gear' && method === 'POST') {
        const body = await readJsonBody(req);
        if (!body.name || !String(body.name).trim()) return sendJson(res, 400, { error: 'Nama alat wajib diisi.' });
        const id = newId('gear');
        const nowIso = new Date().toISOString();
        db.prepare(`
          INSERT INTO gear_items (id, name, category, price_range, usage_note, pros, cons, verdict, affiliate_url, product_url, times_promoted, is_builtin, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
        `).run(
          id,
          String(body.name).trim(),
          String(body.category || 'Alat Tempur').trim(),
          String(body.price_range || '').trim(),
          String(body.usage_note || '').trim(),
          String(body.pros || '').trim(),
          String(body.cons || '').trim(),
          String(body.verdict || 'Recommended').trim(),
          String(body.affiliate_url || '').trim(),
          String(body.product_url || '').trim(),
          nowIso,
        );
        return sendJson(res, 201, { item: db.prepare('SELECT * FROM gear_items WHERE id = ?').get(id) });
      }
      if (pathname.startsWith('/api/gear/') && (method === 'PUT' || method === 'DELETE')) {
        const id = pathname.split('/')[3];
        if (method === 'DELETE') {
          db.prepare('DELETE FROM gear_items WHERE id = ?').run(id);
          return sendJson(res, 200, { deleted: true });
        }
        const body = await readJsonBody(req);
        const existing = db.prepare('SELECT * FROM gear_items WHERE id = ?').get(id);
        if (!existing) return sendJson(res, 404, { error: 'Alat tidak ditemukan.' });
        db.prepare(`
          UPDATE gear_items SET name=?, category=?, price_range=?, usage_note=?, pros=?, cons=?, verdict=?, affiliate_url=?, product_url=? WHERE id=?
        `).run(
          String(body.name ?? existing.name).trim(),
          String(body.category ?? existing.category).trim(),
          String(body.price_range ?? existing.price_range).trim(),
          String(body.usage_note ?? existing.usage_note).trim(),
          String(body.pros ?? existing.pros).trim(),
          String(body.cons ?? existing.cons).trim(),
          String(body.verdict ?? existing.verdict).trim(),
          String(body.affiliate_url ?? existing.affiliate_url).trim(),
          String(body.product_url ?? existing.product_url).trim(),
          id,
        );
        return sendJson(res, 200, { item: db.prepare('SELECT * FROM gear_items WHERE id = ?').get(id) });
      }

      // --- Studio ATM ---
      if (pathname === '/api/studio/generate' && method === 'POST') {
        const body = await readJsonBody(req);
        const settings = getSettings(db);
        let sourceText = String(body.source_text || '').trim();
        let swipe = null;
        if (body.swipe_id) {
          swipe = serializeSwipeRow(db.prepare('SELECT * FROM swipe_posts WHERE id = ?').get(body.swipe_id));
          if (swipe && !sourceText) sourceText = swipe.text;
        }
        const mode = body.mode || (body.content_track === 'affiliate' || body.gear_id ? 'gear_review' : 'organic');
        const isOrganic = body.content_track === 'organic' || mode === 'organic';
        const gear = (!isOrganic && body.gear_id) ? db.prepare('SELECT * FROM gear_items WHERE id = ?').get(body.gear_id) : null;
        const analytics = computeAnalyticsSummary(listMyPosts({ limit: 100 }, db), listSnapshots(db), []);
        const result = await generateAtmVariations({
          sourceText,
          pillar: body.pillar || swipe?.pillar || 'pesantren_tech',
          gear,
          angleNote: body.angle_note || '',
          mode: isOrganic ? 'organic' : 'gear_review',
          settings,
          topWinningHooks: analytics.byHook || [],
          seo: body.seo || null,
          topicTitle: body.topic_title || '',
        });
        return sendJson(res, 200, { ...result, swipe_id: swipe?.id || '', source_text: sourceText });
      }
      if (pathname === '/api/studio/rewrite' && method === 'POST') {
        const body = await readJsonBody(req);
        const settings = getSettings(db);
        const gear = body.gear_id ? db.prepare('SELECT * FROM gear_items WHERE id = ?').get(body.gear_id) : null;
        const avoidWords = String(settings.persona_avoid_words || '').split(',').map((s) => s.trim()).filter(Boolean);
        const out = quickRewrite({
          mainText: body.main_text || '',
          replies: body.thread_replies || [],
          action: body.action || 'lebih_santai',
          gear,
          sourceText: body.source_text || '',
          avoidWords,
        });
        return sendJson(res, 200, out);
      }
      if (pathname === '/api/studio/score' && method === 'POST') {
        const body = await readJsonBody(req);
        const settings = getSettings(db);
        const avoidWords = String(settings.persona_avoid_words || '').split(',').map((s) => s.trim()).filter(Boolean);
        const scored = scorePost({
          mainText: body.main_text || '',
          replies: body.thread_replies || [],
          topicTag: body.topic_tag || '',
          sourceText: body.source_text || '',
          avoidWords,
        });
        return sendJson(res, 200, {
          ...scored,
          topic_tag_check: validateTopicTag(body.topic_tag || ''),
        });
      }

      // --- Drafts & Queue ---
      if (pathname === '/api/drafts' && method === 'GET') {
        return sendJson(res, 200, {
          items: listDrafts({
            status: reqUrl.searchParams.get('status') || 'all',
            track: reqUrl.searchParams.get('track') || 'all',
            pillar: reqUrl.searchParams.get('pillar') || 'all',
          }, db),
        });
      }
      if (pathname === '/api/drafts' && method === 'POST') {
        const body = await readJsonBody(req);
        const mainText = String(body.main_text || '').trim();
        if (!mainText) return sendJson(res, 400, { error: 'Teks utama tidak boleh kosong.' });
        const replies = Array.isArray(body.thread_replies) ? body.thread_replies.map((r) => String(r || '').trim()).filter(Boolean) : [];
        const cleanTag = validateTopicTag(body.topic_tag || '').value;
        const sourceSwipe = body.swipe_id ? db.prepare('SELECT text FROM swipe_posts WHERE id = ?').get(body.swipe_id) : null;
        const scored = scorePost({ mainText, replies, topicTag: cleanTag, sourceText: sourceSwipe?.text || body.source_text || '' });
        const track = (body.content_track === 'organic' || body.content_track === 'affiliate')
          ? body.content_track
          : detectContentTrack({ text: mainText, pillar: body.pillar || scored.pillar, gearId: body.gear_id || '', mode: body.mode || '', replies });
        const id = newId('drf');
        const nowIso = new Date().toISOString();
        const status = body.scheduled_at ? (body.status || 'scheduled') : (body.status || 'draft');
        db.prepare(`
          INSERT INTO draft_posts (
            id, swipe_id, gear_id, mode, pillar, content_track, hook_type, topic_tag, reply_control,
            main_text, thread_replies_json, media_urls_json, similarity_score, viral_score, score_breakdown_json,
            char_count, status, scheduled_at, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          body.swipe_id || '',
          body.gear_id || '',
          body.mode || (track === 'affiliate' ? 'gear_review' : 'organic'),
          body.pillar || scored.pillar,
          track,
          body.hook_type || scored.hook_type,
          cleanTag,
          body.reply_control || 'everyone',
          mainText,
          JSON.stringify(replies),
          JSON.stringify(Array.isArray(body.media_urls) ? body.media_urls : []),
          scored.similarity?.percent ?? Number(body.similarity_score || 0),
          scored.total,
          JSON.stringify(scored.breakdown),
          scored.char_stats.utf8Bytes,
          status,
          body.scheduled_at || '',
          String(body.notes || ''),
          nowIso,
          nowIso,
        );
        return sendJson(res, 201, { item: serializeDraftRow(db.prepare('SELECT * FROM draft_posts WHERE id = ?').get(id)) });
      }
      if (pathname.match(/^\/api\/drafts\/[^/]+\/reschedule$/) && method === 'POST') {
        const id = pathname.split('/')[3];
        const existing = db.prepare('SELECT * FROM draft_posts WHERE id = ?').get(id);
        if (!existing) return sendJson(res, 404, { error: 'Draf tidak ditemukan.' });
        const body = await readJsonBody(req);
        const sched = String(body.scheduled_at || '').trim();
        if (!sched || Number.isNaN(new Date(sched).getTime())) {
          return sendJson(res, 400, { error: 'Format waktu jadwal tidak valid.' });
        }
        const nowIso = new Date().toISOString();
        const resetDry = Boolean(existing.is_dry_run) || existing.status === 'failed' || Boolean(body.reset_status);
        const nextStatus = resetDry ? 'scheduled' : (existing.status === 'published' && !existing.is_dry_run ? 'published' : 'scheduled');
        if (nextStatus === 'published' && !existing.is_dry_run) {
          return sendJson(res, 400, { error: 'Post yang sudah tayang LIVE di Threads tidak dapat dijadwal ulang.' });
        }
        db.prepare(`
          UPDATE draft_posts
          SET scheduled_at = ?, status = 'scheduled', published_at = '', published_threads_id = '',
              published_permalink = '', published_reply_ids_json = '[]', publish_error = '', is_dry_run = 0, updated_at = ?
          WHERE id = ?
        `).run(sched, nowIso, id);
        logEvent('draft_rescheduled', `Jadwal post ${id} diperbarui ke ${sched}.`, 'info', { draftId: id, scheduled_at: sched }, db);
        return sendJson(res, 200, { item: serializeDraftRow(db.prepare('SELECT * FROM draft_posts WHERE id = ?').get(id)) });
      }
      if (pathname === '/api/drafts/restore-dry-run' && method === 'POST') {
        const body = await readJsonBody(req);
        const settings = getSettings(db);
        const slots = (Array.isArray(body.slots_wib) && body.slots_wib.length ? body.slots_wib : settings.posting_slots_wib)
          .filter((x) => /^\d{2}:\d{2}$/.test(String(x || '').trim()));
        const safeSlots = slots.length ? slots : ['05:45', '12:30', '20:15'];
        const dryRows = db.prepare(`
          SELECT id, scheduled_at FROM draft_posts
          WHERE status = 'published' AND is_dry_run = 1
          ORDER BY COALESCE(NULLIF(scheduled_at, ''), created_at) ASC
        `).all();
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        let restored = 0;

        // Build future slot timestamps starting from today in WIB
        const baseWib = new Date(nowMs + 7 * 3600_000);
        const startDay = new Date(Date.UTC(baseWib.getUTCFullYear(), baseWib.getUTCMonth(), baseWib.getUTCDate()));
        const slotQueue = [];
        for (let d = 0; d < 30 && slotQueue.length < dryRows.length + 5; d++) {
          const dt = new Date(startDay.getTime() + d * 86400_000);
          const dateStr = dt.toISOString().slice(0, 10);
          for (const hm of safeSlots) {
            const iso = `${dateStr}T${hm}:00+07:00`;
            if (new Date(iso).getTime() > nowMs + 60_000) slotQueue.push(iso);
          }
        }

        const updateStmt = db.prepare(`
          UPDATE draft_posts
          SET status = 'scheduled', scheduled_at = ?, published_at = '', published_threads_id = '',
              published_permalink = '', published_reply_ids_json = '[]', publish_error = '', is_dry_run = 0, updated_at = ?
          WHERE id = ?
        `);
        let qIdx = 0;
        for (const r of dryRows) {
          const origMs = r.scheduled_at ? new Date(r.scheduled_at).getTime() : NaN;
          const forceReassign = Boolean(body.reassign_slots) || Number.isNaN(origMs) || origMs <= nowMs + 60_000;
          const nextSched = forceReassign ? (slotQueue[qIdx++] || r.scheduled_at) : r.scheduled_at;
          updateStmt.run(nextSched, nowIso, r.id);
          restored++;
        }
        logEvent('restore_dry_run', `${restored} post simulasi (dry-run) dikembalikan ke antrean TERJADWAL.`, 'success', { restored, reassign: Boolean(body.reassign_slots) }, db);
        return sendJson(res, 200, { restored });
      }
      if (pathname === '/api/drafts/clear-published' && method === 'POST') {
        const pubRows = db.prepare(`
          SELECT id, main_text, published_threads_id, published_at, is_dry_run
          FROM draft_posts
          WHERE status = 'published' AND is_dry_run = 0
        `).all();
        const insHist = db.prepare(`
          INSERT OR IGNORE INTO published_history (id, text_hash, threads_id, is_dry_run, published_at)
          VALUES (?, ?, ?, 0, ?)
        `);
        const nowIso = new Date().toISOString();
        const existingHist = new Set(
          db.prepare("SELECT threads_id FROM published_history WHERE threads_id != ''").all().map((x) => x.threads_id),
        );
        for (const r of pubRows) {
          if (r.published_threads_id && existingHist.has(r.published_threads_id)) continue;
          insHist.run(newId('ph'), textFingerprint(r.main_text), r.published_threads_id || '', r.published_at || nowIso);
        }
        const deleted = db.prepare("DELETE FROM draft_posts WHERE status = 'published' AND is_dry_run = 0").run().changes;
        logEvent('queue_cleaned', `${deleted} post yang sudah terbit dibersihkan dari antrean (data performa tetap aman di Data & Performa).`, 'info', { deleted }, db);
        return sendJson(res, 200, { deleted });
      }
      if (pathname.match(/^\/api\/drafts\/[^/]+\/publish$/) && method === 'POST') {
        const id = pathname.split('/')[3];
        const body = await readJsonBody(req);
        const forceDry = body.force_dry_run !== undefined ? Boolean(body.force_dry_run) : null;
        const result = await publishDraftNow(id, db, { forceDryRun: forceDry });
        return sendJson(res, 200, {
          result,
          item: serializeDraftRow(db.prepare('SELECT * FROM draft_posts WHERE id = ?').get(id)),
        });
      }
      if (pathname.startsWith('/api/drafts/') && (method === 'PUT' || method === 'DELETE')) {
        const id = pathname.split('/')[3];
        if (method === 'DELETE') {
          db.prepare('DELETE FROM draft_posts WHERE id = ?').run(id);
          return sendJson(res, 200, { deleted: true });
        }
        const existing = db.prepare('SELECT * FROM draft_posts WHERE id = ?').get(id);
        if (!existing) return sendJson(res, 404, { error: 'Draf tidak ditemukan.' });
        const body = await readJsonBody(req);
        const mainText = String(body.main_text ?? existing.main_text).trim();
        const replies = body.thread_replies !== undefined
          ? (Array.isArray(body.thread_replies) ? body.thread_replies.map((r) => String(r || '').trim()).filter(Boolean) : [])
          : JSON.parse(existing.thread_replies_json || '[]');
        const cleanTag = validateTopicTag(body.topic_tag ?? existing.topic_tag).value;
        const scored = scorePost({ mainText, replies, topicTag: cleanTag });
        const nowIso = new Date().toISOString();
        db.prepare(`
          UPDATE draft_posts
          SET main_text=?, thread_replies_json=?, topic_tag=?, reply_control=?, pillar=?, content_track=?, hook_type=?,
              viral_score=?, score_breakdown_json=?, char_count=?, status=?, scheduled_at=?, notes=?, updated_at=?
          WHERE id=?
        `).run(
          mainText,
          JSON.stringify(replies),
          cleanTag,
          body.reply_control ?? existing.reply_control,
          body.pillar ?? existing.pillar,
          (body.content_track === 'organic' || body.content_track === 'affiliate') ? body.content_track : (existing.content_track || 'organic'),
          scored.hook_type,
          scored.total,
          JSON.stringify(scored.breakdown),
          scored.char_stats.utf8Bytes,
          body.status ?? existing.status,
          body.scheduled_at ?? existing.scheduled_at,
          body.notes ?? existing.notes,
          nowIso,
          id,
        );
        return sendJson(res, 200, { item: serializeDraftRow(db.prepare('SELECT * FROM draft_posts WHERE id = ?').get(id)) });
      }

      // --- Analytics & Insights ---
      if (pathname === '/api/analytics' && method === 'GET') {
        const trackFilter = reqUrl.searchParams.get('track') || 'all';
        const allRawPosts = listMyPosts({ limit: 500 }, db);
        const realPosts = allRawPosts.filter((p) => !p.is_demo);
        const demoPosts = allRawPosts.filter((p) => p.is_demo);
        // Never mix demo/test rows with real account posts!
        const activeAll = realPosts.length > 0 ? realPosts : demoPosts;
        const filteredPosts = trackFilter === 'all'
          ? activeAll
          : activeAll.filter((p) => (p.content_track || 'organic') === trackFilter);
        const snaps = listSnapshots(db);
        const activeSnaps = realPosts.length > 0 ? snaps.filter((s) => !s.is_demo) : snaps;
        const swipes = listSwipePosts({ limit: 500 }, db);
        return sendJson(res, 200, {
          summary: computeAnalyticsSummary(filteredPosts, activeSnaps, swipes),
          posts: filteredPosts,
          all_posts_count: activeAll.length,
          real_count: realPosts.length,
          demo_count: demoPosts.length,
          using_demo: realPosts.length === 0 && demoPosts.length > 0,
          track_stats: {
            organic_count: activeAll.filter((p) => (p.content_track || 'organic') === 'organic').length,
            affiliate_count: activeAll.filter((p) => p.content_track === 'affiliate').length,
          },
          snapshots: activeSnaps,
        });
      }
      if (pathname === '/api/analytics/sync' && method === 'POST') {
        const out = await syncAccountAnalytics(db, { source: 'manual' });
        return sendJson(res, 200, out);
      }
      if (pathname === '/api/analytics/import' && method === 'POST') {
        const body = await readJsonBody(req);
        const parsed = parseBulkSwipeInput(body.raw || '');
        const nowIso = new Date().toISOString();
        const stmt = db.prepare(`
          INSERT OR REPLACE INTO my_threads_posts (
            id, threads_media_id, text, media_type, permalink, topic_tag, pillar, content_track, hook_type,
            posted_at, views, likes, replies_count, reposts, quotes, shares,
            engagement_rate, conversation_score, char_count, has_link_in_body, source, is_demo, last_synced_at
          ) VALUES (?, ?, ?, 'TEXT_POST', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'import', 0, ?)
        `);
        let count = 0;
        for (const p of parsed) {
          const stats = charStats(p.text);
          const m = calculateMetrics({
            views: p.views,
            likes: p.likes,
            replies: p.replies_count,
            reposts: p.reposts,
            quotes: p.quotes,
          });
          const fp = textFingerprint(p.text).slice(0, 12);
          const pillar = detectPillar(p.text);
          const track = p.content_track === 'affiliate' || p.content_track === 'organic'
            ? p.content_track
            : detectContentTrack({ text: p.text, pillar, replies: p.replies || [] });
          stmt.run(
            `mp_imp_${fp}`,
            `imp_${fp}`,
            p.text,
            p.source_url || '',
            p.topic_tag || '',
            pillar,
            track,
            detectHookType(p.text),
            p.posted_at || nowIso,
            p.views || 0,
            p.likes || 0,
            p.replies_count || 0,
            p.reposts || 0,
            p.quotes || 0,
            p.shares || 0,
            m.er,
            m.conversationScore,
            stats.codePoints,
            extractUrls(p.text).length > 0 ? 1 : 0,
            nowIso,
          );
          count++;
        }
        logEvent('analytics_import', `Impor analitik akun selesai: ${count} post masuk.`, 'success', { count }, db);
        return sendJson(res, 200, { imported: count });
      }
      if (pathname.startsWith('/api/analytics/promote/') && method === 'POST') {
        const id = pathname.split('/')[4];
        const post = db.prepare('SELECT * FROM my_threads_posts WHERE id = ?').get(id);
        if (!post) return sendJson(res, 404, { error: 'Post tidak ditemukan.' });
        const r = insertSwipeItem(db, {
          text: post.text,
          author_handle: getSettings(db).persona_handle || '@akun-sendiri',
          source_url: post.permalink,
          topic_tag: post.topic_tag,
          pillar: post.pillar,
          content_track: post.content_track || 'organic',
          views: post.views,
          likes: post.likes,
          replies_count: post.replies_count,
          reposts: post.reposts,
          quotes: post.quotes,
          posted_at: post.posted_at,
        }, 'own_winner');
        if (!r.inserted) return sendJson(res, 409, { error: 'Post ini sudah ada di Bank Contekan.' });
        return sendJson(res, 201, { item: r.item });
      }
      if (pathname === '/api/analytics/demo' && method === 'POST') {
        const out = loadDemoAnalytics(db);
        logEvent('demo_loaded', `Data simulasi dimuat (${out.posts} post, ${out.snapshots} hari snapshot).`, 'info', out, db);
        return sendJson(res, 200, out);
      }
      if (pathname === '/api/analytics/demo' && method === 'DELETE') {
        const out = clearDemoAnalytics(db);
        logEvent('demo_cleared', 'Data simulasi dibersihkan.', 'info', out, db);
        return sendJson(res, 200, out);
      }

      // --- Weekly Viral Topics (Google Trends ID + Hari Besar + Hijri + Niche SEO) ---
      if (pathname === '/api/trends/weekly' && method === 'GET') {
        const startDateStr = reqUrl.searchParams.get('start_date') || '';
        const forceRefresh = reqUrl.searchParams.get('refresh') === '1';
        const out = await getWeeklyTopicRecommendations({ startDateStr, forceRefresh });
        return sendJson(res, 200, out);
      }

      // --- Playbook 7 Hari ---
      if (pathname === '/api/playbook/generate' && method === 'POST') {
        const body = await readJsonBody(req);
        const settings = getSettings(db);
        const phase = ['follower_first', 'hybrid', 'affiliate_push'].includes(body.phase) ? body.phase : (settings.account_phase || 'follower_first');
        const swipes = listSwipePosts({ limit: 200 }, db);
        const gear = listGearItems(db);
        const analytics = computeAnalyticsSummary(listMyPosts({ limit: 200 }, db), listSnapshots(db), swipes);
        const customSlots = Array.isArray(body.slots_wib) ? body.slots_wib : null;
        if (customSlots && customSlots.length) {
          const cleanSlots = customSlots.map((x) => String(x || '').trim()).filter((x) => /^\d{2}:\d{2}$/.test(x)).slice(0, 4);
          if (cleanSlots.length) saveSettings({ posting_slots_wib: cleanSlots }, db);
        }
        const startDateStr = String(body.start_date || '').trim();
        let trendTopics = Array.isArray(body.trend_topics) && body.trend_topics.length ? body.trend_topics : [];
        let trendsMeta = null;
        if (!trendTopics.length) {
          try {
            const tr = await getWeeklyTopicRecommendations({ startDateStr });
            trendTopics = tr.topics || [];
            trendsMeta = tr.meta || null;
          } catch {
            // graceful fallback if offline
          }
        }
        const plan = generateWeeklyPlan({
          swipePosts: swipes,
          gearItems: gear,
          settings: getSettings(db),
          analyticsSummary: analytics,
          phase,
          startDateStr,
          customSlots,
          trendTopics,
        });
        return sendJson(res, 200, { plan, phase, trends_meta: trendsMeta });
      }
      if (pathname === '/api/playbook/queue' && method === 'POST') {
        const body = await readJsonBody(req);
        const settings = getSettings(db);
        const swipe = body.swipe_id ? serializeSwipeRow(db.prepare('SELECT * FROM swipe_posts WHERE id = ?').get(body.swipe_id)) : null;
        const track = body.content_track === 'affiliate' ? 'affiliate' : 'organic';
        const gear = (track === 'affiliate' && body.gear_id) ? db.prepare('SELECT * FROM gear_items WHERE id = ?').get(body.gear_id) : null;
        const angleNote = [body.topic_title, body.hook_angle, body.goal].filter(Boolean).join(' — ');
        const gen = await generateAtmVariations({
          sourceText: swipe?.text || body.topic_title || '',
          pillar: body.pillar || swipe?.pillar || 'pesantren_tech',
          gear,
          angleNote,
          mode: track === 'affiliate' ? 'gear_review' : 'organic',
          settings,
          seo: body.seo || null,
          topicTitle: body.topic_title || '',
        });
        const best = gen.variations[0];
        const topicTag = validateTopicTag(body.seo?.topic_tag || best.topic_tag || '').value || best.topic_tag;
        const id = newId('drf');
        const nowIso = new Date().toISOString();
        db.prepare(`
          INSERT INTO draft_posts (
            id, swipe_id, gear_id, mode, pillar, content_track, hook_type, topic_tag, reply_control,
            main_text, thread_replies_json, media_urls_json, similarity_score, viral_score, score_breakdown_json,
            char_count, status, scheduled_at, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'everyone', ?, ?, '[]', ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)
        `).run(
          id,
          swipe?.id || '',
          gear?.id || '',
          track === 'affiliate' ? 'gear_review' : 'organic',
          best.pillar,
          track,
          best.hook_type,
          topicTag,
          best.main_text,
          JSON.stringify(best.thread_replies || []),
          best.similarity_score || 0,
          body.viral_score || best.viral_score || 0,
          JSON.stringify(best.score_breakdown || {}),
          best.char_stats?.utf8Bytes || 0,
          body.scheduled_at || '',
          `Playbook: ${body.topic_title || body.goal || ''}${body.seo?.primary_keyword ? ` | SEO: ${body.seo.primary_keyword}` : ''}`,
          nowIso,
          nowIso,
        );
        return sendJson(res, 201, { item: serializeDraftRow(db.prepare('SELECT * FROM draft_posts WHERE id = ?').get(id)), engine: gen.engine });
      }

      // --- Worker & Logs ---
      if (pathname === '/api/worker/status' && method === 'GET') {
        return sendJson(res, 200, worker.getStatus());
      }
      if (pathname === '/api/worker/run-due' && method === 'POST') {
        const result = await worker.runDueQueueNow({ ignoreEnabledFlag: true });
        return sendJson(res, 200, result);
      }
      if (pathname === '/api/logs' && method === 'GET') {
        return sendJson(res, 200, { items: listLogs(Number(reqUrl.searchParams.get('limit') || 100), db) });
      }
      if (pathname === '/api/logs' && method === 'DELETE') {
        db.prepare('DELETE FROM automation_logs').run();
        return sendJson(res, 200, { cleared: true });
      }

      // --- Meta Threads OAuth & Status ---
      if (pathname === '/api/threads/status' && method === 'GET') {
        const settings = getSettings(db);
        const client = new ThreadsApiClient(settings);
        if (!client.hasAuth()) {
          return sendJson(res, 200, { connected: false, message: 'Access token belum diisi.' });
        }
        try {
          const me = await client.getMe();
          let quota = null;
          try {
            quota = await client.getPublishingLimit();
          } catch {
            // optional scope
          }
          saveSettings({ threads_user_id: me.id, threads_username: me.username || '' }, db);
          return sendJson(res, 200, { connected: true, profile: me, quota });
        } catch (err) {
          return sendJson(res, 200, { connected: false, message: err.message });
        }
      }
      if (pathname === '/api/threads/oauth/url' && method === 'GET') {
        const oauthState = createOAuthState(db);
        const url = buildOAuthAuthorizeUrl(getSettings(db), oauthState);
        return sendJson(res, 200, { url });
      }
      if (pathname === '/api/threads/oauth/callback' && method === 'GET') {
        const code = reqUrl.searchParams.get('code');
        const oauthState = reqUrl.searchParams.get('state') || '';
        if (authReq && !consumeOAuthState(db, oauthState)) {
          res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h3>OAuth ditolak: state CSRF tidak valid atau kadaluarsa.</h3><a href="/?tab=settings">Kembali ke NgulikThreads</a>');
          return;
        }
        if (!code) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h3>OAuth gagal: parameter code tidak ditemukan.</h3><a href="/">Kembali ke NgulikThreads</a>');
          return;
        }
        try {
          const exchanged = await exchangeCodeForLongLivedToken({ code, settings: getSettings(db) });
          const oauthPatch = {
            threads_access_token: exchanged.access_token,
            threads_user_id: exchanged.user_id,
          };
          if (exchanged.username) oauthPatch.threads_username = exchanged.username;
          saveSettings(oauthPatch, db);
          logEvent('oauth_connected', `Akun Threads terhubung (long-lived: ${exchanged.long_lived ? 'Ya, 60 hari' : 'Sementara'}).`, 'success', { user_id: exchanged.user_id }, db);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<script>window.location.href="/?tab=settings&oauth=ok";</script>Token tersimpan! Mengalihkan kembali...');
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<h3>Gagal menukar token: ${String(err.message).replace(/</g, '&lt;')}</h3><a href="/">Kembali</a>`);
        }
        return;
      }

      // --- Export / Import Backup (NO SECRETS) ---
      if (pathname === '/api/export' && method === 'GET') {
        const payload = {
          exported_at: new Date().toISOString(),
          version: '1.0.0',
          swipes: listSwipePosts({ limit: 1000 }, db).filter((s) => !s.is_builtin),
          gear: listGearItems(db),
          drafts: listDrafts({ limit: 1000 }, db),
          my_posts: listMyPosts({ limit: 1000, includeDemo: false }, db),
        };
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="ngulik-threads-backup.json"',
        });
        res.end(JSON.stringify(payload, null, 2));
        return;
      }
      if (pathname === '/api/import' && method === 'POST') {
        const body = await readJsonBody(req);
        let swipesAdded = 0;
        if (Array.isArray(body.swipes)) {
          for (const s of body.swipes) {
            if (insertSwipeItem(db, s, s.source_type || 'backup').inserted) swipesAdded++;
          }
        }
        return sendJson(res, 200, { swipesAdded });
      }

      return sendJson(res, 404, { error: `Endpoint tidak ditemukan: ${method} ${pathname}` });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Terjadi kesalahan server.' });
    }
  });

  server.on('close', () => worker.stop());
  return { server, worker, db };
}

// Direct CLI execution guard
const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const { server } = createAppServer({ startWorker: true });
  server.listen(SERVER_CONFIG.port, SERVER_CONFIG.host, () => {
    console.log('');
    console.log('==============================================================');
    console.log(`  NgulikThreads Engine berjalan di http://${SERVER_CONFIG.host}:${SERVER_CONFIG.port}`);
    console.log('  Persona : Guru Pesantren × Tech & Audio Enthusiast');
    console.log('  Database: ' + SERVER_CONFIG.dbPath);
    console.log('==============================================================');
    console.log('');
  });
}
