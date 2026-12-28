// The arcade player's picture: the Blue Upright cabinet, the four screens beside it, the connector the boards plug into and the
// cables joining them, as Emmanuel laid them out (a drawing 1612 x 990 units big, scaled to the window as one piece).
//
// The parts are pictures (assets/arcade/player, made by tools/arcade-player/make.py) with their openings cut out. They're painted
// on two canvases the size of the stage: the back one holds the cables, the shadows and the far edge of the connector's slot, the
// front one everything else. What's shown on the screens, and the board, sit between the two (arcade.js puts them there), so a
// board goes down behind the connector's face and the joystick stands in front of the monitor.
//
// Themes: the white plastic, the blue trim and the dark bezels are each recoloured (tint). The Original theme leaves the pictures as
// they are.
(function (S) {
  const el = S.el, DIR = '../../assets/arcade/player/', DW = 1612, DH = 990;
  const SHORT = { w: 518, h: 244, glass: [45.6, 37, 420.7, 164.5] }, TALL = { w: 518, h: 350, glass: [45.6, 49.9, 420.7, 242.2] };
  // where the parts stand (units), and their openings, measured from the part's top left (x, y, w, h)
  const P = {
    play:  { art: 'short', x: 12, y: 12, ...SHORT },                      // the title, what the board is doing, the time
    spec:  { art: 'short', x: 586, y: 12, ...SHORT },                     // the notes in the sound
    info:  { art: 'tall', x: 586, y: 268, ...TALL },                      // the sound hardware, the system's logo
    chips: { art: 'tall', x: 586, y: 629, ...TALL },                      // the circuit board with the game's chips
    conn:  { art: 'conn', x: 12, y: 839, w: 518, h: 139, lip: 5, slot: [57, 461], panel: [66.4, 37.8, 383.8, 55.7], trim: [52, 107, 414, 24] },
    cab:   { art: 'cab', x: 1160, y: 12, w: 440, h: 966.5, marquee: [35.6, 27, 369.2, 90.1], screen: [70.8, 212.6, 298.4, 232.2], vu: [68.6, 665.2, 297.4, 214.3], strip: [79.5, 545.8, 279.1, 32.8],
             side: [[20, 7], [80, 7.5], [140, 9], [200, 12], [260, 11], [320, 9.5], [380, 9], [440, 7.5], [500, 4], [560, 0.5], [620, 5.5], [680, 6], [800, 7], [920, 7.5]] },   // how far in its left side is, at each height
  };
  const FILES = { short: 'screen-short.png', tall: 'screen-tall.png', conn: 'connector.png', connBack: 'connector-back.png', cab: 'cabinet.png' };
  // the copper traces in the circuit picture (thousandths of its width and height: x, y, x, y...), for the pulses that run along them
  const TRACES = [[324,443,324,401,350,356,350,249],[650,431,671,394,672,66],[208,527,185,526,111,400,42,399],[960,595,914,595,873,665,817,665],[208,546,178,544,112,436,42,436],[346,442,348,422,362,398,423,398],[319,918,319,866,302,834,302,750],[384,545,584,546,627,476,725,477],[862,898,862,807,845,775,834,774],[709,935,709,889,737,836],[709,775,687,817,687,935],[683,335,683,185,694,161],[709,438,708,378,683,336],[272,351,280,369,280,445],[706,719,683,720,654,765],[793,935,793,883,802,863,801,824],[960,703,834,702],[384,641,402,642,419,667,507,667,521,662],[269,444,269,405,249,368,184,365,151,308,150,254,111,185,59,185],[384,604,408,604,425,628,481,628,510,581,586,580,633,500,761,497],[365,619,403,622,420,648,487,648,515,601,590,600,639,519,737,519,759,561,759,609],[700,554,729,554,749,588,749,610],[383,506,557,506,648,348,648,191,629,148,629,67],[650,67,650,154,660,173,660,360,563,526,383,526],[335,444,335,413,357,376,418,376,441,338,462,338],[280,743,280,829,274,846,274,917],[645,933,646,808,688,739,707,737],[802,600,814,579,848,579,865,605],[883,671,911,630,961,631],[403,704,393,683,383,676,363,679],[423,907,423,868,408,841,334,837,313,801,312,738],[209,641,129,641,93,583,42,582],[347,763,359,784,440,785,470,837,470,907],[772,933,772,881,791,846,790,821],[660,947,667,929,667,810,697,757,708,756],[336,743,336,774,352,802,419,803,453,863,454,908],[258,742,258,786,238,819,216,819],[465,67,465,149,494,202],[246,429,233,408,171,408,129,335,127,285,108,253,59,253],[436,722,399,663,384,661],[961,667,919,667,908,683,833,682],[911,559,809,559,791,589,791,610],[216,853,239,852,268,799,269,743],[42,472,115,472,171,563,209,564],[411,238,428,238,457,291],[57,228,113,228,138,272,139,320,178,387,241,388,258,418,258,445],[292,747,291,841,296,853,296,918],[317,205,316,358,302,389,302,445],[836,738,874,739,896,776,961,777],[158,773,158,701,183,661,209,661],[439,908,439,865,414,822,344,821,325,789,324,743],[291,444,292,152,256,89],[730,934,730,884,750,848],[508,213,507,186,486,147,486,66],[209,680,188,680,172,709,171,774],[716,64,713,130,694,161],[961,739,898,739,883,721,835,720],[883,794,861,756,834,756],[769,847,751,879,751,935],[546,214,546,185,549,176,549,66],[576,626,663,627,695,681,708,682],[42,508,118,508,163,584,208,584],[42,545,117,545,151,603,209,603],[507,66,507,149,520,175,521,213],[109,574,137,621,208,621],[822,505,781,578,780,611]];

  // ---------------------------------------------------------------- colours
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), css = (c, a) => a === undefined ? `rgb(${c.map(v => Math.round(v)).join(',')})` : `rgba(${c.map(v => Math.round(v)).join(',')},${a})`;
  const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f), lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  const ramp = (st, t) => { const n = st.length - 1, k = Math.min(n - 1, Math.max(0, Math.floor(t * n))), f = Math.min(1, Math.max(0, t * n - k)); return mix(st[k], st[k + 1], f); };
  const ss = (a, b, v) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t); };
  // a theme's colours for the player: body(lightness 0-1) for the plastic, trim for the blue, dark for the bezels; null = as made
  function scheme() {
    const d = S.skin && S.skin.def; if (!d || !d.ramp) return null;
    const c = d.cab || {}, st = (c.body || d.soft || d.ramp).map(rgb), g = c.g || 1.5, v = getComputedStyle(document.body), from = n => { const h = v.getPropertyValue(n).trim(); return /^#[0-9a-f]{6}$/i.test(h) ? rgb(h) : null; };
    const main = ramp(st, Math.pow(0.84, g)), far = q => q ? Math.hypot(...q.map((x, i) => x - main[i])) : -1;
    const trim = c.trim ? rgb(c.trim) : [from('--accent'), from('--accent2'), d.lcd && rgb(d.lcd)].filter(Boolean).sort((a, b) => far(b) - far(a))[0] || [58, 80, 238];
    return { body: l => ramp(st, Math.pow(Math.min(1, Math.max(0, (l - 0.2) / 0.8)), g)), main, trim, dark: st[0] };
  }
  // a picture in the theme's colours. What each pixel is: the blue trim by how blue it is; of the rest, light is plastic and dark is bezel
  function tint(im, sc) {
    const c = S.newCanvas(im.naturalWidth || im.width, im.naturalHeight || im.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); if (!sc) return c;
    let d; try { d = x.getImageData(0, 0, c.width, c.height); } catch { return c; }
    const p = d.data, B = new Float32Array(768), D = new Float32Array(768), dk = Math.max(1, lum(sc.dark)), dt = mix(sc.dark.map(v => v / dk), [1, 1, 1], 0.55);
    for (let i = 0; i < 256; i++) { const b = sc.body(i / 255); for (let k = 0; k < 3; k++) { B[i * 3 + k] = b[k]; D[i * 3 + k] = Math.min(255, i * dt[k]); } }
    for (let o = 0; o < p.length; o += 4) {
      if (!p[o + 3]) continue;
      const r = p[o], g = p[o + 1], b = p[o + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), L = (mx + mn) >> 1, wa = b === mx && b - r > 20 ? ss(22, 62, mx - mn) : 0, wb = ss(76, 118, L), j = L * 3;
      const lit = Math.min(1.12, mx / 238), wh = Math.min(1, Math.max(0, (mn - 62) / 193));
      for (let k = 0; k < 3; k++) { let v = B[j + k] * wb + D[j + k] * (1 - wb); if (wa) { const t = Math.min(255, sc.trim[k] * lit); v = v * (1 - wa) + (t + (255 - t) * wh * 0.8) * wa; } p[o + k] = v; }
    }
    x.putImageData(d, 0, 0); return c;
  }

  // ---------------------------------------------------------------- the cables
  // one thick cable straight across a gap: a collar in the trim's colour on each part, a ribbed boot, and the cable, hanging a little
  function cable(x, x0, x1, y, col, sag) {
    const R = 10.5, cl = 7, bt = 9, a = x0 + cl + bt - 3, b = x1 - cl - bt + 3, L = b - a;
    const line = () => { x.beginPath(); x.moveTo(a, y); x.bezierCurveTo(a + L * 0.3, y + sag, a + L * 0.7, y + sag, b, y); };
    x.save(); x.lineCap = 'butt';
    x.save(); x.translate(0, 9); x.strokeStyle = 'rgba(0,0,0,.28)'; for (const w of [R * 3, R * 2.4, R * 1.8]) { x.lineWidth = w; line(); x.stroke(); } x.restore();
    for (let i = 0; i <= 9; i++) { const t = i / 9; x.save(); x.translate(0, -R * 0.42 * t); x.lineWidth = 2 * R * (1 - t * 0.9); x.strokeStyle = css(mix(col.lo, col.hi, Math.pow(t, 1.35))); line(); x.stroke(); x.restore(); }
    const g = (r, lo, hi) => { const q = x.createLinearGradient(0, y - r, 0, y + r); q.addColorStop(0, css(mix(lo, hi, 0.55))); q.addColorStop(0.28, css(hi)); q.addColorStop(0.62, css(mix(lo, hi, 0.45))); q.addColorStop(1, css(lo)); return q; };
    for (const [X, s] of [[x0, 1], [x1, -1]]) {
      const c0 = X + s * cl, c1 = X + s * (cl + bt);
      x.beginPath(); x.moveTo(c0, y - R - 4); x.lineTo(c1, y - R - 0.6); x.lineTo(c1, y + R + 0.6); x.lineTo(c0, y + R + 4); x.closePath(); x.fillStyle = g(R + 4, col.bootLo, col.bootHi); x.fill();
      x.fillStyle = 'rgba(0,0,0,.45)'; for (let k = 0; k < 3; k++) { const f = (k + 0.55) / 3, h = R + 4 - 3.4 * f; x.fillRect(c0 + s * bt * f - 0.7, y - h, 1.4, h * 2); }
      const h = R + 7.5, X0 = Math.min(X - s * 4, c0); x.beginPath(); x.roundRect(X0, y - h, cl + 4, h * 2, 2.5); x.fillStyle = g(h, mix(col.trim, BLACK, 0.55), mix(col.trim, WHITE, 0.16)); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 0.9; x.stroke(); x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(c0 - (s > 0 ? 1.6 : 0) + (s > 0 ? 0 : 0.2), y - h + 2.5, 1.3, h * 2 - 5);
    }
    x.restore();
  }

  class Rig {
    constructor() {
      this.back = el('canvas', { class: 'arc-back' }); this.front = el('canvas', { class: 'arc-front' }); this.src = {}; this.art = {}; this.k = 0; this.ox = this.oy = 0; this.on = false;
      this.ready = Promise.all(Object.entries(FILES).map(async ([k, f]) => { this.src[k] = await S.loadImage(DIR + f).catch(() => null); })).then(() => { this.retint(); });
      this._off = S.skin && S.skin.onChange(() => { this.retint(); if (this.onTheme) this.onTheme(); });
    }
    destroy() { if (this._off) this._off(); }
    retint() { this.sc = scheme(); for (const k in this.src) this.art[k] = this.src[k] ? tint(this.src[k], this.sc) : null; this.paint(); }
    // the drawing fitted into the stage; false when nothing changed
    size(W, H) {
      const dpr = Math.min(2, window.devicePixelRatio || 1), k = Math.min(W / DW, H / DH); if (this.W === W && this.H === H && this.dpr === dpr) return false;
      Object.assign(this, { W, H, dpr, k, ox: (W - DW * k) / 2, oy: (H - DH * k) / 2 });
      for (const c of [this.back, this.front]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      this.paint(); return true;
    }
    // a part (or one of its openings) on the stage, in CSS pixels; grow: that many units bigger all round (under the edge of its frame)
    rect(name, key, grow = 0) { const p = P[name], b = key ? p[key] : [0, 0, p.w, p.h], k = this.k; return { left: this.ox + (p.x + b[0] - grow) * k, top: this.oy + (p.y + b[1] - grow) * k, width: (b[2] + grow * 2) * k, height: (b[3] + grow * 2) * k }; }
    // the place for a board as wide as asp times its height: standing in the connector, `inside` of its height down in the slot
    boardRect(asp, inside) {
      const c = P.conn, top = P.play.y + P.play.h + 10, foot = c.y + c.lip, room = foot - top, maxW = (c.slot[1] - c.slot[0]) * 0.985; let w = maxW, h = w / asp;
      if (h * (1 - inside) > room) { h = room / (1 - inside); w = h * asp; }
      const k = this.k, cx = c.x + (c.slot[0] + c.slot[1]) / 2; return { left: this.ox + (cx - w / 2) * k, top: this.oy + (foot - h * (1 - inside)) * k, width: w * k, height: h * k };
    }
    side(y) { const s = P.cab.side, v = y - P.cab.y; for (let i = 1; i < s.length; i++) if (v <= s[i][0]) { const f = (v - s[i - 1][0]) / (s[i][0] - s[i - 1][0]); return P.cab.x + s[i - 1][1] + (s[i][1] - s[i - 1][1]) * f; } return P.cab.x + s[s.length - 1][1]; }
    paint() {
      if (!this.k || !this.art.cab) return; const s = this.k * this.dpr, A = this.art, sc = this.sc;
      const on = c => { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(s, 0, 0, s, this.ox * this.dpr, this.oy * this.dpr); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return x; };
      let x = on(this.back);
      // the cables, two to a row: into the tabs on the screens' sides
      const trim = sc ? sc.trim : [58, 80, 238], rub = sc ? mix(sc.dark, [30, 31, 36], 0.55) : [28, 30, 35], col = { trim, lo: mix(rub, BLACK, 0.25), hi: mix(rub, WHITE, 0.5), bootLo: mix(rub, BLACK, 0.5), bootHi: mix(rub, WHITE, 0.3) };
      const R = p => p.x + p.w - 3, L = p => p.x + 3, up = p => p.y + (p.art === 'short' ? 64 : 77), dn = p => p.y + (p.art === 'short' ? 179 : 268.5);
      for (const y of [up(P.play), dn(P.play)]) { cable(x, R(P.play), L(P.spec), y, col, 4); cable(x, R(P.spec), this.side(y) + 2, y, col, 4); }
      for (const y of [up(P.info), dn(P.info)]) cable(x, R(P.info), this.side(y) + 2, y, col, 4);
      for (const y of [dn(P.chips) - 23, dn(P.chips) + 23]) cable(x, R(P.conn) - 1, L(P.chips), y, col, 4);
      for (const y of [up(P.chips), dn(P.chips)]) cable(x, R(P.chips), this.side(y) + 2, y, col, 4);
      // the parts' shadows (each part is drawn far off to the side; only its shadow lands on the canvas)
      const far = 4 * DW; for (const n of ['play', 'spec', 'info', 'chips', 'conn', 'cab']) { const p = P[n]; x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 22 * s; x.shadowOffsetX = far * s; x.shadowOffsetY = 9 * s; x.drawImage(A[p.art], p.x - far, p.y, p.w, p.h); x.restore(); }
      // the slot: its far edge, behind the board
      { const c = P.conn; if (A.connBack) x.drawImage(A.connBack, c.x, c.y, c.w, A.connBack.height / 2); const g = x.createLinearGradient(0, c.y + 1, 0, c.y + 9); g.addColorStop(0, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,.95)'); x.fillStyle = g; x.fillRect(c.x + c.slot[0] + 3, c.y + 1, c.slot[1] - c.slot[0] - 6, 8); }
      x = on(this.front);
      for (const n of ['play', 'spec', 'info', 'chips', 'conn', 'cab']) { const p = P[n]; x.drawImage(A[p.art], p.x, p.y, p.w, p.h); }
      // the glass: shade from the edge of each opening, and a streak of light across it
      const glass = (p, b, shine = 0.1) => {
        const [X, Y, W, H] = [p.x + b[0], p.y + b[1], b[2], b[3]]; x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.globalCompositeOperation = 'destination-over';          // (only in the opening: under the frame, and under the joystick)
        for (const [x0, y0, x1, y1, a] of [[X, Y, X, Y + 13, 0.6], [X, Y, X + 9, Y, 0.42], [X + W, Y, X + W - 9, Y, 0.3], [X, Y + H, X, Y + H - 8, 0.28]]) { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(X, Y, W, H); }
        const g = x.createLinearGradient(X, Y, X + W * 0.75, Y + H); for (const [t, a] of [[0.2, 0], [0.31, shine], [0.43, shine * 0.25], [0.45, 0], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(X, Y, W, H); x.restore();
      };
      glass(P.play, P.play.glass, 0.07); glass(P.spec, P.spec.glass, 0.07); glass(P.info, P.info.glass, 0.05); glass(P.chips, P.chips.glass, 0.1); glass(P.cab, P.cab.vu, 0.1); glass(P.cab, P.cab.screen, 0.08);
      { const b = P.cab.marquee, X = P.cab.x + b[0], Y = P.cab.y + b[1], g = x.createLinearGradient(0, Y, 0, Y + b[3]); g.addColorStop(0, 'rgba(255,255,255,.19)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.06)'); x.save(); x.beginPath(); x.rect(X, Y, b[2], b[3]); x.clip(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = g; x.fillRect(X, Y, b[2], b[3]); x.restore(); }
    }
  }
  S.ArcadeRig = Rig; Object.assign(Rig, { PARTS: P, TRACES, W: DW, H: DH, DIR, mix, rgb, css });
})(window.S);
