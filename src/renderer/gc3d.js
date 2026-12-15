// The Nintendo GameCube (2001) in 3D, in millimetres: the textured model in assets/consoles/models/gamecube/console.glb
// (from its OBJ and textures, turned to face the front), indigo. Its game comes in a DVD-style case lying beside it, the
// mini disc (8 cm) inside: the case opens, the lid lifts, the disc goes across onto the spindle - and, as asked, the lid stays
// up while it plays so the disc can be seen turning. The PlayStation's disc handling does the rest (DiscDeck, in ps1_3d.js).
//
// The model's top is one piece, so the lid is cut from it with clipping planes: the square inside the top's groove is drawn as
// the lid (turning on its back edge), the rest of the top without it.
(() => {
  const S = window.S;
  const { mat } = S.C3D;
  let T;
  const LIDBOX = { x0: -52, x1: 52, z0: -37, z1: 49, y: 86.5, top: 89.8 };

  async function discLabel(g, img) {
    const disc = g.art && g.art.disc ? await img(g.art.disc) : null;
    if (disc) return S.drawCD(1024, { labelImg: disc });
    const front = g.art && g.art.front ? await img(g.art.front) : null, c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
    x.fillStyle = '#f2f2f4'; x.fillRect(0, 0, 1024, 1024);
    if (front) S.drawCover(x, front, 0, 0, 1024, 1024);
    else { x.fillStyle = '#4a3aa8'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#fff'; x.font = '900 80px Arial'; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase(), 512, 330, 900); }
    x.fillStyle = 'rgba(255,255,255,.88)'; x.fillRect(0, 780, 1024, 110); x.fillStyle = '#3a2d8f'; x.font = '900 46px Arial'; x.textAlign = 'center'; x.fillText('NINTENDO GAMECUBE', 512, 850);
    return S.drawCD(1024, { labelImg: c });
  }
  const planes = sign => [[1, 0, 0, -LIDBOX.x0], [-1, 0, 0, LIDBOX.x1], [0, 0, 1, -LIDBOX.z0], [0, 0, -1, LIDBOX.z1], [0, 1, 0, -LIDBOX.y]].map(([a, b, c, d]) => new T.Plane(new T.Vector3(a * sign, b * sign, c * sign), d * sign));

  class GcDeck extends S.C3D.DiscDeck {
    constructor(o) {
      super(o); T = S.C3D.T; this.L = { x: 0, z: 6, r: 44, y: 80 }; this.CA = { x: 205, z: 30, ry: -0.1 }; this.caseW = 135; this.caseD = 190; this.discR = 40;
      this.lift = 1.0; this.camView = [40, 330, 520, 50, 30, 10]; this.discLabel = discLabel; this.caseArt = g => S.consoles.front(g, 540, 760);
      this.tips = { power: 'POWER', reset: 'RESET', open: 'OPEN', case: 'Take the disc out' };
    }
    async load() {
      T = S.C3D.T; this.r.localClippingEnabled = true;
      const m = await this.loadGlb('gamecube/console.glb'); let main = null;
      m.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (o.material) o.material.metalness = 0; if (o.name.replace(/_\d+$/, '') === 'mainunit') main = o; });
      this.g.add(m); m.updateMatrixWorld(true);
      // the lid: the top's square, cut out of the model and hung from a hinge along its back edge
      const hinge = this.lid = new T.Group(); hinge.position.set(0, LIDBOX.top, LIDBOX.z0); this.g.add(hinge); this.lidRest = hinge.matrix.clone();
      if (main) {
        main.material = main.material.clone(); main.material.clippingPlanes = planes(-1); main.material.clipIntersection = true; main.material.side = T.DoubleSide;
        const top = main.clone(); top.material = main.material.clone(); top.material.clipIntersection = false; this.lidPlanes = planes(1); top.material.clippingPlanes = this.lidPlanes.map(p => p.clone());
        hinge.attach(top); this.lidMesh = top;
        // its underside, and under it the well, the spindle
        const under = new T.Mesh(new T.BoxGeometry(LIDBOX.x1 - LIDBOX.x0 - 1, 1.2, LIDBOX.z1 - LIDBOX.z0 - 1), mat(0x2a2466, { roughness: 0.7 })); under.position.set(0, -2.6, (LIDBOX.z1 - LIDBOX.z0) / 2); hinge.add(under);
        this.add(new T.BoxGeometry(LIDBOX.x1 - LIDBOX.x0 - 2, 1, LIDBOX.z1 - LIDBOX.z0 - 2), mat(0x18181c), 0, this.L.y - 1, (LIDBOX.z0 + LIDBOX.z1) / 2);
        this.add(new T.CylinderGeometry(this.L.r + 2, this.L.r + 2, 0.6, 96), mat(0x232327), this.L.x, this.L.y - 0.4, this.L.z);
        this.add(new T.CylinderGeometry(5, 5, 3, 32), mat(0x6a6b72), this.L.x, this.L.y + 0.6, this.L.z);
      }
      // the power light at the front, orange when on
      this.led.geometry = new T.BoxGeometry(14, 1, 2.5); this.led.position.set(0, LIDBOX.top - 0.2, 60); this.led.material = mat(0x3a2a10);
      this.ledGlow.color.setHex(0xff9a30); this.ledGlow.position.set(0, LIDBOX.top + 4, 64);
      this.btns = new T.Group(); this.power = this.open = this.reset = this.btns; this.dirty = true;
    }
    // the lid's clipping planes go round with it
    syncLid() {
      if (!this.lidMesh) return; this.lid.updateMatrixWorld(true);
      const M = this.lid.matrixWorld.clone().multiply(this.lidRest.clone().invert());
      this.lidMesh.material.clippingPlanes = this.lidPlanes.map(p => p.clone().applyMatrix4(M));
    }
    lidTo(open) { this.lidOpen = open; return this.anim(open ? 0.55 : 0.4, k => { const e = 1 - Math.pow(1 - k, 2), a = open ? e : 1 - e; this.lid.rotation.x = -1.25 * a; this.syncLid(); }); }
    // OPEN on the top at the back left, RESET at the front left, POWER at the front right
    actAt(p) {
      if (p.y < LIDBOX.top - 4) return null; const near = (x, z, r) => Math.hypot(p.x - x, p.z - z) <= r;
      if (near(-47, -30, 10)) return 'open'; if (near(-50, 58, 10)) return 'reset'; if (near(52, 60, 11)) return 'power';
      return null;
    }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      this.led.material.color.setHex(on ? 0xffb050 : 0x3a2a10); this.led.material.emissive = new T.Color(on ? 0xff8a10 : 0); this.ledGlow.intensity = on ? 0.6 : 0; this.dirty = true;
    }
  }
  S.GcDeck = GcDeck;
  (S.DECKS = S.DECKS || {}).gamecube = { deck: GcDeck };
})();
