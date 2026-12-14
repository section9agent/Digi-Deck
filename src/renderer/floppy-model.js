// The 3.5" disk from your 3D model (assets/consoles/models/floppy/disk.glb and assets/floppy/disk3d: "eksport.obj", one of its twelve disks, split into the body, the
// metal shutter and the write-protect slider; its textures 2048 px). The floppy deck and its shelf show the disk from above,
// flat, so the model is rendered once per colour - looking straight down on the label side, only its top half (so the head
// window is see-through, as the real one is, and the spinning media shows through it) - into two pictures at the deck's 10 px
// a millimetre: the shell (with the slider) and the shutter on its own, which the deck slides open. Both are turned round to
// the deck's way up: shutter edge at the top.
//
// Colours: black, blue, Amiga blue, green, dark green, grey and red are the model's own textures; any other colour is the grey
// one tinted. The label is drawn over the model's label afterwards (floppy-art.js), so the textures' printed labels never show.
(() => {
  const S = window.S;
  const Q = 10, W = 90, H = 94.28;
  const BASE = '../../assets/floppy/disk3d/';
  const TEX = { black: 'black', blue: 'blue', amiga: 'amiga', green: 'green', forest: 'forest', grey: 'grey', red: 'red' };
  let T, model = null, maps = {}, R = null, loading = null;
  const cache = new Map();
  const img = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('could not load ' + src)); i.src = src; });
  const tex = async (name, srgb = true) => {
    if (maps[name]) return maps[name];
    const t = new T.Texture(await img(BASE + name + '.jpg')); t.flipY = false; if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 4; t.needsUpdate = true;
    return (maps[name] = t);
  };
  function load() {
    if (loading) return loading;
    return (loading = (async () => {
      T = window.THREE; if (!T || !T.GLTFLoader) throw new Error('no 3D');
      const b0 = await window.api.conModel('floppy/disk.glb'), u8 = b0 instanceof Uint8Array ? b0 : new Uint8Array(b0), buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
      const gl = await new Promise((res, rej) => new T.GLTFLoader().parse(buf, '', res, rej));
      model = {}; gl.scene.traverse(o => { if (o.isMesh) model[o.name] = o; });
      await Promise.all(['grey', 'normal'].map(n => tex(n, n !== 'normal'))); await tex('rough', false);
      return true;
    })().catch(e => { console.warn('floppy model:', e.message); loading = null; model = null; throw e; }));
  }
  const toLinear = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  // a picture of part(s) of the disk from above, in the deck's way up; `mats`: mesh name -> material
  function shoot(mats) {
    if (!R) { R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.outputEncoding = T.sRGBEncoding; R.setPixelRatio(1); }
    const w = Math.round(W * Q), h = Math.round(H * Q); R.setSize(w, h, false); R.setClearColor(0x000000, 0);
    const sc = new T.Scene();
    sc.add(new T.HemisphereLight(0xffffff, 0x8890a0, 0.75));
    const key = new T.DirectionalLight(0xffffff, 0.85); key.position.set(40, -60, 90); sc.add(key);       // (top-left, once turned round)
    const fill = new T.DirectionalLight(0xffffff, 0.25); fill.position.set(-60, 40, 60); sc.add(fill);
    for (const [n, m] of Object.entries(mats)) if (model[n]) { const o = new T.Mesh(model[n].geometry, m); sc.add(o); }
    // straight down on the label side; only what is above the middle of the disk is drawn
    const cam = new T.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 50 - 1.75, 50 - 0.02); cam.position.set(0, 0, 50); cam.lookAt(0, 0, 0);
    R.render(sc, cam);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    x.translate(w, h); x.rotate(Math.PI); x.drawImage(R.domElement, 0, 0);          // turned round: the shutter edge at the top
    return c;
  }
  // the shell and shutter for a colour (an id from the deck's colour list, or #rrggbb)
  async function render(colorId, hex) {
    const k = colorId + '|' + hex; if (cache.has(k)) return cache.get(k);
    await load();
    const own = TEX[colorId], base = own ? await tex(own) : maps.grey;
    const body = new T.MeshStandardMaterial({ map: base, normalMap: maps.normal, roughnessMap: maps.rough, roughness: 1, metalness: 0 });
    if (!own && /^#[0-9a-f]{6}$/i.test(hex || '')) {
      // the grey texture's plastic is about 0.26 (linear): scaled so it comes out the colour asked for
      const n = parseInt(hex.slice(1), 16), k2 = 1 / 0.26; body.color.setRGB(toLinear(n >> 16) * k2, toLinear((n >> 8) & 255) * k2, toLinear(n & 255) * k2);
    }
    const metal = new T.MeshStandardMaterial({ map: maps.grey, normalMap: maps.normal, roughness: 0.38, metalness: 0.55 });
    const r = { shell: shoot({ body, protect: body }), q: Q };
    if (!cache.has('shutter')) cache.set('shutter', shoot({ shutter: metal }));
    r.shutter = cache.get('shutter');
    cache.set(k, r); return r;
  }
  // where things are on the model's disk, in the deck's millimetres (shutter edge at the top, label side up), measured off it
  const GEO = { label: { x: 8.6, y: 40.2, w: 72.2, h: 53.4 } };
  S.floppyModel = { load, render, GEO, Q, cached: (id, hex) => cache.get(id + '|' + hex) || null, anyCached: () => { for (const [k, v] of cache) if (k !== 'shutter') return v; return null; }, ready: () => !!model };
})();
