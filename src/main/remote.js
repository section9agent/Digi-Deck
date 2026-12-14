// The companion app's link: a small web server on this computer's network (every address it has - Wi-Fi or cable alike), so a
// phone on the same network can drive Digi-Deck. It serves the companion app itself (src/companion: a web app the phone opens
// in its browser or in the Android app, and can add to its home screen) and a WebSocket the app talks over.
//
// Pairing: the first time, the phone gives the 6-digit code Digi-Deck shows (the QR code carries it); it gets a token back and
// keeps it, so it connects by itself after that. Paired phones are listed in Digi-Deck, where they can be removed. Nothing but
// the app's own files is served without a token: the controls, the library and the pictures all need one.
//
// The window (the renderer) does the work: commands go to it and come back with their answers; it sends what is playing, the
// playlist and the theme as they change, and they go to every connected phone.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PORT = 47800, PORTS = 10;
const APP_DIR = path.join(__dirname, '..', 'companion');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2' };

const ASSETS = path.join(__dirname, '..', '..', 'assets');
let cssCache = null;
function themeCss() {
  if (cssCache) return cssCache;
  let src = ''; try { src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8'); } catch { return ''; }
  src = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  // the top-level blocks, by matching braces
  for (let i = 0; i < src.length;) {
    const open = src.indexOf('{', i); if (open < 0) break;
    let depth = 1, j = open + 1; while (j < src.length && depth) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
    const head = src.slice(i, open).trim(), block = src.slice(i, j).trim(); i = j;
    if (/^@font-face/.test(head) || /^@keyframes/.test(head) || (!head.startsWith('@') && /\.stage-host/.test(head))) out.push(block);
    // the themes' buttons too (the phone's bar, transport, tabs and sheets carry the same class names), without their sizes,
    // which are made for the computer's screen - the phone keeps its own big, thumb-sized buttons
    else if (!head.startsWith('@') && /data-theme/.test(head) && /\bbutton\b|\.big\b|\.primary\b/.test(head)) {
      const body = block.slice(block.indexOf('{') + 1, -1);
      const keep = /::/.test(head) ? body : body.split(';').filter(d => !/^\s*(width|min-width|max-width|height|min-height|max-height|padding(-\w+)?|margin(-\w+)?|font-size|line-height|display|flex(-\w+)?)\s*:/i.test(d))
        // "font: bold 12px Tahoma" keeps its typeface and weight, not its size
        .map(d => { const m = /^\s*font\s*:\s*(.*?)\b[\d.]+(px|pt|em|rem|%)(\/\S+)?\s+(.+)$/i.exec(d); if (!m) return d; const w = /\b(bold|[1-9]00)\b/.exec(m[1]); return `font-family:${m[4]}` + (w ? `;font-weight:${w[1]}` : ''); }).join(';');
      if (keep.trim()) out.push(head + ' {' + keep + '}');
    }
  }
  return (cssCache = out.join('\n').replace(/url\((['"]?)\.\.\/\.\.\/assets\//g, 'url($1/assets/'));
}

class Remote {
  constructor({ getSettings, saveSettings, toWindow, log = () => {}, version = '' }) {
    Object.assign(this, { getSettings, saveSettings, toWindow, log, version });
    this.server = null; this.wss = null; this.port = 0; this.code = this.newCode(); this.clients = new Set(); this.pending = new Map(); this.n = 0;
    this.last = { state: null, theme: null }; this.art = new Set();
  }
  newCode() { return String(crypto.randomInt(0, 1e6)).padStart(6, '0'); }
  tokens() { return (this.getSettings().remoteDevices || []); }
  // every IPv4 address this computer has on a local network (Wi-Fi, Ethernet...), the likeliest first
  static addresses() {
    const out = [];
    for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue; if (a.internal) continue;
      if (/^169\.254\./.test(a.address)) continue;                                  // (no network: a made-up address)
      const virt = /vethernet|virtualbox|vmware|hyper-v|wsl|docker|vbox|tailscale|zerotier|loopback/i.test(name);
      const lan = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address);
      out.push({ name, address: a.address, rank: (lan ? 0 : 2) + (virt ? 4 : 0) });
    }
    return out.sort((x, y) => x.rank - y.rank);
  }
  info() {
    const ips = Remote.addresses();
    return { on: !!this.server, port: this.port, code: this.code, urls: ips.map(i => `http://${i.address}:${this.port}/`), ips, devices: this.tokens().map(d => ({ id: d.id, name: d.name, added: d.added, seen: d.seen })), connected: this.clients.size };
  }
  async start() {
    if (this.server) return this.info();
    const WebSocket = require('ws');
    for (let p = PORT; p < PORT + PORTS; p++) {
      const srv = http.createServer((q, r) => this.http(q, r));
      const ok = await new Promise(res => { srv.once('error', () => res(false)); srv.listen(p, '0.0.0.0', () => res(true)); });
      if (ok) { this.server = srv; this.port = p; break; }
    }
    if (!this.server) throw new Error(`no free port between ${PORT} and ${PORT + PORTS - 1}`);
    this.wss = new WebSocket.Server({ server: this.server, path: '/ws', maxPayload: 256 * 1024 });
    this.wss.on('connection', (ws, req) => this.connect(ws, req));
    this.log('companion: listening on', this.port, Remote.addresses().map(a => a.address).join(', '));
    return this.info();
  }
  stop() {
    for (const c of this.clients) try { c.close(); } catch {}
    this.clients.clear();
    if (this.wss) try { this.wss.close(); } catch {}
    if (this.server) try { this.server.close(); } catch {}
    clearInterval(this.ping); this.ping = null;
    this.server = this.wss = null; this.port = 0;
    return this.info();
  }
  forget(id) { const s = this.getSettings(); this.saveSettings({ remoteDevices: (s.remoteDevices || []).filter(d => d.id !== id) }); for (const c of this.clients) if (c.dev === id) try { c.close(4001, 'unpaired'); } catch {} return this.info(); }
  newPairCode() { this.code = this.newCode(); return this.info(); }
  device(token) { return token && this.tokens().find(d => d.token && crypto.timingSafeEqual(Buffer.from(String(d.token).padEnd(64)), Buffer.from(String(token).padEnd(64).slice(0, 64)))); }

  // ---- HTTP: the app's files; /api/hello (is this Digi-Deck?); /api/pair; /art (pictures, with a token)
  http(q, r) {
    const u = new URL(q.url, 'http://x'), send = (code, body, type = 'application/json', extra = {}) => { r.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', ...extra }); r.end(body); };
    if (q.method === 'OPTIONS') return send(204, '', 'text/plain', { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' });
    if (u.pathname === '/api/hello') return send(200, JSON.stringify({ app: 'Digi-Deck', version: this.version, name: os.hostname() }));
    if (u.pathname === '/api/pair' && q.method === 'POST') {
      let body = ''; q.on('data', d => { body += d; if (body.length > 4096) q.destroy(); });
      q.on('end', () => {
        let j = {}; try { j = JSON.parse(body); } catch {}
        // a wrong code a few times in a row: a fresh code is needed (so it can't be guessed)
        if (String(j.code || '') !== this.code) { this.bad = (this.bad || 0) + 1; if (this.bad >= 5) { this.bad = 0; this.code = this.newCode(); this.toWindow('remote:info', this.info()); } return send(403, JSON.stringify({ error: 'That code is not the one Digi-Deck shows' })); }
        this.bad = 0;
        const dev = { id: crypto.randomBytes(6).toString('hex'), token: crypto.randomBytes(24).toString('hex'), name: String(j.name || 'Phone').slice(0, 40), added: Date.now() };
        this.saveSettings({ remoteDevices: [...this.tokens(), dev] });
        this.log('companion: paired', dev.name);
        this.toWindow('remote:info', this.info());
        send(200, JSON.stringify({ token: dev.token, name: os.hostname() }));
      });
      return;
    }
    if (u.pathname === '/art') {
      if (!this.device(u.searchParams.get('t'))) return send(403, '{}');
      const p = u.searchParams.get('p') || '';
      if (!this.art.has(p) || !fs.existsSync(p)) return send(404, '{}');
      const ext = path.extname(p).toLowerCase(); if (!/^\.(png|jpe?g|webp|gif)$/.test(ext)) return send(404, '{}');
      r.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'max-age=3600' }); fs.createReadStream(p).pipe(r); return;
    }
    // the themes' animated backgrounds, as Digi-Deck draws them behind its decks: their rules taken out of its own stylesheet
    // (each theme's .stage-host and its ::before / ::after, the animations, the fonts), and the pictures and fonts they use
    if (u.pathname === '/theme.css') return send(200, themeCss(), 'text/css; charset=utf-8', { 'Cache-Control': 'max-age=60' });
    const am = /^\/assets\/(themes|fonts)\/([\w.-]+)$/.exec(u.pathname);
    if (am) {
      const f = path.join(ASSETS, am[1], am[2]);
      return fs.readFile(f, (e, b) => e ? send(404, 'not found', 'text/plain') : send(200, b, TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', { 'Cache-Control': 'max-age=86400' }));
    }
    // the app's own files
    let f = u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname);
    f = path.normalize(path.join(APP_DIR, f)); if (!f.startsWith(APP_DIR)) return send(404, 'not found', 'text/plain');
    fs.readFile(f, (e, b) => e ? send(404, 'not found', 'text/plain') : send(200, b, TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream'));
  }

  // ---- the WebSocket: {hello: token} first; then {id, cmd, args} -> {id, ok, result | error}; and pushes {push: 'state'|'theme', data}
  connect(ws, req) {
    ws.dev = null; ws.isAlive = true;
    const t = setTimeout(() => { if (!ws.dev) ws.close(4000, 'no token'); }, 8000);
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', async raw => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!ws.dev) {
        const d = this.device(m.hello);
        if (!d) { ws.send(JSON.stringify({ error: 'unpaired' })); return ws.close(4001, 'unpaired'); }
        clearTimeout(t); ws.dev = d.id; this.clients.add(ws);
        this.saveSettings({ remoteDevices: this.tokens().map(x => x.id === d.id ? { ...x, seen: Date.now() } : x) });
        ws.send(JSON.stringify({ welcome: true, name: os.hostname(), version: this.version }));
        if (this.last.theme) ws.send(JSON.stringify({ push: 'theme', data: this.last.theme }));
        if (this.last.state) ws.send(JSON.stringify({ push: 'state', data: this.last.state }));
        this.toWindow('remote:info', this.info());
        return;
      }
      if (!m.cmd) return;
      try { const result = await this.ask(m.cmd, m.args || {}); ws.send(JSON.stringify({ id: m.id, ok: true, result })); }
      catch (e) { ws.send(JSON.stringify({ id: m.id, ok: false, error: e.message })); }
    });
    ws.on('close', () => { clearTimeout(t); this.clients.delete(ws); this.toWindow('remote:info', this.info()); });
    if (!this.ping) this.ping = setInterval(() => { for (const c of this.clients) { if (!c.isAlive) { try { c.terminate(); } catch {} continue; } c.isAlive = false; try { c.ping(); } catch {} } }, 20000);
  }
  // a command for the window; its answer comes back through answer()
  ask(cmd, args) {
    const id = ++this.n;
    return new Promise((res, rej) => {
      const to = setTimeout(() => { this.pending.delete(id); rej(new Error('Digi-Deck did not answer')); }, 20000);
      this.pending.set(id, { res: v => { clearTimeout(to); res(v); }, rej: e => { clearTimeout(to); rej(e); } });
      this.toWindow('remote:cmd', { id, cmd, args });
    });
  }
  answer(id, ok, result, error) {
    const p = this.pending.get(id); if (!p) return; this.pending.delete(id);
    if (result && result.art) for (const a of result.art) this.art.add(a);          // pictures the phone may now fetch
    if (result) delete result.art;
    ok ? p.res(result) : p.rej(new Error(error || 'failed'));
  }
  // what the window sends as it changes: to every phone
  push(kind, data) {
    if (data && data.art) { for (const a of data.art) this.art.add(a); data = { ...data }; delete data.art; }
    this.last[kind] = data;
    const s = JSON.stringify({ push: kind, data });
    for (const c of this.clients) try { c.send(s); } catch {}
  }
}

module.exports = { Remote };
