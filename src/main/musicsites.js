// Game music from the web, for the console shelves and the arcade's NAOMI and Atomiswave games. Modland (modland.js) is searched by name;
// vgmrips.net and zophar.net are read a page of games at a time; and a few more sites open in a window of their own, where the user clicks
// what they want and it goes onto the shelf.
// vgmrips and Zophar: pick a console, see its games page by page, download one.
// Both sites are read the way a browser sees them (a hidden window: vgmrips sits behind a check only a browser passes), and the
// files are fetched by that browser too, as if their links had been clicked. From Zophar only the emulated music files (NSF, SPC,
// VGM, PSF...) are taken - the MP3s only when a game has nothing else.
const fs = require('fs');
const path = require('path');
const PART = 'persist:websearch';
const { UA, session: webSession, refererFor } = require('./browserua');

// each console's lists on vgmrips (a console can have several: Mega Drive and Genesis, NES and Famicom - they follow on from each other;
// it has none for the Master System and Game Gear), and how Zophar's link to it reads (it has none for the 32X, Sega CD and Virtual Boy)
const VGMRIPS = {
  nes: ['nintendo/nintendo-entertainment-system', 'nintendo/family-computer', 'nintendo/family-computer-disk-system'], gb: ['nintendo/game-boy', 'nintendo/game-boy-color'], virtualboy: ['nintendo/virtual-boy'],
  genesis: ['sega/mega-drive', 'sega/genesis'], '32x': ['sega/32x'], segacd: ['sega/sega-cd'],
};
const ZOPHAR = {
  nes: /nes-nsf|nintendo-nes|\/nes\b/, snes: /snes-spc|super-nintendo/, n64: /n64|nintendo-64/, gb: /gameboy-gbs|game-boy-gbs|\/gameboy\b|\/game-boy\b/, gbc: /gameboy-color|game-boy-colou?r|gameboy-gbs/,
  gba: /gameboy-advance|game-boy-advance|gba/, ds: /nintendo-ds|2sf/, '3ds': /3ds/, gamecube: /gamecube/,
  sms: /master-system/, gamegear: /game-gear/, genesis: /genesis|mega-drive|megadrive/, saturn: /saturn/, dreamcast: /dreamcast/,
  ps1: /playstation-psf|\/playstation\b|psx|playstation-1/, ps2: /playstation2|playstation-2|ps2/,
  arcade: /dreamcast/,                                             // (its NAOMI games are among the Dreamcast's)
};
const SITE = { vgmrips: 'https://vgmrips.net', zophar: 'https://www.zophar.net' };
// the sites that open in a window, and where each console is on them. JoshW's archive has a site for each kind of music file, in folders by
// letter; it asks programs that read sites by themselves to keep out, so Digi-Deck only shows it: finding and clicking is up to the user
const JOSHW = { nes: 'nsf', snes: 'spc', n64: 'usf', gb: 'gbs', gbc: 'gbs', gba: 'gsf', ds: '2sf', '3ds': '3sf', gamecube: 'gcn', sms: 'kss', gamegear: 'kss', genesis: 'smd', segacd: 'smd', saturn: 'ssf', dreamcast: 'dsf', arcade: 'dsf', ps1: 'psf', ps2: 'psf2' };
const BROWSE = {
  joshw: { name: 'JoshW\'s archive', url: (con, letter) => JOSHW[con] && `https://${JOSHW[con]}.joshw.info/${letter ? letter + '/' : ''}`, find: con => con === 'arcade' ? 'Open the letter your game starts with. The arcade versions have (Naomi) or (Atomiswave) in their names; (Naomi) ones and Dreamcast ones both play.' : 'Open the letter your game starts with, then click its file.' },
  smspower: { name: 'SMS Power', url: con => (con === 'sms' || con === 'gamegear') && 'https://www.smspower.org/Music/Index', find: () => 'Open VGMs, pick the game, then its download.' },
  project2612: { name: 'Project 2612', url: con => con === 'genesis' && 'https://project2612.org/', find: () => 'Open the list of games, pick one, then its download.' },
  snesmusic: { name: 'SNESmusic', url: con => con === 'snes' && 'https://www.snesmusic.org/', find: () => 'Search for a game, open it, then click its download.' },
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hostOf = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return 'the site'; } };
// a page that is a check on the visitor, not what was asked for: some pass by themselves (vgmrips'), some want the user to answer
const CHECK = /not a bot|verify(ing)? (that )?you( a|')re (a )?human|are you (a )?human|i am human|just a moment|checking your browser|security (check|verification)|captcha|cf-chl-|anubis/i;
// what a file is by its first bytes: an archive the shelves can open, or null
function archiveType(b) {
  if (b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5)) return '.zip';
  if (b.length > 5 && b.readUInt32BE(0) === 0x377abcaf) return '.7z';
  if (b.toString('latin1', 0, 4) === 'Rar!') return '.rar';
  return null;
}
// the name a download is kept under: the site's own, less what only means something there ("Time Trax (EMU).zophar.zip" -> "Time Trax.zip")
function fileName(raw, ext, mp3) {
  let n = String(raw || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\.zophar(?=\.\w+$)/i, '').replace(/\s*\(EMU\)(?=\.\w+$)/i, '').trim();
  if (!/\.(zip|7z|rar|rsn)$/i.test(n)) n = (n || 'download') + ext;
  if (mp3 && !/mp3/i.test(n)) n = n.replace(/(\.[^.]+)$/, ' (MP3)$1');
  return n;
}

class MusicSites {
  constructor({ log, sites, modland } = {}) { this.log = log || (() => {}); this.at = { ...SITE, ...(sites || {}) }; this.modland = modland || null; this.wins = {}; this.idle = {}; this.zSys = {}; this.vLen = {}; this.turn = Promise.resolve(); }
  // the hidden browser windows: 'read' for the lists and the games' pages, 'get' for the downloads (so turning to the next page of
  // games doesn't stop a file that is on its way). Closed after two minutes with nothing to do.
  window(kind) {
    const { BrowserWindow } = require('electron'); webSession(PART); let w = this.wins[kind];
    if (!w || w.isDestroyed()) {
      w = this.wins[kind] = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { offscreen: true, images: false, partition: PART } });
      w.webContents.setUserAgent(UA); w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    }
    clearTimeout(this.idle[kind]); return w;
  }
  rest(kind) { clearTimeout(this.idle[kind]); this.idle[kind] = setTimeout(() => { const w = this.wins[kind]; delete this.wins[kind]; try { w.destroy(); } catch {} }, 120000); if (this.idle[kind].unref) this.idle[kind].unref(); }
  // a window the user can see, for a check the page can't pass by itself: the user answers it - the app never does
  shown(host) {
    const { BrowserWindow } = require('electron'); webSession(PART);
    const w = new BrowserWindow({ width: 900, height: 720, autoHideMenuBar: true, title: `${host} wants to check you're human - answer it here and this window closes by itself`, webPreferences: { partition: PART } });
    w.webContents.setUserAgent(UA); w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.on('page-title-updated', e => e.preventDefault());
    return w;
  }
  // what a window is showing: its title and the start of its text
  look(w) { return Promise.race([w.webContents.executeJavaScript(`({ title: document.title || '', text: (document.body ? document.body.innerText : '').slice(0, 1500), marks: !!document.querySelector('#anubis_challenge, [id^="cf-chl"], [class*="captcha" i], iframe[src*="challenges.cloudflare.com"]') })`), sleep(4000).then(() => null)]).catch(() => null).then(p => p && ({ ...p, check: p.marks || CHECK.test(p.title + '\n' + p.text) })); }

  // a page's links (address and text), once it has the kind wanted (vgmrips' check works for a few seconds, then moves on to the page)
  // One page at a time: turning pages quickly mustn't read one page's links as another's.
  links(url, want, opts) { const run = () => this._links(url, want, opts), p = (this.reading || Promise.resolve()).then(run, run); this.reading = p.catch(() => {}); return p; }
  async _links(url, want = /./, { onStatus = () => {} } = {}) {
    const host = hostOf(url); let w = this.window('read'), status = 0, failed = '';
    const onNav = (_e, _u, code) => { status = code; failed = ''; }, onFail = (_e, code, desc, _u, main) => { if (main && code !== -3) failed = desc || 'error ' + code; };
    const read = async win => win.isDestroyed() ? [] : Promise.race([win.webContents.executeJavaScript(`[...document.querySelectorAll('a[href]')].map(a => ({ href: a.href, text: (a.innerText || a.title || '').trim().replace(/\\s+/g, ' '), cls: a.className || '' }))`), sleep(4000).then(() => [])]).catch(() => []);
    w.webContents.on('did-navigate', onNav); w.webContents.on('did-fail-load', onFail);
    try {
      await Promise.race([w.loadURL(url).catch(() => {}), sleep(30000)]);
      let ls = [], page = null;
      for (let i = 0; i < 42; i++) {
        ls = await read(w); if (ls.some(l => want.test(l.href))) return { url: w.webContents.getURL(), links: ls, status };
        if (failed) throw new Error(`Could not reach ${host} (${failed.replace(/^net::/, '')}) - is this computer online?`);
        page = await this.look(w); if (!(page && page.check) && i >= (status >= 400 ? 1 : 12)) return { url: w.webContents.getURL(), links: ls, status };     // (not a check, and nothing wanted on it)
        await sleep(600);
      }
      // a check that didn't pass by itself: shown to the user
      onStatus({ human: host }); this.log('music sites:', host, 'wants the user to answer a check'); w = null; const s = this.shown(host);
      try {
        s.loadURL(url).catch(() => {});
        for (let i = 0; i < 180 && !s.isDestroyed(); i++) { await sleep(1000); ls = await read(s); if (ls.some(l => want.test(l.href))) return { url: s.webContents.getURL(), links: ls, status: 200 }; }
        throw new Error(`${host} wants to check you're human first - try again, and answer it in the window that opens`);
      } finally { if (!s.isDestroyed()) s.destroy(); }
    } finally { const r = this.wins.read; if (r && !r.isDestroyed()) { r.webContents.removeListener('did-navigate', onNav); r.webContents.removeListener('did-fail-load', onFail); } this.rest('read'); }
  }
  // where a console's (or the arcade's) music can be got: [{ id, name, how: 'search' | 'pages' | 'window', find }], the best first
  sites(con) {
    const l = []; if (this.modland && this.modland.has(con)) l.push({ id: 'modland', name: 'Modland', how: 'search' });
    if (VGMRIPS[con]) l.push({ id: 'vgmrips', name: 'vgmrips.net', how: 'pages' }); if (ZOPHAR[con]) l.push({ id: 'zophar', name: 'zophar.net', how: 'pages' });
    for (const [id, b] of Object.entries(BROWSE)) if (b.url(con)) l.push({ id, name: b.name, how: 'window', find: b.find(con) }); return l;
  }
  // a site in a window of its own, for the user to look round in. Every archive or music file they click there is put in <dir> and handed on
  // (onFile), and the window stays open for the next one. `game`: opened at the letter it starts with, where the site goes by letters
  open(site, con, dir, { game = '', onFile = async () => {}, onProgress = () => {}, onClosed = () => {} } = {}) {
    const b = BROWSE[site], letter = (/[a-z]/.exec(String(game).toLowerCase().replace(/^(the|a) /, '').charAt(0)) || [''])[0], url = (this.at[site] && this.at[site](con, letter)) || (b && b.url(con, letter)); if (!url) throw new Error('That site has nothing for this console');
    const { BrowserWindow } = require('electron'), ses = webSession(PART), was = this.browsing; if (was && !was.isDestroyed()) was.destroy();
    const w = this.browsing = new BrowserWindow({ width: 1080, height: 800, autoHideMenuBar: true, title: `${b.name} - click a game's file and it goes on your shelves`, webPreferences: { partition: PART } }), wc = w.webContents, ids = [wc]; let busy = 0;
    wc.setUserAgent(UA); wc.setAudioMuted(true); w.on('page-title-updated', e => e.preventDefault()); wc.setWindowOpenHandler(({ url: u }) => { if (/^https?:/i.test(u)) w.loadURL(u).catch(() => {}); return { action: 'deny' }; });
    // (a line across the foot of the page: how the download is getting on)
    const say = (t, state = '') => { if (!w.isDestroyed()) { w.setTitle(t); wc.executeJavaScript(`(() => { let d = document.getElementById('digideck-say'); if (!d) { d = document.createElement('div'); d.id = 'digideck-say'; document.documentElement.append(d); } d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;padding:12px 18px;font:600 15px system-ui,sans-serif;color:#fff;background:' + ${JSON.stringify(state === 'bad' ? '#8c1f2b' : state === 'ok' ? '#1c6b3a' : '#1d3b6e')}; d.textContent = ${JSON.stringify(t)}; })()`).catch(() => {}); } };
    const onDl = async (_e, it, from) => {
      if (!ids.includes(from)) return; const raw = it.getFilename() || 'download', ok = /\.(zip|7z|rar|rsn|nsfe?|spc|gbs|vg[mz]|kss|hes|sgc)$/i.test(raw), part = path.join(dir, `${raw.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')}.${Date.now().toString(36)}.part`), name = raw.replace(/\.\w+$/, '');
      if (!ok) { it.cancel(); say(`${raw} isn't a file Digi-Deck can put on the shelves (it takes zip, 7z, rar and rsn, and single music files)`, 'bad'); return; }
      try { fs.mkdirSync(dir, { recursive: true }); it.setSavePath(part); } catch (e) { it.cancel(); say(e.message, 'bad'); return; }
      busy++; say(`Downloading ${raw}…`); it.on('updated', () => { const got = it.getReceivedBytes(), total = it.getTotalBytes(); onProgress({ title: name, got, total }); if (total > 0) w.isDestroyed() || w.setTitle(`${Math.floor(got / total * 100)}% - ${raw}`); });
      it.once('done', async (_e2, state) => {
        busy--; try {
          if (state !== 'completed') throw new Error(`${raw}: the download was ${state === 'cancelled' ? 'stopped' : 'cut off part way - click it again'}`);
          const fd = fs.openSync(part, 'r'), head = Buffer.alloc(256); let n = 0; try { n = fs.readSync(fd, head, 0, 256, 0); } finally { fs.closeSync(fd); } if (!n || /^\s*<(!doctype|html)/i.test(head.toString('latin1', 0, n))) throw new Error(`${raw}: the site sent a web page instead of the file`);
          const type = archiveType(head.subarray(0, n)), ext = (/\.\w+$/.exec(raw) || [''])[0].toLowerCase(), fin = fileName(raw, type || ext), at = path.join(dir, /\.(zip|7z|rar|rsn)$/i.test(raw) ? fin : raw.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')); let file = at;
          for (let i = 2; ; i++) { try { fs.renameSync(part, file); break; } catch (e) { if (i > 9) throw e; file = at.replace(/(\.[^.]+)$/, ` (${i})$1`); } }
          say(`${raw}: ${await onFile(file, name) || 'added to your shelves'}. Click another, or close this window.`, 'ok');
        } catch (e) { try { fs.rmSync(part, { force: true }); } catch {} say(String(e.message || e), 'bad'); onProgress({ title: name, error: String(e.message || e) }); }
      });
    };
    ses.on('will-download', onDl); w.on('closed', () => { ses.removeListener('will-download', onDl); if (this.browsing === w) this.browsing = null; onClosed(); });
    w.loadURL(url).catch(e => { if (!w.isDestroyed() && !/ERR_ABORTED/.test(e.message)) w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<body style="font:16px system-ui;padding:40px;background:#10151c;color:#dfe6ee"><h2>${b.name} could not be reached</h2><p>${hostOf(url)} did not answer (${String(e.message).replace(/</g, '&lt;')}). Try again in a while.</p>`)).catch(() => {}); });
    return { url, name: b.name };
  }

  // one page of a console's games: [{ title, url, download? }], and whether there's a next page
  async list(site, con, page = 1, opts = {}) {
    if (site === 'vgmrips') {
      // where this page falls: in the first list, or that far into the one after it (how long each is, is known once one of its pages has been read)
      const lists = VGMRIPS[con] || [], len = this.vLen[con] = this.vLen[con] || []; if (!lists.length) return { games: [], next: false };
      let i = 0, p = page; while (i < lists.length - 1 && len[i] !== undefined && p > len[i]) { p -= len[i]; i++; }
      for (; i < lists.length; i++, p = 1) {
        const r = await this.links(`${this.at.vgmrips}/packs/system/${lists[i]}${p > 1 ? '?p=' + (p - 1) : ''}`, /\/packs\/pack\//, opts);
        // each pack in the list is its links in a row: its picture, its name, its zip
        const games = [], seen = new Map(); let cur = null;
        for (const l of r.links) {
          const m = l.href.match(/\/packs\/pack\/([^/?#]+)/);
          if (m) { cur = seen.get(m[1]); if (!cur) { cur = { title: '', url: l.href.split(/[?#]/)[0] }; seen.set(m[1], cur); games.push(cur); } if (l.text && !cur.title) cur.title = l.text; }
          else if (cur && !cur.download && /\.zip(\?|$)/i.test(l.href)) cur.download = l.href;
        }
        const named = games.filter(g => g.title);
        if (!named.length) { len[i] = p - 1; this.log('music sites: nothing at', lists[i], 'page', p, r.status); continue; }
        len[i] = Math.max(p, ...r.links.map(l => { const m = l.href.includes('/packs/system/') && l.href.match(/[?&]p=(\d+)/); return m ? +m[1] + 1 : 0; }));
        return { games: named, next: p < len[i] || i < lists.length - 1 };
      }
      return { games: [], next: false };
    }
    // Zophar: the console's page is found from the music index, then its games
    if (!this.zSys[con]) {
      const r = await this.links(this.at.zophar + '/music', /\/music\/[a-z0-9-]+/, opts);
      const sysLinks = r.links.filter(l => /^https?:\/\/[^/]+\/music\/[a-z0-9-]+\/?$/i.test(l.href));
      const hit = sysLinks.find(l => ZOPHAR[con].test(l.href)) || sysLinks.find(l => ZOPHAR[con].test(l.text.toLowerCase().replace(/\s+/g, '-')));
      if (!hit) throw new Error('Zophar has no music section for this console');
      this.zSys[con] = hit.href.replace(/\/$/, '');
    }
    const base = this.zSys[con], r = await this.links(page > 1 ? `${base}?page=${page}` : base, new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/[a-z0-9]'), opts);
    const games = [], seen = new Set();
    for (const l of r.links) { if (!l.href.startsWith(base + '/') || !l.text || seen.has(l.href)) continue; const rest = l.href.slice(base.length + 1); if (!rest || /[?#]/.test(rest) || rest.includes('/')) continue; seen.add(l.href); games.push({ title: l.text, url: l.href }); }
    return { games, next: r.links.some(l => l.href.startsWith(base) && new RegExp(`[?&]page=${page + 1}\\b`).test(l.href)) };
  }

  // a game's download: vgmrips' pack zip, Zophar's emulated files (the MP3s only when there is nothing else)
  async pick(site, game, opts = {}) {
    if (game.download) return { url: game.download, kind: 'vgm' };
    const r = await this.links(game.url, /\.(zip|7z|rar|rsn)(\?|$)/i, opts);
    const files = r.links.filter(l => /\.(zip|7z|rar|rsn)(\?|$)/i.test(l.href) || (/download/i.test(l.text) && /soundfiles|\/files\//i.test(l.href)));
    if (site === 'vgmrips') { const z = files[0]; if (!z) throw new Error('No download on that pack\'s page'); return { url: z.href, kind: 'vgm' }; }
    const isMp3 = l => /mp3|flac/i.test(l.href + ' ' + l.text);
    const emu = files.find(l => !isMp3(l)); if (emu) return { url: emu.href, kind: 'emu' };
    const mp3 = files.find(isMp3); if (mp3) return { url: mp3.href, kind: 'mp3' };
    throw new Error('No download on that game\'s page');
  }

  // A file, fetched by a browser window going to its address. (A request of the app's own doesn't do: the pass vgmrips' check gives is
  // for its pages only, so such a request gets the check instead of the file; and one that says which page it came from may not go
  // to another address, which is where Zophar keeps its files.) If the site's check comes up on the way, the page works through it
  // and is sent on to the file. Gives { file, name } - or { check: true } when the check wants an answer from the user.
  grab(w, url, page, dir, { onProgress = () => {}, human = false } = {}) {
    const ses = webSession(PART), wc = w.webContents, host = hostOf(url);
    return new Promise((res, rej) => {
      let item = null, over = false, busy = false, status = 0, failed = '', resumed = 0, moved = Date.now(), t0 = Date.now(), timer = null, plain = 0;
      const end = (err, val) => { if (over) return; over = true; clearInterval(timer); ses.removeListener('will-download', onDl); if (!w.isDestroyed()) { wc.removeListener('did-navigate', onNav); wc.removeListener('did-fail-load', onFail); } if (item && err) { try { item.cancel(); } catch {} } err ? rej(err) : res(val); };
      const onNav = (_e, _u, code) => { status = code; t0 = human ? t0 : Date.now(); plain = 0; };
      const onFail = (_e, code, desc, _u, main) => { if (main && code !== -3 && code !== -2) failed = desc || 'error ' + code; };
      const onDl = (_e, it, from) => {
        if (from !== wc || item) return; item = it; moved = Date.now();
        const name = it.getFilename(), part = path.join(dir, (name || 'download').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') + '.part'); let last = -1;
        try { fs.mkdirSync(dir, { recursive: true }); it.setSavePath(part); } catch (e) { it.cancel(); return end(e); }
        const say = () => { const got = it.getReceivedBytes(); if (got !== last) { last = got; moved = Date.now(); onProgress({ got, total: it.getTotalBytes() }); } };
        it.on('updated', (_e2, state) => { say(); if (state === 'interrupted') { if (it.canResume() && resumed++ < 3) setTimeout(() => { if (!over) it.resume(); }, 1000 * resumed); else end(new Error('The download was cut off part way - try again')); } });
        it.once('done', (_e2, state) => { if (state === 'completed') { say(); end(null, { file: part, name }); } else { try { fs.rmSync(part, { force: true }); } catch {} end(new Error('The download was cut off part way - try again')); } });
      };
      ses.on('will-download', onDl); wc.on('did-navigate', onNav); wc.on('did-fail-load', onFail);
      const ref = refererFor(url, page); w.loadURL(url, ref ? { httpReferrer: ref } : {}).catch(() => {});      // (it turns into a download, so as a page it "fails")
      timer = setInterval(async () => {
        if (over || busy) return; busy = true;
        try {
          if (w.isDestroyed()) return end(new Error(`${host} wants to check you're human first - try again, and answer it in the window that opens`));
          if (item) { if (Date.now() - moved > 60000) end(new Error(`${host} stopped sending the file - try again`)); return; }
          if (failed) return end(new Error(`Could not reach ${host} (${failed.replace(/^net::/, '')})`));
          if (human) { if (Date.now() - t0 > 180000) end(new Error(`${host} wants to check you're human first - try again, and answer it in the window that opens`)); return; }
          const waited = Date.now() - t0; if (!status) { if (waited > 45000) end(new Error(`${host} did not answer - try again in a minute`)); return; }
          const p = await this.look(w); if (over || item) return;
          if (p && p.check) { plain = 0; if (waited > 25000) end(null, { check: true }); return; }
          if (++plain < (status >= 400 ? 2 : 6)) return;                                   // (a page that is still moving on is given a few seconds)
          end(new Error(status === 404 || status === 410 ? `${host} no longer has that file (${status})` : status === 401 || status === 403 || status === 429 ? `${host} turned the download down (${status}) - try again later` : status >= 500 ? `${host} has a problem just now (${status}) - try again later` : `${host} sent a web page instead of the file${p && p.title ? ` ("${p.title.slice(0, 60)}")` : ''}`));
        } finally { busy = false; }
      }, 1000);
    });
  }

  // download into <folder>/<console folder>/ (the folder's name tells the shelves which console it is) and return the file. One at a
  // time: the next waits its turn.
  download(site, con, game, folder, label, opts = {}) {
    const run = () => this._download(site, con, game, folder, label, opts), p = this.turn.then(run, run); this.turn = p.catch(() => {}); return p;
  }
  async _download(site, con, game, folder, label, { onProgress = () => {} } = {}) {
    onProgress({ got: 0, total: 0 });
    const p = await this.pick(site, game, { onStatus: onProgress }), dir = path.join(folder, label); let got;
    try { got = await this.grab(this.window('get'), p.url, game.url, dir, { onProgress }); } finally { this.rest('get'); }
    if (got.check) {
      const host = hostOf(p.url); onProgress({ human: host }); this.log('music sites:', host, 'wants the user to answer a check'); const w = this.shown(host);
      try { got = await this.grab(w, p.url, game.url, dir, { onProgress: x => { if (!w.isDestroyed() && w.isVisible()) w.hide(); onProgress(x); }, human: true }); } finally { if (!w.isDestroyed()) w.destroy(); }
    }
    // what came: really an archive?
    const fd = fs.openSync(got.file, 'r'), head = Buffer.alloc(256); let n = 0; try { n = fs.readSync(fd, head, 0, 256, 0); } finally { fs.closeSync(fd); }
    const type = archiveType(head.subarray(0, n)), bytes = fs.statSync(got.file).size;
    if (!type) { fs.rmSync(got.file, { force: true }); throw new Error(/^\s*</.test(head.toString('latin1', 0, n)) ? `${hostOf(p.url)} sent a web page instead of the file` : 'What came is not a zip or another archive Digi-Deck can open'); }
    let name = fileName(got.name, type, p.kind === 'mp3'), file = path.join(dir, name);
    // (over an older copy of the same download; beside it when that one is in use)
    for (let i = 2; ; i++) { try { fs.renameSync(got.file, file); break; } catch (e) { if (i > 9) { try { fs.rmSync(got.file, { force: true }); } catch {} throw e; } file = path.join(dir, name.replace(/(\.[^.]+)$/, ` (${i})$1`)); } }
    return { file, kind: p.kind, bytes };
  }
}
module.exports = { MusicSites, VGMRIPS, ZOPHAR, BROWSE, archiveType, fileName, CHECK };
