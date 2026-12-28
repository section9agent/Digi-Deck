// Box art for the console player from the LaunchBox Games Database (gamesdb.launchbox-app.com). There is no API: the whole
// database is published as Metadata.zip, refreshed daily, whose Metadata.xml lists every game (name, platform, year,
// publisher, its DatabaseID) and every picture (DatabaseID, type, region, file name); pictures are served from
// images.launchbox-app.com/<file name>.
//
// Metadata.zip is downloaded once (and again when it is more than a month old) and read straight out of the zip as a stream -
// Metadata.xml is far too big to hold as one string - keeping only the consoles Digi-Deck shelves, in a small index.
const fs = require('fs'), path = require('path'), https = require('https'), http = require('http'), zlib = require('zlib');

const META_URL = 'https://gamesdb.launchbox-app.com/Metadata.zip', IMG_URL = 'https://images.launchbox-app.com/';
// (LaunchBox keeps nearly every board under Arcade, Neo Geo cartridges too; the home Neo Geo games are apart)
const ARCADE_PLATFORMS = ['Arcade', 'SNK Neo Geo AES', 'SNK Neo Geo MVS', 'SNK Neo Geo CD'];
const PLATFORMS = new Set([...ARCADE_PLATFORMS, 'Nintendo Entertainment System', 'Super Nintendo Entertainment System', 'Nintendo 64', 'Nintendo GameCube', 'Nintendo Game Boy',
  'Nintendo Game Boy Color', 'Nintendo Game Boy Advance', 'Nintendo DS', 'Nintendo 3DS', 'Sega Master System', 'Sega Genesis', 'Sega Game Gear', 'Sega Saturn',
  'Sega Dreamcast', 'Sony Playstation', 'Sony Playstation 2', 'Sega 32X', 'Nintendo Virtual Boy']);
// the picture types kept, and the slot each fills
const TYPES = { 'Box - Front': 'front', 'Box - Back': 'back', 'Box - Spine': 'spine', 'Cart - Front': 'cart', 'Cart - Back': 'cartBack', 'Disc': 'disc', 'Box - Front - Reconstructed': 'front2', 'Clear Logo': 'logo',
  'Screenshot - Game Title': 'title', 'Screenshot - Gameplay': 'shot',
  'Arcade - Marquee': 'marquee', 'Advertisement Flyer - Front': 'flyer', 'Arcade - Circuit Board': 'pcb' };   // (these three for the arcade player)   // the two screenshots are what the CRT TV shows
// US releases first, then worldwide, then anything
const REGION_RANK = r => !r ? 2 : /^(north america|united states|usa)$/i.test(r) ? 0 : /world/i.test(r) ? 1 : /canada/i.test(r) ? 1.5 : 3;
const MONTH = 30 * 864e5;

const norm = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/\b(the|a|an)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ')
  .replace(/\b(ii|iii|iv|vi|vii|viii|ix)\b/g, r => ({ ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9 }[r])).replace(/\s+/g, ' ').trim();
const bigrams = s => { const b = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); b.set(k, (b.get(k) || 0) + 1); } return b; };
const dice = (a, b) => { if (!a || !b) return 0; if (a === b) return 1; const A = bigrams(a), B = bigrams(b); let n = 0; for (const [k, v] of A) n += Math.min(v, B.get(k) || 0); return 2 * n / Math.max(1, a.length - 1 + b.length - 1); };

function get(url, { redirects = 5 } = {}) {
  return new Promise((res, rej) => {
    const req = (/^https:/.test(url) ? https : http).get(url, { headers: { 'User-Agent': 'Digi-Deck (personal music player)' } }, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && redirects > 0) { r.resume(); return res(get(new URL(r.headers.location, url).href, { redirects: redirects - 1 })); }
      if (r.statusCode !== 200) { r.resume(); return rej(new Error(`HTTP ${r.statusCode} for ${url}`)); }
      res(r);
    });
    req.on('error', rej); req.setTimeout(60000, () => req.destroy(new Error('timed out')));
  });
}
async function download(url, dst, onBytes) {
  const r = await get(url), tmp = dst + '.part', total = +r.headers['content-length'] || 0; let got = 0;
  await new Promise((res, rej) => { const w = fs.createWriteStream(tmp); r.on('data', d => { got += d.length; if (onBytes) onBytes(got, total); }); r.pipe(w); w.on('finish', res); w.on('error', rej); r.on('error', rej); });
  fs.renameSync(tmp, dst); return dst;
}

// one file out of a zip, as a stream (stored or deflated) - found through the zip's central directory
function zipEntryStream(file, want) {
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size;
  try {
    const tail = Buffer.alloc(Math.min(size, 65557)); fs.readSync(fd, tail, 0, tail.length, size - tail.length);
    let e = tail.length - 22; while (e >= 0 && tail.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Metadata.zip is not a zip file');
    let n = tail.readUInt16LE(e + 10), cdSize = tail.readUInt32LE(e + 12), cdOff = tail.readUInt32LE(e + 16);
    // ZIP64: the real numbers are in the ZIP64 end record
    if (cdOff === 0xffffffff || n === 0xffff) {
      const loc = e - 20; if (loc >= 0 && tail.readUInt32LE(loc) === 0x07064b50) { const z64 = Number(tail.readBigUInt64LE(loc + 8)), b = Buffer.alloc(56); fs.readSync(fd, b, 0, 56, z64); n = Number(b.readBigUInt64LE(32)); cdSize = Number(b.readBigUInt64LE(40)); cdOff = Number(b.readBigUInt64LE(48)); }
    }
    const cd = Buffer.alloc(cdSize); fs.readSync(fd, cd, 0, cdSize, cdOff);
    for (let p = 0, i = 0; i < n && p + 46 <= cd.length; i++) {
      const method = cd.readUInt16LE(p + 10); let csize = cd.readUInt32LE(p + 20); const nl = cd.readUInt16LE(p + 28), xl = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32);
      let off = cd.readUInt32LE(p + 42); const name = cd.toString('utf8', p + 46, p + 46 + nl);
      if (name.toLowerCase() === want.toLowerCase()) {
        // ZIP64 sizes and offset in the extra field
        let usize = cd.readUInt32LE(p + 24), x = p + 46 + nl; const xe = x + xl;
        while (x + 4 <= xe) { const id = cd.readUInt16LE(x), l = cd.readUInt16LE(x + 2); if (id === 1) { let q = x + 4; if (usize === 0xffffffff) { usize = Number(cd.readBigUInt64LE(q)); q += 8; } if (csize === 0xffffffff) { csize = Number(cd.readBigUInt64LE(q)); q += 8; } if (off === 0xffffffff) off = Number(cd.readBigUInt64LE(q)); } x += 4 + l; }
        const lh = Buffer.alloc(30); fs.readSync(fd, lh, 0, 30, off);
        const start = off + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28), raw = fs.createReadStream(file, { start, end: start + csize - 1 });
        return { stream: method === 8 ? raw.pipe(zlib.createInflateRaw()) : raw, size: usize };
      }
      p += 46 + nl + xl + cl;
    }
    throw new Error(want + ' is not in Metadata.zip');
  } finally { fs.closeSync(fd); }
}
const tag = (block, t) => { const a = block.indexOf('<' + t + '>'); if (a < 0) return ''; const b = block.indexOf('</' + t + '>', a); return b < 0 ? '' : unxml(block.slice(a + t.length + 2, b)); };
const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&').trim();

// a big XML file in Metadata.zip gone through as a stream: each <Tag>…</Tag> of these kinds is handed over as it comes
async function eachBlock(zipFile, entry, tags, take, onProgress) {
  const { stream, size } = zipEntryStream(zipFile, entry), open = new RegExp(`^<(${tags.join('|')})>`); let buf = '', seen = 0;
  await new Promise((res, rej) => {
    stream.setEncoding('utf8');
    stream.on('data', chunk => {
      seen += Buffer.byteLength(chunk); buf += chunk;
      let p = 0;
      for (;;) {
        const a = buf.indexOf('<', p); if (a < 0) { p = buf.length; break; }
        const m = open.exec(buf.slice(a, a + 24));
        if (!m) { const c = buf.indexOf('>', a); if (c < 0) { p = a; break; } p = c + 1; continue; }
        const end = buf.indexOf('</' + m[1] + '>', a); if (end < 0) { p = a; break; }
        take(buf.slice(a, end + m[1].length + 3)); p = end + m[1].length + 3;
      }
      buf = buf.slice(p);
      if (onProgress) onProgress({ phase: 'index', done: seen, total: size });
    });
    stream.on('end', res); stream.on('error', rej);
  });
}
// reads Metadata.xml: <Game>, <GameAlternateName> and <GameImage> blocks, keeping only Digi-Deck's consoles and the arcade. The rows'
// `roms` says which game an arcade ROM set is (from Mame.xml, its list of MAME's sets and their names)
async function buildIndex(zipFile, onProgress) {
  const games = new Map(), alts = [], images = [];
  const take = blk => {
    if (blk.startsWith('<Game>')) {
      const plat = tag(blk, 'Platform'); if (!PLATFORMS.has(plat)) return;
      const id = tag(blk, 'DatabaseID'); games.set(id, { id, name: tag(blk, 'Name'), platform: plat, year: (tag(blk, 'ReleaseYear') || tag(blk, 'ReleaseDate')).slice(0, 4), publisher: tag(blk, 'Publisher'), developer: tag(blk, 'Developer'), alts: [], images: {} });
    } else if (blk.startsWith('<GameAlternateName>')) alts.push([tag(blk, 'DatabaseID'), tag(blk, 'AlternateName')]);
    else if (blk.startsWith('<GameImage>')) { const ty = TYPES[tag(blk, 'Type')]; if (ty) images.push([tag(blk, 'DatabaseID'), ty, tag(blk, 'FileName'), tag(blk, 'Region')]); }
  };
  await eachBlock(zipFile, 'Metadata.xml', ['Game', 'GameAlternateName', 'GameImage'], take, onProgress);
  for (const [id, n] of alts) { const g = games.get(id); if (g && n) g.alts.push(n); }
  for (const [id, slot, file, region] of images) {
    const g = games.get(id); if (!g || !file) continue;
    const cur = g.images[slot], rank = REGION_RANK(region);
    if (slot === 'shot') { (g.shots = g.shots || []).push([file, rank]); continue; }      // gameplay: several, for the TV to go through
    if (!cur || rank < cur[1]) g.images[slot] = [file, rank];
  }
  const out = [];
  for (const g of games.values()) {
    const im = {}; for (const [k, v] of Object.entries(g.images)) im[k] = v[0];
    if (g.shots) g.shots.sort((a, b) => a[1] - b[1]).slice(0, 6).forEach(([f], i) => { im[i ? 'shot' + (i + 1) : 'shot'] = f; });
    // a reconstructed front from the US beats a scanned front from elsewhere
    if (g.images.front2 && (!g.images.front || g.images.front2[1] < g.images.front[1])) im.front = im.front2; delete im.front2;
    out.push([g.id, g.name, g.platform, g.year, g.publisher, g.developer, g.alts, im]);
  }
  // the arcade's ROM sets: by the name LaunchBox has for each, or its parent set's
  const by = new Map(), of = new Map(), up = new Map(), roms = {};
  for (const g of games.values()) { const k = ARCADE_PLATFORMS.indexOf(g.platform); if (k >= 0) for (const n of [g.name, ...g.alts].map(norm)) if (!by.has(n) || k < by.get(n)[1]) by.set(n, [g.id, k]); }
  try { await eachBlock(zipFile, 'Mame.xml', ['MameFile'], blk => { const set = tag(blk, 'FileName').toLowerCase(), hit = by.get(norm(tag(blk, 'Name'))), p = tag(blk, 'CloneOf').toLowerCase(); if (hit) of.set(set, hit[0]); if (p) up.set(set, p); }); } catch {}      // (a Metadata.zip without that list will do)
  for (const [set, id] of of) roms[set] = id; for (const [set, p] of up) if (!roms[set] && of.has(p)) roms[set] = of.get(p);
  out.roms = roms; return out;
}

class LaunchBox {
  constructor({ dir, log }) { this.dir = dir; this.log = log || (() => {}); this.zip = path.join(dir, 'Metadata.zip'); this.indexFile = path.join(dir, 'launchbox-index-7.json'); }   // -7: photos of the arcade's boards; -6: arcade games, by name and by ROM set (until then their marquees and flyers were never kept); -4: with the 32X and Virtual Boy, US fronts first, up to six gameplay screenshots (an older index is rebuilt from Metadata.zip)
  // the index ready to search: built from Metadata.zip, downloading it first when there is none (or it's a month old). (Asked for
  // by two jobs at once, it's still only made once. local: from the Metadata.zip that's here, however old: nothing is downloaded.)
  ready(o) { if (!this._making) this._making = this.make(o).finally(() => { this._making = null; }); return this._making; }
  async make({ onProgress, refresh, local } = {}) {
    if (this.games && !refresh) return;
    let st = null; try { st = fs.statSync(this.indexFile); } catch {}
    if (st && !refresh && Date.now() - st.mtimeMs < MONTH) { this.load(); return; }
    let zs = null; try { zs = fs.statSync(this.zip); } catch {}
    if (!zs || refresh || (Date.now() - zs.mtimeMs > MONTH && !local)) {
      try { await download(META_URL, this.zip, (got, total) => onProgress && onProgress({ phase: 'download', done: got, total })); }
      catch (e) { if (!zs) throw new Error('Could not download the LaunchBox Games Database: ' + e.message); this.log('launchbox refresh failed, using the old copy:', e.message); }
    }
    const rows = await buildIndex(this.zip, onProgress);
    this.keep(rows);
    for (const n of fs.readdirSync(this.dir)) if (/^launchbox-index-\d+\.json$/.test(n) && n !== path.basename(this.indexFile)) try { fs.unlinkSync(path.join(this.dir, n)); } catch {}      // (an older version's)
  }
  // or from a Metadata.zip you already have
  async importZip(file, onProgress) { fs.copyFileSync(file, this.zip); const rows = await buildIndex(this.zip, onProgress); this.keep(rows); return rows.length; }
  keep(rows) { fs.writeFileSync(this.indexFile, JSON.stringify({ games: rows, roms: rows.roms || {} })); this.load(rows); }
  load(rows) {
    if (!rows) { const j = JSON.parse(fs.readFileSync(this.indexFile, 'utf8')); rows = Object.assign(j.games, { roms: j.roms }); }
    this.games = rows.map(([id, name, platform, year, publisher, developer, alts, images]) => ({ id, name, platform, year, publisher, developer, images, keys: [name, ...alts].map(norm), short: norm(String(name).split(/\s[-:]\s|:\s/)[0]) }));
    this.roms = rows.roms || {}; this.byId = new Map(this.games.map(g => [g.id, g]));
    this.byKey = new Map(); for (const g of this.games) for (const k of g.keys) { const a = this.byKey.get(k) || []; a.push(g); this.byKey.set(k, a); }
  }
  // the best match for a title on one of these platforms: exact (after tidying), then close (Dice >= 0.86), with the subtitle
  // or without it
  find(title, platforms) {
    if (!this.games) return null;
    const ps = new Set(platforms), k = norm(title), on = g => ps.has(g.platform);
    const exact = (this.byKey.get(k) || []).filter(on); if (exact.length) return this.withUrls(exact[0]);
    const k2 = norm(String(title).split(/\s[-:]\s|:\s/)[0]);
    let best = null, bs = 0;
    // a sequel is another game: the numbers in the names have to agree (Donkey Kong Country is not Donkey Kong Country 2), and
    // so does a lone letter like Mega Man X's
    const marks = t => (t.match(/\b(\d+|[a-z])\b/g) || []).join(' '), mk = marks(k), mk2 = marks(k2);
    for (const g of this.games) { if (!on(g)) continue; for (const gk of g.keys) { const m = marks(gk); const s = Math.max(m === mk ? dice(k, gk) : 0, k2 !== k && m === mk2 ? dice(k2, gk) * 0.97 : 0, g.short && g.short !== gk && marks(g.short) === mk ? dice(k, g.short) * 0.96 : 0); if (s > bs) { bs = s; best = g; } } }
    return bs >= 0.86 ? this.withUrls(best) : null;
  }
  // an arcade game: by its ROM set's name (or its parent's: sets, in that order), or by its title (titles: "3 Count Bout / Fire Suplex" has
  // two). A Neo Geo game can be there twice, as an arcade and as a home one: each has pictures the other doesn't, so they're put together
  findArcade(sets, titles) {
    if (!this.games) return null;
    const rom = sets.map(s => this.byId.get(this.roms[String(s || '').toLowerCase()])).find(Boolean), at = g => ARCADE_PLATFORMS.indexOf(g.platform);
    const same = [...new Set([...(rom ? [rom.name] : []), ...titles].map(norm))].flatMap(k => this.byKey.get(k) || []).filter(g => at(g) >= 0).sort((a, b) => at(a) - at(b));
    const hits = [...new Set([rom, ...same].filter(Boolean))]; if (!hits.length) for (const t of titles) { const g = this.find(t, ARCADE_PLATFORMS); if (g) return g; }
    return hits.length ? this.withUrls({ ...hits[0], images: Object.assign({}, ...hits.map(g => g.images).reverse()) }) : null;
  }
  // the closest few games to a name, on these platforms (or any), for picking pictures by hand
  candidates(title, platforms, n = 6) {
    if (!this.games) return [];
    const ps = new Set(platforms || []), k = norm(title), scored = [];
    for (const g of this.games) { if (ps.size && !ps.has(g.platform)) continue; let b = 0; for (const gk of g.keys) b = Math.max(b, gk === k ? 1 : dice(k, gk)); if (b > 0.45) scored.push([b, g]); }
    return scored.sort((a, b) => b[0] - a[0]).slice(0, n).map(([, g]) => this.withUrls(g));
  }
  withUrls(g) { return { ...g, images: Object.fromEntries(Object.entries(g.images).map(([k, f]) => [k, IMG_URL + encodeURI(f)])) }; }
  download(url, dst) { return download(url, dst); }
}

module.exports = { LaunchBox, buildIndex, norm, dice, PLATFORMS, ARCADE_PLATFORMS };
