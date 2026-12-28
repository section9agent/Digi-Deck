// DSF (Dreamcast Sound Format) sets, for the Atomiswave (and NAOMI / Dreamcast) music rips: a PSF-family container (version
// 0x12) holding the sound program for the AICA chip's ARM7, zlib-compressed, with tags (title, length, fade, _lib...).
// Sets come as a zip or a folder of .dsf files sharing a .dsflib; this reads them straight from the zip.
const fs = require('fs'), path = require('path'), zlib = require('zlib');

// ---- zip, read in place (no unpacking to disk)
function openZip(file) {
  if (/\.7z$/i.test(file)) return require('./sevenzip').open7z(file);      // .7z sets: unpacked once by 7-Zip, read the same way

  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size;
  const tail = Buffer.alloc(Math.min(size, 65557)); fs.readSync(fd, tail, 0, tail.length, size - tail.length);
  let e = tail.length - 22; while (e >= 0 && tail.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) { fs.closeSync(fd); throw new Error('Not a zip file'); }
  const n = tail.readUInt16LE(e + 10), cdSize = tail.readUInt32LE(e + 12), cdOff = tail.readUInt32LE(e + 16);
  const cd = Buffer.alloc(cdSize); fs.readSync(fd, cd, 0, cdSize, cdOff);
  const entries = new Map(); let p = 0;
  for (let i = 0; i < n && p + 46 <= cd.length; i++) {
    if (cd.readUInt32LE(p) !== 0x02014b50) break;
    const method = cd.readUInt16LE(p + 10), csize = cd.readUInt32LE(p + 20), usize = cd.readUInt32LE(p + 24), nl = cd.readUInt16LE(p + 28), xl = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32), off = cd.readUInt32LE(p + 42);
    const name = cd.slice(p + 46, p + 46 + nl).toString('utf8'); p += 46 + nl + xl + cl;
    if (!name.endsWith('/')) entries.set(name, { name, method, csize, usize, off, crc: cd.readUInt32LE(p - nl - xl - cl - 46 + 16) });
  }
  const read = name => {
    const en = entries.get(name) || [...entries.values()].find(x => x.name.toLowerCase() === String(name).toLowerCase() || path.basename(x.name).toLowerCase() === String(name).toLowerCase());
    if (!en) return null;
    const h = Buffer.alloc(30); fs.readSync(fd, h, 0, 30, en.off);
    const ds = en.off + 30 + h.readUInt16LE(26) + h.readUInt16LE(28), data = Buffer.alloc(en.csize); fs.readSync(fd, data, 0, en.csize, ds);
    return en.method === 0 ? data : en.method === 8 ? zlib.inflateRawSync(data) : (() => { throw new Error('zip method ' + en.method); })();
  };
  // by CRC, the way MAME finds a ROM whatever the file is called
  const readCrc = crc => { const en = [...entries.values()].find(x => x.crc === (crc >>> 0)); return en ? read(en.name) : null; };
  return { names: [...entries.keys()], files: [...entries.values()], read, readCrc, close: () => fs.closeSync(fd) };
}
// a source of files: a zip, or a folder
function openSet(src) {
  if (fs.statSync(src).isDirectory()) {
    const names = []; const walk = (d, rel) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f), r = rel ? rel + '/' + f : f; if (fs.statSync(p).isDirectory()) walk(p, r); else names.push(r); } };
    walk(src, '');
    return { names, read: n => { const hit = names.find(x => x === n || x.toLowerCase() === String(n).toLowerCase() || path.basename(x).toLowerCase() === String(n).toLowerCase()); return hit ? fs.readFileSync(path.join(src, hit)) : null; }, close() {} };
  }
  return openZip(src);
}

// ---- PSF
const seconds = t => { if (!t) return 0; let v = 0; for (const x of String(t).trim().replace(',', '.').split(':')) v = v * 60 + (parseFloat(x) || 0); return v; };
function parsePsf(buf) {
  if (buf.length < 16 || buf.toString('latin1', 0, 3) !== 'PSF') throw new Error('Not a PSF file');
  const version = buf[3], rsv = buf.readUInt32LE(4), psize = buf.readUInt32LE(8);
  const program = psize ? zlib.inflateSync(buf.slice(16 + rsv, 16 + rsv + psize)) : null;
  const tags = {}, t0 = 16 + rsv + psize;
  if (buf.length >= t0 + 5 && buf.toString('latin1', t0, t0 + 5) === '[TAG]') {
    let raw = buf.slice(t0 + 5).toString('utf8'); if (/�/.test(raw)) raw = buf.slice(t0 + 5).toString('latin1');
    for (const line of raw.split(/\r?\n/)) { const m = line.match(/^\s*([^=]+?)\s*=\s*(.*?)\s*$/); if (m) { const k = m[1].toLowerCase(); tags[k] = tags[k] ? tags[k] + '\n' + m[2] : m[2]; } }
  }
  return { version, program, tags };
}
// everything to upload for one file, in order: its _lib (and that one's libs) first, then the file, then _lib2, _lib3...
function programsFor(set, name, depth = 0) {
  if (depth > 8) throw new Error('PSF libraries nested too deep');
  const buf = set.read(name); if (!buf) throw new Error('Missing from the set: ' + name);
  const psf = parsePsf(buf), dir = path.posix.dirname(name.replace(/\\/g, '/')), rel = f => (dir && dir !== '.' ? dir + '/' : '') + f;
  if (psf.version !== 0x12) throw new Error(`${path.basename(name)} is not a Dreamcast sound file (PSF version ${psf.version.toString(16)})`);
  const out = [];
  if (psf.tags._lib) out.push(...programsFor(set, rel(psf.tags._lib), depth + 1).programs);
  if (psf.program) out.push(psf.program);
  for (let i = 2; psf.tags['_lib' + i]; i++) out.push(...programsFor(set, rel(psf.tags['_lib' + i]), depth + 1).programs);
  return { programs: out, tags: psf.tags };
}
// ---- GENH: a "generic header" put on raw game audio by rippers (some Atomiswave sets come this way instead of DSF).
// Header (little-endian): 'GENH', channels, interleave, rate, loop start, loop end, codec, data start, header size...
// Codecs read here: 3 PCM16 BE, 4 PCM16 LE, 5 PCM8 signed, 10 Yamaha AICA ADPCM, 13/16 PCM8 unsigned.
function parseGenh(buf) {
  if (buf.length < 48 || buf.toString('latin1', 0, 4) !== 'GENH') throw new Error('Not a GENH file');
  const u = o => buf.readUInt32LE(o);
  const g = { channels: Math.max(1, u(4)), interleave: u(8), rate: u(12) || 22050, loopStart: u(16), loopEnd: u(20), codec: u(24), start: u(28) };
  const bps = { 3: 2, 4: 2, 5: 1, 13: 1, 16: 1, 10: 0.5 }[g.codec];
  if (!bps) throw new Error('GENH codec ' + g.codec + ' is not supported');
  g.samples = Math.floor((buf.length - g.start) / g.channels / bps);
  return g;
}
const AICA_SCALE = [230, 230, 230, 230, 307, 409, 512, 614];
// the samples of a GENH file as one Float32Array per channel
function decodeGenh(buf) {
  const g = parseGenh(buf), C = g.channels, N = g.samples, out = Array.from({ length: C }, () => new Float32Array(N)), data = buf.subarray(g.start);
  // with an interleave, channel c's b-th byte sits in blocks of 'interleave' bytes per channel (otherwise they alternate)
  const at = (c, b) => Math.floor(b / g.interleave) * g.interleave * C + c * g.interleave + (b % g.interleave);
  for (let c = 0; c < C; c++) {
    const o = out[c];
    if (g.codec === 3 || g.codec === 4) {
      for (let i = 0; i < N; i++) { const k = g.interleave ? at(c, i * 2) : (i * C + c) * 2; if (k + 1 >= data.length) break; o[i] = (g.codec === 3 ? data.readInt16BE(k) : data.readInt16LE(k)) / 32768; }
    } else if (g.codec === 5 || g.codec === 13 || g.codec === 16) {
      for (let i = 0; i < N; i++) { const k = g.interleave ? at(c, i) : i * C + c; if (k >= data.length) break; const v = data[k]; o[i] = (g.codec === 5 ? (v << 24 >> 24) : v - 128) / 128; }
    } else if (g.codec === 10) {
      let hist = 0, step = 0x7f;
      for (let i = 0; i < N; i++) {
        const b = i >> 1, k = g.interleave ? at(c, b) : b * C + c; if (k >= data.length) break;
        const nib = (i & 1) ? data[k] >> 4 : data[k] & 15;
        let d = (step * ((nib & 7) * 2 + 1)) >> 3; if (nib & 8) d = -d;
        hist = Math.max(-32768, Math.min(32767, hist + d));
        step = Math.max(0x7f, Math.min(0x6000, (step * AICA_SCALE[nib & 7]) >> 8));
        o[i] = hist / 32768;
      }
    }
  }
  return { ...g, channelsData: out };
}

// the playable files of a set, with their titles and lengths (tags), in name order
const PLAYABLE = /\.((mini)?dsf|genh)$/i;
function listSet(src) {
  const set = openSet(src);
  try {
    const files = set.names.filter(n => PLAYABLE.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return files.map((f, i) => {
      if (/\.genh$/i.test(f)) {
        let secs = 0; try { const b = set.read(f), g = parseGenh(b); secs = Math.round(g.samples / g.rate * 10) / 10; } catch {}
        return { code: i, file: f, title: path.basename(f).replace(/\.genh$/i, '').replace(/_+/g, ' ').trim(), secs, game: '', kind: 'music', fmt: 'genh' };
      }
      let tags = {}; try { tags = parsePsf(set.read(f)).tags; } catch {}
      const len = seconds(tags.length), fade = tags.fade !== undefined ? seconds(tags.fade) : 10;
      return { code: i, file: f, title: tags.title || path.basename(f).replace(/\.(mini)?dsf$/i, '').replace(/_+/g, ' ').trim(), secs: len ? Math.round((len + fade) * 10) / 10 : 0, game: tags.game || '', kind: 'music' };
    });
  } finally { set.close(); }
}

// is this zip or folder a music set (DSF / GENH files) rather than a ROM set? -> { files, game (from the tags) } or null
function sniffSet(src) {
  let set; try { set = openSet(src); } catch { return null; }
  try {
    const files = set.names.filter(n => PLAYABLE.test(n)); if (!files.length) return null;
    let game = ''; const first = files.find(n => /dsf$/i.test(n));
    if (first) try { game = parsePsf(set.read(first)).tags.game || ''; } catch {}
    return { files: files.length, game };
  } finally { set.close(); }
}

module.exports = { openSet, openZip, parsePsf, programsFor, listSet, seconds, parseGenh, decodeGenh, sniffSet, PLAYABLE };
