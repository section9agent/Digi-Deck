// The Virtual Boy (1995) in 3D, in millimetres, on its stand: assets/consoles/models/virtualboy/console.glb - the head from the
// model's parts (the red top, the black bottom, the eyepiece lenses, the IPD dial and focus slider, the speaker covers and the
// stand mount), on the stand model's legs, and its Game Pak from virtualboy/cart.glb (its dust cap off).
//
// It has no TV: it plays inside, so it is shown from behind, the side you look into, with the picture - red on black, as the
// Virtual Boy's own displays - in both eyepieces. The Game Pak goes up into the slot under the front of the head; POWER is the
// switch on the controller on the real one, so here it is a click on the head; a click on the Game Pak takes it out.
(() => {
  const S = window.S;
  const { Deck3D, mat } = S.C3D;
  let T;
  const SLOT = { x: -0.5, z: 50, top: 312 };                 // the slot under the front of the head (its opening at y ~280)
  const CART = { label: { x0: -25.9, x1: 25.9, y0: -11.9, y1: 29.9, z: 3.18 }, conn: 26.1 };
  const EYES = [-30.6, 29.5], EYE = { y: 309.2, z: -62.8, w: 46, h: 28 };
  const COL = { top: 0xa3141b, bottom: 0x141416, lens: 0x0a0a0c, lens_r: 0x0a0a0c, ipddial: 0x8d8d90, focusslider: 0x8d8d90, speakercoverr: 0x141416, speakercoverl: 0x141416, standmount: 0x1e1e21, stand: 0x2a2a2e };
  let cartSrc = null;

  // the label: the cartridge scan when there is one, else the box front's art with the VIRTUAL BOY band along the bottom
  async function makeLabel(g, img) {
    const L = CART.label, px = 12, W = Math.round((L.x1 - L.x0) * px), H = Math.round((L.y1 - L.y0) * px), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && S.findCartLabel && S.findCartLabel(cart);
    if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); return c; }
    const front = g.art && g.art.front ? await img(g.art.front) : null, band = H * 0.16;
    x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, W, H);
    if (front) { const k = Math.max(W / front.width, (H - band) / front.height); x.save(); x.beginPath(); x.rect(0, 0, W, H - band); x.clip(); x.drawImage(front, (W - front.width * k) / 2, (H - band - front.height * k) * 0.3, front.width * k, front.height * k); x.restore(); }
    else { x.fillStyle = '#e3101a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${H * 0.1}px Arial`; x.fillText(String(g.title).toUpperCase(), W / 2, (H - band) * 0.5, W * 0.9); }
    const logo = await img('../../assets/consoles/logos/virtualboy.png');
    if (logo) { const k = Math.min(W * 0.7 / logo.width, band * 0.7 / logo.height); x.drawImage(logo, (W - logo.width * k) / 2, H - band + (band - logo.height * k) / 2, logo.width * k, logo.height * k); }
    else { x.fillStyle = '#e3101a'; x.font = `900 ${band * 0.5}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('VIRTUAL BOY', W / 2, H - band / 2); }
    return c;
  }
  // a picture as the Virtual Boy shows it: red on black, by its brightness
  function redden(c) {
    const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const l = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255, v = Math.round(Math.pow(l, 1.1) * 4) / 4; p[i] = 255 * v; p[i + 1] = 0; p[i + 2] = 0; }
    x.putImageData(d, 0, 0); return c;
  }

  class VbDeck extends Deck3D {
    constructor(o) {
      super(o); this.handheld = true; this.cartIn = false; this.picture = null; this.card = null;
      this.camView = [300, 470, -440, 0, 280, 0];
      this.tips = { power: 'POWER', cart: 'Take the Game Pak out' };
    }
    async load() {
      T = S.C3D.T;
      if (!cartSrc) cartSrc = await this.loadGlb('virtualboy/cart.glb');
      const m = await this.loadGlb('virtualboy/console.glb');
      m.traverse(o => {
        if (!o.isMesh) return; const n = o.name.replace(/_\d+$/, ''); o.castShadow = o.receiveShadow = true;
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.geometry.deleteAttribute('color');
        o.material = mat(COL[n] !== undefined ? COL[n] : 0x1a1a1c, { roughness: n === 'top' ? 0.42 : /lens/.test(n) ? 0.08 : 0.55, side: T.DoubleSide });
        if (/lens/.test(n)) { o.material.transparent = true; o.material.opacity = 0.3; o.material.depthWrite = false; o.renderOrder = 2; o.castShadow = false; }
        if (n === 'top' || n === 'bottom') o.userData.act = 'power';
      });
      this.g.add(m);
      // the black rubber eyeshade over the back: a capsule-shaped hood with a window for each eye (the model leaves it off)
      const cap = (sh, hw, r, cy) => { sh.moveTo(-hw, cy - r); sh.lineTo(hw, cy - r); sh.absarc(hw, cy, r, -Math.PI / 2, Math.PI / 2, false); sh.lineTo(-hw, cy + r); sh.absarc(-hw, cy, r, Math.PI / 2, Math.PI * 1.5, false); return sh; };
      const rr = (x0, y0, w, h, r) => { const p = new T.Path(); p.moveTo(x0 + r, y0); p.lineTo(x0 + w - r, y0); p.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r); p.lineTo(x0 + w, y0 + h - r); p.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h); p.lineTo(x0 + r, y0 + h); p.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0); return p; };
      const face = cap(new T.Shape(), 70, 34, EYE.y - 4); EYES.forEach(x => face.holes.push(rr(x - EYE.w / 2, EYE.y - EYE.h / 2, EYE.w, EYE.h, 6)));
      const plate = new T.Mesh(new T.ExtrudeGeometry(face, { depth: 3, bevelEnabled: false }), mat(0x0d0d0f, { roughness: 0.85 })); plate.position.z = -63; plate.rotation.y = 0; this.g.add(plate);
      const ring = cap(new T.Shape(), 70, 34, EYE.y - 4); ring.holes.push(cap(new T.Path(), 70, 30, EYE.y - 4));
      const hood = new T.Mesh(new T.ExtrudeGeometry(ring, { depth: 22, bevelEnabled: true, bevelSize: 1.5, bevelThickness: 1.5, bevelSegments: 3 }), mat(0x111113, { roughness: 0.9 })); hood.position.z = -85; this.g.add(hood);
      [plate, hood].forEach(o => { o.castShadow = o.receiveShadow = true; o.userData.act = 'power'; });
      // the two displays, behind the lenses
      this.screens = EYES.map(x => { const s = new T.Mesh(new T.PlaneGeometry(EYE.w, EYE.h), new T.MeshBasicMaterial({ color: 0xffffff })); s.position.set(x, EYE.y, EYE.z); s.rotation.y = Math.PI; this.g.add(s); return s; });
      // the little LCD monitor on its pole, beside the stand (lower right): the same picture, for the ones watching
      { const { rbox } = S.C3D, M = new T.Group(), dark = mat(0x1a1a1d, { roughness: 0.6 });
        const base = new T.Mesh(new T.CylinderGeometry(46, 52, 10, 40), dark); base.position.y = 5;
        const pole = new T.Mesh(new T.CylinderGeometry(4.5, 5.5, 262, 20), mat(0x8a8b90, { metalness: 0.6, roughness: 0.35 })); pole.position.y = 131;
        const bez = new T.Mesh(rbox(138, 98, 16, 5), dark); bez.position.set(0, 112 + 190, 0);
        const scr = new T.Mesh(new T.PlaneGeometry(124, 82), new T.MeshBasicMaterial({ color: 0xffffff })); scr.position.set(0, 112 + 190 + 2, 8.2);
        this.monLed = new T.Mesh(new T.SphereGeometry(1.6, 10, 8), new T.MeshBasicMaterial({ color: 0x220806 })); this.monLed.position.set(58, 112 + 190 - 44, 8.3);
        M.add(base, pole, bez, scr, this.monLed); M.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.act = 'power'; } });
        M.position.set(-135, 0, -75); M.scale.setScalar(0.55); M.rotation.y = 2.42; this.g.add(M); this.screens.push(scr); }
      this.setScreen(); this.dirty = true;
    }
    setCart(labelCanvas) {
      if (this.cart) { this.g.remove(this.cart); this.cart = null; }
      if (!labelCanvas || !cartSrc) return;
      const L = CART.label, inner = new T.Group(), outer = new T.Group(), body = cartSrc.clone();
      body.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.geometry.deleteAttribute('color'); o.material = mat(0x1b1b1e, { roughness: 0.5, side: T.DoubleSide }); } });
      inner.add(body);
      const tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
      const lab = new T.Mesh(new T.PlaneGeometry(L.x1 - L.x0, L.y1 - L.y0), new T.MeshStandardMaterial({ map: tex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }));
      lab.position.set((L.x0 + L.x1) / 2, (L.y0 + L.y1) / 2, L.z + 0.05); inner.add(lab);
      inner.rotation.z = Math.PI;                                   // the contacts up, into the slot (label to the front)
      outer.add(inner); outer.userData.act = 'cart'; outer.visible = false; this.g.add(outer); this.cart = outer; this.dirty = true;
    }
    cartY() { return SLOT.top - CART.conn; }
    box_entry() { return new S.C3D.T.Vector3(SLOT.x, this.cartY() - 120, SLOT.z); }
    async insert() {
      const c = this.cart; if (!c) return; const y = this.cartY(); c.position.set(SLOT.x, y - 120, SLOT.z); c.visible = true; this.cartIn = true;
      await this.anim(0.7, k => { c.position.y = y - 120 * Math.pow(1 - k, 3); });
    }
    async ejectCart() {
      const c = this.cart; if (!c || !this.cartIn) return; const y = this.cartY();
      await this.anim(0.5, k => { c.position.y = y - 130 * k * k; }); c.visible = false; this.cartIn = false;
    }
    async setPower(on) { if (on === this.powerOn) return; this.powerOn = on; if (this.monLed) this.monLed.material.color.setHex(on ? 0x39ff5a : 0x220806); if (on) { this.boot = 1.6; this.bootAt = performance.now(); } this.setScreen(); this.dirty = true; }
    async pressReset() {}
    setOverlay(f) { this.overlay = f || null; if (this.powerOn && !(this.boot > 0)) this.setScreen(); }
    setPicture(img, card) { this.picture = img || null; this.card = card || null; this.setScreen(); }
    setScreen() {
      const W = 384, H = 224, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
      if (this.powerOn) {
        if (this.boot > 0) { x.fillStyle = '#fff'; x.font = `italic 900 ${H * 0.16}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('VIRTUAL BOY', W / 2, H / 2); }
        else {
          if (this.picture) { const im = this.picture, k = Math.max(W / im.width, H / im.height); x.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); }
          else if (this.card) this.card(x, W, H, S.CRT.drawText);
          if (this.overlay) this.overlay(x, W, H, S.CRT.drawText);
        }
        redden(c);
      }
      if (!this.screens) return;
      for (const s of this.screens) { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; if (s.material.map) s.material.map.dispose(); s.material.map = t; s.material.needsUpdate = true; }
      this.dirty = true;
    }
    tick() { if (this.boot > 0) { const b = 1.6 - (performance.now() - this.bootAt) / 1000; this.boot = b; if (b <= 0) this.setScreen(); } }
  }
  S.VbDeck = VbDeck;
  (S.DECKS = S.DECKS || {}).virtualboy = { deck: VbDeck, label: makeLabel };
})();
