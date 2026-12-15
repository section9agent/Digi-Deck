// small hand-made rips for the console library tests: NSF, SPC, VGM (Genesis, Game Gear), GBS, a PSF set, and a LaunchBox
// Metadata.zip with a few games
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const pad = (s, n) => { const b = Buffer.alloc(n); b.write(s, 'latin1'); return b; };
function nsf(game, artist, count) { const b = Buffer.alloc(0x80 + 16); b.write('NESM\x1a', 0, 'latin1'); b[5] = 1; b[6] = count; b[7] = 1; pad(game, 32).copy(b, 0x0e); pad(artist, 32).copy(b, 0x2e); pad('1990 Capcom', 32).copy(b, 0x4e); return b; }
function gbs(game, count) { const b = Buffer.alloc(0x70 + 16); b.write('GBS', 0, 'latin1'); b[3] = 1; b[4] = count; b[5] = 1; pad(game, 32).copy(b, 0x10); pad('Composer', 32).copy(b, 0x30); return b; }
function spc(song, game, secs) {
  const b = Buffer.alloc(0x10200); b.write('SNES-SPC700 Sound File Data v0.30', 0, 'latin1'); b[0x21] = 26; b[0x22] = 26; b[0x23] = 26; b[0x24] = 30;
  pad(song, 32).copy(b, 0x2e); pad(game, 32).copy(b, 0x4e); b.write(String(secs).padStart(3, '0'), 0xa9, 'latin1'); b.write('4000', 0xac, 'latin1'); pad('Koji Kondo', 32).copy(b, 0xb1); return b;
}
function vgm({ ym2612 = 0, sn = 0, title, game, system, samples = 44100 * 90 }) {
  const strs = [title, '', game, '', system, '', 'Yuzo Koshiro', '', '1991/07/01', 'ripper', ''].map(s => Buffer.from(s + '\0', 'utf16le'));
  const g = Buffer.concat(strs), gd3 = Buffer.alloc(12); gd3.write('Gd3 ', 0, 'latin1'); gd3.writeUInt32LE(0x100, 4); gd3.writeUInt32LE(g.length, 8);
  const h = Buffer.alloc(0x40); h.write('Vgm ', 0, 'latin1'); h.writeUInt32LE(0x150, 8); h.writeUInt32LE(sn, 0x0c); h.writeUInt32LE(samples, 0x18); h.writeUInt32LE(0x40 + 1 - 0x14, 0x14); h.writeUInt32LE(ym2612, 0x2c);
  return Buffer.concat([h, Buffer.from([0x66]), gd3, g]);
}
function psf(ver, tags, prog = Buffer.from([1, 2, 3])) { const z = zlib.deflateSync(prog), h = Buffer.alloc(16); h.write('PSF', 0, 'latin1'); h[3] = ver; h.writeUInt32LE(0, 4); h.writeUInt32LE(z.length, 8); h.writeUInt32LE(require('zlib').crc32 ? zlib.crc32(z) : 0, 12); return Buffer.concat([h, z, Buffer.from('[TAG]' + Object.entries(tags).map(([k, v]) => `${k}=${v}`).join('\n'), 'latin1')]); }
function zipOf(entries) {   // stored zip
  const parts = [], cd = []; let off = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name), crc = zlib.crc32 ? zlib.crc32(data) : 0, lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc >>> 0, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc >>> 0, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    parts.push(lh, n, data); cd.push(c, n); off += 30 + n.length + data.length;
  }
  const cdb = Buffer.concat(cd), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(cdb.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cdb, e]);
}
function make(dir) {
  fs.mkdirSync(path.join(dir, 'Super Mario World (SNES)'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'Mega Man 2.nsf'), nsf('Mega Man 2', 'Takashi Tateishi', 24));
  fs.writeFileSync(path.join(dir, 'Tetris.gbs'), gbs('Tetris', 9));
  fs.writeFileSync(path.join(dir, 'Super Mario World (SNES)', '01 Title.spc'), spc('Title', 'Super Mario World', 75));
  fs.writeFileSync(path.join(dir, 'Super Mario World (SNES)', '02 Overworld.spc'), spc('Overworld', 'Super Mario World', 120));
  fs.writeFileSync(path.join(dir, 'Streets of Rage 2 (Genesis).zip'), zipOf([['01 Go Straight.vgz', zlib.gzipSync(vgm({ ym2612: 7670453, sn: 3579545, title: 'Go Straight', game: 'Streets of Rage 2', system: 'Sega Mega Drive / Genesis' }))], ['02 Never Return Alive.vgm', vgm({ ym2612: 7670453, title: 'Never Return Alive', game: 'Streets of Rage 2', system: 'Sega Mega Drive / Genesis' })]]));
  fs.writeFileSync(path.join(dir, 'Sonic (GG).zip'), zipOf([['01.vgm', vgm({ sn: 3579545, title: 'Green Hills', game: 'Sonic the Hedgehog', system: 'Sega Game Gear' })]]));
  fs.writeFileSync(path.join(dir, 'ff7.zip'), zipOf([['ff7/ff7.psflib', psf(1, {})], ['ff7/101 Prelude.minipsf', psf(1, { _lib: 'ff7.psflib', title: 'Prelude', game: 'Final Fantasy VII', artist: 'Nobuo Uematsu', year: '1997', length: '2:45', fade: '10' })], ['ff7/102 Opening.minipsf', psf(1, { _lib: 'ff7.psflib', title: 'Opening - Bombing Mission', game: 'Final Fantasy VII', length: '4:00' })]]));
  // LaunchBox's database, cut down: three games on our consoles, one elsewhere, pictures for two
  const xml = `<?xml version="1.0" standalone="yes"?>\n<LaunchBox>\n` +
    [['1', 'Mega Man 2', 'Nintendo Entertainment System', '1989', 'Capcom'], ['2', 'Super Mario World', 'Super Nintendo Entertainment System', '1991', 'Nintendo'],
     ['3', 'Streets of Rage 2', 'Sega Genesis', '1992', 'Sega'], ['4', 'Mega Man 2', 'Arcade', '1996', 'Capcom'], ['5', 'Final Fantasy VII', 'Sony Playstation', '1997', 'Square']]
      .map(([id, n, p, y, pub]) => `  <Game>\n    <Name>${n}</Name>\n    <ReleaseYear>${y}</ReleaseYear>\n    <Platform>${p}</Platform>\n    <DatabaseID>${id}</DatabaseID>\n    <Publisher>${pub}</Publisher>\n  </Game>`).join('\n') +
    `\n  <GameAlternateName>\n    <AlternateName>Bare Knuckle II</AlternateName>\n    <DatabaseID>3</DatabaseID>\n  </GameAlternateName>` +
    [['1', 'Box - Front', 'Europe', 'mm2-eu.jpg'], ['1', 'Box - Front', 'North America', 'mm2-us.jpg'], ['1', 'Box - Spine', '', 'mm2-spine.jpg'], ['1', 'Cart - Front', 'North America', 'mm2-cart.png'], ['2', 'Box - Front', 'Japan', 'smw-jp.jpg'], ['2', 'Fanart - Background', '', 'smw-bg.jpg']]
      .map(([id, t, r, f]) => `\n  <GameImage>\n    <DatabaseID>${id}</DatabaseID>\n    <FileName>${f}</FileName>\n    <Type>${t}</Type>\n    <Region>${r}</Region>\n  </GameImage>`).join('') + `\n</LaunchBox>\n`;
  const zx = zlib.deflateRawSync(Buffer.from(xml)), name = Buffer.from('Metadata.xml'), lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(zx.length, 18); lh.writeUInt32LE(xml.length, 22); lh.writeUInt16LE(name.length, 26);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(zx.length, 20); c.writeUInt32LE(Buffer.byteLength(xml), 24); c.writeUInt16LE(name.length, 28);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(46 + name.length, 12); e.writeUInt32LE(30 + name.length + zx.length, 16);
  fs.writeFileSync(path.join(dir, 'Metadata.zip'), Buffer.concat([lh, name, zx, c, name, e]));
}

// small tracks that make sound, for the playback test - all made here, no game's music:
//   tone.gsf  a 56-byte GBA program that turns on the square wave channel (ARM code, assembled once)
//   beep.vgm  an SN76489 (Master System / Genesis PSG) holding one note for three seconds
//   beep.dsp  three seconds of GameCube DSP ADPCM
function makeSound(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const rom = Buffer.from('AQOg44AQoOO0GMDhHBCf5bAYwOECEKDjshjA4RAQn+WyFsDhhxyg47QWwOH+///qd/8AAID3AAA=', 'base64'), h12 = Buffer.alloc(12);
  h12.writeUInt32LE(0x8000000, 0); h12.writeUInt32LE(0x8000000, 4); h12.writeUInt32LE(rom.length, 8);
  fs.writeFileSync(path.join(dir, 'tone.gsf'), psf(0x22, { title: 'Square Wave', game: 'GBA Tone Test', length: '0:04', fade: '1' }, Buffer.concat([h12, rom])));
  const cmd = Buffer.from([0x50, 0x8e, 0x50, 0x0f, 0x50, 0x90, 0x61, 0x44, 0xac, 0x61, 0x44, 0xac, 0x61, 0x44, 0xac, 0x66]), v = Buffer.alloc(0x40);
  v.write('Vgm ', 0, 'latin1'); v.writeUInt32LE(0x40 + cmd.length - 4, 4); v.writeUInt32LE(0x150, 8); v.writeUInt32LE(3579545, 0x0c); v.writeUInt32LE(44100 * 3, 0x18); v.writeUInt32LE(0x0c, 0x34);
  fs.writeFileSync(path.join(dir, 'beep.vgm'), Buffer.concat([v, cmd]));
  const frames = 6857, d = Buffer.alloc(frames * 8), h = Buffer.alloc(0x60);
  h.writeUInt32BE(frames * 14, 0); h.writeUInt32BE(frames * 16, 4); h.writeUInt32BE(32000, 8); h.writeUInt32BE(2, 0x10); h.writeUInt32BE(frames * 16 - 1, 0x14); h.writeUInt32BE(2, 0x18); h.writeInt16BE(0x0400, 0x1c);
  for (let f = 0; f < frames; f++) { d[f * 8] = 0x0b; for (let k = 1; k < 8; k++) d[f * 8 + k] = (f * 7 + k) % 2 ? 0x77 : 0x99; }
  h.writeUInt16BE(d[0], 0x3e); fs.writeFileSync(path.join(dir, 'beep.dsp'), Buffer.concat([h, d]));
}

module.exports = { make, makeSound };
