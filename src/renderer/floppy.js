// The floppy (MIDI) deck: an open 3.5" floppy drive (top cover off, works showing) beside an MT-90s style display panel.
// A disk slides in through the bezel; its shutter is pushed open by the lever, the holder drops it onto the spindle with a
// clunk, the motor spins up and the head steps out to track 0 and reads. Each song is read off the disk before it plays,
// like the MT-90s loading a Standard MIDI File into memory. All the drive's sounds are synthesized.
(function (S) {
  const A = S.floppyArt, G = A.G, Q = A.Q, el = S.el;
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const px = mm => mm * Q + 'px';
  const OUT = 84;                  // how far (mm) the disk is from its seat when it is handed in / pulled out (its front just in the slot)
  const POP = 22;                  // how far it sticks out after an eject
  const isMidi = p => /\.(mid|midi|kar|rmi|smf|hmp|hmq)$/i.test(p || '');
  S.isMidiPath = isMidi;
  const isTrk = p => !!(S.isTrackerPath && S.isTrackerPath(p));

  // ================================================================================================== synthesized sounds
  class Sfx {
    io() { if (!S.meter.ensure()) return null; S.meter.resume(); return S.fx.sfx ? S.fx.sfx() : null; }
    noiseBuf(ctx) { if (this._nb && this._nb.sampleRate === ctx.sampleRate) return this._nb; const n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return (this._nb = b); }
    noise({ t, dur, type = 'bandpass', f = 2000, q = 1, gain = 0.2, attack = 0.002, dest }) {
      const o = this.io(); if (!o) return; const { ctx, out } = o, T = t ?? ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf(ctx); src.loop = true;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(gain, T + attack); g.gain.exponentialRampToValueAtTime(0.0001, T + dur);
      src.connect(fl).connect(g).connect(dest || out); src.start(T, Math.random() * 0.8); src.stop(T + dur + 0.02);
    }
    tone({ t, f, dur, gain = 0.2, type = 'sine', f2, dest }) {
      const o = this.io(); if (!o) return; const { ctx, out } = o, T = t ?? ctx.currentTime;
      const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(f, T); if (f2) osc.frequency.exponentialRampToValueAtTime(f2, T + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(gain, T + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, T + dur);
      osc.connect(g).connect(dest || out); osc.start(T); osc.stop(T + dur + 0.02);
    }
    now() { const o = this.io(); return o ? o.ctx.currentTime : 0; }
    // one stepper step: a sharp tick with a little body from the carriage
    step(t, k = 1) { this.noise({ t, dur: 0.012, f: 2300, q: 2.5, gain: 0.32 * k }); this.tone({ t, f: 175, f2: 120, dur: 0.03, gain: 0.22 * k }); this.tone({ t, f: 1150, dur: 0.008, gain: 0.05 * k }); }
    // n steps, ms apart; the steps that hit the stop at track 0 thud (the classic recalibrate grind)
    seek(n, ms = 6, t0, bump = 0) {
      const T = t0 ?? this.now() + 0.01;
      for (let i = 0; i < n; i++) this.step(T + i * ms / 1000, 0.85 + Math.random() * 0.3);
      for (let i = 0; i < bump; i++) { const t = T + (n + i) * ms / 1000; this.step(t, 1.2); this.tone({ t, f: 90, f2: 70, dur: 0.05, gain: 0.35 }); }
      return (n + bump) * ms;
    }
    // the read: soft ticks as the head settles and the data goes by
    readTick(t) { this.noise({ t, dur: 0.006, f: 5200, q: 3, gain: 0.05 }); }
    motor(on, fast) {
      const o = this.io(); if (!o) return; const { ctx, out } = o, T = ctx.currentTime;
      if (on && !this._m) {
        const g = ctx.createGain(); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(1, T + 0.35);
        const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.setValueAtTime(45, T); hum.frequency.linearRampToValueAtTime(100, T + 0.4);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; const hg = ctx.createGain(); hg.gain.value = 0.035;
        hum.connect(lp).connect(hg).connect(g);
        const ns = ctx.createBufferSource(); ns.buffer = this.noiseBuf(ctx); ns.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.8; const ng = ctx.createGain(); ng.gain.value = 0.05;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 5; const lg = ctx.createGain(); lg.gain.value = 0.02; lfo.connect(lg).connect(ng.gain);     // 300 rpm flutter
        ns.connect(bp).connect(ng).connect(g);
        g.connect(out); hum.start(T); ns.start(T); lfo.start(T);
        this._m = { g, stop: t => { [hum, ns, lfo].forEach(n => n.stop(t)); } };
      } else if (!on && this._m) {
        const m = this._m; this._m = null; m.g.gain.cancelScheduledValues(T); m.g.gain.setValueAtTime(m.g.gain.value, T); m.g.gain.linearRampToValueAtTime(0, T + (fast ? 0.1 : 0.5)); m.stop(T + (fast ? 0.12 : 0.6));
      }
    }
    slide(dur, k = 1) { this.noise({ dur, f: 2600, q: 0.6, gain: 0.07 * k, attack: dur * 0.3 }); this.noise({ dur: dur * 0.9, f: 800, q: 0.9, gain: 0.04 * k, attack: dur * 0.2 }); }
    shutter() { const t = this.now(); this.noise({ t, dur: 0.03, f: 6500, q: 2, gain: 0.12 }); this.tone({ t, f: 2650, dur: 0.06, gain: 0.04 }); }
    clunk() {
      const t = this.now();
      this.tone({ t, f: 115, f2: 70, dur: 0.14, gain: 0.55 }); this.noise({ t, dur: 0.05, type: 'lowpass', f: 1600, gain: 0.45 });
      this.tone({ t: t + 0.004, f: 1880, dur: 0.09, gain: 0.05 }); this.tone({ t: t + 0.004, f: 2760, dur: 0.07, gain: 0.035 });
    }
    button() { const t = this.now(); this.noise({ t, dur: 0.008, f: 4200, q: 2, gain: 0.18 }); this.tone({ t, f: 760, dur: 0.02, gain: 0.08 }); }
    eject() {
      const t = this.now() + 0.06;
      this.tone({ t, f: 240, f2: 120, dur: 0.07, gain: 0.45 }); this.noise({ t, dur: 0.04, type: 'lowpass', f: 2000, gain: 0.35 });
      this.tone({ t, f: 1450, dur: 0.18, gain: 0.05 }); this.tone({ t, f: 2150, dur: 0.12, gain: 0.035 });
    }
  }

  // ================================================================================================== the stage
  class FloppyStage {
    constructor(host) {
      this.host = host; this.album = null; this.disc = 'A'; this.inserted = false; this.ejected = false; this.busy = false;
      this.d = OUT; this.z = 0; this.open = 0; this.track = 0; this.spin = 0; this.spinV = 0; this.motorOn = false; this.led = 0; this.lift = 1;
      this.sfx = new Sfx(); this.data = null; this.dataFor = null; this.lv = new Float32Array(16); this.ni = 0; this.lastT = -1; this.lcdMode = 0;
      this.build(); this._ro = new ResizeObserver(() => this.layout()); this._ro.observe(host);
      this.font = null; window.api.midiFont && window.api.midiFont().then(f => { this.font = f; }).catch(() => {});
    }
    // ---- DOM
    build() {
      const box = (cls, w, h, x0, y0, z, kids = []) => { const n = el('div', { class: 'fdp-l ' + cls }, ...kids); Object.assign(n.style, { width: px(w), height: px(h), left: px(x0), top: px(y0), transform: `translateZ(${px(z)})` }); return n; };
      const cv = (c, cls) => { c.className = cls || ''; return c; };
      this.root = el('div', { class: 'fdp' });
      this.view = el('div', { class: 'fdp-view' });
      this.drive = el('div', { class: 'fdp-drive' });
      // chassis floor, spindle rotor, flex cable, lead screw
      this.baseL = box('base', G.DW, G.BEZ, 0, 0, 0, [cv(A.base())]);
      const rot = A.rotor(); this.rotorC = cv(rot, 'fdp-rotor');
      this.rotorL = box('rotor', rot.width / Q, rot.height / Q, G.HUB.x - rot.width / Q / 2, G.HUB.y - rot.height / Q / 2, 1.5, [this.rotorC]);
      this.flex = S.svg('svg', { class: 'fdp-flex', viewBox: `0 0 ${G.DW} ${G.BEZ}`, width: G.DW * Q, height: G.BEZ * Q });
      this.flexPath = S.svg('path', { d: '', fill: 'none', stroke: '#c2702b', 'stroke-width': 4, 'stroke-opacity': 0.9, 'stroke-linecap': 'round' });
      this.flexEdge = S.svg('path', { d: '', fill: 'none', stroke: '#6b3510', 'stroke-width': 4.6, 'stroke-opacity': 0.6, 'stroke-linecap': 'round' });
      this.flexTr = S.svg('path', { d: '', fill: 'none', stroke: '#e7a868', 'stroke-width': 0.35, 'stroke-dasharray': '0.35 0.9', 'stroke-opacity': 0.8 });
      this.flex.append(this.flexEdge, this.flexPath, this.flexTr);
      this.flexL = box('flex', G.DW, G.BEZ, 0, 0, 2.2, [this.flex]);
      this.screwEl = el('div', { class: 'fdp-screw' });
      this.screwL = box('screw', 3.4, 41, G.SCREWX - 1.7, 23, 3.5, [this.screwEl]);
      // the disk (built when an album is set): media under the shell, shutter on top, edges
      this.diskL = box('disk', 90, 94, G.SEAT.x, G.SEAT.y, 6, []);
      this.diskShadow = box('dshadow', 90, 94, G.SEAT.x, G.SEAT.y, 0.6, []);
      this.diskL.style.visibility = this.diskShadow.style.visibility = 'hidden';
      // the holder and its lever
      this.holderL = box('holder', G.DW, G.BEZ, 0, 0, 8.6, [cv(A.holder())]);
      const lv = A.lever(); this.leverC = cv(lv.c, 'fdp-lever'); this.leverC.style.transformOrigin = `${lv.px}px ${lv.py}px`;
      this.leverL = box('lever', lv.c.width / Q, lv.c.height / Q, G.PIVOT.x - lv.px / Q, G.PIVOT.y - lv.py / Q, 9.2, [this.leverC]);
      // the head carriage
      this.carC = cv(A.carriage(), 'fdp-car');
      this.carL = box('car', A.CAR.w, A.CAR.h, G.HUB.x - A.CAR.hx, 0, 9.6, [this.carC]);
      // side walls and the bezel (top, front face with the slot, eject button and busy light)
      const HW = 12.7;
      const wall = (x0, flip) => { const n = el('div', { class: 'fdp-l fdp-wall' }); Object.assign(n.style, { width: px(HW), height: px(G.BEZ), left: px(x0 - HW / 2), top: 0, transform: `translateZ(${px(HW / 2)}) rotateY(${flip ? 90 : -90}deg)` }); return n; };
      const back = el('div', { class: 'fdp-l fdp-wall back' }); Object.assign(back.style, { width: px(G.DW), height: px(6), left: 0, top: px(-3), transform: `translateZ(${px(3)}) rotateX(90deg)` });
      this.bezTop = box('beztop', G.DW, 12, 0, G.BEZ, HW, [cv(A.bezelTop())]);
      const bf = el('div', { class: 'fdp-l fdp-bezfront' }, cv(A.bezelFront(Q, HW)));
      Object.assign(bf.style, { width: px(G.DW), height: px(HW), left: 0, top: px(G.DD - HW / 2), transform: `translateZ(${px(HW / 2)}) rotateX(-90deg)` });
      this.ledEl = el('div', { class: 'fdp-led' }); Object.assign(this.ledEl.style, { left: px(9.4), top: px(9.5), width: px(4.2), height: px(1.2) }); bf.append(this.ledEl);
      this.ejectBtn = el('button', { class: 'fdp-eject', title: 'Eject', onclick: () => S.app.eject() }); Object.assign(this.ejectBtn.style, { left: px(80), top: px(8.6), width: px(14), height: px(3) }); bf.append(this.ejectBtn);
      this.drive.append(this.baseL, this.rotorL, this.flexL, this.screwL, this.diskShadow, this.diskL, this.holderL, this.leverL, this.carL, wall(0, false), wall(G.DW, true), back, this.bezTop, bf);
      this.drive.addEventListener('dblclick', () => S.app.togglePlay());
      this.view.append(this.drive);
      this.buildPanel();
      this.root.append(this.view, this.panel); this.host.append(this.root);
      this.place(); this.layout();
      requestAnimationFrame(() => this.drawLcd(0, { hasTrack: false, trackTime: 0, playing: false }));
    }
    // the MT-90s style panel: LCD and the keys
    buildPanel() {
      const key = (label, cap, title, fn, cls = '') => el('div', { class: 'fdp-k' }, el('button', { class: 'fdp-key ' + cls, title, onclick: fn }, label), el('span', {}, cap));
      const app = () => S.app;
      this.lcd = el('canvas', { class: 'fdp-lcd', width: 960, height: 400 });
      this.scr = el('canvas', { class: 'fdp-scr', width: 1024, height: 768 });
      this.panel = el('div', { class: 'fdp-panel' },
        el('div', { class: 'fdp-brand' }, el('b', {}, 'DIGI-DECK'), el('span', {}, 'MT-DD  MUSIC PLAYER')),
        el('div', { class: 'fdp-lcdbox' }, this.lcd),
        el('div', { class: 'fdp-scrbox' }, el('div', { class: 'fdp-scrglass' }, this.scr), el('div', { class: 'fdp-scrlabel' }, el('span', {}, 'DIGI-DECK'), el('i', {}))),
        el('div', { class: 'fdp-row' },
          key('⏮', 'SONG', 'Previous song', () => app().prev()), key('▶/■', 'PLAY/STOP', 'Play / stop', () => { if (app().stopped || app().finished || !app().audio.src) app().togglePlay(); else app().stop(); }, 'play'),
          key('⏭', 'SONG', 'Next song', () => app().next())),
        el('div', { class: 'fdp-row' },
          key('‖', 'PAUSE', 'Pause', () => app().togglePlay()), key('▤', 'DISPLAY', 'Change the display: parts / lyrics / title (on the PC screen: patterns / instruments)', () => { this.lcdMode = (this.lcdMode + 1) % 3; }),
          key('⏏', 'EJECT', 'Eject the disk', () => app().eject())),
        el('div', { class: 'fdp-row' }, key('−', 'VOLUME', 'Volume down', () => app().volume(-0.08)), key('+', 'VOLUME', 'Volume up', () => app().volume(0.08))),
        el('div', { class: 'fdp-grille' }), this.logo = el('img', { class: 'fdp-logo other', src: '../../assets/floppy/logo-other.png', alt: '', draggable: 'false' }));
    }
    layout() {
      const W = this.host.clientWidth, H = this.host.clientHeight; if (!W || !H) return;
      // design space: the drive view is VW x VH px (at Q px per mm), the panel PW x PH. The panel (the remote, with its LCD) gets
      // a scale of its own - as big as the room beside the drive allows - so its keys and display are easy to read
      const VW = 1180, VH = 1900, PW = 560, PH = 900, gap = 36;
      const k = Math.min((H - 30) / VH, (W * 0.56) / VW);
      const room = W - VW * k - gap - 40;
      const pk = Math.max(0.3, Math.min((H - 30) / PH, room / PW, 1.25));
      const tw = VW * k + gap + PW * pk, x0 = Math.max(10, (W - tw) / 2), y0 = (H - VH * k) / 2;
      Object.assign(this.view.style, { width: VW + 'px', height: VH + 'px', transform: `scale(${k})`, left: x0 + 'px', top: y0 + 'px' });
      Object.assign(this.panel.style, { left: x0 + VW * k + gap + 'px', top: (H - PH * pk) / 2 + 'px', transform: `scale(${pk})`, width: PW + 'px', height: PH + 'px' });
    }
    // ---- moving parts
    place() {
      const D = this.diskL, y = G.SEAT.y + this.d, z = this.z;
      D.style.top = px(y); this.diskShadow.style.top = px(y + 1.2);
      this.diskShadow.style.opacity = this.d > 0.5 ? 0.85 : 0.95;
      D.style.transform = `translateZ(${px(4.6 + z)})`;
      if (this.shut) this.shut.style.transform = `translateX(${px(G.SHUT.travel * (1 - this.open))})`;
      if (this.mediaC) this.mediaC.style.transform = `rotate(${this.spin}deg)`;
      this.holderL.style.transform = `translateZ(${px(8.6 + z * 0.9)})`;
      const th = G.LEVER_REST + (G.LEVER_OPEN - G.LEVER_REST) * this.open;
      this.leverC.style.transform = `rotate(${th}rad)`;
      this.leverL.style.transform = `translateZ(${px(9.2 + z * 0.9)})`;
      const hy = G.headY(this.track), cy = hy - A.CAR.hy;
      this.carL.style.top = px(cy); this.carL.style.transform = `translateZ(${px(9.4 + this.lift * 1.6 + z * 0.5)})`;
      // flex cable from the carriage's left side, looping to the board's connector at the back left
      const fx = G.RODX - 1.5, fy = cy + 4;
      const d = `M ${fx} ${fy} C ${fx - 12} ${fy}, ${11} ${fy + 9}, ${11} ${fy - 3} S ${14} ${9.5}, ${21} ${9.5}`;
      this.flexPath.setAttribute('d', d); this.flexEdge.setAttribute('d', d); this.flexTr.setAttribute('d', d);
      this.screwEl.style.backgroundPositionY = px(-this.track * G.TPI * 4);
      this.rotorC.style.transform = `rotate(${this.spin}deg)`;
      this.ledEl.classList.toggle('on', this.led > 0);
    }
    // ---- the disk
    async buildDisk(album) {
      const lab = album[`label_${(this.disc || 'A').toLowerCase()}`] || album.label_a;
      const img = lab ? await S.loadImage(lab).catch(() => null) : null;
      if (A.whenModel) await new Promise(r => { A.whenModel(album, r); setTimeout(r, 4000); });      // (the 3D model's disk)
      const shell = A.disk(album, { hole: true, label: img, noShutter: true });
      const sh = G.SHUT, sc = A.shutter(Q);
      const m = A.media(Q); m.className = 'fdp-media';
      const mw = m.width / Q;
      Object.assign(m.style, { left: px(G.HUBD.x - mw / 2), top: px(G.HUBD.y - mw / 2), width: px(mw), height: px(mw) });
      shell.className = 'fdp-shell';
      sc.className = 'fdp-shut'; Object.assign(sc.style, { left: px(sh.x - 0.5), top: px(-0.2), width: px(sh.w + 1), height: px(sh.h + 1) });
      // a 3.3 mm edge all round (the shell's colour, darker)
      const col = A.colorOf(album).c, edge = A.shade(col, -0.35);
      const wall = (cls, st) => { const n = el('div', { class: 'fdp-dedge ' + cls }); Object.assign(n.style, st, { background: edge }); return n; };
      const T = G.DISK.t;
      const walls = [wall('b', { left: 0, top: px(94 - T / 2), width: px(90), height: px(T), transform: `translateZ(${px(-T / 2)}) rotateX(-90deg)` }),
        wall('l', { left: px(-T / 2), top: 0, width: px(T), height: px(94), transform: `translateZ(${px(-T / 2)}) rotateY(-90deg)` }),
        wall('r', { left: px(90 - T / 2), top: 0, width: px(T), height: px(94), transform: `translateZ(${px(-T / 2)}) rotateY(90deg)` })];
      this.diskL.replaceChildren(m, shell, sc, ...walls);
      this.mediaC = m; this.shut = sc;
      this.diskShadow.replaceChildren(el('div', { class: 'fdp-shadowbox' }));
      this.diskL.style.visibility = this.diskShadow.style.visibility = '';
      this.place();
    }
    hideDisk() { this.diskL.style.visibility = this.diskShadow.style.visibility = 'hidden'; }
    // tween a few of the moving values together
    tween(to, ms, fn = ease, onStep) {
      const from = {}; for (const k in to) from[k] = this[k];
      return new Promise(res => {
        const t0 = performance.now();
        const f = now => {
          const p = Math.min(1, (now - t0) / ms), e = fn(p);
          for (const k in to) this[k] = from[k] + (to[k] - from[k]) * e;
          if (onStep) onStep(p); this.place();
          if (p < 1 && !this.dead) requestAnimationFrame(f); else res();
        };
        requestAnimationFrame(f);
      });
    }
    // the disk goes in: pushed to the latch, the shutter is opened by the lever on the way, then it drops onto the hub
    async insert() {
      this.busy = true; this.ejected = false;
      this.d = Math.max(this.d, 0); this.z = 2; this.lift = 1; this.place();
      const d0 = this.d, slideMs = 380 + d0 * 6.5;
      this.sfx.slide(slideMs / 1000, 0.9);
      let clicked = false;
      await this.tween({ d: 6 }, slideMs, easeOut, () => {
        // the shutter opens over the last ~20 mm (the lever's pin is in the shutter's notch)
        const o = S.clamp((20 - this.d) / 16, 0, 1); this.open = o;
        if (o > 0 && !clicked) { clicked = true; this.sfx.shutter(); }
      });
      // over the latch: in the last few mm and down onto the spindle
      await this.tween({ d: 0, open: 1 }, 120, ease);
      this.sfx.clunk();
      await this.tween({ z: 0 }, 110, easeOut);
      this.inserted = true; this.busy = false;
    }
    // the drive notices the disk: motor on, recalibrate to track 0, read the directory, motor off
    async mount() {
      this.led = 1; this.motor(true); this.place();
      await sleep(320);
      await this.lowerHead();
      await this.seekTo(0, true);
      await this.readAt(0, 520); await this.seekTo(1); await this.readAt(1, 380);
      this.led = 0; this.place();
      this.motorLater();
    }
    async lowerHead() { if (this.lift < 0.5) return; this.sfx.noise({ dur: 0.012, f: 3800, q: 2, gain: 0.1 }); await this.tween({ lift: 0 }, 90, easeOut); }
    motor(on) { this.motorOn = on; this.sfx.motor(on); clearTimeout(this._mt); }
    motorLater(ms = 1600) { clearTimeout(this._mt); this._mt = setTimeout(() => { this.motorOn = false; this.sfx.motor(false); }, ms); }
    // the head stepping from track to track (6 ms a step); recal: run out past track 0 and thud against the stop
    async seekTo(tr, recal = false) {
      const from = recal ? Math.max(this.track, 6) : this.track, n = Math.round(Math.abs(tr - from)), ms = 6;
      if (recal) { this.track = from; this.place(); }
      if (!n && !recal) return;
      const total = this.sfx.seek(n, ms, undefined, recal ? 4 : 0);
      await this.tween({ track: tr }, Math.max(40, n * ms), t => t);
      if (recal) await sleep(Math.max(0, total - n * ms));
      await sleep(15);                                         // head settle
    }
    async readAt(tr, ms) {
      const t0 = this.sfx.now();
      for (let t = 0.03; t < ms / 1000; t += 0.2 + Math.random() * 0.06) this.sfx.readTick(t0 + t);
      this.track = tr; this.led = 1; this.place();
      await sleep(ms);
    }
    // a song is loaded: seek to where its file sits on the disk and read it, track by track
    async readSong(i) {
      const a = this.album, t = a && a.tracks[i]; if (!t) return;
      const start = 2 + (i * 7 + (A.hash(t.path || '') % 5)) % 70, len = 2 + Math.min(6, Math.round((t.duration || 120) / 90));
      this.led = 1; if (!this.motorOn) { this.motor(true); await sleep(380); } else this.motor(true);
      await this.lowerHead();
      await this.seekTo(start);
      for (let k = 0; k < len; k++) { await this.readAt(start + k, 170 + Math.random() * 90); if (k < len - 1) await this.seekTo(start + k + 1); }
      // the drive goes quiet before the music starts: the drive's sounds never play over it
      this.led = 0; this.place(); clearTimeout(this._mt); this.motorOn = false; this.sfx.motor(false, true); await sleep(160);
    }
    // eject: button, the holder lifts, the springs push the disk out and the shutter snaps shut
    async eject() {
      if (!this.inserted || this.busy) return;
      this.busy = true; this.sfx.button();
      this.ejectBtn.classList.add('down'); setTimeout(() => this.ejectBtn.classList.remove('down'), 160);
      this.motor(false); this.led = 0;
      await sleep(70);
      this.sfx.eject();
      await this.tween({ z: 2, lift: 1 }, 90, easeOut);
      await this.tween({ d: POP, open: 0 }, 260, easeOut);
      this.inserted = false; this.ejected = true; this.busy = false;
    }
    // pull it the rest of the way out (towards the viewer)
    async pullOut(ms = 520) {
      this.sfx.slide(ms / 1000, 0.7);
      await this.tween({ d: OUT }, ms, ease);
    }
    // ---- the deck interface
    async setAlbum(album) {
      const same = this.album && album && this.album.id && this.album.id === album.id && this.inserted;
      const prev = this.album;
      this.album = album; this.data = null; this.dataFor = null;
      if (!album) { this.hideDisk(); return; }
      this.disc = S.sidesOf(album.tracks)[0] || 'A';
      if (same) { await this.buildDisk(album); return; }
      // another disk is in: out it comes first
      if (prev && (this.inserted || this.ejected)) { if (this.inserted) await this.eject(); await this.pullOut(420); this.hideDisk(); }
      this.inserted = false; this.ejected = false; this.d = OUT; this.open = 0; this.z = 2; this.lift = 1;
      await this.buildDisk(album);
      if (this.quiet) {                                  // the library animation brings it and calls finishArrive
        this.hideDisk(); this.waiting = true;
        this.arrived = new Promise(res => { this._arrived = res; setTimeout(() => { if (this.waiting) this.finishArrive(); }, 20000); });
        return;
      }
      await this.arrive();
    }
    async arrive(fade = true) {
      this.waiting = false;
      this.diskL.style.visibility = this.diskShadow.style.visibility = '';
      if (fade) this.diskL.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
      await this.insert(); await this.mount();
    }
    async finishArrive() { if (!this.waiting) return; this.quiet = false; await this.arrive(false); if (this._arrived) this._arrived(); }
    // where the disk is handed in (screen rect of the disk at its out position), for the library animation
    recordRect() { const r = this.diskL.getBoundingClientRect(); return r; }
    hideRecord(h) { if (h) this.hideDisk(); else if (this.album) { this.diskL.style.visibility = this.diskShadow.style.visibility = ''; } }
    currentSide() { return this.disc; }
    async flipTo(side) {
      if (side === this.disc && this.inserted) return;
      if (this.inserted) await this.eject();
      if (this.ejected) await this.pullOut(420);
      this.disc = side; this.d = OUT; this.open = 0; this.z = 2;
      await this.buildDisk(this.album); await this.insert(); await this.mount();
    }
    async loadTape() { if (!this.ejected) return; await this.insert(); await this.mount(); }
    ensureLoaded() { return this.loadTape(); }
    // called by the player before each song starts: read it off the disk while the synthesizer renders it
    // (a skipped-to song: just a blip - one quick step of the head and a read tick - instead of the whole read)
    async blip(i) {
      const a = this.album, t = a && a.tracks[i]; if (!t) return;
      this.led = 1; this.place(); const tr = 2 + (i * 7 + (A.hash(t.path || '') % 5)) % 70;
      this.sfx.seek(1, 6); this.sfx.readTick(this.sfx.now() + 0.03);
      await this.tween({ track: tr }, 90, ease); await sleep(70);
      this.led = 0; this.place();
    }
    async beforePlay(i, opts = {}) {
      const t = this.album && this.album.tracks[i]; if (!t) return;
      if (!this.inserted) { if (this.ejected) await this.loadTape(); else if (this.waiting) await this.arrived; }
      const prep = isMidi(t.path) && window.api.midiPrepare ? window.api.midiPrepare(t.path).catch(() => null)
        : isTrk(t.path) && window.api.trackerPrepare ? window.api.trackerPrepare(t.path).catch(() => null) : Promise.resolve(null);
      this.status = 'LOADING'; this.loadName = t.title;
      await Promise.all([opts.skip && this.inserted && !this.motorOn ? this.blip(i) : opts.skip && this.inserted ? (async () => { this.motor(false, true); await sleep(120); await this.blip(i); })() : this.readSong(i), prep]);
      this.status = '';
    }
    setMulti() {}
    // ---- per frame: spin, the part meters, the display
    frame(dt, st) {
      // spindle at 300 rpm while the motor runs
      const want = this.motorOn ? 1800 : 0; this.spinV += (want - this.spinV) * Math.min(1, dt * 3);
      if (this.spinV > 1) { this.spin = (this.spin + this.spinV * dt) % 360; if (this.mediaC) this.mediaC.style.transform = `rotate(${this.spin}deg)`; this.rotorC.style.transform = `rotate(${this.spin}deg)`; }
      this.ledEl.classList.toggle('on', this.led > 0);
      this.updateParts(dt, st);
      const tr = this.album && st.hasTrack ? this.album.tracks[st.trackIndex] : null, pc = !!(tr && isTrk(tr.path));
      if (pc !== this.pc) { this.pc = pc; this.panel.classList.toggle('pc', pc); }
      // MIDI, a tracker module, AdLib music, or the Sound Blaster badge for anything else (and while no song is up)
      this.setLogo(!tr ? 'other' : isMidi(tr.path) ? 'midi' : !pc ? 'other' : this.tdata ? (this.tdata.engine === 'adplug' || (this.tdata.engine === 'vgm' && this.tdata.opl) ? 'adlib' : this.tdata.engine === 'vgm' ? 'other' : 'tracker')
        : /\.vg[mz]$/i.test(tr.path) ? 'other' : S.isAdlibPath(tr.path) ? 'adlib' : 'tracker');
      if (pc) this.drawScreen(dt, st, tr); else this.drawLcd(dt, st);
    }
    // the badge on the remote: General MIDI, the tracker logo, or the AdLib note, for what is playing
    setLogo(kind) { if (kind === this._logo) return; this._logo = kind; this.logo.src = '../../assets/floppy/logo-' + kind + '.png'; this.logo.className = 'fdp-logo ' + kind; }
    // the PC screen: the tracker the song was written in, its patterns scrolling as it plays
    drawScreen(dt, st, tr) {
      const c = this.scr, d = this.tdata;
      if (!d) {
        const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
        x.fillStyle = '#AAAAAA'; x.font = '34px VT323, monospace'; x.textAlign = 'left'; x.textBaseline = 'top';
        const blink = Math.floor(performance.now() / 500) % 2 ? '_' : ' ';
        x.fillText('C:\\MUSIC> LOAD ' + (tr.title || '').toUpperCase().slice(0, 34), 30, 30); x.fillText('READING PATTERNS...' + blink, 30, 72); return;
      }
      S.trackerScreen.draw(c, d, st.trackTime || 0, !!st.playing, this.lcdMode % 2);
    }
    async ensureData(path) {
      if (this.dataFor === path) return; this.dataFor = path; this.data = null; this.tdata = null; this.ni = 0; this.lastT = -1;
      // tracker modules and PC music: the patterns and the row timeline for the PC screen
      if (isTrk(path)) { try { const d = await window.api.trackerDisplay(path); if (this.dataFor === path) this.tdata = d; } catch (e) { console.error(e); } return; }
      if (!isMidi(path)) return;
      try { const d = await window.api.midiDisplay(path); if (this.dataFor === path) { this.data = d; this.lines = lyricLines(d.lyrics || []); } } catch (e) { console.error(e); }
    }
    updateParts(dt, st) {
      const k = Math.exp(-dt * 4.2); for (let i = 0; i < 16; i++) this.lv[i] *= k;
      const tr = this.album && st.hasTrack ? this.album.tracks[st.trackIndex] : null;
      if (tr) this.ensureData(tr.path);
      const d = this.data; if (!d || !st.playing) { this.lastT = st.trackTime; return; }
      const t = st.trackTime, N = d.notes;
      if (t < this.lastT - 0.05 || t > this.lastT + 1.5) { let lo = 0, hi = N.length / 3; while (lo < hi) { const m = (lo + hi) >> 1; if (N[m * 3] < t) lo = m + 1; else hi = m; } this.ni = lo; }
      while (this.ni * 3 < N.length && N[this.ni * 3] <= t) { const ch = N[this.ni * 3 + 1], v = N[this.ni * 3 + 2] / 127; if (v > this.lv[ch]) this.lv[ch] = Math.min(1, v * 1.05); this.ni++; }
      this.lastT = t;
    }
    // ---- the LCD: yellow-green backlight, dark segments
    drawLcd(dt, st) {
      const c = this.lcd, x = c.getContext('2d'), W = c.width, H = c.height;
      const ON = '#18220c', OFF = 'rgba(24,34,12,.075)';
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#c3d64a'); g.addColorStop(1, '#a9c13a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      const rg = x.createRadialGradient(W * 0.3, H * 0.2, 20, W * 0.5, H * 0.5, W * 0.7); rg.addColorStop(0, 'rgba(255,255,210,.18)'); rg.addColorStop(1, 'rgba(0,0,0,.06)'); x.fillStyle = rg; x.fillRect(0, 0, W, H);
      const a = this.album, tr = a && st.hasTrack ? a.tracks[st.trackIndex] : null, d = this.data, t = st.trackTime || 0;
      const txt = (s, X, Y, size, on = true, al = 'left', w = 700) => { x.fillStyle = on ? ON : OFF; x.font = `${w} ${size}px Helvetica, Arial, sans-serif`; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillText(s, X, Y); x.textAlign = 'left'; };
      const seg = (s, X, Y, size, on = true) => S.segText(x, s, X, Y, size, { on: on ? ON : OFF, off: OFF, glow: 0 });
      // top row: SONG nnn, MEAS nnn:b, TEMPO nnn, beat dots
      const song = tr ? st.trackIndex + 1 : this.album && this.inserted ? 1 : 0;
      txt('SONG', 26, 46, 22, !!this.album);
      seg(this.album ? String(song).padStart(3, '0') : '---', 26, 104, 52, !!this.album);
      let bar = 0, beat = 0, bpm = 0, beatFrac = 1;
      if (d && tr) {
        const B = d.beats; let lo = 0, hi = B.length / 3; while (lo < hi) { const m = (lo + hi) >> 1; if (B[m * 3] <= t) lo = m + 1; else hi = m; }
        const i = Math.max(0, lo - 1); bar = B[i * 3 + 1] || 0; beat = B[i * 3 + 2] || 0;
        const nxt = B[(i + 1) * 3] ?? (B[i * 3] + 0.5); beatFrac = (t - B[i * 3]) / Math.max(0.05, nxt - B[i * 3]);
        for (const [tt, v] of d.tempos) if (tt <= t) bpm = v;
      }
      txt('MEAS', 230, 46, 22, !!d); seg(d && st.hasTrack ? String(bar).padStart(3, '0') : '---', 230, 104, 52, !!d);
      txt('TEMPO', 430, 46, 22, !!d); txt('♩=', 430, 98, 36, !!d, 'left', 400); seg(d && bpm ? String(Math.round(bpm)).padStart(3, ' ') : '---', 478, 104, 52, !!d);
      // beat indicator (four squares, the one on the beat lit, flashing at the start of each beat)
      const sig = d ? (d.sigs.filter(s => s[0] <= t).pop() || [0, 4, 4])[1] : 4;
      txt('BEAT', 668, 46, 22, !!d);
      for (let b = 0; b < Math.min(sig, 8); b++) { const on = d && st.playing && b + 1 === beat && beatFrac < 0.55; x.fillStyle = on ? ON : OFF; x.fillRect(668 + b * 30, 72, 22, 22); }
      // status words on the right
      const playing = !!st.playing;
      txt('DISK', W - 30, 46, 22, this.inserted, 'right'); txt('▶ PLAY', W - 30, 76, 22, playing, 'right'); txt('GS', W - 30, 106, 22, !!this.album, 'right');
      // middle: 16 part level meters
      const X0 = 26, X1 = W - 26, cw = (X1 - X0) / 16, top = 136, bot = 286, segs = 10;
      for (let p = 0; p < 16; p++) {
        const v = this.lv[p], lit = Math.round(v * segs), bx = X0 + p * cw + cw * 0.18, bw = cw * 0.64;
        for (let s = 0; s < segs; s++) { const sy = bot - (s + 1) * (bot - top) / segs; x.fillStyle = s < lit ? ON : OFF; x.fillRect(bx, sy + 2, bw, (bot - top) / segs - 4); }
        txt(String(p + 1), X0 + p * cw + cw / 2, bot + 26, 20, true, 'center', p === 9 ? 800 : 600);
      }
      // bottom: a dot-matrix line - status, the title, or the lyrics
      let line = '';
      if (!this.album) line = 'NO DISK';
      else if (this.busy && !this.inserted) line = 'DISK...';
      else if (this.status === 'LOADING') line = 'LOADING ' + (this.loadName || '');
      else if (tr) {
        const ly = this.lines && this.lines.length && (this.lcdMode === 1 || (this.lcdMode === 0 && playing)) ? currentLine(this.lines, t) : null;
        line = ly != null && this.lcdMode !== 2 ? ly : (tr.title || '');
      } else line = (a.title || 'MIDI DISK');
      const cells = 30, cellW = S.dotCellW(4, 1, 1), lx = (W - cells * cellW) / 2;
      this.scrollT = (this.scrollT || 0) + dt;
      if (line !== this._line) { this._line = line; this.scrollT = 0; }
      const shown = line.length > cells ? S.dotScroll(line, cells, this.scrollT, 4) : line;
      S.dotText(x, shown, lx, H - 64, { dot: 4, gap: 1, on: ON, off: OFF, glow: 0, cells });
      // the faint pixel grid of the glass
      x.fillStyle = 'rgba(255,255,255,.035)'; for (let yy = 0; yy < H; yy += 4) x.fillRect(0, yy, W, 1);
    }
    destroy() { this.dead = true; this._ro.disconnect(); this.sfx.motor(false); clearTimeout(this._mt); this.root.remove(); }
  }
  // karaoke words into display lines ('/' or '\' starts a new line in .kar files; lyric events often end lines with \r)
  function lyricLines(ly) {
    const lines = []; let cur = null;
    for (const [t, raw] of ly) {
      const brk = /^[\\/]/.test(raw) || !cur, w = raw.replace(/^[\\/]/, '').replace(/[\r\n]+$/, '');
      if (brk) { cur = { t, text: '' }; lines.push(cur); }
      cur.text += w;
      if (/[\r\n]$/.test(raw)) cur = null;
    }
    return lines.filter(l => l.text.trim()).map(l => ({ t: l.t, text: l.text.trim() }));
  }
  function currentLine(lines, t) {
    let i = -1; for (let k = 0; k < lines.length; k++) { if (lines[k].t <= t + 0.15) i = k; else break; }
    return i >= 0 ? lines[i].text : null;
  }
  // Settings > Floppy (MIDI): the SoundFont the songs are played with
  S.floppySettings = st => {
    const f = el('input', { value: st.midiSoundfont || '', placeholder: 'GeneralUser GS (bundled)', readOnly: true });
    const note = el('div', { class: 'note' }, 'The MT-90s plays MIDI files through a Roland GS sound set. Digi-Deck uses a GS SoundFont for it: GeneralUser GS by S. Christian Collins comes with the app. For a sound closer to a particular Roland module, choose a SoundFont (.sf2 / .sf3) or DLS file made from it. Songs are made again with the new sound the next time they play.');
    return el('div', { class: 'arc-settings' },
      el('label', {}, 'SoundFont', f,
        el('button', { onclick: async () => { const p = await window.api.pickSoundfont(); if (p) { f.value = p; await window.api.setSettings({ midiSoundfont: p }); } } }, 'Choose…'),
        el('button', { onclick: async () => { f.value = ''; await window.api.setSettings({ midiSoundfont: '' }); } }, 'Use bundled')),
      note, el('button', { onclick: async () => { await window.api.midiClearCache(); S.toast('Removed the rendered MIDI songs'); } }, 'Clear the MIDI cache'),
      el('button', { onclick: async () => { await window.api.trackerClearCache(); S.toast('Removed the rendered tracker and PC songs'); } }, 'Clear the tracker cache'));
  };
  S.stages = S.stages || {};
  S.stages.floppy = FloppyStage;
  S.floppyStage = { OUT, POP };
})(window.S);
