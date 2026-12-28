// Pictures and gameplay videos for a whole shelf of games: what the console shelves' jobs and the arcade's share. ScreenScraper is
// asked one thing at a time (by all the jobs together, when several are going) and given a rest when it says so; YouTube is searched and fetched with yt-dlp; and of every video it is
// the smallest version that's taken.
const fs = require('fs');
const path = require('path');

let line = Promise.resolve();
const inTurn = fn => { const r = line.then(fn); line = r.catch(() => {}); return r; };

class Fetcher {
  constructor({ SS = require('./ssart'), V = require('./videosearch'), cred = {}, say = () => {}, log = () => {}, isCancelled = () => false, pace = 1000, web = true, ffmpeg, ytdlpPath } = {}) {
    Object.assign(this, { SS, V, cred, say, log, isCancelled, pace, web, ffmpeg, ytdlpPath });
    this.ssOn = SS.available(cred); this.ssBad = 0; this.ytBad = 0; this.yt = null;
    this.note = '';            // why the whole job had to stop (ScreenScraper turned it away, no room left)
    this.webNote = '';         // why YouTube was given up on along the way
    this.adbOn = false; this.adbBad = 0; this.adbNote = '';      // Arcade Database (the arcade's jobs switch it on), and why it was given up on
  }
  // Arcade Database: what `fn` gets from it (null: it has nothing), or undefined when it couldn't be asked. Turned away, or no answer three
  // times in a row, and it's left alone for the rest of the job
  async adb(fn, title) {
    if (!this.adbOn || this.isCancelled()) return undefined;
    try { const r = await fn(); this.adbBad = 0; return r; }
    catch (e) {
      if (this.isCancelled()) return undefined; this.log('fetch: arcade database', title, e.message);
      if (e.status === 403 || e.status === 429 || e.status === 503 || ++this.adbBad >= 3) { this.adbOn = false; this.adbNote = `Arcade Database stopped answering (${e.message}), so after that games were only looked for in the other places.`; }
      return undefined;
    }
  }
  // its short clip of a game
  async adbClip(url, inTurn, title) {
    const what = 'Downloading its video from Arcade Database'; this.say(what);
    const got = await this.adb(() => inTurn(() => this.take(d => this.V.clipGet({ url, ext: '.mp4' }, d, { ffmpeg: this.ffmpeg, isCancelled: this.isCancelled, onProgress: this.bar(what) }))), title); return got ? { ...got, from: 'adb' } : null;
  }
  async sleep(ms) { for (let w = 0; w < ms && !this.isCancelled(); w += 200) await new Promise(r => setTimeout(r, Math.min(200, ms - w))); }
  // ScreenScraper asked too quickly says so (429): it is given some time, and asked again
  async ask(fn) {
    for (let n = 0; ; n++) {
      try { const r = await inTurn(() => { if (this.isCancelled()) throw new Error('stopped'); return fn(); }); this.ssBad = 0; return r; }
      catch (e) { if (e.status !== 429 || n >= 4 || this.isCancelled()) throw e; this.say('ScreenScraper asks to slow down - waiting'); await this.sleep(this.pace * 15 * (n + 1)); if (this.isCancelled()) throw new Error('stopped'); }
    }
  }
  // something went wrong at ScreenScraper: true when the job should end there - turned away for the day, closed, or not answering at
  // all. (What's left waits for another time, rather than all of it coming from somewhere second best.)
  ssFailed(e, title) {
    this.log('fetch: screenscraper', title, e.status || '', e.message);
    if (e instanceof this.SS.QuotaError || [401, 403, 423, 426, 429, 430, 431].includes(e.status)) { this.note = `ScreenScraper stopped: ${this.V.ssWhy(e)}.`; return true; }
    if (++this.ssBad >= 4) { this.note = `ScreenScraper isn't answering (${e.message}).`; return true; }
    return false;
  }
  // a video into a temporary folder of its own, checked to really be one: { file, dir }, or null
  async take(get) {
    const dir = this.V.clipDir(); let file = null;
    try { file = await get(dir); } catch (e) { this.drop({ dir }); throw e; }
    if (await this.V.clipOk(file, this.ffmpeg)) return { file, dir };
    this.drop({ dir }); return null;
  }
  drop(clip) { if (clip && clip.dir) try { fs.rmSync(clip.dir, { recursive: true, force: true }); } catch {} }
  bar(what) { return (f, info = {}) => this.say(what, f, info.detail || ''); }
  // ScreenScraper's video of a game it has found: the smallest of its versions that works
  async ssClip(hit) {
    for (const c of this.V.ssClips(hit)) {
      if (this.isCancelled()) return null; const what = 'Downloading its video from ScreenScraper'; this.say(what);
      const got = await this.ask(() => this.take(d => this.V.clipGet(c, d, { ffmpeg: this.ffmpeg, isCancelled: this.isCancelled, onProgress: this.bar(what) }))); if (got) return { ...got, from: 'ss' };
    }
    return null;
  }
  // a minute of someone playing it, from YouTube (`known`: a video of it someone has already picked out, tried first). After three refusals in a
  // row YouTube is left alone for the rest of the job.
  async webClip(names, con, title, known = '') {
    if (!this.web || this.ytBad >= 3 || this.isCancelled()) return null;
    try {
      if (!this.yt) { this.say('Getting yt-dlp ready'); this.yt = await this.V.ytTool(this.ytdlpPath, true, f => this.say('Getting yt-dlp (once - about 20 MB)', f)); if (!this.yt) throw new Error('yt-dlp could not be got'); }
      this.say('Looking on YouTube'); let vids = [], got = null, what = 'Downloading a minute from YouTube';
      if (known) { this.say(what); try { got = await this.take(d => this.V.ytPiece(this.yt, { url: 'https://www.youtube.com/watch?v=' + known, seconds: 0 }, d, { ffmpeg: this.ffmpeg, isCancelled: this.isCancelled, onProgress: this.bar(what) })); } catch (e) { if (this.isCancelled() || /sign in|not a bot|429|too many requests/i.test(e.message)) throw e; } }      // (gone from YouTube, say: then it's searched)
      if (!got) for (const n of names) { vids = await this.V.ytFind(this.yt, n, con, { isCancelled: this.isCancelled }); if (vids.length || this.isCancelled()) break; }
      if (!got) for (const v of vids.slice(0, 2)) {
        if (this.isCancelled()) break; this.say(what);
        try { got = await this.take(d => this.V.ytPiece(this.yt, v, d, { ffmpeg: this.ffmpeg, isCancelled: this.isCancelled, onProgress: this.bar(what) })); }
        catch (e) { if (this.isCancelled() || /sign in|not a bot|429|too many requests/i.test(e.message)) throw e; this.log('fetch: youtube', title, e.message); }
        if (got) break;
      }
      this.ytBad = 0; await this.sleep(this.pace); return got ? { ...got, from: 'yt' } : null;
    } catch (e) {
      if (this.isCancelled()) return null;
      this.log('fetch: youtube', title, e.message);
      if (++this.ytBad >= 3 || !this.yt) { this.ytBad = 3; this.webNote = `YouTube stopped answering (${/sign in|not a bot/i.test(e.message) ? 'it wanted a sign-in' : e.message}), so after that games were only looked for in the other places.`; }
      return null;
    }
  }
  // (never fills the drive: half a gigabyte is always left)
  room(dir) { try { const s = fs.statfsSync(dir); if (s.bavail * s.bsize < 5e8) { this.note = 'The drive Digi-Deck keeps its pictures and videos on has less than 500 MB left, so it stopped there.'; return false; } } catch {} return true; }
}
// a progress reporter for a job over a list of games: what's being done, for which game, how far along, what has come so far and
// about how long the rest will take
function reporter(out, onProgress) {
  const t0 = Date.now(), r = { game: null, say: (what, f = -1, detail = '') => onProgress({ what, f, detail, ...(r.game || {}), ...out.tally(), done: out.done, total: out.total, left: out.done > 4 ? Math.round((Date.now() - t0) / out.done * (out.total - out.done) / 1000) : 0 }) };
  return r;
}
module.exports = { Fetcher, reporter };
