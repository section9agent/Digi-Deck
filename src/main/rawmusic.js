// Music on Amiga disks with no file system. Music disks and demos often boot straight into their own loader and keep their
// tunes on the raw tracks: plain ProTracker modules, or modules squeezed with PowerPacker (PP20). This finds both by their
// signatures in the disk image, works out where each one ends, and hands them back as files.
// Disks whose loader uses its own packer have nothing recognisable to find; those report that instead.

// ---- PowerPacker (PP20): "PP20", four offset sizes, the packed bits, then 3 bytes of unpacked length and a skip count.
// The data is read backwards from the end, and the output is written backwards too.
function ppDecrunch(src, start, end) {
  if (end - start < 16) return null;
  const eff = src.subarray(start + 4, start + 8);
  for (const e of eff) if (e < 7 || e > 15) return null;           // offset sizes PowerPacker uses (9-13, and 7 for short matches)
  const outLen = (src[end - 4] << 16) | (src[end - 3] << 8) | src[end - 2], skip = src[end - 1];
  if (skip > 32 || outLen < 1024 || outLen > (4 << 20) || outLen < (end - start)) return null;
  const out = Buffer.alloc(outLen), lo = start + 8;
  let p = end - 4, bits = 0, left = 0, w = outLen;
  const read = n => {
    while (left < n) { if (p <= lo) throw 0; bits |= src[--p] << left; left += 8; }
    let v = 0; left -= n; while (n--) { v = (v << 1) | (bits & 1); bits >>>= 1; }
    return v;
  };
  try {
    read(skip);
    while (w > 0) {
      if (!read(1)) {
        let n = 1, x; do { x = read(2); n += x; } while (x === 3);
        while (n--) { if (w <= 0) return null; out[--w] = read(8); }
        if (w <= 0) break;
      }
      const x = read(2); let n = x + 2, off;
      if (x === 3) { off = read(read(1) ? eff[x] : 7); let y; do { y = read(3); n += y; } while (y === 7); }
      else off = read(eff[x]);
      if (w + off >= outLen) return null;
      while (n--) { if (w <= 0) return null; out[w - 1] = out[w + off]; w--; }
    }
  } catch { return null; }
  return out;
}

// ---- ProTracker-style modules: the signature at 1080 gives the channel count; the length follows from the header
const CHANNELS = { 'M.K.': 4, 'M!K!': 4, 'FLT4': 4, '4CHN': 4, '6CHN': 6, '8CHN': 8, 'FLT8': 8, 'CD81': 8, 'OKTA': 8 };
function modAt(buf, s) {
  if (s < 0 || s + 1084 > buf.length) return null;
  const sig = buf.toString('latin1', s + 1080, s + 1084);
  const ch = CHANNELS[sig] || (/^\d\dCH$/.test(sig) ? +sig.slice(0, 2) : 0);
  if (!ch) return null;
  const songLen = buf[s + 950]; if (songLen < 1 || songLen > 128) return null;
  let pats = 0; for (let i = 0; i < 128; i++) { const o = buf[s + 952 + i]; if (o > 127) return null; pats = Math.max(pats, o + 1); }
  let samples = 0; for (let i = 0; i < 31; i++) samples += buf.readUInt16BE(s + 20 + i * 30 + 22) * 2;
  const size = 1084 + pats * 64 * ch * 4 + samples;
  // real music has sample data: modules whose samples are missing or silent are a lucky match in code or graphics
  const from = s + 1084 + pats * 64 * ch * 4, to = Math.min(buf.length, s + size);
  if (samples < 256 || to - from < 256) return null;
  let loud = 0; for (let i = from; i < to; i += 7) { const v = buf[i] > 127 ? 256 - buf[i] : buf[i]; if (v > 8) loud++; }
  if (loud < (to - from) / 7 * 0.05) return null;
  // ...and notes in its patterns (Amiga periods, 28-1712)
  let notes = 0; const pend = Math.min(from, buf.length);
  for (let i = s + 1084; i + 3 < pend && notes < 32; i += 4) { const per = ((buf[i] & 0x0f) << 8) | buf[i + 1]; if (per >= 28 && per <= 1712) notes++; }
  if (notes < 32) return null;
  return { start: s, size: Math.min(size, buf.length - s), title: clean(buf.toString('latin1', s, s + 20)) };
}
const clean = t => t.replace(/\0.*$/s, '').replace(/[\\/:*?"<>|\x00-\x1f\x7f-\xff]/g, ' ').replace(/\s+/g, ' ').trim();

function indexOfAll(buf, str) { const out = [], n = Buffer.from(str, 'latin1'); for (let i = buf.indexOf(n); i >= 0; i = buf.indexOf(n, i + 1)) out.push(i); return out; }

// ---- the WebAssembly helpers: ancient (Amiga packers) and libxmp's ProWizard (packed ProTracker modules)
const path = require('path'), fs = require('fs');
const wasmCache = {};
function wasm(name) {
  if (wasmCache[name]) return wasmCache[name];
  const { WASI } = require('wasi'), dirs = [path.join(__dirname, '..', '..', 'assets', 'tracker'), path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), '..', '..', 'assets', 'tracker')];
  const bin = fs.readFileSync(path.join(dirs.find(d => fs.existsSync(path.join(d, name))) || dirs[0], name));
  const wasi = new WASI({ version: 'preview1' }), inst = new WebAssembly.Instance(new WebAssembly.Module(bin), { wasi_snapshot_preview1: wasi.wasiImport });
  wasi.initialize(inst); return (wasmCache[name] = inst.exports);
}
const cstr = (E, p) => { if (!p) return ''; const b = new Uint8Array(E.memory.buffer, p); let n = 0; while (b[n] && n < 256) n++; return Buffer.from(b.subarray(0, n)).toString('latin1'); };
const copyIn = (E, alloc, buf) => { const p = E[alloc](buf.length); new Uint8Array(E.memory.buffer, p, buf.length).set(buf); return p; };
const copyOut = (E, p, n) => Buffer.from(new Uint8Array(E.memory.buffer, p, n));

// packers whose marker is too short to trust on raw tracks (a 2-byte header turns up everywhere by chance)
const WEAK = /^(F|Z|z|C|raw|Zip|zlib): /;
// every block ancient can unpack: [{ at, packed, data, packer }]
function crunched(buf) {
  const E = wasm('ancient.wasm'), p = copyIn(E, 'an_alloc', buf), out = [];
  try {
    for (let at = 0; (at = E.an_scan(p, buf.length, at, 1024)) >= 0;) {
      const name = cstr(E, E.an_name()), packed = E.an_packed();
      if (!WEAK.test(name)) out.push({ at, packed: packed || 2, data: copyOut(E, E.an_out(), E.an_outlen()), packer: name.replace(/^[A-Z0-9-]+: /, '') });
      at += WEAK.test(name) ? 2 : Math.max(2, packed);
    }
  } finally { E.an_free(p); }
  return out;
}
// packed ProTracker modules (The Player, ProPacker, NoisePacker, Promizer, ProRunner, Unic...), turned back into MODs
function prowizard(buf) {
  const E = wasm('xmp.wasm'); if (!E.pw_scan) return [];
  const p = copyIn(E, 'xm_alloc', buf), out = [];
  try {
    for (let at = 0; (at = E.pw_scan(p, buf.length, at)) >= 0;) {
      const n = E.pw_depack(p + at, buf.length - at), name = cstr(E, E.pw_name());
      const m = n ? modAt(copyOut(E, E.pw_out(), n), 0) : null;
      if (m && m.size > 2048) { out.push({ at, data: copyOut(E, E.pw_out(), m.size), title: m.title, packer: name }); at += 1084; } else at += 2;
    }
  } finally { E.xm_free(p); }
  return out;
}

// every module on the disk: [{ name, data, packer }]. depth: unpacked blocks are searched again (a packed module inside a cruncher)
function findMusic(buf, sniff, depth = 0) {
  const found = [], taken = [];
  const free = (a, b) => !taken.some(([x, y]) => a < y && b > x);
  const add = (at, end, kind, data, title, packer) => { if (!free(at, end)) return; found.push({ at, kind, data, title, packer }); taken.push([at, end]); };
  const keep = (at, end, data, packer) => {
    const kind = sniff(data.subarray(0, 1100));
    if (kind === 'mod') { const m = modAt(data, 0); if (m && m.size > 2048) return add(at, end, 'mod', data.subarray(0, m.size), m.title, packer); }
    if (kind && kind !== 'mod') return add(at, end, kind, data, '', packer);
    // code or data: it may still hold modules (a music disk's player with its tunes linked in)
    if (depth < 1 && data.length > 4096) for (const t of findMusic(data, sniff, depth + 1)) add(at, end, t.kind, t.data, t.title, `${packer} + ${t.packer}`);
  };
  // 1. PowerPacker: the packed block runs from its header to (at most) the next header; its true end is where the trailer
  //    gives a length that unpacks cleanly. Tried from the far end back, since files sit one after another on the tracks.
  const pp = indexOfAll(buf, 'PP20');
  pp.forEach((h, k) => {
    const limit = Math.min(buf.length, k + 1 < pp.length ? pp[k + 1] : buf.length, h + (1 << 20));
    for (let e = limit; e > h + 16; e--) { const out = ppDecrunch(buf, h, e); if (out) { keep(h, e, out, 'PowerPacker'); break; } }
  });
  // 2. the other packers (Imploder, CrunchMania, Rob Northen, StoneCracker, ByteKiller, XPK...)
  try { for (const c of crunched(buf)) if (free(c.at, c.at + c.packed)) keep(c.at, c.at + c.packed, c.data, c.packer); } catch {}
  // 3. packed module formats, unpacked back to ProTracker
  try { for (const m of prowizard(buf)) add(m.at, m.at + 1084, 'mod', m.data, m.title, m.packer); } catch {}
  // 4. plain modules on the tracks
  for (const sig of Object.keys(CHANNELS)) for (const i of indexOfAll(buf, sig)) {
    const m = modAt(buf, i - 1080); if (!m || m.size < 2048) continue;
    add(m.start, m.start + m.size, 'mod', Buffer.from(buf.subarray(m.start, m.start + m.size)), m.title, '');
  }
  found.sort((a, b) => a.at - b.at);
  if (depth) return found;
  const names = new Set();
  return found.map((f, i) => {
    const base = `${String(i + 1).padStart(2, '0')} ${f.title || 'tune'}`.trim(); let name = base + '.' + f.kind, n = 2;
    while (names.has(name.toLowerCase())) name = `${base} (${n++}).${f.kind}`;
    names.add(name.toLowerCase()); return { name, data: f.data, packer: f.packer };
  });
}

module.exports = { findMusic, ppDecrunch, modAt };
