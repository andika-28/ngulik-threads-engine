import crypto from 'node:crypto';

const SESSION_COOKIE = 'ngulik_session';
const SESSION_TTL_MS = 90 * 86400_000; // 90 hari (praktis untuk pemakaian pribadi)
const OAUTH_STATE_TTL_MS = 10 * 60_000; // 10 menit
const RATE_WINDOW_MS = 15 * 60_000; // 15 menit
const RATE_MAX_FAILURES = 10;

const failedAttempts = new Map();

export function ensureAuthSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      ip TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES admin_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS oauth_states (
      state TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

export function hashPassword(password) {
  const pw = String(password || '');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(String(password || ''), salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function sha256Hex(val) {
  return crypto.createHash('sha256').update(String(val || '')).digest('hex');
}

export function countAdmins(db) {
  return db.prepare('SELECT COUNT(*) as c FROM admin_users').get().c;
}

export function isAuthRequired(db) {
  if (process.env.AUTH_REQUIRED === 'true') return true;
  return countAdmins(db) > 0;
}

export function createAdminUser(db, { username, password }) {
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
    throw new Error('Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau strip).');
  }
  if (String(password || '').length < 8) {
    throw new Error('Password minimal 8 karakter.');
  }
  const now = new Date().toISOString();
  const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
  const hash = hashPassword(password);
  db.prepare(`
    INSERT INTO admin_users (id, username, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, cleanUser, hash, now, now);
  return { id, username: cleanUser };
}

export function bootstrapAdminFromEnv(db) {
  const envUser = String(process.env.ADMIN_USERNAME || '').trim();
  const envPass = String(process.env.ADMIN_PASSWORD || '');
  if (!envUser || !envPass) return false;
  if (countAdmins(db) > 0) return false;
  createAdminUser(db, { username: envUser, password: envPass });
  return true;
}

export function authenticateUser(db, { username, password }) {
  const cleanUser = String(username || '').trim().toLowerCase();
  const row = db.prepare('SELECT * FROM admin_users WHERE username = ?').get(cleanUser);
  if (!row) return null;
  if (!verifyPassword(password, row.password_hash)) return null;
  return { id: row.id, username: row.username };
}

export function changeAdminPassword(db, userId, { currentPassword, newPassword }) {
  const row = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(userId);
  if (!row) throw new Error('Akun admin tidak ditemukan.');
  if (!verifyPassword(currentPassword, row.password_hash)) {
    throw new Error('Password saat ini salah.');
  }
  if (String(newPassword || '').length < 8) {
    throw new Error('Password baru minimal 8 karakter.');
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .run(hashPassword(newPassword), now, userId);
  db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(userId);
  return { id: row.id, username: row.username };
}

export function parseCookies(req) {
  const raw = req.headers?.cookie || '';
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function isSecureRequest(req) {
  if (process.env.COOKIE_SECURE === 'true') return true;
  const proto = req.headers?.['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  return Boolean(req.socket?.encrypted);
}

export function createSession(db, userId, req) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_MS);

  // Clean expired sessions opportunistically
  db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').run(now.toISOString());

  db.prepare(`
    INSERT INTO auth_sessions (token_hash, user_id, ip, user_agent, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    tokenHash,
    userId,
    getClientIp(req),
    String(req.headers?.['user-agent'] || '').slice(0, 200),
    expires.toISOString(),
    now.toISOString(),
  );
  return { token, expiresAt: expires.toISOString() };
}

export function getSessionFromReq(db, req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token || token.length < 32) return null;
  const tokenHash = sha256Hex(token);
  const nowIso = new Date().toISOString();
  const row = db.prepare(`
    SELECT s.token_hash, s.user_id, s.expires_at, u.username
    FROM auth_sessions s
    JOIN admin_users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).get(tokenHash, nowIso);
  if (!row) return null;
  return { token, tokenHash: row.token_hash, userId: row.user_id, username: row.username, expiresAt: row.expires_at };
}

export function deleteSessionByReq(db, req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) return;
  db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(sha256Hex(token));
}

export function buildSessionCookie(token, req, maxAgeSec = Math.floor(SESSION_TTL_MS / 1000)) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookie(req) {
  return buildSessionCookie('', req, 0);
}

export function checkRateLimit(ip) {
  const entry = failedAttempts.get(ip);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (Date.now() > entry.resetAt) {
    failedAttempts.delete(ip);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= RATE_MAX_FAILURES) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - Date.now()) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(ip) {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count++;
  }
}

export function clearLoginFailures(ip) {
  failedAttempts.delete(ip);
}

export function resetRateLimitsForTest() {
  failedAttempts.clear();
}

export function createOAuthState(db) {
  const state = crypto.randomBytes(24).toString('hex');
  const now = new Date();
  const exp = new Date(now.getTime() + OAUTH_STATE_TTL_MS);
  db.prepare('DELETE FROM oauth_states WHERE expires_at < ?').run(now.toISOString());
  db.prepare('INSERT INTO oauth_states (state, expires_at, created_at) VALUES (?, ?, ?)')
    .run(state, exp.toISOString(), now.toISOString());
  return state;
}

export function consumeOAuthState(db, state) {
  if (!state) return false;
  const nowIso = new Date().toISOString();
  const row = db.prepare('SELECT state FROM oauth_states WHERE state = ? AND expires_at > ?').get(state, nowIso);
  if (!row) return false;
  db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
  return true;
}
