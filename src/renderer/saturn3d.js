// The Sega Saturn (US model 1, 1995) in 3D, in front of the TV, in millimetres (260 wide, 230 deep, 83 high): the model in
// assets/consoles/models/saturn/console.glb (its top and bottom shells and the lid, from the STL parts in that folder). Its games
// come in the tall jewel case, which lies beside it: the case slides in and opens like a CD case, the disc lifts out and goes
// onto the spindle under the lid, as on the PlayStation (this deck builds on that one).
//
// The lid stays up while it plays. POWER, RESET and OPEN are the round buttons on the right of the top; a click on the case
// takes the disc out.
(() => {
  const S = window.S;
  const BLACK = 0x26262a, LID = 0x2c2c31;

  // the disc: LaunchBox's disc picture, or the box front on black with the SEGA SATURN ring
  async function discLabel(g, img) {
    const disc = g.art && g.art.disc ? await img(g.art.disc) : null;
    if (disc) return S.drawCD(1024, { labelImg: disc });
    const front = g.art && g.art.front ? await img(g.art.front) : null, c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
    x.fillStyle = '#0c0c0e'; x.fillRect(0, 0, 1024, 1024);
    if (front) { x.save(); x.beginPath(); x.rect(0, 0, 1024, 640); x.clip(); S.drawCover(x, front, 0, 0, 1024, 640); x.restore(); }
    else { x.fillStyle = '#fff'; x.font = '900 70px Arial'; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase().slice(0, 22), 512, 330, 760); }
    x.fillStyle = '#0c0c0e'; x.fillRect(0, 640, 1024, 384);
    x.fillStyle = '#fff'; x.font = '900 64px "Arial Black", Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SEGA SATURN', 512, 760);
    x.fillStyle = '#9aa'; x.font = '700 30px Arial'; x.fillText('SEGA', 512, 830);
    return S.drawCD(1024, { labelImg: c });
  }
  // the front of the case: the box front (the tall case's 145 x 207)
  async function caseArt(g, img) {
    const front = g.art && g.art.front ? await img(g.art.front) : null, c = document.createElement('canvas'); c.width = 580; c.height = 828; const x = c.getContext('2d');
    if (front) S.drawCover(x, front, 0, 0, c.width, c.height);
    else { x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = '900 46px Arial'; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase(), c.width / 2, c.height / 2, c.width * 0.9); }
    return c;
  }

  const Base = S.C3D.DiscDeck;
  class SaturnDeck extends Base {
    constructor(o) {
      super(o); this.camView = [60, 360, 560, 60, 20, 4]; this.lift = 0.9;
      this.tips = { power: 'POWER', reset: 'RESET', open: 'OPEN', case: 'Take the disc out' };
      this.discLabel = discLabel; this.caseArt = (g, img) => S.consoles && S.consoles.front ? S.consoles.front(g, 580, 828) : caseArt(g, img);     // (the case as on the shelf)
    }
    build() {
      // (the case: the tall jewel case, 145 x 207, to the right of the console)
      this.caseW = 145; this.caseD = 207; this.CA = { x: 250, z: 20, ry: -0.08 }; this.longJewel = true;
      super.build();
      this.led.position.set(-46, 71.5, 100); this.ledGlow.position.set(-46, 77, 104);
    }
    async load() {
      const { T, mat } = S.C3D, m = await this.loadGlb('saturn/console.glb'); let lid = null;
      m.traverse(o => {
        if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const n = o.name.replace(/_\d+$/, '');
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        o.material = mat(n === 'lid' ? LID : BLACK, { roughness: n === 'lid' ? 0.35 : 0.5, side: T.DoubleSide });
        if (n === 'lid') lid = o;
      });
      this.g.add(m); m.updateMatrixWorld(true);
      // the lid turns on a hinge along its back edge
      const lb = new T.Box3().setFromObject(lid);
      this.L = { x: (lb.min.x + lb.max.x) / 2, z: (lb.min.z + lb.max.z) / 2 + 2, r: 66, y: 68.4 };
      this.lid = new T.Group(); this.lid.position.set(this.L.x, lb.max.y - 6, lb.min.z + 6); this.g.add(this.lid); this.lid.attach(lid);
      // under it: the dark well, the spindle
      this.add(new T.CylinderGeometry(64, 64, 0.6, 96), mat(0x16161a), this.L.x, this.L.y - 0.3, this.L.z);
      this.add(new T.CylinderGeometry(7, 7, 3, 32), mat(0x55565c), this.L.x, this.L.y + 0.6, this.L.z);
      // the buttons along the front of the top: POWER (left), OPEN (the long one in the middle), RESET (right), as on the real one
      const btn = (geo, x, y, z, act) => { const b = new T.Mesh(geo, mat(0x2e2e33, { roughness: 0.45 })); b.position.set(x, y, z); b.castShadow = true; b.userData.act = act; this.g.add(b); return b; };
      this.power = btn(new T.CylinderGeometry(8.2, 8.6, 5, 32), -69, 65.5, 97, 'power');
      this.reset = btn(new T.CylinderGeometry(8.2, 8.6, 5, 32), 72.9, 65.5, 97, 'reset');
      this.open = btn(S.C3D.rbox(24, 4, 9, 1.5), 2.9, 66.5, 95, 'open');
      // the cartridge slot at the back: dark inside
      this.add(new T.BoxGeometry(112, 1.5, 16), mat(0x0b0b0d), 0, 66.5, -92);
      // SEGA SATURN on the lid, and the ring mark
      { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
        x.fillStyle = '#c8c8cc'; x.font = '700 54px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SEGA SATURN', 256, 170);
        x.lineWidth = 7; x.strokeStyle = '#c8c8cc'; x.beginPath(); x.ellipse(256, 70, 34, 34, 0, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.ellipse(256, 70, 56, 13, -0.25, 0, Math.PI * 2); x.stroke();
        const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
        const d = new T.Mesh(new T.PlaneGeometry(64, 32), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
        d.rotation.x = -Math.PI / 2; d.rotation.z = -0.12; d.position.set(this.L.x + 4, 89.6, this.L.z + 6); this.g.add(d); this.lid.attach(d); }
      this.dirty = true;
    }
    actAt(p) { return null; }
  }
  S.SaturnDeck = SaturnDeck;
  (S.DECKS = S.DECKS || {}).saturn = { deck: SaturnDeck };
})();
