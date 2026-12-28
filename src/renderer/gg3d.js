// The Sega Game Gear (1990) in 3D, in millimetres (210 wide, 114 high, 38 deep): the CAD model in
// assets/consoles/models/gamegear/console.glb (meshed part by part from its STEP file: the two shell halves, the screen panel,
// the D-pad, START and the 1 and 2 buttons, the power switch on the top). The cartridge is the Game Gear cart model
// (gamegear/front.stl and back.stl), standing in the slot at the top of the back, label to the back. A handheld: it plays on
// its own colour screen, with no TV.
//
// Its controls: the power switch on the top (or the power light), START pauses and plays, 1 restarts the track, left and right
// on the D-pad change track, and a click on the cartridge takes it out.
(() => {
  const S = window.S;
  const { Deck3D, mat } = S.C3D;
  let T;
  const COL = { front: 0x1c1c1f, back: 0x18181b, face: 0x0c0c0e, dpad: 0x2a2a2e, speaker: 0x141416, start: 0x2f5fc8, b1: 0x2a2a2e, b2: 0x2a2a2e,
    power: 0x2a2a2e, top: 0x2a2a2e, led: 0x3a0c0c, ledlens: 0x3a0c0c, slot: 0x18181b, misc: 0x18181b };
  const SCREEN = { x: 0, y: 14.9, z: 19.3, w: 64, h: 57.6 };                    // the LCD in the window of the panel
  const CART = { label: { x0: -27, x1: 27, y0: -27, y1: 25 }, face: 8.05, back: 5.9, z: -9, bottom: 14, rise: 70 };
  let geos = null;
  async function bytes(name) { const b = await window.api.conModel(name); return b instanceof Uint8Array ? b : new Uint8Array(b); }
  async function stl(name) {
    const u8 = await bytes(name), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = dv.getUint32(80, true), pos = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let v = 0; v < 9; v++) pos[i * 9 + v] = dv.getFloat32(84 + i * 50 + 12 + v * 4, true);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }

  // a Game Gear label: the cartridge picture when there is one, else the box front, with the black GAME GEAR band at the top
  async function makeLabel(g, img) {
    const L = CART.label, px = 14, W = Math.round((L.x1 - L.x0) * px), H = Math.round((L.y1 - L.y0) * px), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && S.findCartLabel && S.findCartLabel(cart, W / H);
    if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); return c; }
    const front = g.art && g.art.front ? await img(g.art.front) : null, band = H * 0.15;
    x.fillStyle = '#111'; x.fillRect(0, 0, W, H);
    if (front) { const k = Math.max(W / front.width, (H - band) / front.height); x.save(); x.beginPath(); x.rect(0, band, W, H - band); x.clip(); x.drawImage(front, (W - front.width * k) / 2, band + (H - band - front.height * k) * 0.3, front.width * k, front.height * k); x.restore(); }
    else { x.fillStyle = '#fff'; x.font = `900 ${H * 0.1}px Arial`; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase(), W / 2, H * 0.6, W * 0.9); }
    const logo = await img('../../assets/consoles/logos/gamegear.png');
    if (logo) { const k = Math.min(W * 0.6 / logo.width, band * 0.7 / logo.height); x.drawImage(logo, (W - logo.width * k) / 2, (band - logo.height * k) / 2, logo.width * k, logo.height * k); }
    else { x.fillStyle = '#fff'; x.font = `italic 900 ${band * 0.55}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GAME GEAR', W / 2, band / 2); }
    return c;
  }

  class GgDeck extends Deck3D {
    constructor(o = {}) {
      super(o); this.handheld = true; this.cartIn = false; this.camView = [0, 175, 330, 0, 52, 0]; this.picture = null; this.card = null;
      this.tips = { power: 'POWER', start: 'START (pause / play)', a: '1 (start the track again)', left: 'Previous track', right: 'Next track', cart: 'Take the cartridge out' };
    }
    build() { T = S.C3D.T; const G = this.dev = new T.Group(); G.position.set(0, 62, 0); G.rotation.x = -0.32; this.g.add(G); }
    async load() {
      T = S.C3D.T; this.cartGeos = geos || (geos = await Promise.all([stl('gamegear/front.stl'), stl('gamegear/back.stl')]));
      const m = await this.loadGlb('gamegear/console.glb'), acts = { start: 'start', b1: 'a', b2: 'a', power: 'power', top: 'power', led: 'power', ledlens: 'power' };
      m.traverse(o => {
        if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; const n = o.name.replace(/_\d+$/, '');
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        if (n === 'lcd') { o.visible = false; return; }
        if (n === 'glass') { o.material = new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false }); o.renderOrder = 2; o.castShadow = false; return; }
        o.material = mat(COL[n] !== undefined ? COL[n] : 0x1c1c1f, { roughness: n === 'start' ? 0.4 : 0.55, side: T.DoubleSide });
        if (acts[n]) o.userData.act = acts[n];
        if (n === 'dpad') this.dpad = o; if (n === 'b1') this.btnA = o; if (n === 'ledlens') this.led = o;
      });
      this.dev.add(m); this.model = m;
      const s = new T.Mesh(new T.PlaneGeometry(SCREEN.w, SCREEN.h), new T.MeshBasicMaterial({ color: 0xffffff })); s.position.set(SCREEN.x, SCREEN.y, SCREEN.z); this.dev.add(s); this.screen = s;
      this.setScreen(); this.dirty = true;
    }
    actAt(p) {
      if (!this.dpad) return null; const q = this.dpad.worldToLocal(this.g.localToWorld(p.clone()));
      const b = this.dpad.geometry.boundingBox || (this.dpad.geometry.computeBoundingBox(), this.dpad.geometry.boundingBox), cx = (b.min.x + b.max.x) / 2;
      return Math.abs(q.x - cx) > 3 ? (q.x < cx ? 'left' : 'right') : null;
    }
    setCart(labelCanvas) {
      if (this.cart) { this.dev.remove(this.cart); this.cart = null; }
      if (!labelCanvas || !this.cartGeos) return;
      const L = CART.label, inner = new T.Group(), outer = new T.Group(), shell = mat(0x141416, { roughness: 0.55, side: T.DoubleSide });
      const [f, b] = this.cartGeos.map(g => { const o = new T.Mesh(g, shell); o.castShadow = o.receiveShadow = true; return o; });
      b.position.z = -5.9; inner.add(f, b);                                             // (the back half under the front: their open sides meet)
      const tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
      const lab = new T.Mesh(new T.PlaneGeometry(L.x1 - L.x0, L.y1 - L.y0), new T.MeshStandardMaterial({ map: tex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }));
      lab.position.set((L.x0 + L.x1) / 2, (L.y0 + L.y1) / 2, CART.face + 0.05); inner.add(lab);
      inner.position.y = 33.5; outer.add(inner); outer.rotation.y = Math.PI;              // standing, label to the back
      outer.userData.act = 'cart'; outer.position.set(0, CART.bottom, CART.z); outer.visible = false; this.dev.add(outer); this.cart = outer; this.dirty = true;
    }
    box_entry() { return new T.Vector3(0, CART.bottom + CART.rise, CART.z); }
    async insert() { const c = this.cart; if (!c) return; c.visible = true; this.cartIn = true; await this.anim(0.6, k => { c.position.y = CART.bottom + CART.rise * Math.pow(1 - k, 3); }); }
    async ejectCart() { const c = this.cart; if (!c || !this.cartIn) return; await this.anim(0.5, k => { c.position.y = CART.bottom + (CART.rise + 10) * k * k; }); c.visible = false; this.cartIn = false; }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      if (this.led) { this.led.material.color.setHex(on ? 0x3aff4a : 0x0c2a0c); this.led.material.emissive = new T.Color(on ? 0x20ff30 : 0); this.led.material.emissiveIntensity = on ? 1.8 : 1; }
      if (on) { this.boot = 2.2; this.bootAt = performance.now(); } this.setScreen(); this.dirty = true;
    }
    async pressReset() { await this.press(this.btnA); }
    async press(b) { if (!b) return; const z = b.position.z; await this.anim(0.08, k => { b.position.z = z - 1 * k; }); await this.anim(0.08, k => { b.position.z = z - 1 + 1 * k; }); }
    setOverlay(f) { this.overlay = f || null; if (this.powerOn && !(this.boot > 0)) this.setScreen(); }
    setPicture(img, card) { this.picture = img || null; this.card = card || null; this.setScreen(); }
    setScreen() {
      const W = 160, H = 144, K = 3, c = document.createElement('canvas'); c.width = W * K; c.height = H * K; const x = c.getContext('2d'), w = W * K, h = H * K;
      if (!this.powerOn) { x.fillStyle = '#1d2220'; x.fillRect(0, 0, w, h); }
      else if (this.boot > 0) {
        // the boot: the SEGA logo on black, coming up
        x.fillStyle = '#000'; x.fillRect(0, 0, w, h); const a = Math.min(1, (2.2 - this.boot) / 0.8);
        x.globalAlpha = a; x.fillStyle = '#1f5fd8'; x.font = `italic 900 ${h * 0.2}px "Arial Black", Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SEGA', w / 2, h / 2); x.globalAlpha = 1;
      }
      else if (this.picture) { const im = this.picture, k = Math.max(w / im.width, h / im.height); x.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k); }
      else if (this.card) this.card(x, w, h, S.CRT.drawText);
      else { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); }
      if (this.powerOn && !(this.boot > 0) && this.overlay) this.overlay(x, w, h, S.CRT.drawText);
      if (this.powerOn) { x.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < W; i++) x.fillRect(i * K, 0, 1, h); for (let j = 0; j < H; j++) x.fillRect(0, j * K, w, 1); }
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
      if (!this.screen) return; const m = this.screen.material; if (m.map) m.map.dispose(); m.map = t; m.needsUpdate = true; this.dirty = true;
    }
    tick() { if (this.boot > 0) { const b = 2.2 - (performance.now() - this.bootAt) / 1000, step = Math.floor(b / 0.08) !== Math.floor(this.boot / 0.08); this.boot = b; if (step || b <= 0) this.setScreen(); } }
  }
  S.GgDeck = GgDeck;
  (S.DECKS = S.DECKS || {}).gamegear = { deck: GgDeck, label: makeLabel };
})();
