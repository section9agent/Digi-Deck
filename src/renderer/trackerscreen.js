// The floppy deck's PC screen for tracker modules and PC music: the song's patterns scroll up row by row as it plays, drawn in
// the look of the program the format comes from - ProTracker (Amiga MOD), FastTracker II (XM), Scream Tracker 3 (S3M, STM),
// Impulse Tracker (IT, MPTM), AHX / HivelyTracker, a DOS text-mode tracker for the other PC formats, and an AdLib view for the
// OPL formats (AdPlug), whose "patterns" are the FM channels' notes as the song plays them.
(function (S) {
  const FONT = 'VT323, "Lucida Console", monospace';
  const DOS = ['#000000', '#0000AA', '#00AA00', '#00AAAA', '#AA0000', '#AA00AA', '#AA5500', '#AAAAAA', '#555555', '#5555FF', '#55FF55', '#55FFFF', '#FF5555', '#FF55FF', '#FFFF55', '#FFFFFF'];

  // which look a song gets
  function styleFor(d) {
    const e = (d.ext || '').toLowerCase(), f = (d.format || '').toLowerCase();
    if (d.engine === 'adplug' || (d.engine === 'vgm' && d.opl)) return 'opl';
    if (d.engine === 'vgm') return 'dos';
    if (d.engine === 'hively') return 'ahx';
    if (/^(xm|oxm)$/.test(e) || /fasttracker|extended module/.test(f)) return 'ft2';
    if (/^(it|mptm)$/.test(e) || /impulse|openmpt/.test(f)) return 'it';
    if (/^(s3m|stm|stx)$/.test(e) || /scream ?tracker/.test(f)) return 'st3';
    if (/^(mod|m15|stk|nst|st26|pt36|wow|okt|med|digi|sfx|sfx2|ice|fst|unic|gmc|dsym|symmod|fc|fc13|fc14|puma|tcb|mms|ims|c67|smod|stp)$/.test(e) || /protracker|soundtracker|noisetracker|amiga|octamed|startrekker/.test(f)) return 'pt';
    return 'dos';
  }
  const LOOK = {
    // ProTracker 2: grey bevelled panels, black pattern well, white-grey data, the play row in a bar
    pt: { name: 'ProTracker', bg: '#000000', panel: '#999999', hi: '#DDDDDD', lo: '#555555', text: '#000000', data: '#BBBBBB', dim: '#666666', bar: '#444466', barText: '#FFFFFF', rowNo: '#BBBBBB', sep: '#555555', meter: ['#44AA44', '#CCCC44', '#CC4444'], dec: 1 },
    // FastTracker II: blue-grey bevelled panels, dark pattern area, light data
    ft2: { name: 'FastTracker II', bg: '#000010', panel: '#4C5A80', hi: '#8E9CC6', lo: '#232A44', text: '#FFFFFF', data: '#E6E6FF', dim: '#5A6488', bar: '#3A4A7A', barText: '#FFFFFF', rowNo: '#9EB0E0', sep: '#2C3456', meter: ['#4CC4FF', '#E6E6FF', '#FFFFFF'], hex: 1 },
    // Scream Tracker 3: DOS text mode in blue
    st3: { name: 'Scream Tracker 3', bg: DOS[1], panel: DOS[1], hi: DOS[11], lo: DOS[3], text: DOS[15], data: DOS[7], dim: DOS[9], bar: DOS[3], barText: DOS[15], rowNo: DOS[14], sep: DOS[9], meter: [DOS[10], DOS[14], DOS[12]], text80: 1, dec: 1, fields: [DOS[15], DOS[14], DOS[10], DOS[13]] },
    // Impulse Tracker: grey frames on black, coloured columns
    it: { name: 'Impulse Tracker', bg: '#000000', panel: '#3C3C3C', hi: '#9C9C9C', lo: '#1C1C1C', text: '#E0E0E0', data: '#C8C8C8', dim: '#4A4A4A', bar: '#2E4E6E', barText: '#FFFFFF', rowNo: '#A0A0A0', sep: '#333333', meter: ['#50C850', '#E8E850', '#E85050'], dec: 1, fields: ['#FFFFFF', '#78DC78', '#78C8F0', '#F0A0F0'] },
    // AHX / HivelyTracker: Amiga workbench blue and orange
    ahx: { name: 'AHX', bg: '#0A0F24', panel: '#1E2C5A', hi: '#4A64AA', lo: '#0A1230', text: '#FFFFFF', data: '#C8D4FF', dim: '#3A4A7A', bar: '#C86A1E', barText: '#FFFFFF', rowNo: '#FF9A3A', sep: '#22305E', meter: ['#FF9A3A', '#FFD23A', '#FFFFFF'], dec: 1 },
    // other PC trackers: DOS text mode, cyan on blue
    dos: { name: '', bg: '#00002A', panel: DOS[1], hi: DOS[11], lo: DOS[3], text: DOS[15], data: DOS[11], dim: DOS[9], bar: DOS[5], barText: DOS[15], rowNo: DOS[14], sep: DOS[9], meter: [DOS[10], DOS[14], DOS[12]], text80: 1, dec: 1 },
    // AdLib: a purple text-mode screen in the Reality AdLib Tracker vein
    opl: { name: 'AdLib', bg: '#10081E', panel: '#2A1650', hi: '#9A7AE8', lo: '#120828', text: '#FFFFFF', data: '#C8B4FF', dim: '#4A3A7A', bar: '#5A2AA0', barText: '#FFFFFF', rowNo: '#FFD23A', sep: '#2A1A4A', meter: ['#8AFF8A', '#FFE25A', '#FF6A6A'], text80: 1, dec: 1, fields: ['#FFFFFF', '#8AFF8A'] },
  };

  const lvl = new Float32Array(64);
  let lastDraw = 0;
  // binary search: the row playing at time t
  function rowAt(T, t) { let lo = 0, hi = T.length; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m + 1; else hi = m; } return Math.max(0, lo - 1); }

  function draw(c, d, t, playing, mode) {
    const x = c.getContext('2d'), W = c.width, H = c.height, now = performance.now(), dt = Math.min(0.1, (now - lastDraw) / 1000); lastDraw = now;
    const st = styleFor(d), L = LOOK[st], tl = d.timeline, CH = d.channels;
    const i = tl && tl.t.length ? rowAt(tl.t, t) : 0, ord = tl ? tl.o[i] : 0, row = tl ? tl.r[i] : 0, pat = tl ? tl.p[i] : 0;
    // channel levels, falling back gently between rows
    const k = Math.exp(-dt * 6);
    for (let ch = 0; ch < Math.min(CH, 64); ch++) { const v = playing && tl ? tl.vu[i * CH + ch] / 255 : 0; lvl[ch] = Math.max(lvl[ch] * k, v); }
    x.fillStyle = L.bg; x.fillRect(0, 0, W, H);
    x.textBaseline = 'middle';
    const bevel = (X, Y, w, h, inset) => { x.fillStyle = L.panel; x.fillRect(X, Y, w, h); x.fillStyle = inset ? L.lo : L.hi; x.fillRect(X, Y, w, 2); x.fillRect(X, Y, 2, h); x.fillStyle = inset ? L.hi : L.lo; x.fillRect(X, Y + h - 2, w, 2); x.fillRect(X + w - 2, Y, 2, h); };
    const box80 = (X, Y, w, h) => { x.strokeStyle = L.hi; x.lineWidth = 2; x.strokeRect(X + 3, Y + 3, w - 6, h - 6); x.strokeStyle = L.lo; x.strokeRect(X + 7, Y + 7, w - 14, h - 14); };
    const txt = (s, X, Y, size, col, al = 'left') => { x.font = `${size}px ${FONT}`; x.fillStyle = col; x.textAlign = al; x.fillText(s, X, Y); };
    const num = (v, n) => L.hex ? v.toString(16).toUpperCase().padStart(n, '0') : String(v).padStart(n, '0');
    const nRows = d.patterns && d.patterns[pat] ? d.patterns[pat].length : 64;
    const sp = tl && tl.sp && tl.sp.length ? [tl.sp[i * 2], tl.sp[i * 2 + 1]] : null;
    const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const title = (d.title || d.file || '').toUpperCase().slice(0, 40);
    const prog = ((st === 'ahx' ? d.tracker : st === 'dos' || st === 'opl' && d.tracker ? (st === 'opl' ? 'AdLib' : d.tracker) : L.name) || d.format || 'TRACKER').toUpperCase();

    // ---- header
    const HH = 196;
    if (L.text80) { x.fillStyle = L.panel; x.fillRect(0, 0, W, HH); box80(0, 0, W, HH); }
    else { bevel(0, 0, W, HH); }
    const tc = L.text80 ? L.text : L.text, lab = L.text80 ? L.hi : L.text;
    const fs = 30, y0 = 34, cx2 = 360;
    txt(prog, 24, y0, fs + 4, L.text80 ? L.rowNo : (st === 'pt' ? '#000' : L.text));
    txt((d.format || '').slice(0, 44), W - 24, y0, fs - 6, L.text80 ? L.hi : (st === 'pt' ? '#222' : L.hi), 'right');
    const field = (label, val, X, Y, w) => {
      txt(label, X, Y, fs - 4, lab);
      const bx = X + w - 110; if (!L.text80) bevel(bx, Y - 16, 106, 32, true); else { x.fillStyle = '#000000'; x.fillRect(bx, Y - 15, 106, 30); }
      txt(val, bx + 98, Y + 1, fs, L.text80 ? L.rowNo : st === 'pt' ? '#FFFFFF' : L.text, 'right');
    };
    const ords = d.orders ? d.orders.length : 0;
    field('POSITION', num(ord, 3) + '/' + num(Math.max(0, ords - 1), 3).slice(-3), 24, 82, 300);
    field(d.opl ? 'BLOCK' : 'PATTERN', num(pat, 3), 24, 122, 300);
    field('ROW', num(row, 2) + '/' + num(Math.max(0, nRows - 1), 2), 24, 162, 300);
    if (sp && sp[0]) { field('SPEED', String(sp[0]), cx2, 82, 230); field('TEMPO', String(sp[1]), cx2, 122, 230); }
    else { field('CHANNELS', String(CH), cx2, 82, 230); field('LENGTH', mmss(d.duration || 0), cx2, 122, 230); }
    field('TIME', mmss(t), cx2, 162, 230);
    // song name, and the meters (one per channel, shown as many as fit)
    const mx = 620, mw = W - mx - 24;
    if (!L.text80) bevel(mx, 62, mw, 120, true); else { x.fillStyle = '#000000'; x.fillRect(mx, 62, mw, 120); }
    txt(title || '(untitled)', mx + 10, 78, 24, L.text80 ? L.text : st === 'pt' ? '#FFFFFF' : L.text);
    const mn = Math.min(CH, 32), bw = (mw - 20) / mn;
    for (let ch = 0; ch < mn; ch++) {
      const v = lvl[ch], h = Math.round(v * 80), bx = mx + 10 + ch * bw;
      for (let s = 0; s < 16; s++) { const sy = 176 - (s + 1) * 5; const on = s < h / 5; x.fillStyle = on ? (s > 12 ? L.meter[2] : s > 9 ? L.meter[1] : L.meter[0]) : L.dim; x.globalAlpha = on ? 1 : 0.35; x.fillRect(bx + 1, sy, Math.max(2, bw - 3), 3); }
      x.globalAlpha = 1;
    }

    // ---- the instrument list (DISPLAY key)
    const top = HH + 6, bottom = H - 6;
    if (mode === 1) {
      if (!L.text80) bevel(0, top, W, bottom - top, true); else box80(0, top, W, bottom - top);
      const names = (d.names || []).map((n, j) => [j, n]).filter(([, n]) => n && n.trim());
      txt(d.engine === 'adplug' ? 'INSTRUMENTS' : 'SAMPLES / INSTRUMENTS', 24, top + 26, 28, L.rowNo);
      const per = Math.floor((bottom - top - 56) / 26), cols = Math.max(1, Math.ceil(names.length / per));
      names.slice(0, per * 2).forEach(([j, n], q) => { const col = Math.floor(q / per), yy = top + 58 + (q % per) * 26; txt(num(j + 1, 2) + ' ' + n.slice(0, 30), 24 + col * (W / 2), yy, 24, L.data); });
      if (!names.length) txt('(no names in this file)', 24, top + 60, 24, L.dim);
      void cols; return;
    }

    // ---- the pattern: rows scroll up past the play row in the middle
    if (!L.text80) { bevel(0, top, W, bottom - top, true); x.fillStyle = L.bg; x.fillRect(3, top + 3, W - 6, bottom - top - 6); } else box80(0, top, W, bottom - top);
    const rows = d.patterns && d.patterns[pat] ? d.patterns[pat] : [];
    const cell0 = rows[0] || [], cw = Math.max(6, ...cell0.map(s => (s || '').length));
    // how many channels fit, and at what size
    const left = 18, rnW = 3, avail = W - left * 2;
    x.font = `100px ${FONT}`; const adv = x.measureText('0').width / 100;
    let show = CH, size = Math.min(30, avail / ((rnW + 1 + show * (cw + 1)) * adv));
    if (size < 15) { show = Math.max(1, Math.floor((avail / (15 * adv) - rnW - 1) / (cw + 1))); size = Math.min(30, avail / ((rnW + 1 + show * (cw + 1)) * adv)); }
    const ch0 = 0;
    const charW = size * adv, rowH = Math.round(size * 0.95), headY = top + 22;
    // channel headers
    for (let ch = 0; ch < show; ch++) {
      const cx = left + (rnW + 1 + ch * (cw + 1)) * charW;
      const nm = d.chNames ? d.chNames[ch0 + ch] : 'CH' + String(ch0 + ch + 1).padStart(2, '0');
      x.fillStyle = L.text80 ? L.lo : L.panel; x.fillRect(cx - charW * 0.3, headY - 13, cw * charW + charW * 0.2, 26);
      txt(nm + (show < CH && ch === show - 1 ? `  (${show}/${CH})` : ''), cx, headY, Math.min(24, size), L.text80 ? L.text : st === 'pt' ? '#000' : L.text);
    }
    const areaTop = headY + 18, areaH = bottom - areaTop - 8, mid = areaTop + Math.floor(areaH / 2 / rowH) * rowH;
    x.save(); x.beginPath(); x.rect(4, areaTop, W - 8, areaH); x.clip();
    // the play bar
    x.fillStyle = L.bar; x.fillRect(4, mid, W - 8, rowH);
    // channel separators
    x.fillStyle = L.sep; for (let ch = 1; ch <= show; ch++) { const sx = left + (rnW + 1 + ch * (cw + 1)) * charW - charW * 0.6; x.fillRect(sx, areaTop, 2, areaH); }
    const vis = Math.ceil(areaH / rowH) + 1, first = row - Math.floor((mid - areaTop) / rowH);
    for (let v = 0; v < vis; v++) {
      const r = first + v; if (r < 0 || r >= rows.length) continue;
      const yy = areaTop + v * rowH + rowH / 2, cur = r === row, beat = r % 4 === 0;
      if (!cur && beat && !L.text80) { x.fillStyle = 'rgba(255,255,255,.045)'; x.fillRect(4, yy - rowH / 2, W - 8, rowH); }
      txt(num(r, 2).padStart(rnW, ' '), left, yy, size, cur ? L.barText : beat ? L.rowNo : L.dim);
      const cells = rows[r];
      for (let ch = 0; ch < show; ch++) {
        const s = (cells[ch0 + ch] || ''), cx = left + (rnW + 1 + ch * (cw + 1)) * charW;
        if (cur) { txt(s, cx, yy, size, L.barText); continue; }
        if (L.fields) {
          // each field (note, instrument, volume, effect) in its own colour; empty ones dim
          let px2 = cx; s.split(' ').forEach((f, fi) => { const empty = /^[.\-=^~ ]+$/.test(f) && !/^(===|\^\^\^)$/.test(f); txt(f, px2, yy, size, empty ? L.dim : (L.fields[fi] || L.data)); px2 += (f.length + 1) * charW; });
        } else txt(s, cx, yy, size, /^[.\- ]+$/.test(s.replace(/[.\-]{2,3}/g, '')) && !/[A-G][-#]\d/.test(s) ? L.dim : L.data);
      }
    }
    x.restore();
    // CRT glass: scanlines
    x.fillStyle = 'rgba(0,0,0,.18)'; for (let yy = 0; yy < H; yy += 3) x.fillRect(0, yy, W, 1);
  }

  // which files the floppy deck plays as tracker modules / PC music (the same list as the main process)
  const EXT = new Set(('mod mptm s3m xm it 667 669 amf ams c67 cba dbm digi dmf dsm dsym dtm etx far fc fc13 fc14 fmt fst ftm imf ims ice j2b ' +
    'm15 mdl med mms mt2 mtm nst okt plm psm pt36 ptm puma rtm sfx sfx2 smod st26 stk stm stx stp symmod tcb gmc gtk gt2 ult unic wow xmf gdm mo3 oxm umx ' +
    'fnk liq stim ahx thx hvl a2m a2t adl amd bam bmf cff cmf d00 dfm dmo dro dtm got ha2 hsc hsp hsq sqx sdb agd jbm ksm laa lds mad mdi mkj msc mtk mtr mus ' +
    'pis plx rac rad raw rix rol sa2 sat sci sng sop xad xms xsm wlf adlib vgm vgz').split(' '));
  const PREFIX = /^(mod|fnk|liq|stim|ahx|thx|hvl|med|okt|xm|s3m|it|669|mtm|ptm|ult|far|dmf|psm|gdm|mdl|rtm|stm|stx)\.[^.\\/]+$/i;
  S.isTrackerPath = p => { const b = String(p || '').replace(/#\d+$/, '').split(/[\\/]/).pop(); const m = /\.([^.]+)$/.exec(b); return (m && EXT.has(m[1].toLowerCase())) || PREFIX.test(b); };
  // AdLib formats (played by AdPlug); id Software's .imf unless it is an Imago Orpheus module - the screen corrects that once loaded
  const ADLIB = new Set('a2m a2t adl amd bam bmf cff cmf d00 dfm dmo dro dtm got ha2 hsc hsp hsq sqx sdb agd jbm ksm laa lds mad mdi mkj msc mtk mtr mus pis plx rac rad raw rix rol sa2 sat sci sng sop xad xms xsm wlf adlib imf'.split(' '));
  S.isAdlibPath = p => { const m = /\.([^.\\/]+)$/.exec(String(p || '')); return !!(m && ADLIB.has(m[1].toLowerCase())); };
  S.trackerScreen = { draw, styleFor };
})(window.S = window.S || {});
