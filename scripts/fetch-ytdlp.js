// Puts yt-dlp in vendor/yt-dlp before a build, so it ships inside the app (resources/yt-dlp). Runs from the predist scripts.
// The platform is the build's target: dist:win* -> Windows, dist:mac -> macOS, dist:linux -> Linux, else this computer's.
// Already there (and less than a week old) -> nothing to do. No network -> a warning only: the app downloads it on first use.
const fs = require('fs'), path = require('path');
const ev = process.env.npm_lifecycle_event || '';
const plat = /win/.test(ev) ? 'win32' : /mac/.test(ev) ? 'darwin' : /linux/.test(ev) ? 'linux' : process.platform;
const asset = plat === 'win32' ? 'yt-dlp.exe' : plat === 'darwin' ? 'yt-dlp_macos' : 'yt-dlp_linux';
const dir = path.join(__dirname, '..', 'vendor', 'yt-dlp'), file = path.join(dir, plat === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  for (const n of fs.readdirSync(dir)) if (path.join(dir, n) !== file && /^yt-dlp/.test(n)) fs.unlinkSync(path.join(dir, n));
  try { if (Date.now() - fs.statSync(file).mtimeMs < 7 * 864e5) return console.log('[yt-dlp] up to date:', file); } catch {}
  try {
    const r = await fetch('https://github.com/yt-dlp/yt-dlp/releases/latest/download/' + asset, { redirect: 'follow' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length < 1e6) throw new Error('download too small');
    fs.writeFileSync(file, buf); fs.chmodSync(file, 0o755);
  } catch (e) { if (!fs.existsSync(file)) console.warn('[yt-dlp] could not fetch (' + e.message + ') - the app will download it the first time it is needed'); }
  console.log('[yt-dlp]', fs.existsSync(file) ? 'bundled: ' + file : 'not bundled');
})();
