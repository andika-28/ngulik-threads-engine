import { analyzeSwipePost, calculateMetrics, charStats, detectContentTrack, detectHookType, detectPillar, deterministicId, extractUrls } from './analyzer.js';
import { getDb, getSettings, logEvent, newId, saveSettings, serializeDraftRow, textFingerprint } from './db.js';
import { ThreadsApiClient } from './threadsClient.js';
import { nowWibParts } from './config.js';

export async function syncAccountAnalytics(db = getDb(), { source = 'manual' } = {}) {
  const settings = getSettings(db);
  const client = new ThreadsApiClient(settings);
  if (!client.hasAuth()) {
    throw new Error('Threads Access Token belum terhubung. Tambahkan token di menu Pengaturan.');
  }

  const me = await client.getMe();
  const userId = me.id || settings.threads_user_id;
  saveSettings({ threads_user_id: userId, threads_username: me.username || '' }, db);

  let userInsights = { views: 0, likes: 0, replies: 0, reposts: 0, quotes: 0, followers_count: 0 };
  let insightsWarning = '';
  try {
    userInsights = await client.getUserInsights();
  } catch (err) {
    insightsWarning = `Account insights gagal: ${err.message}`;
  }

  const posts = await client.getUserPosts(50);
  const nowIso = new Date().toISOString();
  const upsertPost = db.prepare(`
    INSERT INTO my_threads_posts (
      id, threads_media_id, text, media_type, permalink, topic_tag, pillar, content_track, hook_type,
      posted_at, views, likes, replies_count, reposts, quotes, shares,
      engagement_rate, conversation_score, char_count, has_link_in_body, source, is_demo, last_synced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'api', 0, ?)
    ON CONFLICT(threads_media_id) DO UPDATE SET
      text = excluded.text,
      media_type = excluded.media_type,
      permalink = excluded.permalink,
      topic_tag = excluded.topic_tag,
      pillar = excluded.pillar,
      content_track = excluded.content_track,
      hook_type = excluded.hook_type,
      views = excluded.views,
      likes = excluded.likes,
      replies_count = excluded.replies_count,
      reposts = excluded.reposts,
      quotes = excluded.quotes,
      shares = excluded.shares,
      engagement_rate = excluded.engagement_rate,
      conversation_score = excluded.conversation_score,
      char_count = excluded.char_count,
      has_link_in_body = excluded.has_link_in_body,
      is_demo = 0,
      last_synced_at = excluded.last_synced_at
  `);

  let syncedCount = 0;
  let mediaInsightsErrors = 0;
  for (const p of posts) {
    let mi = { views: 0, likes: 0, replies: 0, reposts: 0, quotes: 0, shares: 0 };
    try {
      mi = await client.getMediaInsights(p.id);
    } catch {
      mediaInsightsErrors++;
    }
    const text = String(p.text || '');
    const stats = charStats(text);
    const metrics = calculateMetrics({
      views: mi.views,
      likes: mi.likes,
      replies: mi.replies,
      reposts: mi.reposts,
      quotes: mi.quotes,
    });
    const pillar = detectPillar(text);
    const track = detectContentTrack({ text, pillar });
    upsertPost.run(
      deterministicId('mp_api', p.id),
      p.id,
      text,
      p.media_type || 'TEXT_POST',
      p.permalink || '',
      p.topic_tag || '',
      pillar,
      track,
      detectHookType(text),
      p.timestamp || nowIso,
      mi.views,
      mi.likes,
      mi.replies,
      mi.reposts,
      mi.quotes,
      mi.shares,
      metrics.er,
      metrics.conversationScore,
      stats.codePoints,
      extractUrls(text).length > 0 ? 1 : 0,
      nowIso,
    );
    syncedCount++;
  }

  const todayWib = nowWibParts().date;
  db.prepare(`
    INSERT INTO account_snapshots (
      id, snapshot_date, followers_count, views_24h, likes_24h, replies_24h, reposts_24h, quotes_24h, posts_count, source, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'api', 0, ?)
    ON CONFLICT(snapshot_date, source, is_demo) DO UPDATE SET
      followers_count = excluded.followers_count,
      views_24h = excluded.views_24h,
      likes_24h = excluded.likes_24h,
      replies_24h = excluded.replies_24h,
      reposts_24h = excluded.reposts_24h,
      quotes_24h = excluded.quotes_24h,
      posts_count = excluded.posts_count,
      created_at = excluded.created_at
  `).run(
    deterministicId('snap_api', todayWib),
    todayWib,
    userInsights.followers_count || 0,
    userInsights.views || 0,
    userInsights.likes || 0,
    userInsights.replies || 0,
    userInsights.reposts || 0,
    userInsights.quotes || 0,
    syncedCount,
    nowIso,
  );

  saveSettings({ threads_last_sync_at: nowIso }, db);
  const msg = `Sinkron Threads API (${source}) selesai: @${me.username || userId}, ${syncedCount} post, ${userInsights.followers_count || 0} follower.`;
  logEvent('sync_insights', msg, (insightsWarning || mediaInsightsErrors > 0) ? 'warn' : 'success', {
    syncedCount,
    followers: userInsights.followers_count || 0,
    insightsWarning,
    mediaInsightsErrors,
  }, db);

  return { me, syncedCount, userInsights, insightsWarning, mediaInsightsErrors };
}

export async function runKeywordRadar(db = getDb(), { keywords = null, usernames = null, searchType = 'TOP', limit = 15 } = {}) {
  const settings = getSettings(db);
  const client = new ThreadsApiClient(settings);
  if (!client.hasAuth()) {
    throw new Error('Radar keyword membutuhkan Threads Access Token (izin threads_keyword_search).');
  }

  const kwList = Array.isArray(keywords) && keywords.length ? keywords : (settings.radar_keywords || []);
  const userList = Array.isArray(usernames) && usernames.length ? usernames : (settings.radar_usernames || []);
  const nowIso = new Date().toISOString();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO swipe_posts (
      id, source_type, source_url, author_handle, topic_tag, pillar, content_track, text, replies_json,
      views, likes, replies_count, reposts, quotes, shares, posted_at,
      hook_type, structure_json, analysis_json, viral_score, fingerprint, is_builtin, is_starred, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', 0, 0, 0, 0, 0, 0, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?)
  `);

  let inserted = 0;
  let scanned = 0;
  const errors = [];

  for (const kw of kwList.slice(0, 6)) {
    try {
      const items = await client.keywordSearch({ q: kw, search_type: searchType, limit });
      for (const item of items) {
        scanned++;
        const text = String(item.text || '').trim();
        if (text.length < 20 || item.is_reply) continue;
        const analyzed = analyzeSwipePost({ text, topic_tag: kw });
        const changes = insert.run(
          deterministicId('swp_kw', item.id || text.slice(0, 32)),
          'keyword_api',
          item.permalink || '',
          item.username ? `@${item.username}` : '',
          kw,
          analyzed.pillar,
          analyzed.content_track,
          text,
          item.timestamp || nowIso,
          analyzed.hook_type,
          JSON.stringify(analyzed.structure),
          JSON.stringify(analyzed.analysis),
          analyzed.viral_score,
          textFingerprint(text),
          nowIso,
        ).changes;
        if (changes > 0) inserted++;
      }
    } catch (err) {
      errors.push(`Keyword "${kw}": ${err.message}`);
    }
  }

  for (const handle of userList.slice(0, 5)) {
    try {
      const items = await client.profilePosts(handle, limit);
      for (const item of items) {
        scanned++;
        const text = String(item.text || '').trim();
        if (text.length < 20) continue;
        const analyzed = analyzeSwipePost({ text, topic_tag: '' });
        const changes = insert.run(
          deterministicId('swp_pf', item.id || text.slice(0, 32)),
          'profile_api',
          item.permalink || '',
          `@${String(handle).replace(/^@+/, '')}`,
          '',
          analyzed.pillar,
          analyzed.content_track,
          text,
          item.timestamp || nowIso,
          analyzed.hook_type,
          JSON.stringify(analyzed.structure),
          JSON.stringify(analyzed.analysis),
          analyzed.viral_score,
          textFingerprint(text),
          nowIso,
        ).changes;
        if (changes > 0) inserted++;
      }
    } catch (err) {
      errors.push(`Profil "@${handle}": ${err.message}`);
    }
  }

  const level = errors.length && inserted === 0 ? 'warn' : 'success';
  logEvent('keyword_radar', `Radar selesai: ${inserted} post baru disimpan dari ${scanned} hasil.`, level, { inserted, scanned, errors }, db);
  return { inserted, scanned, errors };
}

export async function publishDraftNow(draftId, db = getDb(), { forceDryRun = null } = {}) {
  const row = db.prepare('SELECT * FROM draft_posts WHERE id = ?').get(draftId);
  if (!row) throw new Error('Draf tidak ditemukan.');
  const draft = serializeDraftRow(row);
  const settings = getSettings(db);
  const dryRun = forceDryRun !== null ? Boolean(forceDryRun) : Boolean(settings.automation_dry_run);
  const nowIso = new Date().toISOString();

  // Safety guardrail: duplicate published text check (draft_posts + archived published_history)
  const todayWib = nowWibParts().date;
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
  const textHash = textFingerprint(draft.main_text);
  const recentSame = db.prepare(`
    SELECT id FROM draft_posts
    WHERE status = 'published' AND is_dry_run = 0 AND id != ? AND main_text = ? AND published_at >= ?
  `).get(draft.id, draft.main_text, sevenDaysAgo);
  const recentArchived = db.prepare(`
    SELECT id FROM published_history
    WHERE is_dry_run = 0 AND text_hash = ? AND published_at >= ?
  `).get(textHash, sevenDaysAgo);
  if ((recentSame || recentArchived) && !dryRun) {
    throw new Error('Konten identik sudah pernah diposting dalam 7 hari terakhir (proteksi anti-spam).');
  }

  if (dryRun) {
    const fakeId = `dry_${Date.now()}`;
    const fakeReplies = (draft.thread_replies || []).map((_, i) => `${fakeId}_r${i + 1}`);
    db.prepare(`
      UPDATE draft_posts
      SET status = 'published', published_at = ?, published_threads_id = ?, published_permalink = '',
          published_reply_ids_json = ?, publish_error = '', is_dry_run = 1, updated_at = ?
      WHERE id = ?
    `).run(nowIso, fakeId, JSON.stringify(fakeReplies), nowIso, draft.id);

    if (draft.gear_id) {
      db.prepare('UPDATE gear_items SET times_promoted = times_promoted + 1 WHERE id = ?').run(draft.gear_id);
    }

    logEvent('publish_dry_run', `[SIMULASI / DRY-RUN] Sukses menerbitkan "${draft.main_text.slice(0, 55)}..." + ${fakeReplies.length} balasan.`, 'info', {
      draftId: draft.id,
      pillar: draft.pillar,
      date: todayWib,
    }, db);
    return { dryRun: true, id: fakeId, replies: fakeReplies, permalink: '' };
  }

  const client = new ThreadsApiClient(settings);
  if (!client.hasAuth()) {
    throw new Error('Live Publish gagal: Threads Access Token belum diisi. Aktifkan Mode Dry-Run atau isi token di Pengaturan.');
  }

  // Check Meta publishing quota before sending
  try {
    const quota = await client.getPublishingLimit();
    const total = quota?.config?.quota_total || 250;
    if ((quota?.quota_usage || 0) >= total) {
      throw new Error(`Kuota publishing Threads penuh (${quota.quota_usage}/${total}).`);
    }
  } catch (err) {
    if (String(err.message).includes('Kuota publishing Threads penuh')) throw err;
  }

  let rootSaved = false;
  try {
    const result = await client.publishThread({
      main_text: draft.main_text,
      thread_replies: draft.thread_replies || [],
      topic_tag: draft.topic_tag || '',
      reply_control: draft.reply_control || 'everyone',
      media_urls: draft.media_urls || [],
      replyDelayMs: Math.max(Number(settings.automation_auto_reply_delay_sec || 5), 4) * 1000,
      onRootPublished: async (root) => {
        // Persist root immediately so a later reply failure can NEVER trigger a duplicate root post!
        db.prepare(`
          UPDATE draft_posts
          SET status = 'published', published_at = ?, published_threads_id = ?, published_permalink = ?,
              publish_error = '', is_dry_run = 0, updated_at = ?
          WHERE id = ?
        `).run(nowIso, root.id, root.permalink || '', nowIso, draft.id);
        rootSaved = true;
      },
    });

    const replyIds = result.replies.map((r) => r.id);
    const partialErr = (result.replyErrors || []).join('; ');
    db.prepare(`
      UPDATE draft_posts
      SET status = 'published', published_at = ?, published_threads_id = ?, published_permalink = ?,
          published_reply_ids_json = ?, publish_error = ?, is_dry_run = 0, updated_at = ?
      WHERE id = ?
    `).run(nowIso, result.root.id, result.root.permalink || '', JSON.stringify(replyIds), partialErr, nowIso, draft.id);

    if (draft.gear_id) {
      db.prepare('UPDATE gear_items SET times_promoted = times_promoted + 1 WHERE id = ?').run(draft.gear_id);
    }

    // Archive hash & timestamp so daily cap, cooldown, and 7-day anti-duplicate keep working
    // even after auto-deleting the published row from draft_posts!
    db.prepare(`
      INSERT OR IGNORE INTO published_history (id, text_hash, threads_id, is_dry_run, published_at)
      VALUES (?, ?, ?, 0, ?)
    `).run(newId('ph'), textHash, result.root.id, nowIso);

    const autoDeleted = Boolean(settings.auto_delete_published) && !partialErr;
    if (autoDeleted) {
      db.prepare('DELETE FROM draft_posts WHERE id = ?').run(draft.id);
    }

    logEvent(
      'publish_live',
      partialErr
        ? `[LIVE PARSIAL] Post utama terbit, namun ${partialErr}`
        : `[LIVE] Terbit di Threads${autoDeleted ? ' & otomatis dihapus dari antrean' : ''}: "${draft.main_text.slice(0, 55)}..." + ${replyIds.length} balasan.`,
      partialErr ? 'warn' : 'success',
      {
        draftId: draft.id,
        threadsId: result.root.id,
        permalink: result.root.permalink || '',
        replyErrors: result.replyErrors || [],
        autoDeleted,
      },
      db,
    );

    return { dryRun: false, id: result.root.id, replies: replyIds, replyErrors: result.replyErrors || [], permalink: result.root.permalink || '', autoDeleted };
  } catch (err) {
    if (!rootSaved) {
      db.prepare(`
        UPDATE draft_posts SET status = 'failed', publish_error = ?, updated_at = ? WHERE id = ?
      `).run(err.message, nowIso, draft.id);
    } else {
      db.prepare(`
        UPDATE draft_posts SET publish_error = ?, updated_at = ? WHERE id = ?
      `).run(`Post utama sudah terbit, tetapi balasan gagal: ${err.message}`, nowIso, draft.id);
    }
    logEvent('publish_error', `Gagal publish draf ${draft.id}: ${err.message}`, 'error', { draftId: draft.id, rootSaved }, db);
    throw err;
  }
}

export class AutomationWorker {
  constructor(db = getDb()) {
    this.db = db;
    this.timer = null;
    this.runningTick = false;
    this.lastTickAt = '';
    this.lastSyncCheckAt = 0;
    this.lastRadarCheckAt = 0;
  }

  getStatus() {
    const settings = getSettings(this.db);
    return {
      enabled: Boolean(settings.automation_enabled),
      dry_run: Boolean(settings.automation_dry_run),
      poll_seconds: Number(settings.automation_poll_seconds || 60),
      timer_active: Boolean(this.timer),
      running_tick: this.runningTick,
      last_tick_at: this.lastTickAt,
      last_sync_at: settings.threads_last_sync_at || '',
      scheduled_count: this.db.prepare("SELECT COUNT(*) as c FROM draft_posts WHERE status = 'scheduled'").get().c,
      next_scheduled_at: this.db.prepare("SELECT scheduled_at FROM draft_posts WHERE status = 'scheduled' AND scheduled_at != '' ORDER BY scheduled_at ASC LIMIT 1").get()?.scheduled_at || '',
    };
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.tick().catch((err) => {
        logEvent('worker_error', `Worker error: ${err.message}`, 'error', {}, this.db);
      });
    }, 30_000);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async runDueQueueNow({ ignoreEnabledFlag = false } = {}) {
    const settings = getSettings(this.db);
    if (!ignoreEnabledFlag && !settings.automation_enabled) {
      return { processed: 0, skipped: 'automation_disabled' };
    }

    const nowMs = Date.now();
    const todayWib = nowWibParts().date;
    const maxPerDay = Math.max(Number(settings.automation_max_posts_per_day || 5), 1);
    const minCooldownMs = Math.max(Number(settings.automation_min_cooldown_minutes || 45), 1) * 60_000;

    // Count posts published today across both published_history (auto-deleted) and remaining draft_posts
    const todayStartIso = new Date(`${todayWib}T00:00:00+07:00`).toISOString();
    const isDryInt = settings.automation_dry_run ? 1 : 0;
    const histToday = this.db.prepare(`
      SELECT COUNT(*) as c FROM published_history WHERE is_dry_run = ? AND published_at >= ?
    `).get(isDryInt, todayStartIso).c;
    const draftToday = this.db.prepare(`
      SELECT COUNT(*) as c FROM draft_posts
      WHERE status = 'published' AND is_dry_run = ? AND published_at >= ?
        AND (published_threads_id = '' OR published_threads_id NOT IN (SELECT threads_id FROM published_history WHERE threads_id != ''))
    `).get(isDryInt, todayStartIso).c;
    const pubToday = histToday + draftToday;

    if (pubToday >= maxPerDay) {
      return { processed: 0, skipped: `daily_cap_reached (${pubToday}/${maxPerDay})` };
    }

    const lastHist = this.db.prepare(`
      SELECT published_at FROM published_history WHERE is_dry_run = ? ORDER BY published_at DESC LIMIT 1
    `).get(isDryInt);
    const lastDraft = this.db.prepare(`
      SELECT published_at FROM draft_posts WHERE status = 'published' AND is_dry_run = ? ORDER BY published_at DESC LIMIT 1
    `).get(isDryInt);
    const lastCandidates = [lastHist?.published_at, lastDraft?.published_at].filter(Boolean).sort();
    const lastPub = lastCandidates.length ? { published_at: lastCandidates[lastCandidates.length - 1] } : null;

    if (lastPub?.published_at && !ignoreEnabledFlag) {
      const elapsed = nowMs - new Date(lastPub.published_at).getTime();
      if (elapsed < minCooldownMs) {
        return { processed: 0, skipped: 'cooldown_active' };
      }
    }

    const scheduledRows = this.db.prepare(`
      SELECT * FROM draft_posts
      WHERE status = 'scheduled' AND scheduled_at != ''
      ORDER BY scheduled_at ASC
      LIMIT 10
    `).all();

    let processed = 0;
    let nextScheduledAt = '';
    for (const row of scheduledRows) {
      const dueMs = new Date(row.scheduled_at).getTime();
      if (Number.isNaN(dueMs)) continue;
      if (dueMs > nowMs) {
        if (!nextScheduledAt) nextScheduledAt = row.scheduled_at;
        continue;
      }
      await publishDraftNow(row.id, this.db);
      processed++;
      // Publish max 1 item per tick to honor anti-spam cooldown naturally
      break;
    }

    const totalScheduled = this.db.prepare("SELECT COUNT(*) as c FROM draft_posts WHERE status = 'scheduled'").get().c;
    const skipped = processed === 0
      ? (nextScheduledAt ? 'belum_jatuh_tempo' : (totalScheduled === 0 ? 'antrean_kosong' : ''))
      : '';

    return { processed, pubToday: pubToday + processed, maxPerDay, nextScheduledAt, totalScheduled, skipped };
  }

  triggerNow() {
    this.tick().catch((err) => {
      logEvent('worker_error', `Worker trigger error: ${err.message}`, 'error', {}, this.db);
    });
  }

  async tick() {
    if (this.runningTick) return;
    this.runningTick = true;
    this.lastTickAt = new Date().toISOString();
    try {
      const settings = getSettings(this.db);
      if (!settings.automation_enabled) return;

      await this.runDueQueueNow();

      const nowMs = Date.now();
      // Auto sync analytics if connected
      const syncEveryMs = Math.max(Number(settings.automation_auto_sync_minutes || 60), 15) * 60_000;
      if (settings.threads_access_token && (nowMs - this.lastSyncCheckAt >= syncEveryMs)) {
        this.lastSyncCheckAt = nowMs;
        try {
          await syncAccountAnalytics(this.db, { source: 'auto-worker' });
        } catch (err) {
          logEvent('sync_error', `Auto-sync gagal: ${err.message}`, 'warn', {}, this.db);
        }
      }

      // Auto keyword radar if enabled
      const radarEveryMs = Math.max(Number(settings.radar_interval_minutes || 180), 30) * 60_000;
      if (settings.radar_auto_enabled && settings.threads_access_token && (nowMs - this.lastRadarCheckAt >= radarEveryMs)) {
        this.lastRadarCheckAt = nowMs;
        try {
          await runKeywordRadar(this.db);
        } catch (err) {
          logEvent('radar_error', `Auto-radar gagal: ${err.message}`, 'warn', {}, this.db);
        }
      }
    } finally {
      this.runningTick = false;
    }
  }
}
