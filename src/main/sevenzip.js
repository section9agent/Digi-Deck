// ROM sets packed as .7z, read the same way as .zip (psf.js openZip): names, read(name), readCrc(crc), close().
// A .7z is unpacked once (7-Zip, sevenzip-run.js, in a child process) into Digi-Deck's temporary folder and kept there,
// keyed by the file's path, size and date; sets not used for two weeks are cleared away.
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { spawnSync } = require('child_process');

const ROOT = path.join(os.tmpdir(), 'digi-deck-7z');
const RUNNER = path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), 'sevenzip-run.js');

function run(args) {
  const r = spawnSync(process.execPath, [RUNNER, ...args], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, maxBuffer: 64 << 20, windowsHide: true });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error('7-Zip could not read the archive: ' + String(r.stderr || r.stdout || '').trim().split('\n').slice(-2).join(' '));
  return String(r.stdout || '');
}
let swept = false;
function sweep() {
  if (swept) return; swept = true;
  try { for (const d of fs.readdirSync(ROOT)) { const p = path.join(ROOT, d); if (Date.now() - fs.statSync(p).mtimeMs > 14 * 864e5) fs.rmSync(p, { recursive: true, force: true }); } } catch {}
}
function open7z(src) {
  const st = fs.statSync(src), key = crypto.createHash('sha1').update(path.resolve(src) + '|' + st.size + '|' + st.mtimeMs).digest('hex').slice(0, 16);
  const dir = path.join(ROOT, key), meta = path.join(dir, '.digideck.json');
  let info = null;
  try { info = JSON.parse(fs.readFileSync(meta, 'utf8')); } catch {}
  if (!info) {
    sweep(); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    // the names and CRCs (MAME finds ROMs by CRC), then everything out
    const files = []; let cur = null;
    for (const raw of run(['l', '-slt', '-ba', '-bd', path.resolve(src)]).split('\n')) {
      const line = raw.replace(/[\x00-\x1f]/g, '').replace(/^.*?(?=Path = )/, ''), m = line.match(/^(\w[\w ]*?) = (.*)$/); if (!m) continue;
      if (m[1] === 'Path') { cur = { name: m[2].replace(/\\/g, '/') }; files.push(cur); }
      else if (cur && m[1] === 'CRC' && m[2]) cur.crc = parseInt(m[2], 16) >>> 0;
      else if (cur && m[1] === 'Folder' && m[2] === '+') cur.dir = true;
      else if (cur && m[1] === 'Size') cur.size = +m[2];
    }
    run(['x', '-y', '-bd', '-o' + dir, path.resolve(src)]);
    info = { files: files.filter(f => !f.dir) };
    fs.writeFileSync(meta, JSON.stringify(info));
  } else { try { const t = new Date(); fs.utimesSync(dir, t, t); } catch {} }
  const byName = new Map(info.files.map(f => [f.name, f]));
  const read = name => { const f = byName.get(name); if (!f) return null; try { return fs.readFileSync(path.join(dir, ...f.name.split('/'))); } catch { return null; } };
  const readCrc = crc => { const f = info.files.find(x => x.crc === (crc >>> 0)); return f ? read(f.name) : null; };
  return { names: info.files.map(f => f.name), read, readCrc, close: () => {} };
}

module.exports = { open7z };
