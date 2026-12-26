#!/usr/bin/env node
/* Nsite Index crawler — separate signing step (project key only).
 * Holds the one project key from the NSITE_CRAWLER_KEY secret. It uploads the
 * screenshot to blossom.ditto.pub with a NIP-98 upload authorization, signs the
 * crawler record as the index's own observation (kind 30078, #k = nsite-note,
 * same shape as a volunteer note) and publishes it to relay.ditto.pub and
 * nos.lol. It never uses a visitor key and never marks a record as a volunteer. */
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { finalizeEvent, verifyEvent, getPublicKey } from 'nostr-tools/pure';
import { decode as nip19Decode } from 'nostr-tools/nip19';
import {
  RELAYS, DEFAULT_BYTE_CAP, DRAFT_SCHEMA, CRAWLER_PUBLIC_BLOSSOM, nsiteCore, normalizeQueue,
} from './crawler-core.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function parseArgs(argv, defaults = {}) {
  const o = {
    drafts: path.join(HERE, 'out'),
    queue: path.join(HERE, 'queue.json'),
    blossom: CRAWLER_PUBLIC_BLOSSOM,
    relays: RELAYS.notesWrite.slice(),
    dryRun: false,
    ...defaults,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--dry-run') o.dryRun = true;
    else if (a === '--drafts') o.drafts = path.resolve(next());
    else if (a === '--queue') o.queue = path.resolve(next());
    else if (a === '--blossom') o.blossom = String(next()).replace(/\/+$/, '');
    else if (a === '--relays') o.relays = String(next()).split(',').map((x) => x.trim()).filter(Boolean);
    else if (a === '--help' || a === '-h') o.help = true;
    else throw new Error('unknown argument: ' + a);
  }
  if (!o.relays.length) throw new Error('--relays needs at least one relay');
  return o;
}

const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;

// Read the project key from the environment. Never log or echo it.
export function projectKeyFromEnv(env = process.env) {
  const raw = String(env.NSITE_CRAWLER_KEY || '').trim();
  if (!raw) throw new Error('NSITE_CRAWLER_KEY is not set. The sign step needs the project key secret.');
  if (HEX64.test(raw)) return Uint8Array.from(Buffer.from(raw, 'hex'));
  if (HEX128.test(raw)) return Uint8Array.from(Buffer.from(raw, 'hex').subarray(0, 32));
  if (raw.startsWith('nsec1')) {
    const d = nip19Decode(raw);
    if (d && d.type === 'nsec' && d.data instanceof Uint8Array) return d.data;
  }
  throw new Error('NSITE_CRAWLER_KEY is not a 64-character hex key or an nsec key');
}

export async function listDrafts(dir) {
  let names = [];
  try { names = await readdir(dir); } catch (e) { throw new Error('drafts folder not readable: ' + e.message); }
  const out = [];
  for (const name of names.filter((n) => /^draft-[0-9a-f]{64}\.json$/.test(n)).sort()) {
    const draft = JSON.parse(await readFile(path.join(dir, name), 'utf8'));
    if (!draft || draft.schema !== DRAFT_SCHEMA) throw new Error('unexpected draft shape: ' + name);
    draft.__draftFile = path.join(dir, name);
    out.push({ file: name, draft });
  }
  return out;
}

export async function uploadScreenshot({ bytes, mime, sha256 }, { blossom, secretKey, fetchImpl = fetch, ttl = 300 } = {}) {
  const auth = finalizeEvent(nsiteCore.buildUploadAuthTemplate({ sha256, createdAt: Math.floor(Date.now() / 1000), ttl }), secretKey);
  const header = 'Nostr ' + Buffer.from(JSON.stringify(auth), 'utf8').toString('base64');
  const res = await fetchImpl(blossom + '/upload', {
    method: 'PUT',
    headers: { authorization: header, 'content-type': mime, 'x-sha-256': sha256 },
    body: bytes,
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  if (!res.ok) {
    throw new Error('Blossom upload failed: HTTP ' + res.status + (body && body.message ? ' (' + String(body.message).slice(0, 120) + ')' : ''));
  }
  const url = body && typeof body.url === 'string' ? body.url : '';
  const got = body && typeof body.sha256 === 'string' ? body.sha256.toLowerCase() : '';
  if (!url || !/^https?:\/\//.test(url)) throw new Error('Blossom upload returned no image URL');
  if (got && got !== sha256) throw new Error('Blossom returned a different image hash');
  return { url, sha256: got || sha256 };
}

export function publishOne(url, ev, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    let ws;
    let settled = false;
    const timer = setTimeout(() => finish(new Error('relay timed out after ' + Math.round(timeoutMs / 1000) + ' s')), timeoutMs);
    function finish(err, ok) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws && ws.close(); } catch {}
      if (err) reject(err);
      else resolve(ok || '');
    }
    try { ws = new WebSocket(url); } catch (e) { finish(new Error('relay address failed: ' + e.message)); return; }
    ws.onopen = () => { try { ws.send(JSON.stringify(['EVENT', ev])); } catch (e) { finish(new Error('relay send failed: ' + e.message)); } };
    ws.onmessage = (m) => {
      let a;
      try { a = JSON.parse(typeof m.data === 'string' ? m.data : String(m.data)); } catch { return; }
      if (Array.isArray(a) && a[0] === 'OK' && a[1] === ev.id) {
        if (a[2] === true) finish(null, a[3] || 'accepted');
        else finish(new Error('relay refused the record: ' + (a[3] || 'no reason given')));
      }
    };
    ws.onerror = () => finish(new Error('relay connection failed (' + url + ')'));
    ws.onclose = () => { if (!settled) finish(new Error('relay closed before it answered')); };
  });
}

// Publish to every write relay at once; at least one must accept.
export async function publishToRelays(ev, relays, timeoutMs = 12000) {
  const results = await Promise.all(relays.map((url) => publishOne(url, ev, timeoutMs).then(
    (msg) => ({ url, ok: true, msg }),
    (err) => ({ url, ok: false, error: (err && err.message) || String(err) }),
  )));
  const accepted = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);
  if (!accepted.length) throw new Error(results.map((r) => r.url + ' failed: ' + r.error).join('; '));
  return { accepted: accepted.map((r) => r.url), failed };
}

export async function signDraft(draft, { secretKey, blossom, relays, fetchImpl = fetch, timeoutMs = 12000 }) {
  const shot = draft.screenshot || {};
  if (!HEX64.test(shot.sha256 || '') || !shot.file) throw new Error('draft has no valid screenshot');
  const shotPath = path.join(path.dirname(draft.__draftFile || '.'), shot.file);
  const bytes = draft.__bytes || await readFile(shotPath);
  const uploaded = await uploadScreenshot({ bytes, mime: shot.mime || 'image/jpeg', sha256: shot.sha256 }, { blossom, secretKey, fetchImpl });
  const site = draft.site;
  const event = { id: site.id, kind: site.kind, pubkey: site.pubkey };
  const tpl = nsiteCore.buildCrawlerTemplate({
    site: { key: site.key, d: site.d || '', fp: site.fp },
    event,
    page: draft.page || {},
    screenshot: {
      url: uploaded.url, sha256: shot.sha256, w: shot.w, h: shot.h, bytes: shot.bytes, mime: shot.mime || 'image/jpeg',
    },
    loadOk: draft.loadOk === true,
    loadStatus: draft.loadStatus || (draft.loadOk ? 'loaded' : 'failed'),
    loadError: draft.loadError || '',
    filesRead: draft.filesRead || [],
    bytes: draft.bytes || 0,
    ms: draft.ms || 0,
    createdAt: Math.floor(Date.now() / 1000),
  });
  const signed = finalizeEvent(tpl, secretKey);
  if (!verifyEvent(structuredClone(signed))) throw new Error('the signed record did not verify');
  if (!/^[0-9a-f]{64}$/.test(signed.pubkey)) throw new Error('the project key gave an invalid public key');
  const sent = await publishToRelays(signed, relays, timeoutMs);
  return { recordId: signed.id, pubkey: signed.pubkey, createdAt: signed.created_at, screenshotUrl: uploaded.url, accepted: sent.accepted, failed: sent.failed, draft };
}

export async function runSign(opts) {
  const o = { ...parseArgs([], {}), ...opts };
  const report = {
    dryRun: !!o.dryRun, blossom: o.blossom, relays: o.relays, published: [], failed: [],
  };
  const drafts = await listDrafts(o.drafts);
  report.drafts = drafts.length;
  if (o.dryRun) {
    for (const { draft } of drafts) {
      report.published.push({
        dryRun: true, eventId: draft.site && draft.site.id, title: draft.site && draft.site.title,
        screenshot: draft.screenshot && { sha256: draft.screenshot.sha256, bytes: draft.screenshot.bytes, w: draft.screenshot.w, h: draft.screenshot.h },
        loadOk: draft.loadOk === true,
        wouldPublishTo: o.relays,
      });
    }
    return report;
  }
  const secretKey = projectKeyFromEnv(o.env || process.env);
  const pubkey = getPublicKey(secretKey);
  report.crawlerPubkey = pubkey;
  let queue = null;
  try { queue = normalizeQueue(JSON.parse(await readFile(o.queue, 'utf8'))); } catch { queue = null; }
  if (queue) {
    queue.updatedAt = new Date().toISOString();
  }
  for (const { draft } of drafts) {
    const site = draft.site || {};
    try {
      const res = await signDraft(draft, { secretKey, blossom: o.blossom, relays: o.relays, fetchImpl: o.fetchImpl || fetch });
      report.published.push({
        eventId: site.id, title: site.title, recordId: res.recordId, pubkey: res.pubkey,
        screenshotUrl: res.screenshotUrl, accepted: res.accepted, failed: res.failed,
        loadOk: draft.loadOk === true,
      });
      if (queue) {
        const qk = String(site.key) + '|' + String(site.fp);
        if (queue.sites[qk]) {
          queue.sites[qk].status = 'published';
          queue.sites[qk].recordId = res.recordId;
          queue.sites[qk].screenshot = draft.screenshot.sha256;
          queue.sites[qk].publishedAt = new Date().toISOString();
        }
      }
    } catch (e) {
      const reason = String((e && e.message) || e).slice(0, 220);
      report.failed.push({ eventId: site.id, title: site.title, reason });
      if (queue) {
        const qk = String(site.key) + '|' + String(site.fp);
        if (queue.sites[qk]) {
          queue.sites[qk].status = 'failed';
          queue.sites[qk].reason = reason;
        }
      }
    }
  }
  if (queue) {
    queue.updatedAt = new Date().toISOString();
    queue.lastSignedAt = new Date().toISOString();
    await writeFile(o.queue, JSON.stringify(queue, null, 2) + '\n');
  }
  report.counts = { published: report.published.length, failed: report.failed.length, drafts: report.drafts };
  return report;
}

async function main() {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error('ERROR: ' + e.message); process.exit(2); }
  if (o.help) {
    console.log('Usage: node sign.mjs [--drafts DIR] [--queue FILE] [--blossom URL] [--relays URL,URL] [--dry-run]');
    console.log('Set NSITE_CRAWLER_KEY in the environment for a real run. Never pass the key as an argument.');
    return;
  }
  const report = await runSign(o);
  for (const p of report.published) console.log('PUBLISHED ' + JSON.stringify(p));
  for (const f of report.failed) console.log('FAILED ' + JSON.stringify(f));
  console.log('SUMMARY ' + JSON.stringify({
    dryRun: report.dryRun, drafts: report.drafts, published: report.counts ? report.counts.published : report.published.length,
    failed: report.failed.length, blossom: report.blossom, relays: report.relays,
    note: report.dryRun ? 'dry run: nothing uploaded, signed or published' : 'signed by the index crawler project key, never a volunteer or visitor key',
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error('ERROR: ' + String((e && e.message) || e)); process.exit(1); });
}
