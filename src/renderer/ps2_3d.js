// The PlayStation 2 (the first "fat" model, 2000) in 3D, in millimetres (301 wide, 76 high, 179 deep): the model in
// assets/consoles/models/ps2/console.glb (from its STL, one piece, black), with the PlayStation 2 logo on the top. Its game
// comes in a DVD case lying beside it. A tray loader: the tray slides out of the front, the disc goes onto it, and - so the
// disc can be seen turning, as asked - the tray stays out while it plays (DiscDeck in ps1_3d.js does the case and the disc).
// RESET (with its light, red in standby and green when on) and the eject button are at the front right.
(() => {
  const S = window.S;
  const { mat, rbox } = S.C3D;
  let T;
  const TRAY = { x: 53, y: 50.5, w: 148, d: 158, front: 88.4, out: 128 };       // the right of the ribbed front, left of RESET (as on the real one)
  // the part of the model's front that is the tray's face: cut out of the model and moved with the tray
  const FACE = { x0: -21, x1: 127.5, y0: 48.5, y1: 62.5, z0: 62, z1: 96 };     // two ribs: the tray's own thickness

  async function discLabel(g, img) {
    const disc = g.art && g.art.disc ? await img(g.art.disc) : null;
    if (disc) return S.drawCD(1024, { labelImg: disc });
    const front = g.art && g.art.front ? await img(g.art.front) : null, c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
    x.fillStyle = '#0d1230'; x.fillRect(0, 0, 1024, 1024);
    if (front) S.drawCover(x, front, 0, 0, 1024, 1024);
    else { x.fillStyle = '#fff'; x.font = '900 76px Arial'; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase(), 512, 330, 880); }
    x.fillStyle = 'rgba(0,0,0,.75)'; x.fillRect(0, 790, 1024, 96); x.fillStyle = '#fff'; x.font = 'italic 700 46px Arial'; x.textAlign = 'center'; x.fillText('PlayStation 2', 512, 852);
    return S.drawCD(1024, { labelImg: c });
  }

  class Ps2Deck extends S.C3D.DiscDeck {
    constructor(o) {
      super(o); this.L = { x: TRAY.x, z: TRAY.front + TRAY.out - TRAY.d / 2 - 3, r: 60, y: TRAY.y + 2.4 }; this.CA = { x: 250, z: 60, ry: -0.1 }; this.caseW = 135; this.caseD = 190;
      this.lift = 0.7; this.camView = [60, 320, 640, 60, 26, 40]; this.discLabel = discLabel; this.caseArt = g => S.consoles.front(g, 540, 760);
      this.tips = { power: 'RESET (power)', open: 'Eject', case: 'Take the disc out' };
    }
    async load() {
      T = S.C3D.T; const m = await this.loadGlb('ps2/console.glb');
      this.r.localClippingEnabled = true; let body = null;
      m.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.material = mat(0x16171a, { roughness: 0.32, metalness: 0.1, side: T.DoubleSide }); if (!body) body = o; });
      this.g.add(m); m.updateMatrixWorld(true);
      // the tray: its face is the model's own ribs there (clipped out of the console, and a copy clipped to just that, which moves),
      // with a black plate behind it carrying the disc's round bed and hub; the tiny PlayStation mark at the right of its face
      const F = FACE, planes = (s, dz = 0) => [[1, 0, 0, -F.x0], [-1, 0, 0, F.x1], [0, 1, 0, -F.y0], [0, -1, 0, F.y1], [0, 0, 1, -(F.z0 + dz)], [0, 0, -1, F.z1 + dz]].map(([a, b, c, d]) => new T.Plane(new T.Vector3(a * s, b * s, c * s), d * s));
      this.facePlanes = planes;
      const tray = this.lid = new T.Group(); this.g.add(tray);
      if (body) {
        body.material.clippingPlanes = planes(-1); body.material.clipIntersection = true;
        const face = this.face = body.clone(); face.material = body.material.clone(); face.material.clippingPlanes = planes(1); face.material.clipIntersection = false;
        m.add(face);
      }
      const plate = this.plate = new T.Group(); plate.position.set(TRAY.x, TRAY.y, TRAY.front - TRAY.d / 2 - 3); tray.add(plate);
      this.add(rbox(TRAY.w - 4, 3, TRAY.d - 6, 0.8), mat(0x0f1012, { roughness: 0.45 }), 0, 0, 0, null, plate);
      this.add(new T.CylinderGeometry(61.5, 61.5, 0.8, 96), mat(0x1a1b1f, { roughness: 0.55 }), 0, 1.4, 0, null, plate);
      this.add(new T.CylinderGeometry(7.5, 7.5, 3.4, 32), mat(0x2a2b30, { roughness: 0.4 }), 0, 2.2, 0, null, plate);
      try {
        // the tiny PlayStation mark at the right of the tray's face
        const im = new Image(); im.src = '../../assets/consoles/logos/ps-symbol.png'; await im.decode(); const t = new T.Texture(im); t.encoding = T.sRGBEncoding; t.needsUpdate = true;
        const d = new T.Mesh(new T.PlaneGeometry(7.5, 7.5 * im.height / im.width), new T.MeshStandardMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -3 })); d.position.set(F.x1 - 11, 52, F.z1 - 7.5 + 0.25); tray.add(d); this.psMark = d;
      } catch {}
      // the dark opening the tray comes out of
      this.slot = this.add(rbox(F.x1 - F.x0 - 2, F.y1 - F.y0 - 2, 3, 0.4), mat(0x050506, { roughness: 0.9 }), (F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, F.z0 + 2);
      // the logo on the top, and RESET's light and the eject button's at the front right
      try {
        const im = new Image(); im.src = '../../assets/consoles/logos/ps2.png'; await im.decode(); const t = new T.Texture(im); t.encoding = T.sRGBEncoding; t.needsUpdate = true;
        const w = 95, h = w * im.height / im.width, d = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -3 }));
        d.rotation.x = -Math.PI / 2; d.position.set(60, 76.2, 10); this.g.add(d);
      } catch {}
      this.led.geometry = new T.BoxGeometry(2.4, 2.4, 1); this.led.position.set(141, 57, 89.6); this.led.material = mat(0x5a1010, { emissive: 0x300000 });
      this.ledGlow.position.set(141, 57, 96);
      this.ejectLed = this.add(new T.BoxGeometry(2.4, 2.4, 1), mat(0x0d2240), 141, 46, 89.6);
      this.btns = new T.Group(); this.power = this.open = this.reset = this.btns; this.dirty = true;
    }
    lidTo(open) {
      this.lidOpen = open; const t = this.lid, z0 = 0, z1 = TRAY.out;
      if (this.ejectLed) { this.ejectLed.material.emissive = new T.Color(open ? 0x2a6aff : 0); }
      return this.anim(open ? 0.7 : 0.6, k => { const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; t.position.z = open ? z0 + (z1 - z0) * e : z1 - (z1 - z0) * e; if (this.face) { this.face.position.z = t.position.z; this.face.material.clippingPlanes = this.facePlanes(1, t.position.z); } if (this.discIn) this.disc.position.z = TRAY.front - TRAY.d / 2 - 3 + t.position.z; });
    }
    actAt(p) { if (p.z < 80 || p.x < 129) return null; return p.y > 52 ? 'power' : p.y > 40 ? 'open' : null; }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      this.led.material.color.setHex(on ? 0x6dff7a : 0x5a1010); this.led.material.emissive = new T.Color(on ? 0x22ff44 : 0x300000); this.ledGlow.color.setHex(on ? 0x40ff60 : 0xff2010); this.ledGlow.intensity = on ? 0.5 : 0.15; this.dirty = true;
    }
  }
  S.Ps2Deck = Ps2Deck;
  (S.DECKS = S.DECKS || {}).ps2 = { deck: Ps2Deck };
})();
