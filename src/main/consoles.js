// The console player's library: game music rips (NSF, SPC, VGM, GBS, PSF and its family, streamed formats) found loose or in
// .zip / .rar / .7z archives, sorted onto one shelf per console (US models), named from their own tags, with box art fetched
// from the LaunchBox Games Database and kept locally (launchbox.js).
//
// A "game" is one rip set: an archive, a folder of track files, or (for formats that hold every track in one file, like NSF
// and GBS) that one file. Each game keeps its tracks in order with their titles and lengths, and whatever was edited by hand.
const fs = require('fs'), path = require('path'), crypto = require('crypto');

// the consoles, in shelf order: what they are and which files are theirs
const CONSOLES = {
  nes:       { label: 'Nintendo Entertainment System', short: 'NES', lb: 'Nintendo Entertainment System', media: 'cart' },
  snes:      { label: 'Super Nintendo Entertainment System', short: 'Super NES', lb: 'Super Nintendo Entertainment System', media: 'cart' },
  n64:       { label: 'Nintendo 64', short: 'N64', lb: 'Nintendo 64', media: 'cart' },
  gamecube:  { label: 'Nintendo GameCube', short: 'GameCube', lb: 'Nintendo GameCube', media: 'dvd' },
  gb:        { label: 'Game Boy', short: 'Game Boy', lb: 'Nintendo Game Boy', alt: ['Nintendo Game Boy Color'], media: 'handheld' },
  gba:       { label: 'Game Boy Advance', short: 'GBA', lb: 'Nintendo Game Boy Advance', media: 'handheld' },
  virtualboy: { label: 'Virtual Boy', short: 'Virtual Boy', lb: 'Nintendo Virtual Boy', media: 'cart' },
  ds:        { label: 'Nintendo DS', short: 'DS', lb: 'Nintendo DS', media: 'clamshell' },
  '3ds':     { label: 'Nintendo 3DS', short: '3DS', lb: 'Nintendo 3DS', media: 'clamshell' },
  sms:       { label: 'Sega Master System', short: 'Master System', lb: 'Sega Master System', media: 'cart' },
  genesis:   { label: 'Sega Genesis', short: 'Genesis', lb: 'Sega Genesis', media: 'cart' },
  '32x':     { label: 'Sega 32X', short: '32X', lb: 'Sega 32X', media: 'cart' },
  segacd:    { label: 'Sega CD', short: 'Sega CD', lb: 'Sega CD', media: 'longcase' },
  gamegear:  { label: 'Sega Game Gear', short: 'Game Gear', lb: 'Sega Game Gear', media: 'handheld' },
  saturn:    { label: 'Sega Saturn', short: 'Saturn', lb: 'Sega Saturn', media: 'longcase' },
  dreamcast: { label: 'Sega Dreamcast', short: 'Dreamcast', lb: 'Sega Dreamcast', media: 'jewel' },
  ps1:       { label: 'PlayStation', short: 'PlayStation', lb: 'Sony Playstation', media: 'jewel' },
  ps2:       { label: 'PlayStation 2', short: 'PS2', lb: 'Sony Playstation 2', media: 'dvd' },
};
const ORDER = Object.keys(CONSOLES), MONTH = 30 * 864e5;
const ART_NAME = { front: 'box', back: 'box back', spine: 'box spine', cart: 'cartridge', disc: 'disc', title: 'title screen', shot: 'screenshot', logo: 'title logo' };
const V_why = e => { try { return require('./videosearch').ssWhy(e); } catch { return e.message; } };

// the PSF family: version byte -> console (the libraries, .xxxlib, are loaded by the minis and aren't tracks)
const PSF_VERSION = { 0x01: 'ps1', 0x02: 'ps2', 0x11: 'saturn', 0x12: 'dreamcast', 0x21: 'n64', 0x22: 'gba', 0x24: 'ds', 0x25: 'ds', 0x23: 'snes' };
const PSF_EXT = /\.(mini)?(psf2?|ssf|dsf|usf|gsf|2sf|ncsf|snsf)$/i, PSF_LIB = /\.(psf2?|ssf|dsf|usf|gsf|2sf|ncsf|snsf)lib$/i;
// streamed music (vgmstream), by console - the extension alone tells which
const STREAM = { gamecube: /\.(dsp|hps|adp|ast)$/i, '3ds': /\.(bcstm|bfstm|bcwav|cstm)$/i, ps2: /\.(ads|ss2|vpk|mib|npsf)$/i, ps1: /\.(xa|vag)$/i, dreamcast: /\.(adx|ahx)$/i };
const TRACK_EXT = /\.(nsfe?|spc|vgm|vgz|gbs|(mini)?(psf2?|ssf|dsf|usf|gsf|2sf|ncsf|snsf)|dsp|hps|adp|ast|bcstm|bfstm|bcwav|cstm|ads|ss2|vpk|mib|npsf|xa|vag|adx|ahx)$/i;
// everything else vgmstream reads (AFC, RSD, SVAG, GENH, MP3, WAV...: the extension list from its formats.c); the folder says the console
const VGMS_EXT = new RegExp('\\.(' + 'patch3audio|soundstream|ktsl2asbin|nus3audio|rsoundast|rsoundsnd|wavebatch|x360audio|audiopkg|brstmspm|nus3bank|ps3audio|mcadpcm|opusnsw|spsis14|spsis22|ue4opus|adpcmx|at9psv|ladpcm|nsopus|nusnub|nxopus|opusnx|rpgmvo|sounds|stream|switch|tsdse3|tsdse4|ueopus|adpcm|asbin|atsl3|atsl4|atslx|audio|bfwav|bigrp|binka|brstm|brwav|brwsd|btsnd|idmsf|idwav|idxma|ivaud|laifc|laiff|lflac|lopus|mpdsp|msenc|myspd|opusx|wiive|xopus|2dx9|9tav|adm2|afs2|agsc|aifc|aiff|atsl|baka|bank|bg00|bika|bnsf|bsnd|bwav|cads|cbd2|csmp|cwav|data|ddsp|diva|dmsg|dspw|emff|fish|fwav|fwse|gbts|gcub|genh|hvqm|hwas|iadp|idsp|idvi|is14|isws|ivag|jstm|k2sb|ka1a|kces|kcey|kovs|kraw|ktac|ktss|laac|lac3|laif|lasf|lbin|ldat|lmp2|lmp3|lmp4|lmpc|lpcm|lrmh|lstm|lwav|lwma|mdsp|mogg|move|mpds|msvp|mta2|mtaf|mups|musc|musx|naac|nlsd|nub2|nwav|nxms|nxse|p2bt|past|pona|rrds|rsnd|rstm|rvws|rwar|rwav|rwsd|sbin|shaa|shsa|snds|sngw|spsd|srcd|srsa|sspr|ster|strm|svag|swag|swar|swav|sxd2|sxd3|szd1|szd3|txtp|ueba|wavc|wave|wavm|wavx|xa30|xma2|xsew|xsnd|xvag|xwav|xwma|ydsp|11k|208|2dx|3do|3ds|800|a3c|aa3|aaf|aax|abc|abk|ac3|acb|acm|acx|adc|adm|adw|afc|ahv|aif|aix|akb|al2|amb|ams|amx|an2|apc|apm|as4|asd|asf|asr|at3|at9|atx|aud|aus|awa|awb|awc|awd|awx|b1s|baa|baf|bao|bar|bcv|bdm|bgm|bgw|bkh|bkr|blk|bms|bnk|bnm|bns|bo2|bvg|caf|cat|cbx|cfn|chd|chk|ckb|ckd|cks|cnk|cpk|cps|crd|csa|csb|cvs|cwv|cxb|cxk|cxs|dax|dbm|dcs|dct|de2|dec|dic|drm|ds2|dsb|dtk|dty|dvi|dyx|e4x|eas|eda|enm|eno|ens|esf|exa|ezw|fag|fda|fil|flx|fsb|fsv|g1l|gca|gcm|gcw|ged|gen|gin|gmd|gms|grn|gsp|gtd|gwb|gwm|h4m|hab|hbd|hca|hd2|hd3|hdr|hdt|his|hsf|hvg|hwb|hwd|hwx|hx2|hx3|hxc|hxd|hxg|hxx|iab|iap|idx|ifs|ikm|ild|ilf|ilv|ima|imc|imf|imx|int|isb|isd|ish|itl|ivb|ivs|ixa|joe|kat|km9|kma|kmx|kno|kns|koe|kvs|kwa|l00|ldt|lep|lin|lm0|lm1|lm2|lm3|lm4|lm5|lm6|lm7|lpk|lps|lse|lsf|lwd|m4v|mab|mad|map|mc3|mca|mcg|mds|med|mhk|mi4|mic|mio|mjh|mon|mov|mp2|mp3|mpc|mpf|mps|msa|msb|msd|mse|msf|msh|mss|msv|msx|mta|mtt|mul|mus|mvb|mwa|mwv|n64|ndp|nds|new|nfx|nop|nps|nsa|nst|nub|nwa|nxa|oga|ogl|ogs|ogv|oma|omu|oor|opu|oto|ovb|owp|p04|p08|p16|p1d|p2a|p3d|paf|pcm|pdt|phd|pos|ps3|psb|psh|psn|pth|pwb|qwv|rac|rad|rak|ras|raw|rda|res|rkv|rof|rsd|rsf|rsm|rsp|rvw|rws|rwx|rxx|s14|s3s|s3v|sab|sad|saf|sag|sam|sb0|sb1|sb2|sb3|sb4|sb5|sb6|sb7|sbk|sbr|sbv|scd|sch|sd9|sdd|sdf|sdl|sdp|sdt|sdx|se3|seb|sed|seg|sem|sf0|sfa|sfl|sfs|sfx|sgb|sgd|sgt|sig|skx|slb|sli|sm0|sm1|sm2|sm3|sm4|sm5|sm6|sm7|smh|smk|smp|smv|sn0|snb|snd|sng|snr|sns|snu|snz|sod|son|sph|spk|spm|sps|spt|spw|sre|ssd|ssm|ssp|sss|ste|sth|stm|sts|stv|stx|svg|svs|sw2|swd|sxd|szd|tad|tgq|tgv|thp|tmx|tra|trk|trs|tun|ulw|um3|usm|utk|va3|vab|vai|vam|vas|vbk|vbx|vca|vcb|vdm|vds|vgi|vgs|vgv|vid|vig|vis|vm4|vms|vmu|voi|vp6|vsf|vsv|vxn|waa|wac|wad|waf|wam|was|wav|wax|way|wb2|wbd|wbk|wem|wic|wip|wlv|wmw|wp2|wpd|wsd|wsi|wst|wua|wv2|wv6|wvd|wve|wvp|wvs|wvx|wxh|wxv|xa2|xag|xai|xau|xav|xbw|xen|xhd|xma|xmd|xms|xmu|xmv|xnb|xps|xse|xsf|xsh|xss|xst|xwb|xwc|xwm|xws|xwv|ymf|zic|zsd|zsm|zss|zwv|ad|ai|al|ao|ap|bx|cd|d2|da|hd|lp|ms|no|pk|sc|se|sw|sx|u0|uv|v0|v1|vb|vh|vs|wb|wd|xb|4|8|l|r|v|w|x'.split('|').join('|') + ')$', 'i');
// the other Game_Music_Emu formats: SGC (Master System, Game Gear, ColecoVision), KSS (MSX), HES (PC Engine), AY, SAP, GYM
const GME_EXT = /\.(sgc|kss|hes|ay|sap|gym)$/i;
// CD audio (Red Book): the disc's own audio tracks, ripped to ordinary sound files, beside the rip or in its archive - for the CD
// consoles only; they make their own part of the game's track list, played through FFmpeg
const REDBOOK = /\.(flac|mp3|wav|ogg|m4a|opus|ape|wv)$/i, CD_CONSOLES = new Set(['segacd', 'saturn', 'ps1', 'dreamcast']);
// a CD track's name from its file when its tags have none: "[data] - 03 - Stage 1", "Sega - 05 - Level 1", "05 Level 1" -> the title
const cdTitle = f => { const n = stem(f).replace(/^\s*\[[^\]]*\]\s*-?\s*/, ''), m = n.match(/^(?:.*?\s-\s)?\d{1,3}\s*[-_.]?\s+(.+)$/); return (m ? m[1] : n).trim() || n; };
const isTrack = f => TRACK_EXT.test(f) || GME_EXT.test(f) || VGMS_EXT.test(f) || REDBOOK.test(f);
const ARCHIVE = /\.(zip|7z|rar|rsn)$/i;
const MULTI = /\.(nsfe?|gbs|sgc|kss|hes|ay|sap)$/i;             // every track in one file

// ---- tag readers -------------------------------------------------------------------------------------------------------------
const cstr = (b, o, n) => { const s = b.subarray(o, o + n); const z = s.indexOf(0); return (z < 0 ? s : s.subarray(0, z)).toString('latin1').replace(/[\x00-\x1f]/g, '').trim(); };
const clock = s => { const m = String(s || '').trim().match(/^(?:(\d+):)?(?:(\d+):)?(\d+(?:[.,]\d+)?)$/); if (!m) return 0; const p = [m[1], m[2], m[3]].filter(v => v !== undefined).map(v => parseFloat(String(v).replace(',', '.'))); return p.reduce((a, v) => a * 60 + v, 0); };

// PSF / PSF2 / SSF / DSF / USF / GSF / 2SF: "PSF", a version byte, sizes, then [TAG] key=value lines
function psfTags(buf) {
  if (!buf || buf.length < 16 || buf.toString('latin1', 0, 3) !== 'PSF') return null;
  const ver = buf[3], rs = buf.readUInt32LE(4), ps = buf.readUInt32LE(8), at = 16 + rs + ps, tags = {};
  if (buf.length >= at + 5 && buf.toString('latin1', at, at + 5) === '[TAG]') {
    const txt = buf.toString(/utf8=1/i.test(buf.toString('latin1', at, at + 4096)) ? 'utf8' : 'latin1', at + 5);
    for (const line of txt.split(/\r?\n/)) { const m = line.match(/^\s*([^=\s]+)\s*=\s*(.*?)\s*$/); if (m) { const k = m[1].toLowerCase(); tags[k] = tags[k] ? tags[k] + '\n' + m[2] : m[2]; } }
  }
  return { console: PSF_VERSION[ver] || null, ver, title: tags.title, game: tags.game, artist: tags.artist, year: tags.year, publisher: tags.copyright, length: clock(tags.length), fade: clock(tags.fade) };
}
// SPC (SNES): ID666 tags in the header, text or binary
function spcTags(buf) {
  if (!buf || buf.length < 0x100 || buf.toString('latin1', 0, 27) !== 'SNES-SPC700 Sound File Data') return null;
  const has = buf[0x23] === 26, t = { console: 'snes' };
  if (!has) return t;
  t.title = cstr(buf, 0x2e, 32); t.game = cstr(buf, 0x4e, 32);
  // text form: the length (seconds) is 3 ASCII digits at A9; binary form puts the artist one byte later
  const txtLen = buf.toString('latin1', 0xa9, 0xac), isText = /^[\d\x00 ]{3}$/.test(txtLen) && !/^\x00+$/.test(buf.toString('latin1', 0xa9, 0xb1)) || /^\d/.test(txtLen);
  if (isText) { t.length = parseInt(txtLen, 10) || 0; t.artist = cstr(buf, 0xb1, 32); }
  else { t.length = buf.readUIntLE(0xa9, 3) || 0; t.artist = cstr(buf, 0xb0, 32); }
  // the extended ID666 block, when there is one, can carry longer names
  if (buf.length > 0x10208 && buf.toString('latin1', 0x10200, 0x10204) === 'xid6') {
    let p = 0x10208; const end = Math.min(buf.length, 0x10208 + buf.readUInt32LE(0x10204));
    while (p + 4 <= end) {
      const id = buf[p], type = buf[p + 1], len = buf.readUInt16LE(p + 2); p += 4;
      if (type === 0) continue;
      const s = type === 1 ? cstr(buf, p, len) : null;
      if (id === 0x01 && s) t.title = s; else if (id === 0x02 && s) t.game = s; else if (id === 0x03 && s) t.artist = s; else if (id === 0x14 && type === 4) t.year = String(buf.readUInt16LE(p));
      p += (len + 3) & ~3;
    }
  }
  return t;
}
// NSF / NSFE (NES): the whole soundtrack in one file
function nsfTags(buf) {
  if (!buf) return null;
  if (buf.length >= 0x80 && buf.toString('latin1', 0, 5) === 'NESM\x1a') return { console: 'nes', count: buf[6], first: buf[7] || 1, game: cstr(buf, 0x0e, 32), artist: cstr(buf, 0x2e, 32), publisher: cstr(buf, 0x4e, 32) };
  if (buf.length >= 8 && buf.toString('latin1', 0, 4) === 'NSFE') {
    const t = { console: 'nes', count: 0, names: [], lens: [] }; let p = 4;
    while (p + 8 <= buf.length) {
      const len = buf.readUInt32LE(p), id = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len); p += 8 + len;
      if (id === 'INFO' && d.length >= 9) { t.count = d[8]; t.first = (d[9] || 0) + 1; }
      else if (id === 'auth') { const s = d.toString('utf8').split('\0'); t.game = s[0]; t.artist = s[1]; t.publisher = s[2]; }
      else if (id === 'tlbl') t.names = d.toString('utf8').split('\0');
      else if (id === 'time') for (let i = 0; i + 4 <= d.length; i += 4) t.lens.push(Math.max(0, d.readInt32LE(i)) / 1000);
      else if (id === 'NEND') break;
    }
    return t;
  }
  return null;
}
// GBS (Game Boy)
function gbsTags(buf) {
  if (!buf || buf.length < 0x70 || buf.toString('latin1', 0, 3) !== 'GBS') return null;
  return { console: 'gb', count: buf[4], first: buf[5] || 1, game: cstr(buf, 0x10, 32), artist: cstr(buf, 0x30, 32), publisher: cstr(buf, 0x50, 32) };
}
// VGM / VGZ (Genesis, Master System, Game Gear - and others): the chips it uses tell the console, GD3 tags name it
function vgmTags(buf) {
  if (!buf) return null;
  if (buf[0] === 0x1f && buf[1] === 0x8b) { try { buf = require('zlib').gunzipSync(buf); } catch { return null; } }
  if (buf.length < 0x40 || buf.toString('latin1', 0, 4) !== 'Vgm ') return null;
  const ver = buf.readUInt32LE(8), u32 = o => (o + 4 <= buf.length ? buf.readUInt32LE(o) : 0);
  const sn = u32(0x0c), ym2413 = u32(0x10), ym2612 = ver >= 0x110 ? u32(0x2c) : 0, gb = ver >= 0x161 ? u32(0x80) : 0, nes = ver >= 0x161 ? u32(0x84) : 0, pwm = ver >= 0x151 ? u32(0x70) : 0, vsu = ver >= 0x171 ? u32(0xc4) : 0;
  const samples = u32(0x18), loopS = u32(0x20), t = { length: samples / 44100, loop: loopS / 44100 };
  const gd3 = u32(0x14) ? 0x14 + u32(0x14) : 0;
  if (gd3 && buf.length > gd3 + 12 && buf.toString('latin1', gd3, gd3 + 4) === 'Gd3 ') {
    const len = buf.readUInt32LE(gd3 + 8), s = buf.subarray(gd3 + 12, Math.min(buf.length, gd3 + 12 + len)).toString('utf16le').split('\0');
    t.title = s[0] || s[1]; t.game = s[2] || s[3]; t.system = s[4] || s[5]; t.artist = s[6] || s[7]; t.year = (s[8] || '').match(/\d{4}/) ? s[8].match(/\d{4}/)[0] : '';
  }
  const sys = String(t.system || '');
  t.console = vsu ? 'virtualboy' : pwm || /32x/i.test(String(t.system || '')) ? '32x' : /virtual ?boy/i.test(String(t.system || '')) ? 'virtualboy' : ym2612 ? 'genesis' : gb ? 'gb' : nes ? 'nes'
    : (sn || ym2413) ? (/game ?gear/i.test(sys) ? 'gamegear' : /genesis|mega ?drive/i.test(sys) ? 'genesis' : /master ?system|mark ?iii|sms/i.test(sys) || ym2413 ? 'sms' : /sg-?1000|colecovision|bbc|sega computer|mega ?cd/i.test(sys) ? null : 'sms') : null;
  if (/game ?gear/i.test(sys) && sn && !ym2612) t.console = 'gamegear';
  // the Sega CD: its PCM chip (RF5C164) in the header, or the system named
  const rf = ver >= 0x151 ? u32(0x6c) : 0; if (rf || /(sega|mega) ?cd/i.test(sys)) t.console = 'segacd';
  return t;
}
function tagsFor(name, buf) {
  if (/\.nsfe?$/i.test(name)) return nsfTags(buf);
  if (/\.gbs$/i.test(name)) return gbsTags(buf);
  if (/\.spc$/i.test(name)) return spcTags(buf);
  if (/\.sgc$/i.test(name) && buf && buf.toString('latin1', 0, 3) === 'SGC') return { console: ['sms', 'gamegear', null][buf[0x28]] || 'sms', count: buf[0x25] || 1, game: cstr(buf, 0x40, 32), artist: cstr(buf, 0x60, 32), publisher: cstr(buf, 0x80, 32) };
  if (/\.vg[mz]$/i.test(name)) return vgmTags(buf);
  if (PSF_EXT.test(name)) return psfTags(buf);
  // streams shared by the PlayStation and PS2 (.mib, .vag, .ads...): the disc's serial in the file name, when it's there, says which
  // (PS1: SLUS-00xxx/01xxx, SLPM-86xxx/87xxx, SLES-0xxxx/1xxxx, SCUS-94xxx...; PS2: SLUS-2xxxx, SLPM-6xxxx, SLES-5xxxx, SCUS-97xxx)
  const ser = base(name).match(/\b(S[CL][UEPK][SMA])[-_ ]?(\d)(\d)\d{3}/i);
  if (ser && /\.(mib|vag|ads|ss2|vpk|xa|npsf)$/i.test(name)) {
    const [, , a, b] = ser, ps2 = a === '2' || a === '5' || a === '6' || (/^SCUS$/i.test(ser[1]) && a === '9' && b === '7');
    return { console: ps2 ? 'ps2' : 'ps1' };
  }
  for (const [c, re] of Object.entries(STREAM)) if (re.test(name)) return { console: c };
  return null;
}

// ---- reading rips: loose files, folders, archives -----------------------------------------------------------------------------
function openArchive(file) {
  if (/\.(7z|rar|rsn)$/i.test(file)) return require('./sevenzip').open7z(file);   // 7-Zip reads RAR (and RSN, SPC sets) too
  return require('./psf').openZip(file);
}
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const base = n => String(n).split(/[\\/]/).pop();
const stem = n => base(n).replace(/\.[^.]+$/, '');
const idOf = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
// a game known by what it is, not where its file is: its console and its name, plain (for a game whose files were moved)
const gameKey = g => `${g.console}|${String(g.title || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, '')}`;
// a clip Digi-Deck downloaded into a temporary folder of its own
const isDownload = f => { const t = require('os').tmpdir(); return f.startsWith(t) && /[\\/]digideck-video-[^\\/]+[\\/][^\\/]+$/.test(f); };
// the name of a rip set when its tags don't give one: the archive or folder name without the usual dump decorations
const cleanName = s => String(s || '').replace(/\.(zip|7z|rar|rsn)$/i, '').replace(/\.zophar$/i, '').replace(/\s*\(EMU\)\s*/gi, ' ').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').replace(/\s*\[[^\]]*\]\s*/g, ' ').replace(/\s*\((?:\d{4}|[A-Z][a-z]+(?:,[^)]*)?|U|E|J|USA|Europe|Japan|NTSC|PAL|[a-z ]+ rip|v\d[^)]*)\)\s*/g, ' ').replace(/\s+/g, ' ').trim();

// a set of track files (from one folder or archive) into games: grouped by the folder inside the archive, then sorted onto a
// console by the tags of its tracks
// NEZplug-style .m3u playlists (one per track, in zophar's sets): "file.gbs::GBS,track,title,time,loop,fade" - they name the tracks,
// time them and leave out the unused ones, so a set that has them plays from them, in their order
function m3uEntries(files, read) {
  const out = []; let order = 0;
  for (const f of files.filter(n => /\.m3u8?$/i.test(n)).sort(natural)) {
    let txt = ''; try { txt = read(f).toString(/\.m3u8$/i.test(f) ? 'utf8' : 'latin1'); } catch { continue; }
    for (const line of txt.split(/\r?\n/)) {
      const m = line.match(/^\s*([^#].*?)::(NSFE?|GBS|HES|KSS|AY|SAP|SGC)\s*,\s*(\$?[0-9a-f]+)\s*,(.*)$/i); if (!m) continue;
      const parts = m[4].split(/(?<!\\),/).map(x => x.replace(/\\,/g, ',').trim());
      const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/') + 1) : '';
      const sub = m[3][0] === '$' ? parseInt(m[3].slice(1), 16) : parseInt(m[3], 10);
      const title = (parts[0] || '').split(' - ')[0].trim();
      out.push({ file: dir + m[1].trim(), sub, title, length: clock(parts[1]), fade: parts[3] !== undefined && parts[3] !== '' ? clock(parts[3]) : undefined, order: order++ });
    }
  }
  return out;
}
function gamesFromFiles(src, files, read, opts = {}) {
  const groups = new Map(), lists = m3uEntries(files, read);
  const listed = new Map(); for (const e of lists) { const k = e.file.toLowerCase(); if (!listed.has(k)) listed.set(k, []); listed.get(k).push(e); }
  const realName = n => files.find(f => f.toLowerCase() === n) || null;
  for (const f of files) {
    if (!isTrack(f) || PSF_LIB.test(f)) continue;
    // a multi-track file the playlists cover goes in with the rest of its folder (one game, in the playlists' order)
    if (MULTI.test(f) && listed.size && !listed.has(f.toLowerCase())) continue;
    const key = MULTI.test(f) && !listed.size ? f : f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  // CD audio in its own folder of the set ("Red-Book", "CD Audio", "MP3"...): it belongs with the console's own music beside or
  // above it - one game, the CD tracks as their own part of its list
  const parentOf = k => (k.includes('/') ? k.slice(0, k.lastIndexOf('/')) : '');
  const cdOnly = list => list.every(f => REDBOOK.test(f));
  for (const [key, list] of [...groups]) {
    if (!key || !cdOnly(list) || MULTI.test(key)) continue;
    const emu = [...groups.keys()].filter(k => k !== key && !cdOnly(groups.get(k)));
    const up = emu.find(k => k === parentOf(key)), sib = emu.filter(k => parentOf(k) === parentOf(key));
    const into = up !== undefined ? up : sib.length === 1 ? sib[0] : emu.length === 1 ? emu[0] : null;
    if (into === null) continue;
    groups.get(into).push(...list); groups.delete(key);
  }
  const out = [];
  for (const [key, list] of groups) {
    list.sort(natural);
    const tracks = [], votes = {}; let game = '', artist = '', year = '', publisher = '', system = '';
    for (const f of list) {
      let buf = null; try { buf = read(f); } catch {}
      const t = (buf && tagsFor(f, buf)) || {};
      if (t.console) votes[t.console] = (votes[t.console] || 0) + 1;
      game = game || t.game || ''; artist = artist || t.artist || ''; year = year || t.year || ''; publisher = publisher || t.publisher || ''; system = system || t.system || '';
      if (MULTI.test(f) && listed.has(f.toLowerCase())) continue;     // its tracks come from the playlists, below
      if (REDBOOK.test(f)) { tracks.push({ file: f, title: cdTitle(f), length: 0, cd: true }); continue; }
      if (MULTI.test(f)) {
        const n = t.count || 1;
        for (let i = 0; i < n; i++) tracks.push({ file: f, sub: i, title: (t.names && t.names[i]) || `Track ${i + 1}`, length: (t.lens && t.lens[i]) || 0 });
      } else tracks.push({ file: f, title: t.title || stem(f).replace(/^\d+\s*[-_.]\s*/, ''), length: t.length || 0, fade: t.fade || 0, ...(t.loop ? { loop: t.loop } : {}) });
    }
    const inGroup = lists.filter(e => list.some(f => f.toLowerCase() === e.file.toLowerCase())).sort((x, y) => x.order - y.order);
    for (const e of inGroup) tracks.push({ file: realName(e.file.toLowerCase()) || e.file, sub: e.sub, title: e.title || `Track ${e.sub + 1}`, length: e.length || 0, ...(e.fade !== undefined ? { fade: e.fade } : {}) });
    // untagged files named like disc files (SLUS-01104_ERA1, SLUS-01104_ERA2...): the part they all share comes off their titles
    const plain = tracks.filter(t => !t.sub && t.title === stem(t.file).replace(/^\d+\s*[-_.]\s*/, ''));
    if (plain.length > 1 && plain.length === tracks.length) {
      let pre = plain[0].title; for (const t of plain) while (pre && !t.title.startsWith(pre)) pre = pre.slice(0, -1);
      const cut = Math.max(pre.lastIndexOf('_'), pre.lastIndexOf('-'), pre.lastIndexOf(' ')) + 1;
      if (cut >= 4) for (const t of plain) t.title = t.title.slice(cut) || t.title;
    }
    // NSF / GBS / PSF copyright fields are usually "1990 Capcom": the year and the publisher
    const cy = String(publisher).match(/^\s*(?:\(c\)|©)?\s*((?:19|20)\d\d)\b[\s,.-]*(.*)$/i);
    if (cy) { year = year || cy[1]; publisher = cy[2].trim(); }
    let con = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    if (!con) { const fc = folderConsole(src, key); if (fc) con = [fc, 1]; }        // a format any console could use: its folder says which
    // CD audio counts only on a CD console's shelf (a loose MP3 or WAV elsewhere stays an ordinary stream for vgmstream);
    // the CD tracks go after the console's own music, as their own part of the list
    if (con && !CD_CONSOLES.has(con[0])) for (let i = tracks.length - 1; i >= 0; i--) { const t = tracks[i]; if (!t.cd) continue; if (VGMS_EXT.test(t.file)) delete t.cd; else tracks.splice(i, 1); }
    if (con && CD_CONSOLES.has(con[0])) { const emu = tracks.filter(t => !t.cd), cd = tracks.filter(t => t.cd); tracks.length = 0; tracks.push(...emu, ...cd); }
    if (!con || !tracks.length) continue;
    const where = key && !MULTI.test(key) ? key : '';
    const title = game || cleanName(MULTI.test(key) ? stem(key) : base(where) || base(src));
    out.push({ id: idOf(src + '|' + key), console: con[0], title, artist, year, publisher, system, path: src, inner: key, tracks });
  }
  return out;
}
function scanFile(file) {
  if (ARCHIVE.test(file)) {
    const z = openArchive(file);
    try { return gamesFromFiles(file, z.names, n => z.read(n)); } finally { try { z.close(); } catch {} }
  }
  if (!isTrack(file)) return [];
  return gamesFromFiles(file, [path.basename(file)], () => fs.readFileSync(file)).map(g => ({ ...g, path: file, inner: '' }));
}
// a folder: its archives one by one, its loose multi-track files one by one, and its other loose tracks as one set per folder
function scanFolder(dir, onGame, depth = 0) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  const seen = onGame.seen; if (seen) seen.add(dir);
  const here = [], subs = [], loose = [];
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth < 8) { const got = []; const f = g => got.push(g); f.seen = seen; scanFolder(p, f, depth + 1); subs.push(...got.map(g => ({ g, sub: e.name }))); } continue; }
    if (ARCHIVE.test(e.name) || MULTI.test(e.name)) { if (seen) seen.add(p); try { here.push(...scanFile(p)); } catch {} }
    else if (isTrack(e.name)) loose.push(e.name);
  }
  if (loose.length) here.push(...gamesFromFiles(dir, loose, n => fs.readFileSync(path.join(dir, n))).map(g => ({ ...g, inner: '' })));
  // CD audio on its own - loose beside an archived rip, or in a folder of its own beside or under the rip ("Red Book", "CD
  // Audio"...): it joins that game (the one game here, or the one its name matches), its tracks kept with the folder they're in
  const isCd = g => g.tracks.length && g.tracks.every(t => t.cd), words = s => cleanName(s).toLowerCase().replace(/\b(red ?book|cd ?audio|cdda|audio|mp3|flac|ost|music|soundtrack)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const others = () => here.concat(subs.map(x => x.g)).filter(h => !isCd(h) && CD_CONSOLES.has(h.console));
  const hostFor = (g, name) => {
    const near = here.filter(h => !isCd(h) && CD_CONSOLES.has(h.console)); if (near.length === 1 && !subs.some(x => !isCd(x.g))) return near[0];
    const w = words(name || g.title); if (!w) return null;
    return others().find(h => { const hw = words(h.inner ? h.title : base(h.path)); return hw && (hw === w || hw.startsWith(w) || w.startsWith(hw)); }) || others().find(h => { const hw = words(h.title); return hw && (hw === w || hw.startsWith(w) || w.startsWith(hw)); }) || null;
  };
  const dirOf = h => { try { return fs.statSync(h.path).isDirectory() ? h.path : path.dirname(h.path); } catch { return path.dirname(h.path); } };
  const join = (host, g) => {
    if (!host || host === g || g.inner || ARCHIVE.test(g.path)) return false;
    const rel = path.relative(dirOf(host), g.path).split(path.sep).join('/');
    host.tracks.push(...g.tracks.map(t => ({ ...t, file: rel ? rel + '/' + t.file : t.file, cd: true, outside: true }))); return true;
  };
  const gone = new Set();
  for (const g of here.filter(isCd)) if (join(hostFor(g, g.title), g)) gone.add(g);
  for (const { g, sub } of subs) if (isCd(g) && g.path === path.join(dir, sub) && join(hostFor(g, sub), g)) gone.add(g);
  for (const { g } of subs) if (!gone.has(g)) onGame(g);
  here.filter(g => !gone.has(g)).forEach(onGame);
}

// music sorted into a folder per console: the folder's name says which console it is, and that wins over what the files suggest
// (a GBS is a Game Boy or a Game Boy Color rip alike; a stream format is shared by several consoles)
const FOLDER_CONSOLE = [
  [/^(nes|famicom|nintendo(entertainmentsystem)?)$/, 'nes'], [/^(snes|supernes|supernintendo|superfamicom|sfc)$/, 'snes'], [/^(n64|nintendo64)$/, 'n64'],
  [/^(gbc|gameboycolou?r)$/, 'gbc'], [/^(gb|gameboy|dmg)$/, 'gb'], [/^(gba|gameboyadvance)$/, 'gba'], [/^(nds|ds|nintendods)$/, 'ds'], [/^(3ds|n3ds|nintendo3ds)$/, '3ds'],
  [/^(gc|gcn|ngc|gamecube|nintendogamecube)$/, 'gamecube'], [/^(sms|mastersystem|segamastersystem)$/, 'sms'], [/^(gg|gamegear|segagamegear)$/, 'gamegear'],
  [/^(segacd|megacd|segamegacd|scd|mcd|segacdmusic)$/, 'segacd'], [/^(genesis|segagenesis|megadrive|segamegadrive|md)$/, 'genesis'], [/^(32x|sega32x|genesis32x|megadrive32x|mars|super32x)$/, '32x'], [/^(vb|virtualboy|nintendovirtualboy)$/, 'virtualboy'], [/^(saturn|segasaturn|ss)$/, 'saturn'], [/^(dc|dreamcast|segadreamcast)$/, 'dreamcast'],
  [/^(ps1|psx|psone|playstation(1)?|sonyplaystation)$/, 'ps1'], [/^(ps2|playstation2|sonyplaystation2)$/, 'ps2']
];
function folderConsole(file, inner) {
  const parts = String(file).split(/[\\/]/).concat(String(inner || '').split('/')).filter(Boolean).reverse();
  for (const seg of parts) { const k = seg.toLowerCase().replace(/[^a-z0-9]/g, ''); for (const [re, c] of FOLDER_CONSOLE) if (re.test(k)) return c; }
  return null;
}

// ---- the library ---------------------------------------------------------------------------------------------------------------
class Consoles {
  constructor({ userData, getSettings, log } = {}) {
    this.dir = path.join(userData, 'consoles'); fs.mkdirSync(path.join(this.dir, 'art'), { recursive: true }); fs.mkdirSync(path.join(this.dir, 'videos'), { recursive: true });
    this.file = path.join(this.dir, 'library.json'); this.getSettings = getSettings || (() => ({})); this.log = log || (() => {});
    this.lb = new (require('./launchbox').LaunchBox)({ dir: this.dir, log: this.log });
  }
  load() { if (!this._j) { try { this._j = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this._j = { games: {}, folders: [] }; }
      // titles saved before folder paths with backslashes (Windows) were split: the folder's whole path became the name
      for (const g of Object.values(this._j.games || {})) if (/[\\/]/.test(g.title || '') && /^[a-z]:[\\/]|^[\\/]/i.test(g.title)) g.title = cleanName(base(g.title));
      // gameplay clips kept anywhere but the videos folder (with the pictures, or still where they were downloaded or chosen) are
      // copied into it, so every clip lives with Digi-Deck's own data
      let moved = 0;
      for (const g of Object.values(this._j.games || {})) { const v = g.art && g.art.video; if (!v || v.startsWith(this.videoDir()) || !fs.existsSync(v)) continue;
        try { const dst = path.join(this.videoDir(), `${g.id}-video-${Date.now().toString(36)}${path.extname(v).toLowerCase() || '.mp4'}`); fs.copyFileSync(v, dst); g.art.video = dst; moved++;
          if (v.startsWith(this.artDir()) || isDownload(v)) { try { fs.unlinkSync(v); } catch {} } } catch (e) { this.log('video move', v, e.message); } }
      if (moved) this.save(); }
    return this._j; }
  save() { const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(this._j)); fs.renameSync(t, this.file); }
  // pictures from the LaunchBox Games Database for the Web… picker: every picture of the closest games (from the database that's on
  // this computer: it's downloaded the first time Get art runs)
  // sets: for an arcade game, its ROM set and its parent's; a ROM set's name can be typed too
  async lbPictures(title, platformLabel, sets = []) {
    if (!this.lb.games) { try { if (!fs.existsSync(this.lb.indexFile) && fs.existsSync(this.lb.zip)) await this.lb.ready({ local: true }); else this.lb.load(); } catch { throw new Error('the LaunchBox database isn\'t on this computer yet - use Get art… on the shelves once'); } }
    const con = Object.values(CONSOLES).find(c => c.label === platformLabel), plats = platformLabel === 'Arcade' ? require('./launchbox').ARCADE_PLATFORMS : con ? [con.lb, ...(con.alt || [])].filter(Boolean) : [];
    let games = this.lb.candidates(title, plats); if (!games.length && plats.length) games = this.lb.candidates(title, []);
    if (platformLabel === 'Arcade') { const typed = require('./ssart')._romName(title), hit = this.lb.findArcade([typed, ...sets], sets.length ? [title] : []); if (hit) games = [hit, ...games.filter(g => g.id !== hit.id)]; }
    const NAMES = { front: 'Box front', back: 'Box back', spine: 'Spine', cart: 'Cartridge', cartBack: 'Cartridge back', disc: 'Disc', logo: 'Logo', title: 'Title screen', marquee: 'Marquee', flyer: 'Flyer' };
    const out = [];
    for (const g of games) for (const [k, u] of Object.entries(g.images)) out.push({ image: u, thumb: u, title: `${g.name} (${g.platform}${g.year ? ', ' + g.year : ''}) - ${NAMES[k] || (/^shot/.test(k) ? 'Gameplay' : k)}`, source: 'https://gamesdb.launchbox-app.com/' });
    return out;
  }
  artDir() { return path.join(this.dir, 'art'); }
  videoDir() { return path.join(this.dir, 'videos'); }
  // whether each game's file is there, checked all at once (in parallel - quick even on a network or USB drive, where one at a
  // time took seconds) and remembered for 30 seconds; list() then only reads the answers
  async checkPaths() {
    const j = this.load(), now = Date.now(); this._there = this._there || new Map();
    const todo = [...new Set(Object.values(j.games).map(g => g.path).filter(p => p && !(this._there.has(p) && now - this._there.get(p).at < 30000)))];
    let i = 0; const one = async () => { while (i < todo.length) { const p = todo[i++]; let ok = false; try { await fs.promises.access(p); ok = true; } catch {} this._there.set(p, { at: Date.now(), ok }); } };
    await Promise.all(Array.from({ length: Math.min(48, todo.length) }, one));
  }
  there(p) { const c = this._there && this._there.get(p); return c && Date.now() - c.at < 60000 ? c.ok : fs.existsSync(p); }
  // ---- what Digi-Deck remembers about a game that comes off the shelf (removed, or the whole shelf cleared): its pictures, clip,
  // hand edits and box-art match, so adding the same game again - even after clearing everything - brings all of it back
  remember(j, g) { j.memory = j.memory || {}; j.memory[g.id] = { ...g, removed: Date.now() }; (j.memoryKey = j.memoryKey || {})[gameKey(g)] = g.id; }
  recall(j, g) {
    const mem = (j.memory || {})[g.id] || (j.memory || {})[(j.memoryKey || {})[gameKey(g)]];
    const out = { art: {} };
    if (mem) {
      for (const [k, p] of Object.entries(mem.art || {})) if (p && fs.existsSync(p)) out.art[k] = p;
      for (const k of ['edited', 'mine', 'lb', 'artist', 'year', 'publisher', 'added', 'lengths']) if (mem[k] !== undefined) out[k] = mem[k];
      // the originals behind adjusted pictures, and their Adjust settings
      const orig = Object.fromEntries(Object.entries(mem.orig || {}).filter(([k, p]) => p && out.art[k] && fs.existsSync(p))); if (Object.keys(orig).length) { out.orig = orig; out.adj = Object.fromEntries(Object.keys(orig).map(k => [k, (mem.adj || {})[k]]).filter(([, v]) => v)); }
      delete j.memory[mem.id]; for (const [k, id] of Object.entries(j.memoryKey || {})) if (id === mem.id) delete j.memoryKey[k];
    }
    // and whatever is still in the folders under this game's id (a shelf cleared before Digi-Deck kept a memory): the newest of each
    const ids = [g.id, mem && mem.id].filter(Boolean);
    for (const dir of [this.artDir(), this.videoDir()]) { let names = []; try { names = fs.readdirSync(dir); } catch {}
      for (const n of names.sort()) { const m = /^([0-9a-f]{16})-([a-zA-Z]+)-([0-9a-z]+)\.\w+$/.exec(n); if (!m || !ids.includes(m[1]) || out.art[m[2]] || /orig$/.test(m[2])) continue;
        const same = names.filter(x => x.startsWith(`${m[1]}-${m[2]}-`)).sort((a, b) => parseInt(b.split('-')[2], 36) - parseInt(a.split('-')[2], 36));
        out.art[m[2]] = path.join(dir, same[0]); } }
    return Object.keys(out.art).length || mem ? out : null;
  }
  list() {
    const j = this.load();
    // (Digi-Deck's own pictures and clips: its two folders are read once, not every picture checked on the disk; the games'
    // files: checked all at once beforehand by checkPaths)
    const own = new Map(); for (const d of [this.artDir(), this.videoDir()]) { let names = []; try { names = fs.readdirSync(d); } catch {} own.set(d, new Set(names)); }
    const has = p => { const d = path.dirname(p), s = own.get(d); return s ? s.has(path.basename(p)) : fs.existsSync(p); };
    return Object.values(j.games).map(g => ({ ...g, ...(g.edited || {}), consoleLabel: CONSOLES[(g.edited && g.edited.console) || g.console].label, exists: this.there(g.path),
      art: Object.fromEntries(Object.entries(g.art || {}).filter(([, p]) => p && has(p))) }))
      .sort((a, b) => ORDER.indexOf(a.console) - ORDER.indexOf(b.console) || natural(a.title, b.title));
  }
  // add files and folders: returns how many new games, how many already shelved
  scan(paths = []) {
    const j = this.load(); let added = 0, known = 0, changed = 0, restored = 0;
    // a set already on the shelf: what the files say now (tracks, names, console) - hand edits are kept apart in g.edited
    const take = g => {
      const fc = folderConsole(g.path, g.inner); if (fc && CONSOLES[fc]) g.console = fc;
      if (j.games[g.id]) {
        known++; const o = j.games[g.id], before = JSON.stringify([o.tracks, o.title, o.console]);
        Object.assign(o, { tracks: g.tracks, path: g.path, inner: g.inner, title: g.title, console: g.console, artist: g.artist || o.artist, year: g.year || o.year, publisher: g.publisher || o.publisher, system: g.system || o.system });
        if (JSON.stringify([o.tracks, o.title, o.console]) !== before) changed++; return;
      }
      const back = this.recall(j, g);
      j.games[g.id] = { ...g, added: Date.now(), ...(back || {}), art: (back && back.art) || {} }; added++; if (back) restored++;
    };
    const made = new Set(); const take2 = g => { made.add(g.id); take(g); }; take2.seen = new Set();
    for (const p of paths) {
      let st; try { st = fs.statSync(p); } catch { continue; }
      if (st.isDirectory()) { scanFolder(p, take2); if (!j.folders.includes(p)) j.folders.push(p); }
      else { take2.seen.add(p); try { scanFile(p).forEach(take2); } catch (e) { this.log('console scan', p, e.message); } }
    }
    // a set looked at again that no longer makes a game of its own (its CD audio now part of the game beside it) comes off
    let merged = 0; for (const [id, g] of Object.entries(j.games)) if (!made.has(id) && take2.seen.has(g.path)) { delete j.games[id]; merged++; }
    this.save(); return { added, known, changed, merged, restored };
  }
  // look again at everything on the shelf: the remembered folders (new sets added) and every set's own file or archive (its
  // tracks read again, so a set whose files changed is brought up to date); sets whose files have gone are taken off
  rescan() {
    const j = this.load(), before = Object.keys(j.games).length, inFolder = p => j.folders.some(f => p === f || p.startsWith(f + path.sep));
    const loose = [...new Set(Object.values(j.games).map(g => g.path).filter(p => p && !inFolder(p) && fs.existsSync(p)))];
    const r = this.scan([...j.folders, ...loose]);
    let removed = 0; for (const [id, g] of Object.entries(j.games)) if (!fs.existsSync(g.path)) { this.remember(j, g); delete j.games[id]; removed++; }
    this.save(); removed += r.merged || 0; return { folders: j.folders.length, files: loose.length, added: r.added, changed: r.changed, removed, merged: r.merged || 0, restored: r.restored || 0, total: Object.keys(j.games).length };
  }
  remove(id) { const j = this.load(); if (j.games[id]) this.remember(j, j.games[id]); delete j.games[id]; this.save(); return true; }
  removeAll() { const j = this.load(); for (const g of Object.values(j.games)) this.remember(j, g); j.games = {}; this.save(); return true; }
  // hand edits (title, year, publisher, console...) are kept apart, so a rescan never undoes them
  update(id, changes) { const j = this.load(), g = j.games[id]; if (!g) return null; g.edited = { ...(g.edited || {}), ...changes }; this.save(); return true; }
  // adjust: { from, z, x, y, rot } when the picture is an Adjust of another (from: the picture it was made from). That original is
  // kept beside it with the settings, so Adjust can be opened again on the original, where it was left. A new picture for the
  // slot (chosen, from the web, cleared) drops both.
  setArt(id, slot, file, adjust = null) {
    const j = this.load(), g = j.games[id]; if (!g) return null;
    g.art = g.art || {}; g.orig = g.orig || {}; g.adj = g.adj || {};
    g.mine = g.mine || {};                                    // slots set by hand: Get art leaves them alone
    const own = p => p && (p.startsWith(this.artDir()) || p.startsWith(this.videoDir()));
    const drop = p => { if (own(p) && p !== g.art[slot] && p !== g.orig[slot]) try { fs.unlinkSync(p); } catch {} };
    if (!file) { const o = g.orig[slot], a = g.art[slot]; delete g.art[slot]; delete g.orig[slot]; delete g.adj[slot]; g.mine[slot] = true; this.save(); drop(a); drop(o); return true; }
    // a new name each time: the app's picture cache would otherwise keep showing the old one under the same name
    // (a gameplay clip goes in the videos folder, a picture in the art folder: both in Digi-Deck's own data, whatever they came from)
    const ext = path.extname(file).toLowerCase() || (slot === 'video' ? '.mp4' : '.png'), dst = path.join(slot === 'video' ? this.videoDir() : this.artDir(), `${id}-${slot}-${Date.now().toString(36)}${ext}`), old = g.art[slot], oldOrig = g.orig[slot];
    fs.copyFileSync(file, dst); g.art[slot] = dst; g.mine[slot] = true;
    if (adjust && adjust.from) {
      // the original: the one already kept, or (the first Adjust) the picture that was in the slot - copied in if it lives elsewhere
      let o = oldOrig && fs.existsSync(oldOrig) ? oldOrig : adjust.from;
      if (!own(o) && fs.existsSync(o)) { const k = path.join(this.artDir(), `${id}-${slot}orig-${Date.now().toString(36)}${path.extname(o).toLowerCase() || '.png'}`); fs.copyFileSync(o, k); o = k; }
      g.orig[slot] = o; g.adj[slot] = { z: +adjust.z || 1, x: +adjust.x || 0, y: +adjust.y || 0, rot: +adjust.rot || 0 };
    } else { delete g.orig[slot]; delete g.adj[slot]; }
    this.save();
    if (old && old !== dst && old !== file) drop(old);
    if (oldOrig && oldOrig !== g.orig[slot]) drop(oldOrig);
    if (isDownload(file)) { try { fs.rmSync(path.dirname(file), { recursive: true, force: true }); } catch {} }      // (a clip just downloaded: its temporary copy goes)
    return dst;
  }
  // ---- pictures: ScreenScraper first (box front, back and spine, cartridge or disc, title screen, screenshot, title logo), then the
  // LaunchBox Games Database for any that ScreenScraper didn't have (or every one, when ScreenScraper can't be reached or the day's
  // lookups are used up). Pictures set by hand are never replaced. Where each picture came from is kept (g.src), so a game matched to a
  // different one later only loses that source's pictures.
  artSlots(g) { const con = CONSOLES[(g.edited && g.edited.console) || g.console]; return ['front', 'back', 'spine', ['cart', 'handheld'].includes(con.media) ? 'cart' : 'disc', 'title', 'shot', 'logo']; }      // (logo: the game's title logo, for the boxes Digi-Deck draws)
  hasArt(g, s) { return !!(g.art && g.art[s] && fs.existsSync(g.art[s])); }
  // one game's. at: { ssOn, lbOn } says which of the two can be asked: ScreenScraper goes off, with the reason in at.ssNote, when it turns
  // Digi-Deck away or stops answering. only: just these slots (else every one that's missing, or all of them with force); ask: how
  // ScreenScraper is asked (mediafetch.js); got(slot, file): a picture has come. -> { ss, lb: whether each had the game, failed: slots that wouldn't download }
  async gameArt(g, at, { SS = require('./ssart'), cred, force = false, fresh = force, only = null, ask = fn => fn(), say = () => {}, got = () => {}, isCancelled = () => false } = {}) {
    const e = g.edited || {}, key = e.console || g.console, con = CONSOLES[key], title = e.title || g.title, two = require('./videosearch').clipNames(title), names = two.length ? two : [title], mine = g.mine || {}, out = { ss: false, lb: false, failed: [] };
    g.art = g.art || {}; g.src = g.src || {};
    const has = s => this.hasArt(g, s), need = () => this.artSlots(g).filter(s => !mine[s] && (force || !has(s)) && (!only || only.includes(s)));
    const forget = src => { for (const s of Object.keys(g.art)) if (!mine[s] && g.src[s] === src) { delete g.art[s]; delete g.src[s]; } };
    const file = s => path.join(this.artDir(), `${g.id}-${s}-${Date.now().toString(36)}`), put = (s, f, src) => { const old = g.art[s]; g.art[s] = f; g.src[s] = src; if (old && old !== f && old.startsWith(this.artDir())) try { fs.unlinkSync(old); } catch {} got(s, f); };
    // 1. ScreenScraper
    if (at.ssOn && need().length) {
      try {
        say('Looking on ScreenScraper'); let hit = null; for (const n of names) { hit = await ask(() => SS.findConsole(n, SS.SS_SYS[key], cred, { fresh })); if (hit || isCancelled()) break; }      // ("Streets of Rage / Bare Knuckle": either name)
        if (!hit && isCancelled()) return out;
        if (hit) {
          if (g.ss && g.ss.id !== hit.id) forget('ss');
          g.ss = { id: hit.id, name: hit.name }; out.ss = true;
          for (const s of need()) {
            const m = SS.pick(hit, SS.CONSOLE_KINDS[s], (e.jp !== undefined ? e.jp : g.jp) === true); if (!m) continue; if (isCancelled()) return out;
            say(`Downloading its ${ART_NAME[s]} from ScreenScraper`); try { const f = await ask(() => SS.download(m, file(s))); if (f) put(s, f, 'ss'); } catch (x) { if (x instanceof SS.QuotaError || isCancelled()) throw x; out.failed.push(s); this.log('art: screenscraper', s, x.message); }
          }
        } else if (g.ss) { forget('ss'); delete g.ss; }
        at.bad = 0;
      } catch (x) {
        if (isCancelled()) return out;
        // the day's lookups used up, the site closed, busy or not answering: LaunchBox does the rest of this run
        if (x instanceof SS.QuotaError || (at.bad = (at.bad || 0) + 1) >= 4) { at.ssOn = false; at.ssNote = x instanceof SS.QuotaError ? V_why(x) : `it isn't answering (${x.message})`; }
        this.log('art: screenscraper', title, x.message, x.body || '');
      }
    }
    // 2. the LaunchBox Games Database, for whatever is still missing
    if (at.lbOn && !isCancelled() && need().length) {
      say('Looking on LaunchBox'); let hit = null; for (const n of names) if ((hit = this.lb.find(n, [con.lb, ...(con.alt || [])]))) break;
      if (hit) {
        if (g.lb && g.lb.id !== hit.id) forget('lb');
        out.lb = true; g.lb = { id: hit.id, name: hit.name, platform: hit.platform, year: hit.year, publisher: hit.publisher, developer: hit.developer };
        for (const [slot, url] of Object.entries(hit.images)) {
          if (mine[slot] || (has(slot) && !(force && g.src[slot] !== 'ss'))) continue; if (isCancelled()) return out;
          say(`Downloading its ${ART_NAME[slot] || 'screenshots'} from LaunchBox`); try { const f = file(slot) + (path.extname(url) || '.jpg'); await this.lb.download(url, f); put(slot, f, 'lb'); } catch (x) { out.failed.push(slot); this.log('art', url, x.message); }
        }
        if (!g.year && hit.year) g.year = hit.year; if (!g.publisher && hit.publisher) g.publisher = hit.publisher;
      } else if (g.lb) { forget('lb'); delete g.lb; }   // no longer matched: the old guess goes
    }
    return out;
  }
  artCred() { const t = (this.getSettings && this.getSettings()) || {}; return { ssDevId: t.ssDevId, ssDevPassword: t.ssDevPassword, ssUser: t.ssUser, ssPassword: t.ssPassword }; }
  // some games', at once (a game's card: Find box art). force: all of them again
  async fetchArt(ids, { onProgress, force, isCancelled } = {}) {
    const SS = require('./ssart'), j = this.load(), list = (ids && ids.length ? ids : Object.keys(j.games)).map(id => j.games[id]).filter(Boolean), cred = this.artCred(), at = { ssOn: SS.available(cred), lbOn: true, ssNote: '' };
    try { await this.lb.ready({ onProgress }); } catch (e) { if (!at.ssOn) throw e; at.lbOn = false; this.log('launchbox unavailable:', e.message); }
    const out = { found: 0, missed: 0, screenscraper: 0, launchbox: 0 }; let done = 0;
    for (const g of list) {
      if (isCancelled && isCancelled()) break;
      const r = await this.gameArt(g, at, { cred, force, isCancelled }); if (r.ss) out.screenscraper++; if (r.lb) out.launchbox++; if (r.ss || r.lb) out.found++; else out.missed++;
      done++; if (onProgress) onProgress({ phase: 'art', done, total: list.length, title: (g.edited && g.edited.title) || g.title });
    }
    this.save(); return { ...out, ssNote: at.ssNote };
  }
  // how the shelves stand: how many games have each kind of picture, and how much room they take
  artCounts() {
    const gs = Object.values(this.load().games), dir = this.artDir(), size = new Map(); let bytes = 0;
    try { for (const n of fs.readdirSync(dir)) size.set(n, 0); } catch {} const has = (g, s) => { const p = g.art && g.art[s]; return !!p && (path.dirname(p) === dir ? size.has(path.basename(p)) : fs.existsSync(p)); }, n = (...s) => gs.filter(g => s.some(k => has(g, k))).length;
    for (const f of size.keys()) try { bytes += fs.statSync(path.join(dir, f)).size; } catch {}
    return { games: gs.length, front: n('front'), media: n('cart', 'disc'), title: n('title'), shot: n('shot'), bytes };
  }
  // Get art, for the whole shelf: what's missing, one game after another. What neither had isn't looked for again for a month, unless
  // `again`. It can be stopped at any time: started again, it goes on with what's missing.
  async fetchAllArt({ again = false, onProgress = () => {}, isCancelled = () => false, SS = require('./ssart'), V = require('./videosearch'), pace = 1000 } = {}) {
    const { Fetcher, reporter } = require('./mediafetch'), j = this.load(), cred = this.artCred(), con = g => (g.edited && g.edited.console) || g.console, name = g => (g.edited && g.edited.title) || g.title;
    const want = g => this.artSlots(g).filter(s => !(g.mine && g.mine[s]) && !this.hasArt(g, s) && (again || !(g.noArt && Date.now() - g.noArt[s] < MONTH)));
    const todo = Object.values(j.games).filter(g => want(g).length).sort((a, b) => ORDER.indexOf(con(a)) - ORDER.indexOf(con(b)) || natural(name(a), name(b)));
    const out = { total: todo.length, done: 0, pictures: 0, bytes: 0, missing: [], tally: () => ({ pictures: out.pictures, bytes: out.bytes }) }, rep = reporter(out, onProgress);
    const F = new Fetcher({ SS, V, cred, web: false, say: rep.say, log: this.log, isCancelled, pace }), at = { ssOn: F.ssOn, lbOn: false, ssNote: '' }; let lbNote = '';
    if (todo.length) try { await this.lb.ready({ onProgress: p => rep.say(p.phase === 'index' ? 'Reading the LaunchBox database' : 'Downloading the LaunchBox database (once a month)', p.total ? p.done / p.total : -1) }); at.lbOn = true; }
      catch (e) { if (!at.ssOn) throw e; lbNote = `The LaunchBox database couldn't be used (${e.message}).`; this.log('launchbox unavailable:', e.message); }
    for (const g of todo) {
      if (isCancelled() || !F.room(this.dir)) break;
      const only = want(g); rep.game = { title: name(g), console: CONSOLES[con(g)].label };
      const r = await this.gameArt(g, at, { SS, cred, only, fresh: again, ask: fn => F.ask(fn), say: rep.say, isCancelled, got: (kind, file) => { out.pictures++; try { out.bytes += fs.statSync(file).size; } catch {} onProgress({ got: { id: g.id, kind, file } }); } });
      if (isCancelled()) break;
      // (one of the two out of reach: tomorrow. One that was there but wouldn't download: next time)
      const none = only.filter(s => !this.hasArt(g, s)); if (none.length && (at.ssOn || at.lbOn)) { g.noArt = g.noArt || {}; for (const s of none) if (!r.failed.includes(s)) g.noArt[s] = at.ssOn && at.lbOn ? Date.now() : Date.now() - MONTH + 864e5; }
      if (none.includes('front')) out.missing.push({ id: g.id, title: name(g), console: CONSOLES[con(g)].label, kinds: none.filter(s => !/^(back|spine|logo)$/.test(s)) });
      if (++out.done % 5 === 0) this.save(); if (at.ssOn) await F.sleep(pace / 4);
    }
    this.save(); delete out.tally; Object.assign(out, { note: F.note, webNote: [at.ssNote && `ScreenScraper stopped part way: ${at.ssNote}. LaunchBox did the rest.`, lbNote].filter(Boolean).join(' '), stopped: !!isCancelled(), left: out.total - out.done }); out.finished = !out.stopped && !out.note;
    this.log('console art:', out.pictures, 'pictures,', Math.round(out.bytes / 1048576), 'MB,', out.missing.length, 'games with no box found,', out.left, 'left', out.note, out.webNote);
    return out;
  }

  // ---- gameplay clips for the whole shelf: every game that has none gets a small one, one game after another - ScreenScraper's
  // (the smallest file of the versions it keeps), then, unless that's switched off, a minute of someone playing it from YouTube.
  // A clip the user chose, or took off, is left alone. It can be stopped at any time: started again, it goes on with what's missing.
  hasClip(g) { return !!(g.art && g.art.video && fs.existsSync(g.art.video)); }
  clipCounts() {
    const gs = Object.values(this.load().games), have = gs.filter(g => this.hasClip(g)), off = gs.filter(g => !this.hasClip(g) && g.mine && g.mine.video).length;
    let bytes = 0; for (const g of have) try { bytes += fs.statSync(g.art.video).size; } catch {}
    return { games: gs.length, have: have.length, off, need: gs.length - have.length - off, bytes };
  }
  async fetchVideos({ web = true, onProgress = () => {}, isCancelled = () => false, ffmpeg, ytdlpPath, SS = require('./ssart'), V = require('./videosearch'), pace = 1000 } = {}) {
    const { Fetcher, reporter } = require('./mediafetch'), j = this.load(), t = (this.getSettings && this.getSettings()) || {}, cred = { ssDevId: t.ssDevId, ssDevPassword: t.ssDevPassword, ssUser: t.ssUser, ssPassword: t.ssPassword };
    const now = g => ({ ...g, ...(g.edited || {}) });
    const todo = Object.values(j.games).filter(g => !this.hasClip(g) && !(g.mine && g.mine.video)).map(now).sort((a, b) => ORDER.indexOf(a.console) - ORDER.indexOf(b.console) || natural(a.title, b.title));
    const out = { total: todo.length, done: 0, got: 0, bytes: 0, screenscraper: 0, youtube: 0, missing: [], tally: () => ({ got: out.got, bytes: out.bytes }) }, rep = reporter(out, onProgress);
    const F = new Fetcher({ SS, V, cred, web, say: rep.say, log: this.log, isCancelled, pace, ffmpeg, ytdlpPath });
    if (!F.ssOn && !web) throw new Error('This copy of Digi-Deck has no ScreenScraper developer key, and YouTube is switched off, so there is nowhere to look');
    for (const g of todo) {
      if (isCancelled() || !F.room(this.videoDir())) break;
      rep.game = { title: g.title, console: CONSOLES[g.console].label }; const names = V.clipNames(g.title); let clip = null;
      try {
        // 1. ScreenScraper
        if (F.ssOn && SS.SS_SYS[g.console]) {
          rep.say('Looking on ScreenScraper');
          try { let hit = null; for (const n of names) { hit = await F.ask(() => SS.findConsole(n, SS.SS_SYS[g.console], cred)); if (hit || isCancelled()) break; } clip = await F.ssClip(hit); }
          catch (e) { if (isCancelled() || F.ssFailed(e, g.title)) break; }
        }
        // 2. YouTube
        if (!clip) { clip = await F.webClip(names, g.console, g.title); if (F.ytBad >= 3 && !F.ssOn) { F.note = F.webNote; F.webNote = ''; break; } }
        if (isCancelled() && !clip) break;
        if (clip) {
          // (the shelf may have changed in the meantime: a rescan, the game taken off, a clip chosen by hand)
          const at = this.load().games[g.id];
          if (at && !this.hasClip(at) && !(at.mine && at.mine.video)) {
            const dst = path.join(this.videoDir(), `${g.id}-video-${Date.now().toString(36)}${path.extname(clip.file).toLowerCase() || '.mp4'}`), size = fs.statSync(clip.file).size;
            fs.copyFileSync(clip.file, dst); at.art = at.art || {}; at.art.video = dst; at.src = at.src || {}; at.src.video = clip.from; this.save();
            out.got++; out.bytes += size; out[clip.from === 'ss' ? 'screenscraper' : 'youtube']++; onProgress({ clip: { id: g.id, file: dst } });
          }
        } else out.missing.push({ id: g.id, title: g.title, console: CONSOLES[g.console].label });
      } finally { F.drop(clip); }
      out.done++; await F.sleep(pace);
    }
    delete out.tally; Object.assign(out, { note: F.note, webNote: F.webNote, stopped: !!isCancelled(), left: out.total - out.done }); out.finished = !out.stopped && !out.note;
    this.log('videos:', out.got, 'clips,', Math.round(out.bytes / 1048576), 'MB,', out.missing.length, 'not found,', out.left, 'left', out.note, out.webNote);
    return out;
  }

  // ---- playing a track: its file (and the libraries or companion files it needs) handed to the render thread for its format
  engineFor(file, buf, t) {
    if (t && t.cd) return 'cdda';
    if (/\.(nsfe?|spc|gbs)$/i.test(file) || GME_EXT.test(file)) return 'gme';
    if (/\.vg[mz]$/i.test(file)) return 'vgm';
    if (/\.(mini)?(ssf|dsf)$/i.test(file)) return 'ht';
    if (/\.(mini)?psf2?$/i.test(file)) return 'ao';
    if (/\.(mini)?usf$/i.test(file)) return 'usf';
    if (/\.(mini)?gsf$/i.test(file)) return 'gsf';
    if (/\.(mini)?2sf$/i.test(file)) return '2sf';
    if (/\.(mini)?ncsf$/i.test(file)) return 'ncsf';
    if (/\.(mini)?snsf$/i.test(file)) return null;
    if (Object.values(STREAM).some(re => re.test(file)) || VGMS_EXT.test(file)) return 'vgmstream';
    return null;
  }
  // the set's files: an archive's, a folder's, or a loose file's folder
  openSet(g) {
    if (ARCHIVE.test(g.path)) { const z = openArchive(g.path); return { names: z.names, read: n => z.read(n), close: () => { try { z.close(); } catch {} } }; }
    let dir = g.path; try { if (!fs.statSync(dir).isDirectory()) dir = path.dirname(dir); } catch { throw new Error('The rip is no longer where it was: ' + g.path); }
    const names = (() => { try { return fs.readdirSync(dir).filter(n => fs.statSync(path.join(dir, n)).isFile()); } catch { return []; } })();
    return { names, read: n => fs.readFileSync(path.join(dir, n)), close: () => {} };
  }
  wasmDir() {
    const c = [path.join(__dirname, '..', '..', 'assets', 'consoles'), path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), '..', '..', 'assets', 'consoles')];
    return c.find(d => fs.existsSync(path.join(d, 'gme.wasm'))) || c[0];
  }
  play(id, index = 0, { sender, seconds } = {}) {
    const g0 = this.load().games[id]; if (!g0) throw new Error('That game is not on the shelf');
    const t = g0.tracks[index]; if (!t) throw new Error('That track is not in the set');
    const engine = this.engineFor(t.file, null, t); if (!engine) throw new Error('This format can\'t be played yet: ' + path.extname(t.file));
    if (engine === 'cdda') return this.playCd(g0, t, index, { sender, seconds });
    const set = this.openSet(g0), files = {}; let main;
    try {
      const dir = t.file.includes('/') ? t.file.slice(0, t.file.lastIndexOf('/') + 1) : '';
      main = set.read(t.file); files[t.file] = main;
      // PSF libraries (and the libraries' own) sit beside the track; streamed formats may come in pairs (name_L / name_R)
      if (PSF_EXT.test(t.file)) for (const n of set.names) { if (PSF_LIB.test(n) && n.startsWith(dir) && !files[n]) files[n] = set.read(n); }
      if (engine === 'vgmstream') { const st = stem(t.file).replace(/[_-]?[LR]$/i, '').toLowerCase(); for (const n of set.names) if (n !== t.file && n.startsWith(dir) && stem(n).replace(/[_-]?[LR]$/i, '').toLowerCase() === st) files[n] = set.read(n); }
    } finally { set.close(); }
    // a looping VGM: the intro and the loop, the loop again, then an 8 s fade (as VGMPlay does)
    const len = t.length || 0, lp = engine === 'vgm' && t.loop > 0 ? t.loop : 0;
    const secs = seconds || (len > 0 ? len + lp : 150), fade = lp ? 8 : len > 0 ? (t.fade || 0) : 8;
    const sid = this.nextId = (this.nextId || 0) + 1; this.stopAll();
    const { Worker } = require('worker_threads');
    const w = new Worker(path.join(__dirname.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), 'con-worker.js'), {
      workerData: { engine, wasmDir: this.wasmDir(), files, file: t.file, sub: t.sub || 0, seconds: secs, fade, dir: path.join(require('os').tmpdir(), 'digideck-con-' + process.pid + '-' + sid) } });
    const emit = m => { if (this.sessions.get(sid) && sender && !sender.isDestroyed()) sender.send('con:audio', { id: sid, ...m }); };
    w.on('message', m => { if (m.error) emit({ error: m.error }); else if (m.done) { emit({ end: true }); this.sessions.delete(sid); } else if (m.pcm) emit({ pcm: m.pcm, at: m.at }); });
    w.on('error', e => emit({ error: e.message }));
    this.sessions = this.sessions || new Map(); this.sessions.set(sid, w);
    return { id: sid, rate: 44100, seconds: secs + fade, engine: ENGINE_NAMES[engine], track: index };
  }
  // a CD audio track: FFmpeg decodes it (from the archive through a temporary copy) to 16-bit stereo at 44.1 kHz, in pieces, as
  // the emulators' threads send theirs
  playCd(g, t, index, { sender, seconds } = {}) {
    const ff = (() => { try { return require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked'); } catch { return null; } })();
    if (!ff) throw new Error('CD audio needs FFmpeg, which is missing');
    let src = null, tmp = null;
    if (t.outside || !ARCHIVE.test(g.path)) { let dir = g.path; try { if (!fs.statSync(dir).isDirectory()) dir = path.dirname(dir); } catch {} src = path.join(dir, t.file); }
    else { const set = this.openSet(g); try { tmp = path.join(require('os').tmpdir(), `digideck-cd-${process.pid}-${Date.now()}${path.extname(t.file)}`); fs.writeFileSync(tmp, set.read(t.file)); src = tmp; } finally { set.close(); } }
    const sid = this.nextId = (this.nextId || 0) + 1; this.stopAll();
    const len = t.length || 0, secs = seconds || len || 600;
    const c = require('child_process').spawn(ff, ['-v', 'error', '-i', src, '-t', String(secs), '-f', 's16le', '-ac', '2', '-ar', '44100', '-'], { windowsHide: true });
    const emit = m => { if (this.sessions.get(sid) && sender && !sender.isDestroyed()) sender.send('con:audio', { id: sid, ...m }); };
    let done = 0, carry = Buffer.alloc(0);
    c.stdout.on('data', d => { const b = carry.length ? Buffer.concat([carry, d]) : d, n = b.length - (b.length % 4); carry = b.subarray(n); if (!n) return; const u = new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + n)); emit({ pcm: u, at: done / 4 / 44100 }); done += n; });
    c.on('close', () => { emit({ end: true }); this.sessions.delete(sid); if (tmp) fs.unlink(tmp, () => {}); });
    c.on('error', e => emit({ error: e.message }));
    this.sessions = this.sessions || new Map(); this.sessions.set(sid, { terminate: () => { try { c.kill(); } catch {} return Promise.resolve(); } });
    return { id: sid, rate: 44100, seconds: secs, engine: ENGINE_NAMES.cdda, track: index, cd: true };
  }
  // the lengths of CD audio tracks (read from their tags, after a scan)
  async cdLengths() {
    const j = this.load(); let mm; try { mm = require('music-metadata'); } catch { return 0; } let n = 0;
    for (const g of Object.values(j.games)) {
      const need = (g.tracks || []).filter(t => t.cd && !t.length); if (!need.length) continue;
      let set = null; try { set = ARCHIVE.test(g.path) && need.some(t => !t.outside) ? this.openSet(g) : null; } catch {}
      let dir = g.path; try { if (!fs.statSync(dir).isDirectory()) dir = path.dirname(dir); } catch {}
      for (const t of need) {
        try {
          const meta = !t.outside && set ? await mm.parseBuffer(set.read(t.file), { path: t.file }, { duration: true }) : await mm.parseFile(path.join(dir, t.file), { duration: true });
          t.length = meta.format.duration || 0; if (meta.common && meta.common.title) t.title = meta.common.title; n++;
        } catch {}
      }
      if (set) set.close();
    }
    if (n) this.save(); return n;
  }
  stop(id) { const w = this.sessions && this.sessions.get(id); if (!w) return false; this.sessions.delete(id); w.terminate().catch(() => {}); return true; }
  stopAll() { if (this.sessions) for (const id of [...this.sessions.keys()]) this.stop(id); }
}
const ENGINE_NAMES = { cdda: 'CD audio (FFmpeg)', gme: 'Game_Music_Emu', vgm: 'libvgm', ht: 'Highly Theoretical', ao: 'Audio Overload SDK', usf: 'lazyusf2', gsf: 'viogsf (VBA-M)', '2sf': 'vio2sf (DeSmuME)', ncsf: 'SSEQPlayer (in_xsf)', vgmstream: 'vgmstream' };

module.exports = { folderConsole, Consoles, CONSOLES, ORDER, tagsFor, psfTags, spcTags, nsfTags, gbsTags, vgmTags, gamesFromFiles, scanFile, scanFolder, cleanName };
