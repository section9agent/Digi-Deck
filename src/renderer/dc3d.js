// The Sega Dreamcast (1999) in 3D, in millimetres (190 wide, 196 deep, 78 high): the textured model in
// assets/consoles/models/dreamcast/console.glb (from its FBX and textures; its own disc left out, the game's disc used instead).
// Its game comes in a jewel case lying beside it, as on the PlayStation and in the CD player (DiscDeck, ps1_3d.js): the case
// opens, OPEN lifts the door, the disc goes onto the spindle - and the door stays up while it plays, so the disc is seen turning.
// POWER lights the orange light at the front.
(() => {
  const S = window.S;
  const { mat } = S.C3D;
  let T;
  const HINGE = { y: 76, z: -103 }, OPEN = -0.75, SHUT = 0.36;     // the door, measured off the model (which has it part open)

  async function discLabel(g, img) {
    const disc = g.art && g.art.disc ? await img(g.art.disc) : null;
    if (disc) return S.drawCD(1024, { labelImg: disc });
    const front = g.art && g.art.front ? await img(g.art.front) : null, c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
    x.fillStyle = '#f4f4f2'; x.fillRect(0, 0, 1024, 1024);
    if (front) S.drawCover(x, front, 0, 0, 1024, 1024);
    else { x.fillStyle = '#e8e8e6'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#222'; x.font = '900 76px Arial'; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase(), 512, 330, 880); }
    // the orange band with the swirl and the GD-ROM mark, as on the discs
    x.fillStyle = '#ef6c1a'; x.fillRect(0, 790, 1024, 96); x.fillStyle = '#fff'; x.font = '700 48px Arial'; x.textAlign = 'center'; x.fillText('Dreamcast', 512, 852);
    return S.drawCD(1024, { labelImg: c });
  }

  class DcDeck extends S.C3D.DiscDeck {
    constructor(o) {
      super(o); this.L = { x: 0, z: -10.8, r: 59, y: 65 }; this.CA = { x: 210, z: 40, ry: -0.1 }; this.lift = 1.0; this.camView = [40, 330, 560, 40, 30, 0];
      this.discLabel = discLabel; this.caseArt = g => S.cdCaseArt ? S.cdCaseArt(g.art.front || null, { title: g.title, artist: g.publisher || 'Dreamcast' }) : null;
      this.tips = { power: 'POWER', open: 'OPEN', case: 'Take the disc out' };
    }
    async load() {
      T = S.C3D.T; const m = await this.loadGlb('dreamcast/console.glb'); let door = null;
      m.traverse(o => {
        if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const n = o.name.replace(/_\d+$/, '');
        if (o.material) { o.material.metalness = 0; o.material.side = T.DoubleSide; if (o.material.map) o.material.map.encoding = T.sRGBEncoding; }     // (some of the shell's faces point inwards: drawn both sides, they're not holes)
        if (n === 'disc') o.visible = false; if (n === 'door') door = o;
        if (n === 'triange-on-front') this.ledPart = o;
      });
      this.g.add(m); m.updateMatrixWorld(true);
      const hinge = this.lid = new T.Group(); hinge.position.set(0, HINGE.y, HINGE.z); this.g.add(hinge); if (door) { hinge.attach(door); door.material.side = T.DoubleSide; }
      hinge.rotation.x = SHUT;
      // the model's two round buttons and the light are open rings: their tops, filled in (the light lights up when it's on)
      const cap = (c, n, r) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, 1.6, 40), mat(0xd9dad8, { roughness: 0.45 })); m.position.set(...c); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...n).normalize()); m.castShadow = true; this.g.add(m); return m; };
      cap([-70.2, 61.6, 67.7], [-0.16, 0.98, 0.08], 8.1); cap([69.9, 61.5, 67.6], [0.15, 0.99, 0.06], 8.4);
      const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute([-4.4, 65.3, 72.5, 0, 54.1, 83.3, 4.4, 65.3, 72.5], 3)); tg.computeVertexNormals();
      this.ledTri = new T.Mesh(tg, mat(0x6a4a2a, { roughness: 0.3, side: T.DoubleSide })); this.ledTri.position.set(0, 0.7, 0.7); this.g.add(this.ledTri);
      this.led.visible = false; this.ledGlow.color.setHex(0xff8a20); this.ledGlow.position.set(0, 66, 90);
      if (this.ledPart) this.ledPart.material = mat(0x6a4a2a, { roughness: 0.3 });
      this.btns = new T.Group(); this.power = this.open = this.reset = this.btns; this.dirty = true;
    }
    lidTo(open) { this.lidOpen = open; return this.anim(open ? 0.55 : 0.4, k => { const e = 1 - Math.pow(1 - k, 2), a = open ? e : 1 - e; this.lid.rotation.x = SHUT + (OPEN - SHUT) * a; }); }
    // OPEN on the left at the front, POWER on the right
    actAt(p) { if (p.y < 50 || p.z < 50) return null; return p.x < -55 ? 'open' : p.x > 55 ? 'power' : null; }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      for (const p of [this.ledPart, this.ledTri]) if (p) { p.material.color.setHex(on ? 0xffa040 : 0x6a4a2a); p.material.emissive = new T.Color(on ? 0xff7a10 : 0); }
      this.ledGlow.intensity = on ? 0.5 : 0; this.dirty = true;
    }
  }
  S.DcDeck = DcDeck;
  (S.DECKS = S.DECKS || {}).dreamcast = { deck: DcDeck };
})();
