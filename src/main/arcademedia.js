// The arcade's pictures and gameplay videos (part of the Arcade class): where each comes from, fetching what's missing, and putting
// board photos back as they were.
//
// What a game shows is, first of all, what the user has: the picture chosen for it, then the picture packs (Settings > Arcade), then
// the artwork folder. Only what none of those have is fetched, once, and kept apart from them in media.json - so a picture added to a
// folder later still wins over a fetched one. All the versions of a game (its clones) share what was fetched.
const fs = require('fs');
const path = require('path');

const PACKS = ['pcb', 'marquee', 'label', 'cover', 'title', 'snap', 'flyer', 'video'];      // kinds a folder or zip can be given for
const KINDS = ['pcb', 'marquee', 'label', 'cover', 'disc', 'title', 'snap', 'flyer', 'video'];
const CLIP = /\.(mp4|webm|m4v)$/i;
const MONTH = 30 * 864e5;
const LB_KIND = { marquee: 'marquee', flyer: 'flyer', title: 'title', snap: 'shot', cover: 'front', pcb: 'pcb' };
const NAME = { marquee: 'marquee', flyer: 'flyer', title: 'title screen', snap: 'screenshot', cover: 'box', pcb: 'board photo' };
const isBoard = g => /^(regular|model[123])$/.test(g.family);      // (shown from a photo of the board; the others are cartridges)
const under = (p, dir) => typeof p === 'string' && (p.startsWith(dir + path.sep) || p.startsWith(dir + '/'));

const methods = {
  // ---- what was fetched: { games: { <parent set>: { marquee, title, snap, flyer, cover, video: file names, from: {…}, none: { kind:
  // when it was looked for and not found }, adb: { kind: when Arcade Database didn't have it }, mine: the video was chosen by hand,
  // off: it was taken off by hand } } }
  mediaFile() { return path.join(this.dir, 'media.json'); },
  media() { if (!this._media) { try { this._media = JSON.parse(fs.readFileSync(this.mediaFile(), 'utf8')); } catch {} if (!this._media || !this._media.games) this._media = { games: {} }; } return this._media; },
  saveMedia() { const f = this.mediaFile(), t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.media())); fs.renameSync(t, f); },
  mediaKey(name) { const inf = this.info(name); return (inf && inf.parent) || name; },
  webDir() { const d = path.join(this.artStore(), 'web'); if (!this._webDir) { fs.mkdirSync(d, { recursive: true }); this._webDir = true; } return d; },
  videoDir() { const d = path.join(this.dir, 'videos'); if (!this._vidDir) { fs.mkdirSync(d, { recursive: true }); this._vidDir = true; } return d; },
  // a game's fetched pictures and video that are still there: { marquee: path, …, video: path, mine, off }
  fetched(key) {
    const m = this.media().games[key], out = {}; if (!m) return out;
    const web = this.picIndex(this.webDir()), vid = this.picIndex(this.videoDir());
    for (const k of KINDS) if (m[k]) { const p = k === 'video' ? vid && vid.get(m[k].toLowerCase()) : web && web.get(m[k].toLowerCase()); if (p) out[k] = p; }
    if (m.mine && out.video) out.mine = true; if (m.off) out.off = true; return out;
  },
  _put(key, kind, file, from) {
    const m = this.media().games[key] = this.media().games[key] || {}, old = m[kind]; m[kind] = path.basename(file); (m.from = m.from || {})[kind] = from; if (m.none) delete m.none[kind];
    if (old && old !== m[kind]) try { fs.unlinkSync(path.join(kind === 'video' ? this.videoDir() : this.webDir(), old)); } catch {}
    this._pix && this._pix.delete(kind === 'video' ? this.videoDir() : this.webDir()); this.saveMedia();
  },
  // a fetched picture that isn't right: gone, and not fetched again for a while
  dropFetched(name, kind) {
    const key = this.mediaKey(name), m = this.media().games[key]; if (!m || !m[kind]) return false;
    try { fs.unlinkSync(path.join(this.webDir(), m[kind])); } catch {} delete m[kind]; if (m.from) delete m.from[kind]; (m.none = m.none || {})[kind] = (m.adb = m.adb || {})[kind] = Date.now(); this._pix && this._pix.delete(this.webDir()); this.saveMedia(); return true;
  },
  // the gameplay video chosen by hand for a game (copied in), or taken off it (null)
  setClip(name, file) {
    const key = this.mediaKey(name), M = this.media().games, m = M[key] = M[key] || {};
    if (!file) { if (m.video) try { fs.unlinkSync(path.join(this.videoDir(), m.video)); } catch {} delete m.video; delete m.mine; m.off = true; }
    else {
      const dst = path.join(this.videoDir(), `${key}-${Date.now().toString(36)}${path.extname(file).toLowerCase() || '.mp4'}`), old = m.video; fs.copyFileSync(file, dst);
      m.video = path.basename(dst); m.mine = true; delete m.off; if (m.none) delete m.none.video; (m.from = m.from || {}).video = 'user';
      if (old && old !== m.video) try { fs.unlinkSync(path.join(this.videoDir(), old)); } catch {}
      // (one just downloaded for this: its temporary copy goes)
      const tmp = require('os').tmpdir(); if (file.startsWith(tmp) && /[\\/]digideck-video-[^\\/]+[\\/][^\\/]+$/.test(file)) try { fs.rmSync(path.dirname(file), { recursive: true, force: true }); } catch {}
    }
    this._pix && this._pix.delete(this.videoDir()); this.saveMedia(); return true;
  },
  // every picture a game shows and where it's from: chosen by hand, the packs, the artwork folder, then what was fetched.
  // `auto`: what would be shown in place of the ones chosen by hand, if they were cleared
  artFor(g, inf, variant) {
    const own = g.art || {}, found = this.findArt(g.name, inf.parent, inf.title, variant), web = this.fetched(inf.parent || g.name), art = { own: [], fetched: [], auto: {} };
    const auto = k => (PACKS.includes(k) && this.boardPhotoFor(g.name, inf, k, variant)) || found[k] || null;
    for (const k of KINDS) {
      const mine = k === 'video' ? (typeof own.video === 'string' && fs.existsSync(own.video) ? own.video : web.mine ? web.video : null) : own[k];
      if (mine) { art[k] = mine; art.own.push(k); const a = auto(k) || (k === 'video' ? null : web[k]); if (a) art.auto[k] = a; continue; }
      const a = k === 'video' && web.off ? null : auto(k); if (a) { art[k] = a; continue; }
      const w = web[k] || (g.web && g.web[k] && fs.existsSync(g.web[k]) ? g.web[k] : null); art[k] = w || null; if (w) art.fetched.push(k);
    }
    if (web.off) art.videoOff = true;
    return art;
  },

  // how the shelves stand: how many games show each kind, how many videos, and how much room the fetched pictures and the videos take
  mediaCounts() {
    const shelf = this.list(), n = k => shelf.filter(g => g.art[k]).length, room = d => { const ix = this.picIndex(d); let t = 0; if (ix) for (const p of ix.values()) try { t += fs.statSync(p).size; } catch {} return t; };
    return { games: shelf.length, marquee: n('marquee'), title: n('title'), snap: n('snap'), flyer: n('flyer'), pcb: shelf.filter(g => isBoard(g) && g.art.pcb).length, boards: shelf.filter(isBoard).length, video: n('video'), off: shelf.filter(g => g.art.videoOff && !g.art.video).length, bytes: room(this.webDir()), videoBytes: room(this.videoDir()) };
  },
  // what's missing, fetched (the shelves have a button for the pictures and one for the videos, each a job of its own): the marquee, title
  // screen, screenshot and flyer (and a Neo Geo game's box, and a photo of an ordinary board) and a gameplay video, for the games that
  // have none of their own - on ScreenScraper by this or by that: the ROM set's name, or the game's title - then the LaunchBox database
  // (the same two ways) for pictures, then Arcade Database by the ROM set's name, and YouTube for the videos still missing. What wasn't
  // found isn't looked for again for a month, unless `again`. It can be stopped and carried on.
  async fetchMedia({ pictures = true, videos = true, web = true, again = false, lb = null, onProgress = () => {}, isCancelled = () => false, ffmpeg, ytdlpPath, SS = require('./ssart'), V = require('./videosearch'), A = require('./arcadedb'), pace = 1000 } = {}) {
    const { Fetcher, reporter } = require('./mediafetch'), t = (this.getSettings && this.getSettings()) || {}, cred = { ssDevId: t.ssDevId, ssDevPassword: t.ssDevPassword, ssUser: t.ssUser, ssPassword: t.ssPassword };
    // (`late`: what the others didn't have within the last month, but Arcade Database hasn't been asked for)
    const M = this.media().games, within = (key, map, k) => { const m = M[key]; return !again && !!(m && m[map] && m[map][k] && Date.now() - m[map][k] < MONTH); };
    const wants = g => {
      const key = g.parent || g.name, pics = pictures ? ['marquee', 'title', 'snap', 'flyer', ...(g.family === 'neogeo' ? ['cover'] : []), ...(isBoard(g) ? ['pcb'] : [])].filter(k => !g.art[k]) : [], video = videos && !g.art.video && !g.art.videoOff;
      const lately = k => within(key, 'none', k), late = k => lately(k) && !within(key, 'adb', k); return { key, pics: pics.filter(k => !lately(k)), late: pics.filter(late), video: video && !lately('video'), lateVideo: video && late('video') };
    };
    const todo = this.list().map(g => ({ g, ...wants(g) })).filter(x => x.pics.length || x.video || x.late.length || x.lateVideo);
    const out = { total: todo.length, done: 0, pictures: 0, videos: 0, bytes: 0, missing: [], tally: () => ({ pictures: out.pictures, videos: out.videos, bytes: out.bytes }) }, rep = reporter(out, onProgress);
    const F = new Fetcher({ SS, V, cred, web, say: rep.say, log: this.log, isCancelled, pace, ffmpeg, ytdlpPath }); F.adbOn = true;
    let lbOn = !!lb && pictures && todo.some(x => x.pics.length), lbNote = '';
    if (lbOn) try { await lb.ready({ onProgress: p => rep.say(p.phase === 'index' ? 'Reading the LaunchBox database' : 'Downloading the LaunchBox database (once a month)', p.total ? p.done / p.total : -1) }); } catch (e) { lbOn = false; lbNote = `The LaunchBox database couldn't be used (${e.message}).`; this.log('fetch: launchbox', e.message); }
    const save = async (x, kind, get, from) => {
      const f = await get(path.join(this.webDir(), `${x.key}-${kind}-${Date.now().toString(36)}`)); if (!f || (from === 'adb' && !theirs(x, kind, f))) return false;
      this._put(x.key, kind, f, from); out.pictures++; try { out.bytes += fs.statSync(f).size; } catch {} x.pics = x.pics.filter(k => k !== kind); x.late = x.late.filter(k => k !== kind); onProgress({ got: { name: x.g.name, kind, file: f } }); return true;
    };
    // (the same picture for two different games is a site's "no picture", not either's: neither keeps it)
    const prints = new Map(), theirs = (x, kind, f) => {
      const h = require('crypto').createHash('sha1').update(fs.readFileSync(f)).digest('hex'), was = prints.get(h); if (!was) { prints.set(h, { key: x.key, name: x.g.name, kind }); return true; } if (was.key === x.key) return true;
      try { fs.unlinkSync(f); } catch {} if (was.kind && this.dropFetched(was.name, was.kind)) out.pictures--; was.kind = ''; return false;
    };
    for (const x of todo) {
      if (isCancelled() || !F.room(this.dir)) break;
      const { g, key } = x, full = !!(x.pics.length || x.video); rep.game = { title: g.title.replace(/\s*\([^)]*\)/g, '').trim() || g.title, console: '' }; let hit = null, clip = null, asked = false, stop = false, adb, known = '';
      try {
        // 1. ScreenScraper, by the ROM set's name, its parent's, or the game's title
        if (F.ssOn && full && (x.video || x.pics.some(k => SS.ARCADE_KINDS[k]))) try {
          hit = await SS.findArcadeGame({ ...g, title: g.mameTitle || g.title }, cred, { ask: fn => F.ask(fn), say: what => rep.say(`Looking on ScreenScraper for ${what}`), isCancelled, fresh: again }); asked = !isCancelled();
          if (hit) for (const k of [...x.pics]) { if (isCancelled()) break; const m = SS.ARCADE_KINDS[k] && SS.pick(hit, SS.ARCADE_KINDS[k]); if (!m) continue; rep.say(`Downloading its ${NAME[k]} from ScreenScraper`); try { await save(x, k, dst => F.ask(() => SS.download(m, dst)), 'ss'); } catch (e) { if (e instanceof SS.QuotaError || e.message === 'stopped') throw e; (x.bad = x.bad || []).push(k); this.log('fetch: picture', g.name, k, e.message); } }
          if (hit && x.video && !isCancelled()) clip = await F.ssClip(hit);
        } catch (e) { if (isCancelled() || F.ssFailed(e, g.name)) stop = true; }
        // 2. the LaunchBox Games Database, for the pictures still missing
        if (!stop && !isCancelled() && lbOn && x.pics.length) {
          rep.say('Looking on LaunchBox'); const lg = lb.findArcade([g.name, g.parent], [...new Set([g.mameTitle || g.title, g.title].flatMap(V.clipNames))]);      // (by its ROM set, or by its title)
          if (lg) for (const k of [...x.pics]) { const url = lg.images[LB_KIND[k]]; if (!url || isCancelled()) continue; rep.say(`Downloading its ${NAME[k]} from LaunchBox`); try { await save(x, k, async dst => { const f = dst + (path.extname(url) || '.jpg'); await lb.download(url, f); return f; }, 'lb'); } catch (e) { (x.bad = x.bad || []).push(k); this.log('fetch: picture', g.name, k, e.message); } }
        }
        // 3. Arcade Database, by the ROM set's name (the parent's first: its versions share what's fetched): whatever is still missing, and its short clip
        const left = [...x.pics, ...x.late], film = !clip && (x.video || x.lateVideo);
        if (!stop && !isCancelled() && F.adbOn && (left.length || film)) {
          rep.say('Looking on Arcade Database'); for (const set of [...new Set([key, g.name])]) { adb = await F.adb(() => A.media(set, { fresh: again }), g.name); if (adb || adb === undefined || isCancelled()) break; }
          if (adb) for (const k of left) { const url = A.pictureFor(adb, k); if (!url || !F.adbOn || isCancelled()) continue; rep.say(`Downloading its ${NAME[k]} from Arcade Database`); if (await F.adb(() => save(x, k, dst => A.picture(url, dst), 'adb'), g.name) === undefined) (x.bad = x.bad || []).push(k); }
          if (adb && film && !isCancelled()) { const v = A.videoOf(adb); known = v.youtube; if (v.clip) clip = await F.adbClip(v.clip, A.inTurn, g.name) || null; }
        }
        // 4. YouTube, for the video: the one Arcade Database points to, or one found there
        if (!stop && !clip && (x.video || (x.lateVideo && known)) && !isCancelled()) clip = await F.webClip(V.clipNames(g.title), 'arcade', g.name, known);
        if (clip) {
          const now = this.fetched(key); if (!now.video && !now.off) { const dst = path.join(this.videoDir(), `${key}-${Date.now().toString(36)}${path.extname(clip.file).toLowerCase() || '.mp4'}`); fs.copyFileSync(clip.file, dst); this._put(key, 'video', dst, clip.from); out.videos++; out.bytes += fs.statSync(dst).size; onProgress({ got: { name: g.name, kind: 'video', file: dst } }); }
          x.video = x.lateVideo = false;
        }
      } finally { F.drop(clip); }
      if (stop || isCancelled()) break;
      // what nobody had isn't asked for again for a while (only when it really was looked for: YouTube may have given up)
      const none = [...x.pics, ...x.late, ...((x.video || x.lateVideo) && (!web || F.ytBad < 3) ? ['video'] : [])], told = adb !== undefined;
      if (none.length && (asked || lbOn || told)) {
        const m = M[key] = M[key] || {}, now = Date.now(); m.none = m.none || {};
        for (const k of none) {
          if ((x.bad || []).includes(k)) continue; if (told) (m.adb = m.adb || {})[k] = now; if (x.late.includes(k) || (k === 'video' && !x.video)) continue;      // (one that was there but wouldn't download: next time)
          m.none[k] = (k !== 'pcb' && F.ssOn && !asked) || (lbNote && k !== 'video') || !told ? now - MONTH + 864e5 : now;                                   // (one of them gave no answer: again tomorrow)
        }
        this.saveMedia();
      }
      const say = none.filter(k => k !== 'cover'); if (say.length) out.missing.push({ name: g.name, title: rep.game.title, kinds: say });
      out.done++; await F.sleep(pace);
    }
    delete out.tally; Object.assign(out, { note: F.note, webNote: [F.webNote, lbNote, F.adbNote].filter(Boolean).join(' '), stopped: !!isCancelled(), left: out.total - out.done }); out.finished = !out.stopped && !out.note;
    this.log('arcade media:', out.pictures, 'pictures,', out.videos, 'videos,', Math.round(out.bytes / 1048576), 'MB,', out.missing.length, 'games with something not found,', out.left, 'left', out.note, out.webNote);
    return out;
  },

  // ---- board photos back as they were. An adjusted or turned photo goes, and the one it was made from is shown again:
  // the photo found for the game (its pack or folder), or the picture chosen for it. When neither is there any more, the game keeps
  // what it has. All of them (names left out), or just some.
  // the photo a changed board photo goes back to: { file, auto: it's the one found for the game }, or null when there's none any more
  boardOriginal(name, from) {
    const inf = this.info(name), orig = from && fs.existsSync(from) ? from : null; if (orig && under(orig, this.artStore())) return { file: orig, auto: false };
    const auto = inf && (this.boardPhotoFor(name, inf, 'pcb') || this.findArt(name, inf.parent, inf.title, null).pcb || this.fetched(inf.parent || name).pcb); return auto ? { file: auto, auto: true } : orig ? { file: orig, auto: false } : null;
  },
  resetBoards(names) {
    const j = this.load(), gone = new Set(), out = { reset: 0, kept: 0, files: 0 };
    const one = g => {
      const art = g.art || {}, made = !!g.pcbOrig, turned = !!(art.pcbRot || art.pcbIn); if (!made && !turned) return;
      if (made) {
        const o = this.boardOriginal(g.name, g.pcbOrig); if (!o) { out.kept++; return; }
        if (art.pcb !== o.file) gone.add(art.pcb); if (o.auto) delete art.pcb; else art.pcb = this.ownArt(g.name, 'pcb', o.file);
      }
      delete art.pcbRot; delete art.pcbIn; delete g.pcbOrig; delete g.pcbCorners; delete g.pcbTurns; g.art = art; out.reset++;          // (the last two: from when boards were straightened)
    };
    const only = names && names.length ? new Set(names) : null;
    for (const g of Object.values(j.games)) if (!only || only.has(g.name)) one(g);
    // (games off the shelf that Digi-Deck remembers: they'd come back adjusted)
    if (!only) { const n = out.reset, k = out.kept; for (const g of Object.values(j.memory || {})) one(g); out.reset = n; out.kept = k; }
    this.save(j); out.files = this.dropBoardCopies([...gone], !only); return out;
  },
  // Digi-Deck's own adjusted copies that nothing shows any more (never a file outside its artwork folder)
  dropBoardCopies(list, sweep = false) {
    const j = this.load(), store = this.artStore(), used = new Set(); let n = 0;
    for (const g of [...Object.values(j.games), ...Object.values(j.memory || {})]) { for (const v of Object.values(g.art || {})) if (typeof v === 'string') used.add(v); if (g.pcbOrig) used.add(g.pcbOrig); }
    if (sweep) try { for (const f of fs.readdirSync(store)) if (/-pcb-straight\.(jpe?g|png)$/i.test(f)) list.push(path.join(store, f)); } catch {}
    for (const p of new Set(list)) if (typeof p === 'string' && under(p, store) && /-pcb(-straight)?(-[0-9a-z]+)?\.(jpe?g|png)$/i.test(p) && !used.has(p)) try { fs.unlinkSync(p); n++; } catch {}
    return n;
  }
};
module.exports = { methods, PACKS, KINDS, CLIP };
