// Pictures from the web, for Edit info: an image search (DuckDuckGo's, then Bing's if that gives nothing), and fetching a picture
// from a web address the user gives (typed, pasted or dropped). Everything goes through the main process, so the thumbnails come
// back to the page as data: URLs and a chosen picture is saved like one picked from disk.
const { UA, session: webSession, refererFor } = require('./browserua');

function fetcher() {
  try { const { net } = require('electron'); if (net && net.fetch) return (u, o) => net.fetch(u, o); } catch {}
  return (u, o) => fetch(u, o);
}
async function get(url, { headers = {}, timeout = 15000, as = 'text' } = {}) {
  if (headers.Referer) { const r = refererFor(url, headers.Referer); headers = { ...headers }; if (r) headers.Referer = r; else delete headers.Referer; }
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetcher()(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...headers }, signal: ac.signal, redirect: 'follow' });
    if (!r.ok) { let why = ''; try { why = (await r.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200); } catch {} const e = new Error(`HTTP ${r.status}`); e.status = r.status; e.body = why; throw e; }
    return as === 'buffer' ? { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || '' } : await r.text();
  } finally { clearTimeout(t); }
}

// a picture through the hidden browser's own session: some image servers (MobyGames' among them) turn away a plain download
// but serve the browser that has just been reading the site (its cookies, its Referer)
async function getViaBrowser(url, referer) {
  referer = refererFor(url, referer); let ses; try { ses = webSession('persist:websearch'); } catch { throw new Error('no browser session'); }
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
  try {
    const r = await ses.fetch(url, { headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/png,image/*,*/*;q=0.8', ...(referer ? { Referer: referer } : {}) }, signal: ac.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`); return { buf: Buffer.from(await r.arrayBuffer()) };
  } finally { clearTimeout(t); }
}
// last of all, the picture opened in a hidden browser tab of its own (as when it's opened from the site's page) and copied out of
// it: for image servers that only answer a real page visit. One at a time, in the app's web session.
let tabQueue = Promise.resolve();
function getViaTab(url, referer) {
  referer = refererFor(url, referer); const run = async () => {
    const { BrowserWindow: BW } = require('electron'); webSession('persist:websearch');
    const w = new BW({ show: false, width: 800, height: 800, webPreferences: { offscreen: true, partition: 'persist:websearch', javascript: true } });
    try {
      await Promise.race([w.loadURL(url, referer ? { httpReferrer: referer } : {}), new Promise((_, rej) => setTimeout(() => rej(new Error('timed out')), 20000))]);
      const data = await w.webContents.executeJavaScript(`(async () => { const i = document.images[0]; if (!i) return ''; if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; });
        if (!i.naturalWidth) return ''; const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/png'); })()`);
      if (!/^data:image\/png;base64,/.test(data || '')) throw new Error('the page was not a picture');
      return { buf: Buffer.from(data.split(',')[1], 'base64') };
    } finally { w.destroy(); }
  };
  const p = tabQueue.then(run, run); tabQueue = p.catch(() => {}); return p;
}
const getImage = async (u, referer) => {
  const why = [];
  try { return await get(u, { as: 'buffer', timeout: 10000, headers: referer ? { Referer: referer } : {} }); } catch (e) { why.push(e.message); }
  try { return await getViaBrowser(u, referer); } catch (e) { why.push(e.message); }
  try { return await getViaTab(u, referer); } catch (e) { why.push(e.message); }
  const err = new Error(why.filter((x, i, a) => a.indexOf(x) === i).join(', ')); throw err;
};

// what kind of picture a file is, from its first bytes
function imageType(b) {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b.readUInt32BE(0) === 0x89504e47) return 'png';
  if (b.toString('latin1', 0, 3) === 'GIF') return 'gif';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b[0] === 0x42 && b[1] === 0x4d) return 'bmp';
  if (/^\s*<(\?xml|svg)/i.test(b.toString('utf8', 0, 200)) && /<svg/i.test(b.toString('utf8', 0, 2000))) return 'svg';
  return null;
}

// DuckDuckGo hands out a token (vqd) per search; after a few quick searches it starts refusing, so the token is kept per query and
// a refusal is tried once more after a pause
const vqds = new Map();
async function duck(q) {
  const token = async () => {
    if (vqds.has(q)) return vqds.get(q);
    const page = await get('https://duckduckgo.com/?' + new URLSearchParams({ q, iax: 'images', ia: 'images' }));
    const m = page.match(/vqd=["']?([\d-]+)["']?/); if (!m) throw new Error('no search token'); vqds.set(q, m[1]); return m[1];
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const vqd = await token();
      const js = JSON.parse(await get('https://duckduckgo.com/i.js?' + new URLSearchParams({ l: 'us-en', o: 'json', q, vqd, f: ',,,,,', p: '-1' }), { headers: { Referer: 'https://duckduckgo.com/', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } }));
      return (js.results || []).map(r => ({ image: r.image, thumb: r.thumbnail, title: r.title, w: r.width, h: r.height, source: r.url }));
    } catch (e) { vqds.delete(q); if (attempt) throw e; await new Promise(r => setTimeout(r, 1500)); }
  }
  return [];
}
// Bing: its "async" results page, the one its own image grid loads (the full page sends a bot its front page of trending pictures)
async function bing(q) {
  const out = [];
  for (const url of ['https://www.bing.com/images/async?' + new URLSearchParams({ q, first: '0', count: '35', mmasync: '1', adlt: 'moderate' }), 'https://www.bing.com/images/search?' + new URLSearchParams({ q, form: 'HDRSC2', first: '1' })]) {
    let page = ''; try { page = await get(url, { headers: { Referer: 'https://www.bing.com/images' } }); } catch { continue; }
    for (const m of page.matchAll(/\bm="(\{[^"]+\})"/g)) {
      try { const j = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')); if (j.murl) out.push({ image: j.murl, thumb: j.turl || j.murl, title: j.t || '', source: j.purl || '' }); } catch {}
    }
    if (out.length) break;
  }
  return out;
}
// a result belongs to the search when its title, page or address has the main words of the game's name in it: a search engine
// that has stopped answering properly sends pictures with nothing to do with the game
const STOP = new Set('the a an of and in on for to box art cover front back spine label cartridge cart disc case screenshot title screen game nes snes n64 sega nintendo playstation ps1 ps2 genesis super system edition version usa us japan europe from'.split(' '));
function relevant(results, q, game) {
  const key = String(game || q).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !STOP.has(w));
  if (!key.length) return results;
  const need = Math.min(key.length, key.length > 2 ? 2 : 1);
  return results.filter(r => { const t = `${r.title} ${r.source} ${decodeURIComponent(String(r.image || ''))}`.toLowerCase().replace(/[^a-z0-9]+/g, ' '); return key.filter(w => t.includes(w)).length >= need; });
}

// a page as a browser sees it: some sites (MobyGames) turn away a plain download, or fill the page in with script, so when a
// plain fetch fails or doesn't have what's wanted the page is opened in a hidden browser window and read once it has loaded
async function browse(url, want) {
  try { const html = await get(url); if (!want || want.test(html)) return html; } catch {}
  let BW; try { BW = require('electron').BrowserWindow; } catch {} if (!BW) throw new Error('could not open ' + new URL(url).host);
  webSession('persist:websearch'); const w = new BW({ show: false, width: 1280, height: 900, webPreferences: { offscreen: true, javascript: true, images: false, partition: 'persist:websearch' } });
  try {
    w.webContents.setUserAgent(UA); w.webContents.setAudioMuted(true);
    await Promise.race([w.loadURL(url), new Promise((_, no) => setTimeout(() => no(new Error('timed out')), 25000))]);
    let html = '';
    for (let i = 0; i < 12; i++) { html = await w.webContents.executeJavaScript('document.documentElement.outerHTML'); if (!want || want.test(html)) break; await new Promise(r => setTimeout(r, 700)); }
    return html;
  } finally { try { w.destroy(); } catch {} }
}

// ---- game databases: TheGamesDB, The Cover Project and gamesdatabase.org, read from their public pages (search, then each game's pictures). `platform` (the
// console's name) puts that console's games first.
const abs = (u, base) => { try { return new URL(u.replace(/&amp;/g, '&'), base).href; } catch { return null; } };
const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const near = (a, b) => { const A = new Set(words(a).split(' ')), B = words(b).split(' '); return B.filter(w => A.has(w)).length / Math.max(1, Math.max(A.size, B.length)); };
async function tgdb(q, platform) {
  const page = await browse('https://thegamesdb.net/search.php?' + new URLSearchParams({ name: q }), /game\.php\?id=\d+/);
  const games = []; const seen = new Set();
  for (const m of page.matchAll(/href=["'](?:https?:\/\/thegamesdb\.net\/|\.?\/?)game\.php\?id=(\d+)["'][\s\S]{0,1500}?(?:<\/a>|$)/gi)) {
    if (seen.has(m[1])) continue; seen.add(m[1]);
    const txt = m[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); games.push({ id: m[1], txt });
  }
  games.sort((a, b) => (near(b.txt, platform) - near(a.txt, platform)) * 2 + (near(b.txt, q) - near(a.txt, q)));
  const out = [];
  for (const g of games.slice(0, 5)) {
    let html = ''; try { html = await browse('https://thegamesdb.net/game.php?id=' + g.id, /cdn\.thegamesdb\.net/); } catch { continue; }
    const title = ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '').replace(/<[^>]+>/g, '').trim(), plat = ((html.match(/Platform:\s*(?:<[^>]+>\s*)*([^<]+)/i) || [])[1] || '').trim();
    const urls = [...new Set([...html.matchAll(/https?:\/\/cdn\.thegamesdb\.net\/images\/original\/[^"'\s)]+/gi)].map(x => x[0]))];
    for (const u of urls) {
      const kind = /boxart\/front/.test(u) ? 'Box front' : /boxart\/back/.test(u) ? 'Box back' : /screenshot/.test(u) ? 'Screenshot' : /clearlogo/.test(u) ? 'Logo' : /fanart/.test(u) ? 'Fan art' : /banner/.test(u) ? 'Banner' : 'Picture';
      out.push({ image: u, thumb: u.replace('/images/original/', '/images/thumb/'), title: `${title} (${plat}) - ${kind}`, source: 'https://thegamesdb.net/game.php?id=' + g.id });
    }
  }
  return out;
}
// a page from a site behind a "Verify you are human" check (Cloudflare): read in a browser window of the app's own. The first time
// - or when the check comes back - that window is shown so the user can tick the box themselves; the app never answers it. Once
// it's passed the site remembers this browser (its cookie stays in the app's web session) and the window stays hidden.
const CHALLENGE = /<title>\s*Just a moment|challenges\.cloudflare\.com|cf-chl-|Performing security verification/i;
let humanWin = null;
async function browseHuman(url, want, siteName) {
  let BW; try { BW = require('electron').BrowserWindow; } catch {} if (!BW) throw new Error('could not open ' + new URL(url).host);
  if (!humanWin || humanWin.isDestroyed()) {
    webSession('persist:websearch');
    humanWin = new BW({ show: false, width: 760, height: 620, autoHideMenuBar: true, title: siteName, webPreferences: { partition: 'persist:websearch', images: true } });
    humanWin.webContents.setUserAgent(UA); humanWin.webContents.setAudioMuted(true);
    humanWin.on('close', e => { if (humanWin.__keep) { e.preventDefault(); humanWin.hide(); } });
    humanWin.__keep = true;
  }
  const w = humanWin;
  await Promise.race([w.loadURL(url).catch(() => {}), new Promise(r => setTimeout(r, 30000))]);
  const read = () => w.webContents.executeJavaScript('document.documentElement.outerHTML').catch(() => '');
  let html = await read();
  if (CHALLENGE.test(html)) {
    w.setTitle(`${siteName} - tick "Verify you are human", then this window closes by itself`); w.show(); w.focus();
    const until = Date.now() + 180000; let hidden = false;
    w.once('hide', () => { hidden = true; });
    while (Date.now() < until && !hidden) { await new Promise(r => setTimeout(r, 1000)); html = await read(); if (!CHALLENGE.test(html) && (!want || want.test(html))) break; }
    w.hide();
    if (CHALLENGE.test(html)) throw new Error(`${siteName} wants you to tick "Verify you are human" first - search again and tick it in the window that opens`);
  }
  for (let i = 0; i < 10 && want && !want.test(html); i++) { await new Promise(r => setTimeout(r, 600)); html = await read(); }
  return html;
}

// ---- The Cover Project (thecoverproject.net): printable box scans - most are the whole wrap, back | spine | front, at 300 dpi.
// Its pages: view.php?searchstring= (a search), view.php?game_id= (a game's covers); the pictures are on its own image server.
const TCP = 'https://www.thecoverproject.net/';
const TCP_IMG = /https?:\/\/coverproject\.[a-z0-9.]+\.digitaloceanspaces\.com\/[^"'\s)<>]+?\.(?:jpe?g|png)/gi;
async function coverProject(q, platform) {
  const page = await browseHuman(TCP + 'view.php?' + new URLSearchParams({ searchstring: q }), /game_id=\d+|No results|no games/i, 'The Cover Project');
  const seen = new Set(), games = [];
  for (const m of page.matchAll(/<a[^>]+href=["'][^"']*view\.php\?game_id=(\d+)["'][^>]*>([\s\S]{0,300}?)<\/a>([\s\S]{0,300})/gi)) {
    if (seen.has(m[1])) continue; const name = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); if (!name) continue;
    seen.add(m[1]); games.push({ id: m[1], name, ctx: (m[2] + m[3]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') });
  }
  if (!games.length) throw new Error('nothing found on The Cover Project for that name');
  games.sort((a, b) => (near(b.ctx, platform) - near(a.ctx, platform)) + (near(b.name, q) - near(a.name, q)) * 2);
  const out = [], seenPic = new Set();
  for (const g of games.slice(0, 4)) {
    const src = TCP + 'view.php?game_id=' + g.id;
    let html = ''; try { html = await browseHuman(src, TCP_IMG, 'The Cover Project'); } catch { continue; }
    const head = ((html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1] || g.name).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    for (const u0 of html.match(TCP_IMG) || []) {
      const big = u0.replace(/_thumb(\.\w+)$/i, '$1'); if (seenPic.has(big)) continue; seenPic.add(big);
      const kind = /_(label|cart|media)/i.test(big) ? 'Label' : /_disc/i.test(big) ? 'Disc' : /_manual/i.test(big) ? 'Manual' : 'Full cover (back | spine | front)';
      const region = (big.match(/_([A-Z]{2,3})\.\d+\.\w+$/) || [])[1];
      out.push({ image: big, thumb: /_thumb\./i.test(u0) ? u0 : big, title: `${head}${region ? ' [' + region + ']' : ''} - ${kind}`, source: src, wrap: kind.startsWith('Full') });
    }
  }
  return out;
}

// ---- Games Database (gamesdatabase.org): box fronts and backs, cartridges and discs, title screens, adverts. A search lists games
// with their systems; a game's page is /game/<system>/<name>, its pictures' thumbnails are Media/SYSTEM/<Sys>/<Kind>/Thumb/Thumb_X.jpg
// and the full size is the same with big/X.jpg
const GDB = 'https://www.gamesdatabase.org/';
const gslug = t => String(t).toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const GDB_KIND = { Box: 'Box front', BoxBack: 'Box back', Cart: 'Cartridge / disc', Disc: 'Disc', Title: 'Title screen', Snap: 'Screenshot', Marquee: 'Logo', Advert: 'Advert', Box3D: '3D box', Spine: 'Spine' };
async function gamesDatabase(q, platform) {
  const page = await get(GDB + 'list.aspx?' + new URLSearchParams({ in: '1', searchtext: q, searchtype: '1' }), { timeout: 25000 });
  const games = [], seen = new Set();
  for (const m of page.matchAll(/gd-list-col-name"[^>]*>\s*<a[^>]*>([^<]+)<\/a>[\s\S]*?gd-list-col-system"[^>]*>\s*<a[^>]*>([^<]+)<\/a>/gi)) {
    const name = m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").trim(), sys = m[2].replace(/&amp;/g, '&').trim(), k = name + '|' + sys;
    if (seen.has(k) || (name === 'Game' && sys === 'System')) continue; seen.add(k); games.push({ name, sys });
  }
  if (!games.length) throw new Error('nothing found on Games Database for that name');
  games.sort((a, b) => (near(b.sys, platform) - near(a.sys, platform)) * 2 + (near(b.name, q) - near(a.name, q)) * 3);
  const out = [];
  for (const g of games.slice(0, 4)) {
    const src = `${GDB}game/${gslug(g.sys)}/${gslug(g.name)}`;
    let html = ''; try { html = await get(src, { timeout: 20000 }); } catch { continue; }
    const thumbs = [...new Set([...html.matchAll(/["'](?:https?:\/\/www\.gamesdatabase\.org)?\/?(Media\/SYSTEM\/[^"']+?\/Thumb\/Thumb_[^"']+?\.(?:jpe?g|png|gif))["']/gi)].map(x => x[1]))];
    for (const t of thumbs) {
      const kind = (t.match(/Media\/SYSTEM\/[^/]+\/+([^/]+)\/Thumb/i) || [])[1] || '';
      const big = t.replace(/\/Thumb\/Thumb_/i, '/big/');
      out.push({ image: abs(big, GDB), thumb: abs(t, GDB), title: `${g.name} (${g.sys}) - ${GDB_KIND[kind] || kind}`, source: src });
    }
  }
  return out;
}

// the search: up to `max` results, each with its thumbnail fetched (as a data: URL); ones whose thumbnail won't load are dropped
// ---- ScreenScraper (screenscraper.fr): every picture it has for the game - box front, back and spine, the full box texture (a
// whole wrap), the cartridge or disc, title screen and screenshots - for each region. Uses the developer key built into
// Digi-Deck (or one from Settings) and the user's own account if one is set, as the video search does. The pictures' addresses
// carry those keys, so they stay in this process: the window gets "ddss:<n>" for each.
const ssHidden = new Map(); let ssN = 0;
const SS_KINDS = { 'box-2D': 'Box front', 'box-2D-back': 'Box back', 'box-2D-side': 'Box spine', 'box-texture': 'Whole box (wrap)', 'box-3D': 'Box (3D)', 'support-2D': 'Cartridge / disc', 'support-texture': 'Cartridge / disc label', sstitle: 'Title screen', ss: 'Screenshot', wheel: 'Logo', fanart: 'Fan art', flyer: 'Flyer', marquee: 'Marquee', screenmarquee: 'Marquee (screen)' };
// which pictures come first for the slot being filled
const SS_FIRST = { front: ['box-2D', 'box-3D'], back: ['box-2D-back'], spine: ['box-2D-side', 'box-texture'], wrap: ['box-texture'], tray: ['box-texture', 'box-2D-back'], cart: ['support-2D', 'support-texture'], disc: ['support-2D', 'support-texture'], title: ['sstitle'], shot: ['ss'],
  marquee: ['marquee', 'screenmarquee'], flyer: ['flyer'], snap: ['ss'], cover: ['box-2D', 'box-texture'], label: ['support-texture', 'support-2D'] };      // (the arcade's)
const REGION = { us: 'USA', eu: 'Europe', jp: 'Japan', wor: 'World', fr: 'France', de: 'Germany', uk: 'UK', ss: 'ScreenScraper', au: 'Australia', br: 'Brazil', kr: 'Korea', sp: 'Spain', it: 'Italy', cus: 'Custom' };
// for an arcade game (arcade: what's known about it), what's typed can be its title or its ROM's name, and both are tried
async function screenscraperArt(q, { con = '', slot = '', cred = {}, arcade = null, own = true } = {}) {
  const V = require('./videosearch'), SS = require('./ssart'), kinds = SS_FIRST[slot] || [];
  if (!SS.available(cred)) throw new Error('this copy of Digi-Deck has no ScreenScraper developer key');
  let games;
  try { games = con === 'arcade' ? await SS.arcadeGames(q, arcade, cred, { own, enough: g => g.medias.some(m => (kinds.length ? kinds.includes(m.type) : SS_KINDS[m.type]) && m.url) }) : await SS.consoleGames(q, V.SS_SYS[con], cred); }
  catch (e) { throw new Error(e.status ? 'ScreenScraper turned the search down: ' + V.ssWhy(e) + ' (Settings > Consoles has a Test login button)' : 'ScreenScraper did not answer (' + e.message + ')'); }
  const first = SS_FIRST[slot] || [];
  const rank = t => { const i = first.indexOf(t); return i < 0 ? 10 + Object.keys(SS_KINDS).indexOf(t) : i; };
  const out = [];
  for (const g of games.slice(0, 4)) {
    const name = g.name || q, sys = g.system ? ` (${g.system})` : '';
    const page = `https://www.screenscraper.fr/gameinfos.php?gameid=${g.id}`;
    const medias = g.medias.filter(m => SS_KINDS[m.type] && m.url).sort((a, b) => rank(a.type) - rank(b.type));
    for (const m of medias) {
      const k = 'ddss:' + (++ssN); ssHidden.set(k, m.url);
      out.push({ image: k, thumb: m.url + (m.url.includes('?') ? '&' : '?') + 'maxwidth=320', title: `${name}${sys} - ${SS_KINDS[m.type]}${m.region ? ' (' + (REGION[m.region] || m.region.toUpperCase()) + ')' : ''}`, source: page, _rank: rank(m.type) });
    }
  }
  out.sort((a, b) => a._rank - b._rank);
  if (!out.length) throw new Error(con === 'arcade' ? `ScreenScraper has nothing for ${own && arcade ? `${arcade.name}.zip or ` : ''}"${q}". Try another of its names, or a ROM name like mk.zip` : 'nothing found on ScreenScraper - try the game\'s name as it was sold');
  return out;
}

// Arcade Database looks a game up by its ROM set's name only: the game's own (or its parent's), the one typed, or - for a title typed in
// the box - the sets MAME has under it (setsFor)
async function arcadeDbArt(q, { slot = '', arcade = null, own = true, setsFor = null } = {}) {
  const A = require('./arcadedb'), first = A.KINDS[slot] || [], rank = k => { const i = first.indexOf(k); return i < 0 ? 10 + Object.keys(A.NAMES).indexOf(k) : i; }, out = [], seen = new Set();
  const sets = own && arcade ? [[arcade.parent || arcade.name, arcade.title], [arcade.name, arcade.title]] : setsFor ? setsFor(q) : [];
  try {
    for (const [set, title] of sets.filter(([s], i, a) => s && a.findIndex(x => x[0] === s) === i).slice(0, 4)) {
      const p = A.pictures(await A.media(set));
      for (const [k, url] of Object.entries(p)) { if (seen.has(url)) continue; seen.add(url); out.push({ image: url, thumb: url, title: `${String(title || set).replace(/\s*\([^)]*\)/g, '')} (${set}) - ${A.NAMES[k]}`, source: A.page(set), _rank: rank(k) }); }
    }
  } catch (e) { if (!out.length) throw new Error(`Arcade Database could not be asked (${e.message}) - try again later`); }
  if (!out.length) throw new Error(sets.length ? `Arcade Database has no pictures for ${own && arcade ? arcade.name + '.zip' : `"${q}"`}. Try the ROM name of another version of it` : `No arcade game called "${q}" - Arcade Database goes by the ROM's name, like mslug or outrun`);
  return out.sort((a, b) => a._rank - b._rank);
}

async function imageSearch(q, { max = 24, log = () => {}, source = 'web', platform = '', game = '', launchbox = null, con = '', slot = '', cred = {}, arcade = null, own = true, setsFor = null } = {}) {
  let res = [], errs = 0, why = '';
  if (source === 'screenscraper') {
    try { res = await screenscraperArt(game || q, { con, slot, cred, arcade, own }); } catch (e) { log('image search', source, e.message); throw e; }
    max = Math.max(max, 60);
  } else if (source === 'launchbox') {
    if (!launchbox) throw new Error('the LaunchBox database is not loaded yet - use Get art… on the shelves once');
    res = await launchbox(game || q, platform, arcade && own ? [arcade.name, arcade.parent] : []); max = Math.max(max, 60);
  } else if (source === 'arcadedb') {
    try { res = await arcadeDbArt(game || q, { slot, arcade, own, setsFor }); } catch (e) { log('image search', source, e.message); throw e; } max = Math.max(max, 40);
  } else if (source === 'tgdb' || source === 'coverproject' || source === 'gamesdb') {
    const NAME = { tgdb: 'TheGamesDB', coverproject: 'The Cover Project', gamesdb: 'Games Database' }, F = { tgdb, coverproject: coverProject, gamesdb: gamesDatabase };
    try { res = await F[source](game || q, platform); } catch (e) { log('image search', source, e.message); throw new Error(/tick|nothing found/.test(e.message) ? e.message : `could not reach ${NAME[source]} (${e.message})`); }
    max = Math.max(max, 48);
  } else {
    for (const f of [duck, bing]) {
      try { const got = await f(q); const ok = relevant(got, q, game); log('image search', f.name, got.length, 'results,', ok.length, 'about the game'); res = ok; } catch (e) { errs++; log('image search', f.name, e.message); }
      if (res.length) break;
    }
    if (errs === 2) throw new Error('could not reach the image search - is this computer online?');
  }
  res = res.filter(r => /^(https?|ddss):/i.test(r.image)).slice(0, max);
  const oneByOne = source === 'arcadedb' ? require('./arcadedb').inTurn : fn => fn();      // (Arcade Database asks for one connection at a time)
  const thumbs = await Promise.all(res.map(async r => {
    for (const u of [...new Set([r.thumb, r.image])].filter(x => x && /^https?:/i.test(x))) {
      try { const { buf } = await oneByOne(() => getImage(u, r.source)); const t = imageType(buf); if (!t) why = 'the address gave a web page, not a picture'; if (t) return `data:image/${t === 'jpg' ? 'jpeg' : t === 'svg' ? 'svg+xml' : t};base64,${buf.toString('base64')}`; } catch (e) { why = e.message; }
    }
    return null;
  }));
  const ok = res.map((r, i) => ({ ...r, thumb: thumbs[i] })).filter(r => r.thumb);
  if (res.length && !ok.length) { log('image search', source, res.length, 'pictures found, none would download'); log('image search', source, 'why:', why); throw new Error(`${res.length} picture${res.length === 1 ? '' : 's'} found, but the site wouldn't send them${why ? ' (' + why.slice(0, 80) + ')' : ''} - try again in a minute`); }
  return ok;
}

// a picture from a web address: checked to be an image, returned with the extension it should be saved under
async function fetchImage(url) {
  if (/^data:image\//i.test(url)) { const m = url.match(/^data:image\/[a-z+.-]+;base64,(.*)$/i); if (!m) throw new Error('Not a picture'); const buf = Buffer.from(m[1], 'base64'), t = imageType(buf); if (!t) throw new Error('Not a picture'); return { buf, ext: '.' + t }; }
  if (/^ddss:\d+$/.test(url)) { const u = ssHidden.get(url); if (!u) throw new Error('That ScreenScraper picture has expired - search again'); const { buf } = await getImage(u, 'https://www.screenscraper.fr/'); const t = imageType(buf); if (!t) throw new Error('ScreenScraper sent something that is not a picture'); return { buf, ext: '.' + t }; }
  if (!/^https?:\/\//i.test(url)) throw new Error('That is not a web address (it should start with http:// or https://)');
  let buf; try { ({ buf } = await get(url, { as: 'buffer', timeout: 30000 })); } catch (e) { ({ buf } = await getViaBrowser(url, /coverproject/i.test(url) ? TCP : undefined)); }
  const t = imageType(buf);
  if (!t) throw new Error('That address is a web page, not a picture - right-click the picture and use "Copy image address"');
  return { buf, ext: '.' + t };
}

module.exports = { imageSearch, fetchImage, imageType, get };
