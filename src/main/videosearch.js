// Gameplay clips for a console game's TV (Edit info > Gameplay video > Web…): found on the Internet Archive (its video files
// download directly) and on YouTube through DuckDuckGo's video search (those download with yt-dlp, when it is installed or set
// in Settings). A clip is saved as an MP4 (or WebM) in the temporary folder; Edit info then copies it in as the game's video.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');
const { UA } = require('./browserua');

async function get(url, { as = 'text', headers = {}, timeout = 20000 } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...headers }, signal: ac.signal, redirect: 'follow' });
    if (!r.ok) { let why = ''; try { why = (await r.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200); } catch {} const e = new Error(`HTTP ${r.status}` + (why ? ': ' + why : '')); e.status = r.status; e.body = why; throw e; }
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
// (an arcade game's ROM name does as well as its title: both are tried)
async function screenscraper(game, con, cred, { arcade = null, own = true } = {}) {
  if (!ssKey(cred)) return [];
  const SS = require('./ssart'), games = con === 'arcade' ? await SS.arcadeGames(game, arcade, cred, { own, enough: g => g.medias.some(m => /^video/.test(m.type) && m.url) }) : await SS.consoleGames(game, SS_SYS[con], cred);
  const out = [];
  for (const g of games) {
    const names = g.noms.map(n => n.text), title = (g.name || game) + (g.system ? ` (${g.system})` : '');
    const vids = (g.medias || []).filter(m => /^video/.test(m.type) && m.url).sort((a, b) => (b.type === 'video-normalized') - (a.type === 'video-normalized'));
    const thumb = ((g.medias || []).find(m => m.type === 'ss' && m.url) || {}).url || '';
    for (const v of vids.slice(0, 2)) out.push({ kind: 'screenscraper', title: title + (v.type === 'video-normalized' ? ' - normalized' : ''), url: hide({ how: 'http', url: v.url, ext: '.' + (v.format || 'mp4') }), page: `https://www.screenscraper.fr/gameinfos.php?gameid=${g.id}`, thumbFetch: thumb, seconds: 0, size: +v.size || 0, source: 'ScreenScraper', rank: Math.max(...names.map(n => score(n, game)), 0) + 1 + (g.by ? 2 : 0) });          // (by: found by its ROM's name)
  }
  return out;
}

// ---- Arcade Database (arcadedb.js): its own short clip of an arcade game, by the ROM set's name, and the YouTube video it points to
async function arcadeDb(game, { arcade = null, own = true, setsFor = null } = {}) {
  const A = require('./arcadedb'), sets = own && arcade ? [[arcade.parent || arcade.name, arcade.title], [arcade.name, arcade.title]] : setsFor ? setsFor(game) : [], out = [], seen = new Set();
  for (const [set, name] of sets.filter(([s], i, a) => s && a.findIndex(x => x[0] === s) === i).slice(0, 3)) {
    const r = await A.media(set); if (!r) continue; const v = A.videoOf(r), title = `${String(name || set).replace(/\s*\([^)]*\)/g, '')} (${set})`, thumb = A.pictureFor(r, 'snap'), hd = r.url_video_shortplay_hd;
    const add = (url, what, x) => { if (!url || seen.has(url)) return; seen.add(url); out.push({ kind: 'arcadedb', title: title + what, page: A.page(set), thumbFetch: thumb, seconds: 0, size: 0, source: 'Arcade Database', rank: 3, ...x }); };
    add(v.clip, '', { url: hide({ how: 'http', url: v.clip, ext: '.mp4' }) }); if (typeof hd === 'string' && /^https?:/i.test(hd) && hd !== v.clip) add(hd, ' - larger', { url: hide({ how: 'http', url: hd, ext: '.mp4' }), rank: 2.9 });
    if (v.youtube) add('yt:' + v.youtube, ' - on YouTube', { url: 'https://www.youtube.com/watch?v=' + v.youtube, page: 'https://www.youtube.com/watch?v=' + v.youtube, source: 'YouTube, by way of Arcade Database', rank: 2.8 });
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
// ScreenScraper's refusals, in English (its API answers in French, with these status codes)
function ssWhy(e) {
  const b = String(e.body || e.message || ''), st = e.status;
  if (/d[ée]veloppeur/i.test(b)) return 'it did not accept the developer key (the ID and password Digi-Deck uses for the API). If you typed your own under "Your own developer key", check it, or clear both boxes to use the built-in one. A new developer account can also take a while before ScreenScraper switches its API access on.';
  if (/identifiant|login|mot de passe|password/i.test(b) || st === 403) return 'it did not accept the user name or password' + (b ? ` (it said: "${b}")` : '');
  if (st === 401 || /non membre|non-member/i.test(b)) return 'the site is busy and only lets registered members in just now - fill in your account, or try later';
  if (st === 423 || /ferm[ée]/i.test(b)) return 'ScreenScraper has closed its API for now (maintenance) - try later';
  if (st === 426 || /blacklist/i.test(b)) return 'ScreenScraper has blocked this app\'s name (softname) - the developer key needs looking at';
  if (st === 429) return 'too many lookups at once - try again in a minute';
  if (st === 430 || st === 431) return 'this account has used its lookups for today';
  return b ? `it said: "${b}"` : String(e.message || e);
}
async function screenscraperTest(cred) {
  cred = cred || {};
  const key = ssKey(cred); if (!key) return { ok: false, message: NO_KEY + '.' };
  const own = !!(cred.ssDevId && cred.ssDevPassword), keyName = own ? 'your own developer key' : 'Digi-Deck\'s built-in developer key';
  // 1. the developer key on its own (the servers' status needs nothing else)
  let busy = false;
  try {
    const js = await get('https://api.screenscraper.fr/api2/ssinfraInfos.php?' + new URLSearchParams({ ...key, output: 'json' }), { as: 'json', timeout: 25000 });
    const srv = js.response && js.response.serveurs; busy = !!(srv && srv.closefornomember === '1');
  } catch (e) {
    if (e.name === 'AbortError' || /fetch failed|ENOTFOUND|ECONN|ETIMEDOUT/i.test(e.message)) return { ok: false, message: 'Could not reach ScreenScraper - is this computer online? (' + e.message + ')' };
    return { ok: false, message: `ScreenScraper refused ${keyName}: ${ssWhy(e)}` };
  }
  if (!cred.ssUser) return { ok: true, message: `${keyName[0].toUpperCase() + keyName.slice(1)} works. Without your own account you get fewer lookups a day${busy ? ', and the site is busy (members only just now)' : ', and none while the site is busy'}.` };
  // 2. the user's account
  try {
    const js = await get('https://api.screenscraper.fr/api2/ssuserInfos.php?' + new URLSearchParams({ ...key, output: 'json', ssid: cred.ssUser, sspassword: cred.ssPassword || '' }), { as: 'json', timeout: 25000 });
    const u = js.response && js.response.ssuser;
    if (!u || !u.id) return { ok: false, message: `The developer key works, but ScreenScraper did not accept "${cred.ssUser}" with that password. Use your screenscraper.fr user name (not your email address), and the password you log in to the website with.` };
    return { ok: true, message: `Logged in as ${u.id}: ${u.requeststoday || 0} of ${u.maxrequestsperday || '?'} lookups used today${busy ? ' (the site is busy: members only just now)' : ''}.` };
  } catch (e) {
    return { ok: false, message: `The developer key works, but ScreenScraper refused your account: ${ssWhy(e)}. Use your screenscraper.fr user name (not your email address), and the password you log in to the website with.` };
  }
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
async function videoSearch(q, { log = () => {}, ytdlpPath, game = '', con = '', cred = {}, only = '', arcade = null, own = true, setsFor = null } = {}) {
  const errors = [];
  const safe = (name, p) => p.catch(e => { log('video search', name, e.message); errors.push(`${name}: ${e.message}`); return []; });
  const g = game || q.replace(/\b(arcade\s+)?gameplay\b/i, '').trim();
  const want = k => !only || only === 'all' || only === k, none = Promise.resolve([]);
  if (only === 'screenscraper' && !ssKey(cred)) throw new Error(NO_KEY);
  if (!EMUMOVIES && only === 'emumovies') only = 'all';
  const [adb, ss, em, a, w0] = await Promise.all([con === 'arcade' && want('arcadedb') ? safe('Arcade Database', arcadeDb(g, { arcade, own, setsFor })) : none, want('screenscraper') ? safe('ScreenScraper', screenscraper(g, con, cred, { arcade, own }).catch(e => { throw e.status ? new Error(ssWhy(e)) : e; })) : none, EMUMOVIES && want('emumovies') ? safe('EmuMovies', emumovies(g, con, cred, log)) : none,
    want('archive') ? safe('Internet Archive', archive(q)) : none, want('youtube') ? safe(only === 'youtube' ? 'YouTube' : 'web', duckVideos(only === 'youtube' ? q + ' youtube' : q)) : none]);
  const w = only === 'youtube' ? w0.filter(r => /youtube\.com|youtu\.be/i.test(r.url || '')) : w0;
  const yt = await ytdlp(ytdlpPath);
  const sites = [...ss, ...adb, ...em].sort((x, y) => y.rank - x.rank);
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
async function httpTo(url, f, onProgress, signal) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow', signal }); if (!r.ok) { const e = new Error(`The download failed (${r.status})`); e.status = r.status; try { e.body = (await r.text()).trim().slice(0, 200); } catch {} throw e; }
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
// ---- clips for a whole shelf of games (Console shelves > Get gameplay videos…): small ones, chosen without anyone looking, so only
// what is surely the game is taken - a game with no clip is better than one with another game's.
// ScreenScraper's copies of a game's clip, the smallest file first (it keeps most twice: as it was sent in, and "normalized")
const ssClips = hit => ((hit && hit.medias) || []).filter(m => /^video(-normalized)?$/.test(m.type) && m.url).map(m => ({ url: m.url, size: +m.size || 0, ext: '.' + String(m.format || 'mp4').toLowerCase(), normalized: m.type === 'video-normalized' }))
  .sort((a, b) => (a.size || 1e12) - (b.size || 1e12) || b.normalized - a.normalized);

// how each console is written in the title of a video, and what to call it in a search
const CON_IS = {
  nes: ['NES', /\bnes\b|famicom|nintendo entertainment/], snes: ['SNES', /\bsnes\b|super nintendo|super famicom|\bsfc\b/], n64: ['N64', /\bn ?64\b|nintendo 64/], gb: ['Game Boy', /game ?boy(?! (advance|colou?r))|\bgb\b/], gbc: ['Game Boy Color', /game ?boy colou?r|\bgbc\b/],
  gba: ['GBA', /game ?boy advance|\bgba\b/], ds: ['Nintendo DS', /\bn?ds\b/], '3ds': ['3DS', /\b3 ?ds\b/], gamecube: ['GameCube', /game ?cube|\bgcn?\b|\bngc\b/], virtualboy: ['Virtual Boy', /virtual ?boy|\bvb\b/],
  sms: ['Master System', /master ?system|\bsms\b/], gamegear: ['Game Gear', /game ?gear|\bgg\b/], genesis: ['Genesis', /genesis|mega ?drive|\bs?md\b/], '32x': ['32X', /\b32x\b/], segacd: ['Sega CD', /sega ?cd|mega ?cd/],
  arcade: ['arcade', /\barcade\b|\bmame\b|coin ?op|\bneo ?geo\b|\bmvs\b|\bcps ?(1|2|3|i+)?\b|\bnaomi\b|atomiswave|\b(sega )?model ?[123]\b/],
  saturn: ['Saturn', /saturn/], dreamcast: ['Dreamcast', /dreamcast|\bdc\b/], ps1: ['PS1', /\bps ?1\b|\bpsx\b|\bpsone\b|\bps one\b|playstation(?! ?[2-5]\b| portable| vita| network)/], ps2: ['PS2', /\bps ?2\b|playstation ?2/],
};
const NUM = { ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8', ix: '9' };
const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’‘`´.]/g, '').replace(/\b(ii|iii|iv|vi|vii|viii|ix)\b/g, r => NUM[r]);
// words that say something about a video, not about which game it is: these may stand right beside the game's name
const ABOUT = new Set(('gameplay longplay longplays playthrough walkthrough lets let play playing plays full complete entire whole game video videos no commentary hd uhd 4k fps part pt ep episode stage level attract mode intro opening title screen ending all boss bosses speedrun tas ' +
  'run any by on for from of real hardware original rgb emulator usa us eu europe japan japanese jp ntsc pal version retro classic old school sega nintendo sony console first minutes minute mins min hour hours with sound live quick look raw footage recording capcom capcoms konami konamis disney disneys namco taito 16 bit 8bit 16bit 32bit 64bit').split(' '));
const BAD = /\b(review|reviews|reviewed|trailer|commercial|advert|unboxing|reaction|reacts?|ost|soundtrack|music|theme|remix|cover|top \d+|ranking|ranked|tutorial|cheats?|cheat codes|how to|retrospective|history|documentary|analysis|versus|vs|comparison|hack|romhack|rom hack|remake|remaster|remastered|fan ?game|homebrew|beta|prototype|proto|unreleased|podcast|every game|all games|collection|mod|mods|glitch|glitches|port to|for pc|quiz|facts|secrets)\b/;
// the names a game goes by in the library: "Streets of Rage (W) / Bare Knuckle (J)" is either
const clipNames = title => [...new Set(String(title || '').split(/\s\/\s/).map(n => n.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 3);
// how surely a video, going by its title, is someone playing this game on this console: 0 = not (or can't tell)
function clipRank(video, name, con) {
  const t = plain(video), flat = t.replace(/[^a-z0-9]+/g, ' ').trim(), g = plain(name).replace(/[^a-z0-9]+/g, ' ').trim(), is = CON_IS[con]; if (!g || !is) return 0;
  if (!is[1].test(flat)) return 0;                                          // (the console has to be named: most games came out on several)
  const own = ' ' + g + ' ', rest = (' ' + flat + ' ').replace(own, ' ').trim();                 // (what the title says besides the game's name)
  const bad = rest.match(BAD); if (bad && !own.includes(' ' + bad[1] + ' ')) return 0;
  // the game's name, word for word (a "the" or "a" more or less, and the punctuation, don't matter)
  const tok = t.match(/[a-z0-9]+|[^a-z0-9\s]+/g) || [], small = w => w === 'the' || w === 'a' || w === 'an', joined = g.split(' ').filter(w => !small(w)).join(''); if (!joined) return 0;
  // the console's name starting at a word (dir 1) or ending at it (dir -1), up to three words long
  const conRe = new RegExp('^(?:' + is[1].source + ')$'), isCon = (i, dir) => { for (let n = 1; n <= 3; n++) if (conRe.test((dir > 0 ? tok.slice(i, i + n) : tok.slice(Math.max(0, i - n + 1), i + 1)).join(' '))) return true; return /^(famicom|genesis|megadrive|nintendo|sega|sony|playstation|console|snes|nes)$/.test(tok[i]) && con !== 'arcade'; };
  const word = w => /^[a-z0-9]/.test(w || ''), about = (i, dir) => ABOUT.has(tok[i]) || /^\d{3,4}[pi]$|^\d+fps$|^(19|20)\d\d$/.test(tok[i]) || isCon(i, dir);
  let best = 0;
  for (let i = 0; i < tok.length; i++) {
    // (compared without spaces, so "OutRun" is "Out Run" and "Pac-Man" is "Pacman")
    let run = '', e = i; if (!word(tok[i]) || small(tok[i])) continue; for (; e < tok.length && run.length < joined.length; e++) if (word(tok[e]) && !small(tok[e])) { run += tok[e]; if (!joined.startsWith(run)) break; }
    if (run !== joined) continue;
    // what stands right before and after it: another word there makes it a longer name - another game (Super Castlevania, Sonic the Hedgehog 2)
    let r = 1, b = i - 1; while (b >= 0 && small(tok[b])) b--;
    if (b >= 0 && word(tok[b]) && !about(b, -1) && !/^\d+$/.test(tok[b])) continue;
    if (e < tok.length && word(tok[e])) { if (!about(e, 1)) continue; }
    else if (e < tok.length && /^[:\-–—~]/.test(tok[e]) && word(tok[e + 1]) && !about(e + 1, 1)) r -= 0.8;          // (": Bloodlines" - most likely a subtitle)
    best = Math.max(best, r);
  }
  if (!best) return 0;
  if (/longplay|play ?through|gameplay|walkthrough|lets play|full game/.test(flat)) best += 0.3;
  if (/no commentary|without commentary/.test(flat)) best += 0.2;
  if (/speed ?run|\btas\b|world record|\bwr\b/.test(flat)) best -= 0.2;
  if (/\b(intro|opening|ending|endings|boss|bosses|game over|title screen|credits)\b/.test(flat)) best -= 0.3;
  return best;
}
// a program and whatever it started, ended (on Windows yt-dlp runs as a second process)
function endAll(p) { if (!p || p.exitCode !== null) return; if (process.platform === 'win32' && p.pid) execFile('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }, () => {}); else try { p.kill('SIGKILL'); } catch {} }
// runs yt-dlp, ended if the user stops the job or it takes too long: its output
function ytRun(yt, args, { isCancelled = () => false, timeout = 180000, onLine } = {}) {
  return new Promise((res, rej) => {
    const p = spawn(yt, args, { windowsHide: true }); let out = '', err = '', why = ''; const t0 = Date.now();
    const watch = setInterval(() => { if (isCancelled()) why = 'stopped'; else if (Date.now() - t0 > timeout) why = 'yt-dlp took too long'; if (why) { clearInterval(watch); endAll(p); } }, 250);
    p.stdout.on('data', d => { out += d; if (onLine) onLine(String(d)); }); p.stderr.on('data', d => { err = (err + d).slice(-6000); if (onLine) onLine(String(d)); });
    p.on('error', e => { clearInterval(watch); rej(e); });
    p.on('close', c => { clearInterval(watch); if (why) return rej(new Error(why)); if (c === 0) return res(out); const last = err.trim().split('\n').filter(l => /ERROR/i.test(l)).pop() || err.trim().split('\n').pop() || 'yt-dlp failed'; rej(new Error(last.replace(/^ERROR:\s*/, '').slice(0, 300))); });
  });
}
// YouTube, searched by yt-dlp itself (its own search has no limit on how many follow each other): the videos that are surely this game being played, best first
async function ytFind(yt, name, con, { isCancelled } = {}) {
  const out = await ytRun(yt, ['--flat-playlist', '--dump-single-json', '--no-warnings', '--ignore-config', `ytsearch12:${name} ${(CON_IS[con] || [''])[0]} gameplay`], { isCancelled, timeout: 60000 });
  let j; try { j = JSON.parse(out); } catch { throw new Error('YouTube\'s answer could not be read'); }
  return (j.entries || []).filter(v => v && v.id && !/is_live|is_upcoming/.test(v.live_status || '') && !(v.duration && v.duration < 40)).map((v, i) => ({ url: 'https://www.youtube.com/watch?v=' + v.id, title: v.title || '', seconds: +v.duration || 0, rank: clipRank(v.title || '', name, con) - (v.duration > 4 * 3600 ? 0.2 : 0) - i * 0.01 }))
    .filter(v => v.rank >= 0.7).sort((a, b) => b.rank - a.rank);
}
// one minute of a video, from past its beginning (logos, menus), in its smallest version that still has 240 lines - about what the
// consoles themselves drew - and without its sound, which the TV never plays
async function ytPiece(yt, v, dir, { ffmpeg, onProgress = () => {}, isCancelled } = {}) {
  const from = !v.seconds ? 60 : v.seconds > 240 ? 75 : v.seconds > 100 ? 20 : 0, to = v.seconds ? Math.min(from + 60, v.seconds) : from + 60;
  const tick = ticker(onProgress), meter = ffmpegMeter(tick, 'Downloading', to - from); tick(-1, { stage: 'Downloading' }, true);
  await ytRun(yt, ['-f', 'bv[ext=mp4]/bv/wv*/w', '-S', 'res:240,+size,+br', '--no-playlist', '--ignore-config', '--download-sections', `*${from}-${to}`, '-o', path.join(dir, 'clip.%(ext)s'), '--newline', ...(ffmpeg ? ['--ffmpeg-location', ffmpeg] : []), v.url], { isCancelled, timeout: 180000, onLine: meter });
  const got = fs.readdirSync(dir).find(n => /^clip\.(mp4|webm|mkv|m4v)$/.test(n)); if (!got) throw new Error('yt-dlp made no file');
  return path.join(dir, got);
}
// a clip from a plain address (ScreenScraper's), stopped as soon as the user says so
async function clipGet(c, dir, { ffmpeg, onProgress = () => {}, isCancelled = () => false } = {}) {
  const ac = new AbortController(), watch = setInterval(() => { if (isCancelled()) ac.abort(); }, 250);
  try { return await toMp4(await httpTo(c.url, path.join(dir, 'clip' + (/^\.\w{2,4}$/.test(c.ext) ? c.ext : '.mp4')), onProgress, ac.signal), ffmpeg, onProgress); }
  catch (e) { if (isCancelled()) throw new Error('stopped'); throw e; }
  finally { clearInterval(watch); }
}
// whether a file really is a picture that moves: ffmpeg can read it, and it has a few seconds of video in it
const clipOk = (file, ffmpeg) => new Promise(res => {
  let n = 0; try { n = fs.statSync(file).size; } catch {} if (n < 2000) return res(false); if (!ffmpeg) return res(true);
  execFile(ffmpeg, ['-hide_banner', '-i', file], { timeout: 20000, windowsHide: true }, (e, _o, err) => { const t = String(err || ''), d = /Duration:\s*(\d+:\d+:\d+(?:\.\d+)?)/.exec(t); if (e && e.code === 'ENOENT') return res(true); res(/Stream #.*Video:/.test(t) && (!d || hms(d[1]) >= 2)); });
});
const clipDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'digideck-video-'));
module.exports = { videoSearch, videoGet, ssClips, clipNames, clipRank, ytFind, ytPiece, clipGet, clipOk, clipDir, ytTool: ytdlp, CON_IS, emumoviesTest, screenscraperTest, ssKey, ssWhy, ssBuiltIn: () => !!ssBuiltIn(), SS_SYS, EM_SYS, _score: score, _toMp4: toMp4 };
