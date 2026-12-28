// Arcade Database (adb.arcadeitalia.net, by motoschifo): pictures of arcade games - photos of their boards among them -, short
// gameplay clips, and what's written about each game. Everything goes by the ROM set's name. The site is one man's work and free to
// use with credit ("Scraping using Arcade Database by motoschifo"); he asks for one connection at a time, so everything asked of it -
// by the jobs, the pickers and the player - waits its turn in one line, with a short pause between.
const fs = require('fs'), path = require('path');

const SITE = 'https://adb.arcadeitalia.net', CREDIT = 'Scraping using Arcade Database by motoschifo';
const AGENT = () => { let v = ''; try { v = require('../../package.json').version; } catch {} return `Digi-Deck/${v || '2'}`; };
const HOURS = 3600e3, DAY = 864e5;
// its picture for each of the arcade's slots, best first
const KINDS = { marquee: ['marquee'], flyer: ['flyer'], title: ['title'], snap: ['ingame'], pcb: ['pcb'], cover: ['box'] };
// everything the pickers offer, and what each is called
const NAMES = { marquee: 'Marquee', flyer: 'Flyer', title: 'Title screen', ingame: 'Screenshot', pcb: 'Board photo', box: 'Box', cabinet: 'Cabinet', cpanel: 'Control panel', bezel: 'Bezel', logo: 'Logo', artwork_preview: 'Artwork', decal: 'Decal', select: 'Character select', versus: 'Versus screen', boss: 'Boss', howto: 'How to play', score: 'High scores', gameover: 'Game over', end: 'Ending', warning: 'Warning screen' };

class BusyError extends Error {}                                     // it's closed for now, or this connection has had enough for the day
let line = Promise.resolve(), last = 0, _fetch = (u, o) => fetch(u, o), gap = 350;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function inTurn(fn) { const r = line.then(async () => { const w = last + gap - Date.now(); if (w > 0) await sleep(w); try { return await fn(); } finally { last = Date.now(); } }); line = r.catch(() => {}); return r; }
async function get(url, { as = 'text', timeout = 30000, signal } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout), stop = () => ac.abort(); if (signal) signal.addEventListener('abort', stop);
  try {
    const r = await _fetch(url, { headers: { 'User-Agent': AGENT(), 'Accept-Language': 'en' }, signal: ac.signal, redirect: 'follow' });
    if (r.status === 404) return null;
    if (!r.ok) { const e = new ([403, 429, 503].includes(r.status) ? BusyError : Error)(r.status === 503 ? 'it is closed or busy just now (503)' : r.status === 403 || r.status === 429 ? `it takes no more requests from here for now (${r.status})` : `HTTP ${r.status}`); e.status = r.status; throw e; }
    return as === 'buffer' ? Buffer.from(await r.arrayBuffer()) : await r.text();
  } catch (e) { throw ac.signal.aborted && !(signal && signal.aborted) ? new Error('it took too long to answer') : e; } finally { clearTimeout(t); if (signal) signal.removeEventListener('abort', stop); }
}
// its answer: { result: [ {…} ] }, one entry for the set asked for (none: it doesn't know the set)
function read(txt) {
  const t = String(txt || '').replace(/^\uFEFF/, '').trim(); if (!t) return null;
  let j; try { j = JSON.parse(t); } catch { try { j = JSON.parse(t.replace(/[\u0000-\u001f]+/g, ' ')); } catch { throw new Error('its answer could not be read'); } }
  const r = j && (Array.isArray(j.result) ? j.result[0] : j.result); return r && typeof r === 'object' && Object.keys(r).length ? r : null;
}
// what was asked in the last two hours isn't asked again (the pictures job, the videos job and the player want the same things)
const kept = new Map();
async function ask(what, set, fresh) {
  set = String(set || '').toLowerCase(); if (!/^[a-z0-9_-]{1,20}$/.test(set)) return null; const k = what + '|' + set, was = kept.get(k); if (was && !fresh && Date.now() - was.at < 2 * HOURS) return was.v;
  const v = await inTurn(async () => read(await get(`${SITE}/service_scraper.php?${new URLSearchParams({ ajax: what, game_name: set, lang: 'en' })}`)));
  if (kept.size > 3000) kept.clear(); kept.set(k, { at: Date.now(), v }); return v;
}
const info = (set, o = {}) => ask('query_mame', set, o.fresh), media = (set, o = {}) => ask('query_mame_media', set, o.fresh);
const web = u => typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : '';

// ---- its pictures of a game: { kind: address }, and its video: the short clip (its small version) and the YouTube one it points to
const pictures = r => { const out = {}; for (const k of Object.keys(NAMES)) { const u = web(r && r['url_image_' + k]); if (u) out[k] = u; } return out; };
const pictureFor = (r, slot) => { const p = pictures(r); for (const k of KINDS[slot] || []) if (p[k]) return p[k]; return ''; };
const videoOf = r => ({ clip: web(r && r.url_video_shortplay) || web(r && r.url_video_shortplay_hd), small: !!web(r && r.url_video_shortplay), youtube: /^[\w-]{11}$/.test(String((r && r.youtube_video_id) || '')) ? r.youtube_video_id : '' });
const page = set => `${SITE}/?mame=${encodeURIComponent(set)}`;
const typeOf = b => b.length < 64 ? null : b[0] === 0x89 && b[1] === 0x50 ? '.png' : b[0] === 0xff && b[1] === 0xd8 ? '.jpg' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? '.webp' : b.toString('latin1', 0, 3) === 'GIF' ? '.gif' : null;
async function picture(url, dstNoExt) {
  const b = await inTurn(() => get(url, { as: 'buffer', timeout: 60000 })), ext = b && typeOf(b); if (!ext) return null;
  if (!dstNoExt) return { buf: b, ext }; const f = dstNoExt + ext; fs.writeFileSync(f, b); return f;
}

// ---- what it says about the board. That is only in the game's history (from arcade-history.com), under TECHNICAL, a few lines written
// by hand and never quite the same twice: 'Runs on the SNK "Neo-Geo MVS" hardware.', 'Game ID: NGM-201', 'Main CPU : 68000 (@ 8 Mhz)'
const tidy = s => String(s || '').replace(/["“”]/g, '').replace(/\s+/g, ' ').replace(/[\s.;,]+$/, '').trim();
function technical(history) {
  const t = String(history || '').replace(/\r\n?/g, '\n'), m = /(?:^|\n)[ \t]*- ?TECHNICAL ?-[ \t]*\n([\s\S]*?)(?=\n[ \t]*- ?[A-Z][A-Z0-9 &/',()-]+ ?-[ \t]*(?:\n|$)|$)/.exec(t), out = { board: '', ids: [] }; if (!m) return out;
  const add = (what, v) => { v = tidy(v); if (v && v.length <= 32 && out.ids.length < 4 && !out.ids.some(x => x.endsWith(' ' + v))) out.ids.push(`${what} ${v}`); };
  for (const raw of m[1].split('\n')) {
    const l = raw.trim(); if (!l) continue; const kv = /^([A-Za-z][A-Za-z .#/-]{1,28}?)\s*:\s*(\S.*)$/.exec(l), key = kv ? kv[1].trim().toLowerCase() : '';
    if (/^(game|board|pcb|cartridge|prom stickers?|part|serial|kit|model|main board|rom board|cpu board)( (id|number|no|code|num|#))?\.?$/.test(key) && /\d/.test(kv[2])) { const w = key.replace(/\s*(id|number|no|code|num|#)\.?$/, ''); add(/^prom/.test(w) ? 'PROM stickers' : w.replace(/^./, c => c.toUpperCase()).replace(/pcb/i, 'PCB') + ' ID', kv[2]); continue; }
    if (out.board) continue;
    let b = ''; if (/^(hardware|system|arcade system|main hardware|board type)$/.test(key)) b = kv[2];
    else { const r = /\bruns? on (?:the |an? )?(.+?)(?: arcade| video game)?( hardware| system board| board| PCB| system)s?\b/i.exec(l) || (!kv && /^(?:the )?(.{3,48}?)( hardware)\.?$/i.exec(l)); if (r) b = r[1] + (/system$/i.test(r[2]) && !/system/i.test(r[1]) ? r[2] : ''); }
    b = tidy(b).replace(/ hardware$/i, ''); if (b.length >= 3 && b.length <= 44 && !/^(same|similar|this|its|own|unique|custom)\b/i.test(b)) out.board = /\b(system|unit|board|mvs|model|naomi|cps|type|v(er|ersion)?\.? ?\d)\b/i.test(b) ? b : b + ' hardware';
  }
  return out;
}

// ---- the facts kept for the games on the shelves (<userData>/arcade/details.json): asked for once per game (its versions share them),
// again after half a year; a game it doesn't know, after a month
class Details {
  constructor(file, log) { this.file = file; this.log = log || (() => {}); this.going = new Map(); this.bad = 0; this.restUntil = 0; }
  all() { if (!this._all) { try { this._all = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch {} if (!this._all || !this._all.sets) this._all = { sets: {} }; } return this._all; }
  of(key) { const d = this.all().sets[key]; return d && !d.none ? d : null; }
  due(key) { const d = this.all().sets[key]; return !d || Date.now() - d.at > (d.none ? 30 : 182) * DAY; }
  save() { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.all())); fs.renameSync(t, this.file); }
  put(key, r) { const d = r ? technical(r.history) : null; this.all().sets[key] = r ? { at: Date.now(), ...(d.board ? { board: d.board } : {}), ...(d.ids.length ? { ids: d.ids } : {}) } : { at: Date.now(), none: 1 }; this.save(); return this.of(key); }
  // a game's facts looked up when they're due: true when there's something new to show. (When the site doesn't answer it's left alone for
  // a while: nobody is waiting for this.)
  async look(key, names) {
    if (!this.due(key) || Date.now() < this.restUntil) return false; if (this.going.has(key)) return this.going.get(key);
    const run = (async () => {
      try { let r = null; for (const n of [...new Set([key, ...names].filter(Boolean))]) { r = await info(n); if (r) break; } this.bad = 0; this.put(key, r); return !!this.of(key); }
      catch (e) { this.bad++; this.restUntil = Date.now() + (e instanceof BusyError ? 6 * HOURS : Math.min(this.bad, 12) * 5 * 60e3); this.log('arcade database:', key, e.message); return false; }
    })().finally(() => this.going.delete(key));
    this.going.set(key, run); return run;
  }
}
module.exports = { info, media, pictures, pictureFor, picture, videoOf, page, technical, Details, BusyError, KINDS, NAMES, CREDIT, SITE, inTurn, _read: read, _use: (fn, ms) => { _fetch = fn || ((u, o) => fetch(u, o)); gap = ms === undefined ? 350 : ms; kept.clear(); } };
