// The Nintendo Entertainment System (front loader, 1985) in 3D, in millimetres: the CAD model in assets/consoles/models/nes
// (console.glb, meshed part by part from its STEP file - top and bottom shells, the door, the black strip, the controller-port
// plate, POWER, RESET, the red light, its printing and the A/V jacks), coloured from its own rendering and the photos in
// docs/reference/consoles/nes. The cartridge is the NES cart model (cart.stl), with the game's label on its front.
//
// As on the real one: the door lifts, the cartridge slides in label up and is pressed down, the door shuts; POWER lights the
// red light, RESET restarts the track; clicking the door (or the console's front) takes the cartridge out again.
(() => {
  const S = window.S;
  const { Deck3D, mat, T: T0 } = S.C3D;
  let T = T0;
  const COL = { top: 0xbdbdb9, bottom: 0x2d2d2f, hatch: 0xb7b7b3, strip: 0x141416, ports: 0x121214, power: 0x2a2a2c, reset: 0x2a2a2c, led: 0x3a0c0c,
    logo: 0xc4201b, labels: 0xc4201b, portnum: 0xc4201b, 'jack-white': 0xe6e6e2, 'jack-yellow': 0xe4bd1c, 'jack-red': 0xc42020 };
  // the model's own frame: x -215..35, y -25.6..64.7, z 0..200 (the front at z 200); it is moved so its middle is at x 0, z 0,
  // standing on the floor
  const OFF = [90, 25.6, -100];
  const AT = { hingeY: 64.4 + OFF[1], hingeZ: 160.5 + OFF[2], slotX: -111.5 + OFF[0], cartY: 50, cartZ: 22, drop: 15 };
  // the label: the right of the cartridge's front, from its top edge down about two thirds (measured off your photo of a US cart),
  // carried over the top edge onto the end (wrap, mm) as a real label is
  const CARTM = { label: { x0: -11.4, x1: 44, y0: -23.3, y1: 67.2, z: 8.5, wrap: 16.6 } };
  let cartGeo = null;
  async function loadCart() {
    if (cartGeo) return cartGeo;
    T = S.C3D.T; const buf = await window.api.conModel('nes/cart.stl'), u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = dv.getUint32(80, true);
    const pos = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let v = 0; v < 9; v++) pos[i * 9 + v] = dv.getFloat32(84 + i * 50 + 12 + v * 4, true);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.computeVertexNormals(); return (cartGeo = g);
  }
  // a US NES label: the cartridge picture from LaunchBox when there is one, else the box front, with the game's name in a black
  // band along the bottom
  // the part of a picture that isn't background (the colour of its corners), as [x, y, w, h]
  function subject(im) {
    const w = 160, h = Math.max(1, Math.round(160 * im.height / im.width)), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0, w, h);
    let d; try { d = x.getImageData(0, 0, w, h).data; } catch { return [0, 0, im.width, im.height]; }
    const px = i => [d[i], d[i + 1], d[i + 2], d[i + 3]], cs = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4].map(px);
    const bg = cs.reduce((a, b) => a.map((v, k) => v + b[k] / 4), [0, 0, 0, 0]), off = i => d[i + 3] < 40 ? false : bg[3] < 40 ? true : Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60;
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (off((y * w + xx) * 4)) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) return [0, 0, im.width, im.height];
    const k = im.width / w; return [x0 * k, y0 * k, (x1 - x0 + 1) * k, (y1 - y0 + 1) * k];
  }
  // a US NES label, drawn as front (bottom part of the canvas) and the strip that wraps over the top (top part): from the
  // cartridge picture (a photo of the whole cart: the label is cut out of it where it sits on a real one; or a scan of the label
  // itself, with the top strip when it has one), else the box front, else the game's name
  async function makeLabel(g, img) {
    const L = CARTM.label, px = 10, W = Math.round((L.x1 - L.x0) * px), HF = Math.round((L.y1 - L.y0) * px), HW = Math.round(L.wrap * px), H = HF + HW;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const wrapFromTop = () => { x.drawImage(c, 0, HW, W, 3, 0, 0, W, HW); x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, 0, W, HW); };   // no strip in the picture: the label's top edge carried on
    const cart = g.art && g.art.cart ? await img(g.art.cart) : null;
    if (cart) {
      const [sx, sy, sw, sh] = subject(cart), asp = sw / sh, fa = W / HF, fw = W / H;
      if (asp > 0.78 && asp < 1.12) {                    // the whole cartridge: the label's place on it
        x.drawImage(cart, sx + sw * 0.405, sy + sh * 0.006, sw * 0.449, sh * 0.668, 0, HW, W, HF); wrapFromTop(); c.wrap = HW / H; return c;
      }
      if (asp < fa * 0.93) {                             // a label scan with its top strip
        const k = W / sw, fh = HF / k, wh = Math.min(sh - fh, HW / k);
        x.drawImage(cart, sx, sy + sh - fh, sw, fh, 0, HW, W, HF); if (wh > 2) x.drawImage(cart, sx, sy + sh - fh - wh, sw, wh, 0, HW - wh * k, W, wh * k); if (wh * k < HW - 1) { x.drawImage(c, 0, HW - wh * k, W, 2, 0, 0, W, HW - wh * k); }
        c.wrap = HW / H; return c;
      }
      if (asp < fa * 1.25) { x.drawImage(cart, sx, sy, sw, sh, 0, HW, W, HF); wrapFromTop(); c.wrap = HW / H; return c; }   // the label alone
      void fw;
    }
    const front = g.art && g.art.front ? await img(g.art.front) : null;
    if (front) { const k = Math.max(W / front.width, HF / front.height); x.save(); x.beginPath(); x.rect(0, HW, W, HF); x.clip(); x.drawImage(front, (W - front.width * k) / 2, HW + (HF - front.height * k) * 0.3, front.width * k, front.height * k); x.restore(); wrapFromTop(); c.wrap = HW / H; return c; }
    x.save(); x.translate(0, HW);
    const gr = x.createLinearGradient(0, 0, 0, HF); gr.addColorStop(0, '#1d1d1f'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, W, HF);
    x.fillStyle = '#c4201b'; x.fillRect(0, HF * 0.06, W, HF * 0.012); x.fillRect(0, HF * 0.9, W, HF * 0.012);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `900 ${W * 0.11}px Arial`;
    const words = String(g.title).toUpperCase().split(/\s+/), lines = []; let cur = ''; for (const w of words) { const nx = (cur + ' ' + w).trim(); if (x.measureText(nx).width > W * 0.88 && cur) { lines.push(cur); cur = w; } else cur = nx; } lines.push(cur);
    lines.slice(0, 4).forEach((l, i) => x.fillText(l, W / 2, HF * 0.42 + (i - (Math.min(4, lines.length) - 1) / 2) * W * 0.13));
    x.font = `italic 700 ${W * 0.05}px Arial`; x.fillStyle = '#c4201b'; x.fillText('Nintendo', W / 2, HF * 0.86);
    x.restore(); x.fillStyle = '#111'; x.fillRect(0, 0, W, HW); x.fillStyle = '#fff'; x.font = `900 ${HW * 0.5}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(g.title).toUpperCase(), W / 2, HW / 2, W * 0.9);
    c.wrap = HW / H; return c;
  }

  // the triangles of a mesh lying inside a box (world space) taken out into a mesh of their own, with the same material
  function splitOver(o, box) {
    let g = o.geometry; if (g.index) g = g.toNonIndexed(); const P = g.attributes.position, N = g.attributes.normal, M = o.matrixWorld, v = new T.Vector3(), keep = [], take = [];
    for (let t = 0; t < P.count; t += 3) { v.set(0, 0, 0); for (let k = 0; k < 3; k++) v.add(new T.Vector3().fromBufferAttribute(P, t + k).applyMatrix4(M)); v.multiplyScalar(1 / 3); (box.containsPoint(v) ? take : keep).push(t); }
    if (!take.length) return null;
    const build = list => { const b = new T.BufferGeometry(), pa = new Float32Array(list.length * 9), na = N ? new Float32Array(list.length * 9) : null;
      list.forEach((t, i) => { for (let k = 0; k < 9; k++) { pa[i * 9 + k] = P.array[t * 3 + k]; if (na) na[i * 9 + k] = N.array[t * 3 + k]; } });
      b.setAttribute('position', new T.BufferAttribute(pa, 3)); if (na) b.setAttribute('normal', new T.BufferAttribute(na, 3)); else b.computeVertexNormals(); return b; };
    o.geometry = build(keep); const d = new T.Mesh(build(take), o.material); d.castShadow = d.receiveShadow = true; o.parent.add(d); d.position.copy(o.position); d.quaternion.copy(o.quaternion); d.scale.copy(o.scale); d.updateMatrixWorld(true); return d;
  }

  class NesDeck extends Deck3D {
    constructor(o) { super(o); this.lift = 0.55; this.cartIn = false; this.doorOpen = false; this.camView = [30, 250, 600, 0, 22, 8]; this.tips = { power: 'POWER', reset: 'RESET', door: 'Take the cartridge out', cart: 'Take the cartridge out' }; }
    async load() {
      T = S.C3D.T; this.cartGeo = await loadCart();
      const m = await this.loadGlb('nes/console.glb'), parts = {};
      m.traverse(o => {
        if (!o.isMesh) return; const n = o.name.replace(/_\d+$/, ''); parts[n] = o;
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.geometry.deleteAttribute('color');
        o.material = mat(COL[n] !== undefined ? COL[n] : 0x888888, { roughness: /jack|led/.test(n) ? 0.35 : n === 'bottom' || n === 'strip' || n === 'ports' ? 0.55 : 0.6 });
        o.castShadow = o.receiveShadow = true;
      });
      m.position.set(...OFF); this.g.add(m); this.model = m; m.updateMatrixWorld(true);
      // the door turns on its back edge; POWER and RESET push in; the light glows when on
      const hinge = new T.Group(); hinge.position.set(0, AT.hingeY, AT.hingeZ); this.g.add(hinge); if (parts.hatch) {
        // the red printing on the door is part of the model's print meshes: the triangles over the door go with it
        const hb = new T.Box3().setFromObject(parts.hatch); hb.min.y -= 1; hb.max.y += 2;
        for (const n of ['logo', 'labels']) { const o = parts[n]; if (o) { const d = splitOver(o, hb); if (d) { d.userData.act = 'door'; hinge.attach(d); } } }
        hinge.attach(parts.hatch); parts.hatch.userData.act = 'door';
      } this.hinge = hinge;
      for (const n of ['power', 'reset']) if (parts[n]) { const p = new T.Group(); this.g.add(p); p.attach(parts[n]); parts[n].userData.act = n; this[n + 'Pivot'] = p; }
      this.led = parts.led; if (this.led) this.led.material = mat(0x3a0c0c, { emissive: 0x000000, roughness: 0.3 });
      this.ledGlow = new T.PointLight(0xff2a1a, 0, 50); this.ledGlow.position.set(-180 + OFF[0] + 1.4, OFF[1] - 1, 200 + OFF[2] + 6); this.g.add(this.ledGlow);
      this.dirty = true;
    }
    // anywhere on the console's front below the door: the cartridge out (as the door's own click)
    actAt(p) { return this.cartIn && p.z > 90 && p.y > 20 && Math.abs(p.x - AT.slotX) < 75 ? 'door' : null; }
    setCart(labelCanvas) {
      if (this.cart) { this.g.remove(this.cart); this.cart = null; }
      if (!labelCanvas || !this.cartGeo) return;
      const L = CARTM.label, outer = new T.Group(), inner = new T.Group();
      const body = new T.Mesh(this.cartGeo, mat(0x8f9094, { roughness: 0.6, side: T.DoubleSide })); body.castShadow = body.receiveShadow = true;
      const tex = new T.CanvasTexture(labelCanvas); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
      // the front, and the strip over the top edge (the canvas's top part, when it has one)
      const wf = labelCanvas.wrap || 0, mt = () => new T.MeshStandardMaterial({ map: tex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 });
      const fg = new T.PlaneGeometry(L.x1 - L.x0, L.y1 - L.y0), uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (1 - wf)); uv.needsUpdate = true;
      const lab = new T.Mesh(fg, mt()); lab.position.set((L.x0 + L.x1) / 2, (L.y0 + L.y1) / 2, L.z + 0.05); inner.add(lab);
      if (wf) {
        const tg = new T.PlaneGeometry(L.x1 - L.x0, L.z * 2 * 0.97), tu = tg.attributes.uv; for (let i = 0; i < tu.count; i++) tu.setY(i, 1 - wf + tu.getY(i) * wf); tu.needsUpdate = true;
        const top = new T.Mesh(tg, mt()); top.rotation.x = -Math.PI / 2; top.position.set((L.x0 + L.x1) / 2, L.y1 + 0.08, 0); inner.add(top);
      }
      inner.add(body); inner.rotation.x = -Math.PI / 2;          // lying flat, label up
      outer.add(inner); outer.rotation.y = Math.PI;                    // connector toward the back
      outer.userData.act = 'cart'; outer.position.set(AT.slotX, AT.cartY, AT.cartZ + 170); outer.visible = false; this.g.add(outer); this.cart = outer; this.dirty = true;
    }
    async door(open) {
      if (open === this.doorOpen || !this.hinge) return; this.doorOpen = open; const h = this.hinge;
      await this.anim(open ? 0.35 : 0.3, k => { const e = open ? 1 - Math.pow(1 - k, 2) : k * k; h.rotation.x = -1.32 * (open ? e : 1 - e); });
    }
    // where the cartridge starts its way in (for the box: it is brought here)
    box_entry() { return new S.C3D.T.Vector3(AT.slotX, AT.cartY + AT.drop, AT.cartZ + 170); }
    async insert() {
      const c = this.cart; if (!c) return;
      await this.door(true); c.visible = true; this.cartIn = true;
      const z0 = AT.cartZ + 170, y0 = AT.cartY + AT.drop;
      await this.anim(0.75, k => { const e = 1 - Math.pow(1 - k, 3); c.position.z = z0 + (AT.cartZ - z0) * e; c.position.y = y0; });
      await this.anim(0.22, k => { c.position.y = y0 - AT.drop * k; });          // pressed down into the connector
      await this.door(false);
    }
    async ejectCart() {
      const c = this.cart; if (!c || !this.cartIn) return;
      await this.door(true);
      const y0 = AT.cartY, z1 = AT.cartZ + 190;
      await this.anim(0.2, k => { c.position.y = y0 + AT.drop * k; });            // it springs up
      await this.anim(0.6, k => { c.position.z = AT.cartZ + (z1 - AT.cartZ) * k * k; });
      c.visible = false; this.cartIn = false; await this.door(false);
    }
    async setPower(on) {
      if (on === this.powerOn) return; this.powerOn = on;
      await this.press(this.powerPivot);
      if (this.led) { this.led.material.emissive.setHex(on ? 0xff1a0c : 0); this.led.material.color.setHex(on ? 0xff4a3a : 0x3a0c0c); }
      this.ledGlow.intensity = on ? 0.55 : 0; this.dirty = true;
    }
    async press(p) { if (!p) return; await this.anim(0.08, k => { p.position.z = -2.8 * k; }); await this.anim(0.12, k => { p.position.z = -2.8 * (1 - k); }); }
    async pressReset() { await this.press(this.resetPivot); }
  }
  S.NesDeck = NesDeck; S.nesLabel = makeLabel;
  (S.DECKS = S.DECKS || {}).nes = { deck: NesDeck, label: makeLabel };
})();
