// Arcade boards: the game list (from MAME's -listxml, assets/arcade/games.json.gz), the user's ROM library, artwork lookups,
// and the sound engine - MAME itself, bundled with the app (resources/mame/<os>-<arch>/), run without video to write the board's
// sound to a WAV file that is streamed to the player while it is being made, and kept as a cache for the next time.
const path = require('path'), fs = require('fs'), zlib = require('zlib'), crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const ST = require('./soundtest'), PGM = require('./pgm');

const FAMILIES = ['regular', 'neogeo', 'igs', 'pgm2', 'cps1', 'cps2', 'cps3', 'f3', 'ms32', 'atomiswave', 'naomi', 'model1', 'model2', 'model3'];
const ROM_EXT = /\.(zip|7z)$/i, PSF_PLAYABLE = /\.((mini)?dsf|genh)$/i;
// the BIOS / parent sets some families need next to the game
// device ROM sets some boards need beside the game (Sega Model 1/2/3: their I/O, link and billboard boards)
const DEVICE_SETS = ['model1io', 'model1io2', 'm1comm', 'm2comm', 'segabill', 'hd44780'];
const BIOS = { neogeo: ['neogeo'], igs: ['pgm'], pgm2: [], atomiswave: ['awbios'], model1: [], model2: [], model3: [], naomi: ['naomi', 'naomi2', 'naomigd', 'naomi2gd', 'segasp', 'hod2bios', 'f355bios', 'f355dlx', 'airlbios'], cps2: [], cps3: [], ms32: [], f3: [], cps1: [], regular: [] };
const OSDIR = { win32: 'win', darwin: 'mac', linux: 'linux' };
const WAV_HEAD = 44, RATE = 48000, BYTES_PER_SEC = RATE * 4;   // (what the deck reads; MAME's own recording is converted to it - wavFollower)

// magnitude spectrum of a real signal (length a power of two)
function fftMag(x) {
  const n = x.length, re = Float64Array.from(x), im = new Float64Array(n);
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) {
      const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
  const out = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) out[i] = Math.hypot(re[i], im[i]); return out;
}

// MAME's recording, as the rest of the deck reads it: 16-bit stereo after a 44-byte header. Since MAME 0.278 (its new sound
// system) -wavwrite writes one channel per speaker input the board has - mono for most older boards (Mortal Kombat's Williams
// Y-Unit, CPS1...), four or more for some - and a longer header (WAVE_FORMAT_EXTENSIBLE) past two channels. MAME writes to its
// own file; this follows it as it grows and keeps the stereo copy beside it up to date: mono goes to both sides, more channels
// are mixed down to left (even ones) and right (odd ones). Older MAMEs' stereo passes straight through.
function wavFollower(raw, out) {
  let fd = null, pos = 0, fmt = null, carry = Buffer.alloc(0);
  const head = Buffer.alloc(44); head.write('RIFF', 0); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36);
  fs.writeFileSync(out, head);
  // the header: walk the chunks to 'fmt ' and 'data' (whose length MAME only fills in at the end)
  const header = () => {
    const n = Math.min(4096, fs.fstatSync(fd).size); if (n < 44) return null;
    const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, 0); if (b.toString('latin1', 0, 4) !== 'RIFF') return null;
    let o = 12, ch = 0, bits = 16, rate = RATE;
    while (o + 8 <= n) {
      const id = b.toString('latin1', o, o + 4), len = b.readUInt32LE(o + 4);
      if (id === 'fmt ') { ch = b.readUInt16LE(o + 10); rate = b.readUInt32LE(o + 12); bits = b.readUInt16LE(o + 22); }
      if (id === 'data') return ch ? { ch, bits, rate, data: o + 8 } : null;
      o += 8 + len + (len & 1);
    }
    return null;
  };
  const step = () => {
    try {
      if (fd === null) { if (!fs.existsSync(raw)) return; fd = fs.openSync(raw, 'r'); }
      if (!fmt) { fmt = header(); if (!fmt) return; pos = fmt.data; }
      const size = fs.fstatSync(fd).size; if (size <= pos) return;
      const n = Math.min(size - pos, 8 << 20), b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, pos); pos += n;
      const all = carry.length ? Buffer.concat([carry, b]) : b, frame = fmt.ch * 2, frames = Math.floor(all.length / frame);
      carry = Buffer.from(all.subarray(frames * frame));
      let o;
      if (fmt.ch === 2) o = all.subarray(0, frames * frame);
      else {
        o = Buffer.alloc(frames * 4);
        const L = [], R = []; for (let c = 0; c < fmt.ch; c++) (c % 2 ? R : L).push(c); if (!R.length) R.push(...L);
        for (let i = 0; i < frames; i++) {
          const at = i * frame; let l = 0, r = 0;
          for (const c of L) l += all.readInt16LE(at + c * 2); for (const c of R) r += all.readInt16LE(at + c * 2);
          o.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(l / L.length))), i * 4); o.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(r / R.length))), i * 4 + 2);
        }
      }
      if (o.length) fs.appendFileSync(out, o);
    } catch {}
  };
  const finish = () => {
    step(); try { if (fd !== null) fs.closeSync(fd); } catch {} fd = null;
    try { const size = fs.statSync(out).size, h = Buffer.alloc(4); const w = fs.openSync(out, 'r+'); h.writeUInt32LE(size - 8); fs.writeSync(w, h, 0, 4, 4); h.writeUInt32LE(size - 44); fs.writeSync(w, h, 0, 4, 40); fs.closeSync(w); } catch {}
    try { fs.unlinkSync(raw); } catch {}
  };
  return { step, finish, info: () => fmt };
}

class Arcade {
  constructor({ userData, appRoot, resources, getSettings, log, send }) {
    Object.assign(this, { userData, appRoot, resources, getSettings, log: log || (() => {}), send: send || (() => {}) });
    this.dir = path.join(userData, 'arcade'); fs.mkdirSync(path.join(this.dir, 'audio'), { recursive: true });
    this.libFile = path.join(this.dir, 'library.json');
    this.sessions = new Map(); this.nextId = 1; this._db = null; this._engine = undefined;
    this.details = new (require('./arcadedb').Details)(path.join(this.dir, 'details.json'), this.log);
  }

  // ---- the game list: name -> [description, year, manufacturer, family, cloneof, [sound chips], (1 = preliminary), ('nosound'),
  // { disk }, { hw: what the board is made of }, { bios }]
  db() {
    if (!this._db) {
      try { this._db = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(this.appRoot, 'assets', 'arcade', 'games.json.gz'))).toString('utf8')); }
      catch (e) { this.log('arcade: game list missing', e.message); this._db = {}; }
    }
    return this._db;
  }
  // M1's database (tools/m1-lists.py): { name: [board, stop, default, [[code, title, seconds, kind], ...], description] } for
  // every game M1 documents. A set is matched by its own name, its parent's, or another clone of the same parent.
  m1db() {
    if (!this._m1) {
      try { this._m1 = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(this.appRoot, 'assets', 'arcade', 'm1.json.gz'))).toString('utf8')).games; }
      catch (e) { this.log('arcade: M1 list missing', e.message); this._m1 = {}; }
      this._m1fam = {};
      for (const n of Object.keys(this._m1)) { const e = this.db()[n], root = (e && e[4]) || n; (this._m1fam[root] = this._m1fam[root] || []).push(n); }
    }
    return this._m1;
  }
  // can Digi-Deck play this game's music track by track? (M1's list, a sound test route, a DSF set, a list already made)
  playable(name, g) {
    const inf = this.info(name); if (!inf) return false;
    // every system with a family of its own is shelved (its music is found one way or another); the ordinary boards need M1,
    // a taught sound test, a track list or a bundled route
    if (inf.family !== 'regular') return true;
    return !!(this.m1For(name) || ST.FAMILY[inf.family] || (g && (g.route || (g.sound && g.sound.tracks && g.sound.tracks.length))) || this.stBundled(name));
  }
  m1For(name) {
    if (name === 'dayto2pe') name = 'daytona2';          // (the Power Edition: the same music, and M1 only lists the first one)
    const m = this.m1db(), e = this.db()[name], parent = (e && e[4]) || '';
    // (Gunlock / RayForce: M1's numbers don't fit the sound program's own, so these are the ones it answers to, found by trying them)
    if (name === 'gunlock' || parent === 'gunlock') return { set: 'gunlock', board: 'F3/Super Z/JC Systems', stop: 0, def: 143, desc: m.gunlock && m.gunlock[4],
      tracks: [[143, 'Round 1', 0, 'music'], [8, 'Ship start', 0, 'music'], ...[144, 146, 147, 148, 155, 160, 9, 10, 14, 17, 22, 24, 26, 30, 34, 11, 12, 13].map((c, i) => [c, `Piece ${i + 3}`, 0, 'music'])] };
    // (games M1 has no track list for, scanned beforehand: the codes that turned out to be music, without names)
    if (!this._scanned) try { this._scanned = JSON.parse(fs.readFileSync(path.join(this.appRoot, 'assets', 'arcade', 'scanned.json'), 'utf8')); } catch { this._scanned = {}; }
    const sc = this._scanned[name] || this._scanned[parent];
    if (sc && !((m[name] || m[parent] || [0, 0, 0, []])[3] || []).length) {
      const x = m[name] || m[parent] || [], c = { music: 0, jingle: 0 };
      return { set: name, board: x[0] || ((e || [])[3] === 'model3' ? 'Sega Model 3' : 'Midway Digital Compressed Sound (DCS)'), stop: x[1] | 0, def: sc[0][0], desc: x[4], tracks: sc.map(([code, k]) => [code, `${k === 'music' ? 'Music' : 'Jingle'} ${++c[k]}`, 0, k]) };
    }
    const pick = n => n && m[n] ? { set: n, board: m[n][0], stop: m[n][1], def: m[n][2], tracks: m[n][3], desc: m[n][4] } : null;
    const fam = this._m1fam[parent || name] || [];
    const withList = fam.find(n => m[n][3].length);
    return pick(name) && (m[name][3].length || !withList) ? pick(name) : pick(parent) && (m[parent][3].length || !withList) ? pick(parent) : pick(withList || fam[0]);
  }
  info(name) {
    const e = this.db()[name]; if (!e) return null;
    const dk = e.find(v => v && typeof v === 'object' && v.disk);
    // Sega NAOMI (and NAOMI 2, NAOMI GD-ROM, Hikaru): MAME files them with the other boards; they're the ones with the AICA,
    // the Dreamcast's sound chip (the Atomiswave, its other user, is a family of its own)
    const family = e[3] === 'regular' && (e[5] || []).includes('Yamaha AICA') ? 'naomi' : e[3];
    // which NAOMI: its BIOS (naomi, naomi2, naomigd, segasp - Sega System SP - and a few games' own)
    const bo = e.find(v => v && typeof v === 'object' && v.bios), bios = family === 'naomi' ? (bo ? bo.bios : 'naomi') : '';
    return { name, title: e[0], year: e[1], maker: e[2], family, gdrom: family === 'naomi' && !!dk, bios, naomi2: bios === 'naomi2', parent: e[4] || '', chips: e[5] || [], preliminary: e.includes(1), silent: e.includes('nosound'), disks: dk ? dk.disk : [] };
  }
  // the game's board: its name, its processors and sound chips with their speeds (arcadehw.js - from MAME's list), and what Arcade
  // Database says about it, once that has been looked up
  hardware(name) {
    const inf = this.info(name); if (!inf) return null; const v = this.db()[name].find(x => x && typeof x === 'object' && x.hw);
    return require('./arcadehw').describe(inf, v && v.hw, this.details.of(inf.parent || name));
  }
  // the ROM sets MAME has under a title (or a name) typed in: [[set, title], ...], the original versions first and the nearest titles first
  setsByTitle(q, most = 4) {
    const norm = t => String(t || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/&/g, 'and').replace(/['’]/g, '').replace(/\b(the|arcade|gameplay)\b/g, ' ').replace(/[^a-z0-9]+/g, ''), raw = String(q || '').trim().toLowerCase(), want = norm(q), db = this.db(); if (db[raw]) return [[db[raw][4] || raw, db[raw][0]], [raw, db[raw][0]]]; if (want.length < 2) return [];
    const hits = []; for (const [n, e] of Object.entries(db)) { if (e[4]) continue; const t = norm(e[0]), m = norm(String(e[0]).split(/ [-/(]|: /)[0]); const s = t === want ? 3 : m === want ? 2.5 : t.startsWith(want) ? 1.5 : want.length > 4 && t.includes(want) ? 1 : 0; if (s) hits.push([n, e[0], s - t.length / 1000]); }
    return hits.sort((a, b) => b[2] - a[2]).slice(0, most).map(h => h.slice(0, 2));
  }
  // looked up when the game is plugged in or its card is opened (a setting): the board again when there was something to add, or null
  async lookDetails(name) {
    const inf = this.info(name); if (!inf || (this.getSettings() || {}).arcadeDetails === false) return null;
    return await this.details.look(inf.parent || name, [name]) ? this.hardware(name) : null;
  }

  // ---- the library: { games: { name: { name, path, added, art: { pcb, marquee, label } } } }
  load() {
    let j; try { j = JSON.parse(fs.readFileSync(this.libFile, 'utf8')); } catch {} if (!j || !j.games) j = { games: {} };
    // pictures chosen for a game are the library's own copies (art/arcade), like every other player's: older libraries pointed
    // at the files where they were, so those are copied in once
    if (!j.artOwned) { let n = 0; for (const g of Object.values(j.games)) for (const k of Object.keys(g.art || {})) { const c = this.ownArt(g.name, k, g.art[k]); if (c !== g.art[k]) { g.art[k] = c; n++; } } j.artOwned = 1; this.save(j); if (n) this.log('arcade: copied', n, 'chosen pictures into', this.artStore()); }
    return j;
  }
  artStore() { const d = path.join(this.userData, 'art', 'arcade'); fs.mkdirSync(d, { recursive: true }); return d; }
  ownArt(name, slot, file) {
    if (typeof file !== 'string' || !/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file) || !path.isAbsolute(file)) return file;
    if (file.startsWith(this.artStore()) || !fs.existsSync(file)) return file;
    const dest = path.join(this.artStore(), `${String(name).replace(/[^\w-]/g, '')}-${String(slot).replace(/[^\w-]/g, '')}-${Date.now().toString(36)}${path.extname(file).toLowerCase()}`);
    try { fs.copyFileSync(file, dest); return dest; } catch { return file; }
  }
  save(j) { fs.writeFileSync(this.libFile, JSON.stringify(j, null, 1)); }

  // add ROM sets: files, or folders (searched two levels deep). Only sets MAME knows as playable games are added; BIOS sets
  // (neogeo.zip, pgm.zip, awbios.zip) and parents are remembered as places to look, not shelved.
  async scan(paths) {
    const files = [];
    const walk = (p, depth) => {
      let st; try { st = fs.statSync(p); } catch { return; }
      if (st.isDirectory()) {
        if (depth > 2) return; const kids = fs.readdirSync(p);
        if (depth > 0 && kids.some(f => PSF_PLAYABLE.test(f))) { files.push(p); return; }      // a music set kept as a folder
        for (const f of kids) walk(path.join(p, f), depth + 1);
      }
      else if (ROM_EXT.test(p)) files.push(p);
    };
    for (const p of paths) walk(p, 0);
    const j = this.load(), dirs = new Set(j.romDirs || []);
    // the folders added, as they were added: a new folder put inside one later (pgm2 next to igs, say) is found on Rescan
    j.roots = [...new Set([...(j.roots || []), ...paths.filter(p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } })])];
    let added = 0, known = 0, unknown = [], skipped = 0, music = 0;
    const onlyM1 = (this.getSettings() || {}).arcadeAllGames !== true, sets = [];
    for (const f of files) {
      const name = path.basename(f).replace(ROM_EXT, '').toLowerCase();
      dirs.add(path.dirname(f));
      const inf = this.info(name);
      // a music set (DSF / GENH rips, "Dolphin Blue.zip"): it goes on the shelf as that game's board and plays its music
      // even when the game's ROM isn't there
      if (!inf || fs.statSync(f).isDirectory()) { const m = this.musicSetGame(f); if (m) { sets.push([m, f]); continue; } }
      if (!inf) { if (!['neogeo', 'pgm', 'awbios', 'qsound', ...BIOS.naomi, ...DEVICE_SETS].includes(name)) unknown.push(path.basename(f)); continue; }
      // only the games M1 documents (its sound driver and track list are known), unless the user asked for everything
      if (onlyM1 && !this.playable(name, j.games[name])) { if (j.games[name]) { this.remember(j, j.games[name]); delete j.games[name]; } skipped++; continue; }
      if (j.games[name]) { j.games[name].path = f; delete j.games[name].musicOnly; delete j.games[name].runAs; known++; continue; }
      j.games[name] = { name, added: Date.now(), art: {}, ...this.recall(j, name), path: f }; added++;
    }
    for (const [name, f] of sets) {
      let tracks = []; try { tracks = require('./psf').listSet(f); } catch (e) { this.log('arcade: music set', f, e.message); }
      if (!tracks.length) continue;
      const sound = { method: 'dsf', src: f, tracks, note: `${tracks.length} pieces from the music set ${path.basename(f)}`, scanned: Date.now() };
      const g = j.games[name];
      if (!g) { j.games[name] = { name, added: Date.now(), art: {}, ...this.recall(j, name), path: f, musicOnly: true, sound }; added++; music++; }
      else { if (g.musicOnly) g.path = f; if (g.musicOnly || !g.sound || !(g.sound.tracks || []).length || g.sound.method === 'dsf') g.sound = sound; known++; music++; }
    }
    j.romDirs = [...dirs];
    this.save(j);
    return { added, known, skipped, music, unknown: unknown.slice(0, 50), unknownCount: unknown.length, total: Object.keys(j.games).length };
  }
  // look through every ROM folder again: new sets are added, moved ones found, and games whose file is gone are taken off
  async rescan() {
    const j = this.load(), dirs = (j.romDirs || []).filter(d => fs.existsSync(d));
    // the folders that were added (older libraries only kept the folders sets were found in: their shared parent folder stands in)
    let roots = (j.roots || []).filter(d => fs.existsSync(d));
    if (!roots.length) { const par = new Map(); for (const d of dirs) { const p = path.dirname(d); par.set(p, (par.get(p) || 0) + 1); } roots = [...par].filter(([p, n]) => n >= 2 && fs.existsSync(p)).map(([p]) => p); if (roots.length) { j.roots = roots; this.save(j); } }
    if (!dirs.length && !roots.length) throw new Error('No ROM folders yet - add some with "Add ROM folder…"');
    const r = await this.scan([...roots, ...dirs.filter(d => !roots.some(rt => d === rt || d.startsWith(rt + path.sep)))]);
    const j2 = this.load(); let removed = 0;
    for (const [n, g] of Object.entries(j2.games)) if (!fs.existsSync(g.path)) { this.remember(j2, g); delete j2.games[n]; removed++; }
    this.save(j2);
    return { ...r, removed, folders: dirs.length };
  }
  remove(name) { const j = this.load(); if (j.games[name]) this.remember(j, j.games[name]); delete j.games[name]; this.save(j); return true; }
  // empty the shelves (the ROM files and any artwork/photo folders are not touched)
  removeAll() { const j = this.load(), n = Object.keys(j.games).length; for (const g of Object.values(j.games)) this.remember(j, g); j.games = {}; this.save(j); return n; }
  // what Digi-Deck remembers about a game that comes off the shelf (its pictures, hand-set board and version, its sound): adding
  // the same game again - its ROM set's name - brings it all back instead of starting over
  remember(j, g) { (j.memory = j.memory || {})[g.name] = { ...g, removed: Date.now() }; }
  recall(j, name) {
    const mem = (j.memory || {})[name]; if (!mem) return {};
    delete j.memory[name];
    const { path: _p, removed: _r, musicOnly: _m, ...keep } = mem;
    keep.art = Object.fromEntries(Object.entries(mem.art || {}).filter(([, v]) => v && (typeof v !== 'string' || !/[\\/]/.test(v) || fs.existsSync(v))));
    return keep;
  }
  setArt(name, slot, file) { const j = this.load(); const g = j.games[name]; if (!g) throw new Error('Not in the arcade library'); g.art = { ...(g.art || {}), [slot]: file ? this.ownArt(name, slot, file) : undefined }; this.save(j); return true; }
  // several changes from the Edit info dialog at once: { title, art: { slot: file | null } }
  update(name, ch) {
    const j = this.load(), g = j.games[name]; if (!g) throw new Error('Not in the arcade library');
    if (ch.title !== undefined) g.title = String(ch.title || '').trim() || undefined;
    // the photo an adjusted board photo was made from (kept where it is, to go back to)
    if (ch.pcbOrig !== undefined) g.pcbOrig = ch.pcbOrig || undefined;
    const board = g.art && g.art.pcb;
    if (ch.art) for (const [k, v] of Object.entries(ch.art)) {
      const was = g.art && g.art[k], none = v === null || v === '';
      if (k === 'video') { if (was) g.art = { ...g.art, video: undefined }; this.setClip(name, none ? null : v); continue; }
      g.art = { ...(g.art || {}), [k]: none ? undefined : this.ownArt(name, k, v) };
      if (none && !was) this.dropFetched(name, k);                 // (cleared, and it wasn't one chosen by hand: a fetched one goes)
    }
    this.save(j); if (board && board !== (g.art && g.art.pcb)) this.dropBoardCopies([board]); return true;
  }

  // artwork found by set name in the artwork folder (the layout of the Progetto-SNAPS packs: pcb/, marquees/, titles/, snap/,
  // cabinets/, flyers/, videosnaps/ - plus labels/ for cartridge labels), falling back to the parent set's picture
  // (the user's artwork folder first, then the app's own one, where downloaded labels go when no folder is set)
  artDir() { return (this.getSettings() || {}).arcadeArtDir || path.join(this.dir, 'art'); }
  // a folder's pictures by name (lower case, as Windows matches them), or null if there's no such folder; read again when the
  // folder changes (its modified time - checked at most every 3 seconds, so one pass over the shelves costs one check a folder)
  picIndex(d) {
    this._pix = this._pix || new Map(); const c = this._pix.get(d), now = Date.now();
    if (c && now - c.at < 3000) return c.ix;
    let st = null; try { st = fs.statSync(d); } catch {}
    if (!st || !st.isDirectory()) { this._pix.set(d, { at: now, m: 0, ix: null }); return null; }
    if (c && c.m === st.mtimeMs && c.ix) { c.at = now; return c.ix; }
    const ix = new Map(); try { for (const f of fs.readdirSync(d)) ix.set(f.toLowerCase(), path.join(d, f)); } catch {}
    this._pix.set(d, { at: now, m: st.mtimeMs, ix }); return ix;
  }
  // whether each game's file is there, checked all at once (in parallel - quick even for a drive over the network or USB, where
  // one at a time took seconds) and remembered for 30 seconds; list() then only reads the answers
  async checkPaths() {
    const j = this.load(), now = Date.now(); this._there = this._there || new Map();
    const todo = [...new Set(Object.values(j.games).map(g => g.path).filter(p => p && !(this._there.has(p) && now - this._there.get(p).at < 30000)))];
    let i = 0; const one = async () => { while (i < todo.length) { const p = todo[i++]; let ok = false; try { await fs.promises.access(p); ok = true; } catch {} this._there.set(p, { at: Date.now(), ok }); } };
    await Promise.all(Array.from({ length: Math.min(48, todo.length) }, one));
  }
  there(p) { const c = this._there && this._there.get(p); return c && Date.now() - c.at < 60000 ? c.ok : fs.existsSync(p); }
  findArt(name, parent, title, variant) {
    const roots = [...new Set([(this.getSettings() || {}).arcadeArtDir, path.join(this.dir, 'art')].filter(Boolean))];
    // (each folder is read once and kept, read again only when it changes: looking a picture up is then a lookup, not up to
    // eight checks on the disk per name - with a thousand games that was 100,000 of them every time the shelves opened)
    const look = (sub, n, exts) => { const k = String(n).toLowerCase(); for (const root of roots) { const ix = this.picIndex(path.join(root, sub)); if (!ix) continue; for (const ext of exts) { const p = ix.get(k + ext); if (p) return p; } } return null; };
    const any = (subs, exts = ['.png', '.jpg', '.jpeg', '.webp']) => { for (const s of subs) { const p = look(s, name, exts) || (parent && look(s, parent, exts)); if (p) return p; } return null; };
    // AES: when nothing is named for the set, a picture named for the game (its title) will do
    const byTitle = subs => {
      const norm = t => String(t || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b(aes|neo ?geo|box|boxart|cover|front|label|cart|cartridge|scan|wrap|full)\b/g, ' ').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
      const want = norm(title); if (want.length < 4) return null;
      this._artDirs = this._artDirs || new Map();
      for (const root of roots) for (const sub of subs) {
        const d = path.join(root, sub); let files = this._artDirs.get(d);
        if (!files) { try { files = fs.readdirSync(d).filter(f => /\.(png|jpe?g|webp)$/i.test(f)); } catch { files = []; } this._artDirs.set(d, files); }
        const hit = files.find(f => !/\bmvs\b/i.test(f) && norm(f.replace(/\.[^.]+$/, '')) === want);
        if (hit) return path.join(d, hit);
      }
      return null;
    };
    const covers = ['covers', 'boxart', 'boxes', 'box'], labels = ['labels', 'label', 'cartridges', 'carts'];
    return { pcb: any(['pcb', 'pcbs']), marquee: any(['marquees', 'marquee']),
      label: any(labels) || (variant === 'aes' ? byTitle(labels) : null),
      cover: any(covers) || (variant === 'aes' ? byTitle(covers) : null),
      title: any(['titles', 'title']), snap: any(['snap', 'snaps']), flyer: any(['flyers', 'flyer']), video: any(['videosnaps', 'videosnap', 'videos', 'video'], ['.mp4', '.webm', '.m4v']) };
  }

  // ---- photos of the real boards: a folder or a zip of pictures (any layout), matched to the games on the shelves by set name
  // (file or folder name, or a word of it), the parent set, or the title. The list of pictures is kept, so games added later
  // find theirs too; pictures in a zip are taken out one at a time when a game needs one.
  photoIndexFile(kind = 'pcb') { return path.join(this.dir, kind === 'pcb' ? 'boardphotos.json' : `art-index-${kind}.json`); }
  indexBoardPhotos(src, kind = 'pcb') {
    const PSF = require('./psf'), set = PSF.openSet(src), want = kind === 'video' ? /\.(mp4|webm|m4v)$/i : /\.(png|jpe?g|webp)$/i;
    try {
      if (kind === 'video' && !fs.statSync(src).isDirectory()) throw new Error('unpack the videos into a folder first - they are played from where they are');
      const sizes = {}; const files = set.names.filter(n => want.test(n) && !/(^|\/)(__macosx|\._)/i.test(n));
      if (fs.statSync(src).isDirectory()) for (const f of files) { try { sizes[f] = fs.statSync(path.join(src, f)).size; } catch {} }
      const idx = { src, zip: !fs.statSync(src).isDirectory(), files, sizes, at: Date.now() };
      fs.writeFileSync(this.photoIndexFile(kind), JSON.stringify(idx)); (this._photos = this._photos || {})[kind] = null;
      return idx;
    } finally { set.close(); }
  }
  photoIndex(kind = 'pcb') {
    this._photos = this._photos || {};
    if (this._photos[kind] !== undefined && this._photos[kind] !== null) return this._photos[kind];
    let idx = null; try { idx = JSON.parse(fs.readFileSync(this.photoIndexFile(kind), 'utf8')); } catch {}
    if (!idx || !fs.existsSync(idx.src)) return (this._photos[kind] = false);
    const norm = t => String(t || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
    const byWord = new Map(), byTitle = new Map(), add = (m, k, v) => { if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    for (const rel of idx.files) {
      const parts = rel.split('/'), base = parts.pop().replace(/\.[^.]+$/, ''), dir = parts.pop() || '';
      const words = new Set([...base.toLowerCase().split(/[^a-z0-9]+/), ...dir.toLowerCase().split(/[^a-z0-9]+/)].filter(w => w.length >= 2));
      const e = { rel, base, words };
      for (const w of words) add(byWord, w, e);
      const bare = t => String(t || '').replace(/\b(aes|mvs|neo ?geo|box|boxart|cover|front|label|cart|cartridge|scan|wrap|full|hq|hi ?res)\b/gi, ' ');
      add(byTitle, norm(base), e); add(byTitle, norm(dir), e); add(byTitle, norm(bare(base)), e);
    }
    return (this._photos[kind] = { idx, byWord, byTitle, norm });
  }
  // the best picture for a game: its own set name first, then its parent's, then its title; a top/front/component-side view over
  // the back, then the biggest file
  // variant (Neo Geo): 'mvs' - only a picture named for the set itself (or its parent), never one matched by title and never
  // one marked AES; 'aes' - the set name first, then the game's name (title), never one marked MVS
  boardPhotoFor(name, inf, kind = 'pcb', variant = null) {
    const P = this.photoIndex(kind); if (!P) return null;
    const other = variant === 'mvs' ? 'aes' : variant === 'aes' ? 'mvs' : null;
    const cands = new Map(), score = (e, s) => { if (other && e.words.has(other)) return; if ((cands.get(e) || -1) < s) cands.set(e, s + (variant && e.words.has(variant) ? 2 : 0)); };
    for (const [k, s] of [[name, 100], [inf && inf.parent, 80]]) {
      if (!k) continue;
      for (const e of P.byWord.get(k.toLowerCase()) || []) score(e, s - (e.base.toLowerCase() === k.toLowerCase() ? 0 : 5));
    }
    const t = variant === 'mvs' ? '' : P.norm(inf && inf.title);
    if (t.length >= 5) for (const e of P.byTitle.get(t) || []) score(e, 70);
    if (!cands.size && t.length >= 8) for (const [k, list] of P.byTitle) if (k.length >= 8 && (k.startsWith(t) || t.startsWith(k))) for (const e of list) score(e, 50);
    if (!cands.size) return null;
    const side = e => /\b(top|front|component|comp|a)\b|_a\b|-a\b/i.test(e.base) ? 3 : /\b(bottom|back|solder|rear|b)\b|_b\b|-b\b/i.test(e.base) ? -3 : 0;
    const best = [...cands].sort((a, b) => (b[1] + side(b[0])) - (a[1] + side(a[0])) || ((P.idx.sizes[b[0].rel] || 0) - (P.idx.sizes[a[0].rel] || 0)))[0][0];
    if (!P.idx.zip) return path.join(P.idx.src, best.rel);
    // from a zip: taken out once into the app's own folder
    const out = path.join(this.dir, 'art', kind === 'pcb' ? 'board-photos' : 'from-zip-' + kind, name + path.extname(best.rel).toLowerCase());
    if (!fs.existsSync(out)) {
      try { const z = require('./psf').openZip(P.idx.src); try { const b = z.read(best.rel); if (!b) return null; fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, b); } finally { z.close(); } }
      catch (e) { return null; }
    }
    return out;
  }
  boardPhotoStats(kind = 'pcb') {
    const P = this.photoIndex(kind); if (!P) return null;
    const j = this.load(); let matched = 0, boards = 0;
    for (const n of Object.keys(j.games)) { const inf = this.info(n); if (!inf) continue; if (/^(regular|model[123])$/.test(inf.family)) boards++; if (this.boardPhotoFor(n, inf, kind)) matched++; }
    return { src: P.idx.src, pictures: P.idx.files.length, matched, games: Object.keys(j.games).length, boards };
  }
  clearBoardPhotos(kind = 'pcb') { try { fs.unlinkSync(this.photoIndexFile(kind)); } catch {} try { fs.rmSync(path.join(this.dir, 'art', kind === 'pcb' ? 'board-photos' : 'from-zip-' + kind), { recursive: true, force: true }); } catch {} if (this._photos) this._photos[kind] = null; return true; }

  list({ all = false } = {}) {
    const j = this.load(), out = [], onlyM1 = (this.getSettings() || {}).arcadeAllGames !== true;
    for (const g of Object.values(j.games)) {
      const inf = this.info(g.name); if (!inf) continue;
      const m1 = this.m1For(g.name); if (onlyM1 && !this.playable(g.name, g)) continue;
      const variant = inf.family === 'neogeo' ? ((g.art && g.art.variant) || (this.getSettings() || {}).arcadeNeoDefault || 'mvs') : null;
      const art = this.artFor(g, inf, variant);      // (chosen by hand, then the user's packs and folders, then what was fetched)
      art.pcbRot = (g.art && g.art.pcbRot) || 0; art.pcbIn = (g.art && g.art.pcbIn) || 0;      // (set by hand: which way round the board stands in the player, and how far into its connector)
      art.variant = (g.art && g.art.variant) || null;
      art.shell = (g.art && g.art.shell) || null;
      out.push({ ...inf, hw: this.hardware(g.name), title: g.title || inf.title, mameTitle: inf.title, path: g.path, added: g.added, art, exists: this.there(g.path), musicOnly: !!g.musicOnly, pcbOrig: g.pcbOrig, sound: this.m1Sound(g.name, g.sound), m1: m1 ? { set: m1.set, board: m1.board, tracks: m1.tracks.length } : null });
    }
    if (all) return out.sort((a, b) => a.title.localeCompare(b.title));
    // one of each game: a game's versions (its clones - other regions, revisions) share one place on the shelf. The one kept is
    // the one with a track list, then the parent set, then one with pictures chosen for it
    // - unless a version has been chosen (by hand, or the one that last played: j.versions[parent] = { name, manual })
    const best = new Map(), score = g => ((g.sound && g.sound.tracks && g.sound.tracks.length) ? 8 : 0) + (!g.parent ? 4 : 0) + (g.art.own.length ? 2 : 0) + (g.exists ? 1 : 0);
    const chosen = j.versions || {};
    for (const g of out) { const k = g.parent || g.name, cur = best.get(k); if (!cur) { best.set(k, { g, n: 1, names: [g] }); continue; } cur.n++; cur.names.push(g); if (score(g) > score(cur.g)) cur.g = g; }
    for (const [k, b] of best) { const c = chosen[k] && b.names.find(g => g.name === chosen[k].name); if (c) b.g = c; }
    return [...best.entries()].map(([k, { g, n, names }]) => n > 1 ? { ...g, versionKey: k, versionChosen: chosen[k] && chosen[k].name === g.name ? (chosen[k].manual ? 'manual' : 'auto') : null,
      versions: names.map(v => ({ name: v.name, title: v.mameTitle || v.title, year: v.year })).sort((a, b) => a.name.localeCompare(b.name)) } : g).sort((a, b) => a.title.localeCompare(b.title));
  }  // which version of a game plays: chosen by hand (kept), or the one that last made sound (kept until one is chosen by hand)
  setVersion(key, name, manual) {
    const j = this.load(); j.versions = j.versions || {};
    if (!manual && j.versions[key] && j.versions[key].manual && j.versions[key].name !== name) return false;
    j.versions[key] = { name, manual: !!manual }; this.save(j); return true;
  }
  game(name) { return this.list({ all: true }).find(g => g.name === name) || null; }


  // ---- support files: what MAME needs that the user's folders have under another name or in another form. They go in
  // <userData>/arcade/support, which is added to MAME's ROM path.
  //  * qsound.zip is what many sets call the Q-Sound chip's ROM; MAME looks for it as qsound_hle.zip.
  //  * CD images (CHD) lying loose in a ROM folder are put where MAME looks (<game>/<disk>.chd); old-format (v3/v4) ones are
  //    converted to the current format with chdman, which comes with MAME.
  supportDir() { const d = path.join(this.dir, 'support'); fs.mkdirSync(d, { recursive: true }); return d; }
  findInRomDirs(file) { const j = this.load(); for (const d of j.romDirs || []) { const p = path.join(d, file); if (fs.existsSync(p)) return p; } return null; }
  async support(name) {
    const sup = this.supportDir(), j = this.load();
    // (either packing: MAME reads .zip and .7z alike)
    const has = n => ['.zip', '.7z'].some(x => this.findInRomDirs(n + x) || fs.existsSync(path.join(sup, n + x)));
    if (!has('qsound_hle')) for (const x of ['.zip', '.7z']) { const q = this.findInRomDirs('qsound' + x); if (q) { fs.copyFileSync(q, path.join(sup, 'qsound_hle' + x)); break; } }
    const inf = this.info(name); if (!inf || !inf.disks.length) return;
    for (const disk of inf.disks) {
      const want = `${disk}.chd`, inPlace = (j.romDirs || []).some(d => fs.existsSync(path.join(d, name, want))) || fs.existsSync(path.join(sup, name, want));
      if (inPlace) continue;
      const loose = this.findInRomDirs(want) || (inf.parent && this.findInRomDirs(path.join(inf.parent, want))); if (!loose) continue;
      const dst = path.join(sup, name, want); fs.mkdirSync(path.dirname(dst), { recursive: true });
      const ver = (() => { try { const fd = fs.openSync(loose, 'r'), b = Buffer.alloc(16); fs.readSync(fd, b, 0, 16, 0); fs.closeSync(fd); return b.toString('latin1', 0, 8) === 'MComprHD' ? b.readUInt32BE(12) : 0; } catch { return 0; } })();
      if (ver >= 5) { try { fs.linkSync(loose, dst); } catch { fs.copyFileSync(loose, dst); } continue; }
      const chdman = await this.chdman(); if (!chdman) { this.log('arcade: an old-format CHD needs converting, but chdman was not found', loose); continue; }
      this.log('arcade: converting', loose);
      await new Promise((res, rej) => { const c = spawn(chdman, ['copy', '-i', loose, '-o', dst + '.part', '-f'], { windowsHide: true, env: this.env(chdman) }); c.on('error', rej); c.on('close', code => code === 0 ? res() : rej(new Error('chdman ' + code))); });
      fs.renameSync(dst + '.part', dst);
    }
  }
  async chdman() {
    const eng = await this.engine(); const exe = process.platform === 'win32' ? 'chdman.exe' : 'chdman';
    const c = [eng && path.join(path.dirname(eng.path), exe), '/usr/bin/chdman', '/usr/local/bin/chdman', '/opt/homebrew/bin/chdman'].filter(Boolean);
    return c.find(p => fs.existsSync(p)) || null;
  }

  // ---- CPS-3: the board copies the game from its CD into flash memory the first time (the screen says 70 minutes on the real
  // thing; a few minutes here, running flat out). MAME keeps the result in its NVRAM folder, so it is done once per game.
  needsInstall(name) { const inf = this.info(name); return inf && inf.family === 'cps3' && inf.disks.length && !fs.existsSync(path.join(this.dir, 'work', 'nvram', name)); }
  async install(name, { onProgress = () => {} } = {}) {
    if (!this.needsInstall(name)) return true;
    const lua = this.luaCommon() + `
local b1, n = fields("P1_BUTTON1"), 0
DD_SUB = emu.add_machine_frame_notifier(function()
  n = n + 1
  if n == 2850 then set(b1, true) elseif n == 2860 then set(b1, false) end
  if n % 600 == 0 then say(string.format("inst %d", n // 60)) end
end)
`;
    const TOTAL = 1700, tmp = path.join(this.dir, 'work', `install-${name}.wav`);
    const p = await this.mame(name, lua, TOTAL, tmp); let err = '', buf = '';
    this.scanProc = p;
    p.stdout.on('data', d => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); const m = line.match(/^DD:inst (\d+)/); if (m) onProgress({ phase: 'install', done: +m[1], total: TOTAL }); } err += d; if (err.length > 8000) err = err.slice(-8000); });
    p.stderr.on('data', d => { err += d; if (err.length > 8000) err = err.slice(-8000); });
    const code = await new Promise(res => p.on('close', res)); this.scanProc = null;
    try { fs.unlinkSync(tmp); } catch {} try { fs.unlinkSync(p.luaFile); } catch {}
    if (code !== 0 || this.needsInstall(name)) throw new Error(this.whyFailed(err, this.info(name).title) || 'The game could not be copied from its CD (check that the CD image is the one MAME expects)');
    return true;
  }

  // ---- the engine
  candidates() {
    const exe = process.platform === 'win32' ? 'mame.exe' : 'mame', plat = `${OSDIR[process.platform] || process.platform}-${process.arch}`;
    const st = this.getSettings() || {};
    // (a copy dropped straight into vendor/mame, without the <os>-<arch> folder, is found too)
    return [st.mamePath, this.resources && path.join(this.resources, 'mame', plat, exe), path.join(this.appRoot, 'vendor', 'mame', plat, exe),
      this.resources && path.join(this.resources, 'mame', exe), path.join(this.appRoot, 'vendor', 'mame', exe),
      ...(process.platform === 'win32' ? [] : ['/usr/games/mame', '/usr/bin/mame', '/usr/local/bin/mame', '/opt/homebrew/bin/mame'])].filter(Boolean);
  }
  env(exe) {
    const d = path.dirname(exe), env = { ...process.env };
    if (process.platform === 'linux') env.LD_LIBRARY_PATH = [path.join(d, 'lib'), env.LD_LIBRARY_PATH].filter(Boolean).join(':');
    if (process.platform === 'darwin') { env.DYLD_FRAMEWORK_PATH = [d, path.join(d, 'Frameworks')].join(':'); env.DYLD_LIBRARY_PATH = [d, path.join(d, 'lib')].join(':'); }
    env.SDL_AUDIODRIVER = 'dummy'; env.SDL_VIDEODRIVER = env.SDL_VIDEODRIVER || (process.platform === 'linux' ? 'dummy' : env.SDL_VIDEODRIVER || '');
    if (!env.SDL_VIDEODRIVER) delete env.SDL_VIDEODRIVER;
    return env;
  }
  async engine(refresh) {
    if (this._engine !== undefined && !refresh) return this._engine;
    for (const p of this.candidates()) {
      if (!fs.existsSync(p)) continue;
      const v = await new Promise(res => execFile(p, ['-version'], { timeout: 15000, windowsHide: true, env: this.env(p) }, (e, out) => res(e ? null : String(out).trim().split('\n')[0])));
      if (v) { this._engine = { path: p, version: v, bundled: !!(this.resources && p.startsWith(this.resources)) || p.includes(path.join('vendor', 'mame')) }; return this._engine; }
    }
    this._engine = null; return null;
  }

  // ---- playing: MAME writes the board's sound to a WAV; the samples are streamed to the player as they are written.
  // mode 'attract' lets the board run its attract mode; 'game' drops a coin and starts a game (the stage music plays).
  // ---- the Lua that runs inside MAME
  // Common part: find the main CPU's sound-command register (the "sound latch") and the watchdog from the memory map, by the
  // names of their write handlers - this works for most boards without a per-game list. Inputs are found by input type.
  // DD_SUB keeps the frame subscription alive (an unreferenced subscription is garbage-collected and stops firing).
  luaCommon(opt = {}) {
    return `-- (MAME runs this script again when the board resets itself, e.g. from a watchdog: the first run's hooks carry on)
if DD_INIT then print('DD:reset') return end
DD_INIT = true
local SOLO = ${opt.solo ? 'true' : 'false'}       -- (the set was repaired without the game's own program: only its sound board runs)
local m = manager.machine
local cpu = m.devices[":maincpu"] or m.devices[":mainpcb:maincpu"]     -- (X Board games keep theirs on a sub-board)
local sp = cpu and cpu.spaces["program"]
local dbg = m.debugger
local latch, wd, wide, latchName = nil, nil, nil, ''
local wdw = false
if sp then
  -- named sound-command handlers first, then the first plain 8-bit latch
  for pass = 1, 2 do
    for _, e in ipairs(sp.map.entries) do
      local nm = e.write and e.write.name or ''
      local hit = (pass == 1 and (nm:match('audio_command') or nm:match('sound_command') or nm:match('soundlatch') or nm:match('sound_cmd') or nm:match('m68k_l1_w') or (nm:match('sound_w$') and not nm:match('reset_sound_w')) or nm:match('snd_latch')))
               or (pass == 2 and nm:match('generic_latch_8_device::write'))
      if not latch and hit then latch = e.address_start; latchName = nm; wide = (e.address_end > e.address_start) and (latch % 2 == 0) and sp.data_width >= 16 end
      if pass == 1 and not wd and nm:match('watchdog') then wd = e.address_start end
      -- (Taito's I/O chips reset the watchdog with a write to their first register)
      if pass == 1 and not wd and (nm:match('tc0220ioc_device::') or nm:match('tc0510nio_device::') or nm:match('tc0640fio_device::')) then wd = e.address_start; wdw = sp.data_width >= 16 end
    end
  end
end
-- a byte register at one address, or a word register (the code goes in the low byte)
local function send(c) if wide then sp:write_u16(latch, c) else sp:write_u8(latch, c) end end
-- Midway boards: bit 8 of the command word is the sound board's reset line (low holds it in reset, so a plain code kept the
-- board silent). On the T-unit (Mortal Kombat, NBA Jam, MK II) the register is the second word of the pair; on the Y-unit the first.
local tunit = latchName:match('midtunit') or latchName:match('mk2_state::dcs_w')
local yunit = latchName:match('midyunit') or latchName:match('adpcm_sound_w') or latchName:match('cvsd_sound_w') or latchName:match('term2_sound_w')
if tunit then send = function(c) sp:write_u16(latch + 0x10, 0x100 | (c & 0xff)) end
elseif yunit then send = function(c) sp:write_u16(latch, 0xfd00 | (c & 0xff)); DD_LATER = { 1, function() sp:write_u16(latch, 0xff00 | (c & 0xff)) end } end end     -- (bit 9 is a strobe: the CVSD board (Smash TV) reads the code as it rises)
-- boards whose sound CPU only looks at the latch when the main CPU pokes it: Konami's sound IRQ registers, and TMNT's control
-- register (bit 3 going high then low interrupts the Z80)
local trig, tmnt0a
for _, e in ipairs(sp and sp.map.entries or {}) do
  local nm = e.write and e.write.name or ''
  if not trig and (nm:match('::sound_irq_w$') or nm:match('::z80_irq_w$') or nm:match('::soundirq_w$') or nm:match('::z80_irqtrigger_w$')) then trig = e.address_start end
  if not tmnt0a and nm:match('tmnt_state::.*0a0000_w$') then tmnt0a = e.address_start end
end
if latch and (trig or tmnt0a) then
  local s0 = send
  send = function(c) s0(c); if trig then sp:write_u8(trig, 0) end; if tmnt0a then sp:write_u16(tmnt0a, 0x28); sp:write_u16(tmnt0a, 0x20) end end
end
-- a latch on the main CPU's I/O ports instead of its memory (some Z80 boards, like Galivan)
local iosp = cpu and cpu.spaces["io"]
if not latch and iosp then
  for pass = 1, 2 do
    for _, e in ipairs(iosp.map.entries) do
      local nm = e.write and e.write.name or ''
      local hit = (pass == 1 and (nm:match('sound_command') or nm:match('soundlatch') or nm:match('sound_cmd') or (nm:match('sound_w$') and not nm:match('reset_sound_w')))) or (pass == 2 and nm:match('generic_latch_8_device::write'))
      if not latch and hit then local a = e.address_start; latch = a; latchName = nm; send = function(c) iosp:write_u8(a, c) end end
    end
  end
end
-- boards recognised by their sound-link chips (each has its own way of passing a command; names as in MAME 0.288)
local bw = sp and sp.data_width or 8
local little = sp and sp.endianness == 'little'
local lane = function(a, off) if bw >= 16 then return (a & ~1) + off * 2 + (little and 0 or 1) else return a + off end end    -- byte register n of an 8-bit chip on a 16-bit bus
local fam = {}
for _, e in ipairs(sp and sp.map.entries or {}) do
  local nm, a = e.write and e.write.name or '', e.address_start
  if nm:match('tc0140syt_device::master_port_w') or nm:match('pc060ha_device::master_port_w') then fam.tport = a end
  if nm:match('tc0140syt_device::master_comm_w') or nm:match('pc060ha_device::master_comm_w') then fam.tcomm = a end
  if nm:match('k053260_device::main_write') and not fam.k260 then fam.k260 = a end
  if nm:match('sh_irqtrigger_w$') or nm:match('soundkludge_w$') then fam.ktrig = a; fam.ktrigw = (e.address_end > a) and bw >= 16 end
  if nm:match('atari_jsa.*main_command_w') then fam.jsa = a end
  if nm:match('seibu_sound_device::main_w') or nm:match('seibu_sound%->main_w') then fam.seibu = a; fam.seibu4 = nm:match('seibu_sound%->main_w') ~= nil end
  if nm:match('ddragon_state::[%w_]*interrupt_w') then fam.ddi = a end
  if nm:match('toaplan1[%w_]*_state::shared_w') then fam.toa = a end
  if nm:match('k054321_device::active_w') then fam.k321 = a end
  if nm:match('xmen_state::control_w') then fam.xmen = a end
  if nm:match('twin16_state::cpua_register_w') then fam.twin16 = a end
  if nm:match('salamand_state::outlatch_w') then fam.sal = a end
  if nm:match('mk2_state::dcs_w') then fam.dcs = a end
  if e.read and (e.read.name or ''):match('sound_interrupt_r$') then fam.rtrig = a end    -- (The Simpsons: a read wakes the Z80)
end
local src = (m.system and m.system.source_file) or ''
-- Taito's TC0140SYT / PC060HA: select port 0, then the code a nibble at a time (low, then high); the second nibble wakes the Z80
if fam.tport and fam.tcomm then latch = fam.tcomm; latchName = 'tc0140syt'; send = function(c) sp:write_u8(fam.tport, 0); sp:write_u8(fam.tcomm, c & 0x0f); sp:write_u8(fam.tcomm, (c >> 4) & 0x0f) end end
-- Konami's K053260: the main CPU writes the code into the chip's first port (then pokes the Z80 where the board has a trigger)
if fam.k260 then local a = lane(fam.k260, 0); latch = a; latchName = 'k053260'; send = function(c) sp:write_u8(a, c) end end
-- Atari's JSA sound boards: one command register
if fam.jsa then latch = fam.jsa; latchName = 'jsa'; send = function(c) sp:write_u8(fam.jsa, c) end end
-- Seibu's sound system: the code in its first two ports, then port 4 interrupts the Z80
if fam.seibu then local b = fam.seibu; local lane = fam.seibu4 and function(a, off) return a + off * 4 end or lane; latch = b; latchName = 'seibu'; send = function(c) sp:write_u8(lane(b, 0), c & 0xff); sp:write_u8(lane(b, 1), ((c >> 8) & 0xff) | (src:match('raiden') and 0x80 or 0)); if src:match('raiden') then sp:write_u8(lane(b, 6), 0); sp:write_u8(lane(b, 4), 0) else sp:write_u8(lane(b, 4), 0); sp:write_u8(lane(b, 6), 0) end end end     -- (Raiden's marks each real command with the top bit of its second byte)
-- Technos (Double Dragon II): the sound latch is the fourth register of the interrupt block
if fam.ddi and not latch then latch = fam.ddi + 3; latchName = 'ddragon'; send = function(c) sp:write_u8(fam.ddi + 3, c) end end
-- Toaplan 1: no latch - the Z80 reads commands from the RAM the two CPUs share
if fam.toa and (not latch or latchName:match('reset_sound')) then local a = lane(fam.toa, 0); latch = a; latchName = 'toaplan1'; send = function(c) sp:write_u8(a, c) end end
-- Midway T-unit with DCS sound (MK II): handled like the T-unit above
if fam.dcs then latch = fam.dcs; latchName = 'mk2_state::dcs_w'; DD_DCS = function(b) sp:write_u16(fam.dcs + 0x10, 0xff00 | (b & 0xff)) end end
-- Sega System 16 / 18, OutRun, X Board: the command goes through the 315-5195 mapper (or a PPI / compare timer) whose
-- registers move with the game's memory map, so it's delivered from the sound side instead: the Z80's read of its command
-- port answers with the code, and the Z80 gets the NMI the mapper would have given it
local scpu = m.devices[":soundcpu"] or m.devices[":mainpcb:soundcpu"]
local siop = scpu and scpu.spaces["io"]
-- (Night Slashers' Z80 reads its command from Data East's protection chip, on its memory bus)
if not latch and not siop and m.devices[":audiocpu"] and src:match('deco32') then scpu = m.devices[":audiocpu"]; siop = scpu.spaces["program"] end
if not latch and src:match('deco32') and m.devices[":audiocpu"] then scpu = m.devices[":audiocpu"]; siop = scpu.spaces["program"] end
if (not latch or latchName:match('mapper')) and siop and scpu.state and scpu.state["PC"] then
  for _, e in ipairs(siop.map.entries) do
    local rn = e.read and (e.read.name or '') or ''
    if not DD_SEGA and (rn:match('sega_315_5195_mapper_device::pread') or rn:match('compare_timer_device::zread') or rn:match('segas16a_state::sound_data_r') or rn:match('segahang_state::sound_data_r') or rn:match('deco_146_base_device::soundlatch_r')) then
      local pend = 0
      DD_SEGA = siop:install_read_tap(e.address_start, e.address_end | (e.address_mirror or 0), 'dd-sound-cmd', function(off, data, mask) return pend end)
      local prg = scpu.spaces["program"]
      latch = e.address_start; latchName = 'sega-sound-side'; wide = false
      -- (System 16B wires it to the Z80's ordinary interrupt (IM 1, 0x38) instead, taken only while interrupts are on)
      local irq = src:match('segas16b') ~= nil or src:match('deco32') ~= nil
      local function enter(vec)
        local st = scpu.state
        local pc = st["PC"].value
        if st["HALT"] and st["HALT"].value ~= 0 then pc = (pc + 1) & 0xffff; st["HALT"].value = 0 end
        local spv = (st["SP"].value - 2) & 0xffff
        prg:write_u8(spv, pc & 0xff); prg:write_u8(spv + 1, (pc >> 8) & 0xff)
        st["SP"].value = spv
        if irq then st["IFF1"].value = 0; st["IFF2"].value = 0 elseif st["IFF1"] and st["IFF2"] then st["IFF2"].value = st["IFF1"].value; st["IFF1"].value = 0 end
        st["PC"].value = vec
      end
      local waiting = false
      send = function(c) pend = c & 0xff; if irq then waiting = true else enter(0x66) end end
      DD_SEGA_IRQ = irq and emu.add_machine_frame_notifier(function() if waiting and scpu.state["IFF1"].value ~= 0 then waiting = false; enter(0x38) end end)
    end
  end
end
-- after the code, the poke that makes the sound CPU read it, and volume for boards that keep it in the main CPU's hands
if latch and (fam.xmen or fam.ktrig or fam.rtrig or fam.twin16 or fam.sal or fam.k321 or src:match('nemesis')) then
  local s1, vol = send, false
  send = function(c)
    if fam.k321 and not vol then vol = true; sp:write_u8(lane(fam.k321, 0), 3); sp:write_u8(lane(fam.k321, 2), 0); for i = 1, 40 do sp:write_u8(lane(fam.k321, 3), 1) end end
    s1(c)
    if fam.xmen then sp:write_u8(fam.xmen, 0x0b); sp:write_u8(fam.xmen, 0x0f) end     -- (X-Men: sound on, then the interrupt bit rising; the k054321's second code byte is left at 0)
    if fam.ktrig then if fam.ktrigw then sp:write_u16(fam.ktrig, 0) else sp:write_u8(fam.ktrig, 1) end end
    if fam.rtrig then sp:read_u8(fam.rtrig) end
    if fam.twin16 then sp:write_u16(fam.twin16, 0); sp:write_u16(fam.twin16, 0x08) end
    if fam.sal then sp:write_u8(fam.sal, 0); sp:write_u8(fam.sal, 0x08) end
    if src:match('nemesis') then sp:write_u8(0x5e004, 0); sp:write_u8(0x5e004, 1) end      -- GX400: output latch Q2, rising
  end
end
-- Capcom QSound boards (CPS2, and the CPS1 QSound games) take 16-bit commands in RAM shared with the Z80: the code goes in
-- bytes 0-1 and byte 15 is cleared to say a command is waiting (the way M1 drives them)
local acpu0 = m.devices[":audiocpu"]
if m.devices[":qsound"] and acpu0 and acpu0.spaces["program"] then
  local asp = acpu0.spaces["program"]
  latch = 0xc000; wide = false
  send = function(c) asp:write_u8(0xc000, (c >> 8) & 0xff); asp:write_u8(0xc001, c & 0xff); asp:write_u8(0xc00f, 0) end
end
-- ---- boards that pass commands through memory the two CPUs share, or in several steps (worked out by watching the games) ----
local game = (m.system and m.system.name) or ''
local par = (m.system and m.system.parent) or ''
-- Sega System 32: a word in the shared RAM - 81xx plays piece xx (80xx fades / stops); Rad Mobile and Rad Rally have a plain
-- byte at its start, OutRunners a plain byte in the same place as the word
if src:match('segas32') and sp and not latch then
  local w = function(a, v) sp:write_u16(a, v) end
  if (game .. par):match('radm') or (game .. par):match('radr') then latch = 0x700000; latchName = 's32'; send = function(c) for a = 0x700010, 0x70001a, 2 do w(a, 0) end; sp:write_u8(0x700000, c & 0xff) end     -- (its six engine and skid sounds off first: left on, they keep the music out)
 
  elseif sp.data_width >= 32 then latch = 0x700700; latchName = 's32m'; send = function(c) sp:write_u8(0x700700, c & 0xff) end
  else latch = 0x700700; latchName = 's32'; send = function(c) if c == 0xff then w(0x700700, 0x8003) else w(0x700700, 0x8100 | (c & 0xff)) end end end
end
-- Taito F3 (and the other boards with its Ensoniq sound board): a ring of small records in the dual-port RAM - length, command,
-- operands - and a pointer to its end. 81 nn starts song nn, 86 nn vv sets its volume, 82 nn stops it.
if m.devices[":taito_en:audiocpu"] and sp then
  for _, e in ipairs(sp.map.entries) do
    if not DD_F3 and ((e.write and e.write.name or ''):match('mb8421_device::left_w')) then
      local b, was = e.address_start, nil; DD_F3 = true; latch = b; latchName = 'f3'; wide = false
      local base = ({ dariusg = 60, dariusgj = 60, dariusgu = 60, dariusgx = 60 })[game] or 0       -- (where M1's numbers start)
      local function put(...)
        local p = (sp:read_u16(b + 0x480) >> 1) % 0x240
        for _, v in ipairs({ ... }) do sp:write_u8(b + p, v); p = (p + 1) % 0x240 end
        sp:write_u16(b + 0x480, p << 1)
      end
      send = function(c)
        if was then put(4, 0x86, was & 0x7f, 0); put(3, 0x82, was & 0x7f); was = nil end
        if c == 0 and base > 0 then return end
        c = (c - base) & 0xff; if c == 0 then return end
        put(3, 0x81, c); put(4, 0x86, c & 0x7f, 0x7f); was = c
      end
      DD_NORESET = true
    end
  end
end
-- Konami System GX: a 16-bit code in the K056800's first two registers (low byte first), two operands, then register 7 interrupts the sound CPU
if src:match('konamigx') and sp then
  for _, e in ipairs(sp.map.entries) do
    if (e.write and e.write.name or ''):match('k056800_device::host_w') then
      local b = e.address_start; latch = b; latchName = 'gx'; wide = false
      send = function(c) sp:write_u8(b, c & 0xff); sp:write_u8(b + 2, (c >> 8) & 0xff); sp:write_u8(b + 4, 0); sp:write_u8(b + 6, 0); sp:write_u8(b + 14, 0) end
    end
  end
end
-- Namco System 1: request slots in the RAM all four CPUs share, a code and a flag each (the flag's top bit: play it)
if src:match('namcos1') and m.devices[":audiocpu"] then
  local asp = m.devices[":audiocpu"].spaces["program"]; latch = 0x7100; latchName = 'ns1'; wide = false; DD_NORESET = true
  -- (eight slots of a code and a flag; the sound program starts a slot whose flag has bit 6 set, then marks it 80, playing; 0 stops it)
  send = function(c) if c == 0xffff then for i = 1, 15, 2 do asp:write_u8(0x7100 + i, 0) end return end; asp:write_u8(0x7100, c & 0xff); asp:write_u8(0x7101, 0x40) end
  DD_STOP = 0xffff
  -- (its custom chip watches all three CPUs for signs of life, and holds the sound CPU until the main one lets it go)
  local ssp = m.devices[":subcpu"] and m.devices[":subcpu"].spaces["program"]
  DD_KICK = function() pcall(function() sp:write_u8(0xf200, 0); asp:write_u8(0xd001, 0); if ssp then ssp:write_u8(0xf200, 0) end end) end
  if SOLO then DD_HELD = function() sp:write_u8(0xf000, 1) end end
end
-- Namco's Galaga boards (Galaga, Dig Dug, Xevious): a table of flags the three Z80s share, one per sound: 1 plays it
if src:match('namco/galaga') and sp then
  local at
  for k, v in pairs({ galaga = 0x9aa0, gallag = 0x9aa0, gatsbee = 0x9aa0, digdug = 0x9a80, digsid = 0x9a80, xevious = 0xa000, xevios = 0xa000, battles = 0xa000 }) do if game:match('^' .. k) or par:match('^' .. k) then at = v end end
  if at then
    latch = at; latchName = 'galaga'; wide = false; DD_NORESET = true; DD_STOP = 0xffff
    send = function(c) if c == 0xffff then for i = 0, 22 do sp:write_u8(at + i, 0) end elseif c < 0x20 then sp:write_u8(at + c, 1) end end
  end
end
-- Namco's Mappy boards (Dig Dug II, Mappy, Super Pac-Man, Tower of Druaga): one byte per piece in the shared RAM, 1 while it plays
if src:match('namco/mappy') and m.devices[":sub"] then
  local asp = m.devices[":sub"].spaces["program"]; local was = nil; latch = 0x40; latchName = 'mappy'; wide = false; DD_NORESET = true
  send = function(c) if was then asp:write_u8(was, 0); was = nil end; if c < 0x40 then was = 0x40 + c; asp:write_u8(was, 1) end end
  DD_STOP = 0xffff
end
-- Konami's sound board on the Scramble hardware: the code on one port, then bit 3 of the next goes low to interrupt the Z80
if sp and not latch then
  for _, e in ipairs(sp.map.entries) do
    if not latch and (e.write and e.write.name or ''):match('theend_ppi8255_w') then
      local b = e.address_start + 0x200; latch = b; latchName = 'scramble'
      send = function(c) sp:write_u8(b, c); sp:write_u8(b + 1, 8); sp:write_u8(b + 1, 0); DD_LATER = { 1, function() sp:write_u8(b + 1, 8) end } end
    end
  end
end
-- Capcom's Mega Man games on CP System 1 take the code in two halves (the second register is the high byte), then go back to idle
if latch == 0x800180 and ((game .. ' ' .. par):match('megaman') or (game .. ' ' .. par):match('rockman') or (game .. ' ' .. par):match('mmancp')) then
  send = function(c) if c == 0xf0 or c == 0xf7 then c = 0xf000 end; sp:write_u8(0x800181, c & 0xff); sp:write_u8(0x800189, (c >> 8) & 0xff); DD_LATER = { 1, function() sp:write_u8(0x800181, 0); sp:write_u8(0x800189, 0xff) end } end
end
-- Midway's X-unit (Revolution X): DCS codes through a serial chip, high byte first
if sp and not latch then
  for _, e in ipairs(sp.map.entries) do
    if not latch and (e.write and e.write.name or ''):match('midxunit_state::.*uart_w') then local a = e.address_start + 0x60; latch = a; latchName = 'midx'; wide = false; DD_DCS = function(b) sp:write_u8(a, b) end end
  end
end
-- Midway's V-unit (Cruis'n USA, Cruis'n World, Off Road Challenge): the same sound board, one byte register
if latch and src:match('midvunit') then local a = latch; DD_VUNIT = 0; wide = false; DD_DCS = function(b) sp:write_u32(a, b) end end
-- (the W-unit - Mortal Kombat 3, Rampage World Tour - and the T-unit's Judge Dredd have it too, a word register each)
if not DD_DCS and latch and m.devices[":dcs"] and src:match('midwunit') then local a = latch; DD_DCS = function(b) sp:write_u16(a, b) end end
if not DD_DCS and tunit and m.devices[":dcs"] then DD_DCS = function(b) sp:write_u16(latch + 0x10, 0xff00 | (b & 0xff)) end end
-- Midway's DCS sound boards read a command as two bytes, high then low, and start with the volume at nothing: 55 AA, then the
-- volume and its complement, turns it up (as the games do). The bytes are fed one a frame.
if DD_DCS then
  local q, up, rest = {}, false, 0; DD_NORESET = true
  send = function(c) if not up then up = true; if DD_VUNIT then rest = 90 end; for _, b in ipairs({ 0, 0, -1, 0x55, 0xaa, 0xff, 0x00, -1 }) do q[#q + 1] = b end end; q[#q + 1] = (c >> 8) & 0xff; q[#q + 1] = c & 0xff; q[#q + 1] = -1 end      -- (-1: a pause, so the pairs can't get out of step)
  DD_DCS_SUB = emu.add_machine_frame_notifier(function() if rest > 0 then rest = rest - 1 elseif #q > 0 then local b = table.remove(q, 1); if b < 0 then rest = 10 else DD_DCS(b) end end end)
end
-- Bally/Midway's Super Sound I/O (Journey): the piece on the second of its four registers, then the first: its top bit
-- changes with every command (that's how the sound board knows there's a new one), so the last one the game sent is watched for
if iosp and not latch then
  for _, e in ipairs(iosp.map.entries) do
    if not latch and (e.write and e.write.name or ''):match('midway_ssio_device::write') then
      local b = e.address_start; latch = b; latchName = 'ssio'; wide = false; DD_NORESET = true
      local flip = 0; DD_SSIO = iosp:install_write_tap(b, b, 'dd-ssio', function(off, data, mask) flip = data & 0x80 end)
      send = function(c) iosp:write_u8(b + 1, c); iosp:write_u8(b + 2, 0); iosp:write_u8(b + 3, 0); iosp:write_u8(b, flip ~ 0x80) end
    end
  end
end
-- Space Harrier's hardware: with no program running, nobody has set up the port chip whose bit 0 lets the sound through
if SOLO and src:match('segahang') then
  for _, e in ipairs(sp.map.entries) do if (e.write and e.write.name or ''):match('sync_ppi_w') then local b = e.address_start; DD_HELD = function() sp:write_u8(b + 7, 0x80); sp:write_u8(b + 5, 0x01) end end end
end
-- Virtua Cop waits for its I/O board before it sets up the serial chip to the sound board: done for it
if SOLO == false and game:match('^vcop') and m.devices[":m1audio"] then DD_HELD = function() for _, b in ipairs({ 0, 0, 0, 0x40, 0x4e, 0x37 }) do sp:write_u8(0x1c80002, b) end end end
-- (a second step, a frame or so after the first)
DD_LATER_SUB = emu.add_machine_frame_notifier(function() if DD_LATER then DD_LATER[1] = DD_LATER[1] - 1; if DD_LATER[1] < 0 then local f = DD_LATER[2]; DD_LATER = nil; f() end end end)
-- Sega Model 1 / 2 / 3: the main CPU talks to the sound driver over MIDI, one byte per frame; a piece of music is the three
-- bytes AD 10 <code> (Model 2/3; AE 10 <code> on Model 1 - what the games themselves send). The bytes are queued and fed one a frame.
local midiq, midi, midich = {}, nil, 0xad
for _, e in ipairs(sp and sp.map.entries or {}) do
  local nm = e.write and e.write.name or ''
  if nm:match('model2_serial_w') and not midi then midi = function(b) if e.address_start == 0x1c80000 then sp:write_u16(e.address_start, b) else sp:write_u32(e.address_start, b) end end     -- (a word there: the next one is the serial chip's control register)
   ; latch = e.address_start; wide = false end
  if nm:match('model3_sound_w') and not midi then midi = function(b) sp:write_u8(e.address_start, b) end; latch = e.address_start; wide = false end
  -- Model 1: the same driver, reached through a serial port (an i8251) to the sound board; its music goes on channel E
  if nm:match('i8251_device::write') and m.devices[":m1uart"] and not midi then midi = function(b) sp:write_u8(e.address_start, b) end; latch = e.address_start; wide = false; midich = 0xae end
  -- Model 2's first boards (Daytona USA, Virtua Cop, Desert Tank) carry the Model 1 sound board: same messages, its own serial port
  if nm:match('i8251_device::write') and m.devices[":m1audio"] and not midi then midi = function(b) sp:write_u8(e.address_start, b) end; latch = e.address_start; wide = false; midich = 0xae end
end
if midi then send = function(c) for _, b in ipairs({ midich, 0x10, c & 0xff }) do table.insert(midiq, b) end end end
-- (Virtua Racing's driver is an earlier one: a program change on channel 1 is a piece of music)
if midi and game:match('^vr') and src:match('model1') then send = function(c) for _, b in ipairs({ 0xc0, c & 0x7f }) do table.insert(midiq, b) end end end
-- (these take their own message: INDY 500's music is AE 01 nn, Manx TT's A0 10 nn, Sega Rally's AE 10 nn)
local m2own = { srallyc = { 0xae, 0x10 }, indy500 = { 0xae, 0x01 }, manxtt = { 0xa0, 0x10 } }
local own = midi and (m2own[game] or m2own[par])
if own then send = function(c) for _, b in ipairs({ own[1], own[2], c & 0xff }) do table.insert(midiq, b) end end end
-- boards with Sega's Digital Sound Board play their music as MPEG audio from it: AF 6F nn is the piece (0 stops), AF 01 vv and
-- AF 03 vv the volumes. It wants a message's bytes close together, so they're sent a few milliseconds apart
local dsb = midi and (m.devices[":dsbz80"] or m.devices[":dsb2"])
if dsb then
  local up = false
  local two = m.devices[":dsb2"] ~= nil          -- (the second version of the board: AE 10 nn, and 0 for nothing)
  send = function(c)
    if not up and not two and src:match('model3') then for _, b in ipairs({ 0, 0, 0, 0x40, 0x4e, 0x37 }) do sp:write_u8(latch + 4, b) end end
    local l = up and {} or { 0xaf, 0x01, 0x50, 0xaf, 0x03, 0x40 }; up = true
    if two then l = {} end
    for _, b in ipairs(two and { 0xae, 0x10, c & 0xff } or { 0xaf, 0x6f, c & 0xff }) do l[#l + 1] = b end; for _, b in ipairs(l) do table.insert(midiq, b) end
  end
  DD_NORESET = true; DD_STOP = 0
  -- (Model 3: some games - Sega Rally 2, Daytona USA 2 - never get as far as setting up the serial chip in MAME, so it's done for them)
  if src:match('model3') and two then DD_HELD = function() for _, b in ipairs({ 0, 0, 0, 0x40, 0x4e, 0x37 }) do sp:write_u8(latch + 4, b) end end end
end
-- (Model 3 without the MPEG board: the linked cabinets - Le Mans 24, Virtual On 2 - wait for the other machines and never set it up either.
-- These also start with their volume down, and their piece 0 isn't silence: it blocks what comes after, so it's never sent)
local m3own = { lemans24 = true, dirtdvls = true, skichamp = true, von2 = true, lamachin = true }
if midi and src:match('model3') and (m3own[game] or m3own[par]) then
  DD_NOSTOP = true
  send = function(c) for _, b in ipairs({ 0xad, 0x01, 0x7f, 0xad, 0x10, c & 0xff }) do table.insert(midiq, b) end end
end
if midi and src:match('model3') and not dsb then DD_HELD = function() for _, b in ipairs({ 0, 0, 0, 0x40, 0x4e, 0x37 }) do sp:write_u8(latch + 4, b) end end end
local feeding = false
DD_MIDI = midi and emu.add_machine_frame_notifier(function()
  if #midiq == 0 then return end
  if not dsb then midi(table.remove(midiq, 1)) return end
  if feeding then return end
  feeding = true
  coroutine.wrap(function() while #midiq > 0 do midi(table.remove(midiq, 1)); emu.wait(0.003) end; feeding = false end)()
end)
-- IGS PGM2: no sound CPU - the ARM drives a YMZ774, whose own sequencers play the music from its sound ROM. A piece is started
-- the way the games do it: page 1, sequencer 7's volume and pan, its sequence number (2 bytes), then its start bit; 57 00 stops it.
for _, e in ipairs(sp and sp.map.entries or {}) do
  local nm = e.write and e.write.name or ''
  if nm:match('ymz774_device::write') and not midi then
    local base = e.address_start
    -- the game keeps writing to the chip from its interrupts even with the CPU held, so once held its writes are steered to an
    -- unused register (a tap can change what is written); ours go through untouched
    DD_YMZ_OWN, DD_YMZ_HELD = false, false
    DD_YMZ_TAP = sp:install_write_tap(base, base + 3, 'ddymz', function(off, data, mask)
      if DD_YMZ_HELD and not DD_YMZ_OWN then
        if (mask & 0xff) ~= 0 then return (data & ~0xff) | 0xfe end
        if (mask & 0xff00) ~= 0 then return data end
      end
    end)
    local function reg(r, v) DD_YMZ_OWN = true; sp:write_u8(base, r); sp:write_u8(base + 1, v); DD_YMZ_OWN = false end
    latch = base; wide = false
    send = function(c)
      reg(0xf0, 1)
      if c == 0x1000 then reg(0x57, 0) return end
      for _, rv in ipairs({ {0x57, 0}, {0x1f, 0}, {0x17, 0x80}, {0x27, 0x80}, {0x37, 0}, {0x2f, 0x40}, {0x47, 0}, {0x3f, 0x40}, {0x4f, 0}, {0x0e, (c >> 8) & 0x0f}, {0x0f, c & 0xff}, {0x57, 1} }) do reg(rv[1], rv[2]) end
    end
    YMZ_STOP = 0x1000
  end
end
-- silencing the sound board between pieces: the boards' own stop commands where known (Neo Geo 03, CP System F0); otherwise
-- the sound CPU's program is restarted from 0 (its start-up code quiets the chips), then 00 is sent
local acpu = m.devices[":audiocpu"] or m.devices[":soundcpu"]
local STOP = DD_STOP or ((latch == 0x320000) and 0x03 or (latch == 0x800180 and 0xf0 or YMZ_STOP))
if not STOP and ${opt.stop > 0 ? opt.stop | 0 : 0} > 0 then STOP = ${opt.stop > 0 ? opt.stop | 0 : 0} end      -- M1's stop code for the board
local function silence()
  if DD_NOSTOP then return end
  if STOP then send(STOP) return end
  -- (not on Taito's TC0140SYT / PC060HA: restarting the Z80 breaks its handshake with the chip, and nothing plays after)
  if acpu and acpu.state and acpu.state["PC"] and latchName ~= 'tc0140syt' and not DD_NORESET then
    acpu.state["PC"].value = 0
    if acpu.state["IFF1"] then acpu.state["IFF1"].value = 0; acpu.state["IFF2"].value = 0 end
  end
  send(0)
end
local function now() return m.time:as_double() end
local function say(s) print("DD:" .. s); io.stdout:flush() end
local function fields(token)
  local t, out = m.ioport:token_to_input_type(token), {}
  for _, port in pairs(m.ioport.ports) do for _, f in pairs(port.fields) do if f.type == t then table.insert(out, f) end end end
  return out
end
local function set(list, on) for _, f in ipairs(list) do f:set_value(on and 1 or 0) end end
local function hold() if DD_HELD then DD_HELD() end; if dbg and cpu then dbg:command("suspend " .. cpu.tag) end; DD_YMZ_HELD = true end
-- (the older TC0040IOC resets it on a read of its second register instead)
local wdread
for _, e in ipairs(sp and sp.map.entries or {}) do
  local rn = e.read and (e.read.name or '') or ''
  if not wd and not wdread and rn:match('tc0040ioc_device::read') then wdread = (sp.data_width >= 16) and ((e.address_start & ~1) + 3) or (e.address_start + 1) end
  if not wd and not wdread and rn:match('watchdog_timer_device::reset%d*_r') then wdread = e.address_start end
end
-- (or it's on the I/O ports: Bally/Midway's MCR boards, among others)
local wdio, wdioread
if not wd and not wdread and iosp then
  for _, e in ipairs(iosp.map.entries) do
    if not wdio and (e.write and e.write.name or ''):match('watchdog') then wdio = e.address_start end
    if not wdioread and (e.read and e.read.name or ''):match('watchdog') then wdioread = e.address_start end
  end
end
-- (Taito F3: the first byte of its control block)
if DD_F3 and not wd and src:match('taito_f3') then wd = 0x4a0000 end
-- (the V-unit's is a bit of its control register, beside the sound board's reset: it wants to see it change)
local function kick() if DD_KICK then DD_KICK() end; if DD_VUNIT then DD_VUNIT = DD_VUNIT ~ 0x208; sp:write_u32(0x994000, 0xffffffff ~ DD_VUNIT) end; if wdio then iosp:write_u8(wdio, 0) end; if wdioread then iosp:read_u8(wdioread) end; if wd then if wdw then sp:write_u16(wd, 0) else sp:write_u8(wd, 0) end end; if wdread then sp:read_u8(wdread) end end
-- frames of booting before the board is taken over (some boards' sound programs start late: System 18 needs ~25 s)
BOOT = ${(opt.boot | 0) || 600}
if src:match('segas18') then BOOT = math.max(BOOT, 1500) end
if latchName == 'galaga' or latchName == 'ns1' then BOOT = math.max(BOOT, 900) end
if dbg then dbg:command("go") end
say(string.format("latch %s %s", latch and string.format("%x", latch) or "none", wide and "word" or "byte"))
`;
  }
  // mode 'game': coin, start, then a button tap now and then (stage music). 'attract': leave the board alone.
  // mode 'track': boot, hold the main CPU, send one sound code (code) and record it.
  // mode 'scan': boot, hold the main CPU, try every sound code and report when each was sent (the app measures the result).
  luaScript(mode, opt = {}) {
    const common = this.luaCommon(opt);
    if (mode === 'track') return common + `
local n, sent = 0, false
DD_SUB = emu.add_machine_frame_notifier(function()
  n = n + 1
  if n == 2 and dbg then dbg:command("go") end
  if n == BOOT + (DD_LATE or 0) then hold() end
  if n >= BOOT then kick() end
  if latch and n == (BOOT + 30) then silence() end
  ${opt.drive && opt.drive.seven ? `if latch and n == (BOOT + 40) then send(7) end` : ''}
  ${opt.drive && opt.drive.pre ? opt.drive.pre.map((c, i, a) => `if latch and n == (BOOT + ${58 - 2 * (a.length - 1 - i)}) then send(${c | 0}) end`).join('\n  ') : ''}
  ${opt.drive && opt.drive.lead ? `if latch and n == (BOOT + 59) then send(${opt.drive.lead | 0}) end` : ''}
  if latch and n == (BOOT + 60) then send(${opt.code | 0}); say(string.format("start %.4f", now())) end
  if not latch and n == (BOOT + 60) then say("nolatch") end
end)
`;
    if (mode === 'scan') return common + `
local CODES = { ${(opt.codes || []).join(', ')} }
local n, idx, PER = 0, 1, ${opt.per || 330}
DD_SUB = emu.add_machine_frame_notifier(function()
  n = n + 1
  if n == 2 and dbg then dbg:command("go") end
  if n == BOOT then hold(); if not latch then say("nolatch") end end
  if n >= BOOT then kick() end
  if latch and n >= (BOOT + 60) and idx <= #CODES then
    local k = (n - (BOOT + 60)) % PER
    if k == 0 then silence() end
    if k == 30 then local c = CODES[idx]; say(string.format("code %d %.4f", c, now())); send(c); idx = idx + 1 end
  end
  if latch and idx > #CODES and (n - (BOOT + 60)) % PER == PER - 1 then say("scandone") end
end)
`;
    return common + `
local coin, start, b1 = fields("COIN1"), fields("START1"), fields("P1_BUTTON1")
local frames = 0
DD_SUB = emu.add_machine_frame_notifier(function()
  frames = frames + 1
  ${mode === 'game' ? `-- boards boot at different speeds (CPS3 reads its CD first), so keep dropping a coin and pressing start for a while
  if frames >= 480 and frames < 2700 then
    local k = (frames - 480) % 300
    if k == 0 or k == 60 then set(coin, true) elseif k == 6 or k == 66 then set(coin, false) end
    if k == 150 then set(start, true) elseif k == 158 then set(start, false) end
  end
  if frames > 800 and frames < 5000 then
    local k = (frames - 800) % 240
    if k == 0 then set(b1, true) elseif k == 6 then set(b1, false) end
  end` : ''}
end)
`;
  }
  // (tracks recorded before the Midway / Konami sound-command fix were often silence: they're named apart, so they're made again)
  cacheFile(name, mode, secs) { return path.join(this.dir, 'audio', `${name}-${mode}-${secs}${/^t[0-9a-f]+$/.test(mode) ? '-3' : ''}.wav`); }

  // ROM sets made for another MAME version: a set dumped when MAME's "scud" was what it now calls "scudau" holds the other
  // revision's files under the parent's name. MAME is asked once (-verifyroms) whether the set is whole; if it isn't, each
  // other version of the game (the parent and its clones) is tried, and the first one the files make whole is run instead.
  async runAs(name, eng, rompath) {
    const j = this.load(), g = j.games[name]; if (!g) return name;
    if (typeof g.runAs === 'string') return g.runAs || name;          // '' = the set is whole as it is (null, from older copies: ask again); chosen by hand: as chosen
    // (repaired before, and nothing has changed since: the set's file, MAME)
    if (g.repair && g.repair.sig === this.setSig(g, eng) && g.repair.level !== 'gone' && (g.repair.made || []).every(f => fs.existsSync(path.join(this.dir, 'repaired', f)))) return name;
    // (asked about your own files only: counting the ones ROM repair made up, a repaired set looked whole the next time, and how
    // it has to be driven - its sound board alone, say - was forgotten)
    const own = rompath.split(';').filter(d => d !== path.join(this.dir, 'repaired')).join(';');
    const ok = sys => new Promise(res => execFile(eng.path, ['-verifyroms', sys, '-rompath', own], { windowsHide: true, env: this.env(eng.path), timeout: 60000, maxBuffer: 1 << 22 },
      (err, out) => res(/is (good|best available)/.test(String(out || '')))));
    let as = null, whole = true;
    if (!(await ok(name))) {
      whole = false;
      const db = this.db(), root = (db[name] && db[name][4]) || name;
      for (const c of [root, ...Object.keys(db).filter(k => db[k][4] === root)]) if (c !== name && await ok(c)) { as = c; break; }
      if (as) this.log('arcade:', name, 'set is laid out for another MAME version - running it as', as);
    }
    // remembered only once it's settled: a set that nothing makes whole yet is asked about again next time (a missing BIOS or
    // board file may have been added since)
    const j2 = this.load(); if (j2.games[name] && (whole || as)) { j2.games[name].runAs = as || ''; delete j2.games[name].repair; this.save(j2); }
    if (!whole && !as) await this.repairSet(name, eng);
    return as || name;
  }
  // (with the ROM folders' own dates: a BIOS or board file put in since changes them, and the repair is done again with it)
  setSig(g, eng) {
    try {
      const s = fs.statSync(g.path), at = [...new Set([path.dirname(g.path), ...(this.load().romDirs || [])])].map(d => { try { return Math.round(fs.statSync(d).mtimeMs); } catch { return 0; } });
      return `r2:${s.size}:${Math.round(s.mtimeMs)}:${eng.version}:${at.join()}`;      // (r2: repairs done before spare BIOS files were left out are done again)
    } catch { return ''; }
  }
  // everywhere MAME looks for a game's files (the last: what ROM repair made up for)
  romPath(g, j = this.load()) { return [...new Set([path.dirname(g.path), ...(j.romDirs || []), this.supportDir(), path.join(this.dir, 'repaired')])].join(';'); }
  // a set MAME won't start as it is: made up for (see romrepair.js), and what was done kept with the game. A set that can't be
  // repaired stops here, with why (and is looked at again next time: a full copy may have been put in since)
  async repairSet(name, eng) {
    const { RomRepair, explain } = require('./romrepair'), j = this.load(), g = j.games[name]; if (!g) return null;
    this.repairer = this.repairer || new RomRepair({ dir: this.dir, log: this.log });
    let r = null; try { r = await this.repairer.repair(name, eng.path, this.env(eng.path), [path.dirname(g.path), ...(j.romDirs || []), this.supportDir()]); } catch (e) { this.log('arcade repair:', name, e.message); return null; }
    const j2 = this.load(); if (j2.games[name]) { j2.games[name].repair = { sig: this.setSig(g, eng), level: r.level, borrowed: r.borrowed, older: r.older, blank: r.blank, lost: r.level === "gone" ? r.lost : undefined, made: r.made, thin: r.thin, have: r.have, want: r.want }; this.save(j2); }
    if (r.level === 'gone') { const e = new Error(explain(r, (this.info(name) || {}).title || name)); e.romGone = true; throw e; }
    return r;
  }

  // the versions of a game MAME knows (its parent set and every clone: regions, revisions, bootlegs), for "Run this ROM set as"
  versions(name) {
    const db = this.db(), j = this.load(), g = j.games[name]; if (!db[name]) return { list: [], runAs: null };
    const root = db[name][4] || name;
    const list = [root, ...Object.keys(db).filter(k => db[k][4] === root)].filter(k => db[k]).map(k => ({ name: k, title: db[k][0], year: db[k][1], onShelf: !!j.games[k] }));
    return { list, runAs: g ? (typeof g.runAs === 'string' ? g.runAs : null) : null, manual: !!(g && g.runAsManual) };
  }
  // run this set as another version (as: a set name; '' = as it is; null = automatic: MAME is asked which one the files make whole).
  // MAME checks the files first; the board's recordings so far are thrown away, since they were made with the other version
  async setRunAs(name, as) {
    const j = this.load(), g = j.games[name]; if (!g) throw new Error('Not in the arcade library');
    let ok = null;
    if (as) {
      const eng = await this.engine(); if (!eng) throw new Error('MAME was not found (Settings > Arcade)');
      const rompath = this.romPath(g, j);
      const out = await new Promise(res => execFile(eng.path, ['-verifyroms', as, '-rompath', rompath], { windowsHide: true, env: this.env(eng.path), timeout: 60000, maxBuffer: 1 << 22 }, (e, o) => res(String(o || ''))));
      ok = /is (good|best available)/.test(out);
    }
    const j2 = this.load(), g2 = j2.games[name];
    if (as === null) { delete g2.runAs; delete g2.runAsManual; } else { g2.runAs = as === name ? '' : as; g2.runAsManual = true; }
    this.save(j2);
    const d = path.join(this.dir, 'audio'); try { for (const f of fs.readdirSync(d)) if (f.startsWith(name + '-')) try { fs.unlinkSync(path.join(d, f)); } catch {} } catch {}
    return { ok };
  }

  // MAME with the options every run shares
  async mame(name, lua, seconds, wav, extra = []) {
    const j = this.load(), g = j.games[name]; if (!g) throw new Error('Not in the arcade library');
    const eng = await this.engine(); if (!eng) throw new Error('The arcade sound engine (MAME) was not found. It is bundled with release builds; for a development copy put it in vendor/mame, or choose mame in Settings > Arcade.');
    await this.support(name).catch(e => this.log('arcade: support', e.message));
    const rompath = this.romPath(g, j);
    const work = path.join(this.dir, 'work'); fs.mkdirSync(work, { recursive: true });
    const luaFile = path.join(work, `drive-${process.pid}-${this.nextId}-${this._lf = (this._lf || 0) + 1}.lua`); fs.writeFileSync(luaFile, lua);
    const sys = await this.runAs(name, eng, rompath);
    const args = [sys, '-rompath', rompath, '-video', 'none', '-sound', 'none', '-wavwrite', wav, '-seconds_to_run', String(seconds), '-nothrottle', '-skip_gameinfo',
      '-samplerate', String(RATE), '-noreadconfig', '-nvram_directory', path.join(work, 'nvram'), '-cfg_directory', path.join(work, 'cfg'), '-state_directory', path.join(work, 'sta'),
      '-snapshot_directory', path.join(work, 'snap'), '-diff_directory', path.join(work, 'diff'), '-homepath', work, '-autoboot_script', luaFile, ...extra];
    // MAME records to its own file; the deck's stereo copy (wav) is kept up to date from it (see wavFollower)
    const raw = wav + '.mame.wav', wi = args.indexOf('-wavwrite'); args[wi + 1] = raw;
    this.log('arcade: mame', eng.path, args.join(' '));
    const follow = wavFollower(raw, wav), tick = setInterval(follow.step, 100);
    const p = spawn(eng.path, args, { windowsHide: true, env: this.env(eng.path), cwd: work });
    // (registered before any caller's, so the stereo copy is complete when theirs run)
    p.on('close', () => { clearInterval(tick); follow.finish(); const f = follow.info(); if (f && f.ch !== 2) this.log('arcade: MAME wrote', f.ch, 'channel(s) - mixed to stereo'); });
    p.on('error', () => { clearInterval(tick); follow.finish(); });
    p.luaFile = luaFile; p.engine = eng;
    return p;
  }
  // Neo Geo sound drivers differ in what they want around a music code, and the game's own commands show it:
  //  - after its sound reset (03) many games send 07 before any music (Viewpoint, Art of Fighting, Alpha Mission II, King of the
  //    Monsters, Sengoku, NAM-1975...); those drivers stay silent without it, and newer ones (Metal Slug) go silent with it;
  //  - some (ADK's: Twinkle Star Sprites) take a lead-in byte (FC) just before each music code.
  // The game is watched once, in a quick silent run of its boot and attract mode, and what it does is kept with the game.
  async neoDrive(name) {
    const j = this.load(), g = j.games[name]; if (!g) return {};
    if (g.neoDrive4) return g.neoDrive4;
    const work = path.join(this.dir, 'work'); fs.mkdirSync(work, { recursive: true });
    const wav = path.join(work, `setup-${process.pid}-${Date.now()}.wav`);
    // (only bytes sent just before a code from the game's own music list count as a lead-in: sound effects have theirs too)
    const m1 = this.m1For(name) || {}, music = ((m1.tracks || []).filter(t => t[3] === 'music').map(t => t[0] & 0xff)).filter(c => c > 3);
    const lua = `local MUSIC, HAVE = {${music.map(c => `[${c}]=true`).join(',')}}, ${music.length > 0}
local m = manager.machine
local sp = m.devices[":maincpu"].spaces["program"]
local n, seen3, music, seven = 0, false, false, false
local lastc, lastn, lead = nil, -9, {}
local hist, pre = {}, nil       -- (Super Dodge Ball turns its music volume up, F8 70, before each piece)
-- when the game itself takes over the sound program: its first reset (03) after the BIOS's slot switch (02). Taking the
-- board over before then leaves the BIOS's own sound program running, which only knows the boot jingle.
local seen2, ready, last3 = false, 0, -99
local function out(s) print("DD:" .. s); io.stdout:flush() end
DD_TAP = sp:install_write_tap(0x320000, 0x320001, "ddsetup", function(off, data, mask)
  local c = ((mask & 0xff00) ~= 0) and ((data >> 8) & 0xff) or (data & 0xff)
  if c == 2 then seen2 = true end
  if c == 1 or c == 2 then return end                               -- the BIOS's slot-switch commands
  if c == 3 and seen2 and ready == 0 then ready = n end
  if c == 7 and n - last3 <= 40 then seven = true end                 -- a 07 straight after a reset: this driver wants it first
  if c == 3 then last3 = n end
  if c == 3 then seen3 = true
  elseif seen3 and not music and c == 7 then seven = true
  elseif seen3 and c >= 0x10 then music = true end
  if lastc and lastc >= 0xf0 and c < 0xf0 and c >= 0x04 and n - lastn <= 2 and (not HAVE or MUSIC[c]) then lead[lastc] = (lead[lastc] or 0) + 1 end
  if HAVE and MUSIC[c] and not pre then
    local i, at, l = #hist, n, {}
    while i > 0 and at - hist[i][2] <= 3 and hist[i][1] ~= 3 and not MUSIC[hist[i][1]] do table.insert(l, 1, hist[i][1]); at = hist[i][2]; i = i - 1 end
    if #l >= 2 and #l <= 6 and l[1] >= 0xf0 then pre = table.concat(l, '.') end
  end
  hist[#hist + 1] = { c, n }; if #hist > 12 then table.remove(hist, 1) end
  lastc, lastn = c, n
end)
DD_SUB = emu.add_machine_frame_notifier(function()
  n = n + 1
  if n == 3000 then
    local best, bn = 0, 0
    for k, v in pairs(lead) do if v > bn then best, bn = k, v end end
    out(string.format("drive %d %d %d %s", seven and 1 or 0, bn >= 1 and best or 0, ready, pre or '-')); m:exit()
  end
end)
`;
    let found = null;
    try {
      const p = await this.mame(name, lua, 60, wav);
      found = await new Promise(res => {
        let buf = '', t = setTimeout(() => { try { p.kill(); } catch {} res(null); }, 90000);
        p.stdout.on('data', d => { buf += d; const m = buf.match(/DD:drive (\d) (\d+) (\d+) ([\d.]+|-)/); if (m) { clearTimeout(t); res({ seven: m[1] === '1', lead: m[4] === '-' ? +m[2] || 0 : 0, pre: m[4] === '-' ? undefined : m[4].split('.').map(Number), boot: +m[3] ? +m[3] + 120 : 0 }); } });
        p.on('close', () => { clearTimeout(t); try { fs.unlinkSync(p.luaFile); } catch {} res(null); });
      });
    } catch (e) { this.log('arcade: neo drive', e.message); }
    try { fs.unlinkSync(wav); } catch {}
    // Data East's Neo Geo driver (Magical Drop II, Street Hoop) takes 16 just before a piece of music, 18 before a sound effect
    if (found && (m1.stop | 0) === 22) { found.lead = 22; found.seven = false; }
    if (found) { const j2 = this.load(); if (j2.games[name]) { j2.games[name].neoDrive4 = found; this.save(j2); } }
    // (a run of bytes before the first piece isn't always all lead-in: Over Top wants only the first, FC, and stays silent with
    // the sound effects after it. So it's tried, then its first byte alone, then none)
    if (found && found.pre && music.length) {
      const quiet = async () => { for (const c of music.slice(0, 2)) { const r = await this.listen(name, { track: c, seconds: 8 }); if (r.heard >= 1) return false; } return true; };
      const put = d => { const j3 = this.load(); if (j3.games[name]) { j3.games[name].neoDrive4 = d; this.save(j3); } };
      const ways = [found, { ...found, pre: undefined, lead: found.pre[0] }, { ...found, pre: undefined }]; let ok = null;
      for (const w of ways) { put(w); if (!(await quiet())) { ok = w; break; } }
      if (ok) found = ok; else put(found);
    }
    return found || {};
  }
  whyFailed(err, title) {
    const why = (err.match(/(\S+ NOT FOUND[^\n]*|Required files are missing[^\n]*|ERROR[^\n]*|Fatal error[^\n]*)/i) || [])[0];
    return why ? `MAME could not run ${title}: ${why}${/NOT FOUND|missing/i.test(why) ? ' (a file of the ROM set is missing - the set may be for another MAME version, or its BIOS/parent set is not in your ROM folders)' : ''}` : null;
  }

  // ---- reading the sound ROM: every sound code is tried and measured. Codes whose sound is still going 4-5.5 s later are
  // music (tracks); shorter ones that last a couple of seconds are jingles. Takes a minute or two, once per game.
  // the track list from M1's database: named pieces with their codes (and lengths where M1 knows them)
  m1Sound(name, sound) {
    const m = this.m1For(name); if (!m || !m.tracks.length) return sound || null;
    const sting = t => /\b(eye ?catch|logo|neo ?geo logo|sammy|snk logo|company)\b/i.test(t) && !/\b(theme|bgm|stage|area|title screen)\b/i.test(t);   // a maker's logo sting, not music
    const tracks = m.tracks.map(([code, title, secs, kind]) => ({ code, title, secs, kind: kind === 'music' && !sting(title) ? 'music' : 'jingle', what: kind }));
    return { method: 'm1', tracks, stop: m.stop, board: m.board, set: m.set };
  }
  // the sound-test route for a game: one the user taught, one sent in by users (bundled), or its board's
  stRoute(name) {
    const j = this.load(), g = j.games[name], inf = this.info(name); if (!inf) return null;
    if (g && g.route) return g.route;
    if (!this._stdb) { try { this._stdb = JSON.parse(fs.readFileSync(path.join(this.appRoot, 'assets', 'arcade', 'soundtests.json'), 'utf8')).games || {}; } catch { this._stdb = {}; } }
    const b = this._stdb[name] || (inf.parent && this._stdb[inf.parent]);
    if (b && b.route) return b.route;
    return ST.FAMILY[inf.family] || null;
  }
  // DSF sets (Atomiswave / NAOMI music rips): a zip or folder chosen for a game, or found by name in the DSF folder
  // (Settings > Arcade) - named for the MAME set ("dolphin.zip") or the game's title ("Dolphin Blue.zip")
  findDsfSet(name) {
    const dir = (this.getSettings() || {}).dsfDir; if (!dir || !fs.existsSync(dir)) return null;
    const inf = this.info(name); if (!inf) return null;
    // download sites add their own words ("Knights_of_Valour_-_The_Seven_Spirits_EMU.zophar.zip"): those are dropped
    const norm = x => String(x || '').toLowerCase().replace(/\.(zip|7z)$/i, '').replace(/\(.*?\)|\[.*?\]/g, '')
      .replace(/[._-]+(emu|zophar|dsf|rip|ost|vgm|music|soundtrack)\b/g, '').replace(/\b(the|emu|zophar|dsf)\b/g, '').replace(/[^a-z0-9]+/g, '');
    const want = new Set([name, inf.parent, inf.title, inf.title.split(/ [-:(]/)[0]].filter(Boolean).map(norm));
    const sets = fs.readdirSync(dir).filter(f => /\.(zip|7z)$/i.test(f) || fs.statSync(path.join(dir, f)).isDirectory());
    for (const f of sets) if (want.has(norm(f))) return path.join(dir, f);
    // (named the way the archives do: "Capcom vs. SNK [Millennium Fight 2000 Pro] (Naomi)(2000)(Capcom)[DC].7z")
    const root = inf.parent || name; for (const f of sets) { const a = /\(naomi|\(atomiswave/i.test(f) && this.aicaGame(f); if (a && a.set === root) return path.join(dir, f); }
    // otherwise by the game named in the files' own tags (read once per set and remembered)
    this._dsfIdx = this._dsfIdx || {};
    const PSF = require('./psf');
    for (const f of sets) {
      const p = path.join(dir, f), key = p + '|' + fs.statSync(p).mtimeMs;
      if (!(key in this._dsfIdx)) {
        this._dsfIdx[key] = '';
        try { const set = PSF.openSet(p); try { const first = set.names.find(n => /\.(mini)?dsf$/i.test(n)); if (first) this._dsfIdx[key] = PSF.parsePsf(set.read(first)).tags.game || ''; } finally { set.close(); } } catch {}
      }
      if (this._dsfIdx[key] && want.has(norm(this._dsfIdx[key]))) return p;
    }
    return null;
  }
  // the NAOMI or Atomiswave game a title stands for, however it's written: { set, atomiswave, naomi2 }, or null. "Crazy Taxi (Naomi)(1999)(Sega)[DC]",
  // "Virtua Fighter 4 (Naomi 2)", "Giant Gram - Zen Nihon Pro Wres 2 In Nihon Budoukan"; "Salary Man Kintarou" is MAME's "Net@Select:
  // Salaryman Kintaro". The numbers in the two have to agree: a sequel is another game
  aicaGame(title) {
    const norm = x => String(x || '').toLowerCase().replace(/\.(zip|7z)$/i, '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/\b(the|deluxe|featuring .*|ver)\b/g, ' ').replace(/[^a-z0-9]+/g, ''), num = s => s.replace(/\D/g, '');
    if (!this._aica) { this._aica = []; for (const [n, e] of Object.entries(this.db())) { const aw = e[3] === 'atomiswave'; if (!(aw || (e[5] || []).includes('Yamaha AICA'))) continue; const t = String(e[0]).replace(/\([^)]*\)/g, ' '); this._aica.push({ set: e[4] || n, clone: e[4] ? 0.99 : 1, atomiswave: aw, names: [...new Set([t, ...t.split(/\s+\/\s+/), t.split(/ [-(]|: /)[0], t.replace(/^.*?[:@]\s*/, '')].map(norm).filter(x => x.length > 2))] }); } }
    const raw = String(title || '').replace(/\.(zip|7z)$/i, ''), full = norm(raw), short = norm(raw.split(/ - |: | \[/)[0]), other = norm((/\[([^\]]{6,})\]/.exec(raw) || [])[1]), hits = this._aicaHit = this._aicaHit || new Map(), id = raw.toLowerCase(); if (hits.has(id)) return hits.get(id);
    const marked = /\((naomi|atomiswave)/i.test(raw);                    // (said to be one of theirs: then a looser likeness will do)
    const bigrams = x => { const m = new Map(); for (let i = 0; i < x.length - 1; i++) { const b = x.slice(i, i + 2); m.set(b, (m.get(b) || 0) + 1); } return m; };
    const dice = (a, b) => { const A = bigrams(a), B = bigrams(b); let both = 0, n = 0; for (const [k, v] of A) { both += Math.min(v, B.get(k) || 0); n += v; } for (const v of B.values()) n += v; return n ? 2 * both / n : 0; };
    let best = null, score = marked ? 0.7 : 0.8; const see = (g, s) => { if (s * g.clone > score) { score = s * g.clone; best = g; } };
    if (full.length > 2) for (const g of this._aica) g.names.forEach((n, i) => {
      const k = 1 - i / 100; if (n === other) see(g, 2.2 * k); if (n === full) see(g, 2 * k); else if (short.length > 3 && n === short && num(full).startsWith(num(n))) see(g, 1.5 * k);
      else if (num(n) === num(full)) see(g, Math.max(dice(n, full) * 0.999, marked && short.length > 5 && (n.endsWith(short) || n.startsWith(short)) ? 0.75 : 0));
    });
    const hit = best ? { set: best.set, atomiswave: best.atomiswave, naomi2: this.info(best.set).naomi2 } : null; hits.set(id, hit); return hit;
  }
  // which game a music set is: by the game named in its tags or its own file name, matched to a MAME title (exactly, or
  // closely among the Atomiswave and NAOMI games)
  musicSetGame(f) {
    const sn = require('./psf').sniffSet(f); if (!sn) return null;
    const norm = x => String(x || '').toLowerCase().replace(/\.(zip|7z)$/i, '').replace(/\(.*?\)|\[.*?\]/g, '')
      .replace(/[._-]+(emu|zophar|dsf|genh|rip|ost|vgm|music|soundtrack)\b/g, '').replace(/\b(the|emu|zophar|dsf)\b/g, '').replace(/[^a-z0-9]+/g, '');
    if (!this._titleIdx) {
      this._titleIdx = new Map();
      const aica = e => e[3] === 'atomiswave' || (e[5] || []).includes('Yamaha AICA');      // the boards DSF sets come from
      for (const [n, e] of Object.entries(this.db())) {
        const t = norm(e[0]), main = norm(String(e[0]).split(/ [-(]/)[0]);
        for (const k of [t, main]) { const was = this._titleIdx.get(k); if (k && (!was || (!e[4] && this.db()[was][4]) || (aica(e) && !aica(this.db()[was])))) this._titleIdx.set(k, n); }
      }
    }
    const keys = [sn.game, path.basename(f)].filter(Boolean).map(norm).filter(Boolean);
    for (const k of keys) { const hit = this._titleIdx.get(k); if (hit) return hit; }
    for (const k of [sn.game, path.basename(f)]) { const a = k && this.aicaGame(k); if (a) return a.set; } return null;
  }
  // a music set that has just been downloaded: onto the shelf, as the game it is (`name` when it was got for one in particular) - and that
  // game's other versions here use it too, unless they have music already
  addMusicSet(file, name) {
    const j = this.load(), key = n => { const i = this.info(n); return (i && i.parent) || n; }, set = name && this.info(name) ? name : this.musicSetGame(file); if (!set) throw new Error('That is not a set of DSF music for a NAOMI or Atomiswave game Digi-Deck knows');
    let tracks = []; tracks = require('./psf').listSet(file); if (!tracks.length) throw new Error('There is no DSF music in ' + path.basename(file));
    const sound = { method: 'dsf', src: file, tracks, note: `${tracks.length} pieces from the music set ${path.basename(file)}`, scanned: Date.now() }, mine = Object.keys(j.games).filter(n => key(n) === key(set)); let added = 0;
    if (!mine.length) { j.games[set] = { name: set, added: Date.now(), art: {}, ...this.recall(j, set), path: file, musicOnly: true, sound }; mine.push(set); added = 1; }
    else for (const n of mine) { const g = j.games[n], has = g.sound && (g.sound.tracks || []).length; if (n !== name && has && !g.musicOnly) continue; if (n !== name && g.musicOnly && has && fs.existsSync(g.path)) continue; g.sound = sound; if (g.musicOnly) g.path = file; }
    this.save(j); return { set: mine.includes(set) ? set : mine[0], added, tracks: tracks.length };
  }
  useDsf(name, src) {
    const tracks = require('./psf').listSet(src);
    if (!tracks.length) throw new Error('There are no .dsf files in ' + path.basename(src));
    return this.saveTracks(name, { method: 'dsf', src, tracks, note: `${tracks.length} pieces from the DSF set ${path.basename(src)}` });
  }
  // a track list sent in by users (bundled), so nobody has to build it again
  stBundled(name) {
    this.stRoute(name); const inf = this.info(name), b = this._stdb && (this._stdb[name] || (inf && inf.parent && this._stdb[inf.parent]));
    return b && b.tracks && b.tracks.length ? { method: 'soundtest', route: b.route, tracks: b.tracks, bundled: true } : null;
  }
  // a teaching session: MAME opens in a window, the user walks to the sound test and presses "next" then "play"; the
  // presses are kept as the game's route
  async teach(name) {
    const eng = await this.engine(); if (!eng) throw new Error('MAME was not found');
    const j = this.load(), g = j.games[name]; if (!g) throw new Error('Not in the arcade library');
    await this.support(name).catch(() => {});
    const work = path.join(this.dir, 'work'); fs.mkdirSync(work, { recursive: true });
    const luaFile = path.join(work, `teach-${name}.lua`); fs.writeFileSync(luaFile, ST.luaTeach());
    const rompath = this.romPath(g, j);
    const p = spawn(eng.path, [name, '-rompath', rompath, '-window', '-skip_gameinfo', '-noreadconfig', '-nvram_directory', path.join(work, 'nvram'), '-cfg_directory', path.join(work, 'cfg-teach'),
      '-homepath', work, '-autoboot_script', luaFile], { env: this.env(eng.path), cwd: work });
    const log = []; let buf = '';
    p.stdout.on('data', d => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); const m = line.match(/^DD:key (\S+) (\d+)/); if (m) log.push({ k: m[1], f: +m[2] }); } });
    await new Promise(res => p.on('close', res)); try { fs.unlinkSync(luaFile); } catch {}
    const route = ST.routeFromTeach(log);
    const j2 = this.load(); if (j2.games[name]) { j2.games[name].route = route; delete j2.games[name].sound; this.save(j2); }
    return route;
  }
  // make the track lists of every game on the shelves that can be walked through its sound test and hasn't been yet
  async buildAll({ onProgress = () => {}, isCancelled = () => false } = {}) {
    const j = this.load(), todo = Object.values(j.games).filter(g => { const inf = this.info(g.name); return inf && !this.m1For(g.name) && !(g.sound && g.sound.tracks && g.sound.tracks.length) && (g.route || ST.FAMILY[inf.family] || this.stBundled(g.name)); }).map(g => g.name);
    const res = { done: 0, total: todo.length, made: [], failed: [] };
    for (let i = 0; i < todo.length; i++) {
      if (isCancelled()) { res.cancelled = true; break; }
      const name = todo[i];
      try { const snd = await this.readSoundRom(name, { onProgress: p => onProgress({ game: name, title: this.info(name).title, i, n: todo.length, ...p }) }); if (snd && snd.tracks && snd.tracks.length) res.made.push(name); else res.failed.push(name); }
      catch (e) { res.failed.push(`${name}: ${e.message}`); this.log('arcade: build', name, e.message); }
      res.done = i + 1;
    }
    return res;
  }
  // every track list built from a sound test, to send in (so they can be bundled with the app)
  exportSoundTests() {
    const j = this.load(), games = {};
    // every game's track list, however it was got (a learned sound test, the M1 lists, a DSF set, a PGM scan, ...)
    for (const g of Object.values(j.games)) {
      let snd = g.sound; try { snd = this.m1Sound(g.name, g.sound) || g.sound; } catch {}
      if (!snd || !snd.tracks || !snd.tracks.length) continue;
      const { src, ...keep } = snd;
      games[g.name] = { title: g.title || (this.info(g.name) || {}).title, method: snd.method, ...(snd.route ? { route: snd.route } : {}), ...keep, tracks: snd.tracks };
    }
    return { format: 'digi-deck sound tests', version: 1, mame: this._engine && this._engine.version, made: new Date().toISOString(), games };
  }
  // pass 1 / pass 2 results -> tracks (music) and jingles
  classify(jingles0, p2) {
    const similar = (a, b) => {
      if (!a || !b || a.length !== b.length || !a.length) return false;
      const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length; let num = 0, da = 0, db = 0;
      for (let i = 0; i < a.length; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
      return Math.abs(ma - mb) / Math.max(ma, mb, 1) < 0.08 && num / Math.sqrt(da * db || 1) > 0.97;
    };
    // strict: still playing 9-11 s in, loud enough and tonal. Some boards are quiet or cut pieces short in MAME (Ketsui's
    // music stops after about 9 s there); when nothing passes, the board is judged on what was playing 4-5 s in instead
    const strict = r => r.late2 > 150 && r.mean > 700 && !(r.notes < 6 || (r.flat > 0.4 && r.notes < 10));
    const relaxed = r => r.late > 150 && r.mean > 200 && r.notes >= 10 && r.flat < 0.7;
    const ok = p2.results.some(strict) ? strict : relaxed;
    const jingles = jingles0.slice(), tracks = [], seen = [];
    for (const r of p2.results) {
      if (!ok(r)) { jingles.push(r.code); continue; }
      const dup = seen.find(s2 => similar(s2.env, r.env)); if (dup) continue;
      seen.push(r); tracks.push({ code: r.code, kind: 'music' });
    }
    jingles.sort((x, y) => x - y);
    return [...tracks, ...jingles.map(code => ({ code, kind: 'jingle' }))];
  }
  // build the track list from the game's own sound test (the board's menu is driven; nothing is recorded)
  async readSoundTest(name, base, { onProgress = () => {} } = {}) {
    const routes = base.paths ? base.paths.map(pt => ({ ...base, paths: undefined, path: pt })) : [base];
    for (const route of routes) {
      const all = []; for (let c = route.first | 0; c <= (route.last ?? 0xff); c++) all.push(c);
      const p1 = await this.scanPass(name, all, 330, (d) => onProgress({ phase: 1, done: d, total: all.length }), 5.5, route);
      const cand = [], jingles = [];
      for (const r of p1.results) { if (pgm2) { if (r.early > 150) cand.push(r.code); continue; } if (r.active >= 5 && r.late > 150) cand.push(r.code); else if (r.active >= 2) jingles.push(r.code); }
      if (!cand.length && !jingles.length) continue;                 // no sound: this wasn't the sound test - try the next route
      const p2 = cand.length ? await this.scanPass(name, cand, 720, (d) => onProgress({ phase: 2, done: d, total: cand.length }), 12, route) : { results: [] };
      return this.saveTracks(name, { tracks: this.classify(jingles, p2), method: 'soundtest', route });
    }
    return this.saveTracks(name, { tracks: [], method: 'none', note: base.taught ? 'Nothing played from the sound test that was taught - try teaching it again.' : 'Digi-Deck couldn\'t find this game\'s sound test. Use "Teach the sound test" to show it the way.' });
  }
  async readSoundRom(name, { onProgress = () => {} } = {}) {
    { const m = this.m1Sound(name, null); if (m) return this.saveTracks(name, m); }
    // IGS PGM: Digi-Deck's own sound core, from a capture of what the game sends for each code of its sound test
    if (this.info(name).family === 'igs') {
      const r = this.stRoute(name);
      if (r) { try { const got = await this.readPgm(name, r, { onProgress }); if (got) return got; } catch (e) { this.log('arcade: pgm core', name, e.message); if (/cancel/i.test(e.message)) throw e; } }
    }
    { const b = this.stBundled(name); if (b) return this.saveTracks(name, b); }
    { const d = this.findDsfSet(name); if (d) return this.useDsf(name, d); }
    { const r = this.stRoute(name); if (r) { await this.install(name, { onProgress }); return this.readSoundTest(name, r, { onProgress }); } }
    // Atomiswave: the sound program runs on the AICA's own ARM and takes no simple commands; its music comes from a DSF set
    if (this.info(name).family === 'naomi') return { tracks: [], method: 'none', note: 'NAOMI music plays from a DSF set (the music ripped from the game - NAOMI, NAOMI 2 and Dreamcast rips all play here): find it online or open one below, or put it in the DSF sets folder (Settings > Arcade). If the game has its own sound test, you can also teach it the way. Until then it plays in Game or Attract mode.' };
    if (this.info(name).family === 'atomiswave') return { tracks: [], method: 'none', note: 'Atomiswave music plays from a DSF set (the music ripped from the game): find it online or open one below, or put it in the DSF sets folder (Settings > Arcade). If the game has its own sound test, you can also teach it the way. Until then it plays in Game or Attract mode.' };
    await this.install(name, { onProgress });
    const similar = (a, b) => {
      if (!a || !b || a.length !== b.length || !a.length) return false;
      const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length; let num = 0, da = 0, db = 0;
      for (let i = 0; i < a.length; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
      return Math.abs(ma - mb) / Math.max(ma, mb, 1) < 0.08 && num / Math.sqrt(da * db || 1) > 0.97;
    };
    const inf = this.info(name); if (!inf) throw new Error('Unknown game: ' + name);
    // IGS PGM2: the YMZ774's sequences are numbered 0-7FF (most are effects and voices, the music sits in a block of them),
    // so pass 1 tries each for 2.5 s and keeps what's still sounding at 2 s
    const pgm2 = inf.family === 'pgm2';
    const all = []; if (pgm2) for (let c = 0; c <= 0x7ff; c++) all.push(c); else for (let c = 1; c <= 0xfe; c++) all.push(c);
    // pass 1: every code for 5.5 s - anything still sounding after 4 s is a candidate, 2 s or more a jingle
    const p1 = await this.scanPass(name, all, pgm2 ? 150 : 330, (d) => onProgress({ phase: 1, done: d, total: all.length }));
    if (p1.nolatch) return this.saveTracks(name, { tracks: [], method: 'none', note: 'This board has no sound-command register Digi-Deck can drive, so it plays in Game or Attract mode.' });
    const cand = [], jingles = [];
    for (const r of p1.results) { if (pgm2) { if (r.early > 150) cand.push(r.code); continue; } if (r.active >= 5 && r.late > 150) cand.push(r.code); else if (r.active >= 2) jingles.push(r.code); }
    // when nearly every code 'plays', the commands aren't reaching the sound hardware (the board keeps playing what it was
    // playing) - this board can't be driven this way
    if (cand.length > p1.results.length * 0.6) return this.saveTracks(name, { tracks: [], method: 'none', note: 'This board doesn\'t take sound commands the way Digi-Deck sends them, so it plays in Game or Attract mode.' });
    // pass 2: the candidates for 12 s - music is still going at 9-11.5 s and isn't a quiet loop; repeats of the same tune dropped
    const p2 = cand.length ? await this.scanPass(name, cand, 720, (d) => onProgress({ phase: 2, done: d, total: cand.length }), 12) : { results: [] };
    const tracks = [], seen = [];
    for (const r of p2.results) {
      if (!(r.late2 > 150 && r.mean > 700)) { jingles.push(r.code); continue; }
      if (r.notes < 6 || (r.flat > 0.4 && r.notes < 10)) { jingles.push(r.code); continue; }   // noise, a drone or a looping effect
      // the same tune under another number (sound drivers often answer several codes with one piece): its loudness over
      // 11 s follows the other's almost exactly
      const dup = seen.find(s2 => similar(s2.env, r.env)); if (dup) continue;
      seen.push(r); tracks.push({ code: r.code, kind: 'music' });
    }
    jingles.sort((x, y) => x - y);
    if (!tracks.length && !jingles.length) return this.saveTracks(name, { tracks: [], method: 'none', note: 'No music answered the sound commands on this board, so it plays in Game or Attract mode.' });
    return this.saveTracks(name, { tracks: [...tracks, ...jingles.map(code => ({ code, kind: 'jingle' }))], method: 'latch' });
  }
  // one MAME run trying the given codes, each for per/60 s; returns what was measured after each
  async scanPass(name, codes, per, progress, span = 5.5, route = null) {
    const inf = this.info(name), secs = route ? ST.scanSeconds(route, codes, per) : Math.ceil((600 + 60 + (codes.length + 1) * per) / 60) + 4;
    const tmp = path.join(this.dir, 'work', `scan-${name}.wav`); try { fs.unlinkSync(tmp); } catch {}
    const p = route ? await this.mame(name, ST.luaSoundTest('scan', route, { per, codes }), secs, tmp)
      : await this.mame(name, this.luaScript('scan', { per, codes }), secs, tmp, ['-debug', '-debugger', 'none']);
    const sent = []; let err = '', nolatch = false, buf = '';
    this.scanProc = p;
    p.stdout.on('data', d => {
      buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
        const m = line.match(/^DD:code (\d+) ([\d.]+)/); if (m) { sent.push({ code: +m[1], t: +m[2] }); progress(sent.length); }
        if (line === 'DD:nolatch') { nolatch = true; try { p.kill(); } catch {} }
        if (/^DD:scandone/.test(line)) { try { p.kill(); } catch {} }
      }
      err += d; if (err.length > 8000) err = err.slice(-8000);
    });
    p.stderr.on('data', d => { err += d; if (err.length > 8000) err = err.slice(-8000); });
    await new Promise(res => p.on('close', res)); this.scanProc = null;
    try { fs.unlinkSync(p.luaFile); } catch {}
    if (nolatch) { try { fs.unlinkSync(tmp); } catch {} return { nolatch: true, results: [] }; }
    if (!sent.length) { try { fs.unlinkSync(tmp); } catch {} throw new Error(this.whyFailed(err, inf.title) || 'MAME stopped before the sound ROM could be read'); }
    const wav = fs.readFileSync(tmp); try { fs.unlinkSync(tmp); } catch {}
    const dataAt = wav.indexOf('data') + 8, pcm = new Int16Array(wav.buffer.slice(wav.byteOffset + dataAt, wav.byteOffset + wav.length - ((wav.length - dataAt) % 2)));
    const rms = (t0, t1) => { const a = Math.max(0, Math.floor(t0 * RATE) * 2), b = Math.min(pcm.length, Math.floor(t1 * RATE) * 2); if (b <= a) return 0; let s2 = 0; for (let i = a; i < b; i += 2) { const v = (pcm[i] + pcm[i + 1]) / 2; s2 += v * v; } return Math.sqrt(s2 / ((b - a) / 2)); };
    return { results: sent.map(({ code, t }) => {
      let active = 0; for (let k = 0; k < 11; k++) if (rms(t + k * 0.5, t + k * 0.5 + 0.5) > 120) active += 0.5;
      const env = []; if (span > 10) for (let k = 0; k < 44; k++) env.push(rms(t + 0.5 + k * 0.25, t + 0.75 + k * 0.25));
      // how tonal it is: spectral flatness (noise is flat) and how many different strongest notes there are (a tune moves)
      let flat = 0, notes = 0;
      if (span > 10) {
        const N = 4096, win = new Float64Array(N), peaks = new Set(); let nf = 0;
        for (let k = 0; k < 40; k++) {
          const a0 = Math.floor((t + 1 + k * 0.25) * RATE) * 2; if (a0 + N * 2 > pcm.length) break;
          for (let i = 0; i < N; i++) win[i] = ((pcm[a0 + i * 2] + pcm[a0 + i * 2 + 1]) / 2) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)));
          const mag = fftMag(win); let lg = 0, ar = 0, best = 0, bi = 0;
          for (let i = 1; i < mag.length; i++) { const v = mag[i] + 1e-9; lg += Math.log(v); ar += v; if (i >= 20 && i < 1000 && v > best) { best = v; bi = i; } }
          flat += Math.exp(lg / (mag.length - 1)) / (ar / (mag.length - 1)); nf++; peaks.add(bi);
        }
        flat = nf ? flat / nf : 1; notes = peaks.size;
      }
      return { code, active, early: rms(t + 1.6, t + 2.3), late: rms(t + 4, t + 5.4), late2: span > 10 ? rms(t + 9, t + 11.5) : 0, mean: span > 10 ? rms(t + 1, t + 11.5) : 0, env, flat, notes };
    }) };
  }
  saveTracks(name, data) {
    const j = this.load(); if (!j.games[name]) return data;
    j.games[name].sound = { ...data, scanned: Date.now(), engine: this._engine && this._engine.version };
    this.save(j); return j.games[name].sound;
  }
  cancelScan() { if (this.scanProc) { this._cancelled = true; try { this.scanProc.kill(); } catch {} } }

  // ---- playing: MAME writes the board's sound to a WAV; the samples are streamed to the player as they are written.
  // opts.track = a sound code: that piece alone (the boot is cut off; it ends when the music stops or loops for 'seconds').
  async play(name, { mode = 'game', seconds = 240, track = null, sender } = {}) {
    const inf = this.info(name); if (!inf) throw new Error('Unknown game: ' + name);
    const isTrack = track !== null && track !== undefined;
    const tag = isTrack ? `t${Number(track).toString(16).padStart(2, '0')}` : mode;
    const id = this.nextId++, out = this.cacheFile(name, tag, seconds), done = out + '.done';
    const sess = { id, name, sender, pos: WAV_HEAD, closed: false, proc: null, timer: null, finished: false, skip: isTrack ? null : 0 };
    this.sessions.set(id, sess);
    const emit = (m) => { if (!sess.closed && sender && !sender.isDestroyed()) sender.send('arcade:audio', { id, ...m }); };
    if (fs.existsSync(done) && fs.existsSync(out)) { setImmediate(() => this.pump(sess, out, emit, true)); return { id, cached: true, rate: RATE, seconds }; }
    { const g0 = this.load().games[name] || {}, snd0 = g0.sound; if (isTrack && snd0 && snd0.method === 'dsf') return this.playDsf(sess, emit, snd0, track, seconds, out + '.part');
      if (isTrack && snd0 && snd0.method === 'pgmcore') return this.playPgm(sess, emit, name, snd0, track, seconds, out + '.part');
      if (g0.musicOnly) { this.sessions.delete(id); throw new Error('Only the music set of this game is on the shelf, so it plays in Tracks mode. Add its ROM set for Game and Attract mode.'); } }
    await this.install(name);
    // (an incomplete set is repaired first, since what's left of it decides how it's driven; one that can't be says so here)
    { const g0 = this.load().games[name], eng = g0 && await this.engine(); if (eng) try { await this.support(name).catch(() => {}); await this.runAs(name, eng, this.romPath(g0)); } catch (e) { this.sessions.delete(id); throw e; } }
    const tmp = out + '.part'; try { fs.unlinkSync(tmp); } catch {}
    const snd = (this.load().games[name] || {}).sound, route = isTrack && snd && snd.method === 'soundtest' ? snd.route : null;
    const boot = route ? ST.scanSeconds(route, [track], 0) : isTrack ? 30 : 0;      // seconds of boot (and menu) before the track starts (room for the slow ones, like System 18 at ~27 s; MAME is stopped when the piece is done anyway)
    let neo = null;
    const p = route ? await this.mame(name, ST.luaSoundTest('track', route, { code: track }), seconds + boot, tmp)
      : await this.mame(name, this.luaScript(isTrack ? 'track' : mode, { code: track, solo: ((this.load().games[name] || {}).repair || {}).level === 'sound', stop: ((this.m1For(name) || {}).stop) | 0, drive: isTrack && inf.family === 'neogeo' ? (neo = await this.neoDrive(name)) : null, boot: neo && neo.boot > 600 ? neo.boot : 0 }), seconds + boot, tmp, isTrack ? ['-debug', '-debugger', 'none'] : []);
    sess.proc = p;
    let err = '', buf = '';
    p.stdout.on('data', d => {
      buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
        const m = line.match(/^DD:start ([\d.]+)/); if (m) sess.skip = WAV_HEAD + Math.floor(+m[1] * RATE) * 4;
        if (line === 'DD:nolatch') { sess.nolatch = true; try { p.kill(); } catch {} }
        const lm = line.match(/^DD:latch (.*)/); if (lm) sess.latch = lm[1];
      }
      err += d; if (err.length > 8000) err = err.slice(-8000);
    });
    p.stderr.on('data', d => { err += d; if (err.length > 8000) err = err.slice(-8000); });
    p.on('error', e => { emit({ error: 'Could not start MAME: ' + e.message }); });
    p.on('close', code => {
      sess.proc = null; try { fs.unlinkSync(p.luaFile); } catch {}
      if (sess.closed) { try { fs.unlinkSync(tmp); } catch {} return; }
      if (sess.nolatch) { emit({ error: 'This board has no sound-command register Digi-Deck can drive - play it in Game or Attract mode.' }); try { fs.unlinkSync(tmp); } catch {} sess.finished = true; return; }
      if ((code === 0 || sess.ended) && fs.existsSync(tmp)) sess.keepAfter = true;        // kept (or thrown away) once it has all been sent
      else {
        this.log('arcade: mame exited', code, err.slice(-1200));
        emit({ error: this.whyFailed(err, inf.title) || `MAME stopped (code ${code})` });
      }
      sess.finished = true;
    });
    // tail the file as it grows (a track: from its start; it ends after 4 s of silence once it has played 8 s)
    sess.pos = null; sess.quiet = 0; sess.heard = 0;
    const tick = () => {
      if (sess.closed) return;
      if (sess.pos === null && sess.skip !== null) sess.pos = sess.skip;
      if (sess.pos !== null && !sess.ended) {
        const before = sess.pos; this.pump(sess, tmp, emit, false, isTrack ? (b) => this.watchEnd(sess, b, p) : null);
        void before;
      }
      if (sess.finished && sess.pos !== null && (sess.ended || sess.pos >= this.size(tmp))) { emit({ end: true }); this.settle(sess, tmp, out, done); return; }
      if (sess.finished && sess.pos === null) { emit({ end: true }); this.settle(sess, tmp, out, done); return; }
      sess.timer = setTimeout(tick, 120);
    };
    sess.timer = setTimeout(tick, 300);
    return { id, cached: false, rate: RATE, seconds, engine: p.engine.version };
  }
  // after a piece has been played: kept in the sound cache (Settings > Arcade "Keep what is played"), or thrown away so the
  // music never takes up disk space - it is made again by the emulator the next time
  settle(sess, tmp, out, done) {
    if (sess.keepAfter && (this.getSettings() || {}).arcadeKeepCache === true) { try { this.finish(tmp, out, sess); fs.writeFileSync(done, ''); } catch (e) { this.log('arcade: cache', e.message); } }
    else try { fs.unlinkSync(tmp); } catch {}
  }
  // a piece from a DSF set (Atomiswave / NAOMI music rips), made by the Dreamcast sound core
  // ---- IGS PGM through Digi-Deck's own sound core (pgm.js, pgm-core.mjs, pgm-worker.mjs)
  pgmFile(name) { return path.join(this.dir, 'pgm', name + '.json.gz'); }
  // the zips the sample ROMs can be in: the game's, its parent's and the PGM BIOS, from the game's folder and the ROM folders
  pgmZips(name) {
    const j = this.load(), g = j.games[name] || {}, inf = this.info(name) || {}, out = [];
    const dirs = [...new Set([g.path && path.dirname(g.path), ...(j.romDirs || []), this.supportDir()].filter(Boolean))];
    if (g.path) out.push(g.path);
    for (const n of [name, inf.parent, 'pgm'].filter(Boolean)) for (const d of dirs) for (const x of ['.zip', '.7z']) { const f = path.join(d, n + x); if (fs.existsSync(f) && !out.includes(f)) out.push(f); }
    return out;
  }
  pgmWorker(data, onMsg = () => {}) {
    const { Worker } = require('worker_threads');
    const file = path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), 'pgm-worker.mjs');
    const w = new Worker(file, { workerData: data });
    const done = new Promise((res, rej) => {
      w.on('message', m => { if (m.error) rej(new Error(m.error)); else if (m.done) res(m); else onMsg(m); });
      w.on('error', rej); w.on('exit', c => rej(new Error('The PGM sound core stopped (' + c + ')')));
    });
    return { worker: w, done };
  }
  // once per game: MAME walks the sound test silently while what the 68000 sends the sound board is written down
  async pgmCapture(name, route, { onProgress = () => {} } = {}) {
    const eng = await this.engine(); if (!eng) throw new Error('MAME was not found');
    const layout = PGM.icsLayout(eng.path, name, this.env(eng.path));
    const codes = []; for (let c = route.first | 0; c <= (route.last ?? 0xff); c++) codes.push(c);
    const work = path.join(this.dir, 'work'), files = { log: path.join(work, `pgm-${name}.log`), ram: path.join(work, `pgm-${name}.ram`) };
    for (const f of Object.values(files)) try { fs.unlinkSync(f); } catch {}
    const wav = path.join(work, `pgm-${name}.wav`);
    const p = await this.mame(name, PGM.captureLua(route, codes, files), PGM.captureSeconds(route, codes), wav);
    this.scanProc = p;
    const marks = []; let buf = '', T0 = 0, err = '';
    p.stdout.on('data', d => {
      buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) {
        const l = buf.slice(0, k).trim(); buf = buf.slice(k + 1); let m;
        if ((m = l.match(/^DD:t0 ([\d.]+)/))) T0 = +m[1];
        else if ((m = l.match(/^DD:code (\d+) ([\d.]+)/))) { marks.push({ code: +m[1], t: +m[2] - T0 }); onProgress({ phase: 'capture', done: marks.filter(x => x.code !== undefined).length, total: codes.length }); }
        else if ((m = l.match(/^DD:stop ([\d.]+)/))) marks.push({ t: +m[1] - T0 });
        else if (/^DD:scandone/.test(l)) { try { p.kill(); } catch {} }
      }
    });
    p.stderr.on('data', d => { err += d; if (err.length > 6000) err = err.slice(-6000); });
    const code = await new Promise(res => p.on('close', res)); this.scanProc = null;
    try { fs.unlinkSync(p.luaFile); } catch {} try { fs.unlinkSync(wav); } catch {}
    if (this._cancelled) { this._cancelled = false; throw new Error('Cancelled'); }
    if (!fs.existsSync(files.ram) || !fs.existsSync(files.log)) throw new Error(this.whyFailed(err, (this.info(name) || {}).title) || 'MAME stopped before the sound board started (' + code + ')');
    const sp = PGM.splitByCode(PGM.parseLog(fs.readFileSync(files.log, 'utf8')), marks);
    const cap = { v: 1, name, layout, route, made: Date.now(), ram: fs.readFileSync(files.ram).toString('base64'), preamble: sp.preamble, tracks: sp.tracks };
    for (const f of Object.values(files)) try { fs.unlinkSync(f); } catch {}
    if (!cap.tracks.length) return null;
    PGM.saveCapture(this.pgmFile(name), cap);
    return cap;
  }
  // IGS's earlier driver: boot the game normally once, then read its music banks from the program ROM (pgm.js)
  async pgmBankCapture(name, { onProgress = () => {}, watch = false } = {}) {
    const eng = await this.engine(); if (!eng) throw new Error('MAME was not found');
    const layout = PGM.icsLayout(eng.path, name, this.env(eng.path));
    const work = path.join(this.dir, 'work'), files = { log: path.join(work, `pgm-${name}.log`), ram: path.join(work, `pgm-${name}.ram`), rom: path.join(work, `pgm-${name}.rom`) };
    for (const f of Object.values(files)) try { fs.unlinkSync(f); } catch {}
    if (watch) files.watch = true;
    const wav = path.join(work, `pgm-${name}.wav`), secs = watch ? 180 : 30;
    const p = await this.mame(name, PGM.bankLua(files, secs, watch), secs + 30, wav);
    this.scanProc = p; let err = '', buf = '';
    onProgress({ phase: watch ? 'watch' : 'banks', done: 0, total: secs });
    const tick = setInterval(() => onProgress({ phase: watch ? 'watch' : 'banks' }), 1000);
    p.stdout.on('data', d => { buf += d; if (/DD:scandone/.test(buf)) { try { p.kill(); } catch {} } if (buf.length > 4000) buf = buf.slice(-200); });
    p.stderr.on('data', d => { err += d; if (err.length > 6000) err = err.slice(-6000); });
    const code = await new Promise(res => p.on('close', res)); clearInterval(tick); this.scanProc = null;
    try { fs.unlinkSync(p.luaFile); } catch {} try { fs.unlinkSync(wav); } catch {}
    if (this._cancelled) { this._cancelled = false; throw new Error('Cancelled'); }
    if (![files.log, files.ram, files.rom].every(f => fs.existsSync(f))) throw new Error(this.whyFailed(err, (this.info(name) || {}).title) || 'MAME stopped before the game had started (' + code + ')');
    let cap; try { cap = PGM.bankCapture(name, layout, files); } finally { for (const f of Object.values(files)) try { fs.unlinkSync(f); } catch {} }
    if (!cap.tracks.length) return null;
    PGM.saveCapture(this.pgmFile(name), cap);
    return cap;
  }
  async pgmClassify(name, cap, { onProgress = () => {} } = {}) {
    const { worker, done } = this.pgmWorker({ mode: 'scan', capture: this.pgmFile(name), zips: this.pgmZips(name), secs: 12 },
      m => m.progress && onProgress({ phase: 2, done: m.progress, total: m.total }));
    this.scanProc = { kill: () => worker.terminate() };
    const res = (await done).results; this.scanProc = null;
    const tracks = [];
    for (const r of res) {
      if (r.sounding < 0.5) continue;
      const music = r.last >= 8 && r.keyons >= 8, tr = cap.tracks.find(t => t.code === r.code) || {};
      tracks.push({ code: r.code, kind: music ? 'music' : 'jingle', secs: music ? 0 : Math.round(r.last * 10) / 10, gain: Math.round(Math.min(6, 0.6 / Math.max(r.peak, 0.02)) * 100) / 100,
        ...(tr.bank !== undefined ? { label: `Bank ${tr.bank + 1} · ${tr.slot + 1}` } : tr.set !== undefined ? { label: `Set ${tr.set + 1} · ${tr.slot + 1}` } : cap.kind === 'watch' ? { label: `Load ${(tr.code >> 4) + 1} · ${(tr.code & 15) + 1}` } : {}) });
    }
    tracks.sort((a, b) => (a.kind === 'music' ? 0 : 1) - (b.kind === 'music' ? 0 : 1) || a.code - b.code);
    return tracks;
  }
  async readPgm(name, base, { onProgress = () => {} } = {}) {
    // the music banks in the program ROM first (IGS's own games); then the sound test (Cave's games upload on request)
    for (const watch of [false, true]) {
      // (a second, longer run that plays the game - only when its ROM held no music in a form we know)
      if (watch && base !== ST.FAMILY.igs && !base.paths) break;           // a game with its own sound test route uses that instead
      try {
        const cap = await this.pgmBankCapture(name, { onProgress, watch });
        if (cap) {
          const tracks = await this.pgmClassify(name, cap, { onProgress }), n = tracks.filter(t => t.kind === 'music').length;
          if (n) return this.saveTracks(name, { method: 'pgmcore', source: cap.kind, tracks, note: cap.kind === 'watch'
            ? `${n} pieces of music the game loaded while it played (its music tables are hidden, so this may not be all of it), played by Digi-Deck's own PGM sound core`
            : `${n} pieces of music from ${(cap.sets || cap.banks).length} ${cap.sets ? 'song sets' : 'banks'} in the game's program ROM, played by Digi-Deck's own PGM sound core` });
        }
      } catch (e) { if (/cancel/i.test(e.message)) throw e; this.log('arcade: pgm', watch ? 'watch' : 'banks', name, e.message); }
    }
    // the generic PGM route only reaches the BIOS's test (its own few tunes), so only a game's own known route is used here
    if (base === ST.FAMILY.igs || base.paths) return null;
    const routes = [base];
    for (const route of routes) {
      const cap = await this.pgmCapture(name, route, { onProgress }); if (!cap) continue;
      const tracks = await this.pgmClassify(name, cap, { onProgress });
      if (!tracks.length) continue;
      return this.saveTracks(name, { method: 'pgmcore', source: 'soundtest', route, tracks, note: `${tracks.filter(t => t.kind === 'music').length} pieces of music, played by Digi-Deck's own PGM sound core` });
    }
    return null;
  }
  playPgm(sess, emit, name, snd, track, seconds, tmp) {
    const t = snd.tracks.find(x => x.code === track); if (!t) throw new Error('That track is not in the list');
    if (!fs.existsSync(this.pgmFile(name))) throw new Error('This game\'s sound capture is missing - make the track list again');
    const len = t.kind === 'music' ? seconds : Math.min(seconds, (t.secs || 10) + 1);
    const { worker, done } = this.pgmWorker({ mode: 'play', capture: this.pgmFile(name), zips: this.pgmZips(name), code: track, seconds: len, out: tmp, gain: t.gain || 1 });
    sess.proc = { kill: () => worker.terminate() }; sess.skip = WAV_HEAD; sess.pos = WAV_HEAD;
    done.then(() => { sess.finished = true; }, e => { if (!sess.closed) emit({ error: 'PGM: ' + e.message }); sess.finished = true; });
    const tick = () => {
      if (sess.closed) { try { worker.terminate(); } catch {} try { fs.unlinkSync(tmp); } catch {} return; }
      this.pump(sess, tmp, emit, false);
      if (sess.finished && sess.pos >= this.size(tmp)) { emit({ end: true }); try { fs.unlinkSync(tmp); } catch {} return; }
      sess.timer = setTimeout(tick, 100);
    };
    sess.timer = setTimeout(tick, 150);
    return { id: sess.id, cached: false, rate: RATE, seconds: len, engine: 'Digi-Deck PGM core' };
  }
  playDsf(sess, emit, snd, track, seconds, tmp) {
    const PSF = require('./psf'), t = snd.tracks.find(x => x.code === track); if (!t) throw new Error('That track is not in the DSF set');
    if (/\.genh$/i.test(t.file)) return this.playGenh(sess, emit, snd, t, seconds, tmp);
    const set = PSF.openSet(snd.src); let progs; try { progs = PSF.programsFor(set, t.file); } finally { set.close(); }
    const len = Math.min(seconds, t.secs || seconds), tags = progs.tags, fade = tags.fade !== undefined ? PSF.seconds(tags.fade) : (t.secs ? 0 : 8);
    const wasm = [path.join(this.appRoot, 'assets', 'arcade', 'ht.wasm'), this.resources && path.join(this.resources, 'app.asar.unpacked', 'assets', 'arcade', 'ht.wasm')].find(f => f && fs.existsSync(f));
    const { Worker } = require('worker_threads');
    const w = new Worker(path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), 'dsf-worker.js'), { workerData: { programs: progs.programs, out: tmp, seconds: len, fade: Math.min(fade, len / 3), wasm } });
    sess.proc = { kill: () => w.terminate() }; sess.skip = WAV_HEAD; sess.pos = WAV_HEAD;
    w.on('message', m => { if (m.error) { emit({ error: 'DSF: ' + m.error }); sess.finished = true; } if (m.done) { sess.finished = true; } });
    w.on('error', e => { emit({ error: 'DSF: ' + e.message }); sess.finished = true; });
    const tick = () => {
      if (sess.closed) { try { fs.unlinkSync(tmp); } catch {} return; }
      this.pump(sess, tmp, emit, false);
      if (sess.finished && sess.pos >= this.size(tmp)) { emit({ end: true }); try { fs.unlinkSync(tmp); } catch {} return; }
      sess.timer = setTimeout(tick, 120);
    };
    sess.timer = setTimeout(tick, 200);
    return { id: sess.id, cached: false, rate: RATE, seconds: len, engine: 'Highly Theoretical (DSF)' };
  }
  // a GENH piece: decoded here, played through once (looped once more when it is short, then faded), resampled to the player's rate
  playGenh(sess, emit, snd, t, seconds, tmp) {
    const PSF = require('./psf'), set = PSF.openSet(snd.src); let buf; try { buf = set.read(t.file); } finally { set.close(); }
    if (!buf) throw new Error('Missing from the set: ' + t.file);
    const g = PSF.decodeGenh(buf), ch = g.channelsData, N = g.samples;
    const loop = g.loopEnd > g.loopStart && g.loopEnd <= N ? [g.loopStart, g.loopEnd] : null;
    let len = N; if (loop && N / g.rate < 60) len = N + (loop[1] - loop[0]);
    len = Math.min(len, Math.floor(seconds * g.rate));
    const fadeN = loop && len > N ? Math.min(len, Math.floor(8 * g.rate)) : Math.min(len, Math.floor(0.05 * g.rate));
    const src = i => i < N ? i : loop[0] + ((i - N) % (loop[1] - loop[0]));
    const outN = Math.floor(len * RATE / g.rate), pcm = Buffer.alloc(WAV_HEAD + outN * 4);
    for (let i = 0; i < outN; i++) {
      const p = i * g.rate / RATE, a = Math.floor(p), f = p - a, k = len - a, gain = k < fadeN ? Math.max(0, k / fadeN) : 1;
      for (let c = 0; c < 2; c++) {
        const d = ch[Math.min(c, ch.length - 1)], v = (d[src(a)] * (1 - f) + d[src(Math.min(a + 1, len - 1))] * f) * gain;
        pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), WAV_HEAD + i * 4 + c * 2);
      }
    }
    fs.writeFileSync(tmp, pcm); sess.skip = WAV_HEAD; sess.pos = WAV_HEAD; sess.finished = true;
    const tick = () => {
      if (sess.closed) { try { fs.unlinkSync(tmp); } catch {} return; }
      this.pump(sess, tmp, emit, false);
      if (sess.pos >= this.size(tmp)) { emit({ end: true }); try { fs.unlinkSync(tmp); } catch {} return; }
      sess.timer = setTimeout(tick, 120);
    };
    sess.timer = setTimeout(tick, 60);
    return { id: sess.id, cached: false, rate: RATE, seconds: outN / RATE, engine: 'GENH audio' };
  }
  // a track has ended when it falls silent for 4 s after playing at least 8 s (or 3 s of silence after a short piece)
  watchEnd(sess, b, p) {
    const n = b.length >> 1; let s2 = 0; for (let i = 0; i < n; i += 2) { const v = (b.readInt16LE(i * 2) + b.readInt16LE(i * 2 + 2)) / 2; s2 += v * v; }
    const secs = b.length / BYTES_PER_SEC, r = Math.sqrt(s2 / Math.max(1, n / 2));
    if (r < 60) sess.quiet += secs; else { sess.quiet = 0; sess.heard += secs; }
    if (!sess.ended && ((sess.heard >= 8 && sess.quiet >= 4) || (sess.heard > 0.5 && sess.heard < 8 && sess.quiet >= 3))) { sess.ended = true; sess.endAt = sess.pos; try { p.kill(); } catch {} }
  }
  // keep just the piece that played (from its start to where it ended) as the cache, with a proper WAV header
  finish(tmp, out, sess) {
    const all = fs.readFileSync(tmp); try { fs.unlinkSync(tmp); } catch {}
    const from = sess.skip || WAV_HEAD, to = Math.min(all.length, sess.endAt || all.length), data = all.subarray(from, to - ((to - from) % 4));
    const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
    h.writeUInt32LE(RATE, 24); h.writeUInt32LE(BYTES_PER_SEC, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
    fs.writeFileSync(out, Buffer.concat([h, data]));
  }
  size(f) { try { return fs.statSync(f).size; } catch { return 0; } }
  pump(sess, file, emit, all, hook) {
    const size = this.size(file); if (size <= sess.pos) { if (all) emit({ end: true }); return; }
    const fd = fs.openSync(file, 'r');
    try {
      while (sess.pos < size && !sess.closed) {
        let n = Math.min(size - sess.pos, BYTES_PER_SEC * 2); n -= n % 4; if (n <= 0) break;
        const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, sess.pos); sess.pos += n;
        emit({ pcm: b, at: (sess.pos - n - WAV_HEAD) / BYTES_PER_SEC });
        if (hook) { hook(b); if (sess.ended) break; }
        if (!all) break;
      }
    } finally { fs.closeSync(fd); }
    if (all) emit({ end: true });
  }
  stop(id) {
    const s = this.sessions.get(id); if (!s) return false;
    s.closed = true; clearTimeout(s.timer); if (s.proc) try { s.proc.kill(); } catch {}
    this.sessions.delete(id); return true;
  }
  // ---- the sound check: every game on the shelves played for a moment and listened to, with a report of what made no sound
  // (arcade/sound-check.json, and a readable arcade/sound-check.txt). Games that played on this MAME are skipped next time, so
  // after a fix only the silent ones are tried again.
  checkFile(ext) { return path.join(this.dir, 'sound-check.' + ext); }
  // play one piece (or Game mode) and measure it: seconds that had sound in them (a steady level, like a DAC resting at
  // a fixed value, doesn't count), with what MAME said if it failed
  listen(name, { track = null, mode = 'game', seconds = 30, wall = 240000 } = {}) {
    return new Promise(res => {
      let heard = 0, total = 0, peak = 0, err = null, id = null, done = false, latch = null; const env = [];
      const finish = () => {
        if (done) return; done = true; clearTimeout(t);
        if (id !== null) { const s = this.sessions.get(id); if (s && s.latch) latch = s.latch; if (s && s.nolatch) err = err || 'no sound-command register found'; this.stop(id); }
        res({ heard: +heard.toFixed(1), listened: +total.toFixed(1), peak, error: err, latch, env });
      };
      const sender = { isDestroyed: () => false, send: (_c, m) => {
        if (done) return;
        if (m.error) { err = m.error; return finish(); }
        if (m.pcm) {
          const b = m.pcm, frames = b.length >> 2, blk = RATE / 10;
          for (let f0 = 0; f0 < frames; f0 += blk) {
            const n = Math.min(blk, frames - f0); let sum = 0, sq = 0;
            for (let i = 0; i < n; i++) { const o = (f0 + i) * 4, v = (b.readInt16LE(o) + b.readInt16LE(o + 2)) / 2; sum += v; sq += v * v; }
            const mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean)); if (sd > peak) peak = Math.round(sd); env.push(Math.round(sd));
            total += n / RATE; if (sd > 120) heard += n / RATE;
          }
          if (total >= seconds) finish();
        }
        if (m.end) finish();
      } };
      const t = setTimeout(() => { err = err || 'took too long'; finish(); }, wall);
      this.play(name, { mode, seconds, track, sender }).then(r => { id = r.id; if (done) this.stop(id); }).catch(e => { err = e.message; finish(); });
    });
  }
  async checkOne(g) {
    const inf = this.info(g.name) || {}, base = { title: g.title, family: inf.family || '', board: (g.m1 && g.m1.board) || '', at: new Date().toISOString() };
    if (!g.exists) return { ...base, status: 'missing', note: 'ROM set not found where it was added from' };
    const music = ((g.sound && g.sound.tracks) || []).filter(t => t.kind === 'music');
    if (g.sound && g.sound.method !== 'none' && music.length) {
      // the first piece, and if that's quiet (some are a short jingle, or a code that isn't music on this version) the second,
      // one from the middle and the last
      const tries = [...new Set([music[0], music[1], music[Math.floor(music.length / 2)], music[music.length - 1]].filter(Boolean))];
      let last = null;
      for (const t of tries) {
        const r = await this.listen(g.name, { track: t.code, seconds: 25 }); last = { ...r, track: t.code, trackName: t.name, method: g.sound.method || 'latch' };
        if (r.heard >= 1.5) {
          // (a board that hums, or a game that has started itself over and is playing its attract mode, sounds the same whatever is
          // asked for: another piece is tried, and it has to sound different)
          const other = music.find(o => o.code !== t.code && !tries.slice(0, tries.indexOf(t)).includes(o));
          if (other) { const b = await this.listen(g.name, { track: other.code, seconds: Math.min(12, r.listened) }); if (sameSound(r.env, b.env)) return { ...base, ...last, env: undefined, status: 'silent', mode: 'tracks', note: 'every track sounds the same, so the board is not taking commands' }; }
          return { ...base, status: 'plays', mode: 'tracks', ...last, env: undefined };
        }
        if (r.error && !/took too long/.test(r.error)) break;
      }
      // (no luck with the track list: does the game make sound by itself?)
      if (!last.error || /no sound-command register|could not be driven/i.test(last.error)) {
        const r = await this.listen(g.name, { mode: 'game', seconds: 40 });
        if (r.heard >= 4) return { ...base, status: 'game', mode: 'game', ...r, env: undefined, note: 'its tracks can\'t be picked, but the game itself plays' };
      }
      return { ...base, status: last.error ? 'error' : 'silent', mode: 'tracks', ...last, env: undefined };
    }
    if (g.musicOnly) return { ...base, status: 'skipped', note: 'music set only, with no track list' };
    const r = await this.listen(g.name, { mode: 'game', seconds: 40 });
    // (quiet when coins and buttons are pressed isn't always silent: some only get going when they're left alone. A start-up
    // jingle isn't enough, so it listens for longer and wants more)
    if (r.heard < 4 && !r.error) { const b = await this.listen(g.name, { mode: 'attract', seconds: 75 }); if (b.heard >= 12) return { ...base, status: 'game', mode: 'attract', ...b, env: undefined, note: 'plays in Attract mode' }; }
    return { ...base, status: r.heard >= 4 ? 'plays' : r.error ? 'error' : 'silent', mode: 'game', note: 'no track list: tested in Game mode', ...r, env: undefined };
  }
  async soundCheck({ onProgress = () => {}, isCancelled = () => false, all = false, workers = 3 } = {}) {
    const eng = await this.engine(); if (!eng) throw new Error('The arcade sound engine (MAME) was not found.');
    let prev = {}; try { prev = JSON.parse(fs.readFileSync(this.checkFile('json'), 'utf8')); } catch {}
    // (results from an earlier version of the check, or another MAME, are done again)
    const results = (prev.results && prev.engine === eng.version && prev.check === CHECK) ? prev.results : {};
    const games = this.list().filter(g => all || !results[g.name] || !['plays', 'game'].includes(results[g.name].status));
    const out = { engine: eng.version, check: CHECK, started: new Date().toISOString(), results };
    let i = 0, n = games.length, done = 0;
    const write = () => { out.updated = new Date().toISOString(); try { fs.writeFileSync(this.checkFile('json'), JSON.stringify(out, null, 1)); fs.writeFileSync(this.checkFile('txt'), this.checkReport(out)); } catch (e) { this.log('arcade: sound check', e.message); } };
    const work = async () => {
      while (i < games.length && !isCancelled()) {
        const g = games[i++];
        onProgress({ i: done, n, title: g.title, name: g.name });
        let r; try { r = await this.checkOne(g); const rp = (this.load().games[g.name] || {}).repair; if (rp) { r.repair = require('./romrepair').explain(rp, g.title); if (rp.level === 'gone') r.status = 'incomplete'; } } catch (e) { r = { title: g.title, status: 'error', error: e.message }; }
        results[g.name] = r; done++; write();
        onProgress({ i: done, n, title: g.title, name: g.name, status: r.status });
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(workers, 4)) }, work));
    write();
    const count = k => Object.values(results).filter(r => r.status === k).length;
    return { cancelled: isCancelled(), tested: done, total: Object.keys(results).length, plays: count('plays') + count('game'), silent: count('silent'), error: count('error'), missing: count('missing'), incomplete: count('incomplete'), file: this.checkFile('txt') };
  }
  checkReport(out) {
    const rs = Object.entries(out.results), by = k => rs.filter(([, r]) => r.status === k).sort((a, b) => (a[1].family + a[1].title).localeCompare(b[1].family + b[1].title));
    const line = ([n, r]) => `  ${n.padEnd(14)} ${String(r.title || '').slice(0, 44).padEnd(44)} ${(r.family || '-').padEnd(10)} ${r.board ? '[' + r.board + '] ' : ''}${r.mode === 'tracks' ? `track ${r.track}` : r.mode || ''}${r.latch ? ' latch ' + r.latch : ''}${r.error ? ' - ' + String(r.error).replace(/\s+/g, ' ').slice(0, 160) : ''}${r.note ? ' (' + r.note + ')' : ''}${r.repair && r.status !== 'incomplete' ? ' (' + r.repair + ')' : ''}`;
    const sec = (t, k) => { const l = by(k); return l.length ? `${t} (${l.length})\n${l.map(line).join('\n')}\n\n` : ''; };
    let ver = ''; try { ver = ' ' + JSON.parse(fs.readFileSync(path.join(this.appRoot || path.join(__dirname, '..', '..'), 'package.json'), 'utf8')).version; } catch {}
    return `Digi-Deck${ver} arcade sound check - MAME ${out.engine} - ${out.updated || out.started}\n\n` +
      sec('NO SOUND', 'silent') + sec('PLAYS IN GAME OR ATTRACT MODE ONLY', 'game') + sec('MAME COULD NOT RUN IT', 'error') + sec('ROM SET EMPTY OR INCOMPLETE - NEEDS A FULL COPY', 'incomplete') + sec('ROM SET MISSING', 'missing') + sec('SKIPPED', 'skipped') + sec('PLAYS', 'plays');
  }
  stopAll() { for (const id of [...this.sessions.keys()]) this.stop(id); }
  clearCache() { const d = path.join(this.dir, 'audio'); let n = 0; for (const f of fs.readdirSync(d)) { try { fs.unlinkSync(path.join(d, f)); n++; } catch {} } return n; }
}

// two recordings that are the same sound: their loudness, tenth of a second by tenth, nearly identical all the way
function sameSound(a, b) {
  const n = Math.min(a.length, b.length, 110); if (n < 40) return false;
  let d = 0, t = 0; for (let i = 0; i < n; i++) { d += Math.abs(a[i] - b[i]); t += Math.max(a[i], b[i]); }
  return t > 0 && d / t < 0.03;
}
const CHECK = 2;
Object.assign(Arcade.prototype, require('./arcademedia').methods);
module.exports = { sameSound, Arcade, FAMILIES, BIOS, wavFollower };
