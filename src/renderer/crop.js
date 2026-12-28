// Image adjuster used by every album-info editor: pan / zoom an image inside the slot's frame (or another aspect ratio),
// then render the result to a PNG data URL that the editor saves into the database slot.
(function (S) {
  const el = S.el;
  const ASPECTS = [['orig', 'Original'], ['1', 'Square 1:1'], ['1.4', 'Wide 7:5'], ['1.7778', 'Wide 16:9'], ['2.1563', 'Cassette label'], ['1.7035', 'Microcassette label'], ['1.0151', 'Microcassette J-card'], ['0.75', 'Portrait 3:4']];

  // Apply a saved {z,ox,oy} adjustment to a picture (same shape as the picture) - used by the shelf for J-card spine + cover.
  S.applyAdj = (im, adj) => {
    let a = adj; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = null; } }
    if (!a || !im) return im;
    const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, z = +a.z || 1;
    const c = S.newCanvas(w, h), x = c.getContext('2d');
    x.translate(w / 2 + (+a.ox || 0) * w, h / 2 + (+a.oy || 0) * h); x.rotate((+a.rot || 0) * Math.PI / 180);
    x.drawImage(im, -w * z / 2, -h * z / 2, w * z, h * z);
    return c;
  };

  // src: path or URL of the image (or a canvas); opts.aspect: default aspect key/number. Resolves to a data URL, or null on cancel.
  // opts.connector (a board, stood the way it stands in the arcade player) adds a marker for its connector: the strip along its foot
  // that goes down into the player's slot. Dragged to another side of the board, the board turns to stand on that side.
  //   { depth: how much of the board's height the marker starts at, usual: and what it is for most boards; turned(q): the photo as it
  //     stands when turned q degrees more; view(canvas, depth): a picture of it in the player, or null }
  // It then resolves to { canvas: the new picture, or null when the photo itself wasn't touched, turns: degrees, depth }
  S.cropImage = async (src, opts = {}) => {
    const cn = opts.connector || null; let data = null, im;
    if (typeof src !== 'string') im = src;
    else {
      try { data = await window.api.artData(src); } catch (e) { S.toast('Could not read that image: ' + e.message); return null; }
      im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = data; }).catch(() => {});
      if (!im.naturalWidth) { S.toast('Could not load that image'); return null; }
    }
    let mask = null;                                  // label guide: a tape label's real outline, or a disc (circle + spindle hole)
    if (opts.guide && opts.guide.mask) { mask = new Image(); await new Promise(r => { mask.onload = r; mask.onerror = r; mask.src = opts.guide.mask; }); if (!mask.naturalWidth) mask = null; }
    const gd = opts.guide && (opts.guide.circle || mask || opts.guide.jcard || opts.guide.tray || opts.guide.boxes) ? opts.guide : null;
    const use = i => { im = i; iw = i.naturalWidth || i.width; ih = i.naturalHeight || i.height; }; let iw, ih, unwarping = false; use(im);
    return new Promise(done => {
      let key = String(opts.aspect || 'orig'), z = (opts.initial && +opts.initial.z) || 1, ox = (opts.initial && +opts.initial.ox) || 0, oy = (opts.initial && +opts.initial.oy) || 0, rot = (opts.initial && +opts.initial.rot) || 0;
      const hadInitial = !!opts.initial;
      const aspect = () => key === 'orig' ? iw / ih : +key;
      const cv = el('canvas', { class: 'crop-cv' });
      // (zoom on a log scale with 1 in the middle of the slider, so it goes as far out as in: 1/8 to 8 times)
      const lz = v => String(Math.log(v) / Math.log(8)), zoom = el('input', { type: 'range', min: '-1', max: '1', step: '0.001', value: lz(z), oninput: e => { z = Math.pow(8, +e.target.value); draw(); } });
      const rotIn = el('input', { type: 'range', min: '-180', max: '180', step: '0.1', value: String(rot), oninput: e => { rot = +e.target.value; draw(); } });
      const sel = el('select', { onchange: e => { key = e.target.value; ox = oy = 0; layout(); fitGuide(); } }, ASPECTS.map(([k, n]) => el('option', { value: k }, n)));
      if (!ASPECTS.some(([k]) => k === key)) sel.append(el('option', { value: key }, 'Slot shape'));
      sel.value = key;
      let fw = 480, fh = 480;
      // the frame is as tall as the window leaves room for
      const layout = () => { const a = aspect(), mw = 600, row = ov.querySelector('.crop-main, .crop-stage'), mh = Math.max(170, Math.min(cn ? 620 : 420, innerHeight - 40 - (ov.firstChild.scrollHeight - row.offsetHeight))); fw = a >= mw / mh ? mw : Math.round(mh * a); fh = Math.round(fw / a); cv.width = fw; cv.height = fh; draw(); };
      const render = (ctx, w, h) => {
        const f = w / fw, s = Math.max(fw / iw, fh / ih) * z * f;
        ctx.save(); ctx.translate(w / 2 + ox * w, h / 2 + oy * h); ctx.rotate(rot * Math.PI / 180); ctx.drawImage(im, -iw * s / 2, -ih * s / 2, iw * s, ih * s); ctx.restore();
      };
      // the part of the frame that stays visible on the finished label: the guide's outline (labels) or the disc circle
      let maskBox = null;
      if (mask) { try { const c = S.newCanvas(mask.naturalWidth, mask.naturalHeight), x = c.getContext('2d'); x.drawImage(mask, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
        for (let y = 0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++) if (d[(y * c.width + xx) * 4 + 3] > 40) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 > x0) maskBox = { x0: x0 / c.width, y0: y0 / c.height, x1: (x1 + 1) / c.width, y1: (y1 + 1) / c.height }; } catch {} }
      else if (gd && gd.circle) { const m = Math.min(1, gd.circle); maskBox = { circle: m }; }
      const fitGuide = () => {                       // zoom the picture onto the visible part of the guide and centre it there
        if (!maskBox || opts.params) return;
        let bw, bh, bx, by;
        if (maskBox.circle) { const m = Math.min(fw, fh) * maskBox.circle; bw = bh = m; bx = fw / 2; by = fh / 2; }
        else { bw = (maskBox.x1 - maskBox.x0) * fw; bh = (maskBox.y1 - maskBox.y0) * fh; bx = (maskBox.x0 + maskBox.x1) / 2 * fw; by = (maskBox.y0 + maskBox.y1) / 2 * fh; }
        const base = Math.max(fw / iw, fh / ih), need = Math.max(bw / iw, bh / ih);
        z = Math.max(0.125, Math.min(8, need / base)); rot = 0;
        ox = (bx - fw / 2) / fw - 0; oy = (by - fh / 2) / fh - 0; zoom.value = lz(z); rotIn.value = 0; draw();
      };
      const guideOn = el('input', { type: 'checkbox', onchange: () => draw() }); guideOn.checked = true;
      const guide = c => {                            // dim everything that will not be visible on the finished label
        const g = S.newCanvas(fw, fh), x = g.getContext('2d');
        x.fillStyle = 'rgba(0,0,0,.68)'; x.fillRect(0, 0, fw, fh);
        x.globalCompositeOperation = 'destination-out';
        const cx = fw / 2, cy = fh / 2, m = Math.min(fw, fh) / 2;
        if (gd.jcard) {                                // J-card: the flap is not used on the shelf; spine and cover are outlined
          x.globalCompositeOperation = 'source-over';
          const cw = fw * gd.jcard.cover / (iw / ih), sw = fw * gd.jcard.spine / (iw / ih), fx = fw - cw - sw;
          x.clearRect(fx, 0, cw + sw, fh);
          x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1.5; x.strokeRect(fx + .75, .75, sw - 1.5, fh - 1.5); x.strokeRect(fx + sw + .75, .75, cw - 1.5, fh - 1.5);
          x.fillStyle = '#fff'; x.font = '12px sans-serif'; x.textAlign = 'center'; x.fillText('flap', fx / 2, 16); x.fillText('cover', fx + sw + cw / 2, 16);
          x.save(); x.translate(fx + sw / 2 + 4, fh / 2); x.rotate(-Math.PI / 2); x.fillText('spine', 0, 0); x.restore();
          c.drawImage(g, 0, 0); return;
        }
        if (gd.tray) {                                 // CD tray card: spine | back panel | spine - only the back panel is shown in the case, the two spines wrap onto the shelf
          x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, fw, fh);
          const sp = fw * gd.tray; x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, sp, fh); x.fillRect(fw - sp, 0, sp, fh);
          x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1.5; x.strokeRect(.75, .75, sp - 1.5, fh - 1.5); x.strokeRect(sp + .75, .75, fw - sp * 2 - 1.5, fh - 1.5); x.strokeRect(fw - sp + .75, .75, sp - 1.5, fh - 1.5);
          x.fillStyle = '#fff'; x.font = '12px sans-serif'; x.textAlign = 'center'; x.fillText('back', fw / 2, 16);
          for (const sx of [sp / 2, fw - sp / 2]) { x.save(); x.translate(sx + 4, fh / 2); x.rotate(-Math.PI / 2); x.fillText('spine', 0, 0); x.restore(); }
          c.drawImage(g, 0, 0); return;
        }
        if (!mask && !gd.circle) x.clearRect(0, 0, fw, fh);          // only outlines (e.g. a box wrap's back / spine / front): nothing dimmed
        else if (mask) x.drawImage(mask, 0, 0, fw, fh);
        else { x.beginPath(); x.arc(cx, cy, m * gd.circle, 0, Math.PI * 2); x.fill(); }
        x.globalCompositeOperation = 'source-over';
        if (!mask && gd.circle) {
          x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, m * gd.circle, 0, Math.PI * 2); x.stroke();
          if (gd.hub) { x.strokeStyle = 'rgba(255,255,255,.45)'; x.setLineDash([4, 4]); x.beginPath(); x.arc(cx, cy, m * gd.hub, 0, Math.PI * 2); x.stroke(); x.setLineDash([]); }
          x.fillStyle = 'rgba(0,0,0,.85)'; x.beginPath(); x.arc(cx, cy, Math.max(2, m * gd.hole), 0, Math.PI * 2); x.fill();
          x.strokeStyle = 'rgba(255,255,255,.85)'; x.stroke();
        }
        if (gd.boxes) {                               // extra outlines on top of a mask (e.g. the MiniDisc slider, which moves)
          x.globalCompositeOperation = 'source-over'; x.setLineDash([5, 4]); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2; x.fillStyle = '#fff'; x.font = 'bold 13px sans-serif'; x.textAlign = 'center';
          for (const [a, b, cc, d, t, shade] of gd.boxes) {
            const bw = (cc - a) * fw, bh = (d - b) * fh;
            if (shade) { x.save(); x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(a * fw, b * fh, bw, bh); x.restore(); }      // covered on the real thing
            x.strokeRect(a * fw, b * fh, bw, bh); if (!t) continue;
            x.save(); x.translate((a + cc) / 2 * fw, (b + d) / 2 * fh); if (bh > bw * 2) x.rotate(-Math.PI / 2);      // a tall strip (a spine): its name runs up it
            x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.75)'; x.setLineDash([]); x.strokeText(t, 0, 4); x.fillText(t, 0, 4); x.restore(); x.setLineDash([5, 4]); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1.5;
          }
          x.setLineDash([]);
        }
        c.drawImage(g, 0, 0);
      };
      const draw = () => {
        const c = cv.getContext('2d');
        c.clearRect(0, 0, fw, fh); render(c, fw, fh);
        if (gd && guideOn.checked) guide(c);
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath();      // thirds guide
        for (let i = 1; i < 3; i++) { c.moveTo(fw * i / 3, 0); c.lineTo(fw * i / 3, fh); c.moveTo(0, fh * i / 3); c.lineTo(fw, fh * i / 3); } c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.7)'; c.strokeRect(.5, .5, fw - 1, fh - 1);
        if (cn) { box = solid(); if (markOn.checked) drawMark(c); later(); }
      };
      // ---- the connector marker: side is 'bottom' except while it's being dragged across the board to another one
      let side = 'bottom', depth = cn ? cn.depth : 0, turns = 0, made = false, box = null, vt = 0; const markOn = el('input', { type: 'checkbox', onchange: () => draw() }), inPlayer = el('div', { class: 'crop-view' }); markOn.checked = true;
      // the board itself within the frame, in the frame's pixels (a cut-out photo has see-through margins)
      const solid = () => { const q = Math.min(1, 240 / Math.max(fw, fh)), c = S.newCanvas(Math.max(1, Math.round(fw * q)), Math.max(1, Math.round(fh * q))); render(c.getContext('2d', { willReadFrequently: true }), c.width, c.height); const b = S.unwarp.solidBox(c); return [b[0] * fw / c.width, b[1] * fh / c.height, b[2] * fw / c.width, b[3] * fh / c.height]; };
      const strip = () => { const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0, d = depth * (side === 'left' || side === 'right' ? w : h); return side === 'bottom' ? [x0, y1 - d, w, d] : side === 'top' ? [x0, y0, w, d] : side === 'left' ? [x0, y0, d, h] : [x1 - d, y0, d, h]; };
      const OUT = { bottom: [0, 1], top: [0, -1], left: [-1, 0], right: [1, 0] };
      const drawMark = c => {
        const [x, y, w, h] = strip(), [dx, dy] = OUT[side], mx = dx ? (dx > 0 ? x : x + w) : x + w / 2, my = dy ? (dy > 0 ? y : y + h) : y + h / 2;          // (the middle of its inner line)
        c.save(); c.lineCap = 'round'; c.fillStyle = 'rgba(255,196,60,.36)'; c.fillRect(x, y, w, h);
        const line = (lw, col) => { c.lineWidth = lw; c.strokeStyle = col; c.beginPath(); if (dy) { c.moveTo(x, my); c.lineTo(x + w, my); } else { c.moveTo(mx, y); c.lineTo(mx, y + h); } c.stroke(); }; line(4.5, 'rgba(0,0,0,.55)'); line(2, '#ffc43c');
        // the way it plugs in
        const far = Math.abs(dx ? (dx > 0 ? mx - box[0] : box[2] - mx) : dy > 0 ? my - box[1] : box[3] - my), tip = [mx - dx * 20, my - dy * 20], tail = [mx - dx * far * 0.62, my - dy * far * 0.62], hd = 15;
        for (const [lw, col] of [[7, 'rgba(0,0,0,.45)'], [3.5, 'rgba(255,255,255,.92)']]) { c.lineWidth = lw; c.strokeStyle = col; c.beginPath(); c.moveTo(...tail); c.lineTo(...tip); c.moveTo(tip[0] - dx * hd - dy * hd, tip[1] - dy * hd - dx * hd); c.lineTo(...tip); c.lineTo(tip[0] - dx * hd + dy * hd, tip[1] - dy * hd + dx * hd); c.stroke(); }
        c.translate(mx, my); if (dx) c.rotate(-Math.PI / 2); c.beginPath(); c.roundRect(-46, -9, 92, 18, 9); c.fillStyle = '#ffc43c'; c.fill(); c.lineWidth = 1; c.strokeStyle = 'rgba(0,0,0,.7)'; c.stroke();
        c.fillStyle = '#1c1503'; c.font = '700 12px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⇕ connector', 0, 0.5); c.restore();
      };
      const onMark = ([px, py]) => { if (!cn || !markOn.checked || !box) return false; const [x, y, w, h] = strip(), [dx, dy] = OUT[side], g = 12; return px >= x - (dx > 0 ? g : 2) && px <= x + w + (dx < 0 ? g : 2) && py >= y - (dy > 0 ? g : 2) && py <= y + h + (dy < 0 ? g : 2); };
      const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * fw, (e.clientY - r.top) / r.height * fh]; };
      // it keeps to its side while the pointer is within a quarter of the board of it; taken further, it goes to whichever side is nearest
      const pull = ([px, py]) => {
        const [x0, y0, x1, y1] = box, d = { bottom: (y1 - py) / (y1 - y0), top: (py - y0) / (y1 - y0), left: (px - x0) / (x1 - x0), right: (x1 - px) / (x1 - x0) };
        if (d[side] > 0.25) side = Object.keys(d).reduce((a, b) => d[b] < d[a] ? b : a); depth = Math.max(0.008, Math.min(0.25, d[side])); drag.far = d[side] > 0.15;
      };
      const dropped = () => { if (drag.far && side !== 'bottom') depth = cn.usual; const q = { bottom: 0, right: 90, top: 180, left: 270 }[side]; if (q) turnBy(q); else draw(); };
      const home = () => { z = 1; ox = oy = 0; rot = 0; zoom.value = lz(1); rotIn.value = 0; };
      const touched = () => made || z !== 1 || ox !== 0 || oy !== 0 || rot !== 0 || key !== 'orig';
      const picture = L => { const a = aspect(), o = S.newCanvas(Math.max(1, Math.round(a >= 1 ? L : L * a)), Math.max(1, Math.round(a >= 1 ? L / a : L))); render(o.getContext('2d'), o.width, o.height); return o; };
      // turned clockwise, to stand on another side: the photo itself, or what has been made of it so far
      const turnBy = q => {
        const o = touched() ? picture(Math.min(2400, Math.max(iw, ih))) : null; turns = (turns + q) % 360; side = 'bottom';
        if (o) { const c = q === 180 ? S.newCanvas(o.width, o.height) : S.newCanvas(o.height, o.width), x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(q * Math.PI / 180); x.drawImage(o, -o.width / 2, -o.height / 2); use(c); made = true; key = sel.value = 'orig'; } else use(cn.turned(turns));
        data = null; home(); layout(); cv.animate([{ transform: `rotate(${q > 180 ? 360 - q : -q}deg)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,.7,.2,1)' });
      };
      const later = () => { if (side !== 'bottom') return; clearTimeout(vt); vt = setTimeout(() => { const v = cn.view(picture(700), depth); inPlayer.hidden = !v; if (v) inPlayer.replaceChildren(el('b', {}, 'In the player'), v); }, 30); };
      const clampZ = v => Math.max(0.125, Math.min(8, v));
      let drag = null;
      cv.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, ox, oy, mark: onMark(at(e)) }; cv.setPointerCapture(e.pointerId); };
      cv.onpointermove = e => { if (cn && !drag) cv.style.cursor = onMark(at(e)) ? 'ns-resize' : ''; if (!drag) return; if (drag.mark) { pull(at(e)); return draw(); } const r = cv.getBoundingClientRect(); ox = drag.ox + (e.clientX - drag.x) / r.width; oy = drag.oy + (e.clientY - drag.y) / r.height; draw(); };
      cv.onpointerup = () => { if (drag && drag.mark) dropped(); drag = null; };
      cv.onwheel = e => { e.preventDefault(); z = clampZ(z * (e.deltaY < 0 ? 1.05 : 1 / 1.05)); zoom.value = lz(z); draw(); };
      const nudge = (dx, dy) => { ox += dx / fw; oy += dy / fh; draw(); };
      const step = (kind, dir, big) => {
        if (kind === 'x') nudge(dir * (big ? 10 : 1), 0); else if (kind === 'y') nudge(0, dir * (big ? 10 : 1));
        else if (kind === 'z') { z = clampZ(z * (1 + dir * (big ? 0.05 : 0.005))); zoom.value = lz(z); draw(); }
        else if (kind === 'c') { depth = Math.max(0.008, Math.min(0.25, depth + dir * (big ? 0.01 : 0.002))); draw(); }
        else if (kind === 'r') { rot = Math.max(-180, Math.min(180, Math.round((rot + dir * (big ? 1 : 0.1)) * 10) / 10)); rotIn.value = rot; draw(); }
      };
      const hold = (label, kind, dir, tip) => {      // a nudge button: click for a small step, Shift-click for 10x, hold to repeat
        const b = el('button', { class: 'nb', title: tip + ' (Shift = bigger step)' }, label); let t = null, iv = null;
        const stop = () => { clearTimeout(t); clearInterval(iv); t = iv = null; };
        b.onpointerdown = e => { e.preventDefault(); const big = e.shiftKey; step(kind, dir, big); t = setTimeout(() => { iv = setInterval(() => step(kind, dir, big), 50); }, 380); };
        b.onpointerup = b.onpointerleave = b.onpointercancel = stop; return b;
      };
      const key_ = e => {
        if (unwarping) return;
        const st = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') nudge(-st, 0); else if (e.key === 'ArrowRight') nudge(st, 0); else if (e.key === 'ArrowUp') nudge(0, -st); else if (e.key === 'ArrowDown') nudge(0, st);
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return finish(null); } else return;
        e.preventDefault(); e.stopPropagation();
      };
      const finish = v => { clearTimeout(vt); window.removeEventListener('keydown', key_, true); window.removeEventListener('resize', layout); ov.remove(); done(v); };
      const apply = () => {
        if (opts.params) return finish({ z, ox, oy, rot });
        if (cn) return finish({ canvas: touched() ? picture(Math.min(2400, Math.max(iw, ih))) : null, turns, depth });
        const a = aspect(), L = Math.min(2400, Math.max(iw, ih));
        const ow = a >= 1 ? L : Math.round(L * a), oh = a >= 1 ? Math.round(L / a) : L;
        const o = document.createElement('canvas'); o.width = ow; o.height = oh;
        render(o.getContext('2d'), ow, oh);
        finish(o.toDataURL('image/png'));
      };
      const ov = el('div', { class: 'crop-ov' }, el('div', { class: 'crop-box' + (cn ? ' crop-board' : '') },
        el('h3', {}, opts.title || 'Adjust image'),
        cn ? el('div', { class: 'crop-main' }, el('div', { class: 'crop-stage' }, cv), inPlayer) : el('div', { class: 'crop-stage' }, cv),
        el('div', { class: 'crop-ctl' }, opts.params ? null : el('label', {}, 'Shape ', sel), el('label', {}, 'Zoom ', zoom), el('label', {}, 'Rotate ', rotIn), gd ? el('label', {}, guideOn, gd.jcard ? ' Spine / cover guide' : gd.tray ? ' Spine / back guide' : gd.boxes && !gd.circle && !mask ? ' Guide' : ' Label guide') : null,
          maskBox && !opts.params ? el('button', { title: 'Zoom onto the part that will be visible and centre it', onclick: fitGuide }, 'Fit to guide') : null,
          cn ? el('label', { title: 'Shows the marker and the arrow' }, markOn, ' Connector marker') : null,
          cn ? el('button', { title: 'A quarter turn left', onclick: () => turnBy(270) }, '↺ 90°') : null, cn ? el('button', { title: 'A quarter turn right', onclick: () => turnBy(90) }, '↻ 90°') : null,
          // a photo taken at an angle: its four corners lined up first, then adjusted as usual
          opts.params || !S.unwarp ? null : el('button', { title: `A photo taken at an angle: drag its four corners onto the corners of the ${cn ? 'board' : 'cover or label'}, and it comes out flat and square-on - then adjust it as usual`, onclick: async () => {
            unwarping = true; let r = null; try { r = await S.unwarp.editor(data || im, cn ? { thing: 'board', keep: true } : {}); } finally { unwarping = false; }
            if (!r) return; use(r); data = null; made = true; home(); layout(); fitGuide();
          } }, 'Unwarp…'),
          el('button', { onclick: () => { if (cn) { turns = 0; made = false; depth = cn.depth; use(cn.turned(0)); data = null; key = sel.value = 'orig'; home(); return layout(); } home(); draw(); } }, 'Reset')),
        el('div', { class: 'crop-ctl nudge' }, el('span', {}, 'Move'), hold('◀', 'x', -1, 'Left'), hold('▲', 'y', -1, 'Up'), hold('▼', 'y', 1, 'Down'), hold('▶', 'x', 1, 'Right'),
          el('span', {}, 'Zoom'), hold('−', 'z', -1, 'Zoom out'), hold('+', 'z', 1, 'Zoom in'), el('span', {}, 'Rotate'), hold('⟲', 'r', -1, 'Rotate left 0.1°'), hold('⟳', 'r', 1, 'Rotate right 0.1°'),
          ...(cn ? [el('span', {}, 'Connector'), hold('−', 'c', -1, 'Less of the board goes into the slot'), hold('+', 'c', 1, 'More of the board goes into the slot')] : [])),
        cn ? el('div', { class: 'note' }, 'Drag the yellow marker onto the board\'s connector. If that\'s on another side, drag it over there: the board turns to stand on that side. Then set its line at the inner end of the contacts: what\'s below it goes down into the player\'s slot. Drag the photo itself to move it, and scroll or use the slider to zoom.') :
        el('div', { class: 'note' }, 'Drag the image to move it, scroll or use the slider to zoom, arrow keys nudge (Shift = bigger steps). Anything outside the frame is cut off; empty areas stay transparent.' + (gd ? ' ' + (opts.params ? 'This only changes which part of the J-card is used for the shelf spine and cover - the saved image itself stays whole for the full-image view.' : '') + ' The darkened area of the guide will not show on the finished label (dashed ring = disc clamping area, dark centre = spindle hole).' : '')),
        el('div', { class: 'crop-foot' }, el('button', { onclick: () => finish(null) }, 'Cancel'), el('button', { class: 'primary', onclick: apply }, 'Apply'))));
      document.body.append(ov);
      window.addEventListener('keydown', key_, true); window.addEventListener('resize', layout);
      layout(); if (!hadInitial) fitGuide();
    });
  };
})(window.S);
