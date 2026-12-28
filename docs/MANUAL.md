# Digi-Deck User Manual

## Welcome

Digi-Deck plays your music on the physical format of your choice: a turntable, a CD player, a cassette deck and seven more decks, each with its own shelf of albums. It also plays the music of arcade boards through MAME and MIDI files on a floppy-drive MIDI player.

| Deck | What it plays | Capacity |
| --- | --- | --- |
| Vinyl | 12", 10", 7", shellac and shaped records at 33⅓, 45 or 78 rpm | about 25 min a side (12") |
| CD | 5" and 3" discs, multi-disc albums | 80 min a disc |
| Cassette | C-90 tapes, cassette singles, mixtapes you record | 45 min a side |
| Microcassette | MC-60 tapes on a Sanyo-style deck | 30 min a side |
| Reel to reel | 7" reels, generic (1,800 ft) or retail (1,200 ft) | 48 or 32 min a side |
| MiniDisc | Retail, LED-printed and recordable discs | 80 min a disc |
| DAT | DT-120 tapes, one way only | 120 min a tape |
| Floppy (MIDI) | .mid, .midi, .kar and .rmi files on 3.5" disks | no limit |
| Arcade | MAME ROM sets: boards, carts and CPS units | one game per board |

### Quick start

1. Start Digi-Deck and pick a deck on the start screen.
2. Use **Open files**, **Open folder** or **Open playlist**, or drag music onto the window. Digi-Deck looks up the album and its artwork online.
3. Press play on the deck, or Space on the keyboard.
4. Open **Library** to see the deck's shelf. Albums you play are saved there with their artwork.
5. Use **Deck Selector** to switch decks. The music carries on until you pick another deck.

The arcade and floppy decks need a little setup first: see [The arcade](#the-arcade) and [The floppy deck (MIDI)](#the-floppy-deck-midi).

## The decks

Every deck is played with its own keys, and the bar at the bottom and the keyboard work the same way on all of them.

### The top bar

| Button | What it does |
| --- | --- |
| Deck Selector | Back to the start screen to pick another deck. The deck you're on is outlined, and Esc returns to it. |
| Open files / Open folder / Open playlist | Loads music into the deck (dragging onto the window does the same). |
| Library | Opens this deck's shelves. |
| Album list | Lines up whole albums from the library to play one after another, in order or shuffled. |
| Edit info | Title, artist, songs, artwork and format options for the loaded album. |
| View Art | Shows the album's artwork full size. |
| Create art | Designs a cover, J-card, tray card or label at its exact shape. |
| Clear | Unloads the album. If it's in the library, it goes back to its shelf. |
| ● Record | Records a mixtape onto the cassette deck. |
| ? | This manual (F1). |
| ⚙ | Settings. |

### Keyboard

| Key | Action |
| --- | --- |
| Space | Play / pause |
| N | Next song |
| P | Previous song |
| Esc | Skip an animation, close a window, or return to your deck from the start screen |
| F1 | This manual |
| F11 | Full screen |

### Each deck

- **Vinyl:** the deck is a Technics SL-1210MK2 with its S-shaped tonearm. Drop the tonearm anywhere on the record to play from there, or lift it off to stop. START/STOP, 33 / 45 (both lit for 78, marked over the keys), and the pitch fader (−8 % at the top, +8 % at the bottom, as on the real deck; double-click to reset). Sides flip by themselves at the end, with the run-out groove; after the last side the needle stays in the locked groove until you press Stop.
- **CD:** play/pause, stop, previous / next and volume around the disc. Multi-disc albums show an EJECT key that puts in the next disc.
- **Cassette:** play, stop, previous / next and FLIP. Albums longer than 90 minutes fill more tapes, with CHANGE TAPE.
- **Microcassette:** the same keys on a Sanyo-style deck, with a lo-fi sound.
- **Reel to reel:** the reel is threaded onto the take-up reel; flip and change-reel work like the cassette.
- **MiniDisc:** played from its stick remote. Number keys 1–10 play that track, DISPLAY switches elapsed / remaining / total time, EJECT puts in the next disc.
- **DAT:** stop, play, pause, AMS previous / next, ◀◀ / ▶▶ (rewind and fast forward) and volume. DAT plays one way only.

**Fast forward and rewind (cassette, microcassette, DAT).** On these decks the transport bar has ⏪ and ⏩ (the DAT also has its own ◀◀ ▶▶ keys). The music stops and the tape winds at about 20 times its speed: the reels race (backwards for rewind), the tape moves from one reel to the other, and the counter runs, with the deck's winding sound. **Play** plays from wherever the tape has got to, **Stop** leaves it there, and the same button again stops it. It stops by itself at either end of the side.

**Skipping songs on a tape.** On the cassette, microcassette and DAT, Next, Previous, or a song picked from the list on the same side winds the tape there first: 1.5 seconds for each song skipped (a song two along winds for 3 seconds), then the song plays. A song on the other side flips the tape instead.
- **Floppy (MIDI)** and **Arcade:** see their own sections.

Sound effects (crackle, needle drop, tape hiss and saturation, drive noises) can be switched off in Settings.

## Shelves and your library

Each deck keeps its own library, shown as shelves of the real packaging: record jackets, CD cases and cassette cases spine-out, reel boxes, floppy disks and arcade boards.

### Files that have moved

When you open an album whose files aren't where they were (a renamed folder, a new drive letter), Digi-Deck asks whether to find them. Pick the first missing file in its new place: Digi-Deck then looks for every other missing file from that folder (and the folders under it) in the same new place, and updates them, in this album and in every other album in every player. If some files came from another folder, it asks again for that one. Files it still can't find are skipped when the album plays. When the folders above it moved too (a whole music folder on a new drive), every album from the moved folder is found, not only the ones from the same artist's folder. The question comes before the album comes out of its case, so it can always be answered.

### Adding music

- **Drag and drop** a folder, songs or a playlist onto the window. Playlists can be m3u/m3u8, pls, xspf, wpl, zpl, asx, b4s, cue, jspf or mpcpl.
- **A library folder:** Settings can scan a music folder, and rescan it at every start.
- **Albums** are identified online (MusicBrainz, Cover Art Archive, Discogs, TheAudioDB, fanart.tv, iTunes, Deezer) and filed with their artwork. Pictures next to your music and art inside the files are used too.
- **Taken off and added again:** an album you delete, or a console or arcade game removed (or the whole shelf cleared), is remembered. Add the same album or game again and its pictures, edits and settings come back as they were. That works by scanning, dropping or adding a folder, and albums aren't looked up online again. A console game is recognised by its file (or, if the file has moved, by its console and name). An arcade game is recognised by its ROM set's name, and an album by its artist and title. A console game cleared before Digi-Deck kept this memory still gets back the pictures and clip still in Digi-Deck's folders.
- **Playlists with no album:** when you clear or replace one, Digi-Deck asks *Save / Don't save / Cancel*. Settings > General sets this to Ask, Always save or Never save.
- **Making a playlist:** adding songs to a playlist that isn't an album asks "Making a playlist?" Say yes to add them to the end. Drag songs in the playlist panel to change the order.
- **The same album on another deck:** when you switch decks, Digi-Deck offers to make the album in the new format as well.

### Using the shelves

- **Hover** over anything on a shelf (an album, a game, a board) and its full name shows in a label under the pointer. Hover over a spine to pull out a large, readable copy. Records and 3" CDs face out, each overlapping the one before by about a third; hover over one and it slides up so you can see the whole cover.
- Every shelf fills the width of the window and carries on onto the next row down.
- **Click** an item to open its info window: a big picture, with Play, Edit info, Remove and Close. Some have a button to see the back, the full J-card or the marquee.
- **Play** from the shelf to watch the album come out of its packaging and go into the deck. Click anywhere, or press Esc, to skip the animation; Settings > General > **Library animations** turns them all off: the album or game then goes straight onto the deck, and the decks' own moves (a tape going in, a cartridge going into a console, a board sliding into the arcade) jump straight to the end.
- **Clear** after Stop puts the album back on its shelf.
- **Search**, **Select / Remove selected**, **Clear shelf** and **Scan library folder** are at the top of the shelves. Clear shelf asks first, and never deletes your music files.
- Extra shelves (10" and 7" records, shaped records, 3" CDs, cassette singles, MiniDisc slim cases) only appear once something is on them.

### Album lists

**Album list** lines up whole albums to play one after another, in order or shuffled. When one ends, the next comes out of its packaging and plays. Lists are saved per deck.

### Backups

Settings > General > **Library backup / restore** saves every deck's library and pictures to a folder, which can also move to another computer. The arcade and console shelves are included, with every picture they show: ones you chose, ones found in your artwork folder or board photo packs, and ones downloaded from the internet (box art, labels, screenshots). Pictures are kept in a folder per deck (vinyl, cd, cassette, arcade, consoles…), both in the backup and in Digi-Deck's own library folder. Restore saves your current libraries first, so it can be undone. Music files are not copied. In the backup, the arcade's and the consoles' pictures are in a folder for each system (`files/consoles/Sega Genesis/`, `files/arcade/Neo Geo/`…), each named after its game and what it is ("Sonic The Hedgehog - Box front.png").

Everything Digi-Deck downloads (album art, box art, labels, the LaunchBox database) is saved on your computer, so once it has been fetched the app runs without an internet connection.

## Editing info and artwork

**Edit info** (top bar, or an item's info window) changes everything about an album: title, artist, songs, artwork and how the deck shows it. Editing from the library never starts the album playing.

### Finding the right release

If the wrong release was found, type or paste a **Discogs** or **MusicBrainz** release ID (or link) into its box in Edit info. It's looked up and applied straight away. Its pictures fill empty slots and never replace artwork you've set.

### Artwork slots

| Deck | Slots |
| --- | --- |
| Vinyl | Front, Back, a label per side (A–H), picture disc images |
| CD | Front, Back (tray card: spine · back · spine), disc label |
| Cassette, microcassette | Front, J-card (back flap · spine · cover), labels A/B |
| Reel to reel | Cover, Spine, Back of box, reel labels |
| MiniDisc | Cover, Tray card (retail case), J-card (slim case), disc labels |
| DAT | Front, J-card, a label per tape |
| Floppy | Disk label |

Without artwork, each deck draws a generic label or J-card with the title written on.

### Format options

- **Vinyl:** record size (12", 10", 10" shellac, 7"), number of records (1–4, sides A–H), colour (solid, metallic or multi-colour patterns), picture disc, shaped record, small centre hole, minutes per side.
- **Release type:** album, single or maxi single. Singles become 7" records, 3" CDs and cassette singles. A 7" holds up to four songs a side. Any record size can be picked whatever the playlist; if it won't really fit (too many songs a side, or too long), you're told and can use it anyway.
- **Tracks:** the artist is on the left and the track name on the right. **Artist for all tracks** sets one artist on every track at once.
- **New cover art on a cassette:** once you add your own cover or J-card, the name Digi-Deck wrote on the generic J-card goes.
- **Tapes and discs:** shell colour (including clear, smoke and metallics); reel size (generic or retail); MiniDisc disc style and case; floppy disk colour.

### Adjust

Every picture slot has an **Adjust…** button. Drag to move, scroll or use the slider to zoom (it starts in the middle: left zooms out, right zooms in), rotate, and nudge with the arrow keys. A guide darkens what won't show:

- the disc and its hole for records, CDs and MiniDiscs;
- the real label outline for tapes;
- the folds and spine of J-cards and tray cards;
- the 70.8 × 50.6 mm label for floppy disks, with "▼ shutter end" along the bottom.

**Unwarp…** is for a photo taken at an angle (a sleeve, a box or a label on a table): drag its four corners onto the corners of the cover, and it comes out flat and square-on; then adjust it as usual. It is in every Adjust window: albums, console games and the arcade's boards alike.

The adjusted picture is saved as its own file; your original is kept.

### Create art

**Create art** designs any slot at its exact shape, with the same guides.

- **Pictures:** drop picture files onto the design; move, resize, stretch, rotate, skew, flip and crop them.
- **Text:** any installed font, with bold, italic, alignment, size, spacing, line height, outline and shadow.
- **Tools:** shapes, layers, undo / redo, duplicate, arrow-key nudging and Export PNG.
- **Save** puts the picture straight into the slot. The design is kept, so you can carry on editing it later.

## Mixtapes

The cassette deck records mixtapes in real time from any other deck, from everything your computer plays, or from one application. It records onto a C-90 metal tape: 45 minutes a side.

### Recording from another deck

1. Play something on any deck.
2. Press **● Record** in the top bar. If a mixtape still has room, choose **A new blank tape** or **Add to "…"**.
3. The cassette deck appears under the playing deck. Its keys become **REC**, **PAUSE**, **STOP**, **EJECT** and **FLIP**.
4. Press **REC**. The display shows the REC light, the input, the level and the time left on the side.
5. Each song change is marked, so every song becomes its own track.

Recording is as you hear it: the playing deck's own sound (vinyl crackle, the needle going down, a cassette's wow) goes onto the tape. It doesn't depend on the volume knob.

**Pause tape:** pause the playing deck while recording and the tape holds too (the REC light stays on). Press play on the deck and the tape carries on with no gap, so you can cut out parts of songs, or stop on exactly the bit you want, like a pause tape made off the radio. The mixtape's own **PAUSE** key still pauses the tape by itself.

### Recording from AUX

On the cassette deck's own screen, click the **INPUT** knob:

- **System audio:** everything you hear, Digi-Deck's own sounds included.
- **Application:** a list of open programs, with the ones making sound marked ♪. Only the one you pick is recorded. Windows 10 (version 2004) or 11 only for now.
- **Line in:** anything plugged into the computer: its line-in socket, a USB audio interface (a turntable, tape deck or mixer through one), or a microphone. Pick the input from the list. A live meter shows what's coming in, so you can set the **Level** (−18 to +18 dB) before recording; keep the meter out of the red. **Hear it through Digi-Deck** plays the input out loud while it records; turn that off for a microphone near the speakers, or it will howl. Digi-Deck remembers the input and settings, and it records the sound as it comes in, with no echo cancelling, noise suppression or automatic level. The INPUT knob offers Line in from any deck's recorder, not just the cassette deck's own screen.

An AUX recording is one track per side, named after the source. Rename it in Edit info.

### Sides and the end of a side

- When a side is full, recording stops and the playing deck pauses on that song.
- Press **FLIP** to carry on on side B. Flipping while recording keeps recording.

### Saving

Press **EJECT** and give the mixtape a name. It goes on the normal cassette shelf with:

- its own shell: silver frame, clear window, green tabs and blue reels;
- a label strip for each side, with the title, songs and length;
- a hand-written J-card with the track list.

Ejecting without recording anything throws a blank tape away.

### Adding to a mixtape

A mixtape with room left can be recorded onto again, from **● Record** or from **● Record more onto it** in its info window on the shelf. Recording carries on where the tape ends, on side A or on B if A is full. The new songs go after the old ones, and the labels and J-card are redrawn. Ejecting without recording leaves the mixtape as it was.

## The floppy deck (MIDI, trackers and PC music)

The floppy deck plays MIDI files (.mid, .midi, .kar, .rmi, and .hmp / .hmq from Descent and other DOS games) from 3.5" disks in an open floppy drive, beside a Roland MT-90s style remote. It works out of the box with the bundled GS sound set. It also plays tracker modules and PC game music (below).

### Setting it up

1. Pick **Floppy** on the start screen.
2. Drag a folder of MIDI files onto the window, or add them like any other music. Each folder becomes a disk on the floppy shelf.
3. Optional: choose a different sound set in Settings > Floppy (MIDI) (below).

### Playing

From the shelf, the disk is lifted off, turned so its shutter faces the drive, and carried to the slot. The drive takes it: the shutter opens, it drops onto the spindle, and the head steps to track 0 and reads. Each song is read off the disk before it plays.

Songs start at once: they're rendered about 20 times faster than they play and stream as they're made. Rendered songs are cached.


The disk is a 3D model of a 3.5" disk, in its colour (black, blue, Amiga blue, green, dark green, grey and red are the model's own; any other colour is tinted), its metal shutter sliding open as it goes in. A disk with no label picture gets the blank label that came with the disk, written on in marker.

The drive's sounds never play over the music: a song starts once the drive has finished reading it and gone quiet. Skipping to another song (Next, Previous, or picking one) is just a short blip of the head instead of the whole read.
### The remote

| Key | What it does |
| --- | --- |
| ⏮ SONG / ⏭ SONG | Previous / next song |
| ▶/■ PLAY/STOP | Play or stop |
| ‖ PAUSE | Pause |
| ▤ DISPLAY | Switch the display between parts, lyrics and title |
| ⏏ EJECT | Eject the disk |
| − / + VOLUME | Volume |

The display shows SONG, MEASure, TEMPO and BEAT, a level meter for each of the 16 MIDI parts, and a dot-matrix line for the title, status and karaoke lyrics.

### Tracker modules and PC music

The floppy deck also plays tracker modules and PC (DOS) game music. While one plays, the remote's display becomes a small PC screen. It shows the song in the look of the program it was written in, with the patterns scrolling up row by row and a level meter for each channel.

| Formats | Screen |
| --- | --- |
| MOD and other Amiga modules (M15, STK, NST, OKT, MED, DIGI...) | ProTracker |
| MO3 (compressed modules) | The screen of the format inside (usually Impulse Tracker or FastTracker II) |
| XM | FastTracker II |
| S3M, STM (Scream Tracker 2), STX (STMIK) | Scream Tracker 3 |
| IT, MPTM | Impulse Tracker |
| AHX, HVL | AHX / HivelyTracker |
| 669, AMF (DSMI and Asylum), PSM (Epic MegaGames MASI), FAR, FNK (Funktracker), GDM, IMF (Imago Orpheus), LIQ (Liquid Tracker), MDL (Digitrakker), MTM, PTM, RTM, STIM (Slamtilt), ULT, DMF (X-Tracker) and others | A DOS text-mode tracker screen, titled with the program's name |
| VGM / VGZ chip logs | AdLib view for OPL2 / OPL3 logs (DOS rips); three tone channels and noise for SN76489 (Tandy, PCjr); song details for other chips |
| AdLib music: RAD, HSC, D00, A2M, CMF, ROL, SCI, IMF (id Software), DRO (DOSBox), RAW, LAA, KSM, ADL and others | AdLib: each FM channel is a column, with the notes it plays and their level |

Some AdLib formats need a file beside the song. ROL songs need `standard.bnk` in the same folder. Sierra SCI songs need their patch file (the first three letters of the song's name + `patch.003`, such as `icepatch.003`). KSM songs need `insts.dat`.

Some modules hold several songs (sub-songs). Game soundtracks often do this: Bejeweled 2's MO3 keeps all its music in one file. Each song becomes its own track, named after the module with "song 1", "song 2" and so on. Very short silent songs (under 3 seconds), which games use to stop the music, are left out. A song longer than 30 minutes fades out at 30 minutes.

**DISPLAY** switches the PC screen between the patterns and the song's sample / instrument names.

The badge on the remote shows what is playing: General MIDI for MIDI files, the tracker logo for tracker modules, the AdLib note for AdLib music, and Sound Blaster otherwise.

Songs are rendered and cached like MIDI songs. **Clear the tracker cache** (Settings > Floppy) frees that disk space. Other decks can play these files too; they just don't show the PC screen.

### Disk images and archives

Drop a disk image or archive on the floppy deck (or open it with Open files), and the music on it plays like a folder's, as an album named after the disk:

- **ADF / ADZ / DMS:** Amiga floppies (AmigaDOS OFS or FFS), plain, gzipped or in Disk Masher archives. Many music disks have no file system: they boot into their own loader and keep the tunes straight on the disk's tracks. Digi-Deck searches those disks for music in three ways:
  - **Packed files:** PowerPacker, Imploder, CrunchMania, Rob Northen (RNC), StoneCracker, ByteKiller, XPK and dozens of other Amiga packers are unpacked and searched again (a packed module inside a cruncher is found too).
  - **Packed modules:** tunes converted with The Player, ProPacker, NoisePacker, Promizer, ProRunner, Unic Tracker and about 40 other module packers are turned back into ordinary ProTracker modules.
  - **Plain modules** sitting on the tracks.

  Each tune becomes its own track, with the tracker screen. Disks whose loader packs the music its own private way have nothing Digi-Deck can recognise, and say so.

  **Disks are only searched once.** What was found on each disk is kept in the library database, matched by the disk's contents, so a disk opens straight away the next time, even renamed or moved. A disk where nothing could be found is remembered too, and says so at once. After an update that finds more kinds of music, those disks are searched again.
- **IMG / IMA / DSK:** PC floppy images (FAT). Amstrad CPC .dsk disks aren't read.
- **LHA / LZH, ZIP, 7Z, RAR:** archives. Disks and archives inside them are opened too.

Amiga files often have no extension, or the format in front (`mod.song`, `THX.song`); they're recognised by their contents. Each disk is unpacked once, into Digi-Deck's data folder.

### Labels from pouet.net

In Edit info, a floppy album that came off a disk image or archive is looked up on [pouet.net](https://www.pouet.net) by the disk's name. The productions found are shown with their screenshots; click one to crop it as the disk label. You can search any other name, or search the web.

### Disks and labels

Disks stand shutter-down on the shelf, in any colour (set in Edit info). A label reads the right way up on the shelf and upside down in the drive, as on a real disk. Make one with Create art or a picture in Edit info, or let the deck hand-write one.

### Sound sets

Settings > Floppy (MIDI) > **SoundFont** chooses the instruments:

- **GeneralUser GS** (bundled) is the default.
- **gm.dls** from Windows (`C:\Windows\System32\drivers\gm.dls`) holds Roland Sound Canvas sounds that Microsoft licensed. It's the closest match to the MT-90s already on a Windows PC.
- **A Roland SC-55 SoundFont** (.sf2 / .sf3), made by fans, gives a fuller early-90s Roland sound.

**Use bundled** goes back to GeneralUser GS. Songs are rendered again with the new sound the next time they play. **Clear the MIDI cache** frees the disk space used by rendered songs.

## The arcade

The arcade deck plays the music of real arcade boards: MAME runs the board without video, and its sound streams into a player built round an arcade cabinet, with screens for the notes, the sound chips and the board. You need your own MAME ROM sets; Digi-Deck doesn't include any.

### Versions of a game

Most games come in several versions (regions, revisions), and the shelf shows each game once. The version that plays first is the one with a track list, then the original set. If a version makes no sound or won't run, Digi-Deck tries the next version by itself, and the one that plays becomes the game's default. To use a particular version, pick it from **Version** in the side panel while the board is in: that choice is kept, and the automatic switching stops for that game.

### Setting it up

1. **MAME:** release builds bundle it, so nothing needs installing. To use your own copy, set Settings > Arcade > **MAME program**.
2. **ROMs:** pick **Arcade** on the start screen, open **Shelves** and use **Add ROMs…** or **Add ROM folder…** at the top for your MAME ROM sets (.zip / .7z). They're identified from MAME's game list and sorted onto a shelf per board. When you add or remove sets in those folders later, press **Rescan ROMs**: new sets are added, moved ones found again, and games whose file is gone are taken off.
3. **BIOS files** go in the same folder as the games:
    - Neo Geo: `neogeo.zip`
    - IGS PGM: `pgm.zip`
    - Atomiswave: `awbios.zip`
    - Sega NAOMI: `naomi.zip` (NAOMI 2: `naomi2.zip`, GD-ROM games: `naomigd.zip` plus the game's CHD next to its zip). Only needed for Start a game / Attract mode: the music from DSF sets plays without them.
    - CPS-2 and CPS-1 QSound games: `qsound.zip`
    - Sega Model 1, 2 and 3: no BIOS, but many games need the device sets MAME lists for them: `model1io.zip`, `model1io2.zip`, `m1comm.zip`, `m2comm.zip`, `segabill.zip`.
4. **CPS-3 discs:** put each game's CHD next to its zip. Digi-Deck places and converts them for MAME. The first time a CPS-3 game is plugged in, it installs from the CD (a few minutes, once).
5. **Artwork (optional):** see Artwork below.

Digi-Deck never changes your ROM folders: anything MAME needs under another name goes in its own support folder.

### Which games are shelved

Every game of a system with its own shelf is shelved, whether M1 knows it or not: Neo Geo, CPS-1, CPS-2, CPS-3, IGS PGM and PGM2, Taito F3, Mega System 32, Atomiswave, Sega NAOMI and Sega Model 1, 2 and 3. Of the ordinary boards, only those whose music Digi-Deck knows how to play are shelved (the games in M1's music database, and any with a taught sound test or a track list). The toast says how many were left out. Settings > Arcade > **Only games in M1's database** turns this off.

- **One of each game:** a game's other versions (regions and revisions, MAME's clones) share its place on the shelf. The one shown is the one with a track list, else the main version.
- **Rescan** looks again in every folder you added, so a new folder put inside one (a pgm2 folder next to igs, say) is found.

### Playing music

Click a game on the shelf and press **Plug in and play**. The board or cartridge comes down into the player's connector, and its tracks are listed in the side panel.

- **Tracks:** pick a piece to play it on its own, with the names and lengths from M1's lists. ⏮ / ⏭ move between tracks, and the list repeats.
- **Start a game:** drops a coin and presses start, so the stage music plays.
- **Attract mode:** lets the board run its demo. The list next to it sets the longest a piece plays, from 1½ to 15 minutes.

Where the music comes from depends on the board:

| Board | Track list from |
| --- | --- |
| Sega Model 1, 2 and 3 | M1's database. Each piece is sent the way the games do it, over the sound driver's MIDI input (Model 1: through its serial port). |
| IGS PGM2 | The YMZ774 sound chip's own sequences, found by trying all 2,048 (about 10 minutes, once per game). |
| Neo Geo, CPS-1, CPS-2 and most others | M1's database: names and lengths. Neo Geo games are watched once, for a few seconds, to learn how their sound driver starts. |
| IGS PGM | Digi-Deck's own PGM sound core (below). |
| CPS-3 | The game's own sound test, walked automatically. Street Fighter III 3rd Strike comes with its list built in. |
| Atomiswave, NAOMI | A DSF music set (below). |
| Anything else | A read of the sound ROM (a minute or two, once), or Start a game / Attract mode. |

### The player

| Part | What it does |
| --- | --- |
| Top left screen | The game's name on up to two lines, what the board is doing, the time, and a bar for how much of the piece is ready |
| Connector (bottom left) | Boards and cartridges plug in from above, just far enough to cover their contacts. Its two lists choose what plays (Tracks, Start a game, Attract mode) and the longest a piece plays |
| Top middle screen | The notes in the sound, as a piano roll |
| Middle screen | What the game's board is made of: its sound chips (how many, their voices, how they make their sound, their speed), its processors, the board's name and ID, and the system's logo |
| Bottom middle screen | The board's own processors and sound chips on a circuit board, as many of each as the real one has. Their lights flicker with the music, and pulses run along the copper |
| Cabinet: marquee | The game's marquee (for a Neo Geo MVS or PGM cartridge, its end label) |
| Cabinet: monitor | The title screen, then the gameplay video, which plays without its sound while the music does. A game with no video shows its screenshot instead, and one with no pictures its name. **Get art…** and **Get videos…** on the shelves find them |
| Cabinet: buttons | ⏏ puts the board away, ■ stops, ⏮ and ⏭ change track, ▶/❚❚ plays and pauses, ⟲ starts the piece again |
| Cabinet: panel at the foot | The meters: a group for each sound chip, a bar for each of its voices (up to 16) |

The whole player takes the colours of the app's theme. The Original theme leaves it white and blue.

A board with no photo is drawn, with the game's own processors and sound chips on it.

**Where the board's details come from.** The processors, sound chips and speeds are MAME's, built into Digi-Deck for every arcade game, so they show without an internet connection. They belong to the exact version of the game: Mortal Kombat's T-Unit version says T Unit, and its earlier one Y Unit. *Sound* beside a processor means it drives the sound chips. "FM + PSG + ADPCM" means a chip makes its sound in all three ways.

The board's ID numbers, and the names of boards MAME has no name for, come from **Arcade Database** the first time you open a game. Only the ROM set's name is sent. **Settings > Arcade** has a box to switch that off.

### IGS PGM: Digi-Deck's own sound core

PGM music is played by Digi-Deck itself, not by MAME: a small core that is only the board's sound section (its Z80 sound CPU and ICS2115 sound chip).

Making the track list is a one-time step per game, and it works one of two ways:

- **IGS's own games:** MAME starts the game once, silently, for about 30 seconds of game time. That loads its sound driver. Digi-Deck then reads all of the game's music straight from its program ROM, so the list has every piece, not only what a sound test or the attract mode happens to play. (Their test menu is the PGM BIOS's, which only plays the BIOS's own tunes.) Both of IGS's sound drivers are read:
  - the earlier one (Oriental Legend, Knights of Valour, Dragon World 2…) keeps its music in *banks*, so tracks are labelled by bank and slot (#21 is bank 3, slot 2);
  - the later one (Martial Masters, The Gladiator, Puzzli 2… from about 2001) keeps it in *song sets* with their own instruments, so tracks are labelled by set and song in the same way.
- **Cave's games (Ketsui, Espgaluda, DoDonPachi DaiOuJou):** MAME steps through the game's own sound test, noting what the game sends for each number, without listening to anything.

Either way, each piece is then tried in the core to sort the music from the effects and voices. It usually takes 15 seconds to a minute.

- **From then on:** pieces start within a second or two, play in full (a piece that ends stops on its own), and loop up to the length you choose. **Start a game** and **Attract mode** still use MAME.
- **.7z sets:** ROM sets, music sets and picture packs can be .zip or .7z. A .7z is unpacked once into a temporary folder the first time it's needed (a few seconds), and is cleared away after two weeks unused.
- **What's kept:** 50 to 120 KB per game, with Digi-Deck's arcade files. The sample ROMs are read from your zips each time, never copied.

- **Games that hide their music tables** (Knights of Valour Super Heroes and Quan Huang San Guo keep them behind their protection chip): MAME plays the game for three minutes, with coins and random play, and Digi-Deck keeps the music it saw the game load. That may not be all of the game's music; tracks are labelled by load and slot.

A game whose music can't be found any of these ways falls back to the older listening scan.

### Sound tests

For a game with a sound test Digi-Deck doesn't know, use **Teach the sound test** in its panel. MAME opens in a window: go into test mode and on to the sound test, press the key that changes the song once and the one that plays it, then close MAME. Digi-Deck remembers the way.

**Make all track lists** (Settings > Arcade) builds every list the shelves need. **Export track lists** saves every game's track list to one file: the learned sound tests, the M1 lists, music sets and PGM scans.

### Music sets: DSF and GENH (Atomiswave and NAOMI)

**Sega NAOMI** games (NAOMI, NAOMI 2, NAOMI GD-ROM, and Hikaru) have their own shelf. They're the boards with the AICA, the Dreamcast's sound chip, and they play the same way as the Atomiswave: from a DSF set, through the same Dreamcast sound core. A DSF set ripped from a game's Dreamcast version plays too, since it's the same music on the same chip. On the shelf and in the player they're the NAOMI itself, seen from above: the ivory case (13.4" × 10.6"), with its ribbed side vents, speaker grille and badge, and the game's cart in the tray on top. NAOMI carts are ivory, NAOMI 2 carts dark grey, with the standard label: SEGA, the NAOMI logo, the part number, the red rule and the game's name. A label scan set in **Edit info** replaces the drawn label. GD-ROM games plug in with a GD-ROM drive attached, and their disc spins in its window while music plays: it uses the disc art found for the game, or the one set in **Edit info** (GD-ROM disc art), and the game's title art otherwise.

Why a set and not the ROM itself: on these boards the main CPU (an SH-4) loads the music into the sound chip's memory and tells its ARM what to play, and most NAOMI ROM boards are encrypted. A DSF set is exactly that memory, saved once by whoever ripped it.

Atomiswave and NAOMI music comes from rips: DSF sets, and for a few games GENH files. Tracks play straight from the zip, with their titles and lengths.

- **On their own:** put the zips (or folders) in a ROM folder and add or rescan it. Each set is matched to its game by the name of the zip or the game named inside it ("Dolphin Blue.zip", "Rumble Fish, The.zip", "Salary Man Kintarou.zip" all work) and goes on the shelf as that game's board. You don't need the game's ROM: without it the board plays in **Tracks** mode only.
- **With the ROM:** choose a **DSF sets folder** in Settings > Arcade, or use **Open a DSF set** in a game's panel.

**Finding them:** **Download music…** on the arcade shelves lists the NAOMI and Atomiswave music on **Modland**, and has **Zophar** and **JoshW's archive** too. Games you have on the shelf without their music come first, marked in yellow. **Find its music online…** in a game's panel in the player does the same for that game, and if Modland doesn't have it, goes straight on to the other sites.

- A download goes into your DSF sets folder and onto your copy of the game, with any other versions of it that have no music yet. If you don't have the game, its music goes on the shelf as that game's board.
- JoshW's archive opens in its own window at your game's letter. The arcade versions have *(Naomi)* or *(Atomiswave)* in their names. A set from the Dreamcast version plays too.

### System logos and standard labels

The player's middle screen shows the system's logo under the sound chips: Neo Geo MVS, PGM, PGM2, Capcom Play System (CPS-1), CP System II and III, Taito F3, Mega System 32, Atomiswave, NAOMI and Sega Model 2 and 3. Capcom's other boards show the Capcom logo.

Labels Digi-Deck draws carry the game's full name, exactly as in its Name field in **Edit info** (spines and marquees use the short form). CPS-1 and CPS-2 shells have the Capcom logo moulded into them in the shell's own colour.

Taito F3 carts carry the standard F3 label: the F3 logo, a red bar, the game's name with TM, a red rule and the handling precautions. Only the name changes from game to game. A label picture set in **Edit info** replaces it.

### Neo Geo: MVS and AES

Settings > Arcade > **Neo Geo games are** sets MVS carts (arcade) or AES carts in their boxes (home). Right-click a game to change just that one.

- **MVS carts** stand end-on and use only an MVS label named for their set, never one marked AES. **Download Neo Geo MVS labels** fetches about 150 scans.
- **AES boxes** stand spine-out. Box art and labels are found by set name first, then by the game's name. A wraparound box scan (back · spine · front) wraps the whole box.

### Checking your ROM sets

**Settings > Arcade > Check my ROMs… (ROM Checker)** opens Digi-Deck ROM Checker, a companion app (a separate download, in the same releases). It compares the ROM sets and CHDs in your arcade folders, file by file, with the MAME Digi-Deck plays with, for the way your sets are laid out (split, merged or non-merged - it asks once). It lists what is up to date, out of date, incomplete or missing (including the BIOS and device sets your games need), saves a fix list (a DAT for RomVault, ClrMAMEPro and other ROM managers), and can rebuild sets that are only wrong because files are misnamed or in another zip, from your own files. If Digi-Deck can't find where it's installed, it asks once (**Locate…** changes it later). It can also clear sets that don't work out of your ROM folders (a Delete button on its Outdated, Incomplete and Missing lists, which marks the sets Digi-Deck still plays so you don't lose them), and can ignore BIOS sets. Sets you moved to a folder go back with its **Put back** button.

### Version

The side panel's **Version** menu chooses which version of the game plays:
- **Automatic** (the default): MAME checks your ROM set's files, and if they don't make the set whole (a set dumped for another MAME version, say) the parent set and its clones are tried in turn. The one that works is kept, and shown as "playing as …".
- **Run this ROM set as**: every version MAME knows of the game (regions, revisions). Pick one to have MAME treat your ROM set as that version, for example when one revision plays silently. MAME checks the files first and says if they aren't complete for it. Recordings made with the old version are thrown away.
- **Other versions on your shelves**: switches to that board.

### Music files

**Edit info** shows where the game's music comes from: the ROM set MAME plays (or the music set, DSF or GENH, for a music-only game), each with **Show in folder**. The consoles' Edit info shows the game's folder, archive or disc image the same way.

### Artwork

Settings > Arcade has a source for each kind of picture. Each takes a **Folder…** or **Zip…** in any layout (gameplay videos: a folder) and matches files to games by set name, parent set or game title:

| Source | Used for |
| --- | --- |
| Flyers | A game's main picture: on its card, in Edit info and on the phone remote. Also labels Digi-Deck draws itself |
| Board photos | The board in the player, shown whole and exactly as photographed, and on the game's card. A PNG with a see-through background keeps the board's own outline |
| Marquees | Over each board's slot, and on the player's cabinet |
| Cart labels | Neo Geo MVS and IGS PGM end labels, also shown as the cabinet's marquee |
| Box art | AES boxes and other boxed games |
| Title screens, Screenshots | The monitor of the player's cabinet, and the game's card (click a game on the shelves) |
| Gameplay videos | The monitor of the player's cabinet, and the game's card (MP4 or WebM) |

An **Artwork folder** laid out like the Progetto-SNAPS packs (pcb, marquees, labels, covers, titles, flyers, snap, videosnaps) also works. Hover over a game for a large view.

**Where each picture comes from.** Your own always come first, in this order: the picture you chose in Edit info, the sources above, the artwork folder. Only when none of those has one does Digi-Deck show a downloaded one, and it never downloads a picture or video you already have. Put a picture in one of your folders later and it takes over from the downloaded one.

**The main picture** of a game is its flyer. Click a game on the shelves and its flyer comes up first; the **Show…** button goes on to its board or cartridge, marquee, title screen, screenshot and gameplay video. A game with no flyer shows its board (or cartridge) first. A Neo Geo AES game shows its box first, since that's what it comes in.

**Get art…** and **Get videos…** (at the top of the arcade shelves) fill in what's missing. They are separate: get only the pictures, only the videos, or run both at once.
- **Get art…** finds the flyer, marquee, title screen and screenshot, a photo of an ordinary game's board, and the box of a Neo Geo game. **ScreenScraper** is asked first, then the **LaunchBox Games Database**, then **Arcade Database**, each for what the ones before it didn't have. Photos of boards come from the last two.
- **Each game is looked up two ways:** by its ROM's name (mk.zip, or its parent set's for a clone), and if that isn't known, by its title without the version ("Mortal Kombat", not "Mortal Kombat (rev 5.0 T-Unit 03/19/93)"). ScreenScraper files most arcade games under their maker or their board rather than under MAME, so the title is looked for there. A sequel or a home version isn't taken by mistake.
- **Get videos…** takes ScreenScraper's gameplay video, found the same two ways, in whichever version is the smaller file, or else Arcade Database's short clip. If neither has one, a minute of someone playing the game from YouTube, in the smallest 240-line version and without sound. The video's title has to name the game and say it's the arcade one. Untick the box to leave YouTube out.
- All the versions of a game (its clones) share what was downloaded, so each game is only looked up once.
- You can close the window while it works: the top of the shelves shows how far each one is. **Stop** ends it at any time, and **Start** later goes on with what's missing. What nobody had isn't looked for again for a month, unless you tick **Look again**.
- At the end each window lists what wasn't found, with a button beside each game to choose one yourself.
- **Edit info** has a slot for each picture, marked *your picture*, *found automatically* or *downloaded*, with **Choose…**, **Web…** and **Clear**. Clearing a video leaves the game without one.
- **Web…** in Edit info looks for one picture or video, with you choosing. The buttons at the top pick the site; ScreenScraper, LaunchBox and Arcade Database have flyers and marquees, and the last two have photos of boards. They're asked for the game's ROM or its title, and you can type either one in the box: *mslug3* finds the same as *Metal Slug 3*. A ROM name works for the other sites too, since Digi-Deck knows which game it is.

### Board photos and the connector marker

Boards stand in the player with their connector down, just far enough in to cover the contacts. The photos are shown whole, flat and as they were taken.

Digi-Deck finds the connector by its row of evenly spaced contacts, and stands the board level on it. When it can't make one out, it takes the photo's right-hand edge, so those boards may need a hand.

**Board photos…** (at the top of the shelves) shows every board that has a photo, the way it stands in the player. Each has:
- **Adjust…** shows the board with a yellow **connector** marker along its foot, and beside it how the board will look in the player.
  - **The connector is on another side?** Drag the marker over to that side. The board turns to stand on it. (**↺ 90°** and **↻ 90°** turn it too.)
  - **How far it goes in:** drag the marker's line up or down to the inner end of the contacts. Everything below the line goes into the slot. **Connector −** and **+** move it a little at a time.
  - **A photo taken at an angle**, on a table say: **Unwarp…** makes the board flat and square-on. Drag the four corners onto the board's corners. A corner can go past the edge of the photo when the board's corner is cut off, and a connector that sticks out past the corners is kept.
  - Drag, zoom and turn the photo itself as in any other Adjust window. **Reset** in the window starts again.
- **Turn** gives a board a quarter turn to the right, for when that's all it needs. (**Board photo** in **Edit info** does the same.)
- **Reset** puts the photo back as it was, and lets Digi-Deck find the connector again. **Reset all** does every board at once. If the photo has moved since, the one found for the game in your board photo source is used. The adjusted copies are deleted; your own photos are never touched.

**Adjust…** and **Reset** are on the board photo in a game's **Edit info** too. There, a new photo for a board starts afresh: Digi-Deck looks for its connector again.

### Edit info

Right-click a game, or press **Edit info** in its info window. Like the other decks' editor, nothing changes until you press **Save**; **Cancel** leaves the game as it was.

- **Name:** the name shown on the shelf, labels and player. Clear it to go back to MAME's name.
- **Artwork:** one slot for each picture the game uses: board photo, MVS end label / AES cart label / cart label, AES box, CPS-3 **CD** (the disc in the CD case), marquee, title screen, screenshot, flyer and gameplay video. Each slot has **Choose…**, **Adjust…** and **Clear**. Adjust opens the crop tool with a guide in the exact shape the picture is drawn at: the marquee strip, the disc with its centre hole, the label (a CPS-3 cart label shows the part the CAPCOM strip covers), or the AES box. A full back · spine · front box scan shows where the back, spine and front fall. For a board it shows the connector marker (above).
- **Neo Geo on the player:** an AES game shows its marquee on the cabinet, like any other game. An MVS cart shows its end label.
- **Options:** which way round the board stands (**Board photo**), Neo Geo MVS / AES, and shell colours.

Pictures you choose are copied into Digi-Deck's own arcade picture folder, so they stay even if the original is moved.

### Disk space

What MAME plays isn't kept: it's made again each time, faster than real time. **Keep what is played** turns the cache back on, and **Clear the sound cache** empties it.

## The companion app (phone remote)

Control Digi-Deck from your phone. The phone and the computer have to be on the same network; either one can be on Wi-Fi or a cable.

**Setting it up.** Click **📱** in the top bar and tick **Let phones connect**. Digi-Deck shows a QR code, its address on your network and a 6-digit pairing code.
- **Any phone (Android or iPhone):** scan the QR code with the phone's camera. The remote opens in the phone's browser and pairs by itself. Use the browser's **Add to Home Screen** to keep it like an app.
- **The Android app (Digi-Deck Remote):** it finds Digi-Deck on the network by itself; tap your computer and type the pairing code. After that it connects straight away whenever it's opened. Back returns to its list of computers. It's built from `companion-android` in the project by the **Companion app (Android)** GitHub Actions workflow.

A phone pairs once. The phones that are paired are listed in the 📱 window, where **Remove** unpairs one. **New code** makes a new pairing code (and five wrong codes in a row make one by themselves). Untick **Let phones connect** and nothing on the network can reach Digi-Deck. The first time it is turned on, Windows may ask whether Digi-Deck may use the network: allow it on private networks.

**On the phone:**
- **Now playing:** the album or game, its picture, the song, a progress bar you can drag, ⏮ ▶/⏸ ⏭ ■, volume, and ⏪ ⏩ on the tape decks.
- **The deck name** at the top opens the **deck selector**: pick another deck and Digi-Deck switches to it.
- **Playlist:** the album's songs (by side), the one playing highlighted. Tap one to play it.
- **Library:** the current deck's shelves, with their pictures and a search. Tap an album for **Play now** (it comes out of its packaging on the computer, as from the shelf) or **Play next**, which adds it to the queue. Games (console and arcade) have **Play this game**.
- **Up next:** the queue. When the album that's playing ends, the next one in the queue plays. Remove albums, or clear it. On the computer, the Album list button shows how many are up next.
- **Theme:** the remote takes Digi-Deck's theme colours, and changes when the theme does. The buttons take the theme's look too (XP's beige buttons, Steampunk's brass, Cyberpunk's yellow corners and so on), kept at a size that suits a thumb. Themes with a moving background (Galaxy, Northern Lights, Waterfall, Fire, the holiday themes and the rest) show it on the phone too, from the same pictures Digi-Deck uses. **✦** in the remote's top bar turns the moving background off and on. It starts off if the phone is set to reduce motion, and it pauses while the screen is off.

## Settings reference

Settings (⚙ in the top bar) has seven parts. Changes take effect when you press **Save**; the theme shows straight away.

| Part | Setting | What it does |
| --- | --- | --- |
| Online services | Discogs personal access token | Needed for Discogs search, side splits and Discogs images. Create one at discogs.com/settings/developers. |
| Online services | fanart.tv API key | Optional: extra covers and disc art. |
| Online services | TheAudioDB API key | The free key 123 is the default. |
| Online services | Contact email or URL | Sent to MusicBrainz, which asks for one. |
| General | Theme | Original, Cyberpunk, Synthwave, Vaporwave, 80s, 90s, Steampunk, Forest, Midnight, 70s Retro Futurism, 80s Retro Futurism, 16-bit, The Backrooms, Surrealism, Brutalist, Galaxy, Northern Lights, Waterfall, Tropical, Fire, Tie-Dye, New Year's, Valentine's Day, St. Patrick's Day, Easter, 4th of July, Halloween, Thanksgiving, Christmas, Winamp or Windows XP. The decks and slipmat change with it. |
| General | Always open in full screen | F11 toggles full screen at any time. |
| General | Sound effects | Needle drop, crackle, tape hiss and saturation, tape warmth and drive noises. Off for clean audio. |
| General | Library animations | Albums come out of their packaging and go back. Off: no animations at all, the decks' own included. |
| General | Pre-made microcassette database | Artwork for the supplied microcassette albums. |
| General | Back up / Restore libraries | Every deck's library and pictures, in one folder. |
| General | Playlists with no album info | Ask, Always save or Never save when cleared or changed. |
| Media library folder | Folder, formats, scan at start | Scans a music folder and adds every album to the decks you tick. **Save & scan library now** runs it. |
| Updates | Automatic updates | Checks GitHub for new versions. Help > Check for Updates works either way. |
| Arcade | Artwork folder; Board photos, Marquees, Cart labels, Box art, Title screens, Screenshots, Flyers, Gameplay videos | Your own pictures and videos: these always come before downloaded ones (see The arcade). |
| Arcade | Neo Geo games are | MVS carts or AES boxes. |
| Arcade | Only games in M1's database | Shelves only games whose music can be played. |
| Arcade | Download Neo Geo MVS labels | Fetches about 150 MVS label scans. |
| Arcade | DSF sets folder | Atomiswave / NAOMI music rips. **Download music…** on the arcade shelves puts them here. |
| Arcade | Look up each game's board on Arcade Database | On: the board's name and ID numbers are looked up the first time a game is opened. Only the ROM set's name is sent. |
| Arcade | Make all track lists; Export track lists | Builds every game's track list, and saves them all to a file. |
| Arcade | MAME program | Your own MAME, or Use bundled. |
| Arcade | Keep what is played; Clear the sound cache | The arcade sound cache. |
| Consoles - gameplay videos | ScreenScraper user name / password; your own developer key (optional, tucked away) | Logins for the gameplay-video search (see Gameplay videos from the web). |
| Consoles - gameplay videos | yt-dlp | Built in and kept up to date; **Use a different copy…** points at your own. |
| Companion app (📱 in the top bar) | Let phones connect; pairing code; paired phones | The phone remote (see The companion app). |
| Floppy (MIDI) | SoundFont | GeneralUser GS (bundled), or an .sf2, .sf3 or .dls file. |
| Floppy (MIDI) | Clear the MIDI cache | Removes rendered MIDI songs. |

The Help menu has the User Manual (F1), About Digi-Deck, Check for Updates and **Open Log Folder**, where `digi-deck.log` records start-ups and errors.

## Troubleshooting and FAQ

Most problems leave a line in the log: Help > **Open Log Folder** > `digi-deck.log`.

| Problem | What to do |
| --- | --- |
| Windows SmartScreen or macOS blocks the app | Builds are unsigned. On Windows choose More info > Run anyway; on a Mac right-click the app > Open the first time. |
| The wrong album or artwork was found | Paste the right Discogs or MusicBrainz release ID into Edit info. |
| Discogs search doesn't work | Add a Discogs personal access token in Settings. |
| MIDI files say "no supported source was found" | Update to the latest build (fixed in this version). If it still happens, check the log for a SoundFont or MIDI worker error, and try **Use bundled**. |
| A MIDI sound set sounds wrong | Settings > Floppy (MIDI) > Use bundled, then Clear the MIDI cache. |
| "The sound engine (MAME) was not found" | Use a release build, or set Settings > Arcade > MAME program. |
| An arcade game won't load | Check its BIOS file (neogeo.zip, pgm.zip, awbios.zip, qsound.zip) is in the same folder; the message names any missing file. |
| An arcade game is missing from the shelf | It isn't in M1's database. Turn off **Only games in M1's database**. |
| An arcade track is silent | Try another track, or Start a game. Tell the developer the game name: some sound drivers need special handling. |
| A DSF or GENH set isn't on the shelf | Its zip name or tags didn't match a game MAME knows. Rename the zip to the game's title (as MAME lists it) and press **Rescan ROMs**. |
| A Neo Geo cart shows the wrong label | MVS uses only labels named for the set (e.g. `mslug.png`) and never ones marked AES. Check the variant with right-click. |
| Recording one application doesn't work | It needs Windows 10 (version 2004) or 11. Use System audio meanwhile. |
| Line in records nothing, or isn't listed | Check that the input is plugged in and switched on, and that Windows' Settings > Privacy > Microphone lets desktop apps use it (on a Mac: System Settings > Privacy > Microphone). Line-in sockets often need turning on in Windows' Sound settings > Recording. |
| A mixtape side stopped early | Each side holds 45 minutes. Press FLIP to carry on on side B. |
| The window stops responding | Digi-Deck offers to reload the window (your library is kept), wait or quit. |
| Digi-Deck seems slow to open | The loading screen comes up as soon as Digi-Deck is opened, with a bar for what it's doing. The shelves open at once and draw their spines as they come into view. |
| The phone can't find Digi-Deck | Check that 📱 > Let phones connect is on, that the phone is on the same network (not mobile data), and that Windows' firewall lets Digi-Deck use private networks. If the computer's address changed, scan the QR code again. |
| Digi-Deck won't start a second copy | Only one copy runs; opening it again brings the running window forward. |


### Checking every game's sound

**Settings > Arcade > Check every game's sound** plays a piece of music from every game on the arcade shelves (Game mode for games without a track list), listens for sound, and writes a report. Leave it running: it takes a few seconds a game, with several games going at once, and **Stop the sound check** stops it (what's done is kept). **Open the report** shows the result, grouped into *No sound*, *Plays in Game mode only*, *MAME could not run it*, *ROM set empty or incomplete - needs a full copy*, *ROM set missing* and *Plays*, with each game's board and the reason when there is one. A second piece is tried as well, and has to sound different, so a board that only hums isn't counted as playing. The report is kept in Digi-Deck's data folder (`arcade/sound-check.txt`). Games that played are skipped the next time, so after an update only the others are tried again (when the check itself has changed, everything is tried once more).

**ROM repair.** MAME refuses to start a game when any file of its set is missing, even one that has nothing to do with sound. When that happens, Digi-Deck makes up for what's missing by itself, from your own files: the same file from another set in your ROM folders, the same chip from an older revision in the set, or a blank for a chip the music doesn't need (logic chips, colour PROMs, graphics, a protection chip). The made-up files are kept in Digi-Deck's data folder (`arcade/repaired`); your ROM files are never changed and nothing is downloaded. When you add or replace files in your ROM folders, the repair is worked out again with them. If only the game's own program is missing, its sound board can often still be played: tracks work, Game mode doesn't. A set whose sound program isn't there can't be repaired: Digi-Deck says how many of the game's files the ROM file holds. Those need a full copy of the set - **Settings > Arcade > ROM Checker** lists exactly which files. Some games also need a small file that belongs to a chip on the board rather than to the game, such as `c75.bin` from `namcoc75.zip` (Point Blank) or `c76.bin` from `namcoc76.zip` (Xevious 3D/G).

## Credits and licences

Digi-Deck is free software under the GPLv3. The full list of licences is in Help > About and in `THIRD_PARTY_NOTICES.md`.

Digi-Deck is free, open source and will never be sold. Everything in it that isn't ours is credited to its creator where we know who that is, and we claim no ownership of it. If you made something that's included here (a model, picture, sound or anything else) and would like it credited differently or taken out, open an issue at https://github.com/section9agent/Digi-Deck/issues and it will be fixed or removed.

- **Name and logo:** Tylor Hornbeck.
- **MAME:** the arcade sound engine.
- **M1** song lists: the arcade track names and lengths.
- **Arcade Database:** arcade pictures, photos of boards, short videos and board IDs. Scraping using Arcade Database by motoschifo (adb.arcadeitalia.net). The IDs are from Arcade-History, © Alexis Bousiges.
- **ScreenScraper** and the **LaunchBox Games Database:** pictures and videos of games.
- **Modland** (modland.com), kept by Menace and Ziphoid: game music files.
- **Highly Theoretical** (GPLv3): the Dreamcast sound core that plays DSF sets.
- **SpessaSynth:** the MIDI synthesizer.
- **GeneralUser GS** by S. Christian Collins: the bundled MIDI sound set.
- **ChowTapeModel** (GPLv3): the tape saturation on the tape decks.
- **3D cart models:** the CPS-3 cart housing by twistedsymphony (CC BY-NC-SA) and the Taito F3 shell by Arthrimus (CC BY-SA).
- **School TV:** "Old Retro TV (2K)" by Minh Nguyen (CC BY-NC 4.0: non-commercial use only).
- **Simpsons TV:** a low-poly model of the set with its cable box and rabbit ears (found on the web; its author and licence are unknown).
- **Royal Star (1950s):** "Retro 1950s TV" by improvinator (CC BY 4.0).
- **Radiation King:** "Fallout: Television Set" by emijar (CC BY 4.0).
- **1980s Wood-Grain TV:** "Old 1980s retro TV with 2k texture" by CGI Tutorials (CC BY 4.0).
- **Red Retro TV:** "Retro TV" by ItsRobin (CC BY 4.0).
- **Grandma's TV:** "Grandma's TV" by A.stark (CC BY 4.0).
- **Sony PVM-14L2:** "Sony PVM-14L2 CRT TV" by Poring (CC BY 4.0).
- **Old TV/VCR:** "TV , Old TV , Retro TV" by fan7774 (CC BY-NC 4.0: non-commercial use only).
- **BioShock 2 TV** and **New Vegas TV:** from the games BioShock 2 (2K Games) and Fallout: New Vegas (Bethesda Softworks).
- **PlayStation jewel case and disc:** the free "PSX Jewel Case" asset by sodaraptor (US model and templates).
- **Famicom cartridge:** "Famicom cartridge" by omkommersind on Sketchfab (CC BY 4.0).
- **3.5" floppy disk** 3D model and textures ("eksport", from the user).
- **ws** and **qrcode** (MIT): the companion link and its QR code.
- **yt-dlp** (Unlicense): gameplay clips from YouTube and other sites. **basic-ftp** (MIT): FTP downloads (EmuMovies, switched off for now).
- **Fonts:** DSEG7 (SIL Open Font Licence) for the LCD digits and Desyrel for handwriting.
- **Online services:** MusicBrainz, Cover Art Archive, Discogs, TheAudioDB, fanart.tv, iTunes and Deezer.
- **Built with** Electron, FFmpeg and SQLite.

ROM sets, BIOS files, SoundFonts and artwork packs you add are your own and aren't part of Digi-Deck.

## Console player

Game music from home consoles, shelved by console (US models): NES, Super NES, Nintendo 64, GameCube, Game Boy (and Color), Game Boy Advance, DS, 3DS, Master System, Genesis, 32X, Game Gear, Virtual Boy, Saturn, Dreamcast, PlayStation and PlayStation 2. Pick **Console** on the start screen.

It's being built in steps. So far: the library (the shelves, the magnifier, each game's card with its track list, **Edit info**, box art), playback, the TV, and and the first consoles: the Super NES, the PlayStation and the Game Boy Advance. The others follow.

### The Super NES

Super NES games play on a US Super NES standing in front of the TV, drawn in 3D to the real console's size. Playing a game drops its cartridge into the slot (the dust flaps part), slides POWER on and lights the red light, and the picture comes up on the TV. Picking another game takes the old cart out first.

- **POWER:** click it to switch the console off (the music stops and the TV goes to snow) or back on.
- **RESET:** starts the track again.
- **EJECT** (the grey lever between the buttons), or a click on the cartridge: pops the cart out.
- **The label:** a photo of the real cart (LaunchBox's cartridge picture) when the label can be found in it, otherwise a US-style label made from the box art: black, the Nintendo mark and seal on the left, the publisher's block and the red SUPER NINTENDO bar on the right.

### The PlayStation

PlayStation games play on a US PlayStation (the original grey SCPH-1001), drawn in 3D to its real size, with the game's jewel case lying beside it. The case and disc are a model of the real US PlayStation jewel case (the chrome hinge, the black ribbed spine, the clear lid and tray) and its black-bottomed disc. The game's cover goes under the lid, its back and spine into the tray (a tray-card scan with both spines is split up for you; without a spine picture one is made with the title), the booklet shows inside the lid, and the disc label is the disc's own picture or the one Digi-Deck makes. Playing a game slides the case in and opens it, OPEN lifts the console's lid, the disc goes across from the case onto the spindle, both lids shut, POWER comes on with its green light, and the game comes up on the TV.

- **POWER:** switches it off (the music stops, the TV goes to snow) and on.
- **RESET:** starts the track again.
- **OPEN** (with a disc in), or a click on the jewel case: the disc goes back into its case and the case slides away.
- **While it plays** the lid stays up so the disc can be seen spinning.
- **The disc:** LaunchBox's disc picture when there is one, otherwise a label made from the box front. The case shows the cover the same way the CD shelves do.

### The Game Boy Advance

A handheld has its own screen and speaker, so Game Boy Advance games play on an indigo GBA shown on its own, large, with the TV put away. The cartridge drops into the slot at the back, POWER comes on with the green light, the GAME BOY start-up screen shows, then the game's picture on the LCD - dimmed and a little washed out, with the grid between the pixels, as the original's unlit screen looked.

- **POWER:** the switch on the bottom edge, or the power light.
- **START:** pauses and plays.
- **A:** starts the track again.
- **Left and right on the D-pad,** or the L and R shoulder buttons: the previous and next track.
- **The cartridge:** click it to take it out.

### The Genesis and the 32X

Genesis games play on the first-model Genesis in front of the TV. The game's case slides in beside it and opens from the right. The cartridge comes out of the case and down into the slot, and the light on the dome comes on. On **Put Away** it goes back into its case. The Master System uses the same case.

- **POWER:** the switch at the front left. **RESET:** the button in front of it, restarts the track.
- **The cartridge:** click it to take it out. Its label is the cartridge photo when there is one, otherwise the box art with the red GENESIS strip, the title across the top and SEGA along the foot.

32X games play on the same Genesis with the 32X plugged into its slot, as on the real one; the cartridge goes into the 32X's own slot on top (its flaps fold down), and its label carries the 32X logo. 32X boxes are drawn like the US ones: yellow with orange stripes, with the red 32X and GENESIS down the side. The TV's meters add the 32X's PWM channels to the Genesis's chips.

### The Virtual Boy

The Virtual Boy has no TV: it stands on its own stand, seen from behind (the side you look into), with the picture in both eyepieces in red on black as on the real one, the meters included. The Game Pak goes up into the slot under the front of the head. Click the head to switch it off and on, and the Game Pak to take it out. Its boxes are drawn like the Game Boy's, in black and red, with the VIRTUAL BOY logo. Switching it on shows the VIRTUAL BOY boot screen; title screens and screenshots show in its red at full brightness. To the left of the stand, on a two-pole stand and facing you, is an LCD monitor showing the same picture for anyone watching (its light is green while the Virtual Boy is on); the game's box stands to the right.

### The Game Gear

The Game Gear is a handheld, shown on its own with its colour screen. The cartridge goes into the slot at the top of the back, label to the back. Click the power switch on the top to switch it off and on, START to pause, 1 or 2 to start the track again, left or right on the D-pad to change track, and the cartridge to take it out.

### The DS and the 3DS

The DS (a white DS Lite) and the 3DS (a red New 3DS XL) lie open on the desk. The top screen shows the picture; the bottom (touch) screen shows the meters, or the box art when **Meters on the screen** is off. They start with "Nintendo" on white. The DS card goes into the slot at the back; the 3DS card into the slot at the front, on the left. Click the console to switch it off and on, and the card to take it out.

### The Saturn

The Saturn sits in front of the TV. Its game's tall jewel case lies beside it: the case slides in and opens, the lid of the Saturn opens, and the disc goes onto the spindle. The lid stays up while it plays so you can see the disc turn. POWER (left), OPEN (the long button in the middle) and RESET (right) are along the front of the top, as on the real one; the cartridge slot is at the back.

### The game's box

When you put a game in, its box comes in from the side and stays beside the console until you click **Put Away**:
- **NES:** the box lies beside the console; its top end opens, the cartridge slides out, turns, and goes into the console.
- **Super NES and Nintendo 64:** the flap on the right opens, the white tray slides out with the cartridge, and the cartridge goes into the console.
- **Game Boy, Game Boy Color, Game Boy Advance, Game Gear and Virtual Boy:** the box stands up, the top opens, the tray slides up out of it with the game, and the game goes in. Each has its own tray.
- **DS and 3DS:** the case slides in and opens from the right; the card comes out of its holder and goes in.
- **Saturn, PlayStation:** the jewel case slides in and opens like a CD case, and the disc goes in.

**Put Away** runs it backwards: the game comes out of the console, goes back into its box, the box closes and slides off toward the Shelves button. The view is a little wider while a box is out, so the box fits beside the console.

### Pictures in Edit info

Each picture (box front, back, spine, cartridge, disc, title screen, screenshot) can come from a file (**Choose…**, or dropped on its row) or from the web (**Web…**).

- **Web…** searches the web, or **ScreenScraper**, the **LaunchBox** games database, **TheGamesDB**, **The Cover Project** or **Games Database** (gamesdatabase.org) (the buttons at the top), for the game you're editing. ScreenScraper has the box front, back and spine, the whole box texture (a wrap), the cartridge or disc, title screen and screenshots for each region (and arcade games' flyers and marquees); the kind of picture for the slot you're filling comes first (the spine for Spine, say). It uses the same ScreenScraper account as the video search (Settings > Consoles), or none. The Cover Project's scans are mostly whole covers (back, spine and front in one): use one on the Wraparound / Tray card row, or Adjust… to take the part you want. The first time you use The Cover Project a small window may open with its "Verify you are human" box: tick it, and the window closes by itself; the app then remembers it. (Digi-Deck tells sites exactly which browser it is, so a check you've passed stays passed.) You can also paste a picture's address. Web results that have nothing to do with the game are left out.
- **Adjust…** opens over Edit info, with the picture in the shape it's used in and guides: drag it to move it, scroll or use the slider to zoom (the slider starts in the middle, so it zooms out as far as it zooms in), ⟲ ⟳ to turn it, **Fit** or **Fill**. Yellow lines mark the middle, the blue frame is the margin to keep words inside, and for a disc the red circles are its edge and hole. **Use** keeps what's in the frame. **Rotate** works as in the other players: the slider turns the picture any amount (−180° to 180°), ⟲ ⟳ turn it 0.1° a click (1° with Shift, held down to repeat), and ↺ 90° / ↻ 90° turn it a quarter. **Unwarp…** flattens a photo taken at an angle first.
- **Region:** a Japanese Saturn game is drawn in a CD jewel case, and a Japanese NES game plays on the **Famicom** (see below). This is found from its name or file; set it here if that's wrong.
- **Which pictures:** only the ones the game's media has. Disc games (PlayStation, PlayStation 2, Saturn, Sega CD, Dreamcast, GameCube) have no cartridge label, and their spine comes from the **Tray card** or **Wraparound cover** row; cartridge games have no disc. Each row shows a small copy of its picture.
- **Title logo:** the game's own logo (ScreenScraper's wheel or LaunchBox's clear logo, fetched by Get art). Boxes and labels Digi-Deck draws for games without scans use it in place of the typed title.
- **Cartridge label:** any picture can go here: a scan of the label, a photo of the whole cartridge (the label is found in it), or another picture. It's always fitted to the shape of that console's label (tall on the N64, wide on the Super NES) by trimming the edges, never stretched. Adjust… lets you choose exactly which part is used.

### Meters or pictures on the screen

**Meters on the screen**, under the track list, shows each sound channel's meter over the picture while it plays. Turn it off to see the game's title screen. After 15 seconds the TV moves on to gameplay: the game's screenshots in turn (up to six from Get art), each drifting and zooming slowly. If you give the game a video in Edit info (**Gameplay video**), the video plays instead, along with the music.

### CD audio (Red Book)

The CD consoles (Sega CD, Saturn, PlayStation, Dreamcast) often have music as ordinary CD audio tracks on the disc. Rip those to FLAC, MP3, WAV or OGG and put them with the game's rip: in the same archive or folder, in a folder of their own inside it ("Red-Book", "CD Audio"...), or in a folder beside it named for the same game ("Daytona USA (CD Audio)" next to "Daytona USA"). They can also stand alone, in a folder named for the console. They join the same game on the shelf - one entry - listed after its own music under **CD audio (Red Book)**, and the meters show CD-DA left and right while they play. A game can be CD audio only. FFmpeg plays them; their lengths and titles come from their tags.

### The Sega CD

The Sega CD Model 2 is now a full 3D model (from your model): the Genesis Model 2 sits on its steel tray on the left, right up against the CD unit on the right, its left side in line with the end of the base, at the real size (396 × 220 mm, from Sega's service manual), in the Genesis 2's own black plastic. Its lid covers nearly the whole top and closes flush, following the slope of the front: the SEGA CD logo at the back right, COMPACT disc on the left and the oval grip at the front right. It is hinged at the back and opens to about 75°. Under it, the disc clamp sits in a ring of ribs. In the well there's the turntable with its steel ring and hub, the laser's slot and lens behind it, the CAUTION / NEVER TOUCH THE LENS label in front, and the lid switch at the back right, all inside a raised lip round the opening. The ACCESS light is on the front slope, and OPEN is the button on the rounded front-right corner. Its games come in the long jewel case, which comes in beside it and opens like the Saturn's; the lid opens and stays open while the disc plays. The 32X is the Genesis Model 1's gloss black.

### The Famicom

NES games set to Japanese (Edit info > **Region**, or found from the name or file) play on the **Famicom**, the Japanese Family Computer, in its cream and red, with both controllers in their cradles. The cartridge is a Famicom cartridge (108 × 78 mm), its label on the front sticker; in Edit info the cartridge label's **Adjust…** frame is that sticker's shape (90.6 × 51.4 mm). The game's box is a Famicom box (142 × 98 × 22 mm): it opens at the end like the Super NES's, but with no tray - the cartridge slides out of the side and goes into the slot at the back of the top. POWER and RESET are the switches at the front; the EJECT lever in front of the slot pops the cartridge up. Changing the region while a game plays moves it to the other console.

### Playlists of game music

Under the track list (console and arcade alike), **Playlists** makes lists of single pieces from any games and systems. Play a track, then use **+ Add this track to…** (or pick **A new playlist…**). Choose a list to see it: **Play** plays it from the top (or click a piece to play from there), and each game is plugged in in turn - switching between the console and arcade players when the next piece needs the other. ▲ ▼ move a piece and ✕ takes it out. The lists are kept in game-playlists.json, which the library backup includes.

### Downloading game music

**Download music…** at the top of the console shelves finds music for every console. Pick the console, then the site, and press **Download** on a game: it goes into a folder for that console under your download folder (**Download folder…** changes it) and onto the shelves. (The arcade shelves have a **Download music…** of their own for NAOMI and Atomiswave games.)

| Site | Consoles | How it works |
| --- | --- | --- |
| **Modland** | All but GameCube and 3DS | Type part of a game's or a composer's name. Digits and Roman numerals both work (*final fantasy 7*) |
| **vgmrips.net** | NES, Game Boy, Virtual Boy, Genesis, 32X, Sega CD | Page through the games. The box above the list filters the page |
| **zophar.net** | All but Virtual Boy, 32X and Sega CD | The same. Only the emulated music files are taken (NSF, SPC, VGM, PSF and the like); the MP3 set only when a game has nothing else |
| **JoshW's archive** | All but Virtual Boy and 32X | Opens in a window of its own (below) |
| **SMS Power** | Master System, Game Gear | Opens in a window of its own |
| **Project 2612** | Genesis | Opens in a window of its own |
| **SNESmusic** | SNES | Opens in a window of its own |

- **Modland** has no search of its own, but it publishes a list of everything it has. Digi-Deck fetches that list once a month (about 6 MB) and searches it on your computer. **Refresh the list** gets today's.
- **Sites in a window of their own:** look round the site as you would in a browser and click a game's download. Digi-Deck catches it, puts it on the right shelf and says so along the foot of the window. The window stays open for the next one. JoshW's archive asks automatic programs to stay out, so there Digi-Deck only shows you the site: you do the finding and clicking.
- **Several at once:** press **Download** on as many games as you like. They're fetched one at a time, and the line under the list says how far the current one is.
- **All of a console's games:** vgmrips keeps some consoles in more than one list. The NES pages go on into the Famicom and Famicom Disk System ones, the Game Boy pages into the Game Boy Color ones, and the Mega Drive pages into the Genesis ones, so keep pressing **Next** to see everything.
- **Site checks:** vgmrips checks every visitor's browser for a second or two. That passes by itself. If a site ever wants a person to answer ("Verify you are human"), Digi-Deck opens its page in a window for you to answer, and carries on from there. Digi-Deck never answers for you.

### Edit info while it plays

**✎ Edit info** under the game's name in the side panel (console and arcade players) opens the same Edit info as on the shelves. Saving updates the game in the player at once: its name, the TV picture, the cartridge label and the box (or the arcade board and marquee).

### Cartridge colour
 **Metallic** colours (gold, silver, bronze, copper, rose gold, gunmetal, blue, red, green, purple) shine like metal; **Another colour…** has a **metallic** box as well.
Games on cartridge consoles have **Cartridge colour** in Edit info: as the console's own, one of the usual colours (grey, black, gold, red, blue, clear, smoke and more), or **Another colour…** with any colour and a **see-through** box.

### Gameplay videos from the web

**Where clips are kept:** every gameplay clip, downloaded or chosen from your computer, is copied into Digi-Deck's own data, in `consoles/videos` (named by the game's id). Digi-Deck always finds it there, even if the original is moved or deleted. A downloaded clip's temporary copy is cleaned up, and clips from older versions are moved into this folder the first time the library opens.

**Get videos…** at the top of the console shelves gets a gameplay video for every game that doesn't have one. (Pictures have their own button, **Get art…**. The two can run at the same time.)
- **ScreenScraper** is asked first, one game at a time. It keeps most videos in two versions, and Digi-Deck takes whichever file is smaller.
- **YouTube** is next, for games ScreenScraper doesn't have. Digi-Deck takes one minute from a play-through, starting past the logos and menus, in the smallest 240-line version (about the size of the consoles' own picture) and without sound, which the TV doesn't play anyway. The video's title has to name both the game and the console, so a sequel, another console's version, a review or a soundtrack isn't picked by mistake. Untick the box to use ScreenScraper only.
- Videos you chose yourself stay, and a game you took the video off is left without one.
- You can close the window while it works: the top of the shelves shows how far it is, and opening **Get videos…** again shows the details. It keeps the computer awake until it's done. **Stop** ends it at any time, and **Start** later goes on with what's missing. If ScreenScraper says you've used your lookups for the day, it stops there too: start it again the next day.
- At the end it lists the games nothing was found for. **Find…** beside each one opens the search below, so you can choose one yourself.
- It always leaves at least 500 MB free on the drive.

**Web…** on the Gameplay video row searches for clips for one game:
- **ScreenScraper** (screenscraper.fr), the game-video site, first. Your free screenscraper.fr account goes in **Settings > Consoles - gameplay videos**. It's optional, but gives more downloads a day and keeps working when the site is busy ("API closed for non-registered members"). It's the same account RetroDECK, LaunchBox and Skraper use. Digi-Deck uses its own developer key, so you don't need one. (EmuMovies is switched off for now: its FTP downloads need more than a normal member's login.)
- The **Internet Archive**'s films (they download straight away).
- **YouTube** and other sites, through DuckDuckGo. These download with **yt-dlp**, which is built into Digi-Deck and keeps itself up to date (it checks once a week). If it is missing, it is downloaded from yt-dlp's GitHub the first time you use a YouTube clip. Digi-Deck's own FFmpeg joins the picture and sound. Only the first 10 minutes of a YouTube clip are kept. Settings > Consoles can point at another copy of yt-dlp.

**Only one site:** the buttons above the search box (**All, ScreenScraper, YouTube, Internet Archive**, and **Arcade Database** for arcade games) limit the search to one source. Digi-Deck remembers the last one you picked.

**Download progress:** once you click **Use**, a bar shows the download: the step (finding the clip, downloading, converting to MP4, putting picture and sound together), the percent, the size, the speed and the time left. Stripes mean the size isn't known yet.

**Test login:** **Test the ScreenScraper login** in Settings > Consoles uses what is in the boxes right now. It checks the developer key first, then your account, and reports who you are logged in as and how many of today's lookups you've used, or which of the two ScreenScraper turned down and why. Use your screenscraper.fr **user name**, not your email address.

**ScreenScraper key (for whoever builds Digi-Deck):** ScreenScraper's API needs a developer key for each app, and gives one free to the app's developer. Ask on the screenscraper.fr forum for API credentials for "DigiDeck". Every app has to use its own key; borrowing another app's is against ScreenScraper's rules. Put the ID and password in `src/main/ss-dev.local.json` like this: `{"devid": "…", "devpassword": "…"}`. Git ignores that file, so the key stays out of a public repository. Or put them in `src/main/ss-dev.json`. Then build Digi-Deck. From then on its users only type their ordinary ScreenScraper account, or nothing at all. Until a key is in, Settings shows a ⚠ note and the search skips ScreenScraper. Someone with their own key can type it under **Your own developer key**.

The logins are kept in Digi-Deck's settings file on your computer and are sent only to those sites.

### Wraparound covers and tray cards

In Edit info, games in DVD cases, DS and 3DS cases and Sega cases (GameCube, PS2, DS, 3DS, Genesis, Master System, 32X) have a **Wraparound cover** row: one picture of the back, the spine and the front side by side, which is cut into the three. CD games (PlayStation, Dreamcast, Sega CD, Saturn) have a **Tray card** row: the card behind the CD tray (a spine, the back, a spine), cut into the back and the spine. The row's own **Adjust…** shows the whole picture: drag the yellow lines onto the edges of the spine and trim the top or bottom, and the parts are cut again. **Adjust…** on each part fine-tunes it; a cartridge label's Adjust… is framed to the label's shape on that console.

### Rescan library

On the console shelves, **Rescan library** looks at your music again after files change: new sets in your folders are added, every set on the shelf has its tracks, names and console read again (sets added a file at a time too), and sets whose files have gone are taken off. Your pictures and edits are kept.

### The TV
 The app's **theme** colours the TV (only the TV: the consoles keep their own colours); the Original theme leaves it as it is.
**TV**, under the track list, picks the set: a late-'90s Panasonic (drawn from a 3D model, with its POWER button and standby light), a mid-'90s Sony Trinitron, the Simpsons TV (purple, with a cable box and rabbit ears on top; its upper knob is the power switch), or the School TV: an old set on a school AV cart, with the console on the cart's middle shelf where the VCR would be (its red dial is the power switch) and the game's box or case standing on the bottom shelf, its cover facing you. On the School TV everything is at its real size against the cart: a Super NES is about a quarter of the cart's width, and the boxes and cases are their real sizes too. When a game goes in, a cartridge box opens where it stands and the cartridge goes up to the console; a disc case tips back onto the shelf, opens and gives up its disc, then stands up again when the disc comes back. More sets are in the same menu: **Royal Star (1950s)**, **Radiation King**, **1980s Wood-Grain TV**, **Red Retro TV**, **Grandma's TV**, **Sony PVM-14L2** and **Old TV/VCR**, each with its own power switch (a knob, dial or button on the set). Two more, **BioShock 2 TV** and **New Vegas TV**, are made from models from those games (they belong to the games' publishers). On these sets the console is sized by the screen, so a small-screened set gets a smaller console, and it never covers the screen. On every set the picture fills the whole screen (a picture that's a different shape from the tube loses a little off its edges rather than showing bars). Each shows the game's title screen (or a gameplay screenshot, or its box when there's neither) at the console's own resolution, scanned out the way the tube did it: scanlines, the Trinitron's vertical phosphor stripes, the tube curved left to right but flat top to bottom, and the two thin damper wires across the picture that every Trinitron has. With no game in, it shows snow on channel 3.

- **On-screen text:** changing track shows VIDEO 1 and the track in the TV's green lettering, and moving the volume brings up its volume bar.
- **POWER:** click the switch below the screen to turn the set off. The picture folds to a line and a dot, the red standby light comes on and the sound goes quiet, since the sound comes out of the TV.
- **Pictures:** title screens and screenshots come from the LaunchBox database with the box art. **Get art…** fetches them for games that already have boxes too. You can also set your own in **Edit info** (Title screen (TV), Screenshot (TV)).

### Playing

**Play** on a game's card (or click any track in its list) plays it. The track list sits on the left; the transport bar, Next and Previous work as in the other players, and when a track ends the next one starts. **Put Away** takes the game out and puts it back in its case. The last game played is put back when you open the Console player again.

Each format plays through the emulator made for it, built into Digi-Deck (nothing to install):

| Files | Engine |
|---|---|
| NSF, NSFe, SPC, GBS | Game_Music_Emu |
| VGM, VGZ (every chip, the Game Boy's included), S98, DRO, GYM | libvgm |
| PSF, PSF2 | Audio Overload SDK (no BIOS needed) |
| SSF, DSF | Highly Theoretical |
| USF | lazyusf2 |
| GSF | viogsf (VBA-M) |
| 2SF | vio2sf (DeSmuME) |
| NCSF (DS sequenced music) | SSEQPlayer (in_xsf) |
| DSP, HPS, ADP, AST, BCSTM, BFSTM, ADS, SS2, VPK, XA, VAG, ADX, AHX… | vgmstream (with mpg123 for MPEG streams) |

Music sorted into a folder per console goes on that console's shelf: the folder's name decides (NES, SNES, N64, Gameboy, Game Boy Color, GBA, DS, 3DS, GameCube, MasterSystem, GameGear, Genesis or Mega Drive, 32X, Virtual Boy (VB), Saturn, Dreamcast, PS1 or PSX, PS2).

While a track plays, the TV (or a handheld's own screen) shows the console's sound chips with a meter for each voice.

In Edit info, every picture can come from a file (Choose…, or drop it on the row) or from the web. Web… searches for it with one click to use a result, or takes a pasted web address; a picture dragged from a web page can be dropped on the row too.

A track plays for the length in its tags, then its fade. NSF and GBS sets that come with a .m3u per track (as zophar's do) take the track names, lengths and order from those, and leave out the tracks they don't list. Tracks with no length at all play for 2½ minutes and fade over 8 seconds. A VGM that loops plays its loop twice, then fades over 8 seconds. Streamed tracks play through their loop twice and fade. MiniPSF-style sets need their library file (.psflib, .usflib, .gsflib, .2sflib and so on) in the same folder or archive. SNSF (Super NES PSF) can't be played yet; use SPC sets.

### Adding game music

**Add music…** and **Add folder…** (on the shelves, or in the top bar) take:

| Console | Files |
|---|---|
| NES | NSF, NSFe (every track in one file) |
| Super NES | SPC (one per track; sets are often .rsn, which is RAR) |
| Genesis, 32X, Master System, Game Gear, Virtual Boy | VGM, VGZ (the chips and the tags tell which: the 32X's PWM, the Virtual Boy's VSU) |
| Game Boy | GBS, VGM |
| PlayStation, PlayStation 2 | PSF / MiniPSF, PSF2 / MiniPSF2 (and PS2 streamed audio) |
| Saturn | SSF |
| Dreamcast | DSF, and its streams (ADX, AHX) |
| Nintendo 64, Game Boy Advance, DS | USF, GSF, 2SF, NCSF |
| GameCube, 3DS | Streamed audio (DSP, HPS, ADP, AST; BCSTM, BFSTM) |

Files can be loose, in folders, or in **.zip, .rar (.rsn) and .7z** archives. One archive, or one folder of track files, is one game. Each game is named from its own tags (the game title in the PSF, SPC, NSF, GBS or VGM tags), falling back to the archive or folder name. The tracks keep their titles and lengths from the tags. **Rescan** looks through the folders you added again.

### Get art…: box art and the other pictures

**Get art…** at the top of the console shelves finds the pictures your games don't have yet: the box front, back and spine, the cartridge or disc, the title screen, a screenshot and the title logo.
- It looks every game up on **ScreenScraper** first (by its name on its console), then in the **LaunchBox Games Database** for any picture ScreenScraper didn't have. US releases come first (Japanese first for a game marked Japanese).
- You can close the window while it works: the top of the shelves shows how far it is, and new boxes appear on the shelves as they come. **Stop** ends it at any time, and **Start** later goes on with what's missing. What neither site had isn't looked for again for a month, unless you tick **Look again**.
- At the end it lists the games it found no box for. **Edit info** beside each one opens that game, so you can check its name or choose a picture yourself.
- ScreenScraper uses your account from Settings > Consoles if you've set one (more lookups a day). If its lookups for the day run out, or the site is busy or closed, LaunchBox does the rest of the run and the message says why.
- The first time, the whole LaunchBox database is downloaded (Metadata.zip, a large file) and indexed. It's refreshed after a month. If LaunchBox can't be reached, you can choose a Metadata.zip you downloaded yourself.
- A game's **Find box art** button looks up just that one, all of its pictures again.

Digi-Deck remembers where each picture came from, so when a game is later matched to a different entry (after you fix its name, say), only that site's pictures are replaced.

Pictures you set by hand in **Edit info** are never replaced. Edit info also changes a game's name (which is what's looked up and what goes on the spine), year, publisher and console.
