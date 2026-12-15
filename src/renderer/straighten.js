// Straighten board photos: a photo of a real arcade board, taken at an angle on a table, made into a flat, square-on picture
// with its edge connector on the right (the way the player plugs boards in).
//
// Done with geometry only - the photo's own pixels are moved, nothing is redrawn - so chip markings, labels and traces stay
// exactly as they are:
//  1. find the board: the background colour is taken from the photo's border, everything that differs from it enough
//     (Otsu's threshold on the colour distance) is board; the biggest such patch, holes filled
//  2. its four corners: the corners of its outline (convex hull), read along the board's own axes (its tightest-fitting
//     rectangle), so a turned or tilted board still gets the right four
//  3. a perspective warp (homography) takes those four corners to a rectangle the size of the board
//  4. turned so the gold edge-connector fingers are on the right, when they can be seen
// Any photo can be put right by hand: drag the four corners, turn it, and see the result as you go.
(function () {
  const S = window.S = window.S || {};
  const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) { if (n.startsWith('on')) e.addEventListener(n.slice(2), v); else if (n === 'class') e.className = v; else if (v !== false && v != null) e.setAttribute(n, v === true ? '' : v); } for (const c of k.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
  // (read as data, like the crop tool, so its pixels can be read back from a canvas)
  const load = async src => { const data = /^data:/.test(src) ? src : await window.api.artData(src); return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not open the picture')); i.src = data; }); };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  // ---------------------------------------------------------------- finding the board
  function otsu(hist, n) {
    let sum = 0; for (let i = 0; i < hist.length; i++) sum += i * hist[i];
    let sb = 0, wb = 0, best = 0, t = 0;
    for (let i = 0; i < hist.length; i++) { wb += hist[i]; if (!wb) continue; const wf = n - wb; if (!wf) break; sb += i * hist[i]; const mb = sb / wb, mf = (sum - sb) / wf, v = wb * wf * (mb - mf) ** 2; if (v > best) { best = v; t = i; } }
    return t;
  }
  function hull(pts) {
    pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  // the board's four corners in the image, clockwise from top left: [[x, y] x4]; null when no board stands out
  function detect(im) {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, k = Math.min(1, 480 / Math.max(iw, ih));
    const w = Math.max(8, Math.round(iw * k)), h = Math.max(8, Math.round(ih * k)), c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
    // the background: the median colour of a band around the edge
    const band = Math.max(2, Math.round(Math.min(w, h) * 0.03)), rs = [], gs = [], bs = [];
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (y < band || y >= h - band || xx < band || xx >= w - band) { const i = (y * w + xx) * 4; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
    const med = a => a.sort((p, q) => p - q)[a.length >> 1], bg = [med(rs), med(gs), med(bs)];
    const dist = new Uint8Array(w * h), hist = new Array(256).fill(0);
    for (let i = 0; i < w * h; i++) { const v = Math.min(255, Math.round(Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]) / 1.7)); dist[i] = v; hist[v]++; }
    const t = Math.max(18, otsu(hist, w * h));
    let m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) m[i] = dist[i] > t ? 1 : 0;
    // close small gaps (3x3, twice): dilate then erode
    const morph = (src, grow) => { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { let v = grow ? 0 : 1; for (let dy = -1; dy <= 1 && v !== (grow ? 1 : 0); dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, x2 = xx + dx; const s = yy < 0 || yy >= h || x2 < 0 || x2 >= w ? 0 : src[yy * w + x2]; if (grow ? s : !s) { v = grow ? 1 : 0; break; } } o[y * w + xx] = v; } return o; };
    m = morph(morph(m, true), true); m = morph(morph(m, false), false);
    // the biggest patch
    const lab = new Int32Array(w * h).fill(-1); let best = -1, bestN = 0, id = 0; const q = new Int32Array(w * h);
    for (let s = 0; s < w * h; s++) {
      if (!m[s] || lab[s] >= 0) continue; let qh = 0, qt = 0, n = 0; q[qt++] = s; lab[s] = id;
      while (qh < qt) { const p = q[qh++]; n++; const py = (p / w) | 0, px = p - py * w; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const r = ny * w + nx; if (m[r] && lab[r] < 0) { lab[r] = id; q[qt++] = r; } } }
      if (n > bestN) { bestN = n; best = id; } id++;
    }
    const frac = bestN / (w * h);
    if (best < 0 || frac < 0.08) return null;                       // nothing stands out
    if (frac > 0.96) return [[0, 0], [iw, 0], [iw, ih], [0, ih]];     // the board already fills the photo
    // its outline's corners
    const pts = [];
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const p = y * w + xx; if (lab[p] !== best) continue; if (xx === 0 || y === 0 || xx === w - 1 || y === h - 1 || lab[p - 1] !== best || lab[p + 1] !== best || lab[p - w] !== best || lab[p + w] !== best) pts.push([xx + 0.5, y + 0.5]); }
    const H = hull(pts); if (H.length < 4) return null;
    // the board's axes: the angle of its tightest-fitting rectangle
    let bestA = 0, bestArea = Infinity;
    for (let i = 0; i < H.length; i++) {
      const [ax, ay] = H[i], [bx, by] = H[(i + 1) % H.length], a = Math.atan2(by - ay, bx - ax), ca = Math.cos(a), sa = Math.sin(a);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [px, py] of H) { const u = px * ca + py * sa, v = -px * sa + py * ca; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
      const ar = (x1 - x0) * (y1 - y0); if (ar < bestArea) { bestArea = ar; bestA = a; }
    }
    // keep the axes within 45 degrees of upright, so "top left" means what it says
    while (bestA > Math.PI / 4) bestA -= Math.PI / 2; while (bestA < -Math.PI / 4) bestA += Math.PI / 2;
    const ca = Math.cos(bestA), sa = Math.sin(bestA), dirs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const corners = dirs.map(([sx, sy]) => { let bp = null, bv = -Infinity; for (const [px, py] of H) { const u = px * ca + py * sa, v = -px * sa + py * ca, s = u * sx + v * sy; if (s > bv) { bv = s; bp = [px, py]; } } return bp; });
    return corners.map(([px, py]) => [px / k, py / k]);
  }

  // ---------------------------------------------------------------- the warp
  // the 3x3 homography taking points of one quad to the other (8 unknowns, solved by Gaussian elimination)
  function homography(from, to) {
    const A = [], B = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = from[i], [u, v] = to[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
    }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
      for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; B[r] -= f * B[c]; }
    }
    const h = B.map((b, i) => b / A[i][i]); return [...h, 1];
  }
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // the flattened board: corners (clockwise from top left) to a rectangle the board's size, then turned 'turns' quarter turns
  function warp(im, corners, { turns = 0, max = 2400 } = {}) {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    let W = (len(corners[0], corners[1]) + len(corners[3], corners[2])) / 2, H = (len(corners[0], corners[3]) + len(corners[1], corners[2])) / 2;
    const k = Math.min(1, max / Math.max(W, H)); W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
    const src = canvas(iw, ih), sx = src.getContext('2d', { willReadFrequently: true }); sx.drawImage(im, 0, 0);
    const sd = sx.getImageData(0, 0, iw, ih).data, out = canvas(W, H), ox = out.getContext('2d'), od = ox.createImageData(W, H), o = od.data;
    const m = homography([[0, 0], [W, 0], [W, H], [0, H]], corners);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x + 0.5, Y = y + 0.5, z = m[6] * X + m[7] * Y + m[8], u = (m[0] * X + m[1] * Y + m[2]) / z - 0.5, v = (m[3] * X + m[4] * Y + m[5]) / z - 0.5;
      const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0, i = (y * W + x) * 4;
      if (x0 < -1 || y0 < -1 || x0 >= iw || y0 >= ih) { o[i + 3] = 0; continue; }
      const px = (xx, yy) => (Math.min(ih - 1, Math.max(0, yy)) * iw + Math.min(iw - 1, Math.max(0, xx))) * 4;
      const a = px(x0, y0), b = px(x0 + 1, y0), c = px(x0, y0 + 1), d = px(x0 + 1, y0 + 1);
      for (let ch = 0; ch < 4; ch++) o[i + ch] = (sd[a + ch] * (1 - fx) + sd[b + ch] * fx) * (1 - fy) + (sd[c + ch] * (1 - fx) + sd[d + ch] * fx) * fy;
    }
    ox.putImageData(od, 0, 0);
    turns = ((turns % 4) + 4) % 4; if (!turns) return out;
    const r = turns % 2 ? canvas(H, W) : canvas(W, H), rx = r.getContext('2d');
    rx.translate(r.width / 2, r.height / 2); rx.rotate(turns * Math.PI / 2); rx.drawImage(out, -W / 2, -H / 2);
    return r;
  }
  // which way to turn it so the gold edge-connector fingers end up on the right: 0-3 quarter turns, or null when unsure
  function connectorTurns(flat) {
    const k = Math.min(1, 360 / Math.max(flat.width, flat.height)), w = Math.round(flat.width * k), h = Math.round(flat.height * k);
    const c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(flat, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
    const gold = i => { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0; if (s < 0.35 || mx < 0.42 || mx === mn) return 0; let hue = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; hue *= 60; if (hue < 0) hue += 360; return hue >= 28 && hue <= 58 ? 1 : 0; };
    const bw = Math.max(3, Math.round(Math.min(w, h) * 0.07)), score = [0, 0, 0, 0], area = [bw * h, bw * w, bw * h, bw * w];  // right, bottom, left, top
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const g = gold((y * w + xx) * 4); if (!g) continue;
      if (xx >= w - bw) score[0]++; if (y >= h - bw) score[1]++; if (xx < bw) score[2]++; if (y < bw) score[3]++;
    }
    const f = score.map((s, i) => s / area[i]), order = [0, 1, 2, 3].sort((a, b) => f[b] - f[a]);
    if (f[order[0]] < 0.06 || f[order[0]] < f[order[1]] * 1.6) return null;
    return [0, 3, 2, 1][order[0]];          // quarter turns (clockwise) that bring that edge to the right
  }
  async function auto(src) {
    const im = await load(src), corners = detect(im) || [[0, 0], [im.naturalWidth, 0], [im.naturalWidth, im.naturalHeight], [0, im.naturalHeight]];
    const flat = warp(im, corners, { max: 1200 }), t = connectorTurns(flat);
    return { im, corners, turns: t === null ? 0 : t, sure: t !== null };
  }

  // ---------------------------------------------------------------- by hand
  // the corner editor: resolves to { canvas, corners, turns } or null
  // opts.generic: any picture (a photo of a sleeve, a box, a label taken at an angle), from the other players' Adjust: called
  // Unwarp, and the result is not turned to put an edge connector on the right
  function editor(src, start = null, opts = {}) {
    return new Promise(async resolve => {
      let st; try { st = start || (opts.generic ? await (async () => { const im = await load(src); return { im, corners: detect(im) || [[0, 0], [im.naturalWidth, 0], [im.naturalWidth, im.naturalHeight], [0, im.naturalHeight]], turns: 0 }; })() : await auto(src)); } catch (e) { S.toast && S.toast(e.message); return resolve(null); }
      const im = st.im, iw = im.naturalWidth, ih = im.naturalHeight; let corners = st.corners.map(p => p.slice()), turns = st.turns;
      const grid = el('input', { type: 'checkbox', checked: true, onchange: () => preview() }), view = el('canvas', { class: 'st-view' }), prev = el('canvas', { class: 'st-prev' }), info = el('div', { class: 'note' });
      const ov = el('div', { class: 'crop-ov st-ov' });
      const done = r => { ov.remove(); window.removeEventListener('keydown', key, true); resolve(r); };
      const key = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); done(null); } };
      let scale = 1, ox = 0, oy = 0, drag = -1, timer = 0;
      const layout = () => {
        const r = view.getBoundingClientRect(), dpr = devicePixelRatio || 1; view.width = r.width * dpr; view.height = r.height * dpr;
        scale = Math.min(view.width / iw, view.height / ih) * 0.72;      // (room round the photo: a corner can go past its edge)
        ox = (view.width - iw * scale) / 2; oy = (view.height - ih * scale) / 2; draw();
      };
      const toV = ([x, y]) => [ox + x * scale, oy + y * scale];
      const draw = () => {
        const c = view.getContext('2d'); c.clearRect(0, 0, view.width, view.height); c.drawImage(im, ox, oy, iw * scale, ih * scale);
        const P = corners.map(toV);
        c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.rect(0, 0, view.width, view.height); c.moveTo(...P[0]); for (const p of P.slice(1).reverse()) c.lineTo(...p); c.closePath(); c.fill('evenodd');
        c.strokeStyle = '#4ad7ff'; c.lineWidth = 2 * (devicePixelRatio || 1); c.beginPath(); c.moveTo(...P[0]); for (const p of P.slice(1)) c.lineTo(...p); c.closePath(); c.stroke();
        // guides: each side carried on across the whole view, to lay along the board's own edge
        c.save(); c.setLineDash([6 * (devicePixelRatio || 1), 5 * (devicePixelRatio || 1)]); c.strokeStyle = 'rgba(255,210,74,.75)'; c.lineWidth = devicePixelRatio || 1;
        for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, E = (view.width + view.height) * 2; c.beginPath(); c.moveTo(a[0] - dx / L * E, a[1] - dy / L * E); c.lineTo(b[0] + dx / L * E, b[1] + dy / L * E); c.stroke(); }
        c.restore();
        const names = ['top left', 'top right', 'bottom right', 'bottom left'];
        P.forEach(([x, y], i) => { c.beginPath(); c.arc(x, y, 9 * (devicePixelRatio || 1), 0, Math.PI * 2); c.fillStyle = i === drag ? '#ffd24a' : '#4ad7ff'; c.fill(); c.strokeStyle = '#000'; c.stroke(); c.fillStyle = '#fff'; c.font = `${11 * (devicePixelRatio || 1)}px sans-serif`; c.fillText(names[i], x + 12, y - 10); });
      };
      const preview = () => {
        clearTimeout(timer); timer = setTimeout(() => {
          const f = warp(im, corners, { turns, max: 700 }); prev.width = f.width; prev.height = f.height; const pc = prev.getContext('2d'); pc.drawImage(f, 0, 0);
          if (grid.checked) { pc.strokeStyle = 'rgba(74,215,255,.6)'; pc.lineWidth = 1; pc.beginPath(); for (let i = 1; i < 8; i++) { pc.moveTo(f.width * i / 8, 0); pc.lineTo(f.width * i / 8, f.height); pc.moveTo(0, f.height * i / 8); pc.lineTo(f.width, f.height * i / 8); } pc.stroke(); }
          info.textContent = `${Math.round((len(corners[0], corners[1]) + len(corners[3], corners[2])) / 2)} × ${Math.round((len(corners[0], corners[3]) + len(corners[1], corners[2])) / 2)} px` + (turns ? ` · turned ${turns * 90}°` : '');
        }, 60);
      };
      const at = e => { const r = view.getBoundingClientRect(), dpr = devicePixelRatio || 1; return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; };
      view.addEventListener('pointerdown', e => { const [x, y] = at(e); let bi = -1, bd = 30 * (devicePixelRatio || 1); corners.map(toV).forEach(([px, py], i) => { const dd = Math.hypot(px - x, py - y); if (dd < bd) { bd = dd; bi = i; } }); if (bi >= 0) { drag = bi; view.setPointerCapture(e.pointerId); draw(); } });
      view.addEventListener('pointermove', e => { if (drag < 0) return; const [x, y] = at(e); corners[drag] = [Math.max(-iw * 0.4, Math.min(iw * 1.4, (x - ox) / scale)), Math.max(-ih * 0.4, Math.min(ih * 1.4, (y - oy) / scale))]; draw(); preview(); });
      view.addEventListener('pointerup', () => { drag = -1; draw(); preview(); });
      const btn = (t, f, title) => el('button', { onclick: f, title }, t);
      ov.append(el('div', { class: 'crop-box st-box' },
        el('h3', {}, opts.generic ? 'Unwarp the picture' : 'Straighten board photo'),
        el('div', { class: 'st-main' }, el('div', { class: 'st-l' }, view), el('div', { class: 'st-r' }, el('b', {}, 'Result'), prev, info)),
        opts.generic ? el('div', { class: 'note' }, 'Drag the four corners onto the corners of the cover, label or box in the photo (past the edge of the photo when a corner is cut off). The yellow lines carry each side on: lay them along its edges. It comes out flat and square-on; then adjust it as usual.') :
        el('div', { class: 'note' }, 'Drag the four corners onto the corners of the board - they can go past the edge of the photo when a corner is cut off. The yellow lines carry each side on: lay them along the board\'s edges. The result is the board flat and square-on; turn it so the edge connector (the gold fingers) is on the right.'),
        el('div', { class: 'crop-ctl' },
          btn(opts.generic ? 'Find the edges again' : 'Find the board again', async () => { const a = opts.generic ? { corners: detect(im) || corners, turns } : await auto(src); corners = a.corners; turns = a.turns; draw(); preview(); }),
          btn('Whole photo', () => { corners = [[0, 0], [iw, 0], [iw, ih], [0, ih]]; draw(); preview(); }, opts.generic ? 'Start again from the whole photo' : 'The photo is already cropped to the board: just turn it'),
          btn('⟲ Turn', () => { turns = (turns + 3) % 4; preview(); }), btn('⟳ Turn', () => { turns = (turns + 1) % 4; preview(); }),
          el('label', { class: 'note' }, grid, ' Grid on the result')),
        el('div', { class: 'crop-btns' }, btn('Cancel', () => done(null)), el('button', { class: 'primary', onclick: () => done({ canvas: warp(im, corners, { turns }), corners, turns }) }, 'Use this'))));
      document.body.append(ov); window.addEventListener('keydown', key, true);
      new ResizeObserver(layout).observe(view); layout(); preview();
    });
  }

  // ---------------------------------------------------------------- saving
  async function save(g, cv, corners, turns) {
    const data = cv.toDataURL('image/jpeg', 0.93);
    const file = await window.api.artSaveData(data, `${g.name}-pcb-straight`, 'arcade');
    const fix = corners ? { pcbCorners: corners.map(p => p.map(v => Math.round(v * 10) / 10)), pcbTurns: turns } : {};
    await window.api.arcadeUpdate(g.name, { art: { pcb: file }, pcbOrig: g.pcbOrig || g.art.pcb, ...fix }); Object.assign(g, fix);
    return file;
  }
  // one game, by hand (from Edit info)
  async function one(g) {
    const src = g.pcbOrig || g.art.pcb; if (!src) return null;
    // (going back in starts from the corners and turn last used, so they can be refined)
    let start = null; if (g.pcbOrig && Array.isArray(g.pcbCorners) && g.pcbCorners.length === 4) { try { start = { im: await load(src), corners: g.pcbCorners, turns: g.pcbTurns || 0 }; } catch {} }
    const r = await editor(src, start); if (!r) return null;
    return save(g, r.canvas, r.corners, r.turns);
  }
  // all the boards with a photo (ordinary and Sega Model 1/2/3): straightened automatically, then shown to check, fix or put back
  async function batch(games, { onDone } = {}) {
    const list = games.filter(g => /^(regular|model[123])$/.test(g.family) && (g.pcbOrig || g.art.pcb));
    if (!list.length) { S.toast && S.toast('No board photos to straighten - add a board photo pack in Settings > Arcade, or a photo in a game\'s Edit info.'); return; }
    const redo = el('input', { type: 'checkbox' }), grid = el('div', { class: 'st-grid' }), bar = el('div', { class: 'st-bar' }, el('i')), stat = el('div', { class: 'note' });
    let stop = false;
    const ov = el('div', { class: 'crop-ov st-ov' }), close = () => { stop = true; ov.remove(); onDone && onDone(); };
    const go = el('button', { class: 'primary' }, 'Straighten all');
    const tile = g => {
      const t = el('div', { class: 'st-tile' }, el('div', { class: 'st-img' }, el('img', { src: S.fileUrl(g.art.pcb) })), el('b', {}, g.title || g.name), el('small', { class: 'note' }, g.pcbOrig ? 'straightened' : 'original'));
      const fix = el('button', { onclick: async () => { const f = await one(g); if (f) { g.pcbOrig = g.pcbOrig || g.art.pcb; g.art.pcb = f; t.replaceWith(tile(g)); } } }, 'Adjust…');
      const back = g.pcbOrig ? el('button', { title: 'Put the original photo back', onclick: async () => { await window.api.arcadeUpdate(g.name, { art: { pcb: g.pcbOrig }, pcbOrig: null }); g.art.pcb = g.pcbOrig; g.pcbOrig = undefined; t.replaceWith(tile(g)); } }, 'Original') : null;
      t.append(el('div', { class: 'sb' }, fix, back)); t.dataset.name = g.name; return t;
    };
    grid.append(...list.map(tile));
    go.onclick = async () => {
      go.disabled = true; let n = 0, unsure = 0, failed = 0;
      const todo = list.filter(g => redo.checked || !g.pcbOrig);
      for (const g of todo) {
        if (stop) break;
        stat.textContent = `Straightening ${g.title || g.name} (${n + 1} of ${todo.length})…`; bar.firstChild.style.width = (n / todo.length * 100) + '%';
        try {
          const a = await auto(g.pcbOrig || g.art.pcb); if (!a.sure) unsure++;
          const f = await save(g, warp(a.im, a.corners, { turns: a.turns }), a.corners, a.turns);
          g.pcbOrig = g.pcbOrig || g.art.pcb; g.art.pcb = f;
          const old = grid.querySelector(`[data-name="${g.name}"]`), nt = tile(g); if (!a.sure) nt.classList.add('st-check'); old && old.replaceWith(nt);
        } catch (e) { failed++; }
        n++; await new Promise(r => setTimeout(r, 0));
      }
      bar.firstChild.style.width = '100%';
      stat.textContent = `Done: ${n - failed} straightened` + (unsure ? ` · ${unsure} with no edge connector to be seen (outlined: check which way round they are)` : '') + (failed ? ` · ${failed} could not be read` : '') + '. Use Adjust… on any that need fixing.';
      go.disabled = false;
    };
    ov.append(el('div', { class: 'crop-box st-box st-batch' },
      el('h3', {}, 'Straighten board photos'),
      el('div', { class: 'note' }, `${list.length} boards with photos. Each is made flat and square-on, turned so its edge connector is on the right. Only the photo's own pixels are moved (nothing is redrawn), and the original photo is kept: "Original" puts it back.`),
      el('label', { class: 'note' }, redo, ' Straighten again the ones already done (from their original photos)'),
      bar, stat, grid,
      el('div', { class: 'crop-btns' }, el('button', { onclick: close }, 'Close'), go)));
    document.body.append(ov);
  }

  S.straighten = { detect, warp, connectorTurns, auto, editor, one, batch };
})();
