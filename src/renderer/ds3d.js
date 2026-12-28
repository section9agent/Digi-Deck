// The Nintendo DS Lite (2006) and the New Nintendo 3DS XL (2015) in 3D, in millimetres, open on the desk: the CAD models in
// assets/consoles/models/ds/console.glb (meshed from its IGES file: the body, the buttons, the small parts) and 3ds/console.glb
// (from its STEP file: the base and the lid). Their game cards are the card models (ds/front.stl and back.stl, 3ds/cart.stl).
//
// Two screens: the top one shows the picture (or the track card), the bottom one - the touch screen - the meters, or the box
// art when the meters are off. They start with "Nintendo" on white, as the real ones do. The DS card goes into SLOT-1 at the
// back; the 3DS card into the slot at the front, on the left. A click on the body switches the power; on the card takes it out.
(() => {
  const S = window.S;
  const { Deck3D, mat } = S.C3D;
  let T;
  const DEV = {
    ds: { glb: 'ds/console.glb', col: { body: 0xe8e8ec, buttons: 0xd4d4d8, detail: 0x3a3a3e }, cam: [0, 235, 268, 0, 32, -16],
      bottom: { x: 0, y: 16.08, z: 1, w: 62, h: 46 }, top: { x: -0.6, y: 50.8, z: -44.1, w: 62, h: 46, tilt: -0.382 },
      card: { slot: [0, 9, -37], dir: -1, len: 34.5, label: { w: 26, h: 26, c: [0, -2] } } },
    '3ds': { glb: '3ds/console.glb', col: { base: 0xb01418, lid: 0xb01418 }, cam: [0, 250, 300, 0, 36, -12],
      bottom: { x: 0, y: 18.2, z: 1.2, w: 85, h: 64 }, top: { x: 0, y: 62, z: -34.1, w: 106, h: 64, tilt: 0 },
      card: { slot: [-45, 8, 45], dir: 1, len: 33.5, label: { w: 31, h: 25, c: [0, -2] } } },
  };
  const geos = {};
  async function bytes(name) { const b = await window.api.conModel(name); return b instanceof Uint8Array ? b : new Uint8Array(b); }
  async function stl(name) {
    const u8 = await bytes(name), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = dv.getUint32(80, true), pos = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let v = 0; v < 9; v++) pos[i * 9 + v] = dv.getFloat32(84 + i * 50 + 12 + v * 4, true);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }

  // a card label: the cartridge scan when there is one, else the box front, with the DS / 3DS logo band along the top
  async function makeLabel(g, img) {
    const d = DEV[g.console] || DEV.ds, L = d.card.label, px = 16, W = Math.round(L.w * px), H = Math.round(L.h * px), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null, crop = cart && S.findCartLabel && S.findCartLabel(cart, W / H);
    if (crop) { x.drawImage(cart, crop[0], crop[1], crop[2], crop[3], 0, 0, W, H); return c; }
    const front = g.art && g.art.front ? await img(g.art.front) : null, band = H * 0.16;
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    if (front) { const k = Math.max(W / front.width, (H - band) / front.height); x.save(); x.beginPath(); x.rect(0, band, W, H - band); x.clip(); x.drawImage(front, (W - front.width * k) / 2, band + (H - band - front.height * k) * 0.3, front.width * k, front.height * k); x.restore(); }
    else { x.fillStyle = '#222'; x.font = `900 ${H * 0.1}px Arial`; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase(), W / 2, H * 0.6, W * 0.9); }
    const logo = await img(`../../assets/consoles/logos/${g.console === '3ds' ? '3ds' : 'ds'}.png`);
    if (logo) { const k = Math.min(W * 0.5 / logo.width, band * 0.7 / logo.height); x.drawImage(logo, W * 0.06, (band - logo.height * k) / 2, logo.width * k, logo.height * k); }
    return c;
  }

  class ClamDeck extends Deck3D {
    constructor(o = {}) {
      super(o); this.kind = o.console === '3ds' ? '3ds' : 'ds'; this.D = DEV[this.kind]; this.handheld = true; this.cartIn = false; this.camView = this.D.cam.slice();
      this.picture = null; this.card = null; this.boxArt = null;
      this.tips = { power: 'POWER', cart: 'Take the card out' };
    }
    async load() {
      T = S.C3D.T; const D = this.D;
      if (!geos[this.kind]) geos[this.kind] = this.kind === 'ds' ? await Promise.all([stl('ds/front.stl'), stl('ds/back.stl')]) : [await stl('3ds/cart.stl')];
      const m = await this.loadGlb(D.glb);
      m.traverse(o => {
        if (!o.isMesh) return; const n = o.name.replace(/_\d+$/, ''); o.castShadow = o.receiveShadow = true;
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        o.material = mat(D.col[n] !== undefined ? D.col[n] : 0x888888, { roughness: this.kind === 'ds' ? 0.22 : 0.4, side: T.DoubleSide }); o.userData.act = 'power';
      });
      this.g.add(m);
      const scr = (s, k) => { const o = new T.Mesh(new T.PlaneGeometry(s.w, s.h), new T.MeshBasicMaterial({ color: 0xffffff })); o.position.set(s.x, s.y, s.z); if (k === 'bottom') o.rotation.x = -Math.PI / 2; else o.rotation.x = s.tilt || 0; this.g.add(o); return o; };
      this.scrTop = scr(D.top, 'top'); this.scrBottom = scr(D.bottom, 'bottom');
      this.setScreen(); this.dirty = true;
    }
    // the game: its card (with the label) and the box art for the touch screen
    async setGame(g, img) { this.boxArt = g.art && g.art.front ? await img(g.art.front) : null; this.setCart(await makeLabel(g, img)); }
    setCart(labelCanvas) {
      if (this.cart) { this.g.remove(this.cart); this.cart = null; }
      const G = geos[this.kind]; if (!labelCanvas || !G) return;
      const D = this.D, L = D.card.label, inner = new T.Group(), outer = new T.Group(), shell = mat(this.kind === 'ds' ? 0x2a2a2e : 0xe6e6e8, { roughness: 0.5, side: T.DoubleSide });
      G.forEach(g => { const o = new T.Mesh(g, shell); o.castShadow = o.receiveShadow = true; inner.add(o); });
      const tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
      const lab = new T.Mesh(new T.PlaneGeometry(L.w, L.h), new T.MeshStandardMaterial({ map: tex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }));
      if (this.kind === 'ds') {
        // (the model: 32 x 34.5 x 4.8, its face at z -36.7: centred, then laid flat, label up, its top to the back)
        inner.position.set(-16, 17.25, 39.1); lab.position.set(16 + L.c[0], -17.25 + L.c[1] + 2, -36.65); inner.add(lab);
        const lay = new T.Group(); lay.add(inner); lay.rotation.x = -Math.PI / 2; outer.add(lay);
      } else {
        // (the model: 37 x 4 x 33.5, its label face up at y 4: centred, then turned so its contacts lead and its top faces out)
        inner.position.set(-18.5, -2, 16.75); lab.rotation.x = -Math.PI / 2; lab.position.set(18.5 + L.c[0], 4.05, -16.75 + L.c[1]); inner.add(lab);
        const turn = new T.Group(); turn.add(inner); turn.rotation.y = Math.PI; outer.add(turn);       // (its contacts first, into the slot)
      }
      outer.userData.act = 'cart'; outer.position.set(...this.restAt()); outer.visible = false; this.g.add(outer); this.cart = outer; this.dirty = true;
    }
    // in the slot (all but a little of it in), and where it starts its way in from (behind the DS, in front of the 3DS)
    restAt() { const c = this.D.card, [x, y, z] = c.slot; return [x, y, z - c.dir * (c.len / 2 - 3)]; }
    box_entry() { const c = this.D.card, [x, y, z] = this.restAt(); return new T.Vector3(x, y, z + c.dir * 45); }
    async insert() {
      const c = this.cart; if (!c) return; const r = this.restAt(), e = this.box_entry(); c.visible = true; this.cartIn = true;
      await this.anim(0.6, k => { const q = 1 - Math.pow(1 - k, 3); c.position.set(r[0], r[1], e.z + (r[2] - e.z) * q); });
    }
    async ejectCart() {
      const c = this.cart; if (!c || !this.cartIn) return; const r = this.restAt(), e = this.box_entry();
      await this.anim(0.45, k => { c.position.z = r[2] + (e.z - r[2]) * k * k; }); c.visible = false; this.cartIn = false;
    }
    async setPower(on) { if (on === this.powerOn) return; this.powerOn = on; if (on) { this.boot = 2; this.bootAt = performance.now(); } this.setScreen(); this.dirty = true; }
    async pressReset() {}
    setOverlay(f) { this.overlay = f || null; if (this.powerOn && !(this.boot > 0)) this.setScreen(); }
    setPicture(img, card) { this.picture = img || null; this.card = card || null; this.setScreen(); }
    setScreen() {
      const mk = (s) => { const c = document.createElement('canvas'); c.width = Math.round(s.w * 8); c.height = Math.round(s.h * 8); return c; };
      const top = mk(this.D.top), bot = mk(this.D.bottom), tx = top.getContext('2d'), bx = bot.getContext('2d'), tw = top.width, th = top.height, bw = bot.width, bh = bot.height;
      const cover = (x, im, w, h) => { const k = Math.max(w / im.width, h / im.height); x.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k); };
      if (!this.powerOn) { tx.fillStyle = bx.fillStyle = '#16181a'; tx.fillRect(0, 0, tw, th); bx.fillRect(0, 0, bw, bh); }
      else if (this.boot > 0) {
        // the boot: white, the Nintendo logo coming up on the top screen
        tx.fillStyle = bx.fillStyle = '#fff'; tx.fillRect(0, 0, tw, th); bx.fillRect(0, 0, bw, bh);
        tx.globalAlpha = Math.min(1, (2 - this.boot) / 0.7); tx.strokeStyle = tx.fillStyle = '#8c8c8c'; tx.lineWidth = th * 0.012;
        const rw = tw * 0.46, rh = th * 0.2; tx.beginPath(); tx.roundRect ? tx.roundRect((tw - rw) / 2, (th - rh) / 2, rw, rh, rh / 2) : tx.rect((tw - rw) / 2, (th - rh) / 2, rw, rh); tx.stroke();
        tx.font = `700 ${th * 0.12}px Arial`; tx.textAlign = 'center'; tx.textBaseline = 'middle'; tx.fillText('Nintendo', tw / 2, th / 2 + th * 0.005); tx.globalAlpha = 1;
      } else {
        if (this.picture) cover(tx, this.picture, tw, th); else if (this.card) this.card(tx, tw, th, S.CRT.drawText); else { tx.fillStyle = '#000'; tx.fillRect(0, 0, tw, th); }
        // the touch screen: the meters; with the meters off, the box art
        bx.fillStyle = '#000'; bx.fillRect(0, 0, bw, bh);
        if (this.overlay) this.overlay(bx, bw, bh, S.CRT.drawText); else if (this.boxArt) { bx.fillStyle = '#111'; bx.fillRect(0, 0, bw, bh); const im = this.boxArt, k = Math.min(bw / im.width, bh / im.height) * 0.94; bx.drawImage(im, (bw - im.width * k) / 2, (bh - im.height * k) / 2, im.width * k, im.height * k); }
      }
      const put = (o, c) => { if (!o) return; const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; if (o.material.map) o.material.map.dispose(); o.material.map = t; o.material.needsUpdate = true; };
      put(this.scrTop, top); put(this.scrBottom, bot); this.dirty = true;
    }
    tick() { if (this.boot > 0) { const b = 2 - (performance.now() - this.bootAt) / 1000, step = Math.floor(b / 0.1) !== Math.floor(this.boot / 0.1); this.boot = b; if (step || b <= 0) this.setScreen(); } }
  }
  S.ClamDeck = ClamDeck;
  (S.DECKS = S.DECKS || {}).ds = { deck: ClamDeck, label: makeLabel };
  S.DECKS['3ds'] = { deck: ClamDeck, label: makeLabel };
})();
