// Mixtapes: the cassette deck's recorder. The renderer records what it is fed (Opus in WebM, from MediaRecorder) and sends it
// here a second at a time; each side becomes one file while recording. When the tape is taken out, each side is cut at the
// song changes into one file per song (no re-encoding) so the mixtape plays like any other tape, with a track list.
// Also: the list of open applications and the capture of one application's sound on Windows (native/applooper).
const fs = require('fs'), path = require('path');
const { spawn, execFile } = require('child_process');

class Mixtapes {
  constructor({ userData, ffmpeg, resources, appRoot, log }) {
    Object.assign(this, { userData, ffmpeg, resources, appRoot, log: log || (() => {}) });
    this.dir = path.join(userData, 'mixtapes'); fs.mkdirSync(this.dir, { recursive: true });
    this.apps = new Map();
  }
  begin() {
    const id = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
    fs.mkdirSync(path.join(this.dir, id), { recursive: true }); return id;
  }
  file(id, side, take) { return path.join(this.dir, String(id).replace(/[^\w-]/g, ''), `side-${String(side).replace(/[^A-H]/g, 'A')}-${take | 0}.webm`); }
  write(id, side, take, data) { fs.appendFileSync(this.file(id, side, take), Buffer.from(data)); return true; }
  // throw a tape away (recorded nothing worth keeping)
  discard(id) { try { fs.rmSync(path.join(this.dir, String(id).replace(/[^\w-]/g, '')), { recursive: true, force: true }); } catch {} return true; }
  run(args) {
    return new Promise((res, rej) => {
      const c = spawn(this.ffmpeg, ['-v', 'error', '-y', ...args], { windowsHide: true }); let err = '';
      c.stderr.on('data', d => { err += d; }); c.on('error', rej); c.on('close', code => code === 0 ? res() : rej(new Error(err.trim().split('\n').pop() || 'ffmpeg ' + code)));
    });
  }
  // sides: { A: { takes: n, dur, marks: [{ t, title, artist }], first }, B: ... } -> tracks for the album. When adding to a
  // mixtape that already has songs, dur and the marks count from where this session started on the side, and first is the
  // number of songs already on it; the new files get names of their own so the old ones are never overwritten.
  async finish(id, sides) {
    const dir = path.join(this.dir, String(id).replace(/[^\w-]/g, '')), tracks = [], stamp = Date.now().toString(36);
    fs.mkdirSync(dir, { recursive: true });
    for (const side of Object.keys(sides).sort()) {
      const sd = sides[side]; if (!sd || !sd.dur) continue;
      const takes = []; for (let k = 0; k < (sd.takes | 0); k++) { const f = this.file(id, side, k); if (fs.existsSync(f) && fs.statSync(f).size) takes.push(f); }
      if (!takes.length) continue;
      // one file for the side (several takes joined; MediaRecorder files have no index, so this also makes them seekable)
      const whole = path.join(dir, `side-${side}-${stamp}.ogg`);
      if (this.ffmpeg) {
        if (takes.length === 1) await this.run(['-i', takes[0], '-c:a', 'copy', '-f', 'ogg', whole]);
        else { const list = path.join(dir, `side-${side}-${stamp}.txt`); fs.writeFileSync(list, takes.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n')); await this.run(['-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'copy', '-f', 'ogg', whole]); fs.unlinkSync(list); }
      } else fs.copyFileSync(takes[0], whole.replace(/\.ogg$/, '.webm'));
      const src = fs.existsSync(whole) ? whole : whole.replace(/\.ogg$/, '.webm');
      // cut at the song changes
      const marks = (sd.marks && sd.marks.length ? sd.marks : [{ t: 0, title: 'Side ' + side }]).slice().sort((a, b) => a.t - b.t);
      if (marks[0].t > 1) marks.unshift({ t: 0, title: marks[0].title, artist: marks[0].artist }); else marks[0].t = 0;
      const keep = marks.filter((m, i) => i === marks.length - 1 || marks[i + 1].t - m.t >= 2);       // drop blips under 2 s
      for (let i = 0; i < keep.length; i++) {
        const m = keep[i], end = i + 1 < keep.length ? keep[i + 1].t : sd.dur, n = String((sd.first | 0) + i + 1).padStart(2, '0');
        let p = src;
        if (this.ffmpeg && keep.length > 1) {
          p = path.join(dir, `${side}${n}-${stamp}.ogg`);
          await this.run(['-ss', String(m.t), '-to', String(end), '-i', src, '-c:a', 'copy', '-f', 'ogg', p]);
        }
        tracks.push({ title: m.title || `Side ${side} ${n}`, artist: m.artist || '', duration: Math.max(0.5, end - m.t), side, path: p });
      }
      if (this.ffmpeg && keep.length > 1) try { fs.unlinkSync(src); } catch {}
      for (const f of takes) try { fs.unlinkSync(f); } catch {}
    }
    return { dir, tracks };
  }

  // ---- AUX > Application (Windows: native/applooper)
  helper() {
    if (process.platform !== 'win32') return null;
    const c = [this.resources && path.join(this.resources, 'applooper', 'applooper.exe'), path.join(this.appRoot, 'native', 'applooper', 'applooper.exe')].filter(Boolean);
    return c.find(f => fs.existsSync(f)) || null;
  }
  appSupport() { return { platform: process.platform, apps: !!this.helper() }; }
  listApps() {
    const h = this.helper(); if (!h) return Promise.resolve([]);
    return new Promise((res, rej) => execFile(h, ['list'], { windowsHide: true, maxBuffer: 4e6 }, (e, out) => {
      if (e) return rej(e);
      try { res(JSON.parse(out).filter(a => !/^(digi-deck|electron|explorer|textinputhost|applicationframehost|systemsettings|searchhost|shellexperiencehost|startmenuexperiencehost)\.exe$/i.test(a.name)).sort((a, b) => (b.audio - a.audio) || a.name.localeCompare(b.name))); } catch (x) { rej(x); }
    }));
  }
  // start capturing one application: PCM chunks go to onData; returns a stop function
  captureApp(pid, onData, onEnd) {
    const h = this.helper(); if (!h) throw new Error('Recording one application needs Windows 10 (2004) or later');
    const p = spawn(h, ['capture', String(pid | 0)], { windowsHide: true });
    let err = '';
    p.stdout.on('data', onData); p.stderr.on('data', d => { err += d; });
    p.on('close', code => { onEnd(code ? (err.trim().split('\n').pop() || 'stopped ' + code) : null); });
    return () => { try { p.stdin.end(); } catch {} setTimeout(() => { try { p.kill(); } catch {} }, 800); };
  }
}
module.exports = { Mixtapes };
