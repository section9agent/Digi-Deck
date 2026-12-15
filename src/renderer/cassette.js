// Cassette deck stage. The deck and the cassette are the artwork supplied as PSD layers / PNGs (assets/cassette, assets/deck);
// the live parts - the two tape packs, the spinning reels, the paper label text, meters, counter, keys and the volume knob -
// are drawn on top at the art's own coordinates.
(function (S) {
  const CW = 1600, CH = 1020;                 // cassette artwork canvas (px)
  const DW = 2000, DH = 880;                  // deck artwork canvas (px)
  const LEFT = { x: 463, y: 431 }, RIGHT = { x: 1134.5, y: 430.5 };   // reel centres in the cassette art
  const R_F = 164.5, R_MIN = 170, R_MAX = 375;                         // hub flange radius, empty / full tape pack radius
  const PX_MM = R_MAX / 23, TAPE_MM_S = 47.6;
  const ROLL_L = { x: 140, y: 905 }, ROLL_R = { x: 1460, y: 905 };
  const AR = CW / CH;
  const A = '../../assets/';
  // layers of each PSD, bottom to top (from layers.json in assets/cassette/<set>)
  const STACK = {
    // the shell is the "Cassette tapes" model's (CC-BY-4.0, FEDDYFAZBARE): its label recess and screws are part of it now
    opaque: ['Tape Shell', 'Tape Center#0', 'Tape Center#1', 'LABEL', 'Mesure'],
    clear: ['Tape guids', 'PACKS', 'Shield', 'Presure pad', 'Tape Path', 'Tape Shell', 'Tape Center#0', 'Tape Center#1', 'LABEL', 'Mesure']
  };
  const TINTED = new Set(['Tape Shell', 'Tape Label Area', 'Tape Center#0']);
  const BASE_GRAY = 100;                      // grey of the supplied shell artwork
  const meta = {}, imgs = new Map(), urls = new Map();
  const ld = src => { if (!imgs.has(src)) imgs.set(src, new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; })); return imgs.get(src); };
  async function setMeta(set) {
    return S.cassetteLayers[set] || [];
  }
  async function setupSet(set) {
    const list = await setMeta(set), by = {}; let tc = 0;
    for (const l of list) { const k = l.name === 'Tape Center' ? 'Tape Center#' + tc++ : l.name; by[k] = l; }
    return by;
  }
  // recolour a grey shell layer to another colour (keeps its shading)
  async function tinted(set, layer, hex) {
    const key = set + layer.file + hex;
    if (urls.has(key)) return urls.get(key);
    const p = (async () => {
      const im = await ld(A + 'cassette/' + set + '/' + layer.file); if (!im) return '';
      const c = S.newCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height), px = d.data, n = parseInt(hex.slice(1), 16), R = (n >> 16) & 255, G = (n >> 8) & 255, B = n & 255;
      for (let i = 0; i < px.length; i += 4) { const g = (px[i] + px[i + 1] + px[i + 2]) / 3 / BASE_GRAY; px[i] = Math.min(255, R * g); px[i + 1] = Math.min(255, G * g); px[i + 2] = Math.min(255, B * g); }
      x.putImageData(d, 0, 0);
      return await new Promise(r => c.toBlob(b => r(URL.createObjectURL(b))));
    })();
    urls.set(key, p); return p;
  }

  // tangent point from external point P to a circle (centre C, radius r), picking the side closest to `toward`
  function tangent(P, C, r, toward) {
    const dx = P.x - C.x, dy = P.y - C.y, d = Math.hypot(dx, dy);
    if (d <= r + 0.5) return { x: C.x, y: C.y + r };
    const a = Math.atan2(dy, dx), b = Math.acos(r / d);
    const c1 = { x: C.x + r * Math.cos(a + b), y: C.y + r * Math.sin(a + b) }, c2 = { x: C.x + r * Math.cos(a - b), y: C.y + r * Math.sin(a - b) };
    return Math.hypot(c1.x - toward.x, c1.y - toward.y) < Math.hypot(c2.x - toward.x, c2.y - toward.y) ? c1 : c2;
  }

  const HOLE = 52;                                                  // radius of the see-through hole in a hub
  function spindleEl(c) {                                           // the deck's drive spindle seen through a hub: black, six lugs, a pale ring
    const R = 50, cv = S.newCanvas(R * 4, R * 4), x = cv.getContext('2d'); x.scale(2, 2); x.translate(R, R);
    x.fillStyle = '#d9d7d1'; x.beginPath(); x.arc(0, 0, R * 0.94, 0, 7); x.fill();                      // pale collar
    x.fillStyle = '#0b0b0c'; x.beginPath(); x.arc(0, 0, R * 0.8, 0, 7); x.fill();
    x.fillStyle = '#242427'; for (let i = 0; i < 6; i++) { x.save(); x.rotate(i * Math.PI / 3); x.fillRect(-4.5, -R * 0.8, 9, R * 0.46); x.restore(); }
    x.fillStyle = '#141416'; x.beginPath(); x.arc(0, 0, R * 0.36, 0, 7); x.fill(); x.fillStyle = '#4a4b4f'; x.beginPath(); x.arc(-3, -3, 4, 0, 7); x.fill();
    cv.className = 'cas-spindle'; Object.assign(cv.style, { position: 'absolute', transformOrigin: '50% 50%' }); pctBox(cv, c.x - R, c.y - R, R * 2, R * 2); return cv;
  }
  const pctBox = (el, x, y, w, h) => Object.assign(el.style, { left: x / CW * 100 + '%', top: y / CH * 100 + '%', width: w / CW * 100 + '%', height: h / CH * 100 + '%' });

  // the paper label: the supplied label art with the writing erased, then the album's own title/artist drawn in the same places
  async function labelCanvas(album, slot, side, real) {
    const base = await ld(A + 'cassette/label-clean.png');
    const cv = S.newCanvas(CW, 742), x = cv.getContext('2d');
    if (real) {
      const img = await S.art.get(album, slot, 'cassette', side);
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      if (iw === 1440 && ih === 624) x.drawImage(img, 80, 96);            // a generic label made for the paper area: place it 1:1, like the built-in label art
      else S.drawCover(x, img, 0, 0, cv.width, cv.height);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(base, 0, 0); x.globalCompositeOperation = 'source-over';
      return cv;
    }
    // no label image: the supplied generic cassette label, written on in thin marker (artist = Various Artists for mixed playlists)
    const gen = await S.labelArt('cassette', { title: album.title || album.name || 'Untitled', artist: S.displayArtist(album), side });
    x.drawImage(gen, 80, 96);          // the label art is exactly the paper area (1440 x 624)
    x.globalCompositeOperation = 'destination-in'; x.drawImage(base, 0, 0); x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#0b0b0d'; x.fillRect(110, 625, 85, 85);
    x.fillStyle = '#fff'; x.font = '700 66px Helvetica, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(side, 152.5, 670);
    return cv;
  }

  // ---- the mixtape shell: a silver frame round a clear figure-eight window (green tabs, six screws, a clear head piece), with
  // blue open-reel style flanges on the hubs and the paper label across the bottom of the window. Drawn, not artwork - on the
  // outline and moulding of the "Cassette tapes" model (assets/cassette/shell-shade.png: its shape, and its relief as a grey
  // overlay, 128 = flat), so it has the same side steps, corner screws and head piece as the other shells.
  const WR = 392, RB = 318, SQ = 1.25;                                  // window circle radius, blue reel radius, canvas scale
  const LBL = { x: 190, y: 598, w: 1220, h: 176 };                     // where the mixtape label sits (a strip, like a real C-90)
  const LEDGE = [[321, 778], [1279, 778], [1322, CH], [278, CH]];   // the raised head piece along the bottom (wider at the bottom edge), as on the model
  const SCREWS = [[71, 50], [CW - 71, 50], [71, 968], [CW - 71, 968], [800, 96], [800, 856]];
  let shadeImg = null;
  const mixCache = new Map();
  const mixMemo = (k, fn) => { if (!mixCache.has(k)) mixCache.set(k, fn()); return mixCache.get(k); };
  function clearPath(x) {                                               // the see-through part of the shell
    x.beginPath(); x.arc(LEFT.x, LEFT.y, WR, 0, Math.PI * 2); x.moveTo(RIGHT.x + WR, RIGHT.y); x.arc(RIGHT.x, RIGHT.y, WR, 0, Math.PI * 2);
    x.moveTo(LEDGE[0][0], LEDGE[0][1]); for (const [X, Y] of LEDGE.slice(1)) x.lineTo(X, Y); x.closePath();
  }
  function screw(x, X, Y, r = 26) {
    const g = x.createRadialGradient(X - r * 0.3, Y - r * 0.3, 2, X, Y, r); g.addColorStop(0, '#f4f5f6'); g.addColorStop(0.6, '#a9adb2'); g.addColorStop(1, '#5d6166');
    x.fillStyle = '#4b4f54'; x.beginPath(); x.arc(X, Y, r + 5, 0, 7); x.fill();
    x.fillStyle = g; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill();
    x.strokeStyle = '#3a3d42'; x.lineWidth = r * 0.22; x.lineCap = 'round';                   // a cross-head with a star centre
    for (const a of [0.35, 0.35 + Math.PI / 2]) { x.beginPath(); x.moveTo(X + Math.cos(a) * r * 0.62, Y + Math.sin(a) * r * 0.62); x.lineTo(X - Math.cos(a) * r * 0.62, Y - Math.sin(a) * r * 0.62); x.stroke(); }
    x.fillStyle = '#2c2f33'; x.beginPath(); x.arc(X, Y, r * 0.2, 0, 7); x.fill();
  }
  function tab(x, X) {                                                  // a green write-protect tab in a top corner, with the clear notch beside it
    x.fillStyle = 'rgba(255,255,255,.28)'; x.strokeStyle = 'rgba(80,86,92,.55)'; x.lineWidth = 3;
    x.beginPath(); x.roundRect(X + (X < 800 ? 108 : -64), 2, 60, 66, 6); x.fill(); x.stroke();
    const g = x.createLinearGradient(X, 0, X + 104, 84); g.addColorStop(0, '#7ff07a'); g.addColorStop(0.5, '#3fd43a'); g.addColorStop(1, '#1f9e22');
    x.fillStyle = '#167a1a'; x.beginPath(); x.roundRect(X - 3, -2, 110, 90, 7); x.fill();
    x.fillStyle = g; x.beginPath(); x.roundRect(X, 0, 104, 84, 6); x.fill();
    x.strokeStyle = '#1b8a1e'; x.lineWidth = 3; x.strokeRect(X + 34, 22, 36, 36); x.strokeRect(X + 44, 32, 16, 16);
  }
  // the front of the shell (everything but the window is silver)
  function mixShell(side) {
    return mixMemo('shell' + side, () => {
      const c = S.newCanvas(CW * SQ, CH * SQ), x = c.getContext('2d'); x.scale(SQ, SQ);
      // brushed silver
      const g = x.createLinearGradient(0, 0, 0, CH); g.addColorStop(0, '#d9dbde'); g.addColorStop(0.45, '#bfc2c6'); g.addColorStop(1, '#a8acb1');
      x.fillStyle = g; x.beginPath(); x.rect(0, 0, CW, CH); x.fill();
      x.save(); x.clip();
      for (let i = 0; i < 2600; i++) { const y = Math.random() * CH; x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '60,64,70'},${Math.random() * 0.06})`; x.fillRect(Math.random() * CW - 200, y, 200 + Math.random() * 500, 1.2); }
      const sh = x.createLinearGradient(0, 0, CW, CH); sh.addColorStop(0, 'rgba(255,255,255,.18)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.12)');
      x.fillStyle = sh; x.fillRect(0, 0, CW, CH);
      // the model's outline and moulding (label recess rim, side steps, head-piece ribs, screw seats), then the small round pins
      if (shadeImg) { x.globalCompositeOperation = 'overlay'; x.drawImage(shadeImg, 0, 0, CW, CH); x.globalCompositeOperation = 'destination-in'; x.drawImage(shadeImg, 0, 0, CW, CH); x.globalCompositeOperation = 'source-over'; }
      else { x.globalCompositeOperation = 'destination-in'; x.beginPath(); x.roundRect(0, 0, CW, CH, 30); x.fill(); x.globalCompositeOperation = 'source-over'; }
      for (const X of [150, 1450]) { x.fillStyle = 'rgba(60,64,70,.5)'; x.beginPath(); x.arc(X, 905, 22, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(X, 905, 15, 0, 7); x.fill(); x.fillStyle = '#7d8187'; x.beginPath(); x.arc(X, 905, 5, 0, 7); x.fill(); }
      // the window: cut out, a bevel round it, then a sheet of clear plastic with its moulded ribs and the tape-counter ticks
      x.save(); clearPath(x); x.lineWidth = 10; x.strokeStyle = 'rgba(40,44,50,.55)'; x.stroke(); x.restore();
      x.globalCompositeOperation = 'destination-out'; clearPath(x); x.fill('nonzero'); x.globalCompositeOperation = 'source-over';
      x.save(); clearPath(x); x.clip('nonzero');
      const cl = x.createLinearGradient(0, 0, CW * 0.6, CH); cl.addColorStop(0, 'rgba(255,255,255,.16)'); cl.addColorStop(0.35, 'rgba(255,255,255,.03)'); cl.addColorStop(0.55, 'rgba(255,255,255,.12)'); cl.addColorStop(0.62, 'rgba(255,255,255,.02)'); cl.addColorStop(1, 'rgba(220,228,236,.08)');
      x.fillStyle = cl; x.fillRect(0, 0, CW, CH);
      x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 3;
      for (const C of [LEFT, RIGHT]) { x.beginPath(); x.arc(C.x, C.y, WR - 16, 0, 7); x.stroke(); }
      x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 2.5; for (const y of [352, 404]) { x.beginPath(); x.moveTo(130, y); x.lineTo(1470, y); x.stroke(); }
      x.fillStyle = 'rgba(255,255,255,.55)'; for (let X = 676; X <= 924; X += 31) x.fillRect(X, 488, 6, 18);
      // the clear head piece: guide holes
      for (const X of [428, 1172]) { x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 4; x.beginPath(); x.arc(X, 965, 32, 0, 7); x.stroke(); x.beginPath(); x.arc(X, 965, 18, 0, 7); x.stroke(); }
      x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 2.5; for (let k = 0; k < 13; k++) { const y = 800 + k * 17, t = (y - 778) / (CH - 778), xl = 321 - 43 * t + 14; x.beginPath(); x.moveTo(xl, y); x.lineTo(CW - xl, y); x.stroke(); }
      x.restore();
      x.restore();
      // the head piece stands proud of the shell: a shadow round it on the frame, a lit top edge and bevelled sides
      const ledge = () => { x.beginPath(); x.moveTo(LEDGE[0][0], LEDGE[0][1]); for (const [X, Y] of LEDGE.slice(1)) x.lineTo(X, Y); x.closePath(); };
      x.save(); x.beginPath(); x.rect(0, 0, CW, CH); x.moveTo(LEDGE[0][0], LEDGE[0][1]); for (const [X, Y] of LEDGE.slice(1)) x.lineTo(X, Y); x.closePath(); x.clip('evenodd');
      x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 16; x.shadowOffsetY = -2; ledge(); x.lineWidth = 6; x.strokeStyle = 'rgba(40,44,50,.8)'; x.stroke(); x.restore();
      x.save(); ledge(); x.clip();
      x.lineJoin = 'round'; x.lineWidth = 7; x.strokeStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.moveTo(LEDGE[0][0], LEDGE[0][1]); x.lineTo(LEDGE[1][0], LEDGE[1][1]); x.stroke();
      x.lineWidth = 12; x.strokeStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.moveTo(LEDGE[3][0], LEDGE[3][1]); x.lineTo(LEDGE[0][0], LEDGE[0][1]); x.stroke();
      x.strokeStyle = 'rgba(40,44,50,.32)'; x.beginPath(); x.moveTo(LEDGE[1][0], LEDGE[1][1]); x.lineTo(LEDGE[2][0], LEDGE[2][1]); x.stroke();
      const lg = x.createLinearGradient(0, 798, 0, CH); lg.addColorStop(0, 'rgba(255,255,255,.14)'); lg.addColorStop(1, 'rgba(255,255,255,.04)'); x.fillStyle = lg; x.fillRect(0, 798, CW, CH);
      // the square holes in the head piece (beside the guide holes)
      for (const X of [583, 1017]) { const hx = X - 20; x.fillStyle = 'rgba(30,32,36,.55)'; x.beginPath(); x.roundRect(hx, 917, 40, 40, 8); x.fill(); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 2; x.stroke(); }
      x.restore();
      // the silver boss under the bottom screw, tabs, screws
      x.fillStyle = '#b5b8bd'; x.beginPath(); x.arc(800, 856, 46, 0, 7); x.fill(); x.strokeStyle = 'rgba(60,64,70,.4)'; x.lineWidth = 3; x.stroke();
      tab(x, 112); tab(x, CW - 112 - 104);
      for (const [X, Y] of SCREWS) screw(x, X, Y);
      return c;
    });
  }
  // behind the window: the back half's inside (pale grey), with holes at the hubs for the drive spindles
  function mixBack() {
    return mixMemo('back', () => {
      const c = S.newCanvas(CW, CH), x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, CH); g.addColorStop(0, '#e6e7e9'); g.addColorStop(1, '#c9cbce');
      clearPath(x); x.fillStyle = g; x.fill('nonzero');
      x.globalCompositeOperation = 'destination-out'; for (const C of [LEFT, RIGHT]) { x.beginPath(); x.arc(C.x, C.y, HOLE, 0, 7); x.fill(); }
      return c;
    });
  }
  // a blue open-reel style flange on the hub: three windows onto the tape pack, the white hub with its drive teeth
  function mixReel(flip) {
    return mixMemo('reel' + flip, () => {
      const q = 2, D = RB * 2, c = S.newCanvas(D * q, D * q), x = c.getContext('2d'); x.scale(q, q); x.translate(RB, RB);
      const g = x.createRadialGradient(-60, -80, 20, 0, 0, RB); g.addColorStop(0, '#7fd3f7'); g.addColorStop(0.55, '#2fa7e2'); g.addColorStop(1, '#1678b8');
      x.globalAlpha = 0.93; x.fillStyle = g; x.beginPath(); x.arc(0, 0, RB, 0, 7); x.fill(); x.globalAlpha = 1;
      if (x.createConicGradient) {                                       // the anodised sheen
        const k = x.createConicGradient(0.6, 0, 0); [0, .12, .25, .37, .5, .62, .75, .87, 1].forEach((p, i) => k.addColorStop(p, i % 2 ? 'rgba(255,255,255,.22)' : 'rgba(0,30,60,.12)'));
        x.fillStyle = k; x.beginPath(); x.arc(0, 0, RB, 0, 7); x.fill();
      }
      x.strokeStyle = 'rgba(10,60,110,.6)'; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, RB - 3, 0, 7); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, RB - 14, 0, 7); x.stroke();
      // three windows and three small holes, cut right through; the print sits on the spokes between the windows
      const win = i => i * Math.PI * 2 / 3 + (flip ? Math.PI / 3 : 0) - Math.PI / 6, s = 0.42;
      x.fillStyle = '#0d3f78'; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (let i = 0; i < 3; i++) {
        x.save(); x.rotate(win(i) + Math.PI / 3 + Math.PI / 2); x.translate(0, -222);
        x.font = '900 36px "Arial Black", Helvetica, Arial, sans-serif'; x.fillText(['MIXTAPE', 'C-90', 'Bias/METAL'][i], 0, -6);
        x.font = '600 21px Helvetica, Arial, sans-serif'; x.fillText(['DIGI-DECK', '2 x 45 MIN', 'EQ/70µs'][i], 0, 26);
        x.restore();
      }
      x.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 3; i++) {
        const a = win(i);
        x.beginPath(); x.arc(0, 0, 284, a - s, a + s); x.arc(0, 0, 150, a + s * 0.8, a - s * 0.8, true); x.closePath();
        x.lineJoin = 'round'; x.lineWidth = 22; x.fill(); x.stroke();
      }
      x.beginPath(); x.arc(0, 0, R_F * 0.68, 0, 7); x.fill();              // the standard hub sits behind it; its toothed centre shows through
      x.globalCompositeOperation = 'source-over';
      return c;
    });
  }
  async function mixLabel(album, slot, side) {
    const src = album[slot];
    if (src) { const im = await S.loadImage(src).catch(() => null); const w = im && (im.naturalWidth || im.width), h = im && (im.naturalHeight || im.height); if (im && Math.abs(w / h - LBL.w / LBL.h) < 0.4) return im; }
    return S.mixtapeArt.label(album, side);                              // older mixtapes (big labels) and the blank: drawn now
  }
  async function buildMixFace(album, slot, side, load) {
    shadeImg = shadeImg || await ld(A + 'cassette/shell-shade.png');
    const face = S.el('div', { class: 'cas-face mix' }), f = { el: face, side, clear: true, load, angL: 0, angR: 0 };
    const put = (cv, x, y, w, h, cls) => { if (cls) cv.className = cls; pctBox(cv, x, y, w, h); face.append(cv); return cv; };
    const by = await setupSet('clear'), layer = name => { const l = by[name]; if (!l) return; const im = S.el('img', { src: A + 'cassette/clear/' + l.file, draggable: 'false' }); pctBox(im, l.x, l.y, l.w, l.h); face.append(im); };
    put(mixBack(), 0, 0, CW, CH, 'cas-winback');
    f.spL = spindleEl(LEFT); f.spR = spindleEl(RIGHT); face.append(f.spL, f.spR);
    layer('Tape guids');
    f.packL = S.el('div', { class: 'pack', style: { backgroundImage: `url(${A}cassette/pack.png)` } }); f.packR = S.el('div', { class: 'pack', style: { backgroundImage: `url(${A}cassette/pack.png)` } });
    pctBox(f.packL, LEFT.x - R_MAX, LEFT.y - R_MAX, R_MAX * 2, R_MAX * 2); pctBox(f.packR, RIGHT.x - R_MAX, RIGHT.y - R_MAX, R_MAX * 2, R_MAX * 2); face.append(f.packL, f.packR);
    // each reel: the blue flange with the tapes' usual hub in its middle, turning together
    const reel = (flip, img) => {
      const d = S.el('div'), fl = mixReel(flip).cloneNode(), hub = S.el('img', { src: A + 'cassette/' + img, draggable: 'false' });
      fl.getContext('2d').drawImage(mixReel(flip), 0, 0);
      Object.assign(fl.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
      const k = (RB - R_F) / (RB * 2) * 100; Object.assign(hub.style, { position: 'absolute', left: k + '%', top: k + '%', width: R_F / RB * 100 + '%', height: R_F / RB * 100 + '%' });
      d.append(hub, fl); return d;                                       // hub under the flange
    };
    f.hubL = reel(0, 'hub-l.png'); f.hubR = reel(1, 'hub-r.png');
    put(f.hubL, LEFT.x - RB, LEFT.y - RB, RB * 2, RB * 2, 'hub'); put(f.hubR, RIGHT.x - RB, RIGHT.y - RB, RB * 2, RB * 2, 'hub');
    layer('Shield'); layer('Presure pad'); layer('Tape Path');
    put(mixShell(side), 0, 0, CW, CH, 'cas-shell');
    const lb = await mixLabel(album, slot, side), lc = S.newCanvas(LBL.w * 2, LBL.h * 2), lx = lc.getContext('2d');
    lx.drawImage(lb, 0, 0, lc.width, lc.height);
    put(lc, LBL.x, LBL.y, LBL.w, LBL.h, 'cas-label mix-label');
    setPacks(f, 0);
    return f;
  }
  const isMix = album => album && album.release_type === 'mixtape';

  async function buildFace(album, slot, side, col, info, load) {
    if (isMix(album)) return buildMixFace(album, slot, side, load);
    const smoke = col.id === 'smoke', clear = col.id === 'clear' || smoke;
    const set = clear ? 'clear' : col.id === 'white' ? 'white' : 'black';
    const by = await setupSet(set), seq = clear ? STACK.clear : STACK.opaque;
    const recolour = !clear && col.id !== 'black' && col.id !== 'white' && col.hex;
    const face = S.el('div', { class: 'cas-face' }), f = { el: face, side, clear, load, angL: 0, angR: 0 };
    for (const name of seq) {
      if (name === 'PACKS') {
        f.packL = S.el('div', { class: 'pack', style: { backgroundImage: `url(${A}cassette/pack.png)` } }); f.packR = S.el('div', { class: 'pack', style: { backgroundImage: `url(${A}cassette/pack.png)` } });
        f.hubL = S.el('img', { class: 'hub', src: A + 'cassette/hub-l.png', draggable: 'false' }); f.hubR = S.el('img', { class: 'hub', src: A + 'cassette/hub-r.png', draggable: 'false' });
        pctBox(f.packL, LEFT.x - R_MAX, LEFT.y - R_MAX, R_MAX * 2, R_MAX * 2); pctBox(f.packR, RIGHT.x - R_MAX, RIGHT.y - R_MAX, R_MAX * 2, R_MAX * 2);
        pctBox(f.hubL, LEFT.x - R_F, LEFT.y - R_F, R_F * 2, R_F * 2); pctBox(f.hubR, RIGHT.x - R_F, RIGHT.y - R_F, R_F * 2, R_F * 2);
        face.append(f.packL, f.packR, f.hubL, f.hubR); continue;
      }
      if (name === 'LABEL') {
        const real = album[slot] || album.label_a;
        const cv = await labelCanvas(album, slot, side, real); cv.className = 'cas-label'; pctBox(cv, 0, 0, CW, 742); face.append(cv); continue;
      }
      const l = by[name]; if (!l) continue;
      let src = A + 'cassette/' + set + '/' + l.file;
      if (recolour && TINTED.has(name)) src = await tinted(set, l, col.hex) || src;
      const im = S.el('img', { src, draggable: 'false' }); pctBox(im, l.x, l.y, l.w, l.h);
      if (l.opacity < 1) im.style.opacity = l.opacity;
      if (smoke && TINTED.has(name)) im.style.filter = 'brightness(.3) saturate(.4)';
      face.append(im);
    }
    // the first PACKS layer of opaque shells sits below the shell: insert it at the bottom
    if (!clear) {
      f.packL = S.el('div', { class: 'pack', style: { backgroundImage: `url(${A}cassette/pack.png)` } }); f.packR = S.el('div', { class: 'pack', style: { backgroundImage: `url(${A}cassette/pack.png)` } });
      f.hubL = S.el('img', { class: 'hub', src: A + 'cassette/hub-l.png', draggable: 'false' }); f.hubR = S.el('img', { class: 'hub', src: A + 'cassette/hub-r.png', draggable: 'false' });
      pctBox(f.packL, LEFT.x - R_MAX, LEFT.y - R_MAX, R_MAX * 2, R_MAX * 2); pctBox(f.packR, RIGHT.x - R_MAX, RIGHT.y - R_MAX, R_MAX * 2, R_MAX * 2);
      pctBox(f.hubL, LEFT.x - R_F, LEFT.y - R_F, R_F * 2, R_F * 2); pctBox(f.hubR, RIGHT.x - R_F, RIGHT.y - R_F, R_F * 2, R_F * 2);
      face.prepend(f.packL, f.packR, f.hubL, f.hubR);
    }
    // pale backing behind the windows, so tape (dark) reads against empty space (light) exactly like the supplied art
    // (the hub centres are cut out of it, and a black drive spindle sits in each one, so the hubs look hollow)
    const back = S.newCanvas(944 * 2, 276 * 2); back.className = 'cas-winback'; pctBox(back, 327, 291, 944, 276);
    { const x = back.getContext('2d'); x.scale(2, 2); const g = x.createLinearGradient(0, 0, 0, 276); g.addColorStop(0, '#fbfaf6'); g.addColorStop(1, '#e9e5da');
      x.fillStyle = g; x.beginPath(); x.roundRect(0, 0, 944, 276, [132, 132, 132, 132]); x.fill();
      x.globalCompositeOperation = 'destination-out'; for (const c of [LEFT, RIGHT]) { x.beginPath(); x.arc(c.x - 327, c.y - 291, HOLE, 0, 7); x.fill(); } }
    f.spL = spindleEl(LEFT); f.spR = spindleEl(RIGHT);
    face.prepend(f.spL, f.spR); face.prepend(back);
    setPacks(f, 0);
    return f;
  }

  // tape is conserved: area(supply) + area(take-up) stays constant. load = how much of a full reel is on the tape.
  function setPacks(f, frac) {
    const a = R_MIN * R_MIN, area = f.load * (R_MAX * R_MAX - a);
    f.rSup = Math.sqrt(a + area * (1 - frac)); f.rTake = Math.sqrt(a + area * frac);
    f.packL.style.clipPath = `circle(${f.rSup / (R_MAX * 2) * 100}% at 50% 50%)`; f.packR.style.clipPath = `circle(${f.rTake / (R_MAX * 2) * 100}% at 50% 50%)`;
  }

  const KEYS = [121, 421, 722, 1022, 1323];   // transport key columns in the deck art (y 612, 288 x 168)
  const dpct = (el, x, y, w, h) => Object.assign(el.style, { left: x / DW * 100 + '%', top: y / DH * 100 + '%', width: w / DW * 100 + '%', height: h / DH * 100 + '%' });

  class CassetteStage {
    constructor(host, opts = {}) {
      this.rec = opts.recorder || null;                     // the mixtape recorder drives this deck (S.rec)
      this.host = host; this.spin = 0; this.faces = []; this.rot = 0; this.busy = false; this.album = null; this.t = 0;
      this.lvl = [0, 0]; this.build();
      this._ro = new ResizeObserver(() => this.layout()); this._ro.observe(host);
    }
    build() {
      const e = S.el;
      this.deck = e('div', { class: 'deck' });
      this.art = e('img', { class: 'deck-art', draggable: 'false' }); this.artB = S.skin.bind(this.art, A + 'deck/deck-normal.png');
      this.stageEl = e('div', { class: 'cas-stage' });
      this.flipper = e('div', { class: 'cas-flip' });
      this.slots = [e('div', { class: 'cas-slot front' }), e('div', { class: 'cas-slot back' })];
      this.edges = ['l', 'r', 't', 'b'].map(k => e('div', { class: 'cas-edge ' + k }));
      this.flipper.append(...this.edges, ...this.slots); this.stageEl.append(this.flipper);
      this.lcd = S.newCanvas(1344, 560); this.lcd.className = 'deck-live';
      const b = (title, fn, cls = '') => { const k = e('button', { class: 'deck-key ' + cls, title, onclick: fn }); S.skin.bind(k, `${A}deck/keys/${cls || title.toLowerCase()}.png`, 'bg'); return k; };
      if (this.rec) {
        // the recorder's keys: REC, PAUSE, STOP, EJECT (save the mixtape), FLIP - the key art with its own symbol on top
        const R = this.rec, rk = (title, sym, fn, cls) => { const k = b(title, fn, cls); k.classList.add('rec-key'); k.append(e('span', { class: 'rec-sym ' + (title === 'Record' ? 'red' : '') }, ...sym)); return k; };
        this.recKey = rk('Record', ['●', e('small', {}, 'REC')], () => R.record(), 'prev');
        this.playKey = rk('Pause', ['❚❚', e('small', {}, 'PAUSE')], () => R.pause(), 'play');
        this.flipKey = b('Flip the tape', () => R.flip(), 'flip');
        this.keyEls = [this.recKey, this.playKey, rk('Stop', ['■', e('small', {}, 'STOP')], () => R.stop(), 'stop'), rk('Eject - save the mixtape', ['⏏', e('small', {}, 'EJECT')], () => R.eject(), 'next'), this.flipKey];
        this.inKnob = e('button', { class: 'deck-inknob', title: 'Input - what is recorded', onclick: () => R.inputMenu(this.inKnob) });
      } else {
      this.playKey = b('Play / Pause', () => S.app.togglePlay(), 'play'); this.flipKey = b('Flip cassette', () => S.app.manualFlip(), 'flip');
      this.keyEls = [b('Previous', () => S.app.prev(), 'prev'), this.playKey, b('Stop', () => S.app.stop(), 'stop'), b('Next', () => S.app.next(), 'next'), this.flipKey];
      }
      this.knobB = e('div', { class: 'deck-knob', title: 'Volume (drag or scroll)' }, S.skin.bind(e('img', { draggable: 'false' }), A + 'deck/knob-output.png').el);
      this.deck.append(this.art, this.stageEl, this.lcd, ...this.keyEls, this.knobB);
      if (this.inKnob) { this.deck.append(this.inKnob); dpct(this.inKnob, 1709, 79, 152, 152); this.deck.classList.add('recorder'); }
      this.host.append(this.deck);
      dpct(this.stageEl, 237, 170, 501, 501 / AR); dpct(this.lcd, 940, 70, 672, 280);
      this.keyEls.forEach((k, i) => dpct(k, KEYS[i], 612, 288, 168)); dpct(this.knobB, 1709, 319, 152, 152);
      this.side = 'A'; this.counter = '0000'; this.timeStr = '0:00'; this.single = false;
      this.setupKnob();
    }
    setupKnob() { // the lower knob is the volume control
      const set = v => S.app.volume(v - S.app.audio.volume);
      this.knobB.addEventListener('wheel', e => { e.preventDefault(); S.app.volume(e.deltaY < 0 ? 0.05 : -0.05); }, { passive: false });
      this.knobB.addEventListener('pointerdown', e => {
        e.preventDefault(); const y0 = e.clientY, v0 = S.app.audio.volume;
        const mv = m => set(S.clamp(v0 + (y0 - m.clientY) / 160, 0, 1));
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      });
    }
    layout() {
      const W = this.host.clientWidth, H = this.host.clientHeight;
      if (!W || !H) return;
      const Dw = Math.max(520, Math.min(W - 30, (H - 30) / (DH / DW))), Dh = Dw * DH / DW;
      this.Dw = Dw;
      Object.assign(this.deck.style, { width: Dw + 'px', height: Dh + 'px', left: (W - Dw) / 2 + 'px', top: (H - Dh) / 2 + 'px' });
      this.deck.style.setProperty('--d', Dw + 'px');
      const Cw = Dw * 501 / DW;
      this.stageEl.style.setProperty('--t', Cw * 0.085 + 'px');
    }
    visIndex() { return Math.round(this.rot / 180) % 2; }
    // At rest the cassette is drawn flat (no 3D transform, no back-face culling) so no GPU layer can show a stale or mirrored face;
    // the 3D rotation is only used while it is actually turning.
    settle() {
      const v = this.visIndex();
      this.flipper.style.transform = 'none';
      this.slots.forEach((el, k) => { el.classList.add('rest'); el.style.visibility = k === v ? 'visible' : 'hidden'; });
      // (its edges are only for when it turns over: at rest, and sliding out of its case, they showed as a dark box round it)
      if (this.edges) this.edges.forEach(e => { e.style.visibility = 'hidden'; });
    }
    unsettle() {
      this.flipper.style.transform = `rotateY(${this.rot}deg)`;
      this.slots.forEach(el => { el.classList.remove('rest'); el.style.visibility = 'visible'; });
      if (this.edges) this.edges.forEach(e => { e.style.visibility = ''; });
    }

    sideLoad(info, side) {
      if (info.type === 'album') return 1;
      const dur = this.album.tracks.filter(t => t.side === side).reduce((a, t) => a + (t.duration || 0), 0);
      return S.clamp(dur / (30 * 60), 0.1, 0.7);   // a single only carries a small amount of tape
    }
    async fill(slotIdx, side) {
      const sides = S.sidesOf(this.album.tracks), i = Math.max(0, sides.indexOf(side));
      const col = S.colorOf(S.TAPE_COLORS, this.album.color), info = S.releaseInfo(this.album, 'cassette');
      const f = await buildFace(this.album, 'label_' + side.toLowerCase(), side, col, info, this.sideLoad(info, side));
      this.slots[slotIdx].replaceChildren(f.el);
      this.faces[slotIdx] = f;
    }
    async setAlbum(album) {
      this.album = album; S.normalizeSides(album, 'cassette');
      const sides = S.sidesOf(album.tracks);
      this.rot = 0; this.flipper.style.transform = 'rotateY(0deg)'; this.faces = []; this.unsettle();
      const first = sides[0] || 'A', pair = S.partnerSide(first);       // the other side of the same tape
      await this.fill(0, first);
      await this.fill(1, sides.includes(pair) ? pair : sides[1] || pair);
      this.paintEdges(S.colorOf(S.TAPE_COLORS, album.color), isMix(album)); this.settle();
      this.side = first; this.single = S.releaseInfo(album, 'cassette').type === 'single';
      this.artB.set(A + (this.single ? 'deck/deck-single.png' : 'deck/deck-normal.png'));
      this.flipKey.style.display = sides.length > 1 ? '' : 'none';
      this.layout();
      this.stageEl.animate([{ transform: 'translateY(-60%) scale(1.05)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1 }], { duration: 700, easing: 'ease-out' });
    }
    paintEdges(col, mix) {
      const clear = !mix && (col.id === 'clear' || col.id === 'smoke');
      this.stageEl.style.setProperty('--edge', mix ? '#9a9ea4' : clear ? '#ffffff33' : col.id === 'black' ? '#242528' : col.id === 'white' ? '#a9aaad' : S.shade(col.hex, -0.28));
      this.edges.forEach(el => el.classList.toggle('clear', clear));
    }
    currentSide() { return this.faces[this.visIndex()]?.side || 'A'; }
    // for the library animations
    recordRect() { this.stageEl.getAnimations().forEach(a => a.finish()); return this.stageEl.getBoundingClientRect(); }
    hideRecord(h) { this.stageEl.style.opacity = h ? 0 : ''; }      // (the slots set their own visibility, so opacity is what hides it)

    async swapTape(side) {              // eject the tape and slot in the next one of the set
      const from = this.rot, to = from + 180;
      await this.flipper.animate([{ transform: `translateY(0) scale(1) rotateY(${from}deg)`, opacity: 1 }, { transform: `translateY(-70%) scale(1.1) rotateX(18deg) rotateY(${from}deg)`, opacity: 0 }], { duration: 650, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
      this.rot = to;
      await this.flipper.animate([{ transform: `translateY(-70%) scale(1.1) rotateX(18deg) rotateY(${to}deg)`, opacity: 0 }, { transform: `translateY(0) scale(1) rotateY(${to}deg)`, opacity: 1 }], { duration: 750, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' }).finished.catch(() => {});
      this.flipper.getAnimations().forEach(a => a.cancel()); this.flipper.style.opacity = ''; this.rot = to % 360; this.flipper.style.transform = `rotateY(${this.rot}deg)`;
    }
    async flipTo(side) {
      if (this.busy || this.currentSide() === side) return;
      this.busy = true; this.unsettle();
      const hidden = this.visIndex() ^ 1, swap = S.discOf(side, 'cassette') !== S.discOf(this.currentSide(), 'cassette');
      if (this.faces[hidden]?.side !== side) await this.fill(hidden, side);
      if (swap) { await this.swapTape(side); this.settle(); this.side = side; await new Promise(r => setTimeout(r, 300)); this.busy = false; return; }
      const from = this.rot, to = from + 180;
      const anim = this.flipper.animate([
        { transform: `translateY(0) scale(1) rotateX(0deg) rotateY(${from}deg)` },
        { transform: `translateY(-38%) scale(1.15) rotateX(24deg) rotateY(${from + 90}deg)`, offset: 0.5 },
        { transform: `translateY(0) scale(1) rotateX(0deg) rotateY(${to}deg)` }
      ], { duration: 1500, easing: 'cubic-bezier(.45,0,.2,1)' });
      await anim.finished.catch(() => {});
      this.rot = to % 360; this.flipper.style.transform = `rotateY(${this.rot}deg)`; this.settle();
      this.side = side;
      await new Promise(r => setTimeout(r, 300));
      this.busy = false;
    }

    // live parts of the display, drawn at 2x deck-art pixels over the display's baked (unlit) bars: lit segments, counter, side, time
    drawDisplay(dt, playing) {
      const LC = (S.skin && S.skin.lcd()) || '#62e8ff'; const c = this.lcd, x = c.getContext('2d');
      x.clearRect(0, 0, c.width, c.height);
      const segs = 26, X0 = 462, PITCH = 31.28, SW = 22, DB0 = -40, DB1 = 3, BAR = [{ y: 112, h: 92 }, { y: 260, h: 92 }];
      const live = this.rec ? (this.rec.state !== 'stop' || this.rec.connected ? this.rec.levels() : null) : playing && !this.busy ? S.meter.read() : null;   // real signal level, dB
      this.pk = this.pk || [0, 0]; this.pkT = this.pkT || [0, 0];
      for (let ch = 0; ch < 2; ch++) {
        let target = 0;
        if (live) target = S.clamp((live[ch] - DB0) / (DB1 - DB0), 0, 1);
        else if (playing && !S.meter.ok) { const t = this.t * (3.1 + ch * 0.7) + ch * 9; target = S.clamp(0.42 + 0.22 * Math.sin(t) + 0.18 * Math.sin(t * 2.3 + 1) + 0.12 * Math.sin(t * 5.1), 0, 1); }
        this.lvl[ch] += (target - this.lvl[ch]) * (1 - Math.exp(-dt * (target > this.lvl[ch] ? 40 : 6)));
        if (this.lvl[ch] >= this.pk[ch]) { this.pk[ch] = this.lvl[ch]; this.pkT[ch] = 0.9; }
        else { this.pkT[ch] -= dt; if (this.pkT[ch] < 0) this.pk[ch] = Math.max(this.lvl[ch], this.pk[ch] - dt * 0.5); }
        const lit = Math.round(this.lvl[ch] * segs), pkSeg = Math.min(segs - 1, Math.round(this.pk[ch] * segs) - 1);
        for (let k = 0; k < segs; k++) {
          const on = k < lit || (k === pkSeg && this.pk[ch] > 0.03);
          if (!on) continue;
          x.fillStyle = k >= segs * 0.84 ? '#ff8a4d' : LC; x.shadowColor = k >= segs * 0.84 ? '#ff6a2a' : LC; x.shadowBlur = 12;
          x.fillRect(X0 + k * PITCH, BAR[ch].y, SW, BAR[ch].h);
        }
      }
      x.shadowBlur = 16; x.shadowColor = LC; x.fillStyle = LC; x.textBaseline = 'alphabetic';
      const LCD = { on: LC, off: LC + '16', glow: 16 };
      S.segText(x, this.counter, 70, 160, 92, LCD);
      x.shadowBlur = 8; x.font = '700 40px Helvetica, Arial, sans-serif'; x.fillText('SIDE ' + this.side, 70, 454);
      S.segText(x, this.timeStr.padStart(5, ' '), 70, 506, 40, { ...LCD, glow: 8 });
      if (this.rec) {
        // recorder: the REC lamp (flashing in pause), what is being recorded and the time left on the side
        const R = this.rec, on = R.state === 'rec' || R.state === 'hold' || (R.state === 'pause' && Math.floor(this.t * 2) % 2 === 0);
        x.shadowBlur = on ? 18 : 0; x.shadowColor = '#ff3b30'; x.fillStyle = on ? '#ff3b30' : '#ff3b3022';
        x.beginPath(); x.arc(300, 430, 16, 0, 7); x.fill(); x.font = '700 40px Helvetica, Arial, sans-serif'; x.fillText('REC', 326, 444);
        x.shadowBlur = 8; x.shadowColor = LC; x.fillStyle = LC; x.font = '700 34px Helvetica, Arial, sans-serif';
        x.fillText('IN  ' + R.inputLabel(), 462, 444);
        const left = Math.max(0, R.SIDE_SECS - (R.pos[R.side] || 0));
        x.textAlign = 'right'; x.fillText(`-${S.fmt(left)}`, 1300, 506); x.textAlign = 'left';
      }
    }

    frame(dt, st) {
      this.t += dt;
      const target = (st.playing || st.vphase) && !this.busy ? 1 : 0;
      // spins up quickly; STOP halts the reels at once (no wind-down); fast forward / rewind: the reels race (about 18x), backwards for rewind
      if (st.winding) this.spin += (18 * st.winding - this.spin) * (1 - Math.exp(-dt * 3));
      else if (target) this.spin += (1 - this.spin) * (1 - Math.exp(-dt * 5)); else this.spin = 0;
      const frac = S.clamp(st.sideFrac || 0, 0, 1);
      for (const f of this.faces) {
        if (!f) continue;
        setPacks(f, frac);
        f.angL -= (TAPE_MM_S / (f.rSup / PX_MM)) * 180 / Math.PI * dt * this.spin;
        f.angR -= (TAPE_MM_S / (f.rTake / PX_MM)) * 180 / Math.PI * dt * this.spin;
        f.hubL.style.transform = f.packL.style.transform = `rotate(${f.angL}deg)`; f.hubR.style.transform = f.packR.style.transform = `rotate(${f.angR}deg)`;
        if (f.spL) { f.spL.style.transform = `rotate(${f.angL}deg)`; f.spR.style.transform = `rotate(${f.angR}deg)`; }
      }
      this.counter = String(Math.floor((st.sideTime || 0) * 0.9)).padStart(4, '0').slice(-4);
      this.timeStr = S.fmt(st.sideTime || 0);
      (this.recKey || this.playKey).classList.toggle('lit', st.playing);
      if (this.rec) this.playKey.classList.toggle('lit', this.rec.state === 'pause');
      const vol = S.app.audio.volume; this.knobB.style.transform = `rotate(${-135 + vol * 270 - 73}deg)`;
      this.drawDisplay(dt, st.playing);
      this.deck.classList.toggle('playing', st.playing);
    }
    destroy() { this._ro.disconnect(); this.deck.remove(); }
  }
  // one side of a tape as a free-standing element (library animations); fill its parent
  S.cassetteFace = async (album, side) => {
    const col = S.colorOf(S.TAPE_COLORS, album.color), info = S.releaseInfo(album, 'cassette');
    const load = info.type === 'album' ? 1 : S.clamp(album.tracks.filter(t => t.side === side).reduce((a, t) => a + (t.duration || 0), 0) / 1800, 0.1, 0.7);
    return (await buildFace(album, 'label_' + side.toLowerCase(), side, col, info, load)).el;
  };
  // the shell's outline (the model's, from shell-shade.png) in the edge colour: stacked between the two faces it gives the tape its
  // thickness in the case animation, following its corners and head piece instead of a square box round it
  S.cassetteSlice = async album => {
    const ol = shadeImg || (shadeImg = await ld(A + 'cassette/shell-shade.png')); if (!ol) return null;
    const c = S.newCanvas(800, 510), x = c.getContext('2d'); x.drawImage(ol, 0, 0, c.width, c.height);
    const e = S.cassetteEdge(album); x.globalCompositeOperation = 'source-in'; x.fillStyle = /^#[0-9a-f]{8}$/i.test(e) ? '#c5ccd4' : e; x.fillRect(0, 0, c.width, c.height);
    return c;
  };
  S.cassetteEdge = album => { if (isMix(album)) return '#9a9ea4'; const col = S.colorOf(S.TAPE_COLORS, album.color); return col.id === 'clear' || col.id === 'smoke' ? '#d9dee455' : col.id === 'black' ? '#242528' : col.id === 'white' ? '#a9aaad' : S.shade(col.hex, -0.28); };
  S.stages = S.stages || {};
  S.stages.cassette = CassetteStage;
})(window.S);
