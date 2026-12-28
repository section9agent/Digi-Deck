// Library backup and restore.
// A backup is a folder: one database per player (a consistent copy made with VACUUM INTO), the arcade library (arcade/
// library.json), every picture the libraries use (covers, labels, J-cards, adjusted images, arcade artwork ... wherever they
// are on disk) copied into files/<player>/, and a manifest. The copied
// databases point at those copies, so a backup can be restored on another computer. Music files are not copied; their paths
// are kept as they are.
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const IMG = /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i;
const TOKEN = 'ddbackup:';
const q = s => `'${String(s).replace(/'/g, "''")}'`;
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}${p(d.getMinutes())}`; };
const asPath = v => { if (typeof v !== 'string' || v.length > 1000) return null; let p = v; if (/^file:\/\//i.test(p)) { try { p = decodeURIComponent(new URL(p).pathname); if (/^\/[a-z]:/i.test(p)) p = p.slice(1); } catch { return null; } } return IMG.test(p) && path.isAbsolute(p) ? p : null; };
const textCols = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().filter(c => !c.type || /TEXT|CHAR|CLOB/i.test(c.type)).map(c => c.name);
const tables = db => db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r => r.name);

async function backup(store, modes, outDir, appVersion, extra = {}) {
  const dir = path.join(outDir, `Digi-Deck backup ${stamp()}`);
  fs.mkdirSync(path.join(dir, 'db'), { recursive: true }); fs.mkdirSync(path.join(dir, 'files'), { recursive: true });
  const copied = new Map(), counts = {}; let images = 0, missing = 0;
  for (const m of modes) {
    const file = path.join(dir, 'db', m + '.db');
    store.db(m).exec(`VACUUM INTO ${q(file)}`);
    const db = new DatabaseSync(file);
    try {
      counts[m] = db.prepare('SELECT COUNT(*) AS n FROM albums').get().n;
      for (const t of tables(db)) {
        const cols = textCols(db, t); if (!cols.length) continue;
        const rows = db.prepare(`SELECT rowid AS _r, ${cols.map(c => `"${c}"`).join(',')} FROM "${t}"`).all();
        for (const row of rows) for (const c of cols) {
          const p = asPath(row[c]); if (!p) continue;
          let rel = copied.get(p);
          if (rel === undefined) {
            rel = null;
            if (fs.existsSync(p)) { fs.mkdirSync(path.join(dir, 'files', m), { recursive: true }); rel = `files/${m}/` + crypto.createHash('sha1').update(p).digest('hex').slice(0, 20) + path.extname(p).toLowerCase(); await fs.promises.copyFile(p, path.join(dir, rel)); images++; }
            else missing++;
            copied.set(p, rel);
          }
          if (rel) db.prepare(`UPDATE "${t}" SET "${c}"=? WHERE rowid=?`).run(TOKEN + rel, row._r);
        }
      }
    } finally { db.close(); }
  }
  // a picture copied in once: under files/<folder>/ (the arcade's and the consoles' a folder per system), named after the game
  // and the slot when `nice` is given ("Sonic the Hedgehog - Box front.jpg"), else by a short hash of where it was
  const taken = new Set();
  const safe = t => String(t).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 90) || 'picture';
  const copyOne = async (p, folder, nice) => {
    if (!p || !fs.existsSync(p)) { if (p) missing++; return null; }
    let rel = copied.get(p);
    if (!rel) {
      const sub = folder.split('/').map(safe).join('/'), ext = path.extname(p).toLowerCase(), hash = crypto.createHash('sha1').update(p).digest('hex');
      let base = nice ? safe(nice) : hash.slice(0, 20);
      if (taken.has((sub + '/' + base + ext).toLowerCase())) base += ' ' + hash.slice(0, 6);
      rel = `files/${sub}/${base}${ext}`; taken.add((sub + '/' + base + ext).toLowerCase());
      fs.mkdirSync(path.join(dir, 'files', sub), { recursive: true }); await fs.promises.copyFile(p, path.join(dir, rel)); copied.set(p, rel); images++;
    }
    return rel;
  };
  const ARC_SYS = { neogeo: 'Neo Geo', cps1: 'Capcom CPS-1', cps2: 'Capcom CPS-2', cps3: 'Capcom CPS-3', igs: 'IGS PGM', pgm2: 'IGS PGM2', atomiswave: 'Sammy Atomiswave', naomi: 'Sega NAOMI', model1: 'Sega Model 1', model2: 'Sega Model 2', model3: 'Sega Model 3', ms32: 'Jaleco Mega System 32', f3: 'Taito F3', regular: 'Other boards' };
  const SLOT = { front: 'Box front', back: 'Box back', spine: 'Spine', cart: 'Cartridge', cartBack: 'Cartridge back', disc: 'Disc', logo: 'Logo', title: 'Title screen', shot: 'Screenshot', video: 'Gameplay video', tray: 'Tray', pcb: 'Board', marquee: 'Marquee', label: 'Label', flyer: 'Flyer', snap: 'Screenshot', cover: 'Box' };
  // the arcade library: a JSON file whose games point at their pictures. Every picture a game shows goes in - the ones chosen by
  // hand and the ones found for it (the artwork folder, board photo packs, downloaded labels) - so the backup has them all
  if (extra.arcade && fs.existsSync(extra.arcade.libFile)) {
    const j = JSON.parse(fs.readFileSync(extra.arcade.libFile, 'utf8'));
    let shown = {}, fam = {}, ttl = {}; try { for (const g of extra.arcade.list({ all: true })) { shown[g.name] = g.art || {}; fam[g.name] = g.family; ttl[g.name] = g.title; } } catch {}
    fs.mkdirSync(path.join(dir, 'arcade'), { recursive: true });
    for (const g of Object.values(j.games || {})) {
      const art = { ...(shown[g.name] || {}), ...(g.art || {}) }; g.art = g.art || {};
      const sys = 'arcade/' + (ARC_SYS[fam[g.name] || g.family] || fam[g.name] || g.family || 'Other boards'), who = `${ttl[g.name] || g.title || g.name} (${g.name})`;
      for (const [k, v] of Object.entries(art)) { const p = asPath(v) || (k === 'video' && typeof v === 'string' && path.isAbsolute(v) ? v : null); if (!p) continue; const rel = await copyOne(p, sys, `${who} - ${SLOT[k] || k}`); if (rel) g.art[k] = TOKEN + rel; }
      if (g.pcbOrig) { const p = asPath(g.pcbOrig), rel = p && await copyOne(p, sys, `${who} - Board (original)`); if (rel) g.pcbOrig = TOKEN + rel; }
    }
    fs.writeFileSync(path.join(dir, 'arcade', 'library.json'), JSON.stringify(j, null, 1));
    counts.arcade = Object.keys(j.games || {}).length;
  }
  // the console library, with its box art, labels, discs, screenshots and gameplay videos
  if (extra.consoles && fs.existsSync(extra.consoles.file)) {
    const j = JSON.parse(fs.readFileSync(extra.consoles.file, 'utf8'));
    fs.mkdirSync(path.join(dir, 'consoles'), { recursive: true });
    let CN = {}; try { CN = require('./consoles').CONSOLES; } catch {}
    for (const g of Object.values(j.games || {})) for (const [k, v] of Object.entries(g.art || {})) {
      if (typeof v !== 'string' || !path.isAbsolute(v)) continue;
      const sys = 'consoles/' + ((CN[g.console] || {}).label || g.console || 'Other');
      const rel = await copyOne(v, sys, `${g.title || 'Game'} - ${SLOT[k] || k}`); if (rel) g.art[k] = TOKEN + rel;
    }
    fs.writeFileSync(path.join(dir, 'consoles', 'library.json'), JSON.stringify(j));
    counts.consoles = Object.keys(j.games || {}).length;
  }
  // playlists across games (arcade and consoles)
  if (extra.gamePlaylists && fs.existsSync(extra.gamePlaylists)) { fs.mkdirSync(path.join(dir, 'playlists'), { recursive: true }); fs.copyFileSync(extra.gamePlaylists, path.join(dir, 'playlists', 'game-playlists.json')); }
  const manifest = { app: 'Digi-Deck', kind: 'library-backup', version: 2, appVersion, created: new Date().toISOString(), players: counts, images, missingImages: missing };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(dir, 'README.txt'), `Digi-Deck library backup (${manifest.created})\r\n\r\nEvery player's library, the arcade and the consoles (${Object.entries(counts).map(([m, n]) => `${m}: ${n}`).join(', ')}) with all of its pictures (${images}).\r\nTo restore it: Settings > General > Restore from backup..., and choose this folder.\r\nYour music files are not included - the libraries point at them where they are.\r\n`);
  return { dir, players: counts, images, missing };
}

function readManifest(dir) {
  try { const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')); return m && m.kind === 'library-backup' ? m : null; } catch { return null; }
}

// Restore: the current libraries are first saved to <userData>/backups/..., then every player's albums and tracks (and the arcade
// library) are replaced by the backup's. Pictures go back into each player's own folder, <userData>/art/<player>/.
async function restore(store, modes, dir, userData, appVersion, extra = {}) {
  const man = readManifest(dir); if (!man) throw new Error('That folder is not a Digi-Deck library backup (no manifest.json).');
  const safety = await backup(store, modes, path.join(userData, 'backups'), appVersion, extra).catch(() => null);
  const artDir = path.join(userData, 'art'); fs.mkdirSync(artDir, { recursive: true });
  const files = path.join(dir, 'files');
  const copyTree = async (from, to) => { for (const f of fs.readdirSync(from)) { const s = path.join(from, f), d = path.join(to, f); if (fs.statSync(s).isDirectory()) { fs.mkdirSync(d, { recursive: true }); await copyTree(s, d); } else if (!fs.existsSync(d)) await fs.promises.copyFile(s, d); } };
  if (fs.existsSync(files)) await copyTree(files, artDir);
  const fromToken = v => typeof v === 'string' && v.startsWith(TOKEN + 'files/') ? path.join(artDir, ...v.slice(TOKEN.length + 6).split('/')) : v;
  const out = {};
  for (const m of modes) {
    const src = path.join(dir, 'db', m + '.db'); if (!fs.existsSync(src)) continue;
    const live = store.db(m);
    // work on a temporary copy, so the backup folder itself is never changed
    const tmp = path.join(userData, `restore-${m}.tmp.db`); try { fs.unlinkSync(tmp); } catch {}
    fs.copyFileSync(src, tmp);
    const b = new DatabaseSync(tmp); let bTables = [];
    try {
      bTables = tables(b);
      for (const t of tables(b)) for (const c of textCols(b, t)) b.prepare(`UPDATE "${t}" SET "${c}"=? || replace(substr("${c}", ?), '/', ?) WHERE "${c}" LIKE ?`).run(artDir + path.sep, TOKEN.length + 'files/'.length + 1, path.sep, TOKEN + 'files/%');
    } finally { b.close(); }
    live.exec('PRAGMA foreign_keys = OFF');
    try {
      live.exec(`ATTACH DATABASE ${q(tmp)} AS bk`);
      live.transaction(() => {
        const have = new Set(tables(live));
        for (const t of ['tracks', 'albums']) live.exec(`DELETE FROM main."${t}"`);
        const order = ['albums', 'tracks', ...bTables.filter(t => t !== 'albums' && t !== 'tracks')];
        for (const t of order) {
          if (!have.has(t)) continue;
          const mine = new Set(live.prepare(`PRAGMA main.table_info("${t}")`).all().map(c => c.name));
          const theirs = live.prepare(`PRAGMA bk.table_info("${t}")`).all().map(c => c.name).filter(c => mine.has(c));
          if (!theirs.length) continue;
          if (t !== 'albums' && t !== 'tracks') live.exec(`DELETE FROM main."${t}"`);
          const cl = theirs.map(c => `"${c}"`).join(',');
          live.exec(`INSERT INTO main."${t}" (${cl}) SELECT ${cl} FROM bk."${t}"`);
        }
      })();
      out[m] = live.prepare('SELECT COUNT(*) AS n FROM albums').get().n;
    } finally { try { live.exec('DETACH DATABASE bk'); } catch {} live.exec('PRAGMA foreign_keys = ON'); try { fs.unlinkSync(tmp); } catch {} }
  }
  // the arcade library
  const arcFile = path.join(dir, 'arcade', 'library.json');
  if (extra.arcade && fs.existsSync(arcFile)) {
    const j = JSON.parse(fs.readFileSync(arcFile, 'utf8'));
    for (const g of Object.values(j.games || {})) for (const k of Object.keys(g.art || {})) g.art[k] = fromToken(g.art[k]);
    for (const g of Object.values(j.games || {})) if (g.pcbOrig) g.pcbOrig = fromToken(g.pcbOrig);
    j.artOwned = 1; fs.writeFileSync(extra.arcade.libFile, JSON.stringify(j, null, 1)); out.arcade = Object.keys(j.games || {}).length;
    try { extra.arcade._lib = null; extra.arcade._cache = null; } catch {}
  }
  const conFile = path.join(dir, 'consoles', 'library.json');
  if (extra.consoles && fs.existsSync(conFile)) {
    const j = JSON.parse(fs.readFileSync(conFile, 'utf8'));
    for (const g of Object.values(j.games || {})) for (const k of Object.keys(g.art || {})) g.art[k] = fromToken(g.art[k]);
    fs.writeFileSync(extra.consoles.file, JSON.stringify(j)); extra.consoles._j = null; out.consoles = Object.keys(j.games || {}).length;
  }
  const plFile = path.join(dir, 'playlists', 'game-playlists.json');
  if (extra.gamePlaylists && fs.existsSync(plFile)) fs.copyFileSync(plFile, extra.gamePlaylists);
  return { players: out, safety: safety && safety.dir, created: man.created };
}

module.exports = { backup, restore, readManifest };
