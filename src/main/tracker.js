// Tracker modules and PC music (the floppy deck). Played by tracker-worker.mjs - libopenmpt, libxmp, HivelyTracker and AdPlug,
// all WebAssembly. Like MIDI, each song is rendered to a WAV in a cache while the player streams it from the first second; the
// tracker screen's data (patterns, order list, a timeline of the rows) is made once per song and kept beside it.
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const { Worker } = require('worker_threads');
const { Midi } = require('./midi');

// everything the engines read: the trackers, PC AdLib music, and VGM / VGZ for the floppy deck (MIDI and HMP are the MIDI player's)
const TRACKER_EXT = new Set(('mod mptm s3m xm it 667 669 amf ams c67 cba dbm digi dmf dsm dsym dtm etx far fc fc13 fc14 fmt fst ftm imf ims ice j2b ' +
  'm15 mdl med mms mt2 mtm nst okt plm psm pt36 ptm puma rtm sfx sfx2 smod st26 stk stm stx stp symmod tcb gmc gtk gt2 ult unic wow xmf gdm mo3 oxm umx ' +
  'fnk liq stim ahx thx hvl ' +
  'a2m a2t adl amd bam bmf cff cmf d00 dfm dmo dro dtm got ha2 hsc hsp hsq sqx sdb agd jbm ksm laa lds mad mdi mkj msc mtk mtr mus pis plx rac rad raw rix rol ' +
  'sa2 sat sci sng sop xad xms xsm wlf adlib vgm vgz').split(' ').map(e => '.' + e));
// Amiga-style names put the format first: mod.songname, fnk.tune, stim.song, ahx.title
const PREFIX = /^(mod|fnk|liq|stim|ahx|thx|hvl|med|okt|xm|s3m|it|669|mtm|ptm|ult|far|dmf|psm|gdm|mdl|rtm|stm|stx)\.[^.]+$/i;
// one song of a module with several in it is "file.mo3#3": the real file, plus libopenmpt's sub-song number
const SUB = /#(\d+)$/;
const realPath = p => String(p).replace(SUB, '');
const isTracker = p => { const b = path.basename(realPath(p)); return TRACKER_EXT.has(path.extname(b).toLowerCase()) || PREFIX.test(b); };
const VERSION = 'v2';

class Tracker {
  constructor({ userData, log }) {
    this.log = log || (() => {});
    this.dir = path.join(userData, 'tracker-cache'); fs.mkdirSync(this.dir, { recursive: true });
    this.jobs = new Map(); this.worker = null; this.nextId = 1; this.calls = new Map(); this.infos = new Map();
    for (const f of fs.readdirSync(this.dir)) if (/\.part$/.test(f)) { try { fs.unlinkSync(path.join(this.dir, f)); } catch {} }
    setTimeout(() => this.trim(), 25000).unref?.();
  }
  ensureWorker() {
    if (this.worker) return this.worker;
    const w = new Worker(path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), 'tracker-worker.mjs'));
    w.on('message', m => {
      const c = this.calls.get(m.id);
      if (c) { this.calls.delete(m.id); return m.error ? c.reject(new Error(m.error)) : c.resolve(m.result); }
      const j = [...this.jobs.values()].find(x => x.id === m.id); if (!j) return;
      if (m.bytes) { j.bytes = m.bytes; j.total = m.total; j.wake(); }
      if (m.done) { j.bytes = j.total = m.total; j.complete = true; try { fs.renameSync(j.part, j.file); } catch (e) { this.log('tracker: cache', e.message); } j.wake(); this.jobs.delete(j.key); j.resolve(j.file); }
      if (m.error || m.cancelled) { j.failed = m.error || 'cancelled'; j.wake(); this.jobs.delete(j.key); try { fs.unlinkSync(j.part); } catch {} j.resolve(null); if (m.error) this.log('tracker: render failed', j.src, m.error); }
    });
    w.on('error', e => { this.log('tracker: worker', e.message); for (const c of this.calls.values()) c.reject(e); this.calls.clear(); for (const j of this.jobs.values()) { j.failed = e.message; j.wake(); j.resolve(null); } this.jobs.clear(); this.worker = null; });
    w.on('exit', () => { this.worker = null; });
    return (this.worker = w);
  }
  call(cmd, args) { const id = this.nextId++; return new Promise((resolve, reject) => { this.calls.set(id, { resolve, reject }); this.ensureWorker().postMessage({ cmd, id, ...args }); }); }
  key(file, st) { return crypto.createHash('sha1').update([file, st.size, st.mtimeMs, VERSION].join('|')).digest('hex'); }

  // title, format and length (kept for the session)
  async info(file) {
    const st = await fs.promises.stat(realPath(file)), k = this.key(file, st);
    if (this.infos.has(k)) return this.infos.get(k);
    const p = this.call('info', { file }); this.infos.set(k, p);
    try { return await p; } catch (e) { this.infos.delete(k); throw e; }
  }
  async tags(file) {
    const b = path.basename(realPath(file));
    const t = { title: b.replace(PREFIX.test(b) ? /^[^.]+\./ : /\.[^.]+$/, ''), duration: 0, artist: '' };
    try {
      const i = await this.info(file); if (i.title && i.title.trim()) t.title = i.title.trim().slice(0, 80); t.duration = Math.round(i.duration * 100) / 100; t.artist = i.author || ''; t.format = i.format;
      // several songs in one file: each becomes its own track ("file.mo3#2"). Near-silent stubs a game uses as a "stop" song
      // (often the first one, a second or two long) are left out, and so is the whole file when every song is one of those
      if (i.subsongs) {
        const subs = i.subsongs.filter(x => x.duration >= 3);
        t.subs = subs.map((x, k) => ({ path: realPath(file) + '#' + x.sub, title: x.name ? x.name.slice(0, 80) : `${t.title} - song ${k + 1}`, duration: Math.round(x.duration * 100) / 100 }));
      }
    } catch (e) { this.log('tracker: unreadable', file, e.message); }
    return t;
  }
  // the tracker screen's data, cached as JSON beside the audio
  async display(file) {
    const st = await fs.promises.stat(realPath(file)), out = path.join(this.dir, this.key(file, st) + '.json');
    try { return JSON.parse(await fs.promises.readFile(out, 'utf8'), reviver); } catch {}
    const d = await this.call('display', { file });
    fs.promises.writeFile(out, JSON.stringify(d, (k, v) => ArrayBuffer.isView(v) ? { $t: v.constructor.name, d: Array.from(v) } : v)).catch(() => {});
    return d;
  }
  // the rendered WAV: { file, complete } now, or a job that is filling it
  async open(file) {
    const st = await fs.promises.stat(realPath(file)), key = this.key(file, st), out = path.join(this.dir, key + '.wav');
    if (fs.existsSync(out)) { const now = new Date(); fs.utimes(out, now, now, () => {}); return { file: out, complete: true }; }
    if (this.jobs.has(key)) return this.jobs.get(key);
    for (const j of this.jobs.values()) this.worker && this.worker.postMessage({ cmd: 'cancel', id: j.id });
    const info = await this.info(file), total = 44 + Math.ceil(44100 * (info.duration + 0.5)) * 4;
    const j = { id: this.nextId++, key, src: file, file: out, part: out + '.part', bytes: 0, total, complete: false, waiters: [] };
    j.wake = () => { const w = j.waiters; j.waiters = []; w.forEach(f => f()); };
    j.wait = () => new Promise(r => { j.waiters.push(r); setTimeout(r, 2000); });
    j.done = new Promise(r => { j.resolve = r; });
    this.jobs.set(key, j);
    this.ensureWorker().postMessage({ cmd: 'render', id: j.id, file, out: j.part, duration: info.duration, fade: info.fade || 0 });
    return j;
  }
  stop() { if (this.worker) { this.worker.terminate(); this.worker = null; } }
}
// the byte-range streaming, cache trimming and clearing are the MIDI player's
for (const m of ['response', 'trim', 'clearCache']) Tracker.prototype[m] = Midi.prototype[m];

const TYPED = { Float32Array, Int16Array, Uint8Array, Int32Array };
const reviver = (k, v) => v && v.$t && TYPED[v.$t] ? TYPED[v.$t].from(v.d) : v;

const shared = { tracker: null };
module.exports = { Tracker, isTracker, realPath, TRACKER_EXT, shared };
