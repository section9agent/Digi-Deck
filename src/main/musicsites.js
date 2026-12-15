// Game music from vgmrips.net and zophar.net, for the console shelves: pick a console, see its games page by page, download one.
// Both sites are read the way a browser sees them (a hidden window: vgmrips sits behind a check only a browser passes), and the
// downloads come through the same browser session. From Zophar only the emulated music files (NSF, SPC, VGM, PSF...) are taken -
// the MP3s only when a game has nothing else.
const fs = require('fs');
const path = require('path');
const PART = 'persist:websearch';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

// each console on each site: vgmrips' system pages (tried in turn), and how Zophar's system link reads
const VGMRIPS = {
  nes: ['nintendo/nes', 'nintendo/famicom'], gb: ['nintendo/game-boy'], gbc: ['nintendo/game-boy-color', 'nintendo/game-boy'], virtualboy: ['nintendo/virtual-boy'],
  sms: ['sega/master-system', 'sega/mark-iii'], gamegear: ['sega/game-gear'], genesis: ['sega/mega-drive', 'sega/genesis'], '32x': ['sega/32x', 'sega/super-32x'], segacd: ['sega/mega-cd', 'sega/sega-cd'],
};
const ZOPHAR = {
  nes: /nes-nsf|nintendo-nes|\/nes\b/, snes: /snes-spc|super-nintendo/, n64: /n64|nintendo-64/, gb: /gameboy-gbs|game-boy-gbs|\/gameboy\b|\/game-boy\b/, gbc: /gameboy-color|game-boy-colou?r|gameboy-gbs/,
  gba: /gameboy-advance|game-boy-advance|gba/, ds: /nintendo-ds|2sf/, '3ds': /3ds/, gamecube: /gamecube/, virtualboy: /virtual-boy/,
  sms: /master-system/, gamegear: /game-gear/, genesis: /genesis|mega-drive|megadrive/, '32x': /32x/, segacd: /sega-cd|mega-cd/, saturn: /saturn/, dreamcast: /dreamcast/,
  ps1: /playstation-psf|\/playstation\b|psx|playstation-1/, ps2: /playstation2|playstation-2|ps2/,
};

class MusicSites {
  constructor({ log } = {}) { this.log = log || (() => {}); this.win = null; this.zSys = null; }
  // a page in the hidden browser: its links (address and text), once it has some (or after ~12 s)
  async links(url, want = /./) {
    const { BrowserWindow } = require('electron');
    if (!this.win || this.win.isDestroyed()) { this.win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { offscreen: true, images: false, partition: PART } }); this.win.webContents.setUserAgent(UA); this.win.webContents.setAudioMuted(true); }
    const w = this.win; clearTimeout(this.idle); this.idle = setTimeout(() => { try { w.destroy(); } catch {} }, 120000);
    await Promise.race([w.loadURL(url).catch(() => {}), new Promise(r => setTimeout(r, 30000))]);
    let ls = [];
    for (let i = 0; i < 24; i++) {
      ls = await w.webContents.executeJavaScript(`[...document.querySelectorAll('a[href]')].map(a => ({ href: a.href, text: (a.innerText || a.title || '').trim().replace(/\\s+/g, ' '), cls: a.className || '' }))`).catch(() => []);
      if (ls.some(l => want.test(l.href))) break;
      await new Promise(r => setTimeout(r, 600));          // (vgmrips' check works for a few seconds, then moves on to the page)
    }
    return { url: w.webContents.getURL(), links: ls };
  }
  sites(con) { return { vgmrips: !!VGMRIPS[con], zophar: !!ZOPHAR[con] }; }

  // one page of a console's games: [{ title, url, download? }], and whether there's a next page
  async list(site, con, page = 1) {
    if (site === 'vgmrips') {
      for (const sys of VGMRIPS[con] || []) {
        const r = await this.links(`https://vgmrips.net/packs/system/${sys}${page > 1 ? '?p=' + (page - 1) : ''}`, /\/packs\/pack\//);
        const games = [], seen = new Map();
        for (const l of r.links) {
          const m = l.href.match(/^https?:\/\/vgmrips\.net\/packs\/pack\/([^/?#]+)/); if (!m || !l.text) continue;
          if (!seen.has(m[1])) { const g = { title: l.text, url: l.href.split(/[?#]/)[0] }; seen.set(m[1], g); games.push(g); }
        }
        // the zip link sits beside each pack in the list
        for (const l of r.links) if (/\.zip(\?|$)/i.test(l.href)) { const slug = decodeURIComponent(l.href).split('/').pop().replace(/\.zip.*$/i, '').toLowerCase(); const g = games.find(x => !x.download && slug.replace(/[^a-z0-9]/g, '').startsWith(x.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10))); if (g) g.download = l.href; }
        if (games.length) return { games, next: r.links.some(l => new RegExp(`[?&]p=${page}\\b`).test(l.href)) };
      }
      return { games: [], next: false };
    }
    // Zophar: the console's page is found from the music index, then its games
    if (!this.zSys) this.zSys = {};
    if (!this.zSys[con]) {
      const r = await this.links('https://www.zophar.net/music', /\/music\/[a-z0-9-]+/);
      const sysLinks = r.links.filter(l => /^https?:\/\/(www\.)?zophar\.net\/music\/[a-z0-9-]+\/?$/i.test(l.href));
      const hit = sysLinks.find(l => ZOPHAR[con].test(l.href)) || sysLinks.find(l => ZOPHAR[con].test(l.text.toLowerCase().replace(/\s+/g, '-')));
      if (!hit) throw new Error('Zophar has no music section for this console');
      this.zSys[con] = hit.href.replace(/\/$/, '');
    }
    const base = this.zSys[con], r = await this.links(page > 1 ? `${base}?page=${page}` : base, new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/[a-z0-9]'));
    const games = [], seen = new Set();
    for (const l of r.links) { if (!l.href.startsWith(base + '/') || !l.text || seen.has(l.href)) continue; const rest = l.href.slice(base.length + 1); if (!rest || /[?#]/.test(rest) || rest.includes('/')) continue; seen.add(l.href); games.push({ title: l.text, url: l.href }); }
    return { games, next: r.links.some(l => l.href.startsWith(base) && new RegExp(`[?&]page=${page + 1}\\b`).test(l.href)) };
  }

  // a game's download: vgmrips' pack zip, Zophar's emulated files (the MP3s only when there is nothing else)
  async pick(site, game) {
    if (game.download) return { url: game.download, kind: 'vgm' };
    const r = await this.links(game.url, /\.(zip|7z|rar|rsn)(\?|$)/i);
    const files = r.links.filter(l => /\.(zip|7z|rar|rsn)(\?|$)/i.test(l.href) || (/download/i.test(l.text) && /soundfiles|\/files\//i.test(l.href)));
    if (site === 'vgmrips') { const z = files[0]; if (!z) throw new Error('No download on that pack\'s page'); return { url: z.href, kind: 'vgm' }; }
    const isMp3 = l => /mp3|flac/i.test(l.href + ' ' + l.text);
    const emu = files.find(l => !isMp3(l)); if (emu) return { url: emu.href, kind: 'emu' };
    const mp3 = files.find(isMp3); if (mp3) return { url: mp3.href, kind: 'mp3' };
    throw new Error('No download on that game\'s page');
  }
  // download into <folder>/<console folder>/ (the folder's name tells the shelves which console it is) and return the file
  async download(site, con, game, folder, label) {
    const { session } = require('electron'), p = await this.pick(site, game), s = session.fromPartition(PART);
    const res = await s.fetch(p.url, { headers: { 'User-Agent': UA, Referer: game.url } });
    if (!res.ok) throw new Error(`The download failed (${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 64 || /^\s*<(!doctype|html)/i.test(buf.subarray(0, 64).toString('latin1'))) throw new Error('The site sent a web page instead of the file');
    let name = decodeURIComponent(p.url.split(/[?#]/)[0].split('/').pop() || 'download.zip');
    const cd = res.headers.get('content-disposition'); const m = cd && cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i); if (m) name = decodeURIComponent(m[1]);
    name = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
    if (p.kind === 'mp3' && !/mp3/i.test(name)) name = name.replace(/(\.[^.]+)$/, ' (MP3)$1');
    const dir = path.join(folder, label); fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, name); fs.writeFileSync(file, buf);
    return { file, kind: p.kind, bytes: buf.length };
  }
}
module.exports = { MusicSites, VGMRIPS, ZOPHAR };
