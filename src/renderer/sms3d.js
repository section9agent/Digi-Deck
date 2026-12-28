// The Sega Master System (1986) in 3D, in millimetres (368 wide, 70 high, 176 deep): the textured model in
// assets/consoles/models/sms/console.glb (its FBX: the top, bottom and details, with their textures; the controllers, cable
// and floor left out), and its own cartridge from sms/cart.glb, with the game's label painted in the title band at its top.
//
// As on the real one: the cartridge goes into CARTRIDGE INPUT on the top, label to the front; POWER (front left) lights the
// power light; RESET restarts the track, PAUSE pauses; a click on the cartridge takes it out.
(() => {
  const S = window.S;
  const { Deck3D, mat } = S.C3D;
  let T;
  const SLOT = { x: 63.5, z: -39, top: 63.5, depth: 40 };       // CARTRIDGE INPUT, behind the red panel (measured off the model)
  // the cartridge (the model squared up and centred: 111 wide, 71 tall, 17 thick, lying label up, its grip end toward -z). A US
  // cartridge has two labels: the title strip across the top (the maroon grid with the name and SEGA) and the big label below the
  // grip's ridges with the game's picture
  const CART = { strip: { x0: -53, x1: 53, z0: -34.9, z1: -20.9 }, label: { x0: -53.6, x1: 53.6, z0: -11.4, z1: 34.6 }, y: 17.34 };
  let cartSrc = null;
  // the two labels in one canvas (the strip on top, then the big label): c.split is where the strip ends (0-1, from the top).
  // From the cartridge photo when there is one (a European-style cartridge with no picture label gets one made from the box art),
  // else made: the strip as maroon grid, the big label the black grid of the US releases with the box art in a window
  async function makeLabel(g, img) {
    const S_ = CART.strip, L = CART.label, px = 10, W = Math.round((L.x1 - L.x0) * px), HS = Math.round((S_.z1 - S_.z0) * px), HM = Math.round((L.z1 - L.z0) * px);
    const c = document.createElement('canvas'); c.width = W; c.height = HS + HM; c.split = HS / (HS + HM); const x = c.getContext('2d');
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, front = g.art && g.art.front ? await img(g.art.front) : null;
    let haveStrip = false, haveMain = false;
    if (cart && cart.width / cart.height > 1.3 && cart.width / cart.height < 1.85) {      // a photo of the whole cartridge
      const cw = cart.width, ch = cart.height;
      x.drawImage(cart, cw * 0.02, ch * 0.005, cw * 0.96, ch * 0.215, 0, 0, W, HS); haveStrip = true;
      // its big label, unless that part of the photo is the bare black plastic
      const t = document.createElement('canvas'); t.width = 64; t.height = 40; const tx = t.getContext('2d'); tx.drawImage(cart, cw * 0.04, ch * 0.36, cw * 0.92, ch * 0.6, 0, 0, 64, 40);
      let d = null; try { d = tx.getImageData(0, 0, 64, 40).data; } catch {}
      let sum = 0, sq = 0; if (d) { for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; sum += l; sq += l * l; } }
      const n = 64 * 40, mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
      if (d && !(mean < 70 && sd < 18)) { x.drawImage(cart, cw * 0.025, ch * 0.335, cw * 0.95, ch * 0.645, 0, HS, W, HM); haveMain = true; }
    } else if (cart) { const crop = S.findCartLabel && S.findCartLabel(cart, W / HM); if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, HS, W, HM); haveMain = true; } }
    const grid = (y0, h, bg, line, step) => { x.fillStyle = bg; x.fillRect(0, y0, W, h); x.strokeStyle = line; x.lineWidth = Math.max(1, W / 420); for (let X = step / 2; X < W; X += step) { x.beginPath(); x.moveTo(X, y0); x.lineTo(X, y0 + h); x.stroke(); } for (let Y = y0 + step / 2; Y < y0 + h; Y += step) { x.beginPath(); x.moveTo(0, Y); x.lineTo(W, Y); x.stroke(); } };
    if (!haveStrip) {
      grid(0, HS, '#6e1d22', 'rgba(255,255,255,.75)', HS / 3.2);
      x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left'; let fs = HS * 0.5; x.font = `${fs}px "Times New Roman", serif`;
      const t = String(g.title); while (x.measureText(t).width > W * 0.7 && fs > 8) { fs *= 0.92; x.font = `${fs}px "Times New Roman", serif`; } x.fillText(t, W * 0.04, HS * 0.52);
      x.textAlign = 'right'; x.font = `900 ${HS * 0.42}px Arial`; x.fillText('SEGA', W * 0.97, HS * 0.55);
    }
    if (!haveMain) {
      x.save(); x.translate(0, HS);
      x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, W, HM); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = Math.max(1, W / 420);
      const step = HM / 9; for (let X = 0; X < W; X += step) { x.beginPath(); x.moveTo(X, 0); x.lineTo(X, HM); x.stroke(); } for (let Y = 0; Y < HM; Y += step) { x.beginPath(); x.moveTo(0, Y); x.lineTo(W, Y); x.stroke(); }
      const A = { x: W * 0.5, y: HM * 0.08, w: W * 0.46, h: HM * 0.84 };
      if (front) { x.fillStyle = '#0b0b0c'; x.fillRect(A.x - 4, A.y - 4, A.w + 8, A.h + 8); const k = Math.max(A.w / front.width, A.h / front.height); x.save(); x.beginPath(); x.rect(A.x, A.y, A.w, A.h); x.clip(); x.drawImage(front, A.x + (A.w - front.width * k) / 2, A.y + (A.h - front.height * k) * 0.4, front.width * k, front.height * k); x.restore(); }
      const tw = front ? W * 0.44 : W * 0.9; x.fillStyle = '#0b0b0c'; x.fillRect(W * 0.03, HM * 0.2, tw, HM * 0.42);
      x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left'; let fs = HM * 0.2; x.font = `italic 900 ${fs}px Arial`;
      const t = String(g.title); while (x.measureText(t).width > tw * 0.94 && fs > 8) { fs *= 0.92; x.font = `italic 900 ${fs}px Arial`; } x.fillText(t, W * 0.05, HM * 0.41);
      x.fillStyle = '#e3262b'; x.font = `900 ${HM * 0.14}px Arial`; x.fillText('SEGA', W * 0.05, HM * 0.8);
      x.restore();
    }
    return c;
  }

  class SmsDeck extends Deck3D {
    constructor(o) { super(o); this.lift = 0.85; this.cartIn = false; this.camView = [95, 300, 640, 90, 30, 0]; this.tips = { power: 'POWER', reset: 'RESET', pause: 'PAUSE', cart: 'Take the cartridge out' }; }
    async load() {
      T = S.C3D.T;
      if (!cartSrc) {
        const s = await this.loadGlb('sms/cart.glb'); s.traverse(o => { if (o.isMesh && /cart/i.test(o.name) && !cartSrc) cartSrc = o; });
        // the model's texture has its own game's label (R-Type) printed where the label goes: painted out, so the game's label
        // drawn over it is the only one
        const m = cartSrc && cartSrc.material, im = m && m.map && m.map.image;
        if (im && im.width) {
          const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
          x.fillStyle = '#141416'; x.fillRect(Math.floor(im.width * 0.466), Math.floor(im.height * 0.59), Math.ceil(im.width * 0.09), Math.ceil(im.height * 0.41));
          const t = new T.CanvasTexture(c); t.flipY = m.map.flipY; t.encoding = m.map.encoding; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT; cartSrc.material = m.clone(); cartSrc.material.map = t;
        }
      }
      if (S.C3D.CartCase) { this.case = new S.C3D.CartCase(this, [300, 4.8, 8]); await this.case.load(); }
      const m = await this.loadGlb('sms/console.glb');
      m.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (o.material) o.material.metalness = Math.min(o.material.metalness || 0, 0.1); });
      this.g.add(m);
      this.led = this.add(new T.SphereGeometry(1.8, 14, 10), mat(0x3a0c0c, { emissive: 0x000000, roughness: 0.3 }), -152, 46, 84);
      this.ledGlow = new T.PointLight(0xff2a1a, 0, 60); this.ledGlow.position.set(-152, 46, 92); this.g.add(this.ledGlow);
      this.dirty = true;
    }
    // the parts printed on the model: POWER at the front left, RESET and PAUSE on the red panel
    actAt(p) {
      if (p.z > 60 && p.x < -120 && p.y < 45) return 'power';
      if (p.y > 66 && p.z > -58 && p.z < -40) return p.x < 66 ? 'reset' : 'pause';
      return null;
    }
    async setGame(g, img) {
      this.setCart(await makeLabel(g, img));
      if (this.case) { await this.case.setGame(g, img); if (this.cart) this.case.trayMatrix(this.cart).decompose(this.cart.position, this.cart.quaternion, this.cart.scale); }
    }
    setCart(labelCanvas) {
      if (this.cart) { this.g.remove(this.cart); this.cart = null; }
      if (!labelCanvas || !cartSrc) return;
      const inner = new T.Group(), outer = new T.Group(), body = cartSrc.clone(); body.castShadow = body.receiveShadow = true; inner.add(body);
      const tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8; const sp = labelCanvas.split || 0;
      // the two labels: each a plane on the front taking its part of the canvas
      for (const [R, v0, v1] of [[CART.strip, 1 - sp, 1], [CART.label, 0, 1 - sp]]) {
        if (v1 - v0 < 0.001) continue;
        const pg = new T.PlaneGeometry(R.x1 - R.x0, R.z1 - R.z0), uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0)); uv.needsUpdate = true;
        const lab = new T.Mesh(pg, new T.MeshStandardMaterial({ map: tex, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
        lab.rotation.x = -Math.PI / 2; lab.position.set((R.x0 + R.x1) / 2, CART.y + 0.05, (R.z0 + R.z1) / 2); inner.add(lab);
      }
      inner.rotation.x = Math.PI / 2; inner.position.z = -8.76;            // standing: the grip at the top, the label to the front
      outer.add(inner); outer.updateMatrixWorld(true); outer.userData.box = new T.Box3().setFromObject(outer);
      outer.userData.act = 'cart'; outer.visible = false; this.g.add(outer); this.cart = outer; this.dirty = true;
    }
    cartY() { return SLOT.top - SLOT.depth - this.cart.userData.box.min.y; }
    async insert() {
      const c = this.cart; if (!c) return; const y = this.cartY();
      if (this.case) { await this.case.show(true, c); await this.case.open(true); await this.case.fly(c, true, new T.Vector3(SLOT.x, y + 70, SLOT.z)); }
      else { c.position.set(SLOT.x, y + 70, SLOT.z); c.visible = true; }
      this.cartIn = true; await this.anim(0.35, k => { c.position.y = y + 70 * (1 - k * k); });
    }
    async ejectCart() {
      const c = this.cart; if (!c || !this.cartIn) return; const y = this.cartY();
      await this.anim(0.3, k => { c.position.y = y + 70 * (1 - Math.pow(1 - k, 2)); });
      this.cartIn = false;
      if (this.case) { await this.case.fly(c, false, c.position.clone()); await this.case.open(false); await this.case.show(false, c); } else c.visible = false;
    }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      this.led.material.emissive.setHex(on ? 0xff1a0c : 0); this.led.material.color.setHex(on ? 0xff4a3a : 0x3a0c0c); this.ledGlow.intensity = on ? 0.6 : 0; this.dirty = true;
    }
    async pressReset() {}
  }
  S.SmsDeck = SmsDeck;
  (S.DECKS = S.DECKS || {}).sms = { deck: SmsDeck, label: makeLabel };
})();
