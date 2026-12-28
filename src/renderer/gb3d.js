// The Game Boy (DMG-01, 1989) in 3D, in millimetres (90 wide, 148 high, 32 deep): the CAD model in
// assets/consoles/models/gb/console.glb (meshed part by part from its STEP file), its lens printed with the model's own artwork,
// the "Nintendo GAME BOY" and button printing from its pictures (gb/print). The cartridge is the Game Boy cart model
// (gb/front.stl and back.stl), label to the back, as it goes in. A handheld: it plays on its own screen - the four greens of the
// original's LCD - with no TV.
//
// Its controls: the POWER switch on the top edge (or the power light), START pauses and plays, A restarts the track, left and
// right on the D-pad change track, and a click on the cartridge takes it out. The Game Boy Color uses the same model, in a colour
// of its own and with a colour screen.
(() => {
  const S = window.S;
  const { Deck3D, mat } = S.C3D;
  let T;
  const COL = { shell: 0xc4c0b8, back: 0xbdb9b1, battery: 0xbdb9b1, a: 0x9a2a5a, b: 0x9a2a5a, select: 0x86868e, start: 0x86868e, dpad: 0x262629,
    contrast: 0xa9a59e, volume: 0xa9a59e, power: 0xa9a59e, led: 0x3a0c0c, jack: 0x222224, link: 0x333336, screws: 0x8d8d92, board: 0x1d3a22, lcdbase: 0x2a2c26 };
  const GBC_SHELL = 0x1f9fa3;                                        // the Game Boy Color here is in "Teal"
  const CART = { label: { x0: -24, x1: 24, z0: -24, z1: 17, y: -1.18 }, top: 75, out: 11, slotZ: -11 };
  const PRINT = [['logo', -3.5, -4.3, 66, 6.24], ['b', 18.9, -40.6, 3.4, 4], ['a', 33, -32.5, 3.4, 4], ['select', -12.1, -55.6, 11.6, 2], ['start', 3.9, -55.6, 9.7, 2]];
  const DMG = [[202, 220, 159], [139, 172, 15], [48, 98, 48], [15, 56, 15]];   // the DMG's four shades, light to dark
  let geos = null;
  async function bytes(name) { const b = await window.api.conModel(name); return b instanceof Uint8Array ? b : new Uint8Array(b); }
  async function stl(name) {
    const u8 = await bytes(name), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = dv.getUint32(80, true), pos = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let v = 0; v < 9; v++) pos[i * 9 + v] = dv.getFloat32(84 + i * 50 + 12 + v * 4, true);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }
  async function picture(name) { const u = URL.createObjectURL(new Blob([await bytes(name)], { type: 'image/png' })); const im = new Image(); im.src = u; await im.decode(); return im; }

  // a Game Boy label: the cartridge picture when there is one, else the box front, with the grey "Nintendo GAME BOY" band
  async function makeLabel(g, img) {
    const L = CART.label, px = 14, W = Math.round((L.x1 - L.x0) * px), H = Math.round((L.z1 - L.z0) * px), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && S.findCartLabel && S.findCartLabel(cart, W / H);
    if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); return c; }
    const front = g.art && g.art.front ? await img(g.art.front) : null;
    if (front) { const k = Math.max(W / front.width, H / front.height); x.drawImage(front, (W - front.width * k) / 2, (H - front.height * k) * 0.35, front.width * k, front.height * k); }
    else { x.fillStyle = '#2a3f8e'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.font = `900 ${H * 0.12}px Arial`; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase(), W / 2, H * 0.55, W * 0.9); }
    return c;
  }
  // the picture as the DMG shows it: four greens, the dots' grid
  function dmg(src, W, H, colour) {
    const s = document.createElement('canvas'); s.width = W; s.height = H; const sx = s.getContext('2d'); sx.drawImage(src, 0, 0, W, H);
    const d = sx.getImageData(0, 0, W, H), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      if (colour) { for (let k = 0; k < 3; k++) p[i + k] = 26 + p[i + k] * 0.86; continue; }
      const l = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255, q = DMG[Math.min(3, Math.floor((1 - l) * 4))]; p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2];
    }
    sx.putImageData(d, 0, 0);
    const K = 4, c = document.createElement('canvas'); c.width = W * K; c.height = H * K; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(s, 0, 0, W * K, H * K);
    x.fillStyle = colour ? 'rgba(10,10,10,.22)' : 'rgba(30,50,20,.22)'; for (let i = 0; i < W; i++) x.fillRect(i * K, 0, 1, H * K); for (let j = 0; j < H; j++) x.fillRect(0, j * K, W * K, 1);
    return c;
  }

  class GbDeck extends Deck3D {
    constructor(o = {}) {
      super(o); this.handheld = true; this.cartIn = false; this.colour = o.console === 'gbc'; this.camView = [0, 175, 395, 0, 78, 0]; this.picture = null; this.card = null;
      this.tips = { power: 'POWER', start: 'START (pause / play)', a: 'A (start the track again)', left: 'Previous track', right: 'Next track', cart: 'Take the cartridge out' };
    }
    build() { T = S.C3D.T; const G = this.dev = new T.Group(); G.position.set(0, 82, 6); G.rotation.x = -0.3; this.g.add(G); }
    async load() {
      T = S.C3D.T; this.cartGeos = geos || (geos = await Promise.all([stl('gb/front.stl'), stl('gb/back.stl')]));
      const m = await this.loadGlb('gb/console.glb'), acts = { a: 'a', start: 'start', led: 'power', power: 'power', b: 'a' };
      m.traverse(o => {
        if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; const n = o.name.replace(/_\d+$/, '');
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        if (n === 'lens') { const mt = o.material; mt.transparent = true; mt.depthWrite = false; mt.roughness = 0.08; mt.metalness = 0; o.renderOrder = 2; if (mt.map) mt.map.encoding = T.sRGBEncoding; }
        else if (n === 'lcdbase') o.visible = false;                    // (a plate over the LCD in the model: the lens shows the LCD itself)
        else if (n === 'screen') { o.material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }); this.screen = o; }
        else o.material = mat(n === 'shell' && this.colour ? GBC_SHELL : COL[n] !== undefined ? COL[n] : 0x999999, { roughness: /a|b/.test(n) && n.length === 1 ? 0.35 : 0.58 });
        if (acts[n]) o.userData.act = acts[n];
        if (n === 'dpad') this.dpad = o; if (n === 'a') this.btnA = o; if (n === 'led') this.led = o;
      });
      this.dev.add(m); this.model = m;
      for (const [n, x, y, w, h0] of PRINT) {
        // on the Game Boy Color, the GAME BOY COLOR logo in its place
        const gbc = this.colour && n === 'logo', h = gbc ? w * 118 / 1000 : h0;
        try { const im = gbc ? await (async () => { const i = new Image(); i.src = '../../assets/consoles/logos/gbc.png'; await i.decode(); return i; })() : await picture(`gb/print/${n}.png`), t = new T.Texture(im); t.encoding = T.sRGBEncoding; t.needsUpdate = true;
          const d = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3 })); d.position.set(x, y, 14.03); this.dev.add(d); } catch {}
      }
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
      const L = CART.label, inner = new T.Group(), outer = new T.Group(), shell = mat(this.colour ? 0x2a2a2e : 0x8f9094, { roughness: 0.6, side: T.DoubleSide });
      const [f, b] = this.cartGeos.map(g => { const o = new T.Mesh(g, shell); o.castShadow = o.receiveShadow = true; return o; }); b.position.y = 5.3; inner.add(f, b);
      const tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
      const lab = new T.Mesh(new T.PlaneGeometry(L.x1 - L.x0, L.z1 - L.z0), new T.MeshStandardMaterial({ map: tex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }));
      lab.rotation.x = Math.PI / 2; lab.position.set((L.x0 + L.x1) / 2, L.y, (L.z0 + L.z1) / 2); inner.add(lab);
      inner.rotation.x = -Math.PI / 2; outer.add(inner); outer.rotation.y = Math.PI;      // standing, label to the back
      outer.userData.act = 'cart'; outer.position.set(0, CART.top + CART.out - 32.5, CART.slotZ); outer.visible = false; this.dev.add(outer); this.cart = outer; this.dirty = true;
    }
    box_entry() { return new T.Vector3(0, CART.top + CART.out - 32.5 + 70, CART.slotZ); }
    async insert() { const c = this.cart; if (!c) return; const y = CART.top + CART.out - 32.5; c.visible = true; this.cartIn = true; await this.anim(0.6, k => { c.position.y = y + 70 * Math.pow(1 - k, 3); }); }
    async ejectCart() { const c = this.cart; if (!c || !this.cartIn) return; const y = CART.top + CART.out - 32.5; await this.anim(0.5, k => { c.position.y = y + 80 * k * k; }); c.visible = false; this.cartIn = false; }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      if (this.led) { this.led.material.color.setHex(on ? 0xff3a2a : 0x3a0c0c); this.led.material.emissive = new T.Color(on ? 0xff2010 : 0); this.led.material.emissiveIntensity = on ? 2.2 : 1; }
      if (on) { this.boot = 2.2; this.bootAt = performance.now(); } this.setScreen(); this.dirty = true;
    }
    async pressReset() { await this.press(this.btnA); }
    async press(b) { if (!b) return; const z = b.position.z; await this.anim(0.08, k => { b.position.z = z - 1 * k; }); await this.anim(0.08, k => { b.position.z = z - 1 + 1 * k; }); }
    setOverlay(f) { this.overlay = f || null; if (this.powerOn && !(this.boot > 0)) this.setScreen(); }
    setPicture(img, card) { this.picture = img || null; this.card = card || null; this.setScreen(); }
    setScreen() {
      const W = 160, H = 144, K = 2, c = document.createElement('canvas'); c.width = W * K; c.height = H * K; const x = c.getContext('2d'), w = W * K, h = H * K;
      if (!this.powerOn) { x.fillStyle = this.colour ? '#3b3d38' : '#8f9a62'; x.fillRect(0, 0, w, h); }
      else if (this.boot > 0) {
        // the boot: the Nintendo logo sliding down to the middle
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); const y = h * 0.48 * Math.min(1, (2.2 - this.boot) / 1.4);
        x.fillStyle = this.colour ? '#3c3cb4' : '#000'; x.font = `italic 900 ${h * 0.13}px Arial`; x.textAlign = 'center'; x.fillText('Nintendo', w / 2, y); x.font = `700 ${h * 0.05}px Arial`; x.fillText('®', w * 0.78, y - h * 0.06);
      }
      else if (this.picture) { const im = this.picture, k = Math.max(w / im.width, h / im.height); x.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k); }
      else if (this.card) this.card(x, w, h, S.CRT.drawText);
      else { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
      if (this.powerOn && !(this.boot > 0) && this.overlay) this.overlay(x, w, h, S.CRT.drawText);
      const t = new T.CanvasTexture(this.powerOn ? dmg(c, W, H, this.colour) : c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; t.flipY = false;
      if (!this.screen) return; const m = this.screen.material; if (m.map) m.map.dispose(); m.map = t; m.needsUpdate = true; this.dirty = true;
    }
    // (the boot runs on the clock, not on frames, so a slow frame rate doesn't stretch it)
    tick(dt) { if (this.boot > 0) { const b = 2.2 - (performance.now() - this.bootAt) / 1000, step = Math.floor(b / 0.08) !== Math.floor(this.boot / 0.08); this.boot = b; if (step || b <= 0) this.setScreen(); } }
  }
  S.GbDeck = GbDeck;
  (S.DECKS = S.DECKS || {}).gb = { deck: GbDeck, label: makeLabel };
  S.DECKS.gbc = { deck: GbDeck, label: makeLabel };
})();
