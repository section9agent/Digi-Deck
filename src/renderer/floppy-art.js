// The floppy (MIDI) deck's artwork, all drawn in code at a fixed number of pixels per millimetre:
//  - the 3.5" HD disk (90 x 94 x 3.3 mm): label side, metal shutter that slides open, write-protect and HD holes, the
//    chamfered corner, the recessed label area with the user's label or a hand-written sticker; any shell colour.
//  - an open 3.5" drive seen from above with its top cover off: zinc-plated steel chassis with the main board showing through
//    its cut-outs, the spindle motor, the head carriage on its guide rod driven by a stepper motor and lead screw, the
//    disk holder with its side rails, eject springs and shutter lever, the sensors and switches, and the bezel and eject button.
// Coordinates are millimetres: the drive is 102 wide and 146 deep (back edge y = 0, bezel front y = 146), the disk is drawn
// label side up with its shutter edge at the top, as it goes into the drive.
(function (S) {
  const Q = 10;                                         // canvas pixels per millimetre
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };

  // ---- geometry shared with the stage
  const G = {
    Q, DW: 102, DD: 146, BEZ: 134,                          // chassis depth to the bezel (the bezel is 134..146)
    DISK: { w: 90, h: 94, t: 3.3 },
    SEAT: { x: 6, y: 36 },                                  // where the disk sits when it's in (its top-left corner)
    HUBD: { x: 45, y: 47 },                                 // the hub centre on the disk
    // (measured off the 3D model's disk - floppy-model.js)
    SLOT: { x: 38.7, y: 5, w: 12.6, h: 23.7 },              // head window in the shell (label side), over the hub's radius
    SHUT: { x: 10.2, w: 48.3, h: 30.5, win: { x: 28.5, y: 5, w: 12.6, h: 23.7 }, travel: 10.3 },   // shutter (open position) and its window
    TRACK0: 39.5, TPI: 0.1875, TRACKS: 80,                  // head radius at track 0 and the track pitch (135 tpi)
    ROTOR: 17,
    PIVOT: { x: 93, y: 24 }, LEVER: 25, LEVER_REST: -1.15, LEVER_OPEN: -0.62
  };
  G.HUB = { x: G.SEAT.x + G.HUBD.x, y: G.SEAT.y + G.HUBD.y };
  G.SCREWX = G.HUB.x - 15 + 40.5; G.RODX = G.HUB.x - 15 + 3;
  G.headY = tr => G.HUB.y - (G.TRACK0 - tr * G.TPI);         // the head's y for a track (in drive mm)

  // ---- colours a disk can be
  const COLORS = [
    { id: 'black', name: 'Black', c: '#1a1b1d' }, { id: 'charcoal', name: 'Charcoal', c: '#34363a' }, { id: 'grey', name: 'Grey', c: '#7d8086' },
    { id: 'white', name: 'White', c: '#e9e7e1' }, { id: 'beige', name: 'Beige', c: '#d8ccb2' }, { id: 'red', name: 'Red', c: '#b3161c' },
    { id: 'orange', name: 'Orange', c: '#e0661b' }, { id: 'yellow', name: 'Yellow', c: '#e9c41f' }, { id: 'green', name: 'Green', c: '#1f8a3c' },
    { id: 'teal', name: 'Teal', c: '#13878a' }, { id: 'blue', name: 'Blue', c: '#1d4fb0' }, { id: 'navy', name: 'Navy', c: '#1a2652' },
    { id: 'purple', name: 'Purple', c: '#5b2a8c' }, { id: 'pink', name: 'Pink', c: '#e0559a' },
    { id: 'amiga', name: 'Amiga blue', c: '#4c4f9c' }, { id: 'forest', name: 'Dark green', c: '#25502a' }
  ];
  COLORS.forEach(c => { c.hex = c.c; });
  const colorOf = a => {
    if (a && /^#[0-9a-f]{6}$/i.test(a.color || '')) return { id: a.color, name: 'custom colour', c: a.color, hex: a.color };
    const id = a && a.color && COLORS.find(c => c.id === a.color) ? a.color : COLORS[hash(a ? `${a.title || ''}|${a.artist || ''}` : 'x') % COLORS.length].id;
    return COLORS.find(c => c.id === id);
  };
  const shade = (hex, k) => {                           // k < 0 darker, > 0 lighter
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  };
  const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };

  // fine speckle for moulded plastic / brushed metal
  function speckle(x, w, h, n, alpha, seed, light = true) {
    const r = rng(seed); x.save();
    for (let i = 0; i < n; i++) { const v = r(); x.fillStyle = (light ? v > 0.5 : v > 0.8) ? `rgba(255,255,255,${alpha * r()})` : `rgba(0,0,0,${alpha * r()})`; x.fillRect(r() * w, r() * h, 1 + r() * 1.2, 1 + r() * 1.2); }
    x.restore();
  }
  function brushed(x, X, Y, w, h, seed, horiz = true, a = 0.06) {
    const r = rng(seed); x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
    for (let i = 0; i < (horiz ? h : w) * 1.4; i++) {
      x.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${a * r()})` : `rgba(0,0,0,${a * r()})`; x.lineWidth = 0.6 + r();
      const p = (horiz ? Y : X) + r() * (horiz ? h : w); x.beginPath();
      if (horiz) { const s = X + r() * w * 0.5; x.moveTo(s, p); x.lineTo(s + w * (0.3 + r() * 0.7), p); } else { const s = Y + r() * h * 0.5; x.moveTo(p, s); x.lineTo(p, s + h * (0.3 + r() * 0.7)); }
      x.stroke();
    }
    x.restore();
  }
  function screw(x, cx, cy, r) {
    const g = x.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#f4f5f6'); g.addColorStop(0.55, '#a9adb2'); g.addColorStop(1, '#5d6166');
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(cx + r * 0.12, cy + r * 0.18, r * 1.08, 0, 7); x.fill();
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    x.strokeStyle = 'rgba(40,42,46,.85)'; x.lineWidth = r * 0.22; x.lineCap = 'round';
    x.beginPath(); x.moveTo(cx - r * 0.55, cy); x.lineTo(cx + r * 0.55, cy); x.moveTo(cx, cy - r * 0.55); x.lineTo(cx, cy + r * 0.55); x.stroke();
  }
  const rr = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };

  // ======================================================================================================== the disk
  // shell outline (label side, shutter edge at the top): rounded corners, the top-right corner cut at 45 degrees
  function shellPath(x, q, ox = 0, oy = 0) {
    const W = 90 * q, H = 94 * q, r = 2.2 * q, ch = 4.2 * q;
    x.beginPath();
    x.moveTo(ox + r, oy); x.lineTo(ox + W - ch, oy); x.lineTo(ox + W, oy + ch);
    x.lineTo(ox + W, oy + H - r); x.quadraticCurveTo(ox + W, oy + H, ox + W - r, oy + H);
    x.lineTo(ox + r, oy + H); x.quadraticCurveTo(ox, oy + H, ox, oy + H - r);
    x.lineTo(ox, oy + r); x.quadraticCurveTo(ox, oy, ox + r, oy); x.closePath();
  }
  // the label: the user's picture, or a white sticker hand-written with the title and artist
  function labelArt(a, w, h, img) {
    const c = mk(w, h), x = c.getContext('2d');
    if (img) {
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.max(w / iw, h / ih);
      x.drawImage(img, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k); return c;
    }
    x.fillStyle = '#f7f5ef'; x.fillRect(0, 0, w, h);
    const u = h / 50;
    // a printed header band and ruled lines, like the labels sold with disks
    const col = colorOf(a).c, band = lum(col) > 0.8 || lum(col) < 0.12 ? '#2c5aa8' : col;
    x.fillStyle = band; x.fillRect(0, 0, w, 6.5 * u);
    x.fillStyle = '#fff'; x.font = `700 ${4.2 * u}px Helvetica, Arial, sans-serif`; x.textBaseline = 'middle'; x.fillText('3.5" 2HD', 2.2 * u, 3.3 * u);
    x.textAlign = 'right'; x.font = `600 ${3.4 * u}px Helvetica, Arial, sans-serif`; x.fillText('1.44 MB  \u00b7  MIDI', w - 2.2 * u, 3.3 * u); x.textAlign = 'left';
    x.strokeStyle = 'rgba(70,110,170,.35)'; x.lineWidth = Math.max(1, 0.35 * u);
    for (let yy = 16 * u; yy < h - 2 * u; yy += 8.5 * u) { x.beginPath(); x.moveTo(2 * u, yy); x.lineTo(w - 2 * u, yy); x.stroke(); }
    // marker handwriting
    const hand = sz => `${Math.round(sz)}px Desyrel, "Segoe Print", "Comic Sans MS", cursive`;
    const fit = (t, max, sz) => { x.font = hand(sz); const m = x.measureText(t).width; return m > max ? sz * max / m : sz; };
    const ink = (t, X, Y, sz, rot) => { x.save(); x.translate(X, Y); x.rotate(rot); x.font = hand(sz); x.fillStyle = '#141a33'; x.textBaseline = 'alphabetic'; x.fillText(t, 0, 0); x.restore(); };
    const R = rng(hash(a && (a.title || '') + (a.artist || '')));
    const title = (a && a.title) || 'MIDI Songs', artist = (a && (a.artist || (a.kind === 'set' ? '' : ''))) || '';
    ink(title, 3.5 * u, 14.5 * u, fit(title, w - 7 * u, 8.5 * u), (R() - 0.5) * 0.03);
    if (artist) ink(artist, 4 * u, 23 * u, fit(artist, w - 8 * u, 6.2 * u), (R() - 0.5) * 0.03);
    const n = a && (a.track_count || (a.tracks && a.tracks.length));
    if (n) ink(`${n} song${n === 1 ? '' : 's'}`, 4 * u, 31.5 * u, 5 * u, (R() - 0.5) * 0.04);
    return c;
  }
  // the metal shutter with its window, its left edge at sx (px). Over the shell's window when open
  function drawShutter(x, q, sx, open, hole, col) {
    const sh = G.SHUT, sl = G.SLOT, sw = sh.w * q, shh = sh.h * q;
    x.save();
    x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 0.8 * q; x.shadowOffsetY = 0.25 * q;
    const sg = x.createLinearGradient(sx, 0, sx + sw, shh); sg.addColorStop(0, '#e6e8ea'); sg.addColorStop(0.35, '#b9bdc2'); sg.addColorStop(0.6, '#d9dcdf'); sg.addColorStop(1, '#8f949a');
    x.fillStyle = sg; rr(x, sx, -0.2 * q, sw, shh, [0, 0, 0.8 * q, 0.8 * q]); x.fill(); x.restore();
    brushed(x, sx, 0, sw, shh, 3, true, 0.08);
    const w = sh.win; rr(x, sx + w.x * q, w.y * q, w.w * q, w.h * q, 0.7 * q);
    if (hole) { x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fill(); x.restore(); }
    else { x.save(); x.clip(); x.fillStyle = col ? shade(col, -0.3) : '#222'; x.fillRect(0, 0, x.canvas.width, x.canvas.height);
      if (open > 0) { rr(x, sl.x * q, sl.y * q, sl.w * q, sl.h * q, 0.8 * q); x.fillStyle = '#3a2618'; x.fill(); }
      x.restore(); }
    x.strokeStyle = 'rgba(60,64,70,.55)'; x.lineWidth = 0.22 * q; rr(x, sx + w.x * q, w.y * q, w.w * q, w.h * q, 0.7 * q); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(sx + 1 * q, shh - 2 * q, sw - 2 * q, 0.3 * q);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(sx + 1 * q, shh - 1.7 * q, sw - 2 * q, 0.25 * q);
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.2 * q; rr(x, sx, -0.2 * q, sw, shh, [0, 0, 0.8 * q, 0.8 * q]); x.stroke();
  }
  // the shutter on its own (for the stage, which slides it): a canvas the shutter's size plus a little shadow room
  function shutter(q = Q) {
    const M = S.floppyModel && S.floppyModel.cached('blue', '#1d4fb0') || (S.floppyModel && S.floppyModel.anyCached());
    if (M) { const sh = G.SHUT, c = mk((sh.w + 1) * q, (sh.h + 1) * q), k = q / M.q; c.getContext('2d').drawImage(M.shutter, ((sh.x + sh.travel) - 0.5) * M.q, -0.2 * M.q, c.width / k, c.height / k, 0, 0, c.width, c.height); return c; }
    const c = mk((G.SHUT.w + 1) * q, (G.SHUT.h + 1) * q), x = c.getContext('2d');
    x.translate(0.5 * q, 0.2 * q); drawShutter(x, q, 0, 1, true); return c;
  }
  // the disk, label side up, shutter edge at the top. opts: q (px/mm), open (0..1 shutter), label (image or null),
  // hole: leave the head window transparent where the shutter is open (so the spinning media shows through from below)
  function disk(a, opts = {}) {
    const M = S.floppyModel && S.floppyModel.cached(colorOf(a).id, colorOf(a).c);
    if (M) return modelDisk(a, opts, M);
    const q = opts.q || Q, W = 90 * q, H = 94 * q, c = mk(W, H), x = c.getContext('2d'), col = colorOf(a).c, light = lum(col);
    const open = S.clamp ? S.clamp(opts.open || 0, 0, 1) : (opts.open || 0);
    // the shell, with a soft top-left light
    shellPath(x, q); x.save(); x.clip();
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, shade(col, 0.14)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.22)); x.fillStyle = g; x.fillRect(0, 0, W, H);
    speckle(x, W, H, W * H / 160, light > 0.6 ? 0.05 : 0.08, 7, light < 0.6);
    // the shutter track: a shallow recess the shutter slides in (shutter edge), with a lip
    const T0 = 24 * q, T1 = 82 * q, TH = 28.5 * q;
    x.fillStyle = shade(col, light > 0.5 ? -0.1 : -0.25); x.fillRect(T0, 0, T1 - T0, TH);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(T0, TH - 0.4 * q, T1 - T0, 0.4 * q); x.fillRect(T0, 0, 0.35 * q, TH);
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(T0, TH, T1 - T0, 0.3 * q);
    // the head window in the shell (cut through; dark when nothing is under it)
    const sl = G.SLOT;
    rr(x, sl.x * q, sl.y * q, sl.w * q, sl.h * q, 0.8 * q);
    if (opts.hole) { x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fill(); x.restore(); } else { x.fillStyle = '#3a2618'; x.fill(); }
    // the label area: a recess along the bottom that wraps round the back edge
    const LX = 9 * q, LY = 42 * q, LW = 72 * q, LH = 52 * q;
    x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(LX - 0.4 * q, LY - 0.5 * q, LW + 0.8 * q, LH + 0.5 * q);
    x.fillStyle = shade(col, -0.06); x.fillRect(LX, LY, LW, LH);
    const lab = labelArt(a, LW - 1.2 * q, LH - 1.4 * q, opts.label || null);
    // stuck on so it reads the right way up with the shutter at the bottom (on the shelf), so upside down from here
    x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 0.6 * q; x.translate(LX + 0.6 * q + lab.width, LY + 0.8 * q + lab.height); x.rotate(Math.PI); x.drawImage(lab, 0, 0); x.restore();
    x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(LX + 0.6 * q, LY + 0.8 * q, LW - 1.2 * q, 0.5 * q);
    // write-protect window (bottom right, open = protected) and the HD hole (bottom left)
    const hole = (X, Y, w, h) => { x.fillStyle = '#0c0c0d'; rr(x, X * q, Y * q, w * q, h * q, 0.5 * q); x.fill(); x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 0.25 * q; x.beginPath(); x.moveTo(X * q, (Y + h) * q); x.lineTo((X + w) * q, (Y + h) * q); x.stroke(); };
    hole(83.5, 84.5, 4, 5.5); hole(2.5, 84.5, 4, 5.5);
    // moulded details: the insert arrow, 'HD', and two locating dimples near the shutter
    x.fillStyle = light > 0.55 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.16)';
    x.beginPath(); x.moveTo(5 * q, 34 * q); x.lineTo(8 * q, 28.5 * q); x.lineTo(11 * q, 34 * q); x.closePath(); x.fill();
    x.fillRect(7.3 * q, 34 * q, 1.4 * q, 4.5 * q);
    x.font = `800 ${3.6 * q}px Helvetica, Arial, sans-serif`; x.textBaseline = 'middle'; x.fillText('HD', 4.2 * q, 79.5 * q);
    for (const X of [6, 84]) { x.beginPath(); x.arc(X * q, 6 * q, 1.4 * q, 0, 7); x.fillStyle = 'rgba(0,0,0,.25)'; x.fill(); }
    x.restore();
    // the edge: a thin highlight on the top-left, shadow on the bottom-right
    shellPath(x, q); x.lineWidth = 0.5 * q; x.strokeStyle = light > 0.6 ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.22)'; x.stroke();
    // the shutter: stainless steel, slides left to open
    if (!opts.noShutter) drawShutter(x, q, (G.SHUT.x + (1 - open) * G.SHUT.travel) * q, open, opts.hole, col);
    return c;
  }
  // the disk from the 3D model: its rendered shell (in the disk's colour), the head window cut through, the label on the model's
  // label, and the shutter (unless the stage slides its own)
  let c64 = null, c64p = null;
  const c64Label = () => c64 || (c64p = c64p || new Promise(r => { const i = new Image(); i.onload = () => r(c64 = i); i.onerror = () => r(null); i.src = '../../assets/floppy/disk3d/label-c64.jpg'; }), null);
  function genericModelLabel(a, w, h) {
    const base = c64Label(); if (!base) return labelArt(a, w, h, null);
    // the blank label that came with the disk (from its texture), written on in marker
    const c = mk(w, h), x = c.getContext('2d'); x.drawImage(base, 0, 0, w, h);
    const u = h / 52, hand = sz => `${Math.round(sz)}px Desyrel, "Segoe Print", "Comic Sans MS", cursive`;
    const fit = (t, max, sz) => { x.font = hand(sz); const m = x.measureText(t).width; return m > max ? sz * max / m : sz; };
    const R = rng(hash(a && (a.title || '') + (a.artist || '')));
    const ink = (t, X, Y, sz) => { x.save(); x.translate(X, Y); x.rotate((R() - 0.5) * 0.03); x.font = hand(sz); x.fillStyle = '#141a33'; x.fillText(t, 0, 0); x.restore(); };
    const title = (a && a.title) || 'MIDI Songs', artist = (a && a.artist) || '', n = a && (a.track_count || (a.tracks && a.tracks.length));
    ink(title, 3 * u, 19 * u, fit(title, w - 6 * u, 8 * u));
    if (artist) ink(artist, 3.5 * u, 30 * u, fit(artist, w - 7 * u, 6.4 * u));
    if (n) ink(`${n} song${n === 1 ? '' : 's'}`, 3.5 * u, 41 * u, 5.4 * u);
    return c;
  }
  function modelDisk(a, opts, M) {
    const q = opts.q || Q, W = 90 * q, H = 94 * q, c = mk(W, H), x = c.getContext('2d'), k = q / M.q;
    x.drawImage(M.shell, 0, 0, M.shell.width * k, M.shell.height * k);
    // the head window, cut through (or dark, with nothing under it)
    const sl = G.SLOT; rr(x, sl.x * q, sl.y * q, sl.w * q, sl.h * q, 0.8 * q);
    if (opts.hole) { x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fill(); x.restore(); } else { x.fillStyle = '#2a1a10'; x.fill(); }
    // the label, the right way up with the shutter at the bottom (so upside down from here)
    const L = S.floppyModel.GEO.label, lw = (L.w - 0.8) * q, lh = (L.h - 0.8) * q;
    const lab = opts.label ? labelArt(a, lw, lh, opts.label) : genericModelLabel(a, lw, lh);
    x.save(); x.translate((L.x + 0.4) * q + lw, (L.y + 0.4) * q + lh); x.rotate(Math.PI);
    x.drawImage(lab, 0, 0); const g = x.createLinearGradient(0, 0, lw, lh); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(0,0,0,.08)'); x.fillStyle = g; x.fillRect(0, 0, lw, lh);
    x.restore();
    if (!opts.noShutter) { const open = S.clamp ? S.clamp(opts.open || 0, 0, 1) : (opts.open || 0); x.drawImage(M.shutter, -open * G.SHUT.travel * q, 0, M.shutter.width * k, M.shutter.height * k); }
    return c;
  }
  // the model's pictures for this disk's colour, then `fn` (at once if they're ready; never if there's no 3D)
  function whenModel(a, fn) {
    if (!S.floppyModel) return; const co = colorOf(a);
    if (S.floppyModel.cached(co.id, co.c) && c64) return fn();
    Promise.all([S.floppyModel.render(co.id, co.c), c64p || (c64Label(), c64p)]).then(() => fn()).catch(() => {});
  }
  // the disk as it stands on the shelf: upright, shutter down - the same disk turned round, its label reading the right way up
  // (in the drive, shutter first, the label is upside down, as on a real disk)
  function diskUpright(a, h, label) {
    const q = h / 94, d = disk(a, { q: q * 2, label }), c = mk(90 * q * 2, 94 * q * 2), x = c.getContext('2d');
    x.translate(c.width, c.height); x.rotate(Math.PI); x.drawImage(d, 0, 0);
    return c;
  }
  // the label's shape (the recess on the front of the disk, 70.8 x 50.6 mm) and its guide for the label editors: all of it
  // shows; the bottom edge is the shutter end of the disk
  const LABEL_ASPECT = 70.8 / 50.6;
  let guideUrl = null;
  function labelGuide() {
    if (guideUrl) return guideUrl;
    const c = mk(708, 506), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 708, 506);
    return (guideUrl = c.toDataURL('image/png'));
  }
  // the magnetic media seen through the head window: brown oxide with fine circular sheen (spun by the stage)
  function media(q = Q) {
    const R = 43 * q, c = mk(R * 2, R * 2), x = c.getContext('2d');
    const g = x.createRadialGradient(R, R, 12 * q, R, R, R); g.addColorStop(0, '#4a2f1d'); g.addColorStop(0.6, '#5b3a22'); g.addColorStop(1, '#3d2616');
    x.fillStyle = g; x.beginPath(); x.arc(R, R, R, 0, 7); x.fill();
    const r = rng(11);
    for (let i = 0; i < 260; i++) { const rad = 14 * q + r() * (R - 15 * q), a0 = r() * 6.28; x.strokeStyle = `rgba(${r() > 0.5 ? '255,220,180' : '0,0,0'},${0.04 + r() * 0.08})`; x.lineWidth = 0.3 + r() * 1.2; x.beginPath(); x.arc(R, R, rad, a0, a0 + 0.3 + r() * 1.5); x.stroke(); }
    return c;
  }

  // ======================================================================================================== the drive
  // the main board under the chassis (only seen through the cut-outs)
  function pcb(x, q) {
    const W = G.DW * q, H = G.BEZ * q;
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1f5c35'); g.addColorStop(1, '#154428'); x.fillStyle = g; x.fillRect(2 * q, 2 * q, W - 4 * q, H - 3 * q);
    const r = rng(5);
    x.strokeStyle = 'rgba(120,200,130,.22)'; x.lineWidth = 0.28 * q;
    for (let i = 0; i < 160; i++) { let X = r() * W, Y = r() * H; x.beginPath(); x.moveTo(X, Y); for (let k = 0; k < 4; k++) { if (r() > 0.5) X += (r() - 0.5) * 30 * q; else Y += (r() - 0.5) * 30 * q; x.lineTo(X, Y); } x.stroke(); }
    x.fillStyle = 'rgba(220,200,120,.55)'; for (let i = 0; i < 220; i++) { x.beginPath(); x.arc(r() * W, r() * H, 0.35 * q, 0, 7); x.fill(); }
    // components
    const chip = (X, Y, w, h, legs, txt) => {
      x.fillStyle = '#b9bcc0'; if (legs) for (let i = 0; i < legs; i++) { const p = (i + 0.5) / legs; x.fillRect((X + p * w - 0.2) * q, (Y - 0.9) * q, 0.4 * q, 0.9 * q); x.fillRect((X + p * w - 0.2) * q, (Y + h) * q, 0.4 * q, 0.9 * q); x.fillRect((X - 0.9) * q, (Y + p * h - 0.2) * q, 0.9 * q, 0.4 * q); x.fillRect((X + w) * q, (Y + p * h - 0.2) * q, 0.9 * q, 0.4 * q); }
      const cg = x.createLinearGradient(X * q, Y * q, (X + w) * q, (Y + h) * q); cg.addColorStop(0, '#2b2c2f'); cg.addColorStop(1, '#111214'); x.fillStyle = cg; x.fillRect(X * q, Y * q, w * q, h * q);
      x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.arc((X + 1.2) * q, (Y + 1.2) * q, 0.5 * q, 0, 7); x.fill();
      if (txt) { x.fillStyle = 'rgba(230,230,230,.55)'; x.font = `600 ${Math.min(w, h) * 0.16 * q}px Helvetica, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, (X + w / 2) * q, (Y + h / 2) * q); x.textAlign = 'left'; }
    };
    const smd = (X, Y, rot, col = '#1a1a1a') => { x.save(); x.translate(X * q, Y * q); x.rotate(rot); x.fillStyle = '#c8c2b3'; x.fillRect(-1 * q, -0.45 * q, 2 * q, 0.9 * q); x.fillStyle = col; x.fillRect(-0.55 * q, -0.45 * q, 1.1 * q, 0.9 * q); x.restore(); };
    const cap = (X, Y, rad, top = '#1c2a4a') => {
      x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.arc((X + 0.3) * q, (Y + 0.4) * q, rad * q, 0, 7); x.fill();
      const cg = x.createRadialGradient((X - rad * 0.3) * q, (Y - rad * 0.3) * q, 0, X * q, Y * q, rad * q); cg.addColorStop(0, '#d9dcdf'); cg.addColorStop(0.7, '#9da2a7'); cg.addColorStop(1, top);
      x.fillStyle = cg; x.beginPath(); x.arc(X * q, Y * q, rad * q, 0, 7); x.fill();
      x.strokeStyle = 'rgba(60,60,60,.6)'; x.lineWidth = 0.18 * q; x.beginPath(); x.moveTo((X - rad * 0.6) * q, Y * q); x.lineTo((X + rad * 0.6) * q, Y * q); x.moveTo(X * q, (Y - rad * 0.6) * q); x.lineTo(X * q, (Y + rad * 0.6) * q); x.stroke();
    };
    chip(14, 101, 13, 13, 12, 'FDC'); chip(32, 107, 7, 4.5, 4, ''); chip(14, 120, 9, 5, 5, '');
    chip(8, 12, 10, 6, 6, ''); chip(22, 10, 5, 4, 3, '');
    cap(36, 118, 2.4); cap(41, 121, 1.6, '#2a2a2a'); cap(10, 22, 1.8);
    for (let i = 0; i < 16; i++) smd(6 + r() * 34, 96 + r() * 32, r() > 0.5 ? 0 : Math.PI / 2, r() > 0.5 ? '#1a1a1a' : '#9b7b48');
    for (let i = 0; i < 8; i++) smd(5 + r() * 26, 6 + r() * 26, r() > 0.5 ? 0 : Math.PI / 2);
    // crystal
    x.fillStyle = '#c9ccd0'; rr(x, 30 * q, 98 * q, 6 * q, 2.4 * q, 1.2 * q); x.fill(); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(31 * q, 99.8 * q, 4 * q, 0.3 * q);
  }
  // the chassis: zinc-plated steel with cut-outs, ribs, screws
  function chassisPath(x, q) {
    const W = G.DW * q, H = G.BEZ * q;
    x.beginPath(); x.rect(0, 0, W, H);
    // cut-outs (drawn the other way round, so they are holes with the even-odd rule)
    x.moveTo(G.HUB.x * q + 22 * q, G.HUB.y * q); x.arc(G.HUB.x * q, G.HUB.y * q, 22 * q, 0, Math.PI * 2, true);
    const hole = (X, Y, w, h, r) => { x.roundRect(X * q, Y * q, w * q, h * q, r * q); };
    hole(5, 94, 40, 36, 3);                                        // front left: the controller chip
    hole(4, 4, 30, 30, 3);                                         // back left: under the flex cable
  }
  function chassis(x, q) {
    const W = G.DW * q, H = G.BEZ * q;
    x.save(); chassisPath(x, q); x.clip('evenodd');
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#d8dadc'); g.addColorStop(0.45, '#b7bbbe'); g.addColorStop(0.7, '#c9cbc7'); g.addColorStop(1, '#a3a7ab');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // the faint rainbow of zinc plating
    const z = x.createLinearGradient(0, H, W, 0); z.addColorStop(0, 'rgba(180,200,255,.10)'); z.addColorStop(0.5, 'rgba(255,240,180,.08)'); z.addColorStop(1, 'rgba(200,255,220,.08)');
    x.fillStyle = z; x.fillRect(0, 0, W, H);
    speckle(x, W, H, W * H / 90, 0.07, 17);
    brushed(x, 0, 0, W, H, 9, false, 0.03);
    // stamped ribs and holes
    const rib = (X1, Y1, X2, Y2) => { x.lineCap = 'round'; x.lineWidth = 1.6 * q; x.strokeStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.moveTo(X1 * q, Y1 * q); x.lineTo(X2 * q, Y2 * q); x.stroke(); x.lineWidth = 0.5 * q; x.strokeStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.moveTo((X1 + 0.5) * q, (Y1 + 0.9) * q); x.lineTo((X2 + 0.5) * q, (Y2 + 0.9) * q); x.stroke(); };
    rib(50, 108, 92, 108); rib(50, 116, 92, 116); rib(40, 40, 40, 70);
    const ph = (X, Y, r) => { x.fillStyle = '#26282b'; x.beginPath(); x.arc(X * q, Y * q, r * q, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 0.25 * q; x.beginPath(); x.arc(X * q, Y * q, r * q, 0.2, 2.9); x.stroke(); };
    ph(78, 60, 1.6); ph(84, 102, 1.2); ph(60, 124, 1.0); ph(20, 70, 1.4); ph(26, 84, 1.0);
    x.restore();
    // shadows inside the cut-outs (the plate is above the board)
    x.save(); chassisPath(x, q); x.clip('evenodd'); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 2 * q; x.shadowOffsetX = 0.6 * q; x.shadowOffsetY = 0.9 * q;
    x.strokeStyle = '#000'; x.lineWidth = 0.2 * q; x.beginPath(); x.arc(G.HUB.x * q, G.HUB.y * q, 22 * q, 0, 7); x.roundRect(5 * q, 94 * q, 40 * q, 36 * q, 3 * q); x.roundRect(4 * q, 4 * q, 30 * q, 30 * q, 3 * q); x.stroke(); x.restore();
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 0.3 * q; x.beginPath(); x.arc(G.HUB.x * q, G.HUB.y * q, 22.1 * q, 2.2, 5.6); x.stroke();
    // folded-up side walls
    for (const X of [0, G.DW - 2.2]) { const sg = x.createLinearGradient(X * q, 0, (X + 2.2) * q, 0); sg.addColorStop(0, X ? '#8d9195' : '#eef0f1'); sg.addColorStop(1, X ? '#eef0f1' : '#8d9195'); x.fillStyle = sg; x.fillRect(X * q, 0, 2.2 * q, H); }
    for (const [X, Y] of [[5, 128], [97, 128], [97, 40], [50, 4], [97, 90]]) screw(x, X * q, Y * q, 1.9 * q);
  }
  // the stator under the spindle rotor
  function stator(x, q) {
    const cx = G.HUB.x * q, cy = G.HUB.y * q;
    x.fillStyle = '#20232a'; x.beginPath(); x.arc(cx, cy, 21.5 * q, 0, 7); x.fill();
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2; x.save(); x.translate(cx + Math.cos(a) * 19 * q, cy + Math.sin(a) * 19 * q); x.rotate(a);
      const cg = x.createLinearGradient(-2 * q, 0, 2 * q, 0); cg.addColorStop(0, '#7a3d14'); cg.addColorStop(0.5, '#d9803a'); cg.addColorStop(1, '#7a3d14');
      x.fillStyle = cg; x.fillRect(-2.2 * q, -2 * q, 4.4 * q, 4 * q); x.restore();
    }
    // the index sensor (a Hall sensor on the motor board) and the motor board's connector
    x.fillStyle = '#121315'; x.fillRect((G.HUB.x + 14) * q, (G.HUB.y + 14) * q, 3.4 * q, 2.4 * q);
  }
  // the spindle rotor (drawn on its own, it turns): steel cup, black chucking magnet ring, centre spindle, drive pin
  function rotor(q = Q) {
    const R = G.ROTOR * q, c = mk(R * 2 + 4, R * 2 + 4), x = c.getContext('2d'), C = R + 2;
    const g = x.createRadialGradient(C - R * 0.3, C - R * 0.4, R * 0.1, C, C, R); g.addColorStop(0, '#eef0f2'); g.addColorStop(0.7, '#a5aaaf'); g.addColorStop(1, '#6c7176');
    x.fillStyle = g; x.beginPath(); x.arc(C, C, R, 0, 7); x.fill();
    // turned rings (show the rotation)
    const r = rng(23); for (let i = 0; i < 90; i++) { const rad = R * (0.62 + r() * 0.37), a0 = r() * 6.3; x.strokeStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.05 + r() * 0.12})`; x.lineWidth = 0.5 + r() * 1.2; x.beginPath(); x.arc(C, C, rad, a0, a0 + 0.4 + r() * 2); x.stroke(); }
    x.fillStyle = '#2a2c2f'; x.beginPath(); x.arc(C, C, R * 0.58, 0, 7); x.fill();                       // magnet ring
    x.fillStyle = '#17181a'; x.beginPath(); x.arc(C, C, R * 0.36, 0, 7); x.fill();
    const sg = x.createRadialGradient(C - 1.2 * q * 0.3, C - 1.2 * q * 0.3, 0, C, C, 2 * q); sg.addColorStop(0, '#fff'); sg.addColorStop(1, '#8a8f94');
    x.fillStyle = sg; x.beginPath(); x.arc(C, C, 2 * q, 0, 7); x.fill();                                   // spindle
    // drive pin on its spring arm
    x.strokeStyle = '#8d9297'; x.lineWidth = 1.4 * q; x.lineCap = 'round'; x.beginPath(); x.arc(C, C, R * 0.47, -0.3, 0.9); x.stroke();
    x.fillStyle = '#d7dadc'; x.beginPath(); x.arc(C + Math.cos(0.9) * R * 0.47, C + Math.sin(0.9) * R * 0.47, 1.1 * q, 0, 7); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 0.3 * q; x.beginPath(); x.arc(C, C, R - 0.2 * q, 0, 7); x.stroke();
    return c;
  }
  // parts fixed to the chassis: guide rod, stepper motor, sensors, rear connectors, the flex cable's plug
  function fixed(x, q) {
    // 34-pin interface header and the power connector on the back edge of the board
    x.fillStyle = '#121314'; x.fillRect(8 * q, 0.5 * q, 46 * q, 5 * q);
    for (let i = 0; i < 17; i++) for (let k = 0; k < 2; k++) { x.fillStyle = '#e2bd59'; x.fillRect((10 + i * 2.54) * q, (1.4 + k * 2.2) * q, 0.8 * q, 0.8 * q); }
    x.fillStyle = '#efe9da'; rr(x, 86 * q, 0.5 * q, 12 * q, 5 * q, 0.6 * q); x.fill();
    for (let i = 0; i < 4; i++) { x.fillStyle = '#b48a2c'; x.fillRect((87.8 + i * 2.5) * q, 2.4 * q, 1 * q, 1 * q); }
    // guide rod (polished steel) with its clamps
    const rod = (X, Y0, Y1, r) => { const rg = x.createLinearGradient((X - r) * q, 0, (X + r) * q, 0); rg.addColorStop(0, '#5f646a'); rg.addColorStop(0.35, '#ffffff'); rg.addColorStop(0.6, '#b5babf'); rg.addColorStop(1, '#4a4e53');
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect((X - r + 0.8) * q, (Y0 + 0.6) * q, r * 2 * q, (Y1 - Y0) * q); x.fillStyle = rg; x.fillRect((X - r) * q, Y0 * q, r * 2 * q, (Y1 - Y0) * q); };
    rod(G.RODX, 7, 66, 1.5);
    for (const Y of [7, 63]) { x.fillStyle = '#9ea3a8'; rr(x, (G.RODX - 3.5) * q, (Y - 1.5) * q, 7 * q, 4 * q, 0.6 * q); x.fill(); screw(x, (G.RODX - 1.9) * q, (Y + 0.5) * q, 0.9 * q); }
    // track-0 sensor: a black optical fork on the chassis next to the carriage
    x.fillStyle = '#0f1011'; rr(x, 25 * q, 36 * q, 6 * q, 5 * q, 0.6 * q); x.fill(); x.fillStyle = '#2a2c2f'; x.fillRect(26.5 * q, 37 * q, 3 * q, 3 * q);
    // write-protect and HD switches near the front, where the disk's holes come
    for (const X of [88, 10]) { x.fillStyle = '#18191b'; rr(x, X * q, 118 * q, 5 * q, 6 * q, 0.5 * q); x.fill(); x.fillStyle = '#e8e4da'; x.fillRect((X + 1.6) * q, 119 * q, 1.8 * q, 2.4 * q); }
  }
  // the stepper motor (round can lying at the back right) with its mounting plate; the lead screw is drawn by the stage
  function stepper(x, q) {
    const X = G.SCREWX;
    x.fillStyle = '#a7abaf'; rr(x, (X - 11) * q, 19 * q, 22 * q, 4 * q, 0.5 * q); x.fill();
    x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect((X - 7) * q, 3 * q, 15 * q, 17 * q);
    // a can lying along the screw's axis: shaded across its width
    const g = x.createLinearGradient((X - 7.5) * q, 0, (X + 7.5) * q, 0); g.addColorStop(0, '#55595e'); g.addColorStop(0.3, '#eceef0'); g.addColorStop(0.55, '#b0b5ba'); g.addColorStop(1, '#4d5156');
    x.fillStyle = g; rr(x, (X - 7.5) * q, 2 * q, 15 * q, 17 * q, 1.2 * q); x.fill();
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect((X - 7.5) * q, 9.5 * q, 15 * q, 0.4 * q);
    x.save(); x.translate((X + 0.4) * q, 10.5 * q); x.rotate(-Math.PI / 2);
    x.fillStyle = '#e6dfcf'; x.fillRect(-7 * q, -3.6 * q, 14 * q, 7.2 * q);
    x.fillStyle = '#333'; x.font = `600 ${1.5 * q}px Helvetica, Arial, sans-serif`; x.textBaseline = 'top'; x.fillText('STEP MOTOR', -6.4 * q, -3 * q); x.fillText('18\u00b0 12V DC', -6.4 * q, -0.9 * q); x.fillText('4-PHASE', -6.4 * q, 1.2 * q);
    x.restore();
    x.fillStyle = '#c9752e'; for (let i = 0; i < 4; i++) x.fillRect((X + 7.5) * q, (4 + i * 1.1) * q, (3 + i * 0.6) * q, 0.6 * q);       // motor leads
    screw(x, (X - 9) * q, 21 * q, 1 * q); screw(x, (X + 9) * q, 21 * q, 1 * q);
    // the lead screw's far bearing
    x.fillStyle = '#9ea3a8'; rr(x, (X - 3.5) * q, 64 * q, 7 * q, 4 * q, 0.6 * q); x.fill(); screw(x, X * q, 66 * q, 0.9 * q);
  }
  // the whole fixed base of the drive
  function base(q = Q) {
    const c = mk(G.DW * q, G.BEZ * q), x = c.getContext('2d');
    pcb(x, q); stator(x, q); chassis(x, q); fixed(x, q); stepper(x, q);
    return c;
  }
  // the head carriage (moves along y): plastic block on the guide rod, the upper head arm on its leaf spring, the head
  // ceramic at its tip, and the spring-wire needle that rides in the lead screw. Head at (hx, hy) of a 42 x 34 mm canvas.
  const CAR = { w: 42, h: 34, hx: 15, hy: 30, needle: 40.5 };
  function carriage(q = Q) {
    const c = mk(CAR.w * q, CAR.h * q), x = c.getContext('2d');
    // the carriage block
    x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 1.5 * q; x.shadowOffsetX = 0.6 * q; x.shadowOffsetY = 1 * q;
    const g = x.createLinearGradient(0, 0, 26 * q, 0); g.addColorStop(0, '#2c2e31'); g.addColorStop(0.5, '#3d4044'); g.addColorStop(1, '#1d1f21');
    x.fillStyle = g; rr(x, 3 * q, 1 * q, 24 * q, 14 * q, 1.2 * q); x.fill(); x.restore();
    x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(5 * q, 2 * q, 20 * q, 0.8 * q);
    // bushing round the guide rod (left) and the needle holder and spring-wire needle (right)
    x.fillStyle = '#1a1b1d'; rr(x, 0, 2 * q, 6 * q, 12 * q, 1 * q); x.fill(); x.fillStyle = '#4b4f54'; x.fillRect(1.4 * q, 3 * q, 3 * q, 10 * q);
    x.fillStyle = '#b7bbc0'; rr(x, 25 * q, 5 * q, 4.5 * q, 6 * q, 0.6 * q); x.fill(); screw(x, 27.2 * q, 8 * q, 0.9 * q);
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.6 * q; x.beginPath(); x.moveTo(29 * q, 8.6 * q); x.lineTo((CAR.needle + 0.3) * q, 8.6 * q); x.stroke();
    x.strokeStyle = '#dfe2e5'; x.lineWidth = 0.45 * q; x.beginPath(); x.moveTo(29 * q, 8 * q); x.lineTo(CAR.needle * q, 8 * q); x.stroke();
    // the leaf spring (thin stainless) from the block to the arm
    const sg = x.createLinearGradient(8 * q, 0, 22 * q, 0); sg.addColorStop(0, '#8d9297'); sg.addColorStop(0.5, '#e8eaec'); sg.addColorStop(1, '#8d9297');
    x.fillStyle = sg; x.fillRect(8 * q, 10 * q, 14 * q, 7 * q);
    screw(x, 10.5 * q, 12.5 * q, 1.1 * q); screw(x, 19.5 * q, 12.5 * q, 1.1 * q);
    // upper head arm: black, tapering to the head
    x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 1.2 * q; x.shadowOffsetY = 0.8 * q;
    const ag = x.createLinearGradient(6 * q, 0, 24 * q, 0); ag.addColorStop(0, '#222427'); ag.addColorStop(0.5, '#34373b'); ag.addColorStop(1, '#17181a');
    x.fillStyle = ag; x.beginPath(); x.moveTo(6 * q, 16 * q); x.lineTo(24 * q, 16 * q); x.lineTo(20 * q, 33.5 * q); x.lineTo(10 * q, 33.5 * q); x.closePath(); x.fill(); x.restore();
    x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.moveTo(7 * q, 16.5 * q); x.lineTo(14 * q, 16.5 * q); x.lineTo(12 * q, 33 * q); x.lineTo(10.5 * q, 33 * q); x.closePath(); x.fill();
    // head-load tab sticking out to the right (the eject mechanism lifts the arm by it)
    x.fillStyle = '#2a2c2f'; x.fillRect(22.5 * q, 21 * q, 6 * q, 2.2 * q);
    // the head: a ceramic slider with the read/write gap, seen through a hole in the arm
    x.fillStyle = '#d8d3c6'; rr(x, (CAR.hx - 2.5) * q, (CAR.hy - 3) * q, 5 * q, 5.5 * q, 0.5 * q); x.fill();
    x.fillStyle = '#5b4a2c'; x.fillRect((CAR.hx - 1.6) * q, (CAR.hy - 0.15) * q, 3.2 * q, 0.3 * q);
    // fine copper wires to the flex
    x.strokeStyle = '#c67a3a'; x.lineWidth = 0.18 * q; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo((CAR.hx - 1.5 + i) * q, (CAR.hy - 3) * q); x.bezierCurveTo((CAR.hx - 1 + i) * q, 22 * q, (7 + i * 0.5) * q, 20 * q, (6 + i * 0.5) * q, 16 * q); x.stroke(); }
    return c;
  }
  // the disk holder (sheet steel): two side rails with lips over the disk edges, the front cross plate behind the bezel and
  // the eject springs. The shutter lever is drawn on its own (it swings).
  function holder(q = Q) {
    const c = mk(G.DW * q, G.BEZ * q), x = c.getContext('2d');
    const metal = (X, Y, w, h, seed, rad = 0.6) => {
      x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 1.4 * q; x.shadowOffsetX = 0.5 * q; x.shadowOffsetY = 0.9 * q;
      const g = x.createLinearGradient(X * q, Y * q, (X + w) * q, (Y + h) * q); g.addColorStop(0, '#e3e5e7'); g.addColorStop(0.5, '#babec2'); g.addColorStop(1, '#9ca0a5');
      x.fillStyle = g; rr(x, X * q, Y * q, w * q, h * q, rad * q); x.fill(); x.restore(); brushed(x, X * q, Y * q, w * q, h * q, seed, true, 0.06);
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 0.25 * q; x.beginPath(); x.moveTo(X * q, (Y + h) * q); x.lineTo(X * q, Y * q); x.lineTo((X + w) * q, Y * q); x.stroke();
    };
    // side rails and their lips
    metal(2.4, 32, 6.4, 98, 31); metal(93.2, 32, 6.4, 98, 32);
    for (const X of [8.2, 92.2]) { x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(X * q, 34 * q, 1.6 * q, 94 * q); }
    // the front cross plate (just behind the bezel), with the cut-out for fingers
    metal(2.4, 126, 97.2, 8, 33, 0.4);
    x.fillStyle = 'rgba(0,0,0,.3)'; rr(x, 30 * q, 127.2 * q, 42 * q, 2.2 * q, 1 * q); x.fill();
    // eject springs: coils running back from the rails to the chassis
    const spring = (X, Y0, Y1) => {
      const n = 22; x.lineWidth = 0.45 * q; x.lineCap = 'round';
      for (let i = 0; i < n; i++) { const y = Y0 + (Y1 - Y0) * i / n, y2 = Y0 + (Y1 - Y0) * (i + 0.5) / n;
        x.strokeStyle = '#3e4246'; x.beginPath(); x.moveTo((X - 1.3) * q, y * q); x.lineTo((X + 1.3) * q, y2 * q); x.stroke();
        x.strokeStyle = '#e8eaec'; x.beginPath(); x.moveTo((X - 1.2) * q, (y - 0.15) * q); x.lineTo((X + 1.2) * q, (y2 - 0.15) * q); x.stroke(); }
      x.strokeStyle = '#cfd2d5'; x.lineWidth = 0.4 * q; x.beginPath(); x.arc(X * q, (Y0 - 0.8) * q, 0.9 * q, 0, 7); x.arc(X * q, (Y1 + 0.8) * q, 0.9 * q, 0, 7); x.stroke();
    };
    spring(5.6, 12, 31); spring(96.4, 30, 50);
    return c;
  }
  // the shutter lever: pivots at its right end, its pin pushes the shutter open as the disk goes in
  function lever(q = Q) {
    const L = G.LEVER, c = mk((L + 6) * q, 8 * q), x = c.getContext('2d'), cy = 4 * q;
    x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 1 * q; x.shadowOffsetY = 0.7 * q;
    const g = x.createLinearGradient(0, cy - 1.5 * q, 0, cy + 1.5 * q); g.addColorStop(0, '#eceef0'); g.addColorStop(1, '#8e9398');
    x.fillStyle = g; rr(x, 2 * q, cy - 1.3 * q, (L + 1) * q, 2.6 * q, 1.3 * q); x.fill(); x.restore();
    x.fillStyle = '#d7dadd'; x.beginPath(); x.arc((L + 3) * q, cy, 2.6 * q, 0, 7); x.fill(); screw(x, (L + 3) * q, cy, 1.4 * q);
    x.fillStyle = '#f2f3f4'; x.beginPath(); x.arc(3 * q, cy, 1.3 * q, 0, 7); x.fill(); x.strokeStyle = '#6a6e73'; x.lineWidth = 0.25 * q; x.stroke();      // the pin
    return { c, px: (L + 3) * q, py: cy };
  }
  // the bezel: its top (the slot runs under it), and its front face with the slot, the eject button and the busy light
  function bezelTop(q = Q) {
    const c = mk(G.DW * q, 12 * q), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 12 * q); g.addColorStop(0, '#2b2d30'); g.addColorStop(1, '#141517'); x.fillStyle = g; x.fillRect(0, 0, G.DW * q, 12 * q);
    speckle(x, G.DW * q, 12 * q, 900, 0.1, 41);
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, 11.5 * q, G.DW * q, 0.5 * q);
    x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 0, G.DW * q, 0.6 * q);
    return c;
  }
  function bezelFront(q = Q, H = 12.7) {
    const c = mk(G.DW * q, H * q), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H * q); g.addColorStop(0, '#34373a'); g.addColorStop(0.5, '#222427'); g.addColorStop(1, '#151618'); x.fillStyle = g; x.fillRect(0, 0, G.DW * q, H * q);
    speckle(x, G.DW * q, H * q, 1200, 0.1, 42);
    // the slot (a dark opening with the flap behind it)
    x.fillStyle = '#060607'; rr(x, 5.5 * q, 3.4 * q, 91 * q, 4.6 * q, 1.6 * q); x.fill();
    x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(7 * q, 7.6 * q, 88 * q, 0.35 * q);
    // busy light (left) - the stage lights it
    x.fillStyle = '#0d1a0e'; rr(x, 9 * q, 9.2 * q, 5 * q, 1.8 * q, 0.5 * q); x.fill();
    return c;
  }

  S.FLOPPY_LABEL_ASPECT = LABEL_ASPECT; S.floppyLabelGuide = labelGuide;
  S.floppyArt = { G, Q, COLORS, colorOf, disk, whenModel, shutter, diskUpright, labelArt, media, base, rotor, carriage, CAR, holder, lever, bezelTop, bezelFront, screw, mk, rng, hash, shade };
})(window.S);
