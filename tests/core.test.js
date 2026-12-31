import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../src/db.js';
import {
  computeSimilarity,
  detectHookType,
  detectPillar,
  parseBulkSwipeInput,
  scorePost,
  summarizePostPatterns,
  utf8ByteLength,
  validateTopicTag,
} from '../src/analyzer.js';
import { generateAtmVariations, generateWeeklyPlan } from '../src/remixer.js';
import { assertSafeExternalUrl, extractExactUserIdFromJson } from '../src/threadsClient.js';
import { createAppServer } from '../src/server.js';
import { seedInitialData, loadDemoAnalytics, clearDemoAnalytics } from '../src/seed.js';
import { resetRateLimitsForTest } from '../src/auth.js';
import { getUpcomingMoments, getHijriParts } from '../src/trends.js';

function makeTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngulik-test-'));
  const dbPath = path.join(dir, 'test.sqlite');
  const db = openDatabase(dbPath);
  return { db, cleanup: () => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

test('analyzer: detects hook, pillar, UTF-8 byte count, and topic_tag rules', () => {
  const text = 'Siang ngajar santri di pesantren, malam ngoding aplikasi rapot & nyolder kabel IEM.\n\nAda yang sama gak?';
  assert.equal(detectHookType(text), 'kontras_identitas');
  assert.equal(detectPillar(text), 'pesantren_tech');
  assert.ok(utf8ByteLength('🔥') === 4);

  const badTag = validateTopicTag('Audio & Tech.');
  assert.equal(badTag.valid, false);
  assert.equal(badTag.value, 'Audio Tech');

  const okTag = validateTopicTag('#Guru Pesantren');
  assert.equal(okTag.valid, true);
  assert.equal(okTag.value, 'Guru Pesantren');
});

test('analyzer: anti-copy similarity guard catches verbatim copy and rewards original ATM', () => {
  const src = 'Jangan langsung buang earphone yang mati sebelah. Biasanya cuma jack putus atau timah konektor lepas.';
  const verbatim = computeSimilarity(src, src);
  assert.equal(verbatim.level, 'danger');
  assert.ok(verbatim.percent >= 80);

  const original = computeSimilarity(
    src,
    'Siang pegang spidol di kelas, malam benerin proyektor sekolah dan rapihin skrip rekap nilai santri.',
  );
  assert.equal(original.level, 'safe');
  assert.ok(original.percent < 25);
});

test('analyzer: penalizes link in main body vs safe first reply', () => {
  const withLink = scorePost({
    mainText: 'Cek solder bagus ini murah banget https://example.com/produk-abc',
    replies: [],
  });
  const safeReply = scorePost({
    mainText: 'Solder suhu stabil budget pemula yang kupakai harian. Plus: cepat panas. Minus: kabel agak pendek. Ada yang pakai juga?',
    replies: ['Buat yang nanya link detail: https://example.com/produk-abc'],
  });
  assert.ok(safeReply.breakdown.linkSafety.score > withLink.breakdown.linkSafety.score);
  assert.ok(safeReply.total > withLink.total);
});

test('analyzer: parses bulk freeform blocks and CSV imports', () => {
  const freeform = `@kreator_audio
12.5k views 340 likes 48 replies
Jangan asal beli kabel murah buat IEM harian.
Balasan: Simpan dulu buat referensi nanti.
---
@guru_koding
5.2rb views 120 likes
Siang ngajar kelas, malam bikin web ujian sederhana.`;

  const items = parseBulkSwipeInput(freeform);
  assert.equal(items.length, 2);
  assert.equal(items[0].author_handle, '@kreator_audio');
  assert.equal(items[0].views, 12500);
  assert.equal(items[0].replies.length, 1);
  assert.equal(items[1].views, 5200);

  const csv = `text,author,views,likes,replies\n"Tips nyolder rapi untuk pemula audio harian",@solderan,9000,300,40`;
  const csvItems = parseBulkSwipeInput(csv);
  assert.equal(csvItems.length, 1);
  assert.equal(csvItems[0].views, 9000);
  assert.equal(csvItems[0].likes, 300);
});

test('security: SSRF guard blocks localhost and private IPs', async () => {
  await assert.rejects(() => assertSafeExternalUrl('http://127.0.0.1:3456/api/settings'));
  await assert.rejects(() => assertSafeExternalUrl('http://localhost/admin'));
  await assert.rejects(() => assertSafeExternalUrl('http://169.254.169.254/latest/meta-data/'));
  assert.equal(extractExactUserIdFromJson('{"access_token":"x","user_id":29562350660059135}'), '29562350660059135');
  assert.equal(extractExactUserIdFromJson('{"access_token":"x","user_id":"29562350660059135"}'), '29562350660059135');
  await assert.rejects(() => assertSafeExternalUrl('file:///etc/passwd'));
});

test('remixer & playbook: generates 3 original variations offline and 7-day plan', async () => {
  const { db, cleanup } = makeTempDb();
  try {
    seedInitialData(db);
    const gear = db.prepare('SELECT * FROM gear_items LIMIT 1').get();
    const res = await generateAtmVariations({
      sourceText: 'Jangan beli gadget mahal sebelum tahu kebutuhan harianmu.',
      pillar: 'nyolder_audio',
      gear,
      settings: { ai_provider: 'local', persona_avoid_words: 'dijamin viral' },
    });
    assert.equal(res.engine, 'local-atm');
    assert.equal(res.variations.length, 3);
    assert.ok(res.variations[0].similarity_score < 50);
    assert.ok(res.variations[0].thread_replies.length >= 1);

    const swipes = db.prepare('SELECT * FROM swipe_posts').all();
    const orgPlan = generateWeeklyPlan({
      swipePosts: swipes,
      gearItems: [gear],
      settings: { posting_slots_wib: ['05:45', '12:30', '20:15'] },
      phase: 'follower_first',
    });
    assert.equal(orgPlan.length, 21);
    assert.equal(orgPlan.filter((s) => s.content_track === 'affiliate').length, 0);
    assert.equal(orgPlan.filter((s) => s.gear_id).length, 0);

    const hybridPlan = generateWeeklyPlan({
      swipePosts: swipes,
      gearItems: [gear],
      settings: { posting_slots_wib: ['05:45', '12:30', '20:15'] },
      phase: 'hybrid',
    });
    assert.equal(hybridPlan.length, 21);
    assert.ok(hybridPlan.filter((s) => s.content_track === 'affiliate').length >= 3);
    assert.ok(hybridPlan.filter((s) => s.content_track === 'organic').length >= 15);
  } finally {
    cleanup();
  }
});

test('HTTP API: separates organic vs affiliate tracks cleanly', async () => {
  const { db, cleanup } = makeTempDb();
  const { server } = createAppServer({ db, startWorker: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const boot = await (await fetch(`${base}/api/bootstrap`)).json();
    assert.equal(boot.settings.account_phase, 'follower_first');
    assert.ok(boot.counts.swipes_organic >= 20);
    assert.ok(boot.counts.swipes_affiliate >= 1);
    assert.equal(boot.counts.swipes_organic + boot.counts.swipes_affiliate, boot.counts.swipes);

    const orgSwipes = (await (await fetch(`${base}/api/swipes?track=organic`)).json()).items;
    const affSwipes = (await (await fetch(`${base}/api/swipes?track=affiliate`)).json()).items;
    assert.ok(orgSwipes.every((s) => s.content_track === 'organic'));
    assert.ok(affSwipes.every((s) => s.content_track === 'affiliate'));

    // Move one organic swipe to affiliate via PATCH
    const targetId = orgSwipes[0].id;
    const patchRes = await (await fetch(`${base}/api/swipes/${targetId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content_track: 'affiliate' }),
    })).json();
    assert.equal(patchRes.item.content_track, 'affiliate');

    // Draft organic vs affiliate separation
    await fetch(`${base}/api/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content_track: 'organic', main_text: 'Siang ngajar, malam ngoding santai buat rapihin catatan kelas.' }),
    });
    await fetch(`${base}/api/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content_track: 'affiliate', main_text: 'Review jujur solder suhu stabil budget pemula, minus kabel pendek.' }),
    });
    const orgDrafts = (await (await fetch(`${base}/api/drafts?track=organic`)).json()).items;
    const affDrafts = (await (await fetch(`${base}/api/drafts?track=affiliate`)).json()).items;
    assert.equal(orgDrafts.length, 1);
    assert.equal(affDrafts.length, 1);

    // Demo analytics splits organic vs affiliate
    loadDemoAnalytics(db);
    const anAll = await (await fetch(`${base}/api/analytics`)).json();
    assert.ok(anAll.track_stats.organic_count >= 5);
    assert.ok(anAll.track_stats.affiliate_count >= 1);
    const anOrg = await (await fetch(`${base}/api/analytics?track=organic`)).json();
    assert.ok(anOrg.posts.every((p) => p.content_track === 'organic'));
    assert.equal(anOrg.summary.byHour24Wib.length, 24);

    // When real (is_demo=0) posts exist, demo posts must NEVER be mixed into Daftar Postingan!
    db.prepare(`
      INSERT INTO my_threads_posts (
        id, threads_media_id, text, media_type, permalink, topic_tag, pillar, content_track, hook_type,
        posted_at, views, likes, replies_count, reposts, quotes, shares,
        engagement_rate, conversation_score, char_count, has_link_in_body, source, is_demo, last_synced_at
      ) VALUES ('mp_real_1', 'real_1', 'Post asli akun bukan demo', 'TEXT_POST', '', '', 'pesantren_tech', 'organic', 'cerita_pendek',
        '2026-12-25T04:00:00.000Z', 500, 20, 4, 2, 0, 0, 5.2, 7.6, 25, 0, 'api', 0, '2026-12-25T04:00:00.000Z')
    `).run();
    const anMixed = await (await fetch(`${base}/api/analytics`)).json();
    assert.equal(anMixed.real_count, 1);
    assert.ok(anMixed.demo_count >= 10);
    assert.equal(anMixed.posts.length, 1);
    assert.equal(anMixed.posts[0].id, 'mp_real_1');
    assert.equal(anMixed.using_demo, false);

    clearDemoAnalytics(db);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    cleanup();
  }
});

test('HTTP API end-to-end: bootstrap, secret masking, demo analytics, draft & dry-run publish', async () => {
  const { db, cleanup } = makeTempDb();
  const { server } = createAppServer({ db, startWorker: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // Bootstrap includes seeded blueprints & gear
    const boot = await (await fetch(`${base}/api/bootstrap`)).json();
    assert.ok(boot.counts.swipes >= 25);
    assert.ok(boot.counts.gear >= 6);

    // Secrets are masked on read and preserved on blank update
    await fetch(`${base}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gemini_api_key: 'AIzaTestSecretKey12345' }),
    });
    const st1 = await (await fetch(`${base}/api/settings`)).json();
    assert.equal(st1.settings.gemini_api_key, '');
    assert.equal(st1.settings.has_gemini_key, true);
    assert.ok(st1.settings.gemini_key_preview.startsWith('AIza'));

    // Blank secret update preserves existing secret
    await fetch(`${base}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gemini_api_key: '', persona_handle: '@ustadz.audio' }),
    });
    const st2 = await (await fetch(`${base}/api/settings`)).json();
    assert.equal(st2.settings.has_gemini_key, true);
    assert.equal(st2.settings.persona_handle, '@ustadz.audio');

    // Demo analytics load & clear
    loadDemoAnalytics(db);
    const an = await (await fetch(`${base}/api/analytics`)).json();
    assert.equal(an.summary.usingDemo, true);
    assert.ok(an.summary.postsCount >= 10);
    clearDemoAnalytics(db);
    const an2 = await (await fetch(`${base}/api/analytics`)).json();
    assert.equal(an2.summary.postsCount, 0);

    // Add swipe post + duplicate detection
    const sw1 = await fetch(`${base}/api/swipes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Siang ngoreksi tugas santri, malam ngedit audio kajian pakai mic clip-on murah.' }),
    });
    assert.equal(sw1.status, 201);
    const swDup = await fetch(`${base}/api/swipes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Siang ngoreksi tugas santri, malam ngedit audio kajian pakai mic clip-on murah.' }),
    });
    assert.equal(swDup.status, 409);

    // Create draft & run dry-run publish
    const drfRes = await fetch(`${base}/api/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        main_text: 'Alat tempur kecil yang paling kepakai di meja guru: stand laptop lipat. Minus: perlu keyboard luar. Kalian tim mana?',
        thread_replies: ['Catatan lengkap: https://example.com/stand-laptop'],
        topic_tag: 'Alat Tempur Harian',
        status: 'scheduled',
        scheduled_at: new Date(Date.now() - 60_000).toISOString(),
      }),
    });
    assert.equal(drfRes.status, 201);
    const drf = (await drfRes.json()).item;

    const runRes = await (await fetch(`${base}/api/worker/run-due`, { method: 'POST' })).json();
    assert.equal(runRes.processed, 1);

    const draftsAfter = (await (await fetch(`${base}/api/drafts`)).json()).items;
    const published = draftsAfter.find((x) => x.id === drf.id);
    assert.equal(published.status, 'published');
    assert.equal(published.is_dry_run, true);
    assert.equal(published.published_reply_ids.length, 1);

    // Restore dry-run draft back to scheduled & reschedule custom WIB time
    const restoreRes = await (await fetch(`${base}/api/drafts/restore-dry-run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reassign_slots: true }),
    })).json();
    assert.equal(restoreRes.restored, 1);
    const afterRestore = (await (await fetch(`${base}/api/drafts`)).json()).items.find((x) => x.id === drf.id);
    assert.equal(afterRestore.status, 'scheduled');
    assert.equal(afterRestore.is_dry_run, false);
    assert.ok(new Date(afterRestore.scheduled_at).getTime() > Date.now());

    const customTime = '2027-02-10T07:15:00+07:00';
    const rsRes = await fetch(`${base}/api/drafts/${drf.id}/reschedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scheduled_at: customTime }),
    });
    assert.equal(rsRes.status, 200);
    assert.equal((await rsRes.json()).item.scheduled_at, customTime);

    // Playbook custom slots & start date
    const pbRes = await (await fetch(`${base}/api/playbook/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phase: 'follower_first', start_date: '2027-02-01', slots_wib: ['06:00', '18:30'] }),
    })).json();
    assert.equal(pbRes.plan.length, 14);
    assert.equal(pbRes.plan[0].date_label, '2027-02-01');
    assert.equal(pbRes.plan[0].time_wib, '06:00');
    assert.equal(pbRes.plan[1].time_wib, '18:30');

    // Static frontend serves HTML
    const html = await (await fetch(`${base}/`)).text();
    assert.ok(html.includes('NgulikThreads'));

    // AI test (local mode) & automation self-test pipeline
    const aiTest = await (await fetch(`${base}/api/ai/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ai_provider: 'local' }),
    })).json();
    assert.equal(aiTest.ok, true);

    const selfTest = await (await fetch(`${base}/api/automation/self-test`, { method: 'POST' })).json();
    assert.ok(Array.isArray(selfTest.checks));
    assert.equal(selfTest.checks.find((c) => c.id === 'pipeline')?.ok, true);
    assert.equal(selfTest.checks.find((c) => c.id === 'db')?.ok, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    cleanup();
  }
});

test('security & auth: setup, login gate, cookie, logout, setup lockout, rate limit, and password change', async () => {
  resetRateLimitsForTest();
  const { db, cleanup } = makeTempDb();
  const { server } = createAppServer({ db, startWorker: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    // Public health check always works
    assert.equal((await fetch(`${base}/api/health`)).status, 200);

    // First-time setup creates admin & returns HttpOnly cookie
    const setupRes = await fetch(`${base}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'guruadmin', password: 'PasswordKuat123' }),
    });
    assert.equal(setupRes.status, 201);
    const cookieHeader = setupRes.headers.get('set-cookie') || '';
    assert.ok(cookieHeader.includes('HttpOnly'));
    assert.ok(cookieHeader.includes('SameSite=Lax'));
    assert.ok(cookieHeader.includes('Max-Age=7776000'));
    const cookiePair = cookieHeader.split(';')[0];

    // Second setup attempt is strictly blocked
    const setup2 = await fetch(`${base}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hacker', password: 'Password1234' }),
    });
    assert.equal(setup2.status, 403);

    // Unauthenticated API access returns 401; root redirects to /login
    assert.equal((await fetch(`${base}/api/bootstrap`)).status, 401);
    assert.equal((await fetch(`${base}/api/settings`)).status, 401);
    const rootRes = await fetch(`${base}/`, { redirect: 'manual' });
    assert.equal(rootRes.status, 302);
    assert.equal(rootRes.headers.get('location'), '/login');
    assert.equal((await fetch(`${base}/login`)).status, 200);

    // Authenticated request succeeds
    const bootRes = await fetch(`${base}/api/bootstrap`, { headers: { Cookie: cookiePair } });
    assert.equal(bootRes.status, 200);
    const bootJson = await bootRes.json();
    assert.equal(bootJson.auth.authenticated, true);
    assert.equal(bootJson.auth.user.username, 'guruadmin');

    // URL accidentally pasted into token field is rejected with 400
    const badTok = await fetch(`${base}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ threads_access_token: 'http://127.0.0.1:3456/api/threads/oauth/callback' }),
    });
    assert.equal(badTok.status, 400);

    // OAuth callback rejects missing/invalid CSRF state when auth is active
    const badCb = await fetch(`${base}/api/threads/oauth/callback?code=abc&state=fake_state`);
    assert.equal(badCb.status, 403);

    // Change password invalidates previous session and returns fresh cookie
    const chRes = await fetch(`${base}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ current_password: 'PasswordKuat123', new_password: 'PasswordBaru456' }),
    });
    assert.equal(chRes.status, 200);
    assert.equal((await fetch(`${base}/api/bootstrap`, { headers: { Cookie: cookiePair } })).status, 401);
    const newCookie = (chRes.headers.get('set-cookie') || '').split(';')[0];
    assert.equal((await fetch(`${base}/api/bootstrap`, { headers: { Cookie: newCookie } })).status, 200);

    // Logout revokes session
    await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Cookie: newCookie } });
    assert.equal((await fetch(`${base}/api/bootstrap`, { headers: { Cookie: newCookie } })).status, 401);

    // Brute-force rate limiter triggers 429 after repeated failures
    for (let i = 0; i < 10; i++) {
      const r = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'guruadmin', password: 'wrong' }),
      });
      assert.equal(r.status, 401);
    }
    const rl = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'guruadmin', password: 'wrong' }),
    });
    assert.equal(rl.status, 429);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    cleanup();
  }
});

test('trends & calendar: detects Gregorian & Hijri upcoming moments with viral score and SEO pack', () => {
  const hijri = getHijriParts(new Date('2026-12-26T00:00:00Z'));
  assert.equal(hijri.month, 7); // Rajab 1448 H

  const moments = getUpcomingMoments('2026-12-26', 21);
  assert.ok(moments.length >= 3);
  const titles = moments.map((m) => m.title).join(' | ');
  assert.ok(/Tahun Baru/i.test(titles));
  assert.ok(/Isra Mi'raj/i.test(titles));
  for (const m of moments) {
    assert.ok(m.viral_score >= 70 && m.viral_score <= 100);
    assert.ok(m.seo.topic_tag.length > 0 && !m.seo.topic_tag.includes('&') && !m.seo.topic_tag.includes('.'));
    assert.ok(m.seo.primary_keyword.length > 0);
    assert.ok(Array.isArray(m.seo.secondary_keywords) && m.seo.secondary_keywords.length >= 2);
  }
});

test('patterns & queue cleanup: summarizePostPatterns, auto_delete_published default, clear-published & duplicate guard', async () => {
  const emptyPat = summarizePostPatterns([]);
  assert.equal(emptyPat.totalPosts, 0);

  const pat = summarizePostPatterns([
    { text: 'Siang ngajar santri, malam nyolder kabel IEM.\n1. Cek konektor\n2. Solder rapi\nKalian tim mana?', hook_type: 'kontras_identitas', pillar: 'pesantren_tech' },
    { text: 'Jangan buru-buru beli mic mahal sebelum cek akustik ruang.\nAda yang masih pakai mic murah?', hook_type: 'larangan_tegas', pillar: 'nyolder_audio' },
  ]);
  assert.equal(pat.totalPosts, 2);
  assert.equal(pat.questionRate, 100);
  assert.equal(pat.listRate, 50);
  assert.ok(pat.avgChars > 40);
  assert.ok(pat.avgLines >= 2);
  assert.ok(pat.topHooks.length === 2);
  assert.ok(pat.topKeywords.length >= 3);
  assert.ok(pat.sampleOpeners.length === 2);
  assert.ok(pat.takeaway.includes('Pola dominan'));

  const { db, cleanup } = makeTempDb();
  const { server } = createAppServer({ db, startWorker: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const boot = await (await fetch(`${base}/api/bootstrap`)).json();
    assert.equal(boot.settings.auto_delete_published, true);

    // Seed one API-sourced swipe & verify source_type=api filter + patterns endpoint
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO swipe_posts (
        id, source_type, source_url, author_handle, topic_tag, pillar, content_track, text, replies_json,
        views, likes, replies_count, reposts, quotes, shares, posted_at,
        hook_type, structure_json, analysis_json, viral_score, fingerprint, is_builtin, is_starred, is_demo, created_at
      ) VALUES ('swp_test_api', 'keyword_api', '', '@kreator_api', 'solder', 'nyolder_audio', 'organic',
        'Tips solder pemula: panaskan dulu ujung besi 30 detik.\nPakai timah mana biasanya?', '[]',
        0, 0, 0, 0, 0, 0, ?, 'tips_daftar', '[]', '{}', 78, 'fp_test_api', 0, 0, 0, ?)
    `).run(nowIso, nowIso);

    const apiSwipes = (await (await fetch(`${base}/api/swipes?source_type=api`)).json()).items;
    assert.equal(apiSwipes.length, 1);
    assert.equal(apiSwipes[0].id, 'swp_test_api');

    const patApi = await (await fetch(`${base}/api/swipes/patterns?source=api`)).json();
    assert.equal(patApi.patterns.totalPosts, 1);
    assert.equal(patApi.patterns.questionRate, 100);

    const patAll = await (await fetch(`${base}/api/swipes/patterns?source=all`)).json();
    assert.ok(patAll.patterns.totalPosts >= 25);

    const patOwn = await (await fetch(`${base}/api/swipes/patterns?source=own`)).json();
    assert.equal(patOwn.patterns.totalPosts, 0);

    // Create a draft via HTTP API, mark it published LIVE, & verify clear-published archives to published_history and removes from queue
    const pubText = 'Siang ngajar, malam merapikan kabel audio meja kerja supaya fokus.';
    const d1 = (await (await fetch(`${base}/api/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content_track: 'organic', main_text: pubText, pillar: 'nyolder_audio' }),
    })).json()).item;
    db.prepare(`
      UPDATE draft_posts
      SET status = 'published', is_dry_run = 0, published_at = ?, published_threads_id = 'th_12345',
          published_permalink = 'https://threads.net/@x/post/12345'
      WHERE id = ?
    `).run(nowIso, d1.id);

    const clrRes = await (await fetch(`${base}/api/drafts/clear-published`, { method: 'POST' })).json();
    assert.equal(clrRes.deleted, 1);
    assert.equal(db.prepare('SELECT COUNT(*) as c FROM draft_posts WHERE id = ?').get(d1.id).c, 0);
    assert.equal(db.prepare("SELECT COUNT(*) as c FROM published_history WHERE threads_id = 'th_12345'").get().c, 1);

    // Second clear-published is idempotent (0 deleted, no duplicate archive row)
    const clrRes2 = await (await fetch(`${base}/api/drafts/clear-published`, { method: 'POST' })).json();
    assert.equal(clrRes2.deleted, 0);
    assert.equal(db.prepare("SELECT COUNT(*) as c FROM published_history WHERE threads_id = 'th_12345'").get().c, 1);

    // Verify duplicate live publish check blocks identical text archived in published_history
    const d2 = (await (await fetch(`${base}/api/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content_track: 'organic', main_text: pubText, pillar: 'nyolder_audio' }),
    })).json()).item;
    const dupRes = await fetch(`${base}/api/drafts/${d2.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force_dry_run: false }),
    });
    assert.ok(dupRes.status >= 400);
    const dupJson = await dupRes.json();
    assert.ok(/7 hari terakhir/i.test(dupJson.error || ''));

    // Verify auto_delete_published setting toggles cleanly via PUT /api/settings
    const togOff = await (await fetch(`${base}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ auto_delete_published: false }),
    })).json();
    assert.equal(togOff.settings.auto_delete_published, false);
    const togOn = await (await fetch(`${base}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ auto_delete_published: true }),
    })).json();
    assert.equal(togOn.settings.auto_delete_published, true);

    // Verify discovery-status endpoint returns honest structured response without token
    const ds = await (await fetch(`${base}/api/swipes/discovery-status`)).json();
    assert.equal(ds.keyword_search.ok, false);
    assert.equal(ds.profile_discovery.ok, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    cleanup();
  }
});
