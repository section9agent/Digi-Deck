// The console player's TV: a 1990s Sony Trinitron, drawn. The cabinet is painted once per size on a 2D canvas laid over the
// screen; the picture is a WebGL tube underneath it.
//
// The picture is made the way the console made it: a small frame at the console's own resolution (256 x 224 for a Super NES,
// 320 x 240 for a PlayStation...), with the TV's own on-screen text drawn into it, then scanned out by a shader that does what the
// tube did:
//   - 240-line pictures show their scanlines, the beam fatter on bright lines
//   - Trinitron's aperture grille: vertical red / green / blue stripes, not a dot mask
//   - the tube is a cylinder: curved left to right, flat top to bottom, so the sides bow and the top and bottom stay straight
//   - the two thin damper wires across the screen, a third and two thirds of the way down, that every Trinitron has
//   - a little glow round bright parts, overscan at the edges, the glass a dark grey and not black
//   - snow when nothing is on the input, the picture folding to a line and a dot when it's switched off
(() => {
  const S = window.S, { el } = S;

  // the console's own picture size
  const RES = { nes: [256, 240], snes: [256, 224], n64: [320, 240], gamecube: [640, 480], sms: [256, 192], genesis: [320, 224], saturn: [320, 224],
    dreamcast: [640, 480], ps1: [320, 240], ps2: [640, 448], segacd: [320, 224], '32x': [320, 224], virtualboy: [384, 224], gb: [256, 224], gba: [320, 240], ds: [320, 240], '3ds': [320, 240], gamegear: [256, 224] };

  // the TV's on-screen text: a 5 x 7 character set, as the TV's character generator drew it
  const FONT = {
    A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101711110F',
    H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C', K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11111915131111',
    O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E',
    V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '1111110A040404', Z: '1F01020408101F',
    0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E',
    6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
    ' ': '00000000000000', ':': '000C0C000C0C00', '-': '0000001F000000', '.': '00000000000C0C', '/': '00010204081000', "'": '0C040800000000',
    '!': '04040404000004', '?': '0E110102040004', '&': '0C12140815120D', '(': '02040808080402', ')': '08040202020408', ',': '000000000C0408',
    '+': '0004041F040400', '#': '0A0A1F0A1F0A0A', '"': '0A0A0000000000' };
  const glyph = {}; for (const [k, h] of Object.entries(FONT)) glyph[k] = Array.from({ length: 7 }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16));
  const osdText = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 :\-./'!?&(),+#"]/g, ' ');
  // a line of TV text at (x, y), in cells of `px` pixels, green with a black edge (as Sony's was)
  function drawText(x, ctx, t, cx, cy, px = 1, color = '#4cff4c') {
    t = osdText(t);
    const plot = (dx, dy, col) => { x.fillStyle = col; for (let i = 0; i < t.length; i++) { const g = glyph[t[i]]; if (!g) continue; for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r] & (16 >> c)) x.fillRect(cx + (i * 6 + c) * px + dx, cy + r * px + dy, px, px); } };
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) plot(dx * Math.max(1, px / 2), dy * Math.max(1, px / 2), '#000');
    plot(0, 0, color);
    return t.length * 6 * px;
  }

  const VS = 'attribute vec2 p; varying vec2 vUv; void main(){ vUv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }';
  const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uTex; uniform vec2 uRes, uOut; uniform float uTime, uPow, uSnow, uScan;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 src(vec2 s){
  vec4 t = texture2D(uTex, s); vec3 c = t.rgb;
  if (uSnow > 0.0) { float n = hash(floor(s * uRes * vec2(2.0, 1.0)) + vec2(floor(uTime * 60.0) * 7.31, 0.0)); n = n * n * 1.1; c = mix(c, vec3(n), uSnow * (1.0 - t.a)); }   // the TV's own text (opaque) stays on top of the snow
  return c;
}
// one scanline's light at distance d (in lines) from its centre: brighter lines are wider
vec3 beam(vec3 c, float d){ float l = max(max(c.r, c.g), c.b); float w = mix(0.30, 0.46, l); return c * exp(-d * d / (2.0 * w * w)); }
void main(){
  vec2 c = vUv - 0.5;
  // power: on, the picture opens from a line to the full screen; off, it folds to a line and then a dot
  float sx = smoothstep(0.0, 0.3, uPow), sy = smoothstep(0.25, 1.0, uPow);
  if (uPow < 0.001) { gl_FragColor = vec4(0.03, 0.033, 0.036, 1.0); return; }
  vec2 q = vec2(c.x / max(sx, 0.004), c.y / max(sy, 0.004));
  // the Trinitron's tube is a cylinder: the raster bows left and right, hardly at all top and bottom
  q *= 1.0 + vec2(0.055 * q.y * q.y, 0.012 * q.x * q.x);
  q *= 0.955;                                                                    // overscan
  vec2 s = q + 0.5;
  vec3 col = vec3(0.0);
  if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) {
    float line = s.y * uRes.y - 0.5, l0 = floor(line), d = line - l0;
    float dx = 0.5 / uRes.x;
    vec3 a = vec3(0.0), b = vec3(0.0), e = vec3(0.0), f = vec3(0.0);
    a = (src(vec2(s.x - dx, (l0 + 0.5) / uRes.y)) + src(vec2(s.x + dx, (l0 + 0.5) / uRes.y))) * 0.5;
    b = (src(vec2(s.x - dx, (l0 + 1.5) / uRes.y)) + src(vec2(s.x + dx, (l0 + 1.5) / uRes.y))) * 0.5;
    e = src(vec2(s.x, (l0 - 0.5) / uRes.y)); f = src(vec2(s.x, (l0 + 2.5) / uRes.y));
    vec3 scan = beam(a, d) + beam(b, 1.0 - d) + beam(e, d + 1.0) * 0.6 + beam(f, 2.0 - d) * 0.6;
    vec3 smooth0 = mix(a, b, d);
    col = mix(smooth0, scan * 1.25, uScan);
    // glow round bright parts
    vec3 g = vec3(0.0); float r = 2.5;
    g += src(s + vec2(r / uRes.x, 0.0)); g += src(s - vec2(r / uRes.x, 0.0)); g += src(s + vec2(0.0, r / uRes.y)); g += src(s - vec2(0.0, r / uRes.y));
    col += g * g * 0.035;
  }
  // the aperture grille: vertical phosphor stripes, three to a triad
  float m = mod(gl_FragCoord.x, 3.0), ms = clamp((uOut.x / uRes.x - 1.2) / 2.0, 0.25, 1.0);
  vec3 mask = m < 1.0 ? vec3(1.0, 0.72, 0.72) : m < 2.0 ? vec3(0.72, 1.0, 0.72) : vec3(0.72, 0.72, 1.0);
  col *= mix(vec3(1.0), mask * 1.22, ms);
  // the damper wires, a third and two thirds of the way down (on the glass, so they don't bow with the picture)
  float py = vUv.y * uOut.y;
  col *= 1.0 - 0.32 * exp(-pow(py - uOut.y / 3.0, 2.0) / 0.6) - 0.32 * exp(-pow(py - uOut.y * 2.0 / 3.0, 2.0) / 0.6);
  // brighter as the beam squeezes into a line when it's switched on or off
  col *= 1.0 + (1.0 - sy) * 2.5;
  if (sx < 1.0) col += vec3(0.9, 0.95, 1.0) * exp(-dot(c, c) * 900.0) * (1.0 - sx) * step(0.001, uPow);
  // the corners fall off, and the glass is never quite black
  col *= 1.0 - 0.55 * pow(length(c * vec2(1.0, 1.15)) * 1.25, 3.0);
  col += vec3(0.03, 0.033, 0.036);
  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(0.92)), 1.0);
}`;

  // the cabinet: front view, sizes as fractions of its width. A 20" set of the mid '90s: charcoal plastic, SONY above the tube,
  // Trinitron below it on the left, the speaker grille in the middle and the power switch with its standby light on the right.
  const CAB = { h: 0.9, scr: { x: 0.095, y: 0.085, w: 0.81, h: 0.6075, r: 0.035 } };
  function paintCabinet(cv, W, H, on) {
    const x = cv.getContext('2d'), u = W; x.clearRect(0, 0, W, H);
    const s = CAB.scr, sx = s.x * u, sy = s.y * u, sw = s.w * u, sh = s.h * u;
    const rr = (X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
    // floor shadow and feet
    const fsh = x.createRadialGradient(W / 2, H * 0.985, 0, W / 2, H * 0.985, W * 0.55); fsh.addColorStop(0, 'rgba(0,0,0,.55)'); fsh.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = fsh; x.fillRect(0, H * 0.94, W, H * 0.06);
    x.fillStyle = '#121214'; rr(u * 0.08, H * 0.955, u * 0.14, H * 0.03, u * 0.006); x.fill(); rr(u * 0.78, H * 0.955, u * 0.14, H * 0.03, u * 0.006); x.fill();
    // the body
    const bh = H * 0.965, body = x.createLinearGradient(0, 0, 0, bh);
    body.addColorStop(0, '#3a3b3f'); body.addColorStop(0.06, '#2e2f33'); body.addColorStop(0.75, '#26272a'); body.addColorStop(1, '#1c1d20');
    x.fillStyle = body; rr(0, 0, W, bh, u * 0.03); x.fill();
    // a soft edge highlight, and the faint grain of moulded plastic
    x.strokeStyle = 'rgba(255,255,255,.10)'; x.lineWidth = u * 0.003; rr(u * 0.002, u * 0.002, W - u * 0.004, bh - u * 0.004, u * 0.029); x.stroke();
    x.save(); x.globalAlpha = 0.05; for (let i = 0; i < 2500; i++) { x.fillStyle = Math.random() < 0.5 ? '#fff' : '#000'; x.fillRect(Math.random() * W, Math.random() * bh, 1, 1); } x.restore();
    // the bezel round the tube: stepped in, darker toward the glass
    const pad = u * 0.026, bz = x.createLinearGradient(0, sy - pad, 0, sy + sh + pad);
    bz.addColorStop(0, '#18191b'); bz.addColorStop(0.5, '#222326'); bz.addColorStop(1, '#2b2c30');
    x.fillStyle = bz; rr(sx - pad, sy - pad, sw + pad * 2, sh + pad * 2, s.r * u + pad * 0.8); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.07)'; x.lineWidth = u * 0.002; rr(sx - pad, sy - pad, sw + pad * 2, sh + pad * 2, s.r * u + pad * 0.8); x.stroke();
    const p2 = u * 0.009; x.fillStyle = '#0e0e10'; rr(sx - p2, sy - p2, sw + p2 * 2, sh + p2 * 2, s.r * u + p2 * 0.8); x.fill();
    // the tube's window
    x.save(); x.globalCompositeOperation = 'destination-out'; rr(sx, sy, sw, sh, s.r * u); x.fill(); x.restore();
    // the glass: a soft reflection from the room, top left, and the shade the bezel throws on it
    x.save(); rr(sx, sy, sw, sh, s.r * u); x.clip();
    const gl = x.createLinearGradient(sx, sy, sx + sw * 0.7, sy + sh * 0.9); gl.addColorStop(0, 'rgba(255,255,255,.10)'); gl.addColorStop(0.35, 'rgba(255,255,255,.035)'); gl.addColorStop(0.36, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gl; x.fillRect(sx, sy, sw, sh);
    const sh2 = x.createLinearGradient(0, sy, 0, sy + sh * 0.12); sh2.addColorStop(0, 'rgba(0,0,0,.45)'); sh2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sh2; x.fillRect(sx, sy, sw, sh * 0.12);
    for (const [X, dir] of [[sx, 1], [sx + sw, -1]]) { const g = x.createLinearGradient(X, 0, X + dir * sw * 0.06, 0); g.addColorStop(0, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(Math.min(X, X + dir * sw * 0.06), sy, sw * 0.06, sh); }
    x.restore();
    // SONY, silver, above the tube
    const silver = (y0, y1) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#f2f3f5'); g.addColorStop(0.5, '#a9acb2'); g.addColorStop(0.55, '#8d9097'); g.addColorStop(1, '#d6d8dc'); return g; };
    const ly = sy - pad - u * 0.012, lh = u * 0.03;
    x.font = `700 ${lh * 1.25}px "Times New Roman", Georgia, serif`; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    if ('letterSpacing' in x) x.letterSpacing = `${u * 0.008}px`;
    x.save(); x.translate(W / 2, ly); x.scale(1.18, 1); x.fillStyle = silver(-lh, 0); x.fillText('SONY', 0, 0); x.restore();
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    // below the tube: Trinitron, the speaker grille, the power switch and its light
    const by = sy + sh + pad + u * 0.02, bH = bh - by - u * 0.03;
    x.font = `italic 700 ${u * 0.026}px Arial, Helvetica, sans-serif`; x.textAlign = 'left'; if ('letterSpacing' in x) x.letterSpacing = `${u * 0.004}px`;
    x.fillStyle = silver(by + bH * 0.3, by + bH * 0.55); x.fillText('TRINITRON', sx, by + bH * 0.55);
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    x.font = `${u * 0.011}px Arial, sans-serif`; x.fillStyle = '#8b8e94'; x.fillText('COLOR TELEVISION', sx, by + bH * 0.78);
    // the grille: rows of slots
    const gx = u * 0.36, gw = u * 0.28, gy = by + bH * 0.12, gh = bH * 0.72, rows = 9;
    x.fillStyle = '#1a1b1d'; rr(gx - u * 0.008, gy - u * 0.008, gw + u * 0.016, gh + u * 0.016, u * 0.008); x.fill();
    for (let i = 0; i < rows; i++) { const yy = gy + i * gh / rows; x.fillStyle = '#060607'; rr(gx, yy, gw, gh / rows * 0.5, gh / rows * 0.25); x.fill(); x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(gx, yy + gh / rows * 0.5, gw, 1); }
    // the power switch, and the standby light (red when the set is off, as Sony's was)
    const px = sx + sw - u * 0.11, py = by + bH * 0.22, pw = u * 0.075, ph = bH * 0.36;
    const pg = x.createLinearGradient(0, py, 0, py + ph); pg.addColorStop(0, '#45464b'); pg.addColorStop(1, '#2a2b2f');
    x.fillStyle = '#121214'; rr(px - u * 0.004, py - u * 0.004, pw + u * 0.008, ph + u * 0.008, u * 0.008); x.fill();
    x.fillStyle = pg; rr(px, py, pw, ph, u * 0.006); x.fill();
    x.font = `${u * 0.0105}px Arial, sans-serif`; x.textAlign = 'center'; x.fillStyle = '#9ea1a7'; x.fillText('POWER', px + pw / 2, py + ph + u * 0.02);
    const lx = px + pw + u * 0.022, lyy = py + ph / 2;
    x.fillStyle = '#0a0a0b'; x.beginPath(); x.arc(lx, lyy, u * 0.0055, 0, 7); x.fill();
    if (!on) { const lg = x.createRadialGradient(lx, lyy, 0, lx, lyy, u * 0.012); lg.addColorStop(0, '#ff5a4a'); lg.addColorStop(0.35, 'rgba(255,40,30,.8)'); lg.addColorStop(1, 'rgba(255,0,0,0)'); x.fillStyle = lg; x.beginPath(); x.arc(lx, lyy, u * 0.012, 0, 7); x.fill(); }
    else { x.fillStyle = '#3a1210'; x.beginPath(); x.arc(lx, lyy, u * 0.004, 0, 7); x.fill(); }
    x.font = `${u * 0.0085}px Arial, sans-serif`; x.fillStyle = '#7d8086'; x.fillText('STANDBY', lx, py + ph + u * 0.02);
    return { power: [px, py, pw, ph] };
  }

  // the other TV: a Panasonic CRT of the late '90s, from its 3D model (assets/consoles/models/tv/crt.glb), drawn front on once into
  // assets/consoles/tv-panasonic.png with its screen cut out; the tube shows through the hole
  const PANA = { h: 0.966875, scr: { x: 0.0692, y: 0.0624, w: 0.8615, h: 0.6621, r: 0.02 }, power: [0.243, 0.8428, 0.036, 0.0269] };
  // the app's theme on the TV (only the TV - the consoles keep their own colours): the cabinet's grey plastic is gradient-mapped onto
  // the theme's colours, by brightness, so its moulding and lettering still read; anything coloured (the power light, the yellow /
  // white / red sockets) and the hole for the tube are left alone. The Original theme leaves it as it is.
  function themeTv(c) {
    const d = S.skin && S.skin.def; if (!d || !d.ramp || !c.width) return;
    const x = c.getContext('2d'), im = x.getImageData(0, 0, c.width, c.height), p = im.data;
    const st = d.ramp.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))), n = st.length - 1, L = new Uint8ClampedArray(256 * 3);
    for (let i = 0; i < 256; i++) { const t = Math.min(1, Math.max(0, 0.12 + (i / 255) * 1.25)) * n, k = Math.min(n - 1, Math.floor(t)), f = t - k; for (let q = 0; q < 3; q++) L[i * 3 + q] = st[k][q] + (st[k + 1][q] - st[k][q]) * f; }
    for (let o = 0; o < p.length; o += 4) {
      if (p[o + 3] < 8) continue;
      const r = p[o], g = p[o + 1], b = p[o + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const grey = 1 - Math.min(1, Math.max(0, (mx - mn - 18) / 40));          // 1 for plastic, 0 for anything coloured
      if (grey <= 0) continue;
      const j = ((mx + mn) >> 1) * 3;
      p[o] = r + (L[j] - r) * grey; p[o + 1] = g + (L[j + 1] - g) * grey; p[o + 2] = b + (L[j + 2] - b) * grey;
    }
    x.putImageData(im, 0, 0);
  }
  let panaImg = null; const panaReady = new Promise(res => { const im = new Image(); im.onload = () => { panaImg = im; res(im); }; im.onerror = () => res(null); im.src = '../../assets/consoles/tv-panasonic.png'; });
  const cabOf = style => style === 'sony' ? CAB : PANA;
  function paintPanasonic(cv, W, H, on) {
    const x = cv.getContext('2d'); x.clearRect(0, 0, W, H); if (!panaImg) return { power: PANA.power.map(v => v * W) };
    x.drawImage(panaImg, 0, 0, W, H);
    // the standby light, by POWER (red with the set off)
    const [px, py, , ph] = PANA.power.map(v => v * W), lx = px - W * 0.012, ly = py + ph / 2;
    if (!on) { const lg = x.createRadialGradient(lx, ly, 0, lx, ly, W * 0.008); lg.addColorStop(0, '#ff5a4a'); lg.addColorStop(0.4, 'rgba(255,40,30,.8)'); lg.addColorStop(1, 'rgba(255,0,0,0)'); x.fillStyle = lg; x.beginPath(); x.arc(lx, ly, W * 0.008, 0, 7); x.fill(); }
    else { x.fillStyle = '#2b0c0a'; x.beginPath(); x.arc(lx, ly, W * 0.0028, 0, 7); x.fill(); }
    return { power: PANA.power.map(v => v * W) };
  }

  class CRT {
    constructor({ onPower, style } = {}) {
      this.style = style || S.tvStyle || 'panasonic';
      this._skinOff = S.skin && S.skin.onChange(() => this.paint());          // a new theme: the cabinet in its colours
      this.onPower = onPower || (() => {});
      this.root = el('div', { class: 'crt' });
      this.gl = el('canvas', { class: 'crt-tube' }); this.cab = el('canvas', { class: 'crt-cab' });
      this.root.append(this.gl, this.cab);
      this.cab.addEventListener('click', e => { const b = this.hit; if (!b) return; const r = this.cab.getBoundingClientRect(), k = this.cab.width / r.width, X = (e.clientX - r.left) * k, Y = (e.clientY - r.top) * k; if (X > b[0] - 10 && X < b[0] + b[2] + 10 && Y > b[1] - 10 && Y < b[1] + b[3] + 10) this.setPower(!this.on); });
      this.cab.addEventListener('mousemove', e => { const b = this.hit; if (!b) return; const r = this.cab.getBoundingClientRect(), k = this.cab.width / r.width, X = (e.clientX - r.left) * k, Y = (e.clientY - r.top) * k; this.cab.style.cursor = X > b[0] - 10 && X < b[0] + b[2] + 10 && Y > b[1] - 10 && Y < b[1] + b[3] + 10 ? 'pointer' : ''; });
      this.frameCv = document.createElement('canvas'); this.res = [320, 240]; this.picture = null; this.snow = 1; this.osd = []; this.t = 0;
      this.on = true; this.pow = 0; this.powTarget = 1; this.vol = null;
      this.initGl();
    }
    initGl() {
      const g = this.gl.getContext('webgl', { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true }); this.g = g; if (!g) return;
      const sh = (t, src) => { const s = g.createShader(t); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(s)); return s; };
      const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); g.useProgram(p); this.prog = p;
      const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
      const loc = g.getAttribLocation(p, 'p'); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
      this.tex = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.tex);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
      this.u = Object.fromEntries(['uTex', 'uRes', 'uOut', 'uTime', 'uPow', 'uSnow', 'uScan'].map(n => [n, g.getUniformLocation(p, n)]));
    }
    // the TV's whole size (the cabinet), in CSS pixels
    size(w) {
      const C = cabOf(this.style), dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(w * C.h * dpr);
      this._w = w; if (W === this._W && this._style === this.style) return; this._W = W; this._style = this.style;
      this.root.style.width = w + 'px'; this.root.style.height = Math.round(w * C.h) + 'px';
      this.cab.width = W; this.cab.height = H; this.cab.style.width = '100%'; this.cab.style.height = '100%';
      const s = C.scr, CAB_ = C; Object.assign(this.gl.style, { left: s.x * 100 + '%', top: s.y / CAB_.h * 100 + '%', width: s.w * 100 + '%', height: s.h / CAB_.h * 100 + '%' });
      this.gl.width = Math.round(s.w * W); this.gl.height = Math.round(s.h * W);
      this.paint();
    }
    paint() {
      if (!this._W) return;
      if (this.style === 'sony') this.hit = paintCabinet(this.cab, this.cab.width, this.cab.height, this.on).power;
      else { this.hit = paintPanasonic(this.cab, this.cab.width, this.cab.height, this.on).power; if (!panaImg) panaReady.then(() => this.paint()); }
      themeTv(this.cab);
    }
    // which TV: 'panasonic' (the 3D model's) or 'sony' (the drawn Trinitron); the stage fits itself again after
    setStyle(style) { if (style === this.style) return; this.style = style; this._W = 0; if (this._w) this.size(this._w); }
    get aspect() { return cabOf(this.style).h; }
    setPower(on) { if (on === this.on) return; this.on = on; this.powTarget = on ? 1 : 0; this.paint(); this.onPower(on); if (on) this.show(['VIDEO 1'], 3); }
    // what's on the input: a console's picture (an image fitted into its own resolution), or nothing (snow)
    setSignal(img, res, card) { this.res = res || [320, 240]; this.picture = img || null; this.card = card || null; this.snow = img || card ? 0 : 1; }
    // TV text: lines at the top left for a few seconds
    show(lines, secs = 3, big = 1) { this.osd = lines.filter(Boolean); this.osdUntil = this.t + secs; this.osdBig = big; }
    volume(v) { this.vol = v; this.volUntil = this.t + 2.5; }
    compose() {
      const [W, H] = this.res, cv = this.frameCv; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const x = cv.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.clearRect(0, 0, W, H); if (!this.snow) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
      if (this.picture) { const im = this.picture, k = Math.min(W / im.width, H / im.height); x.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); }
      else if (this.card) this.card(x, W, H, drawText);
      if (this.overlay && this.picture !== undefined && !this.snow) this.overlay(x, W, H, drawText);
      const px = Math.max(1, Math.round(H / 224)), mx = Math.round(W * 0.09), my = Math.round(H * 0.08);
      if (this.t < this.osdUntil) { const q = px * (this.osdBig || 1); this.osd.forEach((l, i) => drawText(x, null, l.slice(0, Math.floor((W - mx * 2) / (6 * q))), mx, my + i * 10 * q, q)); }
      if (this.vol !== null && this.t < this.volUntil) {
        // Sony's volume: the word, a row of bars and the number, across the foot of the picture
        const y = H - my - 9 * px, n = Math.round(this.vol * 63), bars = 30, lit = Math.round(this.vol * bars);
        let cx = mx + drawText(x, null, 'VOLUME', mx, y, px) + 6 * px;
        for (let i = 0; i < bars; i++) { x.fillStyle = '#000'; x.fillRect(cx - 1, y - 1, 2 * px + 2, 7 * px + 2); x.fillStyle = i < lit ? '#4cff4c' : '#1d4a1d'; x.fillRect(cx, y, 2 * px, 7 * px); cx += 3 * px; }
        drawText(x, null, String(n), cx + 4 * px, y, px);
      }
      return cv;
    }
    frame(dt) {
      this.t += dt;
      // switching on takes a moment (the tube warming); switching off is quick
      const tgt = this.powTarget, sp = tgt > this.pow ? 1.1 : 3.2; this.pow = tgt > this.pow ? Math.min(tgt, this.pow + dt * sp) : Math.max(tgt, this.pow - dt * sp);
      const g = this.g; if (!g || !this._W) return;
      const cv = this.compose();
      g.viewport(0, 0, this.gl.width, this.gl.height);
      g.bindTexture(g.TEXTURE_2D, this.tex); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, cv);
      g.uniform1i(this.u.uTex, 0); g.uniform2f(this.u.uRes, this.res[0], this.res[1]); g.uniform2f(this.u.uOut, this.gl.width, this.gl.height);
      g.uniform1f(this.u.uTime, this.t); g.uniform1f(this.u.uPow, this.pow); g.uniform1f(this.u.uSnow, this.snow);
      g.uniform1f(this.u.uScan, S.clamp((this.gl.height / this.res[1] - 1.15) / 1.1, 0, 1));          // scanlines once there's room to draw them
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
    destroy() { if (this._skinOff) this._skinOff(); this.root.remove(); const e = this.g && this.g.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
  }
  CRT.RES = RES; CRT.drawText = drawText;
  S.CRT = CRT;
})();
