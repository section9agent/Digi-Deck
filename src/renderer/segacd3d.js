// The Sega CD Model 2 (1993) with the Genesis Model 2 on its tray, in front of the TV, in millimetres. The body is the user's
// model (segacd/segacd2.glb: base, tray, CD unit, front band, OPEN button), scaled to the service manual's 396 x 220 mm, its
// tray widened so the Genesis 2 fits, coloured like the Genesis 2. Its lid and well were rough, so both are built here from
// the user's photos, to the opening measured off the model: the lid (hinged at the back, the SEGA CD logo, COMPACT disc
// and the oval grip on top; the disc clamp and ribs under it) and the well (its floor, the spindle, the laser's slot and
// lens, the "NEVER TOUCH THE LENS" label, the lid switch). The Genesis comes from segacd/genesis2.glb. The games come in the
// long jewel case, which comes in beside it and opens like a CD case, as on the Saturn (this deck builds on the PlayStation's).
(() => {
  const S = window.S;
  const BLACK = 0x0f0f0f;

  // the disc: LaunchBox's disc picture, or the box front on silver with the SEGA CD logo
  async function discLabel(g, img) {
    const disc = g.art && g.art.disc ? await img(g.art.disc) : null;
    if (disc) return S.drawCD(1024, { labelImg: disc });
    const front = g.art && g.art.front ? await img(g.art.front) : null, c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
    x.fillStyle = '#d8dade'; x.fillRect(0, 0, 1024, 1024);
    if (front) { x.save(); x.beginPath(); x.rect(0, 0, 1024, 600); x.clip(); S.drawCover(x, front, 0, 0, 1024, 600); x.restore(); }
    else { x.fillStyle = '#222'; x.font = '900 70px Arial'; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase().slice(0, 22), 512, 330, 760); }
    const logo = await img('../../assets/consoles/logos/segacd.png');
    if (logo) { const k = Math.min(520 / logo.width, 150 / logo.height); x.drawImage(logo, 512 - logo.width * k / 2, 700, logo.width * k, logo.height * k); }
    return S.drawCD(1024, { labelImg: c });
  }
  async function caseArt(g, img) {
    const front = g.art && g.art.front ? await img(g.art.front) : null, c = document.createElement('canvas'); c.width = 580; c.height = 828; const x = c.getContext('2d');
    if (front) S.drawCover(x, front, 0, 0, c.width, c.height);
    else { x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = '900 46px Arial'; x.textAlign = 'center'; x.fillText(String(g.title).toUpperCase(), c.width / 2, c.height / 2, c.width * 0.9); }
    return c;
  }

  const Base = S.C3D.DiscDeck;
  // The opening the lid closes over, measured off the model (mm, in segacd2.glb's own frame: x 0 where the tray meets the CD
  // unit, y 0 on the table, z 0 mid-depth): straight on the left and back, a small round corner at the front left and the long
  // sweep at the front right. RIM: the top of the body round it.
  const OP = { x0: 35.5, x1: 159.1, z0: -96, z1: 65.5, r: [5.5, 5.5, 75.8, 36.1] }, RIM = 69.9;
  const OFF = -14;                    // the whole set moved so it stays centred where it was in front of the TV
  const DISC = { x: 97.3, z: -10 };   // the disc's centre: as far back and left as the sweep at the front right allows
  // the outline as points (x, z) going round: back-left, back-right, front-right, front-left corners; grown outward by g
  function outline(o, g = 0, n = 14) {
    const x0 = o.x0 - g, x1 = o.x1 + g, z0 = o.z0 - g, z1 = o.z1 + g, [bl, br, fr, fl] = o.r.map(r => Math.max(0.01, r + g)), pts = [];
    const arc = (cx, cz, r, a0, a1, k) => { for (let i = 0; i <= k; i++) { const a = a0 + (a1 - a0) * i / k; pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } };
    arc(x0 + bl, z0 + bl, bl, Math.PI, 1.5 * Math.PI, n); arc(x1 - br, z0 + br, br, 1.5 * Math.PI, 2 * Math.PI, n);
    arc(x1 - fr, z1 - fr, fr, 0, 0.5 * Math.PI, n * 3); arc(x0 + fl, z1 - fl, fl, 0.5 * Math.PI, Math.PI, n * 2);
    return pts;
  }

  class SegaCdDeck extends Base {
    constructor(o) {
      super(o); this.camView = [40, 400, 600, 20, 24, 4]; this.lift = 0.9;
      this.tips = { power: 'POWER', open: 'OPEN', case: 'Take the disc out' };
      this.discLabel = discLabel; this.caseArt = (g, img) => S.consoles && S.consoles.front ? S.consoles.front(g, 580, 828) : caseArt(g, img);     // (the case as on the shelf)
    }
    build() {
      this.caseW = 145; this.caseD = 207; this.CA = { x: 280, z: 20, ry: -0.08 }; this.longJewel = true;
      super.build();
    }
    // the lid opens to about 75 degrees, as in the photos
    lidTo(open) { this.lidOpen = open; return this.anim(open ? 0.6 : 0.45, k => { const e = 1 - Math.pow(1 - k, 2), a = open ? e : 1 - e; this.lid.rotation.x = -1.3 * a; }); }
    async load() {
      const { T, mat, rbox } = S.C3D;
      const u = new T.Group(); u.position.x = OFF; this.g.add(u);
      // the body's top surface (mm, measured off the model, smoothly filled across the opening): the lid, its ledge and the seam
      // follow it, so the lid lies flush with the body where its front slopes down
      let top = null; try { const b = await window.api.conModel('segacd/segacd2-top.json'); top = JSON.parse(new TextDecoder().decode(b instanceof Uint8Array ? b : new Uint8Array(b))); } catch {}
      const hAt = (x, z) => { if (!top) return RIM; const fx = Math.min(top.nx - 1.001, Math.max(0, (x - top.x0) / top.step)), fz = Math.min(top.nz - 1.001, Math.max(0, (z - top.z0) / top.step));
        const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, c = fz - j, H = (ii, jj) => top.h[jj * top.nx + ii];
        return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - c) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * c; };
      const shape = pts => { const sh = new T.Shape(); pts.forEach(([x, z], i) => i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)); sh.closePath(); return sh; };
      const flat = geo => { geo.rotateX(-Math.PI / 2); return geo; };              // (a shape drawn in x, -z lies flat, facing up)
      const mesh = (geo, m, parent = u, act) => { const o = new T.Mesh(geo, m); o.castShadow = o.receiveShadow = true; if (act) o.userData.act = act; parent.add(o); return o; };
      // a wall standing round an outline from y0 to y1 (seen from inside the well)
      const wall = (pts, y0, y1) => { const P = [], I = []; pts.forEach(([x, z], i) => P.push(x, y0, z, x, Array.isArray(y1) ? y1[i] : y1, z)); const n = pts.length;
        for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; I.push(a, b, a + 1, b, b + 1, a + 1); }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
      // the Genesis 2's own plastic (#0f0f0f, roughness 0.6), and the darker, duller plastic inside the well
      const body = mat(0x0f0f0f, { roughness: 0.6 }), inside = mat(0x0b0b0c, { roughness: 0.85, side: T.DoubleSide }), satin = mat(0x161618, { roughness: 0.45 });
      const steel = mat(0xa9acb2, { roughness: 0.32, metalness: 0.85 }), rubber = mat(0x070708, { roughness: 0.95 });

      // ---- the body (the user's model) and the Genesis 2 standing on its tray
      const m = await this.loadGlb('segacd/segacd2.glb');
      m.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.userData.act = 'power'; const mm = o.material; if (mm && mm.map) { mm.map.encoding = T.sRGBEncoding; mm.metalness = 0; mm.roughness = 0.6; mm.needsUpdate = true; } });
      u.add(m);
      const gen = await this.loadGlb('segacd/genesis2.glb');
      gen.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.userData.act = 'power'; if (o.material && o.material.map) { o.material.map.encoding = T.sRGBEncoding; o.material.needsUpdate = true; } });
      gen.position.set(15.5 - 110.9, 33.6, 0); u.add(gen);          // (right up against the CD unit's wall, its left side in line with the base's end)
      // where the model had four stray bumps on its front, the plain wall (the low front, then the upper body set back)
      mesh(rbox(74, 13, 12, 1), body).position.set(78.5, 38.5, 104.3);
      { const p = mesh(rbox(74, 11, 6, 1.5), body); p.position.set(78.5, 48.6, 100.8); p.rotation.x = -0.42; }
      // the strip behind the lid, along the back of the CD unit (the model's was part of its lid): the back wall up to the rim,
      // the hinge's housing, and the vents along its top
      const back = shape(outline({ x0: 15.6, x1: 169.4, z0: -103.4, z1: -80, r: [14, 15, 0.01, 0.01] }, 0, 8));
      back.holes.push(new T.Path(shape(outline(OP, 0.6, 8)).getPoints()));
      { const g = new T.ExtrudeGeometry(back, { depth: RIM - 38 - 3, bevelEnabled: true, bevelThickness: 1.5, bevelSize: 1.5, bevelSegments: 3, curveSegments: 8 }); flat(g); g.translate(0, 38 + 1.5, 0); mesh(g, body, u, 'power'); }
      for (let x = OP.x0 + 4; x <= OP.x1 - 4; x += 2.6) mesh(new T.BoxGeometry(1.1, 0.5, 3.2), rubber).position.set(x, RIM + 0.05, -101.2);

      // ---- the well: a ledge round the top for the lid to sit on, the walls straight down, the floor
      const pIn = outline(OP, 0), pOut = outline(OP, 4.4), yOut = pOut.map(([x, z]) => hAt(x, z) - 1.6), yIn = yOut.map(y => Math.min(RIM - 2.4, y - 0.4));
      { const P = [], I = [], n = pIn.length; pIn.forEach(([x, z], i) => P.push(x, yIn[i], z, pOut[i][0], yOut[i], pOut[i][1]));
        for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; I.push(a, b, a + 1, b, b + 1, a + 1); }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); mesh(g, mat(0x0f0f0f, { roughness: 0.6, side: T.DoubleSide })); }
      const FLOOR = RIM - 22;
      mesh(wall(pIn, FLOOR, yIn), inside);
      mesh(flat(new T.ShapeGeometry(shape(outline(OP, 0)), 24)), inside).position.y = FLOOR;
      // round the disc: a shallow ring in the floor, the size of a CD
      const L = this.L = { x: DISC.x + OFF, z: DISC.z, r: 62, y: FLOOR + 4.2 };
      { const ring = new T.Mesh(new T.RingGeometry(58, 61.5, 128), mat(0x141416, { roughness: 0.7 })); ring.rotation.x = -Math.PI / 2; ring.position.set(DISC.x, FLOOR + 0.05, DISC.z); u.add(ring); }
      // the spindle: the turntable (black, with its steel ring) and the hub that holds the disc, with its three little catches
      mesh(new T.CylinderGeometry(15, 16, 3.2, 64), satin).position.set(DISC.x, FLOOR + 1.6, DISC.z);
      { const r = new T.Mesh(new T.TorusGeometry(13.2, 0.9, 10, 64), steel); r.rotation.x = Math.PI / 2; r.position.set(DISC.x, FLOOR + 3.3, DISC.z); u.add(r); }
      mesh(new T.CylinderGeometry(7.4, 7.6, 6, 48), mat(0x1b1b1e, { roughness: 0.3 })).position.set(DISC.x, FLOOR + 4.2, DISC.z);
      mesh(new T.CylinderGeometry(3, 3, 0.6, 32), steel).position.set(DISC.x, FLOOR + 7.3, DISC.z);
      for (let k = 0; k < 3; k++) { const a = k * 2.094, c = mesh(new T.BoxGeometry(2.2, 1.4, 1.6), mat(0x2a2a2e)); c.position.set(DISC.x + 7.4 * Math.cos(a), FLOOR + 5.6, DISC.z + 7.4 * Math.sin(a)); c.rotation.y = -a; }
      // the laser: its slot running back from the turntable, the sled in it and the lens (a small dark-blue glass dome)
      mesh(new T.BoxGeometry(17, 0.4, 44), mat(0x050506, { roughness: 1 })).position.set(DISC.x, FLOOR + 0.25, DISC.z - 40);
      mesh(rbox(13, 3, 16, 1), mat(0x232326, { roughness: 0.5 })).position.set(DISC.x, FLOOR + 0.6, DISC.z - 34);
      { const lens = new T.Mesh(new T.SphereGeometry(2.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0x1a2a55, roughness: 0.08, metalness: 0.3, emissive: 0x050a20 }));
        lens.position.set(DISC.x, FLOOR + 2.1, DISC.z - 34); u.add(lens);
        const rim = mesh(new T.TorusGeometry(2.6, 0.5, 8, 32), steel); rim.rotation.x = Math.PI / 2; rim.position.set(DISC.x, FLOOR + 2.15, DISC.z - 34); }
      // the lid switch: the little slot at the back right that tells it the lid is shut
      mesh(new T.BoxGeometry(5, 7, 3), rubber).position.set(OP.x1 - 14, RIM - 6, OP.z0 + 1.2);

      // ---- printing: drawn sharp at 20 px per mm, on flat panels just above the surface
      const print = (w, h, draw, parent, x, y, z, rx = -Math.PI / 2, px = 20) => {
        const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px); draw(c.getContext('2d'), c.width, c.height);
        const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = this.r ? this.r.capabilities.getMaxAnisotropy() : 8;
        const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.55, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
        p.rotation.x = rx; p.position.set(x, y, z); parent.add(p); return p; };
      // the label in front of the turntable
      print(30, 9, (x, W, H) => { x.fillStyle = '#e8e6df'; x.fillRect(0, 0, W, H); x.fillStyle = '#c8161d'; x.fillRect(W * 0.03, H * 0.1, W * 0.94, H * 0.36);
        x.fillStyle = '#fff'; x.font = `900 ${H * 0.26}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CAUTION', W / 2, H * 0.29);
        x.fillStyle = '#111'; x.font = `700 ${H * 0.22}px Arial`; x.fillText('NEVER TOUCH THE LENS', W / 2, H * 0.62); x.font = `${H * 0.14}px Arial`; x.fillText('LASER RADIATION WHEN OPEN', W / 2, H * 0.86); },
        u, DISC.x, FLOOR + 0.08, DISC.z + 25);

      // ---- the lid, hinged along its back edge: closed, it lies on the ledge, its top just proud of the body
      const LZ0 = OP.z0 - 3, LY = RIM + 0.4;                           // the hinge line (the lid's back edge, at its middle)
      const lid = this.lid = new T.Group(); lid.position.set(OFF, LY, LZ0); this.g.add(lid);
      const lo = outline(OP, 1.2).map(([x, z]) => [x, z - LZ0]);       // the lid's outline, in its own frame
      { const g = new T.ExtrudeGeometry(shape(lo), { depth: 2.6, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1.2, bevelSegments: 4, curveSegments: 24 }); flat(g); g.translate(0, -2.4, 0); mesh(g, body, lid, 'open'); }
      // under it (photos): a skirt round the edge, the stiffening ribs, the raised ring and the clamp that holds the disc down
      const ux = DISC.x, uz = DISC.z - LZ0, UY = -3.7;
      mesh(wall(outline(OP, 0.8).map(([x, z]) => [x, z - LZ0]), UY - 2.2, UY), mat(0x0f0f0f, { roughness: 0.6, side: T.DoubleSide }), lid);
      for (const [w, d, x, z] of [[96, 1.4, ux, uz - 44], [96, 1.4, ux, uz + 44], [1.4, 70, ux - 46, uz], [1.4, 70, ux + 46, uz]]) mesh(new T.BoxGeometry(w, 2, d), satin, lid).position.set(x, UY - 1, z);
      { const r = mesh(new T.TorusGeometry(30, 1.1, 10, 96), satin, lid); r.rotation.x = Math.PI / 2; r.position.set(ux, UY - 0.9, uz); }
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, b = mesh(new T.BoxGeometry(12, 1.6, 1.2), satin, lid); b.position.set(ux + 23 * Math.cos(a), UY - 0.8, uz + 23 * Math.sin(a)); b.rotation.y = -a; }
      mesh(new T.CylinderGeometry(17, 17, 3, 64), mat(0x1c1c1f, { roughness: 0.45 }), lid).position.set(ux, UY - 1.5, uz);
      mesh(new T.CylinderGeometry(9, 9, 1.2, 48), mat(0x2a2a2e, { roughness: 0.35 }), lid).position.set(ux, UY - 3.4, uz);
      mesh(new T.CylinderGeometry(4, 4, 0.8, 32), steel, lid).position.set(ux, UY - 4.1, uz);
      // its two hinge arms at the back corners
      for (const x of [OP.x0 + 10, OP.x1 - 10]) mesh(rbox(8, 7, 6, 1.5), satin, lid).position.set(x, -4, 1);
      // on top: the oval grip at the front right (a shallow dish with its four ridges)
      const TOP = 1.4;                                                  // the lid's top, above the hinge line
      { const ov = mesh(new T.CylinderGeometry(1, 1, 0.6, 64), mat(0x161618, { roughness: 0.32 }), lid, 'open'); ov.scale.set(15, 1, 6.5); ov.rotation.y = 0.5; ov.position.set(OP.x1 - 33, TOP - 0.15, OP.z1 - 26 - LZ0);
        for (let k = 0; k < 4; k++) { const d = mesh(new T.CapsuleGeometry ? new T.CapsuleGeometry(0.55, 3.6, 4, 8) : new T.CylinderGeometry(0.6, 0.6, 4, 8), mat(0x2c2c30, { roughness: 0.4 }), lid); d.rotation.set(Math.PI / 2, 0, -0.5 + Math.PI / 2); d.position.set(OP.x1 - 39 + k * 4, TOP + 0.2, OP.z1 - 24 - LZ0 - k * 2.2); } }
      // the SEGA CD logo along the back, right of centre, in the lid's silver print; COMPACT disc on the left
      const logo = await new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = '../../assets/consoles/logos/segacd-print.png'; });
      if (logo) { const w = 58, h = w * logo.height / logo.width; print(w, h, (x, W, H) => { x.imageSmoothingQuality = 'high'; x.drawImage(logo, 0, 0, W, H); }, lid, OP.x1 - 14 - w / 2, TOP + 0.06, OP.z0 + 15 - LZ0, -Math.PI / 2, 40); }
      print(26, 11, (x, W, H) => { x.fillStyle = '#c9ccd2'; x.textBaseline = 'alphabetic'; x.font = `700 ${H * 0.19}px Arial`; x.fillText('COMPACT', W * 0.5, H * 0.3);
        x.font = `italic 900 ${H * 0.66}px "Arial Black", Arial`; x.fillText('disc', W * 0.06, H * 0.93); x.fillRect(W * 0.5, H * 0.34, W * 0.42, H * 0.03); }, lid, OP.x0 + 30, TOP + 0.06, 8 - LZ0);
      // the lid follows the body's surface: each part bent down by how far the body there is below the rim
      lid.updateMatrixWorld(true);
      lid.traverse(o => { if (!o.isMesh) return; o.updateMatrix(); const M = o.matrix, Mi = M.clone().invert(), pos = o.geometry.attributes.position, v = new T.Vector3();
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); v.y += hAt(v.x, v.z + LZ0) - RIM; v.applyMatrix4(Mi); pos.setXYZ(i, v.x, v.y, v.z); }
        pos.needsUpdate = true; o.geometry.computeVertexNormals(); o.geometry.computeBoundingSphere(); });
      // a fine dark seam round the lid, where it meets the body
      { const pts = outline(OP, 2.3).map(([x, z]) => new T.Vector3(x, hAt(x, z) - 0.4, z)); const seam = new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x000000 })); u.add(seam); }
      // the lip round the opening (photos: a raised, rounded edge the lid closes inside), which also tidies the body's edge there
      { const pts = outline(OP, 4.4).map(([x, z]) => new T.Vector3(x, hAt(x, z) - 0.9, z)); const curve = new T.CatmullRomCurve3(pts, true, 'centripetal');
        mesh(new T.TubeGeometry(curve, 420, 2.1, 10, true), body); }

      // ---- the front band: ACCESS and its light (on the slope, so the print is tilted with it)
      const slope = -Math.PI / 2 + 0.55;
      print(15, 3.4, (x, W, H) => { x.fillStyle = '#a4a7ad'; x.font = `700 ${H * 0.66}px Arial`; x.textBaseline = 'middle'; x.fillText('ACCESS', 0, H / 2); }, u, 64, 64.2, 80.2, slope);
      this.ledAt = [52 + OFF, 64.6, 79.2];
      if (this.led) { this.led.position.set(...this.ledAt); this.ledGlow.position.set(52 + OFF, 66.5, 81.5); }
      // OPEN: the button on the rounded front right corner is part of the body; this is what it answers to
      const ob = new T.Mesh(new T.BoxGeometry(12, 12, 22), new T.MeshBasicMaterial({ visible: false })); ob.position.set(166 + OFF, 57, 52); ob.userData.act = 'open'; this.g.add(ob); this.open = new T.Object3D();
      this.power = new T.Object3D(); this.reset = new T.Object3D(); this.g.add(this.power, this.reset, this.open);       // (power and reset are the Genesis's own)
      this.dirty = true;
    }
    actAt() { return null; }
  }
  S.SegaCdDeck = SegaCdDeck;
  (S.DECKS = S.DECKS || {}).segacd = { deck: SegaCdDeck };
})();
