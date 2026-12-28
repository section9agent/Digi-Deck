// The console player: game music (NSF, SPC, VGM, GBS, the PSF family, streamed formats) shelved by console, each game in its
// case spine-out. Step 1 of the player: the shelves, the magnifier, the game card with its track list, Edit info and box art
// from the LaunchBox Games Database. The consoles themselves, the CRT TV and playback follow.
(() => {
  const S = window.S, { el, $ } = S;
  // the shelves, in order, and each console's case: [width, height, depth] in mm as it stands on the shelf, spine out (US
  // releases: NES, Super NES, Genesis, Game Boy / GBA, DS, 3DS and Saturn measured; the rest refined as each console is drawn), and the spine's colours when there is no spine scan
  const CON = {
    nes:       { label: 'Nintendo Entertainment System', short: 'NES', box: [128, 179, 24], spine: ['#111', '#fff'], media: 'cardboard box' },
    snes:      { label: 'Super Nintendo Entertainment System', short: 'Super NES', box: [178, 127, 32], stand: 'end', spine: ['#2b2b30', '#fff'], media: 'cardboard box' },
    n64:       { label: 'Nintendo 64', short: 'N64', box: [178, 124, 32], stand: 'end', spine: ['#141414', '#e8e8e8'], media: 'cardboard box' },
    gamecube:  { label: 'Nintendo GameCube', short: 'GameCube', box: [135, 190, 14], spine: ['#4b3c8c', '#fff'], media: 'DVD case', disc: 80 },
    gb:        { label: 'Game Boy', short: 'Game Boy', box: [127, 127, 24.5], spine: ['#d9d6cf', '#222'], media: 'cardboard box' },
    gba:       { label: 'Game Boy Advance', short: 'Game Boy Advance', box: [127, 127, 24.5], spine: ['#1e2a78', '#fff'], media: 'cardboard box' },
    virtualboy: { label: 'Virtual Boy', short: 'Virtual Boy', box: [127, 127, 24.5], spine: ['#0b0b0c', '#e3101a'], media: 'cardboard box' },
    ds:        { label: 'Nintendo DS', short: 'Nintendo DS', box: [135, 122, 15], spine: ['#f2f2f2', '#222'], media: 'clamshell case' },
    '3ds':     { label: 'Nintendo 3DS', short: 'Nintendo 3DS', box: [135, 122, 12], spine: ['#f2f2f2', '#c8102e'], media: 'clamshell case' },
    sms:       { label: 'Sega Master System', short: 'Master System', box: [130, 190.5, 27], spine: ['#f4f4f2', '#111'], media: 'plastic case' },
    genesis:   { label: 'Sega Genesis', short: 'Genesis', box: [130, 190.5, 27], spine: ['#111', '#fff'], media: 'plastic case' },
    '32x':     { label: 'Sega 32X', short: '32X', box: [130, 190.5, 27], spine: ['#111', '#fff'], media: 'plastic case' },
    gamegear:  { label: 'Sega Game Gear', short: 'Game Gear', box: [110, 156, 24.5], spine: ['#1f5fc4', '#fff'], media: 'cardboard box' },
    segacd:    { label: 'Sega CD', short: 'Sega CD', box: [145, 207, 22], spine: ['#111', '#fff'], media: 'long jewel case' },
    saturn:    { label: 'Sega Saturn', short: 'Sega Saturn', box: [145, 207, 22], spine: ['#111', '#fff'], media: 'long jewel case' },
    dreamcast: { label: 'Sega Dreamcast', short: 'Dreamcast', box: [142, 125, 10], spine: ['#f2f2f2', '#e2560e'], media: 'jewel case' },
    ps1:       { label: 'PlayStation', short: 'PlayStation', box: [142, 125, 10], spine: ['#111', '#fff'], media: 'jewel case' },
    ps2:       { label: 'PlayStation 2', short: 'PlayStation 2', box: [135, 190, 14], spine: ['#0b2a7a', '#fff'], media: 'DVD case', disc: 120 },
  };
  const ORDER = Object.keys(CON);
  // each console's logo (assets/consoles/logos), on its shelf and under the track list while it plays
  const LOGO = Object.fromEntries(['nes', 'snes', 'gb', 'gbc', 'ds', '3ds', 'gamecube', 'sms', 'gamegear', 'genesis', 'segacd', 'saturn', 'dreamcast', 'ps1', 'ps2', 'n64', 'gba', 'gba-wide', 'virtualboy', '32x', 'snes-spine'].map(k => [k, `../../assets/consoles/logos/${k}.png`]));
  // the logos as pictures, loaded once; drawLogo fits one in a box (turned, and in one ink when asked - the DS logo printed in
  // dark grey on the insert's white band, say). False when it isn't loaded, so the drawn lettering is used instead
  const LOGO_IMG = {}, logosReady = Promise.all(Object.entries(LOGO).map(([k, u]) => new Promise(res => { const im = new Image(); im.onload = () => { LOGO_IMG[k] = im; res(); }; im.onerror = res; im.src = u; })));
  function drawLogo(x, k, cx, cy, w, h, { rot = 0, ink = null } = {}) {
    const im = LOGO_IMG[k]; if (!im) return false; const s = Math.min(w / im.width, h / im.height), dw = im.width * s, dh = im.height * s; let src = im;
    if (ink) { const c = S.newCanvas(Math.max(1, Math.ceil(dw)), Math.max(1, Math.ceil(dh))), q = c.getContext('2d'); q.drawImage(im, 0, 0, dw, dh); q.globalCompositeOperation = 'source-in'; q.fillStyle = ink; q.fillRect(0, 0, dw, dh); src = c; }
    x.save(); x.translate(cx, cy); x.rotate(rot); x.drawImage(src, -dw / 2, -dh / 2, dw, dh); x.restore(); return true;
  }
  const SLOTS = [['front', 'Box front'], ['back', 'Box back'], ['spine', 'Spine'], ['cart', 'Cartridge label'], ['disc', 'Disc'], ['title', 'Title screen (TV)'], ['shot', 'Screenshot (TV)'], ['video', 'Gameplay video (TV)'], ['logo', 'Title logo (for the boxes Digi-Deck draws)']];
  const imgCache = new Map(), img = p => { if (!p) return Promise.resolve(null); if (!imgCache.has(p)) imgCache.set(p, S.loadImage(p).catch(() => null)); return imgCache.get(p); };
  const fmtLen = s => s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '';
  // the game's own title logo (its "clear logo", from ScreenScraper or LaunchBox) in place of the typed-out title on the
  // boxes Digi-Deck draws: fitted inside w x h, centred on (X, Y) - or starting at X when align is 'left'. False if it has none.
  async function titleLogo(x, g, X, Y, w, h, align = 'center') {
    const im = g.art && g.art.logo ? await img(g.art.logo) : null; if (!im || !im.width) return false;
    const k = Math.min(w / im.width, h / im.height), dw = im.width * k, dh = im.height * k, dx = align === 'left' ? X : X - dw / 2;
    x.save(); x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = dh * 0.06; x.shadowOffsetY = dh * 0.03; x.drawImage(im, dx, Y - dh / 2, dw, dh); x.restore();
    return true;
  }
  const fit = (x, t, maxW, size, font) => { x.font = font(size); const w = x.measureText(t).width; return w > maxW ? size * maxW / w : size; };
  const C = {
    CON, ORDER,
    async list() { try { return await window.api.conList(); } catch (e) { S.toast(e.message); return []; } },
    async add(kind) {
      try {
        const r = await window.api.conScan(kind); if (!r) return;
        S.toast(`Added ${r.added} game${r.added === 1 ? '' : 's'}${r.restored ? ` (${r.restored} with ${r.restored === 1 ? 'its' : 'their'} pictures, clips and edits from before)` : ''}${r.known ? `, ${r.known} already there` : ''}`);
        if (!$('#shelf').hidden) C.shelves();
      } catch (e) { S.toast('Could not add: ' + e.message); }
    },
    // a game's spine: the scan when there is one (turned upright if it's lying down), else drawn: the console's spine colours,
    // the title running up it, the console's name at the foot
    // Japanese Saturn games came in ordinary CD jewel cases (the long case was the US and European one): a game whose name, file or
    // LaunchBox entry says Japan, or set so in Edit info
    isJp: g => g.jp === true || (g.jp !== false && (/[\u3040-\u30ff\u4e00-\u9faf]/.test(g.title || '') || /\((?:j|jp|jpn|japan)\)|\bjapan(?:ese)?\b|\[j\]/i.test(`${g.title || ''} ${g.path || ''} ${g.inner || ''}`) || /japan/i.test((g.lb && g.lb.region) || ''))),
    boxOf: g => g.console === 'saturn' && C.isJp(g) ? { ...CON.saturn, box: CON.dreamcast.box, media: 'jewel case' }
      : g.console === 'nes' && C.isJp(g) ? { ...CON.nes, short: 'Famicom', box: [142, 98, 22], spine: ['#f2ece0', '#c4201b'], famicom: true }      // (a Famicom box: 142 x 98 x 22 mm)
      : CON[g.console] || CON.ps1,
    // which console plays a game: a Japanese NES game the Famicom, a Game Boy Color game the Game Boy Color
    deckKey: g => g.console === 'nes' && C.isJp(g) ? 'famicom' : g.console === 'gb' && C.isGbc(g) ? 'gbc' : g.console,
    async spine(g, W, H) {
      await logosReady;
      const c = S.newCanvas(W, H), x = c.getContext('2d'), F = C.boxOf(g), sp = await img(g.art.spine);
      if (sp) {
        if (sp.width > sp.height) { x.save(); x.translate(W, 0); x.rotate(Math.PI / 2); x.drawImage(sp, 0, 0, H, W); x.restore(); }
        else x.drawImage(sp, 0, 0, W, H);
        if (/jewel/.test(F.media) || /plastic/.test(F.media)) C.clearEdge(x, W, H); else if (/cardboard/.test(F.media)) C.cardboard(x, W, H);
        return c;
      }
      if (g.console === 'ps2' || g.console === 'gamecube') {
        // the DVD case's spine under its sleeve: PS2 - black, the PS2 wordmark at the top, the title in white down it;
        // GameCube - the silver band with the cube at the top
        const gc = g.console === 'gamecube'; x.fillStyle = '#111214'; x.fillRect(0, 0, W, H);
        const m = W * 0.1; x.fillStyle = gc ? '#2a2163' : '#000'; x.fillRect(m, m, W - 2 * m, H - 2 * m);
        if (gc) { const bg = x.createLinearGradient(0, 0, W, 0); bg.addColorStop(0, '#b9b9c6'); bg.addColorStop(0.5, '#ececf2'); bg.addColorStop(1, '#b9b9c6'); x.fillStyle = bg; x.fillRect(m, m, W - 2 * m, H * 0.12);
          x.fillStyle = '#6a4fc6'; x.fillRect(W * 0.3, m + H * 0.025, W * 0.4, W * 0.4); x.fillStyle = '#ececf2'; x.fillRect(W * 0.43, m + H * 0.025 + W * 0.13, W * 0.14, W * 0.14); }
        else { x.save(); x.translate(W / 2, H * 0.08); x.rotate(Math.PI / 2); x.fillStyle = '#fff'; x.font = `italic 700 ${W * 0.36}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PS2', 0, 0); x.restore(); }
        x.save(); x.translate(W / 2, H * 0.55); x.rotate(Math.PI / 2); x.fillStyle = '#fff';
        const t = g.title, f = s2 => `700 ${s2}px Arial, sans-serif`, sz = fit(x, t, H * 0.66, W * 0.46, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0); x.restore();
        C.clearEdge(x, W, H); return c;
      }
      if (g.console === 'n64') {
        // the long bottom side, standing on end: the art's colours, the title along it, and at the far end the white tag with
        // NINTENDO64 and the cube N
        const gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#2f9a48'); gr.addColorStop(1, '#5fbf6a'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
        x.save(); x.translate(W / 2, H * 0.38); x.rotate(Math.PI / 2);
        const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Impact, sans-serif`, sz = fit(x, t, H * 0.6, W * 0.6, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle';
        x.lineJoin = 'round'; x.lineWidth = sz * 0.18; x.strokeStyle = '#7a1a10'; x.strokeText(t, 0, 0); x.fillStyle = '#ffd22e'; x.fillText(t, 0, 0); x.restore();
        x.fillStyle = '#fff'; x.fillRect(W * 0.1, H * 0.8, W * 0.8, H * 0.17);
        C.n64Logo(x, W / 2, H * 0.91, W * 0.5);
        x.save(); x.translate(W / 2, H * 0.83); x.fillStyle = '#111'; x.font = `800 ${W * 0.16}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('N64', 0, 0); x.restore();
        C.cardboard(x, W, H); return c;
      }
      if (g.console === 'gamegear') {
        // the side, in the box's colour: the title running down it in red, GAME GEAR at the foot
        x.fillStyle = '#1f5fc4'; x.fillRect(0, 0, W, H);
        x.save(); x.translate(W / 2, H * 0.4); x.rotate(Math.PI / 2);
        const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Impact, sans-serif`, sz = fit(x, t, H * 0.62, W * 0.55, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle';
        x.lineJoin = 'round'; x.lineWidth = sz * 0.2; x.strokeStyle = '#fff'; x.strokeText(t, 0, 0); x.fillStyle = '#e8233a'; x.fillText(t, 0, 0); x.restore();
        if (!drawLogo(x, 'gamegear', W / 2, H * 0.87, H * 0.22, W * 0.5, { rot: Math.PI / 2 })) { x.save(); x.translate(W / 2, H * 0.87); x.rotate(Math.PI / 2); x.fillStyle = '#fff'; const gs = fit(x, 'GAME GEAR', H * 0.2, W * 0.4, s2 => `900 ${s2}px Arial`); x.font = `900 ${gs}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GAME GEAR', 0, 0); x.restore(); }
        C.cardboard(x, W, H); return c;
      }
      if (g.console === 'gb' || g.console === 'gba' || g.console === 'virtualboy') {
        // the side next to the band: the band's colour, GAME BOY at the top, the title running down
        const kind = g.console === 'gba' ? 'gba' : g.console === 'virtualboy' ? 'vb' : C.isGbc(g) ? 'gbc' : 'gb', band = x.createLinearGradient(0, 0, W, 0);
        if (kind === 'vb') { band.addColorStop(0, '#0b0b0c'); band.addColorStop(1, '#1a0405'); } else if (kind === 'gba') { band.addColorStop(0, '#2a1f6e'); band.addColorStop(1, '#4b3aa8'); } else { band.addColorStop(0, '#c9cbcf'); band.addColorStop(0.5, '#eef0f2'); band.addColorStop(1, '#b7babe'); }
        x.fillStyle = band; x.fillRect(0, 0, W, H);
        C.gbLogo(x, W / 2, H * 0.22, W * 0.5, kind, H * 0.38);
        x.save(); x.translate(W / 2, H * 0.7); x.rotate(Math.PI / 2); x.fillStyle = kind === 'vb' ? '#e3101a' : kind === 'gba' ? '#fff' : '#2e2f86';
        const t = g.title, f = s2 => `800 ${s2}px Arial, sans-serif`, sz = fit(x, t, H * 0.46, W * 0.46, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0); x.restore();
        C.cardboard(x, W, H); return c;
      }
      if (g.console === 'ds' || g.console === '3ds') {
        // the insert's spine under the sleeve: white, the NINTENDO DS logo at the top, the title running down
        const three = g.console === '3ds'; x.fillStyle = three ? '#ecedee' : '#111214'; x.fillRect(0, 0, W, H);
        const m = W * 0.12; x.fillStyle = '#fafafa'; x.fillRect(m, m, W - 2 * m, H - 2 * m);
        C.dsLogo(x, W / 2 + W * 0.04, H * 0.2, W * (three ? 0.42 : 0.5), three, three ? '#c8102e' : '#222');
        x.save(); x.translate(W / 2, H * 0.68); x.rotate(Math.PI / 2); x.fillStyle = '#111';
        const t = g.title, f = s2 => `700 ${s2}px Arial, sans-serif`, sz = fit(x, t, H * 0.5, W * 0.5, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0); x.restore();
        C.clearEdge(x, W, H); return c;
      }
      if (g.console === '32x') {
        // the 32X spine: the yellow stripes, SEGA at the top, the title down it, 32X GENESIS at the foot
        C.stripes32(x, 0, 0, W, H); C.sega32(x, W / 2, H * 0.06, W * 0.9);
        x.save(); x.translate(W / 2, H * 0.42); x.rotate(Math.PI / 2);
        const t = g.title.toUpperCase(), f = s2 => `900 italic ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, H * 0.56, W * 0.6, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle';
        x.lineWidth = sz * 0.12; x.strokeStyle = '#111'; x.strokeText(t, 0, 0); x.fillStyle = '#fff'; x.fillText(t, 0, 0); x.restore();
        C.mark32(x, W / 2, H * 0.84, H * 0.26, W * 0.72, Math.PI / 2);
        C.clearEdge(x, W, H); return c;
      }
      if (g.console === 'genesis' || g.console === '32x' || g.console === 'sms') {
        // the early US spine: the grid (white on the Master System), the title running down it, the badge stood on end lower down
        const sms = g.console === 'sms'; C.genesisGrid(x, 0, 0, W, H, W / 2.2, sms);
        x.save(); x.translate(W / 2, H * 0.36); x.rotate(Math.PI / 2);
        const t = g.title.toUpperCase(), f = s2 => `900 italic ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, H * 0.6, W * 0.62, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle';
        x.lineWidth = sz * 0.12; x.strokeStyle = '#111'; x.strokeText(t, 0, 0); x.fillStyle = '#ff3f7f'; x.fillText(t, 0, 0); x.restore();
        if (!(g.console === '32x' && drawLogo(x, '32x', W / 2, H * 0.85, H * 0.2, W * 0.8, { rot: Math.PI / 2 }))) C.genesisBadge(x, W / 2, H * 0.83, H * 0.2, true, sms);
        C.clearEdge(x, W, H); return c;
      }
      if (g.console === 'snes') {
        x.fillStyle = '#0d0d0f'; x.fillRect(0, 0, W, H);
        x.save(); x.translate(W / 2, H * 0.46); x.rotate(Math.PI / 2);
        const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Impact, sans-serif`, sz = fit(x, t, H * 0.56, W * 0.55, f); x.font = f(sz);
        const tw = x.measureText(t).width + sz * 0.6, th = sz * 1.45; x.fillStyle = '#f6dc1e'; x.fillRect(-tw / 2, -th / 2, tw, th); x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, sz * 0.05); x.restore();
        if (!drawLogo(x, 'snes-spine', W / 2, H * 0.83, W * 0.78, H * 0.24)) { x.save(); x.translate(W, H * 0.8); x.rotate(Math.PI / 2); C.snesStripes(x, 0, W * 0.15, H * 0.16, W * 0.7); x.restore(); }
        C.cardboard(x, W, H); return c;
      }
      if (g.console === 'nes') {
        // as on the black boxes' sides: black card, the title in red running down it
        x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, W, H);
        x.save(); x.translate(W / 2, H * 0.55); x.rotate(Math.PI / 2); x.fillStyle = '#e3221b';
        const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px Impact, "Arial Narrow", "Arial Black", sans-serif`, sz = fit(x, t, H * 0.78, W * 0.62, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0); x.restore();
        C.cardboard(x, W, H); return c;
      }
      const [bg, fg] = F.spine; x.fillStyle = bg; x.fillRect(0, 0, W, H);
      const gl = x.createLinearGradient(0, 0, W, 0); gl.addColorStop(0, '#ffffff22'); gl.addColorStop(0.5, '#ffffff00'); gl.addColorStop(1, '#00000044'); x.fillStyle = gl; x.fillRect(0, 0, W, H);
      x.fillStyle = fg; x.textBaseline = 'middle';
      x.save(); x.translate(W / 2, H * 0.44); x.rotate(-Math.PI / 2);
      const t = g.title, f = s => `700 ${s}px "Arial Narrow", Arial, sans-serif`, sz = fit(x, t, H * 0.7, W * 0.42, f); x.font = f(sz); x.textAlign = 'center'; x.fillText(t, 0, 0); x.restore();
      x.save(); x.translate(W / 2, H * 0.9); x.rotate(-Math.PI / 2); const s2 = fit(x, F.short, H * 0.16, W * 0.3, s => `800 ${s}px Arial, sans-serif`); x.font = `800 ${s2}px Arial, sans-serif`; x.textAlign = 'center'; x.fillText(F.short, 0, 0); x.restore();
      x.fillStyle = fg; x.globalAlpha = 0.5; x.fillRect(W * 0.15, H * 0.8, W * 0.7, Math.max(1, H * 0.003)); x.globalAlpha = 1;
      if (/jewel/.test(F.media)) C.clearEdge(x, W, H);
      return c;
    },
    // a jewel case's spine: the printed spine is seen through the clear tray edge - a bright line down each side, the hinge
    // knuckles at the top and bottom
    clearEdge(x, W, H) {
      const e = Math.max(1, W * 0.1);
      const gl = x.createLinearGradient(0, 0, W, 0); gl.addColorStop(0, '#ffffffb0'); gl.addColorStop(e / W, '#ffffff10'); gl.addColorStop(1 - e / W, '#ffffff08'); gl.addColorStop(1, '#ffffff90');
      x.fillStyle = gl; x.fillRect(0, 0, W, H);
      x.fillStyle = '#d9dcdd'; x.fillRect(0, 0, W, Math.max(1, H * 0.012)); x.fillRect(0, H - Math.max(1, H * 0.012), W, Math.max(1, H * 0.012));
    },
    // the Sega Saturn's long jewel case, front on (measured off photos of a US case, docs/reference/consoles/saturn): a clear
    // lid over the cover insert, the tray's black ribbed hinge strip down the left, a clear margin between them, and the lid's
    // four round clip tabs at the top and bottom edges. With no cover, the empty case shows its black tray and disc hub.
    async saturnCase(g, W, H) {
      const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 100, im = await img(g.art.front);
      const hinge = { x: 0, w: W * 0.08 }, lidX = W * 0.115, ins = { x: lidX, y: H * 0.025, w: W * 0.985 - lidX, h: H * 0.95 };
      // the clear shell: a faint grey body with lighter edges
      x.fillStyle = '#c9cccd'; x.fillRect(0, 0, W, H);
      // the black ribbed hinge strip
      x.fillStyle = '#2b2927'; x.fillRect(hinge.x, 0, hinge.w, H);
      for (let k = 0; k < 14; k++) { x.fillStyle = k % 2 ? '#3a3734' : '#1d1b1a'; x.fillRect(hinge.x + hinge.w * (0.06 + k * 0.064), 0, hinge.w * 0.032, H); }
      // between strip and insert: the clear lid's edge, the tray's grey rail seen through it
      const gap = x.createLinearGradient(hinge.w, 0, lidX, 0); gap.addColorStop(0, '#8d9295'); gap.addColorStop(0.5, '#d6d9da'); gap.addColorStop(1, '#a7abad'); x.fillStyle = gap; x.fillRect(hinge.w, 0, lidX - hinge.w, H);
      if (im) S.drawCover(x, im, ins.x, ins.y, ins.w, ins.h);
      else {
        // the empty tray: black, a step across a third of the way down, the disc's round recess and its toothed hub
        x.fillStyle = '#4a4953'; x.fillRect(ins.x, ins.y, ins.w, ins.h);
        x.fillStyle = '#42414b'; x.fillRect(ins.x, ins.y + ins.h * 0.3, ins.w, ins.h * 0.7); x.fillStyle = '#5c5b66'; x.fillRect(ins.x, ins.y + ins.h * 0.3, ins.w, Math.max(1, 0.3 * u));
        const cx = ins.x + ins.w * 0.5, cy = H * 0.57, r = W * 0.41;
        x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = '#3b3a43'; x.fill(); x.strokeStyle = '#1f1e25'; x.lineWidth = 0.6 * u; x.stroke();
        // the little round marks down both sides of the tray
        for (const fx of [0.06, 0.94]) for (const fy of [0.37, 0.57, 0.8]) { x.beginPath(); x.arc(ins.x + ins.w * fx, ins.y + ins.h * fy, 0.9 * u, 0, Math.PI * 2); x.strokeStyle = '#6a6974'; x.lineWidth = 0.3 * u; x.stroke(); }
        x.beginPath(); x.arc(cx, cy, W * 0.1, 0, Math.PI * 2); x.fillStyle = '#34333b'; x.fill(); x.strokeStyle = '#25242b'; x.stroke();
        for (let k = 0; k < 16; k++) { const a2 = k / 16 * Math.PI * 2; x.strokeStyle = '#e9e9e9'; x.lineWidth = 0.7 * u; x.beginPath(); x.moveTo(cx + Math.cos(a2) * W * 0.02, cy + Math.sin(a2) * W * 0.02); x.lineTo(cx + Math.cos(a2) * W * 0.06, cy + Math.sin(a2) * W * 0.06); x.stroke(); }
        x.beginPath(); x.arc(cx, cy, W * 0.018, 0, Math.PI * 2); x.fillStyle = '#111'; x.fill();
        x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
        const sz = fit(x, g.title, ins.w * 0.86, H * 0.05, s => `700 ${s}px Arial, sans-serif`); x.font = `700 ${sz}px Arial, sans-serif`; x.fillText(g.title, cx, ins.y + ins.h * 0.15);
      }
      // the clear lid over it all: a sheen, bright edges, the clip tabs
      const sh = x.createLinearGradient(0, 0, W, H); sh.addColorStop(0, '#ffffff30'); sh.addColorStop(0.35, '#ffffff08'); sh.addColorStop(0.6, '#ffffff00'); sh.addColorStop(1, '#ffffff18'); x.fillStyle = sh; x.fillRect(hinge.w, 0, W - hinge.w, H);
      x.strokeStyle = '#ffffffb0'; x.lineWidth = 0.6 * u; x.strokeRect(hinge.w + 0.3 * u, 0.3 * u, W - hinge.w - 0.6 * u, H - 0.6 * u);
      x.strokeStyle = '#00000040'; x.lineWidth = 0.4 * u; x.strokeRect(0.2 * u, 0.2 * u, W - 0.4 * u, H - 0.4 * u);
      for (const tx of [0.25, 0.84]) for (const [ty, up] of [[0, 1], [H, -1]]) {
        x.beginPath(); x.arc(W * tx, ty, W * 0.045, up > 0 ? 0 : Math.PI, up > 0 ? Math.PI : Math.PI * 2); x.fillStyle = '#ffffff55'; x.fill(); x.strokeStyle = '#ffffffcc'; x.lineWidth = 0.4 * u; x.stroke();
      }
      return c;
    },
    // cardboard: a faint fibre texture, worn lighter edges and corners, the fold lines
    cardboard(x, W, H) {
      const R = (() => { let t = 0x9e3779b9; return () => ((t = (t * 1664525 + 1013904223) >>> 0) / 4294967296); })();
      x.save(); x.globalAlpha = 0.05; for (let i = 0; i < W * H / 260; i++) { x.fillStyle = R() < 0.5 ? '#fff' : '#000'; x.fillRect(R() * W, R() * H, 1 + R() * 2, 1); } x.restore();
      const e = Math.max(1, W * 0.006);
      x.strokeStyle = '#ffffff30'; x.lineWidth = e * 1.4; x.strokeRect(e, e, W - 2 * e, H - 2 * e);
      x.strokeStyle = '#00000050'; x.lineWidth = e; x.strokeRect(0, 0, W, H);
    },
    // the NES box (US, 5.04" x 7.05" x 0.94", from your photos, docs/reference/consoles/nes): with a cover scan, the scan on
    // the card; without one, the black-box design every early NES game shared - the picture window, the title in red, the red
    // Nintendo badge and ENTERTAINMENT SYSTEM in yellow, the genre burst at the bottom left and the gold seal at the bottom right
    async nesBox(g, W, H) {
      const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 100, im = await img(g.art.front);
      if (im) { S.drawCover(x, im, 0, 0, W, H); C.cardboard(x, W, H); return c; }
      x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, W, H);
      const R = (() => { let t = 12345; return () => ((t = (t * 1664525 + 1013904223) >>> 0) / 4294967296); })();
      for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + R() * 0.6})`; x.fillRect(R() * W, R() * H, u * 0.35, u * 0.35); }
      // the picture: pixel blocks straight on the black, as the black boxes showed the game itself (the cover scan replaces it)
      const P = { x: W * 0.07, y: H * 0.05, w: W * 0.86, h: H * 0.5 };
      for (let i = 0; i < 26; i++) { const bx = P.x + (i % 6) * P.w / 6, by = P.y + Math.floor(i / 6) * P.h / 5; if (R() < 0.45) { x.fillStyle = '#8fb6ec'; x.fillRect(bx + u, by + u, P.w / 6 - 2 * u, P.h / 5 - 2 * u); x.fillStyle = '#cfe1fa'; x.fillRect(bx + u, by + u, P.w / 6 - 2 * u, u * 0.8); } }
      // the title, red, in heavy condensed capitals
      x.fillStyle = '#e3221b'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      if (!(await titleLogo(x, g, W * 0.07, H * 0.6, W * 0.86, H * 0.14, 'left'))) {
      const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px Impact, "Arial Narrow", "Arial Black", sans-serif`, sz = fit(x, t, W * 0.86, H * 0.1, f);
      x.font = f(sz); x.fillText(t, W * 0.07, H * 0.645);
      }
      // the Nintendo badge and ENTERTAINMENT SYSTEM
      const bx = W * 0.07, by = H * 0.665, bw = W * 0.34, bh = H * 0.045;
      x.fillStyle = '#e3221b'; x.beginPath(); x.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = u * 0.5; x.beginPath(); x.ellipse(bx + bw / 2, by + bh / 2, bw / 2 - u * 0.7, bh / 2 - u * 0.7, 0, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#fff'; x.font = `italic 700 ${bh * 0.62}px "Arial Black", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Nintendo', bx + bw / 2, by + bh * 0.54);
      x.fillStyle = '#f7d117'; x.font = `800 ${H * 0.03}px Arial, sans-serif`; x.textAlign = 'left'; x.fillText('ENTERTAINMENT', W * 0.45, H * 0.678); x.fillText('SYSTEM', W * 0.55, H * 0.71);
      // the genre burst (bottom left) and the gold seal (bottom right)
      const gx = W * 0.07, gy = H * 0.79, gs = W * 0.15;
      x.fillStyle = '#f2c618'; x.fillRect(gx, gy, gs, gs); x.fillStyle = '#0b0b0c';
      x.beginPath(); for (let k = 0; k < 24; k++) { const a2 = k / 24 * Math.PI * 2, r = k % 2 ? gs * 0.18 : gs * 0.42; x.lineTo(gx + gs / 2 + Math.cos(a2) * r, gy + gs * 0.45 + Math.sin(a2) * r); } x.fill();
      x.fillStyle = '#f2c618'; x.font = `800 ${gs * 0.12}px Arial`; x.textAlign = 'center'; x.fillText('ACTION SERIES', gx + gs / 2, gy + gs + gs * 0.12);
      const sx = W * 0.83, sy = H * 0.89, sr = W * 0.085;
      const sg = x.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, 0, sx, sy, sr); sg.addColorStop(0, '#e9cf7a'); sg.addColorStop(1, '#9b7a2c');
      x.fillStyle = sg; x.beginPath(); x.ellipse(sx, sy, sr, sr * 0.85, 0, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#6b521c'; x.lineWidth = u * 0.3; x.stroke();
      x.fillStyle = '#4b3a12'; x.font = `700 ${sr * 0.22}px Arial`; x.fillText('Nintendo', sx, sy); x.font = `600 ${sr * 0.13}px Arial`; x.fillText('OFFICIAL SEAL', sx, sy + sr * 0.4);
      C.cardboard(x, W, H); return c;
    },
    // the Super NES logo's striped 'S': slanted bars filled with fine lines
    snesStripes(x, X, Y, w, h, col = '#5c5c62') {
      x.save(); x.beginPath();
      const bar = (cx, cy) => { const bw = w * 0.42, bh = h * 0.2, sk = bw * 0.35; x.moveTo(cx - bw / 2 + sk, cy - bh / 2); x.lineTo(cx + bw / 2 + sk, cy - bh / 2); x.lineTo(cx + bw / 2 - sk, cy + bh / 2); x.lineTo(cx - bw / 2 - sk, cy + bh / 2); x.closePath(); };
      bar(X + w * 0.35, Y + h * 0.18); bar(X + w * 0.68, Y + h * 0.38); bar(X + w * 0.32, Y + h * 0.62); bar(X + w * 0.65, Y + h * 0.82);
      x.clip(); x.fillStyle = col; for (let yy = Y; yy < Y + h; yy += Math.max(2, h * 0.035)) x.fillRect(X - w, yy, w * 3, Math.max(1, h * 0.016)); x.restore();
    },
    // the Super NES box (US, 7" x 5" x 1.25", from your photos, docs/reference/consoles/snes): the scan on the card, or the
    // design every US box shared - black, the art window, the red tab on the top edge, LICENSED BY Nintendo at the top right with
    // the dotted line down from it, the purple tab, the striped logo, the seal at the bottom left and SUPER NINTENDO in red over
    // the red ENTERTAINMENT SYSTEM bar
    async snesBox(g, W, H) {
      const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 100, im = await img(g.art.front);
      if (im) { S.drawCover(x, im, 0, 0, W, H); C.cardboard(x, W, H); return c; }
      x.fillStyle = '#0d0d0f'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#d8232a'; x.fillRect(W * 0.4, 0, W * 0.25, H * 0.012);
      // the art window, with the game's name across it in a yellow title block
      const A = { x: W * 0.035, y: H * 0.075, w: W * 0.79, h: H * 0.66 };
      const gr = x.createLinearGradient(A.x, A.y, A.x + A.w, A.y + A.h); gr.addColorStop(0, '#3e5fae'); gr.addColorStop(1, '#1c2c63'); x.fillStyle = gr; x.fillRect(A.x, A.y, A.w, A.h);
      if (!(await titleLogo(x, g, A.x + A.w * 0.04, A.y + A.h * 0.15, A.w * 0.6, A.h * 0.18, 'left'))) {
      const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Impact, sans-serif`, sz = fit(x, t, A.w * 0.6, A.h * 0.14, f);
      x.font = f(sz); const tw = x.measureText(t).width; x.fillStyle = '#f6dc1e'; x.fillRect(A.x + A.w * 0.04, A.y + A.h * 0.06, tw + sz * 0.6, sz * 1.35); x.strokeStyle = '#111'; x.lineWidth = u * 0.4; x.strokeRect(A.x + A.w * 0.04, A.y + A.h * 0.06, tw + sz * 0.6, sz * 1.35);
      x.fillStyle = '#111'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(t, A.x + A.w * 0.04 + sz * 0.3, A.y + A.h * 0.06 + sz * 0.7);
      }
      // the right column
      x.fillStyle = '#fff'; x.font = `700 ${H * 0.022}px Arial`; x.textAlign = 'center'; x.fillText('LICENSED BY', W * 0.885, H * 0.05);
      const bx = W * 0.82, by = H * 0.075, bw = W * 0.13, bh = H * 0.05;
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#d8232a'; x.beginPath(); x.ellipse(bx + bw / 2, by + bh / 2, bw / 2 - u * 0.4, bh / 2 - u * 0.4, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.font = `italic 800 ${bh * 0.6}px Arial`; x.fillText('Nintendo', bx + bw / 2, by + bh * 0.55);
      for (let k = 0; k < 9; k++) { x.fillStyle = '#e9a71d'; x.beginPath(); x.arc(W * 0.955, H * (0.2 + k * 0.055), u * 0.35, 0, Math.PI * 2); x.fill(); }
      x.fillStyle = '#8c5fa8'; x.fillRect(W * 0.975, H * 0.42, W * 0.025, H * 0.08);
      C.snesStripes(x, W * 0.8, H * 0.6, W * 0.17, H * 0.22);
      // the bottom: the seal, SUPER NINTENDO, the red bar
      x.fillStyle = '#d8232a'; const st = 'SUPER NINTENDO', sf = s2 => `700 ${s2}px "Arial Narrow", Impact, Arial, sans-serif`, ss = fit(x, st, W * 0.4, H * 0.13, sf);
      x.font = sf(ss); x.textAlign = 'center'; x.fillText(st, W * 0.55, H * 0.81);
      x.fillRect(W * 0.35, H * 0.865, W * 0.4, H * 0.05); x.fillStyle = '#0d0d0f'; x.font = `italic 700 ${H * 0.035}px Arial`; if ('letterSpacing' in x) x.letterSpacing = `${H * 0.008}px`; x.fillText('ENTERTAINMENT SYSTEM', W * 0.55, H * 0.892); if ('letterSpacing' in x) x.letterSpacing = '0px';
      const sx = W * 0.12, sy = H * 0.84, sr = W * 0.06; const sg = x.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, 0, sx, sy, sr); sg.addColorStop(0, '#f3e7bd'); sg.addColorStop(1, '#b49a52');
      x.fillStyle = sg; x.beginPath(); for (let k = 0; k < 40; k++) { const a2 = k / 40 * Math.PI * 2, r = k % 2 ? sr : sr * 0.93; x.lineTo(sx + Math.cos(a2) * r, sy + Math.sin(a2) * r * 0.75); } x.fill();
      x.fillStyle = '#3a2d10'; x.font = `700 ${sr * 0.3}px Arial`; x.fillText('Nintendo', sx, sy + sr * 0.05);
      C.cardboard(x, W, H); return c;
    },
    // the SEGA GENESIS 16-BIT CARTRIDGE badge: a pale chrome plate, SEGA small above GENESIS
    genesisBadge(x, cx, cy, w, vertical = false, sms = false) {
      x.save(); x.translate(cx, cy); if (vertical) x.rotate(Math.PI / 2);
      const h = w * 0.3, gr = x.createLinearGradient(0, -h / 2, 0, h / 2); gr.addColorStop(0, '#f1f4f7'); gr.addColorStop(0.5, '#b8c3cf'); gr.addColorStop(1, '#e4e9ee');
      x.fillStyle = gr; x.beginPath(); x.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#2b3d6b'; x.lineWidth = Math.max(1, w * 0.012); x.stroke();
      x.fillStyle = '#1f3f8f'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `900 ${h * 0.2}px Arial`; x.fillText('SEGA', 0, -h * 0.28);
      if (sms) { x.font = `900 ${h * 0.3}px "Arial Black", Arial`; x.fillText('MASTER SYSTEM', 0, h * 0.06, w * 0.84); }
      else { x.font = `900 ${h * 0.42}px "Arial Black", Arial`; x.fillText('GENESIS', 0, h * 0.04); x.font = `700 ${h * 0.12}px Arial`; x.fillText('16-BIT CARTRIDGE', 0, h * 0.34); }
      x.restore();
    },
    // the grid the early Genesis covers were printed on: fine light lines on black
    genesisGrid(x, X, Y, w, h, step, light = false) { x.fillStyle = light ? '#f4f4f2' : '#0b0b0d'; x.fillRect(X, Y, w, h); x.strokeStyle = light ? '#1a1a1a' : '#5d6068'; x.lineWidth = Math.max(1, step * 0.06); x.beginPath(); for (let gx = X + step / 2; gx < X + w; gx += step) { x.moveTo(gx, Y); x.lineTo(gx, Y + h); } for (let gy = Y + step / 2; gy < Y + h; gy += step) { x.moveTo(X, gy); x.lineTo(X + w, gy); } x.stroke(); },
    // the Genesis case (US, 7.5" x 5.1" x 1.05", from your photos, docs/reference/consoles/genesis): black plastic, the cover
    // under a clear sleeve. With no cover scan, the grid design of the early US releases: the art window, the SEGA GENESIS
    // badge across its top edge, and the title below
    // the 32X look: yellow with orange diagonal stripes, the red 32X logo and GENESIS (the US boxes)
    stripes32(x, X, Y, W, H) {
      x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.fillStyle = '#f7c21a'; x.fillRect(X, Y, W, H);
      const s = Math.max(W, H) / 9; x.fillStyle = 'rgba(240,120,20,.42)';
      for (let k = -H; k < W + H; k += s * 2) { x.beginPath(); x.moveTo(X + k, Y + H); x.lineTo(X + k + s, Y + H); x.lineTo(X + k + s + H, Y); x.lineTo(X + k + H, Y); x.fill(); }
      x.restore();
    },
    mark32(x, cx, cy, len, thick, rot) {
      x.save(); x.translate(cx, cy); if (rot) x.rotate(rot);
      x.fillStyle = '#b3141c'; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = thick * 0.95; x.font = `900 ${fs}px "Arial Black", Arial`; while (x.measureText('32X').width > len * 0.72 && fs > 6) { fs *= 0.94; x.font = `900 ${fs}px "Arial Black", Arial`; }
      x.fillText('32X', len * 0.1, 0); x.fillStyle = '#2b2b2b'; x.font = `700 ${fs * 0.24}px Arial`; x.save(); x.translate(-len * 0.36, 0); x.rotate(-Math.PI / 2); x.fillText('GENESIS', 0, 0); x.restore();
      x.restore();
    },
    sega32(x, cx, cy, w) { x.save(); x.fillStyle = '#1d4fc4'; x.font = `900 italic ${w * 0.32}px "Arial Black", Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SEGA', cx, cy); x.restore(); },
    async genesisCase(g, W, H) {
      const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 100, im = await img(g.art.front), e = u * 1.6;
      x.fillStyle = '#121214'; x.fillRect(0, 0, W, H);
      const I = { x: e, y: e, w: W - 2 * e, h: H - 2 * e };
      if (im) S.drawCover(x, im, I.x, I.y, I.w, I.h);
      else if (g.console === '32x') {
        // the US 32X box: the striped yellow band down the left with SEGA at its top and 32X GENESIS standing up it, the art beside
        const bw = I.w * 0.22; C.stripes32(x, I.x, I.y, I.w, I.h); C.sega32(x, I.x + bw / 2, I.y + I.h * 0.05, bw);
        C.mark32(x, I.x + bw / 2, I.y + I.h * 0.5, I.h * 0.7, bw * 0.8, -Math.PI / 2);
        const A = { x: I.x + bw, y: I.y + I.h * 0.03, w: I.w - bw - I.w * 0.03, h: I.h * 0.94 }, gr = x.createLinearGradient(A.x, A.y, A.x, A.y + A.h); gr.addColorStop(0, '#1a2c66'); gr.addColorStop(1, '#5a1a1a'); x.fillStyle = gr; x.fillRect(A.x, A.y, A.w, A.h);
        if (!(await titleLogo(x, g, A.x + A.w / 2, A.y + A.h * 0.12, A.w * 0.9, A.h * 0.16))) {
        const t = g.title.toUpperCase(), f = s2 => `900 italic ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, A.w * 0.9, A.h * 0.09, f);
        x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = sz * 0.12; x.strokeStyle = '#111'; x.strokeText(t, A.x + A.w / 2, A.y + A.h * 0.12); x.fillStyle = '#f7c21a'; x.fillText(t, A.x + A.w / 2, A.y + A.h * 0.12);
        }
      }
      else {
        const sms = g.console === 'sms'; C.genesisGrid(x, I.x, I.y, I.w, I.h, I.w / 11, sms);
        const A = { x: I.x + I.w * 0.1, y: I.y + I.h * 0.12, w: I.w * 0.86, h: I.h * 0.6 };
        const gr = x.createLinearGradient(A.x, A.y, A.x, A.y + A.h); gr.addColorStop(0, '#2b4a8f'); gr.addColorStop(1, '#a8452a'); x.fillStyle = gr; x.fillRect(A.x, A.y, A.w, A.h);
        if (!(g.console === '32x' && drawLogo(x, '32x', A.x + A.w / 2, A.y, A.w * 0.4, A.h * 0.25))) C.genesisBadge(x, A.x + A.w / 2, A.y, A.w * 0.6, false, sms);
        if (!(await titleLogo(x, g, A.x + A.w / 2, I.y + I.h * 0.82, I.w * 0.84, I.h * 0.15))) {
        const t = g.title.toUpperCase(), f = s2 => `900 italic ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, I.w * 0.84, I.h * 0.09, f);
        x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = sz * 0.12; x.strokeStyle = '#111'; x.strokeText(t, A.x + A.w / 2, I.y + I.h * 0.82); x.fillStyle = '#ff3f7f'; x.fillText(t, A.x + A.w / 2, I.y + I.h * 0.82);
        }
        // the gold seal at the right edge of the art
        const sx = A.x + A.w * 0.93, sy = A.y + A.h * 0.9, sr = I.w * 0.06; x.fillStyle = '#d6b14a'; x.beginPath(); for (let k = 0; k < 32; k++) { const a2 = k / 32 * Math.PI * 2, r = k % 2 ? sr : sr * 0.9; x.lineTo(sx + Math.cos(a2) * r, sy + Math.sin(a2) * r); } x.fill(); x.fillStyle = '#7a2a12'; x.font = `900 ${sr * 0.45}px Arial`; x.fillText('SEGA', sx, sy);
      }
      // the clear sleeve: a sheen, a bright edge; the black case's own rim
      const sh = x.createLinearGradient(0, 0, W, H); sh.addColorStop(0, '#ffffff26'); sh.addColorStop(0.3, '#ffffff06'); sh.addColorStop(0.7, '#ffffff00'); sh.addColorStop(1, '#ffffff12'); x.fillStyle = sh; x.fillRect(I.x, I.y, I.w, I.h);
      x.strokeStyle = '#ffffff40'; x.lineWidth = u * 0.3; x.strokeRect(I.x, I.y, I.w, I.h);
      x.strokeStyle = '#000'; x.lineWidth = u * 0.6; x.strokeRect(0, 0, W, H);
      return c;
    },
    // NINTENDO DS / NINTENDO 3DS, standing on end as on the inserts' white band: NINTENDO in thin capitals, then DS (or 3DS)
    // big, with the DS's two stacked screens as the little mark beside it
    dsLogo(x, cx, cy, big, three, ink) {
      // the logo picture when there is one: stood on end, in the band's ink
      { x.save(); x.font = `900 ${big}px Arial`; const len = x.measureText(three ? 'NINTENDO 3DS' : 'NINTENDO DS').width * 1.05; x.restore(); if (drawLogo(x, three ? '3ds' : 'ds', cx, cy, len, big * 0.9, { rot: -Math.PI / 2, ink: three ? null : ink })) return; }
      x.save(); x.translate(cx, cy); x.rotate(-Math.PI / 2); x.fillStyle = ink; x.textBaseline = 'middle'; x.font = `900 ${big}px "Arial Black", Arial, sans-serif`; const mark = three ? '3DS' : 'DS', bw = x.measureText(mark).width;
      x.font = `400 ${big * 0.42}px Arial, sans-serif`; if ('letterSpacing' in x) x.letterSpacing = `${big * 0.06}px`; const nw = x.measureText('NINTENDO').width;
      const tot = nw + big * 0.35 + bw; let px = -tot / 2;
      x.textAlign = 'left'; x.fillText('NINTENDO', px, big * 0.18); if ('letterSpacing' in x) x.letterSpacing = '0px'; px += nw + big * 0.06;
      if (!three) { x.strokeStyle = ink; x.lineWidth = big * 0.05; x.strokeRect(px, -big * 0.05, big * 0.18, big * 0.16); x.strokeRect(px, big * 0.15, big * 0.18, big * 0.16); }
      px += big * 0.29; x.font = `900 ${big}px "Arial Black", Arial, sans-serif`; x.fillText(mark, px, 0); x.restore();
    },
    // the DS case (and the 3DS's, the same but white and thinner) - from your photos, docs/reference/consoles/ds: a plastic
    // shell round the insert under its clear sleeve; the insert's white band down the left with NINTENDO DS stood on end (a thin
    // blue line at its edge on DS, the logo red on 3DS); with no scan, the band and a title panel
    async dsCase(g, W, H) {
      const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 100, three = g.console === '3ds', im = await img(g.art.front), e = u * 2;
      x.fillStyle = three ? '#ecedee' : '#111214'; x.fillRect(0, 0, W, H);
      const I = { x: e, y: e, w: W - 2 * e, h: H - 2 * e };
      if (im) S.drawCover(x, im, I.x, I.y, I.w, I.h);
      else {
        const bw = I.w * 0.16; x.fillStyle = '#fafafa'; x.fillRect(I.x, I.y, bw, I.h);
        if (!three) { x.fillStyle = '#2f8fd8'; x.fillRect(I.x + bw * 0.08, I.y + I.h * 0.25, Math.max(1, bw * 0.04), I.h * 0.72); }
        C.dsLogo(x, I.x + bw * 0.55, I.y + I.h * 0.44, bw * (three ? 0.55 : 0.68), three, three ? '#c8102e' : '#222');
        const A = { x: I.x + bw, y: I.y, w: I.w - bw, h: I.h }, gr = x.createLinearGradient(A.x, A.y, A.x, A.y + A.h); gr.addColorStop(0, '#4fa8e8'); gr.addColorStop(1, '#2a5fae'); x.fillStyle = gr; x.fillRect(A.x, A.y, A.w, A.h);
        if (!(await titleLogo(x, g, A.x + A.w / 2, A.y + A.h * 0.55, A.w * 0.86, A.h * 0.3))) {
        const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Arial, sans-serif`, sz = fit(x, t, A.w * 0.86, A.h * 0.12, f);
        x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = sz * 0.16; x.strokeStyle = '#1a1a1a'; x.strokeText(t, A.x + A.w / 2, A.y + A.h * 0.55); x.fillStyle = '#fff'; x.fillText(t, A.x + A.w / 2, A.y + A.h * 0.55);
        }
        x.fillStyle = '#fff'; x.fillRect(A.x + A.w * 0.84, A.y + A.h * 0.9, A.w * 0.13, A.h * 0.05); x.fillStyle = '#e60012'; x.font = `italic 800 ${A.h * 0.035}px Arial`; x.fillText('Nintendo', A.x + A.w * 0.905, A.y + A.h * 0.926);
      }
      const sh = x.createLinearGradient(0, 0, W, H); sh.addColorStop(0, '#ffffff24'); sh.addColorStop(0.3, '#ffffff06'); sh.addColorStop(0.7, '#ffffff00'); sh.addColorStop(1, '#ffffff12'); x.fillStyle = sh; x.fillRect(I.x, I.y, I.w, I.h);
      x.strokeStyle = three ? '#c9cacc' : '#000'; x.lineWidth = u * 0.6; x.strokeRect(0, 0, W, H);
      return c;
    },
    // which Game Boy a game is for: Color when LaunchBox lists it for the Game Boy Color (or Edit info says so)
    isGbc: g => g.gbc === true || /color/i.test((g.lb && g.lb.platform) || ''),
    // GAME BOY (and COLOR, each letter its own colour) stood on end, reading upward, as down the left of the boxes
    gbLogo(x, cx, cy, size, kind, maxLen = Infinity) {
      { x.save(); x.font = `900 ${size}px Arial`; const len = Math.min(maxLen, x.measureText(kind === 'vb' ? 'VIRTUAL BOY' : kind === 'gba' ? 'GAME BOY ADVANCE' : kind === 'gbc' ? 'GAME BOY COLOR' : 'GAME BOY').width); x.restore(); if (drawLogo(x, kind === 'vb' ? 'virtualboy' : kind === 'gba' ? 'gba-wide' : kind === 'gbc' ? 'gbc' : 'gb', cx, cy, len, size * 1.1, { rot: -Math.PI / 2 })) return; }
      x.save(); x.translate(cx, cy); x.rotate(-Math.PI / 2); x.textBaseline = 'middle'; x.textAlign = 'left';
      const parts = kind === 'vb' ? [['VIRTUAL BOY', '#e3101a']] : kind === 'gbc' ? [['GAME BOY', '#2e2f86'], [' ', '#000'], ['C', '#e4262b'], ['O', '#7a3c97'], ['L', '#2aa84a'], ['O', '#f2b417'], ['R', '#1f6fc1']] : kind === 'gba' ? [['GAME BOY ADVANCE', '#fff']] : [['GAME BOY', '#2e2f86']];
      const font = s2 => `900 ${s2}px "Arial Black", Arial, sans-serif`; x.font = font(size);
      let w = parts.reduce((a, [t]) => a + x.measureText(t).width, 0);
      if (w > maxLen) { size *= maxLen / w; x.font = font(size); w = maxLen; }
      let px = -w / 2;
      for (const [t, col] of parts) { x.fillStyle = col; x.fillText(t, px, 0); px += x.measureText(t).width; }
      x.restore();
    },
    // the Game Boy box (US, 5" x 5" x 1", from your photos, docs/reference/consoles/gameboy): the scan on the card, or the
    // design they share - the silver band down the left with the red Nintendo badge at its top and GAME BOY (COLOR) running up
    // it, the art beside it with the ORIGINAL GAME BOY GAME PAK mark and the seal. GBA boxes are the same box; their band carries
    // GAME BOY ADVANCE
    async gbBox(g, W, H) {
      const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 100, im = await img(g.art.front);
      if (im) { S.drawCover(x, im, 0, 0, W, H); C.cardboard(x, W, H); return c; }
      const kind = g.console === 'gba' ? 'gba' : g.console === 'virtualboy' ? 'vb' : C.isGbc(g) ? 'gbc' : 'gb', bw = W * 0.18;
      const band = x.createLinearGradient(0, 0, bw, 0);
      if (kind === 'vb') { band.addColorStop(0, '#0b0b0c'); band.addColorStop(1, '#1a0405'); } else if (kind === 'gba') { band.addColorStop(0, '#2a1f6e'); band.addColorStop(1, '#4b3aa8'); } else { band.addColorStop(0, '#c9cbcf'); band.addColorStop(0.5, '#eef0f2'); band.addColorStop(1, '#b7babe'); }
      x.fillStyle = band; x.fillRect(0, 0, bw, H);
      // the red Nintendo badge at the top of the band
      x.fillStyle = '#fff'; x.fillRect(bw * 0.1, H * 0.025, bw * 0.8, H * 0.045); x.fillStyle = '#e4262b'; x.fillRect(bw * 0.13, H * 0.03, bw * 0.74, H * 0.035);
      x.fillStyle = '#fff'; x.font = `italic 800 ${H * 0.024}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Nintendo', bw / 2, H * 0.048);
      C.gbLogo(x, bw * 0.55, H * 0.55, bw * 0.66, kind, H * 0.8);
      // the art panel, the title, the GAME PAK mark and the seal
      const A = { x: bw, y: 0, w: W - bw, h: H }, gr = x.createLinearGradient(A.x, 0, A.x, H); gr.addColorStop(0, kind === 'vb' ? '#2a0306' : '#3f78c9'); gr.addColorStop(1, kind === 'vb' ? '#050101' : '#2a4f8f'); x.fillStyle = gr; x.fillRect(A.x, A.y, A.w, A.h);
      if (!(await titleLogo(x, g, A.x + A.w / 2, H * 0.2, A.w * 0.84, H * 0.2))) {
      const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Arial, sans-serif`, sz = fit(x, t, A.w * 0.84, H * 0.1, f);
      x.font = f(sz); x.lineJoin = 'round'; x.lineWidth = sz * 0.18; x.strokeStyle = '#7a1010'; x.strokeText(t, A.x + A.w / 2, H * 0.2); x.fillStyle = '#ffd23a'; x.fillText(t, A.x + A.w / 2, H * 0.2);
      }
      if (kind !== 'vb') {
      x.fillStyle = '#fff'; x.fillRect(A.x + A.w * 0.76, H * 0.3, A.w * 0.18, A.w * 0.2); x.fillStyle = '#111'; x.fillRect(A.x + A.w * 0.775, H * 0.315, A.w * 0.15, A.w * 0.12);
      x.font = `700 ${A.w * 0.026}px Arial`; x.fillStyle = '#111'; x.fillText('GAME BOY', A.x + A.w * 0.85, H * 0.3 + A.w * 0.165); x.fillText('ORIGINAL', A.x + A.w * 0.85, H * 0.3 - A.w * 0.02); }
      const sx = A.x + A.w * 0.85, sy = H * 0.88, sr = A.w * 0.08; x.fillStyle = '#f1e6c4'; x.beginPath(); for (let k = 0; k < 36; k++) { const a2 = k / 36 * Math.PI * 2, r = k % 2 ? sr : sr * 0.92; x.lineTo(sx + Math.cos(a2) * r, sy + Math.sin(a2) * r * 0.8); } x.fill();
      x.fillStyle = '#5a4a1c'; x.font = `700 ${sr * 0.3}px Arial`; x.fillText('Nintendo', sx, sy);
      x.fillStyle = '#fff'; x.fillRect(A.x + A.w * 0.04, H * 0.92, A.w * 0.22, H * 0.05); x.fillStyle = '#e4262b'; x.font = `italic 800 ${H * 0.032}px Arial`; x.fillText('Nintendo', A.x + A.w * 0.15, H * 0.947);
      C.cardboard(x, W, H); return c;
    },
    // the Game Gear box (US, from your photos, docs/reference/consoles/gamegear; size estimated): a tall card box. The scan, or
    // the early US design: the art with the title across its top, and the black band at the foot - SEGA in blue, GAME GEAR big
    // in white, PORTABLE VIDEO GAME SYSTEM under it, the gold seal at the right
    async ggBox(g, W, H) {
      const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 100, im = await img(g.art.front);
      if (im) { S.drawCover(x, im, 0, 0, W, H); C.cardboard(x, W, H); return c; }
      const A = { x: 0, y: 0, w: W, h: H * 0.8 }, gr = x.createLinearGradient(0, 0, 0, A.h); gr.addColorStop(0, '#8fc6f2'); gr.addColorStop(0.55, '#4f8fd8'); gr.addColorStop(1, '#2f7a3a'); x.fillStyle = gr; x.fillRect(A.x, A.y, A.w, A.h);
      if (!(await titleLogo(x, g, W / 2, H * 0.1, W * 0.86, H * 0.15))) {
      const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Impact, sans-serif`, sz = fit(x, t, W * 0.86, H * 0.09, f);
      x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = sz * 0.2; x.strokeStyle = '#1b1b4f'; x.strokeText(t, W / 2, H * 0.1); x.fillStyle = '#e8233a'; x.fillText(t, W / 2, H * 0.1);
      }
      const bd = x.createLinearGradient(0, H * 0.8, 0, H); bd.addColorStop(0, '#1d2563'); bd.addColorStop(1, '#0c0f2c'); x.fillStyle = bd; x.fillRect(0, H * 0.8, W, H * 0.2);
      x.fillStyle = '#2a6fd8'; x.font = `900 ${H * 0.035}px Arial`; x.textAlign = 'left'; x.fillText('SEGA', W * 0.06, H * 0.832);
      const gt = 'GAME GEAR', gf = s2 => `italic 900 ${s2}px "Arial Black", Arial, sans-serif`, gs = fit(x, gt, W * 0.66, H * 0.075, gf); if (!drawLogo(x, 'gamegear', W * 0.39, H * 0.865, W * 0.66, H * 0.075)) { x.font = gf(gs); x.fillStyle = '#fff'; x.fillText(gt, W * 0.06, H * 0.885); }
      x.font = `700 ${H * 0.018}px Arial`; x.fillText('PORTABLE VIDEO GAME SYSTEM', W * 0.06, H * 0.935);
      const sx = W * 0.86, sy = H * 0.89, sr = W * 0.09; x.fillStyle = '#d6b14a'; x.beginPath(); for (let k = 0; k < 32; k++) { const a2 = k / 32 * Math.PI * 2, r = k % 2 ? sr : sr * 0.9; x.lineTo(sx + Math.cos(a2) * r, sy + Math.sin(a2) * r); } x.fill(); x.fillStyle = '#7a2a12'; x.font = `900 ${sr * 0.42}px Arial`; x.textAlign = 'center'; x.fillText('SEGA', sx, sy);
      C.cardboard(x, W, H); return c;
    },
    // the N64's cube N: four blocks, green, red, blue and yellow, as a solid N seen from the corner
    n64Logo(x, cx, cy, s) {
      x.save(); x.translate(cx, cy);
      const blk = (pts, col) => { x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a * s, b * s) : x.moveTo(a * s, b * s)); x.closePath(); x.fillStyle = col; x.fill(); };
      blk([[-0.5, -0.35], [-0.28, -0.5], [-0.28, 0.32], [-0.5, 0.5]], '#1a9a3a');       // left upright
      blk([[-0.28, -0.5], [0.06, -0.26], [0.06, 0.08], [-0.28, -0.16]], '#e1261c');     // the diagonal, upper
      blk([[0.06, -0.26], [0.28, -0.5], [0.28, 0.32], [0.06, 0.08]], '#1d4fc4');        // right upright
      blk([[-0.28, -0.16], [0.06, 0.08], [0.06, 0.5], [-0.28, 0.32]], '#f4c20d');      // the diagonal, lower
      x.restore();
    },
    // the N64 box (US, 7" x 4 7/8" x 1 1/4", from your photos, docs/reference/consoles/n64): the scan, or the design they share -
    // the art across the front with the title, the orange corner at the top right with NINTENDO64, the cube N and "Only For",
    // and the rating box at the bottom right
    async n64Box(g, W, H) {
      const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 100, im = await img(g.art.front);
      if (im) { S.drawCover(x, im, 0, 0, W, H); C.cardboard(x, W, H); return c; }
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#3f7fd8'); gr.addColorStop(1, '#a9cbef'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      x.fillStyle = '#f3a51c'; x.beginPath(); x.moveTo(W * 0.72, 0); x.lineTo(W, 0); x.lineTo(W, H * 0.5); x.quadraticCurveTo(W * 0.84, H * 0.22, W * 0.72, 0); x.fill();
      x.fillStyle = '#111'; x.font = `800 ${H * 0.045}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('NINTENDO64', W * 0.9, H * 0.07);
      C.n64Logo(x, W * 0.9, H * 0.19, H * 0.16);
      x.fillStyle = '#d6201b'; x.font = `italic 700 ${H * 0.05}px "Brush Script MT", "Segoe Script", cursive`; x.fillText('Only For', W * 0.9, H * 0.33);
      if (!(await titleLogo(x, g, W * 0.06, H * 0.73, W * 0.62, H * 0.2, 'left'))) {
      const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Impact, sans-serif`, sz = fit(x, t, W * 0.62, H * 0.16, f);
      x.font = f(sz); x.textAlign = 'left'; x.lineJoin = 'round'; x.lineWidth = sz * 0.2; x.strokeStyle = '#7a1a10'; x.strokeText(t, W * 0.06, H * 0.78); x.fillStyle = '#ffd22e'; x.fillText(t, W * 0.06, H * 0.78);
      }
      x.fillStyle = '#fff'; x.fillRect(W * 0.87, H * 0.72, W * 0.09, H * 0.2); x.fillStyle = '#111'; x.fillRect(W * 0.88, H * 0.74, W * 0.07, H * 0.13); x.fillStyle = '#fff'; x.font = `900 ${H * 0.08}px Arial`; x.textAlign = 'center'; x.fillText('E', W * 0.915, H * 0.81);
      C.cardboard(x, W, H); return c;
    },
    // a standard DVD case (PS2 and GameCube; inside, the GameCube's hub holds a 3" disc instead of a 5" one - CON.disc, mm):
    // black plastic, rounded corners, the cover under a clear sleeve. With no cover, each console's US insert: PS2 - the black
    // band across the top with the PlayStation 2 wordmark; GameCube - the band with the cube and NINTENDO GAMECUBE
    async dvdCase(g, W, H) {
      const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 100, im = await img(g.art.front), e = u * 2.2, gc = g.console === 'gamecube';
      x.fillStyle = '#111214'; x.beginPath(); x.roundRect(0, 0, W, H, u * 2.5); x.fill();
      const I = { x: e, y: e, w: W - 2 * e, h: H - 2 * e };
      if (im) S.drawCover(x, im, I.x, I.y, I.w, I.h);
      else {
        const gr = x.createLinearGradient(0, I.y, 0, I.y + I.h); gr.addColorStop(0, gc ? '#5b48b8' : '#2b4fae'); gr.addColorStop(1, gc ? '#1f1650' : '#0c1a45'); x.fillStyle = gr; x.fillRect(I.x, I.y, I.w, I.h);
        const bh = I.h * 0.075;
        if (gc) {
          // the US GameCube insert: the black band across the top with the cube and NINTENDO / GAMECUBE in the middle, the blue
          // ONLY FOR corner at the top left, the seal at the foot on the left and Nintendo in red on the right
          const gh = I.h * 0.085; x.fillStyle = '#0b0b0d'; x.fillRect(I.x, I.y, I.w, gh);
          x.strokeStyle = '#9aa0aa'; x.lineWidth = gh * 0.03; x.beginPath(); x.moveTo(I.x, I.y + gh); x.quadraticCurveTo(I.x + I.w / 2, I.y + gh * 1.25, I.x + I.w, I.y + gh * 0.9); x.stroke();
          const cs = gh * 0.62, cx = I.x + I.w * 0.38, cy = I.y + gh * 0.5;
          if (!drawLogo(x, 'gamecube', I.x + I.w * 0.53, cy, I.w * 0.56, gh * 0.72)) {
          x.fillStyle = '#6c5fc7'; x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * cs / 2, cy + Math.sin(a) * cs / 2); } x.closePath(); x.fill();
          x.fillStyle = '#0b0b0d'; x.fillRect(cx - cs * 0.16, cy - cs * 0.16, cs * 0.32, cs * 0.32);
          x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
          x.font = `700 ${gh * 0.2}px Arial`; if ('letterSpacing' in x) x.letterSpacing = `${gh * 0.06}px`; x.fillText('NINTENDO', cx + cs * 0.75, cy - gh * 0.04); if ('letterSpacing' in x) x.letterSpacing = '0px';
          x.font = `900 ${gh * 0.33}px Arial`; x.fillText('GAMECUBE', cx + cs * 0.72, cy + gh * 0.3);
          }
          x.fillStyle = '#2f5fb8'; x.beginPath(); x.moveTo(I.x, I.y); x.lineTo(I.x + gh * 1.4, I.y); x.lineTo(I.x, I.y + gh * 1.4); x.closePath(); x.fill();
          x.save(); x.translate(I.x + gh * 0.42, I.y + gh * 0.42); x.rotate(-Math.PI / 4); x.fillStyle = '#fff'; x.font = `800 ${gh * 0.16}px Arial`; x.textAlign = 'center'; x.fillText('ONLY', 0, -gh * 0.02); x.fillText('FOR', 0, gh * 0.16); x.restore();
          x.fillStyle = '#f2e8c8'; x.beginPath(); x.ellipse(I.x + I.w * 0.08, I.y + I.h * 0.95, I.w * 0.045, I.h * 0.028, 0, 0, 7); x.fill();
          x.fillStyle = '#8a6d2a'; x.font = `700 ${I.h * 0.009}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Official', I.x + I.w * 0.08, I.y + I.h * 0.94); x.fillText('Nintendo', I.x + I.w * 0.08, I.y + I.h * 0.951); x.fillText('Seal', I.x + I.w * 0.08, I.y + I.h * 0.962);
          x.fillStyle = '#e60012'; x.beginPath(); x.roundRect(I.x + I.w * 0.78, I.y + I.h * 0.935, I.w * 0.17, I.h * 0.03, I.h * 0.015); x.fill();
          x.fillStyle = '#fff'; x.font = `700 ${I.h * 0.018}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Nintendo', I.x + I.w * 0.865, I.y + I.h * 0.951);
        } else {
          x.fillStyle = '#000'; x.fillRect(I.x, I.y, I.w, bh);
          x.fillStyle = '#fff'; x.font = `italic 700 ${bh * 0.5}px Arial`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('PlayStation', I.x + I.w * 0.05, I.y + bh / 2);
          const pw = x.measureText('PlayStation').width; x.font = `700 ${bh * 0.62}px Arial`; x.fillText('2', I.x + I.w * 0.05 + pw + bh * 0.12, I.y + bh / 2);
        }
        if (!(await titleLogo(x, g, W / 2, I.y + I.h * 0.5, I.w * 0.86, I.h * 0.22))) {
        const t = g.title.toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Arial, sans-serif`, sz = fit(x, t, I.w * 0.86, I.h * 0.07, f);
        x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(t, W / 2, I.y + I.h * 0.5);
        }
      }
      const sh = x.createLinearGradient(0, 0, W, H); sh.addColorStop(0, '#ffffff24'); sh.addColorStop(0.3, '#ffffff06'); sh.addColorStop(0.7, '#ffffff00'); sh.addColorStop(1, '#ffffff12'); x.fillStyle = sh; x.fillRect(I.x, I.y, I.w, I.h);
      x.strokeStyle = '#ffffff2a'; x.lineWidth = u * 0.3; x.strokeRect(I.x, I.y, I.w, I.h);
      return c;
    },
    // PlayStation (and US Dreamcast) games come in a standard CD jewel case - the same case the CD player shelves, drawn by the
    // same code (shelf.js: the case picture, the cover in its window, the lid's highlights)
    async jewelCase(g, W, H) {
      const cc = S.cdCaseArt ? await S.cdCaseArt(g.art.front || null, { title: g.title, artist: g.publisher || CON[g.console].label }) : null;
      if (!cc) return null;
      const c = S.newCanvas(W, H); c.getContext('2d').drawImage(cc, 0, 0, W, H); return c;
    },
    // the box front: the case or box drawn for its console, or the scan, else a plain card
    async front(g, W, H) {
      await logosReady;
      if (g.console === 'ps1' || g.console === 'dreamcast' || (g.console === 'saturn' && C.isJp(g))) { const jc = await C.jewelCase(g, W, H); if (jc) return jc; }
      if (g.console === 'ps2' || g.console === 'gamecube') return C.dvdCase(g, W, H);
      if (g.console === 'n64') return C.n64Box(g, W, H);
      if (g.console === 'gamegear') return C.ggBox(g, W, H);
      if (g.console === 'gb' || g.console === 'gba' || g.console === 'virtualboy') return C.gbBox(g, W, H);
      if (g.console === 'ds' || g.console === '3ds') return C.dsCase(g, W, H);
      if (g.console === 'genesis' || g.console === '32x' || g.console === 'sms') return C.genesisCase(g, W, H);
      if (g.console === 'snes') return C.snesBox(g, W, H);
      if (g.console === 'saturn' || g.console === 'segacd') return C.saturnCase(g, W, H);
      if (g.console === 'nes') return C.nesBox(g, W, H);
      const c = S.newCanvas(W, H), x = c.getContext('2d'), F = CON[g.console] || CON.ps1, im = await img(g.art.front);
      if (im) { S.drawCover(x, im, 0, 0, W, H); return c; }
      x.fillStyle = F.spine[0]; x.fillRect(0, 0, W, H); x.fillStyle = F.spine[1]; x.textAlign = 'center'; x.textBaseline = 'middle';
      const sz = fit(x, g.title, W * 0.86, H * 0.08, s => `800 ${s}px Arial, sans-serif`); x.font = `800 ${sz}px Arial, sans-serif`; x.fillText(g.title, W / 2, H * 0.45);
      x.font = `600 ${H * 0.04}px Arial`; x.fillText(F.label, W / 2, H * 0.9); return c;
    },
    async shelves() {
      const sh = $('#shelf'), games = await C.list();
      const old = sh.hidden ? null : sh.querySelector('.con-shelves'), keepTop = old ? old.scrollTop : 0, keepQ = old && sh.querySelector('.arc-search') ? sh.querySelector('.arc-search').value : '';
      const body = el('div', { class: 'shelf-body arc-shelves con-shelves' }), tabs = el('div', { class: 'arc-tabs' });
      const close = () => { C.unpop(); sh.hidden = true; sh.replaceChildren(); window.removeEventListener('keydown', esc); };
      const esc = e => { if (e.key === 'Escape' && !sh.querySelector('.pv-ov') && $('#modal').hidden) close(); };
      window.addEventListener('keydown', esc);
      const q = el('input', { class: 'arc-search', placeholder: 'Search games…', value: keepQ, oninput: () => draw() });
      const status = el('span', {}), artStatus = el('span', {});
      const artBtn = el('button', { title: 'Find the pictures your games don\'t have yet: box, cartridge or disc, title screen and screenshot. On ScreenScraper, then in the LaunchBox Games Database', onclick: () => C.getArt() }, 'Get art…');
      const vidBtn = el('button', { title: 'Find a small gameplay video for every game that has none: on ScreenScraper, then on YouTube', onclick: () => C.videos() }, 'Get videos…');
      const top = el('div', { class: 'shelf-top con-top' }, el('h2', {}, 'Console shelves'), tabs, el('div', { class: 'spacer' }), el('span', { class: 'con-status note' }, artStatus, status), q,
        el('button', { onclick: () => C.add('files') }, 'Add music…'), el('button', { onclick: () => C.add('folder') }, 'Add folder…'),
        el('button', { title: 'Find game music on Modland, vgmrips, Zophar and other sites, and download it onto the shelves', onclick: () => C.downloader() }, 'Download music…'),
        el('button', { title: 'Look at your music again, for when files have changed: new sets in your folders are added, every set on the shelf has its tracks read again, and sets whose files have gone are taken off. Pictures and your edits are kept.', onclick: async e => {
          const b = e.currentTarget; b.disabled = true; status.textContent = 'Rescanning…';
          try { const r = await window.api.conRescan(); S.toast(`Library rescanned: ${r.added} new${r.restored ? ` (${r.restored} with ${r.restored === 1 ? 'its' : 'their'} pictures and edits from before)` : ''}, ${r.changed} updated${r.merged ? `, ${r.merged} CD audio set${r.merged === 1 ? '' : 's'} joined to ${r.merged === 1 ? 'its game' : 'their games'}` : ''}${r.removed - (r.merged || 0) > 0 ? `, ${r.removed - (r.merged || 0)} gone` : ''}`); } catch (x) { S.toast(x.message); }
          C.shelves();
        } }, 'Rescan library'),
        artBtn, vidBtn,
        el('button', { class: 'danger', onclick: async () => {
          if (!games.length || !confirm(`Remove ALL ${games.length} game${games.length === 1 ? '' : 's'} from the console shelves?\n(Your music files are not touched, and Digi-Deck remembers each game's pictures, clips and edits: add the same games again and they come back.)`)) return;
          await window.api.conRemoveAll(); C.shelves();
        } }, 'Clear shelf'),
        el('button', { onclick: close }, 'Close'));
      sh.replaceChildren(top, body); sh.hidden = false;
      C._status = status; C._artStatus = artStatus; C._games = games;
      const draw = async () => {
        const t = q.value.trim().toLowerCase(), list = games.filter(g => !t || `${g.title} ${g.publisher || ''} ${g.artist || ''}`.toLowerCase().includes(t));
        body.replaceChildren(); tabs.replaceChildren();
        if (!games.length) { body.append(el('div', { class: 'shelf-empty' }, 'No games yet. Add your game music with "Add music…" or "Add folder…".', el('br'),
          el('small', {}, 'NSF and NSFe (NES), SPC (Super NES), VGM / VGZ (Genesis, Master System, Game Gear), GBS (Game Boy), PSF / PSF2 (PlayStation), SSF (Saturn), DSF (Dreamcast), USF (N64), GSF (Game Boy Advance), 2SF (DS), and streamed music (GameCube, 3DS, PS2) - loose, in folders, or in .zip, .rar, .rsn and .7z archives.'))); return; }
        for (const con of ORDER) {
          const gs = list.filter(g => g.console === con); if (!gs.length) continue;
          const F = CON[con], sec = el('section', { class: 'arc-shelf con-shelf', id: 'con-sec-' + con });
          tabs.append(el('button', { class: 'arc-tab', onclick: () => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, F.short));
          sec.append(el('div', { class: 'shelf-label' }, LOGO[con] ? el('img', { class: 'shelf-logo' + (/^(gb|gbc|sms)$/.test(con) ? ' ink-dark' : ''), src: LOGO[con], alt: F.label, title: F.label, draggable: 'false' }) : F.label, el('small', {}, `${gs.length} game${gs.length === 1 ? '' : 's'}`)));
          const row = el('div', { class: 'arc-row con-row' }); sec.append(row); body.append(sec);
          for (const g of gs) row.append(await C.item(g, close));
        }
      };
      await draw();
      if (keepTop) body.scrollTop = keepTop;
    },
    // one game on the shelf, spine out, at its case's real height and thickness (1 mm = 0.9 px)
    async item(g, close) {
      const F = C.boxOf(g), k = 0.9, w = Math.max(9, F.box[2] * k), h = (F.stand === 'end' ? Math.max(F.box[0], F.box[1]) : F.box[1]) * k;   // boxes that stand on end show their long side
      const c = S.lazyCanvas(w, h, () => C.spine(g, Math.round(w * 2), Math.round(h * 2)));      // (drawn when it comes into view)
      const it = el('div', { class: 'arc-spine arc-item con-item', title: `${g.title}\n${[g.publisher, g.year].filter(Boolean).join(' ')}\n${g.tracks.length} track${g.tracks.length === 1 ? '' : 's'}${g.exists ? '' : '\n(file missing)'}` }, c);
      if (!g.exists) it.classList.add('missing');
      it.dataset.id = g.id; it._redraw = () => it.replaceChildren(S.lazyCanvas(w, h, () => C.spine(g, Math.round(w * 2), Math.round(h * 2))));      // (when a picture for it comes)
      it.onclick = () => { C.unpop(); C.info(g, it, close); };
      it.oncontextmenu = e => { e.preventDefault(); C.unpop(); C.edit(g); };
      it.onmouseenter = () => C.pop(g, it); it.onmouseleave = () => C.unpop();
      return it;
    },
    // the magnifier: a bigger copy of the spine, redrawn at the bigger size
    async pop(g, it) {
      C.unpop(); const tok = ++C._popTok, node = it.querySelector('canvas'); if (!node) return; const r = node.getBoundingClientRect(); if (!r.width) return;
      const sc = Math.max(1.4, Math.min(2.8, (innerHeight - 120) / r.height)), pw = Math.round(r.width * sc), ph = Math.round(r.height * sc);
      const c = await C.spine(g, pw * 2, ph * 2); if (tok !== C._popTok || !it.isConnected || !it.matches(':hover')) return;
      c.className = 'spine-pop'; Object.assign(c.style, { width: pw + 'px', height: ph + 'px', zIndex: 60, left: Math.max(4, Math.min(innerWidth - pw - 4, r.left + r.width / 2 - pw / 2)) + 'px', top: Math.max(66, Math.min(r.bottom - ph, innerHeight - ph - 8)) + 'px' });
      document.body.append(c); C._pop = c;
    },
    _popTok: 0,
    unpop() { C._popTok++; if (C._pop) { C._pop.remove(); C._pop = null; } },
    // clicking a game: its box (front / back / cart / disc), what it is, its tracks, and Play / Edit / Remove
    async info(g, it, closeShelf) {
      const sh = $('#shelf'), F = C.boxOf(g);
      const close = () => { ov.remove(); window.removeEventListener('keydown', onKey, true); };
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
      const views = [['Box front', (w, h) => C.front(g, w, h), F.box[0] / F.box[1]]];
      if (g.art.back) views.push(['Box back', async (w, h) => { const c = S.newCanvas(w, h); S.drawCover(c.getContext('2d'), await img(g.art.back), 0, 0, w, h); return c; }, F.box[0] / F.box[1]]);
      for (const [slot, name] of [['cart', 'Cartridge'], ['disc', 'Disc']]) if (g.art[slot]) views.push([name, async (w, h) => { const im = await img(g.art[slot]), c = S.newCanvas(w, h), s = Math.min(w / im.width, h / im.height); c.getContext('2d').drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); return c; }, null]);
      const art = el('div', { class: 'pv-art free' }); let vi = 0, tok = 0;
      const show = async () => {
        const t = ++tok, [, fn, asp0] = views[vi], asp = asp0 || 1;
        const maxW = Math.min(innerWidth * 0.42, 520), maxH = Math.min(innerHeight * 0.7, 560), w = Math.min(maxW, maxH * asp), h = w / asp;
        const c = await fn(Math.round(w * 2), Math.round(h * 2)); if (t !== tok) return;
        c.classList.add('pv-img'); c.style.width = Math.round(w) + 'px'; c.style.height = Math.round(h) + 'px'; art.replaceChildren(c);
        if (flip) flip.textContent = 'Show ' + views[(vi + 1) % views.length][0].toLowerCase();
      };
      const flip = views.length > 1 ? el('button', { onclick: () => { vi = (vi + 1) % views.length; show(); } }) : null;
      const playIt = i => { close(); if (closeShelf) closeShelf(); const go = () => S.app.stage && S.app.stage.plug && S.app.stage.plug(g, i); if (S.app.mode !== 'console') S.app.setMode('console').then(go); else go(); };
      const tl = el('ol', { class: 'con-tracks' }, ...g.tracks.map((t, i) => el('li', { title: 'Play this track', style: { cursor: 'pointer' }, onclick: () => playIt(i) }, el('span', {}, t.title), el('small', {}, fmtLen(t.length)))));
      const ov = el('div', { class: 'pv-ov', onclick: e => { if (e.target === ov) close(); } },
        el('div', { class: 'pv-card' }, art,
          el('div', { class: 'pv-info' },
            el('h3', {}, g.title), el('div', { class: 'pv-artist' }, [g.publisher, g.year].filter(Boolean).join(' · ')),
            el('div', { class: 'note' }, [F.label, F.media, g.artist ? 'Music: ' + g.artist : ''].filter(Boolean).join(' · ')),
            el('div', { class: 'note' }, (g.path || '').split(/[\\/]/).pop() + (g.inner ? ' › ' + g.inner : '')),
            g.exists ? null : el('div', { class: 'note', style: { color: '#ff8a7a' } }, 'The file is missing: ' + g.path),
            el('div', { class: 'note' }, `${g.tracks.length} track${g.tracks.length === 1 ? '' : 's'}`), tl,
            el('div', { class: 'pv-btns' },
              el('button', { class: 'primary', disabled: !g.exists, onclick: () => playIt(0) }, '▶  Play'),
              el('button', { onclick: () => { close(); C.edit(g); } }, '✎  Edit info'),
              el('button', { onclick: async () => {
                try { const r = await window.api.conFetchArt([g.id], true); S.toast(r.found ? `Box art updated (${r.screenscraper ? 'ScreenScraper' : ''}${r.screenscraper && r.launchbox ? ' and ' : ''}${r.launchbox ? 'LaunchBox' : ''})` : 'Not found on ScreenScraper or in the LaunchBox database - check the name in Edit info'); } catch (e) { S.toast(e.message); }
                close(); C.shelves();
              } }, 'Find box art'),
              flip,
              el('button', { class: 'danger', onclick: async () => { if (!confirm(`Remove "${g.title}" from the console shelves?\n(The music files are not touched.)`)) return; await window.api.conRemove(g.id); close(); C.shelves(); } }, 'Remove'),
              el('button', { onclick: close }, 'Close')))));
      window.addEventListener('keydown', onKey, true);
      sh.append(ov); show();
    },
    // Adjust: the picture in a frame of the slot's shape - dragged to move it, the wheel or the slider to zoom, turned a quarter at a
    // time - over guides (the middle, thirds, a margin, and for a disc its edge and hole); Use saves what's in the frame as a new picture
    // prev: the settings it was last left at ({ z, x, y, rot }, x and y as fractions of the frame's width), when file is the
    // original that picture was made from. Resolves to { file, from, adj } (from: the picture the settings apply to), or null
    adjust(file, slot, F, aspect, prev = null) {
      return new Promise(async resolve => {
        let from = file, unwarped = false;
        let im = await S.loadImage(file).catch(() => null); if (!im) { S.toast('Could not open that picture'); return resolve(null); }
        const asp = aspect ? aspect : slot === 'disc' ? 1 : slot === 'spine' ? F.box[2] / (F.stand === 'end' ? Math.max(F.box[0], F.box[1]) : F.box[1]) : slot === 'front' || slot === 'back' ? F.box[0] / F.box[1] : slot === 'title' || slot === 'shot' ? 4 / 3 : im.width / im.height;
        const VH = 460, VW = Math.round(Math.min(640, VH * asp)), vh = Math.round(VW / asp), cv = el('canvas', { width: VW * 2, height: vh * 2, style: { width: VW + 'px', height: vh + 'px', cursor: 'grab', background: '#111', borderRadius: '4px' } }), x = cv.getContext('2d');
        // rot: degrees, as in every other Adjust (the slider, or the ⟲ ⟳ buttons: 0.1° a click, 1° with Shift, held to repeat)
        let rot = 0, zoom = 1, ox = 0, oy = 0, guides = true;
        if (prev) { rot = +prev.rot || 0; zoom = +prev.z || 1; ox = (+prev.x || 0) * cv.width; oy = (+prev.y || 0) * cv.width; }
        const dims = () => Math.round(Math.abs(rot) / 90) % 2 ? [im.height, im.width] : [im.width, im.height];
        const fill = () => { const [w, h] = dims(); return Math.max(cv.width / w, cv.height / h); };
        const draw = (c = x, W = cv.width, H = cv.height, lines = guides) => {
          const k = fill() * zoom * (W / cv.width); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.save(); c.translate(W / 2 + ox * W / cv.width, H / 2 + oy * W / cv.width); c.rotate(rot * Math.PI / 180); c.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k); c.restore();
          if (!lines) return;
          c.save(); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.55)'; c.setLineDash([8, 6]);
          for (const f of [1 / 3, 2 / 3]) { c.beginPath(); c.moveTo(W * f, 0); c.lineTo(W * f, H); c.moveTo(0, H * f); c.lineTo(W, H * f); c.stroke(); }
          c.strokeStyle = 'rgba(255,210,80,.8)'; c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
          c.setLineDash([]); c.strokeStyle = 'rgba(80,200,255,.85)'; const m = Math.min(W, H) * 0.05; c.strokeRect(m, m, W - 2 * m, H - 2 * m);
          if (slot === 'disc') { c.strokeStyle = 'rgba(255,90,90,.9)'; c.beginPath(); c.arc(W / 2, H / 2, W / 2 - 2, 0, 7); c.stroke(); c.beginPath(); c.arc(W / 2, H / 2, W * 0.1, 0, 7); c.stroke(); c.beginPath(); c.arc(W / 2, H / 2, W * 0.19, 0, 7); c.stroke(); }
          c.restore();
        };
        // (the zoom slider starts in the middle - as far out as in: 1/8 to 8 times, on a log scale)
        const ZR = 8, zs = el('input', { type: 'range', min: -1, max: 1, step: 0.001, value: 0, style: { flex: 1 }, oninput: e => { zoom = Math.pow(ZR, +e.target.value); draw(); } }), setZ = z => { zoom = S.clamp(z, 1 / ZR, ZR); zs.value = Math.log(zoom) / Math.log(ZR); };
        const rotVal = el('span', { class: 'note', style: { minWidth: '52px' } }, '0°');
        const rotIn = el('input', { type: 'range', min: -180, max: 180, step: 0.1, value: 0, style: { flex: 1 }, oninput: e => { rot = +e.target.value; rotVal.textContent = rot.toFixed(1) + '°'; draw(); } });
        const setRot = r => { r = ((r + 180) % 360 + 360) % 360 - 180; rot = Math.round(r * 10) / 10; rotIn.value = rot; rotVal.textContent = rot.toFixed(1) + '°'; draw(); };
        const hold = (label, dir, tip) => {      // click: 0.1°, Shift-click: 1°, hold to repeat - as in the other players' Adjust
          const b = el('button', { class: 'nb', title: tip + ' (Shift = 1°)' }, label); let t = null, iv = null;
          const stop = () => { clearTimeout(t); clearInterval(iv); t = iv = null; };
          b.onpointerdown = e => { e.preventDefault(); const st = dir * (e.shiftKey ? 1 : 0.1); setRot(rot + st); t = setTimeout(() => { iv = setInterval(() => setRot(rot + st), 50); }, 380); };
          b.onpointerup = b.onpointerleave = b.onpointercancel = stop; return b;
        };
        let drag = null;
        cv.onpointerdown = e => { drag = [e.clientX, e.clientY, ox, oy]; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; };
        cv.onpointermove = e => { if (!drag) return; ox = drag[2] + (e.clientX - drag[0]) * 2; oy = drag[3] + (e.clientY - drag[1]) * 2; draw(); };
        cv.onpointerup = () => { drag = null; cv.style.cursor = 'grab'; };
        cv.onwheel = e => { e.preventDefault(); setZ(zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06)); draw(); };
        let dlg, done = false; const finish = v => { if (done) return; done = true; dlg.close(); resolve(v); };
        const use = async () => {
          const W = Math.round(asp >= 1 ? 1600 : 1600 * asp), H = Math.round(W / asp), out = el('canvas', { width: W, height: H }); draw(out.getContext('2d'), W, H, false);
          if (slot === 'disc') { const c = out.getContext('2d'); c.globalCompositeOperation = 'destination-in'; c.beginPath(); c.arc(W / 2, H / 2, W / 2, 0, 7); c.fill(); }
          try {
            // an unwarped photo is what the settings now apply to: it's kept as the original instead of the photo it came from
            if (unwarped) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); from = await window.api.webSaveImage(c.toDataURL('image/png')); }
            finish({ file: await window.api.webSaveImage(out.toDataURL('image/png')), from, adj: { z: zoom, x: ox / cv.width, y: oy / cv.width, rot } });
          } catch (e) { S.toast('Could not save it: ' + e.message); }
        };
        dlg = S.modal('Adjust the picture', [el('div', { class: 'con-adjust' }, cv,
          el('div', { class: 'con-row2', style: { alignItems: 'center', gap: '8px', marginTop: '8px' } }, el('span', { class: 'note' }, 'Zoom'), zs,
            el('button', { title: 'A quarter turn left', onclick: () => setRot(rot - 90) }, '↺ 90°'), el('button', { title: 'A quarter turn right', onclick: () => setRot(rot + 90) }, '↻ 90°'),
            el('button', { title: 'The whole picture in the frame', onclick: () => { const [w, h] = dims(); setZ(Math.min(cv.width / w, cv.height / h) / fill()); ox = oy = 0; draw(); } }, 'Fit'),
            el('button', { title: 'Fill the frame', onclick: () => { setZ(1); ox = oy = 0; draw(); } }, 'Fill'),
            // a photo taken at an angle: its corners lined up first, then adjusted as usual
            S.unwarp ? el('button', { title: 'A photo taken at an angle: drag its four corners onto the corners of the box, label or disc, and it comes out flat and square-on - then adjust it as usual', onclick: async () => {
              const r = await S.unwarp.editor(im.src === undefined ? im : /^data:/.test(im.src) ? im.src : file); if (!r) return;          // (once unwarped, it's a canvas: gone on from there)
              im = r; unwarped = true; setRot(0); setZ(1); ox = oy = 0; draw(); } }, 'Unwarp…') : null,
            el('label', { class: 'note' }, el('input', { type: 'checkbox', checked: true, onchange: e => { guides = e.target.checked; draw(); } }), ' Guides')),
          el('div', { class: 'con-row2', style: { alignItems: 'center', gap: '8px', marginTop: '6px' } }, el('span', { class: 'note' }, 'Rotate'), rotIn, hold('⟲', -1, 'Rotate left 0.1°'), hold('⟳', 1, 'Rotate right 0.1°'), rotVal,
            el('button', { onclick: () => { setRot(0); setZ(1); ox = oy = 0; draw(); } }, 'Reset')),
          el('div', { class: 'note' }, 'Drag to move, scroll to zoom. Yellow: the middle; blue: keep words inside it' + (slot === 'disc' ? '; red: the disc\'s edge and hole' : '') + '.'))],
          [el('button', { onclick: () => finish(null) }, 'Cancel'), el('button', { class: 'primary', onclick: use }, 'Use')], { onClose: () => { if (!done) { done = true; resolve(null); } } });
        setZ(zoom); setRot(rot); draw();
      });
    },
    // a cartridge in another colour (Edit info): its shell's parts recoloured - the label and anything printed left alone.
    // 'clear:#rrggbb' is see-through plastic of that colour
    CART_CONSOLES: new Set(['nes', 'snes', 'n64', 'gb', 'gba', 'virtualboy', 'sms', 'genesis', '32x', 'gamegear', 'ds', '3ds']),
    CART_COLOURS: [['', 'As the console\'s own'], ['#8f9094', 'Grey'], ['#55565c', 'Dark grey'], ['#1c1c1f', 'Black'], ['#e8e8ea', 'White'], ['#c9a64a', 'Gold'],
      ['#b0202a', 'Red'], ['#1f5fc4', 'Blue'], ['#2e8b3a', 'Green'], ['#e0c020', 'Yellow'], ['#e07020', 'Orange'], ['#6a3fa0', 'Purple'],
      ['clear:#d8dde0', 'Clear'], ['clear:#2c2c30', 'Smoke (clear black)'], ['clear:#3a7fd0', 'Clear blue'], ['clear:#d03a3a', 'Clear red'], ['clear:#40b050', 'Clear green'],
      ['metal:#d4aa2c', 'Metallic gold'], ['metal:#c4c8d0', 'Metallic silver'], ['metal:#b27a32', 'Metallic bronze'], ['metal:#c05c34', 'Metallic copper'], ['metal:#e0a89a', 'Metallic rose gold'],
      ['metal:#4a4e56', 'Gunmetal'], ['metal:#2a5cc8', 'Metallic blue'], ['metal:#b8202c', 'Metallic red'], ['metal:#2a8a48', 'Metallic green'], ['metal:#7a3cb0', 'Metallic purple']],
    // a soft studio to reflect in, for metallic cartridges (the scenes have no surroundings of their own): a bright ceiling, two
    // light boxes, a dark floor - painted once into a small panorama
    studioEnv(T) {
      if (C._env) return C._env;
      const c = S.newCanvas(512, 256), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#e4e7ec'); g.addColorStop(0.5, '#a9aeb8'); g.addColorStop(0.65, '#6a6f78'); g.addColorStop(1, '#3a3d44');
      x.fillStyle = g; x.fillRect(0, 0, 512, 256);
      x.fillStyle = 'rgba(255,255,255,.95)'; x.fillRect(70, 40, 90, 70); x.fillRect(330, 52, 120, 46); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(0, 118, 512, 6);
      const t = new T.CanvasTexture(c); t.mapping = T.EquirectangularReflectionMapping; if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace; else t.encoding = T.sRGBEncoding;
      return (C._env = t);
    },
    tintCart(d, g) {
      const c = d && d.cart; if (!c) return; const T = S.C3D.T, v = g && g.cartColor;
      c.traverse(o => {
        if (!o.isMesh || !o.material) return; const m0 = o.userData.mat0 || (o.userData.mat0 = o.material);
        const label = m0.polygonOffset || (m0.map && m0.map.isCanvasTexture) || m0.transparent && !o.userData.tinted;
        if (label) return;
        if (!v) { o.material = m0; o.userData.tinted = false; return; }
        const clear = v.startsWith('clear:'), metal = v.startsWith('metal:'), col = new T.Color(v.replace(/^(clear|metal):/, '')), m = new T.MeshStandardMaterial({ color: col, roughness: clear ? 0.18 : metal ? 0.28 : (m0.roughness != null ? m0.roughness : 0.6), metalness: metal ? 0.9 : 0, side: m0.side,
          transparent: clear, opacity: clear ? 0.62 : 1, depthWrite: !clear, envMap: metal ? C.studioEnv(T) : null, envMapIntensity: metal ? 1.15 : 1 });
        o.material = m; o.userData.tinted = true;
      });
      d.dirty = true;
    },
    // Edit info: the name (as it goes on labels and spines), year, publisher, which console, and each picture
    async edit(g) {
      const cur = { ...g, art: { ...g.art }, orig: { ...(g.orig || {}) }, adj: { ...(g.adj || {}) } };
      // pictures are saved the moment they're set (Use, Choose…, Clear): whichever way this closes, the console and shelves show them
      let changed = false;
      const name = el('input', { value: g.title, style: { width: '100%' } }), year = el('input', { value: g.year || '', style: { width: '6em' } }), pub = el('input', { value: g.publisher || '', style: { width: '100%' } });
      const con = el('select', {}, ...ORDER.map(k => el('option', { value: k, selected: k === g.console }, CON[k].label)));
      const jp = el('select', { title: 'A Japanese release: a Saturn game then comes in a CD jewel case' }, ...[['auto', 'From its name'], ['yes', 'Japanese'], ['no', 'Not Japanese']].map(([v, t]) => el('option', { value: v, selected: v === (g.jp === true ? 'yes' : g.jp === false ? 'no' : 'auto') }, t)));
      // the cartridge's colour: one of the usual ones, or any colour
      const cc = el('select', {}, ...C.CART_COLOURS.map(([v, t]) => el('option', { value: v, selected: v === (g.cartColor || '') }, t)), el('option', { value: 'custom', selected: !!g.cartColor && !C.CART_COLOURS.some(([v]) => v === g.cartColor) }, 'Another colour…'));
      const ccPick = el('input', { type: 'color', value: (g.cartColor || '#8f9094').replace(/^(clear|metal):/, ''), title: 'Any colour' }), ccClear = el('label', { class: 'note' }, el('input', { type: 'checkbox', checked: /^clear:/.test(g.cartColor || ''), onchange: e => { if (e.target.checked) ccMetal.firstChild.checked = false; } }), ' see-through');
      const ccMetal = el('label', { class: 'note' }, el('input', { type: 'checkbox', checked: /^metal:/.test(g.cartColor || ''), onchange: e => { if (e.target.checked) ccClear.firstChild.checked = false; } }), ' metallic');
      const ccVal = () => cc.value === 'custom' ? (ccClear.firstChild.checked ? 'clear:' : ccMetal.firstChild.checked ? 'metal:' : '') + ccPick.value : cc.value;
      const ccRow = el('div', { class: 'con-row2', style: { alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, el('span', { class: 'note' }, 'Cartridge colour'), cc, ccPick, ccClear, ccMetal);
      const ccShow = () => { ccRow.hidden = !C.CART_CONSOLES.has(con.value); ccPick.hidden = ccClear.hidden = ccMetal.hidden = cc.value !== 'custom'; };
      cc.onchange = () => { if (cc.value && cc.value !== 'custom') ccPick.value = cc.value.replace(/^(clear|metal):/, ''); ccShow(); };
      const preview = el('div', { class: 'arc-ed-pv' });
      const redraw = async () => {
        const x = { ...cur, title: name.value || g.title, console: con.value, jp: jp.value === 'yes' ? true : jp.value === 'no' ? false : undefined }, F = C.boxOf(x), h = 220;
        // the box's spine and front, and the cartridge label (or disc) as the console shows it
        let lab = null; const mk = (S.DECKS && S.DECKS[C.deckKey(x)] && S.DECKS[C.deckKey(x)].label) || null;
        try { if (mk) { lab = await mk(x, img); } else if (x.art.disc) { const im = await img(x.art.disc); if (im) { lab = document.createElement('canvas'); lab.width = lab.height = 400; const cx = lab.getContext('2d'); cx.beginPath(); cx.arc(200, 200, 198, 0, 7); cx.clip(); cx.drawImage(im, 0, 0, 400, 400); } } } catch {}
        if (lab) { const k = h * 0.62 / lab.height; lab.style.height = Math.round(lab.height * k) + 'px'; lab.style.width = Math.round(lab.width * k) + 'px'; lab.style.alignSelf = 'center'; lab.title = 'Label'; lab.style.borderRadius = '3px'; }
        preview.replaceChildren(await C.spine(x, Math.round(h * F.box[2] / (F.stand === 'end' ? Math.max(F.box[0], F.box[1]) : F.box[1]) * 2), h * 2).then(c => (c.style.height = h + 'px', c)), await C.front(x, Math.round(h * F.box[0] / F.box[1] * 2), h * 2).then(c => (c.style.height = h + 'px', c)), ...(lab ? [lab] : []));
      };
      name.oninput = redraw; con.onchange = () => { redraw(); ccShow(); }; jp.onchange = redraw; ccShow();
      // each picture: from a file (Choose…, or dropped on the row), from the web (Web… searches, or a picture's address is pasted
      // there, or a picture dragged from a browser is dropped on the row), or cleared
      const WHAT = { front: 'box art', back: 'back cover', spine: 'box spine', cart: 'cartridge label', disc: 'disc', title: 'title screen', shot: 'screenshot' };
      const names = {}, thumbs = {};
      const slots = el('div', { class: 'con-slots' }, ...SLOTS.map(([slot, label]) => {
        const name_ = names[slot] = el('small', {}, cur.art[slot] ? cur.art[slot].split(/[\\/]/).pop() : 'none');
        // a small picture of what's in the slot, as in the other players' Edit info
        const thumb = el('div', { class: 'con-thumb' }), showThumb = () => { const p = cur.art[slot]; thumb.replaceChildren(!p ? el('span', {}, '—') : slot === 'video' ? el('span', {}, '▶') : el('img', { src: S.fileUrl(p) + '?t=' + Date.now(), draggable: 'false' })); };
        showThumb(); thumbs[slot] = showThumb;
        const use = async f => { if (!f) return; const p = await window.api.conSetArt(g.id, slot, f); cur.art[slot] = p; if (cur.orig) delete cur.orig[slot]; if (cur.adj) delete cur.adj[slot]; imgCache.delete(p); name_.textContent = f.split(/[\\/]/).pop(); showThumb(); redraw(); changed = true; };
        const row = el('div', { class: 'con-slot', title: 'Drop a picture here - a file, or one dragged from a web page' }, thumb, el('b', {}, label), name_,
          el('button', { onclick: async () => use(await window.api.pickImage(slot === 'video' ? 'video' : undefined)) }, 'Choose…'),
          el('button', { title: slot === 'video' ? 'Find a gameplay clip on the web (the Internet Archive, YouTube…), or paste its address' : 'Search the web for this picture, or paste its web address', onclick: async () => use(slot === 'video' ? await S.webVideo.pick(`${name.value || g.title} ${CON[con.value].label} gameplay`, { con: con.value, game: name.value || g.title }) : await S.webImage.pick(`${name.value || g.title} ${CON[con.value].short || CON[con.value].label} ${WHAT[slot] || ''}`.trim(), { title: `${label} - from the web`, game: name.value || g.title, platform: CON[con.value].label , con: con.value, slot})) }, 'Web…'),
          slot === 'video' ? el('span') : el('button', { title: 'Move, zoom and turn the picture to fit, with guides', onclick: async () => {
            if (!cur.art[slot]) return S.toast('Choose a picture for this first');
            const F = C.boxOf({ ...cur, console: con.value });
            // (a cartridge label: framed to the label's own shape on this console's cartridge)
            const dk = C.deckKey({ ...cur, console: con.value, jp: jp.value === 'yes' ? true : jp.value === 'no' ? false : undefined }); let asp = null; if (slot === 'cart') { const mk = S.DECKS && S.DECKS[dk] && S.DECKS[dk].label; if (mk) { try { const c = await mk({ ...cur, console: con.value, art: { ...cur.art } }, img); const cc = c && (c.split || c); if (cc && cc.width) asp = c.wrap ? cc.width / (cc.height * (1 - c.wrap)) : cc.width / cc.height; } catch {} } }
            // opened on the original picture, where it was last left (when the slot's picture is an earlier Adjust)
            const o = cur.orig && cur.orig[slot], r = await C.adjust(o || cur.art[slot], slot, F, asp, o ? (cur.adj || {})[slot] : null); if (!r) return;
            const p = await window.api.conSetArt(g.id, slot, r.file, { from: r.from, ...r.adj });
            const fresh = (await window.api.conList()).find(x => x.id === g.id); if (fresh) { cur.orig = fresh.orig || {}; cur.adj = fresh.adj || {}; }
            cur.art[slot] = p; imgCache.delete(p); name_.textContent = r.file.split(/[\\/]/).pop(); showThumb(); redraw(); changed = true; } }, 'Adjust…'),
          el('button', { onclick: async () => { await window.api.conSetArt(g.id, slot, null); delete cur.art[slot]; if (cur.orig) delete cur.orig[slot]; if (cur.adj) delete cur.adj[slot]; name_.textContent = 'none'; showThumb(); redraw(); changed = true; } }, 'Clear'));
        row.dataset.slot = slot; S.webImage.dropTarget(row, use); return row;
      }));
      // only the pictures this console's game has: a disc game (in a jewel, long or DVD case) has no cartridge label, and its spine
      // comes from the tray card / wraparound cover (the row above), so neither is offered; a cartridge game has no disc
      const DISC = new Set(['ps1', 'ps2', 'saturn', 'segacd', 'dreamcast', 'gamecube']);
      const slotShow = () => { const disc = DISC.has(con.value); for (const r of slots.querySelectorAll('.con-slot[data-slot]')) { const k = r.dataset.slot; r.hidden = disc ? (k === 'cart' || k === 'spine') : k === 'disc'; } };
      slotShow(); con.addEventListener('change', slotShow);
      // one picture of the whole cover: a wraparound (back, spine, front - DVD, clamshell and Sega cases) or a CD tray card (spine,
      // back, spine - jewel and long cases). It is cut into the back, the spine and the front (a wraparound) and those are set.
      const WRAP = new Set(['ds', '3ds', 'gamecube', 'ps2', 'genesis', 'sms', '32x']), TRAY = new Set(['ps1', 'dreamcast', 'segacd', 'saturn']);
      const whole = el('div', { class: 'con-slot con-whole' });
      const drawWhole = () => {
        const c = con.value, kind = WRAP.has(c) ? 'wrap' : TRAY.has(c) ? 'tray' : null; whole.hidden = !kind; if (!kind) return;
        // the parts cut out at the given places (fractions across), the top and bottom left off as given
        const cutWhole = async (im, cuts, top = 0, bot = 0) => {
          const w = im.width, h = im.height, y0 = Math.round(h * top), hh = Math.max(1, Math.round(h * (1 - top - bot)));
          const put = async (slot, a, b) => {
            const sx = a * w, sw = (b - a) * w, cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(sw)); cv.height = hh; cv.getContext('2d').drawImage(im, sx, y0, sw, hh, 0, 0, cv.width, cv.height);
            const tmp = await window.api.artSaveData(cv.toDataURL('image/png'), `${g.id}-${slot}.png`, 'consoles'); const p = await window.api.conSetArt(g.id, slot, tmp); cur.art[slot] = p; imgCache.delete(p); if (thumbs[slot]) thumbs[slot](); if (names[slot]) names[slot].textContent = `from the ${kind === 'wrap' ? 'wraparound' : 'tray card'}`;
          };
          if (kind === 'wrap') { await put('back', 0, cuts[0]); await put('spine', cuts[0], cuts[1]); await put('front', cuts[1], 1); }
          else { await put('spine', 0, cuts[0]); await put('back', cuts[0], cuts[1]); }
          redraw();
        };
        const useWhole = async f => {
          if (!f) return; const im = await img(f); if (!im) return S.toast('That picture couldn\'t be read');
          const F = C.boxOf({ ...cur, console: c }), [W, , D] = F.box, w = im.width, h = im.height, put = async (slot, sx, sw) => {
            const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(sw)); cv.height = h; cv.getContext('2d').drawImage(im, sx, 0, sw, h, 0, 0, cv.width, cv.height);
            const tmp = await window.api.artSaveData(cv.toDataURL('image/png'), `${g.id}-${slot}.png`, 'consoles'); const p = await window.api.conSetArt(g.id, slot, tmp); cur.art[slot] = p; imgCache.delete(p); if (thumbs[slot]) thumbs[slot](); if (names[slot]) names[slot].textContent = `from the ${kind === 'wrap' ? 'wraparound' : 'tray card'}`;
          };
          if (kind === 'wrap') { const sp = w * D / (2 * W + D), side = (w - sp) / 2; await put('back', 0, side); await put('spine', side, sp); await put('front', side + sp, side); }
          else { const sp = w * (D * 0.65) / (W + 2 * D * 0.65); await put('spine', 0, sp); await put('back', sp, w - 2 * sp); }
          const p = await window.api.conSetArt(g.id, kind, f); cur.art[kind] = p; wn.textContent = f.split(/[\\/]/).pop(); wt.replaceChildren(el('img', { src: S.fileUrl(p) + '?t=' + Date.now(), draggable: 'false' })); redraw();
          S.toast(kind === 'wrap' ? 'Cut into the back, the spine and the front - Adjust… on each fine-tunes it' : 'Cut into the spine and the back - Adjust… on each fine-tunes it');
        };
        const wn = el('small', {}, cur.art[kind] ? cur.art[kind].split(/[\\/]/).pop() : 'none');
        // Adjust: where the cuts go (dragged) and how much of the top and bottom to leave off, over the whole picture
        const adjustWhole = async () => {
          const f = cur.art[kind]; if (!f) return S.toast('Choose the ' + (kind === 'wrap' ? 'wraparound cover' : 'tray card') + ' first');
          const im = await img(f); if (!im) return; const F = C.boxOf({ ...cur, console: c }), [W, , D] = F.box;
          const sp = kind === 'wrap' ? D / (2 * W + D) : (D * 0.65) / (W + 2 * D * 0.65);
          let cuts = kind === 'wrap' ? [(1 - sp) / 2, (1 + sp) / 2] : [sp, 1 - sp], top = 0, bot = 0, drag = -1;
          const VW = 720, VH = Math.round(VW * im.height / im.width), cv = el('canvas', { width: VW * 2, height: VH * 2, style: { width: VW + 'px', height: VH + 'px', cursor: 'ew-resize', background: '#111' } }), x = cv.getContext('2d');
          const draw = () => {
            const w = cv.width, h = cv.height; x.drawImage(im, 0, 0, w, h);
            x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 0, w, top * h); x.fillRect(0, h * (1 - bot), w, bot * h);
            x.lineWidth = 3; cuts.forEach(c => { x.strokeStyle = '#ffd24f'; x.setLineDash([12, 8]); x.beginPath(); x.moveTo(c * w, 0); x.lineTo(c * w, h); x.stroke(); });
            x.setLineDash([]); x.fillStyle = 'rgba(255,210,80,.9)'; x.font = `700 ${h * 0.045}px Arial`; x.textAlign = 'center';
            const names = kind === 'wrap' ? ['BACK', 'SPINE', 'FRONT'] : ['SPINE', 'BACK', 'SPINE'], b = [0, ...cuts, 1];
            names.forEach((n, i) => x.fillText(n, (b[i] + b[i + 1]) / 2 * w, h * (top + 0.07)));
          };
          const pos = e => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
          cv.onpointerdown = e => { const p = pos(e); drag = Math.abs(p - cuts[0]) < Math.abs(p - cuts[1]) ? 0 : 1; cv.setPointerCapture(e.pointerId); cv.onpointermove(e); };
          cv.onpointermove = e => { if (drag < 0) return; const p = S.clamp(pos(e), 0.01, 0.99); cuts[drag] = p; if (cuts[0] > cuts[1] - 0.005) cuts[drag] = drag ? cuts[0] + 0.005 : cuts[1] - 0.005; draw(); };
          cv.onpointerup = () => { drag = -1; };
          const tS = el('input', { type: 'range', min: 0, max: 0.3, step: 0.001, value: 0, oninput: e => { top = +e.target.value; draw(); } }), bS = el('input', { type: 'range', min: 0, max: 0.3, step: 0.001, value: 0, oninput: e => { bot = +e.target.value; draw(); } });
          const d2 = S.modal(kind === 'wrap' ? 'Adjust the wraparound cover' : 'Adjust the tray card', [el('div', {}, cv,
            el('div', { class: 'con-row2', style: { gap: '14px', marginTop: '8px', alignItems: 'center' } }, el('span', { class: 'note' }, 'Leave off the top'), tS, el('span', { class: 'note' }, 'the bottom'), bS,
              el('button', { onclick: () => { cuts = kind === 'wrap' ? [(1 - sp) / 2, (1 + sp) / 2] : [sp, 1 - sp]; top = bot = 0; tS.value = bS.value = 0; draw(); } }, 'Reset')),
            el('p', { class: 'note' }, 'Drag the yellow lines onto the edges of the spine' + (kind === 'tray' ? 's' : '') + '. Each part is then cut out and set; Adjust… on each part still fine-tunes it.'))],
            [el('button', { onclick: () => d2.close() }, 'Cancel'), el('button', { class: 'primary', onclick: async () => { d2.close(); await cutWhole(im, cuts, top, bot); } }, 'Use')]);
          draw();
        };
        const wt = el('div', { class: 'con-thumb' }, cur.art[kind] ? el('img', { src: S.fileUrl(cur.art[kind]) + '?t=' + Date.now(), draggable: 'false' }) : el('span', {}, '—'));
        whole.replaceChildren(wt, el('b', {}, kind === 'wrap' ? 'Wraparound cover' : 'Tray card'), wn,
          el('button', { title: kind === 'wrap' ? 'One picture of the back, the spine and the front side by side: it is cut into the three' : 'The card behind the CD tray (a spine, the back, a spine): it is cut into the back and the spine', onclick: async () => useWhole(await window.api.pickImage()) }, 'Choose…'),
          el('button', { title: 'Move the cuts between the back, the spine and the front', onclick: adjustWhole }, 'Adjust…'),
          el('button', { onclick: async () => useWhole(await S.webImage.pick(`${name.value || g.title} ${CON[c].short} ${kind === 'wrap' ? 'full cover scan' : 'tray inlay scan'}`, { title: `${kind === 'wrap' ? 'Wraparound cover' : 'Tray card'} - from the web`, game: name.value || g.title, platform: CON[c].label, con: c, slot: kind === 'wrap' ? 'wrap' : 'tray' })) }, 'Web…'));
        S.webImage.dropTarget(whole, useWhole);
      };
      drawWhole(); slots.prepend(whole); con.addEventListener('change', drawWhole);
      let dlg;
      const refresh = async () => {
        const st = S.app.stage; if (st && st.game && st.game.id === g.id && $('#shelf').hidden) { const fresh = (await window.api.conList()).find(x => x.id === g.id); if (fresh) await st.refreshGame(fresh); }
        else C.shelves();
      };
      const save = async () => {
        await window.api.conUpdate(g.id, { title: name.value.trim() || g.title, year: year.value.trim(), publisher: pub.value.trim(), console: con.value, jp: jp.value === 'yes' ? true : jp.value === 'no' ? false : null, cartColor: ccVal() || null });
        changed = true; dlg.close();
      };
      dlg = S.modal('Edit info', [el('div', { class: 'con-edit' }, preview,
        el('label', { class: 'note' }, 'Name', name), el('div', { class: 'con-row2' }, el('label', { class: 'note' }, 'Year', year), el('label', { class: 'note', style: { flex: 1 } }, 'Publisher', pub)),
        el('div', { class: 'con-row2' }, el('label', { class: 'note', style: { flex: 1 } }, 'Console', con), el('label', { class: 'note' }, 'Region', jp)), ccRow, slots,
        // where the game's music files are (a folder of tracks, an archive, or a disc image)
        el('div', { class: 'file-box' }, el('div', { class: 'sec' }, 'Music files'), S.fileRow(g.inner ? 'Inside' : /\.(zip|7z|rar|lzh|lha)$/i.test(g.path || '') ? 'Archive' : 'Location', g.path, (g.tracks || []).length ? `${g.tracks.length} track${g.tracks.length === 1 ? '' : 's'}` : '')))],
        [el('button', { onclick: () => dlg.close() }, 'Cancel'), el('button', { class: 'primary', onclick: save }, 'Save')], { onClose: () => { if (changed) refresh(); } });
      redraw();
    },
  };
  window.api.onConArtProgress && window.api.onConArtProgress(p => {
    const s = C._status; if (!s || !s.isConnected) return;
    const mb = n => (n / 1048576).toFixed(0) + ' MB';
    s.textContent = p.phase === 'download' ? `Downloading the LaunchBox database… ${mb(p.done)}${p.total ? ' of ' + mb(p.total) : ''}` : p.phase === 'index' ? `Reading the LaunchBox database… ${p.total ? Math.round(p.done / p.total * 100) + ' %' : ''}` : `Box art ${p.done} / ${p.total}: ${p.title}`;
  });
  // ---- Get art…: the pictures that are missing, for every game: a job that goes on in the background (see mediajob.js)
  S.fetchJob.watch('conArt', 'Console art', () => C._artStatus, { onPiece: p => {
    // a picture that has come: the game on the shelf (and the one playing) has it straight away
    if (!p.got) return; const st = S.app.mode === 'console' ? S.app.stage : null;
    for (const g of [...(C._games || []), st && st.game].filter(Boolean)) if (g.id === p.got.id) (g.art = g.art || {})[p.got.kind] = p.got.file;
    if (/^(front|spine|logo)$/.test(p.got.kind)) { const it = document.querySelector(`#shelf .con-item[data-id="${CSS.escape(p.got.id)}"]`); if (it && it._redraw) it._redraw(); }
  } });
  C.getArt = () => {
    const what = { front: 'box', cart: 'cartridge', disc: 'disc', title: 'title screen', shot: 'screenshot' };
    return S.fetchJob.window({
      id: 'conArt', title: 'Get console art', intro: 'Finds the pictures your games don\'t have yet: the box (front, back and spine), the cartridge or disc, the title screen and a screenshot for the TV, and the title logo. ScreenScraper first, then the LaunchBox Games Database for what it didn\'t have. Pictures you set yourself are never replaced.',
      options: [{ key: 'again', label: 'Look again for things that weren\'t found in the last month', on: false, keep: false }],
      counts: st => !st.games ? 'There are no games on the console shelves yet.' : `${S.count(st.games, 'game')}: ${st.front} have a box, ${st.media} a cartridge or disc, ${st.title} a title screen and ${st.shot} a screenshot.${st.bytes ? ` The pictures take ${S.bytes(st.bytes)}.` : ''}`,
      idle: st => !st.games, nothing: 'Nothing to look for: every game has its pictures, or they weren\'t found in the last month (tick "Look again" to try those once more).',
      soFar: p => S.count(p.pictures, 'picture'), got: r => `${S.count(r.pictures, 'picture')} added${r.bytes ? ` (${S.bytes(r.bytes)})` : ''}`,
      missing: r => `No box found for ${S.count(r.missing.length, 'game')}. Edit info lets you choose one yourself (and check the name it's looked up by):`,
      row: m => ({ title: m.title, sub: `${m.console}: no ${m.kinds.map(k => what[k] || k).join(', no ')}`, button: 'Edit info', find: () => { const g = (C._games || []).find(x => x.id === m.id); if (g) C.edit(g); else S.toast('That game isn\'t on the shelves any more'); } }),
      // no internet, or LaunchBox can't be reached: a Metadata.zip downloaded some other way works too
      onError: e => /download the LaunchBox/.test(e) ? [el('p', { class: 'note' }, 'If you have LaunchBox\'s Metadata.zip (gamesdb.launchbox-app.com/Metadata.zip), choose it here and press Start again. ',
        el('button', { onclick: async x => { const b = x.currentTarget; b.disabled = true; try { if (await window.api.conImportLaunchBox()) S.toast('LaunchBox database ready: press Start'); } catch (y) { S.toast(y.message); } b.disabled = false; } }, 'Choose Metadata.zip…'))] : []
    });
  };
  // ---- gameplay videos for every game that has none: a job that goes on in the background (see mediajob.js)
  S.fetchJob.watch('conVideos', 'Console videos', () => C._status, { onPiece: p => {
    // a video that has come: the game on the shelf (and the one playing) has it straight away
    if (!p.clip) return; const st = S.app.mode === 'console' ? S.app.stage : null;
    for (const g of [...(C._games || []), st && st.game].filter(Boolean)) if (g.id === p.clip.id) { g.art = g.art || {}; g.art.video = p.clip.file; }
    if (st && st.gp && st.gp.id === p.clip.id) st.gp = null;
  } });
  C.videos = () => S.fetchJob.window({
    id: 'conVideos', title: 'Get console videos', intro: 'Finds a short gameplay video for every game that doesn\'t have one, always in the smallest version there is. It plays on the TV while you listen.',
    options: [{ key: 'web', label: 'If ScreenScraper doesn\'t have a game, take a minute of someone playing it from YouTube' }],
    counts: st => !st.games ? 'There are no games on the console shelves yet.' : `${S.count(st.games, 'game')}: ${st.have} ${st.have === 1 ? 'has' : 'have'} a video${st.have ? ` (${S.bytes(st.bytes)})` : ''}, ${st.need} ${st.need === 1 ? 'doesn\'t' : 'don\'t'}.${st.off ? ` ${S.count(st.off, 'game')} you took the video off ${st.off === 1 ? 'is' : 'are'} left alone.` : ''}`,
    idle: st => !st.need, soFar: p => S.count(p.got, 'video'),
    got: r => { const from = [r.screenscraper && `${r.screenscraper} from ScreenScraper`, r.youtube && `${r.youtube} from YouTube`].filter(Boolean).join(', '); return `${S.count(r.got, 'video')} added${r.got ? ` (${S.bytes(r.bytes)}${from ? '; ' + from : ''})` : ''}`; },
    missing: r => `Nothing found for ${S.count(r.missing.length, 'game')}. Find… looks for one with you choosing:`,
    row: m => ({ title: m.title, sub: m.console, button: 'Find…', find: async row => {
      const g = (C._games || []).find(x => x.id === m.id), con = g && g.console, F = con && CON[con], f = await S.webVideo.pick(`${m.title} ${F ? F.short || F.label : ''} gameplay`, { title: `Gameplay video - ${m.title}`, con: con || '', game: m.title }); if (!f) return;
      try { const dst = await window.api.conSetArt(m.id, 'video', f); if (g) { g.art = g.art || {}; g.art.video = dst; } row.querySelector('button').replaceWith(el('span', { class: 'note' }, 'Added')); } catch (e) { S.toast(e.message); }
    } })
  });
  // game music from the web (musicdl.js): what's downloaded goes into a folder per console under the download folder, and onto the shelves
  C.downloader = () => { let open = true, dirty = false; return S.musicDownload({ consoles: ORDER.map(k => [k, CON[k].label]), closed: () => { open = false; if (dirty) C.shelves(); },
    added: () => { if (open) dirty = true; else if (!$('#shelf').hidden && $('#modal').hidden && $('#shelf .con-shelves')) C.shelves(); } }); };
  S.consoles = C;

  // ---------------------------------------------------------------- the player (for now a plain panel: the box, the track, a
  // level meter; the consoles themselves and the CRT TV come in the next steps). Sound: con-worker.js, through the arcade's engine.
  const conIo = { play: (id, _m, seconds, track) => window.api.conPlay(id, track, seconds), stop: id => window.api.conStop(id), listen: cb => window.api.onConAudio(cb), rate: 44100, fades: true, silent: 'The track made no sound.' };
  // ---- the picture while music plays: the console's sound chips and a level meter per voice, across the foot of the screen
  // (as the arcade's board does - each voice follows its own slice of the spectrum: tone voices the middle, noise and samples the
  // ends), over the game's picture
  const CHIPS = {
    nes: [['2A03', ['P1', 'P2', 'TRI', 'NOI', 'DMC']]],
    snes: [['S-DSP', 8]],
    n64: [['RCP AUDIO', 16]],
    gb: [['DMG APU', ['P1', 'P2', 'WAV', 'NOI']]], gbc: [['CGB APU', ['P1', 'P2', 'WAV', 'NOI']]],
    gba: [['DMG', ['P1', 'P2', 'WAV', 'NOI']], ['DIRECT SOUND', ['A', 'B']]],
    ds: [['DS SOUND', 16]], '3ds': [['DSP', 24]],
    sms: [['SN76489', ['T1', 'T2', 'T3', 'NOI']]], gamegear: [['SN76489', ['T1', 'T2', 'T3', 'NOI']]],
    genesis: [['YM2612', ['FM1', 'FM2', 'FM3', 'FM4', 'FM5', 'FM6']], ['SN76489', ['T1', 'T2', 'T3', 'NOI']]],
    '32x': [['YM2612', ['FM1', 'FM2', 'FM3', 'FM4', 'FM5', 'FM6']], ['SN76489', ['T1', 'T2', 'T3', 'NOI']], ['PWM', ['L', 'R']]],
    virtualboy: [['VSU', ['W1', 'W2', 'W3', 'W4', 'SWP', 'NOI']]],
    saturn: [['SCSP', 32]], dreamcast: [['AICA', 32]],
    ps1: [['SPU', 24]], ps2: [['SPU2', 48]], gamecube: [['DSP', 32]],
    cdda: [['CD-DA', ['LEFT', 'RIGHT']]],
    segacd: [['RF5C164', 8], ['YM2612', ['FM1', 'FM2', 'FM3', 'FM4', 'FM5', 'FM6']]]
  };
  const NOISY = /^(NOI|DMC|A|B)$/;
  function bandsFrom(eng, dt, st) {
    const NB = 48, sp = eng.spectrum(), an = eng.an, bin = an ? an.context.sampleRate / an.fftSize : 48000 / 8192;
    const raw = st.raw || (st.raw = new Float32Array(NB)), bands = st.bands || (st.bands = new Float32Array(NB)); let peak = -140;
    for (let b = 0; b < NB; b++) { let v = -140; if (sp) { const f0 = 40 * Math.pow(300, b / NB), f1 = 40 * Math.pow(300, (b + 1) / NB); for (let k = Math.floor(f0 / bin); k <= Math.ceil(f1 / bin); k++) v = Math.max(v, sp[k] || -140); } raw[b] = v; if (v > peak) peak = v; }
    st.peak = Math.max(peak, (st.peak || -60) - dt * 6);
    for (let b = 0; b < NB; b++) { const v = sp ? S.clamp((raw[b] - (st.peak - 42)) / 42, 0, 1) : 0; bands[b] = Math.max(v * v, bands[b] - dt * 2.4); }
    return bands;
  }
  function drawMeters(x, W, H, text, con, bands, title) {
    const chips = CHIPS[con] || [['SOUND', 16]], px = Math.max(1, Math.round(H / 224));
    const top = Math.round(H * 0.6), mx = Math.round(W * 0.07), bh = H - top - Math.round(H * 0.075) - 9 * px;
    x.fillStyle = 'rgba(0,0,10,.8)'; x.fillRect(0, top - 12 * px, W, H - top + 12 * px);
    if (title) text(x, null, title.toUpperCase().slice(0, Math.floor((W - mx * 2) / (6 * px))), mx, top - 9 * px, px, '#ffffff');
    const voices = chips.reduce((n, c) => n + (Array.isArray(c[1]) ? c[1].length : c[1]), 0), gap = 6 * px * (chips.length - 1);
    const unit = (W - mx * 2 - gap) / voices; let X = mx, seed = 0;
    for (const [name, v] of chips) {
      const labels = Array.isArray(v) ? v : null, n = labels ? labels.length : v, w = unit * n, bw = Math.max(1, Math.floor(unit * 0.72)), segs = S.clamp(Math.floor(bh / (3 * px)), 5, 16), sh = bh / segs;
      text(x, null, name, Math.round(X), top + 1 * px, px, '#9fb4ff');
      const y0 = top + 9 * px, mh = bh - (labels ? 8 * px : 0);
      for (let i = 0; i < n; i++) {
        const lab = labels && labels[i], pos = lab && NOISY.test(lab) ? (i % 2 ? 0.86 : 0.08) : 0.16 + 0.62 * (((i * 7 + seed * 3) % n) / n);
        const val = bands[Math.min(47, Math.floor(pos * 48))], on = Math.round(val * segs), bx = Math.round(X + i * unit + (unit - bw) / 2), sgh = mh / segs;
        for (let k = 0; k < segs; k++) { const lit = k < on, hue = k > segs * 0.8 ? 0 : k > segs * 0.6 ? 45 : 130; x.fillStyle = lit ? `hsl(${hue},95%,55%)` : `hsla(${hue},40%,22%,.7)`; x.fillRect(bx, Math.round(y0 + mh - (k + 1) * sgh + 1), bw, Math.max(1, Math.round(sgh - 1))); }
        if (lab && unit >= 4 * 6 * px / 1.2) text(x, null, lab, Math.round(X + i * unit + (unit - lab.length * 6 * px) / 2), Math.round(y0 + mh + 2 * px), px, '#cfd8ff');
      }
      X += w + 6 * px; seed++;
    }
  }

  // the console on the School TV's cart: its view's size against the cart's width, and where in that view the console's foot is
  const CART = { w: 1.7 };
  class ConsoleStage {
    constructor(host) {
      this.host = host; this.alwaysRun = true; this.game = null; this.idx = 0; this.state = 'empty'; this.msg = '';
      this.eng = S.consoleEngine || (S.consoleEngine = new S.AudioEngine(conIo));
      this.eng.onState = (st, m) => this.onEngine(st, m);
      this.tvGain = 1;
      window.api.getSettings().then(st => { const l = st.consoleLast; if (l && !this.game) window.api.conList().then(list => { const g = list.find(z => z.id === l.id); if (g && !this.game) this.plug(g, l.track || 0, { quiet: true }); }); }).catch(() => {});
    }
    layout() {
      // the TV, and under it what's playing
      S.tvStyle = S.tvStyle || (S.app.cfg && S.app.cfg.tvStyle) || 'panasonic';
      this.tv = this.tv || new S.CRT({ style: S.tvStyle, onPower: on => { if (on && !this.game) this.tv.show(['3'], 5, 3); } });
      this.title = el('div', { class: 'con-tv-title' }); this.stat = el('div', { class: 'note con-tv-stat' });
      this.set = el('div', { class: 'con-set' }, this.tv.root);
      this.root = el('div', { class: 'con-stage con-tv' }, this.set, el('div', { class: 'con-tv-cap' }, this.title, this.stat));
      if (this.deck) { this.set.append(this.deck.canvas); this.deck.listen(this.set); }
      if (this.root0) this.root0.remove(); this.root0 = this.root; const em = $('#empty'); if (em) em.hidden = true; this.host.append(this.root);
      if (!this._ro) { this._ro = new ResizeObserver(() => this.fit()); this._ro.observe(this.host); }
      this.fit(); this.signal(); this.renderInfo();
      if (!this._shown) { this._shown = true; if (!this.game) this.tv.show(['3'], 5, 3); }
    }
    // the TV, and the console in front of it (its picture overlaps the foot of the TV, as it would stand on the shelf below)
    fit() {
      const W = this.host.clientWidth, H = this.host.clientHeight; if (!W || !H) return;
      // a handheld has its own screen: it's shown on its own, large, and the TV is put away
      const hand = !!(this.deck && this.deck.handheld); this.tv.root.style.display = hand ? 'none' : '';
      if (hand) { this.deck.size(Math.max(300, W - 40), Math.max(240, H - 80)); this.deck.canvas.style.marginTop = '0px'; return; }
      // a TV on a cart (the School TV): the whole cart in the height, the console on its middle shelf
      const shelf = this.tv.shelf;
      if (shelf && this.deck) {
        const d = this.deck, tv = this.tv, tw = Math.max(200, Math.floor(Math.min(W * 0.46, (H - 24) / tv.aspect))); tv.size(tw);
        // everything at its real size against the cart (tv.mm: the picture's pixels per millimetre, per pixel of its width), measured
        // at the console's front, which sits near the front of the middle shelf; the console seen as it is on its own (no box beside)
        d.camOverride = d.camView0 || null;
        const pxmm = tw * tv.mm, dw = Math.min(W - 20, Math.round(tw * CART.w));
        let dh = Math.round(tw * 0.34); d.size(dw, dh); const k = d.scaleAt(d.frontSpot()); dh = Math.max(40, Math.round(pxmm / k.pxmm));
        const top = tw * tv.seat - dh * k.fy;
        // the view reaches down over the bottom shelf, where the game stands
        d.drop = Math.max(0, (tw * tv.foot - (top + dh)) / dh); d.size(dw, dh);
        const up = Math.round(tw * tv.aspect - top + (d.liftPx || 0));
        d.canvas.style.marginTop = -up + 'px';
        // (the console's view ends above the cart's foot: the rest of the cart still counts, so the whole set is centred)
        d.canvas.style.marginBottom = Math.max(0, Math.round(tw * tv.aspect - (top + dh + (d.dropPx || 0)))) + 'px';
        const spot = { fx: 0.5, fy: (tw * tv.lower - top) / dh, pxmm };
        if (d.box && d.box.toShelf) d.box.toShelf(spot); else if (d.toShelf) d.toShelf(spot);
        return;
      }
      if (this.deck && this.deck.drop) { const d = this.deck; d.drop = 0; d.camOverride = null; if (d.box && d.box.toShelf) d.box.toShelf(null); else if (d.toShelf) d.toShelf(null); }
      const deck = !!this.deck, tw = Math.max(260, Math.floor(Math.min(W * (deck ? 0.6 : 0.86), (H - 84) / ((this.tv.aspect || 0.9) + (deck ? 0.36 : 0)))));
      this.tv.size(tw);
      if (deck) this.deck.canvas.style.marginBottom = '';
      // (the console goes by the size of the screen, not the cabinet - the Panasonic's screen is the measure - and tucks up over the
      // cabinet's foot, but never over the screen)
      if (deck) { const sc = this.tv.screen, u = tw * sc.w / 0.8615, below = tw * (this.tv.aspect - sc.y - sc.h);
        const dw = Math.min(W - 20, Math.round(u * (this.deck.box ? 1.95 : 1.3))), dh = Math.round(u * 0.52); this.deck.size(dw, dh);
        this.deck.canvas.style.marginTop = -(Math.round(Math.max(0, Math.min(u * 0.14, below - u * 0.08))) + (this.deck.liftPx || 0)) + 'px'; }
    }
    // the console that goes with the game (the Super NES and the PlayStation so far)
    async deckFor(con) {
      // the consoles built so far (each deck file adds itself to S.DECKS: its class and how it makes a game's label)
      const D = S.DECKS || {}, want = D[con] ? con : null, Deck = want && D[want].deck;
      if (this.deck && this.deck.constructor === Deck && this.deck.forConsole === con) { this.deckKind = want; await this.deck.ready; return this.deck; }      // (still loading, when two plugs come together)
      if (this.deck) { this.deck.destroy(); this.deck = null; }
      this.deckKind = want;
      if (want) { this.deck = new Deck({ onAct: a => this.deckAct(a), console: con }); this.deck.forConsole = con; if (this.set) { this.set.append(this.deck.canvas); this.deck.listen(this.set); } await this.deck.ready;
        // its game's box beside it (the box comes in, opens and gives up the cartridge; Put Away puts it back)
        if (S.GameBox && S.GameBox.FOR[con] && !this.deck.box) new S.GameBox(this.deck, S.GameBox.FOR[con]).attach(); }
      this.fit(); return this.deck;
    }
    async deckAct(a) {
      const d = this.deck; if (!d || this.busy) return;
      if (a === 'power') { if (d.powerOn) { this.eng.stop(); await d.setPower(false); this.signal(); this.state = 'stopped'; this.renderInfo(); } else if (d.cartIn) { await d.setPower(true); this.signal(); this.start(); } else d.setPower(true).then(() => this.signal()); }
      else if (a === 'reset' || a === 'a') { await d.pressReset(); if (d.powerOn && d.cartIn) this.start(); }
      else if (a === 'start' || a === 'pause') { if (d.powerOn && d.cartIn) this.toggle(); }
      else if (a === 'left' || a === 'right') { if (d.powerOn && d.cartIn) this.step(a === 'left' ? -1 : 1); }
      else if (a === 'eject' || a === 'cart' || a === 'case' || a === 'door' || (a === 'open' && d.cartIn)) this.unplug();
    }
    destroy() { this.eng.stop(); this.eng.onState = () => {}; if (this._ro) this._ro.disconnect(); if (this.tv) this.tv.destroy(); if (this.deck) this.deck.destroy(); if (this.root) this.root.remove(); }
    // one game at a time: a plug waits for the one before it to finish, and one that has been overtaken by a newer pick (the last
    // game being put back at start-up while another is clicked, say) is dropped
    plug(g, i = 0, opts = {}) {
      const tok = this._plugTok = (this._plugTok || 0) + 1;
      const go = () => tok === this._plugTok ? this.plug1(g, i, opts) : null;
      return (this._plugQ = (this._plugQ || Promise.resolve()).then(go, go));
    }
    async plug1(g, i = 0, { quiet } = {}) {
      const same = this.game && this.game.id === g.id;
      this.game = g; this.idx = S.clamp(i, 0, g.tracks.length - 1); this.caption(); this.renderInfo();
      window.api.setSettings({ consoleLast: { id: g.id, track: this.idx } }).catch(() => {});
      // with its console: the old cart out, the power off, the new cart in, the power on - then the music
      // a Game Boy Color game plays on the Game Boy Color (in colour, with its logo)
      const d = await this.deckFor(C.deckKey(g));
      if (d && !(same && d.cartIn)) {
        this.busy = true; this.eng.stop();
        try {
          if (d.powerOn) { await d.setPower(false); this.signal(); }
          if (d.cartIn) await d.ejectCart();
          if (d.setGame) await d.setGame(g, img); else d.setCart(await ((S.DECKS[C.deckKey(g)] || S.DECKS[g.console] || {}).label || S.snesLabel)(g, img));
          C.tintCart(d, g);
          if (d.box) await d.box.setGame(g, img);
          await d.insert();
          if (!quiet) { await new Promise(r => setTimeout(r, 250)); await d.setPower(true); }
        } finally { this.busy = false; }
      } else if (d && !quiet && !d.powerOn) await d.setPower(true);
      this.signal();
      if (quiet) { this.state = 'stopped'; this.renderInfo(); return; }
      return this.start();
    }
    // what the console puts on the TV: the game's title screen (or a screenshot, or its box) at the console's own resolution;
    // with no pictures, a plain title card
    // (with the meters off: the title screen for the first 15 seconds of a track, then a gameplay screenshot)
    async signal(which) {
      const g = this.game, tv = this.tv; if (!tv) return;
      if (!g || (this.deck && !this.deck.powerOn)) { tv.setSignal(null); this.caption(); return; }
      const res = S.CRT.RES[g.console] || [320, 240], tok = this._sig = (this._sig || 0) + 1; this.picStage = which || 'title';
      const pic = (which === 'shot' && await img(g.art.shot)) || await img(g.art.title) || await img(g.art.shot) || await img(g.art.front);
      if (tok !== this._sig) return;
      const card = pic ? null : (x, W, H, text) => {
        const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#101a52'); gr.addColorStop(1, '#04061a'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
        const px = Math.max(1, Math.round(H / 224)), big = px * 2, t = String(g.title).toUpperCase(), per = Math.floor((W * 0.84) / (6 * big));
        const words = t.split(/\s+/), lines = []; let cur = ''; for (const w of words) { if ((cur + ' ' + w).trim().length > per) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) lines.push(cur);
        const n = Math.min(4, lines.length), y0 = Math.round(H * 0.33 - n * 5 * big); lines.slice(0, 4).forEach((l, i) => text(x, null, l, Math.round((W - l.length * 6 * big) / 2), Math.round(y0 + i * 10 * big), big, '#ffffff'));
        // (above the meters, which take the lower part of the screen while it plays)
        const sub = (CON[g.console] || {}).label || ''; text(x, null, sub, Math.round((W - sub.length * 6 * px) / 2), Math.round(y0 + n * 10 * big + 6 * px), px, '#9fb4ff');
      };
      if (this.deck && this.deck.handheld) this.deck.setPicture(pic, card); else tv.setSignal(pic, res, card);
      this.caption();
    }
    // gameplay on the screen (meters off, after the title): the game's video if it has one (Edit info), playing along with the
    // music, else its gameplay screenshots in turn, each drifting and zooming slowly, crossfading every 7 seconds
    gameplay(dt, live) {
      const g = this.game, G = this.gp && this.gp.id === g.id ? this.gp : (this.gp = { id: g.id, t: 0, shots: [], video: null, loading: true });
      if (G.loading) {
        G.loading = false;
        if (g.art.video) { const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.src = S.fileUrl(g.art.video); v.play().catch(() => {}); G.video = v; }
        Promise.all(['shot', 'shot2', 'shot3', 'shot4', 'shot5', 'shot6'].map(k => img(g.art[k]))).then(l => { G.shots = l.filter(Boolean); });
      }
      if (live) G.t += dt;
      if (G.video) { if (live && G.video.paused) G.video.play().catch(() => {}); if (!live && !G.video.paused) G.video.pause(); }
      return (x, W, H) => {
        const v = G.video;
        if (v && v.readyState >= 2) { const k = Math.max(W / v.videoWidth, H / v.videoHeight); x.drawImage(v, (W - v.videoWidth * k) / 2, (H - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k); return; }
        const n = G.shots.length; if (!n) return;
        const D = 7, i = Math.floor(G.t / D) % n, f = (G.t % D) / D, draw = (im, p, a) => {
          // a slow push in, drifting one way or the other
          const z = 1.04 + 0.1 * p, k = Math.max(W / im.width, H / im.height) * z, dx = (i % 2 ? 1 : -1) * (p - 0.5) * W * 0.06, dy = (p - 0.5) * H * 0.03;
          x.globalAlpha = a; x.drawImage(im, (W - im.width * k) / 2 + dx, (H - im.height * k) / 2 + dy, im.width * k, im.height * k); x.globalAlpha = 1;
        };
        draw(G.shots[i], f, 1);
        if (n > 1 && f > 0.86) { const j = (i + 1) % n; draw(G.shots[j], 0, (f - 0.86) / 0.14); }
      };
    }
    caption() {
      if (!this.title) return;
      const g = this.game, t = g && g.tracks[this.idx];
      this.title.textContent = g ? `${g.title}${t ? '  —  ' + String(this.idx + 1).padStart(2, '0') + '  ' + t.title : ''}` : 'Pick a game from the shelves';
    }
    async start() {
      const g = this.game; if (!g) return C.shelves();
      this.state = 'loading'; this.msg = ''; this.renderInfo(); this.caption(); if (this.picStage === 'shot') this.signal();
      const t = g.tracks[this.idx]; if (this.tv) this.tv.show(['VIDEO 1', `TRACK ${String(this.idx + 1).padStart(2, '0')}`, t && t.title], 4);
      try { const r = await this.eng.start(g.id, null, undefined, this.idx); this.engineName = r.engine; }
      catch (e) { this.state = 'error'; this.msg = String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); this.renderInfo(); }
    }
    onEngine(st, m) {
      this.state = st; this.msg = m || '';
      if (st === 'ended' && S.gpl && S.gpl.onEnded()) { this.renderInfo(); return; }      // a playlist is playing: its next piece
      if (st === 'ended' && this.game && this.idx < this.game.tracks.length - 1) { this.idx++; window.api.setSettings({ consoleLast: { id: this.game.id, track: this.idx } }).catch(() => {}); this.start(); return; }
      this.renderInfo();
    }
    playTrack(i) { if (!this.game) return; this.idx = i; window.api.setSettings({ consoleLast: { id: this.game.id, track: i } }).catch(() => {}); this.start(); }
    toggle() { if (!this.game) return C.shelves(); if (this.eng.playing) this.eng.pause(); else if (this.eng.chunks.length && !this.eng.error) this.eng.resume(); else this.start(); }
    step(d) { if (!this.game) return; const n = this.game.tracks.length; this.playTrack((this.idx + d + n) % n); }
    async unplug() {
      const d = this.deck; this.eng.stop();
      if (d) { this.busy = true; try { if (d.powerOn) await d.setPower(false); this.signal(); if (d.cartIn) await d.ejectCart(); } finally { this.busy = false; } }
      this.game = null; this.state = 'empty'; window.api.setSettings({ consoleLast: null }).catch(() => {}); this.signal(); this.renderInfo(); if (this.tv) this.tv.show(['3'], 5, 3); }
    transport() { const e = this.eng; return { time: e.time, dur: e.total && !e.ended ? Math.max(e.dur, e.total) : e.dur, playing: e.playing && !e.wait }; }
    seekFrac(f) { const tr = this.transport(); this.eng.seek(f * tr.dur); }
    frame(dt) {
      const e = this.eng, v = S.app.audio.volume; e.tick();
      // the sound comes out of the TV: switched off, it goes quiet
      this.tvGain = S.clamp(this.tvGain + ((this.tv && this.tv.on) || (this.deck && this.deck.handheld) ? dt * 4 : -dt * 8), 0, 1); e.vol(v * this.tvGain);
      if (this.deck) { this.deck.playing = e.playing && !e.wait; this.deck.frame(dt); }
      // the meters over the picture while it plays (a handheld's LCD is redrawn a dozen times a second)
      const live = e.playing && !e.wait && this.game, bands = bandsFrom(e, dt, this.vis || (this.vis = {})), con = this.game && this.game.console, t = this.game && this.game.tracks[this.idx];
      if (this.meters === undefined) this.meters = !(S.app.cfg && S.app.cfg.consoleMeters === false);
      if (!this.meters && live && this.picStage === 'title' && e.time >= 15 && this.game.art && (this.game.art.shot || this.game.art.video)) this.signal('shot');
      const anim = !this.meters && this.picStage === 'shot' && this.game ? this.gameplay(dt, live) : null;
      const over = anim || (this.meters && (live || (this.vis.peak > -70 && this.game)) ? (x, W, H, text) => drawMeters(x, W, H, text, t && t.cd ? 'cdda' : con, bands, t && t.title) : null);
      if (this.tv) this.tv.overlay = over;
      if (this.deck && this.deck.handheld && this.deck.setOverlay) { this.visT = (this.visT || 0) + dt; if (this.visT > 1 / 12 || (!over && this.deck.overlay)) { this.visT = 0; this.deck.setOverlay(over); } }
      if (this.tv) { if (this._vol !== undefined && Math.abs(v - this._vol) > 0.001 && this.tv.on) this.tv.volume(v); this._vol = v; this.tv.frame(dt); }
      const st = { loading: 'Starting…', playing: 'Playing', paused: 'Paused', ended: 'Finished', stopped: 'Stopped', error: this.msg || 'Error', empty: '' }[this.state] || '';
      if (this.stat) { const s = st + (this.engineName && this.state === 'playing' ? '  ·  ' + this.engineName : ''); if (this.stat.textContent !== s) this.stat.textContent = s; this.stat.classList.toggle('warn', this.state === 'error'); }
    }
    // the game changed in Edit info while it's in: the panel, the TV, and the label and box redrawn where they are
    async refreshGame(fresh) {
      const g = this.game;
      // set to another console (or another region, so the Famicom and the NES swap): played again on the right one
      const wantDeck = (S.DECKS || {})[C.deckKey(fresh)] ? C.deckKey(fresh) : null;
      if (wantDeck !== this.deckKind) { const i = this.idx, was = this.state === 'playing'; await this.plug({ ...fresh, tracks: g.tracks.length >= fresh.tracks.length ? g.tracks : fresh.tracks }, i, { quiet: !was }); return; }
      this.game = { ...fresh, tracks: g.tracks.length >= fresh.tracks.length ? g.tracks : fresh.tracks };
      const d = this.deck;
      try {
        if (d && d.cart && !d.setGame) { const mk = (S.DECKS[C.deckKey(fresh)] || S.DECKS[fresh.console] || {}).label || S.snesLabel, lab = await mk(fresh, img), vis = d.cart.visible, p = d.cart.position.clone(), q = d.cart.quaternion.clone(), par = d.cart.parent;
          d.setCart(lab); if (d.cart) { if (par && d.cart.parent !== par) par.add(d.cart); d.cart.position.copy(p); d.cart.quaternion.copy(q); d.cart.visible = vis; } }
        else if (d && d.setGame && d.cart) { const vis = d.cart.visible, p = d.cart.position.clone(), q = d.cart.quaternion.clone(), par = d.cart.parent; await d.setGame(fresh, img); if (d.cart) { if (par && d.cart.parent !== par) par.add(d.cart); d.cart.position.copy(p); d.cart.quaternion.copy(q); d.cart.visible = vis; } }
        if (d) C.tintCart(d, fresh);
        if (d && d.box && d.box.root) { const vis = d.box.root.visible, pos = d.box.root.position.clone(), fl = d.box.flap ? d.box.flap.rotation.clone() : null, tr = d.box.tray ? d.box.tray.position.clone() : null;
          await d.box.setGame(fresh, img); d.box.root.visible = vis; d.box.root.position.copy(pos); if (fl && d.box.flap) d.box.flap.rotation.copy(fl); if (tr && d.box.tray) d.box.tray.position.copy(tr); }
        if (d) d.dirty = true;
      } catch (e) { console.warn(e); }
      this.renderInfo(); this.signal(this.picStage); S.toast('Saved');
    }
    renderInfo() {
      const pl = $('#playlist'); if (!pl || S.app.mode !== 'console') return;
      const g = this.game;
      if (!g) { pl.replaceChildren(el('div', { class: 'arc-side' }, el('h3', {}, 'Consoles'), el('p', { class: 'note' }, 'Pick a game from the shelves. Add your game music rips (NSF, SPC, VGM, GBS, PSF, PSF2, SSF, DSF, USF, GSF, 2SF and streamed GameCube, PS2 and 3DS music - loose, or in zip, rar and 7z archives) from the buttons at the top of the shelves.'), el('button', { class: 'primary', onclick: () => C.shelves() }, 'Open the shelves'))); return; }
      pl.replaceChildren(el('div', { class: 'arc-side con-side' }, el('h3', {}, g.title), el('div', { class: 'note' }, (CON[g.console] || {}).label || ''),
        el('button', { class: 'side-edit', title: 'The game\'s name and pictures', onclick: () => C.edit(g) }, '✎ Edit info'),
        el('div', { class: 'sec' }, `Tracks (${g.tracks.length})`),
        // the console's own music, then the disc's CD audio (Red Book) as its own part of the list
        el('div', { class: 'arc-tracks' }, ...g.tracks.flatMap((t, i) => {
          const row = el('div', { class: 'arc-track' + (i === this.idx ? ' on' : '') + (t.cd ? ' cd' : ''), onclick: () => this.playTrack(i) },
            el('span', { class: 'n' }, String(t.cd ? i + 1 - g.tracks.findIndex(x => x.cd) : i + 1).padStart(2, '0')), el('span', { class: 't' }, t.title), el('span', { class: 'c' }, fmtLen(t.length)));
          return t.cd && !(g.tracks[i - 1] || {}).cd ? [el('div', { class: 'arc-tracks-head' }, 'CD audio (Red Book)'), row] : [row];
        })),
        el('label', { class: 'con-meters', title: 'The meters for each sound channel on the screen while it plays. Off: the game\'s title screen, then after 15 seconds a gameplay screenshot' },
          el('input', { type: 'checkbox', checked: this.meters !== false, onchange: ev => { this.meters = ev.target.checked; window.api.setSettings({ consoleMeters: this.meters }).catch(() => {}); if (this.meters && this.picStage === 'shot') this.signal(); } }), ' Meters on the screen'),
        el('label', { class: 'con-meters', title: 'The TV the consoles play on' }, 'TV ',
          el('select', { onchange: e => { S.tvStyle = e.target.value; window.api.setSettings({ tvStyle: S.tvStyle }).catch(() => {}); if (this.tv) { this.tv.setStyle(S.tvStyle); this.fit(); } } },
            ...S.CRT.styles().map(([v, l]) => el('option', { value: v, selected: (S.tvStyle || 'panasonic') === v }, l)))),
        S.gpl ? S.gpl.section() : '',
        ...(LOGO[g.console] && C.deckKey(g) !== 'famicom' ? [el('div', { class: 'arc-syslogo con-logo' }, el('img', { src: LOGO[g.console], alt: (CON[g.console] || {}).label || '', draggable: 'false' }))] : [])));
    }
  }
  S.stages = S.stages || {}; S.stages.console = ConsoleStage;
})();
