import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { resolveSafePath } from '../server.mjs';
import {
  PLACES,
  filterPlaces,
  sanitizeBookmarkUrl,
  createBookmark,
  togglePinned,
  recordRecentVisit,
} from '../portal-core.mjs';
import {
  parseDocumentToChapters,
  stripHtmlToText,
  clampChapterIndex,
  getSyntheticSampleBook,
  validateShelfBackup,
} from '../apps/pocket-reader/reader-core.mjs';
import {
  parseTags,
  createNote,
  updateNote,
  filterNotes,
  noteStats,
  parseSafeMarkdownBlocks,
  exportNotesToMarkdown,
  validateNotesBackup,
} from '../apps/pocket-notes/notes-core.mjs';
import {
  validateEventShape,
  computeCanonicalEventId,
  parseRelayListEvent,
  classifyFromMetadataOnly,
  analyzeEventsMetadataOnly,
  getSyntheticFixtureEvents,
} from '../apps/nsite-directory/directory-core.mjs';
import nsiteCore from '../apps/nsite-index/nsite-core.js';

test('server resolveSafePath blocks traversal and hidden dotfiles', () => {
  const root = '/tmp/fake-root';
  assert.equal(resolveSafePath('/', root), '/tmp/fake-root/index.html');
  assert.equal(resolveSafePath('/apps/pocket-reader/index.html', root), '/tmp/fake-root/apps/pocket-reader/index.html');
  assert.equal(resolveSafePath('/../etc/passwd', root), null);
  assert.equal(resolveSafePath('/%2e%2e/secret', root), null);
  assert.equal(resolveSafePath('/.git/config', root), null);
  assert.equal(resolveSafePath('/.env', root), null);
  assert.equal(resolveSafePath('/.env.local', root), null);
  assert.equal(resolveSafePath('/.aistudio/config.json', root), null);
  assert.equal(resolveSafePath('/.github/workflows/validate-mini-apps.yml', root), null);
});

test('portal filtering, pinning, bookmark validation, and recent visits', () => {
  const readerMatches = filterPlaces(PLACES, { query: 'swipe' });
  assert.equal(readerMatches.length, 1);
  assert.equal(readerMatches[0].id, 'pocket-reader');

  const pinned = togglePinned([], 'pocket-notes');
  assert.deepEqual(pinned, ['pocket-notes']);
  const ordered = filterPlaces(PLACES, { pinnedIds: pinned });
  assert.equal(ordered[0].id, 'pocket-notes');

  assert.equal(sanitizeBookmarkUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeBookmarkUrl('data:text/html,hi'), null);
  assert.equal(sanitizeBookmarkUrl('./apps/pocket-notes/index.html'), './apps/pocket-notes/index.html');
  assert.equal(sanitizeBookmarkUrl('https://example.org/page'), 'https://example.org/page');

  const bad = createBookmark({ title: '', url: './x' });
  assert.ok(bad.error);
  const good = createBookmark({ title: 'Reader', url: './apps/pocket-reader/index.html', note: 'Ch 2' }, 100);
  assert.equal(good.bookmark.title, 'Reader');

  const recent = recordRecentVisit([{ id: 'pocket-notes', visitedAt: 1 }], 'pocket-reader', 2);
  assert.equal(recent[0].id, 'pocket-reader');
  assert.equal(recent[1].id, 'pocket-notes');
});

test('Pocket Reader splits Markdown chapters and strips unsafe HTML scripts', () => {
  const parsed = parseDocumentToChapters('# Book Title\n\n## Ch 1\n\nHello world.\n\n## Ch 2\n\nSecond part.', 'book.md');
  assert.equal(parsed.title, 'Book Title');
  assert.equal(parsed.chapters.length, 2);
  assert.equal(parsed.chapters[0].heading, 'Ch 1');
  assert.equal(parsed.chapters[1].paragraphs[0], 'Second part.');

  const safeText = stripHtmlToText('<h1>Safe</h1><script>alert("xss")</script><p>Body &amp; text</p>');
  assert.ok(!safeText.includes('alert'));
  assert.ok(safeText.includes('Body & text'));

  assert.equal(clampChapterIndex(-5, 3), 0);
  assert.equal(clampChapterIndex(99, 3), 2);

  const sample = getSyntheticSampleBook(1000);
  assert.equal(sample.chapters.length, 3);
  const restored = validateShelfBackup({ books: [sample] });
  assert.equal(restored.books.length, 1);
  assert.equal(restored.books[0].chapters.length, 3);
});

test('Pocket Notes manages tags, filtering, safe Markdown blocks, and backup export', () => {
  assert.deepEqual(parseTags('#Local, offline, local, ideas'), ['local', 'offline', 'ideas']);

  const n1 = createNote({ title: 'Alpha', body: '# Heading\n- [x] Done\n> Quote', tags: ['work'] }, 100);
  const n2 = updateNote(createNote({ title: 'Beta', body: 'Hello world', tags: ['home'] }, 200), { pinned: true }, 250);

  const active = filterNotes([n1, n2], {});
  assert.equal(active[0].id, n2.id); // pinned first
  assert.equal(filterNotes([n1, n2], { tag: 'work' }).length, 1);
  assert.equal(noteStats('one two three').words, 3);

  const blocks = parseSafeMarkdownBlocks(n1.body);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'list');
  assert.equal(blocks[1].items[0].checked, true);
  assert.equal(blocks[2].type, 'quote');

  const md = exportNotesToMarkdown([n1, n2]);
  assert.ok(md.includes('# Alpha'));
  const backup = validateNotesBackup({ notes: [n1, n2] });
  assert.equal(backup.notes.length, 2);
});

test('Nsite Directory computes canonical NIP-01 SHA-256 IDs and obeys PI-04 metadata-only boundary', async () => {
  const fixture = await getSyntheticFixtureEvents();
  assert.equal(fixture.length, 5);

  for (const ev of fixture) {
    const shape = validateEventShape(ev);
    assert.equal(shape.valid, true, shape.issues.join('; '));
    const computed = await computeCanonicalEventId(ev);
    assert.equal(computed, ev.id);
  }

  const analysis = await analyzeEventsMetadataOnly(fixture);
  assert.equal(analysis.summary.idMatchedCount, 5);
  assert.equal(analysis.summary.publicationCount, 3); // pubA (2 versions collapsed), pubB mirror, pubC sparse
  assert.equal(analysis.summary.unknownClassificationCount, 1); // pubC sparse metadata MUST remain unknown

  const pubA = analysis.publications.find((p) => p.namespace === 'zine-desk');
  assert.equal(pubA.versionCount, 2);
  assert.equal(pubA.classification, 'zine');

  const pubC = analysis.publications.find((p) => p.kind === 15128);
  assert.equal(pubC.classification, 'unknown');

  // Exact-content manifest stack across pubA and pubB
  const sharedStack = analysis.stacks.find((s) => s.publisherCount === 2);
  assert.ok(sharedStack, 'Expected pubA and pubB to stack by identical manifest fingerprint');

  // NIP-65 relay list rejects non-WebSocket URLs cleanly
  assert.equal(analysis.relayLists.length, 1);
  assert.equal(analysis.relayLists[0].validRelays.length, 3);
  assert.equal(analysis.relayLists[0].invalidEntries.length, 1);

  const sparse = classifyFromMetadataOnly({ title: '', description: '', topics: [], files: [{ path: '/index.html', hash: '1'.repeat(64) }] });
  assert.equal(sparse.classification, 'unknown');

  const parsedRelays = parseRelayListEvent({
    tags: [
      ['r', 'wss://ok.example', 'write'],
      ['r', 'wss://user:pass@bad.example', 'read'],
      ['r', 'wss://ok.example', 'unknown-role'],
    ],
  });
  assert.equal(parsedRelays.validRelays.length, 1);
  assert.equal(parsedRelays.invalidEntries.length, 2);
});

test('Nsite Index groups versions by cleaned title, fingerprint, source and pr labels', () => {
  const site = (over = {}) => ({
    key: 'k' + Math.random(), id: 'id' + Math.random(), pubkey: 'a'.repeat(64), title: 'Site', time: 100,
    fp: '', source: '', ...over,
  });
  assert.deepEqual(nsiteCore.stripVersionSuffix('My Site pr-12'), { base: 'my site', hadVersion: true, stem: null, versionOnly: false });
  assert.equal(nsiteCore.stripVersionSuffix('My Site v2').base, 'my site');
  assert.equal(nsiteCore.stripVersionSuffix('2048').hadVersion, false);
  assert.equal(nsiteCore.displayTitle('My Site pr-12'), 'My Site');
  assert.equal(nsiteCore.isGenericTitle('home'), true);

  const sites = [
    site({ key: 'pr1', pubkey: 'p1', title: 'pr-846', time: 10 }),
    site({ key: 'pr2', pubkey: 'p1', title: 'pr-847', time: 20 }),
    site({ key: 'pr3', pubkey: 'p2', title: 'pr-900', time: 30 }),
    site({ key: 't1', pubkey: 'p1', title: 'Money Bot', time: 5 }),
    site({ key: 't2', pubkey: 'p3', title: 'money bot', time: 6 }),
    site({ key: 'h1', pubkey: 'p1', title: 'Home', time: 7 }),
    site({ key: 'h2', pubkey: 'p3', title: 'Home', time: 8 }),
    site({ key: 'f1', pubkey: 'p4', title: 'Clone A', fp: 'f'.repeat(64), time: 9 }),
    site({ key: 'f2', pubkey: 'p5', title: 'Clone B', fp: 'f'.repeat(64), time: 11 }),
    site({ key: 's1', pubkey: 'p6', title: 'One', source: 'https://example.test/repo', time: 1 }),
    site({ key: 's2', pubkey: 'p7', title: 'Two', source: 'https://example.test/repo/', time: 2 }),
  ];
  const { families } = nsiteCore.buildFamilies(sites);
  const find = (title) => families.find((f) => f.title === title);
  const prFamily = families.find((f) => f.id === 'pr:p1');
  assert.equal(prFamily.title, 'pr-###');
  assert.equal(prFamily.count, 2, 'only the same author pr versions merge');
  assert.equal(prFamily.versions[0].key, 'pr2');
  assert.equal(families.find((f) => f.id === 'pr:p2').count, 1);
  assert.equal(families.filter((f) => f.base === 'money bot').length, 1, 'same cleaned title merges across makers');
  assert.equal(families.find((f) => f.base === 'money bot').count, 2);
  assert.equal(families.filter((f) => f.versions.some((v) => v.key === 'h1')).length, 1);
  assert.equal(families.find((f) => f.versions.some((v) => v.key === 'h1')).count, 1, 'generic Home titles stay apart');
  assert.equal(families.find((f) => f.versions.some((v) => v.key === 'f1')).count, 2, 'same fingerprint merges');
  assert.equal(families.find((f) => f.versions.some((v) => v.key === 's1')).count, 2, 'same source merges');
});

test('Nsite Index keeps the relay list in one place', () => {
  assert.equal(nsiteCore.RELAYS.sites, 'wss://relay.nsite.lol');
  assert.equal(nsiteCore.RELAYS.notesWrite[0], 'wss://relay.ditto.pub');
  assert.equal(nsiteCore.RELAYS.notesWrite[1], 'wss://nos.lol');
  assert.deepEqual(nsiteCore.RELAYS.notesRead, nsiteCore.RELAYS.notesWrite);
  for (const url of [nsiteCore.RELAYS.sites, ...nsiteCore.RELAYS.notesRead]) assert.match(url, /^wss:\/\//);
});

test('Nsite Index volunteer note templates validate and pick the majority description', () => {
  const site = { key: 'a'.repeat(64) + ':demo', d: 'demo', fp: 'f'.repeat(64) };
  const event = { id: '1'.repeat(64), kind: 35128, pubkey: 'a'.repeat(64) };
  const page = nsiteCore.extractDescription('<html><head><title>T</title><meta name="description" content="A page made for testing the note builder."><script>var x=1;</script></head><body><h1>Heading</h1></body></html>');
  assert.equal(page.descriptionSource, 'meta-description');
  const tpl = nsiteCore.buildNoteTemplate({ site, event, page, bytes: 321, ms: 9, createdAt: 50 });
  assert.equal(tpl.kind, 30078);
  assert.ok(tpl.tags.some((t) => t[0] === 'k' && t[1] === 'nsite-note'));
  const note = nsiteCore.parseNoteEvent({ ...tpl, id: '2'.repeat(64), pubkey: 'c'.repeat(64) });
  assert.ok(note);
  assert.equal(note.key, site.key);
  assert.equal(note.description, 'A page made for testing the note builder.');
  assert.equal(note.bytes, 321);
  assert.equal(note.mark, 'written by a volunteer');
  assert.equal(nsiteCore.parseNoteEvent({ ...tpl, id: '2'.repeat(64), pubkey: 'c'.repeat(64), tags: tpl.tags.map((t) => t[0] === 'x' ? ['x', '0'.repeat(64)] : t) }), null, 'wrong fingerprint tag is rejected');
  assert.equal(nsiteCore.parseNoteEvent({ ...tpl, id: '2'.repeat(64), pubkey: 'c'.repeat(64), kind: 1 }), null, 'wrong kind is rejected');

  const first = { ...note, pubkey: 'c'.repeat(64), created_at: 10, description: 'First description.' };
  const second = { ...note, pubkey: 'd'.repeat(64), created_at: 20, description: 'Second description.' };
  const third = { ...note, pubkey: 'e'.repeat(64), created_at: 30, description: 'First description.' };
  const sum = nsiteCore.summarizeNotes([first, second, third]);
  assert.equal(sum.signers, 3);
  assert.equal(sum.description, 'First description.', 'majority description wins');
});

test('Nsite Index screenshot hash is a guarded fourth family rule', () => {
  const site = (over = {}) => ({
    key: 'k' + Math.random(), id: 'id' + Math.random(), pubkey: 'a'.repeat(64), title: 'Site', time: 100,
    fp: '', source: '', ...over,
  });
  const shot = 'e'.repeat(64);
  const sites = [
    site({ key: 'a1', pubkey: 'p1', title: 'Cat Photos', shot, time: 30 }),
    site({ key: 'a2', pubkey: 'p2', title: 'Cat Photos v2', shot, time: 20 }),
    site({ key: 'b1', pubkey: 'p3', title: 'Dog Photos', shot, time: 25 }),
    site({ key: 'h1', pubkey: 'p4', title: 'Home', shot, time: 22 }),
    site({ key: 'h2', pubkey: 'p5', title: 'Home', shot, time: 21 }),
    site({ key: 'f1', pubkey: 'p6', title: 'One', fp: 'f'.repeat(64), shot, time: 12 }),
    site({ key: 'f2', pubkey: 'p7', title: 'Two', fp: 'f'.repeat(64), shot, time: 11 }),
    site({ key: 'n1', pubkey: 'p8', title: 'No picture', time: 10 }),
  ];
  const { families } = nsiteCore.buildFamilies(sites);
  const famOf = (key) => families.find((f) => f.versions.some((v) => v.key === key));
  assert.equal(famOf('a1'), famOf('a2'), 'same cleaned title and same picture merge');
  assert.notEqual(famOf('a1'), famOf('b1'), 'a shared picture alone never merges unrelated titles');
  assert.notEqual(famOf('h1'), famOf('h2'), 'a shared picture never merges generic titles');
  assert.equal(famOf('f1'), famOf('f2'), 'same fingerprint with the same picture merges');
  assert.equal(famOf('n1').count, 1, 'versions without a picture are untouched');
});

test('Nsite Index row descriptions prefer the site, then volunteer, then crawler', () => {
  const site = { key: 'k'.repeat(64) + ':demo', d: 'demo', fp: 'f'.repeat(64), title: 'Demo' };
  const event = { id: '1'.repeat(64), kind: 35128, pubkey: 'a'.repeat(64) };
  const page = { title: 'Demo page', description: 'Volunteer words from the page metadata.', descriptionSource: 'meta-description' };
  const volTpl = nsiteCore.buildNoteTemplate({ site, event, page, bytes: 200, ms: 5, createdAt: 50 });
  const vol = nsiteCore.parseNoteEvent({ ...volTpl, id: '2'.repeat(64), pubkey: 'c'.repeat(64) });
  assert.equal(vol.by, 'volunteer');
  assert.equal(vol.label, 'by a volunteer');

  const shot = { url: 'https://blossom.ditto.pub/' + 'b'.repeat(64), sha256: 'b'.repeat(64), w: 390, h: 844, bytes: 1234, mime: 'image/jpeg' };
  const crawlPage = { title: 'Demo page', description: 'Crawler words from the rendered page.', descriptionSource: 'meta-description' };
  const crawlTpl = nsiteCore.buildCrawlerTemplate({
    site, event, page: crawlPage, screenshot: shot, loadOk: true, loadStatus: 'loaded',
    filesRead: ['/index.html'], bytes: 200, ms: 900, createdAt: 60,
  });
  assert.ok(crawlTpl.tags.some((t) => t[0] === 'k' && t[1] === 'nsite-note'));
  assert.ok(crawlTpl.tags.some((t) => t[0] === 'runtime' && t[1] === 'pretend-index-crawler/1'));
  const craw = nsiteCore.parseNoteEvent({ ...crawlTpl, id: '3'.repeat(64), pubkey: 'd'.repeat(64) });
  assert.equal(craw.by, 'crawler');
  assert.equal(craw.mark, 'observation by the index crawler');
  assert.equal(craw.label, 'by the index crawler');
  assert.equal(craw.screenshot.sha256, shot.sha256);
  assert.equal(craw.load.ok, true);
  assert.equal(craw.load.filesRead[0], '/index.html');

  // A picture-only crawler record is valid; a volunteer record without a description is not.
  const noDesc = nsiteCore.buildCrawlerTemplate({ site, event, page: {}, screenshot: shot, loadOk: true, bytes: 0, ms: 1, createdAt: 61 });
  assert.ok(nsiteCore.parseNoteEvent({ ...noDesc, id: '4'.repeat(64), pubkey: 'd'.repeat(64) }));
  assert.equal(nsiteCore.parseNoteEvent({ ...volTpl, id: '5'.repeat(64), pubkey: 'c'.repeat(64), content: JSON.stringify({ ...JSON.parse(volTpl.content), description: '' }) }), null);

  // Volunteer and crawler summaries stay apart.
  assert.equal(nsiteCore.summarizeNotes([craw]), null, 'crawler records are not volunteer notes');
  assert.equal(nsiteCore.summarizeNotes([vol, craw]).description, 'Volunteer words from the page metadata.');
  assert.equal(nsiteCore.summarizeCrawler([vol, craw]).description, 'Crawler words from the rendered page.');

  // Row choice: own description first, then volunteer, then crawler.
  assert.deepEqual(nsiteCore.pickRowDescription({ ...site, description: 'Own words.' }, [vol, craw]), { text: 'Own words.', by: '', label: '' });
  assert.deepEqual(nsiteCore.pickRowDescription({ ...site, description: '' }, [vol, craw]), { text: 'Volunteer words from the page metadata.', by: 'volunteer', label: 'by a volunteer' });
  assert.deepEqual(nsiteCore.pickRowDescription({ ...site, description: '' }, [craw]), { text: 'Crawler words from the rendered page.', by: 'crawler', label: 'by the index crawler' });
  assert.equal(nsiteCore.pickRowDescription({ ...site, description: 'Demo' }, []).text, '', 'a description equal to the title is not repeated');

  const family = { title: 'Demo', versions: [site] };
  assert.equal(nsiteCore.pickFamilyDescription(family, (k) => (k === site.key ? [craw] : [])).by, 'crawler');
});

test('Nsite Index missing descriptions and whole-index export cover every record and family', () => {
  const site = (over = {}) => ({
    key: 'k' + Math.random(), id: 'id' + Math.random(), pubkey: 'a'.repeat(64), title: 'Site', time: 100,
    fp: '', source: '', description: '', npub: 'npub1test', d: '', ...over,
  });
  const a = site({ key: 'a'.repeat(64) + ':alpha', id: '1'.repeat(64), title: 'Plain', time: 10, d: 'alpha', npub: 'npub1plain', fp: '1'.repeat(64) });
  const b = site({ key: 'b'.repeat(64) + ':beta', id: '2'.repeat(64), title: 'Own Words', time: 20, d: 'beta', description: 'This site says what it is.', npub: 'npub1own', fp: '2'.repeat(64) });
  const c = site({ key: 'c'.repeat(64) + ':gamma', id: '3'.repeat(64), title: 'Vol Note', time: 30, d: 'gamma', npub: 'npub1vol', fp: '3'.repeat(64) });
  const volTpl = nsiteCore.buildNoteTemplate({
    site: { key: c.key, d: c.d, fp: c.fp }, event: { id: '3'.repeat(64), kind: 35128, pubkey: c.pubkey },
    page: { title: 'Vol Note', description: 'Volunteer words from the page metadata.', descriptionSource: 'meta-description' },
    bytes: 100, ms: 1, createdAt: 50,
  });
  const vol = nsiteCore.parseNoteEvent({ ...volTpl, id: '4'.repeat(64), pubkey: 'c'.repeat(64) });
  const shot = { url: 'https://blossom.ditto.pub/' + 'b'.repeat(64) + '.jpg', sha256: 'b'.repeat(64), w: 390, h: 844, bytes: 900, mime: 'image/jpeg' };
  const crawlTpl = nsiteCore.buildCrawlerTemplate({
    site: { key: a.key, d: a.d, fp: a.fp }, event: { id: a.id, kind: 35128, pubkey: a.pubkey },
    page: { title: 'Plain', description: 'Crawler words from the rendered page.', descriptionSource: 'page-text' },
    screenshot: shot, loadOk: true, loadStatus: 'loaded', filesRead: ['/index.html'], bytes: 80, ms: 500, createdAt: 60,
  });
  const craw = nsiteCore.parseNoteEvent({ ...crawlTpl, id: '5'.repeat(64), pubkey: 'd'.repeat(64) });
  const lookup = (key) => (key === a.key ? [craw] : key === c.key ? [vol] : []);

  assert.equal(nsiteCore.siteNeedsDescription(a, [craw]), false, 'crawler row description counts');
  assert.equal(nsiteCore.siteNeedsDescription(c, [vol]), false, 'volunteer row description counts');
  assert.equal(nsiteCore.siteNeedsDescription(b, []), false, 'site-declared description counts');
  assert.equal(nsiteCore.siteNeedsDescription(a, []), true, 'a site with no description needs one');
  const { families } = nsiteCore.buildFamilies([a, b, c]);
  const famOf = (key) => families.find((f) => f.versions.some((v) => v.key === key));
  assert.equal(nsiteCore.familyNeedsDescription(famOf(a.key), lookup), false);
  assert.equal(nsiteCore.familyNeedsDescription(famOf(b.key), lookup), false);
  const lonely = { key: 'z'.repeat(64) + ':z', id: '9'.repeat(64), pubkey: 'a'.repeat(64), title: 'Lonely', time: 5, fp: '', source: '', description: '', npub: 'npub1lone', d: 'z' };
  assert.equal(nsiteCore.siteNeedsDescription(lonely, []), true);
  assert.equal(nsiteCore.familyNeedsDescription({ id: 't:lonely', title: 'Lonely', versions: [lonely] }, () => []), true, 'family with no description needs one');

  const out = nsiteCore.buildExport([a, b, c], lookup, { exportedAt: '2026-12-26T00:00:00.000Z', isDownloaded: (v) => v.key === b.key });
  assert.equal(out.schema, 'pretend-internet.nsite-index-export.v1');
  assert.equal(out.exportedAt, '2026-12-26T00:00:00.000Z');
  assert.deepEqual([out.counts.records, out.counts.families, out.counts.downloaded], [3, 3, 1]);
  assert.deepEqual(out.records.map((r) => r.name), ['Vol Note', 'Own Words', 'Plain'], 'records stay newest first');
  const ra = out.records.find((r) => r.name === 'Plain');
  assert.equal(ra.d, 'alpha');
  assert.equal(ra.authorNpub, 'npub1plain');
  assert.equal(ra.date, '1970-01-01T00:00:10.000Z');
  assert.equal(ra.rowDescription, 'Crawler words from the rendered page.');
  assert.equal(ra.rowDescriptionSource, 'crawler');
  assert.equal(ra.loadState, 'loaded');
  assert.equal(ra.screenshotSha256, shot.sha256);
  assert.equal(ra.downloaded, false);
  const rb = out.records.find((r) => r.name === 'Own Words');
  assert.equal(rb.declaredDescription, 'This site says what it is.');
  assert.equal(rb.rowDescriptionSource, 'site');
  assert.equal(rb.loadState, 'none');
  assert.equal(rb.downloaded, true);
  const rc = out.records.find((r) => r.name === 'Vol Note');
  assert.equal(rc.rowDescription, 'Volunteer words from the page metadata.');
  assert.equal(rc.rowDescriptionSource, 'volunteer');
  const famB = out.families.find((f) => f.name === 'Own Words');
  assert.equal(famB.versionCount, 1);
  assert.equal(famB.versions.length, 1);
  assert.equal(famB.versions[0].name, 'Own Words');
  assert.equal(famB.declaredDescription, 'This site says what it is.');
  assert.deepEqual(famB.authorNpubs, [b.pubkey]);
  const famA = out.families.find((f) => f.name === 'Plain');
  assert.equal(famA.rowDescriptionSource, 'crawler');
  assert.equal(famA.screenshotSha256, shot.sha256);
  const csv = nsiteCore.exportToCsv(out);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 4, 'CSV header plus one row per record');
  assert.match(lines[0], /^familyId,familyName,familyVersionCount,recordId,name,d,authorNpub,date,declaredDescription,rowDescription,rowDescriptionSource,loadState,crawlerStatus,crawlerStatusLabel,crawlerReason,screenshotSha256,downloaded$/);
  assert.ok(lines.some((l) => l.includes('Plain') && l.includes('crawler') && l.includes(shot.sha256)));
  assert.equal(JSON.parse(JSON.stringify(out)).counts.records, 3, 'export is valid JSON');
});

test('Nsite Index favorites export keeps only starred families and sites', () => {
  const site = (over = {}) => ({
    key: 'k' + Math.random(), id: 'id' + Math.random(), pubkey: 'a'.repeat(64), title: 'Site', time: 100,
    fp: '', source: '', description: '', npub: 'npub1test', d: '', ...over,
  });
  const twin1 = site({ key: 't1', id: '1'.repeat(64), title: 'Twin v1', time: 10, npub: 'npub1twin', description: 'Twin words.' });
  const twin2 = site({ key: 't2', id: '2'.repeat(64), title: 'Twin v2', time: 20, npub: 'npub1twin', description: 'Twin words again.' });
  const solo = site({ key: 's1', id: '3'.repeat(64), title: 'Solo', time: 30, npub: 'npub1solo' });
  const other = site({ key: 'o1', id: '4'.repeat(64), title: 'Other', time: 40, npub: 'npub1other' });
  const sites = [twin1, twin2, solo, other];
  const all = nsiteCore.buildExport(sites, () => [], { exportedAt: '2026-12-26T00:00:00.000Z' });
  assert.equal(all.scope, 'all');
  assert.deepEqual([all.counts.records, all.counts.families], [4, 3]);
  const twinFam = all.families.find((f) => f.name === 'Twin');
  assert.equal(twinFam.versionCount, 2);
  const soloFam = all.families.find((f) => f.name === 'Solo');

  const favIds = [twinFam.id, soloFam.id];
  const fav = nsiteCore.buildExport(sites, () => [], {
    exportedAt: '2026-12-26T00:00:00.000Z', onlyFavorites: true, isFavorite: (id) => favIds.includes(id),
  });
  assert.equal(fav.scope, 'favorites');
  assert.match(fav.notice, /Starred families/);
  assert.deepEqual([fav.counts.records, fav.counts.families], [3, 2]);
  assert.deepEqual(fav.records.map((r) => r.name), ['Solo', 'Twin v2', 'Twin v1']);
  const favTwin = fav.families.find((f) => f.name === 'Twin');
  assert.deepEqual(favTwin.versions.map((v) => v.name), ['Twin v2', 'Twin v1'], 'a starred family exports all its versions');
  assert.equal(favTwin.versionCount, 2);
  assert.equal(fav.records.some((r) => r.name === 'Other'), false, 'unstarred sites are left out');
  assert.deepEqual(Object.keys(fav.records[0]).sort(), Object.keys(all.records[0]).sort(), 'same record fields as the whole-index export');
  assert.deepEqual(Object.keys(favTwin).sort(), Object.keys(twinFam).sort(), 'same family fields as the whole-index export');
  const csv = nsiteCore.exportToCsv(fav).trim().split('\r\n');
  assert.equal(csv.length, 4, 'CSV header plus one row per favorite version');
  assert.equal(csv.some((l) => l.includes('Other')), false);

  const none = nsiteCore.buildExport(sites, () => [], { onlyFavorites: true, isFavorite: () => false });
  assert.deepEqual([none.counts.records, none.counts.families, none.records.length, none.families.length], [0, 0, 0, 0]);
});

test('Nsite Index crawler status tags cover failed, too-big, empty and removed reads', () => {
  const site = { key: 'k'.repeat(64) + ':demo', d: 'demo', fp: 'f'.repeat(64), title: 'Demo', npub: 'npub1demo' };
  const event = { id: '1'.repeat(64), kind: 35128, pubkey: 'a'.repeat(64) };
  const shot = { url: 'https://blossom.ditto.pub/' + 'b'.repeat(64) + '.jpg', sha256: 'b'.repeat(64), w: 390, h: 844, bytes: 900, mime: 'image/jpeg' };
  const crawl = (opts) => {
    const tpl = nsiteCore.buildCrawlerTemplate({ site, event, screenshot: shot, bytes: 10, ms: 5, createdAt: 60, ...opts });
    return nsiteCore.parseNoteEvent({ ...tpl, id: (opts && opts.eid) || '5'.repeat(64), pubkey: 'd'.repeat(64) });
  };
  const statusOf = (opts) => nsiteCore.crawlerStatus([crawl(opts)]);

  const unreachable = statusOf({ page: {}, loadOk: false, loadStatus: 'failed', loadError: 'page.goto: Timeout 8000ms exceeded' });
  assert.equal(unreachable.code, 'unreachable');
  assert.equal(unreachable.emoji, '📵');
  assert.equal(unreachable.word, 'Could not load');
  assert.equal(unreachable.label, '📵 Could not load');
  assert.match(unreachable.reason, /Timeout/);
  assert.equal(nsiteCore.isCrawlerProblem(unreachable.code), true);

  const tooBig = statusOf({ page: {}, loadOk: false, loadStatus: 'failed', loadError: 'file is 26.1 KB, over the remaining 3.7 KB cap' });
  assert.equal(tooBig.code, 'too_big');
  assert.equal(tooBig.label, '⛔ Too big');
  assert.match(tooBig.reason, /26\.1 KB/);

  const empty = statusOf({ page: {}, loadOk: true, loadStatus: 'loaded', filesRead: ['/index.html'] });
  assert.equal(empty.code, 'empty');
  assert.equal(empty.label, '📄 No usable text');
  assert.equal(nsiteCore.isCrawlerProblem(empty.code), true);

  const removed = statusOf({
    page: { title: 'Preview removed', description: 'This preview was removed when the pull request was closed.', descriptionSource: 'page-text' },
    loadOk: true, loadStatus: 'loaded', filesRead: ['/404.html', '/index.html'],
  });
  assert.equal(removed.code, 'removed');
  assert.equal(removed.label, '🚫 Removed');
  assert.equal(nsiteCore.isCrawlerProblem(removed.code), true);

  const gone = statusOf({ page: {}, loadOk: false, loadStatus: 'failed', loadError: 'HTTP 404 from blossom.ditto.pub for /index.html' });
  assert.equal(gone.code, 'removed');

  const ok = statusOf({ page: { title: 'Demo', description: 'A normal loaded page.', descriptionSource: 'page-text' }, loadOk: true, loadStatus: 'loaded', filesRead: ['/index.html'] });
  assert.equal(ok.code, 'ok');
  assert.equal(ok.label, '');
  assert.equal(nsiteCore.isCrawlerProblem(ok.code), false);
  assert.equal(nsiteCore.crawlerStatus([]).code, 'none', 'no crawler note gives no tag');

  // Export carries the status for records and families, in JSON and CSV.
  const lookup = (k) => (k === site.key ? [crawl({ eid: '6'.repeat(64), page: { title: 'Preview removed', description: 'This preview was removed when the pull request was closed.' }, loadOk: true, loadStatus: 'loaded', filesRead: ['/404.html', '/index.html'] })] : []);
  const out = nsiteCore.buildExport([site], lookup, { exportedAt: '2026-12-26T00:00:00.000Z' });
  assert.equal(out.records[0].crawlerStatus, 'removed');
  assert.equal(out.records[0].crawlerStatusLabel, '🚫 Removed');
  assert.match(out.records[0].crawlerReason, /Preview removed/);
  assert.equal(out.families[0].crawlerStatus, 'removed');
  assert.equal(out.families[0].crawlerStatusLabel, '🚫 Removed');
  const csv = nsiteCore.exportToCsv(out);
  assert.ok(csv.split('\r\n')[0].includes('crawlerStatus,crawlerStatusLabel,crawlerReason'));
  assert.ok(csv.split('\r\n')[1].includes('removed,🚫 Removed,Preview removed'));
});

test('Nsite Index upload authorization template is a kind 24242 upload tag', () => {
  const tpl = nsiteCore.buildUploadAuthTemplate({ sha256: 'A'.repeat(64), createdAt: 1000, ttl: 300 });
  assert.equal(tpl.kind, 24242);
  assert.deepEqual(tpl.tags, [['t', 'upload'], ['x', 'a'.repeat(64)], ['expiration', '1300']]);
});

const PALETTE = new Set(['#000000','#FF1493','#FFB6D9','#FFFFFF','#B8B8B8','#111111','#1A1A1A','#C0C0C0','#5E5E5E','#9A0957','#5B0633','#CD0D72']);

test('new portal and standalone app UI chrome uses approved BreBre Colors v0 tokens', () => {
  for (const relative of ['index.html','about.html','verification.html','apps/pocket-reader/skin.css','apps/pocket-notes/skin.css','apps/nsite-directory/skin.css','templates/mini-app/skin.css']) {
    const text = readFileSync(new URL('../' + relative, import.meta.url), 'utf8');
    for (const match of text.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
      assert.ok(PALETTE.has(match[0].toUpperCase()), `${relative}: forbidden color ${match[0]}`);
    }
  }
});
