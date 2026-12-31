import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SETTINGS, SERVER_CONFIG } from './config.js';
import { ensureAuthSchema } from './auth.js';

let dbInstance = null;

export function newId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function safeJsonParse(raw, fallback) {
  if (raw == null || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function openDatabase(dbPath = SERVER_CONFIG.dbPath) {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  migrate(db);
  return db;
}

export function getDb() {
  if (!dbInstance) {
    dbInstance = openDatabase();
  }
  return dbInstance;
}

export function setDbForTest(db) {
  dbInstance = db;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS swipe_posts (
      id TEXT PRIMARY KEY,
      source_type TEXT NOT NULL DEFAULT 'manual',
      source_url TEXT DEFAULT '',
      author_handle TEXT DEFAULT '',
      topic_tag TEXT DEFAULT '',
      pillar TEXT DEFAULT 'pesantren_tech',
      text TEXT NOT NULL,
      replies_json TEXT DEFAULT '[]',
      views INTEGER DEFAULT 0,
      likes INTEGER DEFAULT 0,
      replies_count INTEGER DEFAULT 0,
      reposts INTEGER DEFAULT 0,
      quotes INTEGER DEFAULT 0,
      shares INTEGER DEFAULT 0,
      posted_at TEXT DEFAULT '',
      hook_type TEXT DEFAULT 'cerita_pendek',
      structure_json TEXT DEFAULT '[]',
      analysis_json TEXT DEFAULT '{}',
      viral_score INTEGER DEFAULT 0,
      fingerprint TEXT UNIQUE,
      is_builtin INTEGER DEFAULT 0,
      is_starred INTEGER DEFAULT 0,
      is_demo INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gear_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Alat Tempur',
      price_range TEXT DEFAULT '',
      usage_note TEXT DEFAULT '',
      pros TEXT DEFAULT '',
      cons TEXT DEFAULT '',
      verdict TEXT DEFAULT 'Recommended',
      affiliate_url TEXT DEFAULT '',
      product_url TEXT DEFAULT '',
      times_promoted INTEGER DEFAULT 0,
      is_builtin INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS draft_posts (
      id TEXT PRIMARY KEY,
      swipe_id TEXT,
      gear_id TEXT,
      mode TEXT DEFAULT 'atm',
      pillar TEXT DEFAULT 'pesantren_tech',
      hook_type TEXT DEFAULT 'kontras_identitas',
      topic_tag TEXT DEFAULT '',
      reply_control TEXT DEFAULT 'everyone',
      main_text TEXT NOT NULL,
      thread_replies_json TEXT DEFAULT '[]',
      media_urls_json TEXT DEFAULT '[]',
      similarity_score REAL DEFAULT 0,
      viral_score INTEGER DEFAULT 0,
      score_breakdown_json TEXT DEFAULT '{}',
      char_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'draft',
      scheduled_at TEXT DEFAULT '',
      published_at TEXT DEFAULT '',
      published_threads_id TEXT DEFAULT '',
      published_permalink TEXT DEFAULT '',
      published_reply_ids_json TEXT DEFAULT '[]',
      publish_error TEXT DEFAULT '',
      is_dry_run INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS my_threads_posts (
      id TEXT PRIMARY KEY,
      threads_media_id TEXT UNIQUE NOT NULL,
      text TEXT DEFAULT '',
      media_type TEXT DEFAULT 'TEXT_POST',
      permalink TEXT DEFAULT '',
      topic_tag TEXT DEFAULT '',
      pillar TEXT DEFAULT 'pesantren_tech',
      hook_type TEXT DEFAULT 'cerita_pendek',
      posted_at TEXT DEFAULT '',
      views INTEGER DEFAULT 0,
      likes INTEGER DEFAULT 0,
      replies_count INTEGER DEFAULT 0,
      reposts INTEGER DEFAULT 0,
      quotes INTEGER DEFAULT 0,
      shares INTEGER DEFAULT 0,
      engagement_rate REAL DEFAULT 0,
      conversation_score REAL DEFAULT 0,
      char_count INTEGER DEFAULT 0,
      has_link_in_body INTEGER DEFAULT 0,
      source TEXT DEFAULT 'api',
      is_demo INTEGER DEFAULT 0,
      last_synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS account_snapshots (
      id TEXT PRIMARY KEY,
      snapshot_date TEXT NOT NULL,
      followers_count INTEGER DEFAULT 0,
      views_24h INTEGER DEFAULT 0,
      likes_24h INTEGER DEFAULT 0,
      replies_24h INTEGER DEFAULT 0,
      reposts_24h INTEGER DEFAULT 0,
      quotes_24h INTEGER DEFAULT 0,
      posts_count INTEGER DEFAULT 0,
      source TEXT DEFAULT 'api',
      is_demo INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(snapshot_date, source, is_demo)
    );

    CREATE TABLE IF NOT EXISTS automation_logs (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      level TEXT NOT NULL DEFAULT 'info',
      message TEXT NOT NULL,
      meta_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS published_history (
      id TEXT PRIMARY KEY,
      text_hash TEXT NOT NULL,
      threads_id TEXT DEFAULT '',
      is_dry_run INTEGER DEFAULT 0,
      published_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pub_hist_date ON published_history(is_dry_run, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_pub_hist_hash ON published_history(text_hash, published_at DESC);

    CREATE INDEX IF NOT EXISTS idx_swipe_pillar ON swipe_posts(pillar);
    CREATE INDEX IF NOT EXISTS idx_swipe_hook ON swipe_posts(hook_type);
    CREATE INDEX IF NOT EXISTS idx_draft_status_sched ON draft_posts(status, scheduled_at);
    CREATE INDEX IF NOT EXISTS idx_my_posts_posted ON my_threads_posts(posted_at);
    CREATE INDEX IF NOT EXISTS idx_logs_created ON automation_logs(created_at DESC);
  `);

  // Safe incremental migration for content_track ('organic' | 'affiliate')
  ensureColumn(db, 'swipe_posts', 'content_track', "TEXT NOT NULL DEFAULT 'organic'");
  ensureColumn(db, 'draft_posts', 'content_track', "TEXT NOT NULL DEFAULT 'organic'");
  ensureColumn(db, 'my_threads_posts', 'content_track', "TEXT NOT NULL DEFAULT 'organic'");

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_swipe_track ON swipe_posts(content_track);
    CREATE INDEX IF NOT EXISTS idx_draft_track ON draft_posts(content_track);
    CREATE INDEX IF NOT EXISTS idx_my_posts_track ON my_threads_posts(content_track);
  `);

  // Backfill existing alat_tempur items or rows with gear_id as affiliate
  db.exec(`
    UPDATE swipe_posts SET content_track = 'affiliate'
    WHERE content_track = 'organic' AND pillar = 'alat_tempur' AND (LOWER(text) LIKE '%link%' OR LOWER(text) LIKE '%checkout%' OR LOWER(text) LIKE '%rekomendasi%' OR LOWER(text) LIKE '%review jujur%' OR LOWER(text) LIKE '%under%' OR LOWER(text) LIKE '%ribu%');
    UPDATE draft_posts SET content_track = 'affiliate'
    WHERE content_track = 'organic' AND (gear_id != '' OR mode = 'gear_review');
    UPDATE my_threads_posts SET content_track = 'affiliate'
    WHERE content_track = 'organic' AND (has_link_in_body = 1 OR (pillar = 'alat_tempur' AND (LOWER(text) LIKE '%link%' OR LOWER(text) LIKE '%cek %')));
  `);

  ensureAuthSchema(db);
}

function ensureColumn(db, table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function getSettings(db = getDb()) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const stored = {};
  for (const r of rows) {
    stored[r.key] = safeJsonParse(r.value, r.value);
  }
  return { ...DEFAULT_SETTINGS, ...stored };
}

export function saveSettings(patch, db = getDb()) {
  const now = new Date().toISOString();
  const allowedKeys = new Set(Object.keys(DEFAULT_SETTINGS));
  const stmt = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  for (const [k, v] of Object.entries(patch || {})) {
    if (!allowedKeys.has(k)) continue;
    stmt.run(k, JSON.stringify(v), now);
  }
  return getSettings(db);
}

export function logEvent(eventType, message, level = 'info', meta = {}, db = getDb()) {
  const id = newId('log');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO automation_logs (id, event_type, level, message, meta_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, eventType, level, message, JSON.stringify(meta || {}), now);
  return { id, event_type: eventType, level, message, meta, created_at: now };
}

export function textFingerprint(text) {
  const normalized = String(text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^a-z0-9\u00C0-\u024F]+/g, ' ')
    .trim();
  return crypto.createHash('sha1').update(normalized).digest('hex');
}

export function serializeSwipeRow(r) {
  if (!r) return null;
  return {
    ...r,
    replies: safeJsonParse(r.replies_json, []),
    structure: safeJsonParse(r.structure_json, []),
    analysis: safeJsonParse(r.analysis_json, {}),
    is_builtin: Boolean(r.is_builtin),
    is_starred: Boolean(r.is_starred),
    is_demo: Boolean(r.is_demo),
  };
}

export function serializeDraftRow(r) {
  if (!r) return null;
  return {
    ...r,
    thread_replies: safeJsonParse(r.thread_replies_json, []),
    media_urls: safeJsonParse(r.media_urls_json, []),
    score_breakdown: safeJsonParse(r.score_breakdown_json, {}),
    published_reply_ids: safeJsonParse(r.published_reply_ids_json, []),
    is_dry_run: Boolean(r.is_dry_run),
  };
}

export function serializeMyPostRow(r) {
  if (!r) return null;
  return {
    ...r,
    has_link_in_body: Boolean(r.has_link_in_body),
    is_demo: Boolean(r.is_demo),
  };
}

export function serializeLogRow(r) {
  if (!r) return null;
  return {
    ...r,
    meta: safeJsonParse(r.meta_json, {}),
  };
}

export function listSwipePosts(filters = {}, db = getDb()) {
  const where = [];
  const params = [];
  if (filters.pillar && filters.pillar !== 'all') {
    where.push('pillar = ?');
    params.push(filters.pillar);
  }
  if (filters.track && filters.track !== 'all') {
    where.push('content_track = ?');
    params.push(filters.track);
  }
  if (filters.hook_type && filters.hook_type !== 'all') {
    where.push('hook_type = ?');
    params.push(filters.hook_type);
  }
  if (filters.source_type && filters.source_type !== 'all') {
    if (filters.source_type === 'api') {
      where.push("source_type IN ('keyword_api', 'profile_api')");
    } else {
      where.push('source_type = ?');
      params.push(filters.source_type);
    }
  }
  if (filters.starred === '1' || filters.starred === true) {
    where.push('is_starred = 1');
  }
  if (filters.q) {
    where.push('(LOWER(text) LIKE ? OR LOWER(author_handle) LIKE ? OR LOWER(topic_tag) LIKE ?)');
    const like = `%${String(filters.q).toLowerCase()}%`;
    params.push(like, like, like);
  }
  const sql = `
    SELECT * FROM swipe_posts
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY is_starred DESC, viral_score DESC, views DESC, created_at DESC
    LIMIT ?
  `;
  const limit = Math.min(Math.max(Number(filters.limit || 150), 1), 500);
  params.push(limit);
  return db.prepare(sql).all(...params).map(serializeSwipeRow);
}

export function listGearItems(db = getDb()) {
  return db.prepare('SELECT * FROM gear_items ORDER BY created_at DESC').all().map((g) => ({
    ...g,
    is_builtin: Boolean(g.is_builtin),
  }));
}

export function listDrafts(filters = {}, db = getDb()) {
  const where = [];
  const params = [];
  if (filters.status && filters.status !== 'all') {
    where.push('status = ?');
    params.push(filters.status);
  }
  if (filters.track && filters.track !== 'all') {
    where.push('content_track = ?');
    params.push(filters.track);
  }
  if (filters.pillar && filters.pillar !== 'all') {
    where.push('pillar = ?');
    params.push(filters.pillar);
  }
  const sql = `
    SELECT * FROM draft_posts
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY
      CASE status
        WHEN 'scheduled' THEN 0
        WHEN 'ready' THEN 1
        WHEN 'draft' THEN 2
        WHEN 'failed' THEN 3
        WHEN 'published' THEN 4
        ELSE 5
      END,
      CASE WHEN scheduled_at != '' THEN scheduled_at ELSE '9999' END ASC,
      updated_at DESC
    LIMIT ?
  `;
  params.push(Math.min(Math.max(Number(filters.limit || 200), 1), 500));
  return db.prepare(sql).all(...params).map(serializeDraftRow);
}

export function listMyPosts(filters = {}, db = getDb()) {
  const where = [];
  const params = [];
  if (filters.includeDemo === false) {
    where.push('is_demo = 0');
  }
  if (filters.track && filters.track !== 'all') {
    where.push('content_track = ?');
    params.push(filters.track);
  }
  if (filters.pillar && filters.pillar !== 'all') {
    where.push('pillar = ?');
    params.push(filters.pillar);
  }
  const sql = `
    SELECT * FROM my_threads_posts
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY posted_at DESC, views DESC
    LIMIT ?
  `;
  params.push(Math.min(Math.max(Number(filters.limit || 200), 1), 500));
  return db.prepare(sql).all(...params).map(serializeMyPostRow);
}

export function listSnapshots(db = getDb()) {
  return db.prepare(`
    SELECT * FROM account_snapshots
    ORDER BY snapshot_date ASC, created_at ASC
    LIMIT 180
  `).all().map((s) => ({ ...s, is_demo: Boolean(s.is_demo) }));
}

export function listLogs(limit = 100, db = getDb()) {
  return db.prepare(`
    SELECT * FROM automation_logs
    ORDER BY created_at DESC
    LIMIT ?
  `).all(Math.min(Math.max(Number(limit || 100), 1), 500)).map(serializeLogRow);
}
