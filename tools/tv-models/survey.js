// electron --no-sandbox tools/tv-models/survey.js <cfg.json> <out.png>
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
app.whenReady().then(async () => {
  const a = process.argv.slice(-2), cfg = JSON.parse(fs.readFileSync(a[0], 'utf8'));
  const w = new BrowserWindow({ width: 1440, height: 360, show: false, webPreferences: { webSecurity: false } });
  await w.loadFile(path.join(__dirname, 'survey.html'));
  const o = await w.webContents.executeJavaScript(`go(${JSON.stringify(cfg)})`);
  fs.writeFileSync(a[1], Buffer.from(o.png.split(',')[1], 'base64')); console.log('BOX ' + JSON.stringify(o.box)); for (const i of o.info) console.log('MESH ' + JSON.stringify(i));
  app.quit();
});
