// DSF renderer thread: runs Highly Theoretical's Dreamcast sound core (native/ht, built to WebAssembly) on the programs of
// one DSF file and writes 44.1 kHz stereo to a WAV file a second at a time (header first, with the final length), so the
// player can start straight away. The last 'fade' seconds fade out, as the file's tags ask.
const fs = require('fs'), path = require('path');
const { parentPort, workerData } = require('worker_threads');
const { WASI } = require('wasi');
const RATE = 44100;
(async () => {
  const { programs, out, seconds, fade, wasm } = workerData;
  const wasi = new WASI({ version: 'preview1', args: [], env: {} });
  const mod = await WebAssembly.compile(fs.readFileSync(wasm));
  const inst = await WebAssembly.instantiate(mod, { wasi_snapshot_preview1: wasi.wasiImport });
  wasi.initialize(inst);
  const X = inst.exports, mem = () => new Uint8Array(X.memory.buffer);
  if (X.ht_open() !== 0) throw new Error('The Dreamcast sound core did not start');
  for (const p of programs) {
    const b = Buffer.from(p), ptr = X.ht_alloc(b.length); mem().set(b, ptr);
    const r = X.ht_upload(ptr, b.length); X.ht_free(ptr); if (r) throw new Error('A program in the DSF file could not be loaded');
  }
  // the core makes 44.1 kHz; the arcade player runs at 48 kHz, so it is resampled (linear) on the way out
  const OUT_RATE = 48000, frames = Math.ceil(OUT_RATE * seconds), fd = fs.openSync(out, 'w'), h = Buffer.alloc(44), data = frames * 4;
  h.write('RIFF', 0); h.writeUInt32LE(36 + data, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(OUT_RATE, 24); h.writeUInt32LE(OUT_RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data, 40);
  fs.writeSync(fd, h);
  const SEC = RATE, bufp = X.ht_alloc((SEC + 4) * 4), fadeFrom = Math.max(0, frames - Math.round(fade * OUT_RATE)), step = RATE / OUT_RATE;
  let done = 0, inL = new Float32Array(0), inR = new Float32Array(0), pos = 0;      // pos: position in the input, in input frames
  try {
    while (done < frames) {
      // one more second of input, appended to what is left over
      const got = X.ht_render(bufp, SEC); if (got < 0) throw new Error('The Dreamcast sound core stopped (' + got + ')');
      const pcm = new Int16Array(X.memory.buffer, bufp, got * 2), keep = Math.floor(pos);
      const L = new Float32Array(inL.length - keep + got), R = new Float32Array(L.length);
      L.set(inL.subarray(keep)); R.set(inR.subarray(keep));
      for (let i = 0; i < got; i++) { L[inL.length - keep + i] = pcm[i * 2]; R[inR.length - keep + i] = pcm[i * 2 + 1]; }
      inL = L; inR = R; pos -= keep;
      const outb = []; let k = 0;
      while (pos + 1 < inL.length && done + k < frames) {
        const i = Math.floor(pos), f = pos - i, g = done + k >= fadeFrom ? 1 - (done + k - fadeFrom) / Math.max(1, frames - fadeFrom) : 1;
        outb.push(Math.round((inL[i] + (inL[i + 1] - inL[i]) * f) * g * 0.85), Math.round((inR[i] + (inR[i + 1] - inR[i]) * f) * g * 0.85));
        pos += step; k++;
      }
      const b = Buffer.alloc(k * 4); for (let j = 0; j < k * 2; j++) b.writeInt16LE(Math.max(-32768, Math.min(32767, outb[j])), j * 2);
      fs.writeSync(fd, b); done += k;
      parentPort.postMessage({ bytes: 44 + done * 4, total: 44 + data });
      await new Promise(r => setImmediate(r));
    }
  } finally { fs.closeSync(fd); }
  parentPort.postMessage({ done: true });
})().catch(e => parentPort.postMessage({ error: e.message || String(e) }));
