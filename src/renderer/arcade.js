// Arcade deck: game boards and cartridges (MAME ROM sets) on their own shelves, plugged into the side of a board player.
// The sound is made by MAME (bundled with the app, run in the main process) and streamed here as PCM; it plays through Web Audio,
// whose analyser drives the chips' LED bars, the activity lights and the scrolling piano roll.
(function (S) {
  const $ = S.$, el = S.el;
  const TAU = Math.PI * 2;

  // ---------------------------------------------------------------- board families
  // shelf: how they are kept - 'slots' (regular boards in slot blocks under their marquee), 'spines' (cartridges end-on, end labels
  // out, like cassettes), 'upright' (stood up, label facing forward). w/h: size of the thing on the shelf (px), plug: how it looks
  // plugged into the player (aspect).
  const FAM = {
    regular:    { label: 'Arcade boards', short: 'PCB', shelf: 'slots', cpu: ['MAIN CPU', 'SOUND CPU'], pcb: '#1e5b31', plug: 1.45 },
    neogeo:     { label: 'Neo Geo AES & MVS', short: 'NEO GEO', shelf: 'spines', cpu: ['MC68000', 'Z80A'], pcb: '#1b4a31', plug: 1.38 },
    igs:        { label: 'IGS PolyGame Master', short: 'PGM', shelf: 'spines', cpu: ['MC68000', 'Z80', 'ARM7'], pcb: '#225e34', plug: 1.4 },
    pgm2:       { label: 'IGS PolyGame Master 2', short: 'PGM2', shelf: 'upright', cpu: ['IGS036 ARM9'], pcb: '#23512f', plug: 1.3, w: 176, h: 135 },
    cps1:       { label: 'Capcom CPS-1', short: 'CPS-1', shelf: 'upright', cpu: ['MC68000', 'Z80'], pcb: '#2a5d2b', plug: 350 / 258, w: 118, h: 160 },
    cps2:       { label: 'Capcom CPS-2', short: 'CPS-2', shelf: 'upright', cpu: ['MC68000', 'Z80 QSOUND'], pcb: '#18503f', plug: 1.48, w: 130, h: 193 },
    cps3:       { label: 'Capcom CPS-3', short: 'CPS III', shelf: 'upright', cpu: ['SH-2'], pcb: '#1c3e68', plug: 249 / 300, w: 168, h: 83 },
    f3:         { label: 'Taito F3', short: 'F3', shelf: 'upright', cpu: ['MC68EC020', 'MC68000', 'ES5510'], pcb: '#245a2d', plug: 1.4, w: 170, h: 136 },
    ms32:       { label: 'Jaleco Mega System 32', short: 'MS32', shelf: 'upright', cpu: ['V70', 'Z80'], pcb: '#29562b', plug: 350 / 305, w: 172, h: 127 },
    atomiswave: { label: 'Sammy Atomiswave', short: 'ATOMISWAVE', shelf: 'upright', cpu: ['SH-4', 'ARM7'], pcb: '#1a2d4e', plug: 1.11, w: 130, h: 117 },
    naomi:      { label: 'Sega NAOMI', short: 'NAOMI', shelf: 'upright', cpu: ['SH-4', 'ARM7 AICA'], pcb: '#1d4f37', plug: 0.79, w: 160, h: 127 },
    model1:     { label: 'Sega Model 1', short: 'MODEL 1', shelf: 'slots', cpu: ['V60', 'MC68000', 'MULTIPCM'], pcb: '#1f5634', plug: 1.45 },
    model2:     { label: 'Sega Model 2', short: 'MODEL 2', shelf: 'slots', cpu: ['i960', 'MC68000', 'SCSP'], pcb: '#1e5233', plug: 1.45 },
    model3:     { label: 'Sega Model 3', short: 'MODEL 3', shelf: 'slots', cpu: ['PowerPC 603', 'MC68000', 'SCSP'], pcb: '#1b4d31', plug: 1.45 },
  };
  // boards shown from a photo of the board (MAME's ordinary boards and Sega's Model 1/2/3 boards)
  const isBoard = g => g && /^(regular|model[123])$/.test(g.family);
  // the system's own logo, shown under the sound hardware in the player (assets/arcade/logos; dark ink lightened to read on
  // the dark panel, white backgrounds made clear)
  const SYS_LOGO = { neogeo: 'neogeo.png', igs: 'pgm.png', pgm2: 'pgm2.png', cps1: 'cps1.png', cps2: 'cps2.png', cps3: 'cps3.png', f3: 'f3.png', ms32: 'ms32.png', atomiswave: 'atomiswave.png', naomi: 'naomi.png', model1: 'model1.png', model2: 'model2.png', model3: 'model3.png' };
  const sysLogo = g => (g.family === 'naomi' && g.naomi2 ? 'naomi2.png' : g.family === 'neogeo' && g.art && g.art.variant === 'aes' ? 'neogeo-aes.png' : SYS_LOGO[g.family]) || (g.family === 'regular' && /capcom/i.test(g.maker || '') ? 'capcom.png' : null);   // other Capcom boards: Capcom's
  const ORDER = ['regular', 'neogeo', 'igs', 'pgm2', 'cps1', 'cps2', 'cps3', 'f3', 'ms32', 'atomiswave', 'naomi', 'model1', 'model2', 'model3'];

  // sound chips: how many voices get an LED bar, and a short name for the chip print
  const CHIPS = [
    [/YM2151/, 'YM2151', 8, 'fm'], [/YM2610/, 'YM2610', 13, 'fm'], [/YM2612|YM3438/, 'YM2612', 6, 'fm'], [/YM2203/, 'YM2203', 6, 'fm'], [/YM2608/, 'YM2608', 9, 'fm'],
    [/YM3812|YM3526|Y8950/, 'YM3812', 9, 'fm'], [/YMF262/, 'YMF262', 12, 'fm'], [/YMF271/, 'YMF271', 12, 'fm'], [/YMF278/, 'YMF278B', 12, 'pcm'], [/YM2413/, 'YM2413', 9, 'fm'],
    [/YMZ280B/, 'YMZ280B', 8, 'pcm'], [/QSound/i, 'DL-1425 QSOUND', 16, 'pcm'], [/MSM6295/, 'OKI M6295', 4, 'pcm'], [/MSM5205/, 'MSM5205', 1, 'pcm'], [/K054539/, 'K054539', 8, 'pcm'],
    [/ICS2115/, 'ICS2115', 16, 'pcm'], [/YMZ774/, 'YMZ774', 16, 'pcm'], [/AICA/, 'AICA', 16, 'pcm'], [/ES5505|ES5506/, 'ES5505', 16, 'pcm'], [/CPS3/, 'CPS3 SOUND', 16, 'pcm'], [/C140|C219/, 'C140', 16, 'pcm'],
    [/SegaPCM/i, 'SEGA PCM', 16, 'pcm'], [/Namco/, 'NAMCO WSG', 8, 'psg'], [/AY-?3-8910|AY8910|YM2149/, 'AY-3-8910', 3, 'psg'], [/SN76489|SN76496/, 'SN76489', 4, 'psg'],
    [/POKEY/, 'POKEY', 4, 'psg'], [/K007232/, 'K007232', 2, 'pcm'], [/UPD7759/, 'uPD7759', 1, 'pcm'], [/DAC/, 'DAC', 2, 'pcm'], [/Discrete/i, 'DISCRETE', 3, 'psg'], [/Samples/i, 'SAMPLES', 4, 'pcm'],
    [/CD\/DA/, 'CD-DA', 2, 'pcm']
  ];
  const chipOf = name => { for (const [re, label, ch, kind] of CHIPS) if (re.test(name)) return { name, label, ch, kind }; return { name, label: name.toUpperCase().slice(0, 12), ch: 2, kind: 'psg' }; };
  const soundChips = g => { const seen = new Set(), out = []; for (const n of g.chips || []) { const c = chipOf(n); if (seen.has(c.label)) continue; seen.add(c.label); out.push(c); } return out.length ? out : [chipOf('Sound')]; };

  // ---------------------------------------------------------------- small drawing helpers
  const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const rr = (x, X, Y, W, H, r) => { x.beginPath(); x.roundRect(X, Y, W, H, r); };
  const shortTitle = g => g.title.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  // the name as printed on an end label: the main title only ('The King of Fighters '98' rather than both of its subtitles)
  // labels carry the game's full name, exactly as in its Name field (Edit info); spines and marquees keep the short form
  const labelTitle = g => String(g.title || '').replace(/\s+/g, ' ').trim();
  const spineTitle = g => { let t = shortTitle(g).split(' / ')[0]; if (t.length > 26) t = t.split(/ - |: /)[0]; return t; };
  const fit = (x, txt, maxW, size, font) => { x.font = font(size); const w = x.measureText(txt).width; return w > maxW ? size * maxW / w : size; };
  const turn = (src, toRight = true) => { const c = S.newCanvas(src.height, src.width), x = c.getContext('2d'); if (toRight) { x.translate(0, src.width); x.rotate(-Math.PI / 2); } else { x.translate(src.height, 0); x.rotate(Math.PI / 2); } x.drawImage(src, 0, 0); return c; };
  const imgCache = new Map();
  const img = p => { if (!p) return Promise.resolve(null); if (!imgCache.has(p)) imgCache.set(p, S.loadImage(p).catch(() => null)); return imgCache.get(p); };

  function chip(x, X, Y, W, H, label, sub, pins = true) {
    if (pins) { x.fillStyle = '#c9b778'; const n = Math.max(3, Math.round(W / 7)); for (let i = 0; i < n; i++) { const px = X + 3 + i * (W - 6) / (n - 1) - 1; x.fillRect(px, Y - 3, 2, 3); x.fillRect(px, Y + H, 2, 3); } }
    const g = x.createLinearGradient(0, Y, 0, Y + H); g.addColorStop(0, '#2b2d31'); g.addColorStop(1, '#141518');
    rr(x, X, Y, W, H, 2); x.fillStyle = g; x.fill(); x.strokeStyle = '#000'; x.lineWidth = 1; x.stroke();
    x.beginPath(); x.arc(X + 5, Y + 5, 1.8, 0, TAU); x.fillStyle = '#0a0a0c'; x.fill();
    x.fillStyle = '#c8ccd2'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const f = s => `700 ${s}px "Helvetica Neue", Arial, sans-serif`; x.font = f(fit(x, label, W - 8, Math.min(12, H * 0.32), f)); x.fillText(label, X + W / 2, Y + H * (sub ? 0.4 : 0.5));
    if (sub) { x.fillStyle = '#8a8f96'; x.font = f(Math.min(8, H * 0.2)); x.fillText(sub, X + W / 2, Y + H * 0.7); }
  }
  function eprom(x, X, Y, W, H, label) {
    chip(x, X, Y, W, H, '', '', true);
    rr(x, X + W * 0.12, Y + H * 0.18, W * 0.76, H * 0.64, 2); x.fillStyle = '#efe9d8'; x.fill();
    x.fillStyle = '#333'; x.font = `600 ${Math.min(8, H * 0.24)}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, X + W / 2, Y + H / 2);
  }
  // the board itself (no art): solder-mask green with traces, chips, ROMs and a JAMMA-style edge on the right (the end that plugs in)
  function pcbCanvas(g, W, H, opts = {}) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), F = FAM[g.family] || FAM.regular, R = rng(hash(g.name));
    const base = F.pcb, gg = x.createLinearGradient(0, 0, W, H); gg.addColorStop(0, S.shade(base, 0.12)); gg.addColorStop(1, S.shade(base, -0.18));
    rr(x, 0, 0, W, H, 6); x.fillStyle = gg; x.fill();
    // traces
    x.strokeStyle = S.shade(base, 0.22); x.globalAlpha = 0.55; x.lineWidth = 1.2;
    for (let i = 0; i < 70; i++) { let px = R() * W, py = R() * H; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 3; k++) { if (R() < 0.5) px += (R() - 0.5) * W * 0.4; else py += (R() - 0.5) * H * 0.4; x.lineTo(px, py); } x.stroke(); }
    x.globalAlpha = 1;
    // mounting holes
    for (const [hx, hy] of [[12, 12], [W - 12, 12], [12, H - 12], [W - 12, H - 12]]) { x.beginPath(); x.arc(hx, hy, 5, 0, TAU); x.fillStyle = '#c9b778'; x.fill(); x.beginPath(); x.arc(hx, hy, 2.6, 0, TAU); x.fillStyle = '#0b0b0b'; x.fill(); }
    // edge connector on the right
    const ew = Math.max(10, W * 0.035); x.fillStyle = S.shade(base, -0.3); x.fillRect(W - ew - 2, H * 0.08, ew + 2, H * 0.84);
    for (let y = H * 0.1; y < H * 0.9; y += 6) { x.fillStyle = '#d6b35a'; x.fillRect(W - ew, y, ew, 4); }
    // chips: CPUs, sound chips, a bank of ROMs
    const pad = 18, cols = [], rx = pad, rw = W - ew - pad * 2;
    let cx = rx, cy = pad + 6;
    for (const n of F.cpu) { const w = Math.min(rw * 0.24, 110), h = Math.min(H * 0.2, 44); chip(x, cx, cy, w, h, n, g.family === 'regular' ? '' : F.short); cx += w + 14; }
    cx = rx; cy += Math.min(H * 0.2, 44) + 18;
    for (const sc of soundChips(g)) { const w = Math.min(rw * 0.22, 96), h = Math.min(H * 0.16, 36); if (cx + w > rx + rw) { cx = rx; cy += h + 14; } chip(x, cx, cy, w, h, sc.label, ''); cols.push({ x: cx, y: cy, w, h }); cx += w + 14; }
    cy += Math.min(H * 0.16, 36) + 16;
    const n = 4 + Math.floor(R() * 6), ew2 = Math.min(rw / (n + 1), 52), eh = Math.min(H - cy - pad, 28);
    if (eh > 12) for (let i = 0; i < n; i++) eprom(x, rx + i * (ew2 + 8), cy, ew2, eh, g.name.toUpperCase().slice(0, 4) + '-' + (i + 1));
    // silkscreen
    x.fillStyle = '#ffffffcc'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = `700 ${Math.max(9, H * 0.045)}px Arial`;
    x.fillText(((g.maker || '').split(/[ (/]/)[0] + ' ' + (g.year || '')).toUpperCase(), rx, H - 9);
    x.textAlign = 'right'; x.fillText(g.name.toUpperCase() + (opts.noTitle ? '' : '  ·  ' + shortTitle(g).toUpperCase()).slice(0, 60), W - ew - 12, H - 9);
    return c;
  }
  // ---- a photo of the real board, given some depth: the chips, ROMs, sockets, capacitors and connectors stand up off the board.
  // What is "board" is the photo's most common colour (the solder mask); whatever differs from it enough, in a patch wider than
  // a trace or a line of silkscreen, is a part. Parts get a lit top-left edge, a dark bottom-right edge and a shadow on the board.
  const reliefCache = new Map();
  function boardRelief(im, rot = 0, raised = true) {
    const key = im.src + '|' + rot + '|' + raised; if (reliefCache.has(key)) return reliefCache.get(key);
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, sc = Math.min(1, 1600 / Math.max(iw, ih));
    const sw = Math.round(iw * sc), sh = Math.round(ih * sc), turned = rot % 180 !== 0, W = turned ? sh : sw, H = turned ? sw : sh;
    const c = S.newCanvas(W, H), x = c.getContext('2d');
    x.save(); x.translate(W / 2, H / 2); x.rotate(rot * Math.PI / 180); x.drawImage(im, -sw / 2, -sh / 2, sw, sh); x.restore();
    if (!raised) { reliefCache.set(key, c); return c; }
    const d = x.getImageData(0, 0, W, H), px = d.data, N = W * H;
    // the board colour: the most common colour (5 bits a channel), averaged
    const hist = new Map(); for (let i = 0; i < N * 4; i += 16) { const k = (px[i] >> 3) << 10 | (px[i + 1] >> 3) << 5 | (px[i + 2] >> 3); hist.set(k, (hist.get(k) || 0) + 1); }
    let bk = 0, bn = 0; for (const [k, n] of hist) if (n > bn) { bn = n; bk = k; }
    const br = ((bk >> 10) << 3) + 4, bg = (((bk >> 5) & 31) << 3) + 4, bb = ((bk & 31) << 3) + 4;
    // how much each pixel isn't board
    let m = new Float32Array(N);
    for (let i = 0, p = 0; i < N; i++, p += 4) { const dr = px[p] - br, dg = px[p + 1] - bg, db = px[p + 2] - bb; m[i] = Math.min(1, Math.max(0, (Math.sqrt(dr * dr + dg * dg + db * db) - 55) / 60)); }
    // separable min / max / box filters
    const pass = (src, r, fn, horiz) => { const out = new Float32Array(N); for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { let v = fn === 'min' ? 1 : fn === 'max' ? 0 : 0, n = 0; for (let k = -r; k <= r; k++) { const X = horiz ? xx + k : xx, Y = horiz ? y : y + k; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const s = src[Y * W + X]; if (fn === 'min') { if (s < v) v = s; } else if (fn === 'max') { if (s > v) v = s; } else { v += s; n++; } } out[y * W + xx] = fn === 'box' ? v / n : v; } return out; };
    const f2 = (a, r, fn) => pass(pass(a, r, fn, true), r, fn, false);
    const R = Math.max(2, Math.round(Math.max(W, H) / 420));           // wider than a trace or silkscreen line
    m = f2(f2(m, R, 'min'), R, 'max');                                  // opening: thin lines go, parts stay
    m = f2(m, 1, 'box');
    const hgt = f2(m, Math.max(1, R >> 1), 'box');
    const sOff = Math.max(3, Math.round(Math.max(W, H) / 220)), shadow = f2(m, sOff, 'box');
    for (let y = 0, i = 0, p = 0; y < H; y++) for (let xx = 0; xx < W; xx++, i++, p += 4) {
      const dx = (hgt[i + (xx < W - 1 ? 1 : 0)] - hgt[i - (xx > 0 ? 1 : 0)]), dy = (hgt[i + (y < H - 1 ? W : 0)] - hgt[i - (y > 0 ? W : 0)]);
      const lit = -(dx + dy) * 2.2;                                     // light from the top left
      const sy = y - sOff, sx = xx - sOff, sh = sy >= 0 && sx >= 0 ? shadow[sy * W + sx] : 0;
      const shade = Math.max(0, sh - m[i]) * 0.55;                       // the part's shadow falls on the board, not on itself
      for (let ch = 0; ch < 3; ch++) { let v = px[p + ch] * (1 - shade); v += lit > 0 ? lit * 200 : lit * v * 1.4; px[p + ch] = v < 0 ? 0 : v > 255 ? 255 : v; }
    }
    x.putImageData(d, 0, 0);
    reliefCache.set(key, c); return c;
  }
  S.arcadeBoardRelief = boardRelief;
  function fitted(im, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    x.filter = 'blur(14px) brightness(.45)'; S.drawCover(x, im, -20, -20, W + 40, H + 40); x.filter = 'none';
    const k = Math.min(W / iw, H / ih), w = iw * k, h = ih * k; x.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
    return c;
  }
  // the slot blocks are stacked from the bottom up (the part-filled row is on top), but read A-Z from the top left: the rows are
  // cut from the top of the alphabetical list and put into the stack bottom row first. Redone when the shelf changes width.
  function stackOrder(row, items) {
    const lay = () => {
      const w = row.clientWidth - 32, iw = items[0] ? items[0].offsetWidth : 0; if (!w || !iw) return;
      const n = Math.max(1, Math.floor(w / iw)), rows = [], first = items.length % n || n;
      rows.push(items.slice(0, first)); for (let i = first; i < items.length; i += n) rows.push(items.slice(i, i + n));
      const order = rows.reverse().flat(); if (order.some((x, i) => row.children[i] !== x)) row.append(...order);
    };
    requestAnimationFrame(lay);
    if (window.ResizeObserver) { let last = 0; new ResizeObserver(() => { if (row.clientWidth !== last) { last = row.clientWidth; lay(); } }).observe(row); }
  }
  // a marquee: the art when there is some, else the title lit up
  async function marqueeCanvas(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), m = await img(g.art.marquee);
    if (m) { S.drawCover(x, m, 0, 0, W, H); return c; }
    const R = rng(hash(g.name + 'm')), hue = Math.floor(R() * 360), bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, `hsl(${hue},70%,14%)`); bg.addColorStop(1, `hsl(${(hue + 40) % 360},70%,6%)`); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const t = await img(g.art.title || g.art.flyer); if (t) { x.globalAlpha = 0.35; S.drawCover(x, t, 0, 0, W, H); x.globalAlpha = 1; }
    const title = spineTitle(g).toUpperCase(), f = s => `900 italic ${s}px Impact, "Arial Black", sans-serif`;
    const sz = fit(x, title, W * 0.9, H * 0.5, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle';
    const tg = x.createLinearGradient(0, H / 2 - sz / 2, 0, H / 2 + sz / 2); tg.addColorStop(0, `hsl(${hue},100%,85%)`); tg.addColorStop(0.5, `hsl(${(hue + 30) % 360},100%,60%)`); tg.addColorStop(1, `hsl(${(hue + 60) % 360},90%,45%)`);
    x.lineWidth = Math.max(2, sz * 0.12); x.strokeStyle = '#000'; x.strokeText(title, W / 2, H / 2); x.fillStyle = tg; x.fillText(title, W / 2, H / 2);
    x.font = `700 ${Math.max(8, H * 0.13)}px Arial`; x.fillStyle = '#ffffffaa'; x.fillText(`${(g.maker || '').split(/[ (]/)[0].toUpperCase()}  ${g.year || ''}`, W / 2, H * 0.88);
    return c;
  }
  // what the player's marquee strip shows: Neo Geo always its spine (an MVS cart's end label; an AES game's box spine, turned
  // to read left to right), an IGS cart its end label, anything else its marquee
  async function playerMarquee(g, W, H) {
    const k = cartKind(g);
    if (g.family === 'neogeo' && k === 'aes') {
      const sw = Math.round(H * 2), sh = Math.round(sw * BOX.h / BOX.d), sp = await boxSpine(g, sw, sh);
      const r = S.newCanvas(sh, sw), rx = r.getContext('2d'); rx.translate(sh, 0); rx.rotate(Math.PI / 2); rx.drawImage(sp, 0, 0);
      return fitted(r, W, H);
    }
    if (g.family === 'neogeo' || k === 'mvs' || k === 'igs') {
      const lab = await img(g.art.label);
      return lab ? fitted(lab, W, H) : k === 'igs' ? await igsLabel(g, W, H) : await mvsEnd(g, W, H);
    }
    const mq = await img(g.art.marquee); return mq ? fitted(mq, W, H) : await marqueeCanvas(g, W, H);
  }
  // label art for a cartridge: the user's label, else title screen / flyer / snap, else a gradient with the title
  // the shape a game's label is drawn at (recorded as it's drawn), for the label's Adjust in Edit info
  let LABEL_ASPECT = null;
  const noteLabel = L => { if (LABEL_ASPECT === null && L && L.w && L.h) LABEL_ASPECT = L.w / L.h; };
  async function labelInto(x, g, X, Y, W, H) {
    if (g.art && g.art.label) noteLabel({ w: W, h: H });
    const lab = await img(g.art.label || g.art.flyer || g.art.title || g.art.snap);
    x.save(); rr(x, X, Y, W, H, 3); x.clip();
    if (lab) S.drawCover(x, lab, X, Y, W, H);
    else { const R = rng(hash(g.name + 'l')), hue = Math.floor(R() * 360), bg = x.createLinearGradient(X, Y, X + W, Y + H); bg.addColorStop(0, `hsl(${hue},65%,40%)`); bg.addColorStop(1, `hsl(${(hue + 50) % 360},70%,18%)`); x.fillStyle = bg; x.fillRect(X, Y, W, H); }
    if (!g.art.label) {                           // a title band so a picture without words still says what it is
      const t = shortTitle(g), f = s => `900 ${s}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, W * 0.88, H * 0.16, f);
      x.fillStyle = '#000a'; x.fillRect(X, Y + H - sz * 1.7, W, sz * 1.7); x.font = f(sz); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, X + W / 2, Y + H - sz * 0.85);
    }
    x.restore(); x.strokeStyle = '#0008'; x.lineWidth = 1.2; rr(x, X, Y, W, H, 3); x.stroke();
  }
  const plastic = (x, W, H, col, r = 8) => { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, S.shade(col, 0.16)); g.addColorStop(1, S.shade(col, -0.25)); rr(x, 1, 1, W - 2, H - 2, r); x.fillStyle = g; x.fill(); x.strokeStyle = '#000a'; x.lineWidth = 2; x.stroke(); x.strokeStyle = '#ffffff22'; x.lineWidth = 1; rr(x, 3, 3, W - 6, H - 6, r - 2); x.stroke(); };
  const badge = (x, txt, X, Y, sz, col = '#e8e8e8', font = 'Arial Black') => { x.font = `900 ${sz}px "${font}", Arial, sans-serif`; x.fillStyle = col; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText(txt, X, Y); };
  // the face of a cartridge or boxed board: what faces forward on the shelf, and what you see when it is plugged in
  async function frontCanvas(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), f = g.family, aes = g.art.variant === 'aes';
    if (f === 'neogeo' || f === 'igs' || f === 'pgm2' || f === 'cps1' || f === 'cps2' || f === 'f3' || f === 'atomiswave' || f === 'naomi') return cartCanvas(g, W, H);
    if (f === 'neogeo') {
      plastic(x, W, H, aes ? '#1a1a1c' : '#202022', 10);
      if (aes) { await labelInto(x, g, W * 0.08, H * 0.08, W * 0.84, H * 0.74); badge(x, 'NEO·GEO', W * 0.08, H * 0.94, H * 0.07, '#d8d8d8'); }
      else { await labelInto(x, g, W * 0.07, H * 0.1, W * 0.86, H * 0.62); badge(x, 'MVS', W * 0.08, H * 0.88, H * 0.1, '#e3c34d'); x.fillStyle = '#0c0c0d'; for (let i = 0; i < 6; i++) x.fillRect(W * 0.45 + i * W * 0.08, H * 0.8, W * 0.05, H * 0.1); }
    } else if (f === 'igs') {
      plastic(x, W, H, '#6c7077', 8); await labelInto(x, g, W * 0.1, H * 0.12, W * 0.8, H * 0.62); badge(x, 'PGM', W * 0.1, H * 0.92, H * 0.11, '#f0f0f0'); badge(x, 'IGS', W * 0.72, H * 0.92, H * 0.08, '#c33');
    } else if (f === 'cps2') {
      const col = /\(.*(USA|US )/.test(g.title) ? '#1f4fa0' : /\(.*Japan/.test(g.title) ? '#7a8a8f' : /\(.*Asia/.test(g.title) ? '#2f7d3a' : '#1f4fa0';
      plastic(x, W, H, col, 6); for (let i = 0; i < 9; i++) { x.fillStyle = '#0003'; x.fillRect(W * 0.1, H * 0.06 + i * 6, W * 0.8, 2.5); }
      await labelInto(x, g, W * 0.1, H * 0.2, W * 0.8, H * 0.56); badge(x, 'CAPCOM', W * 0.1, H * 0.92, H * 0.06, '#fff'); badge(x, 'CPS-2', W * 0.6, H * 0.92, H * 0.06, '#ffd23a');
    } else if (f === 'ms32') {
      return ms32Cart(g, W, H);
    } else if (f === 'cps3') {
      return cps3Cart(g, W, H);
    } else if (f === 'cps3-old') {
      plastic(x, W, H, '#151516', 8); await labelInto(x, g, W * 0.1, H * 0.1, W * 0.8, H * 0.64); badge(x, 'CPS III', W * 0.1, H * 0.92, H * 0.1, '#e6e6e6');
    } else if (f === 'atomiswave') {
      plastic(x, W, H, '#131417', 8); await labelInto(x, g, W * 0.12, H * 0.08, W * 0.76, H * 0.68); badge(x, 'ATOMISWAVE', W * 0.1, H * 0.9, H * 0.06, '#7fd4ff');
    } else if (f === 'f3-old') {
      plastic(x, W, H, '#8a8e94', 8); await labelInto(x, g, W * 0.08, H * 0.12, W * 0.62, H * 0.72); badge(x, 'TAITO', W * 0.74, H * 0.3, H * 0.1, '#1d3f9a'); badge(x, 'F3', W * 0.76, H * 0.6, H * 0.2, '#1d3f9a');
    } else {                                                   // CPS-1 / MS32 / anything else: a board with a label sticker
      const b = pcbCanvas(g, W, H, { noTitle: true }); x.drawImage(b, 0, 0);
      await labelInto(x, g, W * 0.52, H * 0.12, W * 0.38, H * 0.42);
      if (f === 'cps1') badge(x, 'CPS-1', W * 0.54, H * 0.68, H * 0.1, '#ffd23a'); if (f === 'ms32') badge(x, 'MS32', W * 0.54, H * 0.68, H * 0.1, '#ffd23a');
    }
    return c;
  }
  // the end label of a cartridge on the shelf (title running up the spine)
  // the end of an IGS PGM cart: the red shell's edge with the label strip on it (IGS logo, title, PGM badge), drawn lying
  // landscape (210 x 35 mm)
  async function igsEnd(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d');
    const sh = x.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(225,40,44,.95)'); sh.addColorStop(1, 'rgba(130,8,14,.95)'); 
    // the end, front face down: notches cut out of its bottom-left and bottom-right corners (turned for the shelf, they're on the
    // right side), and a seam near each end
    const nw = W * 0.032, nh = H * 0.32, r = H * 0.12;
    const endPath = () => { x.beginPath(); x.moveTo(r, 0); x.lineTo(W - r, 0); x.quadraticCurveTo(W, 0, W, r); x.lineTo(W, H - nh); x.lineTo(W - nw, H - nh); x.lineTo(W - nw, H); x.lineTo(nw, H); x.lineTo(nw, H - nh); x.lineTo(0, H - nh); x.lineTo(0, r); x.quadraticCurveTo(0, 0, r, 0); x.closePath(); };
    endPath(); x.fillStyle = sh; x.fill(); x.strokeStyle = '#4a0306'; x.lineWidth = 1.5; x.stroke();
    x.fillStyle = 'rgba(60,0,4,.65)'; x.fillRect(0, H - nh, nw, 2); x.fillRect(W - nw, H - nh, nw, 2); x.fillRect(nw - 2, H - nh, 2, nh); x.fillRect(W - nw, H - nh, 2, nh);
    x.fillStyle = 'rgba(60,0,4,.45)'; x.fillRect(nw + W * 0.012, H * 0.08, 1.5, H * 0.84); x.fillRect(W - nw - W * 0.014, H * 0.08, 1.5, H * 0.84);
    x.fillStyle = '#5a0408'; x.fillRect(0, H * 0.48, W, H * 0.04);
    const L = { x: W * 0.055, y: H * 0.12, w: W * 0.89, h: H * 0.6 };
    const lab = await img(g.art.label);
    x.save(); rr(x, L.x, L.y, L.w, L.h, 2); x.clip();
    if (lab) (noteLabel(L), S.drawCover(x, lab, L.x, L.y, L.w, L.h));
    else {
      const R = rng(hash(g.name + 'e')), hue = Math.floor(R() * 360), bg = x.createLinearGradient(L.x, 0, L.x + L.w, 0);
      bg.addColorStop(0, `hsl(${hue},70%,55%)`); bg.addColorStop(1, `hsl(${(hue + 50) % 360},70%,35%)`); x.fillStyle = bg; x.fillRect(L.x, L.y, L.w, L.h);
      const t2 = await img(g.art.title || g.art.flyer); if (t2) { x.globalAlpha = 0.35; S.drawCover(x, t2, L.x + L.w * 0.2, L.y, L.w * 0.6, L.h); x.globalAlpha = 1; }
      x.fillStyle = '#c3121c'; x.font = `italic 900 ${L.h * 0.62}px Georgia, serif`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('IGS', L.x + L.w * 0.02, L.y + L.h * 0.52);
      rr(x, L.x + L.w * 0.86, L.y + L.h * 0.15, L.w * 0.12, L.h * 0.7, 2); x.fillStyle = '#1d2b6b'; x.fill(); x.fillStyle = '#e9d27a'; x.font = `700 ${L.h * 0.42}px Georgia, serif`; x.textAlign = 'center'; x.fillText('PGM', L.x + L.w * 0.92, L.y + L.h * 0.52);
      const t = labelTitle(g), f = s2 => `900 ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, L.w * 0.6, L.h * 0.62, f);
      x.font = f(sz); x.textAlign = 'center'; x.lineWidth = sz * 0.16; x.strokeStyle = '#000b'; x.strokeText(t, L.x + L.w * 0.5, L.y + L.h * 0.52); x.fillStyle = '#fff'; x.fillText(t, L.x + L.w * 0.5, L.y + L.h * 0.52);
    }
    x.restore(); x.strokeStyle = '#0006'; rr(x, L.x, L.y, L.w, L.h, 2); x.stroke();
    return c;
  }
  async function igsLabel(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), L = { x: 0, y: 0, w: W, h: H }, lab = await img(g.art.label);
    if (lab) { noteLabel({ w: W, h: H }); S.drawCover(x, lab, 0, 0, W, H); return c; }
    const R = rng(hash(g.name + 'e')), hue = Math.floor(R() * 360), bg = x.createLinearGradient(0, 0, W, 0);
    bg.addColorStop(0, `hsl(${hue},70%,55%)`); bg.addColorStop(1, `hsl(${(hue + 50) % 360},70%,35%)`); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const t2 = await img(g.art.title || g.art.flyer); if (t2) { x.globalAlpha = 0.35; S.drawCover(x, t2, L.w * 0.2, 0, L.w * 0.6, L.h); x.globalAlpha = 1; }
    x.fillStyle = '#c3121c'; x.font = `italic 900 ${L.h * 0.55}px Georgia, serif`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('IGS', L.w * 0.02, L.h * 0.52);
    rr(x, L.w * 0.87, L.h * 0.15, L.w * 0.11, L.h * 0.7, 2); x.fillStyle = '#1d2b6b'; x.fill(); x.fillStyle = '#e9d27a'; x.font = `700 ${L.h * 0.38}px Georgia, serif`; x.textAlign = 'center'; x.fillText('PGM', L.w * 0.925, L.h * 0.52);
    const t = labelTitle(g), f = s2 => `900 ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, L.w * 0.62, L.h * 0.55, f);
    x.font = f(sz); x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = sz * 0.16; x.strokeStyle = '#000b'; x.strokeText(t, L.w * 0.5, L.h * 0.52); x.fillStyle = '#fff'; x.fillText(t, L.w * 0.5, L.h * 0.52);
    return c;
  }
  async function spineCanvas(g, W, H) {
    if (g.family === 'igs') {
      // the exact shape of a real IGS end (assets/arcade/shells/igs-end.png, the label area cleared), with the game's label on it
      const shell = await loadShell('igs-end');
      if (shell) {
        const c = S.newCanvas(W, H), x = c.getContext('2d'); x.drawImage(shell, 0, 0, W, H);
        const L = { x: W * 38 / 208, y: H * 75 / 1164, w: W * 110 / 208, h: H * 1017 / 1164 };
        const lab = turn(await igsLabel(g, Math.round(L.h), Math.round(L.w)), true);
        x.drawImage(lab, L.x, L.y, L.w, L.h); x.strokeStyle = '#0006'; x.lineWidth = 1; x.strokeRect(L.x, L.y, L.w, L.h);
        // a little of the shell's gloss over the label
        const gl = x.createLinearGradient(L.x, 0, L.x + L.w, 0); gl.addColorStop(0, '#ffffff22'); gl.addColorStop(0.4, '#ffffff00'); x.fillStyle = gl; x.fillRect(L.x, L.y, L.w, L.h);
        return c;
      }
      return turn(await igsEnd(g, H, W), true);
    }
    if (cartKind(g) === 'mvs') return turn(await mvsEnd(g, H, W), true);
    const c = S.newCanvas(W, H), x = c.getContext('2d'), f = g.family, aes = g.art.variant === 'aes';
    const col = f === 'igs' ? '#5e6269' : '#1a1a1c'; plastic(x, W, H, col, 3);
    const R = rng(hash(g.name + 's')), hue = Math.floor(R() * 360);
    const band = x.createLinearGradient(0, 0, W, 0); band.addColorStop(0, `hsl(${hue},70%,${aes ? 30 : 45}%)`); band.addColorStop(1, `hsl(${(hue + 30) % 360},80%,${aes ? 18 : 28}%)`);
    rr(x, 3, H * 0.04, W - 6, H * 0.92, 2); x.fillStyle = band; x.fill();
    const lab = await img(g.art.label || g.art.title); if (lab) { x.save(); rr(x, 3, H * 0.04, W - 6, H * 0.92, 2); x.clip(); x.globalAlpha = 0.25; S.drawCover(x, lab, 3, H * 0.04, W - 6, H * 0.92); x.restore(); }
    x.save(); x.translate(W / 2, H * 0.5); x.rotate(-Math.PI / 2);
    const t = spineTitle(g), fnt = s => `900 ${s}px Impact, "Arial Black", sans-serif`, sz = Math.min(W * 0.5, fit(x, t, H * 0.68, W * 0.5, fnt));
    x.font = fnt(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = sz * 0.18; x.strokeStyle = '#000c'; x.strokeText(t, -H * 0.06, 0); x.fillStyle = '#fff'; x.fillText(t, -H * 0.06, 0);
    x.font = `900 ${W * 0.26}px Arial Black, Arial`; x.fillStyle = f === 'igs' ? '#ff5a4a' : aes ? '#dcdcdc' : '#f1cd4b'; x.fillText(f === 'igs' ? 'PGM' : aes ? 'AES' : 'MVS', H * 0.38, 0);
    x.restore();
    return c;
  }

  // ---------------------------------------------------------------- Neo Geo / IGS cartridges and the AES box
  // Real sizes (mm). AES cart 190.5 x 146.05 x 31.75, always black; its box is a little bigger, with the clip on the right.
  // MVS cart 190 x 136 x 25 (black, or see-through smoke / blue / green; vents, caution sticker, title on the end label); IGS PGM cart 210 x 150 x 35 (translucent red, label on its end); PGM2 cart 254 x 165 x 35
  // (opaque red, PGM2 plate and label on top). Carts are drawn as photographed: lying landscape,
  // edge connector along the bottom. To plug into the side slot they turn a quarter turn, connector to the right.
  const CART = { aes: { w: 190.5, h: 146.05, d: 31.75 }, mvs: { w: 190, h: 136, d: 25 }, igs: { w: 210, h: 150, d: 35 }, pgm2: { w: 254, h: 195, d: 35 }, cps1: { w: 258, h: 350, d: 99 }, cps2: { w: 270, h: 400, d: 80 }, f3: { w: 298.5, h: 238.1, d: 33 }, aw: { w: 100, h: 90, d: 30 }, naomi: { w: 134, h: 106, d: 35 } };
  const BOX = { w: 160, h: 205, d: 42 };
  const isAes = g => g.family === 'neogeo' && (g.art.variant ? g.art.variant === 'aes' : (S.arcade && S.arcade.neoDefault) === 'aes');
  const cartKind = g => g.family === 'igs' ? 'igs' : g.family === 'pgm2' ? 'pgm2' : g.family === 'cps1' ? 'cps1' : g.family === 'cps2' ? 'cps2' : g.family === 'f3' ? 'f3' : g.family === 'atomiswave' ? 'aw' : g.family === 'naomi' ? 'naomi' : g.family === 'neogeo' ? (isAes(g) ? 'aes' : 'mvs') : null;
  // width / height of the thing as it sits plugged in (carts are turned)
  const plugAspect = g => { if (g.family === 'naomi') return g.gdrom ? 1 / NAOMI_UNIT + NAOMI_DRIVE + 0.03 : 1 / NAOMI_UNIT; const k = cartKind(g); if (k) return CART[k].h / CART[k].w; return (FAM[g.family] || FAM.regular).plug; };
  const coverImg = g => img(g.art.cover || g.art.flyer || g.art.title || g.art.snap || g.art.label);
  function neoLogo(x, cx, cy, r) {
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fillStyle = '#f4f4f4'; x.fill(); x.lineWidth = r * 0.08; x.strokeStyle = '#1d4fa8'; x.stroke();
    x.fillStyle = '#1d4fa8'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 italic ${r * 0.62}px "Arial Black", Arial, sans-serif`;
    x.fillText('NEO', cx, cy - r * 0.3); x.fillText('GEO', cx, cy + r * 0.36); x.restore();
  }
  // IGS PGM: see-through red shell, a grille of ribs across the top, the board dimly inside, connector along the back
  function pgmCanvas(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), bh = H;
    // the board seen through the shell
    x.fillStyle = '#2a0a0a'; x.fillRect(W * 0.06, H * 0.06, W * 0.88, bh * 0.86);
    x.fillStyle = '#3d1210'; for (let i = 0; i < 6; i++) x.fillRect(W * (0.12 + i * 0.13), H * 0.3, W * 0.09, H * 0.12);
    // the shell
    const g1 = x.createLinearGradient(0, 0, W, H); g1.addColorStop(0, 'rgba(235,40,40,.82)'); g1.addColorStop(0.5, 'rgba(200,18,24,.78)'); g1.addColorStop(1, 'rgba(150,8,14,.88)');
    rr(x, 0, 0, W, bh, W * 0.025); x.fillStyle = g1; x.fill(); x.strokeStyle = '#5a0408'; x.lineWidth = 2; x.stroke();
    x.strokeStyle = 'rgba(255,170,160,.35)'; x.lineWidth = 1.2; rr(x, 3, 3, W - 6, bh - 6, W * 0.02); x.stroke();
    // grille ribs
    for (let i = 0; i < 13; i++) { const y = bh * (0.14 + i * 0.045); x.fillStyle = 'rgba(90,0,6,.55)'; x.fillRect(W * 0.1, y, W * 0.8, bh * 0.016); x.fillStyle = 'rgba(255,160,150,.18)'; x.fillRect(W * 0.1, y + bh * 0.016, W * 0.8, bh * 0.008); }
    for (const [px, py] of [[0.1, 0.08], [0.9, 0.08], [0.1, 0.8], [0.9, 0.8]]) { x.strokeStyle = 'rgba(80,0,6,.7)'; x.lineWidth = 2; x.beginPath(); x.moveTo(W * px - 6, bh * py); x.lineTo(W * px + 6, bh * py); x.moveTo(W * px, bh * py - 6); x.lineTo(W * px, bh * py + 6); x.stroke(); }
    // serial sticker
    x.fillStyle = '#eeeae0'; x.fillRect(W * 0.44, bh * 0.83, W * 0.12, bh * 0.06); x.fillStyle = '#555'; x.font = `${bh * 0.035}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(hash(g.name) % 900000 + 100000), W * 0.5, bh * 0.86);
    return c;
  }
  // PGM2 (from photos): red or navy blue. Two raised shoulders at the top corners with vent slots, the big lid with softly
  // bevelled sides, the black PGM2 plate (silver script and frame), the label sticker under it, a seam, then the front bumper that
  // scoops up in the middle where the gold edge connector comes out, IGS moulded into its right end.
  const pgm2Col = g => g.art.shell === 'blue' ? '#27386b' : '#9c1f27';
  async function pgm2Canvas(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), base = pgm2Col(g), u = W / 254;
    H = H / 0.965;                                                  // a shorter connector: the cart is drawn into the top 96.5%
    const lite = S.shade(base, 0.12), dark = S.shade(base, -0.3), deep = S.shade(base, -0.5);
    // the gold connector (behind the bumper)
    x.fillStyle = '#3d6b3a'; x.fillRect(W * 0.27, H * 0.86, W * 0.44, H * 0.105);
    for (let i = 0; i < 30; i++) { const px = W * (0.28 + i * 0.0142); if (i === 4) continue; x.fillStyle = '#e0bb5a'; x.fillRect(px, H * 0.88, W * 0.009, H * 0.082); x.fillStyle = '#9b7a2a'; x.fillRect(px + W * 0.009, H * 0.88, W * 0.002, H * 0.082); }
    // the shoulders with their vents
    for (const sx of [0.065, 0.665]) {
      rr(x, W * sx, 0, W * 0.27, H * 0.1, 6 * u); const sg = x.createLinearGradient(0, 0, 0, H * 0.1); sg.addColorStop(0, lite); sg.addColorStop(1, base); x.fillStyle = sg; x.fill(); x.strokeStyle = deep; x.lineWidth = 1.5; x.stroke();
      for (let i = 0; i < 16; i++) { x.fillStyle = deep; rr(x, W * (sx + 0.035 + i * 0.0128), H * 0.02, W * 0.0055, H * 0.042, 1); x.fill(); }
    }
    // the gap between the shoulders
    x.fillStyle = dark; x.fillRect(W * 0.335, H * 0.03, W * 0.33, H * 0.06);
    // the lid
    const lid = () => { x.beginPath(); x.moveTo(W * 0.03, H * 0.075); x.lineTo(W * 0.97, H * 0.075); x.quadraticCurveTo(W * 0.995, H * 0.075, W * 0.995, H * 0.11); x.lineTo(W, H * 0.79); x.lineTo(0, H * 0.79); x.lineTo(W * 0.005, H * 0.11); x.quadraticCurveTo(W * 0.005, H * 0.075, W * 0.03, H * 0.075); x.closePath(); };
    const lg = x.createLinearGradient(0, H * 0.075, 0, H * 0.79); lg.addColorStop(0, lite); lg.addColorStop(0.6, base); lg.addColorStop(1, S.shade(base, -0.08));
    lid(); x.fillStyle = lg; x.fill(); x.strokeStyle = deep; x.lineWidth = 1.5; x.stroke();
    // bevelled sides of the lid
    for (const [a, b2] of [[0.005, 0.045], [0.955, 0.995]]) { const bg2 = x.createLinearGradient(W * a, 0, W * b2, 0); bg2.addColorStop(0, a < 0.5 ? '#0003' : '#0000'); bg2.addColorStop(1, a < 0.5 ? '#0000' : '#0003'); x.fillStyle = bg2; x.fillRect(W * a, H * 0.1, W * 0.04, H * 0.69); }
    x.fillStyle = '#ffffff16'; x.fillRect(W * 0.03, H * 0.08, W * 0.94, H * 0.006);
    // the seam and the little slot on its left
    x.fillStyle = deep; x.fillRect(0, H * 0.785, W, H * 0.012); x.fillStyle = '#ffffff12'; x.fillRect(0, H * 0.797, W, H * 0.004);
    // the bumper, scooping up over the connector
    const bump = () => { x.beginPath(); x.moveTo(0, H * 0.8); x.lineTo(W, H * 0.8); x.lineTo(W, H * 0.9); x.quadraticCurveTo(W, H * 0.935, W * 0.97, H * 0.935); x.lineTo(W * 0.8, H * 0.935);
      x.bezierCurveTo(W * 0.74, H * 0.935, W * 0.74, H * 0.885, W * 0.68, H * 0.885); x.lineTo(W * 0.32, H * 0.885); x.bezierCurveTo(W * 0.26, H * 0.885, W * 0.26, H * 0.935, W * 0.2, H * 0.935);
      x.lineTo(W * 0.03, H * 0.935); x.quadraticCurveTo(0, H * 0.935, 0, H * 0.9); x.closePath(); };
    const bgr = x.createLinearGradient(0, H * 0.8, 0, H * 0.935); bgr.addColorStop(0, S.shade(base, 0.04)); bgr.addColorStop(0.5, base); bgr.addColorStop(1, dark);
    bump(); x.fillStyle = bgr; x.fill(); x.strokeStyle = deep; x.lineWidth = 1.5; x.stroke();
    // the ridge following the scoop
    x.strokeStyle = S.shade(base, 0.2); x.lineWidth = 1.5 * u; x.beginPath(); x.moveTo(W * 0.02, H * 0.86); x.lineTo(W * 0.2, H * 0.86); x.bezierCurveTo(W * 0.26, H * 0.86, W * 0.26, H * 0.835, W * 0.32, H * 0.835); x.lineTo(W * 0.68, H * 0.835); x.bezierCurveTo(W * 0.74, H * 0.835, W * 0.74, H * 0.86, W * 0.8, H * 0.86); x.lineTo(W * 0.98, H * 0.86); x.stroke();
    x.fillStyle = '#0a0a0a'; x.fillRect(W * 0.065, H * 0.81, W * 0.02, H * 0.012);
    // IGS moulded on the bumper's right end
    x.save(); x.translate(W * 0.9, H * 0.865); x.font = `italic 700 ${H * 0.06}px Georgia, serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = S.shade(base, 0.2); x.fillText('IGS', -1, -1); x.fillStyle = deep; x.fillText('IGS', 1, 1); x.fillStyle = base; x.fillText('IGS', 0, 0); x.restore();
    // the PGM2 plate
    const P = { x: W * 0.32, y: H * 0.14, w: W * 0.36, h: H * 0.19 };
    rr(x, P.x, P.y, P.w, P.h, 4 * u); x.fillStyle = '#0b0b0c'; x.fill();
    x.strokeStyle = '#c9ccd1'; x.lineWidth = 1.4 * u; rr(x, P.x + P.w * 0.02, P.y + P.h * 0.05, P.w * 0.96, P.h * 0.9, 3 * u); x.stroke();
    const sil = x.createLinearGradient(P.x, P.y, P.x + P.w, P.y + P.h); sil.addColorStop(0, '#f4f5f7'); sil.addColorStop(0.5, '#a9adb4'); sil.addColorStop(1, '#eceef1');
    x.fillStyle = sil; x.textBaseline = 'middle'; x.textAlign = 'center';
    x.font = `italic 400 ${P.h * 0.55}px "Brush Script MT", "Segoe Script", "URW Chancery L", cursive`; x.fillText('PGM', P.x + P.w * 0.42, P.y + P.h * 0.56);
    x.font = `900 ${P.h * 0.82}px "Arial Black", Arial, sans-serif`; x.fillText('2', P.x + P.w * 0.78, P.y + P.h * 0.48);
    // the label sticker
    await labelInto(x, g, W * 0.235, H * 0.42, W * 0.53, H * 0.2);
    return c;
  }

  // MVS: two bands of vent slots, the yellow caution sticker between them, the arrow pointing at the connector end
  const MVS_SHELLS = {
    black: ['#1b1b1e', 1], grey: ['#6b6e73', 1], white: ['#e6e6e2', 1], red: ['#b3181f', 1], blue: ['#1d4fb0', 1], green: ['#23864a', 1], yellow: ['#e7c21c', 1], orange: ['#e56a12', 1], purple: ['#5b2c91', 1], pink: ['#e2629a', 1],
    smoke: ['rgba(70,72,78,.86)', 0], clearblue: ['rgba(30,110,220,.78)', 0], cleargreen: ['rgba(40,170,90,.75)', 0], clearred: ['rgba(215,30,40,.75)', 0], clearyellow: ['rgba(235,200,40,.7)', 0],
    clearorange: ['rgba(240,120,30,.72)', 0], clearpurple: ['rgba(120,60,190,.75)', 0], clear: ['rgba(210,215,222,.55)', 0] };
  const MVS_SHELL_NAMES = [['black', 'Black'], ['grey', 'Grey'], ['white', 'White'], ['red', 'Red'], ['blue', 'Blue'], ['green', 'Green'], ['yellow', 'Yellow'], ['orange', 'Orange'], ['purple', 'Purple'], ['pink', 'Pink'],
    ['smoke', 'Clear smoke'], ['clearblue', 'Clear blue'], ['cleargreen', 'Clear green'], ['clearred', 'Clear red'], ['clearyellow', 'Clear yellow'], ['clearorange', 'Clear orange'], ['clearpurple', 'Clear purple'], ['clear', 'Clear']];
  const mvsShell = g => MVS_SHELLS[g.art.shell] || MVS_SHELLS[{ blue: 'clearblue', green: 'cleargreen' }[g.art.shell]] || MVS_SHELLS.black;
  function mvsCanvas(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), bh = H, [col, opaque] = mvsShell(g);
    if (!opaque) { x.fillStyle = '#163b2a'; x.fillRect(W * 0.05, H * 0.05, W * 0.9, bh * 0.88); x.fillStyle = '#1f4d37'; for (let i = 0; i < 5; i++) x.fillRect(W * (0.1 + i * 0.17), H * 0.4, W * 0.11, H * 0.12); }
    rr(x, 0, 0, W, bh, W * 0.025); x.fillStyle = col; x.fill();
    const sh = x.createLinearGradient(0, 0, 0, bh); sh.addColorStop(0, '#ffffff1e'); sh.addColorStop(0.5, '#ffffff00'); sh.addColorStop(1, '#00000040'); x.fillStyle = sh; x.fill();
    x.strokeStyle = '#000a'; x.lineWidth = 2; x.stroke(); x.strokeStyle = '#ffffff22'; x.lineWidth = 1; rr(x, 3, 3, W - 6, bh - 6, W * 0.02); x.stroke();
    // vent bands, each split in four
    for (const y0 of [0.12, 0.6]) for (let i = 0; i < 5; i++) for (let q = 0; q < 4; q++) {
      const X = W * (0.08 + q * 0.21), y = bh * (y0 + i * 0.045); x.fillStyle = opaque ? '#050506' : 'rgba(0,0,0,.45)'; x.fillRect(X, y, W * 0.2, bh * 0.02); x.fillStyle = '#ffffff10'; x.fillRect(X, y + bh * 0.02, W * 0.2, bh * 0.006);
    }
    // caution sticker
    const Y = { x: W * 0.3, y: bh * 0.4, w: W * 0.4, h: bh * 0.12 }; rr(x, Y.x, Y.y, Y.w, Y.h, 2); x.fillStyle = '#e9b81e'; x.fill();
    x.strokeStyle = '#3a2a00'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(Y.x + Y.h * 0.55, Y.y + Y.h * 0.15); x.lineTo(Y.x + Y.h * 0.9, Y.y + Y.h * 0.7); x.lineTo(Y.x + Y.h * 0.2, Y.y + Y.h * 0.7); x.closePath(); x.stroke();
    x.fillStyle = '#3a2a00'; x.font = `700 ${Y.h * 0.18}px Arial`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('CAUTION', Y.x + Y.h * 0.12, Y.y + Y.h * 0.86);
    ['PLEASE INSERT A GAME CARTRIDGE CORRECTLY.', 'INSERTING A CARTRIDGE THE WRONG WAY', 'COULD CAUSE DAMAGE.'].forEach((t, i) => { x.font = `700 ${fit(x, 'PLEASE INSERT A GAME CARTRIDGE CORRECTLY.', Y.w * 0.66, Y.h * 0.15, s2 => `700 ${s2}px Arial`)}px Arial`; x.fillText(t, Y.x + Y.w * 0.3, Y.y + Y.h * (0.25 + i * 0.25)); });
    // the arrow toward the connector
    x.fillStyle = '#d9dde2'; x.beginPath(); x.moveTo(W * 0.47, bh * 0.88); x.lineTo(W * 0.53, bh * 0.88); x.lineTo(W * 0.5, bh * 0.97); x.closePath(); x.fill();
    return c;
  }
  // the MVS end label, drawn lying (190 x 25 mm): the user's label art across it, or the plain silver SNK label - MVS NEO-GEO
  // logo, the title in big black letters, serial numbers either side, SNK at the end
  async function mvsEnd(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), [col] = mvsShell(g);
    rr(x, 0, 0, W, H, H * 0.14); x.fillStyle = col; x.fill(); x.fillStyle = '#00000030'; x.fillRect(0, H * 0.8, W, H * 0.2);
    const L = { x: W * 0.02, y: H * 0.14, w: W * 0.96, h: H * 0.64 }, lab = await img(g.art.label);
    x.save(); rr(x, L.x, L.y, L.w, L.h, 2); x.clip();
    if (lab) (noteLabel(L), S.drawCover(x, lab, L.x, L.y, L.w, L.h));
    else {
      const sg = x.createLinearGradient(0, L.y, 0, L.y + L.h); sg.addColorStop(0, '#f4f4f2'); sg.addColorStop(0.5, '#d9dadb'); sg.addColorStop(1, '#eeeeec'); x.fillStyle = sg; x.fillRect(L.x, L.y, L.w, L.h);
      x.fillStyle = '#111'; x.textBaseline = 'middle';
      x.save(); x.translate(L.x + L.h * 0.3, L.y + L.h / 2); x.rotate(Math.PI / 2); x.textAlign = 'center'; x.font = `italic 900 ${L.h * 0.3}px Arial Black, Arial`; x.fillText('MVS', 0, 0); x.restore();
      x.save(); x.translate(L.x + L.h * 0.62, L.y + L.h / 2); x.rotate(Math.PI / 2); x.textAlign = 'center'; x.font = `700 ${L.h * 0.16}px Georgia, serif`; x.fillText('NEO·GEO', 0, 0); x.restore();
      x.fillStyle = '#ccc'; x.fillRect(L.x + L.h * 0.85, L.y + L.h * 0.08, 1.5, L.h * 0.84);
      const t = labelTitle(g).toUpperCase(), f = s2 => `700 ${s2}px "Helvetica Neue", Arial, sans-serif`, sz = fit(x, t, L.w * 0.58, L.h * 0.5, f), sn = String(hash(g.name) % 900000 + 100000).padStart(6, '0');
      x.font = f(sz); x.textAlign = 'center'; x.fillStyle = '#121212'; x.fillText(t, L.x + L.w * 0.5, L.y + L.h * 0.55);
      x.font = `${L.h * 0.17}px Arial`; x.fillStyle = '#333'; x.fillText(sn, L.x + L.w * 0.14, L.y + L.h * 0.55); x.fillText(sn, L.x + L.w * 0.86, L.y + L.h * 0.62);
      x.font = `${L.h * 0.1}px Arial`; x.fillText(`© ${(g.maker || 'SNK').split(/[ (]/)[0].toUpperCase()} ${g.year || ''}  MADE IN JAPAN.`, L.x + L.w * 0.86, L.y + L.h * 0.25);
      x.save(); x.translate(L.x + L.w - L.h * 0.25, L.y + L.h / 2); x.rotate(Math.PI / 2); x.textAlign = 'center'; x.font = `italic 900 ${L.h * 0.28}px Arial Black, Arial`; x.fillStyle = '#111'; x.fillText('SNK', 0, 0); x.restore();
    }
    x.restore(); x.strokeStyle = '#0007'; rr(x, L.x, L.y, L.w, L.h, 2); x.stroke();
    return c;
  }
  // CPS-1, as the grey CP System unit (350 x 259 x 99 mm) seen from above: the raised card holder with the game's label at the
  // top left, the small white system sticker, the black plate with the speaker grille, holes, button and cross, the silver
  // knob, and the blue edge connector sticking out of the front
  // CPS-1 as the CP System (Dash) unit, seen from the card side as in the photos: portrait, about 258 x 350 mm, smoky dark grey.
  // Edge connector out of the top end, screw holes in the corners, two round knobs (the right one VOLUME), the speaker grille top
  // right, CAPCOM moulded big on the left, the AAMA and CP SYSTEM serial stickers, and the raised card holder in the lower right
  // with the game's tall label card in it.
  // a logo moulded into a shell, in the shell's own colour: its outline as a shallow recess, its letters raised (lit from the
  // top left, shadowed bottom right) - the shapes come from the logo picture (assets/arcade/logos), the colours from the shell
  const mouldMasks = {};
  async function mouldLogo(x, file, cx, cy, w, base, u = 1) {
    const im = await loadLogo(file); if (!im) return;
    const h = w * im.height / im.width, X = cx - w / 2, Y = cy - h / 2, key = file + '|' + Math.round(w);
    if (!mouldMasks[key]) {
      // two masks at this size: the whole logo, and its letters (the light parts inside the outline)
      const cw = Math.max(1, Math.round(w)), ch = Math.max(1, Math.round(h)), all = S.newCanvas(cw, ch), let_ = S.newCanvas(cw, ch);
      const ax = all.getContext('2d'); ax.drawImage(im, 0, 0, cw, ch); const id = ax.getImageData(0, 0, cw, ch), ld = new ImageData(cw, ch);
      for (let i = 0; i < id.data.length; i += 4) { const r = id.data[i], g2 = id.data[i + 1], b = id.data[i + 2], a = id.data[i + 3]; const lit = (r + g2) / 2 - b; ld.data[i + 3] = a > 40 && lit > 60 ? 255 : 0; }
      let_.getContext('2d').putImageData(ld, 0, 0); mouldMasks[key] = { all, let_ };
    }
    const { all, let_ } = mouldMasks[key];
    const tint = (mask, col) => { const t = S.newCanvas(mask.width, mask.height), tx = t.getContext('2d'); tx.drawImage(mask, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = col; tx.fillRect(0, 0, t.width, t.height); return t; };
    const d = Math.max(1, 1.1 * u);
    // the recess: a dark rim at its top left (the wall in shadow), light at its bottom right, its floor a touch darker
    x.drawImage(tint(all, S.shade(base, -0.38)), X - d * 0.6, Y - d * 0.6, w, h); x.drawImage(tint(all, S.shade(base, 0.16)), X + d * 0.6, Y + d * 0.6, w, h);
    x.drawImage(tint(all, S.shade(base, -0.12)), X, Y, w, h);
    // the letters standing up out of it
    x.drawImage(tint(let_, S.shade(base, 0.3)), X - d, Y - d, w, h); x.drawImage(tint(let_, S.shade(base, -0.42)), X + d, Y + d, w, h);
    x.drawImage(tint(let_, base), X, Y, w, h);
  }
  async function cps1Canvas(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 258, top = H * 0.03;
    // the connector sticking out of the top
    x.fillStyle = '#9a9a92'; x.fillRect(W * 0.3, 0, W * 0.4, top + 4); for (let i = 0; i < 36; i++) { x.fillStyle = '#d6c27a'; x.fillRect(W * (0.31 + i * 0.0108), H * 0.004, W * 0.006, top - H * 0.006); }
    // the body
    const bg = x.createLinearGradient(0, top, W, H); bg.addColorStop(0, 'rgba(92,96,99,.97)'); bg.addColorStop(0.5, 'rgba(74,77,80,.97)'); bg.addColorStop(1, 'rgba(58,61,64,.98)');
    rr(x, 0, top, W, H - top, 16 * u); x.fillStyle = bg; x.fill(); x.strokeStyle = '#1c1d1f'; x.lineWidth = 2; x.stroke();
    x.strokeStyle = '#ffffff1a'; x.lineWidth = 1.2; rr(x, 3 * u, top + 3 * u, W - 6 * u, H - top - 6 * u, 13 * u); x.stroke();
    const hole = (hx, hy, r = 5) => { x.beginPath(); x.arc(W * hx, H * hy, r * u, 0, TAU); x.fillStyle = '#2b2d2f'; x.fill(); x.beginPath(); x.arc(W * hx, H * hy, r * 0.55 * u, 0, TAU); x.fillStyle = '#0b0b0c'; x.fill(); };
    hole(0.1, 0.075); hole(0.86, 0.075); hole(0.1, 0.94);
    // the two knobs
    const knob = (kx, ky) => { const r = 13 * u, kg = x.createRadialGradient(W * kx - r * 0.3, H * ky - r * 0.3, r * 0.1, W * kx, H * ky, r); kg.addColorStop(0, '#e4e5e6'); kg.addColorStop(1, '#9fa2a5');
      x.beginPath(); x.arc(W * kx, H * ky, r + 2 * u, 0, TAU); x.fillStyle = '#2f3133'; x.fill(); x.beginPath(); x.arc(W * kx, H * ky, r, 0, TAU); x.fillStyle = kg; x.fill();
      x.strokeStyle = '#7d8084'; x.lineWidth = 1.2 * u; x.beginPath(); x.moveTo(W * kx - r * 0.6, H * ky); x.lineTo(W * kx + r * 0.6, H * ky); x.moveTo(W * kx, H * ky - r * 0.6); x.lineTo(W * kx, H * ky + r * 0.6); x.stroke(); };
    knob(0.08, 0.135); knob(0.5, 0.12);
    x.fillStyle = '#b5b8bb'; x.font = `700 ${7 * u}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('VOLUME', W * 0.5, H * 0.175);
    x.font = `700 ${10 * u}px Arial`; x.fillText('−', W * 0.43, H * 0.105); x.fillText('+', W * 0.57, H * 0.105);
    // the speaker grille
    const G = { x: W * 0.6, y: H * 0.12, w: W * 0.28, h: H * 0.255 };
    for (let i = 0; i < 18; i++) { const y = G.y + i * G.h / 18; x.fillStyle = '#0d0d0e'; x.fillRect(G.x, y, G.w, G.h / 18 * 0.5); x.fillStyle = '#ffffff10'; x.fillRect(G.x, y + G.h / 18 * 0.5, G.w, 1); }
    // CAPCOM moulded in
    await mouldLogo(x, 'capcom.png', W * 0.3, H * 0.315, W * 0.46, '#5d6164', u);
    // AAMA sticker and the serial sticker
    x.save(); x.beginPath(); x.ellipse(W * 0.3, H * 0.47, W * 0.085, H * 0.022, 0, 0, TAU); x.fillStyle = '#b8a9d6'; x.fill();
    x.fillStyle = '#2b2550'; x.font = `700 ${5.5 * u}px Arial`; x.fillText('AAMA PROTECT', W * 0.3, H * 0.466); x.font = `${6 * u}px Arial`; x.fillText(String(hash(g.name) % 900000 + 100000).padStart(7, '0'), W * 0.3, H * 0.481); x.restore();
    const T = { x: W * 0.13, y: H * 0.505, w: W * 0.3, h: H * 0.105 };
    rr(x, T.x, T.y, T.w, T.h, 3 * u); x.fillStyle = '#f3f2ee'; x.fill(); x.strokeStyle = '#888'; x.lineWidth = 1; x.stroke();
    x.strokeStyle = '#444'; rr(x, T.x + T.w * 0.05, T.y + T.h * 0.07, T.w * 0.9, T.h * 0.66, 2 * u); x.stroke();
    x.fillStyle = '#222'; x.textAlign = 'left';
    x.font = `900 ${T.h * 0.11}px Arial Black, Arial`; x.textAlign = 'center'; x.fillText('CAPCOM', T.x + T.w / 2, T.y + T.h * 0.16); x.textAlign = 'left';
    x.font = `700 ${T.h * 0.13}px Arial`; x.fillText('CP SYSTEM', T.x + T.w * 0.1, T.y + T.h * 0.31); x.font = `${T.h * 0.07}px Arial`; x.fillText('(DASH)', T.x + T.w * 0.62, T.y + T.h * 0.27);
    x.font = `${T.h * 0.12}px Arial`; x.fillText('SER. No. ' + String(hash(g.name + 's') % 900000 + 100000).padStart(6, '0'), T.x + T.w * 0.1, T.y + T.h * 0.47); x.fillText('LOT No.', T.x + T.w * 0.1, T.y + T.h * 0.62);
    x.font = `900 ${T.h * 0.12}px Arial Black, Arial`; x.textAlign = 'center'; x.fillText('CAPCOM CO., LTD.', T.x + T.w / 2, T.y + T.h * 0.86);
    // the raised card holder, lower right
    const Hd = { x: W * 0.49, y: H * 0.47, w: W * 0.51, h: H * 0.5 };
    x.save(); x.shadowColor = '#000a'; x.shadowBlur = 8 * u; x.shadowOffsetX = -3 * u; x.shadowOffsetY = -2 * u;
    x.beginPath(); x.moveTo(Hd.x + 8 * u, Hd.y); x.lineTo(Hd.x + Hd.w, Hd.y); x.lineTo(Hd.x + Hd.w, Hd.y + Hd.h - 16 * u); x.quadraticCurveTo(Hd.x + Hd.w, Hd.y + Hd.h, Hd.x + Hd.w - 16 * u, Hd.y + Hd.h); x.lineTo(Hd.x + 8 * u, Hd.y + Hd.h); x.quadraticCurveTo(Hd.x, Hd.y + Hd.h, Hd.x, Hd.y + Hd.h - 8 * u); x.lineTo(Hd.x, Hd.y + 8 * u); x.quadraticCurveTo(Hd.x, Hd.y, Hd.x + 8 * u, Hd.y); x.closePath();
    const hg = x.createLinearGradient(Hd.x, Hd.y, Hd.x + Hd.w, Hd.y + Hd.h); hg.addColorStop(0, '#5f6366'); hg.addColorStop(1, '#46494c'); x.fillStyle = hg; x.fill(); x.restore();
    x.strokeStyle = '#ffffff1e'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(Hd.x + 1, Hd.y + Hd.h - 8 * u); x.lineTo(Hd.x + 1, Hd.y + 8 * u); x.quadraticCurveTo(Hd.x + 1, Hd.y + 1, Hd.x + 8 * u, Hd.y + 1); x.lineTo(Hd.x + Hd.w - 2, Hd.y + 1); x.stroke();
    hole(0.53, 0.94, 4.5); hole(0.94, 0.935, 4.5);
    // the label card
    const L = { x: Hd.x + Hd.w * 0.08, y: Hd.y + Hd.h * 0.05, w: Hd.w * 0.8, h: Hd.h * 0.85 };
    x.save(); rr(x, L.x, L.y, L.w, L.h, 3 * u); x.clip(); x.fillStyle = '#f6f5f0'; x.fillRect(L.x, L.y, L.w, L.h);
    const own = await img(g.art.label);
    if (own) (noteLabel(L), S.drawCover(x, own, L.x, L.y, L.w, L.h));
    else {
      const pic = await img(g.art.flyer || g.art.cover || g.art.title || g.art.snap);
      if (pic) S.drawCover(x, pic, L.x + L.w * 0.04, L.y + L.h * 0.08, L.w * 0.92, L.h * 0.62);
      const t = labelTitle(g), f = s2 => `italic 900 ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, L.w * 0.88, L.h * 0.1, f);
      x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = sz * 0.18; x.strokeStyle = '#fff'; x.strokeText(t, L.x + L.w / 2, L.y + L.h * 0.8); x.fillStyle = '#1d5fc4'; x.fillText(t, L.x + L.w / 2, L.y + L.h * 0.8);
      x.font = `900 ${L.h * 0.045}px "Arial Black", Arial`; x.fillStyle = '#1d4fb8'; x.fillText('CAPCOM', L.x + L.w / 2, L.y + L.h * 0.94); x.textAlign = 'left'; x.fillText('CAPCOM', L.x + L.w * 0.05, L.y + L.h * 0.04);
    }
    x.restore(); x.strokeStyle = '#0006'; x.lineWidth = 1; rr(x, L.x, L.y, L.w, L.h, 3 * u); x.stroke();
    return c;
  }


  // CPS-2: the A+B board pair in its plastic case (270 x 400 x 80 mm), green or blue only: rounded shoulders at the top, the
  // label card (white, printed in one blue) and the CP SYSTEM II serial sticker, slanted vents on both sides, CAPCOM moulded
  // big near the bottom, and REGISTER / COMMUNICATION printed along the bottom edge (the end that plugs in)
  const cps2Colour = g => g.art.shell === 'blue' || g.art.shell === 'green' ? g.art.shell : /\(.*Japan/i.test(g.title) ? 'green' : 'blue';
  async function cps2Canvas(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 270, blue = cps2Colour(g) === 'blue';
    const base = blue ? '#24409a' : '#46c97c', dark = S.shade(base, -0.3), lite = S.shade(base, 0.15);
    const shape = () => { x.beginPath(); x.moveTo(W * 0.1, 0); x.lineTo(W * 0.9, 0); x.quadraticCurveTo(W * 0.99, 0, W * 0.99, H * 0.06); x.lineTo(W * 0.99, H * 0.12); x.lineTo(W, H * 0.13); x.lineTo(W, H * 0.985); x.quadraticCurveTo(W, H, W * 0.985, H); x.lineTo(W * 0.015, H); x.quadraticCurveTo(0, H, 0, H * 0.985); x.lineTo(0, H * 0.13); x.lineTo(W * 0.01, H * 0.12); x.lineTo(W * 0.01, H * 0.06); x.quadraticCurveTo(W * 0.01, 0, W * 0.1, 0); x.closePath(); };
    const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, lite); bg.addColorStop(0.5, base); bg.addColorStop(1, S.shade(base, -0.12));
    shape(); x.fillStyle = bg; x.fill(); x.strokeStyle = dark; x.lineWidth = 2.5; x.stroke();
    // the slanted panel lines down to the lower section
    x.strokeStyle = S.shade(base, -0.18); x.lineWidth = 2 * u; x.beginPath(); x.moveTo(W * 0.04, H * 0.13); x.lineTo(W * 0.04, H * 0.52); x.lineTo(W * 0.27, H * 0.74); x.lineTo(W * 0.73, H * 0.74); x.lineTo(W * 0.96, H * 0.52); x.lineTo(W * 0.96, H * 0.13); x.stroke();
    x.fillStyle = S.shade(base, -0.08); x.beginPath(); x.moveTo(W * 0.27, H * 0.74); x.lineTo(W * 0.73, H * 0.74); x.lineTo(W * 0.96, H * 0.52); x.lineTo(W, H * 0.52); x.lineTo(W, H); x.lineTo(0, H); x.lineTo(0, H * 0.52); x.lineTo(W * 0.04, H * 0.52); x.closePath(); x.fill();
    // vents, both sides, getting shorter toward the bottom
    for (let i = 0; i < 12; i++) { const y = H * (0.55 + i * 0.016), len = W * (0.16 - i * 0.008); x.fillStyle = S.shade(base, -0.55); x.fillRect(W * 0.03, y, len, H * 0.006); x.fillRect(W * 0.97 - len, y, len, H * 0.006); x.fillStyle = S.shade(base, 0.25); x.fillRect(W * 0.03, y + H * 0.006, len, H * 0.002); x.fillRect(W * 0.97 - len, y + H * 0.006, len, H * 0.002); }
    // screw hole and the little alignment marks
    x.beginPath(); x.arc(W * 0.16, H * 0.022, 5 * u, 0, TAU); x.fillStyle = S.shade(base, -0.5); x.fill(); x.beginPath(); x.arc(W * 0.16, H * 0.022, 2.4 * u, 0, TAU); x.fillStyle = '#0008'; x.fill();
    x.fillStyle = dark; x.fillRect(W * 0.07, H * 0.045, W * 0.04, 2); x.fillRect(W * 0.85, H * 0.045, W * 0.04, 2);
    // the label card: their own picture, else the art printed in blue on white with the title
    const L = { x: W * 0.12, y: H * 0.1, w: W * 0.4, h: H * 0.37 };
    x.save(); rr(x, L.x, L.y, L.w, L.h, 3); x.clip(); x.fillStyle = '#f2f1ea'; x.fillRect(L.x, L.y, L.w, L.h);
    const own = await img(g.art.label);
    if (own) (noteLabel(L), S.drawCover(x, own, L.x, L.y, L.w, L.h));
    else {
      const pic = await img(g.art.flyer || g.art.title || g.art.cover || g.art.snap);
      if (pic) { const t = S.newCanvas(L.w, L.h), tx = t.getContext('2d'); S.drawCover(tx, pic, 0, 0, L.w, L.h); tx.globalCompositeOperation = 'saturation'; tx.fillStyle = '#000'; tx.fillRect(0, 0, L.w, L.h); tx.globalCompositeOperation = 'screen'; tx.fillStyle = '#3a6fd8'; tx.fillRect(0, 0, L.w, L.h); x.globalAlpha = 0.85; x.drawImage(t, L.x, L.y); x.globalAlpha = 1; }
      const tt = labelTitle(g), f = s2 => `italic 900 ${s2}px Impact, Arial Black, sans-serif`, sz = fit(x, tt, L.w * 0.86, L.h * 0.12, f);
      x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = sz * 0.15; x.strokeStyle = '#fff'; x.strokeText(tt, L.x + L.w / 2, L.y + L.h * 0.2); x.fillStyle = '#2a5bc7'; x.fillText(tt, L.x + L.w / 2, L.y + L.h * 0.2);
      x.font = `900 ${L.h * 0.07}px Arial Black, Arial`; x.fillText('CAPCOM', L.x + L.w / 2, L.y + L.h * 0.9);
    }
    x.restore(); x.strokeStyle = '#0004'; x.lineWidth = 1; rr(x, L.x, L.y, L.w, L.h, 3); x.stroke();
    // the CP SYSTEM II sticker
    const T = { x: W * 0.59, y: H * 0.34, w: W * 0.26, h: H * 0.13 }; rr(x, T.x, T.y, T.w, T.h, 3); x.fillStyle = '#f5f4ef'; x.fill(); x.strokeStyle = '#999'; x.stroke();
    x.strokeStyle = '#333'; rr(x, T.x + T.w * 0.05, T.y + T.h * 0.06, T.w * 0.9, T.h * 0.6, 2); x.stroke();
    x.fillStyle = '#222'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `900 ${T.h * 0.1}px Arial Black, Arial`; x.fillText('CAPCOM', T.x + T.w / 2, T.y + T.h * 0.15);
    x.font = `700 ${T.h * 0.13}px Arial`; x.fillText('CP SYSTEM II', T.x + T.w / 2, T.y + T.h * 0.32);
    x.font = `${T.h * 0.1}px Arial`; x.fillText(`SER.No ${String(hash(g.name) % 90000000 + 10000000).padStart(9, '0')}`, T.x + T.w / 2, T.y + T.h * 0.5);
    x.font = `${T.h * 0.07}px Arial`; x.fillText('MADE IN JAPAN', T.x + T.w / 2, T.y + T.h * 0.75); x.font = `900 ${T.h * 0.09}px Arial Black, Arial`; x.fillText('CAPCOM CO., LTD.', T.x + T.w / 2, T.y + T.h * 0.89);
    // CAPCOM moulded into the case
    await mouldLogo(x, 'capcom.png', W / 2, H * 0.86, W * 0.56, base, W / 200);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 ${W * 0.02}px Arial`; x.fillStyle = S.shade(base, -0.4); x.fillText('REGISTER', W * 0.4, H * 0.975); x.fillText('COMMUNICATION', W * 0.72, H * 0.955); x.fillText('OUT (GRAY)     IN (BLACK)', W * 0.72, H * 0.975);
    return c;
  }
  // ---- shells rendered from 3D models (assets/arcade/shells: shading in grey, tinted here). The CPS-3 cart housing is
  // twistedsymphony's (thingiverse 1690059, CC BY-NC-SA) and the Taito F3 shell Arthrimus's (thingiverse 6429667, CC BY-SA).
  const shellImg = {};
  const logoImg = {}, loadLogo = name => logoImg[name] || (logoImg[name] = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `../../assets/arcade/logos/${name}`; }));
  const loadShell = name => shellImg[name] || (shellImg[name] = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `../../assets/arcade/shells/${name}.png`; }));
  async function tintedShell(name, col, W, H) {
    const im = await loadShell(name); if (!im) return null;
    const c = S.newCanvas(W, H), x = c.getContext('2d');
    x.drawImage(im, 0, 0, W, H);                                   // shading (grey) with its alpha
    x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0, W, H);
    // the shading is in 42%..100% grey; lift the highlights a little so the colour reads
    x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.18; x.drawImage(im, 0, 0, W, H); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    return c;
  }
  // Taito F3: always red, the shell from the model (vents top and bottom, the lever tabs at the sides), the white label with the
  // F3 logo and the game's title, TAITO moulded below it; the end that plugs in is the bottom
  async function f3Canvas(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), sh = await tintedShell('f3-cart', '#ff1d24', W, H);
    if (sh) x.drawImage(sh, 0, 0); else { rr(x, 0, 0, W, H, 8); x.fillStyle = '#d8232a'; x.fill(); }
    // the label
    const L = { x: W * 0.215, y: H * 0.365, w: W * 0.51, h: H * 0.28 };
    rr(x, L.x, L.y, L.w, L.h, 6); x.fillStyle = '#f4f4f2'; x.fill(); x.strokeStyle = '#0003'; x.lineWidth = 1; x.stroke();
    const own = await img(g.art.label);
    if (own) { x.save(); rr(x, L.x, L.y, L.w, L.h, 6); x.clip(); (noteLabel(L), S.drawCover(x, own, L.x, L.y, L.w, L.h)); x.restore(); }
    else {
      // the standard F3 label (as on the real carts, only the game's name changes): the F3 logo on the left, a red bar, the
      // title in heavy condensed capitals with TM, a red rule, and the handling precautions
      const P = (fx, fy) => [L.x + fx * L.w, L.y + fy * L.h];
      x.save(); rr(x, L.x, L.y, L.w, L.h, 6); x.clip(); x.fillStyle = '#ffffff'; x.fillRect(L.x, L.y, L.w, L.h);
      const logo = await loadLogo('f3-label.png');
      if (logo) { const bw = L.w * 0.385, bh = L.h * 0.4, k = Math.min(bw / logo.width, bh / logo.height), [ax, ay] = P(0.022, 0.31); x.drawImage(logo, ax + (bw - logo.width * k) / 2, ay + (bh - logo.height * k) / 2, logo.width * k, logo.height * k); }
      x.fillStyle = '#f03b3b'; { const [bx, by] = P(0.42, 0.19); x.fillRect(bx, by, L.w * 0.0085, L.h); }
      { const [rx, ry] = P(0.451, 0.343); x.fillRect(rx, ry, L.w, L.h * 0.017); }
      const t = labelTitle(g).toUpperCase(), f = s2 => `700 ${s2}px "Bebas Neue", "Bahnschrift Condensed", "Bahnschrift", "DIN Condensed", "Oswald", "Arial Narrow", Impact, sans-serif`, sz = fit(x, t, L.w * 0.5, L.h * 0.115, f);
      if ('fontStretch' in x) x.fontStretch = 'condensed';
      { const [tx, ty] = P(0.45, 0.236); x.fillStyle = '#0d0d0d'; x.font = f(sz); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(t, tx, ty); const tw = x.measureText(t).width; x.font = `700 ${sz * 0.32}px Arial`; x.textBaseline = 'alphabetic'; x.fillText('TM', tx + tw + sz * 0.04, ty + sz * 0.36); }
      if ('fontStretch' in x) x.fontStretch = 'normal';
      x.fillStyle = '#111'; x.textAlign = 'left'; x.textBaseline = 'middle';
      { const [hx, hy] = P(0.46, 0.467); x.font = `700 ${L.h * 0.03}px Calibri, "Segoe UI", Arial, sans-serif`; x.fillText('Handling Precautions', hx, hy); }
      const lines = ['This product contains precision electronic components. Use', 'extreme care when handling this container.', '',
        '1. Avoid using or storing the case near high-temperature objects or', '    components.', '2. Do not drop or jolt.', '3. Keep the inside of the container free of moisture and foreign matter.',
        '4. Do not block the ventilators.', '5. When replacing cartridges, follow the operating procedures in the', '    instruction manual.',
        '6. Do not attempt to disassemble the cartridge. If it is disassembled or', '    the seal is broken, all warranties shall be null and void.'];
      x.font = `400 ${L.h * 0.0215}px Calibri, "Segoe UI", Arial, sans-serif`; lines.forEach((ln, k) => { const [px, py] = P(0.461, 0.525 + k * 0.0306); x.fillText(ln, px, py); });
      x.restore();
    }
    // TAITO moulded into the shell
    x.font = `900 ${H * 0.1}px "Arial Black", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#ff6a6a55'; x.fillText('TAITO', W * 0.5 - 1.5, H * 0.73 - 1.5); x.fillStyle = '#7a0a0e88'; x.fillText('TAITO', W * 0.5 + 1.5, H * 0.73 + 1.5); x.fillStyle = '#d8232a'; x.fillText('TAITO', W * 0.5, H * 0.73);
    return c;
  }

  // ---- Sammy Atomiswave: a small red cart (100 x 90 x 30 mm), solid or see-through red, a raised frame round the label, the two
  // flexible retention clips at the sides of the connector end. The label fills the face: publisher strip at the top (Sammy),
  // the art, and the black strip at the bottom with the serial number box, the hologram and the AW logo.
  function awLogo(x, X, Y, s2) {
    x.save(); x.translate(X, Y); x.lineJoin = 'round';
    x.fillStyle = '#e23a2a'; x.beginPath(); x.moveTo(0, s2); x.lineTo(s2 * 0.32, 0); x.lineTo(s2 * 0.52, 0); x.lineTo(s2 * 0.24, s2); x.closePath(); x.fill();
    x.fillStyle = '#3cbf5a'; x.beginPath(); x.moveTo(s2 * 0.38, s2); x.lineTo(s2 * 0.62, s2 * 0.25); x.lineTo(s2 * 0.62, s2); x.closePath(); x.fill();
    x.fillStyle = '#e23a2a'; x.beginPath(); x.moveTo(s2 * 0.7, s2); x.lineTo(s2, 0); x.lineTo(s2 * 1.18, 0); x.lineTo(s2 * 0.9, s2); x.closePath(); x.fill();
    x.fillStyle = '#e8e8e8'; x.font = `italic 900 ${s2 * 0.26}px "Arial Black", Arial`; x.textAlign = 'center'; x.textBaseline = 'top'; x.fillText('ATOMISWAVE', s2 * 0.6, s2 * 1.08);
    x.restore();
  }
  async function awCanvas(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), clear = g.art.shell === 'clear', u = W / 100;
    const shell = (a) => clear ? `rgba(205,20,30,${a})` : '#c81d22';
    if (clear) { x.fillStyle = '#3a080b'; x.fillRect(W * 0.01, H * 0.03, W * 0.98, H * 0.88); x.fillStyle = '#1a0405'; x.fillRect(W * 0.2, H * 0.4, W * 0.16, H * 0.14); for (let i = 0; i < 4; i++) x.fillRect(W * (0.5 + (i % 2) * 0.12), H * (0.3 + Math.floor(i / 2) * 0.14), W * 0.07, H * 0.07); }
    // the shell: a raised rim with a slight bevel, the step and clips along the bottom (the connector end)
    const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, clear ? 'rgba(235,40,48,.55)' : '#e0302f'); bg.addColorStop(1, clear ? 'rgba(150,10,18,.62)' : '#9e1418');
    x.beginPath(); x.moveTo(W * 0.06, 0); x.lineTo(W * 0.94, 0); x.lineTo(W * 0.94, H * 0.02); x.lineTo(W, H * 0.02); x.lineTo(W, H * 0.93); x.lineTo(W * 0.78, H * 0.93); x.lineTo(W * 0.78, H); x.lineTo(W * 0.56, H); x.lineTo(W * 0.56, H * 0.96); x.lineTo(W * 0.44, H * 0.96); x.lineTo(W * 0.44, H); x.lineTo(W * 0.22, H); x.lineTo(W * 0.22, H * 0.93); x.lineTo(0, H * 0.93); x.lineTo(0, H * 0.02); x.lineTo(W * 0.06, H * 0.02); x.closePath();
    x.fillStyle = bg; x.fill(); x.strokeStyle = '#5c0609'; x.lineWidth = 1.5; x.stroke();
    x.strokeStyle = clear ? 'rgba(255,170,170,.35)' : '#ff6b6b66'; x.lineWidth = u * 0.8; rr(x, W * 0.025, H * 0.04, W * 0.95, H * 0.86, 3 * u); x.stroke();
    // the clips: the flexible tabs at each side of the connector end
    for (const cx of [0.22, 0.67]) { x.fillStyle = clear ? 'rgba(120,8,14,.7)' : '#8d1115'; x.fillRect(W * cx, H * 0.9, W * 0.11, H * 0.1); x.fillStyle = '#ffffff22'; x.fillRect(W * cx, H * 0.9, W * 0.11, H * 0.012); }
    // the label
    const L = { x: W * 0.06, y: H * 0.07, w: W * 0.88, h: H * 0.8 };
    x.save(); rr(x, L.x, L.y, L.w, L.h, 2 * u); x.clip(); x.fillStyle = '#111'; x.fillRect(L.x, L.y, L.w, L.h);
    const own = await img(g.art.label);
    if (own) (noteLabel(L), S.drawCover(x, own, L.x, L.y, L.w, L.h));
    else {
      // publisher strip
      const st = x.createLinearGradient(0, L.y, 0, L.y + L.h * 0.12); st.addColorStop(0, '#f2f3f5'); st.addColorStop(1, '#b9bdc4'); x.fillStyle = st; x.fillRect(L.x, L.y, L.w, L.h * 0.12);
      x.beginPath(); x.arc(L.x + L.w * 0.07, L.y + L.h * 0.06, L.h * 0.035, 0, TAU); x.fillStyle = '#2aa84a'; x.fill();
      x.fillStyle = '#1a1a1a'; x.font = `900 ${L.h * 0.07}px "Arial Black", Arial`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('Sammy', L.x + L.w * 0.12, L.y + L.h * 0.065);
      const maker = (g.maker || '').replace(/^Sammy\s*/i, '').split(/[ (/]/)[0]; if (maker) { x.fillStyle = '#1d4fb8'; x.fillText(maker, L.x + L.w * 0.42, L.y + L.h * 0.065); }
      // the art
      const pic = await img(g.art.flyer || g.art.title || g.art.cover || g.art.snap), A = { x: L.x, y: L.y + L.h * 0.12, w: L.w, h: L.h * 0.62 };
      if (pic) S.drawCover(x, pic, A.x, A.y, A.w, A.h); else { const R = rng(hash(g.name + 'aw')), hue = Math.floor(R() * 360), gg = x.createLinearGradient(A.x, A.y, A.x + A.w, A.y + A.h); gg.addColorStop(0, `hsl(${hue},70%,45%)`); gg.addColorStop(1, `hsl(${(hue + 60) % 360},70%,18%)`); x.fillStyle = gg; x.fillRect(A.x, A.y, A.w, A.h); }
      const t = labelTitle(g).toUpperCase(), f = s2 => `italic 900 ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, A.w * 0.88, A.h * 0.2, f);
      x.font = f(sz); x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = sz * 0.2; x.strokeStyle = '#000'; x.strokeText(t, A.x + A.w / 2, A.y + A.h * 0.78);
      const tg = x.createLinearGradient(0, A.y + A.h * 0.7, 0, A.y + A.h * 0.86); tg.addColorStop(0, '#ffe38a'); tg.addColorStop(1, '#ff4a2a'); x.fillStyle = tg; x.fillText(t, A.x + A.w / 2, A.y + A.h * 0.78);
      // bottom strip: serial box, hologram, AW logo
      x.fillStyle = '#c9ccd2'; x.fillRect(L.x, L.y + L.h * 0.74, L.w, L.h * 0.012);
      const sy = L.y + L.h * 0.8; x.fillStyle = '#f4f4f2'; x.fillRect(L.x + L.w * 0.04, sy, L.w * 0.45, L.h * 0.08);
      x.fillStyle = '#333'; x.font = `${L.h * 0.055}px "Courier New", monospace`; x.textAlign = 'center'; x.fillText(String(hash(g.name) % 9000000 + 1000000), L.x + L.w * 0.265, sy + L.h * 0.042);
      const hg = x.createLinearGradient(L.x + L.w * 0.54, sy, L.x + L.w * 0.68, sy + L.h * 0.11); ['#ffd36b', '#7fe0ff', '#c38bff', '#7dff9a', '#ffd36b'].forEach((cc, i) => hg.addColorStop(i / 4, cc)); x.fillStyle = hg; x.fillRect(L.x + L.w * 0.54, sy - L.h * 0.015, L.w * 0.14, L.h * 0.12);
      awLogo(x, L.x + L.w * 0.75, sy - L.h * 0.02, L.h * 0.09);
      x.fillStyle = '#f26a1b'; x.fillRect(L.x + L.w * 0.71, sy + L.h * 0.115, L.w * 0.012, L.h * 0.04);
    }
    x.restore(); x.strokeStyle = '#0007'; x.lineWidth = 1; rr(x, L.x, L.y, L.w, L.h, 2 * u); x.stroke();
    return c;
  }

  // ---- Jaleco Mega System 32: the game is a big slate-grey cartridge that sits on top of the main board (no published size; drawn
  // from photos at about 305 x 225 mm). Raised bands at top and bottom with two vent grilles each, a ribbed panel with the JALECO
  // wave logo and MEGA SYSTEM 32 moulded in, the label sticker on the right, tabs at the corners.
  function jalecoLogo(x, cx, cy, r, col) {
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fillStyle = col; x.fill(); x.clip();
    x.strokeStyle = S.shade('#3d424b', -0.45); x.lineWidth = r * 0.12;
    for (let i = -3; i <= 3; i++) { x.beginPath(); for (let k = 0; k <= 20; k++) { const px = cx - r + k * r / 10, py = cy + i * r * 0.28 + Math.sin(k * 0.9) * r * 0.07; k ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
    x.restore();
  }
  async function ms32Cart(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), base = '#474c56';
    const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#59606b'); bg.addColorStop(1, '#353941');
    // body with the corner tabs
    x.beginPath(); x.moveTo(W * 0.03, H * 0.02); x.lineTo(W * 0.97, H * 0.02); x.lineTo(W, H * 0.06); x.lineTo(W, H * 0.97); x.lineTo(W * 0.97, H); x.lineTo(W * 0.03, H); x.lineTo(0, H * 0.97); x.lineTo(0, H * 0.06); x.closePath(); x.fillStyle = bg; x.fill(); x.strokeStyle = '#1e2126'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#2a2d33'; for (const [tx, ty] of [[0.01, 0], [0.95, 0], [0.01, 0.965], [0.95, 0.965]]) x.fillRect(W * tx, H * ty, W * 0.04, H * 0.035);
    // the raised bands with two grilles each
    for (const [y0, y1] of [[0.04, 0.17], [0.83, 0.96]]) {
      const bb = x.createLinearGradient(0, H * y0, 0, H * y1); bb.addColorStop(0, '#5d6470'); bb.addColorStop(1, '#3f444d'); x.fillStyle = bb; x.fillRect(W * 0.02, H * y0, W * 0.96, H * (y1 - y0));
      for (const gx of [0.08, 0.53]) { x.fillStyle = '#16181c'; x.fillRect(W * gx, H * (y0 + 0.025), W * 0.39, H * (y1 - y0 - 0.05)); for (let i = 0; i < 40; i++) { x.fillStyle = '#6a717d'; x.fillRect(W * (gx + 0.004 + i * 0.0097), H * (y0 + 0.025), W * 0.004, H * (y1 - y0 - 0.05)); } }
    }
    // the bevelled sides down to the centre panel
    x.fillStyle = '#3b3f47'; x.beginPath(); x.moveTo(W * 0.02, H * 0.17); x.lineTo(W * 0.06, H * 0.21); x.lineTo(W * 0.06, H * 0.79); x.lineTo(W * 0.02, H * 0.83); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(W * 0.98, H * 0.17); x.lineTo(W * 0.94, H * 0.21); x.lineTo(W * 0.94, H * 0.79); x.lineTo(W * 0.98, H * 0.83); x.closePath(); x.fill();
    const P = { x: W * 0.06, y: H * 0.21, w: W * 0.88, h: H * 0.58 }; x.fillStyle = base; x.fillRect(P.x, P.y, P.w, P.h); x.strokeStyle = '#2b2e34'; x.lineWidth = 1.5; x.strokeRect(P.x, P.y, P.w, P.h);
    // ribs above and below the logo band
    for (const [y0, n] of [[0.235, 6], [0.62, 6]]) for (let i = 0; i < n; i++) { const y = H * (y0 + i * 0.026); x.fillStyle = '#2c2f35'; x.fillRect(P.x + W * 0.01, y, P.w - W * 0.02, H * 0.008); x.fillStyle = '#6a717c55'; x.fillRect(P.x + W * 0.01, y + H * 0.008, P.w - W * 0.02, H * 0.004); }
    // logo, moulded (a light edge and a dark edge)
    jalecoLogo(x, W * 0.17, H * 0.5, H * 0.07, '#3d424b');
    x.font = `900 ${H * 0.085}px "Arial Black", Arial, sans-serif`; x.textAlign = 'left'; x.textBaseline = 'middle';
    const emb = (t, px, py) => { x.fillStyle = '#6a717c'; x.fillText(t, px - 1, py - 1); x.fillStyle = '#23262b'; x.fillText(t, px + 1, py + 1); x.fillStyle = '#41464f'; x.fillText(t, px, py); };
    emb('JALECO', W * 0.23, H * 0.47); x.font = `700 ${H * 0.04}px Arial, sans-serif`; emb('MEGA SYSTEM 32', W * 0.235, H * 0.545);
    // the label on the right
    const L = { x: W * 0.58, y: H * 0.38, w: W * 0.31, h: H * 0.24 };
    x.save(); rr(x, L.x, L.y, L.w, L.h, 3); x.clip(); x.fillStyle = '#f6f4ec'; x.fillRect(L.x, L.y, L.w, L.h);
    const own = await img(g.art.label), pic = own || await img(g.art.flyer || g.art.title || g.art.snap);
    if (own) (noteLabel(L), S.drawCover(x, own, L.x, L.y, L.w, L.h));
    else {
      if (pic) S.drawCover(x, pic, L.x, L.y, L.w, L.h * 0.72); else { const gg = x.createLinearGradient(L.x, L.y, L.x + L.w, L.y); gg.addColorStop(0, '#f0d93a'); gg.addColorStop(1, '#2a6fd0'); x.fillStyle = gg; x.fillRect(L.x, L.y, L.w, L.h * 0.72); }
      const t = labelTitle(g), f = s2 => `italic 900 ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, t, L.w * 0.9, L.h * 0.2, f);
      x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = sz * 0.18; x.strokeStyle = '#000'; x.strokeText(t, L.x + L.w / 2, L.y + L.h * 0.55); x.fillStyle = '#ffe23a'; x.fillText(t, L.x + L.w / 2, L.y + L.h * 0.55);
      jalecoLogo(x, L.x + L.w * 0.86, L.y + L.h * 0.85, L.h * 0.07, '#2a6fd0');
      x.fillStyle = '#222'; x.font = `900 ${L.h * 0.08}px Arial Black, Arial`; x.textAlign = 'right'; x.fillText('JALECO', L.x + L.w * 0.97, L.y + L.h * 0.95);
      x.fillStyle = '#1f5fbf'; x.fillRect(L.x + L.w * 0.04, L.y + L.h * 0.78, L.w * 0.3, L.h * 0.1); x.fillStyle = '#fff'; x.font = `700 ${fit(x, 'MEGA SYSTEM 32', L.w * 0.28, L.h * 0.065, s2 => `700 ${s2}px Arial`)}px Arial`; x.textAlign = 'left'; x.fillText('MEGA SYSTEM 32', L.x + L.w * 0.05, L.y + L.h * 0.835);
    }
    x.restore(); x.strokeStyle = '#0006'; x.lineWidth = 1; rr(x, L.x, L.y, L.w, L.h, 3); x.stroke();
    return c;
  }
  // plugged in: the cart on its main board, the board's JAMMA end sticking out below it (drawn lying, then turned so that edge
  // goes into the player's slot). W x H: the turned size.
  async function ms32Set(g, W, H) {
    const LW = Math.round(H), LH = Math.round(W), c = S.newCanvas(LW, LH), x = c.getContext('2d'), R = rng(hash('ms32board'));
    const ch = LH * 225 / 350, by = ch * 0.9, bh = LH - by - LH * 0.03;
    // the main board under it
    const pg = x.createLinearGradient(0, by, 0, LH); pg.addColorStop(0, '#2c7a36'); pg.addColorStop(1, '#1d5d27'); x.fillStyle = pg; x.fillRect(LW * 0.01, by, LW * 0.98, bh);
    x.strokeStyle = '#4fbf5c66'; x.lineWidth = 1; for (let i = 0; i < 50; i++) { let px = LW * (0.02 + R() * 0.96), py = by + R() * bh; x.beginPath(); x.moveTo(px, py); px += (R() - 0.5) * LW * 0.2; x.lineTo(px, py); py += (R() - 0.5) * bh * 0.5; x.lineTo(px, py); x.stroke(); }
    for (let i = 0; i < 26; i++) { x.fillStyle = '#121315'; x.fillRect(LW * (0.3 + (i % 13) * 0.05), by + bh * (0.25 + Math.floor(i / 13) * 0.3), LW * 0.035, bh * 0.14); }
    x.fillStyle = '#121315'; x.fillRect(LW * 0.48, by + bh * 0.08, LW * 0.08, bh * 0.2);
    for (const [hx, w] of [[0.04, 0.08], [0.13, 0.08]]) { x.fillStyle = '#9ea2a8'; x.fillRect(LW * hx, by + bh * 0.35, LW * w, bh * 0.4); for (let i = 0; i < 6; i++) { x.fillStyle = '#1c1d20'; x.fillRect(LW * (hx + 0.008 + i * 0.012), by + bh * 0.38, LW * 0.006, bh * 0.34); } }
    for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(LW * (0.05 + i * 0.025), by + bh * 0.2, LW * 0.007, 0, TAU); x.fillStyle = i % 3 ? '#c8c242' : '#2b2b2b'; x.fill(); }
    x.beginPath(); x.arc(LW * 0.78, by + bh * 0.55, LW * 0.025, 0, TAU); x.fillStyle = '#b8bcc2'; x.fill();
    for (let i = 0; i < 3; i++) { x.fillStyle = '#e8e8ee'; x.fillRect(LW * (0.84 + i * 0.03), by + bh * 0.45, LW * 0.022, bh * 0.3); x.fillStyle = '#2d55c0'; x.fillRect(LW * (0.845 + i * 0.03), by + bh * 0.5, LW * 0.012, bh * 0.2); }
    for (let i = 0; i < 26; i++) { x.fillStyle = i % 4 ? '#d07a3a' : '#c9c9c9'; x.fillRect(LW * (0.32 + i * 0.012), by + bh * 0.6, LW * 0.006, bh * 0.16); }
    // the JAMMA edge along the bottom
    x.fillStyle = '#1f5a28'; x.fillRect(LW * 0.25, LH - LH * 0.03, LW * 0.5, LH * 0.03);
    for (let i = 0; i < 28; i++) { x.fillStyle = '#d6b35a'; x.fillRect(LW * (0.26 + i * 0.0172), LH - LH * 0.028, LW * 0.011, LH * 0.026); }
    // the cart on top
    const cc = await ms32Cart(g, LW, Math.round(ch));
    x.save(); x.shadowColor = '#000b'; x.shadowBlur = LW * 0.03; x.shadowOffsetY = LW * 0.012; x.drawImage(cc, 0, 0); x.restore();
    return turn(c, true);
  }

  // ---- CPS-3: three parts. The game's cartridge (the security cart), the main board it plugs into (about 300 x 249 x 41 mm),
  // and the game's CD - here in a CD unit of our own design, built onto the main board, with a window over the disc so you see
  // it spin. The cart is what's on the shelf; plugged in, the whole set (board + cart + CD unit) goes into the player's slot.
  // the security cart (118.6 x 58.6 mm, black): the housing from the model, with the label across most of its face - the game's
  // art printed in one blue on white with the title, CAPCOM and the CP III badge, like the originals
  async function cps3Cart(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), sh = await tintedShell('cps3-cart', '#2a2b2f', W, H);
    if (sh) x.drawImage(sh, 0, 0); else { rr(x, 0, 0, W, H, 8); x.fillStyle = '#18191b'; x.fill(); }
    const L = { x: W * 0.035, y: H * 0.06, w: W * 0.93, h: H * 0.78 };
    x.save(); rr(x, L.x, L.y, L.w, L.h, 4); x.clip(); x.fillStyle = '#eef0f6'; x.fillRect(L.x, L.y, L.w, L.h);
    const own = await img(g.art.label);
    if (own) (noteLabel(L), S.drawCover(x, own, L.x, L.y, L.w, L.h));
    else {
      const pic = await img(g.art.flyer || g.art.title || g.art.cover || g.art.snap);
      if (pic) { const t = S.newCanvas(L.w, L.h), tx = t.getContext('2d'); S.drawCover(tx, pic, 0, 0, L.w, L.h); tx.globalCompositeOperation = 'saturation'; tx.fillStyle = '#000'; tx.fillRect(0, 0, L.w, L.h); tx.globalCompositeOperation = 'screen'; tx.fillStyle = '#4a7fe0'; tx.fillRect(0, 0, L.w, L.h); x.drawImage(t, L.x, L.y); }
      else { const bg = x.createLinearGradient(L.x, 0, L.x + L.w, 0); bg.addColorStop(0, '#cfe0fb'); bg.addColorStop(1, '#7fa7ec'); x.fillStyle = bg; x.fillRect(L.x, L.y, L.w, L.h); }
      const tt = labelTitle(g), f = s2 => `italic 900 ${s2}px Impact, "Arial Black", sans-serif`, sz = fit(x, tt, L.w * 0.6, L.h * 0.2, f);
      x.font = f(sz); x.textAlign = 'left'; x.textBaseline = 'middle'; x.lineWidth = sz * 0.16; x.strokeStyle = '#fff'; x.strokeText(tt, L.x + L.w * 0.04, L.y + L.h * 0.2); x.fillStyle = '#1d4fb8'; x.fillText(tt, L.x + L.w * 0.04, L.y + L.h * 0.2);
    }
    // the strip along the bottom of the label: CAPCOM and the CP III badge
    x.fillStyle = '#ffffffd8'; x.fillRect(L.x, L.y + L.h * 0.82, L.w, L.h * 0.18);
    x.fillStyle = '#1d4fb8'; x.font = `900 ${L.h * 0.12}px "Arial Black", Arial`; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText('CAPCOM', L.x + L.w * 0.97, L.y + L.h * 0.91);
    rr(x, L.x + L.w * 0.03, L.y + L.h * 0.84, L.w * 0.09, L.h * 0.14, 2); x.fill(); x.fillStyle = '#fff'; x.font = `900 ${L.h * 0.08}px Arial Black, Arial`; x.textAlign = 'center'; x.fillText('CPIII', L.x + L.w * 0.075, L.y + L.h * 0.91);
    x.restore(); x.strokeStyle = '#0006'; x.lineWidth = 1; rr(x, L.x, L.y, L.w, L.h, 4); x.stroke();
    return c;
  }
  // the disc: silver, the printed label (title art, or the title on white), spun by CSS
  async function cps3Disc(g, D, foot = 'CPS III  ·  CAPCOM') {
    const c = S.newCanvas(D, D), x = c.getContext('2d'), r = D / 2;
    const sg = x.createConicGradient ? x.createConicGradient(0, r, r) : null;
    if (sg) { ['#d9dde2', '#f4f6f8', '#b9bec6', '#e9d8f0', '#c8d9ee', '#f2f2f2', '#b9bec6', '#d9dde2'].forEach((col, i, a) => sg.addColorStop(i / (a.length - 1), col)); }
    x.beginPath(); x.arc(r, r, r - 1, 0, TAU); x.fillStyle = sg || '#d9dde2'; x.fill();
    // printed label ring
    const own = await img(g.art.disc || g.art.cd), art = own || await img(g.art.title || g.art.flyer || g.art.snap);
    x.save(); x.beginPath(); x.arc(r, r, r * 0.97, 0, TAU); x.arc(r, r, r * 0.33, 0, TAU, true); x.clip();
    if (art) S.drawCover(x, art, 0, 0, D, D); else { x.fillStyle = '#f2f2ee'; x.fillRect(0, 0, D, D); }
    x.restore();
    if (own) { x.save(); x.beginPath(); x.arc(r, r, r - 1, 0, TAU); x.arc(r, r, r * 0.2, 0, TAU, true); x.clip(); S.drawCover(x, own, 0, 0, D, D); x.restore(); }
    else {
    x.save(); x.translate(r, r);
    const t = labelTitle(g).toUpperCase(), f = s2 => `900 ${s2}px "Arial Black", Arial, sans-serif`, sz = fit(x, t, D * 0.8, D * 0.07, f);
    x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = sz * 0.2; x.strokeStyle = art ? '#000c' : '#fff'; x.strokeText(t, 0, -r * 0.62); x.fillStyle = art ? '#fff' : '#1d3f9a'; x.fillText(t, 0, -r * 0.62);
    x.font = `italic 900 ${D * 0.05}px "Arial Black", Arial`; x.lineWidth = D * 0.008; x.strokeText(foot, 0, r * 0.66); x.fillText(foot, 0, r * 0.66);
    x.restore();
    }
    // hub
    x.beginPath(); x.arc(r, r, r * 0.33, 0, TAU); x.fillStyle = '#e6e8eb88'; x.fill(); x.beginPath(); x.arc(r, r, r * 0.2, 0, TAU); x.fillStyle = '#c3c7cd'; x.fill();
    x.beginPath(); x.arc(r, r, r * 0.08, 0, TAU); x.globalCompositeOperation = 'destination-out'; x.fill(); x.globalCompositeOperation = 'source-over';
    x.strokeStyle = '#0003'; x.lineWidth = 1; x.beginPath(); x.arc(r, r, r - 1, 0, TAU); x.stroke();
    return c;
  }
  // The set, drawn lying as photographed (300 x 249 mm, JAMMA edge along the bottom), then turned a quarter turn so that edge
  // goes into the player's slot. The main board is the green CPS-3 board: SIMMs, the big CAPCOM chips, crystals, RAM, the
  // heatsink, RCA jacks, battery, the white connectors - with the cart standing in its slot. The CD unit (our own design) is
  // mounted on the left of the board: a black drive with a smoked round window over the disc, an LED and a ribbon cable.
  const CPS3_DISC = { cx: 0.25, cy: 0.37, r: 0.165 };            // landscape fractions: centre x of W, centre y of H, radius of W
  async function cps3Set(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 300, R = rng(hash('cps3board'));
    // the board
    const bh = H * 0.93, pg = x.createLinearGradient(0, 0, W, bh); pg.addColorStop(0, '#2f9a3f'); pg.addColorStop(1, '#1c7a2d');
    x.beginPath(); x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(W, bh); x.lineTo(W * 0.62, bh); x.lineTo(W * 0.62, H); x.lineTo(W * 0.24, H); x.lineTo(W * 0.24, bh); x.lineTo(0, bh); x.closePath(); x.fillStyle = pg; x.fill(); x.strokeStyle = '#0d4a19'; x.lineWidth = 2; x.stroke();
    x.strokeStyle = '#4fc15c55'; x.lineWidth = u * 0.8; for (let i = 0; i < 90; i++) { let px = R() * W, py = R() * bh; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 3; k++) { if (R() < 0.5) px += (R() - 0.5) * W * 0.25; else py += (R() - 0.5) * bh * 0.25; x.lineTo(px, py); } x.stroke(); }
    for (const [hx, hy] of [[0.015, 0.02], [0.985, 0.02], [0.015, 0.9], [0.985, 0.9]]) { x.beginPath(); x.arc(W * hx, bh * hy, 3 * u, 0, TAU); x.fillStyle = '#c9b778'; x.fill(); }
    const qfp = (X, Y, S_, t) => { x.fillStyle = '#b9b9b0'; x.fillRect(X - 2 * u, Y - 2 * u, S_ + 4 * u, S_ + 4 * u); x.fillStyle = '#18191b'; x.fillRect(X, Y, S_, S_); x.fillStyle = '#9a9ea5'; x.font = `700 ${S_ * 0.16}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CAPCOM', X + S_ / 2, Y + S_ * 0.35); x.font = `${S_ * 0.1}px Arial`; x.fillText(t, X + S_ / 2, Y + S_ * 0.6); };
    // serial sticker and the SCSI header along the top
    x.fillStyle = '#eef3fb'; x.fillRect(W * 0.03, bh * 0.025, W * 0.13, bh * 0.07); x.fillStyle = '#1d4fb8'; x.font = `700 ${bh * 0.03}px Arial`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('No. 2D00' + (hash(g.name) % 9000 + 1000), W * 0.035, bh * 0.06);
    x.fillStyle = '#111'; x.fillRect(W * 0.45, bh * 0.01, W * 0.3, bh * 0.06); for (let i = 0; i < 30; i++) { x.fillStyle = '#d6b35a'; x.fillRect(W * (0.455 + i * 0.0097), bh * 0.03, 1.2 * u, bh * 0.02); }
    // SIMMs on the right
    for (let i = 0; i < 4; i++) { const y = bh * (0.12 + i * 0.055); x.fillStyle = '#e8e2cf'; x.fillRect(W * 0.55, y, W * 0.42, bh * 0.04); x.fillStyle = '#1e6a33'; x.fillRect(W * 0.555, y + bh * 0.006, W * 0.41, bh * 0.026); for (let k = 0; k < 8; k++) { x.fillStyle = '#18191b'; x.fillRect(W * (0.565 + k * 0.05), y + bh * 0.009, W * 0.035, bh * 0.02); } }
    // chips, crystals, RAM
    qfp(W * 0.56, bh * 0.66, W * 0.1, 'DL-2929 IOU'); qfp(W * 0.73, bh * 0.66, W * 0.1, 'DL-3429 GLL1'); qfp(W * 0.4, bh * 0.66, W * 0.09, 'DL-2729 PPU');
    for (const cx of [0.35, 0.35]) { x.fillStyle = '#d7d8db'; rr(x, W * cx, bh * 0.79, W * 0.04, bh * 0.05, 2); x.fill(); }
    for (let i = 0; i < 5; i++) { x.fillStyle = '#161719'; x.fillRect(W * (0.03 + i * 0.045), bh * 0.66, W * 0.035, bh * 0.1); }
    // the heatsink, RCA jacks, battery, white connector, a few capacitors
    for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#2a2b2f' : '#111214'; x.fillRect(W * (0.03 + i * 0.015), bh * 0.78, W * 0.015, bh * 0.13); }
    for (const [cx, col] of [[0.09, '#f4f4f2'], [0.14, '#d33']]) { x.beginPath(); x.arc(W * cx, bh * 0.965, 5 * u, 0, TAU); x.fillStyle = '#e8e4dc'; x.fill(); x.beginPath(); x.arc(W * cx, bh * 0.965, 2.2 * u, 0, TAU); x.fillStyle = col; x.fill(); }
    x.fillStyle = '#c6203a'; rr(x, W * 0.9, bh * 0.66, W * 0.03, bh * 0.1, 3); x.fill(); x.fillStyle = '#f0c040'; x.fillRect(W * 0.9, bh * 0.68, W * 0.03, bh * 0.015);
    x.fillStyle = '#f0efea'; x.fillRect(W * 0.7, bh * 0.92, W * 0.16, bh * 0.07);
    for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(W * (0.24 + (i % 3) * 0.03), bh * (0.8 + Math.floor(i / 3) * 0.04), 2.5 * u, 0, TAU); x.fillStyle = i % 2 ? '#2b2b2b' : '#3a6fd8'; x.fill(); }
    x.font = `900 ${bh * 0.035}px "Arial Black", Arial`; x.fillStyle = '#f2f2f2'; x.textAlign = 'left'; x.fillText('CAPCOM  CP SYSTEM III', W * 0.4, bh * 0.89);
    // the JAMMA edge
    for (let i = 0; i < 28; i++) { x.fillStyle = '#d6b35a'; x.fillRect(W * (0.25 + i * 0.0131), bh + 2, W * 0.008, H - bh - 4); }
    // the cart standing in its slot (white slot, cart face up)
    x.fillStyle = '#f0e8d0'; x.fillRect(W * 0.53, bh * 0.58, W * 0.44, bh * 0.035);
    const cw = W * 0.42, ch = cw * 58.6 / 118.6, cs = await cps3Cart(g, Math.round(cw * 2), Math.round(ch * 2));
    x.save(); x.shadowColor = '#000a'; x.shadowBlur = 10 * u; x.shadowOffsetY = 4 * u; x.drawImage(cs, W * 0.54, bh * 0.58 - ch * 0.98, cw, ch); x.restore();
    // the CD unit on the left
    const D = { x: W * 0.03, y: bh * 0.1, w: W * 0.45, h: bh * 0.52 };
    x.save(); x.shadowColor = '#000b'; x.shadowBlur = 12 * u; x.shadowOffsetY = 5 * u;
    const dg = x.createLinearGradient(0, D.y, 0, D.y + D.h); dg.addColorStop(0, '#26272b'); dg.addColorStop(1, '#0c0c0e'); rr(x, D.x, D.y, D.w, D.h, 8 * u); x.fillStyle = dg; x.fill(); x.restore();
    x.strokeStyle = '#000'; x.lineWidth = 2; rr(x, D.x, D.y, D.w, D.h, 8 * u); x.stroke(); x.strokeStyle = '#ffffff1c'; rr(x, D.x + 2, D.y + 2, D.w - 4, D.h - 4, 7 * u); x.stroke();
    const dcx = W * CPS3_DISC.cx, dcy = H * CPS3_DISC.cy, dr = W * CPS3_DISC.r;
    x.beginPath(); x.arc(dcx, dcy, dr * 1.06, 0, TAU); x.fillStyle = '#050506'; x.fill(); x.strokeStyle = '#3a3c41'; x.lineWidth = 2 * u; x.stroke();
    x.fillStyle = '#7fd4ff'; x.font = `700 ${bh * 0.028}px Arial`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('CPS III  CD-ROM', D.x + D.w * 0.05, D.y + D.h * 0.07);
    x.beginPath(); x.arc(D.x + D.w * 0.92, D.y + D.h * 0.07, 2.5 * u, 0, TAU); x.fillStyle = '#3cff7a'; x.fill();
    for (const sy of [0.08, 0.92]) for (const sx of [0.05, 0.95]) { x.beginPath(); x.arc(D.x + D.w * sx, D.y + D.h * sy, 2 * u, 0, TAU); x.fillStyle = '#6c6f75'; x.fill(); }
    // its ribbon cable over to the SCSI header
    x.fillStyle = '#b9bfc8'; x.beginPath(); x.moveTo(D.x + D.w, D.y + D.h * 0.15); x.lineTo(W * 0.46, bh * 0.07); x.lineTo(W * 0.52, bh * 0.07); x.lineTo(D.x + D.w, D.y + D.h * 0.3); x.closePath(); x.fill();
    return turn(c, true);
  }
  // the set with the spinning disc on top of it (a separate canvas, so it can turn): returns an element filling its box.
  // W x H are the box's size (the set turned: 249 wide x 300 tall)
  async function cps3SetEl(g, W, H) {
    const box = el('div', { class: 'cps3-set' }), LW = H, LH = W, set = await cps3Set(g, Math.round(LW), Math.round(LH));
    // landscape (x, y) -> turned (y, LW - x)
    const cxp = CPS3_DISC.cy * LH, cyp = LW - CPS3_DISC.cx * LW, r = CPS3_DISC.r * LW, D = Math.round(r * 2), disc = await cps3Disc(g, D);
    disc.className = 'arc-disc'; Object.assign(disc.style, { left: (cxp - r) / W * 100 + '%', top: (cyp - r) / H * 100 + '%', width: (2 * r) / W * 100 + '%', height: (2 * r) / H * 100 + '%' });
    const glass = el('i', { class: 'arc-discglass' }); Object.assign(glass.style, { left: disc.style.left, top: disc.style.top, width: disc.style.width, height: disc.style.height });
    box.append(set, disc, glass); return box;
  }
  // ---- Sega NAOMI: the ROM cart as photographed (NAOMI ivory, NAOMI 2 dark grey): the round boss across its middle standing
  // proud of both long edges, four screw holes, two grilles of vent holes, two rows of small square pads, the tab on the left
  // end with the serial sticker beside it, and the standard white label - SEGA, the NAOMI logo with its red O, the part number,
  // a red rule, and the game's name. GD-ROM games come with a GD-ROM drive attached, the game's disc spinning in its window.
  // proportions of the picture: the body is about 2.04 : 1, and the round boss stands out 8 % of the height above and below it
  const NAOMI_CART = { w: 200, h: 117 };
  const NAOMI_BODY = { x: 0.03, y: 0.08, w: 0.965, h: 0.84 };   // the body, as fractions of the picture
  const NAOMI_LABEL = { x: 0.2, y: 0.375, w: 0.6, h: 0.25 };   // the label, as fractions of the body (measured off the photos)
  const naomiPart = g => { const m = /\((GD[A-Z]-\d{4}[A-Z]?)\)/.exec(g.mameTitle || g.title || ''); return m ? m[1] : `840-0${String(100 + hash(g.name) % 160).padStart(3, '0')}C`; };
  // SEGA in its block letters: blue, a white line inside a blue outline
  function segaLogo(x, X, Y, h, align = 'left') {
    x.save(); x.font = `900 ${h}px "Arial Black", Arial, sans-serif`; x.textAlign = align; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = h * 0.3; x.strokeStyle = '#1d4fb4'; x.strokeText('SEGA', X, Y); x.lineWidth = h * 0.13; x.strokeStyle = '#fff'; x.strokeText('SEGA', X, Y);
    x.fillStyle = '#1d4fb4'; x.fillText('SEGA', X, Y); x.restore();
  }
  // the NAOMI logo: wide geometric capitals, the O a red-orange ring; NAOMI 2 adds the 2. (X, Y) is its centre, h its cap height
  function naomiLogo(x, X, Y, h, two = false, ink = '#1f1f22') {
    x.save(); const fs = h * 1.38; x.font = `600 ${fs}px "Century Gothic", "Futura", "Avenir Next", "Arial", sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left';
    const sx = 1.12, gap = h * 0.16, parts = ['N', 'A', 'O', 'M', 'I'], ow = h * 1.05;
    const ws = parts.map(p => p === 'O' ? ow : x.measureText(p).width * sx), tw = ws.reduce((a, b) => a + b, 0) + gap * 4 + (two ? h * 0.9 : 0);
    let px = X - tw / 2;
    parts.forEach((p, i) => {
      if (p === 'O') { x.beginPath(); x.arc(px + ow / 2, Y, h * 0.43, 0, TAU); x.lineWidth = h * 0.17; x.strokeStyle = '#e4482a'; x.stroke(); }
      else { x.save(); x.translate(px, Y + h * 0.04); x.scale(sx, 1); x.fillStyle = ink; x.fillText(p, 0, 0); x.restore(); }
      px += ws[i] + gap;
    });
    x.fillStyle = ink; x.font = `400 ${h * 0.26}px Arial`; x.fillText('TM', px - gap + h * 0.05, Y - h * 0.42);
    if (two) { x.font = `600 ${fs}px "Century Gothic", "Futura", Arial`; x.fillText('2', px + h * 0.2, Y + h * 0.04); }
    x.restore();
  }
  async function naomiCart(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), two = !!g.naomi2;
    const B = { x: W * NAOMI_BODY.x, y: H * NAOMI_BODY.y, w: W * NAOMI_BODY.w, h: H * NAOMI_BODY.h }, u = B.h / 100;
    const P = (fx, fy) => [B.x + fx * B.w, B.y + fy * B.h];
    const body = two ? ['#62666d', '#4a4d53'] : ['#e7e2d2', '#d9d3c0'], edge = two ? '#2b2d31' : '#a59e88';
    const hi = two ? '#ffffff22' : '#ffffffa0', lo = two ? '#00000040' : '#7a735f38';
    const fillBody = () => { const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, body[0]); gr.addColorStop(1, body[1]); return gr; };
    const cx = B.x + B.w / 2, cy = H / 2, R = H * 0.5 - 0.5;
    // the tab on the left end (it stands out past the body), the body and the boss as one outline, with a soft shadow
    const outline = () => {
      x.beginPath(); x.roundRect(B.x, B.y, B.w, B.h, 2.2 * u);
      x.moveTo(cx + R, cy); x.arc(cx, cy, R, 0, TAU);
      const ty0 = B.y + B.h * 0.38, ty1 = B.y + B.h * 0.64, tx = W * 0.004;
      x.moveTo(B.x + 1, ty0); x.lineTo(tx + 2 * u, ty0); x.quadraticCurveTo(tx, ty0, tx, ty0 + 3 * u); x.lineTo(tx, ty1 - 3 * u); x.quadraticCurveTo(tx, ty1, tx + 2 * u, ty1); x.lineTo(B.x + 1, ty1); x.closePath();
    };
    x.save(); x.shadowColor = '#0007'; x.shadowBlur = 3 * u; x.shadowOffsetY = 1.2 * u; outline(); x.fillStyle = fillBody(); x.fill('nonzero'); x.restore();
    // outlines: the body's edge (lit along the top), the boss's edge where it stands out, the boss's rim on the face
    rr(x, B.x, B.y, B.w, B.h, 2.2 * u); x.strokeStyle = edge; x.lineWidth = 0.45 * u; x.stroke();
    x.save(); x.beginPath(); x.rect(0, 0, W, B.y + 0.3 * u); x.rect(0, B.y + B.h - 0.3 * u, W, H); x.clip(); x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fillStyle = fillBody(); x.fill(); x.strokeStyle = edge; x.lineWidth = 0.45 * u; x.stroke(); x.restore();
    x.beginPath(); x.arc(cx, cy, R - 1.2 * u, 0, TAU); x.strokeStyle = lo; x.lineWidth = 0.5 * u; x.stroke();
    x.beginPath(); x.arc(cx, cy, R - 0.6 * u, Math.PI * 1.05, Math.PI * 1.95); x.strokeStyle = hi; x.lineWidth = 0.5 * u; x.stroke();
    x.strokeStyle = hi; x.lineWidth = 0.5 * u; x.beginPath(); x.moveTo(B.x + 2 * u, B.y + 0.7 * u); x.lineTo(B.x + B.w - 2 * u, B.y + 0.7 * u); x.stroke();
    // the left end: the tab's moulding
    x.beginPath(); x.moveTo(B.x + B.w * 0.03, B.y + B.h * 0.36); x.quadraticCurveTo(B.x - W * 0.012, B.y + B.h * 0.51, B.x + B.w * 0.03, B.y + B.h * 0.66); x.strokeStyle = lo; x.lineWidth = 0.5 * u; x.stroke();
    // the small square pads: a row above the label, a row below
    for (const fy of [0.19, 0.81]) for (const fx of [0.25, 0.375, 0.5, 0.625, 0.75]) {
      const [px, py] = P(fx, fy), s = 4.4 * u;
      x.fillStyle = two ? '#00000020' : '#0000000d'; x.fillRect(px - s / 2, py - s / 2, s, s);
      x.fillStyle = hi; x.fillRect(px - s / 2, py + s / 2 - 0.4 * u, s, 0.4 * u); x.fillRect(px + s / 2 - 0.4 * u, py - s / 2, 0.4 * u, s);
      x.fillStyle = lo; x.fillRect(px - s / 2, py - s / 2, s, 0.4 * u); x.fillRect(px - s / 2, py - s / 2, 0.4 * u, s);
    }
    // the screw holes in the corners
    for (const [fx, fy] of [[0.062, 0.15], [0.938, 0.15], [0.062, 0.85], [0.938, 0.85]]) {
      const [hx, hy] = P(fx, fy);
      x.beginPath(); x.arc(hx, hy, 3.4 * u, 0, TAU); x.fillStyle = two ? '#2e3034' : '#3d3a33'; x.fill();
      x.beginPath(); x.arc(hx, hy + 0.3 * u, 2.1 * u, 0, TAU); x.fillStyle = two ? '#5d6066' : '#8e8a7d'; x.fill();
      x.beginPath(); x.arc(hx, hy + 0.3 * u, 1.1 * u, 0, TAU); x.fillStyle = '#2a2925'; x.fill();
    }
    // the vent grilles beside the label: two columns of eight holes each side
    for (const vx of [0.155, 0.826]) for (let col = 0; col < 2; col++) for (let row = 0; row < 8; row++) {
      const [px, py] = P(vx + col * 0.019, 0.372 + row * 0.036); x.beginPath(); x.arc(px, py, 1.05 * u, 0, TAU); x.fillStyle = two ? '#1c1d20' : '#4a463d'; x.fill();
    }
    // the serial sticker, standing on end by the tab: barcode, and the serial number in two lines
    const [sx0, sy0] = P(0.072, 0.25), bs = { x: sx0, y: sy0, w: B.w * 0.042, h: B.h * 0.5 };
    x.fillStyle = '#f7f7f3'; x.fillRect(bs.x, bs.y, bs.w, bs.h); x.strokeStyle = '#0002'; x.lineWidth = 0.3 * u; x.strokeRect(bs.x, bs.y, bs.w, bs.h);
    const RB = rng(hash(g.name + 'bar')); let yb = bs.y + bs.h * 0.04;
    while (yb < bs.y + bs.h * 0.5) { const t = (0.25 + RB() * 0.9) * u; x.fillStyle = '#1a1a1a'; x.fillRect(bs.x + bs.w * 0.52, yb, bs.w * 0.42, t); yb += t + (0.3 + RB() * 0.7) * u; }
    x.save(); x.translate(bs.x + bs.w * 0.26, bs.y + bs.h * 0.5); x.rotate(Math.PI / 2); x.fillStyle = '#333'; x.font = `${1.9 * u}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('©SEGA SER No.', -bs.h * 0.22, -bs.w * 0.1); x.fillText(`${two ? 'BFBE' : 'BFEE'}-01A${String(hash(g.name) % 10000).padStart(4, '0')}`, bs.h * 0.2, -bs.w * 0.1); x.restore();
    // the label
    const [lx, ly] = P(NAOMI_LABEL.x, NAOMI_LABEL.y), L = { x: lx, y: ly, w: B.w * NAOMI_LABEL.w, h: B.h * NAOMI_LABEL.h };
    x.save(); x.shadowColor = '#0002'; x.shadowBlur = 0.8 * u; x.fillStyle = '#fbfbf8'; x.fillRect(L.x, L.y, L.w, L.h); x.restore();
    const own = await img(g.art.label);
    if (own) { noteLabel(L); x.save(); x.beginPath(); x.rect(L.x, L.y, L.w, L.h); x.clip(); S.drawCover(x, own, L.x, L.y, L.w, L.h); x.restore(); }
    else {
      const lh = L.h, sp = g.bios === 'segasp', yr = String(g.year || '').replace(/\D/g, '').slice(0, 4) || '2000';
      if (two) segaLogo(x, L.x + L.w * 0.965, L.y + lh * 0.25, lh * 0.2, 'right');
      else {
        segaLogo(x, L.x + L.w * 0.035, L.y + lh * 0.22, lh * 0.2);
        x.fillStyle = '#222'; x.font = `700 ${lh * 0.1}px Arial`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(`© SEGA ${yr}`, L.x + L.w * 0.035, L.y + lh * 0.4);
      }
      if (sp) { x.fillStyle = '#1f1f22'; x.font = `600 ${lh * 0.34}px "Century Gothic", Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SYSTEM SP', L.x + L.w * 0.5, L.y + lh * 0.27); }
      else naomiLogo(x, L.x + L.w * (two ? 0.46 : 0.5), L.y + lh * 0.26, lh * 0.25, two);
      x.fillStyle = '#333'; x.font = `400 ${lh * 0.1}px Arial`; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(naomiPart(g), L.x + L.w * 0.965, L.y + lh * (two ? 0.43 : 0.2));
      x.fillStyle = '#c8332d'; x.fillRect(L.x + L.w * 0.035, L.y + lh * 0.49, L.w * 0.93, Math.max(1, lh * 0.03));
      const tt = labelTitle(g).toUpperCase(), f = s2 => `700 ${s2}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`, sz = fit(x, tt, L.w * 0.86, lh * 0.25, f);
      x.font = f(sz); x.fillStyle = '#151515'; x.textAlign = 'center'; x.textBaseline = 'middle';
      if ('letterSpacing' in x) x.letterSpacing = `${sz * 0.04}px`; x.fillText(tt, L.x + L.w / 2, L.y + lh * 0.72); if ('letterSpacing' in x) x.letterSpacing = '0px';
    }
    x.strokeStyle = '#0000001c'; x.lineWidth = 0.3 * u; x.strokeRect(L.x, L.y, L.w, L.h);
    return c;
  }
  // the NAOMI itself (13.4" wide x 10.6" deep x 3.5" high), seen from above as in the photos: the ivory case, the cart sitting
  // in its tray across the back, the ribbed vents down the right side, the long sweep curving from the right side round to the
  // front, the speaker grille and grooves at front left, the serial sticker and the NAOMI badge
  const NAOMI_UNIT = 13.4 / 10.6;
  async function naomiUnit(g, W) {
    const H = Math.round(W / NAOMI_UNIT), c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 200;
    const body = ['#ebe7da', '#d6d0bf'], edge = '#9f987f', ink = '#6f6a5b';
    const gr = x.createLinearGradient(0, 0, W * 0.3, H); gr.addColorStop(0, body[0]); gr.addColorStop(1, body[1]);
    x.save(); x.shadowColor = '#0008'; x.shadowBlur = 5 * u; x.shadowOffsetY = 2 * u; rr(x, 1, 1, W - 2, H - 2, 3 * u); x.fillStyle = gr; x.fill(); x.restore();
    rr(x, 1, 1, W - 2, H - 2, 3 * u); x.strokeStyle = edge; x.lineWidth = 0.6 * u; x.stroke();
    // the ribbed vents down the right side
    const rx = W * 0.83;
    x.save(); rr(x, rx, H * 0.02, W * 0.165, H * 0.96, 2 * u); x.clip();
    const rg = x.createLinearGradient(rx, 0, W, 0); rg.addColorStop(0, '#ddd8c8'); rg.addColorStop(1, '#c9c2ad'); x.fillStyle = rg; x.fillRect(rx, 0, W, H);
    for (let y = H * 0.03; y < H; y += 1.6 * u) { x.fillStyle = '#00000022'; x.fillRect(rx, y, W, 0.55 * u); x.fillStyle = '#ffffff55'; x.fillRect(rx, y + 0.55 * u, W, 0.3 * u); }
    x.restore(); x.strokeStyle = '#8f88704d'; x.lineWidth = 0.4 * u; x.beginPath(); x.moveTo(rx, H * 0.03); x.lineTo(rx, H * 0.97); x.stroke();
    // the sweep: a raised curve from the right side round to the middle of the front
    x.beginPath(); x.moveTo(rx, H * 0.5); x.bezierCurveTo(W * 0.8, H * 0.82, W * 0.62, H * 0.98, W * 0.44, H * 0.995);
    x.strokeStyle = '#ffffffc0'; x.lineWidth = 1.1 * u; x.stroke(); x.save(); x.translate(-0.7 * u, -0.7 * u); x.strokeStyle = '#7d765f40'; x.lineWidth = 0.6 * u; x.stroke(); x.restore();
    // the grooves along the front left and the speaker grille
    for (let k = 0; k < 9; k++) { const y = H * (0.73 + k * 0.024), x1 = W * (0.47 - k * 0.012); x.fillStyle = '#00000018'; x.fillRect(W * 0.03, y, x1 - W * 0.03, 0.45 * u); x.fillStyle = '#ffffff70'; x.fillRect(W * 0.03, y + 0.45 * u, x1 - W * 0.03, 0.3 * u); }
    for (let r2 = 0; r2 < 9; r2++) for (let k = 0; k < 12; k++) { x.beginPath(); x.arc(W * (0.13 + k * 0.017), H * (0.72 + r2 * 0.022), 0.75 * u, 0, TAU); x.fillStyle = '#3d3a33'; x.fill(); }
    // the serial sticker and the NAOMI badge
    x.fillStyle = '#f6f6f2'; x.fillRect(W * 0.16, H * 0.52, W * 0.26, H * 0.05); const RB = rng(hash(g.name + 'unit')); let bx = W * 0.165;
    while (bx < W * 0.33) { const t = (0.25 + RB() * 0.8) * u; x.fillStyle = '#1a1a1a'; x.fillRect(bx, H * 0.525, t, H * 0.027); bx += t + (0.3 + RB() * 0.6) * u; }
    x.fillStyle = '#333'; x.font = `${1.6 * u}px Arial`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('©SEGA SER No. AAME-' + String(hash(g.name) % 9000000 + 1000000), W * 0.165, H * 0.562);
    const bg = x.createLinearGradient(0, H * 0.59, 0, H * 0.67); bg.addColorStop(0, '#f2efe6'); bg.addColorStop(0.5, '#c9bf9f'); bg.addColorStop(1, '#efe9d8');
    x.save(); x.shadowColor = '#0004'; x.shadowBlur = u; rr(x, W * 0.12, H * 0.59, W * 0.24, H * 0.075, 0.8 * u); x.fillStyle = bg; x.fill(); x.restore();
    x.strokeStyle = '#a3906a'; x.lineWidth = 0.6 * u; rr(x, W * 0.12, H * 0.59, W * 0.24, H * 0.075, 0.8 * u); x.stroke();
    naomiLogo(x, W * 0.24, H * 0.628, H * 0.034, false, '#2a2620');
    // the cart's tray across the back, and the cart in it
    const cw = W * 0.66, ch = cw * NAOMI_CART.h / NAOMI_CART.w, cx0 = W * 0.155, cy0 = H * 0.005;
    rr(x, cx0 + cw * NAOMI_BODY.x - 1.5 * u, cy0 + ch * NAOMI_BODY.y - 1.5 * u, cw * NAOMI_BODY.w + 3 * u, ch * NAOMI_BODY.h + 3 * u, 2.5 * u); x.fillStyle = '#cfc8b4'; x.fill(); x.strokeStyle = '#ffffffb0'; x.lineWidth = 0.6 * u; x.stroke();
    x.drawImage(await naomiCart(g, Math.round(cw), Math.round(ch)), cx0, cy0, cw, ch);
    // the edge facing you: a little shading
    x.fillStyle = '#00000012'; x.fillRect(W * 0.01, H * 0.985, W * 0.98, H * 0.012);
    return c;
  }
  // the GD-ROM set, lying flat: the drive behind (its lid, a round smoked window over the disc, GD-ROM and SEGA, a green LED),
  // its cable down into the NAOMI below. The disc's centre and radius are returned for the spinning overlay.
  const NAOMI_DRIVE = 0.4;                                     // the drive's depth, as a fraction of the width
  const naomiSetH = W => Math.round(W * (1 / NAOMI_UNIT + NAOMI_DRIVE + 0.03));
  async function naomiSet(g, W) {
    const two = !!g.naomi2, H = naomiSetH(W), c = S.newCanvas(W, H), x = c.getContext('2d'), u = W / 200;
    const dh = W * NAOMI_DRIVE, uy = H - Math.round(W / NAOMI_UNIT);
    // the cable between them
    x.fillStyle = '#b9bcc2'; x.fillRect(W * 0.86, dh - 2 * u, W * 0.08, uy - dh + 10 * u); for (let i = 0; i < 8; i++) { x.fillStyle = '#0000001a'; x.fillRect(W * (0.862 + i * 0.0095), dh, 0.4 * u, uy - dh + 8 * u); }
    x.drawImage(await naomiUnit(g, W), 0, uy);
    const body = two ? ['#6a6e75', '#3e4146'] : ['#ebe6d6', '#cdc6b1'], D = { x: W * 0.03, y: 0, w: W * 0.94, h: dh };
    x.save(); x.shadowColor = '#0008'; x.shadowBlur = 6 * u; x.shadowOffsetY = 3 * u;
    const dg = x.createLinearGradient(0, 0, 0, dh); dg.addColorStop(0, body[0]); dg.addColorStop(1, body[1]); rr(x, D.x, D.y, D.w, D.h, 5 * u); x.fillStyle = dg; x.fill(); x.restore();
    x.strokeStyle = two ? '#25272b' : '#9f987f'; x.lineWidth = 0.7 * u; rr(x, D.x, D.y, D.w, D.h, 5 * u); x.stroke();
    // the lid: a raised panel with a hinge line, the window over the disc
    rr(x, D.x + 4 * u, D.y + 4 * u, D.w * 0.62, D.h - 8 * u, 4 * u); x.strokeStyle = two ? '#ffffff22' : '#ffffffaa'; x.lineWidth = 0.8 * u; x.stroke();
    const disc = { cx: D.x + 4 * u + D.w * 0.31, cy: dh / 2, r: dh * 0.4 };
    x.beginPath(); x.arc(disc.cx, disc.cy, disc.r * 1.07, 0, TAU); x.fillStyle = '#08090b'; x.fill(); x.strokeStyle = two ? '#2a2c30' : '#8e876f'; x.lineWidth = 1.2 * u; x.stroke();
    // the right of the drive: GD-ROM, SEGA, the LED, vents
    const rx = D.x + D.w * 0.7;
    x.fillStyle = two ? '#e8e8e8' : '#3c3a35'; x.font = `italic 900 ${dh * 0.12}px "Arial Black", Arial`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('GD-ROM', rx, dh * 0.2);
    x.font = `700 ${dh * 0.05}px Arial`; x.fillText('GIGA-DISC DRIVE', rx, dh * 0.31);
    segaLogo(x, rx, dh * 0.47, dh * 0.09);
    for (let r2 = 0; r2 < 4; r2++) for (let k = 0; k < 9; k++) { x.beginPath(); x.arc(rx + k * W * 0.025, dh * (0.64 + r2 * 0.06), 0.8 * u, 0, TAU); x.fillStyle = two ? '#1e1f22' : '#6d685b'; x.fill(); }
    x.beginPath(); x.arc(D.x + D.w * 0.95, dh * 0.15, 1.6 * u, 0, TAU); x.fillStyle = '#3cff7a'; x.shadowColor = '#3cff7a'; x.shadowBlur = 4 * u; x.fill(); x.shadowBlur = 0;
    for (const sx of [0.03, 0.97]) for (const sy of [0.1, 0.9]) { x.beginPath(); x.arc(D.x + D.w * sx, D.y + D.h * sy, 1.3 * u, 0, TAU); x.fillStyle = two ? '#2a2c30' : '#8e876f'; x.fill(); }
    return { c, disc };
  }
  // what goes into the player: the cart (and for GD-ROM games the whole set) turned so its right end goes into the slot, with
  // the disc on top as its own canvas so it can spin
  async function naomiSetEl(g, W, H) {
    if (!g.gdrom) return turn(await naomiUnit(g, Math.round(H)), true);
    const box = el('div', { class: 'cps3-set naomi-set' }), LW = H, { c, disc } = await naomiSet(g, Math.round(LW)), set = turn(c, true), LH = c.height;
    // landscape (x, y) -> turned (y, LW - x)
    const cxp = disc.cy, cyp = LW - disc.cx, r = disc.r, d = await cps3Disc(g, Math.round(r * 2), 'GD-ROM  ·  SEGA');
    d.className = 'arc-disc'; Object.assign(d.style, { left: (cxp - r) / LH * 100 + '%', top: (cyp - r) / LW * 100 + '%', width: (2 * r) / LH * 100 + '%', height: (2 * r) / LW * 100 + '%' });
    const glass = el('i', { class: 'arc-discglass' }); Object.assign(glass.style, { left: d.style.left, top: d.style.top, width: d.style.width, height: d.style.height });
    box.append(set, d, glass); return box;
  }
  async function cartCanvas(g, W, H) {
    if (g.family === 'naomi') { const c = S.newCanvas(W, H), u = await naomiUnit(g, W); c.getContext('2d').drawImage(u, 0, 0, W, H); return c; }   // the whole NAOMI, its cart on top
    if (g.family === 'cps2') return cps2Canvas(g, W, H);
    if (g.family === 'f3') return f3Canvas(g, W, H);
    if (g.family === 'atomiswave') return awCanvas(g, W, H);
    if (g.family === 'cps1') return cps1Canvas(g, W, H);
    if (g.family === 'igs') return pgmCanvas(g, W, H);
    if (cartKind(g) === 'mvs') return mvsCanvas(g, W, H);
    if (g.family === 'pgm2') return pgm2Canvas(g, W, H);
    const k = cartKind(g) || 'mvs', c = S.newCanvas(W, H), x = c.getContext('2d'), col = k === 'igs' ? '#5f636a' : '#17171a';
    const bh = H;
    // body
    const bg = x.createLinearGradient(0, 0, 0, bh); bg.addColorStop(0, S.shade(col, 0.14)); bg.addColorStop(0.5, col); bg.addColorStop(1, S.shade(col, -0.25));
    rr(x, 0, 0, W, bh, W * 0.025); x.fillStyle = bg; x.fill(); x.strokeStyle = '#000'; x.lineWidth = 2; x.stroke();
    x.strokeStyle = '#ffffff1c'; x.lineWidth = 1; rr(x, 3, 3, W - 6, bh - 6, W * 0.02); x.stroke();
    // the stepped shoulders at the top corners
    x.fillStyle = '#0006'; x.fillRect(0, H * 0.03, W * 0.04, bh * 0.3); x.fillRect(W * 0.96, H * 0.03, W * 0.04, bh * 0.3);
    // ribs across the connector end
    for (let i = 0; i < 6; i++) { const y = bh * (0.76 + i * 0.03); x.fillStyle = '#0009'; x.fillRect(W * 0.02, y, W * 0.96, bh * 0.012); x.fillStyle = '#ffffff12'; x.fillRect(W * 0.02, y + bh * 0.012, W * 0.96, bh * 0.006); }
    for (const f of [0.25, 0.5, 0.75]) { x.fillStyle = '#0007'; x.fillRect(W * f - 1, bh * 0.76, 2, bh * 0.18); }
    if (k === 'aes') {
      // label sticker (top, left of centre) with the NEO GEO badge, and the yellow warning sticker under it
      const L = { x: W * 0.26, y: H * 0.02, w: W * 0.34, h: H * 0.29 };
      const lab = await img(g.art.label) || await coverImg(g), wr = !g.art.label && boxWrap(g.art.cover && await img(g.art.cover));
      x.save(); rr(x, L.x, L.y, L.w, L.h, 3); x.clip(); x.fillStyle = '#d33'; x.fillRect(L.x, L.y, L.w, L.h);
      if (wr) drawSlice(x, wr, 'front', L.x + L.w * 0.26, L.y, L.w * 0.74, L.h);       // a wraparound box scan: its front
      else if (lab) { noteLabel({ w: L.w * 0.74, h: L.h }); S.drawCover(x, lab, L.x + L.w * 0.26, L.y, L.w * 0.74, L.h); }
      x.fillStyle = '#e8453c'; x.fillRect(L.x, L.y, L.w * 0.26, L.h); neoLogo(x, L.x + L.w * 0.13, L.y + L.h * 0.58, L.w * 0.11);
      x.fillStyle = '#fff'; x.font = `900 ${L.h * 0.1}px Arial Black, Arial`; x.textAlign = 'center'; x.fillText('SNK', L.x + L.w * 0.13, L.y + L.h * 0.2);
      if (!lab) { const t = labelTitle(g), f = s => `900 ${s}px Impact, Arial Black, sans-serif`, sz = fit(x, t, L.w * 0.68, L.h * 0.2, f); x.font = f(sz); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(t, L.x + L.w * 0.63, L.y + L.h / 2); }
      x.restore(); x.strokeStyle = '#0008'; rr(x, L.x, L.y, L.w, L.h, 3); x.stroke();
      const Y = { x: W * 0.27, y: H * 0.37, w: W * 0.42, h: H * 0.11 };
      rr(x, Y.x, Y.y, Y.w, Y.h, 2); x.fillStyle = '#f3d21c'; x.fill();
      x.fillStyle = '#111'; x.beginPath(); x.moveTo(Y.x + Y.h * 0.5, Y.y + Y.h * 0.15); x.lineTo(Y.x + Y.h * 0.85, Y.y + Y.h * 0.75); x.lineTo(Y.x + Y.h * 0.15, Y.y + Y.h * 0.75); x.closePath(); x.fill();
      for (let i = 0; i < 3; i++) x.fillRect(Y.x + Y.w * 0.2, Y.y + Y.h * (0.25 + i * 0.22), Y.w * (0.72 - i * 0.12), Y.h * 0.08);
    } else {
      // MVS / PGM: one wide label across the front
      const L = { x: W * 0.08, y: H * 0.06, w: W * 0.84, h: H * 0.6 };
      await labelInto(x, g, L.x, L.y, L.w, L.h);
      if (k === 'mvs') badge(x, 'MVS', W * 0.08, H * 0.735, H * 0.06, '#e3c34d'); else { badge(x, 'PGM', W * 0.08, H * 0.735, H * 0.06, '#f0f0f0'); badge(x, 'IGS', W * 0.8, H * 0.735, H * 0.05, '#e33'); }
    }
    return c;
  }
  // a canvas turned a quarter turn clockwise (connector from the bottom to the... left) or counter-clockwise (to the right)
  async function plugCanvas(g, w, h) {
    if (g.family === 'cps1') return turn(await cartCanvas(g, Math.round(h), Math.round(w)), false);   // connector is on its top end
    return turn(await cartCanvas(g, Math.round(h), Math.round(w)), true);
  }

  // an AES box scan that wraps right round the box (back | spine | front, wider than tall) rather than just its front: the
  // slices for each face, in the image's pixels
  function boxWrap(im) {
    if (!im) return null;
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    if (iw / ih < 1.45) return null;                // a real wrap is about 1.77 : 1
    const u = iw / (2 * BOX.w + BOX.d);
    return { im, ih, back: [0, BOX.w * u], spine: [BOX.w * u, BOX.d * u], front: [(BOX.w + BOX.d) * u, iw - (BOX.w + BOX.d) * u] };
  }
  const drawSlice = (x, wr, part, X, Y, W, H) => { const [sx, sw] = wr[part]; const k = Math.max(W / sw, H / wr.ih), dw = sw * k, dh = wr.ih * k; x.drawImage(wr.im, sx, 0, sw, wr.ih, X + (W - dw) / 2, Y + (H - dh) / 2, dw, dh); };
  // the back of the box: the back of a wraparound scan, or plain black with SNK moulded in
  async function boxBack(g, W, H) {
    const wr = boxWrap(await img(g.art.cover)); if (!wr) return boxPlain(W, H);
    const c = S.newCanvas(W, H), x = c.getContext('2d'); x.fillStyle = '#0c0c0e'; rr(x, 0, 0, W, H, W * 0.02); x.fill();
    x.save(); rr(x, W * 0.015, H * 0.012, W * 0.97, H * 0.976, 4); x.clip(); drawSlice(x, wr, 'back', W * 0.015, H * 0.012, W * 0.97, H * 0.976); x.restore();
    return c;
  }
  // the AES box: front (cover behind the clear sleeve, the clip strip on the right), spine (left), back, and the black insides
  async function boxFront(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), cv = await coverImg(g), aw = W * 0.9, wr = boxWrap(g.art.cover && await img(g.art.cover));
    x.fillStyle = '#0c0c0e'; rr(x, 0, 0, W, H, W * 0.02); x.fill();
    x.save(); rr(x, W * 0.015, H * 0.012, aw - W * 0.02, H * 0.976, 4); x.clip();
    if (wr) drawSlice(x, wr, 'front', W * 0.015, H * 0.012, aw - W * 0.02, H * 0.976);
    else if (cv) S.drawCover(x, cv, W * 0.015, H * 0.012, aw - W * 0.02, H * 0.976);
    else { const R = rng(hash(g.name + 'b')), hue = Math.floor(R() * 360), bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, `hsl(${hue},60%,30%)`); bg.addColorStop(1, '#08080a'); x.fillStyle = bg; x.fillRect(0, 0, aw, H); }
    if (!g.art.cover) { const t = spineTitle(g), f = s => `900 italic ${s}px Impact, Arial Black, sans-serif`, sz = fit(x, t, aw * 0.84, H * 0.08, f); x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = sz * 0.14; x.strokeStyle = '#000'; x.strokeText(t, aw / 2, H * 0.78); x.fillStyle = '#ffd23a'; x.fillText(t, aw / 2, H * 0.78); neoLogo(x, aw * 0.5, H * 0.9, H * 0.045); }
    const sh = x.createLinearGradient(0, 0, aw, H); sh.addColorStop(0.2, '#ffffff00'); sh.addColorStop(0.32, '#ffffff22'); sh.addColorStop(0.44, '#ffffff00'); x.fillStyle = sh; x.fillRect(0, 0, aw, H);
    x.restore();
    // the right-hand strip: two long ribbed grips and the clip between them
    const sx = aw, sw = W - aw; x.fillStyle = '#101013'; x.fillRect(sx, 0, sw, H);
    for (const [y0, y1] of [[0.06, 0.4], [0.6, 0.94]]) { rr(x, sx + sw * 0.25, H * y0, sw * 0.5, H * (y1 - y0), sw * 0.25); x.fillStyle = '#1d1d21'; x.fill(); x.strokeStyle = '#000'; x.stroke(); for (let i = 0; i < 3; i++) { x.fillStyle = '#ffffff10'; x.fillRect(sx + sw * (0.35 + i * 0.12), H * (y0 + 0.02), sw * 0.04, H * (y1 - y0 - 0.04)); } }
    rr(x, sx + sw * 0.1, H * 0.43, sw * 0.95, H * 0.14, 3); x.fillStyle = '#222227'; x.fill(); x.strokeStyle = '#000'; x.stroke();
    x.save(); x.translate(sx + sw * 0.55, H * 0.5); x.rotate(-Math.PI / 2); x.fillStyle = '#55575d'; x.font = `900 ${sw * 0.45}px Arial Black, Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SNK', 0, 0); x.restore();
    return c;
  }
  async function boxSpine(g, W, H) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'); x.fillStyle = '#0e0e10'; x.fillRect(0, 0, W, H);
    const cv = await coverImg(g), wr = boxWrap(g.art.cover && await img(g.art.cover));
    if (wr) {                                       // a wraparound scan: its own spine, as printed
      x.save(); rr(x, W * 0.04, H * 0.008, W * 0.92, H * 0.984, 3); x.clip(); drawSlice(x, wr, 'spine', W * 0.04, H * 0.008, W * 0.92, H * 0.984); x.restore();
      return c;
    }
    x.save(); rr(x, W * 0.08, H * 0.015, W * 0.84, H * 0.97, 3); x.clip(); x.fillStyle = '#16161a'; x.fillRect(0, 0, W, H);
    if (cv) { x.globalAlpha = 0.45; S.drawCover(x, cv, 0, 0, W, H); x.globalAlpha = 1; }
    x.restore();
    neoLogo(x, W / 2, H * 0.07, W * 0.36);
    x.save(); x.translate(W / 2, H * 0.52); x.rotate(-Math.PI / 2);
    const t = spineTitle(g), f = s => `900 ${s}px Impact, "Arial Black", sans-serif`, sz = Math.min(W * 0.46, fit(x, t, H * 0.7, W * 0.46, f));
    x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = sz * 0.18; x.strokeStyle = '#000'; x.strokeText(t, 0, 0); x.fillStyle = '#fff'; x.fillText(t, 0, 0); x.restore();
    x.fillStyle = '#c9cbd0'; x.font = `900 ${W * 0.26}px Arial Black, Arial`; x.textAlign = 'center'; x.fillText('SNK', W / 2, H * 0.965);
    return c;
  }
  function boxPlain(W, H, emboss, tray) {
    const c = S.newCanvas(W, H), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1a1a1d'); g.addColorStop(1, '#0b0b0d');
    rr(x, 0, 0, W, H, W * 0.02); x.fillStyle = g; x.fill();
    if (tray) { rr(x, W * 0.05, H * 0.04, W * 0.9, H * 0.92, 6); x.fillStyle = '#070708'; x.fill(); x.strokeStyle = '#ffffff12'; x.stroke(); }
    if (emboss) { x.save(); x.translate(W * 0.55, H * 0.5); x.rotate(-Math.PI / 2); x.font = `900 ${W * 0.3}px Arial Black, Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#141417'; x.fillText('SNK', 0, 0); x.strokeStyle = '#ffffff10'; x.lineWidth = 2; x.strokeText('SNK', 0, 0); x.restore(); }
    return c;
  }
  // a 3D AES box, scale px per mm. Parts: base (back, floor, walls, spine), lid (front + inside, hinged on the spine), cart (in the tray)
  async function aesBox3D(g, k) {
    const W = BOX.w * k, H = BOX.h * k, D = BOX.d * k, ct = CART.aes.d * k;
    const face = (cv, w, h, tf, cls = '') => { const e = el('div', { class: 'aes-f ' + cls }); cv.className = ''; e.append(cv); Object.assign(e.style, { width: w + 'px', height: h + 'px', marginLeft: -w / 2 + 'px', marginTop: -h / 2 + 'px', transform: tf }); return e; };
    const solid = (w, h, tf, col = '#0d0d0f') => { const e = el('div', { class: 'aes-f' }); Object.assign(e.style, { width: w + 'px', height: h + 'px', marginLeft: -w / 2 + 'px', marginTop: -h / 2 + 'px', transform: tf, background: col }); return e; };
    const root = el('div', { class: 'aes-box' }), base = el('div', { class: 'aes-part' }), lid = el('div', { class: 'aes-part aes-lid' });
    const cartEl = el('div', { class: 'aes-part' });
    // base: z from -D/2 to 0
    base.append(
      face(await boxBack(g, Math.round(W * 2), Math.round(H * 2)), W, H, `translateZ(${-D / 2}px) rotateY(180deg)`),
      face(boxPlain(W, H, false, true), W, H, `translateZ(${-D / 2 + 1}px)`),
      solid(D / 2, H, `translateX(${W / 2}px) translateZ(${-D / 4}px) rotateY(90deg)`),
      solid(W, D / 2, `translateY(${-H / 2}px) translateZ(${-D / 4}px) rotateX(90deg)`),
      solid(W, D / 2, `translateY(${H / 2}px) translateZ(${-D / 4}px) rotateX(-90deg)`),
      face(await boxSpine(g, Math.round(D * 2), Math.round(H * 2)), D, H, `translateX(${-W / 2}px) rotateY(-90deg)`));
    // the cart lying in the tray, connector toward the clip side
    const cc = turn(await cartCanvas(g, Math.round(CART.aes.w * k * 2), Math.round(CART.aes.h * k * 2)), true);
    cartEl.append(face(cc, CART.aes.h * k, CART.aes.w * k, `translateZ(${-D / 2 + ct + 2}px)`, 'aes-cart'));
    // lid: z from 0 to D/2, hinged along the spine (left) edge
    lid.append(
      face(await boxFront(g, Math.round(W * 2), Math.round(H * 2)), W, H, `translateZ(${D / 2}px)`),
      face(boxPlain(Math.round(W), Math.round(H), true), W, H, `translateZ(1px) rotateY(180deg)`),
      solid(D / 2, H, `translateX(${W / 2}px) translateZ(${D / 4}px) rotateY(90deg)`, '#111114'),
      solid(W, D / 2, `translateY(${-H / 2}px) translateZ(${D / 4}px) rotateX(90deg)`),
      solid(W, D / 2, `translateY(${H / 2}px) translateZ(${D / 4}px) rotateX(-90deg)`));
    lid.style.transformOrigin = `${-W / 2}px 0px`;
    root.append(base, cartEl, lid);
    return { root, lid, cartEl, W, H, D, k };
  }

  // ---------------------------------------------------------------- audio: PCM chunks from MAME -> Web Audio
  const ST_FAM = new Set(['igs', 'cps3']);                  // boards whose track lists come from their own sound test
  const fmtSecs = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  class Engine {
    // io: where the sound comes from - the arcade's MAME sessions by default; the console player hands in its own
    constructor(io) {
      this.io = io || { play: (...a) => window.api.arcadePlay(...a), stop: id => window.api.arcadeStop(id), listen: cb => window.api.onArcadeAudio(cb), rate: 48000 };
      this.ctx = null; this.chunks = []; this.dur = 0; this.id = 0; this.ended = false; this.playing = false; this.srcs = []; this.next = 0; this.t0 = 0; this.offset = 0; this.wait = false;
      this.onState = () => {};
      this.io.listen(m => this.onMsg(m));
    }
    ensure() {
      if (this.ctx) return;
      this.ctx = new AudioContext({ sampleRate: this.io.rate || 48000 });
      this.gain = this.ctx.createGain(); this.an = this.ctx.createAnalyser(); this.an.fftSize = 8192; this.an.smoothingTimeConstant = 0.55;
      this.gain.connect(this.an); this.an.connect(this.ctx.destination);
      this.freq = new Float32Array(this.an.frequencyBinCount); this.wave = new Float32Array(2048);
    }
    async start(name, mode, seconds, track) {
      this.ensure(); this.reset(); await this.ctx.resume();
      const r = await this.io.play(name, mode, seconds, track);
      this.id = r.id; this.rate = r.rate; this.total = r.seconds; this.fadeAtCap = !this.io.fades && track !== undefined && track !== null; this.playing = true; this.wait = true; this.onState('loading');
      return r;
    }
    reset() { if (this.id) this.io.stop(this.id).catch(() => {}); this.id = 0; this.killSrcs(); this.chunks = []; this.dur = 0; this.ended = false; this.playing = false; this.offset = 0; this.wait = false; this.error = null; }
    killSrcs() { for (const s of this.srcs) { try { s.onended = null; s.stop(); } catch {} } this.srcs = []; }
    onMsg(m) {
      if (m.id !== this.id) return;
      if (m.error) { this.error = m.error; this.playing = false; this.killSrcs(); this.onState('error', m.error); return; }
      if (m.end) { this.ended = true; if (!this.dur && !this.error) { this.playing = false; this.error = this.io.silent || 'The board made no sound.'; this.onState('error', this.error); } return; }
      if (m.pcm) {
        const u8 = m.pcm instanceof Uint8Array ? m.pcm : new Uint8Array(m.pcm), i16 = new Int16Array(u8.buffer, u8.byteOffset, u8.byteLength >> 1), n = i16.length >> 1;
        const buf = this.ctx.createBuffer(2, n, this.rate || 48000), L = buf.getChannelData(0), R = buf.getChannelData(1);
        for (let i = 0; i < n; i++) { L[i] = i16[i * 2] / 32768; R[i] = i16[i * 2 + 1] / 32768; }
        this.chunks.push({ at: this.dur, buf }); this.dur += buf.duration;
        if (this.playing) this.feed();
      }
    }
    // time on the board's clock
    // the board's sound for the mixtape recorder (taken after the volume; the recorder undoes the volume)
    recStream() { this.ensure(); if (!this._rd) { this._rd = this.ctx.createMediaStreamDestination(); this.gain.connect(this._rd); } return this._rd.stream; }
    get time() { if (!this.ctx || !this.playing || this.wait) return this.offset; return Math.min(this.dur, this.offset + (this.ctx.currentTime - this.t0)); }
    // keep about four seconds scheduled ahead
    feed() {
      const ctx = this.ctx; if (!ctx || !this.playing) return;
      const ahead = this.wait ? 0 : this.next - ctx.currentTime;
      if (this.wait) {
        const buffered = this.dur - this.offset;
        if (buffered < Math.min(2, (this.total || 99) - this.offset) && !this.ended) return;
        this.wait = false; this.t0 = ctx.currentTime + 0.08; this.next = this.t0; this.cursor = this.offset; this.onState('playing');
      } else if (ahead < -0.05) { this.offset = this.time; this.wait = true; this.onState('loading'); return this.feed(); }
      while (this.next - ctx.currentTime < 4) {
        const ch = this.chunks.find(c => c.at <= this.cursor + 1e-6 && c.at + c.buf.duration > this.cursor + 1e-6); if (!ch) break;
        const s = ctx.createBufferSource(); s.buffer = ch.buf; s.connect(this.gain);
        const off = this.cursor - ch.at; s.start(this.next, off); this.next += ch.buf.duration - off; this.cursor = ch.at + ch.buf.duration;
        this.srcs.push(s); s.onended = () => { this.srcs = this.srcs.filter(z => z !== s); };
      }
    }
    tick() { if (this.playing && this.ctx) { this.feed(); if (!this.wait && this.ended && this.time >= this.dur - 0.05) { this.playing = false; this.offset = 0; this.onState('ended'); } } }
    pause() { if (!this.playing) return; this.offset = this.time; this.playing = false; this.killSrcs(); this.onState('paused'); }
    resume() { if (this.playing || !this.id && !this.chunks.length) return; this.playing = true; this.wait = true; this.ensure(); this.ctx.resume(); this.feed(); }
    seek(t) { const p = this.playing; this.killSrcs(); this.offset = S.clamp(t, 0, Math.max(0, this.dur - 0.1)); if (p) { this.wait = true; this.feed(); } }
    stop() { this.reset(); this.onState('stopped'); }
    // volume, faded out over the last 6 s when a piece is cut at the length limit (one that ends by itself isn't touched)
    vol(v) { if (!this.gain) return; const t = this.time, cap = this.total || 0, f = this.fadeAtCap && cap && this.dur >= cap - 0.5 ? S.clamp((cap - t) / (this.fadeLen || 6), 0, 1) : 1; this.gain.gain.value = v * f; }
    spectrum() { if (!this.an) return null; this.an.getFloatFrequencyData(this.freq); return this.freq; }
    level() { if (!this.an) return 0; this.an.getFloatTimeDomainData(this.wave); let s = 0; for (let i = 0; i < this.wave.length; i++) s += this.wave[i] * this.wave[i]; return Math.sqrt(s / this.wave.length); }
  }

  S.AudioEngine = Engine;

  // ---------------------------------------------------------------- the player
  const MODES = [['tracks', 'Tracks'], ['game', 'Start a game'], ['attract', 'Attract mode']];
  class ArcadeStage {
    constructor(host) {
      this.curTrack = () => this.modeSel && this.modeSel.value === 'tracks' && this.game ? (this.tracks ? this.tracks()[this.trackIdx] : null) : null;
      this.host = host; this.alwaysRun = true; this.game = null; this.state = 'empty'; this.roll = null; this.flash = 0; this.pulses = [];
      this.eng = S.arcadeEngine || (S.arcadeEngine = new Engine());
      this.eng.onState = (s, msg) => this.onEngine(s, msg);
      this.build();
      this._ro = new ResizeObserver(() => this.layout()); this._ro.observe(host);
      window.api.getSettings().then(st => { this.cfg = st; S.arcade.neoDefault = st.arcadeNeoDefault || 'mvs'; S.arcade.raised = st.arcadeRaised !== false; const last = st.arcadeLast; if (last) S.arcade.list().then(l => { const g = l.find(z => z.name === last); if (g && !this.game) this.plug(g, { quiet: true }); }); });
    }
    build() {
      this.root = el('div', { class: 'arc-stage' });
      this.board = el('div', { class: 'arc-board', hidden: true });
      this.hint = el('div', { class: 'arc-hint' }, el('b', {}, 'No board plugged in'), el('span', {}, 'Open the shelves to pick a game board or cartridge.'));
      this.marquee = el('div', { class: 'arc-marquee' }, el('canvas'));
      this.win = el('canvas', { class: 'arc-pcb' });
      this.lcd = el('canvas', { class: 'arc-lcd' });
      this.chipInfo = el('div', { class: 'arc-chips' });
      const btn = (t, title, fn, cls = '') => el('button', { class: 'arc-btn ' + cls, title, onclick: fn }, t);
      this.modeSel = el('select', { class: 'arc-mode', title: 'What the board does while it plays', onchange: () => { if (this.game) this.start(); } }, ...MODES.map(([v, t]) => el('option', { value: v }, t)));
      this.lenSel = el('select', { class: 'arc-mode', title: 'The longest a piece plays (music that loops is faded out here)', onchange: () => { if (this.game) this.start(); } }, ...[[90, '1½ min'], [150, '2½ min'], [240, '4 min'], [480, '8 min'], [900, '15 min']].map(([v, t]) => el('option', { value: v }, t)));
      this.lenSel.value = '150';
      const ctl = el('div', { class: 'arc-ctl' },
        btn('⏏', 'Unplug the board', () => this.unplug(), 'red'), btn('■', 'Stop', () => this.eng.stop()), btn('⏮', 'Previous track', () => this.step(-1)), btn('▶ / ❚❚', 'Play / pause', () => this.toggle(), 'wide'), btn('⏭', 'Next track', () => this.step(1)),
        btn('⟲', 'Play this again from the start', () => this.start()), el('span', { class: 'arc-ctl-gap' }), this.modeSel, this.lenSel);
      this.slot = el('div', { class: 'arc-slot' }, el('i'), el('i'));
      this.led = el('i', { class: 'arc-power' });
      this.player = el('div', { class: 'arc-player' },
        this.slot,
        this.marquee,
        el('div', { class: 'arc-face' },
          el('div', { class: 'arc-window' }, this.win, el('div', { class: 'arc-glass' })),
          el('div', { class: 'arc-right' }, el('div', { class: 'arc-lcdbox' }, this.lcd), this.chipInfo)),
        el('div', { class: 'arc-bottom' }, el('div', { class: 'arc-brand' }, this.led, el('b', {}, 'DIGI-DECK'), el('span', {}, 'ARCADE BOARD PLAYER')), ctl));
      this.root.append(this.hint, this.board, this.player);
      this.host.append(this.root);
      $('#empty').hidden = true;
      this.drawMarquee(null);
    }
    destroy() { this._ro.disconnect(); this.eng.stop(); this.eng.onState = () => {}; this.root.remove(); }
    layout() {
      const W = this.host.clientWidth, H = this.host.clientHeight; if (!W) return;
      // the player keeps to the right of the stage; the left is where the board sticks out of its side slot
      const pw = Math.min(W * 0.62, H * 1.25, 1000), ph = pw * 0.74;
      Object.assign(this.player.style, { width: pw + 'px', height: ph + 'px', right: Math.max(16, W * 0.03) + 'px', top: Math.max(10, (H - ph) / 2) + 'px' });
      this.pw = pw; this.ph = ph;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      let mqSized = false;
      // only touch a canvas whose size really changed: setting its width wipes it, and the marquee then flashed blank until it was redrawn
      for (const cv of [this.win, this.lcd, this.marquee.firstChild]) { const r = cv.getBoundingClientRect(); if (!r.width) continue; const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; if (cv === this.marquee.firstChild) mqSized = true; } }
      this.placeBoard(); this.pcbStatic = null; if (mqSized) this.drawMarquee(this.game);
      this.roll = null;
    }
    // where a plugged board sits: its right end inside the slot on the player's left side
    plugRect(g) {
      const host = this.host.getBoundingClientRect(), pr = this.player.getBoundingClientRect(), F = FAM[(g || this.game || {}).family] || FAM.regular;
      const asp = g || this.game ? plugAspect(g || this.game) : F.plug, avail = pr.left - host.left - 20, h = Math.min(this.ph * 0.66, avail * 1.05 / asp), w = h * asp, inside = w * ((g || this.game || {}).family === 'naomi' ? 0.12 : cartKind(g || this.game || {}) ? 0.3 : 0.16);
      return { left: pr.left - host.left - w + inside, top: pr.top - host.top + this.ph * 0.5 - h / 2, width: w, height: h };
    }
    placeBoard() {
      if (!this.game || this.board.hidden) { this.slot.style.top = ''; this.slot.style.height = ''; return; }
      const r = this.plugRect(); Object.assign(this.board.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      // the slot is as tall as what's in it
      const pr = this.player.getBoundingClientRect(), hr = this.host.getBoundingClientRect(); this.slot.style.top = (r.top + hr.top - pr.top + r.height * 0.03) + 'px'; this.slot.style.height = r.height * 0.94 + 'px';
    }
    async boardImage(g, w, h) {
      if (isBoard(g)) { const p = await img(g.art.pcb); if (p) { const c = S.newCanvas(w, h), x = c.getContext('2d'); S.drawCover(x, boardRelief(p, +g.art.pcbRot || 0, S.arcade.raised !== false), 0, 0, w, h); return c; } return pcbCanvas(g, w, h); }
      if (g.family === 'cps3') return cps3SetEl(g, w, h);
      if (g.family === 'naomi') return naomiSetEl(g, w, h);
      if (g.family === 'ms32') return ms32Set(g, w, h);
      if (cartKind(g)) return plugCanvas(g, w, h);
      return frontCanvas(g, w, h);
    }
    async plug(g, { quiet } = {}) {
      this.eng.stop(); this.game = g; this.pcbStatic = null; this.roll = null;
      const r = this.plugRect(g), c = await this.boardImage(g, Math.round(r.width * 1.5), Math.round(r.height * 1.5));
      this.board.replaceChildren(c); this.board.className = 'arc-board fam-' + g.family; this.board.hidden = false; this.hint.hidden = true;
      this.placeBoard(); this.drawMarquee(g); this.showChips(g);
      window.api.setSettings({ arcadeLast: g.name }).catch(() => {});
      this.trackIdx = 0; this.reading = null;
      this.modeSel.value = g.sound && g.sound.method === 'none' ? 'game' : 'tracks';
      // a game that is only its music set (no ROM on the shelf) has nothing to run in Game or Attract mode
      for (const o of this.modeSel.options) o.disabled = !!g.musicOnly && o.value !== 'tracks';
      if (g.musicOnly) this.modeSel.value = 'tracks';
      this.renderInfo();
      if (!quiet) this.start();
    }
    // the music the board can play on its own: from reading its sound ROM (sound commands), music first then jingles
    tracks() { const s = this.game && this.game.sound; if (!s || !s.tracks) return []; const all = s.tracks.filter(t => t.kind === 'music' || this.showJingles); return all.length ? all : s.tracks; }
    // read the sound ROM: every sound command is tried (a minute or two the first time; kept afterwards)
    // other places a game's music can come from: a DSF set (Atomiswave / NAOMI rips), or the game's sound test shown by hand
    moreSources(g) {
      const out = [];
      if (/atomiswave|naomi/.test(g.family) || /naomi|atomiswave/i.test((g.chips || []).join(' '))) out.push(el('button', { onclick: () => this.chooseDsf(g) }, 'Open a DSF set (zip or folder)…'));
      out.push(el('button', { title: 'MAME opens in a window: go to the game\'s SOUND TEST, press the button that changes the song once, then the one that plays it, and close MAME', onclick: () => this.teachTest(g) }, 'Teach the sound test…'));
      return out;
    }
    async chooseDsf(g) {
      try { const snd = await window.api.arcadeDsfSet(g.name); if (!snd) return; g.sound = snd; this.trackIdx = 0; this.modeSel.value = 'tracks'; S.toast(snd.note || 'DSF set ready'); this.renderInfo(); }
      catch (e) { S.toast(e.message); }
    }
    async teachTest(g) {
      const ok = await S.app.ask('Teach the sound test', 'MAME will open in a window. Use it to go into the game\'s test mode (F2 in MAME, or the Service / Test keys) and on to its SOUND TEST. There, press the key that changes the song number once, then the key that plays it, and close MAME. Digi-Deck remembers the way and then walks the sound test by itself to find the music.', [['Cancel', false], ['Open MAME', true, true]]);
      if (!ok) return;
      this.eng.stop();
      try { const route = await window.api.arcadeTeach(g.name); S.toast(`Learned the way in (${route.path.length} presses). Now finding the music…`); g.sound = null; await this.readSound(true); }
      catch (e) { S.toast(e.message); }
    }
    async readSound(again) {
      const g = this.game; if (!g || this.reading) return;
      if (g.sound && !again) return g.sound;
      this.eng.stop(); this.reading = { done: 0, total: 1, phase: 1 }; this.state = 'reading'; this.renderInfo();
      if (!S.arcade._progHooked) { S.arcade._progHooked = true; window.api.onArcadeSoundProgress(p => { const st = S.app.stage; if (st && st.reading && st.game && st.game.name === p.name) { st.reading = p; st.renderInfo(); } }); }
      try { g.sound = await window.api.arcadeReadSound(g.name); }
      catch (e) { if (this.game === g) { this.reading = null; if (this.tryNextVersion('couldn\'t be read')) return null; this.state = 'error'; this.msg = e.message; S.toast(e.message); this.renderInfo(); } return null; }
      if (this.game !== g) return null;
      this.reading = null; this.trackIdx = 0;
      if (g.sound.method === 'none') { this.modeSel.value = 'game'; S.toast(g.sound.note); }
      else S.toast(`Found ${g.sound.tracks.filter(t => t.kind === 'music').length} pieces of music on ${shortTitle(g)}`);
      this.renderInfo(); return g.sound;
    }
    async step(d) {
      if (!this.game) return;
      if (this.modeSel.value !== 'tracks') return this.start();
      const list = this.tracks(); if (!list.length) return;
      this.trackIdx = (this.trackIdx + d + list.length) % list.length; this.start();
    }
    playTrack(i) { this.modeSel.value = 'tracks'; this.trackIdx = i; this.start(); }
    // another version of the game on the board (by hand from the Version list, or by itself when this one made no sound)
    async useVersion(name, manual) {
      const g = this.game; if (!g || !g.versions) return;
      let ng = null; try { ng = await window.api.arcadeGame(name); } catch (e) { return S.toast(e.message); } if (!ng) return;
      Object.assign(ng, { versions: g.versions, versionKey: g.versionKey, versionChosen: manual ? 'manual' : g.versionChosen });
      if (manual) { this.tried = null; await window.api.arcadeSetVersion(g.versionKey, name, true).catch(() => {}); }
      await this.plug(ng);
    }
    // this version failed (no sound, or the board wouldn't run): the next one not yet tried, if there is one
    tryNextVersion(why) {
      const g = this.game; if (!g || !g.versions || g.versions.length < 2 || g.versionChosen === 'manual') return false;
      if (!this.tried || this.tried.key !== g.versionKey) this.tried = { key: g.versionKey, names: new Set() };
      this.tried.names.add(g.name); const next = g.versions.find(v => !this.tried.names.has(v.name)); if (!next) return false;
      S.toast(`${g.name} ${why || 'made no sound'} - trying ${next.title} (${next.name})`); this.useVersion(next.name, false); return true;
    }
    // unplugging: the board slides out of the slot and goes back (an AES cart back into its box, which closes)
    async unplug() {
      const g = this.game; if (!g || this.unplugging) { if (!g) this.clearBoard(); return; }
      this.unplugging = true; this.eng.stop();
      try { if (!S.transit || S.transit.enabled()) await S.arcade.putBack(this, g); } catch (e) { console.error(e); }
      this.unplugging = false; this.clearBoard();
    }
    clearBoard() {
      if (this.reading) { window.api.arcadeCancelRead().catch(() => {}); this.reading = null; }
      this.eng.stop(); this.game = null; this.board.hidden = true; this.hint.hidden = false; this.drawMarquee(null); this.showChips(null); this.pcbStatic = null;
      window.api.setSettings({ arcadeLast: '' }).catch(() => {}); this.renderInfo(); this.placeBoard();
    }
    async start() {
      const g = this.game; if (!g) return S.toast('Plug in a board first');
      try {
        this.msg = '';
        if (this.modeSel.value === 'tracks') {
          const snd = await this.readSound(); if (this.game !== g) return;
          if (!snd || snd.method === 'none' || !this.tracks().length) { this.modeSel.value = 'game'; return this.start(); }
          const t = this.tracks()[this.trackIdx % this.tracks().length];
          // M1 gives many pieces their length: play them that long (a looping piece once round), else up to the length limit
          const secs = t.secs > 0 ? Math.min(+this.lenSel.value, Math.ceil(t.secs) + 2) : +this.lenSel.value;
          await this.eng.start(g.name, 'track', secs, t.code); this.eng.fadeLen = t.secs > 0 ? 2.5 : 6;
        } else await this.eng.start(g.name, this.modeSel.value, +this.lenSel.value);
        this.eng.vol(S.app.audio.volume); this.renderInfo();
      } catch (e) { this.state = 'error'; this.msg = e.message; S.toast(e.message); this.renderInfo(); }
    }
    toggle() { if (!this.game) return S.arcade.shelves(); if (this.eng.playing) this.eng.pause(); else if (this.eng.chunks.length) this.eng.resume(); else this.start(); }
    onEngine(s, msg) {
      if (s === 'error' && this.tryNextVersion()) return;
      // it plays: this version becomes the game's default (unless one was chosen by hand)
      if (s === 'playing' && this.game && this.game.versions && this.game.versionChosen !== 'manual') { const g = this.game; if (g.versionChosen !== 'auto') { g.versionChosen = 'auto'; window.api.arcadeSetVersion(g.versionKey, g.name, false).catch(() => {}); } this.tried = null; }
      this.state = s; if (s === 'error') { this.msg = msg; S.toast(msg); }
      if (s === 'ended' && S.gpl && S.gpl.onEnded()) { this.state = s; this.renderInfo(); return; }      // a playlist is playing: its next piece
      // a track ended: on to the next one (the whole list repeats)
      if (s === 'ended' && this.modeSel.value === 'tracks' && this.tracks().length > 1) { setTimeout(() => { if (this.state === 'ended') this.step(1); }, 900); }
      this.renderInfo();
    }
    showChips(g) {
      if (!g) { this.chipInfo.replaceChildren(el('div', { class: 'arc-chips-h' }, 'SOUND'), el('span', { class: 'dim' }, '—')); return; }
      const F = FAM[g.family] || FAM.regular;
      this.chipInfo.replaceChildren(el('div', { class: 'arc-chips-h' }, 'SOUND HARDWARE'), ...soundChips(g).map(c => el('div', { class: 'arc-chip' }, el('b', {}, c.label), el('span', {}, `${c.ch} ch · ${c.kind.toUpperCase()}`))),
        el('div', { class: 'arc-chips-h' }, 'BOARD'), el('div', { class: 'arc-chip' }, el('b', {}, F.label), el('span', {}, F.cpu.join(' · '))),
        ...(sysLogo(g) ? [el('div', { class: 'arc-syslogo fam-' + g.family }, el('img', { src: `../../assets/arcade/logos/${sysLogo(g)}`, alt: F.label, draggable: 'false' }))] : []));
    }
    // the side panel (where the playlist is on the other decks): what is plugged in
    renderInfo() {
      const pl = $('#playlist'); if (!pl || S.app.mode !== 'arcade') return;
      const g = this.game;
      if (!g) { pl.replaceChildren(el('div', { class: 'arc-side' }, el('h3', {}, 'Arcade'), el('p', { class: 'note' }, 'Pick a board from the shelves. Add your MAME ROM sets, or rescan your ROM folder, from the buttons at the top of the shelves.'))); return; }
      const st = { loading: 'Starting the board…', playing: 'Playing', paused: 'Paused', ended: 'Finished', stopped: 'Stopped', error: 'Error', reading: 'Reading the sound ROM…', empty: '' }[this.state] || '';
      const snd = g.sound, list = this.tracks(), music = snd && snd.tracks ? snd.tracks.filter(t => t.kind === 'music') : [], jing = snd && snd.tracks ? snd.tracks.filter(t => t.kind === 'jingle') : [];
      const cur = this.modeSel.value === 'tracks' && list.length ? list[this.trackIdx % list.length] : null;
      const trackRow = (t, i, label) => el('div', { class: 'arc-track' + (cur === t ? ' on' : ''), onclick: () => this.playTrack(list.indexOf(t) >= 0 ? list.indexOf(t) : i) },
        el('span', { class: 'n' }, String(i + 1).padStart(2, '0')), el('span', { class: 't' }, t.title || label), el('span', { class: 'c' }, (t.secs ? fmtSecs(t.secs) + '  ' : '') + '#' + t.code.toString(16).toUpperCase().padStart(t.code > 255 ? 3 : 2, '0')));
      const trackBox = this.reading ? [el('div', { class: 'sec' }, 'Reading the sound ROM'), el('div', { class: 'arc-progress' }, el('i', { style: `width:${Math.round(100 * (this.reading.done || 0) / (this.reading.total || 1))}%` })),
          el('p', { class: 'note' }, this.reading.phase === 'install' ? 'First time only: the board is copying the game from its CD into its memory, like the real CPS-3 does. This takes a few minutes.' : this.reading.phase === 'banks' ? 'Starting the game once in MAME to load its sound driver and find its music banks… About 10 seconds.' : this.reading.phase === 'watch' ? 'Its music tables are hidden, so MAME is playing the game for three minutes and noting the music it loads… About a minute.' : this.reading.phase === 'capture' && g.family === 'igs' ? `Walking the sound test and noting what the game sends for each number (${this.reading.done || 0} of ${this.reading.total})… About a minute, once per game.` : this.reading.phase === 2 && g.family === 'igs' ? `Trying each one in Digi-Deck's PGM sound core to find the music (${this.reading.done || 0} of ${this.reading.total})…` : this.reading.phase === 2 ? `Listening to the pieces that kept playing (${this.reading.done || 0} of ${this.reading.total})…` : ST_FAM.has(g.family) || (g.sound && g.sound.method === 'soundtest') ? `Walking the sound test: number ${this.reading.done || 0} of ${this.reading.total}… A few minutes, once per game.` : `Trying every sound command (${this.reading.done || 0} of ${this.reading.total})… This takes a minute or two, once per game.`),
          el('button', { onclick: () => window.api.arcadeCancelRead() }, 'Stop reading')]
        : !snd ? [el('div', { class: 'sec' }, 'Tracks'), el('p', { class: 'note' }, ST_FAM.has(g.family) ? 'The track list hasn\'t been made yet: Digi-Deck walks the game\'s own sound test and keeps the numbers that are music (a few minutes, once per game - nothing is recorded).' : 'The sound ROM hasn\'t been read yet.'), el('button', { class: 'primary', onclick: () => { this.modeSel.value = 'tracks'; this.start(); } }, ST_FAM.has(g.family) ? 'Make the track list' : 'Read the sound ROM'), ...this.moreSources(g)]
        : snd.method === 'none' ? [el('div', { class: 'sec' }, 'Tracks'), el('p', { class: 'note' }, snd.note || 'No separate tracks on this board.'), el('button', { onclick: () => this.readSound(true) }, 'Try reading again'), ...this.moreSources(g)]
        : [el('div', { class: 'sec' }, `Music (${music.length})`), el('div', { class: 'arc-tracks' }, ...music.map((t, i) => trackRow(t, i, `Track ${i + 1}`))),
           jing.length ? el('div', { class: 'sec' }, el('label', {}, el('input', { type: 'checkbox', checked: !!this.showJingles, onchange: e => { this.showJingles = e.target.checked; this.trackIdx = 0; this.renderInfo(); } }), ` Other sounds and jingles (${jing.length})`)) : '',
           this.showJingles ? el('div', { class: 'arc-tracks' }, ...jing.map((t, i) => trackRow(t, music.length + i, `Sound ${i + 1}`))) : '',
           snd.method === 'm1' ? el('p', { class: 'note' }, `Track list from M1's database${snd.set && snd.set !== g.name ? ' (' + snd.set + ')' : ''} · ${snd.board}.`)
           : snd.method === 'dsf' ? el('div', {}, el('p', { class: 'note' }, snd.note || 'From a DSF set.'), el('button', { onclick: () => this.chooseDsf(g) }, 'Use another DSF set'))
           : snd.method === 'soundtest' ? el('div', {}, el('p', { class: 'note' }, snd.bundled ? 'Track list from the game\'s sound test (sent in by Digi-Deck users).' : 'Track list made from the game\'s own sound test. Settings > Arcade can export these lists so they can be built into Digi-Deck for everyone.'), el('button', { onclick: () => this.readSound(true) }, 'Walk the sound test again'), ...this.moreSources(g))
           : el('button', { onclick: () => this.readSound(true) }, 'Read the sound ROM again')];
      pl.replaceChildren(el('div', { class: 'arc-side' },
        el('h3', {}, shortTitle(g)), el('div', { class: 'arc-meta' }, `${g.maker || ''}${g.year ? ' · ' + g.year : ''}`), el('div', { class: 'arc-meta' }, `${(FAM[g.family] || FAM.regular).label} · ${g.name}${g.parent ? ' (clone of ' + g.parent + ')' : ''}`),
        el('button', { class: 'side-edit', title: 'The game\'s name and every picture it wears', onclick: () => S.arcade.editGame(g) }, '✎ Edit info'),
        g.versions && g.versions.length > 1 ? el('label', { class: 'arc-version', title: 'This game\'s versions (regions, revisions). The one that plays is kept as the default; pick another if this one makes no sound.' }, 'Version ',
          el('select', { onchange: e => this.useVersion(e.target.value, true) }, ...g.versions.map(v => el('option', { value: v.name, selected: v.name === g.name }, `${v.title} (${v.name})`))),
          g.versionChosen === 'manual' ? el('span', { class: 'dim' }, ' · chosen') : g.versionChosen === 'auto' ? el('span', { class: 'dim' }, ' · the one that played') : '') : '',
        g.preliminary && !(g.sound && g.sound.method === 'dsf') ? el('p', { class: 'note warn' }, 'MAME marks this game as not working yet - it may make no sound.') : '',
        el('div', { class: 'sec' }, 'Sound chips'), ...soundChips(g).map(c => el('div', { class: 'arc-meta' }, `${c.name}`)),
        el('div', { class: 'sec' }, 'Status'), el('div', { class: 'arc-meta' + (this.state === 'error' ? ' warn' : '') }, this.state === 'error' ? this.msg : st),
        ...trackBox,
        S.gpl ? S.gpl.section() : '',
        el('p', { class: 'note' }, '"Tracks" plays the music pieces one by one, the way a sound test would. "Start a game" drops a coin and presses start; "Attract mode" lets the board run its demo. ' + (snd && snd.method === 'pgmcore' ? 'Tracks are played by Digi-Deck\'s own PGM sound core, straight away and without MAME; Start a game and Attract mode still use MAME.' : 'Each piece is made by MAME the first time and kept, so it starts at once after that.'))));
    }
    async drawMarquee(g) {
      const cv = this.marquee.firstChild, W = cv.width, H = cv.height; if (!W) return;
      const x = cv.getContext('2d');
      // the picture is made once per game and size, and kept: redrawing it from scratch each time made it flicker
      const key = (g ? g.name + '|' + JSON.stringify(g.art || {}) + '|' + (g.title || '') : '-') + '|' + W + 'x' + H;
      if (this._mq && this._mq.key === key) { x.clearRect(0, 0, W, H); x.drawImage(this._mq.c, 0, 0); return; }
      if (!g) {
        const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#120a24'); bg.addColorStop(1, '#05030c'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
        const f = s => `900 italic ${s}px Impact, "Arial Black", sans-serif`, t = 'DIGI-DECK ARCADE', sz = fit(x, t, W * 0.8, H * 0.55, f);
        x.font = f(sz); x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = '#ff3fd0'; x.shadowBlur = sz * 0.5; x.fillStyle = '#ffd6f6'; x.fillText(t, W / 2, H / 2); x.shadowBlur = 0;
        const c = S.newCanvas(W, H); c.getContext('2d').drawImage(cv, 0, 0); this._mq = { key, c }; return;
      }
      const m = await playerMarquee(g, W, H);
      if (this.game === g && cv.width === W && cv.height === H) { x.clearRect(0, 0, W, H); x.drawImage(m, 0, 0, W, H); const c = S.newCanvas(W, H); c.getContext('2d').drawImage(cv, 0, 0); this._mq = { key, c }; }
    }

    // ---- the board in the window: a static picture of the PCB, with LED bars, activity lights and pulses drawn over it
    buildPcb() {
      const cv = this.win, W = cv.width, H = cv.height, g = this.game; if (!W || !H) return null;
      const c = S.newCanvas(W, H), x = c.getContext('2d'), F = g ? FAM[g.family] || FAM.regular : FAM.regular, R = rng(hash(g ? g.name : 'none'));
      const base = g ? F.pcb : '#1b2a22', gg = x.createLinearGradient(0, 0, W, H); gg.addColorStop(0, S.shade(base, 0.08)); gg.addColorStop(1, S.shade(base, -0.25)); x.fillStyle = gg; x.fillRect(0, 0, W, H);
      const traces = [];
      x.strokeStyle = S.shade(base, 0.2); x.globalAlpha = 0.5; x.lineWidth = Math.max(1, W / 500);
      for (let i = 0; i < 46; i++) { const pts = [[R() * W, R() * H]]; for (let k = 0; k < 4; k++) { const [px, py] = pts[pts.length - 1]; pts.push(R() < 0.5 ? [px + (R() - 0.5) * W * 0.5, py] : [px, py + (R() - 0.5) * H * 0.6]); } x.beginPath(); pts.forEach(([a, b], k) => k ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke(); traces.push(pts); }
      x.globalAlpha = 1;
      const s = W / 640, chips = [];
      if (!g) { x.fillStyle = '#ffffff55'; x.font = `600 ${16 * s}px Arial`; x.textAlign = 'center'; x.fillText('INSERT BOARD', W / 2, H / 2); return { c, chips, traces, leds: [] }; }
      // CPUs along the top
      let cx = 18 * s; const cpuH = 46 * s;
      for (const n of F.cpu) { const w = 104 * s; chip(x, cx, 16 * s, w, cpuH, n, F.short); chips.push({ x: cx, y: 16 * s, w, h: cpuH, cpu: true }); cx += w + 16 * s; }
      // ROM bank at top right
      const rn = 3 + Math.floor(R() * 4); for (let i = 0; i < rn && cx + 40 * s < W; i++) { eprom(x, cx, 18 * s, 34 * s, 42 * s, 'ROM' + (i + 1)); cx += 42 * s; }
      // sound chips with their LED bars underneath
      const sc = soundChips(g), leds = [];
      const n = sc.length, colW = (W - 30 * s) / Math.max(n, 1), cy = 82 * s;
      sc.forEach((ch, i) => {
        const w = Math.min(colW - 18 * s, 150 * s), X = 15 * s + i * colW + (colW - w) / 2, h = 40 * s;
        chip(x, X, cy, w, h, ch.label, ch.kind.toUpperCase()); chips.push({ x: X, y: cy, w, h, snd: true });
        const bars = Math.min(ch.ch, 16), bw = S.clamp((w - (bars - 1) * 3 * s) / bars, 3 * s, 16 * s), gw = bars * bw + (bars - 1) * 3 * s, bx = X + (w - gw) / 2, top = cy + h + 14 * s, bh = H - top - 26 * s;
        x.fillStyle = '#000a'; rr(x, bx - 5 * s, top - 5 * s, gw + 10 * s, bh + 10 * s, 4 * s); x.fill(); x.strokeStyle = '#ffffff14'; x.lineWidth = 1; x.stroke();
        x.fillStyle = '#ffffff88'; x.font = `700 ${7 * s}px Arial`; x.textAlign = 'center'; x.fillText(`${ch.ch} VOICES`, X + w / 2, top + bh + 12 * s);
        leds.push({ X: bx, w: gw, bars, bw, top, bh, kind: ch.kind, hue: ch.kind === 'fm' ? 150 : ch.kind === 'pcm' ? 28 : 195, seed: i });
      });
      return { c, chips, traces, leds };
    }
    frame(dt) {
      this.eng.tick(); this.eng.vol(S.app.audio.volume);
      const W = this.win.width, H = this.win.height; if (!W) return;
      if (!this.pcbStatic) this.pcbStatic = this.buildPcb(); const P = this.pcbStatic; if (!P) return;
      const x = this.win.getContext('2d'); x.drawImage(P.c, 0, 0);
      const playing = this.eng.playing && !this.eng.wait, sp = playing ? this.eng.spectrum() : null, lvl = playing ? this.eng.level() : 0;
      this.led.classList.toggle('on', !!this.game);
      const disc = this.board.querySelector('.arc-disc'); if (disc) disc.classList.toggle('spin', this.eng.playing);
      // band energies: 48 log-spaced bands, 40 Hz - 12 kHz
      // (levels are taken against the loudest band, so the bars move with the music rather than sitting full)
      const NB = 48, bands = this.bands || (this.bands = new Float32Array(NB)), raw = this.raw || (this.raw = new Float32Array(NB)), bin = 48000 / 8192;
      let peak = -140;
      for (let b = 0; b < NB; b++) {
        let v = -140;
        if (sp) { const f0 = 40 * Math.pow(300, b / NB), f1 = 40 * Math.pow(300, (b + 1) / NB); for (let k = Math.floor(f0 / bin); k <= Math.ceil(f1 / bin); k++) v = Math.max(v, sp[k] || -140); }
        raw[b] = v; if (v > peak) peak = v;
      }
      this.peak = Math.max(peak, (this.peak || -60) - dt * 6);
      for (let b = 0; b < NB; b++) { const v = sp ? S.clamp((raw[b] - (this.peak - 42)) / 42, 0, 1) : 0; bands[b] = Math.max(v * v, bands[b] - dt * 2.4); }
      // LED bars: each voice of each chip follows a slice of the spectrum (FM/PSG the tonal range, PCM the low and high ends)
      for (const L of P.leds) {
        for (let i = 0; i < L.bars; i++) {
          const pos = L.kind === 'pcm' ? (i % 2 ? 0.75 + 0.25 * (i / L.bars) : 0.05 + 0.25 * (i / L.bars)) : 0.18 + 0.6 * ((i * 7 + L.seed * 3) % L.bars) / L.bars;
          const v = bands[Math.min(NB - 1, Math.floor(pos * NB))], segs = S.clamp(Math.floor(L.bh / (7 * W / 640)), 6, 18), on = Math.round(v * segs);
          const X = L.X + i * (L.bw + 3 * W / 640), sh = L.bh / segs;
          for (let k = 0; k < segs; k++) {
            const lit = k < on, y = L.top + L.bh - (k + 1) * sh, hue = k > segs * 0.8 ? 0 : k > segs * 0.6 ? 45 : L.hue;
            x.fillStyle = lit ? `hsl(${hue},95%,${55 + 10 * (k / segs)}%)` : `hsla(${hue},40%,25%,.45)`; x.fillRect(X, y + 1, L.bw, sh - 2);
          }
        }
      }
      // activity lights on the chips, and pulses running along the traces
      for (const c of P.chips) { const a = playing ? S.clamp(lvl * (c.cpu ? 4 : 7) * (0.6 + Math.random() * 0.8), 0, 1) : 0; x.beginPath(); x.arc(c.x + c.w - 7 * W / 640, c.y + 7 * W / 640, 3.2 * W / 640, 0, TAU); x.fillStyle = a > 0.25 ? `rgba(80,255,120,${0.4 + a * 0.6})` : '#0b2a12'; x.fill(); }
      if (playing && Math.random() < lvl * 6 && this.pulses.length < 26) this.pulses.push({ t: P.traces[Math.floor(Math.random() * P.traces.length)], u: 0, sp: 0.5 + Math.random() });
      this.pulses = this.pulses.filter(p => (p.u += dt * p.sp) < 1);
      // (only on bare board: the chips and the LED meter panels are cut out, so no pulse ever runs over them)
      const u = W / 640; x.save(); x.beginPath(); x.rect(0, 0, W, H);
      for (const c of P.chips) x.rect(c.x - 4 * u, c.y - 4 * u, c.w + 8 * u, c.h + 8 * u);
      for (const L of P.leds) x.rect(L.X - 10 * u, L.top - 10 * u, L.w + 20 * u, L.bh + 30 * u);
      x.clip('evenodd');
      for (const p of this.pulses) {
        const pts = p.t, seg = p.u * (pts.length - 1), i = Math.floor(seg), f = seg - i, a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)];
        const px = a[0] + (b[0] - a[0]) * f, py = a[1] + (b[1] - a[1]) * f, gr = x.createRadialGradient(px, py, 0, px, py, 7 * W / 640);
        gr.addColorStop(0, '#fff8c0'); gr.addColorStop(1, '#ffd23a00'); x.fillStyle = gr; x.fillRect(px - 8 * W / 640, py - 8 * W / 640, 16 * W / 640, 16 * W / 640);
      }
      x.restore();
      this.drawLcd(dt, sp);
    }
    // the display: title, time and a scrolling piano roll of the notes found in the sound
    drawLcd(dt, sp) {
      const cv = this.lcd, W = cv.width, H = cv.height; if (!W) return;
      const x = cv.getContext('2d'), top = H * 0.3, rh = H - top - H * 0.04, LO = 36, HI = 96, NN = HI - LO;
      if (!this.roll || this.roll.width !== W) { this.roll = S.newCanvas(W, Math.round(rh)); this.rollAcc = 0; }
      // scroll the roll
      const r = this.roll, rx = r.getContext('2d'), speed = W / 6;
      this.rollAcc += dt * speed; const sh = Math.floor(this.rollAcc); this.rollAcc -= sh;
      if (sh > 0) {
        rx.globalCompositeOperation = 'copy'; rx.drawImage(r, -sh, 0); rx.globalCompositeOperation = 'source-over';
        rx.fillStyle = '#04110f'; rx.fillRect(W - sh, 0, sh, r.height);
        for (let n = 0; n < NN; n++) if ((n + LO) % 12 === 0) { rx.fillStyle = '#0a2622'; rx.fillRect(W - sh, r.height - (n + 1) * r.height / NN, sh, 1); }
        if (sp && this.eng.playing && !this.eng.wait) {
          const bin = 48000 / 8192, mag = n => { const f = 440 * Math.pow(2, (n - 69) / 12), k = Math.round(f / bin); return Math.max(sp[k - 1] || -140, sp[k] || -140, sp[k + 1] || -140); };
          const m = []; for (let n = LO - 1; n <= HI + 1; n++) m.push(mag(n));
          const top_ = Math.max(...m), floor = Math.max(-88, top_ - 26);
          for (let i = 1; i <= NN; i++) {
            const v = m[i]; if (v < floor || v < m[i - 1] || v < m[i + 1]) continue;
            const note = LO + i - 1, hue = (note % 12) * 30, a = S.clamp((v - floor) / 18, 0.3, 1);
            rx.fillStyle = `hsla(${hue},95%,62%,${a})`; rx.fillRect(W - sh, r.height - (i) * r.height / NN, sh, Math.max(2, r.height / NN - 1));
          }
        }
      }
      // panel
      x.fillStyle = '#031210'; x.fillRect(0, 0, W, H);
      x.drawImage(r, 0, top);
      x.strokeStyle = '#1d5d55'; x.lineWidth = 1; x.strokeRect(0.5, top - 0.5, W - 1, rh + 1);
      const g = this.game, e = this.eng, f = s => `600 ${s}px "DSEG14 Classic", "DSEG7 Classic", "Courier New", monospace`;
      x.fillStyle = '#7dfbe6'; x.shadowColor = '#4ff7da'; x.shadowBlur = H * 0.03; x.textBaseline = 'middle';
      const title = g ? shortTitle(g).toUpperCase() : 'NO BOARD';
      x.textAlign = 'left'; x.font = `700 ${H * 0.1}px "Helvetica Neue", Arial, sans-serif`;
      // long titles scroll
      const tw = x.measureText(title).width, avail = W * 0.62;
      if (tw > avail) { this.tscroll = ((this.tscroll || 0) + dt * 40) % (tw + 60); x.save(); x.beginPath(); x.rect(W * 0.03, 0, avail, top); x.clip(); x.fillText(title + '   ·   ' + title, W * 0.03 - this.tscroll, H * 0.1); x.restore(); }
      else x.fillText(title, W * 0.03, H * 0.1);
      x.font = `600 ${H * 0.07}px "Helvetica Neue", Arial, sans-serif`; x.fillStyle = '#4fbfae';
      const stTxt = { loading: 'BOOTING BOARD…', playing: 'PLAYING', paused: 'PAUSED', ended: 'END', stopped: 'STOP', error: 'ERROR', reading: this.reading && this.reading.phase === 'install' ? `INSTALLING FROM CD ${Math.round(100 * (this.reading.done || 0) / (this.reading.total || 1))}%` : `READING SOUND ROM ${this.reading ? Math.round(100 * (this.reading.done || 0) / (this.reading.total || 1)) : 0}%`, empty: g ? 'READY' : 'INSERT BOARD' }[this.state] || '';
      const tl = this.tracks(), modeTxt = this.modeSel.value === 'tracks' ? (tl.length ? `TRACK ${String(this.trackIdx % tl.length + 1).padStart(2, '0')}/${String(tl.length).padStart(2, '0')}` : 'TRACKS') : this.modeSel.value === 'game' ? 'GAME' : 'ATTRACT';
      x.fillText(`${stTxt}${g && this.state !== 'reading' ? '  ·  ' + modeTxt : ''}`, W * 0.03, H * 0.2);
      x.textAlign = 'right'; x.font = f(H * 0.13); x.fillStyle = '#7dfbe6'; x.fillText(S.fmt(e.time), W * 0.97, H * 0.13);
      x.shadowBlur = 0;
      // buffer gauge: how much of the board's sound has been made
      if (g && e.total) { const fr = S.clamp(e.dur / e.total, 0, 1); x.fillStyle = '#0b3a34'; x.fillRect(W * 0.66, H * 0.22, W * 0.31, H * 0.025); x.fillStyle = '#3fe0c6'; x.fillRect(W * 0.66, H * 0.22, W * 0.31 * fr, H * 0.025); }
    }
    // transport for the bottom bar
    transport() { const e = this.eng; return { time: e.time, dur: e.total && !e.ended ? Math.max(e.dur, e.total) : e.dur, playing: e.playing && !e.wait }; }
    seekFrac(f) { const tr = this.transport(); this.eng.seek(f * tr.dur); }
  }
  S.stages = S.stages || {}; S.stages.arcade = ArcadeStage;

  // ---------------------------------------------------------------- shelves
  const stage = () => (S.app.mode === 'arcade' && S.app.stage instanceof ArcadeStage) ? S.app.stage : null;
  S.arcade = {
    FAM, ORDER, naomiCart, naomiUnit, naomiSetEl, frontCanvas, spineCanvas, marqueeCanvas, pcbCanvas, boxFront, boxSpine, cps3SetEl, ms32Set,
    async list() { try { return await window.api.arcadeList(); } catch (e) { S.toast(e.message); return []; } },
    async add(kind) {
      try {
        const r = await window.api.arcadeScan(kind); if (!r) return;
        S.toast(`Added ${r.added} game${r.added === 1 ? '' : 's'}${r.music ? ` (${r.music} from music sets)` : ''}${r.known ? `, ${r.known} already there` : ''}${r.skipped ? ` - ${r.skipped} left out (not in M1's database)` : ''}${r.unknownCount ? ` - ${r.unknownCount} file${r.unknownCount === 1 ? '' : 's'} not recognised` : ''}`);
        if (!$('#shelf').hidden) S.arcade.shelves();
      } catch (e) { S.toast('Could not add: ' + e.message); }
    },
    async shelves() {
      const sh = $('#shelf'), games = await S.arcade.list(), eng = await window.api.arcadeEngine().catch(() => null);
      // redrawing after a change keeps your place: the scroll position and the search
      const old = sh.hidden ? null : sh.querySelector('.arc-shelves'), keepTop = old ? old.scrollTop : 0, keepQ = old && sh.querySelector('.arc-search') ? sh.querySelector('.arc-search').value : '';
      { const st = await window.api.getSettings().catch(() => ({})); S.arcade.neoDefault = st.arcadeNeoDefault || 'mvs'; S.arcade.raised = st.arcadeRaised !== false; }
      const body = el('div', { class: 'shelf-body arc-shelves' });
      const tabs = el('div', { class: 'arc-tabs' });
      const close = () => { S.arcade.unpop(); sh.hidden = true; sh.replaceChildren(); window.removeEventListener('keydown', esc); };
      const esc = e => { if (e.key === 'Escape' && !sh.querySelector('.pv-ov') && $('#modal').hidden && !document.querySelector('.crop-ov, .crop')) close(); };
      window.addEventListener('keydown', esc);
      const q = el('input', { class: 'arc-search', placeholder: 'Search games…', value: keepQ, oninput: () => draw() });
      const top = el('div', { class: 'shelf-top' }, el('h2', {}, 'Arcade shelves'), tabs, el('div', { class: 'spacer' }), q,
        el('button', { onclick: () => S.arcade.add('files') }, 'Add ROMs…'), el('button', { onclick: () => S.arcade.add('folder') }, 'Add ROM folder…'),
        el('button', { title: 'Look through your ROM folders again: new sets are added and games whose file has gone are taken off', onclick: async e => {
          const b = e.currentTarget; b.disabled = true; b.textContent = 'Rescanning…';
          try { const r = await window.api.arcadeRescan(); S.toast(`Rescanned ${r.folders} folder${r.folders === 1 ? '' : 's'}: ${r.added} new${r.music ? `, ${r.music} music set${r.music === 1 ? '' : 's'} (DSF / GENH)` : ''}${r.removed ? `, ${r.removed} gone` : ''}${r.skipped ? `, ${r.skipped} left out (not in M1's database)` : ''}`); }
          catch (x) { S.toast(x.message); }
          S.arcade.shelves();
        } }, 'Rescan ROMs'),
        el('button', { title: 'Make photos of the boards taken at an angle flat and square-on, edge connector on the right (only the photos\' own pixels are moved; the originals are kept)', onclick: async () => {
          S.straighten.batch(await S.arcade.list(), { onDone: () => S.arcade.shelves() });
        } }, 'Straighten board photos'),
        el('button', { class: 'danger', onclick: async () => {
          if (!games.length) return;
          if (!confirm(`Remove ALL ${games.length} game${games.length === 1 ? '' : 's'} from the arcade shelves?\n(Your ROM files, artwork and photos are not touched, and Digi-Deck remembers each game's pictures and settings: add the same games again and they come back.)`)) return;
          try { await window.api.arcadeRemoveAll(); } catch (e) { S.toast(e.message); }
          S.arcade.shelves();
        } }, 'Clear shelf'),
        el('button', { onclick: close }, 'Close'));
      sh.replaceChildren(top, eng ? '' : el('div', { class: 'arc-noengine' }, 'The sound engine (MAME) was not found, so boards can be shelved but not played. Release builds include it; in Settings > Arcade you can point to a copy of MAME.'), body);
      sh.hidden = false;
      const draw = async () => {
        const t = q.value.trim().toLowerCase(), list = games.filter(g => !t || `${g.title} ${g.name} ${g.maker}`.toLowerCase().includes(t));
        body.replaceChildren(); tabs.replaceChildren();
        if (!games.length) { body.append(el('div', { class: 'shelf-empty' }, 'No boards yet. Add your MAME ROM sets (.zip) with "Add ROMs…" or "Add ROM folder…".', el('br'), el('small', {}, 'Neo Geo, PGM and Atomiswave games also need their BIOS set (neogeo.zip, pgm.zip, awbios.zip) in the same folder.'))); return; }
        for (const fam of ORDER) {
          const gs = list.filter(g => g.family === fam); if (!gs.length) continue;
          const F = FAM[fam], sec = el('section', { class: 'arc-shelf arc-' + F.shelf, id: 'arc-sec-' + fam });
          tabs.append(el('button', { class: 'arc-tab', onclick: () => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, F.label.replace('Arcade boards', 'Boards')));
          const lg = sysLogo({ family: fam }); sec.append(el('div', { class: 'shelf-label' }, lg ? el('img', { class: 'shelf-logo', src: `../../assets/arcade/logos/${lg}`, alt: F.label, title: F.label, draggable: 'false' }) : F.label, el('small', {}, `${gs.length} game${gs.length === 1 ? '' : 's'}`)));
          const row = el('div', { class: 'arc-row' }); sec.append(row); body.append(sec);
          const items = []; for (const g of gs) items.push(await S.arcade.item(g, close));
          row.append(...items);
          if (F.shelf === 'slots') stackOrder(row, items);
        }
      };
      await draw();
      if (keepTop) body.scrollTop = keepTop;
    },
    // one thing on a shelf
    async item(g, close) {
      const F = FAM[g.family] || FAM.regular, tip = `${shortTitle(g)}\n${g.maker || ''} ${g.year || ''}\n${soundChips(g).map(c => c.label).join(' · ')}${g.exists ? '' : '\n(ROM file missing)'}`;
      let it;
      if (F.shelf === 'slots') {
        const mq = el('canvas', { class: 'arc-mq' }); mq.width = 392; mq.height = 108; S.whenSeen(mq, () => marqueeCanvas(g, 392, 108).then(c => mq.getContext('2d').drawImage(c, 0, 0)));      // (drawn when it comes into view, like everything else on the shelves)
        const boardEdge = el('div', { class: 'arc-edge' });
        it = el('div', { class: 'arc-slotblock', title: tip }, mq, el('div', { class: 'arc-slotunit' }, el('i', { class: 'n l' }), boardEdge, el('i', { class: 'n r' })));
      } else if (isAes(g)) {
        // AES games are kept in their boxes, spine out
        const k = 0.95, w = BOX.d * k, h = BOX.h * k, c = S.lazyCanvas(w, h, () => boxSpine(g, Math.round(w * 2), Math.round(h * 2)));
        it = el('div', { class: 'arc-spine arc-aesbox', title: tip }, c);
      } else if (F.shelf === 'spines') {
        // MVS and PGM cartridges stand end-on, end label out
        const ck = CART[cartKind(g)];
        if (g.family === 'igs') {
          // IGS carts stand on end, end label out, the notched edge on the right
          const k = 0.85, h = ck.w * k, w = h * 208 / 1164, c = S.lazyCanvas(w, h, () => spineCanvas(g, Math.round(w * 2), Math.round(h * 2)));
          it = el('div', { class: 'arc-spine', title: tip }, c);
        } else {
          const k = 0.95, w = ck.d * k * 1.15, h = ck.w * k;
          const c = S.lazyCanvas(w, h, () => spineCanvas(g, Math.round(w * 2), Math.round(h * 2)));
          it = el('div', { class: 'arc-spine', title: tip }, c);
        }
      } else {
        const c = S.lazyCanvas(F.w, F.h, () => frontCanvas(g, F.w * 2, F.h * 2));
        it = el('div', { class: 'arc-upright', title: tip }, c);
      }
      it.classList.add('arc-item'); if (!g.exists) it.classList.add('missing');
      it.onclick = () => { S.arcade.unpop(); S.arcade.info(g, it, close); };
      it.oncontextmenu = e => { e.preventDefault(); S.arcade.unpop(); S.arcade.editGame(g); };
      it.onmouseenter = () => S.arcade.pop(g, it); it.onmouseleave = () => S.arcade.unpop();
      return it;
    },
    // hovering a game pulls out a larger, easy-to-read copy of what faces out (redrawn at the bigger size so text stays crisp):
    // the marquee over a board's slot, a cart's end label, an AES box's spine, a case's front
    async pop(g, it) {
      S.arcade.unpop(); const tok = ++S.arcade._popTok;
      const F = FAM[g.family] || FAM.regular, node = F.shelf === 'slots' ? it.querySelector('.arc-mq') : it.querySelector('canvas') || it;
      const r = node.getBoundingClientRect(); if (!r.width) return;
      const sc = F.shelf === 'slots' ? Math.min(3.2, (innerWidth - 40) / r.width) : Math.max(1.4, Math.min(2.8, (innerHeight - 120) / r.height));
      const pw = Math.round(r.width * sc), ph = Math.round(r.height * sc), Q = 2, W = pw * Q, H = ph * Q;
      let c;
      if (F.shelf === 'slots') c = await marqueeCanvas(g, W, H);
      else if (isAes(g)) c = await boxSpine(g, W, H);
      else if (F.shelf === 'spines') c = await spineCanvas(g, W, H);
      else c = await frontCanvas(g, W, H);
      if (tok !== S.arcade._popTok || !it.isConnected || !it.matches(':hover')) return;
      c.className = 'spine-pop'; c.style.width = pw + 'px'; c.style.height = ph + 'px'; c.style.zIndex = 60;      // above the shelf overlay
      const top = F.shelf === 'slots' ? Math.max(8, Math.min(innerHeight - ph - 8, r.top + r.height / 2 - ph / 2)) : Math.max(66, Math.min(r.bottom - ph, innerHeight - ph - 8));
      c.style.left = Math.max(4, Math.min(innerWidth - pw - 4, r.left + r.width / 2 - pw / 2)) + 'px'; c.style.top = top + 'px';
      document.body.append(c); S.arcade._pop = c;
    },
    unpop() { S.arcade._popTok = (S.arcade._popTok || 0) + 1; if (S.arcade._pop) { S.arcade._pop.remove(); S.arcade._pop = null; } },
    // clicking a game: a bigger look at it, with what it is and its music, and Play / Edit / Remove
    async info(g, it, closeShelf) {
      const sh = $('#shelf'), F = FAM[g.family] || FAM.regular;
      const close = () => { ov.remove(); window.removeEventListener('keydown', onKey, true); };
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
      const art = el('div', { class: 'pv-art free' });
      // the views: the thing itself, and the marquee / end label / box spine when it has one
      const views = [['Board', async (w, h) => { const st = stage(); return st ? st.boardImage(g, w, h) : isBoard(g) ? pcbCanvas(g, w, h) : frontCanvas(g, w, h); }, F.shelf === 'slots' ? F.plug : null]];
      if (isAes(g)) views[0] = ['Box', (w, h) => boxFront(g, w, h), BOX.w / BOX.h];
      else if (cartKind(g)) views[0] = ['Cartridge', (w, h) => cartCanvas(g, w, h), CART[cartKind(g)].w / CART[cartKind(g)].h];
      else if (F.shelf !== 'slots') views[0] = ['Front', (w, h) => frontCanvas(g, w, h), F.w / F.h];
      if (F.shelf === 'slots' || g.art.marquee) views.push(['Marquee', (w, h) => marqueeCanvas(g, w, h), 300 / 84]);
      if (cartKind(g) === 'mvs' || cartKind(g) === 'igs') views.push(['End label', async (w, h) => { const lab = await img(g.art.label); return lab ? fitted(lab, w, h) : spineCanvas(g, w, h); }, 4]);
      let vi = 0, tok = 0;
      const show = async () => {
        const t = ++tok, [, fn, asp0] = views[vi], asp = asp0 || 1.45;
        const maxW = Math.min(innerWidth * 0.52, 640), maxH = Math.min(innerHeight * 0.7, 560), w = Math.min(maxW, maxH * asp), h = w / asp;
        const c = await fn(Math.round(w * 2), Math.round(h * 2)); if (t !== tok) return;
        c.classList.add('pv-img'); c.style.width = Math.round(w) + 'px'; c.style.height = Math.round(h) + 'px'; art.replaceChildren(c);
        if (flip) flip.textContent = 'Show ' + views[(vi + 1) % views.length][0].toLowerCase();
      };
      const flip = views.length > 1 ? el('button', { onclick: () => { vi = (vi + 1) % views.length; show(); } }) : null;
      const chips = soundChips(g).map(c => c.label).join(' · ');
      const tracks = g.sound && g.sound.tracks ? g.sound.tracks.filter(t => t.kind !== 'jingle').length : 0;
      const what = isAes(g) ? 'Neo Geo AES cartridge' : cartKind(g) === 'mvs' ? 'Neo Geo MVS cartridge' : F.label.replace(/s$/, '');
      const ov = el('div', { class: 'pv-ov', onclick: e => { if (e.target === ov) close(); } },
        el('div', { class: 'pv-card' }, art,
          el('div', { class: 'pv-info' },
            el('h3', {}, shortTitle(g)), el('div', { class: 'pv-artist' }, [g.maker, g.year].filter(Boolean).join(' · ')),
            el('div', { class: 'note' }, [what, g.path ? g.path.split(/[\\/]/).pop() : g.name + '.zip', chips].filter(Boolean).join(' · ')),
            el('div', { class: 'note' }, tracks ? `${tracks} piece${tracks === 1 ? '' : 's'} of music` : g.sound ? 'Music list: ' + (g.sound.method === 'soundtest' ? 'from the sound test' : 'ready') : 'The music list is made the first time it is played'),
            g.exists ? null : el('div', { class: 'note', style: { color: '#ff8a7a' } }, 'The ROM file is missing: ' + (g.path || '')),
            el('div', { class: 'pv-btns' },
              el('button', { class: 'primary', disabled: !g.exists, onclick: () => { close(); S.arcade.take(g, it, closeShelf); } }, '▶  Plug in and play'),
              el('button', { onclick: () => { close(); S.arcade.editGame(g); } }, '✎  Edit info'),
              flip,
              el('button', { class: 'danger', onclick: async () => {
                if (!confirm(`Remove "${shortTitle(g)}" from the arcade shelves?\n(The ROM file is not touched.)`)) return;
                await window.api.arcadeRemove(g.name); close(); S.arcade.shelves();
              } }, 'Remove'),
              el('button', { onclick: close }, 'Close')))));
      window.addEventListener('keydown', onKey, true);
      sh.append(ov); show();
    },
    // taking it off the shelf, then plugging it into the side of the player
    async take(g, it, close) {
      const F = FAM[g.family] || FAM.regular, anim = !S.transit || S.transit.enabled();
      const r = it.getBoundingClientRect(), fly = el('div', { class: 'arc-fly' });
      document.body.append(fly);
      const pic = async (w, h) => { const st = stage(); return st ? st.boardImage(g, w, h) : (isBoard(g) ? pcbCanvas(g, w, h) : frontCanvas(g, w, h)); };
      const ease = 'cubic-bezier(.3,.7,.2,1)';
      if (anim) {
        if (F.shelf === 'slots') {
          // the board lies flat in its slot: it slides out toward you along the notches, then tips up to face you
          const unit = it.querySelector('.arc-slotunit').getBoundingClientRect(), bw = Math.max(unit.width * 1.25, 190), bh = bw / F.plug;
          const c = await pic(Math.round(bw * 2), Math.round(bh * 2)); fly.append(c);
          Object.assign(fly.style, { left: unit.left + unit.width / 2 - bw / 2 + 'px', top: unit.top + unit.height / 2 - bh / 2 + 'px', width: bw + 'px', height: bh + 'px', transformOrigin: '50% 0%' });
          it.querySelector('.arc-edge').style.opacity = '0';
          await fly.animate([
            { transform: `perspective(900px) translateY(${bh / 2}px) rotateX(88deg) translateY(${-bh}px)`, opacity: 0.9 },
            { transform: `perspective(900px) translateY(${bh / 2}px) rotateX(80deg) translateY(${-bh * 0.15}px)`, opacity: 1, offset: 0.45 },
            { transform: `perspective(900px) translateY(${bh * 0.2}px) rotateX(0deg) translateY(0px) scale(1.12)` }], { duration: 1300, easing: ease, fill: 'forwards' }).finished;
        } else if (isAes(g)) {
          // the box comes off the shelf, turns to face you, opens, and the cart lifts out of it
          fly.remove(); it.style.visibility = 'hidden';
          await S.arcade.boxOut(g, r);
        } else if (F.shelf === 'spines') {
          // pulled off the shelf toward you, turning to show its face
          const ck = CART[cartKind(g)], flat = false, h = flat ? r.width * 0.9 * ck.h / ck.w : r.height * 0.75, w = h * ck.w / ck.h, c = await cartCanvas(g, Math.round(w * 2), Math.round(h * 2)); fly.append(c);
          const rot = flat ? 'rotateX' : 'rotateY';
          Object.assign(fly.style, { left: r.left + r.width / 2 - w / 2 + 'px', top: (flat ? r.top + r.height / 2 - h / 2 : r.top) + 'px', width: w + 'px', height: h + 'px', transform: `perspective(900px) ${rot}(88deg)` });
          it.style.visibility = 'hidden';
          await fly.animate([{ transform: `perspective(900px) ${rot}(88deg) translateZ(0)` }, { transform: `perspective(900px) ${rot}(80deg) translateZ(120px)`, offset: 0.35 }, { transform: `perspective(900px) ${rot}(0deg) translateZ(160px) translateY(-30px)` }], { duration: 1000, easing: ease, fill: 'forwards' }).finished;
        } else {
          // lifted straight up off the shelf
          const c = g.family === 'ms32' ? await ms32Cart(g, Math.round(r.width * 2), Math.round(r.height * 2)) : g.family === 'cps3' ? await cps3Cart(g, Math.round(r.width * 2), Math.round(r.height * 2)) : cartKind(g) ? await cartCanvas(g, Math.round(r.width * 2), Math.round(r.height * 2)) : await pic(Math.round(r.width * 2), Math.round(r.height * 2)); fly.append(c);
          Object.assign(fly.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
          it.style.visibility = 'hidden';
          await fly.animate([{ transform: 'translateY(0) scale(1)', filter: 'drop-shadow(0 0 0 #000)' }, { transform: 'translateY(-60px) scale(1.12)', filter: 'drop-shadow(0 30px 24px #000c)' }], { duration: 750, easing: ease, fill: 'forwards' }).finished;
        }
        if (fly.isConnected) await fly.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).finished;
      }
      fly.remove(); close(); document.querySelectorAll('.arc-fly3d').forEach(e => e.remove());
      const st = stage(); if (!st) { fly.remove(); return; }
      // switch to the player: the board comes in from the left and slides into the side slot
      st.eng.stop();
      const dest = st.plugRect(g), host = st.host.getBoundingClientRect();
      if (anim) {
        st.board.hidden = true; st.hint.hidden = true;
        const f2 = el('div', { class: 'arc-board arc-plugging fam-' + g.family }), c = await st.boardImage(g, Math.round(dest.width * 1.5), Math.round(dest.height * 1.5)); f2.append(c);
        const d2 = f2.querySelector('.arc-disc'); if (d2) d2.classList.add('spin');
        Object.assign(f2.style, { left: dest.left + 'px', top: dest.top + 'px', width: dest.width + 'px', height: dest.height + 'px' });
        st.root.insertBefore(f2, st.player);
        const from = -(dest.left + dest.width + 40);
        await f2.animate([{ transform: `translateX(${from}px) translateY(-24px) rotate(-3deg)` }, { transform: `translateX(${-dest.width * 0.18}px) translateY(0) rotate(0)`, offset: 0.7 }, { transform: 'translateX(0)' }], { duration: 1150, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'forwards' }).finished;
        st.player.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(-1px)' }, { transform: 'translateX(0)' }], { duration: 220 });
        f2.remove(); void host;
      }
      await st.plug(g);
    },
    // ---- the AES box in 3D (a full-screen layer with perspective)
    async boxLayer(g) {
      const layer = el('div', { class: 'arc-fly3d' }); document.body.append(layer);
      const k = Math.min(window.innerHeight * 0.62 / BOX.h, window.innerWidth * 0.3 / BOX.w), b = await aesBox3D(g, k);
      Object.assign(b.root.style, { left: window.innerWidth / 2 + 'px', top: window.innerHeight * 0.48 + 'px' });
      layer.append(b.root); return { layer, b };
    },
    // off the shelf: from the spine on the shelf to the box facing you, open, cart up and out
    async boxOut(g, r) {
      const { layer, b } = await S.arcade.boxLayer(g), cx = window.innerWidth / 2, cy = window.innerHeight * 0.48, s0 = r.height / b.H;
      const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy, ease = 'cubic-bezier(.3,.7,.2,1)';
      await b.root.animate([
        { transform: `translate(${dx}px,${dy}px) scale(${s0}) rotateY(90deg)` },
        { transform: `translate(${dx}px,${dy + 10}px) scale(${s0 * 1.1}) translateZ(${b.D * 2}px) rotateY(90deg)`, offset: 0.3 },
        { transform: 'translate(0,0) scale(1) rotateY(0deg)' }], { duration: 1100, easing: ease, fill: 'forwards' }).finished;
      await b.lid.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-172deg)' }], { duration: 750, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished;
      await b.root.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${b.W * 0.5}px,0) scale(1)` }], { duration: 350, easing: ease, fill: 'forwards' }).finished;
      await b.cartEl.animate([{ transform: 'translateZ(0) translateY(0)' }, { transform: `translateZ(${b.D * 3}px) translateY(${-b.H * 0.12}px)` }], { duration: 650, easing: ease, fill: 'forwards' }).finished;
      await layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }).finished;
      layer.remove();
    },
    // back again: out of the slot, then (AES) into the open box, which closes and goes back toward the shelves
    async putBack(st, g) {
      const r = st.plugRect(g), ease = 'cubic-bezier(.4,0,.2,1)';
      const f2 = el('div', { class: 'arc-board arc-plugging fam-' + g.family }); f2.append(await st.boardImage(g, Math.round(r.width * 1.5), Math.round(r.height * 1.5)));
      Object.assign(f2.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      st.root.insertBefore(f2, st.player); st.board.hidden = true;
      await f2.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-r.width * 0.35}px)`, offset: 0.4 }, { transform: `translateX(${-(r.left + r.width + 60)}px) translateY(-20px) rotate(-3deg)` }], { duration: 900, easing: ease, fill: 'forwards' }).finished;
      f2.remove();
      const lib = document.getElementById('btnLibrary').getBoundingClientRect();
      if (isAes(g)) {
        const { layer, b } = await S.arcade.boxLayer(g), cx = window.innerWidth / 2, cy = window.innerHeight * 0.48;
        b.lid.style.transform = 'rotateY(-172deg)'; b.root.style.transform = `translate(${b.W * 0.5}px,0)`; b.cartEl.style.transform = `translateZ(${b.D * 3}px) translateY(${-b.H * 0.12}px)`;
        await layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: 'forwards' }).finished;
        await b.cartEl.animate([{ transform: b.cartEl.style.transform }, { transform: 'translateZ(0) translateY(0)' }], { duration: 650, easing: ease, fill: 'forwards' }).finished;
        await b.root.animate([{ transform: b.root.style.transform }, { transform: 'translate(0,0)' }], { duration: 350, easing: ease, fill: 'forwards' }).finished;
        await b.lid.animate([{ transform: 'rotateY(-172deg)' }, { transform: 'rotateY(0deg)' }], { duration: 700, easing: ease, fill: 'forwards' }).finished;
        const s1 = 40 / b.H, dx = lib.left + lib.width / 2 - cx, dy = lib.top + lib.height / 2 - cy;
        await b.root.animate([{ transform: 'translate(0,0) scale(1) rotateY(0deg)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(${s1}) rotateY(90deg)`, opacity: 0.2 }], { duration: 900, easing: ease, fill: 'forwards' }).finished;
        layer.remove();
      } else {
        // a board or cartridge just goes back toward the shelves
        const fly = el('div', { class: 'arc-fly' }), w = Math.min(window.innerWidth * 0.3, 360), h = w / plugAspect(g) * (cartKind(g) ? 1 : 1);
        fly.append(await st.boardImage(g, Math.round(w * 2), Math.round(h * 2)));
        const cx = window.innerWidth / 2 - w / 2, cy = window.innerHeight / 2 - h / 2;
        Object.assign(fly.style, { left: cx + 'px', top: cy + 'px', width: w + 'px', height: h + 'px' }); document.body.append(fly);
        await fly.animate([{ transform: 'translateX(-60vw) rotate(-4deg)', opacity: 0 }, { transform: 'translateX(0) rotate(0)', opacity: 1 }], { duration: 450, easing: ease, fill: 'forwards' }).finished;
        await fly.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${lib.left + lib.width / 2 - cx - w / 2}px,${lib.top + lib.height / 2 - cy - h / 2}px) scale(0.08)`, opacity: 0.3 }], { duration: 800, easing: ease, fill: 'forwards' }).finished;
        fly.remove();
      }
    },
    // right-click a board: its pictures and options
    // Edit info: the game's name, every picture it wears (with Choose / Adjust / Clear, and the guide for the shape it is drawn
    // at), and how it is shown. Nothing changes until Save.
    async editGame(g) {
      const F = FAM[g.family] || FAM.regular, pending = {}; let title = g.title, pcbOrig;
      const cur = k => (k in pending ? pending[k] : g.art[k]) || null;
      const own = k => k in pending ? !!pending[k] : (g.art.own || []).includes(k);
      const g2 = () => { const art = { ...g.art }; for (const [k, v] of Object.entries(pending)) art[k] = v; return { ...g, title, art }; };
      const aes = () => g.family === 'neogeo' && (cur('variant') || S.arcade.neoDefault || 'mvs') === 'aes';
      const slots = () => {
        const out = [];
        if (isBoard(g)) out.push(['pcb', 'Board photo']);
        if (g.family === 'neogeo') { out.push(['label', aes() ? 'AES cart label' : 'MVS end label']); if (aes()) out.push(['cover', 'AES box art']); }
        else if (g.family === 'igs') out.push(['label', 'End label']);
        else if (!isBoard(g)) out.push(['label', 'Cart label']);
        if (g.family === 'cps3') out.push(['disc', 'CD (disc art)']);
        if (g.family === 'naomi' && g.gdrom) out.push(['disc', 'GD-ROM (disc art)']);
        out.push(['marquee', 'Marquee']);
        return out;
      };
      // the shape and guide each picture is drawn with
      const labelAspect = async () => {
        const x = g2(); LABEL_ASPECT = null; const k = cartKind(x);
        if (k === 'mvs' || k === 'igs') await spineCanvas(x, 120, 400); else if (k) await cartCanvas(x, 400, 300); else await frontCanvas(x, 400, 300);
        return LABEL_ASPECT || 1.4;
      };
      const shapeFor = async (k, src) => {
        if (k === 'marquee') return { aspect: 392 / 108 };
        if (k === 'pcb') return { aspect: F.plug || 1.45, guide: { boxes: [[0.9, 0.3, 1, 0.7, 'edge →']] } };
        if (k === 'disc') return { aspect: 1, guide: { circle: 0.99, hole: 0.2 } };
        if (k === 'cover') {
          // a wraparound scan is cut back | spine | front at the real box's widths, so the guide shows exactly where each falls
          const im = await img(src), T = 2 * BOX.w + BOX.d, a = BOX.w / T, b = (BOX.w + BOX.d) / T;
          if (boxWrap(im)) return { aspect: T / BOX.h, guide: { boxes: [[0, 0, a, 1, 'back'], [a, 0, b, 1, 'spine'], [b, 0, 1, 1, 'front']] } };
          return { aspect: (BOX.w * 0.88) / (BOX.h * 0.976), guide: { boxes: [[0, 0, 1, 1, 'front only · the spine is drawn by the app']] } };
        }
        // CPS-3 cart: the label is 93 % x 78 % of the cart (118.6 x 58.6 mm); the bottom 18 % is under the CAPCOM / CP III strip
        if (k === 'label' && g2().family === 'naomi') return { aspect: (NAOMI_LABEL.w * NAOMI_BODY.w * NAOMI_CART.w) / (NAOMI_LABEL.h * NAOMI_BODY.h * NAOMI_CART.h) };
        if (k === 'label' && g2().family === 'cps3') return { aspect: (0.93 * 118.6) / (0.78 * 58.6), guide: { boxes: [[0, 0.82, 1, 1, 'covered by the CAPCOM / CP III strip', true]] } };
        return { aspect: await labelAspect() };
      };
      const preview = el('div', { class: 'arc-ed-pv' });
      const drawPreview = async () => {
        const x = g2(), k = cartKind(x), W = 420, H = 320; let c;
        try {
          if (isAes(x)) c = await boxFront(x, W, Math.round(W * BOX.h / BOX.w));
          else if (k) c = await cartCanvas(x, W, Math.round(W / (CART[k].w / CART[k].h)));
          else if (isBoard(x)) { const st = stage(); c = st ? await st.boardImage(x, W, Math.round(W / (F.plug || 1.45))) : await pcbCanvas(x, W, Math.round(W / 1.45)); }
          else c = await frontCanvas(x, W, H);
        } catch { c = null; }
        const m = await playerMarquee(x, 392, 108);
        preview.replaceChildren(...[c, m].filter(Boolean));
      };
      const slotsEl = el('div', { class: 'slots arc-ed-slots' });
      const renderSlots = () => { renderSlots0(); const ks = slots(); [...slotsEl.children].forEach((n, i) => ks[i] && S.webImage.dropTarget(n, f => { pending[ks[i][0]] = f; changed(); })); };
      const renderSlots0 = () => slotsEl.replaceChildren(...slots().map(([k, name]) => {
        const p = cur(k), pv = el('div', { class: 'pv' });
        if (p) pv.append(el('img', { src: S.fileUrl(p) })); else pv.textContent = 'drawn by the app';
        return el('div', { class: 'slot' }, el('b', {}, name), pv, el('small', { class: 'note' }, !p ? '' : own(k) ? 'your picture' : 'found automatically'),
          el('div', { class: 'sb' },
            el('button', { onclick: async () => { const f = await window.api.pickImage(); if (f) { pending[k] = f; changed(); } } }, 'Choose…'),
            el('button', { title: 'Search the web for this picture, or paste its web address', onclick: async () => { const f = await S.webImage.pick(`${g.title || g.name} arcade ${String(name).toLowerCase()}`, { title: `${name} - from the web`, game: g.title || g.name, platform: 'Arcade' }); if (f) { pending[k] = f; changed(); } } }, 'Web…'),
            k === 'pcb' && p ? el('button', { title: 'Make a photo taken at an angle flat and square-on, the edge connector on the right', onclick: async () => {
              const from = (pcbOrig !== undefined ? pcbOrig : g.pcbOrig) || p, r = await S.straighten.editor(from); if (!r) return;
              try { pending.pcb = await window.api.artSaveData(r.canvas.toDataURL('image/jpeg', 0.93), `${g.name}-pcb-straight`, 'arcade'); pcbOrig = from; changed(); } catch (e) { S.toast('Could not save the image: ' + e.message); }
            } }, 'Straighten…') : null,
            p ? el('button', { title: 'Move / zoom / re-crop it to the shape it is drawn at', onclick: async () => {
              const sh = await shapeFor(k, p);
              const out = await S.cropImage(p, { title: `Adjust – ${name}`, aspect: String(sh.aspect), guide: sh.guide || null });
              if (!out) return;
              try { pending[k] = await window.api.artSaveData(out, `${g.name}-${k}`, 'arcade'); changed(); } catch (e) { S.toast('Could not save the image: ' + e.message); }
            } }, 'Adjust…') : null,
            own(k) ? el('button', { onclick: () => { pending[k] = null; changed(); } }, 'Clear') : null));
      }));
      const changed = () => { renderSlots(); drawPreview(); };
      // how it is shown
      const opts = [];
      const opt = (label, key, choices, value, toStore = v => v) => { const sel = el('select', { onchange: () => { pending[key] = toStore(sel.value); changed(); if (key === 'variant') { renderSlots(); } } }, ...choices.map(([v, t]) => el('option', { value: v }, t))); sel.value = value; opts.push(el('label', {}, label + ' ', sel)); };
      if (isBoard(g)) opt('Board photo', 'pcbRot', [[0, 'As it is'], [90, 'Turned right'], [180, 'Upside down'], [270, 'Turned left']], String(+g.art.pcbRot || 0), v => +v || null);
      if (g.family === 'neogeo') {
        opt('Shown as', 'variant', [['mvs', 'MVS cartridge (arcade)'], ['aes', 'AES cartridge in its box (home)']], isAes(g) ? 'aes' : 'mvs');
        opt('MVS cart colour', 'shell', MVS_SHELL_NAMES, g.art.shell || 'black', v => v === 'black' ? null : v);
      }
      if (g.family === 'pgm2') opt('Cart colour', 'shell', [['red', 'Red'], ['blue', 'Blue']], g.art.shell === 'blue' ? 'blue' : 'red', v => v === 'blue' ? 'blue' : null);
      if (g.family === 'atomiswave') opt('Cart colour', 'shell', [['solid', 'Solid red'], ['clear', 'See-through red']], g.art.shell === 'clear' ? 'clear' : 'solid', v => v === 'clear' ? 'clear' : null);
      if (g.family === 'cps2') opt('Case colour', 'shell', [['green', 'Green'], ['blue', 'Blue']], cps2Colour(g));
      const name = el('input', { value: g.title, style: { width: '100%' }, oninput: () => { title = name.value; drawPreview(); } });
      const body = [
        el('div', { class: 'arc-ed' },
          el('div', { class: 'arc-ed-left' }, preview),
          el('div', { class: 'arc-ed-right' },
            el('label', { class: 'note', style: { display: 'flex', flexDirection: 'column', gap: '3px' } }, 'Name', name),
            el('div', { class: 'note' }, [g.path ? g.path.split(/[\\/]/).pop() : g.name + '.zip', g.mameTitle && g.mameTitle !== g.title ? `MAME: ${g.mameTitle}` : '', g.maker, g.year, F.label.replace(/s$/, '')].filter(Boolean).join(' · ')),
            el('div', { class: 'note' }, g.path || ''),
            ...opts)),
        el('h4', {}, 'Artwork'), slotsEl,
        el('p', { class: 'note' }, 'Pictures you choose are copied into Digi-Deck\'s own arcade artwork folder. Adjust crops a picture to the exact shape it is drawn at. Pictures found automatically come from the folders in Settings > Arcade.')];
      changed();
      const dlg = S.modal(`Edit info – ${shortTitle(g)}`, body, [
        el('button', { class: 'danger', onclick: async () => { if (!confirm(`Remove "${shortTitle(g)}" from the arcade shelves?\n(The ROM file is not touched.)`)) return; await window.api.arcadeRemove(g.name); dlg.close(); S.arcade.shelves(); } }, 'Remove'),
        el('button', { onclick: () => dlg.close() }, 'Cancel'),
        el('button', { class: 'primary', onclick: async () => {
          try {
            const changes = { art: pending }; if (title !== g.title) changes.title = title;
            if (pcbOrig !== undefined) changes.pcbOrig = pcbOrig;
            await window.api.arcadeUpdate(g.name, changes);
            dlg.close(); S.toast('Saved');
            if (!$('#shelf').hidden) await S.arcade.shelves();
            const st = stage(); if (st && st.game && st.game.name === g.name) { const fresh = (await S.arcade.list()).find(x => x.name === g.name) || await window.api.arcadeGame(g.name); if (fresh) { st.game = { ...st.game, ...fresh, versions: st.game.versions, versionKey: st.game.versionKey, versionChosen: st.game.versionChosen }; st.drawMarquee(st.game); const r = st.plugRect(st.game), c = await st.boardImage(st.game, Math.round(r.width * 1.5), Math.round(r.height * 1.5)); st.board.replaceChildren(c); st.placeBoard(); st.renderInfo(); } }
          } catch (e) { S.toast('Could not save: ' + e.message); }
        } }, 'Save')], { noEsc: true });
    },
    // the Arcade section in Settings
    settingsSection(st) {
      const art = el('input', { value: st.arcadeArtDir || '', placeholder: 'No artwork folder', readOnly: true });
      const mame = el('input', { value: st.mamePath || '', placeholder: 'Bundled MAME', readOnly: true });
      const info = el('span', { class: 'note' }, '…');
      // Neo Geo MVS cartridge labels from Jamma Nation X, saved by MAME set name into labels/ of the artwork folder
      const mvsNote = el('div', { class: 'note' }, `Downloads the MVS cartridge label scans from Jamma Nation X (about 150) into the "labels" folder of ${st.arcadeArtDir ? 'your artwork folder' : "the app's own artwork folder"}, named for MAME, so the Neo Geo carts on the shelf and in the player wear them. Labels already there are skipped.`);
      let busy = false;
      const mvsBtn = el('button', { onclick: async () => {
        if (busy) { window.api.arcadeMvsCancel(); mvsBtn.textContent = 'Stopping…'; return; }
        busy = true; mvsBtn.textContent = 'Stop downloading';
        try {
          const r = await window.api.arcadeMvsLabels();
          mvsNote.textContent = `${r.cancelled ? 'Stopped. ' : ''}Saved ${r.saved} label${r.saved === 1 ? '' : 's'}${r.skipped ? `, ${r.skipped} already there` : ''}${r.failed.length ? `, ${r.failed.length} failed` : ''}${r.unmatched.length ? `. ${r.unmatched.length} couldn't be matched to a MAME set and are in labels/_unmatched to rename by hand` : ''}. Folder: ${r.folder}`;
          if (!$('#shelf').hidden) S.arcade.shelves();
        } catch (e) { mvsNote.textContent = 'Download failed: ' + e.message; }
        busy = false; mvsBtn.textContent = 'Download Neo Geo MVS labels';
      } }, 'Download Neo Geo MVS labels');
      window.api.onMvsProgress && !S.arcade._mvsHooked && (S.arcade._mvsHooked = true, window.api.onMvsProgress(p => { const n = document.querySelector('.arc-mvs-note'); if (n && p.total) n.textContent = p.done < p.total ? `Downloading ${p.done + 1} of ${p.total}: ${p.name}…` : n.textContent; }));
      mvsNote.classList.add('arc-mvs-note');
      window.api.arcadeEngine(true).then(e => { info.textContent = e ? `Sound engine: MAME ${e.version}${e.bundled ? ' (bundled)' : ''}` : 'Sound engine: MAME not found'; }).catch(() => { info.textContent = ''; });
      const neo = el('select', { onchange: async () => { S.arcade.neoDefault = neo.value; await window.api.setSettings({ arcadeNeoDefault: neo.value }); } }, el('option', { value: 'mvs' }, 'MVS cartridges (arcade)'), el('option', { value: 'aes' }, 'AES cartridges in their boxes (home)'));
      neo.value = st.arcadeNeoDefault || 'mvs';
      const all = el('input', { type: 'checkbox', checked: st.arcadeAllGames !== true, onchange: async () => { await window.api.setSettings({ arcadeAllGames: !all.checked }); if (!$('#shelf').hidden) S.arcade.shelves(); } });
      const keep = el('input', { type: 'checkbox', checked: st.arcadeKeepCache === true, onchange: async () => { await window.api.setSettings({ arcadeKeepCache: keep.checked }); } });
      const dsf = el('input', { value: st.dsfDir || '', placeholder: 'No DSF folder', readOnly: true });
      // pictures from a folder or zip in any layout, matched by set name / parent / title: board photos, marquees, cart labels
      const artRow = (art, name, what) => {
        const note = el('div', { class: 'note' }, what);
        const stat = r => { if (r) note.textContent = `${r.pictures} picture${r.pictures === 1 ? '' : 's'} in ${r.src}; ${r.matched} of the ${r.games} games on the shelves matched. Games added later find theirs too.`; };
        window.api.arcadeBoardPhotoStats(art).then(stat).catch(() => {});
        const pick = kind => async () => { note.textContent = 'Looking through the pictures…'; try { const r = await window.api.arcadeBoardPhotos(kind, art); if (r) stat(r); else { note.textContent = what; window.api.arcadeBoardPhotoStats(art).then(stat); } if (!$('#shelf').hidden) S.arcade.shelves(); } catch (e) { note.textContent = 'Couldn\'t read them: ' + e.message; } };
        return [el('label', {}, name, el('button', { onclick: pick('folder') }, 'Folder…'), el('button', { onclick: pick('zip') }, 'Zip…'), el('button', { onclick: async () => { await window.api.arcadeClearBoardPhotos(art); note.textContent = what; if (!$('#shelf').hidden) S.arcade.shelves(); } }, 'Clear')), note];
      };
      const artRows = [...artRow('pcb', 'Board photos', 'Photos of the real boards. Used for the board on the shelf and in the player.'),
        ...artRow('marquee', 'Marquees', 'Shown across the top of the player for boards and cases.'),
        ...artRow('label', 'Cart labels', 'Neo Geo MVS and IGS PGM end labels (also shown across the top of the player when the cart is plugged in). An MVS cart only uses a label named for its set, never one marked AES.'),
        ...artRow('cover', 'Box art', 'Neo Geo AES boxes (and other boxed games): the set name first, then the game\'s name. A scan of the whole wrap (back, spine and front) goes right round the box.'),
        el('div', { class: 'note' }, 'Each is a folder or zip in any layout: pictures are matched to games by set name (the file or folder name), the parent set or the title.')];
      const raised = el('input', { type: 'checkbox', checked: st.arcadeRaised !== false, onchange: async () => { S.arcade.raised = raised.checked; await window.api.setSettings({ arcadeRaised: raised.checked }); if (!$('#shelf').hidden) S.arcade.shelves(); } });
      // build every track list in one go (IGS PGM, CPS-3 and taught games): leave it running, it takes a few minutes a game
      const buildNote = el('div', { class: 'note arc-build-note' }, 'Walks the sound test of every game on the shelves that needs it (IGS PGM, CPS-3, and games whose sound test you taught) and keeps the numbers that are music. A few minutes a game; nothing is recorded.');
      let building = false;
      const buildBtn = el('button', { onclick: async () => {
        if (building) { window.api.arcadeBuildStop(); buildBtn.textContent = 'Stopping…'; return; }
        building = true; buildBtn.textContent = 'Stop making track lists';
        if (!S.arcade._buildHooked) { S.arcade._buildHooked = true; window.api.onArcadeBuildProgress(p => { const n = document.querySelector('.arc-build-note'); if (n) n.textContent = `Game ${p.i + 1} of ${p.n}: ${p.title} - ${p.phase === 'install' ? 'copying from CD' : p.phase === 2 ? 'listening to the music' : 'walking the sound test'} (${p.done || 0} of ${p.total || 0})`; }); }
        try { const r = await window.api.arcadeBuildAll(); buildNote.textContent = `${r.cancelled ? 'Stopped. ' : ''}Made ${r.made.length} track list${r.made.length === 1 ? '' : 's'} of ${r.total}${r.failed.length ? `; no music found for ${r.failed.length}` : ''}. Use "Export track lists" to save them all.`; }
        catch (e) { buildNote.textContent = 'Stopped: ' + e.message; }
        building = false; buildBtn.textContent = 'Make all track lists';
      } }, 'Make all track lists');
      const exp = el('button', { onclick: async () => { const r = await window.api.arcadeExportSoundTests(); if (!r) return; S.toast(r.n ? `Saved the track lists of ${r.n} game${r.n === 1 ? '' : 's'} to ${r.file}` : 'No track lists made yet'); } }, 'Export track lists…');
      return el('div', { class: 'arc-settings' },
        el('label', {}, all, ' Only games in M1\'s database (the arcade music player\'s list of documented games, with named tracks)'),
        el('label', {}, keep, ' Keep what is played (a sound cache, about 10 MB a minute; off: the music is made again each time and nothing is stored)'),
        el('label', {}, 'DSF sets folder', dsf, el('button', { onclick: async () => { const p = await window.api.pickFolder(); if (p) { dsf.value = p; await window.api.setSettings({ dsfDir: p }); } } }, 'Choose…'), el('button', { onclick: async () => { dsf.value = ''; await window.api.setSettings({ dsfDir: '' }); } }, 'Clear')),
        el('div', { class: 'note' }, 'Atomiswave / NAOMI music rips (.dsf). Name each zip or folder after the game\'s MAME set or title ("dolphin.zip", "Dolphin Blue.zip") and its tracks are used. A set can also be opened for one game from its panel.'),
        buildBtn, buildNote, exp, el('div', { class: 'note' }, 'Sound test lists are the track numbers Digi-Deck found by walking a game\'s own sound test. Send the exported file in and they can be built into Digi-Deck, so nobody has to make them again.'),
        ...artRows, el('label', {}, raised, ' Raised parts on board photos (chips, sockets and connectors stand up off the board, with shadows)'),
        el('label', {}, 'Neo Geo games are ', neo, el('span', { class: 'note' }, '(right-click a game on the shelf to change just that one)')),
        el('label', {}, 'Artwork folder', art, el('button', { onclick: async () => { const p = await window.api.pickFolder(); if (p) { art.value = p; await window.api.setSettings({ arcadeArtDir: p }); } } }, 'Choose…'), el('button', { onclick: async () => { art.value = ''; await window.api.setSettings({ arcadeArtDir: '' }); } }, 'Clear')),
        el('label', {}, 'MAME program', mame, el('button', { onclick: async () => { const p = await window.api.pickMame(); if (p) { mame.value = p; await window.api.setSettings({ mamePath: p }); window.api.arcadeEngine(true).then(e => { info.textContent = e ? `Sound engine: MAME ${e.version}` : 'That program did not answer as MAME'; }); } } }, 'Choose…'), el('button', { onclick: async () => { mame.value = ''; await window.api.setSettings({ mamePath: '' }); } }, 'Use bundled')),
        info, mvsBtn, mvsNote, el('button', { onclick: async () => { const n = await window.api.arcadeClearCache(); S.toast(`Removed ${n} cached recording${n === 1 ? '' : 's'}`); } }, 'Clear the sound cache'));
    }
  };
})(window.S);
