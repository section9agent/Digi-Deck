// Pictures from the web, for Edit info: an image search (DuckDuckGo's, then Bing's if that gives nothing), and fetching a picture
// from a web address the user gives (typed, pasted or dropped). Everything goes through the main process, so the thumbnails come
// back to the page as data: URLs and a chosen picture is saved like one picked from disk.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

function fetcher() {
  try { const { net } = require('electron'); if (net && net.fetch) return (u, o) => net.fetch(u, o); } catch {}
  return (u, o) => fetch(u, o);
}
async function get(url, { headers = {}, timeout = 15000, as = 'text' } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetcher()(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...headers }, signal: ac.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return as === 'buffer' ? { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || '' } : await r.text();
  } finally { clearTimeout(t); }
}

// a picture through the hidden browser's own session: some image servers (MobyGames' among them) turn away a plain download
// but serve the browser that has just been reading the site (its cookies, its Referer)
async function getViaBrowser(url, referer) {
  let ses; try { ses = require('electron').session.fromPartition('persist:websearch'); } catch { throw new Error('no browser session'); }
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
  try {
    const r = await ses.fetch(url, { headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/png,image/*,*/*;q=0.8', ...(referer ? { Referer: referer } : {}) }, signal: ac.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`); return { buf: Buffer.from(await r.arrayBuffer()) };
  } finally { clearTimeout(t); }
}
const getImage = async (u, referer) => { try { return await get(u, { as: 'buffer', timeout: 10000, headers: referer ? { Referer: referer } : {} }); } catch (e) { return getViaBrowser(u, referer); } };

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
  const w = new BW({ show: false, width: 1280, height: 900, webPreferences: { offscreen: true, javascript: true, images: false, partition: 'persist:websearch' } });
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
async function imageSearch(q, { max = 24, log = () => {}, source = 'web', platform = '', game = '', launchbox = null } = {}) {
  let res = [], errs = 0;
  if (source === 'launchbox') {
    if (!launchbox) throw new Error('the LaunchBox database is not loaded yet - use Get box art once');
    res = await launchbox(game || q, platform); max = Math.max(max, 60);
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
  res = res.filter(r => /^https?:/i.test(r.image)).slice(0, max);
  const thumbs = await Promise.all(res.map(async r => {
    for (const u of [...new Set([r.thumb, r.image])].filter(Boolean)) {
      try { const { buf } = await getImage(u, r.source); const t = imageType(buf); if (t) return `data:image/${t === 'jpg' ? 'jpeg' : t === 'svg' ? 'svg+xml' : t};base64,${buf.toString('base64')}`; } catch {}
    }
    return null;
  }));
  const ok = res.map((r, i) => ({ ...r, thumb: thumbs[i] })).filter(r => r.thumb);
  if (res.length && !ok.length) { log('image search', source, res.length, 'pictures found, none would download'); throw new Error(`${res.length} picture${res.length === 1 ? '' : 's'} found, but the site wouldn't send them - try again in a minute`); }
  return ok;
}

// a picture from a web address: checked to be an image, returned with the extension it should be saved under
async function fetchImage(url) {
  if (/^data:image\//i.test(url)) { const m = url.match(/^data:image\/[a-z+.-]+;base64,(.*)$/i); if (!m) throw new Error('Not a picture'); const buf = Buffer.from(m[1], 'base64'), t = imageType(buf); if (!t) throw new Error('Not a picture'); return { buf, ext: '.' + t }; }
  if (!/^https?:\/\//i.test(url)) throw new Error('That is not a web address (it should start with http:// or https://)');
  let buf; try { ({ buf } = await get(url, { as: 'buffer', timeout: 30000 })); } catch (e) { ({ buf } = await getViaBrowser(url, /coverproject/i.test(url) ? TCP : undefined)); }
  const t = imageType(buf);
  if (!t) throw new Error('That address is a web page, not a picture - right-click the picture and use "Copy image address"');
  return { buf, ext: '.' + t };
}

module.exports = { imageSearch, fetchImage, imageType, get };
