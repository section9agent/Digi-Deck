// Digi-Deck's own IGS PGM sound core: just the board's sound section, without the main 68000, the video or the protection.
//
// The PGM's sound CPU is a Z80 (8.468 MHz) with no ROM of its own: at boot the 68000 copies the sound driver into the
// Z80's 64 KB of RAM and lets it run. The Z80 drives an ICS2115 "WaveFront" chip (32 voices playing samples from ROM) and
// takes commands from the 68000 through three latches; a write to latch 1 raises the Z80's NMI. (Hardware notes:
// github.com/laoo/PGMTech, and MAME's pgm / ics2115 drivers.)
//
// So a game's music can be played from: a copy of the Z80's RAM taken right after the 68000 has loaded it (made once
// with MAME), the sample ROMs, and the command bytes the game sends for each piece. Nothing else of the game runs.
import { Z80 } from 'z80-emulator';

const Z80_HZ = 8468000, ICS_HZ = 33868800;

// ---------------------------------------------------------------- ICS2115
// Volumes are logarithmic: a 12-bit index, each 0x100 steps halves the level.
const VOLUME = new Int32Array(4096);
for (let i = 0; i < 4096; i++) VOLUME[i] = ((0x100 | (i & 0xff)) << 6) >> (15 - (i >> 8));
const ULAW = new Int16Array(256);
{
  const lut = []; const init = 33 << 2; for (let i = 0; i < 8; i++) lut[i] = (init << i) - init;
  for (let i = 0; i < 256; i++) { const e = (~i >> 4) & 7, m = ~i & 15, v = lut[e] + (m << (e + 3)); ULAW[i] = (i & 0x80) ? -v : v; }
}
const PANLAW = new Int32Array(256); PANLAW[0] = 0xfff;
for (let i = 1; i < 256; i++) PANLAW[i] = Math.round(-Math.log2(i / 255) * 256);

// osc_conf bits / vol_ctrl bits
const OC_ULAW = 1, OC_STOP = 2, OC_8BIT = 4, OC_LOOP = 8, OC_BIDIR = 16, OC_IRQ = 32, OC_INVERT = 64, OC_IRQP = 128;
const VC_DONE = 1, VC_STOP = 2, VC_LOOP = 8, VC_BIDIR = 16, VC_IRQ = 32, VC_INVERT = 64, VC_IRQP = 128;

class Voice {
  constructor() {
    this.conf = 0; this.fc = 0; this.start = 0; this.end = 0; this.acc = 0; this.saddr = 0; this.ctl = 0;
    this.vincr = 0; this.vstart = 0; this.vend = 0; this.vacc = 0; this.vctl = VC_DONE; this.pan = 0; this.on = false;   // after reset, as MAME: envelope done, the rest zero
    this.r = new Uint16Array(0x20);                 // what was written, for the byte-wise register writes
  }
  playing() { return this.on && !((this.vctl & (VC_DONE | VC_STOP)) && (this.conf & OC_STOP)); }
}

export class ICS2115 {
  constructor(rom) {
    this.rom = rom; this.v = Array.from({ length: 32 }, () => new Voice());
    this.sel = 0; this.osc = 0; this.active = 31; this.irqEnabled = 0; this.irqPending = 0; this.irqOn = false;
    this.timers = [{ preset: 0, scale: 0, period: 0, next: 0 }, { preset: 0, scale: 0, period: 0, next: 0 }];
    this.g = new Uint16Array(0x80);                 // general registers as written
    this.now = 0;                                   // ns
    this.onIrq = () => {};
  }
  get rate() { return ICS_HZ / ((this.active + 1) * 32); }
  // ---- host interface (the Z80's ports $8000-$8003)
  read(off) {
    if (off === 0) {
      let r = 0;
      if (this.irqOn) {
        r |= 0x80;
        if (this.irqEnabled && (this.irqPending & 3)) r |= 1;
        for (let i = 0; i <= this.active; i++) { const v = this.v[i]; if ((v.conf & OC_IRQP) || (v.vctl & VC_IRQP)) { r |= 2; break; } }
      }
      return r;
    }
    if (off === 1) return this.sel;
    const r = this.regRead();
    return off === 2 ? r & 0xff : (r >> 8) & 0xff;
  }
  write(off, d) {
    if (off === 1) this.sel = d & 0xff;
    else if (off === 2) this.regWrite(d & 0xff, 0x00ff);
    else if (off === 3) this.regWrite((d & 0xff) << 8, 0xff00);
  }
  voice() { return this.v[this.osc]; }
  regRead() {
    const v = this.voice();
    switch (this.sel) {
      case 0x00: return v.conf << 8;
      case 0x01: return v.fc;
      case 0x02: return (v.start >>> 16) & 0xffff;
      case 0x03: return v.start & 0xff00;
      case 0x04: return (v.end >>> 16) & 0xffff;
      case 0x05: return v.end & 0xff00;
      case 0x06: return v.vincr << 8;
      case 0x07: return ((v.vstart >>> 18) & 0xff) << 8;
      case 0x08: return ((v.vend >>> 18) & 0xff) << 8;
      case 0x09: return (v.vacc >>> 10) & 0xffff;
      case 0x0a: return (v.acc >>> 16) & 0xffff;
      case 0x0b: return v.acc & 0xfff8;
      case 0x0c: return v.pan << 8;
      case 0x0d: return (v.vctl & ~VC_STOP) << 8;          // as MAME: the stop bit doesn't read back
      case 0x0e: return this.active << 8;
      case 0x0f: {                                  // the interrupting voice (and which of its IRQs), clearing them
        let r = 0xff;
        for (let i = 0; i <= this.active; i++) {
          const x = this.v[i];
          if ((x.conf & OC_IRQP) || (x.vctl & VC_IRQP)) {
            r = i | 0xe0;
            if (x.vctl & VC_IRQP) r &= ~0x40;
            if (x.conf & OC_IRQP) r &= ~0x80;
            x.conf &= ~OC_IRQP; x.vctl &= ~VC_IRQP; this.recalcIrq();
            break;
          }
        }
        return r << 8;
      }
      case 0x10: return v.ctl << 8;
      case 0x11: return v.saddr << 8;
      case 0x40: case 0x41: { const t = this.sel & 1, r = this.timers[t].preset; this.irqPending &= ~(1 << t); this.recalcIrq(); return r; }
      case 0x42: return this.timers[0].scale;
      case 0x43: return this.irqPending & 3;
      case 0x4a: return this.irqPending;
      case 0x4b: return 0x80;
      case 0x4c: return 0x01;
      case 0x4f: return this.osc;
      default: return 0;                  // as MAME: registers not modelled read as 0
    }
  }
  regWrite(data, mask) {
    const hi = mask & 0xff00, lo = mask & 0x00ff, v = this.voice(), s = this.sel;
    const comb = old => (old & ~mask) | (data & mask);
    if (s < 0x20) v.r[s] = comb(v.r[s]); else if (s < 0x80) this.g[s] = comb(this.g[s]);
    switch (s) {
      case 0x00: if (hi) v.conf = (v.conf & OC_IRQP) | ((data >> 8) & 0x7f); break;
      case 0x01: v.fc = comb(v.fc) & 0xfffe; break;
      case 0x02: v.start = ((comb((v.start >>> 16) & 0xffff) << 16) | (v.start & 0xffff)) >>> 0; break;
      case 0x03: if (hi) v.start = ((v.start & 0xffff0000) | (data & 0xff00)) >>> 0; break;
      case 0x04: v.end = ((comb((v.end >>> 16) & 0xffff) << 16) | (v.end & 0xffff)) >>> 0; break;
      case 0x05: if (hi) v.end = ((v.end & 0xffff0000) | (data & 0xff00)) >>> 0; break;
      case 0x06: if (hi) v.vincr = (data >> 8) & 0xff; break;
      case 0x07: if (hi) v.vstart = ((data >> 8) & 0xff) << 18; break;
      case 0x08: if (hi) v.vend = ((data >> 8) & 0xff) << 18; break;
      case 0x09: v.vacc = comb((v.vacc >>> 10) & 0xffff) << 10; break;
      case 0x0a: v.acc = ((comb((v.acc >>> 16) & 0xffff) << 16) | (v.acc & 0xffff)) >>> 0; break;
      case 0x0b: v.acc = ((v.acc & 0xffff0000) | (comb(v.acc & 0xffff) & 0xfff8)) >>> 0; break;
      case 0x0c: if (hi) v.pan = (data >> 8) & 0xff; break;
      case 0x0d: if (hi) v.vctl = (v.vctl & VC_IRQP) | ((data >> 8) & 0x7f); break;
      case 0x0e: if (hi) this.active = (data >> 8) & 0x1f; break;
      case 0x10:
        if (hi) {
          v.ctl = (data >> 8) & 0xff;
          if (v.ctl === 0) { v.on = true; this.keyons = (this.keyons | 0) + 1; }      // key on
          else if (v.ctl === 0x0f) { v.conf |= OC_STOP; v.vctl |= VC_STOP; }    // key off: the voice stops
        }
        break;
      case 0x11: if (hi) v.saddr = (data >> 8) & 0xff; break;
      case 0x40: case 0x41: if (lo) { this.timers[s & 1].preset = data & 0xff; this.recalcTimer(s & 1); } break;
      case 0x42: case 0x43: if (lo) { this.timers[s & 1].scale = data & 0xff; this.recalcTimer(s & 1); } break;
      case 0x4a: if (lo) { this.irqEnabled = data & 0xff; this.recalcIrq(); } break;
      case 0x4f: if (lo) this.osc = (data & 0xff) % (this.active + 1); break;
    }
  }
  recalcTimer(t) {
    const T = this.timers[t], ticks = (((T.scale & 0x1f) + 1) * (T.preset + 1)) * 2 ** (4 + (T.scale >> 5));
    const period = ticks * 78125 / 2646;
    if (period !== T.period) { T.period = period; T.next = this.now + period; }
  }
  recalcIrq() {
    let irq = !!(this.irqPending & this.irqEnabled);
    for (let i = 0; i <= this.active && !irq; i++) { const v = this.v[i]; if ((v.conf & OC_IRQP) || (v.vctl & VC_IRQP)) irq = true; }
    if (irq !== this.irqOn) { this.irqOn = irq; this.onIrq(irq); }
  }
  // time moves on to 'ns': timers that fall due raise their IRQ
  advance(ns) {
    this.now = ns;
    for (let t = 0; t < 2; t++) {
      const T = this.timers[t]; if (!T.period) continue;
      if (ns >= T.next) { while (T.next <= ns) T.next += T.period; this.irqPending |= 1 << t; this.recalcIrq(); }
    }
  }
  // ---- sound: one output sample (stereo, as floats), stepping every voice
  sample(out) {
    let L = 0, R = 0, irq = false; const rom = this.rom, rl = rom.length;
    for (let i = 0; i <= this.active; i++) {
      const v = this.v[i];
      const volacc = (v.vacc >>> 14) & 0xfff, li = volacc - PANLAW[255 - v.pan], ri = volacc - PANLAW[v.pan];
      const vl = li > 0 ? VOLUME[li] >> 5 : 0, vr = ri > 0 ? VOLUME[ri] >> 5 : 0;
      if (v.playing() && (vl || vr)) {
        // the sample, linearly interpolated
        const base = (v.saddr << 20) & 0xffffff, cur = v.acc >>> 12, frac = (v.acc >>> 3) & 0x1ff;
        let s1, s2;
        const rd = a => rom[(base | (a & 0xfffff)) % rl];
        if (v.conf & OC_ULAW) { s1 = ULAW[rd(cur)]; s2 = ULAW[rd(cur + 1)]; }
        else if (v.conf & OC_8BIT) { s1 = (rd(cur) << 24 >> 24) << 8; s2 = (rd(cur + 1) << 24 >> 24) << 8; }
        else { s1 = rd(cur) | ((rd(cur + 1) << 24 >> 24) << 8); s2 = rd(cur + 2) | ((rd(cur + 3) << 24 >> 24) << 8); }
        const s = ((s1 << 9) + (s2 - s1) * frac) >> 9;
        L += s * vl; R += s * vr;
      }
      if (v.playing()) {
        // oscillator
        if (!(v.conf & OC_STOP)) {
          const step = v.fc * 4; let left;
          if (v.conf & OC_INVERT) { v.acc -= step; left = v.acc - v.start; } else { v.acc += step; left = v.end - v.acc; }
          if (left <= 0) {
            if (v.conf & OC_IRQ) { v.conf |= OC_IRQP; irq = true; }
            if (v.conf & OC_LOOP) {
              if (v.conf & OC_BIDIR) v.conf ^= OC_INVERT;
              v.acc = (v.conf & OC_INVERT) ? v.end + left : v.start - left;
            } else { v.on = false; v.conf |= OC_STOP; v.acc = (v.conf & OC_INVERT) ? v.start : v.end; }
          }
          v.acc >>>= 0;
        }
        // volume envelope
        if (!(v.vctl & (VC_DONE | VC_STOP))) {
          const sh = 10 - 3 * (v.vincr >> 6), add = sh >= 0 ? (v.vincr & 0x3f) << sh : (v.vincr & 0x3f) >> -sh; let left;
          if (v.vctl & VC_INVERT) { v.vacc -= add; left = v.vacc - v.vstart; } else { v.vacc += add; left = v.vend - v.vacc; }
          if (v.vacc < 0) v.vacc = 0;
          if (left <= 0) {
            if (v.vctl & VC_IRQ) { v.vctl |= VC_IRQP; irq = true; }
            if (v.vctl & VC_LOOP) {
              if (v.vctl & VC_BIDIR) v.vctl ^= VC_INVERT;
              v.vacc = (v.vctl & VC_INVERT) ? v.vend + left : v.vstart - left;
            } else v.vctl |= VC_DONE;
          }
        }
      }
    }
    if (irq) this.recalcIrq();
    out[0] = L / 2 ** 25; out[1] = R / 2 ** 25;           // one voice at full volume peaks at about 0.5
  }
}

// ---------------------------------------------------------------- the sound board
export class PgmSound {
  // ram: the Z80's 64 KB as the 68000 left it; rom: the ICS2115 sample space (PGM BIOS samples + the game's)
  constructor(ram, rom, { log = null } = {}) {
    this.ram = new Uint8Array(65536); this.ram.set(ram.subarray(0, 65536));
    this.ics = new ICS2115(rom);
    this.latch = [0, 0, 0, 0];                       // [_, latch 1, latch 2, latch 3] as the 68000 sees them
    this.z80side = [0, 0, 0, 0];                     // what the Z80 last wrote to them (the driver's answers)
    this.nmiLine = false; this.intLine = false; this.log = log;
    const self = this;
    this.cpu = new Z80({
      tStateCount: 0,
      readMemory: a => self.ram[a & 0xffff],
      writeMemory: (a, v) => { self.ram[a & 0xffff] = v; },
      contendMemory: () => {}, contendPort: () => {},
      readPort: a => self.portRead(a & 0xffff),
      writePort: (a, v) => self.portWrite(a & 0xffff, v),
    });
    this.cpu.reset();
    this.ics.onIrq = on => { this.intLine = on; };
    this.cycles = 0;                                 // Z80 clocks run
    this.queue = [];                                 // latch writes waiting for their time: [t, latch, value]
  }
  // something the 68000 does at time t (seconds): a latch write (n = 1, 2 or 3, value v), a word written into the Z80's RAM
  // through its window (n = 'ram', address a; the even byte is the high byte), or a block of bytes put there (n = 'blk',
  // v = the bytes, a = where). Events at the same time keep their order.
  at(t, n, v, a) { this.queue.push([t, n, v, a, this.qn = (this.qn | 0) + 1]); this.queue.sort((x, y) => x[0] - y[0] || x[4] - y[4]); }
  // $c00008: $5050 resets the sound chip and starts the Z80 from the top; anything else holds it (as MAME's PGM driver)
  z80Control(v) {
    if (v === 'run') {
      const ics = new ICS2115(this.ics.rom); ics.onIrq = this.ics.onIrq; ics.now = this.ics.now; this.ics = ics; this.intLine = false;
      this.cpu.reset(); this.nmiLine = false; this.pendingNmi = false; this.eiDelay = false; this.held = false;
    } else this.held = true;
  }
  poke(a, w) { this.ram[a & 0xfffe] = (w >> 8) & 0xff; this.ram[(a & 0xfffe) + 1] = w & 0xff; }
  get time() { return this.cycles / Z80_HZ; }
  portRead(p) {
    if ((p & 0xff00) === 0x8000) return this.ics.read(p & 3);
    if ((p & 0xff00) === 0x8100) return this.latch[3] & 0xff;
    if ((p & 0xff00) === 0x8200) { this.nmiLine = false; return this.latch[1] & 0xff; }
    if ((p & 0xff00) === 0x8400) return this.latch[2] & 0xff;
    return 0xff;
  }
  portWrite(p, v) {
    if (this.log) this.log(this.time, p, v);
    if ((p & 0xff00) === 0x8000) this.ics.write(p & 3, v);
    else if ((p & 0xff00) === 0x8100) { this.latch[3] = v; this.z80side[3] = v; }
    else if ((p & 0xff00) === 0x8200) { this.latch[1] = v; this.z80side[1] = v; }
    else if ((p & 0xff00) === 0x8400) { this.latch[2] = v; this.z80side[2] = v; }
  }
  // the 68000's side: a write to latch 1 raises the NMI
  send(n, v) { this.latch[n] = v & 0xff; if (n === 1) { if (!this.nmiLine) this.pendingNmi = true; this.nmiLine = true; } }
  nmi() {
    const r = this.cpu.regs;
    if (r.halted) { r.pc = (r.pc + 1) & 0xffff; r.halted = 0; }
    this.cpu.incTStateCount(11); r.r = (r.r + 1) & 0x7f | (r.r & 0x80);
    r.iff2 = r.iff1; r.iff1 = 0;
    this.cpu.pushWord(r.pc); r.pc = 0x0066;
  }
  // run the Z80 up to time 't' (seconds), servicing interrupts and the chip's timers
  runTo(t) {
    const cpu = this.cpu, hal = cpu.hal, target = t * Z80_HZ;
    while (this.cycles < target) {
      while (this.queue.length && this.queue[0][0] * Z80_HZ <= this.cycles) { const [, n, v, a] = this.queue.shift(); if (n === 'ram') this.poke(a, v); else if (n === 'blk') this.ram.set(v, a); else if (n === 'z') this.z80Control(v); else this.send(n, v); }
      if (this.held) { this.cycles = Math.min(target, this.queue.length ? Math.max(this.cycles, Math.ceil(this.queue[0][0] * Z80_HZ)) : target); this.ics.advance(this.cycles / Z80_HZ * 1e9); continue; }
      if (this.pendingNmi) { this.pendingNmi = false; this.nmi(); }
      else if (this.intLine && cpu.regs.iff1 && !this.eiDelay) cpu.maskableInterrupt();
      const before = hal.tStateCount;
      const op = cpu.regs.pc;
      cpu.step();
      // after EI the next instruction runs before an interrupt is taken
      this.eiDelay = this.ram[op] === 0xfb;
      this.cycles += hal.tStateCount - before;
      this.ics.advance(this.cycles / Z80_HZ * 1e9);
    }
  }
  // the whole board's state, to go back to (each track is tried from the same starting point)
  save() {
    const ics = this.ics, regs = {}; for (const k of Object.keys(this.cpu.regs)) regs[k] = this.cpu.regs[k];
    return structuredClone({
      ram: this.ram, regs, tstates: this.cpu.hal.tStateCount, cycles: this.cycles, sampleTime: this.sampleTime, latch: this.latch, z80side: this.z80side,
      nmiLine: this.nmiLine, intLine: this.intLine, pendingNmi: this.pendingNmi, eiDelay: this.eiDelay, queue: this.queue, held: this.held,
      ics: { v: ics.v.map(v => ({ ...v, r: v.r })), sel: ics.sel, osc: ics.osc, active: ics.active, irqEnabled: ics.irqEnabled, irqPending: ics.irqPending, irqOn: ics.irqOn, timers: ics.timers, g: ics.g, now: ics.now }
    });
  }
  restore(st) {
    st = structuredClone(st);
    this.ram.set(st.ram); Object.assign(this.cpu.regs, st.regs); this.cpu.hal.tStateCount = st.tstates;
    for (const k of ['cycles', 'sampleTime', 'latch', 'z80side', 'nmiLine', 'intLine', 'pendingNmi', 'eiDelay', 'queue', 'held']) this[k] = st[k];
    const ics = this.ics; st.ics.v.forEach((x, i) => Object.assign(ics.v[i], x));
    for (const k of ['sel', 'osc', 'active', 'irqEnabled', 'irqPending', 'irqOn', 'timers', 'g', 'now']) ics[k] = st.ics[k];
  }
  // what the chip is doing: voices sounding, and key-ons counted since the last call
  activity() {
    let n = 0; for (let i = 0; i <= this.ics.active; i++) { const v = this.ics.v[i]; if (v.playing() && !(v.conf & 2) && ((v.vacc >>> 14) & 0xfff) > 0x600) n++; }
    const k = this.ics.keyons | 0; this.ics.keyons = 0; return { voices: n, keyons: k };
  }
  // make 'n' samples of sound at the chip's own rate (33075 Hz with 32 voices), interleaved stereo floats
  render(n) {
    const out = new Float32Array(n * 2), s = [0, 0];
    if (this.sampleTime === undefined) this.sampleTime = this.time;
    for (let i = 0; i < n; i++) {
      // the sample clock keeps its own count: the Z80 always overshoots a little (it finishes its instruction)
      this.sampleTime += 1 / this.ics.rate; this.runTo(this.sampleTime);
      this.ics.sample(s); out[i * 2] = s[0]; out[i * 2 + 1] = s[1];
    }
    return out;
  }
}
