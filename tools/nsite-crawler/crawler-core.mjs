/* Pure logic for the Nsite Index screenshot crawler.
 * No browser, no network, no key. Runs in Node 22+ and in tests.
 * Bounds: only declared files from the manifest's listed Blossom servers,
 * hash-checked, byte-capped per site, public HTTPS only, no cookies. */
import net from 'node:net';
import { createHash } from 'node:crypto';
import nsiteCore from '../../apps/nsite-index/nsite-core.js';

export const RELAYS = nsiteCore.RELAYS;
export const QUEUE_SCHEMA = 'pretend-nsite-crawler.v1';
export const DRAFT_SCHEMA = 'pretend-nsite-crawler-draft.v1';
export const DEFAULT_BYTE_CAP = 262144;
export const MAX_DECLARED_FILES = 200;
export const DEFAULT_RETRY_DAYS = 7;
export const CRAWLER_PUBLIC_BLOSSOM = 'https://blossom.ditto.pub';

function ipv4ToInt(host) {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  let out = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    out = (out * 256) + n;
  }
  return out;
}

function isPrivateIpv4(host) {
  const n = ipv4ToInt(host);
  if (n == null) return false;
  const a = (n >>> 24) & 255, b = (n >>> 16) & 255;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.home.arpa')) return true;
  if (net.isIPv4(h)) return isPrivateIpv4(h);
  if (net.isIPv6(h)) {
    if (h === '::' || h === '::1') return true;
    if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb')) return true;
    const mapped = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIpv4(mapped[1]);
    return true;
  }
  // A single-label host (for example "intranet") is never a public Blossom server.
  if (!h.includes('.')) return true;
  return false;
}

// Returns '' when the URL is allowed, or a short reason string.
export function checkPublicUrl(value, { allowLocal = false } = {}) {
  let u;
  try { u = new URL(String(value || '')); } catch { return 'not a valid URL'; }
  if (u.username || u.password) return 'URL has a username or password';
  if (u.protocol === 'https:') {
    if (u.port && u.port !== '443') return 'non-standard HTTPS port';
    if (isPrivateHost(u.hostname)) {
      if (allowLocal && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return '';
      return 'private or local network address';
    }
    return '';
  }
  if (u.protocol === 'http:' && allowLocal && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return '';
  return 'not an HTTPS address';
}

function tagValue(ev, key) {
  const tags = Array.isArray(ev && ev.tags) ? ev.tags : [];
  for (const t of tags) if (Array.isArray(t) && t[0] === key && t[1] != null) return String(t[1]);
  return '';
}

function cleanPath(value) {
  let p = String(value || '').trim();
  if (!p) return '';
  try { p = decodeURIComponent(p); } catch { return ''; }
  if (p[0] !== '/') return '';
  if (p.length > 300) return '';
  if (p.includes('..') || p.includes('\\') || p.includes('\0') || p.includes('?') || p.includes('#')) return '';
  if (/[\u0000-\u001f]/.test(p)) return '';
  return p;
}

export function declaredFiles(ev) {
  const tags = Array.isArray(ev && ev.tags) ? ev.tags : [];
  const out = [];
  const seen = new Set();
  for (const t of tags) {
    if (!Array.isArray(t) || t[0] !== 'path') continue;
    const path = cleanPath(t[1]);
    const hash = String(t[2] || '').toLowerCase();
    if (!path || !/^[0-9a-f]{64}$/.test(hash)) continue;
    if (seen.has(path)) continue;
    seen.add(path);
    out.push({ path, hash });
    if (out.length >= MAX_DECLARED_FILES) break;
  }
  return out;
}

export function safeServersFor(ev, { allowLocal = false } = {}) {
  const tags = Array.isArray(ev && ev.tags) ? ev.tags : [];
  const out = [];
  for (const t of tags) {
    if (!Array.isArray(t) || t[0] !== 'server' || !t[1]) continue;
    const s = String(t[1]).trim().replace(/\/+$/, '');
    if (checkPublicUrl(s, { allowLocal })) continue;
    if (!out.includes(s)) out.push(s);
    if (out.length >= 8) break;
  }
  return out;
}

export function fingerprintOf(files) {
  const text = files.map((f) => f.hash + ' ' + f.path + '\n').sort().join('');
  return createHash('sha256').update(text).digest('hex');
}

// Normalize a manifest event (already signature-checked by the caller) into a site.
export function siteFromEvent(ev, { allowLocal = false } = {}) {
  if (!ev || (ev.kind !== 15128 && ev.kind !== 35128) || typeof ev.pubkey !== 'string' || !/^[0-9a-f]{64}$/.test(ev.pubkey)) return null;
  if (typeof ev.content !== 'string') return null;
  let meta = null;
  try { meta = JSON.parse(ev.content || '{}'); } catch { meta = null; }
  const d = ev.kind === 35128 ? tagValue(ev, 'd') : '';
  const files = declaredFiles(ev);
  const servers = safeServersFor(ev, { allowLocal });
  const title = (tagValue(ev, 'title') || (meta && typeof meta.title === 'string' ? meta.title : '') || '').slice(0, 160);
  const description = (tagValue(ev, 'description') || (meta && typeof meta.description === 'string' ? meta.description : '') || '').slice(0, 350);
  const fp = files.length ? fingerprintOf(files) : '';
  const retired = tagValue(ev, 'retired') !== '';
  const exp = Number(tagValue(ev, 'expiration') || 0);
  const expired = exp > 0 && exp < Date.now() / 1000;
  return {
    key: ev.pubkey + ':' + d,
    id: ev.id,
    kind: ev.kind,
    pubkey: ev.pubkey,
    d,
    fp,
    title: title || 'Untitled',
    description,
    source: tagValue(ev, 'source'),
    time: Number(ev.created_at) || 0,
    files,
    servers,
    hasIndex: files.some((f) => f.path === '/index.html'),
    unknown: !title && !d && !description,
    unavailable: retired ? 'Retired' : expired ? 'Expired' : ''
  };
}

export function queueKey(site) {
  return String(site.key) + '|' + String(site.fp);
}

export function emptyQueue() {
  return { schema: QUEUE_SCHEMA, updatedAt: null, lastRun: null, sites: {} };
}

export function normalizeQueue(raw) {
  const q = emptyQueue();
  if (!raw || raw.schema !== QUEUE_SCHEMA || typeof raw.sites !== 'object' || !raw.sites) return q;
  q.updatedAt = raw.updatedAt || null;
  q.lastRun = raw.lastRun || null;
  const entries = Object.entries(raw.sites).filter(([, v]) => v && typeof v === 'object').slice(-5000);
  for (const [k, v] of entries) q.sites[k] = v;
  return q;
}

// Pick the next sites for this run, newest first. Sites already reached stay done;
// failed sites are retried after retryDays.
export function pickSites(sites, queueState, { maxSites = 20, now = Date.now(), retryDays = DEFAULT_RETRY_DAYS } = {}) {
  const state = queueState && queueState.sites ? queueState.sites : {};
  const retryMs = retryDays * 86400000;
  const cap = Math.max(0, Math.min(100, Math.floor(Number(maxSites) || 0)));
  const usable = [];
  for (const s of sites || []) {
    if (!s || !s.fp || !s.hasIndex || !s.servers || !s.servers.length || s.unknown || s.unavailable) continue;
    const prev = state[queueKey(s)];
    if (prev) {
      if (prev.status === 'reached' || prev.status === 'published') continue;
      const at = Date.parse(prev.at || '');
      if (Number.isFinite(at) && now - at < retryMs) continue;
    }
    usable.push(s);
  }
  usable.sort((a, b) => (b.time - a.time) || String(a.key).localeCompare(String(b.key)) || String(a.fp).localeCompare(String(b.fp)));
  return usable.slice(0, cap);
}

export function recordQueueEntry(queueState, site, entry) {
  const q = queueState || emptyQueue();
  q.sites[queueKey(site)] = {
    key: site.key,
    fp: site.fp,
    title: site.title,
    at: entry.at || new Date().toISOString(),
    status: entry.status || 'failed',
    reason: entry.reason || '',
    loadOk: entry.loadOk === true,
    screenshot: entry.screenshot || '',
    recordId: entry.recordId || '',
    eventId: site.id,
  };
  q.updatedAt = new Date().toISOString();
  return q;
}

export { nsiteCore };
