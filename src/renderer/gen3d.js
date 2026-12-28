// The Sega Genesis (the first model, 1989) in 3D, in millimetres (280 wide, 63 high, 218 deep): assets/consoles/models/genesis/
// console.glb, the textured "GENESIS" model you sent (the console out of its scene: top with its printing, bottom, controller
// ports, headphone jack, the light). Its cartridge is the scene's Genesis cartridge (genesis/cart.glb) with the game's label on
// it, and the game comes in the scene's Genesis case (genesis/case.glb, brought up to the real 190 mm), which the Master System
// shares (CartCase, below).
//
// With a 32X game the 32X (32x/console.glb, from your scans of its top and bottom shells and its slot flaps) sits on the Genesis,
// plugged into its slot, and the 32X's cartridge goes into the 32X's own slot on top - as in your photos.
//
// As on the real one: the case slides in beside the console and opens, the cartridge comes out of it and down into the slot; POWER
// (the switch at the front left) lights the light on the dome; RESET restarts the track; a click on the cartridge takes it out,
// back into its case, which shuts and goes.
(() => {
  const S = window.S;
  const { Deck3D, mat } = S.C3D;
  let T;
  // the Genesis: its slot and the switches (measured off the model); the 32X sits over the slot
  const GEN = { slot: { x: 32, z: -46.5, top: 62 }, depth: 30 };
  // the 32X, in its own frame (its slot over its own middle, a little to the back), and where it sits on the Genesis
  const X32 = { slot: { x: 0.1, z: -18.35, top: 67, front: -9.1, back: -27.6, flapY: 62.5 }, at: [GEN.slot.x - 0.1, 62, GEN.slot.z + 18.35], depth: 36 };
  // the 32X's cartridge shell (lying, label up, centred in x and z, 17 thick): the label's recess on its front
  const C32 = { label: { x0: -38, x1: 38, z0: -29.5, z1: 15.5, y: 16.68 }, end: 36.5, thick: 17 };
  let cart32 = null, cartGen = null, caseSrc = null;
  const loadImg = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });

  // ---- labels
  // the Genesis cartridge's label, laid out as the model's (872 x 805: the title band across the top, which wraps over the
  // cartridge's top edge, GENESIS standing up the red strip on the left, the art, SEGA along the foot) - or the cartridge photo
  async function genLabel(g, img) {
    const W = 872, H = 805, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && S.findCartLabel && S.findCartLabel(cart, W / H);
    if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); return c; }
    const front = g.art && g.art.front ? await img(g.art.front) : null, red = '#d0202a';
    x.fillStyle = red; x.fillRect(0, 0, W, H);
    const A = { x: 107, y: 105, w: W - 107, h: 600 };
    if (front) { const k = Math.max(A.w / front.width, A.h / front.height); x.save(); x.beginPath(); x.rect(A.x, A.y, A.w, A.h); x.clip(); x.drawImage(front, A.x + (A.w - front.width * k) / 2, A.y + (A.h - front.height * k) * 0.25, front.width * k, front.height * k); x.restore(); }
    else { const gr = x.createLinearGradient(0, A.y, 0, A.y + A.h); gr.addColorStop(0, '#2b4a8f'); gr.addColorStop(1, '#0d1430'); x.fillStyle = gr; x.fillRect(A.x, A.y, A.w, A.h); }
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let fs = 64; const t = String(g.title).toUpperCase(); x.font = `700 ${fs}px Arial`; while (x.measureText(t).width > W * 0.86 && fs > 20) { fs -= 2; x.font = `700 ${fs}px Arial`; } x.fillText(t, A.x + A.w / 2, 54);
    x.save(); x.translate(54, A.y + A.h / 2); x.rotate(-Math.PI / 2); x.font = '900 108px Arial'; x.fillText('GENESIS', 0, 6, A.h * 0.96); x.restore();
    x.fillStyle = '#1d3fbf'; x.font = 'italic 900 70px "Arial Black", Arial'; x.fillText('SEGA', A.x + A.w / 2, 755);
    return c;
  }
  // a 32X cartridge's label: the cartridge photo, else the box front's art under the black band with the 32X logo
  async function x32Label(g, img) {
    const L = C32.label, px = 10, W = Math.round((L.x1 - L.x0) * px), H = Math.round((L.z1 - L.z0) * px), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && S.findCartLabel && S.findCartLabel(cart, W / H);
    if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); return c; }
    const front = g.art && g.art.front ? await img(g.art.front) : null, band = H * 0.2;
    x.fillStyle = '#0b0b0d'; x.fillRect(0, 0, W, H);
    if (front) { const k = Math.max(W / front.width, (H - band) / front.height); x.save(); x.beginPath(); x.rect(0, band, W, H - band); x.clip(); x.drawImage(front, (W - front.width * k) / 2, band + (H - band - front.height * k) * 0.3, front.width * k, front.height * k); x.restore(); }
    else { x.fillStyle = '#f2b51c'; x.fillRect(0, band, W, H - band); x.fillStyle = '#b01018'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `italic 900 ${H * 0.09}px Impact, Arial`; x.fillText(String(g.title).toUpperCase(), W / 2, band + (H - band) * 0.55, W * 0.9); }
    x.fillStyle = '#0b0b0d'; x.fillRect(0, 0, W, band);
    const logo = await img('../../assets/consoles/logos/32x.png');
    if (logo) { const k = Math.min(W * 0.6 / logo.width, band * 0.72 / logo.height); x.drawImage(logo, (W - logo.width * k) / 2, (band - logo.height * k) / 2, logo.width * k, logo.height * k); }
    return c;
  }

  // ---- the case: the Genesis case lying flat beside the console, its spine on the left so it opens from the right like a book;
  // the sleeve under its clear front shows the game's front, spine and back, and the cartridge lies in its tray
  const CK = 190.5 / 169;                                      // (the model's case is brought up to the real 190.5 mm)
  const CASE = { spine: -31.4 * 1, open: 97.4, len: 95.2, floor: -4.8, lidZ: 12.4 };
  class CartCase {
    constructor(deck, at) { this.deck = deck; this.at = at; }
    async load() {
      T = S.C3D.T; const d = this.deck;
      if (!caseSrc) caseSrc = await d.loadGlb('genesis/case.glb');
      const m = caseSrc.clone(true), root = this.root = new T.Group(), parts = {};
      m.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; parts[o.name.replace(/_\d+$/, '').split('__')[0]] = o; if (o.material) o.material = o.material.clone(); });
      // lying: the case's long side (its x) along the depth, the spine (its -y) on the left, the front (its +z) up
      root.matrix.makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0)); root.matrix.decompose(root.position, root.quaternion, root.scale);
      root.position.set(...this.at); root.add(m); root.userData.act = 'cart'; d.g.add(root); root.updateMatrixWorld(true);
      // the lid (the clear front with the sleeve's front under it) turns on the spine
      const lid = this.lid = new T.Group(); lid.position.set(0, CASE.spine + 0.4, CASE.lidZ); root.add(lid); lid.updateMatrixWorld(true);
      for (const o of Object.values(parts)) if (/Box_Top|art_front/.test(o.name)) lid.attach(o);
      for (const o of Object.values(parts)) { const n = o.name; if (/Box_(Top|Bottom|Spine)|SEGA_Logo/.test(n)) { o.material.color.setHex(0x0c0c0e); o.material.roughness = 0.35; o.material.metalness = 0; } }
      this.sleeves = Object.values(parts).filter(o => /^art_/.test(o.name));
      // where a cartridge lies in the tray (in the case's frame): its label up, its top toward the case's top
      this.tray = new T.Object3D(); this.tray.matrix.makeBasis(new T.Vector3(0, 1, 0), new T.Vector3(-1, 0, 0), new T.Vector3(0, 0, 1));
      this.tray.matrix.decompose(this.tray.position, this.tray.quaternion, this.tray.scale); this.tray.position.set(0, (CASE.spine + CASE.open) / 2, CASE.floor + 2); root.add(this.tray);
      root.visible = false;
    }
    // on the School TV the case stands on the cart's bottom shelf, its front toward the viewer; it tips back onto its back (about its
    // front foot) to open and give up the cartridge, and stands again once it's back
    toShelf(spot) {
      const r = this.root; if (!r) return; this.shelf = spot || null; this.q0 = this.q0 || r.quaternion.clone();
      if (!this.dims) { const q = r.quaternion.clone(), p = r.position.clone(); r.quaternion.copy(this.q0); r.position.set(0, 0, 0); r.updateMatrixWorld(true); const b = new T.Box3().setFromObject(r), z = b.getSize(new T.Vector3()); this.dims = { L: z.z, Th: z.y }; r.quaternion.copy(q); r.position.copy(p); }
      if (!spot) { this.A = null; r.quaternion.copy(this.q0); r.position.set(...this.at); if (!this.deck.cartIn) r.visible = false; this.deck.dirty = true; return; }
      const L = this.dims.L, p = this.deck.spotAt(spot.fx, spot.fy, L, spot.pxmm ? L * spot.pxmm : spot.px), ry = this.deck.yawTo(p);
      this.A = { x: p.x - Math.sin(ry) * L / 2, y: p.y, z: p.z - Math.cos(ry) * L / 2, ry }; this.up = 1 + this.deck.leanAt(p) / (Math.PI / 2);
      if (!this.deck.cartIn) { this.pose(this.up); r.visible = !!this.game; }
    }
    pose(tip) {
      const r = this.root, a = this.A, { L, Th } = this.dims, th = tip * Math.PI / 2, Y = new T.Vector3(0, 1, 0), X = new T.Vector3(1, 0, 0);
      const o = new T.Vector3(0, Th / 2, -L / 2).applyAxisAngle(X, th).add(new T.Vector3(0, 0, L / 2)).applyAxisAngle(Y, a.ry);
      r.quaternion.copy(new T.Quaternion().setFromAxisAngle(Y, a.ry).multiply(new T.Quaternion().setFromAxisAngle(X, th)).multiply(this.q0));
      r.position.set(a.x + o.x, a.y + o.y, a.z + o.z); this.deck.dirty = true;
    }
    // the sleeve: back | spine | front across, the top of the case at the top
    async setGame(g, img) {
      this.game = g; if (this.A && !this.deck.cartIn) { this.pose(this.up); this.root.visible = true; }
      const W = 1800, H = 1200, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), bw = Math.round(W * 0.44), sw = Math.round(W * 0.11);
      x.fillStyle = '#0d0d10'; x.fillRect(0, 0, W, H);
      const back = g.art && g.art.back ? await img(g.art.back) : null;
      if (back) S.drawCover(x, back, 0, 0, bw, H);
      else { x.fillStyle = '#e8e8ea'; x.font = '700 46px Arial'; x.textAlign = 'center'; x.fillText(String(g.title), bw / 2, H * 0.12, bw * 0.9); }
      try { const sp = await S.consoles.spine(g, sw * 2, H * 2); x.drawImage(sp, bw, 0, sw, H); } catch {}
      try { const fr = await S.consoles.front(g, (W - bw - sw) * 1.4, H * 1.4); x.drawImage(fr, bw + sw, 0, W - bw - sw, H); } catch {}
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.flipY = false; t.anisotropy = 8;
      for (const o of this.sleeves) { o.material.map = t; o.material.color.setHex(0xffffff); o.material.needsUpdate = true; }
      this.deck.dirty = true;
    }
    // the tray's place, in the deck's frame
    trayMatrix(c) { this.root.updateMatrixWorld(true); const box = c.userData.box, m = this.tray.matrix.clone(); const off = new T.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, -box.min.z); return this.deck.g.matrixWorld.clone().invert().multiply(this.root.matrixWorld).multiply(m).multiply(off); }
    async show(on, carry) {
      const r = this.root, x0 = this.at[0], d = this.deck;
      const follow = () => { if (carry) { const M = this.trayMatrix(carry); M.decompose(carry.position, carry.quaternion, carry.scale); } };
      if (this.A) { const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; r.visible = true;
        if (on) { if (carry) carry.visible = true; await d.anim(0.5, k => { this.pose(this.up * (1 - ease(k))); follow(); }); }
        else { await d.anim(0.5, k => { this.pose(this.up * ease(k)); follow(); }); if (carry) carry.visible = false; }
        return; }
      if (on) { r.visible = true; if (carry) carry.visible = true; await d.anim(0.45, k => { r.position.x = x0 + 260 * Math.pow(1 - k, 3); follow(); }); }
      else { await d.anim(0.4, k => { r.position.x = x0 + 260 * k * k; follow(); }); r.visible = false; if (carry) carry.visible = false; }
    }
    open(on) { return this.deck.anim(on ? 0.5 : 0.4, k => { const e = 1 - Math.pow(1 - k, 2); this.lid.rotation.x = 1.95 * (on ? e : 1 - e); }); }
    // a cartridge's trip between the tray and a place over the slot (upright there): up, across and over
    fly(c, toSlot, slotPos) {
      const a = new T.Vector3(), qa = new T.Quaternion(), s = new T.Vector3(); this.trayMatrix(c).decompose(a, qa, s);
      const b = slotPos.clone(), qb = new T.Quaternion(), from = toSlot ? a : b, to = toSlot ? b : a, q0 = toSlot ? qa : qb, q1 = toSlot ? qb : qa;
      return this.deck.anim(1.0, k => {
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        c.position.lerpVectors(from, to, e); c.position.y += Math.sin(Math.PI * k) * 60; c.quaternion.slerpQuaternions(q0, q1, Math.min(1, e * 1.3));
      });
    }
  }
  S.C3D.CartCase = CartCase;

  class GenDeck extends Deck3D {
    constructor(o = {}) {
      super(o); this.is32 = o.console === '32x'; this.cartIn = false; this.lift = this.is32 ? 1.35 : 0.95;
      this.camView = this.is32 ? [80, 330, 590, 75, 52, -10] : [80, 290, 560, 75, 28, -10];
      this.tips = { power: 'POWER', reset: 'RESET', cart: 'Take the cartridge out' };
    }
    async load() {
      T = S.C3D.T;
      if (this.is32 && !cart32) cart32 = await this.loadGlb('32x/cart.glb');
      if (!this.is32 && !cartGen) cartGen = await this.loadGlb('genesis/cart.glb');
      const m = await this.loadGlb('genesis/console.glb');
      m.traverse(o => {
        if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const n = o.name;
        if (/Base_Top__Cube_099_6/.test(n)) { o.visible = false; return; }                 // (a plate closing the slot: the cartridge goes in)
        if (o.material) { o.material.metalness = Math.min(o.material.metalness || 0, 0.15); if (o.material.map) o.material.map.encoding = T.sRGBEncoding; }
        if (/^LED/.test(n)) { o.material = mat(0x4a0c0c, { roughness: 0.3 }); this.led = o; }
      });
      this.g.add(m); m.updateMatrixWorld(true);
      this.ledGlow = new T.PointLight(0xff2a1a, 0, 50); this.ledGlow.position.set(32.7, 60, 62); this.g.add(this.ledGlow);
      this.flaps = [];
      if (this.is32) {
        // the 32X on top, its plug in the Genesis's slot, and its own flaps in its slot
        const x = await this.loadGlb('32x/console.glb'), xp = {}; x.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; xp[o.name.replace(/_\d+$/, '')] = o; if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.geometry.deleteAttribute('color'); o.material = /flap/.test(o.name) ? mat(0x000000, { roughness: 0.49 }) : mat(0x0c0c0c, { roughness: 0.3 }); });      // the Genesis's own plastics: its high-gloss shell and dull-gloss parts
        const u = this.unit = new T.Group(); u.position.set(...X32.at); u.add(x); this.g.add(u); u.updateMatrixWorld(true);
        // the GENESIS 32X badge, printed in white on the top towards the front right
        const im = await loadImg('../../assets/consoles/logos/32x.png');
        if (im) {
          const c = document.createElement('canvas'); c.width = 600; c.height = Math.round(600 * im.height / im.width); const q = c.getContext('2d');
          q.drawImage(im, 0, 0, c.width, c.height); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#e8e8ea'; q.fillRect(0, 0, c.width, c.height);
          const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; const w = 34, d = new T.Mesh(new T.PlaneGeometry(w, w * c.height / c.width), new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -4 }));
          d.position.set(45, 58.7, 20); d.lookAt(d.position.clone().add(new T.Vector3(0.13, 0.88, 0.46))); u.add(d);
        }
        const h2 = (o, z) => { if (!o) return null; const p = new T.Group(); p.position.set(X32.slot.x, X32.slot.flapY, z); u.add(p); p.updateMatrixWorld(true); p.attach(o); return p; };
        this.flaps = [[h2(xp.flap_back, X32.slot.back), 1], [h2(xp.flap_front, X32.slot.front), -1]];
      }
      this.case = new CartCase(this, [236, 4.8, 8]); await this.case.load();
      this.setFlaps(0); this.dirty = true;
    }
    // the 32X's flaps: k 0 shut (in a V), 1 pushed right down by the cartridge
    setFlaps(k) { for (const [p, s] of this.flaps) if (p) p.rotation.x = s * (1.03 + (1.45 - 1.03) * k); }
    slotAt() {
      if (!this.is32) return { x: GEN.slot.x, z: GEN.slot.z, top: GEN.slot.top, depth: GEN.depth };
      return { x: X32.at[0] + X32.slot.x, z: X32.at[2] + X32.slot.z, top: X32.at[1] + X32.slot.top, depth: X32.depth };
    }
    // the switches on the panel at the front left: POWER (the red switch) behind, RESET in front
    actAt(p) {
      if (p.x > -108 && p.x < -70 && p.z > 42 && p.z < 68 && p.y > 40) return 'power';
      if (p.x > -84 && p.x < -58 && p.z > 72 && p.z < 90 && p.y > 34) return 'reset';
      return null;
    }
    async setGame(g, img) {
      const lab = await (this.is32 ? x32Label : genLabel)(g, img); this.setCart(lab);
      await this.case.setGame(g, img);
      if (this.cart) { const M = this.case.trayMatrix(this.cart); M.decompose(this.cart.position, this.cart.quaternion, this.cart.scale); }
    }
    setCart(labelCanvas) {
      if (this.cart) { this.g.remove(this.cart); this.cart = null; }
      if (!labelCanvas) return;
      const outer = new T.Group(), tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
      if (this.is32) {
        if (!cart32) return; const L = C32.label, inner = new T.Group(), body = cart32.clone();
        body.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material = mat(0x1d1d20, { roughness: 0.55 }); } });
        inner.add(body);
        const lab = new T.Mesh(new T.PlaneGeometry(L.x1 - L.x0, L.z1 - L.z0), new T.MeshStandardMaterial({ map: tex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }));
        lab.rotation.x = -Math.PI / 2; lab.position.set(0, L.y + 0.05, (L.z0 + L.z1) / 2); inner.add(lab);
        inner.rotation.x = Math.PI / 2; inner.position.z = -C32.thick / 2;              // standing: the connector end down, the label to the front
        outer.add(inner);
      } else {
        if (!cartGen) return; const body = cartGen.clone(true); tex.flipY = false;
        body.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.material = o.material.clone(); if (/^Label/.test(o.name) && o.material.map) { o.material.map = tex; o.material.color.setHex(0xffffff); o.material.needsUpdate = true; } else if (!/Bolts|Label/.test(o.name)) { o.material.color.setHex(0x111113); o.material.roughness = 0.5; } });
        outer.add(body);
      }
      outer.updateMatrixWorld(true); outer.userData.box = new T.Box3().setFromObject(outer);
      outer.userData.act = 'cart'; outer.visible = false; this.g.add(outer); this.cart = outer; this.dirty = true;
    }
    cartY() { const s = this.slotAt(); return s.top - s.depth - this.cart.userData.box.min.y; }
    async insert() {
      const c = this.cart; if (!c) return; const s = this.slotAt(), y = this.cartY();
      await this.case.show(true, c); await this.case.open(true);
      await this.case.fly(c, true, new T.Vector3(s.x, y + 70, s.z)); this.cartIn = true;
      await this.anim(0.35, k => { const e = k * k; c.position.y = y + 70 * (1 - e); this.setFlaps(Math.min(1, e * 1.4)); });
    }
    async ejectCart() {
      const c = this.cart; if (!c || !this.cartIn) return; const y = this.cartY();
      await this.anim(0.3, k => { c.position.y = y + 70 * (1 - Math.pow(1 - k, 2)); this.setFlaps(1 - k); });
      await this.case.fly(c, false, new T.Vector3(c.position.x, y + 70, c.position.z)); this.cartIn = false;
      await this.case.open(false); await this.case.show(false, c);
    }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      if (this.led) { this.led.material.color.setHex(on ? 0xff4a3a : 0x4a0c0c); this.led.material.emissive = new T.Color(on ? 0xff1a0c : 0); }
      this.ledGlow.intensity = on ? 0.6 : 0; this.dirty = true;
    }
    async pressReset() {}
  }
  S.GenDeck = GenDeck;
  (S.DECKS = S.DECKS || {}).genesis = { deck: GenDeck, label: genLabel };
  S.DECKS['32x'] = { deck: GenDeck, label: x32Label };
})();
