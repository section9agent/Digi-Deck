// Reading photos of flat things taken at an angle (boards, sleeves, boxes, labels), and making them square-on.
//
// Unwarp (editor; the button in every Adjust window): four corners dragged onto the thing's corners, and it comes out flat. Done with
// geometry only - the photo's own pixels are moved, nothing is redrawn - so print and chip markings stay exactly as they are:
//  1. find it: the background colour is taken from the photo's border, everything that differs from it enough (Otsu's threshold on
//     the colour distance) is the thing; the biggest such patch, holes filled
//  2. its four corners: the corners of its outline (convex hull), read along its own axes (its tightest-fitting rectangle), so a
//     turned or tilted one still gets the right four
//  3. a perspective warp (homography) takes those four corners to a rectangle its size
//
// For the arcade's board photos it also finds which edge the connector is on (plugEdge), for the player to stand the board on.
(function () {
  const S = window.S = window.S || {};
  const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) { if (n.startsWith('on')) e.addEventListener(n.slice(2), v); else if (n === 'class') e.className = v; else if (v !== false && v != null) e.setAttribute(n, v === true ? '' : v); } for (const c of k.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
  const size = im => [im.naturalWidth || im.width, im.naturalHeight || im.height];
  // (a path is read as data, like the crop tool, so its pixels can be read back from a canvas)
  const load = async src => { if (typeof src !== 'string') return src; const data = /^data:/.test(src) ? src : await window.api.artData(src); return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not open the picture')); i.src = data; }); };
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
  // the board's four corners in the image, clockwise from top left: [[x, y] x4], with its whole outline as .hull; null when no board stands out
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
    // (a photo already cut out of its background: whatever isn't see-through is the board)
    let clear = 0; for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] < 40) clear++; const cut = clear > w * h * 0.02;
    const t = cut ? 0 : Math.max(18, otsu(hist, w * h));
    let m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) m[i] = (cut ? d[i * 4 + 3] > 60 : dist[i] > t) ? 1 : 0;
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
    const out = corners.map(([px, py]) => [px / k, py / k]); out.hull = H.map(([px, py]) => [px / k, py / k]); return out;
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
  // how far an outline goes past the four corners once they're a W x H rectangle (left, top, right, bottom; at most 15% of the side)
  function spill(hull, corners, W, H) {
    const m = homography(corners, [[0, 0], [W, 0], [W, H], [0, H]]), o = [0, 0, 0, 0];
    for (const [x, y] of hull) { const z = m[6] * x + m[7] * y + m[8]; if (z <= 0) continue; const u = (m[0] * x + m[1] * y + m[2]) / z, v = (m[3] * x + m[4] * y + m[5]) / z; [-u, -v, u - W, v - H].forEach((d, i) => { o[i] = Math.max(o[i], d); }); }
    return o.map((v, i) => Math.ceil(Math.min(v, (i % 2 ? H : W) * 0.15)));
  }
  // the flattened thing: corners (clockwise from top left) to a rectangle its size, then turned 'turns' quarter turns. keep: the outline
  // of something cut out of its background, so what sticks out past the corners (a board's connector, on its tab) isn't lost
  function warp(im, corners, { turns = 0, max = 2400, grow = false, keep = null } = {}) {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    let W = (len(corners[0], corners[1]) + len(corners[3], corners[2])) / 2, H = (len(corners[0], corners[3]) + len(corners[1], corners[2])) / 2;
    const k = grow ? max / Math.max(W, H) : Math.min(1, max / Math.max(W, H)); W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
    const src = canvas(iw, ih), sx = src.getContext('2d', { willReadFrequently: true }); sx.drawImage(im, 0, 0);
    const m = homography([[0, 0], [W, 0], [W, H], [0, H]], corners), [ml, mt, mr, mb] = keep ? spill(keep, corners, W, H) : [0, 0, 0, 0]; W += ml + mr; H += mt + mb;
    const sd = sx.getImageData(0, 0, iw, ih).data, out = canvas(W, H), ox = out.getContext('2d'), od = ox.createImageData(W, H), o = od.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x + 0.5 - ml, Y = y + 0.5 - mt, z = m[6] * X + m[7] * Y + m[8], u = (m[0] * X + m[1] * Y + m[2]) / z - 0.5, v = (m[3] * X + m[4] * Y + m[5]) / z - 0.5;
      const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0, i = (y * W + x) * 4;
      if (z <= 0 || x0 < -1 || y0 < -1 || x0 >= iw || y0 >= ih) { o[i + 3] = 0; continue; }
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
  // the edge with the connector on it, found by its fingers: 20 to 30 contacts at an even pitch (3.96 mm on nearly every arcade
  // board) right along the board's edge, whatever their colour. Each side is read along the board's own outline (the connector sits on
  // a tab that sticks out a little), at three depths, for a stretch that repeats itself that evenly.
  // -> 'bottom' | 'right' | 'top' | 'left', or null when no edge clearly has one
  function fingers(im) {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, all = [[0, 0], [iw, 0], [iw, ih], [0, ih]];
    // cut out of its background? Then its outline is known: it's turned level, with some room round it for a tab that sticks out. A photo
    // with its background is flattened to the board's own corners.
    const cut = cutOut(im), c = detect(im) || all; let flat;
    if (cut) {
      const a = Math.atan2(c[1][1] - c[0][1] + c[2][1] - c[3][1], c[1][0] - c[0][0] + c[2][0] - c[3][0]), ca = Math.cos(a), sa = Math.sin(a), mx = c.reduce((t, p) => t + p[0], 0) / 4, my = c.reduce((t, p) => t + p[1], 0) / 4;
      const U = c.map(([x, y]) => [Math.abs((x - mx) * ca + (y - my) * sa), Math.abs(-(x - mx) * sa + (y - my) * ca)]), w = Math.max(...U.map(p => p[0])) * 2, h = Math.max(...U.map(p => p[1])) * 2, k = 944 / Math.max(w, h);
      flat = canvas(w * k + 56, h * k + 56); const x = flat.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.translate(flat.width / 2, flat.height / 2); x.scale(k, k); x.rotate(-a); x.drawImage(im, -mx, -my);
    } else flat = warp(im, c, { max: 1000, grow: true });
    const W = flat.width, H = flat.height, d = flat.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const lit = i => d[i + 3] < 128 ? -1 : Math.max(d[i], d[i + 1], d[i + 2]), score = {};
    // at(x, y): x along the side, y in from it
    for (const [side, n, deep, at] of [['bottom', W, H, (x, y) => ((H - 1 - y) * W + x) * 4], ['top', W, H, (x, y) => (y * W + x) * 4], ['left', H, W, (x, y) => (x * W + y) * 4], ['right', H, W, (x, y) => (x * W + W - 1 - y) * 4]]) {
      // (its outline, found from inside the board outward, so another board in the same picture isn't taken for it)
      const edge = new Int32Array(n).fill(-1), from = Math.floor(deep * 0.16), solid = (x, y) => y >= 0 && lit(at(x, y)) >= 0; for (let x = 0; x < n; x++) { if (!solid(x, from)) continue; let y = from; while (y > 0 && (solid(x, y - 1) || solid(x, y - 2) || solid(x, y - 3))) y--; edge[x] = y; }
      // how lit the board is at three depths in from its outline, less its slow changes
      const bands = [[3, 9], [7, 14], [12, 20]].map(([d0, d1]) => {
        const sig = new Float32Array(n), hp = new Float32Array(n), sum = new Float32Array(n + 1);
        for (let x = 0; x < n; x++) { if (edge[x] < 0) continue; let v = 0, k = 0; for (let y = edge[x] + d0; y < edge[x] + d1 && y < deep; y++) { v += Math.max(0, lit(at(x, y))); k++; } sig[x] = k ? v / k : 0; }
        for (let x = 0; x < n; x++) sum[x + 1] = sum[x] + sig[x]; for (let x = 0; x < n; x++) { const a = Math.max(0, x - 15), b = Math.min(n, x + 16); hp[x] = sig[x] - (sum[b] - sum[a]) / (b - a); } return hp;
      });
      let best = 0, wide = 0; const ac = new Float32Array(64);
      for (const win of [200, 300]) for (let x0 = 0; x0 + win <= n; x0 += 20) {
        let gone = 0; for (let i = 0; i < win; i++) if (edge[x0 + i] < 0) gone++; if (gone > win * 0.05) continue;
        // how evenly each depth repeats, for every pitch from 7 to 15.5. Contacts run in from the edge, so two of the depths must agree
        const each = bands.map(hp => {
          const r = new Float32Array(18); let m = 0, e = 0; for (let i = 0; i < win; i++) m += hp[x0 + i]; m /= win; for (let i = 0; i < win; i++) e += (hp[x0 + i] - m) ** 2; const sd = Math.sqrt(e / win); if (sd < 5) return r;
          for (let l = 1; l < 64; l++) { let t = 0; for (let i = 0; i + l < win; i++) t += (hp[x0 + i] - m) * (hp[x0 + i + l] - m); ac[l] = t / e * win / (win - l); } ac[0] = 1;
          const rd = v => { const k = Math.floor(v), f = v - k; return ac[k] + (ac[Math.min(63, k + 1)] - ac[k]) * f; };
          for (let q = 0; q < 18; q++) { const P = 7 + q / 2; let g = 0; for (let k = 1; k <= 4; k++) g += rd(P * k) - rd(P * (k - 0.5)); r[q] = g / 8 * Math.min(1, sd / 14); } return r;
        });
        for (let q = 0; q < 18; q++) { const [a, b, c] = each.map(r => r[q]), v = (a + b + c - Math.min(a, b, c)) / 2; if (v > best) best = v; if (q > 2 && v > wide) wide = v; }
      }
      score[side] = [wide, best];
    }
    // (first at the pitches a connector has on most boards, then also at the finer ones it has on a big board, where rows of chip legs
    // near an edge can look alike)
    fingers.last = score; for (const k of [0, 1]) { const o = Object.entries(score).sort((a, b) => b[1][k] - a[1][k]), a = o[0][1][k], b = o[1][1][k]; if (a >= 0.36 && a - b >= 0.24 || a >= 0.55 && a - b >= 0.12) return o[0][0]; } return null;
  }
  // the edge that plugs in: by its contacts, or failing those the edge with the most gold along it; null when neither can be made out
  function plugEdge(im) {
    const f = fingers(im); if (f) return f;
    const c = detect(im) || [[0, 0], [im.naturalWidth || im.width, 0], [im.naturalWidth || im.width, im.naturalHeight || im.height], [0, im.naturalHeight || im.height]], t = connectorTurns(warp(im, c, { max: 700 }));
    return t === null ? null : ['right', 'top', 'left', 'bottom'][t];
  }

  // ---------------------------------------------------------------- by hand
  // the corner editor. src: a path, a data URL, or a picture already loaded. opts.thing: what's in it, for the words ('board'; else a
  // cover, label or box); opts.keep: keep what sticks out past the corners of a cut-out one. Resolves to the flat picture (a canvas), or null
  function editor(src, opts = {}) {
    return new Promise(async resolve => {
      let im; try { im = await load(src); } catch (e) { S.toast && S.toast(e.message); return resolve(null); }
      const [iw, ih] = size(im), all = () => [[0, 0], [iw, 0], [iw, ih], [0, ih]], found = detect(im), keep = opts.keep && found && found.hull && cutOut(im) ? found.hull : null; let corners = (found || all()).map(p => p.slice()), turns = 0;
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
        // guides: each side carried on across the whole view, to lay along the thing's own edge
        c.save(); c.setLineDash([6 * (devicePixelRatio || 1), 5 * (devicePixelRatio || 1)]); c.strokeStyle = 'rgba(255,210,74,.75)'; c.lineWidth = devicePixelRatio || 1;
        for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, E = (view.width + view.height) * 2; c.beginPath(); c.moveTo(a[0] - dx / L * E, a[1] - dy / L * E); c.lineTo(b[0] + dx / L * E, b[1] + dy / L * E); c.stroke(); }
        c.restore();
        const names = ['top left', 'top right', 'bottom right', 'bottom left'];
        P.forEach(([x, y], i) => { c.beginPath(); c.arc(x, y, 9 * (devicePixelRatio || 1), 0, Math.PI * 2); c.fillStyle = i === drag ? '#ffd24a' : '#4ad7ff'; c.fill(); c.strokeStyle = '#000'; c.stroke(); c.fillStyle = '#fff'; c.font = `${11 * (devicePixelRatio || 1)}px sans-serif`; c.fillText(names[i], x + 12, y - 10); });
      };
      const preview = () => {
        clearTimeout(timer); timer = setTimeout(() => {
          const f = warp(im, corners, { turns, max: 700, keep }); prev.width = f.width; prev.height = f.height; const pc = prev.getContext('2d'); pc.drawImage(f, 0, 0);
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
        el('h3', {}, 'Unwarp the picture'),
        el('div', { class: 'st-main' }, el('div', { class: 'st-l' }, view), el('div', { class: 'st-r' }, el('b', {}, 'Result'), prev, info)),
        el('div', { class: 'note' }, `Drag the four corners onto the corners of the ${opts.thing || 'cover, label or box'} in the photo (past the edge of the photo when a corner is cut off). The yellow lines carry each side on: lay them along its edges. It comes out flat and square-on; then adjust it as usual.` + (keep ? ' A connector that sticks out past the corners is kept.' : '')),
        el('div', { class: 'crop-ctl' },
          btn('Find the edges again', () => { corners = (found || corners).map(p => p.slice()); draw(); preview(); }),
          btn('Whole photo', () => { corners = all(); draw(); preview(); }, 'Start again from the whole photo'),
          btn('⟲ Turn', () => { turns = (turns + 3) % 4; preview(); }), btn('⟳ Turn', () => { turns = (turns + 1) % 4; preview(); }),
          el('label', { class: 'note' }, grid, ' Grid on the result')),
        el('div', { class: 'crop-foot' }, btn('Cancel', () => done(null)), el('button', { class: 'primary', onclick: () => done(warp(im, corners, { turns, keep })) }, 'Use this'))));
      document.body.append(ov); window.addEventListener('keydown', key, true);
      new ResizeObserver(layout).observe(view); layout(); preview();
    });
  }

  // ---------------------------------------------------------------- saving
  // (a picture with see-through parts stays one: PNG. A JPEG would fill them with black)
  function data(cv) {
    const t = canvas(64, 64), x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) n++;
    return n > 8 ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.93);
  }
  // whether a photo is a board already cut out of its background (a PNG with see-through surroundings)
  const cutOut = im => { const t = canvas(64, 64), x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 40) n++; return n > 20; };
  // the part of a picture with something in it: the rows and columns with more than a stray speck, as [left, top, right, bottom]
  function solidBox(c) {
    const [w, h] = size(c), q = Math.min(1, 400 / Math.max(w, h)), tw = Math.max(1, Math.round(w * q)), th = Math.max(1, Math.round(h * q)), t = canvas(tw, th), x = t.getContext('2d', { willReadFrequently: true });
    try {
      x.drawImage(c, 0, 0, tw, th); const d = x.getImageData(0, 0, tw, th).data, cols = new Uint32Array(tw), rows = new Uint32Array(th);
      for (let y = 0, i = 3; y < th; y++) for (let X = 0; X < tw; X++, i += 4) if (d[i] > 60) { cols[X]++; rows[y]++; }
      const span = (v, least) => { let b = 0, e = v.length - 1; while (b < e && v[b] < least) b++; while (e > b && v[e] < least) e--; return [b, e + 1]; };
      const [a, b] = span(cols, Math.max(1, th * 0.012)), [e, f] = span(rows, Math.max(1, tw * 0.012));
      if (b - a > tw * 0.2 && f - e > th * 0.2) return [Math.max(0, Math.floor(a / q)), Math.max(0, Math.floor(e / q)), Math.min(w, Math.ceil(b / q)), Math.min(h, Math.ceil(f / q))];
    } catch {}
    return [0, 0, w, h];
  }

  S.unwarp = { editor, detect, warp, plugEdge, fingers, data, cutOut, solidBox };
})();
