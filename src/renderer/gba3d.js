// The Game Boy Advance (indigo, 2001) in 3D, to its real size in millimetres (144.5 wide, 82 high, 24.5 deep), from the photos
// in docs/reference/consoles/gba. A handheld has its own screen and speaker, so it plays without the TV: the stage shows it on
// its own, large, and the game's picture is on its LCD - the original's, with no light behind it, so a little dim and flat.
// The cartridge is the STL model in assets/consoles/models/gba (label facing the back, as it goes in).
//
// Its controls: the POWER switch on the bottom edge (or the power light), START pauses and plays, A restarts the track,
// left and right on the D-pad change track, and a click on the cartridge takes it out.
(() => {
  const S = window.S;
  const INDIGO = 0x4b44a3, GREY = 0xb3b4ba, BEZEL = 0x15151a;
  const SCREEN = { w: 61.2, h: 40.8, x: 0, y: 11 };
  const CART = { box: { x0: 0.109, x1: 60.097, y1: 34.417, z1: 9.322 }, label: { x0: 4.6, x1: 55.6, y0: 4.6, y1: 27.4, z: 7.62 } };
  let cartGeo = null;
  async function loadCart() {
    if (cartGeo) return cartGeo;
    const T = S.C3D.T, buf = await window.api.conModel('gba/cart.stl'), u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = dv.getUint32(80, true);
    const pos = new Float32Array(n * 9), B = CART.box, cx = (B.x0 + B.x1) / 2, cz = B.z1 / 2;
    for (let i = 0; i < n; i++) for (let v = 0; v < 3; v++) { const o = 84 + i * 50 + 12 + v * 12; pos[i * 9 + v * 3] = dv.getFloat32(o, true) - cx; pos[i * 9 + v * 3 + 1] = dv.getFloat32(o + 4, true); pos[i * 9 + v * 3 + 2] = dv.getFloat32(o + 8, true) - cz; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.computeVertexNormals(); return (cartGeo = g);
  }
  // a US GBA label: the box art, with the black GAME BOY ADVANCE strip across the top
  async function makeLabel(g, img) {
    const L = CART.label, px = 14, W = Math.round((L.x1 - L.x0) * px), H = Math.round((L.y1 - L.y0) * px), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && S.findCartLabel && S.findCartLabel(cart, W / H);
    if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); return c; }
    const front = g.art && g.art.front ? await img(g.art.front) : null;
    if (front) { const k = Math.max(W / front.width, H / front.height); x.drawImage(front, (W - front.width * k) / 2, (H - front.height * k) * 0.4, front.width * k, front.height * k); }
    else { const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#3550b0'); gr.addColorStop(1, '#141e48'); x.fillStyle = gr; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.font = `900 ${H * 0.13}px Arial`; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase(), W / 2, H * 0.6, W * 0.9); }
    x.fillStyle = '#0c0c0e'; x.fillRect(0, 0, W, H * 0.14); x.fillStyle = '#fff'; x.font = `italic 900 ${H * 0.09}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GAME BOY ADVANCE', W / 2, H * 0.075, W * 0.6);
    return c;
  }
  // the picture as the unlit LCD shows it: blacks lifted, colours a little washed, the grid between the pixels
  function lcd(src, W, H) {
    const s = document.createElement('canvas'); s.width = W; s.height = H; const sx = s.getContext('2d'); sx.drawImage(src, 0, 0, W, H);
    const d = sx.getImageData(0, 0, W, H), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const l = (p[i] + p[i + 1] + p[i + 2]) / 3; for (let k = 0; k < 3; k++) { let v = p[i + k] * 0.82 + l * 0.18; v = 34 + v * 0.74; p[i + k] = v * [0.97, 1.0, 0.93][k]; } }
    sx.putImageData(d, 0, 0);
    const K = 4, c = document.createElement('canvas'); c.width = W * K; c.height = H * K; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(s, 0, 0, W * K, H * K);
    x.fillStyle = 'rgba(20,22,18,.28)'; for (let i = 0; i < W; i++) x.fillRect(i * K, 0, 1, H * K); for (let j = 0; j < H; j++) x.fillRect(0, j * K, W * K, 1);
    return c;
  }

  class GbaDeck extends S.C3D.Deck3D {
    constructor(o) { super(o); this.handheld = true; this.cartIn = false; this.camView = [0, 140, 292, 0, 44, 0]; this.tips = { power: 'POWER', start: 'START (pause / play)', a: 'A (start the track again)', left: 'Previous track', right: 'Next track', cart: 'Take the cartridge out' }; this.picture = null; this.card = null; }
    // the console: a CAD model of the real one (assets/consoles/models/gba/console.glb, meshed from its STEP file) - each part its
    // own piece: the shell, the end caps, the shoulder buttons, D-pad, START, SELECT, A, B, the lens (its printing from the
    // model's own artwork) and the LCD, which shows the game
    async load() {
      this.cartGeo = await loadCart();
      const { T } = S.C3D, m = await this.loadGlb('gba/console.glb'), acts = { a: 'a', start: 'start', 'shoulder-l': 'left', 'shoulder-r': 'right', led: 'power', power: 'power' };
      m.traverse(o => {
        if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
        const n = o.name.replace(/_\d+$/, ''), mt = o.material; mt.metalness = 0;
        if (!mt.map) mt.color.convertSRGBToLinear();               // the colours were given in sRGB
        if (acts[n]) o.userData.act = acts[n];
        if (n === 'dpad') this.dpad = o; if (n === 'a') this.btnA = o; if (n === 'led') this.led = o; if (n === 'screen') this.screen = o; if (n === 'lens') { mt.transparent = true; mt.depthWrite = false; mt.roughness = 0.06; o.renderOrder = 2; }
      });
      this.dev.add(m); this.model = m; this.led.material = this.led.material.clone();
      this.setScreen(); this.dirty = true;
    }
    build() {
      // it stands up facing you, leaning back a little, on the floor that takes its shadow
      const { T } = S.C3D, G = this.dev = new T.Group(); G.position.set(0, 44, 4); G.rotation.x = -0.32; this.g.add(G);
    }
    // the D-pad is one piece: left or right by where it's pressed
    actAt(p) {
      if (!this.dpad) return null; const q = this.dpad.worldToLocal(this.g.localToWorld(p.clone()));
      const b = this.dpad.geometry.boundingBox || (this.dpad.geometry.computeBoundingBox(), this.dpad.geometry.boundingBox), cx = (b.min.x + b.max.x) / 2;
      return Math.abs(q.x - cx) > 3 ? (q.x < cx ? 'left' : 'right') : null;
    }
    setCart(labelCanvas) {
      const { T, mat } = S.C3D;
      if (this.cart) { this.dev.remove(this.cart); this.cart = null; }
      if (!labelCanvas || !this.cartGeo) return;
      const c = new T.Group(), body = new T.Mesh(this.cartGeo, mat(0x8d8e95, { roughness: 0.6, side: T.DoubleSide })); body.castShadow = true;
      const L = CART.label, B = CART.box, t = new T.CanvasTexture(labelCanvas); t.encoding = T.sRGBEncoding;
      const lab = new T.Mesh(new T.PlaneGeometry(L.x1 - L.x0, L.y1 - L.y0), new T.MeshStandardMaterial({ map: t, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
      lab.position.set((L.x0 + L.x1) / 2 - (B.x0 + B.x1) / 2, (L.y0 + L.y1) / 2, L.z + 0.06 - B.z1 / 2);
      c.add(body, lab); c.userData.act = 'cart';
      // in the slot at the back, label facing out of the back, the top standing above the shell
      c.rotation.y = Math.PI; c.position.set(0, 15, -11.5); c.visible = false; this.dev.add(c); this.cart = c; this.dirty = true;
    }
    box_entry() { return new S.C3D.T.Vector3(0, 75, -11.5); }
    async insert() { const c = this.cart; if (!c) return; c.visible = true; this.cartIn = true; await this.anim(0.6, k => { c.position.y = 15 + 60 * Math.pow(1 - k, 3); }); }
    async ejectCart() { const c = this.cart; if (!c || !this.cartIn) return; await this.anim(0.5, k => { c.position.y = 15 + 70 * k * k; }); c.visible = false; this.cartIn = false; }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      if (this.led) { this.led.material.color.setHex(on ? 0x8dff7a : 0x1f2a1f); this.led.material.emissive = new S.C3D.T.Color(on ? 0x3cff3c : 0); }
      if (on) { this.boot = 1.8; } this.setScreen(); this.dirty = true;
    }
    async pressReset() { await this.press(this.btnA); }
    async press(b) { if (!b) return; const z = b.position.z; await this.anim(0.08, k => { b.position.z = z - 1 * k; }); await this.anim(0.08, k => { b.position.z = z - 1 + 1 * k; }); }
    // what's on the screen: the picture (or a title card drawn by `card`), the boot screen, or nothing
    setOverlay(f) { this.overlay = f || null; if (this.powerOn && !(this.boot > 0)) this.setScreen(); }
    setPicture(img, card) { this.picture = img || null; this.card = card || null; this.setScreen(); }
    setScreen() {
      const T = S.C3D.T, W = 240, H = 160, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      if (!this.powerOn) { x.fillStyle = '#4a5045'; x.fillRect(0, 0, W, H); }
      else if (this.boot > 0) {
        x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#3c3cb4'; x.font = 'italic 900 34px Arial'; x.textAlign = 'center'; x.fillText('GAME BOY', W / 2, 82);
        x.fillStyle = '#1a1a1a'; x.font = '700 12px Arial'; x.fillText('Nintendo', W / 2, 104);
      }
      else if (this.picture) { const im = this.picture, k = Math.max(W / im.width, H / im.height); x.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); }
      else if (this.card) this.card(x, W, H, S.CRT.drawText);
      else { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); }
      if (this.powerOn && !(this.boot > 0) && this.overlay) this.overlay(x, W, H, S.CRT.drawText);
      const t = new T.CanvasTexture(this.powerOn ? lcd(c, W, H) : c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
      if (!this.screen) return; t.flipY = false; const m = this.screen.material; if (m.map) m.map.dispose(); m.map = t; m.color.set(0xffffff); m.needsUpdate = true; this.dirty = true;
    }
    tick(dt) { if (this.boot > 0) { this.boot -= dt; if (this.boot <= 0) this.setScreen(); } }
  }
  S.GbaDeck = GbaDeck; S.gbaLabel = makeLabel;
  (S.DECKS = S.DECKS || {}).gba = { deck: GbaDeck, label: makeLabel };
})();
