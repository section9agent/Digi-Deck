const pkg = require('../../package.json');
const pub = (pkg.build && pkg.build.publish && pkg.build.publish[0]) || {};
const repo = { owner: pub.owner || '', repo: pub.repo || '' };
repo.configured = !!repo.owner && !/^YOUR-/i.test(repo.owner);
repo.url = `https://github.com/${repo.owner}/${repo.repo}`;

const DONATE_URL = 'https://www.paypal.com/donate/?business=section9agent%40hotmail.com&no_recurring=0&currency_code=USD&item_name=Digi-Deck+donation';

const CREDITS = {
  software: [
    { name: 'Electron', what: 'Desktop app framework (includes Chromium and Node.js)', license: 'MIT', url: 'https://www.electronjs.org' },
    { name: 'music-metadata', what: 'Reads tags, cover art and durations from audio files', license: 'MIT', url: 'https://github.com/Borewit/music-metadata' },
    { name: 'FFmpeg (via ffmpeg-static)', what: 'Converts Apple Lossless (ALAC) files to FLAC so they can play', license: 'GPL-3.0 (FFmpeg build); ffmpeg-static is GPL-3.0', url: 'https://ffmpeg.org' },
    { name: '7-Zip (7z-wasm)', what: 'Reads arcade ROM sets packed as .7z (7-Zip 24.09 compiled to WebAssembly, unmodified)', license: 'GNU LGPL 2.1 + unRAR restriction (source: 7-zip.org, github.com/use-strict/7z-wasm)', url: 'https://www.7-zip.org' },
    { name: 'z80-emulator', what: 'The Z80 processor in Digi-Deck\'s own IGS PGM sound core', license: 'MIT', url: 'https://github.com/lkesteloot/trs80' },
    { name: 'MAME', what: 'The arcade deck\'s sound engine: runs the game boards to make their music (bundled, unmodified)', license: 'GPL-2.0-or-later (source: github.com/mamedev/mame)', url: 'https://www.mamedev.org' },
    { name: 'CPS-3 cart housing 3D model', what: 'The shape of the CPS-3 security cartridge (rendered from the model)', license: 'CC BY-NC-SA - by twistedsymphony', url: 'https://www.thingiverse.com/thing:1690059' },
    { name: 'Taito F3 shell 3D model', what: 'The shape of the Taito F3 cartridge (rendered from the model)', license: 'CC BY-SA - by Arthrimus', url: 'https://www.thingiverse.com/thing:6429667' },
    { name: 'M1 song lists and game database', what: 'The arcade deck\'s list of documented games and the names of their tracks (from M1, the arcade music player by R. Belmont and contributors, via M1-Android)', license: 'Freely distributed with M1; lists by the M1 list contributors', url: 'https://github.com/neko68k/M1-Android' },
    { name: 'SpessaSynth (spessasynth_core)', what: 'The floppy deck\'s MIDI / SoundFont synthesizer (Roland GS)', license: 'Apache-2.0', url: 'https://github.com/spessasus/spessasynth_core' },
    { name: 'GeneralUser GS', what: 'The floppy deck\'s bundled GS SoundFont, by S. Christian Collins', license: 'GeneralUser GS License v2.0 (free to use and redistribute)', url: 'https://schristiancollins.com/generaluser.php' },
    { name: 'Highly Theoretical (Dreamcast sound core)', what: 'Plays DSF music sets (Atomiswave / NAOMI rips) in the arcade deck, built to WebAssembly (native/ht)', license: 'GPL-3.0', url: 'https://github.com/kode54/Highly_Theoretical' },
    { name: 'SDL', what: 'Used by the bundled MAME on macOS and Linux', license: 'zlib', url: 'https://www.libsdl.org' },
    { name: 'DSEG7 font', what: '7-segment LCD digits', license: 'SIL Open Font License 1.1', url: 'https://www.keshikan.net/fonts-e.html' },
    { name: 'electron-updater / electron-builder', what: 'Auto-update and Windows packaging', license: 'MIT', url: 'https://www.electron.build' },
    { name: 'SQLite', what: 'Database engine (built into Node.js)', license: 'Public domain', url: 'https://sqlite.org' }
  ],
  services: [
    { name: 'MusicBrainz & Cover Art Archive', what: 'Release data and cover art', url: 'https://musicbrainz.org' },
    { name: 'Discogs', what: 'Release data, side splits and images', url: 'https://www.discogs.com' },
    { name: 'TheAudioDB', what: 'Artist and album art', url: 'https://www.theaudiodb.com' },
    { name: 'fanart.tv', what: 'Covers and disc art', url: 'https://fanart.tv' },
    { name: 'iTunes Search API', what: 'Album artwork', url: 'https://performance-partners.apple.com/search-api' },
    { name: 'Deezer API', what: 'Album artwork', url: 'https://developers.deezer.com' },
    { name: 'ScreenScraper', what: 'Pictures and gameplay videos of console and arcade games', url: 'https://www.screenscraper.fr' },
    { name: 'LaunchBox Games Database', what: 'Pictures of console and arcade games', url: 'https://gamesdb.launchbox-app.com' },
    { name: 'Arcade Database', what: 'Arcade pictures, photos of the boards, short videos and board IDs. Scraping using Arcade Database by motoschifo', url: 'https://adb.arcadeitalia.net' },
    { name: 'Arcade-History', what: 'The board IDs, by way of Arcade Database (game histories © Alexis Bousiges)', url: 'https://www.arcade-history.com' },
    { name: 'Modland', what: 'Game music files, kept by Menace and Ziphoid', url: 'https://modland.com' },
    { name: 'vgmrips', what: 'Game music files (VGM packs)', url: 'https://vgmrips.net' },
    { name: 'Zophar\'s Domain', what: 'Game music files', url: 'https://www.zophar.net' },
    { name: 'JoshW\'s archive', what: 'Game music files, from its own pages', url: 'https://dsf.joshw.info' },
    { name: 'SMS Power!', what: 'Master System and Game Gear music, from its own pages', url: 'https://www.smspower.org' },
    { name: 'Project 2612', what: 'Genesis music, from its own pages', url: 'https://project2612.org' },
    { name: 'SNESmusic', what: 'SNES music, from its own pages', url: 'https://www.snesmusic.org' }
  ]
};
const allowedUrls = () => new Set([DONATE_URL, repo.url, repo.url + '/releases', ...CREDITS.software.map(c => c.url), ...CREDITS.services.map(c => c.url)]);
module.exports = { pkg, repo, DONATE_URL, CREDITS, allowedUrls };
