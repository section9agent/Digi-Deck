// Loads a TV model into a three.js group: .glb, .obj (+ its .mtl's diffuse map) or a set of .stl parts (each its own colour).
// Shared by survey.html and render.html.
window.loadModel = async (cfg) => {
  const g = new THREE.Group();
  if (cfg.type === 'glb') { const s = await new Promise((res, rej) => new THREE.GLTFLoader().load(cfg.file, x => res(x.scene), null, rej)); g.add(s); }
  else if (cfg.type === 'obj') {
    const txt = await (await fetch(cfg.file)).text(), V = [], VT = [], VN = [], groups = {}; let cur = 'default';
    const mtl = {}; if (cfg.mtl) { let m = null; for (const l of (await (await fetch(cfg.mtl)).text()).split('\n')) { const p = l.trim().split(/\s+/); if (p[0] === 'newmtl') m = mtl[p[1]] = {}; else if (m && p[0] === 'map_Kd') m.map = p.slice(1).join(' '); else if (m && p[0] === 'Kd') m.kd = p.slice(1, 4).map(Number); } }
    for (const l of txt.split('\n')) { const p = l.trim().split(/\s+/);
      if (p[0] === 'v') V.push(p.slice(1, 4).map(Number)); else if (p[0] === 'vt') VT.push(p.slice(1, 3).map(Number)); else if (p[0] === 'vn') VN.push(p.slice(1, 4).map(Number));
      else if (p[0] === 'usemtl') cur = p[1];
      else if (p[0] === 'f') { const f = p.slice(1).map(s => s.split('/').map(n => n ? (+n < 0 ? NaN : +n - 1) : -1)), a = (groups[cur] = groups[cur] || []); for (let i = 1; i < f.length - 1; i++) a.push(f[0], f[i], f[i + 1]); } }
    const base = cfg.file.slice(0, cfg.file.lastIndexOf('/') + 1);
    for (const [name, fs] of Object.entries(groups)) {
      const pos = [], uv = []; for (const f of fs) { pos.push(...V[f[0]]); uv.push(...(f[1] >= 0 && VT[f[1]] ? VT[f[1]] : [0, 0])); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
      const mm = mtl[name] || {}, mat = new THREE.MeshStandardMaterial({ color: mm.map ? 0xffffff : new THREE.Color(...(mm.kd || [0.7, 0.7, 0.7])), roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
      if (mm.map) { const t = await new Promise(res => new THREE.TextureLoader().load(base + (cfg.maps && cfg.maps[name] || mm.map), res, null, () => res(null))); if (t) { t.encoding = THREE.sRGBEncoding; t.flipY = true; mat.map = t; } }
      const mesh = new THREE.Mesh(geo, mat); mesh.name = name; mat.name = name; g.add(mesh);
    }
  } else if (cfg.type === 'stl') {
    for (const [part, col] of Object.entries(cfg.parts)) {
      const b = await (await fetch(cfg.dir + part + '.stl')).arrayBuffer(), dv = new DataView(b), n = dv.getUint32(80, true), pos = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) pos[i * 9 + k] = dv.getFloat32(84 + i * 50 + 12 + k * 4, true);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.computeVertexNormals();
      const c = Array.isArray(col) ? col : [col, 0.6, 0.05];
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c[0], roughness: c[1], metalness: c[2], side: THREE.DoubleSide })); mesh.name = part; mesh.material.name = part; g.add(mesh);
    }
  }
  if (cfg.rot) g.rotation.set(...cfg.rot);
  const outer = new THREE.Group(); outer.add(g); outer.updateMatrixWorld(true); return outer;
};
