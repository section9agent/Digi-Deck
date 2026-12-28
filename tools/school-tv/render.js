// node: electron tools/school-tv/render.js <old_retro_tv_2k.glb>  ->  assets/consoles/tv-school.png (+ the numbers for crt.js)
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.whenReady().then(async () => {
  const glb = path.resolve(process.argv[process.argv.length - 1]);
  const w = new BrowserWindow({ width: 1400, height: 2600, show: false, transparent: true, webPreferences: { webSecurity: false } });
  await w.loadFile(path.join(__dirname, 'render.html'));
  const url = await w.webContents.executeJavaScript(`go(${JSON.stringify('file://' + glb)})`);
  fs.writeFileSync(path.join(__dirname, '..', '..', 'assets', 'consoles', 'tv-school-raw.png'), Buffer.from(url.split(',')[1], 'base64'));
  const mk = await w.webContents.executeJavaScript('window.mask'); fs.writeFileSync(path.join(__dirname, '..', '..', 'assets', 'consoles', 'tv-school-mask.png'), Buffer.from(mk.split(',')[1], 'base64'));
  console.log('LAYOUT ' + JSON.stringify(await w.webContents.executeJavaScript('window.layout')));
  app.quit();
});
