#!/usr/bin/env node
/* Nsite Index crawler — browser step (no key, no signer).
 * Reads site manifests from the site relay, picks the next bounded batch from
 * the committed queue file, renders each site from its declared Blossom files,
 * takes one fixed-size screenshot and writes a draft record it wants to publish.
 * In --dry-run it only reports what it would do; nothing is written or uploaded.
 * Signing and publishing happen in the separate sign.mjs step. */
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { verifyEvent } from 'nostr-tools/pure';
import {
  RELAYS, DEFAULT_BYTE_CAP, DRAFT_SCHEMA, emptyQueue, normalizeQueue, pickSites,
  recordQueueEntry, siteFromEvent, queueKey,
} from './crawler-core.mjs';
import { crawlSite, launchCrawlerBrowser, VIEWPORT } from './crawler.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULTS = {
  relay: RELAYS.sites,
  queue: path.join(HERE, 'queue.json'),
  out: path.join(HERE, 'out'),
  maxSites: 20,
  timeCapSeconds: 600,
  byteCap: DEFAULT_BYTE_CAP,
  fetchTimeoutMs: 8000,
  navTimeoutMs: 8000,
  relayTimeoutMs: 30000,
  dryRun: false,
  allowLocalBlossom: false,
};

export function parseArgs(argv, defaults = DEFAULTS) {
  const o = { ...defaults };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--dry-run') o.dryRun = true;
    else if (a === '--allow-local-blossom') o.allowLocalBlossom = true;
    else if (a === '--relay') o.relay = next();
    else if (a === '--queue') o.queue = path.resolve(next());
    else if (a === '--out') o.out = path.resolve(next());
    else if (a === '--max-sites') o.maxSites = Number(next());
    else if (a === '--time-cap-seconds') o.timeCapSeconds = Number(next());
    else if (a === '--byte-cap') o.byteCap = Number(next());
    else if (a === '--fetch-timeout-ms') o.fetchTimeoutMs = Number(next());
    else if (a === '--nav-timeout-ms') o.navTimeoutMs = Number(next());
    else if (a === '--relay-timeout-ms') o.relayTimeoutMs = Number(next());
    else if (a === '--help' || a === '-h') { o.help = true; }
    else throw new Error('unknown argument: ' + a);
  }
  if (!Number.isFinite(o.maxSites) || o.maxSites < 0) throw new Error('--max-sites must be a number');
  if (!Number.isFinite(o.timeCapSeconds) || o.timeCapSeconds <= 0) throw new Error('--time-cap-seconds must be positive');
  if (!Number.isFinite(o.byteCap) || o.byteCap < 1024) throw new Error('--byte-cap must be at least 1024');
  return o;
}

// Query the site relay for manifests. Read-only: no signer, no EVENT sent.
export function fetchManifests(relayUrl, { timeoutMs = 30000, maxEvents = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    let ws;
    let done = false;
    const events = [];
    const timer = setTimeout(() => finish(new Error('relay query timed out after ' + Math.round(timeoutMs / 1000) + ' s')), timeoutMs);
    function finish(err) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { ws && ws.close(); } catch {}
      if (err) reject(err);
      else resolve(events);
    }
    try { ws = new WebSocket(relayUrl); } catch (e) { finish(new Error('relay address failed: ' + e.message)); return; }
    ws.onopen = () => {
      try { ws.send(JSON.stringify(['REQ', 'crawl-sites', { kinds: [15128, 35128] }])); }
      catch (e) { finish(new Error('relay request failed: ' + e.message)); }
    };
    ws.onmessage = (m) => {
      let a;
      try { a = JSON.parse(typeof m.data === 'string' ? m.data : String(m.data)); } catch { return; }
      if (!Array.isArray(a) || a[1] !== 'crawl-sites') return;
      if (a[0] === 'EVENT' && a[2]) {
        events.push(a[2]);
        if (events.length >= maxEvents) finish();
      } else if (a[0] === 'EOSE') {
        finish();
      } else if (a[0] === 'CLOSED') {
        finish(new Error('relay closed the query: ' + (a[2] || 'no reason given')));
      }
    };
    ws.onerror = () => finish(new Error('relay connection failed (' + relayUrl + ')'));
    ws.onclose = () => { if (!done) finish(new Error('relay closed before end of stored events')); };
  });
}

// Keep one newest signature-checked manifest per site key.
export function newestManifests(rawEvents) {
  const byKey = new Map();
  let invalid = 0;
  for (const ev of rawEvents) {
    if (!ev || (ev.kind !== 15128 && ev.kind !== 35128)) { invalid++; continue; }
    let ok = false;
    try { ok = verifyEvent(structuredClone(ev)); } catch { ok = false; }
    if (!ok) { invalid++; continue; }
    const d = ev.kind === 35128 ? ((ev.tags || []).find((t) => t[0] === 'd') || [])[1] || '' : '';
    const key = ev.pubkey + ':' + d;
    const old = byKey.get(key);
    if (!old || ev.created_at > old.created_at || (ev.created_at === old.created_at && ev.id > old.id)) byKey.set(key, ev);
  }
  return { events: [...byKey.values()], invalid };
}

export async function loadQueue(file) {
  try {
    const raw = JSON.parse(await readFile(file, 'utf8'));
    return normalizeQueue(raw);
  } catch (e) {
    if (e && e.code === 'ENOENT') return emptyQueue();
    throw new Error('queue file is not readable: ' + e.message);
  }
}

export async function runCrawl(opts) {
  const o = { ...DEFAULTS, ...opts };
  const started = Date.now();
  const timeCapMs = o.timeCapSeconds * 1000;
  const report = {
    dryRun: !!o.dryRun, relay: o.relay, startedAt: new Date(started).toISOString(),
    caps: { maxSites: o.maxSites, timeCapSeconds: o.timeCapSeconds, byteCap: o.byteCap, oneScreenshotEach: true },
    catalog: { manifests: 0, invalid: 0, usable: 0 }, reached: [], failed: [], cappedBy: null,
  };
  const raw = await fetchManifests(o.relay, { timeoutMs: o.relayTimeoutMs });
  const { events, invalid } = newestManifests(raw);
  report.catalog.manifests = events.length;
  report.catalog.invalid = invalid;
  const sites = [];
  const eventFor = new Map();
  for (const ev of events) {
    const s = siteFromEvent(ev, { allowLocal: o.allowLocalBlossom });
    if (!s) continue;
    sites.push({ site: s, event: ev });
    eventFor.set(queueKey(s), ev);
  }
  report.catalog.usable = sites.filter(({ site }) => site.fp && site.hasIndex && site.servers.length && !site.unknown && !site.unavailable).length;
  const queue = await loadQueue(o.queue);
  const eligible = pickSites(sites.map((x) => x.site), queue, { maxSites: 100000, now: started });
  const picked = eligible.slice(0, Math.min(100, Math.max(0, Math.floor(o.maxSites))));
  report.catalog.queueEligible = eligible.length;
  report.catalog.picked = picked.length;
  if (o.dryRun) report.catalog.waiting = picked.length;

  if (!o.dryRun) {
    await rm(o.out, { recursive: true, force: true });
    await mkdir(o.out, { recursive: true });
  }

  let browser = null;
  try {
    for (const site of picked) {
      if (Date.now() - started >= timeCapMs) { report.cappedBy = 'time'; break; }
      if (report.reached.length + report.failed.length >= o.maxSites) { report.cappedBy = 'count'; break; }
      const entry = { site: site.key, fp: site.fp, title: site.title, eventId: site.id };
      let result;
      try {
        if (!browser) browser = await launchCrawlerBrowser({ executablePath: o.executablePath, env: o.browserEnv });
        result = await crawlSite(eventFor.get(queueKey(site)), {
          browser,
          byteCap: o.byteCap,
          fetchTimeoutMs: o.fetchTimeoutMs,
          navTimeoutMs: o.navTimeoutMs,
          fetchImpl: o.fetchImpl || fetch,
          allowLocal: o.allowLocalBlossom,
          viewport: VIEWPORT,
        });
      } catch (e) {
        const reason = String((e && e.message) || e).slice(0, 200);
        report.failed.push({ ...entry, reason });
        if (!o.dryRun) recordQueueEntry(queue, site, { status: 'failed', reason, at: new Date().toISOString() });
        continue;
      }
      const shot = result.screenshot;
      const line = {
        ...entry,
        status: result.loadOk ? 'reached' : 'failed',
        loadOk: result.loadOk,
        loadStatus: result.loadStatus,
        loadError: result.loadError || '',
        files: result.filesRead.length,
        bytes: result.bytes,
        ms: result.ms,
        blocked: result.blocked.length,
        screenshot: shot ? { sha256: shot.sha256, w: shot.w, h: shot.h, bytes: shot.bytes.length, mime: shot.mime } : null,
        description: result.page.description ? result.page.description.slice(0, 120) : '',
      };
      if (!shot) {
        report.failed.push({ ...entry, reason: result.loadError || 'no screenshot taken', loadOk: false, ms: result.ms });
        if (!o.dryRun) recordQueueEntry(queue, site, { status: 'failed', reason: result.loadError || 'no screenshot taken', loadOk: false, at: new Date().toISOString() });
        continue;
      }
      report.reached.push(line);
      if (!o.dryRun) {
        const shotName = 'shot-' + shot.sha256 + '.' + shot.ext;
        await writeFile(path.join(o.out, shotName), shot.bytes);
        const draft = {
          schema: DRAFT_SCHEMA,
          createdAt: new Date().toISOString(),
          site: { key: site.key, id: site.id, kind: site.kind, pubkey: site.pubkey, d: site.d, fp: site.fp, title: site.title, description: site.description },
          page: result.page,
          loadOk: result.loadOk,
          loadStatus: result.loadStatus,
          loadError: result.loadError || '',
          filesRead: result.filesRead,
          bytes: result.bytes,
          ms: result.ms,
          blocked: result.blocked.length,
          screenshot: { file: shotName, mime: shot.mime, sha256: shot.sha256, bytes: shot.bytes.length, w: shot.w, h: shot.h },
        };
        await writeFile(path.join(o.out, 'draft-' + site.id + '.json'), JSON.stringify(draft, null, 2) + '\n');
        recordQueueEntry(queue, site, {
          status: 'reached', loadOk: result.loadOk, reason: result.loadOk ? '' : result.loadError,
          screenshot: shot.sha256, at: new Date().toISOString(),
        });
      }
    }
  } finally {
    try { await browser?.close(); } catch {}
  }
  report.finishedAt = new Date().toISOString();
  report.ms = Date.now() - started;
  report.counts = { picked: picked.length, reached: report.reached.length, failed: report.failed.length };
  if (!o.dryRun) {
    queue.lastRun = {
      at: report.finishedAt, dryRun: false, reached: report.counts.reached, failed: report.counts.failed,
      cappedBy: report.cappedBy, ms: report.ms,
    };
    await writeFile(o.queue, JSON.stringify(queue, null, 2) + '\n');
    await writeFile(path.join(o.out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  }
  return report;
}

async function main() {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error('ERROR: ' + e.message); process.exit(2); }
  if (o.help) {
    console.log('Usage: node crawl.mjs [--dry-run] [--max-sites N] [--time-cap-seconds N] [--byte-cap N] [--relay URL] [--queue FILE] [--out DIR]');
    return;
  }
  const report = await runCrawl(o);
  for (const r of report.reached) {
    console.log('REACHED ' + JSON.stringify(r));
  }
  for (const f of report.failed) {
    console.log('FAILED ' + JSON.stringify(f));
  }
  console.log('SUMMARY ' + JSON.stringify({
    dryRun: report.dryRun, picked: report.counts.picked, reached: report.counts.reached, failed: report.counts.failed,
    cappedBy: report.cappedBy, ms: report.ms, catalog: report.catalog,
    note: report.dryRun ? 'dry run: nothing uploaded, signed, published or committed' : 'drafts written for the separate sign step',
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error('ERROR: ' + ((e && e.stack) || e)); process.exit(1); });
}
