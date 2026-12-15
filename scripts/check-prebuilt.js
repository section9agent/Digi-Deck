// The microcassette pre-built database, made ready for the build (runs before `npm run dist*`, see "predist" in package.json).
// The images can be in any of these folders (the first that has a file wins):
//   assets/micro/prebuilt                               (next to albums.json)
//   dont delete/Microcassette pre built database        (in the project folder - where the app itself also looks)
//   the folder in the DIGIDECK_PREBUILT_DIR environment variable
// albums.json and every image it names are gathered into build/prebuilt-micro, which the installer copies into the app
// (package.json "extraResources"). Unchanged files aren't copied again. Writes missing-images.txt next to package.json.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), dir = path.join(root, 'assets', 'micro', 'prebuilt'), stage = path.join(root, 'build', 'prebuilt-micro');
const dirs = [dir, path.join(root, 'dont delete', 'Microcassette pre built database'), ...(process.env.DIGIDECK_PREBUILT_DIR ? [process.env.DIGIDECK_PREBUILT_DIR] : [])];
let list = [];
try { list = JSON.parse(fs.readFileSync(path.join(dir, 'albums.json'), 'utf8')); } catch (e) { console.log('[prebuilt] no albums.json - nothing to check'); process.exit(0); }
// every file in those folders, by its name in lower case (Windows doesn't mind the case, the spreadsheet sometimes does)
const where = new Map();
for (const d of dirs) { let names = []; try { names = fs.readdirSync(d); } catch { continue; } for (const n of names) if (!where.has(n.toLowerCase())) where.set(n.toLowerCase(), path.join(d, n)); }
const missing = [], used = new Map();
for (const e of list) {
  const slots = [['J-card', e.jcard], ...(e.labels || []).map((f, i) => ['Side ' + 'ABCD'[i], f])];
  for (const [slot, f] of slots) {
    if (!f) continue;
    if (!used.has(f.toLowerCase())) used.set(f.toLowerCase(), []);
    used.get(f.toLowerCase()).push(`${e.artist} - ${e.title} (${slot})`);
    if (!where.has(f.toLowerCase())) missing.push(`${f}\t${e.artist} - ${e.title}\t${slot}`);
  }
}
// gather albums.json and the images into the staging folder for the installer
fs.mkdirSync(stage, { recursive: true });
const same = (a, b) => { try { const x = fs.statSync(a), y = fs.statSync(b); return x.size === y.size && Math.abs(x.mtimeMs - y.mtimeMs) < 2000; } catch { return false; } };
const put = (src, name) => { const dst = path.join(stage, name); if (!same(src, dst)) { fs.copyFileSync(src, dst); fs.utimesSync(dst, fs.statSync(src).atime, fs.statSync(src).mtime); return 1; } return 0; };
let copied = put(path.join(dir, 'albums.json'), 'albums.json'), staged = 0; const keep = new Set(['albums.json']);
for (const f of used.keys()) { const src = where.get(f); if (!src) continue; const name = path.basename(src); keep.add(name.toLowerCase()); copied += put(src, name); staged++; }
for (const n of fs.readdirSync(stage)) if (!keep.has(n.toLowerCase())) try { fs.unlinkSync(path.join(stage, n)); } catch {}     // (images no longer named)
const missingFiles = new Set(missing.map(m => m.split('\t')[0].toLowerCase()));
const dups = [...used].filter(([, v]) => v.length > 1);
const out = [`Microcassette pre-built database - image check (${new Date().toISOString().slice(0, 10)})`, `${list.length} albums, ${used.size} different image files named, ${missingFiles.size} missing (${missing.length} album slots)`,
  'Looked in:', ...dirs.map(d => `  ${d}${fs.existsSync(d) ? '' : '  (not there)'}`), '',
  'MISSING (file<TAB>album<TAB>slot):', ...(missing.length ? missing : ['  none - every image was found']), '',
  'SAME FILE USED BY MORE THAN ONE ALBUM (check for a copy/paste mistake in the spreadsheet):', ...(dups.length ? dups.map(([f, v]) => `${f}\n    ${v.join('\n    ')}`) : ['  none'])];
fs.writeFileSync(path.join(root, 'missing-images.txt'), out.join('\n') + '\n');
console.log(`[prebuilt] ${staged} of ${used.size} images found and ready for the installer (${copied} copied, the rest unchanged)${missingFiles.size ? ` - ${missingFiles.size} missing - see missing-images.txt` : ''}${dups.length ? `; ${dups.length} file(s) used by several albums` : ''}`);
if (missing.length) missing.slice(0, 15).forEach(m => console.log('   missing: ' + m.replace(/\t/g, '  |  '))), missing.length > 15 && console.log(`   ... and ${missing.length - 15} more`);
