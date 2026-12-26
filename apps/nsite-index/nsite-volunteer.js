/* Volunteer tab runtime for the Nsite Index (pass 2: page metadata only, no model).
 * Bounds: only /index.html when it is declared in the site's manifest; fetched
 * from the Blossom servers that manifest lists; a byte cap per site; no links
 * followed; no page scripts run; page text is data, never an instruction.
 * Records are signed with a throwaway key kept in this tab and go to the
 * write relays in Core.RELAYS.notesWrite (or the test relay override).
 * This tab signs only the visitor note, never an nsite manifest. It keeps no cookies.
 * An optional visitor signer can replace signWithThrowaway() later. */
(function () {
  'use strict';
  var Core = window.NsiteCore;
  var App = window.NsiteApp;
  if (!Core || !App) return;

  var relayOverride = (window.NsiteTestConfig && window.NsiteTestConfig.relay) || '';
  var writeRelays = relayOverride ? [relayOverride] : Core.RELAYS.notesWrite.slice();
  var PREFS_KEY = 'nsiteVolPrefs';
  var KEY_STORE = 'nsiteVolKey';
  var IDLE_MS = 60000;
  var DEFAULT_PREFS = { mode: false, idle: true, cap: 262144, target: 'any' };

  var prefs = loadPrefs();
  var state = {
    busy: false,
    last: null,
    totalSites: 0,
    totalBytes: 0,
    lastBytes: 0,
    lastMs: 0,
    done: {},
    failed: {},
    batch: null,
    lastActivity: Date.now(),
    timer: null,
    lastError: ''
  };

  function $(id) { return document.getElementById(id); }
  function loadPrefs() {
    var p = { mode: DEFAULT_PREFS.mode, idle: DEFAULT_PREFS.idle, cap: DEFAULT_PREFS.cap, target: DEFAULT_PREFS.target };
    try {
      var raw = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        p.mode = raw.mode === true;
        p.idle = raw.idle !== false;
        p.cap = Number(raw.cap) || DEFAULT_PREFS.cap;
        p.target = raw.target === 'none' ? 'none' : 'any';
      }
    } catch (e) {}
    if (![65536, 131072, 262144, 524288, 1048576, 2097152].includes(p.cap)) p.cap = DEFAULT_PREFS.cap;
    return p;
  }
  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
  }
  function capLabel(n) {
    if (n >= 1048576) return (n / 1048576) + ' MB';
    return Math.round(n / 1024) + ' KB';
  }
  function bytesLabel(n) {
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return (n / 1024).toFixed(1) + ' KB';
    return n + ' bytes';
  }
  function setStatus(text) {
    var el = $('vollower-status');
    if (el) el.textContent = text || '';
  }
  function hex(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
    return out;
  }
  function fromHex(s) {
    if (!/^[0-9a-f]{64}$/.test(s || '')) return null;
    var out = new Uint8Array(32);
    for (var i = 0; i < 32; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
    return out;
  }
  async function sha256Hex(bytes) {
    var digest = await crypto.subtle.digest('SHA-256', bytes);
    return hex(new Uint8Array(digest));
  }
  function memNow() {
    try {
      if (performance.memory) {
        return {
          used: performance.memory.usedJSHeapSize,
          total: performance.memory.totalJSHeapSize,
          limit: performance.memory.jsHeapSizeLimit
        };
      }
    } catch (e) {}
    return null;
  }

  function hasIndex(ev) {
    return Array.isArray(ev && ev.tags) && ev.tags.some(function (t) {
      return t && t[0] === 'path' && t[1] === '/index.html' && /^[0-9a-f]{64}$/.test(t[2] || '');
    });
  }
  function serversFor(ev) {
    var out = [];
    var allowLocal = Boolean(window.NsiteTestConfig && window.NsiteTestConfig.allowLocalBlossom);
    (ev && ev.tags || []).forEach(function (t) {
      if (!t || t[0] !== 'server' || !t[1]) return;
      var s = String(t[1]).trim().replace(/\/+$/, '');
      try {
        var u = new URL(s);
        var ok = u.protocol === 'https:' || (allowLocal && u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost'));
        if (ok && out.indexOf(s) < 0) out.push(s);
      } catch (e) {}
    });
    return out;
  }
  function queue(ignoreFailed) {
    var cfg = window.NsiteTestConfig || {};
    var notes = App.notes();
    var hid = App.hidden ? App.hidden() : null;
    var out = App.sites().filter(function (s) {
      if (cfg.siteKey && s.key !== cfg.siteKey) return false;
      if (s.unknown || s.unavailable || s.spam) return false;
      if (hid && (hid.sites.indexOf(s.key) >= 0 || (hid.byKey[s.key] && hid.families.indexOf(hid.byKey[s.key]) >= 0))) return false;
      var ev = App.eventFor(s);
      if (!hasIndex(ev)) return false;
      if (!serversFor(ev).length) return false;
      var id = s.key + '|' + s.fp;
      if (state.done[id]) return false;
      if (!ignoreFailed && state.failed[id]) return false;
      var ns = notes.get(s.key) || [];
      if (!cfg.siteKey && ns.some(function (n) { return n.target && n.target.fp === s.fp; })) return false;
      // Target "none": same missing-description test as "Needs a description first".
      if (prefs.target === 'none' && !(Core.siteNeedsDescription && Core.siteNeedsDescription(s, ns))) return false;
      return true;
    });
    // Newest first, with a stable tie-break. No central claim: tabs may overlap.
    out.sort(function (a, b) { return (b.time - a.time) || String(a.key).localeCompare(String(b.key)); });
    return out;
  }
  function totalNotes() {
    var n = 0;
    App.notes().forEach(function (arr) { n += arr.length; });
    return n;
  }
  function updateStats() {
    var all = App.sites();
    var withEvents = 0, withServers = 0;
    all.forEach(function (s) {
      var ev = App.eventFor(s);
      if (hasIndex(ev)) {
        withEvents++;
        if (serversFor(ev).length) withServers++;
      }
    });
    var q = queue().length;
    var seed = $('volseed');
    if (seed) {
      seed.textContent = all.length.toLocaleString() + ' sites loaded · ' + withEvents.toLocaleString() + ' with live file lists' +
        (withEvents > withServers ? ' (' + (withEvents - withServers).toLocaleString() + ' without a listed Blossom server)' : '') +
        ' · ' + q.toLocaleString() + ' waiting in the queue' +
        (prefs.target === 'none' ? ' (only sites with no description yet)' : ' (any site off the queue)') +
        (state.busy ? ' · working…' : '');
    }
    var st = $('volstats');
    if (st) {
      st.textContent = 'Queue: ' + q + ' waiting' + (prefs.target === 'none' ? ' · target: only sites with no description yet' : ' · target: any site off the queue') +
        ' · Scanned in this tab: ' + state.totalSites +
        ' (' + bytesLabel(state.totalBytes) + ') · Volunteer notes loaded: ' + totalNotes();
    }
    var cost = $('volcost');
    if (cost) {
      var base = 'Size cap: ' + capLabel(prefs.cap) + ' per site.';
      if (state.last) {
        var m = state.last.heap1;
        cost.textContent = 'Last site: ' + bytesLabel(state.last.bytes) + ' for /index.html in ' +
          (state.last.ms / 1000).toFixed(2) + ' s (' + state.last.files + ' file read, no model). ' +
          (m ? 'JS heap after: ' + (m.used / 1048576).toFixed(1) + ' MB.' : 'JS heap not reported by this browser.') +
          ' ' + base + ' The tab keeps no page bytes after the scan.';
      } else {
        cost.textContent = 'No site scanned yet in this tab. ' + base + ' Measured cost appears here after the first scan, before you raise the cap.';
      }
    }
  }

  // Keep the throwaway key for this tab only. A returning visitor gets a new identity.
  function throwawayKey() {
    var saved = null;
    try { saved = fromHex(sessionStorage.getItem(KEY_STORE) || ''); } catch (e) {}
    if (saved) return saved;
    var key = App.crypto.generateSecretKey();
    try { sessionStorage.setItem(KEY_STORE, hex(key)); } catch (e) {}
    return key;
  }
  function signWithThrowaway(template) {
    // Optional visitor signer goes here later (for example NIP-07 window.nostr.signEvent).
    // Not built in this pass: every record now uses a throwaway key for this tab.
    return App.crypto.finalizeEvent(template, throwawayKey());
  }

  function fetchCapped(url, cap, timeoutMs) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, timeoutMs);
    return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctl.signal })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status + ' from ' + new URL(url).host);
        var len = Number(res.headers.get('content-length') || 0);
        if (len && len > cap) {
          try { res.body && res.body.cancel(); } catch (e) {}
          throw new Error('file is ' + bytesLabel(len) + ', over the ' + capLabel(cap) + ' cap');
        }
        if (res.body && res.body.getReader) {
          var reader = res.body.getReader();
          var chunks = [];
          var total = 0;
          return (function pump() {
            return reader.read().then(function (r) {
              if (r.done) {
                var out = new Uint8Array(total);
                var off = 0;
                chunks.forEach(function (c) { out.set(c, off); off += c.length; });
                return out;
              }
              total += r.value.length;
              if (total > cap) {
                try { reader.cancel(); } catch (e) {}
                throw new Error('file is over the ' + capLabel(cap) + ' cap');
              }
              chunks.push(r.value);
              return pump();
            });
          })();
        }
        return res.arrayBuffer().then(function (buf) {
          if (buf.byteLength > cap) throw new Error('file is over the ' + capLabel(cap) + ' cap');
          return new Uint8Array(buf);
        });
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') throw new Error('timed out after ' + Math.round(timeoutMs / 1000) + ' s');
        throw err;
      })
      .finally(function () { clearTimeout(timer); });
  }

  function publishOne(url, ev) {
    return new Promise(function (resolve, reject) {
      var ws;
      var settled = false;
      var timer = setTimeout(function () { finish(new Error('relay timed out after 12 s')); }, 12000);
      function finish(err, ok) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { ws && ws.close(); } catch (e) {}
        if (err) reject(err); else resolve(ok || '');
      }
      try { ws = new WebSocket(url); } catch (e) { finish(new Error('relay address failed: ' + e.message)); return; }
      ws.onopen = function () { ws.send(JSON.stringify(['EVENT', ev])); };
      ws.onmessage = function (m) {
        var a;
        try { a = JSON.parse(m.data); } catch (e) { return; }
        if (Array.isArray(a) && a[0] === 'OK' && a[1] === ev.id) {
          if (a[2] === true) finish(null, a[3] || 'accepted');
          else finish(new Error('relay refused the record: ' + (a[3] || 'no reason given')));
        }
      };
      ws.onerror = function () { finish(new Error('relay connection failed (' + url + ')')); };
      ws.onclose = function () { if (!settled) finish(new Error('relay closed before it answered')); };
    });
  }

  // Write to every write relay at once. One relay's policy change must not
  // empty the index; at least one relay has to accept the record.
  async function publish(ev) {
    var results = await Promise.all(writeRelays.map(function (url) {
      return publishOne(url, ev).then(
        function (msg) { return { url: url, ok: true, msg: msg }; },
        function (err) { return { url: url, ok: false, error: err && err.message ? err.message : String(err) }; }
      );
    }));
    var accepted = results.filter(function (r) { return r.ok; });
    var failed = results.filter(function (r) { return !r.ok; });
    if (!accepted.length) {
      throw new Error(results.map(function (r) { return r.url + ' failed: ' + r.error; }).join('; '));
    }
    return { accepted: accepted.map(function (r) { return r.url; }), failed: failed };
  }

  async function scanSite(site) {
    var started = performance.now();
    var heapStart = memNow();
    var ev = App.eventFor(site);
    if (!ev) throw new Error('no live file list loaded; press ↻ Live on Discover first');
    if (!App.crypto.verifyEvent(structuredClone(ev))) throw new Error('the manifest signature did not verify');
    var ptag = (ev.tags || []).find(function (t) { return t && t[0] === 'path' && t[1] === '/index.html'; });
    if (!ptag) throw new Error('the manifest does not declare /index.html');
    var hash = ptag[2];
    var servers = serversFor(ev);
    if (!servers.length) throw new Error('the manifest lists no HTTPS Blossom server');
    var cap = prefs.cap;
    var bytes = null, lastErr = null;
    for (var i = 0; i < servers.length && !bytes; i++) {
      try {
        var arr = await fetchCapped(servers[i] + '/' + hash, cap, 15000);
        var got = await sha256Hex(arr);
        if (got !== hash) throw new Error('hash mismatch from ' + new URL(servers[i]).host);
        bytes = arr;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!bytes) throw lastErr || new Error('no listed Blossom server returned /index.html');
    var html = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    var page = Core.extractDescription(html);
    if (!page.description) throw new Error('the page gave no usable title or text');
    var ms = performance.now() - started;
    var tpl = Core.buildNoteTemplate({ site: site, event: ev, page: page, bytes: bytes.length, ms: ms });
    var signed = signWithThrowaway(tpl);
    if (!App.crypto.verifyEvent(structuredClone(signed))) throw new Error('the record signature did not verify');
    // Keep the read + parse cost even if the relay refuses the record later.
    state.lastAttempt = {
      key: site.key, title: page.title, description: page.description, source: page.descriptionSource,
      bytes: bytes.length, ms: Math.round(ms), files: 1, heapStart: heapStart, heap1: memNow(),
      eventId: signed.id, pubkey: signed.pubkey, createdAt: signed.created_at,
      phase: 'signed, waiting for the relay'
    };
    var sent = await publish(signed);
    App.note(signed);
    var heapEnd = memNow();
    state.done[site.key + '|' + site.fp] = true;
    state.totalSites++;
    state.totalBytes += bytes.length;
    state.lastBytes = bytes.length;
    state.lastMs = Math.round(ms);
    state.last = {
      key: site.key,
      title: page.title,
      description: page.description,
      source: page.descriptionSource,
      bytes: bytes.length,
      ms: Math.round(ms),
      files: 1,
      heapStart: heapStart,
      heap1: heapEnd,
      eventId: signed.id,
      pubkey: signed.pubkey,
      createdAt: signed.created_at,
      accepted: sent.accepted,
      failed: sent.failed
    };
    // Drop the page bytes as soon as the small record is built.
    bytes = null;
    return state.last;
  }

  function isIdle() {
    return document.hidden || (Date.now() - state.lastActivity > IDLE_MS);
  }
  function paused() {
    return prefs.mode && prefs.idle && isIdle();
  }
  function schedule(delay) {
    clearTimeout(state.timer);
    state.timer = null;
    if (!prefs.mode || state.busy) return;
    if (paused()) { setStatus('Paused: tab hidden or idle. Move the pointer or return to continue.'); return; }
    if (state.batch && (Date.now() >= state.batch.until || state.batch.left <= 0)) state.batch = null;
    state.timer = setTimeout(function () {
      if (!prefs.mode || state.busy) return;
      if (paused()) { setStatus('Paused: tab hidden or idle. Move the pointer or return to continue.'); return; }
      if (state.batch) {
        state.batch.left--;
        if (state.batch.left <= 0 || Date.now() >= state.batch.until) state.batch = null;
      }
      runNext(true);
    }, delay == null ? 700 : delay);
  }

  async function runNext(auto) {
    if (state.busy) return;
    var q = queue();
    if (!q.length) {
      updateStats();
      if (!auto) setStatus(state.last ? 'Queue is empty for this pass.' : 'Queue is empty. Press ↻ Live on Discover to load live file lists and server lists.');
      return;
    }
    var site = q[0];
    state.busy = true;
    state.lastError = '';
    setStatus('Reading /index.html of ' + site.title + '…');
    updateStats();
    try {
      var r = await scanSite(site);
      var hosts = function (urls) { return (urls || []).map(function (u) { return u.replace(/^wss?:\/\//, ''); }).join(' + '); };
      var warn = (r.failed && r.failed.length) ? ' (' + r.failed.map(function (f) { return f.url.replace(/^wss?:\/\//, '') + ' failed: ' + f.error; }).join('; ') + ')' : '';
      setStatus('Indexed “' + site.title + '” · ' + bytesLabel(r.bytes) + ' in ' + (r.ms / 1000).toFixed(2) + ' s · ' +
        (r.source || 'page text') + ' · record ' + r.eventId.slice(0, 12) + '… sent to ' + hosts(r.accepted) + warn);
    } catch (e) {
      var id = site.key + '|' + site.fp;
      state.failed[id] = true;
      state.lastError = e && e.message ? e.message : String(e);
      setStatus('Could not index “' + site.title + '”: ' + state.lastError);
    } finally {
      state.busy = false;
      updateStats();
      if (prefs.mode) schedule(800);
    }
  }

  function syncControls() {
    var mode = $('volmode'), idle = $('volidle'), cap = $('volcap'), target = $('voltarget');
    if (mode) mode.checked = prefs.mode;
    if (idle) idle.checked = prefs.idle;
    if (cap) cap.value = String(prefs.cap);
    if (target) target.value = prefs.target;
  }
  function targetChanged() {
    prefs.target = $('voltarget').value === 'none' ? 'none' : 'any';
    savePrefs();
    updateStats();
    if (prefs.mode && !state.busy) { state.lastActivity = Date.now(); schedule(100); }
  }
  function modeChanged() {
    prefs.mode = $('volmode').checked;
    if (!prefs.mode) { state.batch = null; clearTimeout(state.timer); state.timer = null; setStatus('Volunteer mode is off.'); }
    savePrefs();
    updateStats();
    if (prefs.mode) { state.lastActivity = Date.now(); setStatus('Volunteer mode is on. Looking for the next site…'); schedule(100); }
  }
  function idleChanged() {
    prefs.idle = $('volidle').checked;
    savePrefs();
    if (prefs.mode) { state.lastActivity = Date.now(); schedule(100); }
    updateStats();
  }
  function capChanged() {
    prefs.cap = Number($('volcap').value) || DEFAULT_PREFS.cap;
    savePrefs();
    updateStats();
  }
  function activity() {
    state.lastActivity = Date.now();
    if (paused()) { setStatus('Volunteer mode is on. Looking for the next site…'); }
    if (prefs.mode && !state.busy && !state.timer) schedule(300);
  }

  function init() {
    if (!$('volpane')) return;
    syncControls();
    $('volquick').addEventListener('click', function () {
      state.batch = null;
      clearTimeout(state.timer);
      state.timer = null;
      runNext(false);
    });
    $('volsite').addEventListener('click', function () {
      if (!prefs.mode) { setStatus('Turn on Volunteer mode first. Site Scan keeps going while it is on.'); return; }
      state.batch = { left: 5, until: Date.now() + 60000 };
      state.lastActivity = Date.now();
      setStatus('Site Scan: up to 5 sites or 60 seconds.');
      clearTimeout(state.timer);
      state.timer = null;
      runNext(true);
    });
    $('volcont').addEventListener('click', function () {
      if (!prefs.mode) {
        prefs.mode = true;
        syncControls();
        savePrefs();
        state.lastActivity = Date.now();
        setStatus('Volunteer mode is on. Looking for the next site…');
        schedule(100);
        updateStats();
      } else {
        state.lastActivity = Date.now();
        setStatus('Volunteer mode is on. Looking for the next site…');
        schedule(100);
      }
    });
    $('volmode').addEventListener('change', modeChanged);
    $('volidle').addEventListener('change', idleChanged);
    $('volcap').addEventListener('change', capChanged);
    if ($('voltarget')) $('voltarget').addEventListener('change', targetChanged);
    window.NsiteVolRefresh = updateStats;
    ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(function (evt) {
      window.addEventListener(evt, activity, { passive: true });
    });
    document.addEventListener('visibilitychange', function () {
      state.lastActivity = Date.now();
      if (!document.hidden && prefs.mode && !state.busy && !state.timer) schedule(100);
    });
    // Refresh the volunteer header when switching to the tab.
    var tabBtn = $('volunteer');
    if (tabBtn) tabBtn.addEventListener('click', function () { syncControls(); updateStats(); });
    updateStats();
    if (window.NsiteTestConfig) {
      window.NsiteVolDebug = {
        state: state,
        prefs: prefs,
        queue: function () { return queue().map(function (s) { return { key: s.key, title: s.title }; }); },
        scanSite: function (key) {
          var s = App.sites().find(function (x) { return x.key === key; });
          if (!s) return Promise.reject(new Error('site not loaded: ' + key));
          if (state.busy) return Promise.reject(new Error('already busy'));
          state.busy = true;
          return scanSite(s).then(function (r) { state.busy = false; updateStats(); return r; }, function (e) { state.busy = false; state.lastError = e.message; updateStats(); throw e; });
        }
      };
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
