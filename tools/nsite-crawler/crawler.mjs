/* Crawler browser: loads one site's declared files from the manifest's listed
 * Blossom servers to a throwaway loopback server, renders it in a keyless
 * headless context with no signer, and takes one fixed-size screenshot.
 * Every request that is not a declared file on that loopback origin is aborted.
 * No cookies, popups, downloads, permissions or external network; no key here. */
import http from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import nsiteCore from '../../apps/nsite-index/nsite-core.js';
import { declaredFiles, safeServersFor, checkPublicUrl, DEFAULT_BYTE_CAP } from './crawler-core.mjs';

export const VIEWPORT = { width: 390, height: 844 };

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.xml': 'application/xml',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

export function mimeForPath(path) {
  const p = String(path || '').toLowerCase();
  const dot = p.lastIndexOf('.');
  return (dot >= 0 && MIME[p.slice(dot)]) || 'application/octet-stream';
}

function bytesLabel(n) {
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
  if (n >= 1024) return (n / 1024).toFixed(1) + ' KB';
  return n + ' bytes';
}

async function readCapped(res, cap) {
  const len = Number(res.headers.get('content-length') || 0);
  if (len && len > cap) {
    try { res.body && res.body.cancel(); } catch {}
    throw new Error('file is ' + bytesLabel(len) + ', over the remaining ' + bytesLabel(cap) + ' cap');
  }
  if (!res.body || !res.body.getReader) {
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length > cap) throw new Error('file is over the ' + bytesLabel(cap) + ' cap');
    return buf;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    total += r.value.length;
    if (total > cap) {
      try { reader.cancel(); } catch {}
      throw new Error('file is over the ' + bytesLabel(cap) + ' cap');
    }
    chunks.push(r.value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

// Fetch every declared file from the manifest's listed Blossom servers only.
// Each file hash is checked. Total bytes for the site may not pass byteCap.
export async function fetchDeclaredFiles(manifest, {
  byteCap = DEFAULT_BYTE_CAP, timeoutMs = 8000, fetchImpl = fetch, allowLocal = false,
} = {}) {
  const files = declaredFiles(manifest);
  const servers = safeServersFor(manifest, { allowLocal });
  if (!files.length) throw new Error('the manifest declares no readable files');
  if (!servers.length) throw new Error('the manifest lists no allowed Blossom server');
  const byPath = new Map();
  const byHash = new Map();
  let bytesTotal = 0;
  for (const file of files) {
    if (byHash.has(file.hash)) {
      byPath.set(file.path, { path: file.path, hash: file.hash, bytes: byHash.get(file.hash), mime: mimeForPath(file.path) });
      continue;
    }
    if (bytesTotal >= byteCap) throw new Error('declared files pass the ' + bytesLabel(byteCap) + ' byte cap per site');
    const remaining = byteCap - bytesTotal;
    let bytes = null, lastErr = null;
    for (const server of servers) {
      if (checkPublicUrl(server, { allowLocal })) continue;
      let res;
      try {
        res = await fetchImpl(server + '/' + file.hash, {
          method: 'GET', redirect: 'error', credentials: 'omit',
          headers: { accept: '*/*' }, signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (e) {
        lastErr = new Error('could not fetch ' + file.path + ' from ' + new URL(server).host + ': ' + (e.message || e.name));
        continue;
      }
      if (!res.ok) {
        try { res.body && res.body.cancel(); } catch {}
        lastErr = new Error('HTTP ' + res.status + ' from ' + new URL(server).host + ' for ' + file.path);
        continue;
      }
      try {
        const arr = await readCapped(res, remaining);
        const got = createHash('sha256').update(arr).digest('hex');
        if (got !== file.hash) throw new Error('hash mismatch from ' + new URL(server).host + ' for ' + file.path);
        bytes = arr;
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!bytes) throw lastErr || new Error('no listed Blossom server returned ' + file.path);
    bytesTotal += bytes.length;
    byHash.set(file.hash, bytes);
    byPath.set(file.path, { path: file.path, hash: file.hash, bytes, mime: mimeForPath(file.path) });
  }
  return {
    files: [...byPath.values()].map((f) => ({ path: f.path, hash: f.hash, bytes: f.bytes.length })),
    byPath,
    bytesTotal,
    servers,
  };
}

// Throwaway loopback server: only declared paths are answered; nothing else.
export async function serveLocal(fetched) {
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'content-type': 'text/plain' });
      res.end('method not allowed');
      return;
    }
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch { path = ''; }
    if (path === '/') path = '/index.html';
    const entry = fetched.byPath.get(path);
    if (!entry) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not a declared file');
      return;
    }
    res.writeHead(200, {
      'content-type': entry.mime,
      'content-length': entry.bytes.length,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    if (req.method === 'HEAD') res.end();
    else res.end(Buffer.from(entry.bytes));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  return {
    origin,
    close: () => new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(() => resolve());
    }),
  };
}

export async function launchCrawlerBrowser(opts = {}) {
  const { chromium } = await import('playwright');
  return chromium.launch({
    headless: true,
    executablePath: opts.executablePath || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--disable-extensions'],
    env: opts.env || process.env,
  });
}

// Crawl one site. No key, no signer, no cookies kept after the context closes.
export async function crawlSite(manifest, opts = {}) {
  const {
    browser, byteCap = DEFAULT_BYTE_CAP, fetchTimeoutMs = 8000, navTimeoutMs = 8000,
    fetchImpl = fetch, allowLocal = false, viewport = VIEWPORT, settleMs = 400,
    screenshotType = 'jpeg', quality = 60,
  } = opts;
  if (!browser) throw new Error('a browser is required');
  const started = Date.now();
  const fetched = await fetchDeclaredFiles(manifest, { byteCap, timeoutMs: fetchTimeoutMs, fetchImpl, allowLocal });
  const local = await serveLocal(fetched);
  const result = {
    page: { title: '', description: '', descriptionSource: '', headings: [] },
    loadOk: false,
    loadStatus: 'failed',
    loadError: '',
    filesRead: fetched.files.map((f) => f.path),
    bytes: fetched.bytesTotal,
    ms: 0,
    blocked: [],
    screenshot: null,
  };
  const allowedPaths = new Set(fetched.byPath.keys());
  let context;
  try {
    context = await browser.newContext({
      viewport, deviceScaleFactor: 1, serviceWorkers: 'block', acceptDownloads: false,
      locale: 'en-US', timezoneId: 'UTC',
    });
    await context.addInitScript(() => {
      const deny = () => { throw new Error('blocked by the index crawler'); };
      try { window.WebSocket = deny; } catch {}
      try { window.EventSource = deny; } catch {}
      try { navigator.sendBeacon = () => false; } catch {}
    });
    const page = await context.newPage();
    context.on('page', (p) => {
      if (p !== page) { result.blocked.push('popup'); p.close().catch(() => {}); }
    });
    page.on('download', (d) => { result.blocked.push('download'); d.cancel().catch(() => {}); });
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    await page.route('**/*', (route) => {
      const req = route.request();
      const url = req.url();
      if (url === local.origin || url.startsWith(local.origin + '/')) {
        let pathname = '';
        try { pathname = decodeURIComponent(new URL(url).pathname); } catch {}
        if (pathname === '/') pathname = '/index.html';
        if (allowedPaths.has(pathname)) return route.continue();
      }
      result.blocked.push(url.slice(0, 160));
      return route.abort();
    });
    try {
      const resp = await page.goto(local.origin + '/index.html', { waitUntil: 'load', timeout: navTimeoutMs });
      if (!resp || !resp.ok()) throw new Error('HTTP ' + (resp ? resp.status() : 'no response'));
      if (settleMs) await page.waitForTimeout(settleMs);
      const html = await page.evaluate(() => document.documentElement.outerHTML);
      result.page = nsiteCore.extractDescription(html);
      result.loadOk = true;
      result.loadStatus = 'loaded';
    } catch (e) {
      result.loadStatus = 'failed';
      result.loadError = String((e && e.message) || e).slice(0, 200);
    }
    try {
      const buf = Buffer.from(await page.screenshot({
        type: screenshotType, animations: 'disabled', caret: 'hide', timeout: 15000,
        ...(screenshotType === 'jpeg' ? { quality } : {}),
      }));
      result.screenshot = {
        bytes: buf,
        sha256: createHash('sha256').update(buf).digest('hex'),
        w: viewport.width,
        h: viewport.height,
        mime: screenshotType === 'jpeg' ? 'image/jpeg' : 'image/png',
        ext: screenshotType === 'jpeg' ? 'jpg' : 'png',
      };
    } catch (e) {
      if (result.loadOk) {
        result.loadOk = false;
        result.loadStatus = 'failed';
        result.loadError = ('screenshot failed: ' + String((e && e.message) || e)).slice(0, 200);
      }
    }
  } finally {
    try { await context?.close(); } catch {}
    await local.close();
  }
  result.ms = Date.now() - started;
  return result;
}
