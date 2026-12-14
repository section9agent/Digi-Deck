// The PlayStation (US SCPH-1001, 1995) in 3D, in front of the TV, to the real console's size in millimetres (270 wide, 188
// deep, 60 high), from the photos in docs/reference/consoles/ps1. Its game comes in the CD player's jewel case, which lies
// beside it: the case opens, the disc lifts out and goes into the console, as in the CD player.
//
// Like the real one: OPEN lifts the lid (the disc can be seen in the well), POWER switches it on and lights the green light,
// RESET restarts the track. Clicking the jewel case (or OPEN with a disc in) takes the disc out and puts it back in its case.
(() => {
  const S = window.S;
  const GREY = 0xadaeb1, GREY_HI = 0xb6b7ba, BTN = 0x7d838e;
  const LID = { x: 0, z: 1, r: 83, y: 52 };                    // the round lid over the disc (measured off the model in load())
  const CASE_AT = { x: 228, z: 40, ry: -0.12 };                // where the jewel case lies, to the right of the console

  // the disc's label: LaunchBox's disc picture, or one made from the box front with the PlayStation mark
  async function discLabel(g, img) {
    const disc = g.art && g.art.disc ? await img(g.art.disc) : null;
    if (disc) return S.drawCD(1024, { labelImg: disc });
    const front = g.art && g.art.front ? await img(g.art.front) : null, c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
    x.fillStyle = '#101014'; x.fillRect(0, 0, 1024, 1024);
    if (front) { x.globalAlpha = 0.95; S.drawCover(x, front, 0, 0, 1024, 1024); x.globalAlpha = 1; }
    else { const gr = x.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, '#1d2c5e'); gr.addColorStop(1, '#05070f'); x.fillStyle = gr; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#fff'; x.font = '900 70px Arial'; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase().slice(0, 22), 512, 300, 760); }
    // the white band at the foot with the PlayStation mark, as US discs had
    x.fillStyle = 'rgba(0,0,0,.72)'; x.fillRect(0, 760, 1024, 140); x.fillStyle = '#fff'; x.font = 'italic 700 52px Arial'; x.textAlign = 'center'; x.fillText('PlayStation', 512, 848);
    return S.drawCD(1024, { labelImg: c });
  }
  // the PlayStation mark: the P (red) standing on the S (yellow, green, blue), and the word under it
  function psLogo(x, cx, cy, h) {
    x.save(); x.translate(cx, cy);
    const u = h / 10;
    x.fillStyle = '#2b5fb8'; x.beginPath(); x.moveTo(-3.8 * u, 2.6 * u); x.lineTo(1.6 * u, 0.8 * u); x.lineTo(3.8 * u, 1.6 * u); x.lineTo(-1.2 * u, 3.4 * u); x.fill();
    x.fillStyle = '#f0b400'; x.beginPath(); x.moveTo(-3.8 * u, 2.6 * u); x.lineTo(-1.6 * u, 1.2 * u); x.lineTo(1.6 * u, 0.8 * u); x.lineTo(-0.6 * u, 2.2 * u); x.fill();
    x.fillStyle = '#2aa35c'; x.beginPath(); x.moveTo(1.6 * u, 0.8 * u); x.lineTo(3.8 * u, 1.6 * u); x.lineTo(3.0 * u, 0.4 * u); x.fill();
    x.fillStyle = '#d9161b'; x.beginPath(); x.moveTo(-1.0 * u, -4.4 * u); x.lineTo(-1.0 * u, 2.0 * u); x.lineTo(0.4 * u, 1.4 * u); x.lineTo(0.4 * u, -2.6 * u);
    x.quadraticCurveTo(2.6 * u, -2.6 * u, 1.8 * u, -0.4 * u); x.lineTo(2.0 * u, 0.6 * u); x.quadraticCurveTo(4.4 * u, -2.0 * u, 1.6 * u, -3.8 * u); x.closePath(); x.fill();
    x.restore();
  }

  class Ps1Deck extends S.C3D.Deck3D {
    constructor(o) { super(o); this.L = { ...LID }; this.CA = { ...CASE_AT }; this.caseW = 142; this.caseD = 125; this.discR = 60; this.lift = 0.9; this.discIn = false; this.lidOpen = false; this.spin = 0; this.camView = [60, 360, 560, 56, 14, 4]; this.tips = { power: 'POWER', reset: 'RESET', open: 'OPEN', case: 'Take the disc out' }; }
    build() {
      const { T, rbox, mat, decal } = S.C3D, G = this.g, add = (...a) => this.add(...a), addObj = (...a) => this.addObj(...a);
      const body = mat(GREY), hi = mat(GREY_HI), dark = mat(0x4a4b50);
      // the console itself is the model (load()); here: the power light, a slit at the front edge under POWER
      this.led = add(rbox(5, 1, 2.4, 0.3), mat(0x1d3a24), -96, 58, 89);
      this.ledGlow = new T.PointLight(0x40ff70, 0, 50); this.ledGlow.position.set(-96, 63, 93); G.add(this.ledGlow);
      // the disc (on the spindle when it's in; in the case when it isn't)
      this.disc = new T.Group(); G.add(this.disc);
      // the case, lying flat beside the console: a jewel case (black tray, clear lid with the cover under it) or, for the DVD-size
      // games, a DVD case (black, 14 mm deep, the cover on its front) - both hinged on the left, so they open from the right
      const C = this.case = new T.Group(); C.position.set(this.CA.x, 0, this.CA.z); C.rotation.y = this.CA.ry; C.userData.act = 'case'; G.add(C);
      const cw = this.caseW, cd = this.caseD, dvd = this.dvd = cd > 150, th = this.caseTh = dvd ? 7 : 4.5;
      add(rbox(cw, th, cd, 1), mat(0x101012, { roughness: 0.35 }), 0, th / 2, 0, null, C);
      add(new T.CylinderGeometry(this.discR - 2, this.discR - 2, 0.4, 64), mat(0x1c1c20, { roughness: 0.3 }), dvd ? 0 : -7, th + 0.1, 0, null, C);
      if (dvd) add(new T.CylinderGeometry(7.5, 7.5, 2.4, 32), mat(0x202024, { roughness: 0.4 }), 0, th + 1.2, 0, null, C);   // the hub
      this.caseLid = new T.Group(); this.caseLid.position.set(-cw / 2, th, 0); C.add(this.caseLid);
      // (the tall Saturn / Sega CD case: a long jewel case - a clear lid like a CD's over the cover, the black tray and its ribbed
      // hinge strip down the left)
      const clear = !dvd || this.longJewel;
      this.caseLidMesh = add(rbox(cw, th, cd, 1), !clear ? mat(0x0e0e10, { roughness: 0.3 }) : new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, roughness: 0.05, transmission: 0, metalness: 0 }), cw / 2, th / 2, 0, null, this.caseLid);
      this.caseLidMesh.castShadow = !clear;
      if (this.longJewel) {
        const hm = mat(0x1d1b1a, { roughness: 0.5 }), rib = mat(0x3a3734, { roughness: 0.5 }), hw = cw * 0.08;
        add(new T.BoxGeometry(hw, th + 1, cd), hm, -cw / 2 + hw / 2, (th + 1) / 2, 0, null, C);
        for (let k = 0; k < 6; k++) add(new T.BoxGeometry(hw * 0.05, 0.5, cd), rib, -cw / 2 + hw * (0.1 + k * 0.15), th + 1.2, 0, null, C);
      }
      C.visible = false;
    }
    // the PlayStation: a 3D model in three parts (console, lid, buttons - assets/consoles/models/ps1/console.glb), scaled to 270 mm
    async load() {
      const { T, rbox, mat } = S.C3D, m = await this.loadGlb('ps1/console.glb'); let lid = null, btn = null;
      m.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.material.metalness = 0; const n = o.material.name || ''; if (/lid/i.test(n)) lid = o; else if (/button/i.test(n)) btn = o; });
      m.scale.setScalar(270 / 26.13); this.place(m); this.g.add(m); m.updateMatrixWorld(true);
      if (lid) {
        // the lid turns on a hinge along its back edge
        const lb = new T.Box3().setFromObject(lid); this.L.x = (lb.min.x + lb.max.x) / 2; this.L.z = (lb.min.z + lb.max.z) / 2; this.L.r = (lb.max.x - lb.min.x) / 2; this.L.y = lb.min.y;
        this.lid = new T.Group(); this.lid.position.set(this.L.x, lb.max.y, lb.min.z); this.g.add(this.lid); this.lid.attach(lid);
        // the model's lid is only its top: give it an underside, so it reads as a lid when it's up
        lid.material.side = T.DoubleSide;
        const under = new T.Mesh(new T.CylinderGeometry(this.L.r - 0.6, this.L.r - 0.6, 1.2, 96), mat(0x9a9b9f, { roughness: 0.7 })); under.castShadow = true;
        under.position.set(0, this.L.y + 0.9 - lb.max.y, this.L.z - lb.min.z); this.lid.add(under);
        // under it: the dark well, the spindle and the laser's slot
        this.add(new T.CylinderGeometry(this.L.r - 8, this.L.r - 8, 0.6, 96), mat(0x2d2e33), this.L.x, this.L.y - 0.6, this.L.z);
        this.add(new T.CylinderGeometry(7, 7, 3, 32), mat(0x55565c), this.L.x, this.L.y + 0.6, this.L.z);
        this.add(rbox(14, 0.8, 52, 0.3), mat(0x15161a), this.L.x, this.L.y - 0.2, this.L.z + 32);
      } else this.lid = new T.Group();
      this.btns = btn || new T.Group(); this.power = this.open = this.reset = this.btns; this.dirty = true;
    }
    // the buttons are one piece of the model: what's under a click is worked out from where it lands
    actAt(p) {
      const near = (x, z, r) => Math.hypot(p.x - x, p.z - z) <= r && p.y > 50;
      if (near(-98, 65, 18)) return 'power'; if (near(-105, 25, 10)) return 'reset'; if (near(97, 65, 18)) return 'open';
      return null;
    }
    // the game: its disc label and the case front
    async setGame(g, img) {
      const { T } = S.C3D;
      this.disc.clear();
      const lab = await (this.discLabel || discLabel)(g, img), top = new T.CanvasTexture(lab); top.encoding = T.sRGBEncoding; top.anisotropy = 8;
      const geo = new T.CylinderGeometry(this.discR, this.discR, 1.2, 96), black = new T.MeshStandardMaterial({ color: 0x08080a, roughness: 0.25, metalness: 0.3 });
      // the top face of the cylinder takes the label (its uv runs across the circle), the rest is the black data side
      const d = new T.Mesh(geo, [new T.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.3 }), new T.MeshStandardMaterial({ map: top, roughness: 0.4, transparent: true, alphaTest: 0.5 }), black]);
      d.castShadow = true; this.disc.add(d);
      const front = this.caseArt ? await this.caseArt(g, img) : S.cdCaseArt ? await S.cdCaseArt(g.art.front || null, { title: g.title, artist: g.publisher || 'PlayStation' }) : null;
      if (this.coverPlane) { this.caseLid.remove(this.coverPlane); this.coverPlane = null; }
      if (front) {
        const t = new T.CanvasTexture(front); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
        const p = new T.Mesh(new T.PlaneGeometry(this.caseW, this.caseD), new T.MeshStandardMaterial({ map: t, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 }));
        p.rotation.x = -Math.PI / 2; p.position.set(this.caseW / 2, (this.caseTh || 4.5) + 0.1, 0); this.caseLid.add(p); this.coverPlane = p;
      }
      this.placeDiscInCase(); this.disc.visible = !!this.case.visible; this.dirty = true;
    }
    // where the disc sits: in the case's tray, or on the console's spindle (world positions, the case turned as it lies)
    inCase() { const a = this.CA.ry, x = this.dvd ? 0 : -7; return [this.CA.x + x * Math.cos(a), (this.caseTh || 4.5) + 0.9 + (this.dvd ? 1.4 : 0), this.CA.z - x * Math.sin(a)]; }
    placeDiscInCase() { this.disc.position.set(...this.inCase()); this.disc.rotation.set(0, this.CA.ry, 0); }
    async showCase(on) {
      const C = this.case, d = this.discIn ? null : this.disc, at = this.inCase();
      const move = f => { C.position.x = this.CA.x + 260 * f; if (d) d.position.x = at[0] + 260 * f; };
      if (on) { C.visible = true; if (d) d.visible = true; await this.anim(0.45, k => move(Math.pow(1 - k, 3))); }
      else { await this.anim(0.4, k => move(k * k)); C.visible = false; if (d) d.visible = false; }
    }
    caseOpen(open) { return this.anim(0.45, k => { const e = open ? k : 1 - k; this.caseLid.rotation.z = e * (this.dvd ? 1.95 : 2.2); }); }
    async press(b) { const y0 = b.position.y, d = 0.08; await this.anim(0.1, k => { b.position.y = y0 - d * k; }); await this.anim(0.1, k => { b.position.y = y0 - d + d * k; }); }
    lidTo(open) { this.lidOpen = open; return this.anim(open ? 0.55 : 0.4, k => { const e = 1 - Math.pow(1 - k, 2), a = open ? e : 1 - e; this.lid.rotation.x = -1.15 * a; }); }
    // the disc's trip between the case and the spindle: up, across and down
    flyDisc(toConsole) {
      const a = this.inCase(), b = [this.L.x, this.L.y + 1.4, this.L.z], from = toConsole ? a : b, to = toConsole ? b : a, r0 = toConsole ? this.CA.ry : 0, r1 = toConsole ? 0 : this.CA.ry;
      return this.anim(1.0, k => {
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        this.disc.position.set(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e + Math.sin(Math.PI * k) * 95, from[2] + (to[2] - from[2]) * e);
        this.disc.rotation.y = r0 + (r1 - r0) * e;
      });
    }
    // put a game in: the case opens, OPEN, the disc goes across, both lids shut
    async insert() {
      await this.showCase(true); await this.caseOpen(true);
      await this.press(this.open); await this.lidTo(true);
      await this.flyDisc(true); this.discIn = true;
      // the lid stays up while it plays, so the disc can be seen turning (it hides a little of the TV - as it would)
      await this.caseOpen(false);
    }
    async eject() {
      if (!this.discIn) return;
      if (!this.lidOpen) { await this.press(this.open); await this.lidTo(true); }
      await this.caseOpen(true); await this.flyDisc(false); this.discIn = false;
      await Promise.all([this.lidTo(false), this.caseOpen(false)]);
      await this.showCase(false);
    }
    get cartIn() { return this.discIn; }
    async ejectCart() { return this.eject(); }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      await this.press(this.power);
      this.led.material.color.setHex(on ? 0x6dff8f : 0x1d3a24); this.led.material.emissive = new S.C3D.T.Color(on ? 0x22ff55 : 0); this.ledGlow.intensity = on ? 0.5 : 0; this.dirty = true;
    }
    async pressReset() { await this.press(this.reset); }
    // the disc turns while the console is on with the lid up (as it does when you open it mid-game - it then stops)
    // the disc spins up while the music plays and runs down when it stops (about 300 rpm, CD audio speed)
    tick(dt) {
      const want = this.discIn && this.powerOn && this.playing ? 31 : 0; this.rpm = (this.rpm || 0) + (want - (this.rpm || 0)) * Math.min(1, dt * (want ? 1.6 : 0.9));
      // clockwise seen from above with the label up, as a CD turns
      if (this.rpm > 0.05) { this.spin += dt * this.rpm; this.disc.rotation.y = -this.spin; this.dirty = true; }
    }
  }
  S.Ps1Deck = Ps1Deck; S.C3D.DiscDeck = Ps1Deck; S.ps1DiscLabel = discLabel;   // (the disc consoles build on it: the case, the disc's trip, the lid)
  (S.DECKS = S.DECKS || {}).ps1 = { deck: Ps1Deck };
})();
