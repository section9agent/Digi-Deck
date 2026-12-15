// HMP / HMQ (Human Machine Interfaces' MIDI, used by Descent, Descent II and other mid-90s DOS games) to a Standard MIDI File,
// so the floppy deck's synthesizer plays it like any MIDI file. HMQ is the same format (Descent's General MIDI versions).
// Layout (as read by WildMIDI and DXX-Rebirth): 'HMIMIDIP' (or 'HMIMIDIP013195', the later revision), the number of tracks at
// 0x30, the tick rate (ticks per second) at 0x38, then the tracks from 0x308 (0x388 in the later revision). Each track is a
// 12-byte header (number, length including the header, a dword) and its events. Events are ordinary MIDI events, but the delta
// times are written least-significant group first, with the high bit marking the LAST byte (the reverse of MIDI).
const isHmp = p => /\.hm[pq]$/i.test(String(p));

function toSmf(buf) {
  if (buf.toString('latin1', 0, 8) !== 'HMIMIDIP') throw new Error('Not an HMP file');
  const v2 = buf.toString('latin1', 8, 14) === '013195';
  const tracks = buf.readUInt32LE(0x30), rate = buf.readUInt32LE(0x38) || 120;
  if (tracks < 1 || tracks > 64) throw new Error('HMP: bad track count');
  let at = v2 ? 0x388 : 0x308; const out = [];
  for (let t = 0; t < tracks && at + 12 <= buf.length; t++) {
    const len = buf.readUInt32LE(at + 4), start = at + 12, end = Math.min(buf.length, at + len);
    out.push(track(buf, start, end)); at += len;
    if (len < 12) break;
  }
  // a tick is 1/rate s: rate ticks per quarter note at 60 bpm (one quarter = 1,000,000 us)
  const div = Math.max(1, Math.min(0x7fff, rate));
  const head = Buffer.alloc(14); head.write('MThd', 0); head.writeUInt32BE(6, 4); head.writeUInt16BE(1, 8); head.writeUInt16BE(out.length + 1, 10); head.writeUInt16BE(div, 12);
  const tempo = chunk(Buffer.from([0x00, 0xff, 0x51, 0x03, 0x0f, 0x42, 0x40, 0x00, 0xff, 0x2f, 0x00]));
  return Buffer.concat([head, tempo, ...out.map(chunk)]);
}
function chunk(data) { const h = Buffer.alloc(8); h.write('MTrk', 0); h.writeUInt32BE(data.length, 4); return Buffer.concat([h, data]); }
function vlq(n) { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; }
function track(buf, i, end) {
  const o = []; let status = 0, ended = false, carry = 0;
  while (i < end) {
    // the delta: 7-bit groups, low first, until a byte with the high bit set
    let d = 0, shift = 0;
    while (i < end) { const b = buf[i++]; d |= (b & 0x7f) << shift; shift += 7; if (b & 0x80 || shift > 28) break; }
    if (i >= end) break;
    let s = buf[i];
    if (s & 0x80) { i++; if (s < 0xf0) status = s; } else s = status;      // running status
    if (!s) break;
    d += carry; carry = 0;
    // HMI's loop markers (controllers 110 / 111 with a value above 127, which MIDI can't carry) are dropped, their time kept
    if ((s & 0xf0) === 0xb0 && (buf[i] === 110 || buf[i] === 111) && buf[i + 1] > 0x7f) { carry = d; i += 2; continue; }
    o.push(...vlq(d));
    if (s === 0xff) {                                                      // meta: type, MIDI-style length, data
      const type = buf[i++]; let len = 0, b; do { b = buf[i++]; len = (len << 7) | (b & 0x7f); } while (b & 0x80 && i < end);
      o.push(0xff, type, ...vlq(len), ...buf.subarray(i, i + len)); i += len;
      if (type === 0x2f) { ended = true; break; }
      continue;
    }
    if (s === 0xf0 || s === 0xf7) { let len = 0, b; do { b = buf[i++]; len = (len << 7) | (b & 0x7f); } while (b & 0x80 && i < end); o.push(s, ...vlq(len), ...buf.subarray(i, i + len)); i += len; continue; }
    const n = (s & 0xf0) === 0xc0 || (s & 0xf0) === 0xd0 ? 1 : 2;
    o.push(s, ...buf.subarray(i, i + n)); i += n;
  }
  if (!ended) o.push(0x00, 0xff, 0x2f, 0x00);
  return Buffer.from(o);
}
module.exports = { isHmp, toSmf };
