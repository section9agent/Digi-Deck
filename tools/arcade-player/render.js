// The arcade cabinet, drawn front on for make.py.
//   npx electron --no-sandbox tools/arcade-player/render.js <05_arcade_05_upright_neon_blue.glb> <out.png> [width] [height]
// The model is number 5 ("Blue Upright") of the 3D Arcade Machines Pack (CC0, see THIRD_PARTY_NOTICES.md).
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path'), url = require('url');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.whenReady().then(async () => {
  const at = process.argv.findIndex(a => path.resolve(a) === __filename), [model, out, W = 2000, H = 4000] = process.argv.slice(at + 1);
  if (at < 0 || !model || !/\.png$/i.test(out || '')) throw new Error('usage: render.js <model.glb> <out.png> [width] [height]');
  const w = new BrowserWindow({ width: 900, height: 700, show: false, webPreferences: { webSecurity: false } });
  await w.loadFile(path.join(__dirname, 'render.html'));
  const png = await w.webContents.executeJavaScript(`shot(${JSON.stringify(url.pathToFileURL(path.resolve(model)).href)}, ${+W}, ${+H})`);
  fs.writeFileSync(out, Buffer.from(png.split(',')[1], 'base64')); console.log(`${out}: ${W} x ${H}`); app.quit();
}).catch(e => { console.error(e.message); app.exit(1); });
