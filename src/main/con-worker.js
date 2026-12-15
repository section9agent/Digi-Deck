// The console player's render thread: plays one track of a game music rip through the engine for its format, all built to
// WebAssembly (assets/consoles), and posts 44.1 kHz 16-bit stereo back a second at a time.
//   gme.wasm        Game_Music_Emu - NSF/NSFe (NES), SPC (Super NES), GBS (Game Boy)
//   vgm.wasm        libvgm - VGM/VGZ, every chip it has (Genesis, Master System, Game Gear, Game Boy, NES...)
//   ht.wasm         Highly Theoretical - SSF (Saturn), DSF (Dreamcast)
//   ao.wasm         Audio Overload SDK - PSF (PlayStation), PSF2 (PlayStation 2); both emulate the BIOS, none is needed
//   usf.wasm        lazyusf2 - USF (Nintendo 64)
//   gsf.wasm        viogsf (VBA-M) - GSF (Game Boy Advance)
//   2sf.wasm        vio2sf (DeSmuME) - 2SF (Nintendo DS)
//   ncsf.wasm       SSEQPlayer (in_xsf) - NCSF (Nintendo DS sequenced music)
//   vgmstream.wasm  vgmstream - streamed audio: DSP/HPS/ADP/AST (GameCube), BCSTM/BFSTM (3DS), ADS/SS2/VPK (PS2)
// workerData: { engine, wasmDir, files: {name: Uint8Array} (the track's file and the libraries it may need), file, sub,
//               seconds (play time, before the fade), fade, dir (a temp folder, for vgmstream) }
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { parentPort, workerData } = require('worker_threads');
const { WASI } = require('wasi');
const RATE = 44100;

async function load(name, preopens) {
  const wasi = new WASI({ version: 'preview1', args: [], env: {}, preopens: preopens || {} });
  const inst = await WebAssembly.instantiate(await WebAssembly.compile(fs.readFileSync(path.join(workerData.wasmDir, name))), { wasi_snapshot_preview1: wasi.wasiImport });
  wasi.initialize(inst); return inst.exports;
}
const put = (E, buf) => { const p = E.dd_alloc ? E.dd_alloc(buf.length) : E.ht_alloc(buf.length); new Uint8Array(E.memory.buffer, p, buf.length).set(buf); return p; };
const cstr = (E, s) => put(E, Buffer.from(s + '\0'));
const readC = (E, p) => { const b = new Uint8Array(E.memory.buffer, p); let n = 0; while (b[n]) n++; return Buffer.from(b.subarray(0, n)).toString('utf8'); };

// ---- the PSF container: version, reserved area, zlib'd program, tags; libraries loaded the psflib way - the _lib (and its
// own libraries) first, then the file, then _lib2, _lib3...
function parsePsf(buf) {
  if (!buf || buf.length < 16 || buf.toString('latin1', 0, 3) !== 'PSF') throw new Error('Not a PSF file');
  const rs = buf.readUInt32LE(4), ps = buf.readUInt32LE(8), reserved = buf.subarray(16, 16 + rs), program = ps ? zlib.inflateSync(buf.subarray(16 + rs, 16 + rs + ps)) : null;
  const tags = {}, t0 = 16 + rs + ps;
  if (buf.length >= t0 + 5 && buf.toString('latin1', t0, t0 + 5) === '[TAG]')
    for (const line of buf.subarray(t0 + 5).toString('utf8').split(/\r?\n/)) { const m = line.match(/^\s*([^=]+?)\s*=\s*(.*?)\s*$/); if (m) tags[m[1].toLowerCase()] = m[2]; }
  return { version: buf[3], reserved, program, tags };
}
function psfChain(files, name, visit, depth = 0) {
  if (depth > 10) throw new Error('PSF libraries nested too deep');
  const get = n => files[n] || files[Object.keys(files).find(k => k.toLowerCase() === n.toLowerCase() || k.split('/').pop().toLowerCase() === n.split('/').pop().toLowerCase())];
  const buf = get(name); if (!buf) throw new Error('Missing from the set: ' + name);
  const p = parsePsf(Buffer.from(buf)), dir = name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : '';
  if (p.tags._lib) psfChain(files, dir + p.tags._lib, visit, depth + 1);
  visit(p, depth);
  for (let i = 2; p.tags['_lib' + i]; i++) psfChain(files, dir + p.tags['_lib' + i], visit, depth + 1);
  return p;
}

// ---- streaming out: frames come from render(n) as int16 stereo; the last 'fade' seconds fade out
async function stream(render, total, fade, from = 0) {
  const SEC = RATE, fadeFrom = Math.max(0, total - Math.round(fade * RATE)); let done = from;
  while (done < total) {
    const want = Math.min(SEC, total - done), pcm = render(want); if (!pcm || !pcm.length) break;
    const out = Buffer.alloc(pcm.length * 2), n = pcm.length >> 1;
    for (let i = 0; i < n; i++) {
      const at = done + i, g = at >= fadeFrom ? Math.max(0, 1 - (at - fadeFrom) / Math.max(1, total - fadeFrom)) : 1;
      out.writeInt16LE(Math.round(pcm[i * 2] * g), i * 4); out.writeInt16LE(Math.round(pcm[i * 2 + 1] * g), i * 4 + 2);
    }
    done += n; parentPort.postMessage({ pcm: out, at: (done - n) / RATE });
    await new Promise(r => setImmediate(r));
    if (n < want) break;
  }
  parentPort.postMessage({ done: true });
}
const tagSecs = t => { if (!t) return 0; let v = 0; for (const x of String(t).trim().replace(',', '.').split(':')) v = v * 60 + (parseFloat(x) || 0); return v; };

if (workerData) (async () => {
  const W = workerData, files = W.files, data = Buffer.from(files[W.file]);
  let total = Math.round((W.seconds + W.fade) * RATE), fade = W.fade;
  if (W.engine === 'gme') {
    const E = await load('gme.wasm');
    let d = data; if (d[0] === 0x1f && d[1] === 0x8b) d = zlib.gunzipSync(d);
    const p = put(E, d), n = E.dd_open(p, d.length, RATE); if (n < 0) throw new Error(readC(E, E.dd_text()));
    if (E.dd_start(W.sub || 0) < 0) throw new Error(readC(E, E.dd_text()));
    const buf = E.dd_alloc(RATE * 4);
    return stream(k => { if (E.dd_play(buf, k * 2) < 0) return null; return new Int16Array(E.memory.buffer.slice(buf, buf + k * 4)); }, total, fade);
  }
  if (W.engine === 'vgm') {
    // libvgm, looping for ever: the length and the fade are the player's (from the VGM header)
    const E = await load('vgm.wasm');
    let d = data; if (d[0] === 0x1f && d[1] === 0x8b) d = zlib.gunzipSync(d);
    const p = put(E, d), r = E.dd_open(p, d.length, RATE, 0); if (r < 0) throw new Error('libvgm could not open this file (' + r + ')');
    const buf = E.dd_alloc(RATE * 4);
    return stream(k => { const g = E.dd_render(buf, k); return g > 0 ? new Int16Array(E.memory.buffer.slice(buf, buf + g * 4)) : null; }, total, fade);
  }
  if (W.engine === 'ht') {
    const E = await load('ht.wasm'), progs = []; let ver = 0;
    psfChain(files, W.file, p => { ver = ver || p.version; if (p.program) progs.push(p.program); });
    if (E.ht_open_ver(ver === 0x11 ? 1 : 2) !== 0) throw new Error('The sound core did not start');
    for (const pr of progs) { const p = put(E, pr); if (E.ht_upload(p, pr.length)) throw new Error('A program in the file could not be loaded'); E.ht_free(p); }
    const buf = E.ht_alloc(RATE * 4);
    return stream(k => { let got = 0; while (got < k) { const g = E.ht_render(buf + got * 4, k - got); if (g <= 0) break; got += g; } return new Int16Array(E.memory.buffer.slice(buf, buf + got * 4)); }, total, fade);
  }
  if (W.engine === 'ao') {
    const E = await load('ao.wasm');
    for (const [n, b] of Object.entries(files)) if (n !== W.file) { const nb = cstr(E, n.split('/').pop()), p = put(E, Buffer.from(b)); E.dd_add_file(nb, p, b.length); E.dd_free(p); E.dd_free(nb); }
    const p = put(E, data); if (E.dd_open(p, data.length, data[3] === 2 ? 2 : 1) < 0) throw new Error('The PlayStation core could not start this file');
    const buf = E.dd_alloc(RATE * 4);
    return stream(k => { const g = E.dd_render(buf, k); return new Int16Array(E.memory.buffer.slice(buf, buf + g * 4)); }, total, fade);
  }
  if (W.engine === 'usf') {
    // the N64 core with the RSP's audio done the quick (HLE) way; a few games' audio microcode trips it up (a memory fault), so
    // then it starts again with the RSP emulated in full and catches up to where it was
    const secs = []; const top = psfChain(files, W.file, p => { if (p.reserved.length) secs.push(Buffer.from(p.reserved)); });
    const start = async hle => {
      const E = await load('usf.wasm');
      if (E.dd_open(top.tags._enablecompare ? 1 : 0, top.tags._enablefifofull ? 1 : 0, hle) < 0) throw new Error('The N64 core did not start');
      for (const s of secs) { const p = put(E, s); if (E.dd_upload(p, s.length) < 0) throw new Error('A section of the USF could not be loaded'); E.dd_free(p); }
      return { E, buf: E.dd_alloc(RATE * 4) };
    };
    let core = await start(1), hle = 1, done = 0;
    const once = (c, k) => { if (c.E.dd_render(c.buf, k, RATE) < 0) throw new Error(readC(c.E, c.E.dd_error())); return new Int16Array(c.E.memory.buffer.slice(c.buf, c.buf + k * 4)); };
    let swap = null;
    const render = k => {
      try { const out = once(core, k); done += k; return out; }
      catch (e) {
        if (!hle || !(e instanceof WebAssembly.RuntimeError)) throw e;
        hle = 0; swap = done; throw Object.assign(new Error('retry'), { retry: true });
      }
    };
    for (;;) {
      try { return await stream(render, total, fade, done); }
      catch (e) {
        if (!e.retry) throw e;
        core = await start(0); for (let left = swap; left > 0;) { const k = Math.min(RATE, left); once(core, k); left -= k; }
      }
    }
  }
  if (W.engine === 'gsf') {
    // the ROM: each program is entry(4) offset(4) size(4) data, written at offset & 0x1FFFFFF; the entry point is the first one's
    let rom = Buffer.alloc(0), entry = 0;
    psfChain(files, W.file, p => {
      if (!p.program || p.program.length < 12) return;
      const e = p.program.readUInt32LE(0), off = p.program.readUInt32LE(4) & 0x1ffffff, n = Math.min(p.program.readUInt32LE(8), p.program.length - 12);
      if (!entry) entry = e;
      if (rom.length < off + n) { const r = Buffer.alloc(off + n); rom.copy(r); rom = r; }
      p.program.copy(rom, off, 12, 12 + n);
    });
    const E = await load('gsf.wasm'), p = put(E, rom);
    if (E.dd_open(p, rom.length, entry || 0x8000000, RATE) < 0) throw new Error('The GBA core could not load the ROM');
    const buf = E.dd_alloc(RATE * 4);
    return stream(k => { const g = E.dd_render(buf, k); return new Int16Array(E.memory.buffer.slice(buf, buf + g * 4)); }, total, fade);
  }
  if (W.engine === '2sf') {
    // vio2sf's loader: program sections are offset(4) size(4) data into the ROM (grown to a power of two); the reserved area's
    // 'SAVE' chunks are zlib'd sections of the save state, the same way
    let rom = Buffer.alloc(0), st = Buffer.alloc(0), top = null;
    const map = (cur, d, isRom) => { const off = d.readUInt32LE(0), n = Math.min(d.readUInt32LE(4), d.length - 8); let size = off + n;
      if (isRom) { let r = size - 1; r |= r >> 1; r |= r >> 2; r |= r >> 4; r |= r >> 8; r |= r >> 16; size = Math.max(cur.length, r + 1); } else size = Math.max(cur.length, size);
      const o = cur.length >= size ? cur : Buffer.concat([cur, Buffer.alloc(size - cur.length)]); d.copy(o, off, 8, 8 + n); return o; };
    top = psfChain(files, W.file, p => {
      if (p.program && p.program.length >= 8) rom = map(rom, p.program, true);
      for (let at = 0; at + 12 <= p.reserved.length;) { const id = p.reserved.readUInt32LE(at), n = p.reserved.readUInt32LE(at + 4); if (id === 0x45564153) st = map(st, zlib.inflateSync(p.reserved.subarray(at + 12, at + 12 + n)), false); at += 12 + n; }
    });
    const T = top.tags, cd = parseInt(T._clockdown || '0', 10) || 0, E = await load('2sf.wasm');
    const pr = rom.length ? put(E, rom) : 0, ps = st.length ? put(E, st) : 0;
    if (E.dd_open(pr, rom.length, ps, st.length, parseInt(T._frames || '-1', 10), parseInt(T._vio2sf_arm7_clockdown_level || cd, 10) || cd, parseInt(T._vio2sf_arm9_clockdown_level || cd, 10) || cd, parseInt(T._vio2sf_sync_type || '0', 10) || 0) < 0) throw new Error('The DS core did not start');
    const buf = E.dd_alloc(RATE * 4);
    return stream(k => { E.dd_render(buf, k); return new Int16Array(E.memory.buffer.slice(buf, buf + k * 4)); }, total, fade);
  }
  if (W.engine === 'ncsf') {
    // the SDAT comes from the program sections (each at offset 0, its size at byte 8), the sequence number from the reserved area
    let sdat = Buffer.alloc(0), seq = 0;
    psfChain(files, W.file, p => {
      if (p.reserved.length >= 4) seq = p.reserved.readUInt32LE(0);
      if (p.program && p.program.length >= 12) { const n = Math.min(p.program.readUInt32LE(8), p.program.length); if (sdat.length < n) { const b = Buffer.alloc(n); sdat.copy(b); sdat = b; } p.program.copy(sdat, 0, 0, n); }
    });
    if (!sdat.length) throw new Error('No sound data (SDAT) in this NCSF set');
    const E = await load('ncsf.wasm'), p = put(E, sdat);
    try { if (E.dd_open(p, sdat.length, seq, RATE, 4) < 0) throw new Error('No sequence ' + seq + ' in the sound data'); }
    catch (e) { const m = readC(E, E.dd_error()); throw new Error(m ? 'NCSF: ' + m : e.message); }
    const buf = E.dd_alloc(RATE * 4);
    return stream(k => { E.dd_render(buf, k); return new Int16Array(E.memory.buffer.slice(buf, buf + k * 4)); }, total, fade);
  }
  if (W.engine === 'vgmstream') {
    // the file (and the others beside it - some formats come in pairs) written to a temp folder vgmstream reads through WASI
    fs.mkdirSync(W.dir, { recursive: true });
    for (const [n, b] of Object.entries(files)) fs.writeFileSync(path.join(W.dir, n.split('/').pop()), Buffer.from(b));
    const E = await load('vgmstream.wasm', { '/w': W.dir }), nm = cstr(E, '/w/' + W.file.split('/').pop());
    if (E.dd_open(nm, W.sub || 0, 2, 10) < 0) throw new Error('vgmstream: ' + readC(E, E.dd_text()));
    const [rate, ch, , , , , play] = readC(E, E.dd_text()).split('|').map(Number);
    total = Math.round(play * RATE / rate); fade = 0;                 // vgmstream already loops twice and fades
    const step = rate / RATE, buf = E.dd_alloc(rate * 2 * Math.max(2, ch) + 16); let carry = new Int16Array(0), pos = 0;
    return stream(k => {
      // read enough source frames for k output frames, resampled (linear) to 44.1 kHz
      const need = Math.ceil(k * step) + 2; let src = carry;
      while ((src.length >> 1) < Math.floor(pos) + need) { const g = E.dd_fill(buf, Math.min(rate, need)); if (g <= 0) break; const raw = new Int16Array(E.memory.buffer.slice(buf, buf + g * 2 * ch)), a = ch === 2 ? raw : new Int16Array(g * 2).map((_, i) => raw[(i >> 1) * ch + (ch > 1 ? i & 1 : 0)]), m = new Int16Array(src.length + a.length); m.set(src); m.set(a, src.length); src = m; }
      const out = new Int16Array(k * 2); let i = 0;
      for (; i < k; i++) { const j = Math.floor(pos), f = pos - j; if ((j + 1) * 2 + 1 >= src.length) break; for (let c = 0; c < 2; c++) out[i * 2 + c] = src[j * 2 + c] + (src[(j + 1) * 2 + c] - src[j * 2 + c]) * f; pos += step; }
      const drop = Math.floor(pos); carry = src.slice(drop * 2); pos -= drop;
      return out.subarray(0, i * 2);
    }, total, fade).finally(() => { try { fs.rmSync(W.dir, { recursive: true, force: true }); } catch {} });
  }
  throw new Error('No engine for ' + W.engine);
})().catch(e => parentPort.postMessage({ error: e.message || String(e) }));

module.exports = { parsePsf, psfChain, tagSecs };
