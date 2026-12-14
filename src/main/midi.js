// MIDI files (the floppy deck). Standard MIDI Files are played through SpessaSynth, a SoundFont synthesizer that understands
// Roland GS (the MT-90s's sound map), using GeneralUser GS (a free GS SoundFont, bundled) or a SoundFont the user picks.
// Each song is rendered to a WAV file in a cache by a worker thread; the player streams it from the first second while the
// rest is still being made, so a song starts at once and can then be seeked, paused and shown like any other track.
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const { Worker } = require('worker_threads');

// .hmp / .hmq: HMI's MIDI (Descent and other DOS games), turned into a Standard MIDI File on the way in (hmp.js)
const MIDI_EXT = new Set(['.mid', '.midi', '.kar', '.rmi', '.smf', '.hmp', '.hmq']);
const hmp = require('./hmp');
const midiBytes = async file => { const b = await fs.promises.readFile(file); return hmp.isHmp(file) ? hmp.toSmf(b) : b; };
const isMidi = p => MIDI_EXT.has(path.extname(String(p)).toLowerCase());
const TAIL = 2.5;                                   // seconds of release / reverb kept after the last note (same as the worker)
const CACHE_MAX = 1.5e9;                            // bytes of rendered songs kept

let core = null;
const loadCore = async () => core || (core = await import('spessasynth_core'));
const ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const dec = d => { try { return new TextDecoder('shift_jis').decode(d); } catch { return Buffer.from(d).toString('latin1'); } };
const text = d => {
  const b = Buffer.from(d); // plain ASCII / Latin-1 text unless it has Shift-JIS lead bytes (common on Japanese GS disks)
  return (/[\x81-\x9f\xe0-\xef][\x40-\xfc]/.test(b.toString('latin1')) ? dec(d) : b.toString('latin1')).replace(/\0/g, '').trim();
};

class Midi {
  constructor({ userData, appRoot, resources, getSettings, log }) {
    Object.assign(this, { userData, appRoot, resources, getSettings: getSettings || (() => ({})), log: log || (() => {}) });
    this.dir = path.join(userData, 'midi-cache'); fs.mkdirSync(this.dir, { recursive: true });
    this.jobs = new Map(); this.worker = null; this.nextId = 1;
    for (const f of fs.readdirSync(this.dir)) if (/\.part$/.test(f)) { try { fs.unlinkSync(path.join(this.dir, f)); } catch {} }
    setTimeout(() => this.trim(), 20000).unref?.();
  }

  // ---- the SoundFont: the user's own, or the bundled GeneralUser GS
  bundledFont() {
    const c = [this.resources && path.join(this.resources, 'midi', 'GeneralUser-GS.sf2'), path.join(this.appRoot, 'assets', 'midi', 'GeneralUser-GS.sf2')].filter(Boolean);
    return c.find(f => fs.existsSync(f)) || c[c.length - 1];
  }
  font() {
    const s = this.getSettings() || {}, f = s.midiSoundfont;
    if (f && fs.existsSync(f)) return f;
    return this.bundledFont();
  }
  fontInfo() {
    const f = this.font(), own = f !== this.bundledFont();
    return { path: f, own, name: own ? path.basename(f) : 'GeneralUser GS (bundled)' };
  }

  // ---- reading the file: title, length, and what the display needs
  async parse(file) {
    const { BasicMIDI } = await loadCore();
    return BasicMIDI.fromArrayBuffer(ab(await midiBytes(file)));
  }
  // title and length for the library scan
  async tags(file) {
    const t = { title: path.basename(file, path.extname(file)), duration: 0, artist: '', copyright: '' };
    try {
      const m = await this.parse(file);
      t.duration = Math.round((m.duration + TAIL) * 100) / 100;
      const nm = m.getName && m.getName();
      if (nm && nm.trim() && !/^(untitled|track ?\d*|sequence|seq-?\d*)$/i.test(nm.trim())) t.title = text(Buffer.from(nm, 'latin1')).slice(0, 80) || t.title;
      for (const e of m.tracks[0]?.events || []) if (e.statusByte === 0x02 && !t.copyright) t.copyright = text(e.data).slice(0, 80);
    } catch (e) { this.log('midi: unreadable', file, e.message); }
    return t;
  }
  // everything the MT-90s style display shows: notes per part (for the level meters), the programs, the beat / bar map,
  // tempo changes and the lyrics, all in seconds
  async display(file) {
    const m = await this.parse(file), s = t => Math.round(m.midiTicksToSeconds(t) * 1000) / 1000;
    const notes = [], programs = [], lyrics = [], texts = [];
    let sig = [4, 4], sigs = [[-1, 4, 4]];
    const ev = [];
    m.tracks.forEach((tr, ti) => { for (const e of tr.events) ev.push([e.ticks, ti, e]); });
    ev.sort((a, b) => a[0] - b[0]);
    for (const [tk, ti, e] of ev) {
      const st = e.statusByte;
      if (st >= 0x80 && st < 0xf0) {
        const kind = st & 0xf0, ch = st & 0x0f;
        if (kind === 0x90 && e.data[1] > 0) notes.push(s(tk), ch & 15, e.data[1]);
        else if (kind === 0xc0) programs.push(s(tk), ch & 15, e.data[0]);
      } else if (st === 0x58 && e.data.length >= 2) sigs.push([tk, e.data[0], 2 ** e.data[1]]);
      else if (st === 0x05) { const x = text(e.data); if (x) lyrics.push([s(tk), x]); }
      else if (st === 0x01 && ti > 0) { const x = text(e.data); if (x && !/^@/.test(x)) texts.push([s(tk), x]); }
    }
    // bars and beats, following the time signature changes
    const beats = [], tpq = m.timeDivision, end = m.lastVoiceEventTick;
    sigs.sort((a, b) => a[0] - b[0]); if (sigs.length > 1 && sigs[1][0] === 0) sigs.shift(); sigs[0][0] = 0;
    let tk = 0, bar = 1, si = 0;
    while (tk <= end && beats.length < 20000) {
      while (si + 1 < sigs.length && sigs[si + 1][0] <= tk) si++;
      sig = sigs[si];
      const step = tpq * 4 / sig[2];
      for (let b = 1; b <= sig[1]; b++) { beats.push(s(tk), bar, b); tk += step; }
      bar++;
    }
    const tempos = [...m.tempoChanges].reverse().map(t => [s(t.ticks), Math.round(t.tempo * 10) / 10]);
    // karaoke (.kar) files keep their words as text events instead of lyric events
    const words = lyrics.length ? lyrics : texts;
    return {
      title: (await this.tags(file)).title, duration: m.duration + TAIL,
      notes, programs, beats, tempos, sigs: sigs.map(x => [s(x[0]), x[1], x[2]]), lyrics: words.slice(0, 4000),
      drums: [9], font: this.fontInfo().name
    };
  }

  // ---- rendering
  key(file, st) { return crypto.createHash('sha1').update([file, st.size, st.mtimeMs, this.font(), 'v1'].join('|')).digest('hex'); }
  ensureWorker() {
    if (this.worker) return this.worker;
    const w = new Worker(path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), 'midi-worker.mjs'));
    w.on('message', m => {
      const j = [...this.jobs.values()].find(x => x.id === m.id); if (!j) return;
      if (m.bytes) { j.bytes = m.bytes; j.total = m.total; j.wake(); }
      if (m.done) { j.bytes = j.total = m.total; j.complete = true; try { fs.renameSync(j.part, j.file); } catch (e) { this.log('midi: cache', e.message); } j.wake(); this.jobs.delete(j.key); j.resolve(j.file); }
      if (m.error || m.cancelled) { j.failed = m.error || 'cancelled'; j.wake(); this.jobs.delete(j.key); try { fs.unlinkSync(j.part); } catch {} j.resolve(null); if (m.error) this.log('midi: render failed', j.src, m.error); }
    });
    w.on('error', e => { this.log('midi: worker', e.message); for (const j of this.jobs.values()) { j.failed = e.message; j.wake(); j.resolve(null); } this.jobs.clear(); this.worker = null; });
    w.on('exit', () => { this.worker = null; });
    return (this.worker = w);
  }
  // the rendered WAV for a MIDI file: { file, complete } now, or a job that is filling it
  async open(file) {
    const st = await fs.promises.stat(file), key = this.key(file, st), out = path.join(this.dir, key + '.wav');
    if (fs.existsSync(out)) { const now = new Date(); fs.utimes(out, now, now, () => {}); return { file: out, complete: true }; }
    if (this.jobs.has(key)) return this.jobs.get(key);
    // only one song is made at a time: an unfinished one that is no longer wanted is stopped
    for (const j of this.jobs.values()) this.worker && this.worker.postMessage({ cmd: 'cancel', id: j.id });
    const m = await this.parse(file), total = 44 + Math.ceil(44100 * (m.duration + TAIL)) * 4;
    const j = { id: this.nextId++, key, src: file, file: out, part: out + '.part', bytes: 0, total, complete: false, waiters: [] };
    j.wake = () => { const w = j.waiters; j.waiters = []; w.forEach(f => f()); };
    j.wait = () => new Promise(r => { j.waiters.push(r); setTimeout(r, 2000); });
    j.done = new Promise(r => { j.resolve = r; });
    this.jobs.set(key, j);
    // an HMP is converted once, and the synthesizer reads the converted file
    let mid = file; if (hmp.isHmp(file)) { mid = path.join(this.dir, key + '.mid'); await fs.promises.writeFile(mid, await midiBytes(file)); }
    this.ensureWorker().postMessage({ cmd: 'render', id: j.id, mid, out: j.part, sf: this.font() });
    return j;
  }
  // a Response for the player's request (byte ranges are answered as the song is made)
  async response(file, range, headers) {
    const j = await this.open(file);
    if (j.complete) return { file: j.file };
    const { Readable } = require('stream'), size = j.total;
    const m = /bytes=(\d*)-(\d*)/.exec(range || '');
    let a = 0, b = size - 1;
    if (m) { a = m[1] === '' ? Math.max(0, size - parseInt(m[2], 10)) : parseInt(m[1], 10); b = m[1] === '' || m[2] === '' ? size - 1 : Math.min(parseInt(m[2], 10), size - 1); }
    if (a >= size || a > b) return { response: new Response('range', { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } }) };
    let pos = a, fd = null;
    const src = file, self = this;
    const stream = new Readable({
      async read() {
        try {
          while (pos <= b) {
            const have = (j.complete ? j.total : j.bytes) - 1;
            if (j.failed) { this.destroy(new Error(j.failed)); return; }
            if (have >= pos) {
              if (fd === null) fd = await fs.promises.open(j.complete ? j.file : j.part, 'r');
              const n = Math.min(b, have) - pos + 1, buf = Buffer.alloc(Math.min(n, 256 * 1024));
              const { bytesRead } = await fd.read(buf, 0, buf.length, pos);
              if (!bytesRead) { await j.wait(); continue; }
              pos += bytesRead; this.push(buf.subarray(0, bytesRead)); return;
            }
            await j.wait();
          }
          if (fd) { await fd.close().catch(() => {}); fd = null; } this.push(null);
        } catch (e) {
          // the part file was renamed to the finished cache while it was being read: carry on from that
          if (e.code === 'ENOENT' && fd === null && j.complete) { return this._read(); }
          self.log('midi: stream', src, e.message); this.destroy(e);
        }
      },
      destroy(err, cb) { if (fd) fd.close().catch(() => {}); cb(err); }
    });
    const h = { ...headers, 'Content-Type': 'audio/wav', 'Content-Length': String(b - a + 1) };
    if (m) return { response: new Response(Readable.toWeb(stream), { status: 206, headers: { ...h, 'Content-Range': `bytes ${a}-${b}/${size}` } }) };
    return { response: new Response(Readable.toWeb(stream), { status: 200, headers: h }) };
  }
  // keep the cache under its size limit (least recently played first)
  trim() {
    try {
      const fl = fs.readdirSync(this.dir).filter(f => /\.wav$/.test(f)).map(f => { const p = path.join(this.dir, f), st = fs.statSync(p); return { p, size: st.size, t: st.mtimeMs }; }).sort((a, b) => b.t - a.t);
      let tot = 0; for (const f of fl) { tot += f.size; if (tot > CACHE_MAX) fs.unlinkSync(f.p); }
    } catch (e) { this.log('midi: trim', e.message); }
  }
  clearCache() { for (const f of fs.readdirSync(this.dir)) { try { fs.unlinkSync(path.join(this.dir, f)); } catch {} } }
  stop() { if (this.worker) { this.worker.terminate(); this.worker = null; } }
}

// the one the app uses (set by main.js), so the library scan can read MIDI titles and lengths
const shared = { midi: null };
module.exports = { Midi, isMidi, MIDI_EXT, shared };
