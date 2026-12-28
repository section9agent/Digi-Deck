// ROM repair: gets an incomplete ROM set running for its music.
//
// MAME refuses to start a game when any file of its set is missing, but most of what's usually missing has nothing to do with
// the sound: logic chips (PLDs), colour PROMs, graphics, a protection chip, or a file that newer MAMEs know under another name
// or in a newer revision. What MAME wants is asked of MAME itself (-listxml), compared with what the ROM folders hold, and each
// missing file is made up for, in this order:
//   1. borrowed   - the very same file (by its CRC) from any other set in the ROM folders;
//   2. older      - the same chip from another revision: a file of the same size in the set that nothing else uses, with the
//                   same chip position in its name (revx.u51 for revx_l2.0_u51.u51);
//   3. blank      - an empty file of the right size, for chips the music doesn't need.
// The made-up files go in the app's own folder (arcade/repaired/<set>/), which MAME is given as one more place to look: the
// user's own files are never changed. Nothing is downloaded, and a set whose sound program isn't there can't be repaired:
// that's said plainly, with what it holds and what it should.
const fs = require('fs'), path = require('path'), { execFile } = require('child_process');

const PASSIVE = /pld|prom|pal|gal|key|nvram|eeprom|motor|drive_board|lamp/i;                 // (soundboard_plds, sound_prom... : not sound)
const SOUND_CPU = /audio_?cpu|sound_?cpu|sndcpu|audiocrypt|:dcs|^dcs|sound_?prg|m1audio.*cpu|audiocpu|soundcpu|^audio$/i;
const SAMPLES = /snd|sound|audio|ymsnd|ym\d|oki|adpcm|pcm|c140|c352|k05|k00|sample|bsmt|es55|ensoniq|upd|msm|qsound|scsp|^ics$|mpeg|speech|voice|ymz|gew|rf5c|segapcm|multipcm/i;
const MAIN = /main|cpu|^user1$|^sub$|slave|master|program/i;
const kind = region => PASSIVE.test(region) ? 'other' : SOUND_CPU.test(region) ? 'soundcpu' : SAMPLES.test(region) ? 'samples' : MAIN.test(region) ? 'main' : 'other';

const attr = (s, k) => { const m = new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(s); return m ? m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'") : ''; };
// MAME's own list for one game: its files, and those of the devices on its board
function parseList(xml, name) {
  const out = {};
  for (const m of xml.matchAll(/<machine ([^>]*)>([\s\S]*?)<\/machine>/g)) {
    const nm = attr(m[1], 'name'), body = m[2], bs = [...body.matchAll(/<biosset ([^>]*)>/g)], bios = bs.find(b => attr(b[1], 'default') === 'yes') || bs[0];     // (none marked, as on the Neo Geo: the first is the one MAME starts with. The others are spares)
    const roms = [...body.matchAll(/<rom ([^>]*?)\/?>/g)].map(r => ({ name: attr(r[1], 'name'), size: +attr(r[1], 'size') || 0, crc: attr(r[1], 'crc').toLowerCase(), region: attr(r[1], 'region'), status: attr(r[1], 'status'), optional: attr(r[1], 'optional') === 'yes', bios: attr(r[1], 'bios') }))
      .filter(r => r.status !== 'nodump' && !r.optional && r.size && !(r.bios && bios && r.bios !== attr(bios[1], 'name')));
    out[nm] = { parent: attr(m[1], 'romof') || attr(m[1], 'cloneof') || null, clone: attr(m[1], 'cloneof') || null, roms, dev: [...new Set([...body.matchAll(/<device_ref ([^>]*?)\/?>/g)].map(d => attr(d[1], 'name')))] };
  }
  return out[name] ? out : null;
}

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const hex = n => (n >>> 0).toString(16).padStart(8, '0');
// the chip position a file's name ends with: "revx_l2.0_u51.u51" -> u51, "bldsnd_v10.u17" -> u17, "epr-10380b.133" -> 133
const chip = n => { const m = /\.([a-z0-9]+)$/i.exec(n); return m ? m[1].toLowerCase() : ''; };
const GENERIC = /^(bin|rom|dat|prg|chr|snd|rom\d*|\d)$/;
function alike(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase(); let s = 0;
  if (chip(a) && chip(a) === chip(b) && !GENERIC.test(chip(a))) s += 10;
  const ta = new Set(a.split(/[^a-z0-9]+/).filter(Boolean)), tb = new Set(b.split(/[^a-z0-9]+/).filter(Boolean));
  for (const t of ta) if (tb.has(t) && !GENERIC.test(t) && /\d/.test(t) && t !== chip(a)) s += 4;
  let p = 0; while (p < Math.min(a.length, b.length) && a[p] === b[p]) p++;
  return s + Math.min(4, p) * 0.5;
}

class RomRepair {
  // dir: arcade folder; log
  constructor({ dir, log = () => {} }) { this.dir = path.join(dir, 'repaired'); this.indexFile = path.join(dir, 'rom-index.json'); this.log = log; this.busy = new Map(); }
  // the files in one container (a zip, a .7z, or a folder)
  contents(p) {
    const PSF = require('./psf'); const st = fs.statSync(p);
    if (st.isDirectory()) return fs.readdirSync(p).map(f => { const q = path.join(p, f), s = fs.statSync(q); return s.isFile() && s.size <= 1 << 26 ? { name: f, size: s.size, crc: hex(crc32(fs.readFileSync(q))), from: p } : null; }).filter(Boolean);
    const z = PSF.openZip(p); try { return (z.files || []).map(e => ({ name: e.name, size: e.usize, crc: hex(e.crc), from: p })); } finally { z.close(); }
  }
  read(f) {
    if (fs.statSync(f.from).isDirectory()) return fs.readFileSync(path.join(f.from, f.name));
    const z = require('./psf').openZip(f.from); try { return z.read(f.name); } finally { z.close(); }
  }
  // every zip in the ROM folders, by the CRCs its directory lists (nothing is unpacked; only what's new or changed is read again)
  async index(dirs) {
    let old = {}; try { old = JSON.parse(fs.readFileSync(this.indexFile, 'utf8')); } catch {}
    const next = {}, by = new Map(); let n = 0, changed = false;
    for (const d of dirs) {
      let names = []; try { names = fs.readdirSync(d); } catch { continue; }
      for (const f of names) {
        if (!/\.zip$/i.test(f)) continue; const p = path.join(d, f); let st; try { st = fs.statSync(p); } catch { continue; }
        const key = st.size + ':' + Math.round(st.mtimeMs); let e = old[p];
        if (!e || e.k !== key) { try { e = { k: key, f: this.contents(p).map(x => [x.name, x.size, x.crc]) }; } catch { e = { k: key, f: [] }; } changed = true; }
        next[p] = e; for (const x of e.f) if (!by.has(x[2])) by.set(x[2], { name: x[0], size: x[1], crc: x[2], from: p });
        if (++n % 20 === 0) await new Promise(r => setImmediate(r));
      }
    }
    if (changed) try { fs.writeFileSync(this.indexFile, JSON.stringify(next)); } catch {}
    return by;
  }
  list(eng, env, name) {
    return new Promise(res => execFile(eng, ['-listxml', name], { windowsHide: true, env, timeout: 60000, maxBuffer: 1 << 27 }, (e, out) => { try { res(parseList(String(out || ''), name)); } catch { res(null); } }));
  }
  // one at a time per game (a game can be asked for twice at once)
  repair(name, eng, env, dirs) {
    if (!this.busy.has(name)) this.busy.set(name, this._repair(name, eng, env, dirs).finally(() => this.busy.delete(name)));
    return this.busy.get(name);
  }
  // -> { level, borrowed, older, blank, lost, have, want }: level
  //    'whole'   nothing was missing      'patched' everything the music needs is there
  //    'sound'   the sound board is whole but the game's own program isn't (tracks may play; the game won't run)
  //    'gone'    the sound program (or the whole game) isn't in the ROM folders: nothing to repair it from
  async _repair(name, eng, env, dirs) {
    const db = await this.list(eng, env, name); if (!db) return { level: 'unknown' };
    dirs = [...new Set(dirs)].filter(d => d !== this.dir); const me = db[name];
    const places = nm => { const l = []; for (const d of dirs) for (const p of [path.join(d, nm + '.zip'), path.join(d, nm + '.7z'), path.join(d, nm)]) if (fs.existsSync(p)) l.push(p); return l; };
    const unread = new Set(), seen = new Map(), files = nm => { if (!seen.has(nm)) { const l = []; for (const p of places(nm)) try { if (/\.7z$/i.test(p)) throw new Error('7z: left to MAME'); l.push(...this.contents(p)); } catch (e) { unread.add(nm); this.log('arcade repair:', p, e.message); } seen.set(nm, l); } return seen.get(nm); };
    // where MAME looks for the game's files (its own set, its parent's, the BIOS's), and for a device's
    const chain = [name]; for (const x of [me.clone, me.parent]) if (x && !chain.includes(x)) chain.push(x);
    if (me.parent && !db[me.parent]) { const up = await this.list(eng, env, me.parent); if (up && up[me.parent].parent && !chain.includes(up[me.parent].parent)) chain.push(up[me.parent].parent); }
    const need = []; let want = 0, have = 0;
    const check = (roms, sets, folder) => {
      const pool = sets.flatMap(files), crcs = new Set(pool.map(f => f.crc)), names = new Map(pool.map(f => [path.basename(f.name).toLowerCase(), f]));
      const used = new Set(roms.map(r => r.crc));
      for (const r of roms) {
        want++; const same = names.get(r.name.toLowerCase());
        // (found by CRC, or by name: MAME takes it, with a warning, whatever its length)
        if ((r.crc && crcs.has(r.crc)) || same) { have++; continue; }
        need.push({ ...r, folder, pool: pool.filter(f => f.size === r.size && !used.has(f.crc)) });
      }
    };
    check(me.roms, chain, name);
    const own = have;
    const walked = new Set(), walk = devs => { for (const d of devs) { if (walked.has(d)) continue; walked.add(d); const m = db[d]; if (!m) continue; if (m.roms.length) check(m.roms, [d, ...chain], d); walk(m.dev); } }; walk(me.dev);
    const out = { level: 'whole', borrowed: [], older: [], blank: [], lost: [], have: own, want: me.roms.length };
    // (only the game's own folder is started afresh: a device's may be shared with other repaired games)
    try { fs.rmSync(path.join(this.dir, name), { recursive: true, force: true }); } catch {}
    if (!need.length) return out;
    // (a .7z, or a damaged zip, can't be looked into here, but MAME may well read it: it's left to try, never called empty)
    if (chain.some(c => unread.has(c))) return { ...out, level: 'unknown' };
    const all = await this.index(dirs), plan = [];
    const take = new Set();
    for (const r of need) {
      const f = r.crc && all.get(r.crc); if (f) { plan.push([r, f]); out.borrowed.push(`${r.name} (from ${path.basename(f.from)})`); continue; }
      const best = r.pool.filter(x => !take.has(x.crc) || need.some(o => o !== r && o.name === r.name)).map(x => [alike(r.name, path.basename(x.name)), x]).sort((a, b) => b[0] - a[0])[0];
      if (best && best[0] >= 9) { take.add(best[1].crc); plan.push([r, best[1]]); out.older.push(`${r.name} (${path.basename(best[1].name)})`); continue; }
      // (Namco's C70 / C74 / C75 / C76 chips hold a sound program of their own: without that file there's no music)
      r.kind = r.folder === name ? kind(r.region) : /^c7\d\.bin$/i.test(r.name) ? 'soundcpu' : 'device'; plan.push([r, null]); out.lost.push(r);
    }
    const has = k => me.roms.some(r => kind(r.region) === k), lost = k => out.lost.filter(r => r.kind === k);
    const all_ = k => me.roms.filter(r => kind(r.region) === k).length;
    if (lost('soundcpu').length || (lost('samples').length && lost('samples').length === all_('samples')) || (lost('main').length && !has('soundcpu'))) out.level = 'gone';
    else out.level = lost('main').length ? 'sound' : 'patched';
    out.blank = out.lost.map(r => r.name); out.thin = lost('samples').length > 0; out.made = [];
    if (out.level !== 'gone') for (const [r, f] of plan) {
      const d = path.join(this.dir, r.folder); fs.mkdirSync(d, { recursive: true }); out.made.push(r.folder + '/' + r.name);
      try { fs.writeFileSync(path.join(d, r.name), f ? this.read(f) : Buffer.alloc(r.size)); } catch (e) { this.log('arcade repair:', r.name, e.message); }
    }
    out.lost = out.lost.map(r => r.folder === name ? r.name : `${r.name}, from ${r.folder}.zip`);
    this.log('arcade repair:', name, out.level, `borrowed ${out.borrowed.length}, older ${out.older.length}, blank ${out.blank.length}`);
    return out;
  }
}
// what a repair found, said plainly (for the sound check's report and the deck's messages)
function explain(r, title) {
  if (!r || r.level === 'unknown' || !r.borrowed) return null;
  if (r.level === 'gone') return r.have <= Math.max(2, r.want * 0.15) ? `The ROM file for ${title} is nearly empty: it holds ${r.have} of the ${r.want} files the game is made of, so there is no game in it to play. It needs a full copy of the set.`
    : `The ROM set for ${title} is missing files its music needs (${(r.lost || r.blank).slice(0, 4).join(', ')}${(r.lost || r.blank).length > 4 ? ` and ${(r.lost || r.blank).length - 4} more` : ''}), and they aren't in any other set in your ROM folders.`;
  const bits = []; if (r.borrowed.length) bits.push(`${r.borrowed.length} file${r.borrowed.length > 1 ? 's' : ''} from other sets`); if (r.older.length) bits.push(`${r.older.length} from an older version`); if (r.blank.length) bits.push(`${r.blank.length} blank`);
  return bits.length ? `repaired: ${bits.join(', ')}${r.level === 'sound' ? ' - its sound board only' : ''}` : null;
}
module.exports = { RomRepair, crc32, parseList, alike, kind, explain };
