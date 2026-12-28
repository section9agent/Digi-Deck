// Disk images and archives the floppy deck opens like folders: the music inside is found and played.
//   ADF / ADZ   Amiga floppies (OFS and FFS, any flavour), read here; ADZ is a gzipped ADF
//   DMS         Disk Masher archives of Amiga floppies, unpacked to the ADF by xDMS (public domain; WebAssembly, dms.wasm)
//   IMG / IMA   PC floppy images (FAT12/16), and DSK when it is a PC image - through 7-Zip (sevenzip-run.js)
//   LHA / LZH   archives (the Amiga's usual one) - through 7-Zip
//   ZIP / 7Z / RAR  likewise (music disks, game rips); disks and archives inside are opened too (an ADF in an LHA in a zip)
// Each is unpacked once, whole (so a song's companion files - instrument banks, patch files - stay beside it), into
// Digi-Deck's data folder under disk-images/<name>-<key>/, and kept: the tracks point at the unpacked files.
// Amiga files often have no extension, or the format in front (mod.song): files are also told by their contents, and
// one with no extension gets the one its contents say (intro -> intro.mod) so the players know it.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), { spawnSync } = require('child_process');

const DISK_EXT = new Set(['.adf', '.adz', '.dms', '.img', '.ima', '.dsk', '.lha', '.lzh', '.zip', '.7z', '.rar']);
const ARCHIVE_EXT = new Set(['.zip', '.7z', '.rar']);
const isDiskImage = p => DISK_EXT.has(path.extname(String(p)).toLowerCase());
const RUNNER = path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), 'sevenzip-run.js');
let ROOT = null, STORE = null;
const setRoot = userData => { ROOT = path.join(userData, 'disk-images'); };
// the library database: each disk's result is kept there (see expand), so a disk is only searched once
const setStore = s => { STORE = s; };
// bump when the search finds more than it used to, so disks that came up empty are looked at again
const SCAN_VERSION = 2;
// a disk is known by its contents (renamed or moved copies are the same disk); big archives by name, size and date
function diskKey(src, st) {
  if (st.size <= 64 << 20) return crypto.createHash('sha1').update(fs.readFileSync(src)).digest('hex').slice(0, 16);
  return crypto.createHash('sha1').update(path.resolve(src) + '|' + st.size + '|' + st.mtimeMs).digest('hex').slice(0, 16);
}

// ---- what a file is, from its first bytes (for names without a known extension)
function sniff(b) {
  const s = (o, n) => b.length >= o + n ? b.toString('latin1', o, o + n) : '';
  if (s(0, 4) === 'MThd') return 'mid';
  if (s(0, 8) === 'HMIMIDIP') return 'hmp';
  if (s(0, 17) === 'Extended Module: ') return 'xm';
  if (s(0x2c, 4) === 'SCRM') return 's3m';
  if (s(0, 4) === 'IMPM') return 'it';
  if (s(0, 3) === 'THX' && b[3] < 3) return 'ahx';
  if (s(0, 3) === 'HVL' && b[3] < 2) return 'hvl';
  if (/^MMD[0-3]$/.test(s(0, 4))) return 'med';
  if (s(0, 8) === 'OKTASONG') return 'okt';
  if (/^(M\.K\.|M!K!|FLT4|FLT8|4CHN|6CHN|8CHN|CD81|OKTA|\d\dCH)$/.test(s(1080, 4))) return 'mod';
  if (s(0, 3) === 'MO3') return 'mo3';
  if (s(0, 3) === 'MTM') return 'mtm';
  if (s(0, 4) === 'FAR\xfe') return 'far';
  if (s(0, 4) === 'GDM\xfe') return 'gdm';
  if (s(0, 4) === 'Vgm ') return 'vgm';
  if (s(0, 16) === 'RAD by REALiTY!!') return 'rad';
  if (s(0, 8) === 'DBRAWOPL') return 'dro';
  if (s(0, 4) === 'Funk') return 'fnk';
  return '';
}

// ---- Amiga disks: the root block in the middle, hash tables of headers, data in OFS (24-byte headers) or FFS (raw) blocks
function readAdf(buf, out, info = {}) {
  const B = 512, blocks = Math.floor(buf.length / B);
  if (buf.toString('latin1', 0, 3) !== 'DOS') return rawDisk(buf, out, info);
  const ffs = buf[3] & 1, u32 = (blk, off) => buf.readUInt32BE(blk * B + off), i32 = (blk, off) => buf.readInt32BE(blk * B + off);
  const name = blk => { const n = Math.min(30, buf[blk * B + 432]); return buf.toString('latin1', blk * B + 433, blk * B + 433 + n).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_') || 'unnamed'; };
  const ok = b => b > 1 && b < blocks;
  const seen = new Set(); let files = 0;
  const fileData = blk => {
    const size = u32(blk, 324), parts = []; let have = 0;
    if (!ffs) {
      // OFS: follow the chain of data blocks (each says how much it holds)
      for (let d = u32(blk, 16), n = 0; ok(d) && have < size && n < blocks; d = u32(d, 16), n++) { const len = Math.min(u32(d, 12), 488); parts.push(buf.subarray(d * B + 24, d * B + 24 + len)); have += len; }
    } else {
      // FFS: the block list in the header (last entry first), continued in extension blocks
      for (let h = blk, n = 0; ok(h) && have < size && n < blocks; h = u32(h, B - 8), n++) {
        const cnt = Math.min(72, u32(h, 8));
        for (let k = 0; k < cnt && have < size; k++) { const d = u32(h, 24 + (71 - k) * 4); if (!ok(d)) break; const len = Math.min(B, size - have); parts.push(buf.subarray(d * B, d * B + len)); have += len; }
      }
    }
    return Buffer.concat(parts).subarray(0, size);
  };
  const walk = (dirBlk, rel, depth) => {
    if (depth > 16) return;
    for (let k = 0; k < 72; k++) {
      for (let e = u32(dirBlk, 24 + k * 4), n = 0; ok(e) && !seen.has(e) && n < 200; e = u32(e, B - 16), n++) {
        seen.add(e); if (u32(e, 0) !== 2) continue;
        const st = i32(e, B - 4), nm = name(e);
        if (st === 2) walk(e, path.join(rel, nm), depth + 1);
        else if (st === -3 && files++ < 4000) out(path.join(rel, nm), fileData(e));
      }
    }
  };
  // no root block: a "DOS" boot block over a disk the group's own loader reads track by track (most music disks)
  const root = Math.floor(blocks / 2); if (u32(root, 0) !== 2 || i32(root, B - 4) !== 1) return rawDisk(buf, out, info);
  info.method = 'files';
  walk(root, '', 0);
}

// disks with no file system: the modules (plain or PowerPacked) found on the raw tracks
function rawDisk(buf, out, info = {}) {
  const tunes = require('./rawmusic').findMusic(buf, sniff);
  if (!tunes.length) {
    const e = new Error('This disk has no files on it: it boots into its own loader, and its music is stored in that program\'s own packed format, which Digi-Deck can\'t read. Look for the same music as separate module files (Modland and The Mod Archive have most music disks).');
    e.diskResult = 'no-music'; throw e;
  }
  info.method = 'raw tracks'; info.tunes = tunes.map(t => ({ name: t.name, packer: t.packer || '' }));
  for (const t of tunes) out(t.name, t.data);
}

// ---- 7-Zip (FAT images, LHA): everything out into the folder
function run7z(src, dir) {
  const r = spawnSync(process.execPath, [RUNNER, 'x', '-y', '-bd', '-o' + dir, path.resolve(src)], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, maxBuffer: 64 << 20, windowsHide: true });
  if (r.error) throw r.error;
  if (r.status !== 0 && r.status !== 1) throw new Error('7-Zip could not read it: ' + String(r.stderr || r.stdout || '').trim().split('\n').slice(-1)[0]);
}
// xDMS: a DMS archive -> the disk image (WinUAE's copy of the public-domain xDMS, tools/tracker-build/dms)
let DMS = null;
function undms(buf) {
  if (buf.toString('latin1', 0, 4) !== 'DMS!') throw new Error('Not a DMS archive');
  if (!DMS) {
    const { WASI } = require('wasi'), dirs = [path.join(__dirname, '..', '..', 'assets', 'tracker'), path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), '..', '..', 'assets', 'tracker')];
    const wasm = fs.readFileSync(path.join(dirs.find(d => fs.existsSync(path.join(d, 'dms.wasm'))) || dirs[0], 'dms.wasm'));
    const wasi = new WASI({ version: 'preview1' }), inst = new WebAssembly.Instance(new WebAssembly.Module(wasm), { wasi_snapshot_preview1: wasi.wasiImport });
    wasi.initialize(inst); DMS = inst.exports;
  }
  const p = DMS.dms_alloc(buf.length); new Uint8Array(DMS.memory.buffer, p, buf.length).set(buf);
  const r = DMS.dms_unpack(p, buf.length);
  const ERR = { 7: 'its header is damaged', 10: 'a track header is damaged', 11: 'a track is damaged', 12: 'a track is damaged', 15: 'it uses an unknown packing mode', 16: 'it is password-protected', 17: 'it is password-protected', 18: 'it is an FMS file' };
  if (r !== 0 && r !== 1) throw new Error('This DMS could not be unpacked: ' + (ERR[r] || 'error ' + r));
  return Buffer.from(new Uint8Array(DMS.memory.buffer, DMS.dms_out(), DMS.dms_outlen()));
}
function cpcDsk(buf) { return /^(MV - CPC|EXTENDED CPC DSK)/.test(buf.toString('latin1', 0, 16)); }

// unpack (once) and list the files: { dir, files: [absolute paths], method }
function expand(src, depth = 0) {
  if (!ROOT) throw new Error('disk images: no data folder');
  const st = fs.statSync(src), key = diskKey(src, st);
  // the same disk under another name or in another folder: its earlier unpacking is used
  const prior = safe(() => fs.readdirSync(ROOT).find(n => n.endsWith('-' + key) && fs.existsSync(path.join(ROOT, n, '.digideck.json'))));
  const dir = path.join(ROOT, prior || path.basename(src).replace(/[^\w .()-]+/g, '_').slice(0, 60) + '-' + key), meta = path.join(dir, '.digideck.json');
  const known = depth === 0 && STORE ? safe(() => STORE.diskScan(key)) : null;
  // seen before and nothing could be played: say so at once, rather than searching the whole disk again
  if (known && known.version === SCAN_VERSION && !known.ok) throw new Error(known.error);
  if (!fs.existsSync(meta)) {
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const ext = path.extname(src).toLowerCase(), info = { method: '', tunes: [] };
    try {
      const write = (rel, data) => { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
      if (ext === '.dms') readAdf(undms(fs.readFileSync(src)), write, info);
      else if (ext === '.adf' || ext === '.adz') { let b = fs.readFileSync(src); if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b); readAdf(b, write, info); }
      else {
        const head = Buffer.alloc(16); const fd = fs.openSync(src, 'r'); fs.readSync(fd, head, 0, 16, 0); fs.closeSync(fd);
        if (cpcDsk(head)) throw new Error('This is an Amstrad CPC disk; only PC (FAT) .dsk images can be read');
        run7z(src, dir); info.method = 'archive';
      }
      // names with no extension the players know: add the one the contents say
      const playable = require('./playlists').isAudio;
      for (const f of walk(dir)) {
        if (playable(f) && !/^(mod|med|okt|ahx|thx|hvl|fnk|xm|s3m|it|mid)\.[^.]+$/i.test(path.basename(f))) continue;
        const b = Buffer.alloc(1100); const fd = fs.openSync(f, 'r'); const n = fs.readSync(fd, b, 0, 1100, 0); fs.closeSync(fd);
        const e = sniff(b.subarray(0, n)); if (e && !f.toLowerCase().endsWith('.' + e)) fs.renameSync(f, f + '.' + e);
      }
      // disks and archives inside: unpacked beside themselves (two levels deep at most)
      if (depth < 2) for (const f of walk(dir)) if (isDiskImage(f)) { try { const inner = expand(f, depth + 1); fs.cpSync(inner.dir, f + '.contents', { recursive: true }); fs.rmSync(inner.dir, { recursive: true, force: true }); } catch {} }
      fs.writeFileSync(meta, JSON.stringify({ src: path.resolve(src), at: Date.now(), method: info.method }));
      if (depth === 0 && STORE) safe(() => STORE.saveDiskScan(key, { version: SCAN_VERSION, ok: true, method: info.method, tunes: info.tunes, name: path.basename(src) }));
    } catch (e) {
      fs.rmSync(dir, { recursive: true, force: true });
      // only a disk's own contents are remembered as unplayable (not a file that couldn't be read just now)
      if (depth === 0 && STORE && e.diskResult) safe(() => STORE.saveDiskScan(key, { version: SCAN_VERSION, ok: false, error: e.message, method: e.diskResult, name: path.basename(src) }));
      throw e;
    }
  }
  const m = safe(() => JSON.parse(fs.readFileSync(meta, 'utf8')), {});
  return { dir, method: m.method || '', files: walk(dir).filter(f => path.basename(f) !== '.digideck.json' && !isDiskImage(f)) };
}
const safe = (f, d = null) => { try { return f(); } catch { return d; } };
function walk(d) { const out = []; for (const it of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, it.name); if (it.isDirectory()) out.push(...walk(f)); else out.push(f); } return out.sort(); }

// in a folder scan, archives are opened only up to this size (a game's whole install can be gigabytes); open one directly for any size
const FOLDER_LIMIT = 400 << 20;
const expandForScan = f => { if (ARCHIVE_EXT.has(path.extname(f).toLowerCase()) && fs.statSync(f).size > FOLDER_LIMIT) return { files: [] }; return expand(f); };
module.exports = { isDiskImage, expand, expandForScan, setRoot, setStore, sniff, readAdf, DISK_EXT, SCAN_VERSION };
