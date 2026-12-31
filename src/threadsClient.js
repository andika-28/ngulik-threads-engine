import dns from 'node:dns/promises';
import net from 'node:net';
import { SERVER_CONFIG } from './config.js';
import { validateTopicTag, extractUrls, utf8ByteLength } from './analyzer.js';

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('::ffff:')) return isPrivateIp(lower.slice(7));
    return false;
  }
  return true;
}

export async function assertSafeExternalUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL tidak valid.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Hanya URL http/https yang diizinkan.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Akses ke alamat lokal/internal ditolak.');
  }
  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new Error('Akses ke IP privat ditolak.');
  }
  if (!net.isIP(hostname)) {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length || records.some((r) => isPrivateIp(r.address))) {
      throw new Error('Host mengarah ke jaringan privat/tidak aman.');
    }
  }
  return parsed;
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

/**
 * Safely attempts to read OpenGraph metadata from a public Threads URL.
 * Does NOT bypass logins, CAPTCHAs, or anti-bot protections.
 */
export async function fetchPublicThreadsMeta(rawUrl) {
  const parsed = await assertSafeExternalUrl(rawUrl);
  if (!/(^|\.)threads\.(net|com)$/i.test(parsed.hostname)) {
    throw new Error('Gunakan URL postingan Threads (threads.net / threads.com).');
  }

  const handleMatch = parsed.pathname.match(/\/@([a-zA-Z0-9._]+)/);
  const authorHandle = handleMatch ? `@${handleMatch[1]}` : '';

  try {
    const res = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'NgulikThreadsLocalStudio/1.0 (+public-og-preview)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return {
        ok: false,
        author_handle: authorHandle,
        text: '',
        note: `Threads mengembalikan HTTP ${res.status}. Tempel teks postingannya langsung di kotak manual (kami tidak melewati pembatasan login/bot).`,
      };
    }

    const html = (await res.text()).slice(0, 200_000);
    const ogDesc = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1]
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i)?.[1]
      || html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1]
      || '';
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';

    const cleanText = decodeHtmlEntities(ogDesc).trim();
    if (!cleanText || /log in|sign up|create an account/i.test(cleanText)) {
      return {
        ok: false,
        author_handle: authorHandle,
        text: '',
        note: 'Halaman meminta login / tidak menampilkan preview publik. Silakan salin-tempel teks postingan secara manual.',
      };
    }

    return {
      ok: true,
      author_handle: authorHandle || (ogTitle.match(/@([a-zA-Z0-9._]+)/)?.[0] || ''),
      text: cleanText,
      source_url: parsed.toString(),
      note: 'Metadata publik berhasil dibaca dari OpenGraph. Periksa ulang sebelum disimpan.',
    };
  } catch (err) {
    return {
      ok: false,
      author_handle: authorHandle,
      text: '',
      note: `Gagal membaca preview publik (${err.message}). Tempel teks postingannya secara manual.`,
    };
  }
}

export class ThreadsApiClient {
  constructor(settings = {}) {
    this.accessToken = settings.threads_access_token || '';
    this.userId = settings.threads_user_id || '';
    this.base = SERVER_CONFIG.threadsGraphBase;
  }

  hasAuth() {
    return Boolean(this.accessToken);
  }

  async request(endpoint, { method = 'GET', params = {}, body = null } = {}) {
    if (!this.accessToken) {
      throw new Error('Threads Access Token belum diisi di Pengaturan.');
    }
    const url = new URL(`${this.base}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`);
    url.searchParams.set('access_token', this.accessToken);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }

    const opts = {
      method,
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    };
    if (body && method !== 'GET') {
      opts.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      const form = new URLSearchParams();
      for (const [k, v] of Object.entries(body)) {
        if (v !== undefined && v !== null && v !== '') {
          form.set(k, String(v));
        }
      }
      opts.body = form.toString();
    }

    const res = await fetch(url.toString(), opts);
    const rawText = await res.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { raw: rawText };
    }
    if (!res.ok || data.error) {
      const msg = data?.error?.message || data?.error?.error_user_msg || `HTTP ${res.status}: ${rawText.slice(0, 200)}`;
      const err = new Error(msg);
      err.code = data?.error?.code;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async getMe() {
    const profile = await this.request('/me', {
      params: { fields: 'id,username,name,threads_profile_picture_url,threads_biography' },
    });
    if (profile.id && !this.userId) {
      this.userId = profile.id;
    }
    return profile;
  }

  async resolveUserId() {
    if (this.userId) return this.userId;
    const me = await this.getMe();
    return me.id;
  }

  async getPublishingLimit() {
    const uid = await this.resolveUserId();
    const res = await this.request(`/${uid}/threads_publishing_limit`, {
      params: { fields: 'quota_usage,config' },
    });
    return res.data?.[0] || { quota_usage: 0, config: { quota_total: 250, quota_duration: 86400 } };
  }

  async getUserInsights({ since, until } = {}) {
    const uid = await this.resolveUserId();
    const params = { metric: 'views,likes,replies,reposts,quotes,followers_count' };
    if (since) params.since = since;
    if (until) params.until = until;
    const res = await this.request(`/${uid}/threads_insights`, { params });
    const summary = {
      views: 0,
      likes: 0,
      replies: 0,
      reposts: 0,
      quotes: 0,
      followers_count: 0,
      raw: res.data || [],
    };
    for (const item of res.data || []) {
      const name = item.name;
      if (item.total_value?.value !== undefined) {
        summary[name] = Number(item.total_value.value) || 0;
      } else if (Array.isArray(item.values) && item.values.length) {
        const lastVal = item.values[item.values.length - 1]?.value;
        summary[name] = typeof lastVal === 'number'
          ? item.values.reduce((s, v) => s + (Number(v.value) || 0), 0)
          : 0;
        if (name === 'followers_count' && typeof lastVal === 'number') {
          summary.followers_count = lastVal;
        }
      }
    }
    return summary;
  }

  async getUserPosts(limit = 50) {
    const uid = await this.resolveUserId();
    const res = await this.request(`/${uid}/threads`, {
      params: {
        fields: 'id,media_product_type,media_type,media_url,permalink,username,text,timestamp,shortcode,is_quote_post,has_replies,topic_tag',
        limit: Math.min(Math.max(Number(limit || 50), 1), 100),
      },
    });
    return res.data || [];
  }

  async getMediaInsights(mediaId) {
    const res = await this.request(`/${mediaId}/insights`, {
      params: { metric: 'views,likes,replies,reposts,quotes,shares' },
    });
    const out = { views: 0, likes: 0, replies: 0, reposts: 0, quotes: 0, shares: 0 };
    for (const item of res.data || []) {
      const val = item.values?.[0]?.value ?? item.total_value?.value ?? 0;
      if (item.name in out) out[item.name] = Number(val) || 0;
    }
    return out;
  }

  async keywordSearch({ q, search_type = 'TOP', search_mode = 'KEYWORD', media_type = '', limit = 25, since = '', until = '' }) {
    if (!q || !String(q).trim()) throw new Error('Kata kunci pencarian wajib diisi.');
    const res = await this.request('/keyword_search', {
      params: {
        q: String(q).trim(),
        search_type,
        search_mode,
        media_type,
        since,
        until,
        limit: Math.min(Math.max(Number(limit || 25), 1), 100),
        fields: 'id,text,media_type,permalink,timestamp,username,has_replies,is_quote_post,is_reply',
      },
    });
    return res.data || [];
  }

  async profileLookup(username) {
    const clean = String(username || '').trim().replace(/^@+/, '');
    if (!clean) throw new Error('Username wajib diisi.');
    return this.request('/profile_lookup', {
      params: { username: clean },
    });
  }

  async profilePosts(username, limit = 15) {
    const clean = String(username || '').trim().replace(/^@+/, '');
    if (!clean) throw new Error('Username wajib diisi.');
    const res = await this.request('/profile_posts', {
      params: {
        username: clean,
        fields: 'id,media_type,media_url,permalink,text,timestamp',
        limit: Math.min(Math.max(Number(limit || 15), 1), 50),
      },
    });
    return res.data || [];
  }

  async checkDiscoveryPermissions() {
    const result = {
      keyword_search: { ok: false, code: null, error: '' },
      profile_discovery: { ok: false, code: null, error: '' },
    };
    if (!this.hasAuth()) {
      result.keyword_search.error = 'Threads Access Token belum diisi.';
      result.profile_discovery.error = 'Threads Access Token belum diisi.';
      return result;
    }
    try {
      await this.keywordSearch({ q: 'threads', limit: 1 });
      result.keyword_search.ok = true;
    } catch (err) {
      result.keyword_search.code = err.code || err.status || null;
      result.keyword_search.error = err.message;
    }
    try {
      await this.profileLookup('meta');
      result.profile_discovery.ok = true;
    } catch (err) {
      result.profile_discovery.code = err.code || err.status || null;
      result.profile_discovery.error = err.message;
    }
    return result;
  }

  async waitForContainerReady(containerId, maxAttempts = 12) {
    for (let i = 0; i < maxAttempts; i++) {
      let st;
      try {
        st = await this.request(`/${containerId}`, { params: { fields: 'status,error_message' } });
      } catch (err) {
        if (/does not exist|not found|transient/i.test(String(err.message || '')) && i < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        throw err;
      }
      if (!st.status || st.status === 'FINISHED' || st.status === 'PUBLISHED') return st;
      if (st.status === 'ERROR' || st.status === 'EXPIRED') {
        throw new Error(`Container gagal diproses: ${st.error_message || st.status}`);
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    return { status: 'FINISHED' };
  }

  async publishContainerWithRetry(uid, containerId, maxRetries = 3) {
    let lastErr;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await this.request(`/${uid}/threads_publish`, {
          method: 'POST',
          body: { creation_id: containerId },
        });
      } catch (err) {
        lastErr = err;
        const transient = /does not exist|not ready|try again|temporarily|in progress/i.test(String(err.message || ''));
        if (!transient || attempt === maxRetries - 1) throw err;
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      }
    }
    throw lastErr;
  }

  async createAndPublishSingle({ text, reply_to_id = '', topic_tag = '', reply_control = '', media_urls = [] }) {
    const uid = await this.resolveUserId();
    const content = String(text || '').trim();
    if (!content) throw new Error('Teks postingan tidak boleh kosong.');
    if (utf8ByteLength(content) > 500) {
      throw new Error(`Teks melebihi batas Threads (${utf8ByteLength(content)}/500 byte UTF-8).`);
    }
    if (extractUrls(content).length > 5) {
      throw new Error('Maksimal 5 link unik per post container Threads.');
    }

    const body = { text: content };
    if (reply_to_id) body.reply_to_id = reply_to_id;
    if (reply_control && !reply_to_id) body.reply_control = reply_control;

    if (topic_tag && !reply_to_id) {
      const check = validateTopicTag(topic_tag);
      if (check.value && check.valid) {
        body.topic_tag = check.value;
      }
    }

    const validUrls = (Array.isArray(media_urls) ? media_urls : []).filter((u) => /^https?:\/\//i.test(String(u || '')));
    if (validUrls.length === 1) {
      body.media_type = /\.(mp4|mov|webm)(\?|$)/i.test(validUrls[0]) ? 'VIDEO' : 'IMAGE';
      if (body.media_type === 'VIDEO') body.video_url = validUrls[0];
      else body.image_url = validUrls[0];
    } else if (validUrls.length >= 2) {
      const childIds = [];
      for (const u of validUrls.slice(0, 10)) {
        const isVid = /\.(mp4|mov|webm)(\?|$)/i.test(u);
        const child = await this.request(`/${uid}/threads`, {
          method: 'POST',
          body: {
            media_type: isVid ? 'VIDEO' : 'IMAGE',
            [isVid ? 'video_url' : 'image_url']: u,
            is_carousel_item: 'true',
          },
        });
        childIds.push(child.id);
      }
      body.media_type = 'CAROUSEL';
      body.children = childIds.join(',');
    } else {
      body.media_type = 'TEXT';
    }

    let container;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        container = await this.request(`/${uid}/threads`, { method: 'POST', body });
        break;
      } catch (err) {
        const transient = Boolean(reply_to_id) && /does not exist|not found|try again/i.test(String(err.message || ''));
        if (!transient || attempt === 2) throw err;
        await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
      }
    }

    // Meta Threads containers (even media_type=TEXT replies) often start IN_PROGRESS.
    // Always wait until FINISHED before calling threads_publish.
    await this.waitForContainerReady(container.id);
    const published = await this.publishContainerWithRetry(uid, container.id);

    let permalink = '';
    try {
      const info = await this.request(`/${published.id}`, { params: { fields: 'id,permalink' } });
      permalink = info.permalink || '';
    } catch {
      // non-fatal
    }
    return { id: published.id, permalink };
  }

  /**
   * Publishes root post + sequential reply chain (for utas or Reply #1 affiliate link).
   */
  async publishThread({ main_text, thread_replies = [], topic_tag = '', reply_control = '', media_urls = [], replyDelayMs = 5000, onRootPublished = null }) {
    const root = await this.createAndPublishSingle({
      text: main_text,
      topic_tag,
      reply_control,
      media_urls,
    });

    if (typeof onRootPublished === 'function') {
      await onRootPublished(root);
    }

    const replyResults = [];
    const replyErrors = [];
    let parentId = root.id;
    const replies = (Array.isArray(thread_replies) ? thread_replies : []).map((r) => String(r || '').trim()).filter(Boolean);

    for (let i = 0; i < replies.length; i++) {
      const rText = replies[i];
      if (replyDelayMs > 0) await new Promise((r) => setTimeout(r, replyDelayMs));
      try {
        const rep = await this.createAndPublishSingle({
          text: rText,
          reply_to_id: parentId,
        });
        replyResults.push(rep);
        parentId = rep.id;
      } catch (err) {
        replyErrors.push(`Balasan #${i + 1} gagal: ${err.message}`);
        break;
      }
    }

    return {
      root,
      replies: replyResults,
      replyErrors,
    };
  }
}

export function buildOAuthAuthorizeUrl(settings = {}, state = '') {
  const clientId = settings.threads_app_id || '';
  const redirectUri = settings.threads_redirect_uri || '';
  if (!clientId || !redirectUri) {
    throw new Error('THREADS_APP_ID dan Redirect URI wajib diisi terlebih dahulu.');
  }
  const url = new URL(SERVER_CONFIG.threadsOAuthBase);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', SERVER_CONFIG.threadsScopes.join(','));
  url.searchParams.set('response_type', 'code');
  if (state) url.searchParams.set('state', state);
  return url.toString();
}

export function extractExactUserIdFromJson(rawText) {
  const match = String(rawText || '').match(/"user_id"\s*:\s*"?(\d+)"?/);
  return match ? match[1] : '';
}

export async function exchangeCodeForLongLivedToken({ code, settings }) {
  const form = new URLSearchParams({
    client_id: settings.threads_app_id,
    client_secret: settings.threads_app_secret,
    grant_type: 'authorization_code',
    redirect_uri: settings.threads_redirect_uri,
    code,
  });

  const shortRes = await fetch(SERVER_CONFIG.threadsTokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(15000),
  });
  const shortRaw = await shortRes.text();
  let shortData = {};
  try {
    shortData = JSON.parse(shortRaw);
  } catch {
    shortData = {};
  }
  if (!shortRes.ok || !shortData.access_token) {
    throw new Error(shortData?.error_message || shortData?.error?.message || 'Gagal menukar authorization code.');
  }
  // Meta returns user_id as a 64-bit integer (> Number.MAX_SAFE_INTEGER), so JSON.parse rounds it!
  let exactUserId = extractExactUserIdFromJson(shortRaw) || String(shortData.user_id || '');

  // Upgrade to 60-day long-lived token
  const longUrl = new URL(SERVER_CONFIG.threadsLongLivedUrl);
  longUrl.searchParams.set('grant_type', 'th_exchange_token');
  longUrl.searchParams.set('client_secret', settings.threads_app_secret);
  longUrl.searchParams.set('access_token', shortData.access_token);

  const longRes = await fetch(longUrl.toString(), { signal: AbortSignal.timeout(15000) });
  const longData = await longRes.json().catch(() => ({}));
  const finalToken = (longRes.ok && longData.access_token) ? longData.access_token : shortData.access_token;
  let username = '';
  try {
    const me = await new ThreadsApiClient({ threads_access_token: finalToken }).getMe();
    if (me?.id) exactUserId = String(me.id);
    if (me?.username) username = String(me.username);
  } catch {
    // fallback to regex-extracted user_id from raw JSON
  }

  return {
    access_token: finalToken,
    user_id: exactUserId,
    username,
    expires_in: (longRes.ok && longData.access_token) ? (longData.expires_in || 5184000) : 3600,
    long_lived: Boolean(longRes.ok && longData.access_token),
  };
}
