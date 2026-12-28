// Plain-node tests (no Electron needed): node test/run.js
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../src/main/playlists');
const { assignSides, durationSplit, discogsSides, albumKey } = require('../src/main/sides');
const { Providers, parseDuration } = require('../src/main/providers');
const { scoreRelease } = require('../src/main/library');

let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('ok  ', name); } catch (e) { console.error('FAIL', name, '\n', e.message); process.exitCode = 1; } };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'digi-deck-'));
process.env.TMPDIR = process.env.TEMP = process.env.TMP = tmp;   // everything the tests write goes in there, and it's deleted at the end
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* something still has a file open */ } });
const base = '/music/album';

t('m3u with EXTINF and relative paths', () => {
  const r = P.parseM3U('#EXTM3U\n#EXTINF:215,Artist - Song One\n01.mp3\n#EXTINF:100,Song Two\nsub/02.flac\n', base);
  assert.equal(r.length, 2);
  assert.equal(r[0].path, path.resolve(base, '01.mp3'));
  assert.equal(r[0].artist, 'Artist'); assert.equal(r[0].title, 'Song One'); assert.equal(r[0].duration, 215);
  assert.equal(r[1].title, 'Song Two');
});
t('m3u ignores streams, handles file:// and windows slashes', () => {
  const r = P.parseM3U('http://x/y.mp3\nfile:///tmp/a%20b.mp3\nsub\\c.mp3\n', base);
  assert.equal(r.length, 2);
  assert.equal(r[0].path, path.normalize('/tmp/a b.mp3'));
  assert.equal(r[1].path, path.resolve(base, 'sub/c.mp3'));
});
t('pls', () => {
  const r = P.parsePLS('[playlist]\nFile2=b.mp3\nTitle2=Bee\nFile1=a.mp3\nTitle1=Ay\nLength1=60\nNumberOfEntries=2', base);
  assert.deepEqual(r.map(x => x.title), ['Ay', 'Bee']); assert.equal(r[0].duration, 60);
});
t('xspf', () => {
  const x = '<playlist><trackList><track><location>file:///m/a%20one.mp3</location><title>One &amp; Two</title><creator>Me</creator><album>Alb</album><duration>61000</duration></track></trackList></playlist>';
  const r = P.xmlEntries(x, base);
  assert.equal(r[0].path, path.normalize('/m/a one.mp3')); assert.equal(r[0].title, 'One & Two'); assert.equal(r[0].artist, 'Me'); assert.equal(r[0].duration, 61);
});
t('wpl / asx / b4s / zpl', () => {
  assert.equal(P.xmlEntries('<smil><body><seq><media src="a.mp3"/><media src="b.mp3"/></seq></body></smil>', base).length, 2);
  assert.equal(P.xmlEntries('<asx><entry><ref href="x/a.mp3"/></entry></asx>', base).length, 1);
  assert.equal(P.xmlEntries('<WinampXML><playlist><entry Playstring="file:C:\\m\\a.mp3"/></playlist></WinampXML>', base).length, 1);
});
t('cue: one file per track vs single image', () => {
  const multi = P.parseCUE('PERFORMER "A"\nTITLE "T"\nFILE "1.flac" WAVE\n TRACK 01 AUDIO\n  TITLE "x"\nFILE "2.flac" WAVE\n TRACK 02 AUDIO\n  TITLE "y"\n', base);
  assert.equal(multi.entries.length, 2); assert.equal(multi.album, 'T'); assert.equal(multi.albumArtist, 'A');
  const one = P.parseCUE('TITLE "T"\nFILE "all.flac" WAVE\n TRACK 01 AUDIO\n TRACK 02 AUDIO\n', base);
  assert.equal(one.entries.length, 1);
});
t('parsePlaylist reads from disk (utf-16 + bom)', () => {
  const f = path.join(tmp, 'x.m3u8'); fs.writeFileSync(f, '\uFEFF#EXTM3U\na.mp3\n');
  assert.equal(P.parsePlaylist(f).entries.length, 1);
  const w = path.join(tmp, 'y.wpl'); fs.writeFileSync(w, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('<smil><body><seq><media src="z.mp3"/></seq></body></smil>', 'utf16le')]));
  assert.equal(P.parsePlaylist(w).entries.length, 1);
});
t('folder scan is natural-sorted, recursive, audio only', () => {
  const d = path.join(tmp, 'f'); fs.mkdirSync(path.join(d, 'cd2'), { recursive: true });
  for (const n of ['10.mp3', '2.mp3', 'cover.jpg', 'notes.txt']) fs.writeFileSync(path.join(d, n), '');
  fs.writeFileSync(path.join(d, 'cd2', '1.flac'), '');
  const r = P.scanFolder(d).map(x => path.relative(d, x));
  assert.deepEqual(r, ['2.mp3', '10.mp3', path.join('cd2', '1.flac')]);
});
t('local art discovery', () => {
  const d = path.join(tmp, 'art'); fs.mkdirSync(d);
  for (const n of ['Cover.JPG', 'back.png', 'label_b.jpg', 'junk.jpg']) fs.writeFileSync(path.join(d, n), '');
  const a = P.findLocalArt(d);
  assert.ok(a.front && a.back && a.label_b && !a.label_a);
});

const tr = (...ds) => ds.map((d, i) => ({ title: 'T' + (i + 1), duration: d }));
t('duration split is balanced', () => {
  const s = durationSplit(tr(300, 300, 300, 300, 300, 300));
  assert.deepEqual(s, ['A', 'A', 'A', 'B', 'B', 'B']);
  assert.deepEqual(durationSplit(tr(600)), ['A']);
  const uneven = durationSplit(tr(900, 100, 100, 100)); assert.equal(uneven[0], 'A'); assert.equal(uneven[3], 'B');
});
t('discogs sides: by title, in any file order', () => {
  const list = [{ position: 'A1', title: 'Alpha' }, { position: 'A2', title: 'Beta' }, { position: 'B1', title: 'Gamma' }];
  assert.deepEqual(discogsSides([{ title: 'alpha' }, { title: 'BETA (remastered)' }, { title: 'Gamma' }], list), ['A', 'A', 'B']);
});
t('discogs sides: positional fallback + numeric positions rejected', () => {
  const list = [{ position: 'A1', title: 'x' }, { position: 'B1', title: 'y' }];
  assert.deepEqual(discogsSides([{ title: 'foo' }, { title: 'bar' }], list), ['A', 'B']);
  assert.equal(discogsSides([{ title: 'a' }], [{ position: '1', title: 'a' }]), null);
  assert.equal(discogsSides([{ title: 'a' }], [{ position: '1-1', title: 'a' }]), null);
});
t('assignSides: cd is single side, vinyl uses discogs else time', () => {
  assert.deepEqual(assignSides('cd', tr(1, 2), null), ['A', 'A']);
  assert.deepEqual(assignSides('vinyl', tr(100, 100), null), ['A', 'B']);
  assert.deepEqual(assignSides('cassette', [{ title: 'q' }, { title: 'w' }], [{ position: 'A1', title: 'q' }, { position: 'A2', title: 'w' }]), ['A', 'A']);
});
t('album keys are stable and mode-independent', () => {
  const s = { kind: 'album', artist: 'The Band', title: 'Rec (Deluxe)', tracks: [] };
  assert.equal(albumKey(s), albumKey({ ...s, artist: 'the band', title: 'rec' }));
  assert.notEqual(albumKey({ kind: 'single', tracks: [{ path: '/a' }] }), albumKey({ kind: 'single', tracks: [{ path: '/b' }] }));
});
t('release refs + durations', () => {
  assert.deepEqual(Providers.parseReleaseRef('https://www.discogs.com/release/249504-Rick-Astley-Never-Gonna-Give-You-Up'), { source: 'discogs', id: '249504' });
  assert.deepEqual(Providers.parseReleaseRef('https://musicbrainz.org/release/76df3287-6cda-33eb-8e9a-044b5e15ffdd'), { source: 'musicbrainz', id: '76df3287-6cda-33eb-8e9a-044b5e15ffdd' });
  assert.equal(Providers.parseReleaseRef('hello'), null);
  assert.equal(parseDuration('3:45'), 225); assert.equal(parseDuration('1:02:03'), 3723); assert.equal(parseDuration(''), 0);
});
t('release scoring prefers the right format', () => {
  const want = { artist: 'A', title: 'T' };
  const lp = scoreRelease({ title: 'T', artist: 'A', format: 'Vinyl, LP', source: 'discogs' }, want, 'vinyl', 10);
  const cd = scoreRelease({ title: 'T', artist: 'A', format: 'CD', source: 'discogs' }, want, 'vinyl', 10);
  assert.ok(lp > cd);
});

// databases: three physically separate files
let Store;
try { Store = require('../src/main/db').Store; } catch (e) { console.log('skip db tests:', e.message.split('\n')[0]); }
if (Store) {
  let store;
  try { store = new Store(path.join(tmp, 'db')); } catch (e) { console.log('skip db tests:', e.message.split('\n')[0]); }
  if (store) {
    t('three separate db files exist', () => { for (const m of ['vinyl', 'cd', 'cassette']) assert.ok(fs.existsSync(path.join(tmp, 'db', m + '.db'))); });
    t('save / load / isolate between modes', () => {
      const a = store.save('vinyl', { key: 'k1', kind: 'album', artist: 'X', title: 'Y', front: '/f.jpg', label_a: '/la.jpg', tracks: [{ title: 'one', duration: 10, side: 'A', path: '/1.mp3' }, { title: 'two', duration: 20, side: 'B', path: '/2.mp3' }] });
      assert.equal(a.tracks.length, 2); assert.equal(a.tracks[1].side, 'B');
      assert.ok(store.getByKey('vinyl', 'k1')); assert.equal(store.getByKey('cd', 'k1'), null); assert.equal(store.getByKey('cassette', 'k1'), null);
      a.title = 'Z'; a.tracks.pop(); const b = store.save('vinyl', a);
      assert.equal(b.title, 'Z'); assert.equal(b.tracks.length, 1); assert.equal(store.list('vinyl').length, 1);
      store.remove('vinyl', b.id); assert.equal(store.list('vinyl').length, 0);
    });
  }
}
// ---- format-specific art + library scanner
t('autoPick prefers art from the matched release in the same format, hides other formats\' disc art', () => {
  const pr = new Providers({ cacheDir: path.join(tmp, 'c1'), getSettings: () => ({}) });
  const cands = [
    { source: 'itunes', slot: 'front', url: 'dig', exact: false },
    { source: 'coverartarchive', slot: 'front', url: 'lp-front', exact: true },
    { source: 'audiodb', slot: 'label', url: 'cd-disc', exact: true, fmt: 'cd' },
    { source: 'coverartarchive', slot: 'label', url: 'lp-label', exact: true }];
  assert.equal(pr.autoPick(cands, 'vinyl').front.url, 'lp-front');
  assert.equal(pr.autoPick(cands, 'vinyl').label_a.url, 'lp-label');
  assert.equal(pr.autoPick(cands, 'cassette').label_a.url, 'lp-label');
  assert.equal(pr.autoPick(cands, 'vinyl').label_b, null);          // CD disc art never lands on a record
  assert.equal(pr.autoPick(cands, 'cd').label_b.url, 'cd-disc');
});
t('release scoring prefers the wanted format and penalises the others', () => {
  const want = { artist: 'A', title: 'T' };
  const lp = scoreRelease({ title: 'T', artist: 'A', format: '12" Vinyl', source: 'musicbrainz' }, want, 'vinyl', 10);
  const cd = scoreRelease({ title: 'T', artist: 'A', format: 'CD', source: 'musicbrainz' }, want, 'vinyl', 10);
  assert.ok(lp > cd + 40);
  assert.ok(scoreRelease({ title: 'T', artist: 'A', format: 'Cassette', source: 'musicbrainz' }, want, 'cassette', 10) > scoreRelease({ title: 'T', artist: 'A', format: 'CD', source: 'musicbrainz' }, want, 'cassette', 10));
});
const { findAlbumDirs, LibraryScanner } = require('../src/main/libscan');
const lib = path.join(tmp, 'lib');
for (const f of ['Artist/Album One/01.mp3', 'Artist/Album One/02.mp3', 'Artist/Double/CD1/a.flac', 'Artist/Double/CD2/b.flac', 'Loose/x.mp3', 'Empty/readme.txt']) {
  fs.mkdirSync(path.dirname(path.join(lib, f)), { recursive: true }); fs.writeFileSync(path.join(lib, f), 'x');
}
t('findAlbumDirs: one entry per album folder, multi-disc folded into the parent, non-audio ignored', () => {
  const r = findAlbumDirs(lib).map(a => path.relative(lib, a.dir).split(path.sep).join('/')).sort();
  assert.deepEqual(r, ['Artist/Album One', 'Artist/Double', 'Loose']);
  assert.equal(findAlbumDirs(lib).find(a => a.dir.endsWith('Double')).files.length, 2);
});
(async () => {
  try {
  const calls = []; const events = [];
    const fake = { resolve: async ({ mode, scan }) => { calls.push(mode + ':' + scan.title); } };
    const sc = new LibraryScanner({ library: fake, indexFile: path.join(tmp, 'idx.json'), cacheDir: path.join(tmp, 'c2'), emit: m => events.push(m.phase) });
    fs.mkdirSync(path.join(tmp, 'c2'), { recursive: true });
    const r1 = await sc.run({ roots: [lib], formats: ['vinyl', 'cd'] });
    assert.equal(r1.albums, 3); assert.equal(calls.length, 6); assert.ok(events.includes('done'));
    calls.length = 0;
    const r2 = await sc.run({ roots: [lib], formats: ['vinyl', 'cd'] });
    assert.equal(calls.length, 0); assert.equal(r2.unchanged, 3);
    pass++; console.log('ok   LibraryScanner files every album in each format and skips unchanged folders on re-scan');
  } catch (e) { console.error('FAIL LibraryScanner', e.message); process.exitCode = 1; }
  try {
    const { isNewer } = require('../src/main/updater'); const ai = require('../src/main/appinfo');
    assert.ok(isNewer('v0.2.0', '0.1.9') && isNewer('1.0.0', '0.9.9') && isNewer('0.1.10', '0.1.9'));
    assert.ok(!isNewer('0.1.0', '0.1.0') && !isNewer('v0.1.0', '0.2.0') && !isNewer('0.1.0-beta', '0.1.0'));
    assert.ok(ai.DONATE_URL.includes('business=section9agent%40hotmail.com') && ai.allowedUrls().has(ai.DONATE_URL));
    pass++; console.log('ok   update version compare + donate link');
  } catch (e) { if (/Electron failed to install/.test(e.message)) { console.log('skip updater (electron binary not installed here)'); } else { console.error('FAIL updater', e.message); process.exitCode = 1; } }
  try {
    const { durationSplit, sidesCount } = require('../src/main/sides');
    const mk = n => Array.from({ length: n }, () => ({ duration: 240 }));
    assert.equal(durationSplit(mk(10), 2).join(''), 'AAAAABBBBB');
    assert.equal(durationSplit(mk(20), 4).join(''), 'AAAAABBBBBCCCCCDDDDD');
    assert.equal(sidesCount(['A', 'B', 'C', 'D']), 4);
    pass++; console.log('ok   multi-record side splitting');
    const sd = require('../src/main/sides');
    const long = Array.from({ length: 30 }, (_, i) => ({ title: 't' + i, duration: 300 }));      // 150 min
    const cass = sd.capacitySplit('cassette', long, sd.capFor('cassette')), cdd = sd.capacitySplit('cd', long, sd.capFor('cd')), lp = sd.capacitySplit('vinyl', long, sd.capFor('vinyl'));
    const mins = (arr, L) => arr.reduce((a, l, i) => a + (l === L ? long[i].duration : 0), 0) / 60;
    assert.ok(new Set(cass).size >= 4 && [...new Set(cass)].every(L => mins(cass, L) <= 45), 'cassette sides <= 45 min');
    assert.ok([...new Set(cdd)].every(L => mins(cdd, L) <= 80) && new Set(cdd).size === 2, 'CD discs <= 80 min');
    assert.ok([...new Set(lp)].every(L => mins(lp, L) <= 25), 'vinyl sides <= 25 min');
    const mix = sd.capacitySplit('cassette', Array.from({ length: 10 }, () => ({ duration: 300 })), sd.capFor('cassette'));
    assert.strictEqual(mix.join(''), 'AAAAAAAAAB', 'cassette mix tape fills side A to 45 min first');
    pass++; console.log('ok   capacity limits (vinyl 25/side, cassette 90/tape, CD 80/disc)');
  } catch (e) { console.error('FAIL sides', e.message); process.exitCode = 1; }
  try {
    const sd = require('../src/main/sides'), db = require('../src/main/db');
    assert.ok(db.MODES.includes('micro'));
    const long = Array.from({ length: 30 }, (_, i) => ({ title: 't' + i, duration: 300 }));
    const mc = sd.capacitySplit('micro', long, sd.capFor('micro'));
    assert.ok([...new Set(mc)].every(L => mc.reduce((a, l, i) => a + (l === L ? 300 : 0), 0) / 60 >= 0) && new Set(mc).size >= 5, 'micro needs 5+ sides for 150 min');
    for (const L of new Set(mc)) assert.ok(mc.filter(l => l === L).length * 5 <= 30, 'micro side <= 30 min');
    pass++; console.log('ok   microcassette mode (own DB, 30 min/side)');
  } catch (e) { console.error('FAIL micro', e.message); process.exitCode = 1; }
  try {
    const sd = require('../src/main/sides'), db = require('../src/main/db');
    assert.ok(db.MODES.includes('reel'));
    const long = Array.from({ length: 40 }, (_, i) => ({ title: 't' + i, duration: 300 }));      // 200 min
    const gen = sd.capacitySplit('reel', long, 48 * 60), ret = sd.capacitySplit('reel', long, 32 * 60);
    for (const [r, m] of [[gen, 48], [ret, 32]]) for (const L of new Set(r)) assert.ok(r.filter(l => l === L).length * 5 <= m, 'reel side within capacity');
    assert.ok(new Set(ret).size > new Set(gen).size, 'retail reel needs more sides');
    pass++; console.log('ok   reel to reel mode (48 / 32 min a side)');
  } catch (e) { console.error('FAIL reel', e.message); process.exitCode = 1; }
  try {
    const { Store } = require('../src/main/db'), { Library } = require('../src/main/library');
    const d = fs.mkdtempSync(path.join(tmp, 'pb-')), art = path.join(d, 'art'), pre = path.join(d, 'pre');
    fs.mkdirSync(pre);
    const store = new Store(path.join(d, 'db'));
    const lib = new Library({ store, providers: { getSettings: () => ({ prebuiltDir: pre, unidentifiedSave: 'ask' }), cacheDir: path.join(d, 'cache') }, artDir: art });
    // its own small sample database, so the test doesn't depend on what the real pre-made database holds
    lib.prebuiltDirs = () => [pre]; lib.prebuiltEnabled = () => true;   // (a build-flags.json or settings may switch the real one off)
    fs.writeFileSync(path.join(pre, 'albums.json'), JSON.stringify([{ artist: 'A Tribe  Called Quest', title: 'Midnight Marauders', jcard: 'tribe-midjcard.png', labels: ['tribe-midsidea.png', 'tribe-midsideb.png'], color: 'Yellow' }]));
    fs.writeFileSync(path.join(pre, 'tribe-midjcard.png'), 'x'); fs.writeFileSync(path.join(pre, 'tribe-midsidea.png'), 'x');
    (async () => {
      const n = await lib.importPrebuilt('micro');
      const a = store.getByKey('micro', albumKey({ kind: 'album', artist: 'A Tribe Called Quest', title: 'Midnight Marauders', tracks: [] }));
      assert.ok(n >= 1 && a && a.jcard && a.label_a && !a.label_b, `prebuilt album imported with the images that exist (imported ${n}; found ${a ? JSON.stringify({ jcard: !!a.jcard, label_a: !!a.label_a, label_b: !!a.label_b }) : 'no album'})`);
      fs.writeFileSync(path.join(pre, 'tribe-midsideb.png'), 'x');
      await lib.importPrebuilt('micro');
      const b = store.getById('micro', a.id); assert.ok(b.label_b, 'later image picked up on next run');
      const data = await lib.readData(b.jcard); assert.ok(data.startsWith('data:image/'));
      const f = await lib.saveData('data:image/png;base64,AAAA', 'front'); assert.ok(fs.existsSync(f));
      pass++; console.log('ok   microcassette prebuilt import + image adjust save');
    })().catch(e => { console.error('FAIL prebuilt', e.message); process.exitCode = 1; });
  } catch (e) { if (!e || !e.skip) { console.error('FAIL prebuilt', e.message); process.exitCode = 1; } }
  // arcade: the game list identifies ROM sets by name and sorts them onto their family's shelf
  try {
    const { Arcade } = require('../src/main/arcade');
    const d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dd-arc-')), roms = path.join(d, 'roms'); fs.mkdirSync(roms);
    for (const n of ['sf2', 'mslug', 'ssf2', 'neogeo', 'notagame']) fs.writeFileSync(path.join(roms, n + '.zip'), 'x');
    const a = new Arcade({ userData: d, appRoot: path.join(__dirname, '..'), resources: null, getSettings: () => ({}) });
    (async () => {
      const r = await a.scan([roms]);
      const fam = Object.fromEntries(a.list().map(g => [g.name, g.family]));
      assert.ok(r.added === 3 && fam.sf2 === 'cps1' && fam.mslug === 'neogeo' && fam.ssf2 === 'cps2' && r.unknown.includes('notagame.zip'), 'arcade sets identified: ' + JSON.stringify({ r, fam }));
      pass++; console.log('ok   arcade ROM sets identified and shelved by board family');
    })().catch(e => { console.error('FAIL arcade', e.message); process.exitCode = 1; });
  } catch (e) { console.error('FAIL arcade', e.message); process.exitCode = 1; }
  // arcade: ROM repair - an incomplete set is made up for in the app's own folder (an older revision's file, a blank for a logic
  // chip), a set without its sound program is told apart, and the user's own files aren't touched
  try {
    const { RomRepair, parseList, explain, crc32 } = require('../src/main/romrepair');
    const d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dd-rep-')), roms = path.join(d, 'roms'), hx = b => crc32(b).toString(16).padStart(8, '0');
    const f = { prg: Buffer.alloc(64, 1), snd: Buffer.alloc(32, 2), pcm: Buffer.alloc(128, 3) };
    fs.mkdirSync(path.join(roms, 'game'), { recursive: true }); fs.mkdirSync(path.join(roms, 'shell'));
    fs.writeFileSync(path.join(roms, 'game', 'old_v1.u10'), Buffer.alloc(64, 9)); fs.writeFileSync(path.join(roms, 'game', 'game_snd.u5'), f.snd); fs.writeFileSync(path.join(roms, 'game', 'game_pcm.u6'), f.pcm); fs.writeFileSync(path.join(roms, 'shell', 'pal.u1'), Buffer.alloc(9, 4));
    const rom = (n, s, c, r) => `<rom name="${n}" size="${s}" crc="${c}" region="${r}" offset="0"/>`;
    const xml = n => `<mame><machine name="${n}">` + rom(n + '_v2.u10', 64, hx(f.prg), 'maincpu') + rom(n + '_snd.u5', 32, hx(f.snd), 'audiocpu') + rom(n + '_pcm.u6', 128, hx(f.pcm), 'oki') + rom('pal.u1', 9, hx(Buffer.alloc(9, 4)), 'plds') + '</machine></mame>';
    const rep = new RomRepair({ dir: d }); rep.list = async (_e, _v, n) => parseList(xml(n), n);
    (async () => {
      const a = await rep.repair('game', 'x', {}, [roms]), b = await rep.repair('shell', 'x', {}, [roms]), made = path.join(d, 'repaired', 'game');
      assert.ok(a.level === 'patched' && a.older.length === 1 && a.blank.join() === 'pal.u1', 'repaired: ' + JSON.stringify(a));
      assert.ok(fs.readFileSync(path.join(made, 'game_v2.u10'))[0] === 9 && fs.statSync(path.join(made, 'pal.u1')).size === 9 && fs.readdirSync(path.join(roms, 'game')).length === 3, 'the made-up files are in the app folder only');
      assert.ok(b.level === 'gone' && /missing files|nearly empty/.test(explain(b, 'Shell')) && !fs.existsSync(path.join(d, 'repaired', 'shell')), 'an empty set is told apart: ' + JSON.stringify(b));
      const nb = parseList('<machine name="neo"><biosset name="euro"/><biosset name="uni"/><rom name="a" size="4" crc="1" bios="euro"/><rom name="b" size="4" crc="2" bios="uni"/><rom name="c" size="4" crc="3"/></machine>', 'neo').neo.roms.map(r => r.name).join();
      assert.strictEqual(nb, 'a,c', 'spare BIOS versions are not missing files'); assert.strictEqual(explain({ level: 'unknown' }, 'x'), null);
      { const { Arcade } = require('../src/main/arcade'), a = new Arcade({ userData: fs.mkdtempSync(path.join(require('os').tmpdir(), 'dd-m3-')), appRoot: path.join(__dirname, '..'), resources: null, getSettings: () => ({}) });
        for (const [n, c] of [['lemans24', 41], ['von2', 49], ['dirtdvls', 16], ['skichamp', 18], ['lamachin', 16]]) assert.strictEqual((a.m1For(n) || { tracks: [] }).tracks.length, c, n + ' tracks'); assert.ok(a.m1For('dayto2pe').tracks.length > 10);
        const heard = { game: 3.8, attract: 50 }; a.listen = async (_n, o) => ({ heard: heard[o.mode], listened: 40, peak: 1, error: null, env: [] }); a.info = () => ({ family: 'igs' });
        const r = await a.checkOne({ name: 'ddp2', title: 'x', exists: true }); assert.ok(r.status === 'game' && r.mode === 'attract'); heard.attract = 9; assert.strictEqual((await a.checkOne({ name: 'ddp2', title: 'x', exists: true })).status, 'silent', 'a boot jingle is not music'); }
      fs.writeFileSync(path.join(roms, 'packed.7z'), 'x'); const c = await rep.repair('packed', 'x', {}, [roms]);
      assert.ok(c.level === 'unknown' && !explain(c, 'Packed'), 'a .7z is left to MAME, not called empty: ' + JSON.stringify(c));
      pass++; console.log('ok   arcade ROM repair (older revision, blank chips; empty sets told apart)');
    })().catch(e => { console.error('FAIL romrepair', e.message); process.exitCode = 1; });
  } catch (e) { console.error('FAIL romrepair', e.message); process.exitCode = 1; }
  // arcade: M1's database names the tracks, and games it doesn't document are left off the shelves
  try {
    const { Arcade } = require('../src/main/arcade');
    const d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dd-m1-')), roms = path.join(d, 'roms'); fs.mkdirSync(roms);
    for (const n of ['mslug', 'sfa3', 'dkong']) fs.writeFileSync(path.join(roms, n + '.zip'), 'x');
    const a = new Arcade({ userData: d, appRoot: path.join(__dirname, '..'), resources: null, getSettings: () => ({}) });
    (async () => {
      const r = await a.scan([roms]), names = a.list().map(g => g.name).sort();
      const ms = await a.readSoundRom('mslug'), sf = a.m1Sound('sfa3');
      assert.ok(r.skipped === 1 && names.join() === 'mslug,sfa3', 'only M1 games shelved: ' + JSON.stringify({ r, names }));
      assert.ok(ms.method === 'm1' && ms.tracks.some(t => t.code === 33 && /Mission 1/.test(t.title) && t.kind === 'music'), 'mslug tracks from M1');
      assert.ok(sf.stop === 0xff00 && sf.tracks.find(t => t.code === 1).secs === 28, 'sfa3 stop code and track length');
      pass++; console.log('ok   arcade track lists from M1 (named tracks, only documented games)');
    })().catch(e => { console.error('FAIL m1', e.message); process.exitCode = 1; });
  } catch (e) { console.error('FAIL m1', e.message); process.exitCode = 1; }
  // floppy: a MIDI file's title, length and display data
  try {
    const { Midi } = require('../src/main/midi');
    const d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dd-midi-')), f = path.join(d, 'scale.mid');
    // a tiny type-0 file: tempo 120, C major scale of quarter notes on channel 1
    const ev = [0x00, 0xff, 0x03, 5, ...Buffer.from('Scale'), 0x00, 0xff, 0x51, 3, 0x07, 0xa1, 0x20];
    [60, 62, 64, 65, 67, 69, 71, 72].forEach(n => ev.push(0x00, 0x90, n, 100, 0x83, 0x60, 0x80, n, 0));
    ev.push(0x00, 0xff, 0x2f, 0x00);
    const trk = Buffer.from(ev), hdr = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0]), th = Buffer.from([0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 0]); th.writeUInt32BE(trk.length, 4);
    fs.writeFileSync(f, Buffer.concat([hdr, th, trk]));
    const m = new Midi({ userData: d, appRoot: path.join(__dirname, '..') });
    (async () => {
      const t = await m.tags(f), dsp = await m.display(f);
      assert.ok(t.title === 'Scale' && Math.abs(t.duration - 6.5) < 0.3, 'midi tags ' + JSON.stringify(t));
      assert.ok(dsp.notes.length === 24 && dsp.tempos[0][1] === 120 && dsp.beats[1 * 3 + 2] === 2, 'midi display data');
      pass++; console.log('ok   MIDI file title, length and display data');
    })().catch(e => { console.error('FAIL midi', e.message); process.exitCode = 1; });
  } catch (e) { console.error('FAIL midi', e.message); process.exitCode = 1; }
  // the IGS PGM sound core: a tiny Z80 program sets up one looping voice of a 256-sample sine; it must come out at
  // 33075 / 256 Hz, from both speakers, and a latch write must raise the NMI
  (async () => {
    const { PgmSound } = await import('../src/main/pgm-core.mjs');
    const code = [], out = (port, v) => code.push(0x01, port & 0xff, port >> 8, 0x3e, v, 0xed, 0x79);
    const reg = (r, hi, lo) => { out(0x8001, r); if (lo !== undefined) out(0x8002, lo); if (hi !== undefined) out(0x8003, hi); };
    reg(0x4f, undefined, 0); reg(0x11, 0); reg(0x01, 0x04, 0x00); reg(0x0a, 0, 0); reg(0x0b, 0, 0); reg(0x02, 0, 0); reg(0x03, 0);
    reg(0x04, 0x00, 0x10); reg(0x05, 0); reg(0x0c, 0x7f); reg(0x09, 0xff, 0xf0); reg(0x0d, 0x03); reg(0x00, 0x0c); reg(0x10, 0x00);
    code.push(0x18, 0xfe);                                                     // JR $
    const ram = Buffer.alloc(65536); Buffer.from(code).copy(ram, 0x100); ram[0] = 0xc3; ram[1] = 0x00; ram[2] = 0x01;     // JP 0100
    ram[0x66] = 0x3e; ram[0x67] = 0x5a; ram[0x68] = 0x32; ram[0x69] = 0x00; ram[0x6a] = 0x70; ram[0x6b] = 0xed; ram[0x6c] = 0x45;   // NMI: (7000) = 5A, RETN
    const rom = Buffer.alloc(1 << 20); for (let i = 0; i < 256; i++) rom[i] = Math.round(Math.sin(i / 256 * 2 * Math.PI) * 100) & 0xff;
    const b = new PgmSound(ram, rom), f = b.render(33075);
    let cross = 0, peakL = 0, peakR = 0;
    for (let i = 2; i < f.length; i += 2) { if (f[i - 2] < 0 && f[i] >= 0) cross++; peakL = Math.max(peakL, Math.abs(f[i])); peakR = Math.max(peakR, Math.abs(f[i + 1])); }
    assert.ok(Math.abs(cross - 33075 / 256) <= 2, 'pgm core pitch: ' + cross + ' Hz');
    assert.ok(peakL > 0.05 && Math.abs(peakL - peakR) < 0.02 * peakL, 'pgm core level / pan: ' + peakL + ' ' + peakR);
    b.send(1, 0x12); b.render(100);
    assert.ok(b.ram[0x7000] === 0x5a && b.latch[1] === 0x12, 'pgm core NMI');
    pass++; console.log('ok   IGS PGM sound core: Z80 program drives an ICS2115 voice (pitch, pan, NMI)');
  })().catch(e => { console.error('FAIL pgm core', e.message); process.exitCode = 1; });
  // the PGM capture: a log of what the 68000 sent becomes one event list per sound-test code
  try {
    const PG = require('../src/main/pgm');
    const ev = PG.parseLog('S 1.0 6 4800 65535\nS 1.0000001 8 0100 65535\nM 1.0000002 1 1\nS 5.0 6 4900 65535\nM 5.0000002 1 1\n');
    const sp = PG.splitByCode(ev, [{ t: 0.5 }, { code: 3, t: 0.9 }, { t: 4 }, { code: 4, t: 4.9 }]);
    assert.ok(ev[0][1] === 'r' && ev[0][2] === 6 && ev[0][3] === '12c00064', 'capture blocks ' + JSON.stringify(ev[0]));
    assert.ok(sp.tracks.length === 2 && sp.tracks[0].code === 3 && sp.tracks[0].ev.length === 2 && sp.tracks[0].ev[0][0] === 0, 'capture split ' + JSON.stringify(sp.tracks));
    // a bank table in a program ROM: marker, [pointer, length] pairs, then the first piece's data (0081...)
    const rom = Buffer.alloc(0x400), w16 = (a, v) => rom.writeUInt16BE(v, a), w32 = (a, v) => rom.writeUInt32BE(v, a);
    w16(0x100, 0x0081); w16(0x102, 0x1111); w16(0x200, 0x0081); w16(0x202, 0x2222);
    w16(0x300, 0x0086); w32(0x302, 0x100); w16(0x306, 2); w32(0x308, 0x200); w16(0x30c, 2); w16(0x30e, 0x0081);
    const banks = PG.findBanks(rom);
    assert.ok(banks.length === 1 && banks[0].ents.length === 2 && banks[0].ents[1][0] === 0x200, 'bank table ' + JSON.stringify(banks));
    const cap = { banks: [banks[0].ents.map(([p, l]) => rom.subarray(p, p + l * 2).toString('hex'))], countHigh: false, tpl: [[-0.00004, 'm', 3, 0xf1], [0.000006, 'm', 1, 1]] };
    const up = PG.eventsFor(cap, { bank: 0, slot: 1 }), r = up.filter(e => e[1] === 'r');
    assert.ok(r[0][2] === 0x52 && r[0][3] === '0002' && r[1][2] === 0x70 && r[1][3] === '00800480' && r[2][2] === 0x8000 && r[3][2] === 0x8004 && r[4][3] === '10ff0100', 'bank upload ' + JSON.stringify(r));
    // the later driver's song descriptors: [map length, rows, columns, -] [map ->] [lengths ->] [body ->] [size], instruments after
    const r2 = Buffer.alloc(0x103000), W16 = (a, v) => r2.writeUInt16BE(v, a), W32 = (a, v) => r2.writeUInt32BE(v, a);
    r2[0x101000] = 2; r2[0x101001] = 1; r2[0x101002] = 2; W32(0x101004, 0x100100); W32(0x101008, 0x100200); W32(0x10100c, 0x100300); W16(0x101010, 6);
    r2[0x100100] = 7; r2[0x100101] = 8; W16(0x100200, 4); W16(0x100202, 2); r2.fill(0x55, 0x100300, 0x100306); r2.fill(0x99, 0x101012, 0x101012 + 0xdc0);
    const sets = PG.findSongSets(r2);
    assert.ok(sets.length === 1 && sets[0].songs.length === 1 && sets[0].songs[0].lens.join() === '4,2' && sets[0].inst.startsWith('9999'), 'song sets ' + JSON.stringify(sets.map(x => x.at)));
    const u = PG.setUpload(sets[0], true), song = Buffer.from(u[1][1], 'hex');
    // $a600: header 02 01 02 00, map 07 08, pointers to the body ($a60a) and 4 bytes on ($a60e), then the body
    assert.ok(u[0][0] === 0x70 && u[0][1] === '00a6' && u[1][0] === 0xa600 && song.toString('hex') === '0201020007080aa60ea6555555555555' && u[2][1] === '0100' && u[3][0] === 0x6840, 'set upload ' + JSON.stringify(u.map(x => [x[0], x[1].slice(0, 40)])));
    // watch mode: what the game had loaded when it said "play" (2 slots), and that message, for each slot
    const wev = [[5, 'r', 0x52, '0002'], [5, 'r', 0x70, '00800480'], [5, 'r', 0x8000, '00810101'], [6, 'm', 1, 1], [6, 'r', 6, '10ff0000']];
    const wt = PG.watchTracks(wev, 1, false);
    assert.ok(wt.length === 2 && wt[1].ev.some(e => e[2] === 6 && e[3] === '10ff0100') && wt[1].ev.some(e => e[2] === 0x8000 && e[3] === '00810101'), 'watch ' + JSON.stringify(wt));
    pass++; console.log('ok   IGS PGM capture split into codes; music banks, song sets and watched loads made into tracks as the game sends them');
  } catch (e) { console.error('FAIL pgm capture', e.message); process.exitCode = 1; }
  // .7z ROM sets read like .zip: names, by name, by CRC (7-Zip in WebAssembly, run as a child process)
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-7z-')), a = path.join(dir, 'a.rom'), b = path.join(dir, 'b.rom');
    fs.writeFileSync(a, Buffer.from('digi-deck 7z test A')); fs.writeFileSync(b, Buffer.alloc(5000, 7));
    const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, '..', 'src', 'main', 'sevenzip-run.js'), 'a', '-bd', path.join(dir, 'set.7z'), a, b]);
    assert.ok(r.status === 0, '7z pack ' + r.stderr);
    const z = require('../src/main/psf').openZip(path.join(dir, 'set.7z'));
    assert.ok(z.names.sort().join() === 'a.rom,b.rom' && String(z.read('a.rom')) === 'digi-deck 7z test A', '7z names/read ' + z.names);
    const crc = require('zlib').crc32 ? require('zlib').crc32(Buffer.alloc(5000, 7)) : null;
    if (crc !== null) assert.ok(z.readCrc(crc) && z.readCrc(crc).length === 5000, '7z by CRC');
    pass++; console.log('ok   .7z sets read like .zip (by name and by CRC)');
  } catch (e) { console.error('FAIL 7z', e.message); process.exitCode = 1; }
  // music sets: GENH audio decodes, and a set named for its game ("Rumble Fish, The.zip") is matched to the MAME set
  try {
    const PSF = require('../src/main/psf');
    const h = Buffer.alloc(64); h.write('GENH', 0); h.writeUInt32LE(1, 4); h.writeUInt32LE(22050, 12); h.writeUInt32LE(5, 24); h.writeUInt32LE(64, 28);
    const body = Buffer.alloc(2205); for (let i = 0; i < body.length; i++) body[i] = (Math.round(Math.sin(i / 10) * 100) & 0xff);
    const g = PSF.decodeGenh(Buffer.concat([h, body]));
    assert.ok(g.samples === 2205 && g.rate === 22050 && Math.abs(g.channelsData[0][15] - Math.round(Math.sin(1.5) * 100) / 128) < 1e-6, 'genh decode');
    const { Arcade } = require('../src/main/arcade'), sniff = PSF.sniffSet; PSF.sniffSet = () => ({ files: 1, game: '' });
    const a = new Arcade({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'dd-ms-')), appRoot: path.join(__dirname, '..'), resources: null, getSettings: () => ({}) });
    const got = ['Rumble Fish, The.zip', 'Salary Man Kintarou.zip', 'Dolphin Blue.zip', 'My Holiday Photos.zip'].map(f => a.musicSetGame('/x/' + f)); PSF.sniffSet = sniff;
    assert.deepStrictEqual(got, ['rumblef', 'salmankt', 'dolphin', null], 'music set matching ' + got);
    pass++; console.log('ok   music sets (DSF / GENH) matched to their games, GENH audio decoded');
  } catch (e) { console.error('FAIL music sets', e.message); process.exitCode = 1; }
  // Sega NAOMI: MAME's boards with the AICA are a family of their own, play from DSF sets, and sets named for them are matched
  try {
    const { Arcade } = require('../src/main/arcade'), PSF = require('../src/main/psf'), sniff = PSF.sniffSet; PSF.sniffSet = () => ({ files: 1, game: '' });
    const a = new Arcade({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'dd-nm-')), appRoot: path.join(__dirname, '..'), resources: null, getSettings: () => ({}) });
    assert.deepStrictEqual(['ggx', 'mvsc2', 'cvs2', 'dolphin', 'sf2'].map(n => a.info(n).family), ['naomi', 'naomi', 'naomi', 'atomiswave', 'cps1'], 'families');
    assert.ok(a.info('cvs2').gdrom && !a.info('ggx').gdrom && a.playable('ggx'), 'gd-rom / playable');
    const got = ['Guilty Gear X.zip', 'Marvel vs. Capcom 2.zip', 'Ikaruga.zip'].map(f => a.musicSetGame('/x/' + f)); PSF.sniffSet = sniff;
    assert.deepStrictEqual(got, ['ggx', 'mvsc2', 'ikaruga'], 'naomi music sets ' + got);
    assert.deepStrictEqual(['vf', 'vf2', 'hotd', 'scud'].map(n => a.info(n).family), ['model1', 'model2', 'model2', 'model3'], 'model families');
    assert.ok(/model2_serial_w/.test(a.luaScript('track', { code: 7, stop: 255 })) && /midich, 0x10/.test(a.luaScript('track', { code: 7 })) && /i8251_device::write/.test(a.luaScript('track', { code: 7 })) && /ymz774_device::write/.test(a.luaScript('track', { code: 7 })), 'model 2 midi drive');
    pass++; console.log('ok   Sega NAOMI games on their own shelf, playing from DSF sets; Sega Model 1/2/3 shelves, Model 2/3 driven over the SCSP MIDI port');
  } catch (e) { console.error('FAIL naomi', e.message); process.exitCode = 1; }
  // the console library: rips sorted onto their consoles from their own tags (loose, folders, zip, 7z), and box art matched in
  // LaunchBox's database (read as a stream out of Metadata.zip)
  try {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-con-')); require('./console-fixtures').make(d);
    const { Consoles } = require('../src/main/consoles'), { LaunchBox, buildIndex, ARCADE_PLATFORMS } = require('../src/main/launchbox');
    const C = new Consoles({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'dd-conu-')) });
    const r = C.scan([d]), L = C.list(), by = c => L.find(g => g.console === c) || {};
    assert.strictEqual(r.added, 6, 'six games');
    assert.deepStrictEqual(['nes', 'snes', 'gb', 'genesis', 'gamegear', 'ps1'].map(c => by(c).title), ['Mega Man 2', 'Super Mario World', 'Tetris', 'Streets of Rage 2', 'Sonic the Hedgehog', 'Final Fantasy VII'], 'consoles and titles');
    assert.deepStrictEqual([by('nes').tracks.length, by('nes').year, by('nes').publisher, by('snes').tracks[1].length, by('ps1').tracks[0].length], [24, '1990', 'Capcom', 120, 165], 'tracks and tags');
    C.lb.load(await buildIndex(path.join(d, 'Metadata.zip')));
    const f = (t, p) => (C.lb.find(t, [p]) || {}).name;
    assert.deepStrictEqual([f('Mega Man II', 'Nintendo Entertainment System'), f('Bare Knuckle 2', 'Sega Genesis'), f('Mega Man 2', 'Sega Genesis')], ['Mega Man 2', 'Streets of Rage 2', undefined], 'launchbox matching');
    assert.ok(/mm2-us\.jpg$/.test(C.lb.find('Mega Man 2', ['Nintendo Entertainment System']).images.front), 'US box first');
    // the arcade's games are in it too, apart from a console's game of the same name
    const am = C.lb.find('Mega Man 2', ARCADE_PLATFORMS); assert.ok(am && am.platform === 'Arcade' && /mm2-flyer\.jpg$/.test(am.images.flyer) && /mm2-marquee\.png$/.test(am.images.marquee), 'arcade flyer and marquee');
    assert.deepStrictEqual([...new Set((await C.lbPictures('Mega Man 2', 'Arcade')).map(x => x.title))], ['Mega Man 2 (Arcade, 1996) - Flyer', 'Mega Man 2 (Arcade, 1996) - Marquee'].sort((a, b) => a < b ? 1 : -1).sort(), 'and in the web picker');
    // by ROM set (Mame.xml says which game each is), a clone as its parent; else by title
    assert.strictEqual(C.lb.findArcade(['mm2ax', 'mm2a'], []).id, '4'); assert.strictEqual(C.lb.findArcade(['MM2A'], ['Something Else']).id, '4'); assert.strictEqual(C.lb.findArcade(['zzz'], ['Mega Man 2']).id, '4'); assert.strictEqual(C.lb.findArcade(['zzz', ''], ['Something Else']), null);
    assert.ok((await C.lbPictures('mm2a', 'Arcade'))[0].title.startsWith('Mega Man 2 (Arcade'));
    // made ready by two jobs at once: read once, from the Metadata.zip that's there; an older version's index goes
    const lbd = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-lb-')); fs.copyFileSync(path.join(d, 'Metadata.zip'), path.join(lbd, 'Metadata.zip')); fs.writeFileSync(path.join(lbd, 'launchbox-index-5.json'), '[]'); const LB = new LaunchBox({ dir: lbd }), one = LB.ready(), two = LB.ready({ local: true }); assert.strictEqual(one, two); await one;
    assert.ok(LB.find('Final Fantasy VII', ['Sony Playstation'])); assert.deepStrictEqual(fs.readdirSync(lbd).sort(), ['Metadata.zip', path.basename(LB.indexFile)].sort());
    pass++; console.log('ok   console library: rips sorted by console from their tags; LaunchBox box art matched');
  } catch (e) { console.error('FAIL console library', e.stack); process.exitCode = 1; }
  // NEZplug .m3u playlists name, time and order a GBS set's tracks, and leave out the ones they don't list
  try {
    const { gamesFromFiles } = require('../src/main/consoles');
    const gbs = Buffer.alloc(0x70); gbs.write('GBS', 0, 'latin1'); gbs[4] = 40; gbs[5] = 1; gbs.write('Pokemon Blue', 0x10, 'latin1');
    const F = { 'A.gbs': gbs, '01 Opening.m3u': Buffer.from('A.gbs::GBS,0,Opening - Junichi Masuda - Pokemon Blue - 1996 Game Freak\\, Nintendo,0:12,,1\n', 'latin1'),
      '02 Town.m3u': Buffer.from('A.gbs::GBS,3,Pallet Town\\, Theme,1:04,,10\n', 'latin1') };
    const [g] = gamesFromFiles('set.zip', Object.keys(F), n => F[n]);
    assert.deepStrictEqual(g.tracks.map(t => [t.title, t.sub, t.length, t.fade]), [['Opening', 0, 12, 1], ['Pallet Town, Theme', 3, 64, 10]]);
    assert.strictEqual(g.title, 'Pokemon Blue');
    pass++; console.log('ok   m3u playlists: GBS tracks named, timed and ordered from the set\'s .m3u files');
  } catch (e) { console.error('FAIL m3u playlists', e.stack); process.exitCode = 1; }
  // 32X and Virtual Boy VGMs: told apart by their chips (PWM, VSU), and folders named for them; Windows paths don't become names
  try {
    const { vgmTags, folderConsole, gamesFromFiles } = require('../src/main/consoles');
    const vgm = (ver, set) => { const b = Buffer.alloc(0x100); b.write('Vgm ', 0, 'latin1'); b.writeUInt32LE(ver, 8); for (const [o, v] of set) b.writeUInt32LE(v, o); return b; };
    assert.strictEqual(vgmTags(vgm(0x171, [[0x2c, 7670454], [0x70, 23011361]])).console, '32x');
    assert.strictEqual(vgmTags(vgm(0x171, [[0xc4, 5000000]])).console, 'virtualboy');
    assert.strictEqual(vgmTags(vgm(0x171, [[0x2c, 7670454]])).console, 'genesis');
    assert.strictEqual(folderConsole('C:\\Music\\Sega 32X\\Knuckles.zip'), '32x');
    assert.strictEqual(folderConsole('C:\\Music\\Virtual Boy\\Wario.zip'), 'virtualboy');
    const F = { 'a.vgm': vgm(0x171, [[0x2c, 7670454], [0x18, 44100]]) };
    const [g] = gamesFromFiles('C:\\Users\\me\\Console player\\Genesis\\Sonic', Object.keys(F), n => F[n]);
    assert.strictEqual(g.title, 'Sonic');
    pass++; console.log('ok   32X / Virtual Boy: VGMs sorted by their chips and folders; folder names from Windows paths');
  } catch (e) { console.error('FAIL 32X / Virtual Boy', e.stack); process.exitCode = 1; }
  // formats only vgmstream or Game_Music_Emu know, the console from the folder: AFC (GameCube), SVAG (PS2), GENH, SGC (Game Gear)
  try {
    const { gamesFromFiles } = require('../src/main/consoles');
    const one = (dir, names) => gamesFromFiles(dir, names, () => Buffer.alloc(64))[0];
    assert.strictEqual(one('C:\\Music\\Gamecube\\Luigi.zip', ['TMansion.afc']).console, 'gamecube');
    assert.strictEqual(one('/music/PS2/DDR.zip', ['BGM01.svag', 'BGM03.svag']).tracks.length, 2);
    assert.strictEqual(one('/music/Dreamcast/Suzuki.zip', ['01.GENH']).console, 'dreamcast');
    const sgc = Buffer.alloc(0xa0); sgc.write('SGC\x1a', 0, 'latin1'); sgc[0x25] = 5; sgc[0x28] = 1;
    const g = gamesFromFiles('/music/x.zip', ['G-1.sgc'], () => sgc)[0]; assert.strictEqual(g.console, 'gamegear'); assert.strictEqual(g.tracks.length, 5);
    pass++; console.log('ok   streams any console uses (AFC, SVAG, GENH...) and SGC sets are picked up');
  } catch (e) { console.error('FAIL more formats', e.stack); process.exitCode = 1; }
  // console playback: a track through its engine's render thread (GBA viogsf, PSG through Game_Music_Emu, DSP through vgmstream)
  try {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-cons-')); require('./console-fixtures').makeSound(d);
    const { Consoles } = require('../src/main/consoles'), C = new Consoles({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'dd-consu-')) });
    for (const f of fs.readdirSync(d)) C.scan([path.join(d, f)]);
    const got = {};
    for (const g of C.list()) got[g.console] = await new Promise(res => {
      let n = 0, s2 = 0, err = null, r;
      const fin = () => res({ err, secs: n / 88200, rms: Math.sqrt(s2 / Math.max(1, n)), engine: r && r.engine });
      const sender = { isDestroyed: () => false, send: (_c, m) => { if (m.error) err = m.error; if (m.pcm) { const b = Buffer.from(m.pcm); for (let i = 0; i < b.length; i += 2) { const v = b.readInt16LE(i); s2 += v * v; } n += b.length / 2; } if (m.end || m.error) fin(); } };
      r = C.play(g.id, 0, { sender });
    });
    for (const [c, eng, secs] of [['gba', 'viogsf (VBA-M)', 5], ['sms', 'libvgm', 3], ['gamecube', 'vgmstream', 3]]) {
      const x = got[c]; assert.ok(x, 'no ' + c + ' game'); assert.ok(!x.err, c + ': ' + x.err);
      assert.strictEqual(x.engine, eng, c + ' engine'); assert.ok(Math.abs(x.secs - secs) < 0.6, `${c} played ${x.secs.toFixed(1)} s`); assert.ok(x.rms > 300, c + ' silent');
    }
    pass++; console.log('ok   console playback: GSF, VGM and DSP rendered by their engines, lengths and fades from the tags');
  } catch (e) { console.error('FAIL console playback', e.stack); process.exitCode = 1; }
  // Dreamcast streams: ADX, and AHX (CRI's MPEG Layer II) through vgmstream's mpg123
  try {
    const { Consoles } = require('../src/main/consoles'), C = new Consoles({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'dd-dcu-')) });
    C.scan([path.join(__dirname, 'fixtures', 'dreamcast')]); const [g] = C.list();
    assert.ok(g && g.console === 'dreamcast', 'not shelved as Dreamcast: ' + (g && g.console));
    for (let i = 0; i < g.tracks.length; i++) {
      const x = await new Promise(res => { let n = 0, s2 = 0, err = null; const sender = { isDestroyed: () => false, send: (_c, m) => { if (m.error) { err = m.error; res({ err }); } if (m.pcm) { const b = Buffer.from(m.pcm); for (let k = 0; k < b.length; k += 2) { const v = b.readInt16LE(k); s2 += v * v; } n += b.length / 2; } if (m.end) res({ n, rms: Math.sqrt(s2 / Math.max(1, n)) }); } }; C.play(g.id, i, { sender }); });
      assert.ok(!x.err, g.tracks[i].file + ': ' + x.err); assert.ok(x.rms > 300, g.tracks[i].file + ' silent');
    }
    pass++; console.log('ok   Dreamcast streams: ADX and AHX play through vgmstream');
  } catch (e) { console.error('FAIL Dreamcast streams', e.stack); process.exitCode = 1; }
  // tracker modules and PC music (floppy deck): a hand-made ProTracker MOD through libopenmpt and an id Software IMF through
  // AdPlug - title and length, the tracker screen's patterns and row timeline, and a rendered WAV with sound in it
  try {
    const { Tracker, isTracker } = require('../src/main/tracker'), T = new Tracker({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'dd-trk-')) });
    assert.ok(isTracker('a/b/song.xm') && isTracker('mod.tune') && isTracker('x.rad') && !isTracker('x.mid') && !isTracker('x.mp3'), 'tracker extensions');
    for (const [f, eng, title] of [['digideck.mod', 'openmpt', 'DIGI-DECK TEST TUNE'], ['digideck.imf', 'adplug', 'digideck']]) {
      const p = path.join(__dirname, 'fixtures', 'tracker', f), tg = await T.tags(p), d = await T.display(p);
      assert.strictEqual(tg.title, title, f + ' title'); assert.ok(tg.duration > 3, f + ' length ' + tg.duration);
      assert.strictEqual(d.engine, eng, f + ' engine'); assert.ok(d.timeline.t.length > 10, f + ' rows'); assert.ok(d.patterns[d.orders[0]].length, f + ' pattern');
      const j = await T.open(p), wav = j.complete ? j.file : await j.done, b = fs.readFileSync(wav);
      let s2 = 0, n = 0; for (let k = 44; k < b.length; k += 2) { const v = b.readInt16LE(k); s2 += v * v; n++; }
      assert.ok(Math.sqrt(s2 / n) > 200, f + ' silent');
    }
    assert.ok(/C-5 01/.test((await T.display(path.join(__dirname, 'fixtures', 'tracker', 'digideck.mod'))).patterns[0][0][0]), 'MOD first note');
    T.stop(); pass++; console.log('ok   tracker modules and PC music: MOD (libopenmpt) and IMF (AdPlug) read, shown and rendered');
  } catch (e) { console.error('FAIL tracker modules', e.stack); process.exitCode = 1; }
  // floppy deck extras: VGM / VGZ (libvgm, with the notes read from the log for the screen) and HMP (Descent's MIDI, converted)
  try {
    const { Tracker } = require('../src/main/tracker'), T = new Tracker({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'dd-vgm-')) });
    const rms = b => { let s2 = 0; for (let k = 44; k < b.length; k += 2) { const v = b.readInt16LE(k); s2 += v * v; } return Math.sqrt(s2 / ((b.length - 44) / 2)); };
    for (const [f, opl, first] of [['adlib.vgz', true, 'C-4 3F'], ['tandy.vgm', false, 'A-4 0D']]) {
      const p = path.join(__dirname, 'fixtures', 'tracker', f), d = await T.display(p);
      assert.strictEqual(d.engine, 'vgm', f); assert.strictEqual(!!d.opl, opl, f + ' OPL'); assert.strictEqual(d.patterns[0][0][0], first, f + ' first note');
      const j = await T.open(p), w = j.complete ? j.file : await j.done; assert.ok(rms(fs.readFileSync(w)) > 300, f + ' silent');
    }
    T.stop();
    const { toSmf } = require('../src/main/hmp'), smf = toSmf(fs.readFileSync(path.join(__dirname, 'fixtures', 'tracker', 'descent-style.hmp')));
    assert.strictEqual(smf.toString('latin1', 0, 4), 'MThd'); assert.ok(!smf.includes(Buffer.from([0xb0, 110, 0x80])), 'loop marker kept');
    const { Midi } = require('../src/main/midi'), M = new Midi({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'dd-hmp-')), appRoot: path.join(__dirname, '..') });
    const hp = path.join(__dirname, 'fixtures', 'tracker', 'descent-style.hmp'), tg = await M.tags(hp); assert.ok(tg.duration > 3.5, 'HMP length ' + tg.duration);
    const j = await M.open(hp), w = j.complete ? j.file : await j.done; assert.ok(rms(fs.readFileSync(w)) > 100, 'HMP silent'); M.stop();
    pass++; console.log('ok   floppy extras: VGM / VGZ with OPL and SN76489 note views, HMP converted and played as MIDI');
  } catch (e) { console.error('FAIL floppy extras', e.stack); process.exitCode = 1; }
  // MAME 0.278+ records one channel per speaker (mono for most older boards, 4+ for some, with a longer header): the deck's
  // stereo copy is right whatever MAME writes
  try {
    const { wavFollower } = require('../src/main/arcade');
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-wav-'));
    for (const [ch, ext] of [[1, false], [2, false], [4, true]]) {
      const fl = ext ? 40 : 16, h = Buffer.alloc(28 + fl); h.write('RIFF', 0); h.write('WAVEfmt ', 8); h.writeUInt32LE(fl, 16); h.writeUInt16LE(ext ? 0xfffe : 1, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(48000, 24); h.writeUInt16LE(16, 34); h.write('data', 20 + fl);
      const raw = path.join(d, ch + '.mame.wav'), out = path.join(d, ch + '.wav'), f = wavFollower(raw, out); fs.writeFileSync(raw, h);
      const pcm = Buffer.alloc(4800 * ch * 2); for (let i = 0; i < 4800; i++) for (let c = 0; c < ch; c++) pcm.writeInt16LE((c + 1) * 1000, (i * ch + c) * 2);
      fs.appendFileSync(raw, pcm.subarray(0, 333)); f.step(); fs.appendFileSync(raw, pcm.subarray(333)); f.finish();
      const o = fs.readFileSync(out), want = ch === 1 ? [1000, 1000] : ch === 2 ? [1000, 2000] : [2000, 3000];
      assert.strictEqual(o.length, 44 + 4800 * 4, ch + ' channel length'); assert.deepStrictEqual([o.readInt16LE(44 + 400), o.readInt16LE(46 + 400)], want, ch + ' channel mix'); assert.ok(!fs.existsSync(raw));
    }
    pass++; console.log('ok   MAME recordings in any channel count become the deck\'s stereo');
  } catch (e) { console.error('FAIL MAME recordings', e.stack); process.exitCode = 1; }
  // a music disk with no file system (its own loader): modules found on the raw tracks, and the result kept in the library
  // database, so opening it again (or a renamed copy) needs no search; a disk with nothing on it is remembered as such
  try {
    const D = require('../src/main/diskimage'), { Store } = require('../src/main/db');
    const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-raw-')); D.setRoot(ud); const st = new Store(path.join(ud, 'db')); D.setStore(st);
    const mod = fs.readFileSync(path.join(__dirname, 'fixtures', 'tracker', 'digideck.mod'));
    const disk = Buffer.alloc(901120); for (let i = 0; i < disk.length; i++) disk[i] = (i * 2654435761 >>> 24) & 0xff;
    disk.write('DOS\0', 0, 'latin1'); mod.copy(disk, 0x12000); mod.copy(disk, 0x60000);
    const a = path.join(ud, 'raw.adf'), b = path.join(ud, 'renamed.adf'), empty = path.join(ud, 'empty.adf');
    fs.writeFileSync(a, disk); fs.writeFileSync(b, disk); const e = Buffer.from(disk); e.fill(0x55, 4); fs.writeFileSync(empty, e);
    const r = D.expand(a); assert.strictEqual(r.method, 'raw tracks'); assert.strictEqual(r.files.length, 2, 'raw modules ' + r.files);
    assert.ok(fs.readFileSync(r.files[0]).equals(mod), 'module copied whole');
    let t = Date.now(); const r2 = D.expand(b); assert.ok(Date.now() - t < 200, 'renamed copy searched again'); assert.strictEqual(r2.files.length, 2);
    assert.throws(() => D.expand(empty), /own loader/); t = Date.now(); assert.throws(() => D.expand(empty), /own loader/); assert.ok(Date.now() - t < 200, 'empty disk searched again');
    const rows = st.db('floppy').prepare('SELECT ok, method FROM disk_scans ORDER BY ok').all(); assert.deepStrictEqual(rows.map(x => x.ok + ':' + x.method), ['0:no-music', '1:raw tracks']);
    D.setStore(null);
    pass++; console.log('ok   raw music disks: modules found on the tracks, results kept in the database');
  } catch (e) { console.error('FAIL raw music disks', e.stack); process.exitCode = 1; }
  // disk images and archives (floppy deck): an Amiga FFS disk (gzipped ADF) and an LHA, opened like folders - files with no
  // extension or a format prefix told by their contents; Pouet queries made from disk names
  try {
    const D = require('../src/main/diskimage'), { isAudio } = require('../src/main/playlists');
    D.setRoot(fs.mkdtempSync(path.join(os.tmpdir(), 'dd-disk-')));
    const adf = D.expand(path.join(__dirname, 'fixtures', 'disks', 'amiga-ffs.adz')).files.filter(isAudio).map(f => path.relative(path.dirname(f), f) && f.split(/[\\/]/).slice(-2).join('/')).sort();
    assert.deepStrictEqual(adf.map(f => f.replace(/^[^/]+-[0-9a-f]{10,16}\//, '')), ['Songs/intro.mod', 'Songs/karma.ahx', 'mod.digideck.mod'].sort(), 'ADF contents ' + adf);
    const lha = D.expand(path.join(__dirname, 'fixtures', 'disks', 'songs.lha')).files.filter(isAudio).map(f => path.basename(f)).sort();
    assert.deepStrictEqual(lha, ['karma.ahx', 'tune.mod'], 'LHA contents');
    const dms = D.expand(path.join(__dirname, 'fixtures', 'disks', 'amiga-ffs.dms')).files.filter(isAudio).map(f => path.basename(f)).sort();
    assert.deepStrictEqual(dms, ['intro.mod', 'karma.ahx', 'mod.digideck.mod'], 'DMS contents');
    assert.deepStrictEqual(require('../src/main/pouet').queries('RetroCity2020_Fixed.adf').slice(0, 2), ['Retro City 2020', 'Retro City']);
    pass++; console.log('ok   disk images and archives: ADF (FFS, gzipped), DMS and LHA opened, their music found; Pouet queries from disk names');
  } catch (e) { console.error('FAIL disk images', e.stack); process.exitCode = 1; }
  // moved music: picking one file maps its folder AND the folders above it that moved too, so another artist's album from the
  // same library folder is found as well
  try {
    const { Library } = require('../src/main/library'), root = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-relink-'));
    for (const f of ['Music/A/Al1/01.mp3', 'Music/A/Al1/02.mp3', 'Music/B/Al2/01.mp3']) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), 'x'); }
    const moved = [], store = { trackPaths: () => ['/gone/Music/A/Al1/01.mp3', '/gone/Music/A/Al1/02.mp3', '/gone/Music/B/Al2/01.mp3', '/gone/Other/x.mp3'], movePath: (m, a, b) => { moved.push([a, b]); return 1; } };
    const r = Library.prototype.relink.call({ store }, '/gone/Music/A/Al1/01.mp3', path.join(root, 'Music/A/Al1/01.mp3'));
    assert.ok(moved.some(([a, b]) => a === '/gone/Music/B/Al2/01.mp3' && b === path.join(root, 'Music/B/Al2/01.mp3')), 'sibling album relinked');
    assert.ok(!moved.some(([a]) => a === '/gone/Other/x.mp3'), 'unrelated file left alone');
    pass++; console.log('ok   relinking moved files: the whole moved library folder, other albums included');
  } catch (e) { console.error('FAIL relink', e.stack); process.exitCode = 1; }
  // backups: the consoles' pictures filed in a folder per system, named after the game and the picture
  try {
    const B = require('../src/main/backup'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-bk-')), pic = path.join(dir, 'p.png'); fs.writeFileSync(pic, 'png');
    fs.writeFileSync(path.join(dir, 'con.json'), JSON.stringify({ games: { a: { title: 'Sonic: The Hedgehog', console: 'genesis', art: { front: pic } } } }));
    const r = await B.backup({}, [], path.join(dir, 'out'), '1', { consoles: { file: path.join(dir, 'con.json') } });
    assert.ok(fs.existsSync(path.join(r.dir, 'files', 'consoles', 'Sega Genesis', 'Sonic The Hedgehog - Box front.png')), 'console picture by system');
    pass++; console.log('ok   backups file console and arcade pictures by system');
  } catch (e) { console.error('FAIL backup by system', e.stack); process.exitCode = 1; }
  // gameplay videos: EmuMovies file names matched to the game, ScreenScraper systems known for each console
  try {
    const V = require('../src/main/videosearch');
    assert.ok(V._score('Sonic The Hedgehog (USA, Europe)', 'Sonic the Hedgehog') > V._score('Sonic The Hedgehog 2 (World)', 'Sonic the Hedgehog'), 'exact name first');
    assert.strictEqual(V._score('Streets of Rage (USA)', 'Sonic the Hedgehog'), 0);
    for (const k of ['nes', 'snes', 'genesis', 'ps1', 'saturn', 'segacd', 'gba']) { assert.ok(V.SS_SYS[k], 'ScreenScraper ' + k); assert.ok(V.EM_SYS[k], 'EmuMovies ' + k); }
    pass++; console.log('ok   gameplay video sources: names matched, systems mapped');
  } catch (e) { console.error('FAIL video sources', e.stack); process.exitCode = 1; }
  // the companion link: pairing (wrong code refused, the right one gives a token), the app's files, commands round the window and
  // back, pictures only with a token and only those the window listed
  try {
    const { Remote } = require('../src/main/remote'), WS = require('ws');
    let st = {}; const sent = [];
    const R = new Remote({ getSettings: () => st, saveSettings: x => { st = { ...st, ...x }; }, version: 'test',
      toWindow: (ch, d) => { sent.push(ch); if (ch === 'remote:cmd') setTimeout(() => R.answer(d.id, true, { echo: d.cmd, art: [__filename] }), 5); } });
    const info = await R.start(), base = `http://127.0.0.1:${info.port}`;
    assert.strictEqual((await (await fetch(base + '/api/hello')).json()).app, 'Digi-Deck');
    assert.ok(/Digi-Deck Remote/.test(await (await fetch(base + '/')).text()), 'the app is served');
    assert.strictEqual((await fetch(base + '/api/pair', { method: 'POST', body: JSON.stringify({ code: 'nope' }) })).status, 403);
    const tok = (await (await fetch(base + '/api/pair', { method: 'POST', body: JSON.stringify({ code: R.code, name: 'T' }) })).json()).token;
    assert.ok(tok && st.remoteDevices.length === 1, 'paired');
    const ws = new WS(base.replace('http', 'ws') + '/ws'); await new Promise(r => ws.on('open', r));
    const msgs = []; ws.on('message', d => msgs.push(JSON.parse(d)));
    ws.send(JSON.stringify({ hello: tok })); await new Promise(r => setTimeout(r, 100));
    assert.ok(msgs.some(m => m.welcome), 'welcomed');
    ws.send(JSON.stringify({ id: 1, cmd: 'state' })); await new Promise(r => setTimeout(r, 120));
    assert.deepStrictEqual(msgs.find(m => m.id === 1).result, { echo: 'state' });
    assert.strictEqual((await fetch(`${base}/art?t=bad&p=${encodeURIComponent(__filename)}`)).status, 403, 'art needs a token');
    assert.strictEqual((await fetch(`${base}/art?t=${tok}&p=${encodeURIComponent('/etc/hostname')}`)).status, 404, 'only listed pictures');
    assert.strictEqual((await fetch(base + '/../../package.json')).status, 404, 'nothing outside the app');
    const bad = new WS(base.replace('http', 'ws') + '/ws'); await new Promise(r => bad.on('open', r)); const closed = new Promise(r => bad.on('close', c => r(c)));
    bad.send(JSON.stringify({ hello: 'wrong' })); assert.strictEqual(await closed, 4001, 'a wrong token is turned away');
    ws.close(); R.stop();
    pass++; console.log('ok   companion link: pairing, the app, commands, pictures and tokens');
  } catch (e) { console.error('FAIL companion link', e.stack); process.exitCode = 1; }
  // what Digi-Deck remembers about things taken off the shelf: a console game (its pictures, clip and edits) after the shelf is
  // cleared and the game added again, or found from its files when there's no memory; a music album (cover, edits) after it's
  // deleted, without looking it up online again
  try {
    const { Consoles } = require('../src/main/consoles');
    const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-mem-')), roms = path.join(ud, 'roms', 'Sonic CD'); fs.mkdirSync(roms, { recursive: true });
    const fx = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-cons-')); require('./console-fixtures').makeSound(fx);
    const vgm = fs.readdirSync(fx).find(n => /\.vg[mz]$/i.test(n)); fs.copyFileSync(path.join(fx, vgm), path.join(roms, '01 ' + vgm));
    const C = new Consoles({ userData: ud }); C.scan([path.join(ud, 'roms')]); const id = Object.keys(C.load().games)[0]; assert.ok(id);
    const pic = path.join(ud, 'box.png'); fs.writeFileSync(pic, 'png'); C.setArt(id, 'front', pic);
    const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'digideck-video-')), clip = path.join(dl, 'clip.mp4'); fs.writeFileSync(clip, 'mp4');
    const v = C.setArt(id, 'video', clip); assert.ok(v.startsWith(C.videoDir()), 'clip in the videos folder'); assert.ok(!fs.existsSync(dl), 'download cleaned up');
    C.update(id, { title: 'Sonic the Hedgehog CD' }); C.removeAll();
    let r = C.scan([path.join(ud, 'roms')]), g = C.load().games[id];
    assert.equal(r.restored, 1); assert.ok(g.art.front && fs.existsSync(g.art.front)); assert.equal(g.art.video, v); assert.equal(g.edited.title, 'Sonic the Hedgehog CD');
    const j = C.load(); delete j.games[id]; j.memory = {}; j.memoryKey = {}; C.save();
    C.scan([path.join(ud, 'roms')]); g = C.load().games[id]; assert.ok(g.art.front && g.art.video, 'found again from the files');
    const { Store } = require('../src/main/db'), { Library } = require('../src/main/library');
    const store = new Store(path.join(ud, 'db')); let lookups = 0;
    const prov = new Proxy({ getSettings: () => ({ unidentifiedSave: 'always' }), searchReleases: async () => { lookups++; return []; }, findArt: async () => ({ candidates: [] }), autoPick: () => ({}), cache: async u => u, cacheDir: ud }, { get: (o, k) => k in o ? o[k] : async () => null });
    const lib = new Library({ store, providers: prov, artDir: path.join(ud, 'art'), onStatus: () => {} });
    const scan = { kind: 'album', artist: 'Ohm-N-I', title: 'Neon Basement', source: path.join(ud, 'm'), tracks: [{ title: 'One', path: path.join(ud, 'm', '01.flac'), duration: 200 }] };
    let a = await lib.resolve({ mode: 'cassette', scan }); a.front = pic; a.color = 'blue'; a.tracks[0].title = 'One (edited)'; a = store.save('cassette', a);
    const n0 = lookups; store.remove('cassette', a.id);
    const b = await lib.resolve({ mode: 'cassette', scan });
    assert.equal(lookups, n0, 'not looked up again'); assert.equal(b.front, pic); assert.equal(b.color, 'blue'); assert.equal(b.tracks[0].title, 'One (edited)');
    pass++; console.log('ok   remembered after removing: console pictures, clips and edits; album covers and edits');
  } catch (e) { console.error('FAIL remembered after removing', e.stack); process.exitCode = 1; }
  // game music from vgmrips and Zophar: which page a request may say it came from (naming the whole page to another address is
  // what made Zophar's downloads fail), what a download really is and is called, and the sites' lists read as they are laid out
  try {
    const { refererFor } = require('../src/main/browserua'), { MusicSites, VGMRIPS, ZOPHAR, archiveType, fileName, CHECK } = require('../src/main/musicsites');
    assert.equal(refererFor('https://fi.zophar.net/soundfiles/x.zip', 'https://www.zophar.net/music/genesis/x'), 'https://www.zophar.net/');
    assert.equal(refererFor('https://vgmrips.net/files/x.zip', 'https://vgmrips.net/packs/pack/x#autoplay'), 'https://vgmrips.net/packs/pack/x');
    assert.equal(refererFor('http://pics.example/x.png', 'https://example.com/page'), undefined); assert.equal(refererFor('https://x.example/a', undefined), undefined);
    assert.equal(archiveType(Buffer.from('PK\x03\x04....', 'latin1')), '.zip'); assert.equal(archiveType(Buffer.from('377abcaf271c0004', 'hex')), '.7z'); assert.equal(archiveType(Buffer.from('Rar!\x1a\x07\x00', 'latin1')), '.rar');
    assert.equal(archiveType(Buffer.from('<!doctype html><html>')), null); assert.equal(archiveType(Buffer.alloc(0)), null);
    assert.equal(fileName('Time Trax (EMU).zophar.zip', '.zip', false), 'Time Trax.zip'); assert.equal(fileName('Time Trax (MP3).zophar.zip', '.zip', true), 'Time Trax (MP3).zip'); assert.equal(fileName('Set.zip', '.zip', true), 'Set (MP3).zip');
    assert.equal(fileName('a/b:c?.zip', '.zip', false), 'a_b_c_.zip'); assert.equal(fileName('', '.7z', false), 'download.7z'); assert.equal(fileName('download.php', '.rar', false), 'download.php.rar');
    assert.ok(CHECK.test("Making sure you're not a bot!") && CHECK.test('Just a moment...') && !CHECK.test('Earthworm Jim (Genesis) - VGMRips'));
    for (const c of ['sms', 'gamegear']) assert.ok(!VGMRIPS[c] && ZOPHAR[c], c + ' is only on Zophar'); for (const c of ['32x', 'segacd', 'virtualboy']) assert.ok(VGMRIPS[c] && !ZOPHAR[c], c + ' is only on vgmrips');
    // vgmrips: each pack's zip is the one in its own row; NES goes on into Famicom; a list that has gone is passed over
    const row = (slug, title, zip) => [{ href: `https://vgmrips.net/packs/pack/${slug}#autoplay`, text: '' }, { href: `https://vgmrips.net/packs/pack/${slug}`, text: title }, ...(zip ? [{ href: 'https://vgmrips.net/files/' + encodeURIComponent(zip), text: '15 songs' }] : []), { href: 'https://vgmrips.net/packs/composer/x', text: 'someone' }];
    const pages = (sys, n) => Array.from({ length: n }, (_, i) => ({ href: `https://vgmrips.net/packs/system/${sys}?p=${i}`, text: String(i + 1) })), asked = [];
    const web = { 'nintendo/nintendo-entertainment-system': [[...row('sor3', 'Streets of Rage 3 (W) / Bare Knuckle III (J)', 'Streets of Rage 3 (Bare Knuckle III).zip'), ...row('sor', 'Streets of Rage (W) / Bare Knuckle (J)'), ...row('dev', 'Devilish: The Next Possession (U) / Bad Omen (J)', 'Devilish.zip')], row('b', 'B', 'b.zip')], 'nintendo/family-computer': [row('c', 'C', 'c.zip')] };
    const M = new MusicSites(); M.links = async url => { asked.push(url.replace('https://vgmrips.net/packs/system/', '')); const m = url.match(/system\/([^?]+)(?:\?p=(\d+))?/), L = web[m[1]]; return L ? { url, links: [...(L[+(m[2] || 0)] || []), ...pages(m[1], L.length)], status: 200 } : { url, links: [], status: 404 }; };
    const l1 = await M.list('vgmrips', 'nes', 1); assert.deepEqual(l1.games.map(g => [g.title.slice(0, 18), g.download && decodeURIComponent(g.download.split('/').pop())]), [['Streets of Rage 3 ', 'Streets of Rage 3 (Bare Knuckle III).zip'], ['Streets of Rage (W', undefined], ['Devilish: The Next', 'Devilish.zip']]); assert.equal(l1.next, true);
    assert.deepEqual((await M.list('vgmrips', 'nes', 2)).games.map(g => g.title), ['B']); const l3 = await M.list('vgmrips', 'nes', 3); assert.deepEqual(l3.games.map(g => g.title), ['C']); assert.equal(l3.next, true);
    assert.deepEqual(await M.list('vgmrips', 'nes', 4), { games: [], next: false }); assert.equal(asked[2], 'nintendo/family-computer'); assert.deepEqual(await M.list('vgmrips', 'sms', 1), { games: [], next: false });
    // Zophar: the emulated files, the MP3s only when there is nothing else
    const Z = new MusicSites(), z = (...f) => { Z.links = async url => ({ url, links: f.map(([t, h]) => ({ text: t, href: 'https://fi.zophar.net/soundfiles/g/' + h })), status: 200 }); return Z.pick('zophar', { title: 'x', url: 'https://www.zophar.net/music/g/x' }); };
    assert.deepEqual(await z(['Download all files as MP3 (61 MB)', 'X%20(MP3).zophar.zip'], ['Download original music files (1 MB)', 'X%20(EMU).zophar.zip'], ['Download', '01.mp3']), { url: 'https://fi.zophar.net/soundfiles/g/X%20(EMU).zophar.zip', kind: 'emu' });
    assert.equal((await z(['Download all files as MP3 (61 MB)', 'X%20(MP3).zophar.zip'])).kind, 'mp3'); await assert.rejects(z(), /No download/);
    pass++; console.log('ok   game music sites: which page a request names, real archives only, file names, each pack\'s own zip, a console\'s lists in turn');
  } catch (e) { console.error('FAIL game music sites', e.stack); process.exitCode = 1; }
  // gameplay videos for the whole shelf: the smallest version, the right game or none, clips chosen or taken off by hand left alone,
  // stopped by the user or by ScreenScraper and carried on later
  try {
    const V = require('../src/main/videosearch'), { Consoles } = require('../src/main/consoles'), { QuotaError } = require('../src/main/ssart');
    assert.deepEqual(V.ssClips({ medias: [{ type: 'video', url: 'a', size: '900', format: 'mp4' }, { type: 'ss', url: 'p', size: '1' }, { type: 'video-normalized', url: 'b', size: '300', format: 'mp4' }] }).map(c => c.url), ['b', 'a']);
    assert.deepEqual(V.ssClips({ medias: [{ type: 'video', url: 'a', size: '200' }, { type: 'video-normalized', url: 'b', size: '300' }] }).map(c => c.url), ['a', 'b']); assert.deepEqual(V.ssClips({ medias: [{ type: 'video', url: 'a' }, { type: 'video-normalized', url: 'b' }] }).map(c => c.url), ['b', 'a']); assert.deepEqual(V.ssClips(null), []);
    assert.deepEqual(V.clipNames('Streets of Rage 2 (W) / Bare Knuckle II: Shitou e no Requiem (J)'), ['Streets of Rage 2', 'Bare Knuckle II: Shitou e no Requiem']); assert.deepEqual(V.clipNames('AC/DC Live'), ['AC/DC Live']);
    const yes = [['Time Trax (Sega Genesis) - Full Longplay [No Commentary]', 'Time Trax', 'genesis'], ['NES Longplay [046] Contra', 'Contra', 'nes'], ['Mega Drive Longplay - Turrican', 'Turrican', 'genesis'], ['Mega Man 2 - NES Gameplay', 'Mega Man II', 'nes'], ['Crash Bandicoot | PlayStation 1 | Full Game Walkthrough', 'Crash Bandicoot', 'ps1'],
      ['Pokemon Red Version Game Boy Longplay', 'Pokémon Red Version', 'gb'], ['Disney\'s Aladdin - Genesis Longplay', 'Aladdin', 'genesis'], ['1943 NES gameplay', '1943', 'nes'], ['Top Gear (SNES) gameplay', 'Top Gear', 'snes'], ['Contra Super Famicom', 'Contra', 'snes']];
    const no = [['Time Trax SNES Longplay', 'Time Trax', 'genesis'], ['Time Trax (Genesis) Review', 'Time Trax', 'genesis'], ['Sonic the Hedgehog 2 (Genesis) Longplay', 'Sonic the Hedgehog', 'genesis'], ['Super Castlevania IV (SNES) Playthrough', 'Castlevania', 'snes'], ['Castlevania: Bloodlines (Sega Genesis) Playthrough', 'Castlevania', 'genesis'],
      ['Super Contra NES longplay', 'Contra', 'nes'], ['Mega Turrican Genesis longplay', 'Turrican', 'genesis'], ['Bare Knuckle II OST Genesis', 'Bare Knuckle II', 'genesis'], ['Okami HD PS3 gameplay', 'Okami', 'ps2'], ['Tetris DX Game Boy Color gameplay', 'Tetris', 'gb'], ['Mario Kart 64 vs Diddy Kong Racing N64', 'Mario Kart 64', 'n64'], ['Snatcher Longplay', 'Snatcher', 'segacd']];
    for (const [v, g, c] of yes) assert.ok(V.clipRank(v, g, c) >= 0.7, 'should be taken: ' + v); for (const [v, g, c] of no) assert.ok(V.clipRank(v, g, c) < 0.7, 'should not be taken: ' + v);
    const { vgm, zipOf } = require('./console-fixtures'), ud = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-vids-')), dir = path.join(ud, 'g', 'Genesis'); fs.mkdirSync(dir, { recursive: true });
    for (const g of ['Alisia Dragoon', 'Battle Mania', 'Columns', 'Dynamite Headdy', 'Eternal Champions', 'Flashback']) fs.writeFileSync(path.join(dir, g + '.zip'), zipOf([['01.vgm', vgm({ ym2612: 7670453, sn: 3579545, title: 'T', game: g, system: 'Sega Genesis' })]]));
    const C = new Consoles({ userData: ud, getSettings: () => ({}) }); C.scan([path.join(ud, 'g')]); const by = t => Object.values(C.load().games).find(g => g.title === t), mine = path.join(ud, 'mine.mp4'); fs.writeFileSync(mine, 'my own');
    const own = C.setArt(by('Columns').id, 'video', mine); C.setArt(by('Flashback').id, 'video', mine); C.setArt(by('Flashback').id, 'video', null);
    assert.deepEqual({ ...C.clipCounts(), bytes: 0 }, { games: 6, have: 1, off: 1, need: 4, bytes: 0 });
    let quota = true; const got = [], hit = (a, b) => ({ id: 1, medias: [{ type: 'video', url: 'big', size: a, format: 'mp4' }, { type: 'video-normalized', url: 'small', size: b, format: 'mp4' }] });
    const SS = { QuotaError, SS_SYS: { genesis: 1 }, available: () => true, findConsole: async t => { if (t === 'Dynamite Headdy' && quota) { const e = new QuotaError('HTTP 430'); e.status = 430; throw e; } return t === 'Battle Mania' ? null : hit('900', '300'); } };
    const F = { ...V, clipGet: async (c, d) => { got.push(c.url); const f = path.join(d, 'clip.mp4'); fs.writeFileSync(f, c.url.padEnd(3000)); return f; }, clipOk: async () => true, ytTool: async () => 'yt', ytFind: async (_y, n) => n === 'Battle Mania' ? [{ url: 'v', seconds: 500 }] : [], ytPiece: async (_y, _v, d) => { const f = path.join(d, 'clip.webm'); fs.writeFileSync(f, 'yt'.padEnd(2500)); return f; } };
    const said = [], clips = [], run = o => C.fetchVideos({ SS, V: F, pace: 0, onProgress: p => p.clip ? clips.push(p.clip.id) : said.push(p), ...o });
    let r = await run(); assert.equal(r.got, 2); assert.equal(r.screenscraper, 1); assert.equal(r.youtube, 1); assert.deepEqual(got, ['small']); assert.match(r.note, /used its lookups for today/); assert.equal(r.finished, false); assert.equal(r.left, 2); assert.deepEqual(clips, [by('Alisia Dragoon').id, by('Battle Mania').id]);
    assert.ok(by('Alisia Dragoon').art.video.startsWith(C.videoDir()) && /\.mp4$/.test(by('Alisia Dragoon').art.video)); assert.equal(by('Battle Mania').src.video, 'yt'); assert.ok(!by('Alisia Dragoon').mine || !by('Alisia Dragoon').mine.video, 'not marked as chosen by hand');
    quota = false; let n = 0; r = await run({ isCancelled: () => n > 0, onProgress: p => { if (p.clip) n++; } }); assert.ok(r.stopped); assert.equal(r.got, 1); assert.equal(r.left, 0 + r.total - r.done);
    r = await run({ web: false }); assert.ok(r.finished); assert.equal(r.total, 1); assert.equal(r.got, 1); assert.deepEqual(r.missing, []); assert.equal(by('Columns').art.video, own); assert.ok(!(by('Flashback').art || {}).video, 'a clip taken off by hand stays off'); assert.equal(C.clipCounts().need, 0);
    assert.equal(fs.readdirSync(C.videoDir()).filter(x => x.startsWith(by('Eternal Champions').id)).length, 1); assert.ok(said.some(p => p.what === 'Looking on ScreenScraper' && p.console === 'Sega Genesis' && p.total === 4));
    // nothing anywhere: listed, so the user can look for it
    C.setArt(by('Eternal Champions').id, 'video', null); delete by('Eternal Champions').mine.video; r = await run({ SS: { ...SS, findConsole: async () => null } }); assert.deepEqual(r.missing.map(m => m.title), ['Eternal Champions']);
    await assert.rejects(run({ SS: { ...SS, available: () => false }, web: false }), /nowhere to look/);
    pass++; console.log('ok   gameplay videos for the whole shelf: smallest version, right game or none, hand-picked ones left alone, stops and carries on');
  } catch (e) { console.error('FAIL gameplay videos', e.stack); process.exitCode = 1; }
  // ScreenScraper: an arcade game by its ROM set's name, its parent's, or its title - looked for where the site files it, which is mostly not
  // under Mame - and its answers read with care
  try {
    const SS = require('../src/main/ssart'), fetch0 = global.fetch, cred = { ssDevId: 'dev', ssDevPassword: 'x' }, asked = []; let special = null;
    const game = (id, sys, sysName, names, kinds, more = {}) => ({ id: String(id), noms: names.map(text => ({ region: 'wor', text })), systeme: { id: String(sys), text: sysName }, medias: kinds.map(type => ({ type, url: `http://m/${id}/${type}`, region: 'wor', size: type === 'video' ? '900' : '300', format: /video/.test(type) ? 'mp4' : 'png' })), ...more });
    const mk = game(1, 150, 'Midway Classics', ['Mortal Kombat'], ['flyer', 'marquee', 'ss', 'video']), roms = { mk, mslug: game(2, 142, 'Neo-Geo', ['Metal Slug'], ['ss'], { dates: [{ region: 'wor', text: '1996' }] }), demo: game(9, 168, 'non Jeu', ['ZZZ(notgame):Fichier'], ['ss'], { notgame: 'true' }) };
    const all = [mk, roms.mslug, game(3, 1, 'Megadrive', ['Mortal Kombat'], ['ss', 'box-2D']), game(4, 147, 'Sega Classics', ['Golden Axe'], ['flyer'], { dates: [{ region: 'wor', text: '1989' }] }), game(5, 158, 'Konami Classics', ['Contra', 'Gryzor'], ['flyer']), game(6, 4, 'Super Nintendo', ['Contra III - The Alien Wars'], ['box-2D'])];
    const res = (body, status = 200) => ({ ok: status < 400, status, text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)) });
    global.fetch = async u => {
      const p = new URL(u).searchParams, rom = p.get('romnom'), q = p.get('recherche'), sys = p.get('systemeid'); asked.push(rom || `${q} @${sys || 'all'}`); if (special) return special(rom || q);
      if (rom) { const g = sys === '75' && roms[rom.replace('.zip', '')]; return g ? res({ response: { jeu: g } }) : res('Erreur : Rom/Iso/Dossier non trouvée !', 404); }
      const w = q.toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 2), l = all.filter(g => (!sys || g.systeme.id === sys) && g.noms.some(n => w.some(x => n.text.toLowerCase().includes(x)))); return res({ response: { jeux: l.length ? l : [{}] } });
    };
    try {
      const find = async g => { asked.length = 0; const h = await SS.findArcadeGame(g, cred); return h && [h.name, h.system, h.by]; }, MK = { name: 'mkr4', parent: 'mk', title: 'Mortal Kombat (rev 4.0 09/28/92)', maker: 'Midway', family: 'regular', year: '1992' };
      assert.deepEqual(await find(MK), ['Mortal Kombat', 'Midway Classics', 'mk.zip']); assert.deepEqual(asked, ['mkr4.zip', 'mk.zip'], 'its ROM set, then the parent\'s');
      assert.deepEqual(await find({ ...MK, name: 'mkx', parent: '' }), ['Mortal Kombat', 'Midway Classics', 'Mortal Kombat']); assert.deepEqual(asked, ['mkx.zip', 'Mortal Kombat @150'], 'or its title, without the version, where the site files Midway\'s games');
      assert.deepEqual(await find({ name: 'gryzorx', title: 'Contra (US) / Gryzor (Europe)', maker: 'some bootleg', family: 'regular' }), ['Contra', 'Konami Classics', 'Contra']); assert.deepEqual(asked, ['gryzorx.zip', 'Contra @all'], 'with nothing to go by, on all of them, but only an arcade game will do');
      assert.equal(await find({ name: 'x', title: 'Contra III: The Alien Wars', maker: 'Konami', family: 'regular' }), null, 'a home game is not it');
      // without its subtitle only when the year is right too
      assert.deepEqual((await find({ name: 'x', title: 'Metal Slug: Super Vehicle-001', maker: 'Nazca', family: 'neogeo', year: '1996' }))[1], 'Neo-Geo'); assert.equal(await find({ name: 'x', title: 'Golden Axe: The Revenge of Death Adder', maker: 'Sega', family: 'regular', year: '1992' }), null); assert.equal(await find({ name: 'demo', title: 'zz', maker: '', family: 'regular' }), null, 'things that are not games are left out');
      for (const [g, id] of [[{ family: 'neogeo', maker: 'SNK' }, 142], [{ family: 'cps2' }, 7], [{ family: 'naomi', gdrom: true }, 227], [{ family: 'regular', maker: 'Strata/Incredible Technologies' }, 193], [{ family: 'regular', maker: 'bootleg' }, 0]]) assert.equal(SS._homeOf(g), id);
      // the videos after the pictures: a game isn't asked about again (nor one that isn't there), unless it's asked for afresh
      asked.length = 0; const again = { ...MK, name: 'mkr3' }; await SS.findArcadeGame(again, cred); const [a, b] = await Promise.all([SS.findArcadeGame({ ...again, name: 'mkr2' }, cred), SS.findArcadeGame({ ...again, name: 'mkr2' }, cred)]); assert.equal(a.id, b.id); await SS.findArcadeGame(again, cred); assert.deepEqual(asked, ['mkr3.zip', 'mk.zip', 'mkr2.zip', 'mk.zip']); await SS.findArcadeGame(again, cred, { fresh: true }); assert.equal(asked.length, 6);
      let stop = false; const half = SS.findArcadeGame({ ...MK, name: 'mkh', parent: 'none' }, cred, { isCancelled: () => stop, ask: async fn => { const r = await fn(); stop = true; return r; } }); assert.equal(await half, null); assert.equal((await SS.findArcadeGame({ ...MK, name: 'mkh', parent: 'none' }, cred)).id, '1', 'one stopped half way is not taken for one that is not there');
      // chosen by hand: either can be typed, and the home versions only come when there's nothing else
      const by = async (q, g, o) => { asked.length = 0; return (await SS.arcadeGames(q, g, cred, o)).map(x => `${x.name} (${x.system})`); }, has = k => ({ enough: g => g.medias.some(m => m.type === k) });
      assert.deepEqual(await by('Mortal Kombat', MK, has('flyer')), ['Mortal Kombat (Midway Classics)']); assert.deepEqual(asked, ['mkr4.zip', 'mk.zip'], 'no need to look further'); assert.deepEqual(await by('mslug', MK, { own: false, ...has('ss') }), ['Metal Slug (Neo-Geo)']); assert.deepEqual(asked, ['mslug.zip']);
      assert.deepEqual(await by('MSLUG.ZIP', MK, { own: false }), ['Metal Slug (Neo-Geo)']); assert.deepEqual(asked, ['mslug.zip']); assert.deepEqual(await by('golden axe', MK, { own: false }), ['Golden Axe (Sega Classics)']); assert.deepEqual(await by('contra iii', null, { own: false }), ['Contra (Konami Classics)'].concat([]));
      assert.deepEqual(await by('alien wars', null, { own: false }), ['Contra III - The Alien Wars (Super Nintendo)']);
      // a console game: strict about the name, but not about how its subtitle is written
      asked.length = 0; assert.equal((await SS.findConsole('Contra III: The Alien Wars', 4, cred)).id, '6'); assert.equal(await SS.findConsole('Contra: Hard Corps', 1, cred), null);
      // its answers: broken JSON, refusals in words with a 200 on them, and the codes that only mean "not known"
      const ans = async (b, st) => { special = () => res(b, st); try { const r = await SS.findArcade('mk', cred); return r && r.name; } catch (e) { return `${e.constructor.name} ${e.status}`; } finally { special = null; } };
      assert.equal(await ans('{"response":{"jeu":{"id":"1","noms":[{"region":"wor","text":"A \\q\nB"},],"medias":[],}}}'), 'A \\q B'); assert.equal(await ans('Erreur : Jeu non trouvée !'), null); assert.equal(await ans('x', 431), null); assert.equal(await ans('Votre quota de scrape est dépassé pour aujourd\'hui !'), 'QuotaError 430');
      assert.equal(await ans('The maximum threads allowed to leecher users is already used'), 'QuotaError 429'); assert.equal(await ans('Erreur de login : Vérifier vos identifiants développeur !', 403), 'QuotaError 403'); assert.equal(await ans('<html>busy</html>'), 'Error 0'); assert.equal(await ans('API fermé pour les non membres', 401), 'QuotaError 401');
      special = () => res('Votre quota de scrape est dépassé'); await assert.rejects(SS.download({ url: 'http://m/1' }, path.join(os.tmpdir(), 'dd-x')), /430/); special = () => res('NOMEDIA'); assert.equal(await SS.download({ url: 'http://m/1' }, path.join(os.tmpdir(), 'dd-x')), null); special = null;
      // and through the Web… windows' own searches
      const V = require('../src/main/videosearch'), vid = await V.videoSearch('Mortal Kombat arcade gameplay', { con: 'arcade', cred, only: 'screenscraper', game: 'Mortal Kombat', arcade: MK }); assert.deepEqual(vid.results.map(r => r.title), ['Mortal Kombat (Midway Classics)']);
      const W = require('../src/main/websearch'); await assert.rejects(W.imageSearch('Nothing Like It', { source: 'screenscraper', con: 'arcade', slot: 'flyer', cred, arcade: { ...MK, name: 'nope', parent: '', title: 'Nothing Like It' } }), /nothing for nope\.zip or "Nothing Like It"/);
    } finally { global.fetch = fetch0; }
    pass++; console.log('ok   ScreenScraper: arcade games by ROM name or title, on the right systems; sequels and home versions told apart; its answers read with care');
  } catch (e) { console.error('FAIL ScreenScraper', e.stack); process.exitCode = 1; }
  // Get art on the console shelves: every kind of picture that's missing, ScreenScraper first, LaunchBox for the rest, and nothing of the
  // user's touched; stopped and carried on; what nobody had not asked for again for a month
  try {
    const { Consoles } = require('../src/main/consoles'), { QuotaError, CONSOLE_KINDS } = require('../src/main/ssart'), { vgm, zipOf } = require('./console-fixtures'), png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-cart-')), dir = path.join(ud, 'g', 'Genesis'); fs.mkdirSync(dir, { recursive: true }); for (const g of ['Alisia Dragoon', 'Battle Mania', 'Columns', 'Dynamite Headdy', 'Eternal Champions']) fs.writeFileSync(path.join(dir, g + '.zip'), zipOf([['01.vgm', vgm({ ym2612: 7670453, sn: 3579545, title: 'T', game: g, system: 'Sega Genesis' })]]));
    const C = new Consoles({ userData: ud, getSettings: () => ({}) }); C.scan([path.join(ud, 'g')]); const by = t => Object.values(C.load().games).find(g => g.title === t), mine = path.join(ud, 'mine.png'); fs.writeFileSync(mine, 'my own'); const own = C.setArt(by('Columns').id, 'front', mine);
    const asked = []; let bad = null; const pic = async (m, dst) => { if (bad === m.url) throw new Error('HTTP 500'); fs.writeFileSync(dst + '.png', png); return dst + '.png'; }, all = ['box-2D', 'box-2D-back', 'box-2D-side', 'support-2D', 'sstitle', 'ss', 'wheel'];
    const SS = { QuotaError, CONSOLE_KINDS, SS_SYS: { genesis: 1 }, available: () => true, pick: (g, kinds) => g.medias.find(m => kinds.includes(m.type)) || null, download: pic, findConsole: async (t, sys) => { asked.push(t); assert.equal(sys, 1); return t === 'Battle Mania' || t === 'Eternal Champions' ? null : { id: 7, name: t, medias: (t === 'Dynamite Headdy' ? all.slice(3) : all).map(type => ({ type, url: t + ':' + type })) }; } };
    C.lb.ready = async () => {}; C.lb.find = t => t === 'Battle Mania' ? { id: 9, name: t, platform: 'Sega Genesis', year: '1991', publisher: 'Vic Tokai', images: { front: 'x/a.png', cart: 'x/c.png' } } : null; C.lb.download = async (u, dst) => { fs.writeFileSync(dst, png); return dst; };
    const got = [], run = o => C.fetchAllArt({ SS, pace: 0, onProgress: p => p.got && got.push(p.got.kind), ...o }), kinds = t => Object.keys(by(t).art).sort().join();
    let n = 0, r = await run({ isCancelled: () => n > 0, onProgress: p => { if (p.got && p.got.kind === 'logo') n++; } }); assert.ok(r.stopped); assert.equal(r.done, 0); assert.equal(r.left, 5); assert.equal(kinds('Alisia Dragoon'), 'back,cart,front,logo,shot,spine,title');
    bad = 'Columns:ss'; r = await run(); assert.ok(r.finished); assert.equal(r.total, 4); assert.deepEqual(asked, ['Alisia Dragoon', 'Battle Mania', 'Columns', 'Dynamite Headdy', 'Eternal Champions'], 'one lookup a game, and none for a game that has everything');
    assert.equal(by('Columns').art.front, own, 'a picture set by hand stays'); assert.equal(fs.readFileSync(own, 'utf8'), 'my own'); assert.equal(kinds('Columns'), 'back,cart,front,logo,spine,title'); assert.equal(kinds('Battle Mania'), 'cart,front'); assert.equal(by('Battle Mania').src.front, 'lb'); assert.equal(by('Battle Mania').year, '1991'); assert.equal(kinds('Dynamite Headdy'), 'cart,logo,shot,title');
    assert.deepEqual(r.missing.map(m => m.title + ':' + m.kinds.join()), ['Dynamite Headdy:front', 'Eternal Champions:front,cart,title,shot']); assert.equal(got.length, r.pictures); assert.deepEqual({ ...C.artCounts(), bytes: 0 }, { games: 5, front: 3, media: 4, title: 3, shot: 2, bytes: 0 });
    // a month's rest for what nobody had; one that wouldn't download is tried again the next time; Look again asks for all of it
    bad = null; asked.length = 0; r = await run(); assert.equal(r.total, 1); assert.deepEqual(asked, ['Columns']); assert.equal(kinds('Columns'), 'back,cart,front,logo,shot,spine,title'); r = await run(); assert.equal(r.total, 0); asked.length = 0; r = await run({ again: true }); assert.deepEqual(asked, ['Battle Mania', 'Dynamite Headdy', 'Eternal Champions']);
    // ScreenScraper turns it away: LaunchBox does the rest, and it's said; only that is looked for again tomorrow
    for (const g of Object.values(C.load().games)) delete g.noArt; const q = new QuotaError('HTTP 430'); q.status = 430; r = await run({ SS: { ...SS, findConsole: async () => { throw q; } } }); assert.match(r.webNote, /ScreenScraper stopped part way: .*used its lookups for today.*LaunchBox did the rest/); assert.equal(r.done, 3); const left = Date.now() - by('Eternal Champions').noArt.front; assert.ok(left > 28 * 864e5 && left < 30 * 864e5);
    // Find box art on one game's card: all of that game's again, but still not the one set by hand
    asked.length = 0; const S0 = require('../src/main/ssart'), k0 = { ...S0 }; Object.assign(S0, SS); try { r = await C.fetchArt([by('Columns').id], { force: true }); } finally { Object.assign(S0, k0); } assert.deepEqual([r.found, r.screenscraper, asked.length], [1, 1, 1]); assert.equal(by('Columns').art.front, own); assert.equal(fs.readdirSync(C.artDir()).filter(f => f.startsWith(by('Columns').id + '-back')).length, 1, 'the old picture goes');
    pass++; console.log('ok   Get art on the console shelves: what\'s missing from ScreenScraper, then LaunchBox; hand-picked pictures left alone; stops and carries on');
  } catch (e) { console.error('FAIL console art', e.stack); process.exitCode = 1; }
  // the arcade's pictures and videos: the user's own always first, only what's missing fetched (once for all of a game's versions),
  // and board photos put back as they were
  try {
    const { Arcade } = require('../src/main/arcade'), { QuotaError, ARCADE_KINDS } = require('../src/main/ssart'), V0 = require('../src/main/videosearch');
    const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-arcm-')), roms = path.join(ud, 'roms'), png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); fs.mkdirSync(roms);
    const st = { arcadeAllGames: true }, A = new Arcade({ userData: ud, appRoot: path.join(__dirname, '..'), resources: null, getSettings: () => st, log: () => {} });
    const put = (...p) => { const f = path.join(ud, ...p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, png); return f; };
    const j = A.load(); for (const n of ['tmnt', 'tmntu', 'aliens', 'pacman', 'galaga']) { const f = put('roms', n + '.zip'); j.games[n] = { name: n, path: f, art: {}, added: 1 }; } A.save(j);
    const show = n => A.list({ all: true }).find(g => g.name === n).art;
    // his own: a pack of marquees and boards, a title screen in the artwork folder, a video in videosnaps, a label chosen by hand
    const mq = put('pack', 'marquees', 'aliens.png'), pcb = put('pack', 'boards', 'tmnt.png'); put('pack', 'boards', 'galaga.png'); A.indexBoardPhotos(path.join(ud, 'pack', 'marquees'), 'marquee'); A.indexBoardPhotos(path.join(ud, 'pack', 'boards'), 'pcb');
    const ti = put('arcade', 'art', 'titles', 'aliens.png'), vi = put('arcade', 'art', 'videosnaps', 'pacman.mp4'); A.update('galaga', { art: { marquee: put('mine.png') } }); const mine = show('galaga').marquee;
    const asked = [], pics = [], SS = { QuotaError, ARCADE_KINDS, SS_SYS: {}, available: () => true, pick: (g, kinds) => g.medias.find(m => kinds.includes(m.type)) || null, download: async (m, dst) => { pics.push(m.url); fs.writeFileSync(dst + '.png', png); return dst + '.png'; },
      findArcadeGame: async (g, _c, { ask }) => ask(async () => { const s = g.name; asked.push(s); if (s === 'pacman') return null; return { medias: [['marquee', 'mq'], ['sstitle', 'ti'], ['ss', 'sn'], ...(s === 'aliens' ? [['flyer', 'fl']] : []), ['video', 'big', 900], ['video-normalized', 'small', 300]].map(([type, u, size]) => ({ type, url: u + ':' + s, size })) }; }) };
    const V = { ...V0, clipGet: async (c, d) => { const f = path.join(d, 'clip.mp4'); fs.writeFileSync(f, c.url.padEnd(3000)); return f; }, clipOk: async () => true, ytTool: async () => null };
    const none = { media: async () => null, pictureFor: () => '', videoOf: () => ({}), inTurn: f => f() }, got = [], run = o => A.fetchMedia({ SS, V, A: none, web: false, pace: 0, onProgress: p => p.got && got.push(p.got.name + ':' + p.got.kind), ...o });
    let r = await run(); const shelf = A.list();
    assert.equal(shelf.length, 4, 'one of each game'); assert.equal(r.total, 4); assert.equal(asked.filter(x => /^tmnt/.test(x)).length, 1, 'one lookup for all of a game\'s versions'); assert.ok(r.finished);
    assert.equal(show('aliens').marquee, mq); assert.equal(show('aliens').title, ti); assert.equal(show('pacman').video, vi); assert.equal(show('galaga').marquee, mine); assert.ok(!pics.includes('mq:aliens') && !pics.includes('ti:aliens') && !pics.includes('mq:galaga'), 'nothing he has is downloaded');
    assert.deepEqual(show('aliens').fetched.sort(), ['flyer', 'snap', 'video']); assert.match(fs.readFileSync(show('aliens').video, 'utf8'), /^small:/); assert.equal(show('tmnt').title, show('tmntu').title, 'versions share what was fetched'); assert.equal(show('tmnt').pcb, pcb);
    assert.deepEqual(r.missing.map(m => m.title + ':' + m.kinds.join()).sort(), ['Aliens:pcb', 'Galaga:flyer', 'Pac-Man:marquee,title,snap,flyer,pcb', 'Teenage Mutant Ninja Turtles:flyer']); assert.ok(asked.includes('pacman'));
    const n = asked.length; r = await run(); assert.equal(r.total, 0); assert.equal(asked.length, n, 'what nobody had is not asked for again at once'); r = await run({ again: true }); assert.equal(r.total, 4);
    // a picture added to a folder later beats a fetched one; a clip chosen by hand, and one taken off
    const sn = put('arcade', 'art', 'snap', 'aliens.png'); A._pix = null; assert.equal(show('aliens').snap, sn); assert.ok(!show('aliens').fetched.includes('snap'));
    const clip = path.join(ud, 'my.mp4'); fs.writeFileSync(clip, 'my own'); A.update('tmntu', { art: { video: clip } }); assert.equal(fs.readFileSync(show('tmnt').video, 'utf8'), 'my own'); assert.ok(show('tmnt').own.includes('video'));
    A.update('tmnt', { art: { video: null } }); assert.equal(show('tmnt').video, null); assert.ok(show('tmnt').videoOff); assert.equal((await run({ again: true })).videos, 0, 'a clip taken off by hand stays off');
    A.update('aliens', { art: { flyer: null } }); assert.equal(show('aliens').flyer, null, 'a fetched picture can be cleared');
    // ScreenScraper turns it away: stops there, the rest for later, nothing marked as not there
    { const k = A.load(); for (const x of ['frogger', 'xevious']) { put('roms', x + '.zip'); k.games[x] = { name: x, path: path.join(roms, x + '.zip'), art: {}, added: 1 }; } A.save(k); const e = new QuotaError('HTTP 430'); e.status = 430; r = await run({ SS: { ...SS, findArcadeGame: async () => { throw e; } } }); assert.match(r.note, /used its lookups for today/); assert.equal(r.left, 2); r = await run(); assert.equal(r.done, 2); }
    // Get art and Get videos are apart: pictures only, then videos only. LaunchBox has what ScreenScraper doesn't, under either of a game's names
    { const k = A.load(); for (const x of ['bublbobl', '3countb']) { put('roms', x + '.zip'); k.games[x] = { name: x, path: path.join(roms, x + '.zip'), art: {}, added: 1 }; } A.save(k); const looked = [], lbx = { ready: async () => {}, findArcade: (sets, titles) => { looked.push(...sets, ...titles); return { images: { flyer: 'x/f.png', front: 'x/b.png', pcb: 'x/p.png' } }; }, download: async (u, dst) => { fs.writeFileSync(dst, png); return dst; } };
      const c0 = A.mediaCounts(); r = await run({ videos: false, lb: lbx }); assert.equal(r.total, 2); assert.equal(r.videos, 0); assert.deepEqual(r.missing, []); assert.equal(show('bublbobl').video, null); assert.ok(show('bublbobl').flyer && show('bublbobl').marquee && show('bublbobl').pcb && show('3countb').flyer && show('3countb').cover && !show('3countb').pcb, 'a photo of the board, but not of a cartridge\'s'); for (const x of ['bublbobl', 'Bubble Bobble', '3countb', '3 Count Bout', 'Fire Suplex']) assert.ok(looked.includes(x), x);
      const m = A.media().games; assert.equal(m.bublbobl.from.flyer, 'lb'); assert.equal(m.bublbobl.from.marquee, 'ss'); const p0 = pics.length; r = await run({ pictures: false }); assert.equal(r.total, 2); assert.equal(r.videos, 2); assert.equal(r.pictures, 0); assert.equal(pics.length, p0); assert.ok(show('bublbobl').video && show('3countb').video);
      const c1 = A.mediaCounts(); assert.equal(c1.video - c0.video, 2); assert.equal(c1.flyer - c0.flyer, 2); assert.ok(c1.bytes > c0.bytes && c1.videoBytes > c0.videoBytes); }
    // Arcade Database comes last, by the ROM set's name: what the others didn't have, board photos among it; its short clip, or the video on
    // YouTube it points to. A picture that comes for two games is neither's. What was marked as not found before it was asked is asked for there
    { const k = A.load(); for (const x of ['digdug', 'digdug1', 'gyruss', 'raiden']) { put('roms', x + '.zip'); k.games[x] = { name: x, path: path.join(roms, x + '.zip'), art: {}, added: 1 }; } A.save(k); const M = A.media().games; M.raiden = { none: Object.fromEntries(['marquee', 'title', 'snap', 'flyer', 'pcb', 'video'].map(x => [x, Date.now()])) };
      const to = [], X = require('../src/main/arcadedb'), has = { digdug: ['flyer', 'pcb', 'ingame'], gyruss: ['title', 'marquee'], raiden: ['flyer', 'title'] }, same = new Set(['gyruss:title', 'raiden:title']), adb = { ...X, inTurn: f => f(), media: async s => { to.push(s); return has[s] ? { ...Object.fromEntries(has[s].map(t => ['url_image_' + t, 'https://x/' + s + ':' + t])), ...(s === 'digdug' ? { url_video_shortplay: 'https://x/clip' } : s === 'gyruss' ? { youtube_video_id: 'abcdefghijk' } : {}) } : null; },
        picture: async (u, dst) => { const w = u.slice(10); fs.writeFileSync(dst + '.png', Buffer.concat([png, Buffer.from(same.has(w) ? 'no picture' : w)])); return dst + '.png'; } };
      const yt = [], quiet = { ...SS, findArcadeGame: async (_g, _c, { ask }) => ask(async () => null) }, W = { ...V, ytTool: async () => 'yt', ytFind: async () => { yt.push('search'); return []; }, ytPiece: async (_y, v, d) => { yt.push(v.url); const f = path.join(d, 'c.webm'); fs.writeFileSync(f, 'yt'.padEnd(3000)); return f; } }, mine = m => m.filter(x => ['digdug', 'gyruss', 'raiden'].includes(x));
      r = await run({ SS: quiet, V: W, A: adb, web: true }); assert.deepEqual(mine(to), ['digdug', 'gyruss', 'raiden'], 'once for each game, by its parent set'); assert.ok(show('digdug').flyer && show('digdug1').pcb && show('digdug').snap && show('gyruss').marquee && show('raiden').flyer); assert.equal(show('gyruss').title, null); assert.equal(show('raiden').title, null, 'the same picture for two games');
      assert.match(fs.readFileSync(show('digdug').video, 'utf8'), /^https:\/\/x\/clip/); assert.ok(yt.includes('https://www.youtube.com/watch?v=abcdefghijk') && show('gyruss').video); assert.deepEqual(['digdug', 'gyruss'].map(x => A.media().games[x].from.video), ['adb', 'yt']); to.length = 0; r = await run({ SS: quiet, V: W, A: adb, web: true }); assert.deepEqual(mine(to), [], 'not asked again at once');
      // it turns us away: left alone from then on, said at the end, and asked again tomorrow
      const e = new X.BusyError('it is closed or busy just now (503)'); e.status = 503; for (const x of ['digdug', 'gyruss']) delete A.media().games[x]; let n = 0; r = await run({ SS: quiet, V: W, A: { ...adb, media: async () => { n++; throw e; } } }); assert.equal(n, 1); assert.match(r.webNote, /Arcade Database stopped answering/); assert.ok(!r.note && r.finished); const at = A.media().games.digdug.none.flyer; assert.ok(at < Date.now() - 28 * 864e5 && at > Date.now() - 30 * 864e5); }
    // board photos: one straightened, one adjusted from a photo chosen by hand, one whose original has gone, one only turned
    const store = path.join(ud, 'art', 'arcade'), made = x => { const f = path.join(store, `mx1-${x}-pcb-straight.jpg`); fs.writeFileSync(f, png); return f; }, own = path.join(store, 'pacman-pcb-mx0.png'); fs.writeFileSync(own, png);
    { const k = A.load(), G = k.games; Object.assign(G.tmnt, { pcbOrig: path.join(ud, 'moved', 'tmnt.png'), pcbCorners: [[0, 0]], art: { pcb: made('tmnt') } }); Object.assign(G.pacman, { pcbOrig: own, art: { pcb: made('pacman') } }); Object.assign(G.aliens, { pcbOrig: path.join(ud, 'moved', 'aliens.png'), art: { pcb: made('aliens') } }); G.galaga.art.pcbRot = 90; G.galaga.art.pcbIn = 0.07; k.memory = { bosco: { name: 'bosco', pcbOrig: 'x', art: { pcb: made('bosco') } } }; made('stray'); A.save(k); }
    assert.deepEqual(A.boardOriginal('tmnt', path.join(ud, 'moved', 'tmnt.png')), { file: pcb, auto: true }); assert.deepEqual(A.boardOriginal('pacman', own), { file: own, auto: false }); assert.equal(A.boardOriginal('aliens', path.join(ud, 'moved', 'aliens.png')), null);
    assert.equal(show('galaga').pcbIn, 0.07); assert.deepEqual(A.resetBoards(['galaga']), { reset: 1, kept: 0, files: 0 }); assert.equal(show('galaga').pcbRot, 0); assert.equal(show('galaga').pcbIn, 0); r = A.resetBoards(null); assert.equal(r.reset, 2); assert.equal(r.kept, 1);
    assert.equal(show('tmnt').pcb, pcb, 'the photo from the pack again, though the one it was made from has moved'); assert.equal(show('pacman').pcb, own); assert.match(show('aliens').pcb, /aliens-pcb-straight/, 'kept when there is nothing to go back to'); assert.ok(!A.load().games.tmnt.pcbOrig && !A.load().games.tmnt.pcbCorners);
    assert.deepEqual(fs.readdirSync(store).filter(f => /straight/.test(f)).sort(), ['mx1-aliens-pcb-straight.jpg', 'mx1-bosco-pcb-straight.jpg'].sort(), 'copies nothing shows are gone'); assert.ok(fs.existsSync(pcb) && fs.existsSync(own));
    pass++; console.log('ok   arcade pictures and videos: his own first, only what\'s missing fetched, one for all versions; board photos put back');
  } catch (e) { console.error('FAIL arcade pictures and videos', e.stack); process.exitCode = 1; }
  // ---- the arcade player's layout and pictures, and the names on its chips
  try {
    const R0 = path.join(__dirname, '..', 'src', 'renderer'), S = { el: () => ({}) }; new Function('window', 'getComputedStyle', fs.readFileSync(path.join(R0, 'arcadecab.js'), 'utf8'))({ S }, () => ({})); const Rig = S.ArcadeRig, P = Rig.PARTS, dir = path.join(R0, Rig.DIR);
    for (const [n, f] of [['play', 'screen-short'], ['spec', 'screen-short'], ['info', 'screen-tall'], ['chips', 'screen-tall'], ['conn', 'connector'], ['cab', 'cabinet']]) { const b = fs.readFileSync(path.join(dir, f + '.png')); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [P[n].w * 2, P[n].h * 2], f + ' is drawn at twice its size'); }
    for (const f of ['connector-back.png', 'circuit.jpg']) assert.ok(fs.existsSync(path.join(dir, f)), f);
    const all = Object.entries(P); for (const [n, p] of all) { assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= Rig.W && p.y + p.h <= Rig.H, n + ' is on the stage'); for (const [m, q] of all) assert.ok(n === m || p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, n + ' is clear of ' + m); }
    const rig = Object.assign(Object.create(Rig.prototype), { k: 1, ox: 0, oy: 0 }), foot = P.conn.y + P.conn.lip;
    for (const a of [0.33, 0.7, 1, 1.5, 2.4]) for (const d of [0.034, 0.085]) { const r = rig.boardRect(a, d); assert.ok(Math.abs(r.width / r.height - a) < 1e-9 && r.top > P.play.y + P.play.h && r.width <= P.conn.slot[1] - P.conn.slot[0]); assert.ok(Math.abs(r.top + r.height * (1 - d) - foot) < 1e-6, 'only its contacts go in'); }
    const html = fs.readFileSync(path.join(R0, 'index.html'), 'utf8'); assert.ok(html.indexOf('arcadecab.js') > 0 && html.indexOf('arcadecab.js') < html.indexOf('"arcade.js'));
    const src = fs.readFileSync(path.join(R0, 'arcade.js'), 'utf8'), { chipOf, soundChips } = new Function(src.slice(src.indexOf('  const FMP = '), src.indexOf('  // ---------------------------------------------------------------- small drawing helpers')) + '; return { chipOf, soundChips };')();
    const names = (...chips) => soundChips({ chips }).map(c => `${c.label}:${c.ch}:${c.kind}`).join(' ');
    assert.equal(names('YM2151 OPM', 'NEC uPD7759', 'K007232 PCM Controller'), 'YM2151:8:fm uPD7759:1:pcm K007232:2:pcm'); assert.equal(names('Williams ADPCM Sound Board', 'YM2151 OPM', 'AD7524 DAC', 'OKI MSM6295 ADPCM'), 'YM2151:8:fm DAC:1:pcm OKI M6295:4:pcm'); assert.equal(names('AY-3-8910A PSG', 'RC Filter', 'Volume Filter'), 'AY-3-8910:3:psg');
    assert.equal(names('Yamaha YMF292-F SCSP', 'Yamaha YMF292-F SCSP'), 'YMF292 SCSP:32:pcm'); assert.equal(names('Namco C140'), 'NAMCO C140:24:pcm'); assert.equal(names('Midway SSIO Sound Board').split(':')[0], 'MIDWAY SSIO SOUND'); assert.equal(names(), 'SOUND:0:psg');
    // how many of each there are, their voices together and their speed; DCS has four channels however many converters; Sega's MPEG board stays beside the chips
    const parts = (...l) => soundChips({ hw: { chips: l.map(([name, q, clock]) => ({ name, q, clock })) } }).map(c => `${c.count}${c.label}/${c.voices}/${c.what}/${c.clock}`); assert.deepEqual(parts(['AY-3-8910A PSG', 5, '1.79 MHz'], ['Discrete Sound', 1, '']), ['5 × AY-3-8910/15/PSG/1.79 MHz', 'ANALOG CIRCUITS/0/ANALOG/']);
    assert.deepEqual(parts(['DMA-driven DAC', 2, '']), ['DCS/4/PCM/']); assert.deepEqual(parts(['Yamaha YMF292-F SCSP', 2, '22.58 MHz'], ['Sega Z80-based Digital Sound Board', 1, '']), ['2 × YMF292 SCSP/64/PCM + FM/22.58 MHz', 'DSB/2/MPEG/']); assert.deepEqual(parts(['YM2610B OPNB2', 1, '8 MHz']), ['YM2610B/16/FM + PSG + ADPCM/8 MHz']);
    const db = JSON.parse(require('zlib').gunzipSync(fs.readFileSync(path.join(__dirname, '..', 'assets', 'arcade', 'games.json.gz')))); for (const e of Object.values(db)) for (const n of Array.isArray(e) && Array.isArray(e[5]) ? e[5] : []) { const c = chipOf(n); assert.ok(c.label && c.label.length <= 18 && !/\$|undefined|\s$/.test(c.label) && c.ch >= 0 && c.kind, n + ' -> ' + c.label); }
    pass++; console.log('ok   arcade player: its pictures fit its layout, boards of any shape stand in the connector, chips named with their voices');
  } catch (e) { console.error('FAIL arcade player', e.stack); process.exitCode = 1; }
  // ---- what a board is made of: its own name, its processors and chips with their speeds
  try {
    const { Arcade } = require('../src/main/arcade'), ud = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-hw-')), st = {}, A = new Arcade({ userData: ud, appRoot: path.join(__dirname, '..'), resources: null, getSettings: () => st, log: () => {} });
    const is = n => { const h = A.hardware(n); return `${h.board} | ${h.cpus.map(c => `${c.q > 1 ? c.q + 'x' : ''}${c.n}${c.note ? '(' + c.note + ')' : ''} ${c.clock}${c.snd ? '*' : ''}`.trim()).join(', ')} | ${h.chips.map(c => `${c.q > 1 ? c.q + 'x' : ''}${c.name} ${c.clock}`.trim()).join(', ')}`; };
    assert.equal(is('mk'), 'Midway T Unit | TMS34010 6.25 MHz, MC6809E 2 MHz* | Williams ADPCM Sound Board, YM2151 OPM 3.58 MHz, AD7524 DAC, OKI MSM6295 ADPCM 1 MHz'); assert.match(is('mkla1'), /^Midway Y Unit/); assert.match(is('mk3'), /^Midway Wolf Unit \| TMS34010 6.25 MHz, ADSP-2105 10 MHz\*/); assert.match(is('narc'), /^Williams Z Unit .*2xMC6809E 2 MHz\*/);
    assert.equal(is('outrun'), 'Sega OutRun board | 2xMC68000 10 MHz, Z80 4 MHz* | YM2151 OPM 4 MHz, Sega PCM 4 MHz'); assert.match(is('gyruss'), /KONAMI-1 1.54 MHz, Z80 3.58 MHz\*, i8039 8 MHz\* \| 5xAY-3-8910A PSG 1.79 MHz/); assert.match(is('simpsons'), /KONAMI CPU 3 MHz/); assert.match(is('astorm'), /^Sega System 18 \| FD1094\(68000\) 10 MHz, Z80 8 MHz\* \| 2xYM3438 OPN2C 8 MHz, Ricoh RF5C68 10 MHz$/);
    assert.deepEqual(['daytona', 'vcop2', 'fvipers', 'stcc', 'vf3', 'scud', 'daytona2'].map(n => A.hardware(n).board), ['Sega Model 2', 'Sega Model 2A-CRX', 'Sega Model 2B-CRX', 'Sega Model 2C-CRX', 'Sega Model 3 Step 1.0', 'Sega Model 3 Step 1.5', 'Sega Model 3 Step 2']); assert.deepEqual(['titlef', 'jpark', 'ridgerac', 'timecris', 'dino', 'sf2', 'gdarius', 'rtype'].map(n => A.hardware(n).board), ['Sega System Multi 32', 'Sega System 32', 'Namco System 22', 'Namco Super System 22', 'Capcom CPS-1 with QSound', 'Capcom CPS-1', 'Sony ZN-1', 'Irem M72 series']);
    assert.match(is('cninja'), /HuC6280 4.03 MHz\* \| YM2203/, 'Data East\'s HuC6280 is a processor there, not a chip that is heard'); assert.match(is('bldwolf'), /HuC6280 PSG/); assert.match(is('vf4'), /^Sega NAOMI 2 \| 2xSH-4 200 MHz, ARM7\(in the AICA\) ?\* \| Yamaha AICA/); assert.match(is('ddp2'), /ARM7\(in the cartridge\)/); assert.match(is('tmnt'), /Title theme sample/); assert.equal(A.hardware('ms4plus').board, 'SNK Neo Geo (bootleg)'); assert.equal(A.hardware('darius').board, 'Taito board');
    let n = 0; for (const k of Object.keys(A.db())) { const h = A.hardware(k); assert.ok(h.board && !/undefined|NaN/.test(is(k)) && h.cpus.length && h.cpus.every(c => c.n && c.n.length <= 20), k + ': ' + is(k)); n++; } assert.ok(n > 17000);
    // Arcade Database: how it is asked (one thing at a time, by the set's name), what it says about a board, and what's kept of that
    const D = require('../src/main/arcadedb'), J = (o, s = 200) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status: s }), asked = []; let now = 0, most = 0, answer = () => J({ release: 6, result: [] });
    D._use(async u => { now++; most = Math.max(most, now); asked.push(String(u)); await new Promise(r => setTimeout(r, 15)); now--; return answer(new URL(String(u))); }, 1);
    answer = u => u.searchParams.get('game_name') === 'mslug' ? J('\uFEFF' + JSON.stringify({ release: 6, result: [{ game_name: 'mslug', url_image_flyer: 'https://x/f.png', url_image_ingame: '', url_image_pcb: 'https://x/p.png', url_video_shortplay: '', url_video_shortplay_hd: 'https://x/hd.mp4', youtube_video_id: 'abcdefghijk' }] })) : J({ release: 6, result: [] });
    const [m, none] = await Promise.all([D.media('mslug'), D.media('nothere'), D.info('mslug')]); assert.equal(most, 1); assert.equal(none, null); assert.match(asked[0], /^https:\/\/adb\.arcadeitalia\.net\/service_scraper\.php\?ajax=query_mame_media&game_name=mslug/); assert.equal(D.pictureFor(m, 'pcb'), 'https://x/p.png'); assert.equal(D.pictureFor(m, 'snap'), ''); assert.deepEqual(D.pictures(m), { flyer: 'https://x/f.png', pcb: 'https://x/p.png' }); assert.deepEqual(D.videoOf(m), { clip: 'https://x/hd.mp4', small: false, youtube: 'abcdefghijk' });
    const c0 = asked.length; await D.media('mslug'); assert.equal(asked.length, c0, 'not asked twice'); assert.equal(await D.media('../etc'), null); assert.equal(asked.length, c0); answer = () => J('busy', 503); await assert.rejects(D.media('outrun'), D.BusyError); answer = () => J('<html>'); await assert.rejects(D.media('outrun'), /could not be read/);
    assert.deepEqual(D.technical('x\n\n- TECHNICAL -\n\nRuns on the SNK "Neo-Geo MVS" hardware.\nGame ID: NGM-201\n\n- TRIVIA -\n\nGame ID: 5'), { board: 'SNK Neo-Geo MVS', ids: ['Game ID NGM-201'] }); assert.deepEqual(D.technical('- TECHNICAL -\r\n\r\nMidway Y Unit hardware\r\n\r\nMain CPU: TMS34010 (@ 6.25 Mhz)\r\n'), { board: 'Midway Y Unit', ids: [] }); assert.deepEqual(D.technical('- TECHNICAL -\nGAME ID: 136066\nPlayers: 2\nRuns on similar hardware to Tetris.'), { board: '', ids: ['Game ID 136066'] }); assert.deepEqual(D.technical('Nothing'), { board: '', ids: [] });
    answer = u => J({ result: [{ game_name: 'gyruss', history: '- TECHNICAL -\nRuns on the Konami "Gyruss" hardware.\nGame ID : GX347\n' }] }); D._use(async u => { asked.push(String(u)); return answer(new URL(String(u))); }, 0); asked.length = 0; const hw = await A.lookDetails('gyruss'); assert.equal(hw.board, 'Konami Gyruss hardware'); assert.deepEqual(hw.ids, ['Game ID GX347']); assert.equal(await A.lookDetails('gyruss'), null, 'known now'); assert.equal(asked.length, 1);
    assert.equal(new Arcade({ userData: ud, appRoot: path.join(__dirname, '..'), resources: null, getSettings: () => st, log: () => {} }).hardware('gyruss').board, 'Konami Gyruss hardware', 'kept'); st.arcadeDetails = false; assert.equal(await A.lookDetails('mk'), null); assert.equal(asked.length, 1, 'not looked up when that is switched off'); st.arcadeDetails = true;
    answer = () => J('x', 503); assert.equal(await A.lookDetails('mk'), null); await A.lookDetails('outrun'); assert.equal(asked.length, 2, 'left alone for a while when it is closed'); assert.match(A.hardware('mk').board, /T Unit/); D._use(null);
    pass++; console.log('ok   what boards are made of: names, processors, chips and speeds for every game; Arcade Database asked politely, its facts kept');
  } catch (e) { console.error('FAIL what boards are made of', e.stack); process.exitCode = 1; }
  // ---- Modland and the other music sites: its list searched, games put together in a zip, the arcade's sets told from the Dreamcast's and put
  // with the games they belong to
  try {
    const { Modland, zipOf } = require('../src/main/modland'), { MusicSites, BROWSE } = require('../src/main/musicsites'), { Arcade } = require('../src/main/arcade'), PSF = require('../src/main/psf'), zlib = require('zlib');
    const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-ml-')), A = new Arcade({ userData: ud, appRoot: path.join(__dirname, '..'), resources: null, getSettings: () => ({ arcadeAllGames: true, dsfDir: path.join(ud, 'dsf') }), log: () => {} });
    const psf = (tags, prog = Buffer.alloc(0)) => { const z = prog.length ? zlib.deflateSync(prog) : prog, h = Buffer.alloc(16); h.write('PSF', 0, 'latin1'); h[3] = 0x12; h.writeUInt32LE(z.length, 8); return Buffer.concat([h, z, Buffer.from('[TAG]' + Object.entries(tags).map(([k, v]) => `${k}=${v}`).join('\n'))]); };
    const DC = 'Dreamcast Sound Format/', files = { [DC + '_unknown/The House Of The Dead 2 (Naomi)/hotd2-01.minidsf']: psf({ game: 'The House of the Dead 2', title: 'One', length: '1:30', _lib: 'HOTD2.dsflib' }), [DC + '_unknown/The House Of The Dead 2 (Naomi)/hotd2.dsflib']: psf({}, Buffer.alloc(5000, 3)), [DC + '_unknown/The House Of The Dead 2 (Naomi)/hotd2-02.minidsf']: psf({ title: 'Two', _lib: 'HOTD2.dsflib' }),
      [DC + '_unknown/Dolphin Blue/a.dsf']: psf({ title: 'A' }, Buffer.alloc(99, 1)), [DC + 'Hiroshi Iuchi/Ikaruga/01 ideal.dsf']: psf({ title: 'Ideal' }, Buffer.alloc(99, 1)), [DC + 'Hideyaki Kobayashi/Initial D - Arcade Stage/a.dsf']: psf({}, Buffer.alloc(99, 1)), [DC + 'Takenobu Mitsuyoshi/Shenmue/a.dsf']: psf({}, Buffer.alloc(99, 1)),
      'Nintendo SPC/Hidehito Aoki/coop-Misaki Okibe/Majin Tensei 2 - Spiral Nemesis/107 - the place.spc': Buffer.alloc(4000, 7), 'Nintendo SPC/4-Mat/loose tune.spc': Buffer.alloc(10), 'Nintendo Sound Format/Koji Kondo/doki doki panic (fds).nsf': Buffer.from('NESM\x1a', 'latin1'), 'Playstation Sound Format/Nobuo Uematsu/Final Fantasy VII/101 opening.minipsf': psf({}), 'MDX/Hideki Awata/Café/Ｎerual.mdx': Buffer.alloc(5) };
    for (let i = 0; i < 130; i++) files[`Video Game Music/Sega Megadrive/_unknown/Game ${String(i).padStart(3, '0')}/01 title.vgz`] = Buffer.alloc(20, i);
    const list = zipOf([{ name: 'allmods.txt', data: Buffer.from(Object.entries(files).map(([k, v]) => `${v.length}\t${k}`).join('\n') + '\n') }]), asked = []; let down = false;
    const M = new Modland({ dir: path.join(ud, 'modland'), hosts: ['https://one', 'https://two'], fetch: async u => { const x = new URL(u); asked.push(x.host + ' ' + x.pathname); if (down || (x.host === 'one' && /place/.test(x.pathname))) return new Response('', { status: 503 }); const b = x.pathname === '/allmods.zip' ? list : files[decodeURIComponent(x.pathname.replace('/pub/modules/', ''))]; return b ? new Response(b, { headers: { 'content-length': String(b.length) } }) : new Response('', { status: 404 }); } }); M.arcadeSet = t => A.aicaGame(t);
    let l = await M.list('arcade'); assert.deepEqual(l.games.map(g => `${g.title}:${g.set}:${g.port}`), ['Dolphin Blue:dolphin:false', 'Ikaruga:ikaruga:true', 'Initial D - Arcade Stage:initd:false', 'The House Of The Dead 2 (Naomi):hotd2:false']); assert.deepEqual((await M.list('dreamcast')).games.map(g => g.title), ['Ikaruga', 'Shenmue'], 'the consoles have everything but the arcade\'s');
    l = await M.list('snes', { q: 'okibe' }); assert.deepEqual(l.games.map(g => [g.title, g.by, g.files]), [['Majin Tensei 2 - Spiral Nemesis', 'Hidehito Aoki, Misaki Okibe', 1]]); assert.equal((await M.list('snes')).total, 1, 'a loose file is not a game'); assert.equal((await M.list('ps1', { q: 'final fantasy 7' })).total, 1); assert.equal((await M.list('nes')).games[0].title, 'Doki Doki Panic (FDS)'); l = await M.list('genesis', { page: 2 }); assert.equal(l.total, 130); assert.equal(l.games.length, 30); assert.equal(l.next, false); assert.equal(asked.filter(a => /allmods/.test(a)).length, 1, 'the list is fetched once');
    let d = await M.download('snes', (await M.list('snes')).games[0].url, path.join(ud, 'SNES')); assert.equal(path.basename(d.file), 'Majin Tensei 2 - Spiral Nemesis.zip'); assert.ok(asked.some(a => /^two .*place/.test(a)), 'the mirror, when the first does not answer'); { const z = PSF.openZip(d.file); assert.deepEqual(z.names, ['107 - the place.spc']); assert.ok(z.read('107 - the place.spc').equals(Buffer.alloc(4000, 7))); z.close(); } d = await M.download('nes', (await M.list('nes')).games[0].url, path.join(ud, 'NES')); assert.equal(path.basename(d.file), 'Doki Doki Panic (FDS).nsf');
    delete files[Object.keys(files).find(k => /Game 005/.test(k))]; await assert.rejects(M.download('genesis', 'Video Game Music/Sega Megadrive/_unknown/Game 005', ud), /moved or renamed/); down = true; const N = new Modland({ dir: path.join(ud, 'none'), hosts: ['https://one'], fetch: M._fetch }); N.get = async () => { throw new Error('HTTP 503'); }; await assert.rejects(N.list('snes'), /could not be reached/); fs.utimesSync(M.listFile(), 1, 1); M.get = N.get; assert.equal((await M.list('snes')).total, 1, 'an old list will do when a new one can\'t be had');
    // whose music a set is, by its name; onto the shelf, and to all the versions there that have none
    const who = t => { const g = A.aicaGame(t); return g && g.set; }; assert.deepEqual(['Crazy Taxi (Naomi)(1999)(Hitmaker)(Sega)[DC].7z', 'Capcom vs. SNK [Capcom vs. SNK - Millennium Fight 2000 Pro] (Naomi)(2000)(Capcom)[DC].7z', 'Capcom vs. SNK 2 - Millionaire Fighting 2001 (Naomi)[DC].7z', 'Virtua Striker 3 (Naomi 2)', 'Power Stone (Naomi)', 'Power Stone 2 (Naomi)', 'Dead Or Alive 2', 'F355 Challenge - Passione Rossa (Naomi)', 'Salary Man Kintarou (Atomiswave)(2004)(-)(Sammy)[DC].7z', 'Shenmue', 'Gunbird 2', 'Sega GT'].map(who), ['crzytaxi', 'cvsgd', 'cvs2', 'vstrik3', 'pstone', 'pstone2', 'doa2m', 'f355', 'salmankt', null, null, null]);
    down = false; const hot = zipOf(Object.entries(files).filter(([k]) => /Dead 2/.test(k)).map(([k, data]) => ({ name: k.split('/').pop(), data }))), set = path.join(ud, 'dsf', 'The House Of The Dead 2 (Naomi).zip'); fs.mkdirSync(path.dirname(set)); fs.writeFileSync(set, hot);
    const j = A.load(); for (const n of ['hotd2', 'hotd2o', 'mvsc2']) j.games[n] = { name: n, path: path.join(ud, n + '.zip'), art: {}, added: 1 }; j.games.hotd2o.sound = { method: 'soundtest', tracks: [{ code: 1, title: 'own', kind: 'music' }] }; A.save(j); assert.deepEqual(A.addMusicSet(set), { set: 'hotd2', added: 0, tracks: 2 }); assert.equal(A.load().games.hotd2.sound.src, set); assert.equal(A.load().games.hotd2o.sound.method, 'soundtest', 'one that has music keeps it');
    const dol = path.join(ud, 'dsf', 'Dolphin Blue.zip'); fs.writeFileSync(dol, zipOf([{ name: 'a.dsf', data: files[DC + '_unknown/Dolphin Blue/a.dsf'] }])); assert.deepEqual(A.addMusicSet(dol), { set: 'dolphin', added: 1, tracks: 1 }); assert.ok(A.load().games.dolphin.musicOnly); assert.deepEqual(A.addMusicSet(dol, 'mvsc2'), { set: 'mvsc2', added: 0, tracks: 1 }, 'got for one game in particular'); fs.writeFileSync(path.join(ud, 'dsf', 'x.zip'), zipOf([{ name: 'a.txt', data: Buffer.from('hi') }])); assert.throws(() => A.addMusicSet(path.join(ud, 'dsf', 'x.zip')), /not a set/);
    fs.renameSync(set, path.join(ud, 'dsf', 'House of the Dead 2, The (Naomi)(1998)(-)(Sega)[DC].7z'.replace('7z', 'zip'))); assert.match(A.findDsfSet('hotd2o'), /House of the Dead 2, The/, 'found under the name the archives give it');
    // which sites each console has: Modland first, GameCube and 3DS elsewhere; the arcade's own
    const S = new MusicSites({ modland: M }), ids = c => S.sites(c).map(s => s.id).join(' '); assert.equal(ids('genesis'), 'modland vgmrips zophar joshw project2612'); assert.equal(ids('sms'), 'modland zophar joshw smspower'); assert.equal(ids('snes'), 'modland zophar joshw snesmusic'); assert.equal(ids('gamecube'), 'zophar joshw'); assert.equal(ids('3ds'), 'zophar joshw'); assert.equal(ids('arcade'), 'modland zophar joshw'); assert.equal(ids('cdda'), ''); assert.equal(BROWSE.joshw.url('arcade', 'c'), 'https://dsf.joshw.info/c/'); assert.equal(BROWSE.joshw.url('virtualboy'), undefined);
    pass++; console.log('ok   Modland searched by name and its games zipped; arcade sets told from Dreamcast ones and put with their games; which sites each console has');
  } catch (e) { console.error('FAIL Modland and the music sites', e.stack); process.exitCode = 1; }
  setTimeout(() => console.log(`\n${pass} passed${process.exitCode ? ' (with failures)' : ''}`), 1500); return;
  console.log(`\n${pass} passed${process.exitCode ? ' (with failures)' : ''}`);
})();
