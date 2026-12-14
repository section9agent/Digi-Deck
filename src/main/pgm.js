// IGS PGM music with Digi-Deck's own sound core (pgm-core.mjs).
//
// Once per game, MAME runs the board silently: the moment the 68000 starts the sound CPU, the Z80's RAM is copied (the
// sound driver the game loaded into it); then the game's sound test is walked, code by code, and everything the 68000
// sends the sound board for each code is written down - latch writes, and the data it puts straight into the Z80's RAM
// (Cave's games upload each piece of music when it is asked for). Nothing has to be listened to, so this takes a minute
// or so. That "capture" is kept with the game (a few hundred KB).
//
// From then on MAME isn't needed: the core starts from the copied RAM, is given what the 68000 sent for a code, and plays
// it. Each code is tried in the core to tell music from sound effects and to time the pieces.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { spawn, spawnSync } = require('child_process');
const ST = require('./soundtest');

const WAIT = 45;                      // frames given to each code for the 68000 to send its data

// ---- the capture script
function captureLua(route, codes, files) {
  const L = JSON.stringify;
  let s = ST.luaBase(route) + `
local sp = m.devices[':maincpu'].spaces['program']
local zs = m.devices[':soundcpu'].spaces['program']
local LOG = io.open(${L(files.log)}, 'w')
local T0, dumped = nil, false
local function rel() return now() - T0 end
DD_C1 = sp:install_write_tap(0xc00008, 0xc0000b, 'ddrun', function(o, d)
  if o == 0xc00008 and d == 0x5050 and not T0 then T0 = now(); say(string.format('t0 %.7f', T0)) end
  if T0 then LOG:write(string.format('C %.7f %d %d\\n', rel(), o & 0xf, d & 0xffff)) end
end)
DD_C2 = sp:install_write_tap(0xc00002, 0xc0000d, 'ddlat', function(o, d)
  if T0 and (o == 0xc00002 or o == 0xc00004 or o == 0xc0000c) then LOG:write(string.format('M %.7f %d %d\\n', rel(), ({ [2] = 1, [4] = 2, [12] = 3 })[o & 0xf], d & 0xff)) end
end)
DD_C3 = sp:install_write_tap(0xc10000, 0xc1ffff, 'ddram', function(o, d, mk)
  if T0 then LOG:write(string.format('S %.7f %d %d %d\\n', rel(), (o - 0xc10000) & 0xffff, d & 0xffff, mk & 0xffff)) end
end)
DD_C4 = emu.add_machine_frame_notifier(function()
  if T0 and not dumped then
    dumped = true
    local t = {} for i = 0, 0xffff do t[#t + 1] = string.char(zs:read_u8(i)) end
    local f = io.open(${L(files.ram)}, 'wb'); f:write(table.concat(t)); f:close(); say('ram')
  end
end)
` + ST.luaRoute(route);
  let cur = route.first | 0;
  for (const c of codes) {
    if (route.stop) s += `push({ s = "stop %.7f" })\npress(${L(route.stop)}, 20)\n`;
    s += ST.luaDial(route, cur, c); cur = c;
    s += `push({ s = "code ${c} %.7f" })\npress(${L(route.play)}, ${WAIT})\n`;
  }
  s += `push({ s = "scandone %.7f" })\n`;
  return s;
}
function captureSeconds(route, codes) {
  let f = (route.boot | 0 || 240) + (route.path || []).length * 60 + 60, cur = route.first | 0;
  for (const c of codes) {
    const d = Math.max(0, c - cur), presses = route.next16 ? Math.floor(d / 16) + (d % 16) : d; cur = c;
    f += presses * (ST.PRESS + ST.GAP) + (route.stop ? ST.PRESS + 20 : 0) + ST.PRESS + WAIT;
  }
  return Math.ceil(f / 60) + 10;
}

// ---- the log -> events: [t, kind, ...] with kind 'm' (latch n, value) or 'r' (address, hex bytes: a block of the Z80's RAM)
function parseLog(text) {
  const ev = [];
  for (const line of text.split('\n')) {
    const p = line.split(' '); if (p.length < 4) continue;
    if (p[0] === 'M') ev.push([+p[1], 'm', +p[2], +p[3]]);
    // the 68000 holding the Z80 (while it replaces its program) or starting it again from the top ($c00008 = $5050)
    else if (p[0] === 'C' && +p[2] === 8 && +p[1] > 0.001) ev.push([+p[1], 'z', +p[3] === 0x5050 ? 'run' : 'halt']);
    else if (p[0] === 'S') {
      const a = +p[2], d = +p[3], mk = +p[4], t = +p[1];
      // a word write: the even byte is the high byte; byte writes touch one of them
      const bytes = mk === 0xffff ? [[a, d >> 8], [a + 1, d & 0xff]] : mk === 0xff00 ? [[a, d >> 8]] : [[a + 1, d & 0xff]];
      for (const [ad, v] of bytes) {
        const last = ev[ev.length - 1];
        if (last && last[1] === 'r' && last[2] + last[3].length === ad && t - last[0] < 0.02) last[3].push(v);
        else ev.push([t, 'r', ad, [v]]);
      }
    }
  }
  return ev.map(e => e[1] === 'r' ? [e[0], 'r', e[2], Buffer.from(e[3]).toString('hex')] : e);
}
function splitByCode(events, marks) {
  marks = marks.slice().sort((a, b) => a.t - b.t);
  const codes = marks.filter(m => m.code !== undefined);
  const first = marks.length ? marks[0].t : Infinity;
  const preamble = events.filter(e => e[0] < first), tracks = [], seen = new Set();
  codes.forEach(m => {
    // what was sent for this code: everything from its play press up to the next mark (the next stop press)
    const next = marks.find(x => x.t > m.t), end = next ? next.t : Infinity;
    const mine = events.filter(e => e[0] >= m.t && e[0] < end); if (!mine.length) return;
    const t0 = mine[0][0], rel = mine.map(e => [Math.round((e[0] - t0) * 1e6) / 1e6, ...e.slice(1)]);
    const key = JSON.stringify(rel.map(e => e.slice(1)));
    if (seen.has(key)) return; seen.add(key);
    tracks.push({ code: m.code, ev: rel });
  });
  return { preamble, tracks };
}

// ---- the sample ROMs the ICS2115 plays, as MAME lays them out (its game list), found in the zips by CRC
function icsLayout(mame, name, env) {
  const r = spawnSync(mame, ['-listxml', name], { env, maxBuffer: 64 << 20, windowsHide: true });
  const xml = String(r.stdout || ''), out = [];
  const mach = xml.split('<machine ').find(x => x.startsWith(`name="${name}"`)) || '';
  for (const m of mach.matchAll(/<rom ([^>]*)\/>/g)) {
    const a = k => (m[1].match(new RegExp(`\\b${k}="([^"]*)"`)) || [])[1];
    if (a('region') !== 'ics' || a('status') === 'nodump') continue;
    out.push({ name: a('name'), crc: parseInt(a('crc'), 16), size: +a('size'), offset: parseInt(a('offset'), 16) });
  }
  if (!out.length) throw new Error('MAME has no sample ROMs listed for ' + name);
  return out;
}
function buildRom(layout, zips) {
  const PSF = require('./psf');
  const size = Math.max(...layout.map(r => r.offset + r.size)), rom = Buffer.alloc(Math.max(size, 1 << 20));
  for (const r of layout) {
    let got = null;
    for (const z of zips) { if (!fs.existsSync(z)) continue; let zz; try { zz = PSF.openZip(z); got = zz.readCrc(r.crc); } catch {} finally { try { zz && zz.close(); } catch {} } if (got) break; }
    if (!got) throw new Error(`The sample ROM ${r.name} wasn't found (looked in ${zips.map(z => path.basename(z)).join(', ')})`);
    got.copy(rom, r.offset);
  }
  return rom;
}

// ---- "bank" games: IGS's earlier sound driver (Oriental Legend, Knights of Valour, Dragon World 2...). The board's test
// menu is the PGM BIOS's and only plays the BIOS's own tunes; the game's music sits in its program ROM in banks, each a table
// (marker 0084/0086, then [pointer, length in words] pairs, ending where the first piece's data begins with 0081) that the
// 68000 copies into the Z80's RAM from $8000 when a scene needs it - the slots' addresses go at $70, their count at $52 -
// before sending "10 FF slot 00". So the capture only has to boot the game normally (the driver it loads, and one bank upload
// to learn how it writes the count); the banks are read from a copy of the 68000's ROM space and uploaded by the core itself.
function bankLua(files, seconds, play = false) {
  const L = JSON.stringify;
  return `local m = manager.machine
local sp = m.devices[':maincpu'].spaces['program']
local zs = m.devices[':soundcpu'].spaces['program']
local LOG = io.open(${L(files.log)}, 'w')
local T0, dumped, f = nil, false, 0
local function now() return m.time:as_double() end
local function rel() return now() - T0 end
DD_C1 = sp:install_write_tap(0xc00008, 0xc0000b, 'ddrun', function(o, d)
  if o == 0xc00008 and d == 0x5050 and not T0 then T0 = now(); print('DD:t0') end
  if T0 and o == 0xc00008 then LOG:write(string.format('C %.7f %d %d\\n', rel(), o & 0xf, d & 0xffff)) end
end)
DD_C2 = sp:install_write_tap(0xc00002, 0xc0000d, 'ddlat', function(o, d)
  if T0 and (o == 0xc00002 or o == 0xc00004 or o == 0xc0000c) then LOG:write(string.format('M %.7f %d %d\\n', rel(), ({ [2] = 1, [4] = 2, [12] = 3 })[o & 0xf], d & 0xff)) end
end)
DD_C3 = sp:install_write_tap(0xc10000, 0xc1ffff, 'ddram', function(o, d, mk)
  if T0 then LOG:write(string.format('S %.7f %d %d %d\\n', rel(), (o - 0xc10000) & 0xffff, d & 0xffff, mk & 0xffff)) end
end)
local PLAY = ${play ? 'true' : 'false'}
local function field(name) for _, port in pairs(m.ioport.ports) do for fname, fl in pairs(port.fields) do if fname == name then return fl end end end end
local IN = {}
for _, n in ipairs({ 'Coin 1', '1 Player Start', 'P1 Button 1', 'P1 Button 2', 'P1 Left', 'P1 Right', 'P1 Up', 'P1 Down' }) do local fl = field(n); if fl then IN[n] = fl end end
local held, until_f = nil, 0
DD_C4 = emu.add_machine_frame_notifier(function()
  f = f + 1
  -- watch mode: coins and Start now and then, and random play in between, so the game moves through its scenes
  if PLAY and T0 then
    for _, fl in pairs(IN) do fl:set_value(0) end
    local t = rel()
    if t > 20 and (math.floor(t) % 25 == 0) and IN['Coin 1'] and (f % 60) < 6 then IN['Coin 1']:set_value(1)
    elseif t > 20 and (math.floor(t) % 25 == 1) and IN['1 Player Start'] and (f % 60) < 6 then IN['1 Player Start']:set_value(1)
    else
      if f >= until_f then local k = { 'P1 Button 1', 'P1 Button 2', 'P1 Left', 'P1 Right', 'P1 Up', 'P1 Down', 'P1 Button 1' }; held = IN[k[math.random(#k)]]; until_f = f + math.random(4, 24) end
      if held then held:set_value(1) end
    end
  end
  if T0 and not dumped then
    dumped = true
    local t = {} for i = 0, 0xffff do t[#t + 1] = string.char(zs:read_u8(i)) end
    local g = io.open(${L(files.ram)}, 'wb'); g:write(table.concat(t)); g:close(); print('DD:ram')
  end
  if T0 and rel() > ${seconds} then
    LOG:close()
    local o = io.open(${L(files.rom)}, 'wb')
    for base = 0, 0x7fffff, 0x10000 do
      local t = {}
      for a = base, base + 0xffff, 2 do t[#t + 1] = string.pack('>I2', sp:read_u16(a)) end
      o:write(table.concat(t))
    end
    o:close(); print('DD:scandone'); m:exit()
  end
end)
`;
}
function findBanks(rom) {
  const N = rom.length, out = [], u16 = a => rom.readUInt16BE(a), u32 = a => rom.readUInt32BE(a);
  for (let a = 0; a < N - 8; a += 2) {
    const mk = u16(a); if (mk !== 0x86 && mk !== 0x84) continue;
    const p = u32(a + 2), l = u16(a + 6);
    if (p & 1 || !(p > 0 && p < N - 2) || !(l > 0 && l < 0x4000) || u16(p) !== 0x81) continue;
    const ents = [[p, l]]; let b = a + 8;
    while (b < N - 6 && u16(b) !== 0x81) {
      const q = u32(b), n = u16(b + 4);
      if (q & 1 || Math.abs(q - p) >= 0x100000 || !(n > 0 && n < 0x4000) || q + n * 2 > N) break;
      ents.push([q, n]); b += 6;
    }
    if (u16(b) !== 0x81 || ents.reduce((s, e) => s + e[1], 0) * 2 > 0x8000) continue;
    out.push({ at: a, ents }); a = b - 2;
  }
  return out;
}
// a mailbox message as this game sends it: the latch writes around the 4 bytes put at $0006 (taken from what it did)
function messageTemplate(events) {
  for (let i = 0; i < events.length; i++) {
    const e = events[i]; if (e[1] !== 'r' || e[2] !== 6 || e[3].length < 8 || e[0] < 1) continue;
    const near = events.filter(x => x[1] === 'm' && Math.abs(x[0] - e[0]) < 0.0002);
    if (!near.some(x => x[2] === 1)) continue;
    return near.map(x => [Math.round((x[0] - e[0]) * 1e7) / 1e7, 'm', x[2], x[3]]);
  }
  return [[-0.000039, 'm', 3, 0xf1], [-0.000031, 'm', 3, 1], [0.000006, 'm', 1, 1]];
}
// ---- IGS's later driver (Martial Masters, The Gladiator, Puzzli 2... about 2001 on): the songs of a scene are listed by
// 18-byte descriptors - [map length, rows, columns, -] [map ->] [lengths ->] [body ->] [body size] - followed directly by
// the scene's instrument table ($dc0 bytes). The 68000 (its routine found in Martial Masters at $13680c) builds each song
// in the Z80's RAM from $a600: the 4 header bytes, the map, rows x columns little-endian pointers made from the lengths,
// then the body; it puts each song's address at $70+, the count at $52, and the instruments at $6840.
function findSongSets(rom) {
  const N = rom.length, u16 = a => rom.readUInt16BE(a), u32 = a => rom.readUInt32BE(a);
  const desc = a => {
    if (a + 18 > N) return null;
    const b0 = rom[a], b1 = rom[a + 1], b2 = rom[a + 2];
    if (!(b0 >= 1 && b0 <= 64 && b1 >= 1 && b1 <= 32 && b2 >= 1 && b2 <= 32)) return null;
    const mp = u32(a + 4), ln = u32(a + 8), body = u32(a + 12), size = u16(a + 16);
    for (const p of [mp, ln, body]) if (!(p >= 0x100000 && p < N)) return null;
    if (!(size >= 2 && size <= 0x6000) || ln + 2 * b1 * b2 > N || body + size > N || mp + b0 > N) return null;
    let sum = 0; for (let k = 0; k < b1 * b2; k++) sum += u16(ln + 2 * k);
    if (sum !== size && sum !== size - 1) return null;
    return { hdr: rom.subarray(a, a + 4).toString('hex'), map: rom.subarray(mp, mp + b0 + (b0 & 1)).toString('hex'), b0, n: b1 * b2,
      lens: Array.from({ length: b1 * b2 }, (_, k) => u16(ln + 2 * k)), body: rom.subarray(body, body + (size & ~1)).toString('hex'), size };
  };
  const out = [], seen = new Set();
  const add = (at, songs, inst) => {
    const total = songs.reduce((t, d) => t + 4 + d.b0 + (d.b0 & 1) + d.n * 2 + d.size, 0);
    const key = songs.map(d => d.body.slice(0, 64) + d.size).join('|');
    if (songs.length && total <= 0x10000 - 0xa600 && !seen.has(key)) { seen.add(key); out.push({ at, songs, inst }); }
  };
  // scenes set up in code (Knights of Valour 2, DoDonPachi II): PEA instruments.L, PEA count.W, PEA descriptors.L, JSR loader
  for (let a = 0x100000; a < N - 20; a += 2) {
    if (u16(a) !== 0x4879 || u16(a + 6) !== 0x4878 || u16(a + 10) !== 0x4879 || u16(a + 16) !== 0x4eb9) continue;
    const inst = u32(a + 2), count = u16(a + 8), d = u32(a + 12);
    if (!(count >= 1 && count <= 32) || !(inst >= 0x100000 && inst + 0xdc0 <= N) || !(d >= 0x100000 && d + 18 * count <= N)) continue;
    const songs = []; for (let k = 0; k < count; k++) { const x = desc(d + 18 * k); if (!x) break; songs.push(x); }
    if (songs.length === count) add(d, songs, rom.subarray(inst, inst + 0xdc0).toString('hex'));
  }
  // scenes whose instrument table follows their descriptors (Martial Masters, The Gladiator, Puzzli 2...)
  for (let a = 0x100000; a < N - 18; a += 2) {
    if (!desc(a)) continue;
    const songs = []; let b = a; for (let d; (d = desc(b)); b += 18) songs.push(d);
    if (b + 0xdc0 <= N) add(a, songs, rom.subarray(b, b + 0xdc0).toString('hex'));
    a = b - 2;
  }
  return out;
}
// the Z80 RAM writes the later driver's loader makes for a set of songs
function setUpload(set, countHigh) {
  const ev = []; let d5 = 0xa600; const ptr = Buffer.alloc(set.songs.length * 2);
  set.songs.forEach((s, i) => {
    ptr.writeUInt16LE(d5, i * 2);
    const head = Buffer.from(s.hdr + s.map, 'hex'), words = 2 + ((s.b0 + 1) >> 1), d3 = s.n + words;
    const p = Buffer.alloc(s.n * 2); let cum = 0;
    s.lens.forEach((l, k) => { p.writeUInt16LE((d5 + d3 * 2 + cum) & 0xffff, k * 2); cum += l; });
    ev.push([d5, Buffer.concat([head.subarray(0, words * 2), p, Buffer.from(s.body, 'hex')]).toString('hex')]);
    d5 += d3 * 2 + s.size;
  });
  const cnt = Buffer.alloc(2); cnt[countHigh ? 0 : 1] = set.songs.length;
  return [[0x70, ptr.toString('hex')], ...ev, [0x52, cnt.toString('hex')], [0x6840, set.inst]];
}

function bankCapture(name, layout, files) {
  const ev = parseLog(fs.readFileSync(files.log, 'utf8')), rom = fs.readFileSync(files.rom);
  const banks = findBanks(rom);
  // the moment the game first loads a bank (after its own driver): what came before is the preamble
  // (after its driver: the last big upload; then the first small write to the count / slot table)
  // (its own driver is in once the 68000 restarts the Z80 after replacing it; failing that, after the last big upload)
  const run = ev.filter(e => e[1] === 'z' && e[2] === 'run').pop(), big = ev.filter(e => e[1] === 'r' && e[3].length / 2 >= 0x8000).pop();
  const after = run ? run[0] : big ? big[0] : 1;
  // (the later driver's scenes go to $a600+ and $6840+, and their table write can be part of a bigger block)
  const first = ev.find(e => e[0] > after && e[1] === 'r' && ((e[3].length / 2 <= 64 && e[2] >= 0x52 && e[2] < 0x80) || e[2] >= 0xa600 || (e[2] >= 0x6840 && e[2] < 0x7600)));
  const cut = first ? first[0] - 0.0005 : ev.length ? ev[ev.length - 1][0] : 0;
  const preamble = ev.filter(e => e[0] < cut);
  // how it writes the count: as the low or the high byte (driver versions differ)
  let countHigh = false;
  const cnt = ev.find(e => e[0] > after && e[1] === 'r' && e[2] === 0x52 && e[3].length >= 4);
  if (cnt) { const v = Buffer.from(cnt[3], 'hex'); countHigh = v[0] !== 0 && v[1] === 0; }
  // identical banks (the BIOS's tunes are in many games twice) count once
  const seen = new Set(), list = [];
  for (const b of banks) {
    const datas = b.ents.map(([p, l]) => rom.subarray(p, p + l * 2).toString('hex')), key = datas.join('|');
    if (seen.has(key)) continue; seen.add(key); list.push(datas);
  }
  const tracks = [];
  // the later driver's song sets, when the ROM has them (then its own play command, learned from what the game sent)
  const sets = files.watch ? [] : findSongSets(rom);
  if (sets.length) {
    // the game's play message, and any it sends straight after (Puzzli 2 follows it with "13 BF 00 00")
    const msgs = ev.filter(e => e[0] > after && e[1] === 'r' && e[2] === 6 && e[3].length === 8);
    const pi = msgs.findIndex(e => /^1[0-2]/.test(e[3])), play = pi >= 0 ? msgs[pi][3] : null;
    const follow = pi >= 0 ? msgs.slice(pi + 1).filter(e => e[0] - msgs[pi][0] < 0.1 && !/^1[0-2]/.test(e[3])).map(e => [Math.round((e[0] - msgs[pi][0]) * 1e4) / 1e4, e[3]]) : [];
    sets.forEach((st, si) => { for (let i = 0; i < st.songs.length; i++) tracks.push({ code: si * 16 + i, set: si, slot: i }); });
    return { v: 1, name, kind: 'sets', layout, made: Date.now(), ram: fs.readFileSync(files.ram).toString('base64'), preamble, tracks, sets,
      // the second byte is the piece's volume (games use $30-$4e); full volume here, the player levels each piece itself
      countHigh, play: play ? play.slice(0, 2) + 'ff' : '10ff', follow, cut, tpl: messageTemplate(ev.filter(e => e[0] > after)) };
  }
  if (files.watch) list.length = 0;
  list.forEach((datas, bi) => { for (let i = 0; i < datas.length; i++) tracks.push({ code: bi * 16 + i, bank: bi, slot: i }); });
  // nothing in the ROM in a form we know (Knights of Valour Super Heroes keeps its tables behind its protection chip): the
  // music the game was seen to load while it played, slot by slot
  if (!list.length && files.watch) {
    const w = watchTracks(ev, after, countHigh);
    if (w.length) return { v: 1, name, kind: 'watch', cut, layout, made: Date.now(), ram: fs.readFileSync(files.ram).toString('base64'), preamble, tracks: w, countHigh, tpl: messageTemplate(ev.filter(e => e[0] > after)) };
  }
  return { v: 1, name, kind: 'banks', cut, layout, made: Date.now(), ram: fs.readFileSync(files.ram).toString('base64'), preamble, tracks, banks: list, countHigh, tpl: messageTemplate(ev.filter(e => e[0] > after)) };
}
// from what a game sent while it played: at each "play" message, the music it had loaded by then (count at $52, slot
// addresses at $70+, instruments at $6840+, song data from $8000), and the message - for every slot of that load
function watchTracks(ev, after, countHigh) {
  const img = new Map(), keep = a => (a >= 0x52 && a < 0x54) || (a >= 0x70 && a < 0x90) || (a >= 0x6840 && a < 0x7600) || a >= 0x8000;
  const out = [], seen = new Set(); let code = 0;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i]; if (e[0] <= after || e[1] !== 'r') continue;
    // (the 4-byte message; Cave's games write a few more bytes after it in the same go)
    if (e[2] === 6 && e[3].length >= 8 && /^1[0-2]/.test(e[3])) {
      // the loaded state as blocks, and the slots it holds
      const addrs = [...img.keys()].sort((a, b) => a - b), blocks = [];
      for (const a of addrs) { const l = blocks[blocks.length - 1]; if (l && l[0] + l[1].length === a) l[1].push(img.get(a)); else blocks.push([a, [img.get(a)]]); }
      const n = img.get(countHigh ? 0x52 : 0x53) || 1, key = blocks.map(b => b[0] + ':' + Buffer.from(b[1]).toString('hex').slice(0, 64) + b[1].length).join('|');
      if (seen.has(key)) continue; seen.add(key);
      const data = blocks.map(([a, b]) => [0.02, 'r', a, Buffer.from(b).toString('hex')]);
      const tpl = ev.filter(x => x[1] === 'm' && Math.abs(x[0] - e[0]) < 0.0002).map(x => [x[0] - e[0], 'm', x[2], x[3]]);
      for (let slot = 0; slot < Math.min(n, 16); slot++) {
        const msg = e[3].slice(0, 4) + slot.toString(16).padStart(2, '0') + e[3].slice(6);     // the slot is the third byte
        out.push({ code: code * 16 + slot, ev: [...data, ...tpl.map(x => [0.06 + x[0] + 0.0001, ...x.slice(1)]), [0.06005, 'r', 6, msg]].sort((a, b) => a[0] - b[0]) });
      }
      code++;
      continue;
    }
    const b = Buffer.from(e[3], 'hex'); for (let k = 0; k < b.length; k++) if (keep(e[2] + k)) img.set(e[2] + k, b[k]);
  }
  return out;
}

// what the 68000 would send for a track: as captured, or (bank games) stop, upload the bank, play its slot
function eventsFor(cap, tr) {
  if (tr.ev) return tr.ev;
  if (cap.kind === 'sets') {
    const msg = (t, hex) => [...cap.tpl.map(x => [t + x[0] + 0.0001, ...x.slice(1)]), [t + 0.0001, 'r', 6, hex]].sort((a, b) => a[0] - b[0]);
    return [...setUpload(cap.sets[tr.set], cap.countHigh).map(([a, h]) => [0.02, 'r', a, h]), ...msg(0.06, cap.play + tr.slot.toString(16).padStart(2, '0') + '00'),
      ...(cap.follow || []).flatMap(([dt, h]) => msg(0.06 + Math.max(dt, 0.005), h))];
  }
  // the count at $52 and the slots' addresses from $70 are written on their own: the bytes between are the driver's
  const datas = cap.banks[tr.bank], n = datas.length, cnt = Buffer.alloc(2), ptr = Buffer.alloc(n * 2);
  cnt[cap.countHigh ? 0 : 1] = n;
  const msg = (t, hex) => [...cap.tpl.map(x => [t + x[0] + 0.0001, ...x.slice(1)]), [t + 0.0001, 'r', 6, hex]].sort((a, b) => a[0] - b[0]);
  let dest = 0x8000; const data = [];
  datas.forEach((h, i) => { ptr.writeUInt16LE(dest, i * 2); data.push([0.02, 'r', dest, h]); dest += h.length / 2; });
  return [[0.02, 'r', 0x52, cnt.toString('hex')], [0.02, 'r', 0x70, ptr.toString('hex')], ...data, ...msg(0.06, '10ff' + tr.slot.toString(16).padStart(2, '0') + '00')];
}

function saveCapture(file, cap) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(cap))); }
function loadCapture(file) { return JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8')); }

module.exports = { watchTracks, findSongSets, setUpload, bankLua, findBanks, bankCapture, eventsFor, messageTemplate, captureLua, captureSeconds, parseLog, splitByCode, icsLayout, buildRom, saveCapture, loadCapture, WAIT };
