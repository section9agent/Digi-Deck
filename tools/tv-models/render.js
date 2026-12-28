// electron --no-sandbox tools/tv-models/render.js <cfg.json> <out-prefix>   ->  <prefix>-raw.png (+ <prefix>-mask.png), marks on stdout
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
app.whenReady().then(async () => {
  const a = process.argv.slice(-2), cfg = JSON.parse(fs.readFileSync(a[0], 'utf8'));
  // (older models keep their colours in the specular-glossiness extension, which the loader no longer reads: pass them over)
  if (cfg.type === 'glb') { const b = fs.readFileSync(decodeURI(cfg.file.replace('file://', ''))), j = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)).toString());
    for (const m of j.materials || []) { const sg = m.extensions && m.extensions.KHR_materials_pbrSpecularGlossiness; if (sg && sg.diffuseFactor && !(sg.diffuseTexture)) (cfg.colors = cfg.colors || {})[m.name] = [sg.diffuseFactor.slice(0, 3), 1 - (sg.glossinessFactor ?? 0.5)]; } }
  const w = new BrowserWindow({ width: 1800, height: 1800, show: false, transparent: true, webPreferences: { webSecurity: false } });
  await w.loadFile(path.join(__dirname, 'render.html'));
  const o = await w.webContents.executeJavaScript(`go(${JSON.stringify(cfg)})`);
  fs.writeFileSync(a[1] + '-raw.png', Buffer.from(o.colour.split(',')[1], 'base64'));
  if (o.mask) fs.writeFileSync(a[1] + '-mask.png', Buffer.from(o.mask.split(',')[1], 'base64'));
  console.log('MARKS ' + JSON.stringify(o.at)); app.quit();
});
