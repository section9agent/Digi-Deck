// Neo Geo MVS cartridge labels from Jamma Nation X (https://www.jamma-nation-x.com/jammax/mvslabels.html).
// The page links each label as a zipped TIFF; they're downloaded one at a time, unzipped, turned into PNG with the bundled
// FFmpeg (the small PNG preview from the page is kept instead if a TIFF won't convert), and saved as labels/<MAME set>.png
// in the arcade artwork folder, where the shelves and the player find them by set name.
const path = require('path'), fs = require('fs'), zlib = require('zlib'), os = require('os');
const { spawn } = require('child_process');

const PAGE = 'https://www.jamma-nation-x.com/jammax/mvslabels.html';
// the site's file names -> MAME set names (clones use their parent's label, so one per game is enough)
const MAP = {
  '2020': '2020bb', '3count': '3countb', '8man': 'eightman', 'aodk': 'aodk', 'af2': 'sonicwi2', 'aero3': 'sonicwi3', 'andro': 'androdun', 'alpha2': 'alpham2', 'aso': 'alpham2',
  'aof': 'aof', 'aof2': 'aof2', 'aof3': 'aof3', 'bang2busters': 'b2b', 'bbsp': 'bstars', '46-bbsp': 'bstars', 'bbs2': 'bstars2', 'bs1': 'blazstar', 'blue': 'bjourney',
  'break': 'breakers', 'breakr': 'breakrev', 'bf': 'burningf', 'cap': 'ctomaday', 'crossedswords': 'crsword', 'cs2': 'crswd2bl', '46-cyber': 'cyberlip', 'diggerman': 'diggerma',
  'doubledragon': 'doubledr', 'ff1': 'fatfury1', 'ffs': 'fatfursp', 'ff2': 'fatfury2', 'ff3': 'fatfury3', 'fight-fever': 'fightfev', 'final-romance2': 'froman2b', 'flipshot': 'flipshot',
  'football': 'fbfrenzy', 'gf': 'galaxyfg', 'ganryu': 'ganryu', 'motw': 'garou', 'ghostlop1': 'ghostlop', 'ghostp': 'gpilots', 'goalx3': 'goalx3', 'ironclad': 'ironclad',
  'im': 'irrmaze', 'kk': 'kabukikl', 'karnov': 'karnovr', 'kof94': 'kof94', 'kof95': 'kof95', 'kof96': 'kof96', 'kof97': 'kof97', 'kof98': 'kof98', 'kof99': 'kof99',
  'kof00': 'kof2000', 'kof01': 'kof2001', 'kof02': 'kof2002', 'kof2k3': 'kof2003', 'kom': 'kotm', 'kom2': 'kotm2', 'kizuna': 'kizuna', 'lb1': 'lastblad', 'lb2': 'lastbld2',
  'last-resort': 'lresort', 'leaguebowling': 'lbowling', 'losj-eng': 'legendos', 'md2': 'magdrop2', 'md3': 'magdrop3', '46-mag': 'maglord', 'master-syougi': 'moshougi',
  'matri': 'matrim', 'ms1': 'mslug', 'ms2': 'mslug2', 'msx': 'mslugx', 'ms3': 'mslug3', 'ms4': 'mslug4', 'ms5': 'mslug5', 'mpe': 'miexchng', 'mutation': 'mutnat',
  '46-nam': 'nam1975', 'neobomb': 'neobombe', 'ndo': 'neodrift', 'ng98': 'neocup98', 'nmdo': 'neomrdo', 'ntm': 'turfmast', '46-ninja': 'ncombat', 'nincomm': 'ncommand',
  'nitd': 'nitd', 'ninjamas': 'ninjamas', 'overtop': 'overtop', 'panb': 'panicbom', 'ps2': 'pspikes2', 'pi2': 'preisle2', 'pulstar': 'pulstar', 'puzb': 'pbobblen',
  'puzzled': 'joyjoy', 'pdp': 'puzzledp', 'pdpr': 'puzzldpr', 'pnb1': 'popbounc', 'quiz-chibi': 'marukodq', 'rotd': 'rotd', 'ragnagard': 'ragnagrd', 'rbff': 'rbff1',
  'rbff2': 'rbff2', 'rbffs': 'rbffspec', '46-riding': 'ridhero', 'robo-army': 'roboarmy', 'sam1': 'samsho', 'sam2': 'samsho2', 'sam3': 'samsho3', 'sam4': 'samsho4',
  'ssv': 'samsho5', 'ssvs': 'samsh5sp', 'savage': 'savagere', 'sengoku': 'sengoku', 'sengoku2': 'sengoku2', 'sengoku3': 'sengoku3', 'shock1': 'shocktro', 'st2': 'shocktr2',
  'soccer-brawl': 'socbrawl', 'spinmaster': 'spinmast', 'stakes-winner': 'stakwin', 'stakes-winner2': 'stakwin2', 'streethoop': 'strhoop', 'svc': 'svc', '1945': 's1945p',
  'ss1': 'ssideki', 'ss2': 'ssideki2', 'ss3': 'ssideki3', 'sside4': 'ssideki4', 'superdodgeball': 'sdodgeb', '46-spy': 'superspy', 'thrashrally': 'trally',
  'top-hunter': 'tophuntr', '46-tpg': 'tpgolf', 'tss': 'twinspri', 'vp': 'viewpoin', 'vfg': 'gowcaizr', 'waku7': 'wakuwak7', 'wj': 'wjammers', 'wh': 'wh1', 'wh2': 'wh2',
  'wh2j': 'wh2j', 'whp': 'whp', 'zedblade': 'zedblade', 'zintrick': 'zintrckb', 'zupapa': 'zupapa'
};
// the site's name for a file without its extension and "-1" style suffix: "wh2j-1.tif.zip" -> "wh2j"
const slugOf = f => path.basename(f).replace(/\.(tiff?\.zip|zip|png|jpe?g)$/i, '').replace(/-\d+$/, '').toLowerCase();

// every label on the page: { slug, zip, thumb }
function parsePage(html, base = PAGE) {
  const out = [], seen = new Set();
  const re = /<a\b[^>]*href\s*=\s*["']([^"']+\.zip)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const zip = new URL(m[1], base).href, im = /<img\b[^>]*src\s*=\s*["']([^"']+)["']/i.exec(m[2]);
    if (seen.has(zip)) continue; seen.add(zip);
    out.push({ slug: slugOf(zip), zip, thumb: im ? new URL(im[1], base).href : null });
  }
  return out;
}

// the first TIFF in a zip (stored or deflated)
function tiffFromZip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); p += 46 + nl + xl + cl;
    if (!/\.tiff?$/i.test(name) || /(^|\/)__MACOSX\//.test(name)) continue;
    const ds = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), data = buf.slice(ds, ds + csize);
    return { name, data: method === 0 ? data : method === 8 ? zlib.inflateRawSync(data) : (() => { throw new Error('zip method ' + method); })() };
  }
  throw new Error('no TIFF in the zip');
}

const toPng = (ffmpeg, src, dst) => new Promise((res, rej) => {
  const c = spawn(ffmpeg, ['-v', 'error', '-y', '-i', src, '-vf', "scale='min(1600,iw)':-2", '-frames:v', '1', dst], { windowsHide: true });
  let err = ''; c.stderr.on('data', d => { err += d; }); c.on('error', rej); c.on('close', code => code === 0 && fs.existsSync(dst) ? res() : rej(new Error(err.trim().split('\n').pop() || 'ffmpeg ' + code)));
});

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Digi-Deck (personal media player; MVS label download)' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

// download them all into <artDir>/labels. onProgress({ done, total, name, saved, skipped, failed })
async function downloadAll({ artDir, ffmpeg, page = PAGE, onProgress = () => {}, isCancelled = () => false, overwrite = false, log = () => {} }) {
  const labels = path.join(artDir, 'labels'); fs.mkdirSync(labels, { recursive: true });
  const list = parsePage((await get(page)).toString('utf8'), page);
  if (!list.length) throw new Error('No labels found on the page - the site may have changed.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-mvs-'));
  const res = { total: list.length, saved: 0, skipped: 0, failed: [], unmatched: [], folder: labels };
  const used = new Set();
  try {
    for (let i = 0; i < list.length; i++) {
      if (isCancelled()) { res.cancelled = true; break; }
      const it = list[i], set = MAP[it.slug] || null;
      // labels the app can't match to a MAME set are kept under the site's name, to rename by hand
      let name = set && !used.has(set) ? set : (set ? `${set} (${it.slug})` : `_unmatched/${it.slug}`);
      if (!set) res.unmatched.push(it.slug); if (set) used.add(set);
      const dst = path.join(labels, name + '.png'); fs.mkdirSync(path.dirname(dst), { recursive: true });
      onProgress({ done: i, total: list.length, name: set || it.slug });
      if (!overwrite && fs.existsSync(dst)) { res.skipped++; continue; }
      try {
        const z = tiffFromZip(await get(it.zip)), tif = path.join(tmp, 'label' + path.extname(z.name).toLowerCase());
        fs.writeFileSync(tif, z.data);
        try { if (!ffmpeg) throw new Error('no FFmpeg'); await toPng(ffmpeg, tif, dst); }
        catch (e) { log('mvs label: TIFF did not convert, using the preview', it.slug, e.message); if (!it.thumb) throw e; fs.writeFileSync(dst, await get(it.thumb)); }
        res.saved++;
      } catch (e) { res.failed.push(`${it.slug}: ${e.message}`); log('mvs label failed', it.slug, e.message); }
      await new Promise(r => setTimeout(r, 400));                 // be gentle with the site
    }
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
  onProgress({ done: list.length, total: list.length, name: '' });
  return res;
}

module.exports = { downloadAll, parsePage, tiffFromZip, MAP, PAGE, slugOf };
