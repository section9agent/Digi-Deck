// Tracker / PC music thread for the floppy deck. Four engines, all WebAssembly (assets/tracker):
//   libopenmpt  MOD, XM, S3M, IT, MPTM and the PC trackers: 669, AMF, PSM, FAR, GDM, IMF (Imago), MDL, MTM, PTM, RTM, STM,
//               STX, ULT, DMF and more (prebuilt by the chiptune3 package)
//   libxmp      the PC tracker formats libopenmpt has no loader for: Funktracker (FNK), Liquid Tracker (LIQ), Slamtilt (STIM)
//   Hively      AHX and HivelyTracker (HVL)
//   AdPlug      PC AdLib music through Nuked OPL3: RAD, HSC, D00, A2M, CMF, ROL, SCI, IMF (id), DRO, RAW, LAA, KSM and more
// Commands (each answered by id): info - title, length, format; render - the song as a 16-bit WAV, written a second at a
// time (the header first, so the player can stream it at once); display - what the tracker screen shows: the patterns as
// text, the order list, and a timeline of the rows with each channel's level.
import fs from 'node:fs';
import path from 'node:path';
import { parentPort } from 'node:worker_threads';
import { WASI } from 'node:wasi';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

const RATE = 44100, MAXSEC = 30 * 60;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const dirs = [path.join(HERE, '..', '..', 'assets', 'tracker'), path.join(HERE.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), '..', '..', 'assets', 'tracker')];
const ASSETS = dirs.find(d => fs.existsSync(path.join(d, 'adplug.wasm'))) || dirs[0];
const cancelled = new Set();
const ext = f => path.extname(f).slice(1).toLowerCase();
const NOTES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
const hex = (v, n = 2) => v.toString(16).toUpperCase().padStart(n, '0');

// ---------------------------------------------------------------------------------------------------- which engine
const HIVELY = new Set(['ahx', 'thx', 'hvl']);
const XMP_ONLY = new Set(['fnk', 'liq', 'stim', 'mtn', 'ims', 'emod', 'gal', 'psy', 'rad2', 'mgt', 'coco', 'pha', 'arch', 'dbm', 'ssn', 'mfp', 'no']);
const ADPLUG = new Set(['a2m', 'a2t', 'adl', 'amd', 'bam', 'bmf', 'cff', 'cmf', 'd00', 'dfm', 'dmo', 'dro', 'dtm', 'got', 'ha2', 'hsc', 'hsp', 'hsq', 'sqx', 'sdb', 'agd',
  'jbm', 'ksm', 'laa', 'lds', 'm', 'mad', 'mdi', 'mkj', 'msc', 'mtk', 'mtr', 'mus', 'pis', 'plx', 'rac', 'rad', 'raw', 'rix', 'rol', 'sa2', 'sat', 'sci', 'sng', 'sop',
  'xad', 'xms', 'xsm', 'wlf', 'adlib', 'imf', 'vgm2']);
let OMPT_EXT = null;
function engineFor(file, buf) {
  const e = ext(file), base = path.basename(file).toLowerCase();
  if (HIVELY.has(e)) return 'hively';
  if (e === 'vgm' || e === 'vgz') return 'vgm';
  // .imf is both id Software's AdLib format and Imago Orpheus (which has 'IM10' at 0x3c)
  if (e === 'imf') return buf.length > 0x40 && buf.toString('latin1', 0x3c, 0x40) === 'IM10' ? 'openmpt' : 'adplug';
  // AdLib MUS needs its .snd/.bnk; libopenmpt's 'mus' is a different thing - AdPlug first
  if (ADPLUG.has(e)) return 'adplug';
  if (XMP_ONLY.has(e) || /^(fnk|liq|stim)\./.test(base)) return 'xmp';
  if (OMPT_EXT && OMPT_EXT.has(e)) return 'openmpt';
  return 'openmpt';
}

// ---------------------------------------------------------------------------------------------------- engines
async function wasm(name, preopens) {
  const wasi = new WASI({ version: 'preview1', args: [], env: {}, preopens: preopens || {} });
  const inst = await WebAssembly.instantiate(await WebAssembly.compile(fs.readFileSync(path.join(ASSETS, name))), { wasi_snapshot_preview1: wasi.wasiImport });
  wasi.initialize(inst); return inst.exports;
}
const cstrOut = (mem, p) => { if (!p) return ''; const b = new Uint8Array(mem.buffer, p); let n = 0; while (b[n] && n < 4096) n++; return Buffer.from(b.subarray(0, n)).toString('latin1').trim(); };
const putBuf = (E, alloc, b) => { const p = E[alloc](b.length); new Uint8Array(E.memory.buffer, p, b.length).set(b); return p; };

let L = null;                                                           // libopenmpt (Emscripten)
async function ompt() {
  if (L) return L;
  const mod = await import(pathToFileURL(path.join(ASSETS, 'libopenmpt.mjs')).href);
  L = await mod.default();
  OMPT_EXT = new Set(L.UTF8ToString(L._openmpt_get_supported_extensions()).split(';'));
  return L;
}
const ostr = s => { const b = Buffer.from(s + '\0'); const p = L._malloc(b.length); L.HEAPU8.set(b, p); return p; };

class Openmpt {
  async open(file, buf) {
    await ompt(); this.buf = L._malloc(buf.length); L.HEAPU8.set(buf, this.buf);
    this.m = L._openmpt_module_create_from_memory2(this.buf, buf.length, 0, 0, 0, 0, 0, 0, 0);
    if (!this.m) { L._free(this.buf); throw new Error('libopenmpt could not read it'); }
    this.pcm = L._malloc(4096 * 4); return this;
  }
  // files with several songs in them (sub-songs: game soundtracks like PopCap's MO3s often keep every tune in one module)
  select(i) { if (i >= 0 && i < L._openmpt_module_get_num_subsongs(this.m)) L._openmpt_module_select_subsong(this.m, i); }
  subsongs() {
    const n = L._openmpt_module_get_num_subsongs(this.m); if (n < 2) return null;
    const out = [];
    for (let i = 0; i < n; i++) {
      L._openmpt_module_select_subsong(this.m, i);
      const p = L._openmpt_module_get_subsong_name(this.m, i), name = L.UTF8ToString(p).trim(); L._openmpt_free_string(p);
      out.push({ sub: i, name, duration: Math.min(MAXSEC, L._openmpt_module_get_duration_seconds(this.m)) });
    }
    L._openmpt_module_select_subsong(this.m, 0); return out;
  }
  meta(k) { const kp = ostr(k), p = L._openmpt_module_get_metadata(this.m, kp); L._free(kp); const s = L.UTF8ToString(p); L._openmpt_free_string(p); return s.trim(); }
  info() {
    const type = this.meta('type'), long = this.meta('type_long'), tracker = this.meta('tracker');
    return { engine: 'openmpt', ext: type, format: long || type.toUpperCase(), tracker, title: this.meta('title'), author: this.meta('artist'),
      duration: Math.min(MAXSEC, L._openmpt_module_get_duration_seconds(this.m)), fade: L._openmpt_module_get_duration_seconds(this.m) > MAXSEC ? 8 : 0, channels: L._openmpt_module_get_num_channels(this.m),
      orders: L._openmpt_module_get_num_orders(this.m), patterns: L._openmpt_module_get_num_patterns(this.m), message: this.meta('message') };
  }
  render(n) { const k = L._openmpt_module_read_interleaved_stereo(this.m, RATE, n, this.pcm); return k ? new Int16Array(L.HEAP8.buffer, this.pcm, k * 2) : null; }
  pos() { return [L._openmpt_module_get_current_order(this.m), L._openmpt_module_get_current_row(this.m), L._openmpt_module_get_current_pattern(this.m)]; }
  vu(ch) { return L._openmpt_module_get_current_channel_vu_mono(this.m, ch); }
  speed() { return [L._openmpt_module_get_current_speed(this.m), L._openmpt_module_get_current_tempo(this.m)]; }
  order(i) { return L._openmpt_module_get_order_pattern(this.m, i); }
  rows(p) { return L._openmpt_module_get_pattern_num_rows(this.m, p); }
  cell(p, r, c) { const s = L._openmpt_module_format_pattern_row_channel(this.m, p, r, c, 0, 1); const t = L.UTF8ToString(s); L._openmpt_free_string(s); return t; }
  names() {
    const out = []; const ni = L._openmpt_module_get_num_instruments(this.m), ns = L._openmpt_module_get_num_samples(this.m);
    const get = (f, n) => { for (let i = 0; i < Math.min(n, 99); i++) { const p = f(this.m, i); out.push(L.UTF8ToString(p)); L._openmpt_free_string(p); } };
    if (ni) get(L._openmpt_module_get_instrument_name, ni); else get(L._openmpt_module_get_sample_name, ns);
    return out;
  }
  close() { L._openmpt_module_destroy(this.m); L._free(this.buf); L._free(this.pcm); }
}

class Xmp {
  async open(file, buf) {
    this.E = await wasm('xmp.wasm'); const p = putBuf(this.E, 'xm_alloc', buf);
    if (!this.E.xm_load(p, buf.length)) throw new Error('libxmp could not read it');
    this.done = 0; return this;
  }
  info() {
    const E = this.E, s = p => cstrOut(E.memory, p);
    // libxmp gives the length once playing has started: measure it with a quick dry run, then start again
    let fr = 0; while (fr < RATE * MAXSEC && E.xm_render(4096)) fr += 4096;
    const dur = fr / RATE;
    return { engine: 'xmp', ext: '', format: s(E.xm_type()), tracker: s(E.xm_type()), title: s(E.xm_name()), author: '', duration: dur,
      channels: E.xm_channels(), orders: E.xm_orders(), patterns: E.xm_patterns() };
  }
  render(n) { n = Math.min(n, 4096); return this.E.xm_render(n) ? new Int16Array(this.E.memory.buffer, this.E.xm_pcm(), n * 2) : null; }
  pos() { return [this.E.xm_pos(), this.E.xm_row(), this.E.xm_pattern()]; }
  vu(ch) { return Math.min(1, this.E.xm_chvol(ch) / 64); }
  speed() { return [0, 0]; }
  order(i) { return this.E.xm_order(i); }
  rows(p) { return this.E.xm_rows(p); }
  cell(p, r, c) {
    const v = new Int32Array(this.E.memory.buffer, this.E.xm_cell(p, r, c), 7);
    const n = v[0], note = !n ? '...' : n === 0x81 ? '^^^' : n === 0x82 ? '===' : n > 0x80 ? '~~~' : NOTES[(n - 1) % 12] + Math.floor((n - 1) / 12);
    return `${note} ${v[1] ? hex(v[1]) : '..'} ${v[2] ? 'v' + String(Math.min(99, v[2] - 1)).padStart(2, '0') : '...'} ${v[3] || v[4] ? hex(v[3] & 0xff, 1).slice(-1) + hex(v[4]) : '...'}`;
  }
  names() { const out = []; for (let i = 0; i < Math.min(99, this.E.xm_instruments()); i++) out.push(cstrOut(this.E.memory, this.E.xm_insname(i))); return out; }
  close() {}
}

class Hively {
  async open(file, buf) {
    this.E = await wasm('hively.wasm'); this.p = putBuf(this.E, 'hv_alloc', buf); this.n = buf.length;
    if (!this.E.hv_load(this.p, this.n, 0)) throw new Error('not an AHX / HVL tune');
    this.left = null; this.ahx = buf.toString('latin1', 0, 3) === 'THX'; this.ver = this.ahx ? 0 : 2; return this;
  }
  info() {
    const E = this.E; let fr = 0, k; while (fr < RATE * MAXSEC && (k = E.hv_frame())) fr += k;
    E.hv_load(this.p, this.n, 0);
    const ahx = this.ahx;
    return { engine: 'hively', ext: ahx ? 'ahx' : 'hvl', format: ahx ? 'AHX (Abyss\' Highest eXperience)' : 'HivelyTracker', tracker: ahx ? 'AHX' : 'HivelyTracker',
      title: cstrOut(E.memory, E.hv_name()), author: '', duration: fr / RATE, channels: E.hv_channels(), orders: E.hv_positions(), patterns: E.hv_positions() };
  }
  render(n) {
    // whole 50 Hz frames are decoded; what doesn't fit is kept for the next call
    const out = new Int16Array(n * 2); let o = 0;
    while (o < n * 2) {
      if (!this.left || !this.left.length) { const k = this.E.hv_frame(); if (!k) break; this.left = new Int16Array(this.E.memory.buffer, this.E.hv_pcm(), k * 2).slice(); }
      const t = Math.min(this.left.length, n * 2 - o); out.set(this.left.subarray(0, t), o); o += t; this.left = this.left.subarray(t);
    }
    return o ? out.subarray(0, o) : null;
  }
  pos() { return [this.E.hv_pos(), this.E.hv_row(), this.E.hv_pos()]; }
  vu(ch) { return Math.min(1, this.E.hv_voicevol(ch) / 64); }
  speed() { return [0, 0]; }
  order(i) { return i; }                                // each position is its own "pattern" (a track per channel)
  rows() { return this.E.hv_tracklen(); }
  cell(p, r, c) {
    const v = new Int32Array(this.E.memory.buffer, this.E.hv_cell(p, c, r), 6);
    const note = v[0] ? NOTES[(v[0] - 1) % 12] + (1 + Math.floor((v[0] - 1) / 12)) : '---';
    return `${note} ${v[1] ? hex(v[1]) : '..'} ${hex(v[2], 1).slice(-1)}${hex(v[3])}` + (this.ver >= 2 ? ` ${hex(v[4], 1).slice(-1)}${hex(v[5])}` : '');
  }
  names() { const out = []; for (let i = 1; i <= Math.min(63, this.E.hv_instruments()); i++) out.push(cstrOut(this.E.memory, this.E.hv_insname(i))); return out; }
  close() {}
}

class Adplug {
  async open(file) {
    this.E = await wasm('adplug.wasm', { '/d': path.dirname(file) });
    const b = Buffer.from('/d/' + path.basename(file) + '\0'), p = putBuf(this.E, 'ap_alloc', b);
    if (!this.E.ap_open(p)) throw new Error('AdPlug could not read it');
    this.len = this.E.ap_songlength(-1); return this;
  }
  info() {
    const E = this.E, s = p => cstrOut(E.memory, p), type = s(E.ap_type());
    return { engine: 'adplug', ext: '', format: type, tracker: type, title: s(E.ap_title()), author: s(E.ap_author()), duration: Math.min(MAXSEC, this.len / 1000),
      channels: 18, orders: E.ap_orders(), patterns: E.ap_patterns(), message: s(E.ap_desc()) };
  }
  render(n) { const k = this.E.ap_render(n); return k ? new Int16Array(this.E.memory.buffer, this.E.ap_pcm(), k * 2) : null; }
  names() { const out = []; for (let i = 0; i < Math.min(99, this.E.ap_instruments()); i++) out.push(cstrOut(this.E.memory, this.E.ap_instrument(i))); return out; }
  close() {}
}
// VGM / VGZ through libvgm (the console player's build, assets/consoles/vgm.wasm). DOS game rips are AdLib / OPL3 logs; the
// screen reads the log itself for the notes (vgmDisplay). Songs that loop play the loop once more and fade.
// [header offset of the chip's clock, name, the first VGM version with that field]
const VGM_CHIPS = [[0x0c, 'SN76489', 0], [0x10, 'YM2413', 0], [0x2c, 'YM2612', 0x110], [0x30, 'YM2151', 0x110], [0x44, 'YM2203', 0x151], [0x48, 'YM2608', 0x151], [0x4c, 'YM2610', 0x151], [0x50, 'YM3812', 0x151], [0x54, 'YM3526', 0x151], [0x58, 'Y8950', 0x151], [0x5c, 'YMF262', 0x151], [0x74, 'AY8910', 0x151], [0x80, 'Game Boy', 0x161], [0x84, 'NES APU', 0x161], [0x9c, 'K051649', 0x161], [0xa0, 'HuC6280', 0x161]];
function vgmParse(buf) {
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
  if (buf.toString('latin1', 0, 4) !== 'Vgm ') throw new Error('Not a VGM file');
  const ver = buf.readUInt32LE(8), u32 = o => (o + 4 <= buf.length ? buf.readUInt32LE(o) : 0);
  // a field counts only if the version has it and it lies before the music data (older headers are shorter)
  const data = ver >= 0x150 && u32(0x34) ? 0x34 + u32(0x34) : 0x40;
  const chips = VGM_CHIPS.filter(([o, , v]) => ver >= v && o + 4 <= data && (u32(o) & 0x3fffffff)).map(([, n]) => n);
  const g = { buf, ver, samples: u32(0x18), loop: u32(0x20), data, chips };
  const gd3 = u32(0x14) ? 0x14 + u32(0x14) : 0;
  if (gd3 && buf.length > gd3 + 12 && buf.toString('latin1', gd3, gd3 + 4) === 'Gd3 ') {
    const t = buf.subarray(gd3 + 12, Math.min(buf.length, gd3 + 12 + buf.readUInt32LE(gd3 + 8))).toString('utf16le').split('\0');
    g.title = t[0] || t[1] || ''; g.game = t[2] || t[3] || ''; g.system = t[4] || t[5] || ''; g.author = t[6] || t[7] || '';
  }
  return g;
}
class Vgm {
  async open(file, buf) {
    this.g = vgmParse(buf); const d = this.g.buf;
    const dir = [path.join(ASSETS, '..', 'consoles'), path.join(ASSETS.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), '..', 'consoles')].find(x => fs.existsSync(path.join(x, 'vgm.wasm')));
    const wasi = new WASI({ version: 'preview1', args: [], env: {} });
    const inst = await WebAssembly.instantiate(await WebAssembly.compile(fs.readFileSync(path.join(dir, 'vgm.wasm'))), { wasi_snapshot_preview1: wasi.wasiImport });
    wasi.initialize(inst); this.E = inst.exports;
    const p = putBuf(this.E, 'dd_alloc', d); if (this.E.dd_open(p, d.length, RATE, 0) < 0) throw new Error('libvgm could not open it');
    this.out = this.E.dd_alloc(4096 * 4); return this;
  }
  info() {
    const g = this.g, len = g.samples / RATE, loop = g.loop / RATE, opl = g.chips.some(c => /YM3812|YM3526|Y8950|YMF262/.test(c));
    return { engine: 'vgm', ext: 'vgm', format: 'VGM - ' + (g.chips.join(' + ') || 'chip log'), tracker: opl ? 'AdLib (VGM)' : 'VGM', title: g.title || '', author: g.author || '',
      game: g.game, system: g.system, duration: Math.min(MAXSEC, len + (loop ? loop + 6 : 0)), fade: loop ? 6 : 0, channels: 0, orders: 0, patterns: 0, opl };
  }
  render(n) { n = Math.min(n, 4096); const k = this.E.dd_render(this.out, n); return k > 0 ? new Int16Array(this.E.memory.buffer, this.out, k * 2) : null; }
  names() { return [this.g.game && 'Game: ' + this.g.game, this.g.system && 'System: ' + this.g.system, ...this.g.chips.map(c => 'Chip: ' + c)].filter(Boolean); }
  close() {}
}
const ENGINES = { openmpt: Openmpt, xmp: Xmp, hively: Hively, adplug: Adplug, vgm: Vgm };

// open with the engine that fits, falling back to the others (libopenmpt -> libxmp -> AdPlug)
// a sub-song is asked for as "file.mo3#3" (the number is libopenmpt's sub-song index)
const SUB = /#(\d+)$/;
async function open(file) {
  const ms = SUB.exec(file), sub = ms ? +ms[1] : null; if (ms) file = file.slice(0, ms.index);
  const eng = await openFile(file); eng.sub = sub;
  if (sub !== null && eng.select) eng.select(sub);
  return eng;
}
async function openFile(file) {
  const buf = fs.readFileSync(file); await ompt();
  const first = engineFor(file, buf), order = first === 'vgm' ? ['vgm'] : [first, ...['openmpt', 'xmp', 'adplug'].filter(e => e !== first)];
  let err = null;
  for (const e of order) { try { const eng = await new ENGINES[e]().open(file, buf); eng.kind = e; return eng; } catch (x) { err = err || x; } }
  throw err || new Error('unreadable');
}

// ---------------------------------------------------------------------------------------------------- the WAV
function header(frames) {
  const h = Buffer.alloc(44), data = frames * 4;
  h.write('RIFF', 0); h.writeUInt32LE(36 + data, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data, 40); return h;
}
async function render({ id, file, out, duration, fade = 0 }) {
  const eng = await open(file);
  const fadeFrom = Math.round(RATE * Math.max(0, duration - fade));
  const frames = Math.ceil(RATE * (duration + 0.5)), fd = fs.openSync(out, 'w');
  try {
    fs.writeSync(fd, header(frames));
    let done = 0; const SEC = RATE;
    while (done < frames) {
      if (cancelled.has(id)) { cancelled.delete(id); parentPort.postMessage({ id, cancelled: true }); return; }
      const want = Math.min(SEC, frames - done), blk = Buffer.alloc(want * 4); let got = 0;
      while (got < want) { const p = eng.render(Math.min(4096, want - got)); if (!p) break; Buffer.from(p.buffer, p.byteOffset, p.byteLength).copy(blk, got * 4); got += p.length / 2; }
      if (fade) for (let f = 0; f < want; f++) { const at = done + f; if (at < fadeFrom) continue; const gn = Math.max(0, 1 - (at - fadeFrom) / (RATE * fade)); blk.writeInt16LE(Math.round(blk.readInt16LE(f * 4) * gn), f * 4); blk.writeInt16LE(Math.round(blk.readInt16LE(f * 4 + 2) * gn), f * 4 + 2); }
      fs.writeSync(fd, blk); done += want;                                   // past the end it's silence
      parentPort.postMessage({ id, bytes: 44 + done * 4, total: 44 + frames * 4 });
      await new Promise(r => setImmediate(r));
    }
  } finally { fs.closeSync(fd); try { eng.close(); } catch {} }
  parentPort.postMessage({ id, done: true, total: 44 + frames * 4 });
}

// ---------------------------------------------------------------------------------------------------- the display
// patterns as text (only those in the order list), and the timeline: for every row played, its time, order, row, pattern
// and each channel's level (0-255) - from a quick silent play-through
async function display({ file }) {
  let eng = await open(file); const info = eng.info();
  if (eng.kind === 'xmp' || eng.kind === 'hively') eng = await open(file);
  if (eng.kind === 'adplug') return adlibDisplay(eng, info, file);
  if (eng.kind === 'vgm') return vgmDisplay(eng.g, info);
  const CH = Math.min(info.channels, 64), orders = [], patterns = {};
  for (let i = 0; i < info.orders; i++) {
    const p = eng.order(i); orders.push(p);
    if (p >= 0 && p < 65000 && !patterns[p]) { const n = Math.min(eng.rows(p), 256), rows = []; for (let r = 0; r < n; r++) { const row = []; for (let c = 0; c < CH; c++) row.push(eng.cell(p, r, c)); rows.push(row); } patterns[p] = rows; }
  }
  const T = [], O = [], R = [], P = [], V = [], SP = []; let last = '', t = 0;
  const N = 256;
  for (;;) {
    const pc = eng.render(N); if (!pc) break; t += pc.length / 2 / RATE; if (t > info.duration + 2 || t > MAXSEC) break;
    const [o, r, p] = eng.pos(), k = o + ':' + r;
    if (k !== last) { last = k; T.push(Math.round(t * 1000) / 1000); O.push(o); R.push(r); P.push(p); for (let c = 0; c < CH; c++) V.push(Math.min(255, Math.round(eng.vu(c) * 255))); SP.push(...eng.speed()); }
  }
  try { eng.close(); } catch {}
  return { ...info, channels: CH, orders, patterns, names: eng.names ? safe(() => eng.names(), []) : [], timeline: { t: Float32Array.from(T), o: Int16Array.from(O), r: Int16Array.from(R), p: Int16Array.from(P), vu: Uint8Array.from(V), sp: Int16Array.from(SP) } };
}
const safe = (f, d) => { try { return f(); } catch { return d; } };

// AdLib: no patterns to read in most formats, so the OPL registers are watched while it plays. Each FM channel is a column;
// a row is a step of the song (the tracker's own rows when it has them, else 1/16 s), and a cell shows a note when a key
// goes down (with the carrier's level) or '===' when it is released
const OPS = [0, 1, 2, 8, 9, 10, 16, 17, 18];
async function adlibDisplay(eng, info, file) {
  const E = eng.E; E.ap_rewind(-1);
  const regs = () => new Uint8Array(E.memory.buffer, E.ap_regs(), 512);
  const refresh = E.ap_refresh() || 70, trackerRows = E.ap_orders() > 0 || E.ap_patterns() > 0;
  const CH = 18, rowsOut = [], T = [], O = [], R = [], P = [], V = [];
  let used = new Array(CH).fill(false), prevOn = new Array(CH).fill(false), prevF = new Array(CH).fill(0), pend = new Array(CH).fill(null), lvl = new Array(CH).fill(0);
  let tick = 0, lastRow = -1, lastOrd = -1, t = 0, rhythm = false, prevBD = 0, drums = '';
  const flush = () => {
    const row = []; for (let c = 0; c < CH; c++) row.push(pend[c] || '... ..'); pend = new Array(CH).fill(null);
    row.push(drums || '.....'); drums = '';
    const i = rowsOut.length; rowsOut.push(row); T.push(Math.round(t * 1000) / 1000); O.push(Math.floor(i / 64)); R.push(i % 64); P.push(Math.floor(i / 64));
    for (let c = 0; c < CH; c++) V.push(lvl[c]);
  };
  const konPrev = new Uint32Array(CH);
  const noteOf = (f, blk) => { const hz = f * 49716 / Math.pow(2, 20 - blk), m = Math.round(69 + 12 * Math.log2(hz / 440)); return m >= 0 && m < 128 ? NOTES[m % 12] + Math.floor(m / 12 - 1) : '???'; };
  for (;;) {
    const r = regs(), kon = new Uint32Array(E.memory.buffer, E.ap_kon(), CH), kn = new Uint8Array(E.memory.buffer, E.ap_konnote(), CH * 2);
    for (let c = 0; c < CH; c++) {
      const chip = c < 9 ? 0 : 256, k = c % 9, b0 = r[chip + 0xb0 + k], on = !!(b0 & 0x20), f = r[chip + 0xa0 + k] | ((b0 & 3) << 8), blk = (b0 >> 2) & 7;
      const vol = 63 - (r[chip + 0x40 + OPS[k] + 3] & 63);
      if (kon[c] !== konPrev[c]) {
        // a key was pressed since the last tick (perhaps released again already): the note it was pressed on
        const kf = kn[c * 2] | ((kn[c * 2 + 1] & 3) << 8), kb = (kn[c * 2 + 1] >> 2) & 7;
        if (kf && !pend[c]) pend[c] = noteOf(kf, kb) + ' ' + hex(vol);
        konPrev[c] = kon[c]; used[c] = true; lvl[c] = Math.round(vol / 63 * 255);
      } else if (on && f && f !== prevF[c]) {
        // a held key moved to another pitch (some players never lift the key between notes)
        if (!pend[c]) pend[c] = noteOf(f, blk) + ' ' + hex(vol);
        used[c] = true; lvl[c] = Math.round(vol / 63 * 255);
      } else if (!on && prevOn[c] && !pend[c]) pend[c] = '=== ..';
      if (!on) lvl[c] = Math.max(0, lvl[c] - 24);
      prevOn[c] = on; prevF[c] = f;
    }
    const bd = r[0xbd]; if (bd & 0x20) { rhythm = true; const hit = bd & ~prevBD & 0x1f; if (hit) drums = ['BD', 'SD', 'TT', 'CY', 'HH'].filter((_, i) => hit & (16 >> i)).join('').slice(0, 5).padEnd(5, '.'); } prevBD = bd;
    const row = E.ap_row(), ord = E.ap_order();
    const slot = Math.floor(t * 16);
    if (trackerRows ? (row !== lastRow || ord !== lastOrd) : slot !== lastRow) { flush(); lastRow = trackerRows ? row : slot; lastOrd = ord; }
    // the tick's length can change as the song goes (IMF sets its timer from each delay)
    const dt = 1 / (E.ap_refresh() || refresh);
    if (!E.ap_tick()) break;
    tick++; t += dt; if (t > info.duration + 1 || t > MAXSEC) break;
  }
  // only the channels the song uses (plus the drum column if rhythm mode was on)
  const keep = []; for (let c = 0; c < CH; c++) if (used[c]) keep.push(c);
  if (!keep.length) keep.push(0);
  const cols = keep.length, patterns = {}, orders = [];
  for (let i = 0; i < rowsOut.length; i++) { const p = Math.floor(i / 64); if (!patterns[p]) { patterns[p] = []; orders.push(p); } const src = rowsOut[i]; const row = keep.map(c => src[c]); if (rhythm) row.push(src[CH]); patterns[p].push(row); }
  const vu = []; for (let i = 0; i < T.length; i++) { for (const c of keep) vu.push(V[i * CH + c]); if (rhythm) vu.push(0); }
  return { ...info, channels: cols + (rhythm ? 1 : 0), chNames: [...keep.map(c => (c < 9 ? 'FM' : 'F2') + ((c % 9) + 1)), ...(rhythm ? ['DRUMS'] : [])], orders, patterns,
    names: safe(() => eng.names(), []), opl: true, timeline: { t: Float32Array.from(T), o: Int16Array.from(O), r: Int16Array.from(R), p: Int16Array.from(P), vu: Uint8Array.from(vu), sp: new Int16Array(0) } };
}

// VGM: the log is read command by command. OPL2 / OPL3 writes (and dual OPL2) give the AdLib view - a key press shows its note
// and level; SN76489 (Tandy / PCjr, Sega) gives three tone channels and noise. Other chips get the header only.
function vgmDisplay(g, info) {
  const b = g.buf, regs = [new Uint8Array(256), new Uint8Array(256)], SNP = new Uint16Array(3), SNV = new Uint8Array(4).fill(15);
  const isOpl = info.opl, isSn = g.chips.includes('SN76489');
  const CH = isOpl ? 18 : isSn ? 4 : 0, rows = [], T = [], V = [], pend = new Array(CH).fill(null), lvl = new Array(CH).fill(0), used = new Array(CH).fill(false);
  let snLatch = 0, t = 0, slot = -1, i = g.data;
  const noteOf = hz => { const m = Math.round(69 + 12 * Math.log2(hz / 440)); return hz > 0 && m >= 0 && m < 128 ? NOTES[m % 12] + Math.floor(m / 12 - 1) : '???'; };
  const opl = (chip, r, v) => {
    const R = regs[chip];
    if (r >= 0xb0 && r <= 0xb8) {
      const c = chip * 9 + (r - 0xb0), k = r - 0xb0;
      if ((v & 0x20) && !(R[r] & 0x20)) { const f = R[0xa0 + k] | ((v & 3) << 8), blk = (v >> 2) & 7, vol = 63 - (R[0x40 + OPS[k] + 3] & 63); if (!pend[c]) pend[c] = noteOf(f * 49716 / Math.pow(2, 20 - blk)) + ' ' + hex(vol); lvl[c] = Math.round(vol / 63 * 255); used[c] = true; }
      else if (!(v & 0x20) && (R[r] & 0x20) && !pend[c]) pend[c] = '=== ..';
    }
    R[r] = v;
  };
  const sn = v => {
    if (v & 0x80) { snLatch = (v >> 4) & 7; const ch = snLatch >> 1; if (snLatch & 1) setVol(ch, v & 15); else if (ch < 3) SNP[ch] = (SNP[ch] & 0x3f0) | (v & 15); }
    else { const ch = snLatch >> 1; if (snLatch & 1) setVol(ch, v & 15); else if (ch < 3) SNP[ch] = (SNP[ch] & 15) | ((v & 0x3f) << 4); }
  };
  const setVol = (ch, a) => { if (SNV[ch] === 15 && a < 15) { if (!pend[ch]) pend[ch] = (ch === 3 ? 'NOI' : noteOf(3579545 / (32 * Math.max(1, SNP[ch])))) + ' ' + hex(15 - a, 1).padStart(2, '0'); used[ch] = true; lvl[ch] = Math.round((15 - a) / 15 * 255); } else if (a === 15 && SNV[ch] < 15 && !pend[ch]) pend[ch] = '=== ..'; SNV[ch] = a; };
  const flush = () => { const row = []; for (let c = 0; c < CH; c++) { row.push(pend[c] || '... ..'); pend[c] = null; } rows.push(row); T.push(Math.round(t * 1000) / 1000); for (let c = 0; c < CH; c++) { V.push(lvl[c]); lvl[c] = Math.max(0, lvl[c] - 30); } };
  const wait = n => { t += n / RATE; const s2 = Math.floor(t * 16); while (slot < s2) { slot++; flush(); } };
  const LEN = { 0x4f: 1, 0x50: 1, 0x61: 2, 0x62: 0, 0x63: 0, 0x94: 1, 0x90: 4, 0x91: 4, 0x92: 5, 0x93: 10, 0x95: 4, 0xe0: 4 };
  while (CH && i < b.length && t < info.duration + 1) {
    const c = b[i++];
    if (c === 0x66) break;
    if (c === 0x50) { sn(b[i]); i++; continue; }
    if (c === 0x5a || c === 0x5b || c === 0x5c || c === 0x5e) { opl(0, b[i], b[i + 1]); i += 2; continue; }
    if (c === 0x5f || c === 0xaa || c === 0xae || c === 0xaf) { opl(1, b[i], b[i + 1]); i += 2; continue; }
    if (c === 0x61) { wait(b.readUInt16LE(i)); i += 2; continue; }
    if (c === 0x62) { wait(735); continue; } if (c === 0x63) { wait(882); continue; }
    if (c >= 0x70 && c <= 0x7f) { wait((c & 15) + 1); continue; }
    if (c >= 0x80 && c <= 0x8f) { wait(c & 15); continue; }
    if (c === 0x67) { i += 2; const n = b.readUInt32LE(i); i += 4 + (n & 0x7fffffff); continue; }
    if (c === 0x68) { i += 11; continue; }
    if (LEN[c] !== undefined) { i += LEN[c]; continue; }
    i += c >= 0x30 && c <= 0x3f ? 1 : c >= 0x40 && c <= 0x5f ? 2 : c >= 0xa0 && c <= 0xbf ? 2 : c >= 0xc0 && c <= 0xdf ? 3 : c >= 0xe1 ? 4 : 0;
  }
  // only the channels the song uses
  const keep = []; for (let c = 0; c < CH; c++) if (used[c]) keep.push(c);
  const patterns = {}, orders = [], O = [], Rr = [], P = [], vu = [];
  rows.forEach((row, k) => { const p = Math.floor(k / 64); if (!patterns[p]) { patterns[p] = []; orders.push(p); } patterns[p].push(keep.map(c => row[c])); O.push(p); Rr.push(k % 64); P.push(p); for (const c of keep) vu.push(V[k * CH + c]); });
  const names = isOpl ? keep.map(c => (c < 9 ? 'FM' : 'F2') + ((c % 9) + 1)) : keep.map(c => ['TONE1', 'TONE2', 'TONE3', 'NOISE'][c]);
  return { ...info, channels: keep.length, chNames: names, orders, patterns, names: [g.game && 'Game: ' + g.game, g.system && 'System: ' + g.system, ...g.chips.map(c => 'Chip: ' + c)].filter(Boolean),
    timeline: { t: Float32Array.from(T), o: Int16Array.from(O), r: Int16Array.from(Rr), p: Int16Array.from(P), vu: Uint8Array.from(vu), sp: new Int16Array(0) } };
}

// ---------------------------------------------------------------------------------------------------- messages
parentPort.on('message', async m => {
  try {
    if (m.cmd === 'cancel') { cancelled.add(m.id); return; }
    if (m.cmd === 'info') { const e = await open(m.file); const i = e.info(); if (e.sub === null && e.subsongs) i.subsongs = e.subsongs(); try { e.close(); } catch {} parentPort.postMessage({ id: m.id, result: i }); return; }
    if (m.cmd === 'display') { parentPort.postMessage({ id: m.id, result: await display(m) }); return; }
    if (m.cmd === 'render') { await render(m); return; }
  } catch (e) { parentPort.postMessage({ id: m.id, error: e.message || String(e) }); }
});
