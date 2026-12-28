// The Super NES (US model, 1991) in 3D, in front of the TV: built from boxes in three.js, to the real console's size in
// millimetres (200 wide, 242 deep, 72 high), from the photos in docs/reference/consoles/snes. The cartridge is the STL model in
// assets/consoles/models/snes/cart.stl, scaled to a real cart (135 mm across), with the game's label on its front.
//
// It works like the real one: the cart drops into the slot (the dust flaps part), POWER slides back and the red light comes on,
// RESET restarts the track, EJECT (the grey lever) pops the cart out. Clicking the cart ejects it too.
(() => {
  const S = window.S;
  let T = null;

  // ---- shapes
  // a box with every edge rounded by r (an extruded rectangle with a bevel)
  function rbox(w, h, d, r = 1.5, seg = 3) {
    r = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
    const s = new T.Shape(), a = w / 2 - r, b = h / 2 - r;
    s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.lineTo(-a, -b);
    const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.01, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: seg, curveSegments: 4 });
    g.translate(0, 0, -(d - 2 * r) / 2); g.computeVertexNormals(); return g;
  }
  // a side profile (x, y points) pushed back along z, edges rounded
  function prism(pts, d, r = 1.5) {
    const s = new T.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]); s.lineTo(pts[0][0], pts[0][1]);
    const g = new T.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.6, bevelSegments: 3 });
    g.translate(0, 0, -(d - 2 * r) / 2); g.computeVertexNormals(); return g;
  }
  // place an object: position [x, y, z] and rotation [x, y, z] (Object.assign can't set these - they're read-only)
  const put = (o, p, r) => { if (p) o.position.set(...p); if (r) o.rotation.set(...r); return o; };
  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...o });
  // printing on the plastic: a canvas drawn at `px` pixels a millimetre, on a plane lying just off the surface
  function decal(w, h, draw, px = 8) {
    const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px);
    const x = c.getContext('2d'); x.scale(px, px); draw(x, w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
  }

  // ---- the cartridge model (STL: x across, z up, the label side facing -y), and where its label sits
  const CART = { scale: 135 / 246.5, label: { x0: 52.2, x1: 203.8, z0: 82.8, z1: 151.2, y: 111.81 }, box: { x0: 4.746, x1: 251.254, y0: 109.518, y1: 146.482, z1: 158.29 } };
  let cartGeo = null;
  async function loadCart() {
    if (cartGeo) return cartGeo;
    const buf = await window.api.conModel('snes/cart.stl'), u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = dv.getUint32(80, true);
    const pos = new Float32Array(n * 9), B = CART.box, cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2, k = CART.scale;
    for (let i = 0; i < n; i++) for (let v = 0; v < 3; v++) {
      const o = 84 + i * 50 + 12 + v * 12, X = dv.getFloat32(o, true), Y = dv.getFloat32(o + 4, true), Z = dv.getFloat32(o + 8, true);
      // into the scene: x across, height up, the label side toward the viewer
      pos[i * 9 + v * 3] = (X - cx) * k; pos[i * 9 + v * 3 + 1] = Z * k; pos[i * 9 + v * 3 + 2] = -(Y - cy) * k;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.computeVertexNormals();
    cartGeo = g; return g;
  }
  CART.labelSize = [(CART.label.x1 - CART.label.x0) * CART.scale, (CART.label.z1 - CART.label.z0) * CART.scale];

  // a US Super NES label: black, the box art in the middle, Nintendo's mark top left and the seal under it, the publisher's
  // block top right and the SUPER NINTENDO bar bottom right. A photo of the real cart (LaunchBox's "Cart - Front") is used
  // instead when its label can be found in it.
  async function makeLabel(g, img) {
    const [LW, LH] = CART.labelSize, px = 12, c = document.createElement('canvas'); c.width = Math.round(LW * px); c.height = Math.round(LH * px);
    const x = c.getContext('2d'), W = c.width, H = c.height;
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && findLabel(cart, W / H);
    if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); return c; }
    x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, W, H);
    const front = g.art && g.art.front ? await img(g.art.front) : null;
    const ax = W * 0.115, ay = H * 0.07, aw = W * 0.64, ah = H * 0.86;
    if (front) { const k = Math.max(aw / front.width, ah / front.height); x.save(); x.beginPath(); x.rect(ax, ay, aw, ah); x.clip(); x.drawImage(front, ax + (aw - front.width * k) / 2, ay + (ah - front.height * k) * 0.35, front.width * k, front.height * k); x.restore(); }
    else {
      const gr = x.createLinearGradient(0, ay, 0, ay + ah); gr.addColorStop(0, '#2a4fa8'); gr.addColorStop(1, '#0d1f52'); x.fillStyle = gr; x.fillRect(ax, ay, aw, ah);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = H * 0.16; x.font = `900 ${fs}px "Arial Black", Impact, sans-serif`;
      const t = String(g.title).toUpperCase(), words = t.split(' '), lines = []; let cur = '';
      for (const w of words) { const nx = (cur + ' ' + w).trim(); if (x.measureText(nx).width > aw * 0.9 && cur) { lines.push(cur); cur = w; } else cur = nx; } lines.push(cur);
      lines.slice(0, 3).forEach((l, i) => x.fillText(l, ax + aw / 2, ay + ah / 2 + (i - (Math.min(3, lines.length) - 1) / 2) * fs * 1.1, aw * 0.94));
    }
    // Nintendo, top left (red oval) and the seal under it
    const nx = W * 0.02, nw = W * 0.08;
    x.fillStyle = '#e60012'; x.beginPath(); x.roundRect(nx, H * 0.08, nw, H * 0.07, H * 0.035); x.fill();
    x.fillStyle = '#fff'; x.font = `700 ${H * 0.045}px Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Nintendo', nx + nw / 2, H * 0.117, nw * 0.86);
    x.strokeStyle = '#d8c37a'; x.lineWidth = H * 0.012; x.beginPath(); x.arc(nx + nw / 2, H * 0.84, nw * 0.4, 0, 7); x.stroke();
    x.fillStyle = '#d8c37a'; x.font = `700 ${H * 0.028}px Arial, sans-serif`; x.fillText('OFFICIAL', nx + nw / 2, H * 0.825, nw * 0.6); x.fillText('SEAL', nx + nw / 2, H * 0.86, nw * 0.6);
    // the publisher, top right
    const rx = W * 0.775, rw = W * 0.205, pub = String(g.publisher || 'Nintendo').replace(/,?\s*(inc|ltd|co|corp)\.?$/i, '').toUpperCase();
    x.fillStyle = '#c4c6cc'; x.fillRect(rx, ay, rw, H * 0.3);
    x.fillStyle = '#111'; x.font = `900 ${H * 0.085}px "Arial Black", Arial, sans-serif`; x.fillText(pub, rx + rw / 2, ay + H * 0.15, rw * 0.88);
    // SUPER NINTENDO / ENTERTAINMENT SYSTEM, bottom right, red
    const by = H * 0.66, bh = H * 0.27; x.fillStyle = '#c8102e'; x.fillRect(rx, by, rw, bh);
    x.fillStyle = '#fff'; x.font = `italic 900 ${H * 0.075}px "Arial Narrow", Arial, sans-serif`; x.fillText('SUPER NINTENDO', rx + rw / 2, by + bh * 0.38, rw * 0.92);
    x.font = `700 ${H * 0.035}px Arial, sans-serif`; x.fillText('ENTERTAINMENT SYSTEM', rx + rw / 2, by + bh * 0.74, rw * 0.92);
    return c;
  }
  // the label in a photo of a cart: the biggest block of rows and columns that aren't grey plastic
  // where the label is in a cartridge picture, as [x, y, w, h] in the picture, already the label's own shape (asp = its width over
  // its height, so it's never stretched onto the cartridge). A picture that is the label's shape is the label itself (a label scan,
  // or one framed with Adjust); otherwise the label is found as the biggest block of colour of about that shape (a photo of the
  // whole cartridge); and if none is found, the picture is still used, cut to the label's shape - it was chosen as the label.
  function fitTo(x, y, w, h, asp) {
    if (!asp) return [x, y, w, h];
    if (w / h > asp) { const nw = h * asp; return [x + (w - nw) / 2, y, nw, h]; }
    const nh = w / asp; return [x, y + (h - nh) / 2, w, nh];
  }
  function findLabel(im, asp) {
    if (!im || !im.width || !im.height) return null;
    if (asp && Math.abs(Math.log(im.width / im.height / asp)) < Math.log(1.18)) return fitTo(0, 0, im.width, im.height, asp);
    const w = 200, h = Math.round(200 * im.height / im.width), whole = () => asp ? fitTo(0, 0, im.width, im.height, asp) : null; if (!h) return whole();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0, w, h);
    let d; try { d = x.getImageData(0, 0, w, h).data; } catch { return whole(); }
    const lab = (i, j) => { const o = (j * w + i) * 4, r = d[o], g = d[o + 1], b = d[o + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (r + g + b) / 3; return d[o + 3] > 128 && (mx - mn > 26 || l < 80); };
    const run = (n, f) => { let best = [0, 0], s = -1; for (let i = 0; i <= n; i++) { if (i < n && f(i)) { if (s < 0) s = i; } else if (s >= 0) { if (i - s > best[1] - best[0]) best = [s, i]; s = -1; } } return best; };
    const rows = run(h, j => { let k = 0; for (let i = Math.round(w * 0.15); i < w * 0.85; i++) k += lab(i, j); return k > w * 0.7 * (asp && asp < 1.2 ? 0.4 : 0.55); });
    const cols = run(w, i => { let k = 0; for (let j = rows[0]; j < rows[1]; j++) k += lab(i, j); return k > (rows[1] - rows[0]) * 0.55; });
    const cw = cols[1] - cols[0], ch = rows[1] - rows[0], a = cw / Math.max(1, ch), lo = asp ? asp / 1.6 : 1.3, hi = asp ? asp * 1.6 : 3;
    if (cw * ch < w * h * 0.18 || a < lo || a > hi) return whole();
    // (wider than the label: the rest of it is likely a plain strip under the colour - N64 and Game Boy labels have a white one -
    // so it's taken in, as far as the picture goes, before anything is cut)
    const k = im.width / w; let lh = ch * k; if (asp && cw / ch > asp) lh = Math.min(cw * k / asp, im.height - rows[0] * k);
    return fitTo(cols[0] * k, rows[0] * k, cw * k, lh, asp);
  }

  // ---- the console
  const GREY = 0xbfbfc4, GREY_LO = 0xa9a9ae, GREY_DK = 0x8e8e93, PURPLE = 0x5e4fc0;
  // ---- what every console has: a renderer, lights, a floor that only takes shadows, eased animations, clicks on its parts
  class Deck3D {
    constructor({ onAct } = {}) {
      this.onAct = onAct || (() => {});
      this.canvas = document.createElement('canvas'); this.canvas.className = 'con-deck';
      this.anims = []; this.dirty = true; this.powerOn = false;
      this.ready = this.init();
    }
    async init() {
      await Promise.resolve();                         // (after the subclass's constructor has set its own numbers)
      T = T || window.THREE; if (T.ColorManagement) T.ColorManagement.legacyMode = false;   // colours given in sRGB, as picked from the photos
      const r = this.r = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
      r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.setClearColor(0, 0);
      const sc = this.scene = new T.Scene();
      this.cam = new T.PerspectiveCamera(24, 2.2, 10, 3000);
      sc.add(new T.HemisphereLight(0xffffff, 0x404048, 0.5));
      const key = new T.DirectionalLight(0xfff8f0, 0.95); key.position.set(-180, 420, 320); key.castShadow = true;
      Object.assign(key.shadow.camera, { left: -260, right: 260, top: 220, bottom: -220, near: 50, far: 1200 }); key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.8; key.shadow.radius = 4;
      sc.add(key); const fill = new T.DirectionalLight(0xdfe6ff, 0.28); fill.position.set(320, 160, 260); sc.add(fill);
      const floor = new T.Mesh(new T.PlaneGeometry(1200, 800), new T.ShadowMaterial({ opacity: 0.32 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
      this.g = new T.Group(); sc.add(this.g); this.acts = [];
      this.build(); await this.load();
      this.ray = new T.Raycaster();
      if (!this.host) this.listen(this.canvas);
    }
    // clicks come through the element given (the stage's TV-and-console box). The canvas itself lets them pass, since it reaches
    // up over the foot of the TV (a lid opened over it): a click that lands on the console is taken here first and goes no
    // further; anything else reaches the TV under it
    listen(host) {
      if (this.host === host) return; this.host = host; this.canvas.style.pointerEvents = host === this.canvas ? '' : 'none';
      host.addEventListener('click', e => { const a = this.pick(e); if (a) { e.stopPropagation(); e.preventDefault(); this.onAct(a); } }, true);
      host.addEventListener('mousemove', e => { const a = this.pick(e); host.style.cursor = a ? 'pointer' : ''; this.canvas.title = (this.tips || {})[a] || ''; if (a) e.stopPropagation(); }, true);
    }
    build() {}
    async load() {}
    // a glTF model from assets/consoles/models
    async loadGlb(name) {
      const buf = await window.api.conModel(name), u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
      return new Promise((res, rej) => new T.GLTFLoader().parse(ab, '', g => res(g.scene), rej));
    }
    // stand a model on the floor, centred
    place(m, scale = 1) {
      m.scale.multiplyScalar(scale); m.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(m), c = box.getCenter(new T.Vector3()); m.position.set(m.position.x - c.x, m.position.y - box.min.y, m.position.z - c.z); m.updateMatrixWorld(true);
      return m;
    }
    // parts: a mesh (clickable when given an action), or any object (printing, lights) placed and added
    add(geo, m, x, y, z, act, parent) { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; (parent || this.g).add(o); if (act) o.userData.act = act; return o; }
    addObj(o, x, y, z, rx = 0, parent) { put(o, [x, y, z], [rx, 0, 0]); (parent || this.g).add(o); return o; }
    // animations: a step run with k going 0 -> 1 over secs
    // with Library animations off (Settings > General) every move jumps straight to where it ends
    anim(secs, step, done) {
      if (S.transit && !S.transit.enabled()) { try { step(1); } finally { if (done) done(); this.dirty = true; } return Promise.resolve(); }
      return new Promise(res => this.anims.push({ t: 0, secs, step, done: () => { if (done) done(); res(); } }));
    }
    pick(e) {
      if (!this.ray) return null; const r = this.canvas.getBoundingClientRect();
      this.ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.cam);
      const actOf = o => { for (; o; o = o.parent) if (o.userData && o.userData.act) return o.userData.act; return null; };
      const vis = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
      const hits = this.ray.intersectObjects(this.g.children, true).filter(h => vis(h.object)), h0 = hits[0];
      if (!h0) return null;
      const a = actOf(h0.object); if (a) return a;
      // parts that aren't separate pieces of the model: the deck says what's at the point clicked
      return this.actAt ? this.actAt(this.g.worldToLocal(h0.point.clone())) : null;
    }
    // w x h: the console's own frame; `lift` (a fraction of h) is extra room above it, for a lid that opens up over the TV - the
    // view is the same, the canvas just reaches higher
    size(w, h, lift = this.lift || 0, drop = this.drop || 0) {
      // (`drop`, also a fraction of h: room below it - the School TV's bottom shelf, where the game stands)
      const lp = Math.round(h * lift), H = h + lp + Math.round(h * drop), dpr = Math.min(2, devicePixelRatio || 1); this.canvas.style.width = w + 'px'; this.canvas.style.height = H + 'px'; this.liftPx = lp; this.dropPx = H - h - lp; this.frameW = w; this.frameH = h;
      if (!this.r) return; this.r.setPixelRatio(dpr); this.r.setSize(w, H, false);
      if (H !== h) this.cam.setViewOffset(w, h, 0, -lp, w, H); else this.cam.clearViewOffset();
      // seen from in front and a little above, as it would sit under the TV
      const c = this.camOverride || this.camView; this.cam.aspect = w / h; this.cam.position.set(c[0], c[1], c[2]); this.cam.lookAt(c[3], c[4], c[5]); this.cam.updateProjectionMatrix(); this.dirty = true;
    }
    // a place in the deck's frame that's seen at (fx, fy) of the console's own frame (0..1; fy past 1 is below it, in the drop)
    // and that far off that a thing `tall` high there looks `px` pixels high: where a game box stands on the shelf below
    spotAt(fx, fy, tall, px) {
      const { T } = S.C3D, c = this.camOverride || this.camView, w = this.frameW || 400, h = this.frameH || 300;
      const cam = new T.PerspectiveCamera(this.cam.fov, w / h, 1, 5000); cam.position.set(c[0], c[1], c[2]); cam.lookAt(c[3], c[4], c[5]); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      this.g.updateMatrixWorld(true);
      const dir = new T.Vector3(fx * 2 - 1, 1 - fy * 2, 0.5).unproject(cam).sub(cam.position).normalize();
      // (measured across, square to the view: up and down is foreshortened when it's seen from above)
      const side = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
      const pxAt = t => { const q = cam.position.clone().addScaledVector(dir, t), r = q.clone().addScaledVector(side, tall);
        const a = q.clone().project(cam), b = r.project(cam); return Math.abs(b.x - a.x) * w / 2; };
      let t = 600; for (let i = 0; i < 6; i++) t = Math.max(60, t * pxAt(t) / px);
      return this.g.worldToLocal(cam.position.clone().addScaledVector(dir, t));
    }
    // how big things are seen at a place in the deck's frame (by default the console's own spot, its middle on the floor): pixels per
    // millimetre for each pixel of the frame's height, and where that place is seen (fractions of the frame) - to show the console
    // at a size true to what it stands on
    // (the console's front: the front of the biggest thing in the deck, at the floor)
    frontSpot() {
      const { T } = S.C3D; let best = null, bv = 0; this.g.updateMatrixWorld(true);
      for (const o of this.g.children) { if (!o.visible || (this.box && o === this.box.root) || o === this.case || o === this.disc) continue; const b = new T.Box3().setFromObject(o); if (b.isEmpty()) continue; const s = b.getSize(new T.Vector3()), v = s.x * s.y * s.z; if (v > bv) { bv = v; best = b; } }
      return best ? { x: (best.min.x + best.max.x) / 2, y: 0, z: best.max.z } : { x: 0, y: 0, z: 0 };
    }
    scaleAt(p = { x: 0, y: 0, z: 0 }) {
      const { T } = S.C3D, c = this.camOverride || this.camView, w = this.frameW || 400, h = this.frameH || 300;
      const cam = new T.PerspectiveCamera(this.cam.fov, w / h, 1, 5000); cam.position.set(c[0], c[1], c[2]); cam.lookAt(c[3], c[4], c[5]); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      this.g.updateMatrixWorld(true);
      // (across, square to the view, as for spotAt)
      const side = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize(), o = this.g.localToWorld(new T.Vector3(p.x, p.y, p.z));
      const a = o.clone().project(cam), b = o.clone().addScaledVector(side, 50).project(cam);
      return { pxmm: Math.abs(b.x - a.x) * (w / h) / 2 / 50, fx: (a.x + 1) / 2, fy: (1 - a.y) / 2 };
    }
    // the School TV's bottom shelf, for a deck whose game comes in its own case (the Genesis-style case): see CartCase.toShelf
    toShelf(spot) { if (this.case && this.case.toShelf) this.case.toShelf(spot); }
    // how far back a thing standing at p leans, so it looks upright and settled from up here: the camera looks down on the bottom
    // shelf steeply, and something truly upright seen that way looks as if it's tipping toward you
    leanAt(p) { const c = this.camOverride || this.camView; return 0.35 * Math.atan2(c[1] - p.y, Math.hypot(c[0] - p.x, c[2] - p.z)); }
    // which way is toward the viewer, from a place in the deck's frame (a turn about the up axis)
    yawTo(p) { const c = this.camOverride || this.camView; return Math.atan2(c[0] - p.x, c[2] - p.z); }
    frame(dt) {
      if (!this.r) return;
      if (this.tick) this.tick(dt);
      for (const a of this.anims.slice()) { const now = performance.now(); a.t0 = a.t0 || now - dt * 1000; a.t = (now - a.t0) / 1000 / (window.__SLOW || 1); const k = Math.min(1, a.t / a.secs);     // (by the clock: a slow frame doesn't slow the move down)
         a.step(k); if (k >= 1) { this.anims.splice(this.anims.indexOf(a), 1); a.done(); } this.dirty = true; }
      if (this.dirty) { this.r.render(this.scene, this.cam); this.dirty = false; }
    }
    destroy() { try { this.r && this.r.dispose(); this.r && this.r.forceContextLoss(); } catch {} this.canvas.remove(); }
  }

  // the console: the 3D scan of a real one (assets/consoles/models/snes/console.glb - an Artec scan with its own photo texture),
  // upright, front toward the viewer, in millimetres (x across, z toward the front, y up). POWER, RESET and the EJECT lever were
  // cut out of the scan as their own pieces (by the purple of the buttons in its texture, and the lever's place in the channel),
  // so they move; the dark slots they slide in are put under them.
  const SNES_AT = { slot: { x: 0, z: -19 }, led: [-83, 37, 120.6], power: [-42.6, 46], reset: [42.5, 46.4], eject: { z: 40 } };
  class SnesDeck extends Deck3D {
    constructor(o) { super(o); this.lift = 1.2; this.cartIn = false;      // lift: room above for the cartridge coming down into the slot, over the TV
      this.camView = [32, 190, 420, 0, 22, -8]; this.tips = { power: 'POWER', reset: 'RESET', eject: 'EJECT', cart: 'Eject the cartridge' }; }
    async load() {
      this.cartGeo = await loadCart();
      const m = await this.loadGlb('snes/console.glb');
      m.traverse(o => {
        if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.material.metalness = 0; o.material.roughness = 0.62;
        const n = o.name.replace(/_\d+$/, '');
        if (n === 'power' || n === 'reset' || n === 'eject') { o.userData.act = n; this[n + 'Part'] = o; }
      });
      this.place(m); this.g.add(m); this.scan = m; m.updateMatrixWorld(true);
      // the eject lever turns on its back edge: hang it from a pivot there
      if (this.ejectPart) { const p = new T.Group(); p.position.set(0, 59, SNES_AT.eject.z); this.g.add(p); p.attach(this.ejectPart); this.ejectPivot = p; }
      for (const n of ['power', 'reset']) { const o = this[n + 'Part']; if (o) { const p = new T.Group(); this.g.add(p); p.attach(o); this[n + 'Pivot'] = p; } }
      this.dirty = true;
    }
    build() {
      // the slots POWER and RESET slide in, dark under them
      for (const [x, z] of [SNES_AT.power, SNES_AT.reset]) this.add(rbox(60, 1, 25, 0.4), mat(0x2a2a2e), x, 59.0, z);
      // the power light, front left: dark until the console is on
      this.led = this.add(new T.SphereGeometry(1.7, 16, 12), mat(0x3a0c0c, { emissive: 0x000000 }), ...SNES_AT.led);
      this.ledGlow = new T.PointLight(0xff2a1a, 0, 60); this.ledGlow.position.set(SNES_AT.led[0], SNES_AT.led[1], SNES_AT.led[2] + 8); this.g.add(this.ledGlow);
    }
    // the cartridge: its model with the label on the front
    setCart(labelCanvas) {
      if (this.cart) { this.g.remove(this.cart); this.cart = null; }
      if (!labelCanvas || !this.cartGeo) return;
      const c = new T.Group(), body = new T.Mesh(this.cartGeo, mat(0xa3a3aa, { roughness: 0.66, side: T.DoubleSide })); body.castShadow = body.receiveShadow = true; body.userData.act = 'cart';
      const L = CART.label, k = CART.scale, B = CART.box, tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
      const [lw, lh] = CART.labelSize, lab = new T.Mesh(new T.PlaneGeometry(lw, lh), new T.MeshStandardMaterial({ map: tex, roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -2 }));
      lab.position.set(((L.x0 + L.x1) / 2 - (B.x0 + B.x1) / 2) * k, (L.z0 + L.z1) / 2 * k, -(L.y - 0.15 - (B.y0 + B.y1) / 2) * k); lab.userData.act = 'cart';
      c.userData.act = 'cart'; c.add(body, lab); c.position.set(SNES_AT.slot.x, 40, SNES_AT.slot.z); this.cart = c; this.g.add(c);
      c.visible = false; this.dirty = true;
    }
    box_entry() { return new T.Vector3(SNES_AT.slot.x, 190, SNES_AT.slot.z); }
    async insert() {
      if (!this.cart) return; const c = this.cart; c.visible = true; this.cartIn = true;
      await this.anim(0.7, k => { const e = 1 - Math.pow(1 - k, 3); c.position.y = 40 + 150 * (1 - e); });
    }
    async ejectCart() {
      if (!this.cart || !this.cartIn) return; const c = this.cart, ep = this.ejectPivot;
      // the lever goes down at the front and the cart jumps up
      if (ep) await this.anim(0.16, k => { ep.rotation.x = 0.09 * k; });
      await this.anim(0.5, k => { if (ep) ep.rotation.x = 0.09 * (1 - k); c.position.y = 40 + 22 * (1 - Math.pow(1 - k, 2)); });
      await this.anim(0.45, k => { c.position.y = 62 + 140 * k * k; });
      c.visible = false; this.cartIn = false;
    }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      // POWER slides back to switch on, forward to switch off
      const p = this.powerPivot; await this.anim(0.22, k => { if (p) p.position.z = -6 * (on ? k : 1 - k); });
      this.led.material.emissive.setHex(on ? 0xff2010 : 0); this.led.material.color.setHex(on ? 0xff5040 : 0x3a0c0c); this.ledGlow.intensity = on ? 0.6 : 0; this.dirty = true;
    }
    async pressReset() { const p = this.resetPivot; await this.anim(0.12, k => { if (p) p.position.z = -4.5 * k; }); await this.anim(0.14, k => { if (p) p.position.z = -4.5 * (1 - k); }); }
  }
  S.SnesDeck = SnesDeck; S.snesLabel = makeLabel; S.findCartLabel = findLabel;
  (S.DECKS = S.DECKS || {}).snes = { deck: SnesDeck, label: makeLabel };
  S.C3D = { Deck3D, rbox, prism, put, mat, decal, get T() { return T; } };
})();
