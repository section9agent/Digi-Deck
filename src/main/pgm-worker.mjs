// IGS PGM sound thread: runs Digi-Deck's own PGM sound core (pgm-core.mjs) from a game's capture (pgm.js).
//  mode 'scan': each captured code is played for a few seconds to tell music from sound effects
//  mode 'play': one code is played and written to a 48 kHz WAV as it is made (the player starts straight away)
import fs from 'fs';
import { createRequire } from 'module';
import { parentPort, workerData } from 'worker_threads';
import { PgmSound } from './pgm-core.mjs';
const require = createRequire(import.meta.url);
const P = require('./pgm.js');

const OUT_RATE = 48000;
const tick = () => new Promise(r => setImmediate(r));

// the board as the sound test left it, ready for a code: the copied RAM, then what the game sent before the test began
async function boot(cap, zips) {
  const rom = P.buildRom(cap.layout, zips);
  const b = new PgmSound(Buffer.from(cap.ram, 'base64'), rom);
  let end = 0.3;
  for (const e of cap.preamble) { if (e[0] < 0.01) continue; queue(b, e, e[0]); end = Math.max(end, e[0] + (cap.kind === 'banks' ? 3 : 0.3)); }   // a freshly started driver needs a moment before it takes commands
  if (cap.cut) end = Math.max(end, cap.cut + 0.5);       // up to where the game first loaded music (sounds it made before then have ended)
  while (b.time < end) { b.render(Math.round(b.ics.rate * 0.5)); await tick(); }
  return b;
}
function queue(b, e, t) { if (e[1] === 'm') b.at(t, e[2], e[3]); else if (e[1] === 'z') b.at(t, 'z', e[2]); else b.at(t, 'blk', Buffer.from(e[3], 'hex'), e[2]); }
let CAP = null;
function start(b, track) { const t0 = b.time + 0.05; for (const e of P.eventsFor(CAP, track)) queue(b, e, t0 + e[0]); }
const rms = f => { let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i]; return Math.sqrt(s / Math.max(1, f.length)); };
const peakOf = f => { let p = 0; for (let i = 0; i < f.length; i++) { const x = Math.abs(f[i]); if (x > p) p = x; } return p; };

async function scan({ cap, zips, codes, secs = 12 }) {
  const b = await boot(cap, zips), base = b.save(), out = [];
  const want = codes ? cap.tracks.filter(t => codes.includes(t.code)) : cap.tracks;
  for (let i = 0; i < want.length; i++) {
    const tr = want[i]; b.restore(base); b.activity(); start(b, tr);
    const r = { code: tr.code, peak: 0, sounding: 0, last: 0, keyons: 0, upload: P.eventsFor(CAP, tr).filter(e => e[1] === 'r').reduce((n, e) => n + e[3].length / 2, 0) };
    let quiet = 0;
    for (let s = 0; s < secs * 2; s++) {
      const f = b.render(Math.round(b.ics.rate / 2)), lv = rms(f), a = b.activity();
      r.peak = Math.max(r.peak, peakOf(f)); r.keyons += a.keyons;
      if (lv > 0.003) { r.sounding += 0.5; r.last = (s + 1) / 2; quiet = 0; } else if (++quiet >= 6 && s >= 5) break;     // 3 s of nothing: it has ended
      await tick();
    }
    out.push(r);
    parentPort.postMessage({ progress: i + 1, total: want.length });
  }
  return out;
}

async function play({ cap, zips, code, seconds, out, gain = 1 }) {
  const tr = cap.tracks.find(t => t.code === code); if (!tr) throw new Error('That code is not in the capture');
  const b = await boot(cap, zips); start(b, tr);
  const IN = b.ics.rate, frames = Math.ceil(OUT_RATE * seconds), fadeLen = Math.min(8, seconds / 4) * OUT_RATE, fd = fs.openSync(out, 'w');
  const h = Buffer.alloc(44), data = frames * 4;
  h.write('RIFF', 0); h.writeUInt32LE(36 + data, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(OUT_RATE, 24); h.writeUInt32LE(OUT_RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data, 40);
  fs.writeSync(fd, h);
  let done = 0, pos = 0, buf = new Float32Array(0), heard = 0, quiet = 0;
  const step = IN / OUT_RATE;
  try {
    while (done < frames) {
      // a quarter second more from the core, resampled (linear) to 48 kHz
      const f = b.render(Math.round(IN / 4)), keep = Math.floor(pos), nb = new Float32Array(buf.length - keep * 2 + f.length);
      nb.set(buf.subarray(keep * 2)); nb.set(f, buf.length - keep * 2); buf = nb; pos -= keep;
      const lv = rms(f); if (lv > 0.003) { heard += 0.25; quiet = 0; } else quiet += 0.25;
      const o = []; const n = buf.length / 2;
      while (pos + 1 < n && done + o.length / 2 < frames) {
        const i = Math.floor(pos), fr = pos - i, k = done + o.length / 2, g = gain * (k >= frames - fadeLen ? (frames - k) / fadeLen : 1);
        o.push((buf[i * 2] + (buf[i * 2 + 2] - buf[i * 2]) * fr) * g, (buf[i * 2 + 1] + (buf[i * 2 + 3] - buf[i * 2 + 1]) * fr) * g);
        pos += step;
      }
      const ob = Buffer.alloc(o.length * 2); for (let j = 0; j < o.length; j++) ob.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(o[j] * 32767))), j * 2);
      fs.writeSync(fd, ob); done += o.length / 2;
      parentPort.postMessage({ bytes: 44 + done * 4 });
      // a piece that has ended (silent for 3 s after it played) stops here instead of running on in silence
      if (heard >= 2 && quiet >= 3) break;
      await tick();
    }
  } finally { fs.closeSync(fd); }
}

(async () => {
  const w = workerData, cap = CAP = P.loadCapture(w.capture);
  if (w.mode === 'scan') parentPort.postMessage({ done: true, results: await scan({ cap, zips: w.zips, codes: w.codes, secs: w.secs }) });
  else { await play({ cap, zips: w.zips, code: w.code, seconds: w.seconds, out: w.out, gain: w.gain }); parentPort.postMessage({ done: true }); }
})().catch(e => parentPort.postMessage({ error: e.message || String(e) }));
