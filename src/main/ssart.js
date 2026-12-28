// Pictures and videos from ScreenScraper (screenscraper.fr), which is asked before anything else.
// A console game is found by its name on its system. An arcade game by this or by that: its ROM set's name ("mk.zip"), or its title.
// Uses the developer key built into Digi-Deck (or one from Settings) and the user's own account when one is set (more lookups a day,
// and works while the site is busy).
const fs = require('fs'), path = require('path');
const V = require('./videosearch');
const { UA } = require('./browserua');

const API = 'https://api.screenscraper.fr/api2/';
// the kinds of picture for each slot, best first
const CONSOLE_KINDS = { logo: ['wheel-hd', 'wheel'], front: ['box-2D'], back: ['box-2D-back'], spine: ['box-2D-side'], cart: ['support-2D'], disc: ['support-2D'], title: ['sstitle'], shot: ['ss'] };
const ARCADE_KINDS = { marquee: ['marquee', 'screenmarquee'], flyer: ['flyer'], title: ['sstitle'], snap: ['ss'], cover: ['box-2D'] };

// Where ScreenScraper files its arcade games: under their board or their maker ("Neo-Geo", "Midway Classics"), and only the rest under
// Mame. Asked for a ROM set as MAME's, it finds it wherever it is; but a search by title stays within the system it's given.
const MAME = 75;
const BOARD = { neogeo: 142, cps1: 6, cps2: 7, cps3: 8, atomiswave: 53, model1: 147, model2: 54, model3: 55, igs: 176, pgm2: 176, f3: 157, ms32: 159 };
const MAKER = [[/midway|williams/i, 150], [/konami/i, 158], [/namco/i, 155], [/capcom/i, 151], [/sega/i, 147], [/taito/i, 157], [/data east/i, 162], [/atari/i, 160], [/snk/i, 154], [/irem/i, 148], [/jaleco/i, 159], [/nintendo/i, 161], [/technos/i, 169],
  [/toaplan/i, 191], [/tecmo|tehkan/i, 153], [/kaneko/i, 174], [/seibu/i, 190], [/nichibutsu/i, 180], [/visco/i, 181], [/psikyo/i, 167], [/universal/i, 188], [/incredible tech|strata/i, 193], [/video system/i, 175], [/banpresto/i, 186], [/atlus/i, 185], [/\bcave\b/i, 47],
  [/mitchell/i, 189], [/eighting|raizing/i, 152], [/alpha denshi/i, 182], [/sammy/i, 164], [/exidy/i, 165], [/cinematronics/i, 192], [/gottlieb/i, 209], [/\bnmk\b/i, 163], [/\bseta\b/i, 149], [/semicom/i, 187], [/dynax/i, 173], [/comad/i, 177], [/gaelco/i, 194],
  [/acclaim/i, 166], [/coleco/i, 183], [/century elec/i, 179], [/amcoe/i, 178], [/american laser/i, 170], [/\bigs\b/i, 176]];
// (Naomi, Naomi 2 and Naomi GD-ROM; Daphne, Neo-Geo MVS, ST-V, Type X, System 22, PlayChoice, Mega-Tech, Mega-Play, Hikaru, TeknoParrot, G-Net)
const ARCADE_SYS = new Set([MAME, ...Object.values(BOARD), ...MAKER.map(m => m[1]), 56, 230, 227, 49, 68, 69, 112, 156, 184, 195, 196, 258, 269, 299]);
const homeOf = g => (g.family === 'naomi' ? (g.naomi2 ? 230 : g.gdrom ? 227 : 56) : BOARD[g.family]) || (MAKER.find(([re]) => re.test(g.maker || '')) || [])[1] || 0;
const isArcade = g => !!g.systeme && (ARCADE_SYS.has(+g.systeme.id) || ARCADE_SYS.has(+g.systeme.parentid));

// turned away: the day's lookups used up, too many at once, the site closed or busy, or a login or key it doesn't take
class QuotaError extends Error {}
const plain = t => String(t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
const refused = (status, body, msg) => { const e = new ([401, 403, 423, 426, 429, 430].includes(status) ? QuotaError : Error)(msg || `HTTP ${status}`); e.status = status; e.body = body; return e; };
// what it answered (null: it doesn't know the game). Read with some care: its JSON has a comma or a backslash too many in it now and
// then, and some refusals come as a line of words, in French, with everything marked as being fine
function read(txt) {
  txt = String(txt || '').trim();
  if (/^[[{]/.test(txt)) {
    try { return JSON.parse(txt); } catch {}
    try { return JSON.parse(txt.replace(/[\u0000-\u001f]+/g, ' ').replace(/\\(?:u[0-9a-fA-F]{4}|["\\/bfnrt])|\\/g, m => m.length > 1 ? m : '\\\\').replace(/,(\s*[}\]])/g, '$1')); } catch { throw refused(0, '', 'its answer could not be read'); }
  }
  const t = plain(txt); if (/non trouv|not found|du tri dans vos|^nomedia/i.test(t)) return null;
  const st = /quota/i.test(t) ? 430 : /thread|minute/i.test(t) ? 429 : /blacklist/i.test(t) ? 426 : /login|identifiant|mot de passe|password/i.test(t) ? 403 : /membre|member/i.test(t) ? 401 : /ferm[ée]|closed/i.test(t) ? 423 : 0;
  throw refused(st, t, st ? '' : 'its answer could not be read');
}
async function get(url, { as = 'json', timeout = 30000 } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ac.signal, redirect: 'follow' });
    if (!r.ok) {
      if (r.status === 404 || r.status === 431) return null;                    // not in its database (431: nor were a lot of others today, which is all it means)
      let body = ''; try { body = plain(await r.text()); } catch {} throw refused(r.status, body);
    }
    return as === 'json' ? read(await r.text()) : Buffer.from(await r.arrayBuffer());
  } catch (e) { throw ac.signal.aborted ? new Error('it took too long to answer') : e; } finally { clearTimeout(t); }
}

const norm = s => String(s || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/\b(the|a|an)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ')
  .replace(/\b(ii|iii|iv|vi|vii|viii|ix)\b/g, r => ({ ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9 }[r])).replace(/\s+/g, ' ').trim();
const bigrams = s => { const b = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); b.set(k, (b.get(k) || 0) + 1); } return b; };
const dice = (a, b) => { if (!a || !b) return 0; if (a === b) return 1; const A = bigrams(a), B = bigrams(b); let n = 0; for (const [k, v] of A) n += Math.min(v, B.get(k) || 0); return 2 * n / Math.max(1, a.length + b.length - 2); };
// a sequel is another game: the numbers in the names have to agree
const marks = t => (t.match(/\b(\d+|[a-z])\b/g) || []).join(' ');
const main = t => String(t || '').split(/\s*:\s+|\s+[-–]\s+/)[0].trim();                     // a title without its subtitle
// how alike a title and one of its names are (0 to 1): in full, or, when `short` says that will do, either one without its subtitle
const alike = (title, name, short) => {
  const as = (a, b, k) => { a = norm(a); b = norm(b); return a && marks(a) === marks(b) ? dice(a, b) * k : 0; }, cut = t => main(t) !== String(t).trim();
  return Math.max(as(title, name, 1), short && cut(title) ? as(main(title), name, 0.97) : 0, short && cut(name) ? as(title, main(name), 0.96) : 0);
};
// the one of these games that's nearest to a title. Without its subtitle a title only counts for a game of the same year ("Metal Slug:
// Super Vehicle-001" is Metal Slug, but "Golden Axe: The Revenge of Death Adder" isn't Golden Axe), or when the user does the choosing (loose)
const nearest = (title, games, { year = 0, loose = false } = {}) => { let b = null, s = 0; for (const g of games) for (const n of g.noms) { const a = alike(title, n.text, loose || (year > 0 && g.year > 0 && Math.abs(g.year - year) <= 1)); if (a > s) { s = a; b = g; } } return { game: b, score: s }; };
// how a title is put to its search: as it is, with its subtitle the way ScreenScraper writes them ("Contra III - The Alien Wars"), and without it
const wordings = title => { const t = String(title || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim(); return [...new Set([t, t.replace(/\s*:\s+/g, ' - '), main(t)])].filter(Boolean); };

function params(cred, extra) {
  const key = V.ssKey(cred || {}); if (!key) return null;
  const p = { ...key, output: 'json', ...extra };
  if (cred && cred.ssUser) Object.assign(p, { ssid: cred.ssUser, sspassword: cred.ssPassword || '' });
  return p;
}
const real = g => !!(g && g.id && Array.isArray(g.medias)) && !/^(true|1)$/i.test(g.notgame) && !(g.noms || []).some(n => /^zzz/i.test(n.text || ''));      // (it has entries for things that aren't games)
const known = (g, alt) => ({ id: g.id, name: ((g.noms || []).find(n => n.region === 'us' || n.region === 'wor') || (g.noms || [])[0] || {}).text || alt, noms: g.noms || [], system: (g.systeme && (g.systeme.text || g.systeme.nom)) || '', systeme: g.systeme, year: Math.min(...(g.dates || []).map(d => +String(d.text || '').slice(0, 4)).filter(y => y > 1950), 9999) % 9999, medias: g.medias });
// the games it has under a name, likeliest first (30 at most): on one system, or on all of them (0)
async function search(title, system, cred) {
  const p = params(cred, { recherche: title, ...(system ? { systemeid: system } : {}) }); if (!p) return [];
  const js = await get(API + 'jeuRecherche.php?' + new URLSearchParams(p));
  return [].concat((js && js.response && js.response.jeux) || []).filter(real).map(g => known(g, title));
}
// what a game was found to be (or not to be there) is remembered for a couple of hours, so getting the videos after the pictures, or both at
// once, doesn't ask about every game twice. fn gives undefined when it was stopped before it knew
const lately = new Map();
async function once(key, fresh, fn) {
  const c = lately.get(key); if (c && !fresh && Date.now() - c.at < 72e5) { const v = await c.p.catch(() => undefined); if (v !== undefined) return v; }
  const p = fn(); lately.delete(key); lately.set(key, { at: Date.now(), p }); if (lately.size > 3000) lately.delete(lately.keys().next().value);
  try { const v = await p; if (v === undefined) lately.delete(key); return v || null; } catch (e) { lately.delete(key); throw e; }
}
const who = cred => (cred && cred.ssUser) || '';
// a console game: { id, name, medias } or null
const findConsole = (title, system, cred, { fresh = false } = {}) => once(`c|${system}|${title}|${who(cred)}`, fresh, async () => {
  for (const w of wordings(title)) { const n = nearest(title, await search(w, system, cred)); if (n.score >= 0.8) return n.game; }
  return null;
});
// the arcade game a ROM set belongs to, or null
async function findArcade(set, cred) {
  const p = params(cred, { systemeid: MAME, romtype: 'rom', romnom: set + '.zip' }); if (!p) return null;
  const js = await get(API + 'jeuInfos.php?' + new URLSearchParams(p)), g = js && js.response && js.response.jeu;
  return real(g) ? known(g, set) : null;
}
// an arcade game: { name: its ROM set, parent, title, family, maker… }. Its set's name first, then its parent set's, then its title (or
// titles: "3 Count Bout / Fire Suplex"): where ScreenScraper would have it, then on every arcade system. `by` is what found it.
// ask: how each question is put (mediafetch.js); say: told what's being looked for
const findArcadeGame = (g, cred, { ask = fn => fn(), say = () => {}, isCancelled = () => false, fresh = false } = {}) => once(`a|${g.name}|${g.title}|${who(cred)}`, fresh, async () => {
  for (const set of [...new Set([g.name, g.parent].filter(Boolean))]) {
    if (isCancelled()) return undefined; say(set + '.zip'); const hit = await ask(() => findArcade(set, cred)); if (hit) return { ...hit, by: set + '.zip' };
  }
  const home = homeOf(g);
  for (const t of V.clipNames(g.title).slice(0, 2)) {
    const dash = t.replace(/\s*:\s+/g, ' - '), short = main(t), tries = [...(home ? [[home, dash]] : []), [0, dash], ...(short !== t ? [[home, short]] : []), [MAME, dash]];
    for (const [sys, q] of tries) {
      if (isCancelled()) return undefined; say(`"${q}"`);
      const n = nearest(t, (await ask(() => search(q, sys, cred))).filter(x => sys || isArcade(x)), { year: +g.year || 0 }); if (n.score >= 0.86) return { ...n.game, by: t };
    }
  }
  return null;
});
// ---- for choosing by hand (Web… in Edit info): the games that could be meant, likeliest first
// a ROM set's name typed as it is, with or without its .zip
const romName = q => { const m = /^([a-z0-9_]{2,20})(?:\.(?:zip|7z))?$/i.exec(String(q || '').trim()); return m ? m[1].toLowerCase() : ''; };
// again, a little later, while a download that's going on in the background has ScreenScraper's line
const patient = async fn => { for (let n = 0; ; n++) try { return await fn(); } catch (e) { if (e.status !== 429 || n >= 5) throw e; await new Promise(r => setTimeout(r, 2000)); } };
async function consoleGames(q, system, cred) { for (const w of wordings(q)) { const l = await patient(() => search(w, system, cred)); if (l.length) return l.slice(0, 4); } return []; }
// q: what's in the search box, a title or a ROM set's name. g: the arcade game it's for, when it's known; own: the box still has that game's
// own title, so its set's name is tried too; enough(game): whether what a ROM set's name found has what's wanted, so there's no need to look on
async function arcadeGames(q, g, cred, { own = true, enough = () => false } = {}) {
  const out = [], add = (x, by) => { if (!out.some(y => y.id === x.id)) out.push({ ...x, by }); }, typed = romName(q); g = g || {};
  for (const set of [...new Set([typed, ...(own ? [g.name, g.parent] : [])].filter(Boolean))]) { const hit = await patient(() => findArcade(set, cred)); if (hit) { add(hit, set + '.zip'); if (enough(hit)) return out; break; } }
  if (/\.(zip|7z)$/i.test(q)) return out;
  const home = homeOf(g), found = [];
  for (const t of [...new Set([wordings(q)[0], ...(own && g.title ? V.clipNames(g.title).slice(0, 2) : [])])].filter(Boolean)) {
    for (const sys of home ? [home, 0] : [0]) for (const w of new Set([t.replace(/\s*:\s+/g, ' - '), main(t)])) {
      const l = await patient(() => search(w, sys, cred)); for (const x of l) found.push({ x, s: nearest(t, [x], { loose: true }).score, arcade: !!sys || isArcade(x) }); if (l.some(x => sys || isArcade(x))) break;
    }
    if (found.some(f => f.arcade && f.s >= 0.86)) break;
  }
  // (the arcade's; the home versions only when there's nothing else)
  const own_ = found.filter(f => f.arcade); for (const f of (own_.length || out.length ? own_ : found).sort((a, b) => b.s - a.s)) add(f.x, '');
  return out.slice(0, 6);
}
// the best copy of one of these kinds: US, then world, then Europe, ScreenScraper's own, Japan, anything (Japan first for a Japanese game)
function pick(game, kinds, jp = false) {
  const order = jp ? ['jp', 'wor', 'us', 'ss', 'eu'] : ['us', 'wor', 'eu', 'ss', 'jp'];
  const rank = m => { const i = order.indexOf(m.region || 'wor'); return i < 0 ? order.length : i; };
  for (const kind of kinds) {
    const all = game.medias.filter(m => m.type === kind && m.url).sort((a, b) => rank(a) - rank(b));
    if (all.length) return all[0];
  }
  return null;
}
// a picture downloaded to dst (its extension from the picture's format); null when it wasn't a picture
async function download(media, dstNoExt) {
  const buf = await get(media.url, { as: 'buffer', timeout: 60000 }); if (!buf) return null;
  const ext = buf[0] === 0x89 && buf[1] === 0x50 ? '.png' : buf[0] === 0xff && buf[1] === 0xd8 ? '.jpg' : buf.toString('latin1', 0, 4) === 'RIFF' ? '.webp' : buf.toString('latin1', 0, 3) === 'GIF' ? '.gif' : null;
  if (!ext) { const t = buf.length < 4000 ? buf.toString('utf8') : ''; if (t && !/[\u0000-\u0008]/.test(t)) read(t); return null; }      // (words instead of a picture: turned away, most likely)
  if (buf.length < 64) return null; const dst = dstNoExt + ext; fs.writeFileSync(dst, buf); return dst;
}
const available = cred => !!V.ssKey(cred || {});

module.exports = { findConsole, findArcade, findArcadeGame, consoleGames, arcadeGames, search, pick, download, available, QuotaError, CONSOLE_KINDS, ARCADE_KINDS, SS_SYS: V.SS_SYS, ARCADE_SYS, _read: read, _homeOf: homeOf, _romName: romName };
