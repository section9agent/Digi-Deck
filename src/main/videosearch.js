// Gameplay clips for a console game's TV (Edit info > Gameplay video > Web…): found on the Internet Archive (its video files
// download directly) and on YouTube through DuckDuckGo's video search (those download with yt-dlp, when it is installed or set
// in Settings). A clip is saved as an MP4 (or WebM) in the temporary folder; Edit info then copies it in as the game's video.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

async function get(url, { as = 'text', headers = {}, timeout = 20000 } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...headers }, signal: ac.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return as === 'json' ? r.json() : as === 'buffer' ? Buffer.from(await r.arrayBuffer()) : r.text();
  } finally { clearTimeout(t); }
}
const secs = s => { if (typeof s === 'number') return s; const p = String(s || '').split(':').map(Number); return p.some(isNaN) ? 0 : p.reduce((a, b) => a * 60 + b, 0); };

// yt-dlp: built in (see ytdlp.js) - the one set in Settings, the app's own copy, one on the PATH, or downloaded on first use
const YT = require('./ytdlp');
const ytdlp = (setting, fetchIfMissing = false, onProgress) => YT.find({ setting, fetchIfMissing, onProgress });

// results whose address must stay in this process (it carries the user's ScreenScraper password, or is an EmuMovies FTP path)
// are handed to the window as "ddvid:<n>"
const hidden = new Map(); let hiddenN = 0;
const hide = v => { const k = 'ddvid:' + (++hiddenN); hidden.set(k, v); return k; };
const words = s => String(s || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const score = (name, q) => { const A = words(name).split(' ').filter(Boolean), B = new Set(words(q).split(' ').filter(Boolean)); if (!A.length || !B.size) return 0; const hit = A.filter(w => B.has(w)).length; return hit / Math.max(A.length, B.size) + (words(name) === words(q) ? 1 : 0); };

// ---- ScreenScraper (screenscraper.fr): its API needs a developer ID and password (asked for on their forum) and, for more
// downloads a day, the user's own account. Each game's video snap ("video-normalized" first) downloads directly.
const SS_SYS = { genesis: 1, sms: 2, nes: 3, famicom: 3, snes: 4, gb: 9, gbc: 10, virtualboy: 11, gba: 12, gamecube: 13, n64: 14, ds: 15, '3ds': 17, '32x': 19, segacd: 20, gamegear: 21, saturn: 22, dreamcast: 23, ps1: 57, ps2: 58 };
// The developer key: one typed in Settings (for someone with their own), else the one built into this copy of Digi-Deck
// (src/main/ss-dev.json) - so a user only needs their ordinary ScreenScraper account, or nothing at all.
let builtIn;
function ssBuiltIn() {
  // ss-dev.local.json first (git ignores it, so the key stays out of a public repository), then ss-dev.json
  if (builtIn === undefined) { try { let j = {}; for (const f of ['./ss-dev.local.json', './ss-dev.json']) { try { const k = require(f); if (k.devid && k.devpassword) { j = k; break; } } catch {} } builtIn = j.devid && j.devpassword ? { devid: String(j.devid), devpassword: String(j.devpassword), softname: String(j.softname || 'DigiDeck') } : null; } catch { builtIn = null; } }
  return builtIn;
}
function ssKey(cred = {}) {
  if (cred.ssDevId && cred.ssDevPassword) return { devid: cred.ssDevId, devpassword: cred.ssDevPassword, softname: 'DigiDeck' };
  return ssBuiltIn();
}
const NO_KEY = 'This copy of Digi-Deck has no ScreenScraper developer key yet (see the manual: ScreenScraper)';
// EmuMovies is switched off for now: its FTP needs more than a normal member's login
const EMUMOVIES = false;
async function screenscraper(game, con, cred) {
  const key = ssKey(cred); if (!key) return [];
  const p = { ...key, output: 'json', recherche: game };
  if (cred.ssUser) Object.assign(p, { ssid: cred.ssUser, sspassword: cred.ssPassword || '' });
  if (SS_SYS[con]) p.systemeid = SS_SYS[con];
  const js = await get('https://api.screenscraper.fr/api2/jeuRecherche.php?' + new URLSearchParams(p), { as: 'json', timeout: 30000 });
  const games = (js.response && js.response.jeux) || [];
  const out = [];
  for (const g of games) {
    if (!g || !g.id) continue;
    const names = (g.noms || []).map(n => n.text); const title = (names.find(Boolean) || game) + (g.systeme && g.systeme.text ? ` (${g.systeme.text})` : '');
    const vids = (g.medias || []).filter(m => /^video/.test(m.type) && m.url).sort((a, b) => (b.type === 'video-normalized') - (a.type === 'video-normalized'));
    const thumb = ((g.medias || []).find(m => m.type === 'ss' && m.url) || {}).url || '';
    for (const v of vids.slice(0, 2)) out.push({ kind: 'screenscraper', title: title + (v.type === 'video-normalized' ? ' - normalized' : ''), url: hide({ how: 'http', url: v.url, ext: '.' + (v.format || 'mp4') }), page: `https://www.screenscraper.fr/gameinfos.php?gameid=${g.id}`, thumbFetch: thumb, seconds: 0, source: 'ScreenScraper', rank: Math.max(...names.map(n => score(n, game)), 0) + 1 });
  }
  return out;
}

// ---- EmuMovies: members download through their FTP server with their own forum login. Video snaps sit in
// /Official/Video Snaps (HQ)/<System> (Video Snaps)(HQ)(EM x.x)/<game>.mp4 (and SQ / HD folders like it).
const EM_SYS = { nes: 'Nintendo Entertainment System', famicom: 'Nintendo Famicom', snes: 'Super Nintendo Entertainment System', n64: 'Nintendo 64', gamecube: 'Nintendo GameCube', gb: 'Nintendo Game Boy', gbc: 'Nintendo Game Boy Color', gba: 'Nintendo Game Boy Advance', virtualboy: 'Nintendo Virtual Boy', ds: 'Nintendo DS', '3ds': 'Nintendo 3DS', sms: 'Sega Master System', genesis: 'Sega Genesis', '32x': 'Sega 32X', gamegear: 'Sega Game Gear', segacd: 'Sega CD', saturn: 'Sega Saturn', dreamcast: 'Sega Dreamcast', ps1: 'Sony Playstation', ps2: 'Sony Playstation 2' };
const emCache = new Map();
// EmuMovies' FTP server (Microsoft FTP Service) is files.emumovies.com now (ftp.emumovies.com was the old name). Its TLS has
// been broken at times, and older accounts log in as "name@emumovies.com": so each way is tried - TLS then plain, the name as
// typed then with @emumovies.com, the current host then the old one - and the one that works is remembered.
let emWay = null;
function emWays(cred) {
  const u = String(cred.emUser || '').trim(), hosts = [...new Set([String(cred.emHost || '').trim() || 'files.emumovies.com', 'files.emumovies.com', 'ftp.emumovies.com'])];
  const users = [...new Set([u, /@/.test(u) ? u : u + '@emumovies.com'])], out = [];
  for (const host of hosts) for (const user of users) for (const secure of [true, false]) out.push({ host, user, secure });
  return out;
}
async function emClient(cred, trace) {
  const ftp = require('basic-ftp'), key = `${cred.emUser}|${cred.emHost || ''}`;
  const ways = emWay && emWay.key === key ? [emWay.way, ...emWays(cred).filter(w => JSON.stringify(w) !== JSON.stringify(emWay.way))] : emWays(cred);
  let last = null; const dead = new Set();   // servers that can't be reached at all (or not that way) are not tried again with another name
  for (const way of ways) {
    if (dead.has(way.host) || dead.has(way.host + '|' + way.secure)) { if (trace) trace.push(`${way.host} as ${way.user}${way.secure ? ' (TLS)' : ' (plain FTP)'}: skipped - that server did not answer`); continue; }
    const c = new ftp.Client(trace ? 12000 : 20000);
    try {
      await c.access({ host: way.host, port: 21, user: way.user, password: cred.emPassword || '', secure: way.secure, secureOptions: { rejectUnauthorized: false } });
      emWay = { key, way }; if (trace) trace.push(`OK: ${way.host} as ${way.user}${way.secure ? ' (TLS)' : ' (plain FTP)'}`);
      return c;
    } catch (e) {
      c.close(); last = e; const msg = String(e.message || e).split('\n')[0];
      if (trace) trace.push(`${way.host} as ${way.user}${way.secure ? ' (TLS)' : ' (plain FTP)'}: ${msg}`);
      if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|ETIMEDOUT/.test(msg)) dead.add(way.host);
      else if (/Timeout/i.test(msg)) dead.add(way.host + '|' + way.secure);
    }
  }
  const m = String(last && last.message || last || 'no answer');
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|ETIMEDOUT|Timeout/i.test(m)) throw new Error(`Could not reach EmuMovies' FTP server (${m.split('\n')[0].replace(/\s*\(control socket\)/, '')}) - is this computer online, or is a firewall or antivirus blocking FTP (port 21)?`);
  throw new Error(/530|503|login|password/i.test(m) ? `EmuMovies did not accept the login (${m.split('\n')[0]}) - check the user name and password, and that your membership includes FTP` : m.split('\n')[0]);
}
// Settings > Test login for ScreenScraper: its ssuserInfos call checks the developer login and (if given) the user's
async function screenscraperTest(cred) {
  const key = ssKey(cred || {}); if (!key) return { ok: false, message: NO_KEY + '.' };
  const p = { ...key, output: 'json' };
  if (cred.ssUser) Object.assign(p, { ssid: cred.ssUser, sspassword: cred.ssPassword || '' });
  try {
    const js = await get('https://api.screenscraper.fr/api2/ssuserInfos.php?' + new URLSearchParams(p), { as: 'json', timeout: 25000 });
    const u = js.response && js.response.ssuser, srv = js.response && js.response.serveurs;
    if (!u) return { ok: !cred.ssUser, message: cred.ssUser ? 'ScreenScraper answered, but did not accept your user name and password.' : 'ScreenScraper works. Without your own account you get fewer downloads a day, and none while the site is busy.' };
    return { ok: true, message: `Logged in as ${u.id}: ${u.requeststoday || 0} of ${u.maxrequestsperday || '?'} requests used today${srv && srv.closefornomember === '1' ? ' (the site is busy: members only just now)' : ''}.` };
  } catch (e) { const m = String(e.message || e); return { ok: false, message: /403|401|identifiants|login/i.test(m) ? 'ScreenScraper did not accept the login: ' + m : 'Could not reach ScreenScraper: ' + m }; }
}
// Settings > Test login: tries the ways above and says what happened with each, and what it can see once in
async function emumoviesTest(cred) {
  if (!cred || !cred.emUser) throw new Error('Fill in the EmuMovies user name and password first');
  emWay = null; const trace = [];
  let c; try { c = await emClient(cred, trace); } catch (e) { return { ok: false, message: e.message, trace }; }
  try { const top = await c.list('/'); const off = await c.list('/Official').catch(() => []);
    return { ok: true, message: `Logged in. ${off.filter(d => /video snaps/i.test(d.name)).length} video-snap folders found.`, trace, folders: top.map(d => d.name).slice(0, 20) };
  } finally { c.close(); }
}
async function emumovies(game, con, cred, log) {
  if (!cred || !cred.emUser || !EM_SYS[con]) return [];
  const key = con;
  if (!emCache.has(key)) emCache.set(key, (async () => {
    const c = await emClient(cred);
    try {
      const top = (await c.list('/Official')).filter(d => d.isDirectory && /video snaps/i.test(d.name));
      top.sort((a, b) => (/\(HQ\)/i.test(b.name) - /\(HQ\)/i.test(a.name)) || (/\(SQ\)/i.test(b.name) - /\(SQ\)/i.test(a.name)));
      for (const t of top) {
        const dirs = (await c.list(`/Official/${t.name}`)).filter(d => d.isDirectory);
        const want = EM_SYS[con], best = dirs.map(d => ({ d, s: score(d.name.replace(/\(.*$/, ''), want) + (words(d.name.replace(/\(.*$/, '')) === words(want) ? 2 : 0) })).sort((a, b) => b.s - a.s)[0];
        if (!best || best.s < 0.99) continue;
        const dir = `/Official/${t.name}/${best.d.name}`;
        const files = (await c.list(dir)).filter(f => f.isFile && /\.(mp4|flv|avi|mkv|webm|m4v)$/i.test(f.name)).map(f => ({ name: f.name, size: f.size, path: `${dir}/${f.name}` }));
        log('emumovies', dir, files.length, 'clips');
        if (files.length) return { dir, files, quality: (t.name.match(/\((HQ|SQ|HD)\)/i) || [])[1] || '' };
      }
      return { files: [] };
    } finally { c.close(); }
  })().catch(e => { emCache.delete(key); throw e; }));
  const { files, quality } = await emCache.get(key);
  return files.map(f => ({ f, s: score(f.name.replace(/\.[^.]+$/, ''), game) })).filter(x => x.s >= 0.34).sort((a, b) => b.s - a.s).slice(0, 12)
    .map(({ f, s }) => ({ kind: 'emumovies', title: f.name.replace(/\.[^.]+$/, ''), url: hide({ how: 'ftp', path: f.path, ext: f.name.match(/\.[^.]+$/)[0].toLowerCase(), cred }), page: 'https://emumovies.com/', thumb: '', seconds: 0, size: f.size, source: 'EmuMovies' + (quality ? ' ' + quality.toUpperCase() : ''), rank: s + 1 }));
}

// the Internet Archive: films whose title or subject matches, each with its smallest playable video file
async function archive(q) {
  const js = await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(`(${q}) AND mediatype:(movies)`)}&fl[]=identifier&fl[]=title&fl[]=runtime&rows=24&output=json`, { as: 'json' });
  const docs = (js.response && js.response.docs) || [];
  const out = await Promise.all(docs.slice(0, 16).map(async d => {
    try {
      const m = await get(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`, { as: 'json', timeout: 15000 });
      const vids = (m.files || []).filter(f => /\.(mp4|webm|ogv|m4v)$/i.test(f.name) && f.size).sort((a, b) => (/\.mp4$/i.test(b.name) - /\.mp4$/i.test(a.name)) || (+a.size - +b.size));
      const f = vids.find(v => +v.size < 400e6) || vids[0]; if (!f) return null;
      return { kind: 'archive', title: d.title || d.identifier, url: `https://archive.org/download/${encodeURIComponent(d.identifier)}/${f.name.split('/').map(encodeURIComponent).join('/')}`,
        page: `https://archive.org/details/${d.identifier}`, thumb: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`, seconds: secs(f.length || d.runtime), size: +f.size, source: 'Internet Archive' };
    } catch { return null; }
  }));
  return out.filter(Boolean);
}

// YouTube (and other video sites) through DuckDuckGo's video search
async function duckVideos(q) {
  const page = await get('https://duckduckgo.com/?' + new URLSearchParams({ q, iax: 'videos', ia: 'videos' }));
  const m = page.match(/vqd=["']?([\d-]+)["']?/); if (!m) throw new Error('no search token');
  const js = JSON.parse(await get('https://duckduckgo.com/v.js?' + new URLSearchParams({ l: 'us-en', o: 'json', q, vqd: m[1], f: ',,,', p: '-1' }), { headers: { Referer: 'https://duckduckgo.com/', Accept: 'application/json' } }));
  return (js.results || []).map(r => ({ kind: 'web', title: r.title, url: r.content, page: r.content, thumb: (r.images && (r.images.medium || r.images.small || r.images.large)) || '', seconds: secs(r.duration), source: r.publisher || (r.content || '').replace(/^https?:\/\/(www\.)?([^/]+).*$/, '$2') }));
}

// the search: the game sites first (ScreenScraper and EmuMovies, when their logins are set in Settings > Consoles), then the
// Internet Archive and YouTube & co. `game` and `con` (the console's key) are for the game sites; `q` for the web.
// `only`: just one source - 'screenscraper', 'emumovies', 'youtube' or 'archive' (else all of them)
async function videoSearch(q, { log = () => {}, ytdlpPath, game = '', con = '', cred = {}, only = '' } = {}) {
  const errors = [];
  const safe = (name, p) => p.catch(e => { log('video search', name, e.message); errors.push(`${name}: ${e.message}`); return []; });
  const g = game || q.replace(/\bgameplay\b/i, '').trim();
  const want = k => !only || only === 'all' || only === k, none = Promise.resolve([]);
  if (only === 'screenscraper' && !ssKey(cred)) throw new Error(NO_KEY);
  if (!EMUMOVIES && only === 'emumovies') only = 'all';
  const [ss, em, a, w0] = await Promise.all([want('screenscraper') ? safe('ScreenScraper', screenscraper(g, con, cred)) : none, EMUMOVIES && want('emumovies') ? safe('EmuMovies', emumovies(g, con, cred, log)) : none,
    want('archive') ? safe('Internet Archive', archive(q)) : none, want('youtube') ? safe(only === 'youtube' ? 'YouTube' : 'web', duckVideos(only === 'youtube' ? q + ' youtube' : q)) : none]);
  const w = only === 'youtube' ? w0.filter(r => /youtube\.com|youtu\.be/i.test(r.url || '')) : w0;
  const yt = await ytdlp(ytdlpPath);
  const sites = [...ss, ...em].sort((x, y) => y.rank - x.rank);
  const all = [...sites, ...w, ...a];
  // the thumbnails come back as pictures the page can show
  await Promise.all(all.map(async r => { const u = r.thumbFetch || r.thumb; delete r.thumbFetch; if (!u) return; try { const b = await get(u, { as: 'buffer', timeout: 10000 }); r.thumb = 'data:image/jpeg;base64,' + b.toString('base64'); } catch { r.thumb = ''; } }));
  // with no yt-dlp yet, YouTube clips can still be chosen: it is downloaded the first time one is
  for (const r of all) r.canGet = true;
  if (!all.length) throw new Error(errors.length ? 'nothing found (' + errors.join('; ') + ')' : only && only !== 'all' ? 'nothing found there for this game' : 'nothing found - is this computer online?');
  return { results: all, ytdlp: !!yt, errors, sites: { screenscraper: !!ssKey(cred), emumovies: EMUMOVIES && !!cred.emUser } };
}

// a clip that isn't an MP4 or WebM (EmuMovies' older snaps are FLV or AVI) is turned into one, so the TV can play it
// progress for the picker's bar: the fraction done (-1 = not known yet) and a line of detail - at most ~6 times a second
function ticker(onProgress) {
  let last = 0;
  return (f, info = {}, force) => { const now = Date.now(); if (!force && now - last < 160) return; last = now; try { onProgress(f, info); } catch {} };
}
const MB = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
const hms = t => { const m = /(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(t); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; };
// reads ffmpeg's own report (Duration: … / time=… size=… speed=…) into the bar
function ffmpegMeter(tick, stage, cap) {
  let dur = 0, buf = '';
  return d => {
    buf = (buf + String(d)).slice(-4000);
    const dm = /Duration:\s*(\d+:\d+:\d+(?:\.\d+)?)/.exec(buf); if (dm && !dur) dur = hms(dm[1]);
    const tm = [...buf.matchAll(/time=\s*(\d+:\d+:\d+(?:\.\d+)?)/g)].pop(); if (!tm) return;
    const t = hms(tm[1]), size = [...buf.matchAll(/size=\s*(\d+)\s*[kK]i?B/g)].pop(), sp = [...buf.matchAll(/speed=\s*([\d.]+)x/g)].pop();
    const len = Math.min(dur || cap || 0, cap || Infinity);
    tick(len ? Math.min(1, t / len) : -1, { stage, detail: [`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}${len ? ' of ' + Math.floor(len / 60) + ':' + String(Math.floor(len % 60)).padStart(2, '0') : ''}`, size && MB(+size[1] * 1024), sp && sp[1] + '× speed'].filter(Boolean).join(' · ') });
  };
}
function toMp4(file, ffmpeg, onProgress = () => {}) {
  if (/\.(mp4|webm|m4v)$/i.test(file) || !ffmpeg) return Promise.resolve(file);
  const out = file.replace(/\.[^.]+$/, '.mp4');
  const tick = ticker(onProgress), meter = ffmpegMeter(tick, 'Converting to MP4'); tick(-1, { stage: 'Converting to MP4' }, true);
  return new Promise((res, rej) => { const p = spawn(ffmpeg, ['-y', '-i', file, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', out], { windowsHide: true });
    let err = ''; const kill = setTimeout(() => p.kill(), 600000); p.stderr.on('data', d => { err = (err + d).slice(-2000); meter(d); });
    p.on('error', rej); p.on('close', c => { clearTimeout(kill); c === 0 ? res(out) : rej(new Error('Could not convert the clip: ' + (err.trim().split('\n').pop() || 'ffmpeg failed'))); }); });
}
async function httpTo(url, f, onProgress) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' }); if (!r.ok) throw new Error(`The download failed (${r.status})`);
  const type = r.headers.get('content-type') || ''; if (/text|json/.test(type)) throw new Error('the site sent a message instead of a video: ' + (await r.text()).slice(0, 120));
  const total = +r.headers.get('content-length') || 0, out = fs.createWriteStream(f);
  let got = 0; const rd = r.body.getReader(), tick = ticker(onProgress), t0 = Date.now();
  const say = force => { const secs = (Date.now() - t0) / 1000, rate = got / Math.max(secs, .3); tick(total ? got / total : -1, { stage: 'Downloading', detail: [total ? `${MB(got)} of ${MB(total)}` : MB(got), secs > 1 && MB(rate) + '/s', total && secs > 2 && rate > 0 && `${Math.ceil((total - got) / rate)} s left`].filter(Boolean).join(' · ') }, force); };
  for (;;) { const { done, value } = await rd.read(); if (done) break; if (!out.write(Buffer.from(value))) await new Promise(r2 => out.once('drain', r2)); got += value.length; say(); }
  say(true); await new Promise(res => out.end(res)); return f;
}

// a clip saved to a temporary file: a direct video file is downloaded; anything else goes through yt-dlp (480p at most, MP4,
// the first `max` seconds)
async function videoGet(url, { ytdlpPath, ffmpeg, max = 600, onProgress = () => {}, onStatus = () => {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'digideck-video-'));
  const h = hidden.get(url);
  if (h && h.how === 'http') return toMp4(await httpTo(h.url, path.join(dir, 'clip' + h.ext), onProgress), ffmpeg, onProgress);
  if (h && h.how === 'ftp') {
    const c = await emClient(h.cred), f = path.join(dir, 'clip' + h.ext);
    const tick = ticker(onProgress), t0 = Date.now(); tick(-1, { stage: 'Connecting to EmuMovies' }, true);
    try { let total = 0; try { total = await c.size(h.path); } catch {}
      c.trackProgress(i => { const got = i.bytesOverall, secs = (Date.now() - t0) / 1000, rate = got / Math.max(secs, .3);
        tick(total ? got / total : -1, { stage: 'Downloading from EmuMovies', detail: [total ? `${MB(got)} of ${MB(total)}` : MB(got), secs > 1 && MB(rate) + '/s', total && secs > 2 && rate > 0 && `${Math.ceil((total - got) / rate)} s left`].filter(Boolean).join(' · ') }); });
      await c.downloadTo(f, h.path); } finally { c.close(); }
    return toMp4(f, ffmpeg, onProgress);
  }
  if (/^ddvid:/.test(url)) throw new Error('that search result has expired - search again');
  if (/\.(mp4|webm|ogv|m4v)(\?|$)/i.test(url)) return httpTo(url, path.join(dir, 'clip' + (url.match(/\.(mp4|webm|ogv|m4v)(\?|$)/i)[0].replace(/\?$/, '') || '.mp4')), onProgress);
  let yt = await ytdlp(ytdlpPath);
  if (!yt) { onStatus('Getting yt-dlp (once - about 20 MB)…'); yt = await ytdlp(ytdlpPath, true, f => onProgress(f, { stage: 'Getting yt-dlp (once - about 20 MB)' })); onStatus(''); }
  if (!yt) throw new Error('Could not get yt-dlp - check the internet connection, or set where it is in Settings > Consoles');
  const f = path.join(dir, 'clip.%(ext)s');
  await new Promise((res, rej) => {
    const args = ['-f', 'bv*[height<=480][ext=mp4]+ba[ext=m4a]/b[height<=480][ext=mp4]/b[height<=480]/b', '--merge-output-format', 'mp4', '--no-playlist', '--download-sections', `*0-${max}`, '-o', f, '--newline'];
    if (ffmpeg) args.push('--ffmpeg-location', ffmpeg);
    const p = spawn(yt, [...args, url], { windowsHide: true });
    // yt-dlp prints "[download]  41.2% of 12.30MiB at 1.20MiB/s ETA 00:09"; with --download-sections ffmpeg does the
    // download and only its own "time=… size=…" report comes out (on stderr), so both are read
    const tick = ticker(onProgress), meter = ffmpegMeter(tick, 'Downloading', max); tick(-1, { stage: 'Finding the clip' }, true);
    let err = ''; p.stderr.on('data', d => { err = (err + d).slice(-4000); meter(d); });
    p.stdout.on('data', d => { for (const line of String(d).split(/[\r\n]+/)) {
      const m = /\[download\]\s+([\d.]+)%(?:\s+of\s+~?\s*([\d.]+\s*\w+))?(?:\s+at\s+([\d.]+\s*\w+\/s))?(?:\s+ETA\s+([\d:]+))?/.exec(line);
      if (m) tick(+m[1] / 100, { stage: 'Downloading', detail: [m[2] && m[2].replace(/i?B$/, 'B'), m[3] && m[3].replace('iB', 'B'), m[4] && m[4] !== 'Unknown' && m[4] + ' left'].filter(Boolean).join(' · ') });
      else if (/\[Merger\]|\[VideoConvertor\]|\[FixupM/.test(line)) tick(-1, { stage: 'Putting the video and sound together' }, true);
      else if (/\[info\].*Downloading/.test(line)) tick(-1, { stage: 'Starting the download' }, true); } });
    p.on('error', rej); p.on('close', c => c === 0 ? res() : rej(new Error('yt-dlp: ' + (err.trim().split('\n').pop() || 'failed'))));
  });
  const got = fs.readdirSync(dir).find(n => /^clip\./.test(n)); if (!got) throw new Error('yt-dlp made no file');
  return path.join(dir, got);
}
module.exports = { videoSearch, videoGet, emumoviesTest, screenscraperTest, ssBuiltIn: () => !!ssBuiltIn(), SS_SYS, EM_SYS, _score: score, _toMp4: toMp4 };
