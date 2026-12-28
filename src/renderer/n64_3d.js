// The Nintendo 64 (1996) in 3D, in millimetres: the textured model in assets/consoles/models/n64/console.glb (converted from its
// FBX, the controller and its cable left out), with the cartridge from n64/front.stl and back.stl (the two halves of the shell)
// and the game's label on its front.
//
// As on the real one: the cartridge goes in from above, label to the front, pushing the slot's two dust flaps down; POWER slides
// forward and the red light comes on; RESET is pushed in; a click on the cartridge takes it out.
(() => {
  const S = window.S;
  const { Deck3D, mat } = S.C3D;
  let T;
  const MODEL_FLOOR = 13.6;                                         // the model's feet (its y is moved down by this)
  const SLOT = { x: 0, z: -68.3, top: 60.3 - MODEL_FLOOR, flapA: -81.8, flapB: -54.8 };
  const CART = { label: { x0: -27.6, x1: 27.6, z0: 5.9, z1: 69.1, y: -9.06, r: 3 }, depth: 42 };     // the label's recess in the shell's middle panel (measured off front.stl)
  const PORTS = [-66, -39, 41, 68], PORT = { k: 1.55, y: 43, face: 72.6 };     // the front face is at z 72.6 (the model's own frame)
  let geos = null;
  async function stl(name) {
    const buf = await window.api.conModel(name), u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = dv.getUint32(80, true);
    const pos = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let v = 0; v < 9; v++) pos[i * 9 + v] = dv.getFloat32(84 + i * 50 + 12 + v * 4, true);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }
  async function loadCart() { if (!geos) geos = Promise.all([stl('n64/front.stl'), stl('n64/back.stl')]); return geos; }

  // an N64 label, as on the real ones: the cartridge picture when LaunchBox has one (it is the label), else the box front's art
  // full height with the Nintendo badge at the top right and the white strip along the bottom with the NINTENDO 64 mark - cut to
  // the recess's rounded corners
  let n64Logo = null;
  async function makeLabel(g, img) {
    const L = CART.label, px = 12, W = Math.round((L.x1 - L.x0) * px), H = Math.round((L.z1 - L.z0) * px), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.beginPath(); x.roundRect(0, 0, W, H, L.r * px); x.clip();
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && S.findCartLabel && S.findCartLabel(cart, W / H);
    if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); return c; }
    const front = g.art && g.art.front ? await img(g.art.front) : null, foot = H * 0.2;
    x.fillStyle = '#f4f2ec'; x.fillRect(0, 0, W, H);
    if (front) { const k = Math.max(W / front.width, (H - foot) / front.height); x.save(); x.beginPath(); x.rect(0, 0, W, H - foot); x.clip(); x.drawImage(front, (W - front.width * k) / 2, (H - foot - front.height * k) * 0.35, front.width * k, front.height * k); x.restore(); }
    else { const gr = x.createLinearGradient(0, 0, 0, H - foot); gr.addColorStop(0, '#2b3e9a'); gr.addColorStop(1, '#0c1440'); x.fillStyle = gr; x.fillRect(0, 0, W, H - foot); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${H * 0.09}px Arial`; x.fillText(String(g.title).toUpperCase(), W / 2, (H - foot) * 0.55, W * 0.88); }
    // the Nintendo badge
    const bw = W * 0.3, bh = H * 0.065, bx = W * 0.95 - bw, by = H * 0.03; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(bx, by, bw, bh, bh / 2); x.fill(); x.strokeStyle = '#111'; x.lineWidth = bh * 0.08; x.stroke();
    x.fillStyle = '#111'; x.font = `800 ${bh * 0.62}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Nintendo', bx + bw / 2, by + bh * 0.54, bw * 0.86);
    // the strip at the foot: the title and the NINTENDO 64 mark in its box
    x.fillStyle = '#f7f6f2'; x.fillRect(0, H - foot, W, foot);
    x.fillStyle = '#222'; x.textAlign = 'left'; x.font = `700 ${foot * 0.16}px Arial`; x.fillText(String(g.title), W * 0.05, H - foot * 0.62, W * 0.6); x.fillText(g.year ? `©${g.year} ${g.publisher || 'Nintendo'}` : (g.publisher || 'Nintendo'), W * 0.05, H - foot * 0.36, W * 0.6);
    const mw = foot * 0.92, mx = W * 0.95 - mw, my = H - foot * 0.96; x.fillStyle = '#fff'; x.fillRect(mx, my, mw, mw * 0.95); x.strokeStyle = '#333'; x.lineWidth = 1.5; x.strokeRect(mx, my, mw, mw * 0.95);
    if (!n64Logo) n64Logo = await img('../../assets/consoles/logos/n64.png').catch(() => null);
    if (n64Logo) { const k = Math.min(mw * 0.9 / n64Logo.width, mw * 0.85 / n64Logo.height); x.drawImage(n64Logo, mx + (mw - n64Logo.width * k) / 2, my + (mw * 0.95 - n64Logo.height * k) / 2, n64Logo.width * k, n64Logo.height * k); }
    return c;
  }

  class N64Deck extends Deck3D {
    constructor(o) { super(o); this.lift = 0.9; this.cartIn = false; this.camView = [24, 215, 455, 0, 34, -12]; this.tips = { power: 'POWER', reset: 'RESET', cart: 'Take the cartridge out' }; }
    async load() {
      T = S.C3D.T; this.cartGeos = await loadCart();
      const m = await this.loadGlb('n64/console.glb'), parts = {}, ports = [];
      m.traverse(o => {
        if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const n = o.name; parts[n] = o;
        if (o.material) { o.material.metalness = Math.min(o.material.metalness, 0.1); }
        if (/^p(Cylinder[45]|Cube[58])/.test(n)) ports.push(o);
      });
      m.position.y = -MODEL_FLOOR; this.g.add(m); m.updateMatrixWorld(true);
      // the model has its controller ports all in one place: four of them, spread along the front as on the real one
      // (and standing out in front of it, and small): one port, the size of the real ones, set on the front face and copied to four -
      // two each side of the badge, as on the real one
      if (ports.length) {
        ports.forEach(o => { if (/_\d+$/.test(o.name)) o.visible = false; });
        const set = ports.filter(o => !/_\d+$/.test(o.name)), box = new T.Box3(); set.forEach(o => box.expandByObject(o));
        const ctr = box.getCenter(new T.Vector3()), proto = new T.Group(); proto.position.copy(this.g.worldToLocal(ctr.clone())); this.g.add(proto); proto.updateMatrixWorld(true);
        set.forEach(o => proto.attach(o)); proto.scale.setScalar(PORT.k);
        const back = this.g.worldToLocal(box.min.clone()).z, depth = proto.position.z - back;
        PORTS.forEach((px, i) => { const p = i ? proto.clone() : proto; p.position.set(px, PORT.y - MODEL_FLOOR, PORT.face + depth * PORT.k - 0.6); if (i) this.g.add(p); });
      }
      // the slot's two flaps turn down on their outer edges as the cartridge pushes in
      for (const [n, z] of [['slot_cover_1', SLOT.flapA], ['slot_cover_2', SLOT.flapB]]) if (parts[n]) { const p = new T.Group(); p.position.set(0, SLOT.top, z); this.g.add(p); p.attach(parts[n]); this[n] = p; }
      for (const [n, a] of [['button_1', 'power'], ['button_2', 'reset']]) if (parts[n]) { const p = new T.Group(); this.g.add(p); p.attach(parts[n]); parts[n].userData.act = a; this[a + 'Pivot'] = p; }
      // the red light, on the front under the badge
      this.led = this.add(new T.SphereGeometry(1.6, 14, 10), mat(0x3a0c0c, { emissive: 0x000000, roughness: 0.3 }), 1, 15, 72.4); this.led.scale.set(1.8, 0.7, 0.5);
      this.ledGlow = new T.PointLight(0xff2a1a, 0, 50); this.ledGlow.position.set(1, 15, 82); this.g.add(this.ledGlow);
      this.dirty = true;
    }
    setCart(labelCanvas) {
      if (this.cart) { this.g.remove(this.cart); this.cart = null; }
      if (!labelCanvas || !this.cartGeos) return;
      const L = CART.label, inner = new T.Group(), outer = new T.Group(), shell = mat(0x55565c, { roughness: 0.62, side: T.DoubleSide });
      for (const g of this.cartGeos) { const o = new T.Mesh(g, shell); o.castShadow = o.receiveShadow = true; inner.add(o); }
      const tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
      const lab = new T.Mesh(new T.PlaneGeometry(L.x1 - L.x0, L.z1 - L.z0), new T.MeshStandardMaterial({ map: tex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }));
      lab.rotation.x = Math.PI / 2;                                        // facing -y (the front of the shell), upright in z
      lab.position.set(0, L.y, (L.z0 + L.z1) / 2); inner.add(lab);
      inner.rotation.x = -Math.PI / 2;                                    // standing: its z up, its front (-y) toward the viewer
      outer.add(inner); outer.userData.act = 'cart'; outer.position.set(SLOT.x, SLOT.top - CART.depth + 160, SLOT.z); outer.visible = false;
      this.g.add(outer); this.cart = outer; this.dirty = true;
    }
    flaps(k) { if (this.slot_cover_1) this.slot_cover_1.rotation.x = 1.35 * k; if (this.slot_cover_2) this.slot_cover_2.rotation.x = -1.35 * k; }
    box_entry() { return new S.C3D.T.Vector3(SLOT.x, SLOT.top - CART.depth + 160, SLOT.z); }
    async insert() {
      const c = this.cart; if (!c) return; c.visible = true; this.cartIn = true;
      const y1 = SLOT.top - CART.depth, y0 = y1 + 160, yf = SLOT.top + 2;
      await this.anim(0.8, k => { const e = 1 - Math.pow(1 - k, 3), y = y0 + (y1 - y0) * e; c.position.y = y; this.flaps(S.clamp((yf - y) / 8, 0, 1)); });
    }
    async ejectCart() {
      const c = this.cart; if (!c || !this.cartIn) return; const y1 = SLOT.top - CART.depth, yf = SLOT.top + 2;
      await this.anim(0.6, k => { const y = y1 + 170 * k * k; c.position.y = y; this.flaps(S.clamp((yf - y) / 8, 0, 1)); });
      this.flaps(0); c.visible = false; this.cartIn = false;
    }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on; const p = this.powerPivot;
      await this.anim(0.2, k => { if (p) p.position.z = 9 * (on ? k : 1 - k); });            // POWER slides forward to switch on
      this.led.material.emissive.setHex(on ? 0xff1a0c : 0); this.led.material.color.setHex(on ? 0xff4a3a : 0x3a0c0c); this.ledGlow.intensity = on ? 0.55 : 0; this.dirty = true;
    }
    async pressReset() { const p = this.resetPivot; if (!p) return; await this.anim(0.08, k => { p.position.y = -2.5 * k; }); await this.anim(0.12, k => { p.position.y = -2.5 * (1 - k); }); }
  }
  S.N64Deck = N64Deck;
  (S.DECKS = S.DECKS || {}).n64 = { deck: N64Deck, label: makeLabel };
})();
