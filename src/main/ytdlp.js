// yt-dlp, built in. Where it comes from, first found wins:
//   1. the one set in Settings (Show where yt-dlp is…)
//   2. the app's own copy in userData/bin - this one keeps itself up to date (yt-dlp -U, at most once a week)
//   3. the copy that ships with the app (resources/yt-dlp) - copied into userData/bin on first use, so it can update itself
//   4. one on the PATH
//   5. none: the latest release is downloaded from GitHub into userData/bin
// Downloads made with it are given the app's own ffmpeg (ffmpeg-static), so clips with separate video and sound can be joined.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const EXE = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
const ASSET = process.platform === 'win32' ? 'yt-dlp.exe' : process.platform === 'darwin' ? 'yt-dlp_macos' : (process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux');
const RELEASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/' + ASSET;
const WEEK = 7 * 864e5;

let cfg = { userData: null, resources: null, log: () => {} };
let finding = null;
function init(o) { cfg = { ...cfg, ...o }; }

const binDir = () => path.join(cfg.userData, 'bin');
const own = () => path.join(binDir(), EXE);
const bundled = () => cfg.resources ? path.join(cfg.resources, 'yt-dlp', EXE) : path.join(__dirname, '..', '..', 'vendor', 'yt-dlp', EXE);

function works(p) {
  return new Promise(res => { if (!p) return res(null); execFile(p, ['--version'], { timeout: 15000, windowsHide: true }, (e, out) => res(e ? null : String(out).trim())); });
}

// a copy that is ours (in userData/bin) is checked for a new version now and then, in the background
function maybeUpdate(p) {
  const stamp = path.join(binDir(), 'last-update.txt');
  let last = 0; try { last = +fs.readFileSync(stamp, 'utf8') || 0; } catch {}
  if (Date.now() - last < WEEK) return;
  try { fs.writeFileSync(stamp, String(Date.now())); } catch {}
  execFile(p, ['-U'], { timeout: 120000, windowsHide: true }, (e, out, err) => cfg.log('yt-dlp update:', e ? (String(err).trim().split('\n').pop() || e.message) : String(out).trim().split('\n').pop()));
}

async function download(onProgress = () => {}) {
  fs.mkdirSync(binDir(), { recursive: true });
  const tmp = own() + '.part';
  cfg.log('yt-dlp: downloading', RELEASE);
  const r = await fetch(RELEASE, { redirect: 'follow' });
  if (!r.ok) throw new Error(`could not download yt-dlp (HTTP ${r.status})`);
  const total = +r.headers.get('content-length') || 0, out = fs.createWriteStream(tmp), rd = r.body.getReader();
  let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.write(Buffer.from(value)); got += value.length; onProgress(total ? got / total : 0); }
  await new Promise(res => out.end(res));
  if (got < 1e6) { try { fs.unlinkSync(tmp); } catch {} throw new Error('the yt-dlp download was cut short'); }
  fs.renameSync(tmp, own()); try { fs.chmodSync(own(), 0o755); } catch {}
  try { fs.writeFileSync(path.join(binDir(), 'last-update.txt'), String(Date.now())); } catch {}
  return own();
}

// the yt-dlp to use, or null. `fetchIfMissing` downloads it when there is none at all.
async function find({ setting, fetchIfMissing = false, onProgress } = {}) {
  if (setting && await works(setting)) return setting;
  if (cfg.userData) {
    if (await works(own())) { maybeUpdate(own()); return own(); }
    if (fs.existsSync(bundled())) {
      try { fs.mkdirSync(binDir(), { recursive: true }); fs.copyFileSync(bundled(), own()); fs.chmodSync(own(), 0o755); } catch (e) { cfg.log('yt-dlp copy:', e.message); }
      if (await works(own())) { maybeUpdate(own()); return own(); }
      if (await works(bundled())) return bundled();
    }
  }
  for (const c of [EXE, 'yt-dlp']) if (await works(c)) return c;
  if (!fetchIfMissing || !cfg.userData) return null;
  if (!finding) finding = download(onProgress).finally(() => { finding = null; });
  const p = await finding; return (await works(p)) ? p : null;
}

module.exports = { init, find, download, RELEASE };
