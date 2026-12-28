// The first thing that runs when Digi-Deck is opened. Only Electron is loaded here, so this takes a moment: the one-copy check
// and the splash happen straight away, and the rest of the app (main.js and its libraries, which take a few seconds on a cold
// start) loads behind the splash. Opening the app again while it loads brings the splash (or the window) forward.
const { app, BrowserWindow, protocol } = require('electron');
const path = require('path');

if (!app.requestSingleInstanceLock()) app.exit(0);
else {
  global.ddBooted = true;
  // things Electron only allows before it is ready: main.js loads after that
  protocol.registerSchemesAsPrivileged([{ scheme: 'ddmedia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
  let splash = null;
  app.on('second-instance', () => {
    const w = global.ddMainWindow && !global.ddMainWindow.isDestroyed() && global.ddMainWindow.isVisible() ? global.ddMainWindow : splash && !splash.isDestroyed() ? splash : global.ddMainWindow;
    if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); }
  });
  app.whenReady().then(() => {
    // (no splash when a test harness drives the app: its first window must be the main one)
    if (!(process.env.DD_NO_SPLASH || process.argv.some(a => /^--remote-debugging-port|^--inspect/.test(a)))) {
      try {
        // shown at once, in its own colours, before its page has even loaded (a see-through window would show nothing until then)
        splash = new BrowserWindow({ width: 520, height: 320, frame: false, resizable: false, maximizable: false, fullscreenable: false, center: true, show: true,
          backgroundColor: '#0b0820', title: 'Digi-Deck', icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'),
          webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false, backgroundThrottling: false } });
        splash.loadFile(path.join(__dirname, 'splash.html'));
        splash.on('closed', () => { splash = null; });
        global.ddSplash = splash;
      } catch { splash = null; }
    }
    // the app itself, once the splash has been put on the screen
    setTimeout(() => require('./main.js'), splash ? 40 : 0);
  });
}
