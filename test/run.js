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
    const { Consoles } = require('../src/main/consoles'), { buildIndex } = require('../src/main/launchbox');
    const C = new Consoles({ userData: fs.mkdtempSync(path.join(os.tmpdir(), 'dd-conu-')) });
    const r = C.scan([d]), L = C.list(), by = c => L.find(g => g.console === c) || {};
    assert.strictEqual(r.added, 6, 'six games');
    assert.deepStrictEqual(['nes', 'snes', 'gb', 'genesis', 'gamegear', 'ps1'].map(c => by(c).title), ['Mega Man 2', 'Super Mario World', 'Tetris', 'Streets of Rage 2', 'Sonic the Hedgehog', 'Final Fantasy VII'], 'consoles and titles');
    assert.deepStrictEqual([by('nes').tracks.length, by('nes').year, by('nes').publisher, by('snes').tracks[1].length, by('ps1').tracks[0].length], [24, '1990', 'Capcom', 120, 165], 'tracks and tags');
    C.lb.load(await buildIndex(path.join(d, 'Metadata.zip')));
    const f = (t, p) => (C.lb.find(t, [p]) || {}).name;
    assert.deepStrictEqual([f('Mega Man II', 'Nintendo Entertainment System'), f('Bare Knuckle 2', 'Sega Genesis'), f('Mega Man 2', 'Sega Genesis')], ['Mega Man 2', 'Streets of Rage 2', undefined], 'launchbox matching');
    assert.ok(/mm2-us\.jpg$/.test(C.lb.find('Mega Man 2', ['Nintendo Entertainment System']).images.front), 'US box first');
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
  // disk images and archives (floppy deck): an Amiga FFS disk (gzipped ADF) and an LHA, opened like folders - files with no
  // extension or a format prefix told by their contents; Pouet queries made from disk names
  try {
    const D = require('../src/main/diskimage'), { isAudio } = require('../src/main/playlists');
    D.setRoot(fs.mkdtempSync(path.join(os.tmpdir(), 'dd-disk-')));
    const adf = D.expand(path.join(__dirname, 'fixtures', 'disks', 'amiga-ffs.adz')).files.filter(isAudio).map(f => path.relative(path.dirname(f), f) && f.split(/[\\/]/).slice(-2).join('/')).sort();
    assert.deepStrictEqual(adf.map(f => f.replace(/^[^/]+-[0-9a-f]{10}\//, '')), ['Songs/intro.mod', 'Songs/karma.ahx', 'mod.digideck.mod'].sort(), 'ADF contents ' + adf);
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
  setTimeout(() => console.log(`\n${pass} passed${process.exitCode ? ' (with failures)' : ''}`), 1500); return;
  console.log(`\n${pass} passed${process.exitCode ? ' (with failures)' : ''}`);
})();
