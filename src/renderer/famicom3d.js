// The Family Computer (Famicom, HVC-001, 1983) in 3D, in millimetres - for NES games set to Japanese (Edit info > Region), as the
// Japanese games were played on it. The console is the textured Famicom model you sent (famicom/console.glb: its FBX, converted,
// with its colour, normal, roughness / metal and occlusion maps put back in), brought to Nintendo's own size (150 wide, 220 deep,
// 60 high) and turned to face the front; its loose second controller and the cables are left out, and the docked controller is
// repeated in the other side's cradle. The cartridge is the Famicom cartridge model you sent (famicom/cart.glb, CC-BY 4.0
// omkommersind): 108 x 78 x 16 mm, the game's label on its sticker (90.6 x 51.4 mm - the shape the label's Adjust frame takes).
//
// As on the real one: the cartridge comes down into the slot at the back of the top, label to the front, pushing the slot's flaps
// in; POWER (the switch at the front right) turns it on, RESET (front left) restarts the track; the EJECT lever in front of the
// slot pops the cartridge up. The game comes in its box - the Super NES kind of box, with no tray: the end opens and the
// cartridge slides out of the side.
(() => {
  const S = window.S;
  const { Deck3D, mat } = S.C3D;
  let T;
  const SIZE = { w: 150 };                         // the shell's width, mm (the model's own units are bigger)
  const CART = { w: 108.4, h: 78.4, d: 16, label: [90.55, 51.38] };
  const HIDE = /^(manette_low2|cable_low|cross_low|ab_low|startselect_low|screw_low)$/;           // the loose second controller and the cables
  const PAD = /^(manette1_low|cross1_low|ab1_low|startselect1_low|screw1_low)$/;                  // the docked one

  // the label: the cartridge picture from LaunchBox when there is one (its label part), else the box front filling it, with the
  // game's name along the foot when there is no picture at all
  async function makeLabel(g, img) {
    const [LW, LH] = CART.label, px = 12, c = document.createElement('canvas'); c.width = Math.round(LW * px); c.height = Math.round(LH * px);
    const x = c.getContext('2d'), W = c.width, H = c.height;
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && S.findCartLabel && S.findCartLabel(cart, W / H);
    if (cart) { if (crop) x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); else S.drawCover(x, cart, 0, 0, W, H); return c; }
    const front = g.art && g.art.front ? await img(g.art.front) : null;
    if (front) { S.drawCover(x, front, 0, 0, W, H); return c; }
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#f6f1e4'); gr.addColorStop(1, '#e2d8c2'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    x.fillStyle = '#c4201b'; x.fillRect(0, H * 0.78, W, H * 0.22);
    x.fillStyle = '#1a1a1a'; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = H * 0.2; x.font = `900 ${fs}px "Arial Black", Arial, sans-serif`;
    const t = String(g.title || '').toUpperCase(); while (x.measureText(t).width > W * 0.9 && fs > H * 0.08) { fs *= 0.92; x.font = `900 ${fs}px "Arial Black", Arial, sans-serif`; }
    x.fillText(t, W / 2, H * 0.4, W * 0.92);
    x.fillStyle = '#fff'; x.font = `700 ${H * 0.09}px Arial, sans-serif`; x.fillText(String(g.publisher || 'Nintendo').toUpperCase(), W / 2, H * 0.89, W * 0.9);
    return c;
  }

  let cartSrc = null;
  class FamicomDeck extends Deck3D {
    constructor(o) { super(o); this.lift = 1.15; this.cartIn = false;
      this.camView = [40, 200, 400, 0, 26, -8]; this.tips = { power: 'POWER', reset: 'RESET', eject: 'EJECT', cart: 'Eject the cartridge' }; }
    async load() {
      T = S.C3D.T;
      if (!cartSrc) cartSrc = await this.loadGlb('famicom/cart.glb');
      const m = await this.loadGlb('famicom/console.glb'), parts = {};
      m.traverse(o => {
        if (!o.isMesh) return; const n = o.name.replace(/_\d+$/, ''); parts[n] = o;
        if (HIDE.test(n)) { o.visible = false; return; }
        o.castShadow = o.receiveShadow = true;
        if (o.material) { o.material = o.material.clone(); if (o.material.map) o.material.map.encoding = T.sRGBEncoding; o.material.metalness = Math.min(o.material.metalness, 0.2); }
        if (n === 'power_low') o.userData.act = 'power'; else if (n === 'reset_low') o.userData.act = 'reset'; else if (n === 'eject_low') o.userData.act = 'eject';
      });
      // to size, turned to face the front, standing on the floor
      m.rotation.y = Math.PI; const sh = parts.coque_low; m.updateMatrixWorld(true);
      const sb = new T.Box3().setFromObject(sh); m.scale.setScalar(SIZE.w / (sb.max.x - sb.min.x));
      // (centred on its shell: the hidden controller and cables mustn't count)
      m.updateMatrixWorld(true); { const b = new T.Box3(); m.traverse(o => { if (o.isMesh && o.visible) b.expandByObject(o); }); const sb2 = new T.Box3().setFromObject(sh), c = sb2.getCenter(new T.Vector3()); m.position.set(m.position.x - c.x, m.position.y - b.min.y, m.position.z - c.z); }
      this.g.add(m); m.updateMatrixWorld(true);
      // the docked controller again, in the other side's cradle (turned round, so its printing reads)
      const pad = new T.Group(), box = new T.Box3(), inv = this.g.matrixWorld.clone().invert(), rel = new T.Matrix4();
      for (const [n, o] of Object.entries(parts)) if (PAD.test(n) && o.visible) { const c = o.clone(); rel.multiplyMatrices(inv, o.matrixWorld).decompose(c.position, c.quaternion, c.scale); pad.add(c); }
      pad.updateMatrixWorld(true); box.setFromObject(pad);
      const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2; pad.position.set(-cx, 0, -cz); const turn = new T.Group(); turn.add(pad); turn.rotation.y = Math.PI; turn.position.set(-cx, 0, cz); this.g.add(turn);
      // where things are, from the model: the slot (its flaps), the switches and the lever
      const at = o => new T.Box3().setFromObject(o);
      const fl = at(parts.clapet_low); this.slot = { x: (fl.min.x + fl.max.x) / 2, z: (fl.min.z + fl.max.z) / 2, top: fl.max.y };
      this.flaps = parts.clapet_low;
      for (const [n, key] of [['power_low', 'power'], ['reset_low', 'reset'], ['eject_low', 'eject']]) { const o = parts[n]; if (!o) continue; const p = new T.Group(); this.g.add(p); p.attach(o); this[key + 'Pivot'] = p; this[key + 'Part'] = o; }
      // the power light: a little red lamp beside POWER, dark until the console is on
      const pb = parts.power_low ? at(parts.power_low) : null;
      this.led = this.add(new T.SphereGeometry(1.4, 16, 12), mat(0x3a0c0c, { emissive: 0x000000 }), pb ? pb.min.x - 6 : 40, pb ? pb.max.y - 0.6 : 55, pb ? (pb.min.z + pb.max.z) / 2 : 30);
      this.ledGlow = new T.PointLight(0xff2a1a, 0, 50); this.ledGlow.position.copy(this.led.position).add(new T.Vector3(0, 4, 6)); this.g.add(this.ledGlow);
      this.dirty = true;
    }
    // the cartridge: the model, the game's label on its sticker (the sticker's picture is the whole label)
    setCart(labelCanvas) {
      if (this.cart) { this.g.remove(this.cart); this.cart = null; }
      if (!labelCanvas || !cartSrc) return;
      const c = new T.Group(), body = cartSrc.clone(true), tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8; tex.flipY = false;
      body.traverse(o => {
        if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.userData.act = 'cart';
        const n = o.material && o.material.name;
        if (n === 'Sticker') o.material = new T.MeshStandardMaterial({ map: tex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 });
        else if (o.material) o.material = o.material.clone();
      });
      body.scale.setScalar(1000);                   // (the model is in metres)
      c.add(body); c.userData.act = 'cart'; c.position.set(this.slot.x, this.seatY(), this.slot.z); this.cart = c; this.g.add(c);
      c.visible = false; this.dirty = true;
    }
    // where the cartridge sits pushed in: a little over half of it out of the slot (its middle that far up)
    seatY() { return this.slot.top - 30 + CART.h / 2; }
    box_entry() { return new T.Vector3(this.slot.x, this.seatY() + 150, this.slot.z); }
    async insert() {
      if (!this.cart) return; const c = this.cart, y0 = this.seatY(); c.visible = true; this.cartIn = true;
      await this.anim(0.7, k => { const e = 1 - Math.pow(1 - k, 3); c.position.y = y0 + 150 * (1 - e); if (k > 0.75 && this.flaps) this.flaps.visible = false; });
    }
    async ejectCart() {
      if (!this.cart || !this.cartIn) return; const c = this.cart, ep = this.ejectPivot, y0 = this.seatY();
      // the lever goes down and the cartridge jumps up out of the slot
      if (ep) await this.anim(0.16, k => { ep.position.y = -4 * k; });
      await this.anim(0.45, k => { if (ep) ep.position.y = -4 * (1 - k); c.position.y = y0 + 18 * (1 - Math.pow(1 - k, 2)); });
      if (this.flaps) this.flaps.visible = true;
      await this.anim(0.45, k => { c.position.y = y0 + 18 + 140 * k * k; });
      c.visible = false; this.cartIn = false;
    }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      // POWER slides forward to switch on, back to switch off
      const p = this.powerPivot; await this.anim(0.22, k => { if (p) p.position.z = 5 * (on ? k : 1 - k); });
      this.led.material.emissive.setHex(on ? 0xff2010 : 0); this.led.material.color.setHex(on ? 0xff5040 : 0x3a0c0c); this.ledGlow.intensity = on ? 0.5 : 0; this.dirty = true;
    }
    async pressReset() { const p = this.resetPivot; await this.anim(0.12, k => { if (p) p.position.z = 4 * k; }); await this.anim(0.14, k => { if (p) p.position.z = 4 * (1 - k); }); }
  }
  S.FamicomDeck = FamicomDeck;
  (S.DECKS = S.DECKS || {}).famicom = { deck: FamicomDeck, label: makeLabel };
})();
