/* Plain logic for the Nsite Index family grouping and volunteer notes.
 * Runs in the browser (window.NsiteCore) and in Node tests (module.exports).
 * No network, DOM, or colour values live here. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NsiteCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RELAYS = {
    sites: 'wss://relay.nsite.lol',
    notesWrite: ['wss://relay.ditto.pub', 'wss://nos.lol'],
    notesRead: ['wss://relay.ditto.pub', 'wss://nos.lol']
  };
  var RECORD_KIND = 30078;
  var NOTE_MARK = 'nsite-note';
  var RUNTIME = 'pretend-nsite-runtime/1';
  var VOLUNTEER_MARK = 'written by a volunteer';
  var VOLUNTEER_LABEL = 'by a volunteer';
  var CRAWLER_MARK = 'observation by the index crawler';
  var CRAWLER_RUNTIME = 'pretend-index-crawler/1';
  var CRAWLER_LABEL = 'by the index crawler';
  // Public identity of the index's own crawler observations (the project key).
  var CRAWLER_NPUB = 'npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt';

  var GENERIC_TITLES = {
    '': 1, 'untitled': 1, 'untitled site': 1, 'home': 1, 'homepage': 1, 'home page': 1,
    'index': 1, 'site': 1, 'my site': 1, 'new site': 1, 'website': 1, 'web site': 1,
    'test': 1, 'test site': 1, 'hello': 1, 'hello world': 1, 'welcome': 1, 'demo': 1,
    'my website': 1, 'my web site': 1
  };

  function tidy(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function pkOf(site) {
    return (site && (site.pubkey || site.pk)) || '';
  }

  function isGenericTitle(base) {
    return Object.prototype.hasOwnProperty.call(GENERIC_TITLES, base);
  }

  // Strip a trailing version marker: pr-846, v2, version 3, rev 4, "Site 12".
  // A title that is only a marker (pr-846) returns base '' with a stem.
  function stripVersionSuffix(raw) {
    var title = tidy(raw);
    var lower = title.toLowerCase();
    var only = title.match(/^(pr|pull request)[\s#-]*\d+$/i);
    if (only) {
      var stem = title.replace(/\d+$/, '');
      return { base: '', hadVersion: true, stem: stem, versionOnly: true };
    }
    var m = title.match(/^(.*?)[\s(\[{:._-]*(?:(?:pr|pull request)[\s#-]*|v(?:er(?:sion)?)?\.?\s*|rev(?:ision)?\.?\s*|r\d+|#)?\d+(?:\.\d+)*[\s)\]}:._-]*$/i);
    if (m) {
      var base = m[1].replace(/[\s(\[{:._|·–—-]+$/, '').trim();
      if (base) {
        return { base: base.toLowerCase(), hadVersion: true, stem: null, versionOnly: false };
      }
    }
    return { base: lower, hadVersion: false, stem: null, versionOnly: false };
  }

  function displayTitle(title) {
    var info = stripVersionSuffix(title);
    if (info.versionOnly) return (info.stem || '') + '###';
    if (info.hadVersion && info.base) {
      var title2 = tidy(title);
      var m = title2.match(/^(.*?)[\s(\[{:._-]*(?:(?:pr|pull request)[\s#-]*|v(?:er(?:sion)?)?\.?\s*|rev(?:ision)?\.?\s*|r\d+|#)?\d+(?:\.\d+)*[\s)\]}:._-]*$/i);
      if (m && m[1]) return m[1].replace(/[\s(\[{:._|·–—-]+$/, '').trim();
    }
    return tidy(title);
  }

  function sourceKey(value) {
    var s = tidy(value).toLowerCase();
    if (!/^(https?:\/\/|nostr:)/.test(s)) return '';
    return s.replace(/\/+$/, '');
  }

  function shotKey(site) {
    var s = tidy(site && (site.shot || site.shotHash || site.screenshot)).toLowerCase();
    return /^[0-9a-f]{64}$/.test(s) ? s : '';
  }

  function familyTitleKey(info) {
    return info && !info.versionOnly && info.base && !isGenericTitle(info.base) ? info.base : '';
  }

  // The screenshot hash only links versions that already share a family title,
  // a fingerprint, or a declared source. A picture alone never merges sites.
  function sharesAnchor(a, ia, b, ib) {
    if (pkOf(a) && pkOf(a) === pkOf(b) && ia.versionOnly && ib.versionOnly) return true;
    var ta = familyTitleKey(ia), tb = familyTitleKey(ib);
    if (ta && ta === tb) return true;
    var fa = tidy(a.fp).toLowerCase(), fb = tidy(b.fp).toLowerCase();
    if (fa && fa === fb) return true;
    var sa = sourceKey(a.source), sb = sourceKey(b.source);
    if (sa && sa === sb) return true;
    return false;
  }

  // Group site records into families. Returns { families, bySiteKey }.
  // Rules: same fingerprint, same declared source, same cleaned non-generic title
  // across makers, or the same maker's version-only labels (pr-###).
  function buildFamilies(sites) {
    var list = Array.isArray(sites) ? sites.filter(Boolean) : [];
    var n = list.length;
    var parent = [];
    var i;
    for (i = 0; i < n; i++) parent.push(i);
    function find(x) {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    }
    function union(a, b) {
      var ra = find(a), rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    }
    var infos = [];
    var byFp = {}, bySource = {}, byBase = {}, byVersionOnly = {};
    for (i = 0; i < n; i++) {
      var s = list[i];
      var info = stripVersionSuffix(s.title);
      infos.push(info);
      if (s.fp) {
        if (byFp[s.fp] != null) union(i, byFp[s.fp]); else byFp[s.fp] = i;
      }
      var src = sourceKey(s.source);
      if (src) {
        if (bySource[src] != null) union(i, bySource[src]); else bySource[src] = i;
      }
      if (info.versionOnly) {
        var vk = pkOf(s);
        if (byVersionOnly[vk] != null) union(i, byVersionOnly[vk]); else byVersionOnly[vk] = i;
      } else if (info.base && !isGenericTitle(info.base)) {
        if (byBase[info.base] != null) union(i, byBase[info.base]); else byBase[info.base] = i;
      }
    }
    // Fourth rule: same screenshot hash, gated by sharesAnchor above.
    var byShot = {};
    for (i = 0; i < n; i++) {
      var shot = shotKey(list[i]);
      if (!shot) continue;
      if (byShot[shot]) {
        for (var q = 0; q < byShot[shot].length; q++) {
          var j = byShot[shot][q];
          if (sharesAnchor(list[i], infos[i], list[j], infos[j])) union(i, j);
        }
        byShot[shot].push(i);
      } else {
        byShot[shot] = [i];
      }
    }
    var groups = {};
    for (i = 0; i < n; i++) {
      var r = find(i);
      if (!groups[r]) groups[r] = [];
      groups[r].push(i);
    }
    var families = [];
    var bySiteKey = {};
    Object.keys(groups).forEach(function (rootKey) {
      var idxs = groups[rootKey];
      var versions = idxs.map(function (idx) { return list[idx]; });
      versions.sort(function (a, b) {
        return (b.time - a.time) || (b.id < a.id ? -1 : b.id > a.id ? 1 : 0) || String(a.key).localeCompare(String(b.key));
      });
      var baseVotes = {};
      var baseDisplay = {};
      idxs.forEach(function (idx) {
        var info = infos[idx];
        if (info.versionOnly) return;
        if (info.base && !isGenericTitle(info.base)) {
          baseVotes[info.base] = (baseVotes[info.base] || 0) + 1;
          if (!baseDisplay[info.base]) baseDisplay[info.base] = displayTitle(list[idx].title);
        }
      });
      var bestBase = '';
      Object.keys(baseVotes).sort(function (a, b) {
        return (baseVotes[b] - baseVotes[a]) || a.localeCompare(b);
      }).forEach(function (b) { if (!bestBase) bestBase = b; });
      var newest = versions[0];
      var family;
      if (bestBase) {
        family = { id: 't:' + bestBase, title: baseDisplay[bestBase] || newest.title, base: bestBase };
      } else if (idxs.every(function (idx) { return infos[idx].versionOnly; })) {
        var stem = '';
        for (var k = 0; k < versions.length && !stem; k++) {
          var vi = stripVersionSuffix(versions[k].title);
          if (vi.stem) stem = vi.stem;
        }
        family = { id: 'pr:' + pkOf(newest), title: (stem || '') + '###', base: '' };
      } else {
        var src2 = sourceKey(newest.source);
        var fid = src2 ? 's:' + src2 : (newest.fp ? 'f:' + newest.fp : 'k:' + String(newest.key || newest.id));
        family = { id: fid, title: newest.title || 'Untitled', base: '' };
      }
      family.versions = versions;
      family.newest = newest;
      family.count = versions.length;
      family.authors = [];
      versions.forEach(function (v) {
        if (pkOf(v) && family.authors.indexOf(pkOf(v)) < 0) family.authors.push(pkOf(v));
        bySiteKey[v.key] = family.id;
      });
      families.push(family);
    });
    families.sort(function (a, b) {
      return (b.newest.time - a.newest.time) || String(a.title).localeCompare(String(b.title));
    });
    return { families: families, bySiteKey: bySiteKey };
  }

  function decodeEntities(text) {
    return String(text || '')
      .replace(/&#x([0-9a-f]+);/gi, function (_, h) { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ' '; } })
      .replace(/&#(\d+);/g, function (_, d) { try { return String.fromCodePoint(Number(d)); } catch (e) { return ' '; } })
      .replace(/&nbsp;/gi, ' ')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&');
  }

  function stripTags(html) {
    return tidy(decodeEntities(String(html || '').replace(/<[^>]*>/g, ' ')));
  }

  function clip(text, max) {
    var s = tidy(text);
    if (s.length <= max) return s;
    var cut = s.slice(0, max - 1);
    var sp = cut.lastIndexOf(' ');
    if (sp > max * 0.6) cut = cut.slice(0, sp);
    return cut.replace(/[\s,.;:!?-]+$/, '') + '…';
  }

  function metaTags(html) {
    var out = [];
    var re = /<meta\b[^>]*>/gi;
    var m;
    while ((m = re.exec(html))) {
      var tag = m[0];
      var attrs = {};
      var are = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
      var a;
      while ((a = are.exec(tag))) {
        attrs[a[1].toLowerCase()] = a[2] != null ? a[2] : a[3] != null ? a[3] : a[4];
      }
      var key = (attrs.name || attrs.property || attrs.itemprop || '').toLowerCase();
      if (key && attrs.content) out.push([key, decodeEntities(attrs.content)]);
    }
    return out;
  }

  function findMeta(metas, names) {
    for (var i = 0; i < names.length; i++) {
      for (var j = 0; j < metas.length; j++) {
        if (metas[j][0] === names[i] && tidy(metas[j][1])) return tidy(metas[j][1]);
      }
    }
    return '';
  }

  // Pull a description from the page's own markup. Never runs scripts,
  // never follows links, and never treats page text as an instruction.
  function extractDescription(html) {
    var raw = String(html || '');
    var metas = metaTags(raw);
    var cleaned = raw
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<template\b[\s\S]*?<\/template>/gi, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, ' ');
    var titleTag = (cleaned.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
    var h1 = [];
    var hre = /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, hm;
    while ((hm = hre.exec(cleaned)) && h1.length < 4) {
      var htxt = stripTags(hm[1]);
      if (htxt) h1.push(htxt);
    }
    var paras = [];
    var pre = /<(p|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi, pm;
    while ((pm = pre.exec(cleaned)) && paras.length < 40) {
      var ptxt = stripTags(pm[2]);
      if (ptxt.length < 25 || ptxt.length > 1200) continue;
      if (/^(cookie|we use cookies|enable javascript|javascript is|sign in|log in|subscribe|all rights reserved)/i.test(ptxt)) continue;
      if (/[{}]|function\s*\(|=>|;\s*$/.test(ptxt) && ptxt.length < 120) continue;
      paras.push(ptxt);
    }
    var title = findMeta(metas, ['og:title', 'twitter:title']) || stripTags(titleTag) || h1[0] || '';
    var metaDesc = findMeta(metas, ['description', 'og:description', 'twitter:description']);
    var description = '', source = 'title-only';
    if (metaDesc && metaDesc.length >= 20) {
      description = clip(metaDesc, 280);
      source = 'meta-description';
    } else if (h1[0] || paras.length) {
      var bits = [];
      if (h1[0]) bits.push(h1[0]);
      for (var i = 0; i < paras.length && bits.length < 3; i++) {
        if (!h1[0] || paras[i].toLowerCase() !== h1[0].toLowerCase()) bits.push(paras[i]);
      }
      description = clip(bits.join(' — '), 300);
      source = 'page-text';
    } else if (metaDesc) {
      description = clip(metaDesc, 280);
      source = 'meta-description';
    } else if (title) {
      description = clip(title, 280);
      source = 'title-only';
    }
    return {
      title: clip(title, 120),
      description: description,
      descriptionSource: source,
      headings: h1.slice(0, 4),
      textLength: tidiedLength(cleaned)
    };
  }

  function tidiedLength(cleaned) {
    var body = (cleaned.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [])[1] || cleaned;
    return stripTags(body).length;
  }

  function noteAddress(kind, pubkey, d) {
    return kind === 35128 ? ('35128:' + pubkey + ':' + (d || '')) : ('15128:' + pubkey + ':');
  }

  function buildNoteTemplate(opts) {
    var site = opts.site;
    var ev = opts.event;
    var page = opts.page || {};
    var target = {
      key: site.key,
      id: ev.id,
      kind: ev.kind,
      pubkey: ev.pubkey,
      d: site.d || '',
      fp: site.fp || '',
      addr: noteAddress(ev.kind, ev.pubkey, site.d || '')
    };
    var content = {
      v: 1,
      runtime: RUNTIME,
      mark: VOLUNTEER_MARK,
      target: target,
      title: clip(page.title || '', 120),
      description: clip(page.description || '', 300),
      descriptionSource: page.descriptionSource || '',
      headings: (page.headings || []).slice(0, 4).map(function (h) { return clip(h, 80); }),
      load: {
        ok: Boolean(page.description),
        how: 'read /index.html text only',
        filesRead: ['/index.html'],
        bytes: Number(opts.bytes) || 0
      },
      stats: { ms: Math.max(0, Math.round(Number(opts.ms) || 0)) },
      model: null,
      note: VOLUNTEER_MARK
    };
    var tags = [
      ['d', NOTE_MARK + ':' + ev.id],
      ['k', NOTE_MARK],
      ['a', target.addr],
      ['e', ev.id],
      ['x', site.fp || ''],
      ['t', 'pretend-internet'],
      ['client', RUNTIME]
    ];
    return {
      kind: RECORD_KIND,
      created_at: Number(opts.createdAt) || Math.floor(Date.now() / 1000),
      tags: tags,
      content: JSON.stringify(content)
    };
  }

  // Template for the index crawler's own record. Same kind, same #k = nsite-note
  // shape as a volunteer note, marked as the index's own observation.
  function buildCrawlerTemplate(opts) {
    var site = opts.site;
    var ev = opts.event;
    var page = opts.page || {};
    var shot = opts.screenshot || null;
    var target = {
      key: site.key,
      id: ev.id,
      kind: ev.kind,
      pubkey: ev.pubkey,
      d: site.d || '',
      fp: site.fp || '',
      addr: noteAddress(ev.kind, ev.pubkey, site.d || '')
    };
    var load = {
      ok: opts.loadOk === true,
      status: opts.loadStatus || 'loaded',
      how: 'loaded declared files in a headless browser, screenshot only',
      filesRead: (opts.filesRead || []).slice(0, 200).map(String),
      bytes: Number(opts.bytes) || 0
    };
    if (opts.loadError) load.error = clip(String(opts.loadError), 160);
    var content = {
      v: 1,
      runtime: RUNTIME,
      crawlerRuntime: CRAWLER_RUNTIME,
      mark: CRAWLER_MARK,
      target: target,
      title: clip(page.title || '', 120),
      description: clip(page.description || '', 300),
      descriptionSource: page.descriptionSource || '',
      headings: (page.headings || []).slice(0, 4).map(function (h) { return clip(h, 80); }),
      load: load,
      screenshot: shot ? {
        url: shot.url,
        sha256: String(shot.sha256 || '').toLowerCase(),
        w: Math.max(0, Math.round(Number(shot.w) || 0)),
        h: Math.max(0, Math.round(Number(shot.h) || 0)),
        bytes: Math.max(0, Math.round(Number(shot.bytes) || 0)),
        mime: shot.mime || 'image/jpeg'
      } : null,
      stats: { ms: Math.max(0, Math.round(Number(opts.ms) || 0)) },
      model: null,
      by: 'index crawler',
      note: CRAWLER_MARK
    };
    var tags = [
      ['d', NOTE_MARK + ':' + ev.id],
      ['k', NOTE_MARK],
      ['a', target.addr],
      ['e', ev.id],
      ['x', site.fp || ''],
      ['t', 'pretend-internet'],
      ['client', RUNTIME],
      ['runtime', CRAWLER_RUNTIME]
    ];
    return {
      kind: RECORD_KIND,
      created_at: Number(opts.createdAt) || Math.floor(Date.now() / 1000),
      tags: tags,
      content: JSON.stringify(content)
    };
  }

  // NIP-98 / Blossom upload authorization. Signed only in the separate project-key step.
  function buildUploadAuthTemplate(opts) {
    var created = Number(opts.createdAt) || Math.floor(Date.now() / 1000);
    return {
      kind: 24242,
      created_at: created,
      tags: [
        ['t', 'upload'],
        ['x', String(opts.sha256 || '').toLowerCase()],
        ['expiration', String(created + (Number(opts.ttl) || 300))]
      ],
      content: String(opts.content || 'Upload an index crawler screenshot')
    };
  }

  function parseNoteEvent(ev) {
    if (!ev || ev.kind !== RECORD_KIND || typeof ev.content !== 'string' || !Array.isArray(ev.tags)) return null;
    if (typeof ev.pubkey !== 'string' || !/^[0-9a-f]{64}$/.test(ev.pubkey) || !/^[0-9a-f]{64}$/.test(ev.id || '')) return null;
    if (!Number.isFinite(ev.created_at)) return null;
    function tag(k) {
      for (var i = 0; i < ev.tags.length; i++) if (ev.tags[i] && ev.tags[i][0] === k) return ev.tags[i][1];
      return '';
    }
    if (tag('k') !== NOTE_MARK) return null;
    var c;
    try { c = JSON.parse(ev.content); } catch (e) { return null; }
    if (!c || c.v !== 1 || !c.target || typeof c.target !== 'object') return null;
    var t = c.target;
    if (!t.key || !/^[0-9a-f]{64}$/.test(t.id || '') || (t.kind !== 15128 && t.kind !== 35128)) return null;
    if (!/^[0-9a-f]{64}$/.test(t.pubkey || '') || !/^[0-9a-f]{64}$/.test(t.fp || '')) return null;
    var addr = noteAddress(t.kind, t.pubkey, t.d || '');
    if (t.addr !== addr || tag('a') !== addr || tag('e') !== t.id || tag('x') !== t.fp) return null;
    var isCrawler = c.mark === CRAWLER_MARK || c.runtime === CRAWLER_RUNTIME || tag('client') === CRAWLER_RUNTIME || tag('runtime') === CRAWLER_RUNTIME;
    var description = clip(c.description || '', 300);
    var shot = null;
    if (isCrawler) {
      var sc = c.screenshot;
      if (sc && typeof sc === 'object') {
        var url = String(sc.url || '');
        var sha = String(sc.sha256 || '').toLowerCase();
        if (/^https?:\/\//.test(url) && /^[0-9a-f]{64}$/.test(sha)) {
          shot = {
            url: url,
            sha256: sha,
            w: Math.max(0, Math.round(Number(sc.w) || 0)),
            h: Math.max(0, Math.round(Number(sc.h) || 0)),
            bytes: Math.max(0, Math.round(Number(sc.bytes) || 0)),
            mime: String(sc.mime || 'image/jpeg')
          };
        }
      }
      if (!description && !shot) return null;
    } else if (!description) return null;
    var rawLoad = c.load && typeof c.load === 'object' ? c.load : null;
    var load = rawLoad ? {
      ok: rawLoad.ok === true,
      status: String(rawLoad.status || ''),
      how: String(rawLoad.how || ''),
      filesRead: Array.isArray(rawLoad.filesRead) ? rawLoad.filesRead.slice(0, 200).map(String) : [],
      bytes: Number(rawLoad.bytes) || 0,
      error: rawLoad.error ? clip(String(rawLoad.error), 160) : ''
    } : null;
    var bytes = Number(c.load && c.load.bytes) || 0;
    var ms = Number(c.stats && c.stats.ms) || 0;
    return {
      id: ev.id,
      pubkey: ev.pubkey,
      created_at: ev.created_at,
      key: t.key,
      target: t,
      title: clip(c.title || '', 120),
      description: description,
      descriptionSource: c.descriptionSource || '',
      model: c.model || null,
      runtime: c.runtime || '',
      bytes: bytes,
      ms: ms,
      by: isCrawler ? 'crawler' : 'volunteer',
      mark: isCrawler ? CRAWLER_MARK : VOLUNTEER_MARK,
      label: isCrawler ? CRAWLER_LABEL : VOLUNTEER_LABEL,
      screenshot: shot,
      load: load
    };
  }

  // Pick the volunteer description with the most independent signers; newest breaks ties.
  // Crawler records are the index's own observation and are summarized separately.
  function summarizeNotes(notes) {
    if (!Array.isArray(notes)) return null;
    var list = notes.filter(function (n) { return n && n.by !== 'crawler'; });
    if (!list.length) return null;
    var sorted = list.slice().sort(function (a, b) { return b.created_at - a.created_at; });
    var byPub = {};
    sorted.forEach(function (n) { if (!byPub[n.pubkey]) byPub[n.pubkey] = n; });
    var unique = Object.keys(byPub).map(function (k) { return byPub[k]; });
    var signers = {};
    unique.forEach(function (n) { signers[n.description] = (signers[n.description] || 0) + 1; });
    var best = sorted[0];
    var bestCount = 0;
    sorted.forEach(function (n) {
      var c = signers[n.description] || 0;
      if (c > bestCount) { bestCount = c; best = n; }
    });
    return {
      description: best.description,
      title: best.title,
      descriptionSource: best.descriptionSource,
      model: best.model,
      bytes: best.bytes,
      ms: best.ms,
      signers: unique.length,
      count: unique.length,
      newest: sorted[0],
      records: unique,
      by: 'volunteer',
      label: VOLUNTEER_LABEL,
      mark: VOLUNTEER_MARK
    };
  }

  function summarizeCrawler(notes) {
    if (!Array.isArray(notes)) return null;
    var list = notes.filter(function (n) { return n && n.by === 'crawler'; });
    if (!list.length) return null;
    list.sort(function (a, b) { return b.created_at - a.created_at; });
    var b = list[0];
    return {
      id: b.id,
      pubkey: b.pubkey,
      created_at: b.created_at,
      description: b.description,
      title: b.title,
      descriptionSource: b.descriptionSource,
      screenshot: b.screenshot || null,
      load: b.load || null,
      count: list.length,
      by: 'crawler',
      label: CRAWLER_LABEL,
      mark: CRAWLER_MARK
    };
  }

  function ownDescription(site, title) {
    var d = tidy(site && site.description);
    if (!d) return '';
    if (title && d.toLowerCase() === tidy(title).toLowerCase()) return '';
    return d;
  }

  // Row description: the site's own words first, then a volunteer note, then the crawler.
  function pickRowDescription(site, notes) {
    var own = ownDescription(site, site && site.title);
    if (own) return { text: own, by: '', label: '' };
    var vol = summarizeNotes(notes);
    if (vol && vol.description) return { text: vol.description, by: 'volunteer', label: VOLUNTEER_LABEL };
    var craw = summarizeCrawler(notes);
    if (craw && craw.description) return { text: craw.description, by: 'crawler', label: CRAWLER_LABEL };
    return { text: '', by: '', label: '' };
  }

  function pickFamilyDescription(family, noteLookup) {
    var versions = (family && family.versions) || [];
    var title = family && family.title;
    var i;
    for (i = 0; i < versions.length; i++) {
      var own = ownDescription(versions[i], title);
      if (own) return { text: own, by: '', label: '' };
    }
    var all = [];
    versions.forEach(function (v) {
      var ns = typeof noteLookup === 'function' ? noteLookup(v.key) : (noteLookup && noteLookup[v.key]);
      if (Array.isArray(ns)) all = all.concat(ns);
    });
    var vol = summarizeNotes(all);
    if (vol && vol.description) return { text: vol.description, by: 'volunteer', label: VOLUNTEER_LABEL };
    var craw = summarizeCrawler(all);
    if (craw && craw.description) return { text: craw.description, by: 'crawler', label: CRAWLER_LABEL };
    return { text: '', by: '', label: '' };
  }

  function makeFamilyLookup(families) {
    var map = {};
    (families || []).forEach(function (f) { map[f.id] = f; });
    return map;
  }

  // A family or site needs a description when it shows no site-declared
  // description and no volunteer or crawler row description.
  function siteNeedsDescription(site, notes) {
    return !pickRowDescription(site, notes).text;
  }

  function familyNeedsDescription(family, noteLookup) {
    return !pickFamilyDescription(family, noteLookup).text;
  }

  function descriptionSource(rd) {
    if (!rd || !rd.text) return 'none';
    return rd.by === 'volunteer' ? 'volunteer' : rd.by === 'crawler' ? 'crawler' : 'site';
  }

  function crawlerState(notes) {
    var craw = summarizeCrawler(notes);
    var load = craw && craw.load ? craw.load : null;
    return {
      loadState: load ? (load.ok ? 'loaded' : 'failed') : 'none',
      screenshotSha256: craw && craw.screenshot ? craw.screenshot.sha256 : ''
    };
  }

  // Crawler record values the index reads: load.ok (true/false), load.status
  // ('loaded' or 'failed'), load.filesRead and load.error (a free-text reason,
  // for example "file is 26.1 KB, over the remaining 3.7 KB cap" or
  // "HTTP 404 from host for /index.html"). Queue entries use status
  // 'reached', 'failed' or 'published'. A removed preview loads fine but its
  // page says "Preview removed"; a page with no description has no usable text.
  var CRAWLER_STATUS = {
    none: { code: 'none', emoji: '', word: '' },
    ok: { code: 'ok', emoji: '', word: '' },
    unreachable: { code: 'unreachable', emoji: '📵', word: 'Could not load' },
    too_big: { code: 'too_big', emoji: '⛔', word: 'Too big' },
    empty: { code: 'empty', emoji: '📄', word: 'No usable text' },
    removed: { code: 'removed', emoji: '🚫', word: 'Removed' }
  };

  function statusInfo(code, reason) {
    var base = CRAWLER_STATUS[code] || CRAWLER_STATUS.none;
    return {
      code: base.code,
      emoji: base.emoji,
      word: base.word,
      label: base.emoji ? base.emoji + ' ' + base.word : '',
      reason: reason || ''
    };
  }

  function describeCrawlerLoad(load, note) {
    if (!load || typeof load !== 'object') return statusInfo('none', '');
    var err = tidy(load.error || '');
    var title = tidy(note && note.title);
    var desc = tidy(note && note.description);
    var files = Array.isArray(load.filesRead) ? load.filesRead.map(String) : [];
    if (load.ok !== true) {
      if (/cap|too big|too large|over the .*(kb|mb|bytes)/i.test(err)) return statusInfo('too_big', err);
      if (/HTTP\s+(404|410)\b|not found|removed|no longer/i.test(err)) return statusInfo('removed', err);
      return statusInfo('unreachable', err);
    }
    if (/preview (was |has been )?removed|page (was )?removed|this preview was removed/i.test(title + ' ' + desc) || files.indexOf('/404.html') >= 0) {
      return statusInfo('removed', title || err || 'Page not found');
    }
    if (!desc) return statusInfo('empty', 'No usable text found');
    return statusInfo('ok', '');
  }

  function crawlerStatusOf(craw) {
    if (!craw || typeof craw !== 'object' || !craw.load) return statusInfo('none', '');
    return describeCrawlerLoad(craw.load, craw);
  }

  function crawlerStatus(notes) {
    return crawlerStatusOf(summarizeCrawler(notes));
  }

  function isCrawlerProblem(code) {
    return code === 'unreachable' || code === 'too_big' || code === 'empty' || code === 'removed';
  }

  function isoDate(seconds) {
    var n = Number(seconds);
    return new Date((Number.isFinite(n) ? n : 0) * 1000).toISOString();
  }

  var EXPORT_SCHEMA = 'pretend-internet.nsite-index-export.v1';

  // Whole-index export: every record and family the page holds, whatever the
  // current filters are. notesLookup(key) returns the parsed notes for a site.
  function buildExport(sites, noteLookup, opts) {
    opts = opts || {};
    var list = Array.isArray(sites) ? sites.filter(Boolean) : [];
    var lookup = typeof noteLookup === 'function' ? noteLookup : function (k) { return (noteLookup && noteLookup[k]) || []; };
    var isDownloaded = typeof opts.isDownloaded === 'function' ? opts.isDownloaded : function () { return false; };
    var isFavorite = typeof opts.isFavorite === 'function' ? opts.isFavorite : function () { return false; };
    var onlyFavorites = opts.onlyFavorites === true;
    var built = buildFamilies(list);
    function notesOf(key) {
      var ns = lookup(key);
      return Array.isArray(ns) ? ns : [];
    }
    function recordOut(v) {
      var ns = notesOf(v.key);
      var rd = pickRowDescription(v, ns);
      var st = crawlerState(ns);
      var cs = crawlerStatus(ns);
      return {
        id: String(v.id || ''),
        key: String(v.key || ''),
        familyId: built.bySiteKey[v.key] || '',
        name: tidy(v.title),
        d: String(v.d || ''),
        authorNpub: String(v.npub || ''),
        authorPubkey: pkOf(v),
        date: isoDate(v.time),
        url: String(v.url || ''),
        status: String(v.status || ''),
        declaredDescription: tidy(v.description),
        rowDescription: rd.text || '',
        rowDescriptionSource: descriptionSource(rd),
        loadState: st.loadState,
        crawlerStatus: cs.code,
        crawlerStatusLabel: cs.label,
        crawlerReason: cs.reason,
        screenshotSha256: st.screenshotSha256,
        downloaded: Boolean(isDownloaded(v))
      };
    }
    var chosenFamilies = built.families.filter(function (f) { return !onlyFavorites || isFavorite(f.id); });
    var familyKeys = {};
    chosenFamilies.forEach(function (f) { f.versions.forEach(function (v) { familyKeys[v.key] = true; }); });
    var chosenSites = onlyFavorites ? list.filter(function (v) { return familyKeys[v.key]; }) : list;
    var records = chosenSites.slice().sort(function (a, b) {
      return (Number(b.time) - Number(a.time)) || String(a.title).localeCompare(String(b.title)) || String(a.key).localeCompare(String(b.key));
    }).map(recordOut);
    var byKey = {};
    records.forEach(function (rec) { byKey[rec.key] = rec; });
    var families = chosenFamilies.map(function (f) {
      var rd = pickFamilyDescription(f, lookup);
      var all = [];
      f.versions.forEach(function (v) { all = all.concat(notesOf(v.key)); });
      var st = crawlerState(all);
      var cs = crawlerStatus(all);
      var declared = '';
      for (var i = 0; i < f.versions.length && !declared; i++) declared = tidy(f.versions[i].description);
      var out = {
        id: f.id,
        name: tidy(f.title),
        base: f.base || '',
        authorNpubs: f.authors.slice(),
        date: isoDate(f.newest.time),
        versionCount: f.count,
        declaredDescription: declared,
        rowDescription: rd.text || '',
        rowDescriptionSource: descriptionSource(rd),
        loadState: st.loadState,
        crawlerStatus: cs.code,
        crawlerStatusLabel: cs.label,
        crawlerReason: cs.reason,
        screenshotSha256: st.screenshotSha256,
        downloaded: false,
        versions: f.versions.map(function (v) { return byKey[v.key] || recordOut(v); })
      };
      out.downloaded = out.versions.some(function (v) { return v.downloaded; });
      return out;
    });
    families.sort(function (a, b) {
      return (Date.parse(b.date) - Date.parse(a.date)) || String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id));
    });
    return {
      schema: EXPORT_SCHEMA,
      scope: onlyFavorites ? 'favorites' : 'all',
      exportedAt: opts.exportedAt || new Date().toISOString(),
      notice: onlyFavorites ? 'Starred families and sites held by the page at export time.' : 'Whole index held by the page at export time. Search and filters do not limit this export.',
      counts: {
        records: records.length,
        families: families.length,
        downloaded: records.filter(function (r) { return r.downloaded; }).length
      },
      records: records,
      families: families
    };
  }

  var CSV_COLUMNS = ['familyId', 'familyName', 'familyVersionCount', 'recordId', 'name', 'd', 'authorNpub', 'date', 'declaredDescription', 'rowDescription', 'rowDescriptionSource', 'loadState', 'crawlerStatus', 'crawlerStatusLabel', 'crawlerReason', 'screenshotSha256', 'downloaded'];

  function csvCell(value) {
    var s = value == null ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportToCsv(data) {
    var famById = {};
    ((data && data.families) || []).forEach(function (f) { famById[f.id] = f; });
    var lines = [CSV_COLUMNS.join(',')];
    ((data && data.records) || []).forEach(function (r) {
      var f = famById[r.familyId] || {};
      lines.push([
        r.familyId, f.name || '', f.versionCount == null ? '' : f.versionCount,
        r.id, r.name, r.d, r.authorNpub, r.date, r.declaredDescription,
        r.rowDescription, r.rowDescriptionSource, r.loadState,
        r.crawlerStatus, r.crawlerStatusLabel, r.crawlerReason, r.screenshotSha256,
        r.downloaded ? 'true' : 'false'
      ].map(csvCell).join(','));
    });
    return lines.join('\r\n') + '\r\n';
  }

  return {
    RELAYS: RELAYS,
    RECORD_KIND: RECORD_KIND,
    NOTE_MARK: NOTE_MARK,
    RUNTIME: RUNTIME,
    VOLUNTEER_MARK: VOLUNTEER_MARK,
    VOLUNTEER_LABEL: VOLUNTEER_LABEL,
    CRAWLER_MARK: CRAWLER_MARK,
    CRAWLER_RUNTIME: CRAWLER_RUNTIME,
    CRAWLER_LABEL: CRAWLER_LABEL,
    CRAWLER_NPUB: CRAWLER_NPUB,
    tidy: tidy,
    isGenericTitle: isGenericTitle,
    stripVersionSuffix: stripVersionSuffix,
    displayTitle: displayTitle,
    buildFamilies: buildFamilies,
    makeFamilyLookup: makeFamilyLookup,
    extractDescription: extractDescription,
    noteAddress: noteAddress,
    buildNoteTemplate: buildNoteTemplate,
    buildCrawlerTemplate: buildCrawlerTemplate,
    buildUploadAuthTemplate: buildUploadAuthTemplate,
    parseNoteEvent: parseNoteEvent,
    summarizeNotes: summarizeNotes,
    summarizeCrawler: summarizeCrawler,
    pickRowDescription: pickRowDescription,
    pickFamilyDescription: pickFamilyDescription,
    ownDescription: ownDescription,
    siteNeedsDescription: siteNeedsDescription,
    familyNeedsDescription: familyNeedsDescription,
    descriptionSource: descriptionSource,
    CRAWLER_STATUS: CRAWLER_STATUS,
    describeCrawlerLoad: describeCrawlerLoad,
    crawlerStatusOf: crawlerStatusOf,
    crawlerStatus: crawlerStatus,
    isCrawlerProblem: isCrawlerProblem,
    EXPORT_SCHEMA: EXPORT_SCHEMA,
    buildExport: buildExport,
    exportToCsv: exportToCsv
  };
});
