import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { finalizeEvent, generateSecretKey, getPublicKey, verifyEvent } from 'nostr-tools/pure';
import { serve } from '@pretend-internet/test-support/relay-server.mjs';
import {
  checkPublicUrl, declaredFiles, safeServersFor, siteFromEvent, pickSites, recordQueueEntry,
  emptyQueue, queueKey, fingerprintOf, nsiteCore,
} from '../crawler-core.mjs';
import { fetchDeclaredFiles, crawlSite, launchCrawlerBrowser, VIEWPORT } from '../crawler.mjs';
import { runSign, projectKeyFromEnv, uploadScreenshot } from '../sign.mjs';
import { runCrawl, newestManifests, parseArgs } from '../crawl.mjs';

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

test('crawler URL guard allows only public HTTPS Blossom servers', () => {
  assert.equal(checkPublicUrl('https://blossom.ditto.pub'), '');
  assert.equal(checkPublicUrl('https://cdn.example.com:443/base'), '');
  assert.match(checkPublicUrl('http://blossom.ditto.pub'), /HTTPS/);
  assert.match(checkPublicUrl('http://127.0.0.1:8080', { allowLocal: true }), /^$/);
  assert.match(checkPublicUrl('http://127.0.0.1:8080'), /HTTPS/);
  for (const bad of [
    'https://localhost/x', 'https://127.0.0.1/x', 'https://10.0.0.5/x', 'https://192.168.1.2/x',
    'https://172.16.0.1/x', 'https://169.254.169.254/latest', 'https://[::1]/x', 'https://[fd00::1]/x',
    'https://intranet/x', 'https://printer.local/x', 'https://user:pass@blossom.ditto.pub/x',
    'https://blossom.ditto.pub:8443/x', 'javascript:alert(1)', 'file:///etc/passwd',
  ]) {
    assert.notEqual(checkPublicUrl(bad, { allowLocal: false }), '', 'must block ' + bad);
  }
  // A manifest's server list drops blocked entries.
  const servers = safeServersFor({ tags: [['server', 'https://blossom.ditto.pub'], ['server', 'http://127.0.0.1:9'], ['server', 'https://10.1.2.3'], ['server', 'https://blossom.ditto.pub/']] });
  assert.deepEqual(servers, ['https://blossom.ditto.pub']);
});

test('crawler reads only safe declared paths and picks bounded queue batches', () => {
  const ev = {
    id: 'a'.repeat(64), kind: 35128, pubkey: 'b'.repeat(64), created_at: 1000, content: '',
    tags: [
      ['d', 'demo'], ['title', 'Demo Site'], ['description', 'A demo'],
      ['path', '/index.html', '1'.repeat(64)], ['path', '/style.css', '2'.repeat(64)],
      ['path', '../secret', '3'.repeat(64)], ['path', 'https://evil.test/x', '4'.repeat(64)],
      ['path', '/index.html', '5'.repeat(64)],
      ['server', 'https://blossom.ditto.pub'],
    ],
  };
  assert.deepEqual(declaredFiles(ev), [{ path: '/index.html', hash: '1'.repeat(64) }, { path: '/style.css', hash: '2'.repeat(64) }]);
  const site = siteFromEvent(ev);
  assert.equal(site.key, 'b'.repeat(64) + ':demo');
  assert.equal(site.hasIndex, true);
  assert.equal(site.fp, fingerprintOf([{ path: '/index.html', hash: '1'.repeat(64) }, { path: '/style.css', hash: '2'.repeat(64) }]));

  const make = (over) => ({ key: over.key || 'k', id: 'i', kind: 35128, pubkey: 'p'.repeat(64), d: '', fp: over.fp || 'f'.repeat(64), hasIndex: true, servers: over.servers || ['https://blossom.ditto.pub'], unknown: false, unavailable: over.unavailable || '', time: over.time || 100 });
  const sites = [
    make({ key: 'a', fp: '1'.repeat(64), time: 10 }),
    make({ key: 'b', fp: '2'.repeat(64), time: 30 }),
    make({ key: 'c', fp: '3'.repeat(64), time: 20 }),
    make({ key: 'd', fp: '4'.repeat(64), time: 5, unavailable: 'Retired' }),
    make({ key: 'e', fp: '5'.repeat(64), time: 6, servers: [] }),
  ];
  const q = emptyQueue();
  assert.deepEqual(pickSites(sites, q, { maxSites: 2 }).map((s) => s.key), ['b', 'c'], 'newest first, capped');
  recordQueueEntry(q, sites[1], { status: 'reached', at: new Date().toISOString() });
  recordQueueEntry(q, sites[2], { status: 'failed', reason: 'timeout', at: new Date().toISOString() });
  assert.ok(q.sites[queueKey(sites[1])].status === 'reached');
  assert.deepEqual(pickSites(sites, q, { maxSites: 5 }).map((s) => s.key), ['a'], 'reached sites stay done; recent failures wait; retired and serverless are skipped');
  const later = Date.now() + 8 * 86400000;
  assert.deepEqual(pickSites(sites, q, { maxSites: 5, now: later }).map((s) => s.key), ['c', 'a'], 'failed sites retry after the wait, newest first');
});

test('crawler record is the same kind 30078 nsite-note shape marked as index crawler', () => {
  const site = { key: 'k'.repeat(64) + ':demo', d: 'demo', fp: 'f'.repeat(64), title: 'Demo' };
  const event = { id: '1'.repeat(64), kind: 35128, pubkey: 'a'.repeat(64) };
  const shot = { url: 'https://blossom.ditto.pub/' + 'c'.repeat(64) + '.jpg', sha256: 'c'.repeat(64), w: 390, h: 844, bytes: 4321, mime: 'image/jpeg' };
  const tpl = nsiteCore.buildCrawlerTemplate({
    site, event, page: { title: 'Demo', description: 'Crawler description.', descriptionSource: 'meta-description' },
    screenshot: shot, loadOk: true, loadStatus: 'loaded', filesRead: ['/index.html'], bytes: 500, ms: 1200, createdAt: 100,
  });
  const signed = finalizeEvent(tpl, generateSecretKey());
  assert.equal(verifyEvent(signed), true);
  assert.equal(signed.kind, 30078);
  assert.ok(signed.tags.some((t) => t[0] === 'k' && t[1] === 'nsite-note'));
  assert.ok(signed.tags.some((t) => t[0] === 'runtime' && t[1] === 'pretend-index-crawler/1'));
  const parsed = nsiteCore.parseNoteEvent(signed);
  assert.equal(parsed.by, 'crawler');
  assert.equal(parsed.mark, 'observation by the index crawler');
  assert.equal(parsed.label, 'by the index crawler');
  assert.notEqual(parsed.mark, nsiteCore.VOLUNTEER_MARK);
  assert.equal(parsed.screenshot.sha256, shot.sha256);
  assert.equal(parsed.load.ok, true);
  assert.equal(nsiteCore.summarizeNotes([parsed]), null, 'crawler records never count as volunteer notes');
});

test('crawler project key reads only from the environment secret', () => {
  assert.throws(() => projectKeyFromEnv({}), /NSITE_CRAWLER_KEY is not set/);
  const key = generateSecretKey();
  const hex = Buffer.from(key).toString('hex');
  assert.deepEqual(Buffer.from(projectKeyFromEnv({ NSITE_CRAWLER_KEY: hex })), Buffer.from(key));
  assert.throws(() => projectKeyFromEnv({ NSITE_CRAWLER_KEY: 'not-a-key' }), /not a 64-character hex key/);
});

// Fixture: a local Blossom-style HTTP server that checks NIP-98 upload authorization.
async function startBlossomFixture() {
  const uploads = new Map();
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'PUT' && url.pathname === '/upload') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks);
      const authHeader = String(req.headers.authorization || '');
      let auth = null;
      try { auth = JSON.parse(Buffer.from(authHeader.replace(/^Nostr\s+/i, ''), 'base64').toString('utf8')); } catch { auth = null; }
      const digest = sha(body);
      const authOk = auth && verifyEvent(auth) && auth.kind === 24242
        && auth.tags.some((t) => t[0] === 't' && t[1] === 'upload')
        && auth.tags.some((t) => t[0] === 'x' && t[1] === digest);
      requests.push({ method: 'PUT', path: url.pathname, authOk });
      if (!authOk) { res.writeHead(401, { 'content-type': 'application/json' }); res.end(JSON.stringify({ message: 'upload needs valid authorization' })); return; }
      uploads.set(digest, { body, type: req.headers['content-type'] || 'application/octet-stream' });
      const out = JSON.stringify({ url: `http://127.0.0.1:${server.address().port}/${digest}.jpg`, sha256: digest, size: body.length, type: req.headers['content-type'] });
      res.writeHead(201, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      res.end(out);
      return;
    }
    if (req.method === 'GET' && url.pathname.startsWith('/')) {
      const digest = url.pathname.slice(1).replace(/\.[a-z0-9]+$/i, '');
      requests.push({ method: 'GET', path: url.pathname });
      const hit = uploads.get(digest);
      if (!hit) { res.writeHead(404); res.end('missing'); return; }
      res.writeHead(200, { 'content-type': hit.type, 'access-control-allow-origin': '*' });
      res.end(hit.body);
      return;
    }
    res.writeHead(404);
    res.end('no');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: `http://127.0.0.1:${server.address().port}`, uploads, requests, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }) };
}

// Fixture: a local Blossom content host for declared files, plus a spy for blocked requests.
async function startFileFixture(filesByHash) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const hash = new URL(req.url, 'http://127.0.0.1').pathname.slice(1);
    requests.push({ method: req.method, path: new URL(req.url, 'http://127.0.0.1').pathname });
    const body = filesByHash.get(hash);
    if (!body) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('missing'); return; }
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': body.length, 'access-control-allow-origin': '*' });
    res.end(body);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: `http://127.0.0.1:${server.address().port}`, requests, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }) };
}

function makeSiteFixture(blossomOrigin, over = {}) {
  const indexHtml = Buffer.from('<!doctype html><html><head><title>Fixture Site</title><meta name="description" content="A fixture site for the index crawler tests."><link rel="stylesheet" href="/style.css"></head><body><h1>Fixture Site</h1><p>This page has enough words for the crawler to describe it.</p><script src="/app.js"></script></body></html>');
  const styleCss = Buffer.from('body{background:#000000;color:#FF1493;font:20px sans-serif;padding:20px}');
  const appJs = Buffer.from('fetch("https://example.com/track").catch(()=>{});fetch("/secret.txt").catch(()=>{});try{window.open("https://example.com/popup")}catch(e){}try{new WebSocket("wss://example.com/ws")}catch(e){}document.cookie="crawler_test=1";');
  const files = new Map([[sha(indexHtml), indexHtml], [sha(styleCss), styleCss], [sha(appJs), appJs]]);
  const ev = {
    id: 'e'.repeat(64), kind: 35128, pubkey: 'a'.repeat(64), created_at: 1700000000, content: '',
    tags: [
      ['d', 'fixture-site'], ['title', 'Fixture Site'], ['description', over.description || ''],
      ['path', '/index.html', sha(indexHtml)], ['path', '/style.css', sha(styleCss)], ['path', '/app.js', sha(appJs)],
      ['server', blossomOrigin],
    ],
  };
  const signed = finalizeEvent(ev, generateSecretKey());
  return { signed, files, hashes: { index: sha(indexHtml), style: sha(styleCss), js: sha(appJs) } };
}

async function chromiumAvailable() {
  try {
    const browser = await launchCrawlerBrowser();
    await browser.close();
    return '';
  } catch (e) {
    return String((e && e.message) || e);
  }
}

test('crawler fixture: declared files only, sandboxed screenshot, separate sign step', async (t) => {
  const launchProblem = await chromiumAvailable();
  if (launchProblem) {
    t.skip('Chromium is not installed here: ' + launchProblem.slice(0, 120));
    return;
  }
  const relay = await serve({});
  const blossomUpload = await startBlossomFixture();
  const fixture = makeSiteFixture(blossomUpload.origin);
  const filesHost = await startFileFixture(fixture.files);
  const spy = await startFileFixture(new Map());
  const dir = await mkdtemp(path.join(os.tmpdir(), 'nsite-crawler-'));
  const closers = [() => relay.close(), () => blossomUpload.close(), () => filesHost.close(), () => spy.close()];
  try {
    // Serve the manifest's server tag from the file host by rebuilding the event with its origin.
    const manifest = finalizeEvent({
      kind: 35128, created_at: 1700000000, content: '',
      tags: fixture.signed.tags.map((tag) => tag[0] === 'server' ? ['server', filesHost.origin] : tag),
    }, generateSecretKey());
    const browser = await launchCrawlerBrowser();
    let result;
    try {
      result = await crawlSite(manifest, { browser, allowLocal: true, byteCap: 262144, fetchTimeoutMs: 4000, navTimeoutMs: 6000, settleMs: 150 });
    } finally {
      await browser.close();
    }
    assert.equal(result.loadOk, true, result.loadError);
    assert.equal(result.filesRead.length, 3);
    assert.equal(result.page.title, 'Fixture Site');
    assert.match(result.page.description, /fixture site for the index crawler/);
    assert.ok(result.screenshot && result.screenshot.bytes.length > 1000, 'one screenshot taken');
    assert.equal(result.screenshot.w, VIEWPORT.width);
    assert.equal(result.screenshot.h, VIEWPORT.height);
    assert.equal(result.screenshot.mime, 'image/jpeg');
    assert.equal(result.screenshot.bytes[0], 0xff);
    assert.equal(result.screenshot.bytes[1], 0xd8);
    assert.equal(result.screenshot.sha256, sha(result.screenshot.bytes));
    // Only declared paths reached the loopback server; the undeclared file and external hosts were blocked.
    assert.deepEqual([...new Set(filesHost.requests.map((r) => r.path))].sort(), ['/' + fixture.hashes.index, '/' + fixture.hashes.js, '/' + fixture.hashes.style]);
    assert.ok(result.blocked.some((u) => u.includes('example.com/track')), 'external fetch blocked');
    assert.ok(result.blocked.some((u) => u.includes('/secret.txt')), 'undeclared path blocked');
    assert.equal(spy.requests.length, 0);
    assert.ok(result.blocked.includes('popup'), 'popup closed, got: ' + JSON.stringify(result.blocked));

    // Byte cap: a tiny cap refuses the site before any browser work.
    await assert.rejects(
      () => fetchDeclaredFiles(manifest, { allowLocal: true, byteCap: 100, fetchImpl: fetch }),
      /bytes? cap/,
    );
    // Without the local test flag, a loopback Blossom server is refused.
    assert.deepEqual(safeServersFor(manifest), []);
    await assert.rejects(() => fetchDeclaredFiles(manifest, { fetchImpl: fetch }), /no allowed Blossom server/);
    await filesHost.close();

    // runCrawl dry run against the local relay fixture with no manifests: reports an empty catalog and writes nothing.
    const emptyReport = await runCrawl({
      relay: relay.url, queue: path.join(dir, 'no-such-queue.json'),
      dryRun: true, maxSites: 2, timeCapSeconds: 5, relayTimeoutMs: 4000,
    });
    assert.equal(emptyReport.counts.picked, 0);
    assert.equal(emptyReport.dryRun, true);

    // Sign step against the local relay and upload fixture.
    const out = path.join(dir, 'out');
    await mkdir(out, { recursive: true });
    const shotFile = 'shot-' + result.screenshot.sha256 + '.jpg';
    await writeFile(path.join(out, shotFile), result.screenshot.bytes);
    const site = siteFromEvent(manifest, { allowLocal: true });
    const draft = {
      schema: 'pretend-nsite-crawler-draft.v1',
      site: { key: site.key, id: site.id, kind: site.kind, pubkey: site.pubkey, d: site.d, fp: site.fp, title: site.title, description: site.description },
      page: result.page, loadOk: result.loadOk, loadStatus: result.loadStatus, loadError: '',
      filesRead: result.filesRead, bytes: result.bytes, ms: result.ms,
      screenshot: { file: shotFile, mime: result.screenshot.mime, sha256: result.screenshot.sha256, bytes: result.screenshot.bytes.length, w: result.screenshot.w, h: result.screenshot.h },
    };
    await writeFile(path.join(out, 'draft-' + site.id + '.json'), JSON.stringify(draft));
    const queueFile = path.join(dir, 'queue.json');
    const q = emptyQueue();
    recordQueueEntry(q, site, { status: 'reached', loadOk: true, screenshot: result.screenshot.sha256, at: new Date().toISOString() });
    await writeFile(queueFile, JSON.stringify(q));

    const projectKey = generateSecretKey();
    const env = { NSITE_CRAWLER_KEY: Buffer.from(projectKey).toString('hex') };
    const signReport = await runSign({
      drafts: out, queue: queueFile, blossom: blossomUpload.origin, relays: [relay.url], env,
    });
    assert.equal(signReport.counts.published, 1, JSON.stringify(signReport.failed));
    assert.equal(signReport.failed.length, 0);
    const published = signReport.published[0];
    assert.equal(published.pubkey, getPublicKey(projectKey));
    assert.ok(published.accepted.includes(relay.url));
    // Blossom upload used a valid NIP-98 authorization and kept the same bytes.
    assert.ok(blossomUpload.requests.some((r) => r.method === 'PUT' && r.authOk));
    assert.ok(blossomUpload.uploads.has(result.screenshot.sha256));
    // Relay stored a valid crawler record the page can parse.
    const stored = [...relay.events.values()].find((e) => e.id === published.recordId);
    assert.ok(stored, 'record stored on relay');
    assert.equal(verifyEvent(structuredClone(stored)), true);
    const parsed = nsiteCore.parseNoteEvent(stored);
    assert.ok(parsed);
    assert.equal(parsed.by, 'crawler');
    assert.equal(parsed.label, 'by the index crawler');
    assert.equal(parsed.screenshot.sha256, result.screenshot.sha256);
    assert.equal(parsed.screenshot.url, published.screenshotUrl);
    assert.equal(parsed.load.ok, true);
    const updatedQueue = JSON.parse(await readFile(queueFile, 'utf8'));
    assert.equal(updatedQueue.sites[queueKey(site)].status, 'published');
    assert.equal(updatedQueue.sites[queueKey(site)].recordId, published.recordId);
    // The screenshot URL serves the same bytes from the upload fixture.
    const img = await fetch(published.screenshotUrl);
    assert.equal(img.status, 200);
    assert.equal(sha(Buffer.from(await img.arrayBuffer())), result.screenshot.sha256);

    // Upload without a signed authorization is refused by Blossom (why the keyless browser step never uploads).
    const unsigned = await fetch(blossomUpload.origin + '/upload', { method: 'PUT', body: result.screenshot.bytes });
    assert.equal(unsigned.status, 401);
  } finally {
    for (const close of closers) { try { await close(); } catch {} }
    await rm(dir, { recursive: true, force: true });
  }
});

test('crawl argument parsing keeps defaults bounded', () => {
  assert.throws(() => parseArgs(['--max-sites', 'abc']), /--max-sites/);
  assert.throws(() => parseArgs(['--time-cap-seconds', '0']), /time-cap/);
  assert.throws(() => parseArgs(['--byte-cap', '10']), /byte-cap/);
  const o = parseArgs(['--dry-run', '--max-sites', '2', '--time-cap-seconds', '60', '--byte-cap', '131072']);
  assert.equal(o.dryRun, true);
  assert.equal(o.maxSites, 2);
  assert.equal(o.timeCapSeconds, 60);
  assert.equal(o.byteCap, 131072);
  assert.equal(o.relay, nsiteCore.RELAYS.sites);
  assert.deepEqual(parseArgs([]).relay, 'wss://relay.nsite.lol');
  // newestManifests keeps one valid manifest per site key and rejects bad signatures.
  const signer = generateSecretKey();
  const ev = finalizeEvent({ kind: 35128, created_at: 10, content: '', tags: [['d', 'x'], ['title', 'X']] }, signer);
  const older = finalizeEvent({ kind: 35128, created_at: 5, content: '', tags: [['d', 'x'], ['title', 'old']] }, signer);
  const out = newestManifests([ev, { ...ev, id: 'f'.repeat(64) }, older]);
  assert.equal(out.events.length, 1);
  assert.equal(out.events[0].id, ev.id);
  assert.equal(out.invalid, 1);
});
