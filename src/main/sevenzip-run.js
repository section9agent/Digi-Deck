// Runs one 7-Zip command (7-Zip 24.09 compiled to WebAssembly, the 7z-wasm package) on the real file system and exits
// with its exit code. Used by sevenzip.js, which calls it as a child process (synchronously) so ROM sets packed as .7z can
// be read the same way as .zip. Usage: node sevenzip-run.js <7-Zip arguments...> (paths absolute)
const path = require('path');
let mod;
try { mod = require('7z-wasm'); } catch { mod = require(path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), '..', '..', 'node_modules', '7z-wasm')); }
const out = [];
mod({
  print: s => out.push(s), printErr: s => process.stderr.write(s + '\n'),
  quit: code => { process.stdout.write(out.join('\n') + '\n'); process.exit(code || 0); }
}).then(sz => {
  // the real file system at /fs (Windows: each drive under /fs/c, /fs/d...)
  const isWin = process.platform === 'win32', map = p => {
    const r = path.resolve(p);
    return isWin ? '/fs/' + r[0].toLowerCase() + r.slice(2).replace(/\\/g, '/') : '/fs' + r;
  };
  const chmod = sz.FS.chmod; sz.FS.chmod = (p, mode, d) => { if (mode) chmod(p, mode, d); };
  sz.FS.mkdir('/fs');
  if (isWin) {
    const drives = new Set(process.argv.slice(2).map(a => /^-o/.test(a) ? a.slice(2) : a).filter(a => /^[a-z]:[\\/]/i.test(a)).map(a => a[0].toLowerCase()));
    for (const d of drives) { sz.FS.mkdir('/fs/' + d); sz.FS.mount(sz.NODEFS, { root: d + ':\\' }, '/fs/' + d); }
  } else sz.FS.mount(sz.NODEFS, { root: '/' }, '/fs');
  const args = process.argv.slice(2).map(a => /^-o/.test(a) ? '-o' + map(a.slice(2)) : (path.isAbsolute(a) ? map(a) : a));
  let code = 0;
  try { sz.callMain(args); } catch (e) { if (e && e.status !== undefined) code = e.status; else { process.stderr.write(String(e && e.message || e) + '\n'); code = 2; } }
  process.stdout.write(out.join('\n') + '\n');
  process.exit(code);
});
