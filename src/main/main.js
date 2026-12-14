const { app, BrowserWindow, ipcMain, dialog, Menu, protocol, net } = require('electron');
const { pathToFileURL } = require('url');
const { shell } = require('electron');
const appinfo = require('./appinfo');
// (the updater and the library code load after the splash is up: they take a second or more to load)
const path = require('path');
const fs = require('fs');
const { Store } = require('./db');
const { Providers } = require('./providers');
const { scan } = require('./scan');
const { assignSides } = require('./sides');
const { LibraryScanner } = require('./libscan');
const { AUDIO_EXT, PLAYLIST_EXT, isAudio, isPlaylist } = require('./playlists');

let win, store, providers, library, settings, scanner, updater, aboutWin, arcade, midi, tracker, mixtapes, consoles;

// ---- diagnostics: a small log file in the user data folder (Help > Open Log Folder), kept under about 1 MB
let logFile = null;
function log(...parts) {
  try {
    if (!logFile) { const dir = path.join(app.getPath('userData'), 'logs'); fs.mkdirSync(dir, { recursive: true }); logFile = path.join(dir, 'digi-deck.log'); }
    try { if (fs.statSync(logFile).size > 1e6) fs.renameSync(logFile, logFile.replace(/\.log$/, '.old.log')); } catch {}
    fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${parts.map(p => p instanceof Error ? (p.stack || p.message) : typeof p === 'string' ? p : JSON.stringify(p)).join(' ')}\n`);
  } catch {}
}
process.on('uncaughtException', e => log('main: uncaught', e));
process.on('unhandledRejection', e => log('main: unhandled rejection', e));

// ---- one copy at a time: opening the app again brings the running window forward (and offers a restart if it is stuck)
let hung = false;
const primary = app.requestSingleInstanceLock();
if (!primary) app.exit(0);
app.on('second-instance', async () => {
  log('second launch while running', hung ? '(window not responding)' : '');
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore(); win.show(); win.focus();
  if (hung) askAboutHang(true);
});
let hangAsking = false;
async function askAboutHang(again) {
  if (hangAsking || !win || win.isDestroyed()) return; hangAsking = true;
  const r = await dialog.showMessageBox({ type: 'warning', title: 'Digi-Deck is not responding', message: 'Digi-Deck is not responding.',
    detail: (again ? 'It is still running, but the window is stuck. ' : '') + 'You can wait a little longer, reload the window (your library is kept), or quit.\n\nWhat happened has been written to the log (Help > Open Log Folder).',
    buttons: ['Reload window', 'Wait', 'Quit'], defaultId: 0, cancelId: 1, noLink: true });
  hangAsking = false;
  if (r.response === 0 && win && !win.isDestroyed()) { log('user chose: reload window'); hung = false; try { win.webContents.forcefullyCrashRenderer(); } catch {} win.webContents.reload(); }
  else if (r.response === 2) { log('user chose: quit'); app.exit(0); }
}
const defaults = { discogsToken: '', fanartKey: '', audiodbKey: '123', contact: '', lastMode: '', libraryPath: '', libraryFormats: ['vinyl', 'cd', 'cassette', 'micro', 'reel', 'md', 'dat'], libraryAutoScan: false, autoUpdate: true, fullscreen: false, soundFx: true };

function settingsFile() { return path.join(app.getPath('userData'), 'settings.json'); }
function loadSettings() {
  try { return { ...defaults, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch { return { ...defaults }; }
}
function saveSettings(s) {
  const fsChanged = 'fullscreen' in s && !!s.fullscreen !== !!(settings && settings.fullscreen);
  settings = { ...settings, ...s };
  if (fsChanged && win && !win.isDestroyed()) win.setFullScreen(!!settings.fullscreen);
  if (win && !win.isDestroyed()) win.webContents.send('settings:changed');
  fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); buildMenu(); return settings; }
const status = msg => win && !win.isDestroyed() && win.webContents.send('status', msg);

// ddmedia:// serves local audio with CORS headers so Web Audio can analyse it (file:// media would be silenced by the analyser)
protocol.registerSchemesAsPrivileged([{ scheme: 'ddmedia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
// ---- Apple Lossless: Chromium plays AAC .m4a but not ALAC, so ALAC files are converted to FLAC (bit-perfect, lossless) in a cache
const alacSeen = new Map();
function ffmpegPath() { try { return require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked'); } catch (e) { return null; } }
async function playablePath(p) {
  if (!/\.(m4a|m4b|mp4|caf)$/i.test(p)) return p;
  const fs = require('fs'), crypto = require('crypto');
  let st; try { st = await fs.promises.stat(p); } catch (e) { return p; }
  const key = p + '|' + st.size + '|' + st.mtimeMs;
  if (!alacSeen.has(key)) alacSeen.set(key, (async () => {
    try { const mm = await import('music-metadata'); const meta = await (mm.parseFile || mm.default.parseFile)(p, { duration: false, skipCovers: true }); if (!/alac/i.test(meta.format.codec || '')) return p; } catch (e) { return p; }
    const dir = path.join(app.getPath('userData'), 'alac-cache'); await fs.promises.mkdir(dir, { recursive: true });
    const out = path.join(dir, crypto.createHash('sha1').update(key).digest('hex') + '.flac');
    if (fs.existsSync(out)) return out;
    const ff = ffmpegPath(); if (!ff) { log('ALAC file but ffmpeg is missing:', p); return p; }
    log('converting ALAC to FLAC:', p);
    await new Promise((res, rej) => { const c = require('child_process').spawn(ff, ['-v', 'error', '-y', '-i', p, '-map', '0:a', '-c:a', 'flac', out + '.part.flac'], { windowsHide: true }); c.on('error', rej); c.on('close', code => code === 0 ? res() : rej(new Error('ffmpeg ' + code))); });
    await fs.promises.rename(out + '.part.flac', out); return out;
  })().catch(e => { log('ALAC conversion failed', e.message); alacSeen.delete(key); return p; }));
  return alacSeen.get(key);
}
function registerMediaProtocol() {
  protocol.handle('ddmedia', async req => {
    try {
      let p = decodeURIComponent(new URL(req.url).pathname.slice(1));
      if (!isAudio(p)) return new Response('forbidden', { status: 403 });
      // MIDI is played through the synthesizer: the rendered WAV is served while it is being made
      if (midi && require('./midi').isMidi(p)) {
        const r = await midi.response(p, req.headers.get('range'), { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes' });
        if (r.response) return r.response;
        p = r.file;
      } else if (tracker && require('./tracker').isTracker(p)) {
        // tracker modules and PC music, the same way: the rendered WAV is served while it is being made
        const r = await tracker.response(p, req.headers.get('range'), { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes' });
        if (r.response) return r.response;
        p = r.file;
      }
      p = await playablePath(p);          // Apple Lossless (ALAC) .m4a is converted to FLAC once, since Chromium can't decode ALAC
      // serve byte ranges ourselves: file:// fetches ignore Range, which makes the <audio> element unseekable (drops always restarted a track)
      const fs = require('fs'), { Readable } = require('stream');
      const st = await fs.promises.stat(p), size = st.size;
      const ext = path.extname(p).slice(1).toLowerCase();
      const type = { mp3: 'audio/mpeg', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', wma: 'audio/x-ms-wma', aiff: 'audio/aiff', aif: 'audio/aiff' }[ext] || 'application/octet-stream';
      const h = { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes', 'Content-Type': type };
      const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
      if (m) {
        let a = m[1] === '' ? Math.max(0, size - parseInt(m[2], 10)) : parseInt(m[1], 10);
        let b = m[1] === '' || m[2] === '' ? size - 1 : Math.min(parseInt(m[2], 10), size - 1);
        if (a >= size || a > b) return new Response('range', { status: 416, headers: { ...h, 'Content-Range': `bytes */${size}` } });
        return new Response(Readable.toWeb(fs.createReadStream(p, { start: a, end: b })), { status: 206, headers: { ...h, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': String(b - a + 1) } });
      }
      return new Response(Readable.toWeb(fs.createReadStream(p)), { status: 200, headers: { ...h, 'Content-Length': String(size) } });
    } catch (e) { return new Response('not found', { status: 404 }); }
  });
}

// the splash: a small window with a loading bar, up from the moment the app starts until the main window is ready to use
// (left out when the app is driven by a test harness, whose first window must be the main one)
let remoteLink = null;
function remote() {
  if (!remoteLink) remoteLink = new (require('./remote').Remote)({ getSettings: () => settings, saveSettings: s => saveSettings(s), log, version: app.getVersion(),
    toWindow: (ch, d) => { try { if (win && !win.isDestroyed()) win.webContents.send(ch, d); } catch {} } });
  return remoteLink;
}
let splash = null;
function openSplash() {
  if (process.env.DD_NO_SPLASH || process.argv.some(a => /^--remote-debugging-port|^--inspect/.test(a))) return;
  try {
    splash = new BrowserWindow({ width: 520, height: 320, frame: false, transparent: true, resizable: false, movable: true, center: true, show: false, skipTaskbar: false, title: 'Digi-Deck', backgroundColor: '#00000000',
      icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'), webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false } });
    splash.loadFile(path.join(__dirname, 'splash.html')); splash.webContents.once('did-finish-load', () => splash && !splash.isDestroyed() && splash.show());
    splash.on('closed', () => { splash = null; });
  } catch (e) { log('splash', e.message); splash = null; }
}
function splashSet(f, text) { try { if (splash && !splash.isDestroyed()) splash.webContents.executeJavaScript(`window.set && set(${+f || 0}, ${JSON.stringify(text || '')})`).catch(() => {}); } catch {} }
let shownMain = false;
function showMain() {
  if (shownMain || !win || win.isDestroyed()) return; shownMain = true;
  splashSet(1, 'Ready');
  setTimeout(() => { if (!win.isDestroyed()) { win.show(); win.focus(); } if (splash && !splash.isDestroyed()) splash.close(); }, splash ? 260 : 0);
}

function createWindow() {
  // the artwork creator lists the fonts installed on this computer (Local Font Access); nothing else asks for permissions
  try {
    const ses = require('electron').session.defaultSession;
    ses.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'local-fonts' || perm === 'media' || perm === 'clipboard-read' || perm === 'clipboard-sanitized-write'));
    ses.setPermissionCheckHandler((wc, perm) => perm === 'local-fonts' || perm === 'media' || perm === 'clipboard-read' || perm === 'clipboard-sanitized-write');
  } catch (e) { log('permission handler', e); }
  win = new BrowserWindow({
    show: !splash, fullscreen: !!(settings && settings.fullscreen), width: 1360, height: 860, minWidth: 1000, minHeight: 640, backgroundColor: '#14110f', title: 'Digi-Deck', icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, autoplayPolicy: 'no-user-gesture-required', devTools: !!process.env.DD_DEVTOOLS }
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  const wc = win.webContents;
  shownMain = !splash;
  wc.on('did-start-loading', () => splashSet(0.5, 'Loading the decks…'));
  wc.once('did-finish-load', () => { splashSet(0.85, 'Almost there…'); setTimeout(showMain, 20000); });
  win.on('unresponsive', () => { hung = true; log('window not responding'); setTimeout(() => { if (hung) askAboutHang(false); }, 4000); });
  win.on('responsive', () => { if (hung) log('window responding again'); hung = false; });
  wc.on('render-process-gone', (e, d) => { log('renderer gone', d); if (d.reason !== 'clean-exit' && !win.isDestroyed()) setTimeout(() => !win.isDestroyed() && wc.reload(), 500); });
  wc.on('console-message', (e, level, message, line, source) => { if (level >= 3) log('renderer error:', message, source ? `(${path.basename(String(source))}:${line})` : ''); });
  buildMenu();
}

function openAbout() {
  if (aboutWin && !aboutWin.isDestroyed()) return aboutWin.focus();
  aboutWin = new BrowserWindow({
    width: 620, height: 800, minWidth: 520, minHeight: 560, parent: win, modal: false, autoHideMenuBar: true, backgroundColor: '#14110f', title: 'About Digi-Deck',
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'), minimizable: false, maximizable: false,
    webPreferences: { preload: path.join(__dirname, 'about-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false }
  });
  aboutWin.setMenu(null);
  aboutWin.loadFile(path.join(__dirname, '..', 'renderer', 'about.html'));
  aboutWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  aboutWin.webContents.on('will-navigate', e => e.preventDefault());
}

// the user manual (assets/manual/manual.html, built from docs/MANUAL.md by tools/build-manual.py): its own window; links
// to the web open in the browser
let manualWin = null;
function openManual() {
  if (manualWin && !manualWin.isDestroyed()) return manualWin.focus();
  manualWin = new BrowserWindow({
    width: 1100, height: 820, minWidth: 560, minHeight: 480, autoHideMenuBar: true, backgroundColor: '#0f141b', title: 'Digi-Deck User Manual',
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false }
  });
  manualWin.setMenu(null);
  manualWin.loadFile(path.join(__dirname, '..', '..', 'assets', 'manual', 'manual.html'));
  manualWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  manualWin.webContents.on('will-navigate', (e, url) => { if (/^https?:/.test(url)) { e.preventDefault(); shell.openExternal(url); } });
  manualWin.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'Escape') manualWin.close(); });
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  const template = [
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ label: 'Settings…', click: () => win && win.webContents.send('menu:settings') }, { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit' }] },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }] },
    { label: 'Help', submenu: [
      { label: 'User Manual', accelerator: 'F1', click: openManual },
      { label: 'About Digi-Deck', click: openAbout },
      { label: 'Open Log Folder', click: () => { log('log folder opened'); shell.openPath(path.join(app.getPath('userData'), 'logs')); } },
      { label: 'Check for Updates…', click: () => updater && updater.check({ silent: false }) },
      { label: 'Automatically Check for Updates', type: 'checkbox', checked: !settings || settings.autoUpdate !== false, click: i => { settings = { ...settings, autoUpdate: i.checked }; fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } },
      { type: 'separator' },
      { label: 'Donate with PayPal…', click: () => shell.openExternal(appinfo.DONATE_URL) },
      ...(appinfo.repo.configured ? [{ label: 'Releases on GitHub', click: () => shell.openExternal(appinfo.repo.url + '/releases') }] : [])
    ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(async () => {
  if (!primary) return;
  // the splash first of all, and given a moment to draw itself: the start-up work below keeps this process busy, and a window
  // can't draw while it is
  openSplash();
  if (splash) await Promise.race([new Promise(r => splash.webContents.once('did-finish-load', () => setTimeout(r, 120))), new Promise(r => setTimeout(r, 1500))]);
  splashSet(0.04, 'Starting…');
  const ud = app.getPath('userData');
  log(`start ${app.getVersion()} (${process.platform}, Electron ${process.versions.electron})`);
  settings = loadSettings();
  const { Library } = require('./library'), { Updater } = require('./updater');
  require('./ytdlp').init({ userData: app.getPath('userData'), resources: app.isPackaged ? process.resourcesPath : null, log });
  try { store = new Store(path.join(ud, 'db')); }
  catch (e) {
    // never sit invisible in the background: say what went wrong and quit
    log('could not open the library databases', e);
    dialog.showErrorBox('Digi-Deck could not start', `The library could not be opened:\n${e.message}\n\nIf another copy of Digi-Deck is still running (check Task Manager for "Digi-Deck"), end it and try again.\n\nDetails are in the log:\n${path.join(ud, 'logs', 'digi-deck.log')}`);
    app.exit(1); return;
  }
  splashSet(0.18, 'Opening your libraries…');
  await new Promise(r => setTimeout(r, 16));      // (lets the splash draw its bar)
  const artDir = path.join(ud, 'art');
  providers = new Providers({ cacheDir: path.join(ud, 'art-cache'), getSettings: () => settings });
  library = new Library({ store, providers, artDir, onStatus: status });
  scanner = new LibraryScanner({ library, indexFile: path.join(ud, 'libscan.json'), cacheDir: providers.cacheDir, emit: m => win && !win.isDestroyed() && win.webContents.send('libscan', m) });
  mixtapes = new (require('./mixtape').Mixtapes)({ userData: ud, ffmpeg: ffmpegPath(), resources: app.isPackaged ? process.resourcesPath : null, appRoot: path.join(__dirname, '..', '..'), log });
  // AUX > System audio: the renderer asks for display media; it gets the whole system's sound (no picture is used)
  try {
    const { session, desktopCapturer } = require('electron');
    session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
      desktopCapturer.getSources({ types: ['screen'] }).then(src => cb(src[0] ? { video: src[0], audio: 'loopback' } : {})).catch(e => { log('rec: no screen source', e.message); cb({}); });
    });
  } catch (e) { log('rec: display media handler', e.message); }
  midi = new (require('./midi').Midi)({ userData: ud, appRoot: path.join(__dirname, '..', '..'), resources: app.isPackaged ? process.resourcesPath : null, getSettings: () => settings, log });
  require('./midi').shared.midi = midi;
  tracker = new (require('./tracker').Tracker)({ userData: ud, log }); require('./tracker').shared.tracker = tracker;
  require('./diskimage').setRoot(ud);
  splashSet(0.3, 'Getting the arcade and consoles ready…');
  await new Promise(r => setTimeout(r, 16));      // (lets the splash draw its bar)
  arcade = new (require('./arcade').Arcade)({ userData: ud, appRoot: path.join(__dirname, '..', '..'), resources: app.isPackaged ? process.resourcesPath : null, getSettings: () => settings, log });
  consoles = new (require('./consoles').Consoles)({ userData: ud, getSettings: () => settings, log });
  registerMediaProtocol();
  registerIpc();
  splashSet(0.42, 'Opening the window…');
  await new Promise(r => setTimeout(r, 16));      // (lets the splash draw its bar)
  updater = new Updater({ getWindow: () => win, getSettings: () => settings, onStatus: status });
  createWindow();
  updater.startup();
  win.webContents.once('did-finish-load', () => { if (settings.libraryAutoScan && settings.libraryPath) setTimeout(() => startLibraryScan(false).catch(() => {}), 2500); });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}).catch(e => {
  log('start-up failed', e);
  try { dialog.showErrorBox('Digi-Deck could not start', `${e.message}\n\nDetails are in the log:\n${path.join(app.getPath('userData'), 'logs', 'digi-deck.log')}`); } catch {}
  app.exit(1);
});
app.on('will-quit', () => { try { remoteLink && remoteLink.stop(); } catch {} try { arcade && arcade.stopAll(); } catch {} try { consoles && consoles.stopAll(); } catch {} try { midi && midi.stop(); } catch {} try { tracker && tracker.stop(); } catch {} });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

const wrap = fn => async (_e, arg) => {
  try { return { ok: true, data: await fn(arg) }; } catch (e) { return { ok: false, error: e.message || String(e) }; }
};

function startLibraryScan(force) {
  const roots = [settings.libraryPath].filter(Boolean);
  const formats = (settings.libraryFormats || []).filter(f => ['vinyl', 'cd', 'cassette', 'micro', 'reel', 'md', 'dat'].includes(f));
  if (!roots.length) return Promise.reject(new Error('Choose a media library folder in Settings first.'));
  if (!formats.length) return Promise.reject(new Error('Pick at least one format to fill in Settings.'));
  return scanner.run({ roots, formats, force });
}

function registerIpc() {
  ipcMain.handle('libscan:start', wrap(({ force } = {}) => { startLibraryScan(!!force).catch(e => win && win.webContents.send('libscan', { phase: 'error', message: e.message })); return true; }));
  ipcMain.handle('libscan:cancel', wrap(() => { scanner.cancel(); return true; }));
  ipcMain.handle('libscan:running', wrap(() => scanner.running));
  ipcMain.handle('lib:exportAdjust', wrap(async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose a folder for the adjustment export', properties: ['openDirectory', 'createDirectory'] }); if (r.canceled) return null; return library.exportAdjustments(r.filePaths[0], 'micro'); }));
  // library backup / restore (every player's library and all of its pictures)
  ipcMain.handle('lib:backup', wrap(async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose where to save the library backup', properties: ['openDirectory', 'createDirectory'] }); if (r.canceled) return null;
    const res = await require('./backup').backup(store, require('./db').MODES, r.filePaths[0], app.getVersion(), { arcade, consoles, gamePlaylists: path.join(app.getPath('userData'), 'game-playlists.json') }); log('library backup saved to', res.dir); return res;
  }));
  ipcMain.handle('lib:restore', wrap(async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose a Digi-Deck backup folder to restore', properties: ['openDirectory'] }); if (r.canceled) return null;
    const B = require('./backup'), man = B.readManifest(r.filePaths[0]);
    if (!man) throw new Error('That folder is not a Digi-Deck library backup (it has no manifest.json).');
    const ok = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Cancel', 'Restore'], defaultId: 1, cancelId: 0, title: 'Restore libraries',
      message: `Replace your libraries with the backup from ${new Date(man.created).toLocaleString()}?`,
      detail: `${Object.entries(man.players || {}).map(([m, n]) => `${m}: ${n}`).join(', ')}\n\nYour current libraries are saved to a backup first (in the app's data folder, "backups"), so this can be undone.` });
    if (ok.response !== 1) return null;
    const res = await B.restore(store, require('./db').MODES, r.filePaths[0], app.getPath('userData'), app.getVersion(), { arcade, consoles, gamePlaylists: path.join(app.getPath('userData'), 'game-playlists.json') }); log('library restored from', r.filePaths[0]);
    setTimeout(() => win && !win.isDestroyed() && win.webContents.reload(), 1200);
    return res;
  }));
  ipcMain.handle('dialog:folder', wrap(async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] }); return r.canceled ? null : r.filePaths[0]; }));
  ipcMain.handle('scan', wrap(async ({ kind, paths }) => {
    if (!paths || !paths.length) {
      let r;
      if (kind === 'folder') r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
      else if (kind === 'playlist') r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Playlists / cue sheets', extensions: [...PLAYLIST_EXT].map(e => e.slice(1)) }] });
      else r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Audio', extensions: [...AUDIO_EXT, ...require('./tracker').TRACKER_EXT].map(e => e.slice(1)) }, { name: 'Disk images and LHA (floppy deck)', extensions: [...require('./diskimage').DISK_EXT].map(e => e.slice(1)) }, { name: 'All files', extensions: ['*'] }] });
      if (r.canceled || !r.filePaths.length) return null;
      paths = r.filePaths;
    } else if (kind === 'drop') {
      // dropped items: decide by what they are
      const first = paths[0];
      if (fs.existsSync(first) && fs.statSync(first).isDirectory()) kind = 'folder';
      else if (paths.length === 1 && isPlaylist(first) && !isAudio(first)) kind = 'playlist';
      else kind = 'files';
    }
    status('Reading files…');
    const s = await scan({ kind, paths }, providers.cacheDir);
    status('');
    return s;
  }));
  ipcMain.handle('resolve', wrap(a => library.resolve(a)));
  // a missing track: pick where it is now (the other missing files from its folder are found from that)
  ipcMain.handle('library:relink', wrap(async ({ oldPath, title } = {}) => {
    const ext = path.extname(oldPath || '').slice(1);
    const r = await dialog.showOpenDialog(win, { title: `Where is "${path.basename(oldPath || title || 'this file')}" now?`, defaultPath: path.basename(oldPath || ''), properties: ['openFile'], filters: ext ? [{ name: ext.toUpperCase() + ' files', extensions: [ext] }, { name: 'All files', extensions: ['*'] }] : [] });
    if (r.canceled || !r.filePaths.length) return null;
    return library.relink(oldPath, r.filePaths[0]);
  }));
  ipcMain.handle('library:list', wrap(async mode => { await library.backfillGenerics(mode).catch(() => {}); await library.importPrebuilt(mode).catch(() => {}); return store.list(mode); }));
  ipcMain.handle('library:load', wrap(({ mode, id }) => library.load(mode, id)));
  ipcMain.handle('library:save', wrap(({ mode, album }) => library.saveEdited(mode, album)));
  ipcMain.handle('art:data', wrap(f => library.readData(f)));
  ipcMain.handle('art:saveData', wrap(({ dataUrl, name, mode }) => library.saveData(dataUrl, name, mode)));
  ipcMain.handle('library:delete', wrap(({ mode, id }) => { const a = store.remove(mode, id); try { scanner && scanner.forget(mode, a); } catch {} return true; }));
  ipcMain.handle('release:search', wrap(a => providers.searchReleases(a)));
  ipcMain.handle('release:fetch', wrap(a => library.fetchRelease(a)));
  ipcMain.handle('release:parse', wrap(t => Providers.parseReleaseRef(t)));
  ipcMain.handle('sides:assign', wrap(({ mode, tracks, tracklist, sides: n, sideMinutes }) => {
    const sides = assignSides(mode, tracks, tracklist, n, sideMinutes);
    return tracks.map((t, i) => ({ ...t, side: sides[i] }));
  }));
  ipcMain.handle('art:find', wrap(async a => (await providers.findArt(a)).candidates));
  ipcMain.handle('art:cache', wrap(url => providers.cache(url)));
  ipcMain.handle('dialog:image', wrap(async kind => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: kind === 'video' ? [{ name: 'Videos', extensions: ['mp4', 'webm', 'mkv', 'mov', 'm4v', 'ogv'] }] : [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'svg'] }] });
    return r.canceled ? null : r.filePaths[0];
  }));
  ipcMain.handle('about:info', () => ({ version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node, credits: appinfo.CREDITS, donate: appinfo.DONATE_URL, repoUrl: appinfo.repo.url, autoUpdate: settings.autoUpdate !== false }));
  ipcMain.handle('about:licenses', () => { try { return fs.readFileSync(path.join(__dirname, '..', '..', 'THIRD_PARTY_NOTICES.md'), 'utf8'); } catch { return 'THIRD_PARTY_NOTICES.md not found.'; } });
  ipcMain.handle('about:open', (_e, url) => { if (appinfo.allowedUrls().has(url)) shell.openExternal(url); });
  ipcMain.handle('about:setAuto', (_e, v) => { saveSettings({ autoUpdate: !!v }); win && win.webContents.send('settings:changed'); });
  ipcMain.handle('about:check', () => updater.check({ silent: false }));
  ipcMain.on('app:progress', (_e, f, text) => splashSet(f, text));
  ipcMain.on('app:ready', () => { showMain(); if (settings.remoteOn) remote().start().catch(e => log('companion', e.message)); });
  // the companion app's link (remote.js)
  ipcMain.handle('remote:info', wrap(() => remote().info()));
  ipcMain.handle('remote:start', wrap(async () => { saveSettings({ remoteOn: true }); return remote().start(); }));
  ipcMain.handle('remote:stop', wrap(() => { saveSettings({ remoteOn: false }); return remote().stop(); }));
  ipcMain.handle('remote:forget', wrap(id => remote().forget(String(id))));
  ipcMain.handle('remote:newCode', wrap(() => remote().newPairCode()));
  ipcMain.handle('remote:qr', wrap(text => require('qrcode').toDataURL(String(text), { margin: 1, width: 360, errorCorrectionLevel: 'M' })));
  ipcMain.on('remote:reply', (_e, id, ok, result, error) => remote().answer(id, ok, result, error));
  ipcMain.on('remote:push', (_e, kind, data) => { if (remoteLink) remoteLink.push(kind, data); });
  ipcMain.handle('settings:get', wrap(() => settings));
  ipcMain.handle('settings:set', wrap(s => saveSettings(s)));
  // the console player: game music rips, one shelf per console
  const RIP_EXT = ['zip', '7z', 'rar', 'rsn', 'nsf', 'nsfe', 'spc', 'vgm', 'vgz', 'gbs', 'psf', 'minipsf', 'psf2', 'minipsf2', 'ssf', 'minissf', 'dsf', 'minidsf', 'usf', 'miniusf', 'gsf', 'minigsf', '2sf', 'mini2sf', 'dsp', 'hps', 'adp', 'ast', 'bcstm', 'bfstm', 'bcwav', 'ads', 'ss2', 'vpk', 'flac', 'mp3', 'wav', 'ogg', 'm4a'];
  let artJob = null;
  ipcMain.handle('con:list', wrap(async () => { await consoles.checkPaths(); return consoles.list(); }));
  ipcMain.handle('con:scan', wrap(async ({ kind, paths } = {}) => {
    if (!paths || !paths.length) {
      const r = kind === 'folder' ? await dialog.showOpenDialog(win, { title: 'Choose a folder of game music', properties: ['openDirectory'] })
                                  : await dialog.showOpenDialog(win, { title: 'Choose game music files', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Game music (NSF, SPC, VGM, GBS, PSF family, CD audio, archives)', extensions: RIP_EXT }] });
      if (r.canceled || !r.filePaths.length) return null; paths = r.filePaths;
    }
    const r = consoles.scan(paths); await consoles.cdLengths(); return r;
  }));
  // game music from vgmrips.net and zophar.net: a console's games page by page, and one downloaded onto the shelves
  const sites = new (require('./musicsites').MusicSites)({ log });
  const DL_FOLDER = { nes: 'NES', snes: 'SNES', n64: 'N64', gb: 'GameBoy', gbc: 'GameBoyColor', gba: 'GBA', ds: 'DS', '3ds': '3DS', gamecube: 'GameCube', sms: 'MasterSystem', gamegear: 'GameGear', genesis: 'Genesis', '32x': '32X', segacd: 'SegaCD', virtualboy: 'VirtualBoy', saturn: 'Saturn', dreamcast: 'Dreamcast', ps1: 'PlayStation', ps2: 'PS2' };
  const dlFolder = () => (settings && settings.consoleDownloadDir) || path.join(app.getPath('music'), 'Digi-Deck game music');
  ipcMain.handle('con:sitesFor', wrap(con => ({ ...sites.sites(con), folder: dlFolder() })));
  ipcMain.handle('con:siteList', wrap(({ site, con, page } = {}) => sites.list(site, con, page || 1)));
  ipcMain.handle('con:siteDownload', wrap(async ({ site, con, game } = {}) => {
    const r = await sites.download(site, con, game, dlFolder(), DL_FOLDER[con] || con);
    const s2 = consoles.scan([r.file]); await consoles.cdLengths(); return { ...r, ...s2 };
  }));
  ipcMain.handle('con:siteFolder', wrap(async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Where should downloaded game music go?', defaultPath: dlFolder(), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths.length) return null; saveSettings({ consoleDownloadDir: r.filePaths[0] }); return r.filePaths[0];
  }));
  ipcMain.handle('con:rescan', wrap(async () => { const r = consoles.rescan(); await consoles.cdLengths(); return r; }));
  ipcMain.handle('con:remove', wrap(id => consoles.remove(id)));
  ipcMain.handle('con:removeAll', wrap(() => consoles.removeAll()));
  ipcMain.handle('con:update', wrap(({ id, changes }) => consoles.update(id, changes)));
  ipcMain.handle('con:setArt', wrap(({ id, slot, file }) => consoles.setArt(id, slot, file)));
  // pictures from the web (Edit info): a search, and saving a picture from its address into userData/web-images
  // disk labels from pouet.net (floppy deck)
  ipcMain.handle('pouet:search', wrap(a => require('./pouet').search(String((a && a.name) || ''), { platform: (a && a.platform) || '', exact: !!(a && a.exact) })));
  ipcMain.handle('web:openSearch', wrap(q => shell.openExternal('https://www.google.com/search?' + new URLSearchParams({ q: String(q || ''), tbm: 'isch' }))));
  ipcMain.handle('web:imageSearch', wrap(a => { const o = typeof a === 'string' ? { q: a } : (a || {}); return require('./websearch').imageSearch(String(o.q || ''), { log, source: o.source || 'web', platform: o.platform || '', game: o.game || '', launchbox: (t, p) => consoles.lbPictures(t, p) }); }));
  // gameplay clips from the web (Edit info > Gameplay video > Web…)
  const vidCred = () => { const t = settings || {}; return { ssDevId: t.ssDevId, ssDevPassword: t.ssDevPassword, ssUser: t.ssUser, ssPassword: t.ssPassword, emUser: t.emUser, emPassword: t.emPassword, emHost: t.emHost }; };
  ipcMain.handle('web:ssBuiltIn', () => require('./videosearch').ssBuiltIn());
  ipcMain.handle('web:videoTest', wrap(({ site, cred } = {}) => { const V = require('./videosearch'); return site === 'emumovies' ? V.emumoviesTest(cred || vidCred()) : V.screenscraperTest(cred || vidCred()); }));
  ipcMain.handle('web:videoSearch', wrap(a => { const o = typeof a === 'string' ? { q: a } : (a || {}); return require('./videosearch').videoSearch(String(o.q || ''), { log, ytdlpPath: settings && settings.ytdlpPath, game: String(o.game || ''), con: String(o.con || ''), cred: vidCred(), only: String(o.only || '') }); }));
  ipcMain.handle('web:videoGet', wrap(url => require('./videosearch').videoGet(String(url || ''), { ytdlpPath: settings && settings.ytdlpPath, ffmpeg: ffmpegPath(), onProgress: (f, info) => { try { win.webContents.send('web:videoProgress', f, info || {}); } catch {} }, onStatus: t => { try { win.webContents.send('web:videoStatus', t); } catch {} } })));
  ipcMain.handle('web:openPage', (_e, url) => { if (/^https:\/\/(www\.)?(youtube\.com|youtu\.be|archive\.org|vimeo\.com|dailymotion\.com|pouet\.net|emumovies\.com|screenscraper\.fr|thecoverproject\.net|gamesdatabase\.org)\//i.test(String(url))) shell.openExternal(url); });
  ipcMain.handle('web:locateYtdlp', wrap(async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Where is yt-dlp?', properties: ['openFile'], filters: process.platform === 'win32' ? [{ name: 'yt-dlp', extensions: ['exe'] }] : [] });
    if (r.canceled || !r.filePaths.length) return null; saveSettings({ ytdlpPath: r.filePaths[0] }); return r.filePaths[0];
  }));
  ipcMain.handle('web:saveImage', wrap(async ({ url, fallback }) => {
    const W = require('./websearch'); let got;
    try { got = await W.fetchImage(String(url)); } catch (e) { if (!fallback) throw e; log('web image', url, e.message, '- using its thumbnail'); got = await W.fetchImage(String(fallback)); }
    const dir = path.join(app.getPath('userData'), 'web-images'); fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, require('crypto').createHash('sha1').update(got.buf).digest('hex').slice(0, 16) + got.ext); fs.writeFileSync(f, got.buf); return f;
  }));
  ipcMain.handle('con:fetchArt', wrap(async ({ ids, force } = {}) => {
    artJob = { cancel: false };
    const job = artJob;
    try { return await consoles.fetchArt(ids, { force, isCancelled: () => job.cancel, onProgress: p => win && !win.isDestroyed() && win.webContents.send('con:artProgress', p) }); }
    finally { if (artJob === job) artJob = null; }
  }));
  ipcMain.handle('con:play', wrap(({ id, track, seconds } = {}) => consoles.play(id, track, { seconds, sender: win && win.webContents })));
  ipcMain.handle('con:model', wrap(name => { if (!/^[a-z0-9]+\/([a-z0-9-]+\/)?[a-z0-9-]+\.(stl|glb|png|jpg|json)$/.test(name)) throw new Error('bad model name'); return fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'consoles', 'models', name)); }));
  ipcMain.handle('con:stop', wrap(id => consoles.stop(id)));
  ipcMain.handle('con:artCancel', wrap(() => { if (artJob) artJob.cancel = true; return true; }));
  ipcMain.handle('con:importLaunchBox', wrap(async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose a LaunchBox Metadata.zip you already have', properties: ['openFile'], filters: [{ name: 'Metadata.zip', extensions: ['zip'] }] });
    if (r.canceled || !r.filePaths.length) return null;
    return consoles.lb.importZip(r.filePaths[0], p => win && !win.isDestroyed() && win.webContents.send('con:artProgress', p));
  }));
  // arcade boards
  ipcMain.handle('arcade:list', wrap(async () => { await arcade.checkPaths(); return arcade.list(); }));
  // playlists of game music across games and systems (console and arcade)
  const gplFile = () => path.join(app.getPath('userData'), 'game-playlists.json');
  ipcMain.handle('gpl:load', wrap(() => { try { return JSON.parse(fs.readFileSync(gplFile(), 'utf8')); } catch { return { lists: [] }; } }));
  ipcMain.handle('gpl:save', wrap(data => { const f = gplFile(), t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(data, null, 1)); fs.renameSync(t, f); return true; }));
  ipcMain.handle('arcade:game', wrap(name => arcade.game(name)));
  ipcMain.handle('arcade:setVersion', wrap(({ key, name, manual } = {}) => arcade.setVersion(key, name, manual)));
  ipcMain.handle('arcade:scan', wrap(async ({ kind, paths } = {}) => {
    if (!paths || !paths.length) {
      const r = kind === 'folder' ? await dialog.showOpenDialog(win, { title: 'Choose a folder of ROM sets', properties: ['openDirectory'] })
                                  : await dialog.showOpenDialog(win, { title: 'Choose ROM sets', properties: ['openFile', 'multiSelections'], filters: [{ name: 'MAME ROM sets', extensions: ['zip', '7z'] }] });
      if (r.canceled || !r.filePaths.length) return null; paths = r.filePaths;
    }
    return arcade.scan(paths);
  }));
  ipcMain.handle('arcade:remove', wrap(name => arcade.remove(name)));
  ipcMain.handle('help:manual', wrap(() => { openManual(); return true; }));
  ipcMain.handle('arcade:update', wrap(({ name, changes }) => arcade.update(name, changes)));
  ipcMain.handle('arcade:rescan', wrap(() => arcade.rescan()));
  ipcMain.handle('arcade:removeAll', wrap(() => arcade.removeAll()));
  ipcMain.handle('arcade:setArt', wrap(({ name, slot, file }) => arcade.setArt(name, slot, file)));
  ipcMain.handle('arcade:engine', wrap(refresh => arcade.engine(!!refresh)));
  ipcMain.handle('arcade:play', wrap(async ({ name, mode, seconds, track }) => arcade.play(name, { mode, seconds, track, sender: win && win.webContents })));
  ipcMain.handle('arcade:readSound', wrap(name => arcade.readSoundRom(name, { onProgress: p => win && !win.isDestroyed() && win.webContents.send('arcade:soundProgress', { name, ...p }) })));
  ipcMain.handle('arcade:cancelRead', wrap(() => { arcade.cancelScan(); return true; }));
  ipcMain.handle('arcade:teach', wrap(name => arcade.teach(name)));
  let buildStop = false;
  ipcMain.handle('arcade:buildAll', wrap(async () => { buildStop = false; return arcade.buildAll({ onProgress: p => win && !win.isDestroyed() && win.webContents.send('arcade:buildProgress', p), isCancelled: () => buildStop }); }));
  ipcMain.handle('arcade:buildStop', wrap(() => { buildStop = true; arcade.cancelScan(); return true; }));
  ipcMain.handle('arcade:dsfSet', wrap(async name => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose the DSF set (a .zip or .7z, or cancel to pick a folder)', properties: ['openFile'], filters: [{ name: 'DSF set', extensions: ['zip', '7z'] }] });
    let src = !r.canceled && r.filePaths[0];
    if (!src) { const f = await dialog.showOpenDialog(win, { title: 'Choose the folder with the .dsf files', properties: ['openDirectory'] }); src = !f.canceled && f.filePaths[0]; }
    return src ? arcade.useDsf(name, src) : null;
  }));
  ipcMain.handle('arcade:exportSoundTests', wrap(async () => {
    const data = arcade.exportSoundTests(), n = Object.keys(data.games).length;
    if (!n) return { n: 0 };
    const r = await dialog.showSaveDialog(win, { title: 'Save every game\'s track list', defaultPath: 'digi-deck-track-lists.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, JSON.stringify(data, null, 1)); return { n, file: r.filePath };
  }));
  ipcMain.handle('arcade:stop', wrap(id => arcade.stop(id)));
  ipcMain.handle('arcade:boardPhotos', wrap(async ({ kind, art = 'pcb' } = {}) => {
    const r = await dialog.showOpenDialog(win, kind === 'zip' ? { title: 'Choose the zip (or .7z) of pictures', properties: ['openFile'], filters: [{ name: 'Zip or 7z', extensions: ['zip', '7z'] }] } : { title: 'Choose the folder of pictures', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    arcade.indexBoardPhotos(r.filePaths[0], art); return arcade.boardPhotoStats(art);
  }));
  ipcMain.handle('arcade:boardPhotoStats', wrap(art => arcade.boardPhotoStats(art)));
  ipcMain.handle('arcade:clearBoardPhotos', wrap(art => arcade.clearBoardPhotos(art)));
  let mvsJob = null;
  ipcMain.handle('arcade:mvsLabels', wrap(async () => {
    if (mvsJob) throw new Error('The labels are already downloading');
    mvsJob = { cancel: false };
    try {
      const res = await require('./mvslabels').downloadAll({ artDir: arcade.artDir(), ffmpeg: ffmpegPath(), log, isCancelled: () => mvsJob.cancel,
        onProgress: p => win && !win.isDestroyed() && win.webContents.send('arcade:mvsProgress', p) });
      log('mvs labels', JSON.stringify({ ...res, failed: res.failed.length }));
      return res;
    } finally { mvsJob = null; }
  }));
  ipcMain.handle('arcade:mvsCancel', wrap(() => { if (mvsJob) mvsJob.cancel = true; return true; }));
  ipcMain.handle('arcade:clearCache', wrap(() => arcade.clearCache()));
  ipcMain.handle('dialog:mame', wrap(async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose the MAME program', properties: ['openFile'] }); return r.canceled ? null : r.filePaths[0]; }));
  // the mixtape recorder
  ipcMain.handle('rec:begin', wrap(() => mixtapes.begin()));
  ipcMain.handle('rec:write', wrap(({ id, side, take, data }) => mixtapes.write(id, side, take, data)));
  ipcMain.handle('rec:finish', wrap(({ id, sides }) => mixtapes.finish(id, sides)));
  ipcMain.handle('rec:discard', wrap(id => mixtapes.discard(id)));
  ipcMain.handle('rec:support', wrap(() => mixtapes.appSupport()));
  ipcMain.handle('rec:apps', wrap(() => mixtapes.listApps()));
  let appCap = null;
  ipcMain.handle('rec:appStart', wrap(pid => {
    if (appCap) appCap(); appCap = null;
    appCap = mixtapes.captureApp(pid, d => { if (win && !win.isDestroyed()) win.webContents.send('rec:pcm', d); }, err => { appCap = null; if (win && !win.isDestroyed()) win.webContents.send('rec:pcmEnd', err); });
    return true;
  }));
  ipcMain.handle('rec:appStop', wrap(() => { if (appCap) appCap(); appCap = null; return true; }));
  // the floppy (MIDI) deck
  ipcMain.handle('midi:display', wrap(p => midi.display(p)));
  ipcMain.handle('midi:font', wrap(() => midi.fontInfo()));
  ipcMain.handle('midi:prepare', wrap(async p => { const j = await midi.open(p); return { complete: !!j.complete }; }));
  ipcMain.handle('midi:clearCache', wrap(() => midi.clearCache()));
  ipcMain.handle('tracker:display', wrap(p => tracker.display(p)));
  ipcMain.handle('tracker:prepare', wrap(async p => { const j = await tracker.open(p); return { complete: !!j.complete }; }));
  ipcMain.handle('tracker:clearCache', wrap(() => tracker.clearCache()));
  ipcMain.handle('dialog:soundfont', wrap(async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose a SoundFont', properties: ['openFile'], filters: [{ name: 'SoundFont / DLS', extensions: ['sf2', 'sf3', 'dls'] }] }); return r.canceled ? null : r.filePaths[0]; }));
  ipcMain.handle('asset:exists', wrap(p => fs.existsSync(path.join(__dirname, '..', '..', 'assets', p))));
}
