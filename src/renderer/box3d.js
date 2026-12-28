// The game's box, beside the console: when a game is played from the shelves its box slides in from the side, opens, and the
// cartridge comes out (on its cardboard tray, for the boxes that have one) and goes into the console. The box stays there while
// the game is in. Put Away does it all backwards, and the box slides off toward the Shelves button.
//
// How each box opens (the photos sent for each):
//   NES                the top end opens like a box top; the cartridge slides out of it, turns, and goes in
//   Super NES, N64     the right-hand end flap opens; the white tray slides out with the cartridge in it, and the cartridge
//                      comes out of the tray
//   Game Boy (Color),  the top end opens; the tray slides out with the game in it (each has its own tray: the Game Boy's
//   GBA, Virtual Boy   pocket at the top, the GBA's smaller one for its wide cartridge, the Virtual Boy's square window)
//   Game Gear          as the Game Boy
//
// The box lies flat on the desk, its front up and the top of its picture away from the viewer. Sizes come from the console's
// box (consoles.js CON.box, the same as on the shelves). Any deck can have one: new GameBox(deck, options).attach().
(() => {
  const S = window.S;
  let T;
  const CARD = 0xf1efe9, CARD_IN = 0xcbc6ba, KRAFT = 0xb08c5c;

  // a face of the box: a picture outside, plain card inside
  function panel(w, h, map, inside = CARD_IN) {
    const g = new T.Group();
    const out = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ color: map ? 0xffffff : CARD, map: map || null, roughness: 0.55 }));
    const inn = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ color: inside, roughness: 0.9 })); inn.rotation.y = Math.PI; inn.position.z = -0.5;
    out.castShadow = true; out.receiveShadow = true; g.add(out, inn); g.userData.out = out; return g;
  }
  const tex = c => { if (!c) return null; const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
  const turn = (c, q) => { if (!c) return null; const o = document.createElement('canvas'), r = q % 2; o.width = r ? c.height : c.width; o.height = r ? c.width : c.height; const x = o.getContext('2d'); x.translate(o.width / 2, o.height / 2); x.rotate(q * Math.PI / 2); x.drawImage(c, -c.width / 2, -c.height / 2); return o; };

  class GameBox {
    // o: { kind, at: [x, y, z] (where it lies, its centre on the desk), open: 'top' | 'right', tray: null | 'snes' | 'gb' | 'gba' | 'vb',
    //      label: [x, y, z] direction the cartridge's label faces in the console, top: [x, y, z] direction its top points there,
    //      entry(): the cartridge's position (deck frame) where the deck's own insert starts, scale (for the small handheld scenes),
    //      away: [x, z] where it goes off to }
    constructor(deck, o) { this.deck = deck; this.o = { open: 'top', tray: null, scale: 1, away: [520, -260], ...o }; }
    attach() {
      const d = this.deck, ins = d.insert.bind(d), ej = d.ejectCart.bind(d); d.box = this;
      d.insert = async () => { if (!d.cart || !this.ready) return ins(); await this.bringIn(); return ins(); };
      d.ejectCart = async () => { if (!d.cart || !d.cartIn || !this.ready) return ej(); await ej(); await this.takeBack(); };
      // (the view a little wider, so the box beside the console is in it)
      if (this.o.view && d.camView) { d.camView0 = d.camView0 || d.camView.slice(); d.camView = this.o.view.slice(); if (d.frameW) d.size(d.frameW, d.frameH); else if (d.canvas) { const r = d.canvas.getBoundingClientRect(); if (r.width) d.size(r.width, r.height / (1 + (d.lift || 0))); } }
      return this;
    }
    // on the School TV the box stands on the cart's bottom shelf, its front toward the viewer, the whole time (it opens there, and
    // the game goes up to the console from it): spot { fx, fy, px } - where its foot is seen in the console's frame, and how tall
    toShelf(spot) {
      this.o0 = this.o0 || this.o; this.shelf = spot || null;
      if (!spot) { this.o = this.o0; if (this.root && !this.deck.cartIn) this.root.visible = false; }
      if (this.root && this.H) { this.shelfPlace(); this.root.position.set(...this.at); this.root.quaternion.copy(this.yawQ()); if (spot) this.root.visible = true; this.restQ = null; this.lieCtr = null; this.deck.dirty = true; }
    }
    shelfPlace() {
      if (!this.shelf) { this.at = this.o.at.slice(); if (this.o.stand) this.at[1] += this.H / 2; return; }
      const s = this.shelf, p = this.deck.spotAt(s.fx, s.fy, this.H, s.pxmm ? this.H * s.pxmm : s.px), lean = this.deck.leanAt(p), yaw = this.deck.yawTo(p);
      this.o = { ...this.o0, stand: true, yaw, lean };
      // leaning back a little on its bottom back edge: where its middle goes so that edge stays on the shelf at p
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2 - lean), o = new T.Vector3(0, 0, this.H / 2).applyQuaternion(q);
      const off = new T.Vector3(-o.x, -o.y, -o.z).applyAxisAngle(new T.Vector3(0, 1, 0), yaw); this.at = [p.x + off.x, p.y + off.y, p.z + off.z];
    }
    async setGame(g, img) {
      T = S.C3D.T; const C = S.consoles, F = C.boxOf(g); this.g = g; this.restQ = null; this.lieCtr = null;
      let [W, H, D] = F.box; const k = this.o.scale; W *= k; H *= k; D *= k; this.W = W; this.H = H; this.D = D;
      // the box (rebuilt for each game: the pictures and the size can change)
      if (this.root) { this.deck.g.remove(this.root); }
      const root = this.root = new T.Group(); this.shelfPlace();
      root.position.set(...this.at); root.quaternion.copy(this.yawQ()); root.visible = !!this.shelf; root.userData.act = 'case'; this.deck.g.add(root);
      const px = 4 / k, cv = async (f, w, h) => { try { return await f(g, Math.round(w * px), Math.round(h * px)); } catch { return null; } };
      const front = await cv(C.front, W, H), spine = await cv(C.spine, D, F.stand === 'end' ? W : H);
      let back = null; if (g.art && g.art.back) { const im = await S.loadImage(g.art.back).catch(() => null); if (im) { back = document.createElement('canvas'); back.width = Math.round(W * px); back.height = Math.round(H * px); S.drawCover(back.getContext('2d'), im, 0, 0, back.width, back.height); } }
      // the faces, in the box's frame: x across the picture, z down it (its top at -z), y up out of the front
      const add = (p, pos, rot) => { p.position.set(...pos); p.rotation.set(...rot); root.add(p); return p; };
      const op = this.o.open, flapG = this.flap = new T.Group(); this.tuck = null;
      if (op === 'case') { this.buildCase(root, W, H, D, F, front, back, spine); this.ready = true; this.deck.dirty = true; return; }
      add(panel(W, H, tex(front)), [0, D, 0], [-Math.PI / 2, 0, 0]);                                              // front, up
      add(panel(W, H, tex(back)), [0, 0.3, 0], [Math.PI / 2, 0, Math.PI]);                                      // back, on the desk
      // the long sides carry the spine (turned to run along them); the ends are a plain band of the spine colour
      const endC = document.createElement('canvas'); endC.width = 64; endC.height = 16; { const x = endC.getContext('2d'); x.fillStyle = (F.spine && F.spine[0]) || '#222'; x.fillRect(0, 0, 64, 16); }
      const endT = () => tex(endC), sp = q => spine ? tex(turn(spine, q)) : null, land = F.stand === 'end';
      // (sides along z, facing -x / +x; sides along x, facing +z / -z)
      const sideX = (x, t) => add(panel(H, D, t), [x, D / 2, 0], [0, x < 0 ? -Math.PI / 2 : Math.PI / 2, 0]);
      const sideZ = (z, t) => add(panel(W, D, t), [0, D / 2, z], [0, z < 0 ? Math.PI : 0, 0]);
      if (land) { sideZ(H / 2, sp(3)); sideZ(-H / 2, sp(1)); }
      else { sideX(-W / 2, sp(3)); sideX(W / 2, sp(1)); }
      // the end that opens, on a hinge along its edge with the front; the other end fixed
      if (op === 'top') {
        flapG.position.set(0, D, -H / 2); root.add(flapG);
        const f = panel(W, D, land ? sp(1) : endT()); f.position.set(0, -D / 2, 0); f.rotation.y = Math.PI; flapG.add(f);
        const tuck = panel(W, D * 0.9, null, CARD); tuck.rotation.x = -Math.PI / 2; tuck.position.set(0, -D, D * 0.45); flapG.add(tuck); tuck.visible = false; this.tuck = tuck;
        if (!land) sideZ(H / 2, endT());
      } else {
        flapG.position.set(W / 2, D, 0); root.add(flapG);
        const f = panel(H, D, endT()); f.rotation.y = Math.PI / 2; f.position.set(0, -D / 2, 0); flapG.add(f);
        if (land) sideX(-W / 2, endT()); else sideZ(H / 2, endT());
      }
      // the tray: white card, a pocket for the cartridge
      this.tray = null;
      if (this.o.tray) {
        const tr = this.tray = new T.Group(), m = new T.MeshStandardMaterial({ color: CARD, roughness: 0.85 }), mk = new T.MeshStandardMaterial({ color: KRAFT, roughness: 0.95 });
        const tw = W - 3 * k, th = H - 3 * k, td = D - 3 * k, base = new T.Mesh(new T.BoxGeometry(tw, 1, th), mk); base.position.y = 1.5 * k; base.receiveShadow = true; tr.add(base);
        const P = this.pocket(tw, th, td);
        // the top deck of the tray, with the pocket cut out of it: four boxes round the hole
        const top = td, hx0 = P.x - P.w / 2, hx1 = P.x + P.w / 2, hz0 = P.z - P.h / 2, hz1 = P.z + P.h / 2, X0 = -tw / 2, X1 = tw / 2, Z0 = -th / 2, Z1 = th / 2;
        const slab = (x0, x1, z0, z1) => { if (x1 - x0 < 0.5 || z1 - z0 < 0.5) return; const b = new T.Mesh(new T.BoxGeometry(x1 - x0, 1.2, z1 - z0), m); b.position.set((x0 + x1) / 2, top, (z0 + z1) / 2); b.castShadow = b.receiveShadow = true; tr.add(b); };
        slab(X0, X1, Z0, hz0); slab(X0, X1, hz1, Z1); slab(X0, hx0, hz0, hz1); slab(hx1, X1, hz0, hz1);
        // the walls under the deck (white card), and the pocket's floor (the brown card)
        const wall = (w, h, x, z) => { const b = new T.Mesh(new T.BoxGeometry(w, top - 1.5 * k, h), m); b.position.set(x, (top + 1.5 * k) / 2, z); tr.add(b); };
        wall(tw, 1, 0, Z0 + 0.5); wall(tw, 1, 0, Z1 - 0.5); wall(1, th, X0 + 0.5, 0); wall(1, th, X1 - 0.5, 0);
        const fl = new T.Mesh(new T.BoxGeometry(P.w, 0.8, P.h), mk); fl.position.set(P.x, 2.2 * k, P.z); tr.add(fl);
        this.pocketAt = new T.Vector3(P.x, 2.6 * k, P.z); root.add(tr);
      } else this.pocketAt = new T.Vector3(0, 2 * k, 0);
      this.ready = true; this.deck.dirty = true;
    }
    // a plastic case (DS / 3DS clamshell, a jewel case): the front cover on a hinge along the left edge (the spine), opening
    // like a book; inside, the game in its holder on the right (a cartridge in a clip, a disc on its hub)
    buildCase(root, W, H, D, F, front, back, spine) {
      const k = this.o.scale, pl = this.o.plastic || 0x1a1a1c, clear = new T.MeshStandardMaterial({ color: pl, roughness: 0.35 }), inner = new T.MeshStandardMaterial({ color: this.o.inner || pl, roughness: 0.6 });
      const slab = (w, h, d, m, x, y, z) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; root.add(b); return b; };
      // the base: its floor (the back cover's picture under it), the three walls, the spine wall on the left
      slab(W, 1.2, H, inner, 0, 0.6, 0);
      const bk = panel(W, H, tex(back)); bk.position.set(0, 0.05, 0); bk.rotation.set(Math.PI / 2, 0, Math.PI); root.add(bk);
      const wh = D / 2; slab(1.2, wh, H, clear, W / 2 - 0.6, wh / 2, 0); slab(W, wh, 1.2, clear, 0, wh / 2, H / 2 - 0.6); slab(W, wh, 1.2, clear, 0, wh / 2, -H / 2 + 0.6);
      const sp = panel(H, D, spine ? tex(turn(spine, 3)) : null, pl); sp.position.set(-W / 2, D / 2, 0); sp.rotation.set(0, -Math.PI / 2, 0); root.add(sp);
      // the holder: a raised plate on the right, with a disc hub when the game is a disc
      if (this.o.disc) { const hub = new T.Mesh(new T.CylinderGeometry(7.5 * k, 8 * k, 3 * k, 24), inner); hub.position.set(W / 4 + 2 * k, 2.6, 0); root.add(hub); }
      // the cover: hinged at the left edge, the front's picture on it, plain plastic inside
      const fl = this.flap; fl.position.set(-W / 2, D, 0); root.add(fl);
      const cv = new T.Group(); cv.position.set(W / 2, 0, 0); fl.add(cv);
      const fp = panel(W, H, tex(front), pl); fp.rotation.x = -Math.PI / 2; cv.add(fp);
      const ci = new T.Mesh(new T.BoxGeometry(W, 1, H), inner); ci.position.y = -0.8; cv.add(ci);
      const lip = (w, h, x, z) => { const b = new T.Mesh(new T.BoxGeometry(w, wh, h), clear); b.position.set(x, -wh / 2 - 1, z); cv.add(b); };
      lip(1.2, H, W / 2 - 0.6, 0); lip(W, 1.2, 0, H / 2 - 0.6); lip(W, 1.2, 0, -H / 2 + 0.6);
      this.tray = null; this.pocketAt = new T.Vector3(W / 4 + 2 * k, 1.4 + (this.o.disc ? 1.6 : 0), 0);
    }
    // the tray's pocket (centre x, z and size, in the tray's frame) for the cartridge - from the cartridge's own size lying down
    pocket(tw, th) {
      const s = this.lieSize(), pad = 3 * this.o.scale, w = Math.min(tw - 8, s.x + pad * 2), h = Math.min(th - 8, s.z + pad * 2);
      const t = this.o.tray;
      // where the pocket sits: Game Boy and Virtual Boy trays toward the top, the GBA's in the top part too; the SNES / N64 tray's in the middle
      const z = t === 'snes' ? 0 : -th / 2 + h / 2 + (t === 'vb' ? 14 : 9) * this.o.scale;
      return { x: 0, z, w, h };
    }
    // the cartridge lying in the box: its label up, its top toward the top of the box
    // the box's turn on the desk: about the upright (yaw), and stood on its end (stand: its top up, its front to the viewer)
    yawQ() { const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), this.o.yaw || 0); if (this.o.stand) q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2 - (this.o.lean || 0))); return q; }
    lieQuat(inBox) {
      // (label and top are given in the cartridge's parent's frame: turned into the deck's)
      const o = this.o, d = this.deck, par = this.par || d.cart.parent; par.updateMatrixWorld(true);
      const Rp = new T.Quaternion(); new T.Matrix4().copy(d.g.matrixWorld).invert().multiply(par.matrixWorld).decompose(new T.Vector3(), Rp, new T.Vector3());
      const n = new T.Vector3(...o.label).normalize().applyQuaternion(Rp), u = new T.Vector3(...o.top).normalize().applyQuaternion(Rp);
      const from = new T.Matrix4().makeBasis(new T.Vector3().crossVectors(u, n), n, u.clone().negate());   // (x, label, -top)
      const to = new T.Matrix4().makeBasis(new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1));   // in the box: label +y, top -z
      const q0 = this.restQ || this.restPose().q;
      const R = new T.Quaternion().setFromRotationMatrix(to.multiply(from.invert()));
      R.multiply(q0); return inBox ? R : this.yawQ().multiply(R);
    }
    // the cartridge as the console holds it (its own parent's frame - a handheld's cartridge rides in the tilted handheld) turned
    // into the deck's frame, where the box is: { p: where the deck's insert starts, q: its turn there }
    restPose() {
      const d = this.deck, c = d.cart, par = this.par || c.parent; par.updateMatrixWorld(true); d.g.updateMatrixWorld(true);
      const e = d.box_entry ? d.box_entry() : this.o.entry ? this.o.entry() : c.position.clone(), q = this.parQ || c.quaternion.clone();
      const M = new T.Matrix4().copy(d.g.matrixWorld).invert().multiply(par.matrixWorld).multiply(new T.Matrix4().compose(e, q, new T.Vector3(1, 1, 1)));
      const P = new T.Vector3(), Q = new T.Quaternion(), Sc = new T.Vector3(); M.decompose(P, Q, Sc); this.restQ = Q; return { p: P, q: Q };
    }
    lieSize() {
      const d = this.deck, c = d.cart, par = c.parent, q = c.quaternion.clone(), p = c.position.clone(), vis = c.visible, lq = this.lieQuat(true);
      if (par !== d.g) d.g.attach(c);
      c.quaternion.copy(lq); c.position.set(0, 0, 0); c.updateMatrixWorld(true);
      const inv = new T.Matrix4().copy(d.g.matrixWorld).invert(), b = new T.Box3().setFromObject(c).applyMatrix4(inv), s = b.getSize(new T.Vector3());
      this.lieCtr = new T.Vector3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2);
      if (par !== d.g) par.attach(c);
      c.quaternion.copy(q); c.position.copy(p); c.visible = vis; c.updateMatrixWorld(true);
      return s;
    }
    // the cartridge's place lying in the pocket (deck frame), with the tray out by `out`
    lyingPos(out) {
      const r = this.root, s = this.lieCtr || (this.lieSize(), this.lieCtr), at = this.pocketAt.clone().add(this.trayOff(out));
      return at.sub(s).applyQuaternion(this.yawQ()).add(r.position);
    }
    trayOff(out) { if (this.o.open === 'case') return new T.Vector3(); const L = (this.o.open === 'right' ? this.W : this.H) * (this.o.pull || (this.o.tray ? 1 : 0.8)); return this.o.open === 'right' ? new T.Vector3(L * 0.82 * out, 0, 0) : new T.Vector3(0, 0, -L * 0.8 * out); }
    setTray(out) { if (this.tray) this.tray.position.copy(this.trayOff(out)); }
    // the box: on and off the desk (in from the right; away toward the Shelves button, top right)
    async slide(inn) {
      const r = this.root, [x, y, z] = this.at, c = this.deck.cart, [ax, az] = this.o.away.map(v => v * this.o.scale);
      const follow = () => { c.position.copy(this.lyingPos(0)); };
      // (on the shelf it's already there, and stays)
      if (this.shelf) { if (inn) { r.visible = true; c.visible = true; c.quaternion.copy(this.lieQuat()); follow(); } else c.visible = false; this.deck.dirty = true; return; }
      if (inn) { r.visible = true; c.visible = true; c.quaternion.copy(this.lieQuat()); await this.deck.anim(0.6, k => { const e = Math.pow(1 - k, 3); r.position.set(x + ax * e, y, z + az * 0.25 * e); follow(); }); }
      else await this.deck.anim(0.55, k => { const e = k * k; r.position.set(x + ax * e, y, z + az * e); follow(); });
      if (!inn) { r.visible = false; c.visible = false; }
    }
    flapTo(on) {
      const f = this.flap, cs = this.o.open === 'case', open = this.o.openAngle || (cs ? 2.95 : 2.3);
      if (this.tuck) this.tuck.visible = true;
      return this.deck.anim(cs ? (on ? 0.7 : 0.6) : on ? 0.45 : 0.4, k => { const e = 1 - Math.pow(1 - k, 2), a = open * (on ? e : 1 - e); if (this.o.open === 'top') f.rotation.x = a; else f.rotation.z = a; });
    }
    // the tray (or, with no tray, the cartridge itself) out of the box and back
    async trayTo(on) {
      const c = this.deck.cart; if (this.o.open === 'case') return;
      await this.deck.anim(on ? 0.6 : 0.5, k => { const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, o = on ? e : 1 - e; this.setTray(o); c.position.copy(this.lyingPos(o)); });
    }
    // up off the tray, across to where the console's own insert takes it from, turning on the way
    async fly(toConsole) {
      const d = this.deck, c = d.cart, a = this.lyingPos(1), up = a.clone(); up.y += 38 * this.o.scale;
      const rp = this.restPose(), e0 = rp.p, qa = this.lieQuat(), qb = rp.q.clone();
      if (toConsole) {
        await d.anim(0.3, k => { c.position.lerpVectors(a, up, 1 - Math.pow(1 - k, 2)); });
        await d.anim(0.95, k => { const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; c.position.lerpVectors(up, e0, e); c.position.y += Math.sin(Math.PI * k) * 50 * this.o.scale; c.quaternion.slerpQuaternions(qa, qb, Math.min(1, e * 1.25)); });
      } else {
        const from = c.position.clone();
        await d.anim(0.95, k => { const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; c.position.lerpVectors(from, up, e); c.position.y += Math.sin(Math.PI * k) * 50 * this.o.scale; c.quaternion.slerpQuaternions(qb, qa, Math.min(1, e * 1.25)); });
        await d.anim(0.28, k => { c.position.lerpVectors(up, a, k * k); });
      }
    }
    // (a handheld's cartridge is taken into the deck's frame for the trip, and given back to the handheld after)
    lift() { const d = this.deck, c = d.cart; this.par = c.parent; this.parQ = this.parQ0 || (this.parQ0 = c.quaternion.clone()); if (this.par !== d.g) d.g.attach(c); this.restQ = null; this.restPose(); }
    drop() { const d = this.deck, c = d.cart, par = this.par; if (par && par !== d.g) par.attach(c); c.quaternion.copy(this.parQ); this.par = null; }
    async bringIn() {
      const c = this.deck.cart; this.parQ0 = c.quaternion.clone(); this.lift(); this.lieCtr = null; this.lieSize();
      this.setTray(0); this.flap.rotation.set(0, 0, 0); if (this.tuck) this.tuck.visible = false;
      await this.slide(true); await this.flapTo(true); await this.trayTo(true); await this.fly(true);
      this.drop(); const e = this.deck.box_entry ? this.deck.box_entry() : this.o.entry ? this.o.entry() : null; if (e) c.position.copy(e);
    }
    async takeBack() {
      const c = this.deck.cart; if (!this.root) return; c.visible = true; this.lift();
      await this.fly(false); await this.trayTo(false); await this.flapTo(false); await this.slide(false);
      this.drop();
    }
  }
  // the boxes: where each lies beside its console (the deck's frame, mm), how it opens, its tray, and which way the cartridge's
  // label and top point as the console holds it
  GameBox.FOR = {
    nes: { at: [222, 0, 150], pull: 0.5, yaw: Math.PI / 2, open: 'top', label: [0, 1, 0], top: [0, 0, 1] },
    snes: { at: [205, 0, -15], yaw: -Math.PI / 2, pull: 0.55, open: 'right', tray: 'snes', label: [0, 0, 1], top: [0, 1, 0] },
    // the Famicom's box: as the Super NES's (the end opens), but with no tray - the cartridge slides out of the side
    famicom: { at: [185, 0, -5], yaw: Math.PI / 2, pull: 0.6, open: 'right', label: [0, 0, 1], top: [0, 1, 0] },
    n64: { at: [205, 0, -15], yaw: -Math.PI / 2, pull: 0.55, open: 'right', tray: 'snes', label: [0, 0, 1], top: [0, 1, 0] },
    gb: { view: [85, 250, 640, 85, 100, 0], at: [140, 0, -80], pull: 0.7, stand: true, open: 'top', tray: 'gb', label: [0, 0, -1], top: [0, 1, 0], away: [420, -260] },
    gbc: { view: [85, 250, 640, 85, 100, 0], at: [140, 0, -80], pull: 0.7, stand: true, open: 'top', tray: 'gb', label: [0, 0, -1], top: [0, 1, 0], away: [420, -260] },
    gba: { view: [90, 235, 660, 90, 100, 0], at: [150, 0, -80], stand: true, pull: 0.7, open: 'top', tray: 'gba', label: [0, 0, -1], top: [0, 1, 0], away: [420, -260] },
    gamegear: { view: [90, 270, 690, 90, 105, 0], at: [180, 0, -90], stand: true, pull: 0.7, open: 'top', tray: 'gb', label: [0, 0, -1], top: [0, 1, 0], away: [420, -260] },
    ds: { view: [100, 382, 497, 100, 25, -10], at: [192, 0, 5], open: 'case', openAngle: 1.95, plastic: 0x1d1d20, label: [0, 1, 0], top: [0, 0, -1], away: [420, -260] },
    '3ds': { view: [115, 425, 560, 115, 30, -10], at: [222, 0, 5], open: 'case', openAngle: 1.95, plastic: 0xf2f2f2, inner: 0xe4e4e6, label: [0, 1, 0], top: [0, 0, -1], away: [420, -260] },
    // (the Virtual Boy's: stood up to the viewer's right of the stand, its front square to them; the monitor is on the left)
    virtualboy: { view: [470, 560, -700, 30, 175, 0], at: [-165, 0, -72], yaw: 2.59, stand: true, pull: 0.7, open: 'top', tray: 'vb', label: [0, 0, 1], top: [0, -1, 0], away: [-520, 260] },
  };
  S.GameBox = GameBox;
})();
