import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
export const DATA_DIR = path.join(ROOT_DIR, 'data');

/**
 * Lightweight .env loader (does not override already set process.env values).
 */
export function loadEnvFile(envPath = path.join(ROOT_DIR, '.env')) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvFile();

export const SERVER_CONFIG = {
  port: Number(process.env.PORT || 3456),
  host: process.env.HOST || '127.0.0.1',
  dbPath: process.env.THREADS_ENGINE_DB_PATH || path.join(DATA_DIR, 'ngulik-threads.sqlite'),
  timezone: process.env.TZ || 'Asia/Jakarta',
  threadsGraphBase: 'https://graph.threads.net/v1.0',
  threadsOAuthBase: 'https://threads.net/oauth/authorize',
  threadsTokenUrl: 'https://graph.threads.net/oauth/access_token',
  threadsLongLivedUrl: 'https://graph.threads.net/access_token',
  threadsScopes: [
    'threads_basic',
    'threads_content_publish',
    'threads_manage_insights',
    'threads_keyword_search',
    'threads_profile_discovery',
  ],
};

export const DEFAULT_SETTINGS = {
  account_phase: 'follower_first',
  persona_name: 'Guru Pesantren × Tech & Audio',
  persona_handle: '@guru.ngulik',
  persona_bio: 'Siang ngajar di pesantren, malam ngoding, nyolder & ngedit. Berbagi catatan jujur & alat tempur harian ramah kantong.',
  persona_voice: 'Hangat, membumi, jujur apa adanya, sedikit humor santai ala guru muda pesantren, teknis tapi gampang dipahami pemula, anti flexing, anti hard-sell.',
  persona_signature_words: 'alat tempur, ramah kantong, ngulik, santri, meja kerja, nyolder, worth it, jangan asal beli',
  persona_avoid_words: 'dijamin viral, wajib punya!!, cuan gila, link di bio buruan, stok menipis, 100% ampuh',
  content_pillars: [
    { id: 'pesantren_tech', label: 'Pesantren × Tech', weight: 25, color: '#22C58B', desc: 'Kontras & sinergi mengajar santri dengan coding/otomasi administrasi' },
    { id: 'ngoding_otomasi', label: 'Ngoding & Otomasi', weight: 20, color: '#38BDF8', desc: 'Tips ngoding praktis, tools kecil, workflow harian guru & kreator' },
    { id: 'nyolder_audio', label: 'Nyolder & Audio', weight: 20, color: '#F5A623', desc: 'DIY audio, IEM, mic, reparasi kabel, tips solder ramah pemula' },
    { id: 'ngedit_konten', label: 'Ngedit & Produksi', weight: 15, color: '#E879F9', desc: 'Edit audio/video cepat, setup rekaman ruang sempit, efisiensi konten' },
    { id: 'alat_tempur', label: 'Alat Tempur Harian', weight: 15, color: '#FB7185', desc: 'Review jujur + minusnya, komparasi budget, link aman di balasan pertama' },
    { id: 'diskusi_santai', label: 'Diskusi & Hot Take', weight: 5, color: '#A3E635', desc: 'Pertanyaan pemantik komentar & opini sehat tanpa toxic' },
  ],
  posting_slots_wib: ['05:45', '12:30', '20:15'],
  ai_provider: process.env.AI_PROVIDER || 'local',
  gemini_api_key: process.env.GEMINI_API_KEY || '',
  gemini_model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  openai_api_key: process.env.OPENAI_API_KEY || '',
  openai_base_url: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
  openai_model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  threads_app_id: process.env.THREADS_APP_ID || '',
  threads_app_secret: process.env.THREADS_APP_SECRET || '',
  threads_redirect_uri: process.env.THREADS_REDIRECT_URI || `http://127.0.0.1:${SERVER_CONFIG.port}/api/threads/oauth/callback`,
  threads_user_id: process.env.THREADS_USER_ID || '',
  threads_access_token: process.env.THREADS_ACCESS_TOKEN || '',
  threads_username: '',
  threads_last_sync_at: '',
  automation_enabled: process.env.AUTOMATION_ENABLED === 'true',
  automation_dry_run: process.env.AUTOMATION_DRY_RUN !== 'false',
  automation_poll_seconds: 60,
  automation_auto_sync_minutes: 60,
  automation_min_cooldown_minutes: Number(process.env.AUTOMATION_MIN_COOLDOWN_MINUTES || 45),
  automation_max_posts_per_day: Number(process.env.AUTOMATION_MAX_POSTS_PER_DAY || 5),
  automation_auto_reply_delay_sec: 4,
  auto_delete_published: true,
  radar_keywords: ['ngoding guru', 'setup meja kerja', 'solder pemula', 'rekomendasi IEM', 'mic murah konten', 'edit video HP'],
  radar_usernames: [],
  radar_auto_enabled: false,
  radar_interval_minutes: 180,
};

export function nowWibParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false,
  });
  const parts = {};
  for (const p of fmt.formatToParts(date)) {
    parts[p.type] = p.value;
  }
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${hour}:${parts.minute}`,
    hour: Number(hour),
    minute: Number(parts.minute),
    weekday: parts.weekday,
    isoWib: `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute}:${parts.second}+07:00`,
  };
}

export function maskSecret(value) {
  if (!value || typeof value !== 'string') return '';
  if (value.length <= 8) return '••••••••';
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}
