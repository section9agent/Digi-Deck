# Digi-Deck

A desktop media player (Electron) that plays your music on the format of your choice: a vinyl turntable, CD player, cassette deck, microcassette recorder, reel-to-reel, MiniDisc or DAT deck, each with its own shelf of albums. It also plays MIDI files on a floppy-drive MIDI player, and the music of arcade boards through MAME. The cassette deck records mixtapes.

**User manual:** [docs/MANUAL.md](docs/MANUAL.md). The same manual is built into the app: press **F1** or the **?** button. After editing `docs/MANUAL.md`, run `python3 tools/build-manual.py` (needs `pip install markdown`) to rebuild the in-app copy (`assets/manual/manual.html`).

## Run
Needs Node.js 22.5 or newer (any current LTS is fine). No C++ build tools are needed - the database uses SQLite built into Node/Electron.

```
npm install
npm start
```
`npm test` runs the parser / database / side-splitting tests.

**Build a Windows exe locally:** double-click `build-windows.bat` (or run `npm run dist:win`). The installer and a portable exe appear in `dist/`. `npm run dist:win:portable` builds only the portable exe, and `npm run dist:dir` makes an unpacked folder for quick testing.
Pushing a `v*` tag (or running the workflow manually) builds the Windows exe (Mac/Linux are switched off until the app is polished - see the matrix in `.github/workflows/build.yml`) and creates a **draft** GitHub release using `RELEASE_NOTES.md`.

## Using it
1. Pick a mode on launch (switch any time from the top bar).
2. **Open files / folder / playlist**, or drag & drop. Supported playlists: m3u, m3u8, pls, xspf, wpl, zpl, asx, b4s, cue, jspf, mpcpl.
3. Everything you open is filed on the **Library** shelf for that mode. Reopening from the shelf uses the stored info and art - nothing is downloaded again.
4. **Edit info** lets you change artist/title/tracks/sides, replace any art slot (front, back, J-card, label A, label B), search for another release, or paste a Discogs / MusicBrainz release URL to force the exact release.

## Setting up the floppy (MIDI) deck
The floppy deck plays `.mid`, `.midi`, `.kar` and `.rmi` files through SpessaSynth, with the GeneralUser GS sound set bundled, so it works with no setup.

1. Pick **Floppy** on the start screen.
2. Open or drag a folder of MIDI files onto the window. Each folder becomes a disk on the floppy shelf.
3. Optional: **Settings > Floppy (MIDI) > SoundFont** chooses another sound set (`.sf2`, `.sf3` or `.dls`). On Windows, `C:\Windows\System32\drivers\gm.dls` holds the Roland Sound Canvas sounds Microsoft licensed, the closest match to the MT-90s. **Use bundled** goes back to GeneralUser GS, and **Clear the MIDI cache** removes rendered songs.

**For developers:** the GeneralUser GS file (`assets/midi/*.sf2`) is shipped through `extraResources`, not inside the app archive. SpessaSynth and its dependencies (`fflate`, `stb-vorbis`) and `src/main/midi-worker.mjs` must stay in `asarUnpack` in `package.json`, or MIDI fails in packaged builds with "no supported source was found".

## Setting up the arcade deck
The arcade deck runs boards in MAME without video and plays their music. You supply the ROM sets; none are included.

1. **MAME:** release builds bundle it (the build workflow fetches it for each platform). For a local build, put a MAME build in `vendor/mame/` (or `vendor/mame/<platform>/`), or point **Settings > Arcade > MAME program** at your own copy. `chdman` from the same MAME is used for CPS-3 discs.
2. **ROMs:** pick **Arcade** on the start screen, open **Library** and use **Add ROMs…** or **Add ROM folder…** for MAME ROM sets (`.zip` / `.7z`). Games are identified from MAME's list and shelved per board. By default only games whose music can be played are shelved (M1's database, plus IGS PGM, CPS-3 and Atomiswave); **Only games in M1's database** turns that off.
3. **BIOS and shared files** go in the same folder as the games: `neogeo.zip` (Neo Geo), `pgm.zip` (IGS PGM), `awbios.zip` (Atomiswave), `qsound.zip` (CPS-2 and CPS-1 QSound games). The app copies anything MAME expects under another name (such as `qsound_hle.zip`) into its own support folder, so your ROM folders are never changed.
4. **CPS-3:** put each game's CHD next to its zip. Old CHDs are converted for you, and the first time a CPS-3 game is plugged in it installs from the CD (a few minutes, once).
5. **Atomiswave / NAOMI music:** these play from DSF rips. **Download music…** on the arcade shelves finds them (Modland, JoshW's archive, Zophar), or set **Settings > Arcade > DSF sets folder** to a folder of DSF zips or folders, matched by game name.
6. **Artwork (optional):** in Settings > Arcade, point **Board photos**, **Marquees**, **Cart labels**, **Box art**, **Title screens**, **Screenshots** and **Flyers** at folders or zips of pictures in any layout, and **Gameplay videos** at a folder of clips (matched by set name, parent or title), or set an **Artwork folder** laid out like the Progetto-SNAPS packs. **Get art…** and **Get videos…** on the arcade shelves download what your own files don't have, from ScreenScraper, the LaunchBox Games Database and Arcade Database. **Download Neo Geo MVS labels** fetches about 150 MVS label scans. **Neo Geo games are** chooses MVS carts or AES boxes.
7. **Playing:** click a game on the shelf, then **Plug in and play**: the board stands in the player's connector, and its music plays on the screens and the arcade cabinet beside it. Pick a track, or use **Start a game** / **Attract mode**. Track lists come from M1's database, the game's own sound test (IGS PGM, CPS-3, or **Teach the sound test**), a DSF set, or a one-time read of the sound ROM.

The player shows each game's real board: its name, its processors and sound chips, and their speeds. That comes from MAME's own list, built in with `tools/arcade-gamedb.py`; the board's ID numbers come from Arcade Database (scraping using Arcade Database by motoschifo, https://adb.arcadeitalia.net).

What MAME plays is not kept on disk by default; **Keep what is played** turns the cache on.

## Databases
`vinyl.db`, `cd.db`, `cassette.db` and `micro.db` live in the app's user-data folder (`db/`). They are fully independent. Downloaded images are cached once on disk and referenced by each database.

## Art / metadata sources
MusicBrainz + Cover Art Archive, Discogs, TheAudioDB, fanart.tv, iTunes, Deezer; also `cover.jpg`/`folder.jpg`/`back.jpg`/`label.jpg`... next to the music, and art embedded in tags.
Settings holds optional keys: **Discogs token** (needed for Discogs search + side info), fanart.tv key, TheAudioDB key (free key `123` is the default), and a contact string for MusicBrainz's User-Agent.

## Behaviour details
- **Vinyl**: 12" at 33⅓ rpm; each song is one groove band whose width is proportional to its length; original label (if found) in the middle. Sides come from Discogs positions (A1, B2...), otherwise the album is split by playing time. Single track → 7" at 45 rpm with the large-hole adapter.
- **CD**: 5" disc, 15 mm hole, spins 500 → 200 rpm across the album (constant linear velocity); single track → 3" disc. A generic "Digital Audio" badge is shown; to use the official Compact Disc logo, add your own licensed file as `assets/cd-logo.svg`.
- **Cassette**: reels turn at the speed set by the tape-pack size (constant tape speed), packs move from left to right over the side; flipping lifts and turns the cassette.
- User-made playlists or releases that can't be found get generated cover/label art with the playlist name.

## Media library folder
Settings -> **Media library folder**: pick the folder with your music, choose which formats to fill (Vinyl / CD / Cassette) and optionally scan on startup. The scanner finds every album folder (multi-disc `CD1`/`Disc 2` folders are folded into one album, folders mixing several albums are split by album tag), then files each album in the chosen libraries and downloads the info and artwork. Re-scans only look at new or changed folders. You can also start a scan from the shelf (**Scan library folder**).

Artwork is looked up per format: the vinyl library prefers the artwork of the matching LP release (Discogs / MusicBrainz), the CD library the CD release (plus CD disc art), the cassette library the cassette release. Generic digital covers (iTunes, Deezer) are only a last resort, and CD disc art is never used on records or tapes.

## Tonearm, reels, tape thickness, live meters
- Tonearm rebuilt after the SL-1200MK2 photos with the Ortofon-style blue-stylus headshell/cartridge (assets/cartridge.png); strobe dot removed.
- Cassette reels redrawn as real reels (12-hole flange, six drive teeth); tape packs have a wound-tape gradient.
- The cassette now has real thickness (edge faces, translateZ front/back) and tilts while flipping.
- Cassette VU meters follow the audio actually playing (Web Audio analyser, dB scale, peak hold). Local files are served through a `ddmedia://` protocol with CORS so the analyser works; falls back to file:// with simulated meters if that fails.

## About window, donations and auto-update
- **Help > About Digi-Deck** shows the credits ("Coded by Claude & Emmanuel Hoachlander", "Name & Logo by Tylor Hornbeck"), the open-source software and online services used, the full licence texts (`THIRD_PARTY_NOTICES.md`, regenerate with `npm run notices`) and a PayPal donation button.
- **Auto-update** checks GitHub Releases a few seconds after start-up and installs new versions (Windows installer build). Turn it off in **Settings**, **Help > Automatically Check for Updates**, or the About window. **Help > Check for Updates…** always works.
- **One-time setup:** in `package.json` replace `YOUR-GITHUB-USERNAME` (in `repository.url` and `build.publish[0].owner`) with your GitHub user or organisation name, and keep the repo name `digi-deck` (or change it in both places). Until then the update check just says no update source is set up.
- **Releasing:** bump `version` in `package.json`, push a `v*` tag, let the workflow build, then **publish** the draft release. The updater only sees published releases and needs the `Digi-Deck-Setup-x.y.z.exe`, `.blockmap` and `latest.yml` files the workflow uploads.
- The portable `.exe` can't replace itself; it tells you a new version exists and opens the download page.

- **Microcassette**: right-to-left tape at 15/16 in/s, door-and-slide loading, lo-fi ALC/EQ chain with ChowTapeModel-derived saturation (GPLv3, see THIRD_PARTY_NOTICES.md).

## Credits and removal requests

Digi-Deck is free, open source and will never be sold. Everything in it that isn't ours is credited to its creator where we know who that is, and we claim no ownership of it. If you made something that's included here (a model, picture, sound or anything else) and would like it credited differently or taken out, open an issue at https://github.com/section9agent/Digi-Deck/issues and it will be fixed or removed. The full credits and licences are in `THIRD_PARTY_NOTICES.md`.
