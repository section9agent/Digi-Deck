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
const WAV_HEAD = 44, RATE = 48000, BYTES_PER_SEC = RATE * 4;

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

class Arcade {
  constructor({ userData, appRoot, resources, getSettings, log, send }) {
    Object.assign(this, { userData, appRoot, resources, getSettings, log: log || (() => {}), send: send || (() => {}) });
    this.dir = path.join(userData, 'arcade'); fs.mkdirSync(path.join(this.dir, 'audio'), { recursive: true });
    this.libFile = path.join(this.dir, 'library.json');
    this.sessions = new Map(); this.nextId = 1; this._db = null; this._engine = undefined;
  }

  // ---- the game list: name -> [description, year, manufacturer, family, cloneof, [sound chips], (1 = preliminary), ('nosound')]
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
    const m = this.m1db(), e = this.db()[name], parent = (e && e[4]) || '';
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
    // the board photo a straightened one was made from (kept where it is, so it can be straightened again)
    if (ch.pcbOrig !== undefined) g.pcbOrig = ch.pcbOrig || undefined;
    // the corners and turn it was straightened with, so going back in starts from them
    if (ch.pcbCorners !== undefined) g.pcbCorners = Array.isArray(ch.pcbCorners) ? ch.pcbCorners : undefined;
    if (ch.pcbTurns !== undefined) g.pcbTurns = ch.pcbTurns;
    if (ch.pcbOrig === null) { g.pcbCorners = undefined; g.pcbTurns = undefined; }
    if (ch.art) for (const [k, v] of Object.entries(ch.art)) g.art = { ...(g.art || {}), [k]: v === null || v === '' ? undefined : this.ownArt(name, k, v) };
    this.save(j); return true;
  }

  // artwork found by set name in the artwork folder (the layout of the Progetto-SNAPS packs: pcb/, marquees/, titles/, snap/,
  // cabinets/, flyers/ - plus labels/ for cartridge labels), falling back to the parent set's picture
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
    const look = (sub, n) => { const k = String(n).toLowerCase(); for (const root of roots) { const ix = this.picIndex(path.join(root, sub)); if (!ix) continue; for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) { const p = ix.get(k + ext); if (p) return p; } } return null; };
    const any = (subs) => { for (const s of subs) { const p = look(s, name) || (parent && look(s, parent)); if (p) return p; } return null; };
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
      title: any(['titles', 'title']), snap: any(['snap', 'snaps']), flyer: any(['flyers', 'flyer']) };
  }

  // ---- photos of the real boards: a folder or a zip of pictures (any layout), matched to the games on the shelves by set name
  // (file or folder name, or a word of it), the parent set, or the title. The list of pictures is kept, so games added later
  // find theirs too; pictures in a zip are taken out one at a time when a game needs one.
  photoIndexFile(kind = 'pcb') { return path.join(this.dir, kind === 'pcb' ? 'boardphotos.json' : `art-index-${kind}.json`); }
  indexBoardPhotos(src, kind = 'pcb') {
    const PSF = require('./psf'), set = PSF.openSet(src);
    try {
      const sizes = {}; const files = set.names.filter(n => /\.(png|jpe?g|webp)$/i.test(n) && !/(^|\/)(__macosx|\._)/i.test(n));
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
      const found = this.findArt(g.name, inf.parent, inf.title, variant), art = {};
      for (const k of ['pcb', 'marquee', 'label', 'cover', 'disc', 'title', 'snap', 'flyer']) art[k] = (g.art && g.art[k]) || (['pcb', 'marquee', 'label', 'cover'].includes(k) && this.boardPhotoFor(g.name, inf, k, variant)) || found[k] || null;
      art.own = Object.keys(g.art || {}).filter(k => g.art[k] && !['pcbRot', 'variant', 'shell'].includes(k));     // set by hand
      art.pcbRot = (g.art && g.art.pcbRot) || 0;
      art.variant = (g.art && g.art.variant) || null;
      art.shell = (g.art && g.art.shell) || null;
      out.push({ ...inf, title: g.title || inf.title, mameTitle: inf.title, path: g.path, added: g.added, art, exists: this.there(g.path), musicOnly: !!g.musicOnly, pcbOrig: g.pcbOrig, pcbCorners: g.pcbCorners, pcbTurns: g.pcbTurns, sound: this.m1Sound(g.name, g.sound), m1: m1 ? { set: m1.set, board: m1.board, tracks: m1.tracks.length } : null });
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
    return `local m = manager.machine
local cpu = m.devices[":maincpu"]
local sp = cpu and cpu.spaces["program"]
local dbg = m.debugger
local latch, wd, wide
if sp then
  -- named sound-command handlers first, then the first plain 8-bit latch
  for pass = 1, 2 do
    for _, e in ipairs(sp.map.entries) do
      local nm = e.write and e.write.name or ''
      local hit = (pass == 1 and (nm:match('audio_command') or nm:match('sound_command') or nm:match('soundlatch') or nm:match('sound_cmd') or nm:match('m68k_l1_w') or nm:match('sound_w$') or nm:match('snd_latch')))
               or (pass == 2 and nm:match('generic_latch_8_device::write'))
      if not latch and hit then latch = e.address_start; wide = (e.address_end > e.address_start) and (latch % 2 == 0) and sp.data_width >= 16 end
      if pass == 1 and not wd and nm:match('watchdog') then wd = e.address_start end
    end
  end
end
-- a byte register at one address, or a word register (the code goes in the low byte)
local function send(c) if wide then sp:write_u16(latch, c) else sp:write_u8(latch, c) end end
-- Capcom QSound boards (CPS2, and the CPS1 QSound games) take 16-bit commands in RAM shared with the Z80: the code goes in
-- bytes 0-1 and byte 15 is cleared to say a command is waiting (the way M1 drives them)
local acpu0 = m.devices[":audiocpu"]
if m.devices[":qsound"] and acpu0 and acpu0.spaces["program"] then
  local asp = acpu0.spaces["program"]
  latch = 0xc000; wide = false
  send = function(c) asp:write_u8(0xc000, (c >> 8) & 0xff); asp:write_u8(0xc001, c & 0xff); asp:write_u8(0xc00f, 0) end
end
-- Sega Model 1 / 2 / 3: the main CPU talks to the sound driver over MIDI, one byte per frame; a piece of music is the three
-- bytes AD 10 <code> (Model 2/3; AE 10 <code> on Model 1 - what the games themselves send). The bytes are queued and fed one a frame.
local midiq, midi, midich = {}, nil, 0xad
for _, e in ipairs(sp and sp.map.entries or {}) do
  local nm = e.write and e.write.name or ''
  if nm:match('model2_serial_w') and not midi then midi = function(b) sp:write_u32(e.address_start, b) end; latch = e.address_start; wide = false end
  if nm:match('model3_sound_w') and not midi then midi = function(b) sp:write_u8(e.address_start, b) end; latch = e.address_start; wide = false end
  -- Model 1: the same driver, reached through a serial port (an i8251) to the sound board; its music goes on channel E
  if nm:match('i8251_device::write') and m.devices[":m1uart"] and not midi then midi = function(b) sp:write_u8(e.address_start, b) end; latch = e.address_start; wide = false; midich = 0xae end
end
if midi then send = function(c) for _, b in ipairs({ midich, 0x10, c & 0xff }) do table.insert(midiq, b) end end end
DD_MIDI = midi and emu.add_machine_frame_notifier(function() if #midiq > 0 then midi(table.remove(midiq, 1)) end end)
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
local STOP = (latch == 0x320000) and 0x03 or (latch == 0x800180 and 0xf0 or YMZ_STOP)
if not STOP and ${opt.stop > 0 ? opt.stop | 0 : 0} > 0 then STOP = ${opt.stop > 0 ? opt.stop | 0 : 0} end      -- M1's stop code for the board
local function silence()
  if STOP then send(STOP) return end
  if acpu and acpu.state and acpu.state["PC"] then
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
local function hold() if dbg then dbg:command("suspend :maincpu") end; DD_YMZ_HELD = true end
local function kick() if wd then sp:write_u8(wd, 0) end end
if dbg then dbg:command("go") end
say(string.format("latch %s %s", latch and string.format("%x", latch) or "none", wide and "word" or "byte"))
`;
  }
  // mode 'game': coin, start, then a button tap now and then (stage music). 'attract': leave the board alone.
  // mode 'track': boot, hold the main CPU, send one sound code (code) and record it.
  // mode 'scan': boot, hold the main CPU, try every sound code and report when each was sent (the app measures the result).
  luaScript(mode, opt = {}) {
    const common = this.luaCommon(opt), BOOT = 600;
    if (mode === 'track') return common + `
local n, sent = 0, false
DD_SUB = emu.add_machine_frame_notifier(function()
  n = n + 1
  if n == 2 and dbg then dbg:command("go") end
  if n == ${BOOT} then hold() end
  if n >= ${BOOT} then kick() end
  if latch and n == ${BOOT + 30} then silence() end
  ${opt.drive && opt.drive.seven ? `if latch and n == ${BOOT + 40} then send(7) end` : ''}
  ${opt.drive && opt.drive.lead ? `if latch and n == ${BOOT + 59} then send(${opt.drive.lead | 0}) end` : ''}
  if latch and n == ${BOOT + 60} then send(${opt.code | 0}); say(string.format("start %.4f", now())) end
  if not latch and n == ${BOOT + 60} then say("nolatch") end
end)
`;
    if (mode === 'scan') return common + `
local CODES = { ${(opt.codes || []).join(', ')} }
local n, idx, PER = 0, 1, ${opt.per || 330}
DD_SUB = emu.add_machine_frame_notifier(function()
  n = n + 1
  if n == 2 and dbg then dbg:command("go") end
  if n == ${BOOT} then hold(); if not latch then say("nolatch") end end
  if n >= ${BOOT} then kick() end
  if latch and n >= ${BOOT + 60} and idx <= #CODES then
    local k = (n - ${BOOT + 60}) % PER
    if k == 0 then silence() end
    if k == 30 then local c = CODES[idx]; say(string.format("code %d %.4f", c, now())); send(c); idx = idx + 1 end
  end
  if latch and idx > #CODES and (n - ${BOOT + 60}) % PER == PER - 1 then say("scandone") end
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
  cacheFile(name, mode, secs) { return path.join(this.dir, 'audio', `${name}-${mode}-${secs}.wav`); }

  // ROM sets made for another MAME version: a set dumped when MAME's "scud" was what it now calls "scudau" holds the other
  // revision's files under the parent's name. MAME is asked once (-verifyroms) whether the set is whole; if it isn't, each
  // other version of the game (the parent and its clones) is tried, and the first one the files make whole is run instead.
  async runAs(name, eng, rompath) {
    const j = this.load(), g = j.games[name]; if (!g) return name;
    if (typeof g.runAs === 'string') return g.runAs || name;          // '' = the set is whole as it is (null, from older copies: ask again)
    const ok = sys => new Promise(res => execFile(eng.path, ['-verifyroms', sys, '-rompath', rompath], { windowsHide: true, env: this.env(eng.path), timeout: 60000, maxBuffer: 1 << 22 },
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
    const j2 = this.load(); if (j2.games[name] && (whole || as)) { j2.games[name].runAs = as || ''; this.save(j2); }
    return as || name;
  }

  // MAME with the options every run shares
  async mame(name, lua, seconds, wav, extra = []) {
    const j = this.load(), g = j.games[name]; if (!g) throw new Error('Not in the arcade library');
    const eng = await this.engine(); if (!eng) throw new Error('The arcade sound engine (MAME) was not found. It is bundled with release builds; for a development copy put it in vendor/mame, or choose mame in Settings > Arcade.');
    await this.support(name).catch(e => this.log('arcade: support', e.message));
    const rompath = [...new Set([path.dirname(g.path), ...(j.romDirs || []), this.supportDir()])].join(';');
    const work = path.join(this.dir, 'work'); fs.mkdirSync(work, { recursive: true });
    const luaFile = path.join(work, `drive-${process.pid}-${this.nextId}-${this._lf = (this._lf || 0) + 1}.lua`); fs.writeFileSync(luaFile, lua);
    const sys = await this.runAs(name, eng, rompath);
    const args = [sys, '-rompath', rompath, '-video', 'none', '-sound', 'none', '-wavwrite', wav, '-seconds_to_run', String(seconds), '-nothrottle', '-skip_gameinfo',
      '-samplerate', String(RATE), '-noreadconfig', '-nvram_directory', path.join(work, 'nvram'), '-cfg_directory', path.join(work, 'cfg'), '-state_directory', path.join(work, 'sta'),
      '-snapshot_directory', path.join(work, 'snap'), '-diff_directory', path.join(work, 'diff'), '-homepath', work, '-autoboot_script', luaFile, ...extra];
    this.log('arcade: mame', eng.path, args.join(' '));
    const p = spawn(eng.path, args, { windowsHide: true, env: this.env(eng.path), cwd: work });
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
    if (g.neoDrive) return g.neoDrive;
    const work = path.join(this.dir, 'work'); fs.mkdirSync(work, { recursive: true });
    const wav = path.join(work, `setup-${process.pid}-${Date.now()}.wav`);
    const lua = `local m = manager.machine
local sp = m.devices[":maincpu"].spaces["program"]
local n, seen3, music, seven = 0, false, false, false
local lastc, lastn, lead = nil, -9, {}
local function out(s) print("DD:" .. s); io.stdout:flush() end
DD_TAP = sp:install_write_tap(0x320000, 0x320001, "ddsetup", function(off, data, mask)
  local c = ((mask & 0xff00) ~= 0) and ((data >> 8) & 0xff) or (data & 0xff)
  if c == 1 or c == 2 then return end                               -- the BIOS's slot-switch commands
  if c == 3 then seen3 = true
  elseif seen3 and not music and c == 7 then seven = true
  elseif seen3 and c >= 0x10 then music = true end
  if lastc and lastc >= 0xf0 and c < 0xf0 and c >= 0x04 and n - lastn <= 2 then lead[lastc] = (lead[lastc] or 0) + 1 end
  lastc, lastn = c, n
end)
DD_SUB = emu.add_machine_frame_notifier(function()
  n = n + 1
  if n == 3000 then
    local best, bn = 0, 0
    for k, v in pairs(lead) do if v > bn then best, bn = k, v end end
    out(string.format("drive %d %d", seven and 1 or 0, bn >= 1 and best or 0)); m:exit()
  end
end)
`;
    let found = null;
    try {
      const p = await this.mame(name, lua, 60, wav);
      found = await new Promise(res => {
        let buf = '', t = setTimeout(() => { try { p.kill(); } catch {} res(null); }, 90000);
        p.stdout.on('data', d => { buf += d; const m = buf.match(/DD:drive (\d) (\d+)/); if (m) { clearTimeout(t); res({ seven: m[1] === '1', lead: +m[2] || 0 }); } });
        p.on('close', () => { clearTimeout(t); try { fs.unlinkSync(p.luaFile); } catch {} res(null); });
      });
    } catch (e) { this.log('arcade: neo drive', e.message); }
    try { fs.unlinkSync(wav); } catch {}
    if (found) { const j2 = this.load(); if (j2.games[name]) { j2.games[name].neoDrive = found; this.save(j2); } }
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
  // which game a music set is: by the game named in its tags or its own file name, matched to a MAME title (exactly, or
  // closely among the Atomiswave and NAOMI games - "Salary Man Kintarou" is MAME's "Net@Select: Salaryman Kintaro")
  musicSetGame(f) {
    const sn = require('./psf').sniffSet(f); if (!sn) return null;
    const norm = x => String(x || '').toLowerCase().replace(/\.(zip|7z)$/i, '').replace(/\(.*?\)|\[.*?\]/g, '')
      .replace(/[._-]+(emu|zophar|dsf|genh|rip|ost|vgm|music|soundtrack)\b/g, '').replace(/\b(the|emu|zophar|dsf)\b/g, '').replace(/[^a-z0-9]+/g, '');
    if (!this._titleIdx) {
      this._titleIdx = new Map(); this._awTitles = [];
      const aica = e => e[3] === 'atomiswave' || (e[5] || []).includes('Yamaha AICA');      // the boards DSF sets come from
      for (const [n, e] of Object.entries(this.db())) {
        const t = norm(e[0]), main = norm(String(e[0]).split(/ [-(]/)[0]), tail = norm(String(e[0]).replace(/^.*?[:@]\s*/, ''));
        for (const k of [t, main]) { const was = this._titleIdx.get(k); if (k && (!was || (!e[4] && this.db()[was][4]) || (aica(e) && !aica(this.db()[was])))) this._titleIdx.set(k, n); }
        if (aica(e) && !e[4]) this._awTitles.push([n, t, tail, norm(String(e[0]).split(':')[0])]);     // ...and the name before a subtitle
      }
    }
    const keys = [sn.game, path.basename(f)].filter(Boolean).map(norm).filter(Boolean);
    for (const k of keys) { const hit = this._titleIdx.get(k); if (hit) return hit; }
    const bigrams = x => { const m = new Map(); for (let i = 0; i < x.length - 1; i++) { const b = x.slice(i, i + 2); m.set(b, (m.get(b) || 0) + 1); } return m; };
    const dice = (a, b) => { const A = bigrams(a), B = bigrams(b); let both = 0, n = 0; for (const [k, v] of A) { both += Math.min(v, B.get(k) || 0); n += v; } for (const v of B.values()) n += v; return n ? 2 * both / n : 0; };
    let best = null, score = 0;
    for (const k of keys) for (const [n, t, tail, pre] of this._awTitles) { const sc = Math.max(dice(k, t), dice(k, tail), dice(k, pre)); if (sc > score) { score = sc; best = n; } }
    return score >= 0.8 ? best : null;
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
    const rompath = [...new Set([path.dirname(g.path), ...(j.romDirs || []), this.supportDir()])].join(';');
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
    if (this.info(name).family === 'naomi') return { tracks: [], method: 'none', note: 'NAOMI music plays from a DSF set (the music ripped from the game - NAOMI, NAOMI 2 and Dreamcast rips all play here) - open one below, or put it in the DSF sets folder (Settings > Arcade). If the game has its own sound test, you can also teach it the way. Until then it plays in Game or Attract mode.' };
    if (this.info(name).family === 'atomiswave') return { tracks: [], method: 'none', note: 'Atomiswave music plays from a DSF set (the music ripped from the game) - open one below, or put it in the DSF sets folder (Settings > Arcade). If the game has its own sound test, you can also teach it the way. Until then it plays in Game or Attract mode.' };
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
    const tmp = out + '.part'; try { fs.unlinkSync(tmp); } catch {}
    const snd = (this.load().games[name] || {}).sound, route = isTrack && snd && snd.method === 'soundtest' ? snd.route : null;
    const boot = route ? ST.scanSeconds(route, [track], 0) : isTrack ? 12 : 0;      // seconds of boot (and menu) before the track starts
    const p = route ? await this.mame(name, ST.luaSoundTest('track', route, { code: track }), seconds + boot, tmp)
      : await this.mame(name, this.luaScript(isTrack ? 'track' : mode, { code: track, stop: ((this.m1For(name) || {}).stop) | 0, drive: isTrack && inf.family === 'neogeo' ? await this.neoDrive(name) : null }), seconds + boot, tmp, isTrack ? ['-debug', '-debugger', 'none'] : []);
    sess.proc = p;
    let err = '', buf = '';
    p.stdout.on('data', d => {
      buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
        const m = line.match(/^DD:start ([\d.]+)/); if (m) sess.skip = WAV_HEAD + Math.floor(+m[1] * RATE) * 4;
        if (line === 'DD:nolatch') { sess.nolatch = true; try { p.kill(); } catch {} }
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
  stopAll() { for (const id of [...this.sessions.keys()]) this.stop(id); }
  clearCache() { const d = path.join(this.dir, 'audio'); let n = 0; for (const f of fs.readdirSync(d)) { try { fs.unlinkSync(path.join(d, f)); n++; } catch {} } return n; }
}

module.exports = { Arcade, FAMILIES, BIOS };
