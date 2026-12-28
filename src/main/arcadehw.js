// What a game's board is made of, for the arcade player's displays: the board's own name, its processors and sound chips with their
// speeds. The parts come from MAME (assets/arcade/games.json.gz, made by tools/arcade-gamedb.py: `hw` = [MAME's driver, [[processor,
// clock, how many, 's' for one that drives the sound]...], [[sound chip, clock, how many]...]]). Which board that is, is known by the
// driver; where this list has no name for it, Arcade Database's text about the game may (arcadedb.js), and else it's its maker's.
const has = (h, re) => h[1].some(c => re.test(c[0])), snd = (h, re) => h[2].some(c => re.test(c[0])), mhz = h => (h[1][0] || [])[1] / 1e6;
const BOARDS = {
  // Sega
  'sega/segas16a': 'Sega System 16A', 'sega/segas16b': 'Sega System 16B', 'sega/system16': 'Sega System 16 type', 'sega/segas18': 'Sega System 18', 'sega/segas24': 'Sega System 24',
  'sega/segas32': h => has(h, /V70/) ? 'Sega System Multi 32' : 'Sega System 32', 'sega/segaxbd': 'Sega X Board', 'sega/segaybd': 'Sega Y Board', 'sega/segaorun': 'Sega OutRun board',
  'sega/segahang': (h, g) => /^(sharrier|endur)/.test(g.name) ? 'Sega Space Harrier board' : 'Sega Hang-On board', 'sega/system1': 'Sega System 1 / System 2', 'sega/segac2': 'Sega System C-2', 'sega/stv': 'Sega ST-V (Titan)',
  'sega/segae': 'Sega System E', 'sega/segag80r': 'Sega G80 (raster)', 'sega/segag80v': 'Sega G80 (vector)', 'sega/vicdual': 'Sega/Gremlin VIC Dual', 'sega/zaxxon': 'Sega Zaxxon board', 'sega/megatech': 'Sega Mega-Tech',
  'sega/megaplay': 'Sega Mega Play', 'sega/megadriv_acbl': 'Mega Drive-based board', 'sega/coolridr': 'Sega System H1', 'sega/segald': 'Sega laserdisc board', 'sega/chihiro': 'Sega Chihiro', 'sega/hikaru': 'Sega Hikaru',
  'sega/lindbergh': 'Sega Lindbergh', 'sega/segasp': 'Sega System SP', 'sega/deniam': 'Deniam 16-bit board', 'sega/dc_atomiswave': 'Sammy Atomiswave',
  'sega/naomi': (h, g) => g.bios === 'naomi2' ? 'Sega NAOMI 2' : g.gdrom ? 'Sega NAOMI GD-ROM' : 'Sega NAOMI', 'sega/model1': 'Sega Model 1',
  'sega/model2': h => 'Sega Model 2' + (has(h, /MB86235/) ? 'C-CRX' : has(h, /21062/) ? 'B-CRX' : snd(h, /SCSP/) ? 'A-CRX' : ''), 'sega/model3': h => 'Sega Model 3 Step ' + (mhz(h) < 80 ? '1.0' : mhz(h) < 130 ? '1.5' : '2'),
  // Williams, Bally and Midway
  'midway/midyunit': (h, g) => /^narc/.test(g.name) ? 'Williams Z Unit' : 'Midway Y Unit', 'midway/midtunit': 'Midway T Unit', 'midway/midwunit': 'Midway Wolf Unit', 'midway/midxunit': 'Midway X Unit', 'midway/midvunit': 'Midway V Unit',
  'midway/midzeus': 'Midway Zeus', 'midway/seattle': 'Midway Seattle', 'midway/vegas': 'Midway Vegas', 'midway/atlantis': 'Midway Atlantis', 'midway/midqslvr': 'Midway Quicksilver', 'midway/mcr': 'Bally Midway MCR',
  'midway/mcr3': 'Bally Midway MCR-3', 'midway/mcr68': 'Bally Midway MCR-68', 'midway/williams': 'Williams 6809 board', 'midway/astrocde': 'Bally Astrocade board', 'midway/balsente': 'Bally/Sente SAC-1', 'midway/tmaster': 'Merit Touchmaster',
  // Namco
  'pacman/pacman': 'Namco Pac-Man board', 'namco/galaga': 'Namco Galaga board', 'namco/mappy': 'Namco Mappy board', 'namco/rallyx': 'Namco Rally-X board', 'namco/polepos': 'Namco Pole Position board', 'namco/gaplus': 'Namco Gaplus board',
  'galaxian/galaxian': h => h[1].some(c => c[3]) ? 'Scramble-type board' : 'Galaxian-type board', 'galaxian/scramble': 'Scramble-type board', 'galaxian/scobra': 'Super Cobra-type board', 'namco/namcos86': 'Namco System 86', 'namco/namcos1': 'Namco System 1', 'namco/namcos2': 'Namco System 2',
  'namco/namcos21': 'Namco System 21', 'namco/namcos21_c67': 'Namco System 21', 'namco/namcos21_de': 'Namco System 21', 'namco/namcos22': h => has(h, /68EC020/) ? 'Namco Super System 22' : 'Namco System 22',
  'namco/namcos23': h => mhz(h) < 150 ? 'Namco Gorgon (System 22.5)' : 'Namco System 23', 'namco/namcos10': 'Namco System 10', 'namco/namcos11': 'Namco System 11', 'namco/namcos12': 'Namco System 12',
  'namco/namconb1': (h, g) => /^(outfx|machbrkr)/.test(g.name) ? 'Namco NB-2' : 'Namco NB-1', 'namco/namcona1': h => has(h, /C70/) ? 'Namco NA-2' : 'Namco NA-1', 'namco/namcofl': 'Namco System FL', 'namco/namcond1': 'Namco ND-1',
  // Konami
  'konami/konamigx': 'Konami System GX', 'konami/ksys573': 'Konami System 573', 'konami/konamigv': 'Konami GV System', 'konami/konamigq': 'Konami GQ System', 'konami/hornet': 'Konami Hornet',
  'konami/gticlub': (h, g) => /^hangplt/.test(g.name) ? 'Konami Hang Pilot board' : 'Konami GTI Club board', 'konami/nwk-tr': 'Konami NWK-TR', 'konami/zr107': 'Konami ZR107', 'konami/viper': 'Konami Viper', 'konami/konamim2': 'Konami M2',
  'konami/twin16': 'Konami Twin 16', 'konami/djmain': 'Konami DJ Main', 'konami/twinkle': 'Konami Twinkle System', 'konami/firebeat': 'Konami Firebeat', 'konami/kpython2': 'Konami Python 2', 'konami/cobra': 'Konami Cobra',
  // Capcom, SNK, Taito, Irem, Atari
  'capcom/cps1': h => snd(h, /QSound/) ? 'Capcom CPS-1 with QSound' : 'Capcom CPS-1', 'capcom/cps2': 'Capcom CPS-2', 'capcom/cps3': 'Capcom CPS-3', 'neogeo/neogeo': 'SNK Neo Geo', 'neogeo/neopcb': 'SNK Neo Geo (single board)',
  'neogeo/neogeocd': 'SNK Neo Geo CD', 'snk/hng64': 'SNK Hyper Neo Geo 64', 'snk/snk68': 'SNK 68000 board', 'taito/taito_f3': 'Taito F3 System', 'taito/taito_f2': 'Taito F2 System', 'taito/taito_b': 'Taito B System',
  'taito/taito_h': 'Taito H System', 'taito/taito_l': 'Taito L System', 'taito/taito_x': 'Taito X System', 'taito/taito_z': 'Taito Z System', 'taito/taito_o': 'Taito O System', 'taito/taitosj': 'Taito SJ System', 'taito/taitojc': 'Taito JC System',
  'taito/taitotz': 'Taito Type-Zero', 'taito/taitowlf': 'Taito Wolf System', 'taito/taitopjc': 'Taito Power-JC', 'taito/taitoair': 'Taito Air System', 'sony/taitogn': 'Taito G-NET', 'sony/zn': h => has(h, /CXD8661/) ? 'Sony ZN-2' : 'Sony ZN-1',
  'irem/m72': h => has(h, /V35/) ? 'Irem M84' : 'Irem M72 series', 'irem/m90': 'Irem M90 series', 'irem/m92': 'Irem M92', 'irem/m107': 'Irem M107', 'irem/m62': 'Irem M62', 'irem/m52': 'Irem M52', 'irem/m57': 'Irem M57', 'irem/m58': 'Irem M58',
  'irem/m63': 'Irem M63', 'irem/m10': 'Irem M10 series', 'irem/m14': 'Irem M14', 'irem/vigilant': 'Irem M75 series', 'atari/atarisy1': 'Atari System 1', 'atari/atarisy2': 'Atari System 2', 'atari/atarig1': 'Atari G1', 'atari/atarig42': 'Atari G42',
  'atari/atarigt': 'Atari GT', 'atari/atarigx2': 'Atari GX2', 'atari/harddriv': 'Atari Hard Drivin\' type', 'atari/gauntlet': 'Atari Gauntlet board', 'atari/jaguar': 'Atari CoJag', 'atari/mediagx': 'Atari MediaGX',
  // and the others
  'dataeast/decocass': 'Data East DECO Cassette', 'dataeast/deco_mlc': 'Data East MLC System', 'dataeast/deco32': 'Data East 32-bit board', 'dataeast/simpl156': 'Data East Simple 156', 'dataeast/deco_ld': 'Data East laserdisc board',
  'jaleco/megasys1': 'Jaleco Mega System 1', 'jaleco/ms32': 'Jaleco Mega System 32', 'toaplan/toaplan1': 'Toaplan Version 1', 'toaplan/toaplan2': (h, g) => /raizing|eighting|8ing/i.test(g.maker) ? 'Raizing board (Toaplan 2 type)' : 'Toaplan Version 2',
  'seibu/seibuspi': 'Seibu SPI', 'seibu/seibucats': 'Seibu CATS', 'psikyo/psikyosh': 'Psikyo PS3-V1 / PS5', 'psikyo/psikyo4': 'Psikyo PS4', 'psikyo/psikyo': 'Psikyo 68EC020 board', 'atlus/cave': 'Cave 68000 board', 'cave/cv1k': 'Cave CV1000',
  'kaneko/suprnova': 'Kaneko Super Nova System', 'kaneko/kaneko16': 'Kaneko 16-bit board', 'kaneko/expro02': 'Kaneko EXPRO-02', 'seta/ssv': 'Seta SSV', 'nintendo/aleck64': 'Seta Aleck 64', 'seta/macs': 'MACS cassette system',
  'nintendo/playch10': 'Nintendo PlayChoice-10', 'nintendo/vsnes': 'Nintendo VS. System', 'nintendo/nss': 'Nintendo Super System', 'nintendo/dkong': 'Nintendo Donkey Kong board', 'nintendo/triforce': 'Triforce', 'nintendo/snesb': 'Super Famicom-based board',
  'igs/pgm': 'IGS PolyGame Master', 'igs/pgm2': 'IGS PolyGame Master 2', 'igs/pgm3': 'IGS PolyGame Master 3', 'itech/itech8': 'Incredible Technologies 8-bit board', 'itech/itech32': 'Incredible Technologies 32-bit board', 'itech/iteagle': 'Incredible Technologies Eagle',
  'exidy/exidy440': 'Exidy 440', 'exidy/exidy': 'Exidy Universal Game Board', 'cinematronics/cinemat': 'Cinematronics vector board', 'cinematronics/dlair': 'Cinematronics laserdisc board', 'cinematronics/leland': 'Leland board',
  'gaelco/gaelco2': 'Gaelco CG-1V board', 'gaelco/gaelco3d': 'Gaelco 3D board', 'metro/metro': 'Metro / Imagetek board', 'nmk/nmk16': 'NMK 16-bit board'
};
const COPY = /bootleg|\bhack\b/i;
// "Technos Japan (Taito America license)" -> "Technos Japan board"
const makersBoard = maker => { const m = String(maker || '').split(/ ?[(/]/)[0].replace(/\?/g, '').replace(/\b(Corporation( (Japan|America))?|of America|America Corporation|Corp|Co|Ltd|Inc|USA)\b[.,]*/g, '').replace(/\bAmerica$/, '').replace(/\s+/g, ' ').trim(); return !m || COPY.test(m) || /^<|unknown/i.test(m) ? (COPY.test(maker || '') ? 'Bootleg board' : 'Arcade board') : m + ' board'; };
function boardName(g, h, text) {
  const t = h && BOARDS[h[0]], n = typeof t === 'function' ? t(h, g) : t || text || ''; if (!n) return makersBoard(g.maker);
  return COPY.test(g.maker || '') && !/bootleg/i.test(n) ? n + ' (bootleg)' : n;
}

// ---- processors: a short name (what's printed on the chip) and, for the ones made for one company, what they are
const CPU = [
  [/FD1094/, 'FD1094', '68000'], [/FD1089(\w)/, 'FD1089$1', '68000'], [/^(?:Sega|Nec) (31[57]-\d+)/, '$1', 'Z80'], [/MC-8123/, 'MC-8123', 'Z80'], [/(CXD8[56]\d\d\w*)/, '$1', 'R3000A'], [/^Namco (C\d\d) \((\w+)\)/, '$1', '$2'], [/IGS036/, 'IGS036', 'ARM9'],
  [/ADSP21062/, 'ADSP-21062', 'SHARC'], [/(MB8623[34])/, '$1', 'TGP'], [/MB86235/, 'MB86235', 'TGPx4'], [/SH-2/, 'SH-2'], [/SH-1/, 'SH-1'], [/DECO 222/, 'DECO 222', '6502'], [/KONAMI CPU/, 'KONAMI CPU'], [/^Hudson Soft /, 'HuC6280'], [/RP2A03/, 'RP2A03'], [/5A22/, '5A22'],
  [/Emotion Engine/, 'Emotion Engine'], [/IDT (R\d+)/, '$1'], [/^Intel I(\d86\w*)/, 'i$1'], [/^Intel (\d\w*)/, 'i$1'], [/PowerPC (?:MPC)?(\w+)/, 'PowerPC $1'], [/^MIPS (\w+)/, '$1'], [/TX4925/, 'TX4925'], [/Atari Jaguar (\w+) "(\w+)"/, '$2', 'Jaguar $1'], [/(AT&T )?DSP32C/, 'DSP32C'],
];
const MAKER = /^(Motorola|Zilog|Hitachi|Texas Instruments|Analog Devices|NEC|Intel|Fujitsu|IBM|MOS Technology|Mitsubishi|Sony|Namco|Sharp|Ricoh|Rockwell|Toshiba|Signetics|Philips|RCA|GTE|WDC|Panasonic|Samsung|National Semiconductor|Kawasaki Steel|Data East|Freescale|AMD|Cyrix|Taxan|Hynix|ADChips|Sega|Taito|Nintendo\/Sony) /;
function cpuName(name) {
  const s = String(name || '').replace(/ \((little|big|legacy)\)/g, ''); for (const [re, n, note] of CPU) { const m = re.exec(s); if (m) return { n: n.replace(/\$(\d)/g, (_, k) => m[k]), note: note ? note.replace(/\$(\d)/g, (_, k) => m[k]) : '' }; }
  return { n: s.replace(MAKER, '').replace(/ (MCU|audio processor)$/, '').slice(0, 20), note: '' };
}
// the speed a processor works at. MAME gives the clock fed to it, which some divide inside: the TMS34010 by eight, a 6809 by four...
const INSIDE = [[/TMS34010/, 8], [/TMS34020/, 4], [/KONAMI CPU|MC6809$|HD6309$|MC68(02|08|01|03)\b|HD6[38]70?[13]|NSC8105/, 4], [/CXD8[56]\d\d/, 2]];
const inside = name => { const d = INSIDE.find(([re]) => re.test(name)); return d ? d[1] : 1; };
const rate = hz => !hz ? '' : hz >= 999500 ? `${+(hz / 1e6).toFixed(2)} MHz` : `${Math.round(hz / 1000)} kHz`;

// ---- sound chips: MAME's list also names things that make no sound: filters, mixers, drives, and a sound board beside the chips on it
const QUIET = /\bfilter\b|floppy sound|audio mixer|spectrum analyzer|CD Block/i;
function soundParts(h) {
  let l = h[2].filter(c => !QUIET.test(c[0])); const drop = re => { l = l.filter(c => !re.test(c[0])); };
  // the PC Engine's processor has a sound chip in it. On Data East's boards it's only a processor (its sound isn't connected), but for
  // Battle Rangers', a PC Engine game
  if (/^dataeast\//.test(h[0]) && h[0] !== 'dataeast/battlera') drop(/HuC6280/); else if (l.some(c => /HuC6280 PSG/.test(c[0]))) drop(/HuC6280$/);
  if (l.some(c => /RP2A03 APU/.test(c[0]))) drop(/^Ricoh RP2A03/); if (l.some(c => /ST0016 \(Audio\)/.test(c[0]))) drop(/^ST0016$/);
  if (h[0] === 'sega/segas18') drop(/VDP/); else if (l.some(c => /VDP PSG/.test(c[0]))) drop(/Megadrive VDP/);      // (System 18 has the Mega Drive's video chip, for its picture only)
  if (/^(capcom\/cps3|sega\/naomi)$/.test(h[0])) drop(/CD\/DA/);                             // (the drive only loads the game)
  // MAME's "Samples" stand for something that isn't a chip: the title theme on Konami's Turtles board, the tape in Journey
  const is = { 'konami/tmnt': 'Title theme sample', 'midway/mcr': 'Cassette tape' }[h[0]]; return is ? l.map(c => /^Samples/.test(c[0]) ? [is, 0, 1] : c) : l;
}
function describe(g, h, details) {
  const d = details || {}, out = { board: boardName(g, h, d.board), ids: d.ids || [], cpus: [], chips: [] }; if (!h) return out;
  const aica = snd(h, /AICA/);
  for (const [name, hz, q, s] of h[1]) {
    const arm = /^ARM7/.test(name), c = { ...cpuName(name), q: q || 1, clock: rate(hz / inside(name)), snd: s === 's' };
    if (arm && aica) { c.note = 'in the AICA'; c.clock = ''; } else if (arm && /^igs\/pgm/.test(h[0])) { c.note = 'in the cartridge'; c.clock = ''; }      // (its speed isn't known for certain)
    const same = out.cpus.find(x => x.n === c.n && x.clock === c.clock && x.snd === c.snd); if (same) same.q += c.q; else out.cpus.push(c);
  }
  if (g.bios === 'naomi2') { const m = out.cpus.find(c => c.n === 'SH-4'); if (m) m.q = 2; }                              // (NAOMI 2 has two; MAME's list counts one)
  for (const [name, hz, q] of soundParts(h)) out.chips.push({ name, q: q || 1, clock: rate(hz) });
  return out;
}
module.exports = { describe, boardName, cpuName, rate, BOARDS };
