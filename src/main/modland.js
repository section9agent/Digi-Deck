// Modland (modland.com): an archive of half a million music files as the games and computers themselves had them, open to anyone ("feel
// free to download!"). It has no search of its own; what it has is a list of everything, made anew each day (allmods.zip: a line for each
// file, "size<tab>Format/Composer/Game/file"). That's fetched once a month and looked through here, so a game is found by typing its name.
// A game's files are put together in one zip, the same as a download from the other sites.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { crc32 } = require('./romrepair');

const HOSTS = ['https://modland.com', 'https://ftp.modland.com'], MONTH = 30 * 864e5;
// each console's folders there. 'set': a folder is a game; 'file': one file is all of a game's music. (Its Dreamcast folder has the
// NAOMI and Atomiswave games too: those are the arcade's)
const FORMATS = {
  nes: [['Nintendo Sound Format', 'file']], snes: [['Nintendo SPC', 'set']], n64: [['Ultra64 Sound Format', 'set']], gb: [['Gameboy Sound System', 'file']], gbc: [['Gameboy Sound System', 'file']], gba: [['Gameboy Sound Format', 'set']],
  ds: [['Nintendo DS Sound Format', 'set']], virtualboy: [['Video Game Music/Nintendo Virtual Boy', 'set']], sms: [['Video Game Music/Sega Master System', 'set']], gamegear: [['Video Game Music/Sega Game Gear', 'set']],
  genesis: [['Video Game Music/Sega Megadrive', 'set']], '32x': [['Video Game Music/Sega 32X', 'set']], segacd: [['Video Game Music/Sega Mega CD', 'set']], saturn: [['Saturn Sound Format', 'set']], dreamcast: [['Dreamcast Sound Format', 'set']],
  arcade: [['Dreamcast Sound Format', 'set']], ps1: [['Playstation Sound Format', 'set']], ps2: [['Playstation 2 Sound Format', 'set']],
};
const PAGE = 100, sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\b(ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii)\b/g, r => ({ ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9, xi: 11, xii: 12, xiii: 13 }[r])).trim();      // ("Final Fantasy 7" finds VII)
// "doki doki panic (fds)" -> "Doki Doki Panic (FDS)": the single files are named in small letters
const capital = s => s.replace(/(^|[\s([\-/])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(fds|nes|usa|ii|iii|iv|vi|vii|viii|rc|gbc?)\b/gi, m => m.toUpperCase()).replace(/ (Of|The|And|In|On|To|A|No|Vs)\b/g, m => m.toLowerCase());
const composer = parts => parts.filter(p => p && !/^(_|- )unknown$/i.test(p)).map(p => p.replace(/^coop-/, '')).join(', ');
// a zip of these files (what's already packed is only stored)
function zipOf(files) {
  const parts = [], dir = []; let at = 0;
  for (const { name, data } of files) {
    const n = Buffer.from(name, 'utf8'), crc = crc32(data), packed = data.length > 200 ? zlib.deflateRawSync(data, { level: 6 }) : data, small = packed.length < data.length * 0.97, body = small ? packed : data, h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(small ? 8 : 0, 8); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 28); c.writeUInt32LE(at, 42); parts.push(h, n, body); dir.push(c, n); at += 30 + n.length + body.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...parts, d, e]);
}

class Modland {
  constructor({ dir, log, hosts, fetch: f } = {}) { this.dir = dir; this.log = log || (() => {}); this.hosts = hosts || HOSTS; this._fetch = f || ((u, o) => fetch(u, o)); this.cons = {}; this.line = Promise.resolve(); }
  has(con) { return !!FORMATS[con]; }
  listFile() { return path.join(this.dir, 'allmods.zip'); }
  // one file from it, from the mirror when the first doesn't answer. Resolves to its bytes
  async get(rel, { onProgress = () => {}, timeout = 60000 } = {}) {
    let last = null;
    for (let n = 0; n < 4; n++) {
      const host = this.hosts[n % this.hosts.length], ac = new AbortController(); let t = setTimeout(() => ac.abort(), timeout); const alive = () => { clearTimeout(t); t = setTimeout(() => ac.abort(), timeout); };
      try {
        const r = await this._fetch(host + rel, { signal: ac.signal, redirect: 'follow' }); if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.status = r.status; throw e; }
        const total = +(r.headers.get('content-length') || 0), parts = []; let got = 0; for await (const c of r.body) { parts.push(Buffer.from(c)); got += c.length; alive(); onProgress(got, total); }
        if (total && got !== total && !r.headers.get('content-encoding')) throw new Error('the download was cut off part way'); return Buffer.concat(parts);
      } catch (e) { last = ac.signal.aborted ? new Error('it stopped answering') : e; this.log('modland:', host + rel, last.message); if (n < 3) await sleep(last.status === 404 ? 0 : 400 * (n + 1)); } finally { clearTimeout(t); }
    }
    throw last;
  }
  // its list: the one kept here when that's less than a month old, or can't be had again
  async ready({ fresh = false, onStatus = () => {} } = {}) {
    const f = this.listFile(); let age = Infinity; try { age = Date.now() - fs.statSync(f).mtimeMs; } catch {}
    if (age > (fresh ? 36e5 : MONTH)) {
      if (!this.fetching) this.fetching = (async () => {
        const b = await this.get('/allmods.zip', { onProgress: (got, total) => onStatus({ what: 'Getting Modland\'s list of everything it has (once a month)', got, total }) });
        this.text(b); fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(f + '.part', b); fs.renameSync(f + '.part', f); this.cons = {};
      })().finally(() => { this.fetching = null; });
      try { await this.fetching; } catch (e) { if (age === Infinity) throw new Error(`Modland could not be reached (${e.message}) - is this computer online?`); this.log('modland: the older list is used', e.message); }
    }
    return f;
  }
  text(zip) {
    let e = zip.length - 22; while (e >= 0 && zip.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error('its list could not be read');
    const c = zip.readUInt32LE(e + 16), size = zip.readUInt32LE(c + 20), off = zip.readUInt32LE(c + 42), at = off + 30 + zip.readUInt16LE(off + 26) + zip.readUInt16LE(off + 28), body = zip.subarray(at, at + size); return (zip.readUInt16LE(c + 10) === 8 ? zlib.inflateRawSync(body) : body).toString('utf8');
  }
  // a console's games, by name: [{ id, title, by, bytes, files: [[path, size]…] }]
  games(con) {
    if (this.cons[con]) return this.cons[con]; const t = this.text(fs.readFileSync(this.listFile())), sets = new Map();
    for (const [folder, kind] of FORMATS[con] || []) {
      const want = '\t' + folder + '/'; for (let p = t.indexOf(want); p >= 0; p = t.indexOf(want, p + 1)) {
        const from = t.lastIndexOf('\n', p) + 1, end = t.indexOf('\n', p), file = t.slice(p + 1, end < 0 ? t.length : end).replace(/\r$/, ''), size = +t.slice(from, p) || 0, parts = file.slice(folder.length + 1).split('/'), name = parts.pop();
        if (kind === 'file') { if (/\.(nsfe?|gbs)$/i.test(name)) sets.set(file, { id: file, title: capital(name.replace(/\.\w+$/, '')), by: composer(parts), bytes: size, files: [[file, size]] }); continue; }
        if (parts.length < 2) continue;                          // (loose files under a composer: not a game)
        const id = file.slice(0, -name.length - 1), s = sets.get(id) || { id, title: parts[parts.length - 1], by: composer(parts.slice(0, -1)), bytes: 0, files: [] }; s.files.push([file, size]); s.bytes += size; sets.set(id, s);
      }
    }
    let l = [...sets.values()];
    // (its unnamed Atomiswave games are known by their titles; the arcade's own way of telling is given by whoever asks: `arcadeSet`)
    if (con === 'arcade' || con === 'dreamcast') l = l.filter(s => { const a = this.arcadeSet ? this.arcadeSet(s.title) : null, marked = /\(naomi( 2)?\)|\(atomiswave\)/i.test(s.title); if (a) s.set = a.set; s.port = !marked && !(a && (a.atomiswave || a.naomi2)); return con === 'arcade' ? marked || !!a : s.port; });
    return this.cons[con] = l.sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));
  }
  async list(con, { page = 1, q = '', fresh = false, onStatus } = {}) {
    await this.ready({ fresh, onStatus }); let l = this.games(con); const words = norm(q).split(' ').filter(Boolean);
    if (words.length) { const whole = norm(q); l = l.filter(s => { const n = s.n || (s.n = ' ' + norm(s.title + ' ' + s.by)); return words.every(w => n.includes(w)); }).sort((a, b) => (norm(b.title).startsWith(whole) - norm(a.title).startsWith(whole))); }
    return { games: l.slice((page - 1) * PAGE, page * PAGE).map(({ id, title, by, bytes, files, set, port }) => ({ url: id, title, by, bytes, files: files.length, set, port })), next: l.length > page * PAGE, total: l.length };
  }
  // a game's files into <dir>: one zip with the game's name, or the file itself. One game at a time, three files at a time
  download(con, id, dir, o) { const run = () => this._download(con, id, dir, o || {}), p = this.line.then(run, run); this.line = p.catch(() => {}); return p; }
  async _download(con, id, dir, { onProgress = () => {} } = {}) {
    await this.ready(); let s = this.games(con).find(x => x.id === id); if (!s) throw new Error('Modland no longer has that game'); const out = [], left = [...s.files], total = s.bytes; let got = 0, stop = null;
    const one = async () => {
      while (left.length && !stop) {
        const [file, size] = left.shift(); let was = 0;
        try {
          const data = await this.get('/pub/modules/' + file.split('/').map(encodeURIComponent).join('/'), { onProgress: n => { got += n - was; was = n; onProgress({ got: Math.min(got, total), total }); } });
          if (/^\s*<(!doctype|html)/i.test(data.toString('latin1', 0, 64))) throw new Error('a web page came instead of the file'); if (!data.length && size) throw new Error('an empty file came'); out.push({ name: file.split('/').pop(), data });
        } catch (e) { stop = stop || e; }
      }
    };
    await Promise.all([one(), one(), one()]);
    if (stop) throw new Error(stop.status === 404 ? 'Modland has moved or renamed that game since its list was made. Use "Refresh the list" and try again' : `Modland did not send all of it (${stop.message}) - try again in a minute`);
    out.sort((a, b) => a.name.localeCompare(b.name)); fs.mkdirSync(dir, { recursive: true }); const single = s.files.length === 1 && /\.(nsfe?|gbs)$/i.test(out[0].name), name = s.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').slice(0, 120) || 'game';
    const data = single ? out[0].data : zipOf(out), ext = single ? path.extname(out[0].name).toLowerCase() : '.zip'; let file = path.join(dir, name + ext);
    for (let i = 2; ; i++) { try { fs.writeFileSync(file + '.part', data); fs.renameSync(file + '.part', file); break; } catch (e) { try { fs.rmSync(file + '.part', { force: true }); } catch {} if (i > 9) throw e; file = path.join(dir, `${name} (${i})${ext}`); } }      // (over an older copy; beside it when that one is in use)
    return { file, bytes: data.length, title: s.title, set: s.set || null };
  }
}
module.exports = { Modland, FORMATS, zipOf, capital };
