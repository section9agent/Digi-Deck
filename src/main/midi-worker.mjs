// MIDI renderer thread: plays a Standard MIDI File through SpessaSynth (a SoundFont / GS synthesizer) and writes it as a
// 16-bit WAV file, a second at a time. The WAV header is written first with the final length, so the player can start
// streaming the file while the rest is still being made (rendering runs about 20x faster than real time).
import fs from 'node:fs';
import { parentPort } from 'node:worker_threads';
import { BasicMIDI, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer } from 'spessasynth_core';

const RATE = 44100, BLOCK = 128, TAIL = 2.5;
let bank = null, bankPath = '';
const cancelled = new Set();

const ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
function header(frames) {
  const h = Buffer.alloc(44), data = frames * 4;
  h.write('RIFF', 0); h.writeUInt32LE(36 + data, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data, 40); return h;
}
// a fixed output level with a soft limiter above it (the length is known up front, so the song can't be normalised after the fact)
const GAIN = 0.72, KNEE = 0.8;
const shape = v => { v *= GAIN; const a = Math.abs(v); if (a <= KNEE) return v; const s = KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)); return v < 0 ? -s : s; };

async function render({ id, mid, out, sf, reverb }) {
  if (!bank || bankPath !== sf) { bank = SoundBankLoader.fromArrayBuffer(ab(fs.readFileSync(sf))); bankPath = sf; }
  const midi = BasicMIDI.fromArrayBuffer(ab(fs.readFileSync(mid)));
  const synth = new SpessaSynthProcessor(RATE, { eventsEnabled: false });
  synth.soundBankManager.addSoundBank(bank, 'main');
  await synth.ready;
  try { synth.setSystemParameter('autoAllocateVoices', false); } catch {}
  try { synth.setSystemParameter('voiceCap', 64); } catch {}          // the MT-90s has 64 voices
  const seq = new SpessaSynthSequencer(synth);
  seq.loadNewSongList([midi]); seq.loop = false; seq.play();
  const frames = Math.ceil(RATE * (midi.duration + TAIL));
  const fd = fs.openSync(out, 'w');
  try {
    fs.writeSync(fd, header(frames));
    const SEC = RATE, L = new Float32Array(SEC), R = new Float32Array(SEC), pcm = Buffer.alloc(SEC * 4);
    let done = 0;
    while (done < frames) {
      if (cancelled.has(id)) { cancelled.delete(id); parentPort.postMessage({ id, cancelled: true }); return; }
      const n = Math.min(SEC, frames - done); L.fill(0); R.fill(0);
      for (let f = 0; f < n; f += BLOCK) { seq.processTick(); synth.process(L, R, f, Math.min(BLOCK, n - f)); }
      for (let i = 0; i < n; i++) {
        pcm.writeInt16LE(Math.round(shape(L[i]) * 32767), i * 4);
        pcm.writeInt16LE(Math.round(shape(R[i]) * 32767), i * 4 + 2);
      }
      fs.writeSync(fd, pcm, 0, n * 4); done += n;
      parentPort.postMessage({ id, bytes: 44 + done * 4, total: 44 + frames * 4 });
      await new Promise(r => setImmediate(r));      // let cancel messages in
    }
  } finally { fs.closeSync(fd); }
  parentPort.postMessage({ id, done: true, total: 44 + frames * 4 });
}

let chain = Promise.resolve();
parentPort.on('message', m => {
  if (m.cmd === 'cancel') { cancelled.add(m.id); return; }
  if (m.cmd === 'render') chain = chain.then(() => render(m)).catch(e => parentPort.postMessage({ id: m.id, error: e.message || String(e) }));
});
