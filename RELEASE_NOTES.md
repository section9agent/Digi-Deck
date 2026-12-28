## Digi-Deck 0.1.0

A media player that plays your music on a **vinyl turntable**, a **CD player** or a **cassette deck**.

### Highlights
- **Mode picker** on launch; switch between Vinyl / CD / Cassette at any time (playback position carries over)
- **Vinyl** - 33⅓ rpm 12" records with one groove band per song, sized to the song's length; sides A/B taken from Discogs (or split by time); tonearm tracks the playing song; animated record flip between sides; single songs become 7" 45 rpm records with the adapter
- **CD** - clear-lid top loader, 5" disc (3" for singles) starting at 500 rpm and slowing to 200 rpm by the end; Compact Disc Digital Audio badge
- **Cassette** - full-view deck window, tape moves between reels with realistic speed changes, cassette lifts out and flips between sides
- **Library** - record-shelf view with front covers; each mode has its **own separate database** (vinyl.db, cd.db, cassette.db) so nothing is downloaded twice
- **Playlists** - m3u/m3u8, pls, xspf, wpl, zpl, asx, b4s, cue, jspf, mpcpl, or any folder (drag & drop works)
- **Art & metadata** - MusicBrainz + Cover Art Archive, Discogs, TheAudioDB, fanart.tv, iTunes, Deezer, plus images next to your music and embedded tag art
- **Editing** - edit every field, replace any of the five art slots, and pick the exact Discogs / MusicBrainz release when the wrong one is found

### Notes
- Discogs search needs a free personal access token (Settings). Everything else works without keys.
- Builds are unsigned: macOS users may need to right-click → Open; Windows may show SmartScreen.

## Visual & format update
- Vinyl: draggable/clickable tonearm (drop it anywhere on the record to seek, lift it off the record to stop); picture-disc option with grooves drawn over the art; selectable record colour; 12" and 7" records styled after real pressings; yellow 45 adapter; Technics-style deck; record always spins clockwise, also after a flip.
- 7" rules: 10 min per side max, grooves start at the outer edge and are not filled if shorter, max 2 songs, two songs = one per side.
- Release type (album / single / maxi single, up to 6 tracks) saved per database.
- CD: portable hi-fi player look, large LCD, volume rocker, CDDA logo, 3" disc when running time is 22 min or less.
- Cassette: hi-fi deck look, opaque/clear/smoke shells in any colour, partial tape load for singles with the Cassette Single sticker.
- Editors show only the artwork slots that apply (vinyl: no J-card; CD: front, back, disc label).
- New app icon.

## Realism pass
- Tonearm redrawn after the SL-1200 style arm: silver bowl base, gimbal yoke, counterweight, anti-skate dial, knurled collar, angled headshell with finger lift.
- 45 adapter is cut from the reference photo (transparent slots show the record through it).
- Cassette redrawn after the reference shell: dark case, cream label with stripes and writing lines, side tile, cream hubs, tape-view window that follows the real tape amount, bottom recess with holes and screws.
- CD player: lid removed, disc visible in the open well.
- Gaps between songs are subtler; a lead-out groove, locked groove and run-out area follow the last song.
- New "Clear" button unloads the current playlist; library has Select / Remove selected / Clear shelf.

## Library folder + per-format art
- Media library folder scan (Settings or shelf button), automatic on startup if enabled, with progress and cancel.
- Online lookups and art are now format-specific; the editor's art search lists art from the matching release first.

## Tonearm, reels, tape thickness, live meters
- Tonearm rebuilt after the SL-1200MK2 photos with the Ortofon-style blue-stylus headshell/cartridge (assets/cartridge.png); strobe dot removed.
- Cassette reels redrawn as real reels (12-hole flange, six drive teeth); tape packs have a wound-tape gradient.
- The cassette now has real thickness (edge faces, translateZ front/back) and tilts while flipping.
- Cassette VU meters follow the audio actually playing (Web Audio analyser, dB scale, peak hold). Local files are served through a `ddmedia://` protocol with CORS so the analyser works; falls back to file:// with simulated meters if that fails.

## About, donations, auto-update
- New Help menu: About Digi-Deck (credits, open-source licences, donate button), Check for Updates, and a switch to turn automatic updates off (also in Settings).
- Automatic updates from GitHub Releases for the installer build; the portable build offers the download page.
- Installer and portable files now have distinct names (`Digi-Deck-Setup-x.y.z.exe`, `Digi-Deck-x.y.z-portable.exe`).

## Cassette deck, multi-record vinyl, turntable buttons
- Cassette and tape deck are rebuilt layer-for-layer from the supplied PSDs (black, white and clear shells). Two deck faces: normal, and Cassette Single (used automatically for singles). The LCD meters, counter and keys are live overlays on the deck art.
- Vinyl releases can hold more than two sides: 1–4 records (sides A–H). Choose "Records in this release" in Edit info; each side gets its own label slot (and picture disc slot), stored in the database. Auto-split divides tracks by duration. Flip turns the record over; for sets the button becomes NEXT RECORD and swaps in the next disc.
- 7" records spin at 45 rpm and the 45 button lights.
- Turntable buttons are deeper, with bevels, travel when pressed, and lit faces.

## Fixes
- Cassette: tape amount is visible in the centre window (dark tape against a pale window backing, as in the supplied art) and the tape packs now rotate with the reels.
- Vinyl: dropping the tonearm on the record now plays from that spot (local audio is served with proper byte-range support, so seeking works).
- Releases with 1–2 tracks default to a single: 7" 45 rpm (one song per side), 3" CD, cassette single. Pick "Album" in Edit info to override.

## Capacity, sound effects, generic labels, settings
- Capacity limits: vinyl 25 min/side (override per release in Edit info), cassette 90 min/tape (45 per side), CD 80 min/disc. Longer playlists split automatically into more records, tapes or discs, each with its own label slot in Edit info; multi-disc CD albums use the same mechanism (DISC headers in the playlist, disc swap on the player).
- Cassette tape sound: saturation, head bump, softened highs, wow & flutter and a touch of hiss. Switch off in Settings.
- Vinyl sound: steady surface crackle, needle-drop thump at the start (with the needle travelling over a lead-in groove), run-out and lock-groove at the end of each side followed by an automatic flip; after the last side the needle stays in the lock groove until you press Stop. Switch off in Settings.
- CD: the moving laser under the disc is gone.
- Main menu uses realistic vinyl, CD and cassette pictures.
- Settings: "Always open in full screen" (global), tape sound, vinyl sound.
- Generic labels drawn from the supplied PSDs for 12" and 7" vinyl, 5" and 3" CD and cassette. {Artist} becomes "Various Artists" for mixed playlists. Text stays inside the label: OCR-A on vinyl, Sharpie look on CDs, thin marker on cassettes.
- Fix: right cassette reel teeth no longer doubled.

- Fix: cassette no longer vanishes or shows a mirrored label on sides A/C/E/G (the tape is drawn flat when at rest; 3D only while turning).
- New: CHANGE TAPE (cassette) and CHANGE DISC (CD) buttons for multi-tape/multi-disc releases; cassette FLIP now turns the current tape over.

## Real sound samples, run-out animation, niche formats
- Sound effects now use recorded samples (assets/sfx): the needle drop plays in full before the first song of a side (needle lowers onto the lead-in meanwhile); vinyl crackle drifts quietly at random under the music; the lead-out loop plays ~3 s at the end of a side before it flips, and loops until Stop after the last side.
- Cassette: ~5 s of tape hiss (reels turning) at the start of a side, then it drops very low under the music and comes back up for ~5 s at the end of a side before the flip.
- One "Sound effects" toggle in Settings (replaces the two separate options); it also controls the tape saturation.
- Vinyl: a full side now ends ~1/4" from the label; at the end of a side the needle spirals inward faster and faster into the locked groove beside the label.
- Main menu: greyed-out "Niche formats" (DAT, Microcassette, Reel to Reel, MiniDisc). DAT and MiniDisc logos are saved in assets/logos for when those players are built.

## Fixes
- Cassette: tape saturation toned right down (it was overdriving the music) and a safety limiter added so effects can never clip the output.
- Cassette: playlists and folders of loose songs now fill side A up to 45 min, then B, then the next tape (a 90-min tape), instead of splitting evenly.
- Vinyl: side width now reflects the side's length against the 25-minute limit (or the album's own minutes-per-side), so a short side ends well before the dead wax. A full side still ends 1/4" from the label.
- Cassette: saturation now has real headroom (the head-bump boost was pushing loud masters past full scale into the shaper, which clipped); full-volume playback should stay clean.
- Vinyl: START/STOP now truly toggles - it stops the record at any point (playing, lead-in, run-out or locked groove) and starts it when stopped.

## Library shelves
- Uniform thumbnails: every cover on a shelf has the same footprint (art is cropped to the jacket shape), sized from real dimensions.
- Vinyl: separate shelves for 12" records and 7" records, jackets facing front, 7" drawn at 7/12 the size of a 12".
- CD: cases stand spine-out (3/8" spine on a 4 7/8" case); separate shelf for 3" CDs (3 3/8" spine). Spines are coloured from the cover and carry artist and title; hover pulls out a larger, readable copy.
- Clicking an item opens a bigger preview (front/back, jewel-case frame for CDs) with Play, Edit info, Remove and Close.
- Fix: CSS custom properties passed through the element helper (--w etc.) were never applied.
- Cassette shelf: cases stand spine-out (standard 5/8 in spine on a 4 1/4 in case; singles 1/2 in on 4 in), hover pulls out a readable spine, separate "Cassette singles" shelf (maxi singles share the standard shelf). Preview shows a flat case with spine strip.

## Wrap-around artwork
- CD: the image in the "Back" slot is a tray card (Spine | Back | Spine). The shelf spine is cut from its edge strip (white fold lines are detected automatically); the preview "Show back" shows just the centre panel.
- Cassette: the "J-card" slot is a full J-card (Back flap | Spine | Cover). The shelf spine and the cover are cut from the right places so they line up; previews keep the card's own aspect ratio, with "Show full J-card" to see the whole thing. The redundant cassette "Back" slot is removed from Edit info.
- Handwriting fonts for tape-style labels (cassette now; DAT, microcassette, reel to reel, MiniDisc later): Segoe Print (Windows system font) with Desyrel (bundled) as fallback.

## Microcassette update
- **New Microcassette player** (Micro mode): Sanyo-style deck with a door that opens to let the tape slide out of the top; tape runs right to left at 15/16 in/s; flip and change-tape animations; EJECT button; live LED peak meters; mechanical counter.
- Own database (`micro.db`), own shelf (½ x 2 3/16 in cases, J-card spines), generic label and J-card art from the supplied layouts, MC-60 tapes (30 min per side).
- Lo-fi audio chain: 135 Hz high-pass, 6.5 kHz low-pass, +3 dB presence bell at 2 kHz, 10:1 fast-attack ALC compressor, and tape saturation from a ChowTapeModel-derived hysteresis processor. Slightly louder tape hiss than the cassette (start/end swell at half the first level).
- Wow and flutter removed from all tape players.
- About: added "Name & Logo by Tylor Hornbeck".
- **Licensing:** the bundled ChowTapeModel port is GPLv3, so Digi-Deck is now GPLv3 (see THIRD_PARTY_NOTICES.md).

## Microcassette art pass
- Tape redrawn from the supplied shell composite (true shell outline with the top notch, bottom slots and centre hole, larger reel windows, new hub/pack/label placement); black, white and clear shells are made from it, other colours tint the white shell. The tape keeps its 3D thickness for flips.
- Deck front and door use the edited artwork (assets/micro/deck-front.png, door.png).

## Tape update
- Cassette and microcassette reels stop immediately on STOP.
- Cassette hubs are see-through with black drive spindles inside; microcassette window has a soft backlight so the tape packs show.
- Microcassette shelf: albums with no J-card use the generic microcassette J-card.
- Cassette: tapes with no album information get a random generic J-card and random generic side labels (from assets/generics/cassette/{jcards,labels} or the "Cassette Generics" folder), saved in the database.

## Library & editor update
- **Image adjuster** (with a label guide that darkens what will not show: disc + spindle hole for vinyl/CD, real label outline for cassette/microcassette) – every album-info editor (vinyl, CD, cassette, microcassette) now has an **Adjust…** button under each image slot: drag to move, scroll/slider to zoom, arrow keys to nudge, choose a frame shape. The adjusted image is saved as its own file and stored in that database slot.
- **J-card adjust** – for J-cards the adjuster only lines up the spine + cover used on the shelf (stored as a small setting, `jcard_adj`); the full J-card image is kept untouched for "show full image" and the art viewer.
- **Metallic colours** – Gold, Silver, Bronze and Copper added to the vinyl record colours and the cassette/microcassette shell colours (all editors). Vinyl gets a metallic sheen.
- **Edit info from the library** no longer opens the album or starts playing it.
- **Unidentified playlists** – playlists/folders with no album info are no longer filed automatically. When one is cleared or replaced you're asked *Save / Don't save / Cancel* (with "remember my choice"). Settings → General: Ask / Always save / Never save.
- **Microcassette pre-built database** – `assets/micro/prebuilt/albums.json` (from Microcassettes_images.xlsx) + the images you copy into that folder are imported into the microcassette library automatically; missing images are picked up on a later run and edits are never overwritten.

## Reel to reel deck, premade database options
- **New Reel mode** (own `reel.db`): a Digi-Deck RD-7 style open-reel deck. 7" reel goes onto the left spindle, tape feeds through the path onto the empty take-up reel on the right. Tape at 7½ ips, instant stop, only audio effect is tape warmth (no hiss). Same multi-reel, flip and change-reel behaviour as the other tapes.
- **Generic reel** (1,800 ft, 48 min a side) and **retail reel** (1,200 ft, 32 min a side); choose per album in Edit info. This sets the tape pack size and how sides are split. Albums with release info default to retail, playlists to generic.
- **Reel shelf**: boxes stand spine-out. Cover, Spine, Back of box, Label A/B (more for multi-reel). No J-card, no wrap.
- **Microcassette spreadsheet** now imports the Color column.
- **Build** writes `missing-images.txt` listing prebuilt images not found.
- **Installer** has an option not to install the premade microcassette database.
- **Reel flip**: going to side B, D, F... the full reel is lifted off, turned over and set on the left spindle while the empty album reel turns to its other side and moves to the right; the tape is threaded again. Changing to the next reel still rewinds and loads a fresh one.

## Reel deck art, meters, tape path; adjustment export
- Reel deck uses your edited deck-front.png (assets/reel/deck-front.png, meters removed from the image and drawn live) and the reel size from your PSD (3½" flange = 298 units on a 2000-unit deck).
- VU meters lie on their sides: left turned to the left, right to the right.
- Tape leaves the edge of the pack on the supply reel and lands on the edge of the pack on the take-up reel, following both as they empty / fill.
- Settings > General > "Export microcassette adjustments...": writes albums.json (with each album's shelf spine/cover adjustment and colour), adjusted-images/ (adjusted J-cards and labels under their supplied file names) and adjustments.json to a folder. Copy them into assets/micro/prebuilt and build. The importer now applies `jcard_adj` from albums.json.
- Prebuilt albums.json regenerated from the corrected spreadsheet.
- Shelf: pop-up zoom on the top shelf is now the same size as on the lower shelves (it shifts down instead of shrinking).

## Reel deck: your meters, capstans, idler wheels, tape layering
- VU meters use your faces (assets/reel/vu-left.png, vu-right.png - the baked needles were removed and the left red zone restored) with a live needle pivoting at the outer edge and sweeping up and down the scale, like the Pioneer reference photos.
- Idler wheels turn clockwise and the two capstans (new, from your PSD) turn anticlockwise while tape runs; a small mark on each capstan shows the turning.
- The tape is drawn above the deck and below the reels, so it passes behind the flanges and shows through the clear left reel and the cut-outs in the take-up reel.
- Reel deck: meters, counter and wheels are shown (needles resting) before anything is loaded; the black wells now hold reel tables - a machined platter with the three-prong drive hub, turning with the reel.

### Adjuster, CD case, reel colours and thickness
- **Image adjuster**: nudge buttons for zoom and a new **rotate** control (same nudge); labels open zoomed and centred on the visible (mask) part of the guide
- **CD**: the library preview uses the new jewel-case art (cover sits in the marked square, overlay on top without dimming it); the tray card wraps the shelf spine again, and the adjuster shows the spine | back | spine layout
- **Reel to reel**: pick a reel colour; optional **full reel label**; labels are cropped to the label shape; no side-B label when that slot is empty; reels have real thickness when turned over (two flanges, hollow down to the hub, tape pack visible)
- **Colours**: black is properly black; new **tan** for cassettes and reels
- **Microcassette**: removed the square rim that showed around the shell; the pre-made database now matches any edition of an album (deluxe, special, anniversary, remaster...); album list rebuilt from the updated spreadsheet
- **Release URL / ID**: images from the release fill empty (generic) slots and never replace artwork you already set

### Library animations (vinyl first)
- **Play from the library**: the jacket comes forward to full size, the record slides out (12" from the right, 7" from the top), and is carried to the turntable. 12" jackets have their 4 mm thickness; 7" sleeves are paper-thin
- **Clear after Stop** (albums that are in the library): the record lifts off, slides back into its jacket, and the jacket leaves toward the Library button
- Click anywhere (or Esc) to skip an animation; Settings → General has a switch to turn them off
- Fixed: the spindle no longer shows on top of the record while it flips

### New look: brushed metal & blue
- The whole interface is now steel-blue with brushed-metal bars; the shelves are brushed steel instead of wood
- Toolbar, transport, library and dialog buttons are raised metal keys that press down when clicked; selected and main buttons glow blue

### CD player face-lift
- New portable look modelled on the late-90s flat Discmans: gloss-black top with the disc in a round smoked well, brushed-silver control strip that dips around the disc (still no lid)
- Big round STOP key, half-moon key cluster (previous / volume − / volume + / next around a domed play-pause key), same green LCD
- The old library key is now an **EJECT** key that puts in the next disc; it only appears on multi-disc albums and replaces the floating CHANGE DISC button

### Library animations: CD
- **Play from the library**: the jewel case comes forward, the lid swings open on its hinge (booklet on the left, disc on the tray on the right), the disc is lifted off the hub and floats up while the case closes and drops away, then it settles into the player (about 5 s)
- **Clear after Stop**: the disc lifts out of the player, the open case comes up under it, the disc goes back on the hub, the lid closes and the case leaves toward the Library button (about 4 s)
- **3" CDs** come in a sleeve (no case overlay): the disc slides out of the top and back in

### Library animations: cassette
- **Play from the library**: the case comes forward upright (portrait) showing its J-card cover, turns over to the back (tape and back flap), is turned on its side, the pocket tips open on its hinge, the tape is lifted out standing up, the case closes and drops away, and the tape drops into the deck (about 5 s)
- **Clear after Stop**: the tape lifts out of the deck, the open case comes up under it, the tape is lowered back into the pocket, the pocket closes, the case turns back to its J-card and leaves toward the Library button (about 4 s)
- The J-card wraps the case: cover on the front, spine on the hinge edge, back flap on the back (the flap and the tape stay put when the pocket tips open; then the tape slides out from under the flap) - a short flap is a strip along the spine edge, a full-back J-card covers the whole back
- Case and tape are their real sizes (case 109 × 70 × 17 mm, tape 100 × 64 × 12 mm) and in your tape's shell colour

### Library animations: microcassette and reel to reel
- **Microcassette**: same as the cassette with the microcassette case (2 3/16 × 1 1/2 × 1/2 in) and tape; the tape is handed to the deck above its open compartment and the deck slides it in and closes the door (and the reverse when putting it away)
- **Reel to reel**: the square box comes forward, the lid opens to the left, the reel is lifted out of the right half and set on the left spindle, then threaded. Putting it away: the slack is wound up, the tape comes off the guides, the reel is lifted off and lowered into the box, the lid closes and the box goes back to the library
- Fixed: on the cassette and microcassette the tape could still show in the deck while it was being carried away
- How the animations work is written up in docs/library-animations.md
- Reel box: now the shelf's 7.5 in square × 0.85 in deep, with a full-depth lid whose flaps close over the top, right and bottom of the tray (spine on the hinge side); seen at more of an angle so the depth shows
- Microcassette: removed the square box that showed around the tape while it came out of / went into its case

### More realistic record grooves
- Raised, glossy bead round the edge; a smooth landing band, then the **lead-in groove spirals in** (about two turns) to the first song - that's also where the needle is dropped now
- Songs have a fine, even groove texture whose sheen follows a loudness-like curve (quiet starts and ends, light and dark rings through the song) instead of evenly spaced lines
- Between songs: a glossy band with the groove crossing it in one turn
- **Lead-out**: a glossy run-out area with the groove spiralling inward in ever wider turns to the **locked groove**, then the dead wax with a hand-etched matrix number and the raised ring that guards the label
- Grooves: the lead-in, between-song and lead-out spirals now wind the right way (inward anticlockwise across a record that turns clockwise); the lead-in has as many turns as the record makes while the needle crosses it, and the needle is set down at its outer end

## MiniDisc player
- **New MiniDisc mode** (own `md.db`, on the main menu and the MD button): a clear-window portable with a stick remote (LCD, play/pause, prev/next, stop, volume). The disc slides in from the bottom, then its slider opens; the disc spins at 900 rpm at the start, slowing to 400 rpm toward the edge. 80 minutes a disc; longer playlists and multi-disc albums are split like CDs, and the remote's **EJECT** key (multi-disc only) puts in the next disc.
- **Disc styles** (Edit info → Disc): **retail** (black shell, printed label), **LED printed** (the picture covers the whole disc, slider included; see-through parts show the disc spinning), **standard** recordable (clear shell, paper sticker; with no label picture it gets the plain sticker with the title, artist and songs handwritten). Playlists default to standard.
- **Cases** (Edit info → Case): **retail** (3 1/3 × 4 5/16 × 5/8 in, tray card wraps it like a CD) or **slim** (2 13/16 × 3 1/8 × 5/16 in, J-card wraps it like a cassette). Artwork slots: Cover, Tray card, J-card, Disc label(s).
- **Shelf**: retail cases and slim cases on their own shelves, spines out; the preview shows the cover in the retail case.
- All MiniDisc artwork is in `assets/md` (see its README) and can be edited.
- MiniDisc: the official MiniDisc logo is used on the discs (moulded into the retail shell, printed on the recordable) and on the shelf spines
- MiniDisc adjuster: label guides now match the disc style (retail label, standard sticker, or the whole disc for LED printed with the slider outlined); the J-card guide uses the slim-case layout and the cover shape matches the case
- MiniDisc: the slider starts opening while the disc is still sliding in (as soon as half of it is in the window) and closes as it starts sliding out - one motion

### Library animations: MiniDisc
- **Retail case** works like the CD jewel case: it comes forward, the lid swings open to the left, the disc is lifted out of the tray and carried down to the bottom of the player, which slides it in and opens its slider. Putting it back: the player slides the disc out of the bottom, it is lowered back into the open case and the lid closes.
- **Slim case** works like the cassette case: the J-card wraps round it, the clear pocket tips open, the disc slides out from under the flap, turns upright and goes into the bottom of the player - and the reverse when putting it away.
- The disc keeps its 3/16 in thickness in the case.
- Vinyl: in the lead-in and the lead-out the needle now rides in the drawn groove, turn by turn, as the record spins; the platter is kept in step so the needle reaches the first song exactly as the music starts (12" and 7"), and the lead-out groove starts right where the last song ends
- MiniDisc slim case: the disc sits in the case the right way round (seen from the pocket side, slider on the left) and turns over to its label side on its way to the player (and back over again when it goes back in)
- Vinyl 12": the edge, lead-in and first song now follow your layout (lead-in starts right inside the edge bead, first song at 96% of the radius); the lead-out has about twice as many spiral turns (about 3 on a 12", 4 on a 7") and the needle takes ~6 s to run through it
- MiniDisc slim case: the disc now lies in the case label side up and upside down (slider on the left), slides straight out of the top and turns upright on its way to the player, as in your photos; a library hand-over that is interrupted can no longer leave the player without its disc showing

### Playlist building
- Opening songs while the playlist already holds songs that are not an album asks **"Making a playlist?"** - yes adds the new songs to the end instead of replacing them
- You can then save it to the library under a name; it is saved again every time you add songs or change their order
- After that it doesn't ask again; the playlist is only cleared by **Clear** or by playing an album from the library
- Drag songs in the playlist panel to change the order (playlists only, not albums)
- MiniDisc: the 80 is printed on the slider with a small "Minutes" beside it and "Recordable MD" under it; the MiniDisc logo sits higher
- Vinyl 7": new **Small centre hole** option in Edit info (7" singles pressed with an LP-size hole) - the record gets the small hole and no 45 adapter

# Digi-Deck 2.0.0

## Shaped records
- New **Shaped record** option for vinyl (Edit info). The record takes its shape from the **Side A** and **Side B** picture-disc images (PNG with a transparent background). Side B is lined up with Side A so both faces match; with no Side B picture, Side A's shape is used.
- Set **Size across (inches)** for the widest point of the shape. The grooves fill the biggest circle that fits inside the shape, so the lead-in and first song move with the shape; the lead-out, label area and centre hole stay standard.
- The needle drops on the lead-in at the shape's groove edge.
- Clear PVC sleeve with back flap (and its library animation) will follow.

## 10" records
- New **Record size** choice for vinyl (Edit info): Automatic (12", or 7" for singles), **10" record** or **10" shellac**.
- A **10" record** plays at 33⅓ (about 15 minutes a side), or at 45 when the release type is a single or maxi single (about 10 minutes a side). It has a 90 mm label and a jacket.
- A **10" shellac** plays at **78 rpm** (about 4 minutes a side), with a smaller **76 mm** label, grooves that run closer to it, and a paper sleeve.
- The turntable has a new **78** speed button; the library has a **10″ records** shelf, and the library animation uses the right size of jacket or sleeve.
- Fixed: re-scanning a folder now keeps the MiniDisc, small-hole and shaped-record settings.

## Shaped records: sized by the playable area
- Shaped picture discs are usually listed by their playable area (a "7 inch" shaped disc has a 7" groove circle, and the shape around it is bigger). The size can now be measured across the **playable area** (new default) or the **whole shape**.
- New preview in Edit info shows side A with the **groove circle** in blue. Move it (↑ ↓ ← →) and make it **smaller / bigger** to line it up with the circle printed on the picture; **Reset** goes back to the biggest circle that fits.
- The playing time per side follows the playable size (about 6 minutes for a 7", 12 for a 10").
- Shaped records have a **Speed** choice: Automatic (33⅓ for albums, 45 for singles), 33⅓, 45 or 78 rpm. The platter, speed light and grooves follow it.

## Multi-colour records
- New **Multi-colour** choice under Record colour (Edit info, vinyl):
  - **Half & half** (2 colours), **Tri-colour** (3), **Quad colour** (4) and **Pinwheel** (2): fixed sections. "Turn the split" / "New pinwheel" changes the angle or the petals.
  - **Starburst**, **Cloudy**, **Smoke**, **Splatter** and **Marble**: random patterns from 2-5 colours. "New pattern" makes another; every record of a multi-record set gets its own.
- Pick each colour from the record swatches or a custom colour. A preview shows side A and side B (the back of the record is the front mirrored).
- The grooves, lead-in/out and label are drawn on top as usual; picture discs still use their picture.
- **Starburst** reworked from more examples: the first colour blooms out from the label in big soft lobes, and the other colours wrap round it in wavy, rippled bands that also drift round the record.
- **Cloudy** reworked: soft clouds streaked outward, with lots of raised droplets (rounded heads pointing outward, tails toward the centre).
- Multi-colour patterns are laid out over the playing area, so 7" records show them properly too.
- **Marble** reworked from more examples: mostly the first colour, with faint clouds of the others and lots of fine, wispy veins at several sizes that fade in and out, with a soft smoky glow. Veins take the other colours and a pale tint of the first.
- **Starburst**: colours can also break up into separate puddles round a ring (instead of a full ring), and edges get combed, radial fringes in places.
- **Splatter** reworked from a big set of examples: jagged radial streaks bursting from the label, irregular chips and flakes (denser toward the centre) and soft blurred smears, over the base colour with an optional glow. Each pattern is more bursty or more chippy at random.
- Removed the **Smoke** style (it looked too much like Marble). Records saved with Smoke now show as Marble.
- **Starburst** tuned from a big set of examples: colours blend into each other more, edges are softer, and fine marbled swirls run round the record.
- MiniDisc: the logo on the standard (recordable) disc shell moved left, inside the shell's top-right corner.
- MiniDisc: new **Shell colour** in Edit info (the same colours as tapes, including Transparent, Smoke and the metallics). Coloured plastic is see-through; black, white and metallic shells are nearly solid. The printed logo keeps its ink (white on black and smoke shells). LED printed discs are all picture, so they don't use it.
- MiniDisc: the **generic label** was redrawn at four times the resolution, with clean lines, a crisp "Title" and the MiniDisc logo; handwriting on it is sharper too.
- MiniDisc player: new **player body** and **retail disc shell** artwork.
- MiniDisc player: the works behind the window were redrawn from photos of clear-window portables, at twice the resolution: a brushed perforated plate with stamped rows of holes and tabs, the spindle motor with its turntable, magnet clips and hub, the optical pickup (lens in a metal housing, gold board with a dot code) on guide rails with a lead screw, the amber flex cable, a circuit board with parts, the brass sled motor, a blue connector, screws and rivets.

## Stability
- **Only one copy runs at a time.** Opening Digi-Deck again brings the running window forward instead of starting another copy in the background.
- If the window **stops responding**, Digi-Deck now asks whether to **reload the window** (your library is kept), wait, or quit, instead of needing Task Manager. If the window crashes, it reloads by itself.
- If Digi-Deck **can't start** (for example because the library is locked by a stuck copy), it now shows what went wrong and quits, instead of staying invisible in the background.
- The library databases wait briefly for a lock instead of failing at once.
- A library animation that hasn't finished after 30 seconds is skipped, and the album still plays.
- New **log file**: Help > **Open Log Folder**. Start-ups, errors, crashes and "not responding" moments are written to `digi-deck.log`.

## Blue metal
- The silver metal on every player (turntable plinth, platter and tonearm, CD control strip and keys, cassette, microcassette and reel-to-reel faces, knobs and keys) is now a vivid light blue. The MiniDisc player is unchanged. The original silver art is kept in `assets/_silver/`, and `tools/blue-metal.py` tints new artwork the same way.

## Turntable
- Metallic-blue **strobe dots** and platter rim, and a new **slipmat** (`assets/slipmat.png`).
- The **pitch fader** works: +10 % at the top, −10 % at the bottom, a detent at 0. Drag it, click along it, or scroll (Shift for bigger steps); double-click resets. The record and the music speed up or slow down together, and a small display shows the setting.
- The 78 button is gone. A **78** bracket is printed over the 33 and 45 keys, and both light up for 78 rpm.

## DAT deck (new)
- New **DAT** player, in the style of a Sony DTC-59ES / DTC-700 / DTC-670: a black brushed front, a cassette door with a smoked window and the DAT logo, a red fluorescent display and a full row of transport keys. No audio filter.
- The tape sits tilted back a little behind the door window and is lit by an **LED** (brighter while it plays), so you can see the white hubs turning and the tape moving from the left reel to the right. DAT plays one way only: there is no flip.
- Opening a tape: the door swings out, the tape drops into the holder and the door closes. Changing tapes reverses it. **OPEN/CLOSE** puts in the next tape on multi-tape albums.
- The display shows the programme number, ABS time, 48 kHz / SP, L/R level bars, and the **track title in 5 × 8 dot-matrix characters**, scrolling when it is long.
- Keys: stop, play, pause, AMS previous / next, review / cue (10 s), and a volume knob.
- Tapes are **black** or **deep blue**. A DT-120 holds 120 minutes; longer playlists use more tapes. Artwork: front, J-card (back flap · spine · cover, landscape cover) and a label per tape; without a label the tape shows a printed generic face with the title.
- DAT has its own library and shelf. The case animation from the library comes next.

## MiniDisc remote
- Restyled after a Sony RM-D29M: long black remote with EJECT, a green power key, MENU/YES/CLEAR, DISPLAY/SCROLL/FADER, NAME IN, number keys with letters, CD-SYNC and CD PLAYER rows, a big play key, record, stop, AMS, search, repeat and a LEVEL rocker.
- Its display is an amber fluorescent panel like an MD deck's: TRACK NO., L/R level bars with the dB scale, the **title in 5 × 8 dot-matrix characters**, the time (DISPLAY switches elapsed / remaining / total) and the numbered track boxes. Number keys 1-10 play that track.

## Microcassette
- The transport icons and names are now on the keys themselves.
- DAT: the door's DAT logo is sized to fit between the door lip and the window (and drawn sharper); the window is a letterbox onto the tape's hub window, as on the real decks, and the tape sits tilted further back, shaded toward the top.
- DAT: J-cards use the real DAT layout (back flap 200 · spine 121 · cover 638 of 959 × 860, a portrait cover). The shelf, the preview and the J-card adjuster follow it. A tape with no J-card gets a generated one in the same style: the songs on the back flap, the title on the spine, the picture on the cover with the title, the songs and DIGITAL AUDIO TAPE below.
- Fixed: the library preview card in DAT mode filled the whole window.
- Fixed: saving an album that was opened from files while the same album was already in the library failed with "UNIQUE constraint failed: albums.key". It now updates the library entry.
- Shaped records: the groove circle in Edit info can be **dragged** to move it; drag its edge or scroll to resize it. The arrow and Smaller / Bigger buttons take bigger steps, and the circle can now be made up to 30 % bigger than the largest circle that fits (the grooves are still cut to the shape's outline).
- Vinyl shelf: **Shaped records** get their own shelf. The extra shelves (10″, 7″, shaped; 3″ CDs, cassette singles, MiniDisc slim cases …) only show once something is on them.
- **Die-cut jackets and company sleeves:** a front or back picture with a see-through hole in the middle shows the record's label through the hole - on the shelf, in the preview, in the playlist and in the library animation, where the label slides out with the record (and the record's other side shows through a holed back). The inside of the jacket shows through the hole once the record is out.
- DAT: the tape now runs the real way - up from the left pack, across the top of the window and down to the right hub.
- DAT: the **whole tape** is tilted back in the door (a larger window shows all of it), not just the hubs.
- DAT: skipping a track **searches** first - the hubs race for about 1.5 s with "▶▶ AMS" (or "◀◀ AMS") on the display, then play starts.
- DAT: more metallic - brushed-aluminium front with a soft sheen, and metal-finish keys and knobs.
- New **Theme** setting (Settings › General): Metal & blue (default), Cyberpunk, Synthwave and Vaporwave. Themes restyle the app around the players (toolbar, playlist, buttons, panels, background); the players themselves keep their look.
- **LCD numbers:** the CD, cassette, DAT and MiniDisc remote displays now show their numbers as real 7-segment digits, with the unlit segments faintly visible behind them like a real display (DSEG7 font, SIL Open Font Licence, in assets/fonts).
- **Metallic finish on every player** (MiniDisc left as it was): the cassette deck, microcassette deck, reel-to-reel, turntable and CD player get the same brushed-aluminium grain, streaks and sheen as the DAT deck, including their keys and knobs. `tools/brushed-metal.py` rebuilds the art (the plain blue-tinted versions are kept in assets/_tinted/).
- **More themes** (Settings › General › Theme): Original, Cyberpunk, Synthwave, Vaporwave, 80s, 90s, Steampunk, Forest, Midnight, Winamp and Windows XP.
- New `tools/bigboppa-sleeves.js` (+ `download-bigboppa-sleeves.bat`): downloads the company-sleeve pictures from sleeves.bigboppa.co.uk into 45 / 78 / unsorted folders named "Label - year". It follows the site's robots.txt, waits between requests, skips the shop pages, and picks up where it left off.
- Windows XP theme: text boxes and drop-downs are white with black text (they were turning black).
- DAT: the transport keys now sit inside the black key strip under the display.
- BigBoppa sleeve script reworked for how the site is actually laid out (one page per label and country, e.g. /USA/dot/dot-us.htm): it follows frame and menu links, takes every sleeve picture on a label page (the full-size one when the thumbnail links to it), reads the caption beside each picture for the year and 45/78, and names files "Label (country) - year". It now writes `download-log.txt` (every page visited and why any picture was skipped) and `start-page.html` to the output folder, and says plainly if the site can't be reached or its robots.txt says no.
- Windows XP theme: the original Bliss wallpaper is now the background (assets/themes/bliss.jpg).
- Winamp theme rebuilt to look like the classic Winamp 2 skin:
  - gunmetal windows with gold-ridged title bars ("DIGI-DECK", "DIGI-DECK PLAYLIST", "WINAMP");
  - light-grey bevelled transport keys;
  - dark toggle keys with small green LEDs that light for the selected player (like EQ / PL);
  - black LCD time boxes with green digits;
  - the gold position slider and the green-to-red volume bar;
  - a black playlist with green Arial text and the playing track in white;
  - black LCD-style text boxes in dialogs.
- **The players now follow the theme** (`src/renderer/skin.js`):
  - The metal of the turntable, CD player, cassette deck, microcassette deck and reel-to-reel is recoloured for every theme except Original, with a texture to match:
    - Cyberpunk: black chrome with neon trim;
    - Synthwave: sunset chrome;
    - Vaporwave: pastel;
    - 80s: champagne silver;
    - 90s: teal plastic;
    - Steampunk: polished brass with scratches and patina;
    - Forest: walnut grain;
    - Midnight: navy anodised with metal flake;
    - Winamp: gunmetal;
    - Windows XP: Luna blue and silver-white.
  - The wooden cassette-deck sides change with the theme. On the dark themes, printed labels on the metal are lightened so they stay readable.
  - Displays take the theme's colour.
  - The recolouring runs in a background worker and is cached, so switching themes doesn't freeze the app.
- **A slipmat for each theme:**
  - Original: a simple charcoal felt mat with fine silver rings.
  - Cyberpunk: the circuit mat.
  - Synthwave: the sunset grid with palms (first made for Vaporwave).
  - Vaporwave: your sun, checkerboard floor and Relax.jpg window picture.
  - 80s: an 8-ball.
  - 90s: arcade carpet.
  - Steampunk: a brass gear.
  - Forest: the fairy-forest picture.
  - Midnight: a moon and stars.
  - Winamp: the llama.
  - Windows XP: the Windows orb.
- **Forest theme:** a misty forest background with fireflies, plus bark and moss trim, a moss playlist and walnut players.
- **Steampunk theme:** an oxblood workshop wall with brass gears and copper pipes, a parchment playlist, riveted brass bars, parchment dialogs and brass players.
- **Midnight theme:** the players get a navy anodised finish with fine metal flake.

## Create art, album lists, backups and more
- **Create art** (new button next to Clear): design any artwork slot for the loaded album - front, back, J-card, tray card, labels, picture discs - at the slot's exact shape.
  - Guides show the folds and spines, the disc / label circle and hole, and the label outlines.
  - Pictures can be moved, resized (corners), stretched (edges), rotated (the round handle), skewed, flipped and cropped. Drop picture files onto the design to add them.
  - Text boxes can use any font installed on your computer, with bold, italic, alignment, size, spacing, line height, outline and shadow.
  - Shapes, layers (order, hide), undo / redo, duplicate, nudging with the arrow keys, and Export PNG.
  - **Save** puts the picture straight into the slot and updates the library. The design is kept, so opening Create art on that slot again lets you carry on editing it.
- The **Art** button is now **View Art**.
- **Album list** (new button): line up whole albums from the player's library to play one after another, in order or shuffled. Lists are saved per player. When an album ends, the next one comes out of its packaging and plays, including after the last side of a record, instead of the locked groove.
- **Library backup / restore** (Settings > General, replacing "Export microcassette adjustments"):
  - A backup is a folder with every player's library and all of its pictures, so it can also move to another computer.
  - Restore replaces the libraries with the backup's, after first saving your current ones so it can be undone.
  - Music files are not copied.
- **Switching players** no longer carries the album across:
  - If the new player's library has the same album, it is loaded and keeps playing from the same song and time.
  - If not, the player is left empty and you're asked whether to make the album in that format as well. Saying yes also adds it to that player's library.
- **Discogs / MusicBrainz IDs** in Edit info: typing or pasting a release ID (or link) into either box looks the release up and applies it straight away.
- **Apple Lossless .m4a** files now play: they are converted once to FLAC (lossless, cached) using a bundled FFmpeg. AAC .m4a already played. The misleading "play() request was interrupted" message no longer appears.
- **Strobe dots** on the turntable platter:
  - Outermost row 33⅓, middle 45, innermost 78, each with the right number of dots.
  - The row for the speed you're playing stands still, as under mains light. The others crawl or race, and pitch changes make the steady row drift.
- **DAT:**
  - The tape is modelled on a Sony DT-60: lid with brand, arrow, lock slot and gold DT-120; a 58 mm label strip; a big smoked window with "C" guide rings, white toothed hubs and the striped gold DAT logo; a ribbed foot.
  - Opening the door raises the tape up out of it; closing lowers it back in.
  - **Library animation**: the tape comes out of its clamshell case (with your J-card), is lifted into the open door, and the door closes.
- **Shaped records:**
  - They come in a **clear PVC sleeve** the size of the record, with a fold-over flap at the back.
  - Without cover art the record shows through it. With cover art, the card sits under the PVC and the record slides out from behind it (and back in), like a 10".
- **Slipmats:**
  - Every mat has a felt texture and the fine silver edge rings.
  - Synthwave now uses the sunset-grid mat, without the text.
  - Vaporwave uses your sun / checkerboard / Relax.jpg picture.
- **Animated backgrounds** (subtle; they stop if Windows is set to reduce motion):
  - Cyberpunk: neon rain and a scan line.
  - Synthwave: a rolling neon grid floor and a breathing sun glow.
  - Vaporwave: drifting pastel clouds.
  - 80s: a scrolling arcade starfield.
  - 90s: tumbling Memphis confetti.
  - Steampunk: a turning gear and rising steam.
  - Midnight: twinkling stars and the odd shooting star.
- The toolbar keeps its labels on one line and tightens up on narrower windows.
- BigBoppa sleeves:
  - The site refuses download programs (HTTP 403), so the script now says so plainly.
  - It also has a `--local` mode: save the label pages from your browser (Ctrl+S, "Web page, complete") into a folder, then drag the folder onto `tools\sort-saved-bigboppa-pages.bat`.
- **Shaped records, side B:**
  - Side B's picture now lines itself up on side A automatically. The app matches the two outlines (side B mirrored), at any rotation, size or position in the picture, so the edges, hole and grooves line up on both sides.
  - Edit info shows a side B preview with side A's outline shaded over it, and buttons to turn it (1° / 15°), mirror it, or go back to the automatic line-up.
- **Groove circle:** it can now grow up to 4 times the biggest circle that fits inside the shape, past the edges of the shape (the grooves only show on the record itself). Bigger / Smaller now step by 6% each time.
- **Shaped records on the shelf:**
  - Each one sits in a clear PVC sleeve sized to the record (a 10" shape is bigger than a 7"), with the record showing through it, or the cover art behind the PVC when there is one.
  - The same sleeve shows in the preview and the playlist header.
- Shaped records: the size you enter is always the **playable area** (inches across the groove circle), and the whole shape is scaled to match. The "whole shape" option is gone. Edit info shows how wide the whole shape comes out. If that would be wider than a 12" platter, it says so and shows the record at the biggest size that fits; growing the blue circle to match the ring printed on the picture fixes that.
- **Builds for Linux and macOS too:** the GitHub Actions workflow (`.github/workflows/build.yml`) now builds:
  - Windows: installer and portable .exe;
  - Linux: AppImage and .deb;
  - macOS: .dmg and .zip, for both Apple Silicon and Intel Macs.

  Everything goes into one draft release. The Mac builds are unsigned, so they need right-click > Open the first time. New `npm run dist:mac` / `npm run dist:linux` scripts do the same builds locally.

### Arcade deck, Deck Selector, DAT and microcassette fixes
- **Deck Selector:** the row of player buttons at the top of the window is now one "Deck Selector" button. It goes back to the start screen, where the deck you're on is outlined (Esc goes back to it). The music keeps playing until you pick another deck.
- **Start screen:** a second row under the niche formats has **Arcade** and **Floppy**. Floppy (MIDI) is a placeholder for now and says it's coming soon.
- **DAT:**
  - The tape now comes out of its case at the right size.
  - The tape has its hinged protective lid across the top edge. The lid is a separate part, with arms down both sides to round pivots.
- **Microcassette:** the tape in the case animation has a real shell thickness, so it no longer looks like a sheet of paper sliding out.
- **Arcade deck (new):**
  - The player sits on the right of the stage, with the marquee on top. You see the board through a window: CPUs, ROMs, the sound chips, an LED bar for every voice of each chip, activity lights and pulses running along the traces.
  - A display shows the title, the time and a scrolling piano roll. A panel lists the sound hardware. All of it changes with the board you plug in.
  - Boards plug into a slot on the left side of the player and stick out of it.
  - **Shelves**, one per board type:
    - Regular boards stand in slot blocks under their marquee, side by side and built up from the bottom.
    - Neo Geo (AES and MVS together) and IGS PGM cartridges stand end-on with their end labels out.
    - CPS-1, CPS-2, CPS-3, Taito F3, Jaleco Mega System 32 and Atomiswave stand upright with their labels facing you.
  - **Animations:**
    - A regular board slides out of its slot and turns to face you.
    - Cartridges are pulled off the shelf, or lifted off it for the upright ones.
    - Then the view switches to the player and the board slides into the side slot.
  - **Adding games:** use "Add ROMs" / "Add ROM folder" to add MAME ROM sets (.zip/.7z). They're identified from MAME's game list (about 18,000 games) and sorted onto the right shelf.
    - Neo Geo, PGM and Atomiswave games need their BIOS set (neogeo.zip, pgm.zip, awbios.zip) in the same folder.
  - **Artwork:**
    - In Settings > Arcade, choose an artwork folder laid out like the Progetto-SNAPS packs (pcb, marquees, titles, flyers, snap, plus labels). Board scans, marquees and labels are then found by set name.
    - Right-click a board on the shelf to choose its own pictures, or to show a Neo Geo game as an AES or MVS cartridge.
    - Without art, the app draws a board, marquee or label.
  - **Sound:**
    - MAME is bundled, so nothing has to be installed. It runs the board without video, and the sound streams into the player as it's made.
    - "Start a game" drops a coin and presses start, so the stage music plays. "Attract mode" lets the board run its demo. You can choose 2, 4, 8 or 15 minutes.
    - Each recording is kept, so it starts at once the next time. Settings > Arcade can clear that cache, or point to your own copy of MAME.
  - **Builds:**
    - The build workflow fetches MAME for each platform: Windows from the official release; macOS from the SDL MAME builds, plus the SDL3 framework; Linux built from source. The first Linux build takes a few hours; after that it's cached.
    - Each build rebuilds the game list from the MAME it bundles, so the two always match.
    - MAME is credited in About, and its licence is in THIRD_PARTY_NOTICES.md.
- **Neo Geo MVS labels:** Settings > Arcade > "Download Neo Geo MVS labels" fetches the MVS cartridge label scans from Jamma Nation X, about 150 of them.
  - They download one at a time and are turned from TIFF into PNG. Each one is saved as `labels/<MAME set>.png` in your artwork folder, or the app's own one if you haven't set one, so the Neo Geo carts wear them straight away. Clones use their parent's label.
  - Labels already there are skipped, and you can stop it partway.
  - A few labels don't match a MAME set (hacks, alternate versions). Those go into `labels/_unmatched` for you to rename by hand.
- **Neo Geo AES and MVS:**
  - MVS and IGS (PGM) games are bare cartridges on the shelf, end-on. AES games are kept in their boxes, spine out.
  - Settings > Arcade sets whether Neo Geo games are MVS or AES; right-click a game to change just that one.
  - **AES cart:** drawn to the real size, 190.5 × 146.05 × 31.75 mm, and always black. It has the label sticker with the NEO GEO badge, the yellow warning sticker, the ribs, and the green board edge in its mouth.
  - **AES box:** drawn in 3D, a little bigger than the cart. It has the cover behind the clear sleeve, the clip strip on the right with its ribbed grips, a spine with the NEO GEO logo and title, and black insides with "SNK" moulded into the lid.
  - **AES animation:** the box comes off the shelf, turns to face you and opens like a book. The cart lifts out of the tray, then plugs into the player. Unplug (the Clear button) plays it in reverse: the cart slides out, goes back into the open box, the box closes and goes back to the shelves.
  - Other boards and carts also slide out of the slot and head back to the shelves when unplugged.
  - Carts plug in turned a quarter turn, connector first. The slot is as tall as whatever is in it.
  - Right-click a Neo Geo game to set an "AES box cover" picture. An artwork folder's `covers` (or `boxart`) folder is also picked up by set name.
- **IGS PGM:**
  - The carts are now translucent red, as the real ones always are. They're drawn at 210 × 150 × 35 mm, with the rib grille across the top, the board showing dimly through the shell, a serial sticker, and two rows of gold fingers along the back.
  - On the shelf they stand end-on, showing the end label strip with the IGS logo, the title and the PGM badge. Your own picture for a game's "Cartridge label" is used as that end label.
- **IGS PGM2 (new shelf):** the 22 PGM2 games (Knights of Valour 2 New Legend, DoDonPachi Dai-Ou-Jou Tamashii, KOF '98 UMH and others) now have their own shelf, and they stand upright with the label out.
  - The cart is opaque red and drawn at 254 × 165 × 35 mm. It has the vents on its shoulders, the black PGM2 plate, the label sticker, the raised lip with IGS moulded into it, and the gold edge connector.
  - The player shows its IGS036 CPU and YMZ774 sound chip.
- **Neo Geo MVS carts** are redrawn from your photos at 190 × 136 mm:
  - **Top:** two bands of vent slots, each split in four, the yellow CAUTION sticker between them, and the arrow pointing to the connector end.
  - **Shelf:** they stand end-on showing the end label, which is the silver SNK label (MVS / NEO·GEO logo, the title in big black letters, serial numbers either side, SNK at the end). A downloaded or chosen label replaces it.
  - **Colour:** black by default. Right-click a game to pick clear smoke, blue, green or clear, and the board shows through the shell.
- **Capcom CPS-1** games are now the grey CP System unit from your pictures, sized 350 × 259 × 99 mm. It has the raised card holder with the game's label at the top left, the small white system sticker, the black plate (speaker grille, two square holes, a button and the cross), the silver knob, and the blue edge connector at the front. It stands upright on its shelf, lifts off, and plugs into the player connector first. Right-click a CPS-1 game to choose its label card picture.
- **Capcom CPS-2** games are now the A+B board pair in its plastic case, 270 × 400 × 80 mm, in green or blue.
  - **Look:** the case has rounded shoulders and a screw hole, the label card (printed in one blue on white), the CP SYSTEM II serial sticker, slanted vents on both sides, CAPCOM moulded big near the bottom, and REGISTER / COMMUNICATION printed along the bottom edge.
  - **Colour:** Japanese sets come in green and the others in blue. Right-click a game to change it.
  - **Label card:** without a label picture, the game's flyer or title screen is printed in blue on the card, under the title.
- **CPS-1** units are now translucent smoky grey, with the boards showing through.
- **MVS carts can be any colour:** black, grey, white, red, blue, green, yellow, orange, purple or pink, or clear smoke, blue, green, red, yellow, orange, purple or plain clear.
- PGM2 carts are always red.
- **Capcom CPS-3** is now three parts.
  - **On the shelf:** each game is its black security cartridge (label, CPS III and CAPCOM), standing upright with the label facing forward.
  - **Plugged in:** the cartridge goes into the main board (about 300 × 249 × 41 mm, in a black metal shield, with the edge connector along the side that plugs into the player). A CD unit of our own design is built onto the board: a black drive with a smoked round window, an LED and a ribbon cable to the board.
  - **The disc:** it shows through the window and spins while the board is playing, and as the set slides into the player. It carries the game's title over its title screen or flyer when there's one.
- **Cart shapes from your 3D models:** the CPS-3 cart housing (twistedsymphony, CC BY-NC-SA) and the Taito F3 shell (Arthrimus, CC BY-SA) are rendered from their STL files into shaded pictures (`assets/arcade/shells`) and coloured in the app. Both are credited in About and THIRD_PARTY_NOTICES.md.
- **Taito F3:** always red, on the real shell, with the vent rows, the lever tabs at the sides and TAITO moulded below the label. The label is white with the red-and-green F3 logo, "TAITO F3 PACKAGE SYSTEM", the title and the notice lines.
- **CPS-3:**
  - **Cart:** black, on the real housing, with the label across it: the game's art printed in blue, the title, CAPCOM and the CP III badge.
  - **Main board:** now the green CPS-3 board from your pictures. It has the SIMMs, the big CAPCOM chips, the SCSI header, the heatsink, RCA jacks, the battery and the JAMMA edge, with the cart standing in its slot. The CD unit with the spinning disc is mounted on the board's left, with its ribbon cable running to the SCSI header.
- **Jaleco Mega System 32:** the game is now the big slate-grey cartridge from your photos. There are no published measurements, so it's drawn from the photos at about 305 × 225 mm.
  - **Look:** raised bands top and bottom with two vent grilles each, bevelled sides, and a ribbed centre panel with the JALECO wave logo and MEGA SYSTEM 32 moulded in. The label sticker is on the right (the game's art, title, MEGA SYSTEM 32 and JALECO), with tabs at the corners.
  - **Shelf and player:** it stands upright on its shelf. Plugged in, it sits on its green main board (audio amps, chips, battery, DIP switches), whose JAMMA edge goes into the player's slot.
- **Sammy Atomiswave:** the small red cart (100 × 90 × 30 mm), solid red or see-through red (right-click a game to switch). It has the raised rim, the stepped connector end and the two flexible retention clips at its sides. The label fills the face: the Sammy publisher strip on top, the art with the title, then the black strip with the serial number box, the hologram and the AW / ATOMISWAVE logo.
- MVS, AES and IGS PGM carts no longer show an edge connector sticking out of the bottom; their shells now run the full height.
- **CPS-1** is now longer and flatter (about 400 × 258 mm, as in your photos). The black plate runs most of the length, with the speaker grille at its left end and the silver knob at its right corner. The card holder sits top left, with the CP SYSTEM sticker beside it.
- **PGM2 carts redesigned from your photos**, in red or navy blue (right-click a game to switch). They have the two raised shoulders with vent slots, the big lid with bevelled sides, the black PGM2 plate with silver script and frame, and the label sticker. Below the seam, the front bumper scoops up in the middle where the gold connector comes out, with IGS moulded into its right end. The proportions now follow the photos too.
- **CPS-1 redrawn from the card side of the CP System (Dash), as in your new photos:** portrait, about 258 × 350 mm, in smoky dark grey, with the edge connector out of the top end.
  - **Features:** screw holes in the corners, the two round knobs (the right one marked VOLUME), and the speaker grille top right. CAPCOM is moulded big on the left, with the AAMA sticker and the CP SYSTEM (DASH) serial sticker below it. The raised card holder sits lower right, holding the game's tall label card.
  - **Plugging in:** it goes into the player connector end first.
- **PGM2:** the gold connector sticking out of the bumper is shorter.
- **IGS PGM carts on the shelf** now have the stepped notches cut out of the two corners on their right side.
- **IGS PGM shelf:** the carts stand on end, and each end uses the exact shape and translucent red shell from your photo (`assets/arcade/shells/igs-end.png`, with the label area cleared): the angled corners on the right, the seams, and the board showing through. The game's label strip sits where the real one does, with your own label picture used when you've set one.

### Arcade playback engine
- **Tracks, like a sound test.** The first time a board is plugged in, the player reads its sound ROM. This takes a minute or two, once per game, and the display shows its progress.
  - It finds the board's sound-command register in MAME's memory map, holds the main CPU and sends every sound command in turn. It then measures what comes back. Pieces still playing after 11 s, and tuneful, are listed as **music**; shorter pieces, sound loops and jingles go under "Other sounds and jingles".
  - Repeats of the same tune under another number are dropped.
  - The list shows in the side panel. Click a track to play it. ⏮ / ⏭ on the player and in the bottom bar move between tracks, and the list plays through and repeats.
  - Each track plays alone, without the boot. It ends by itself when the music stops, or fades out at the length limit (1½–15 min) if it loops. It's kept once made, so it starts at once the next time.
- **Tested on real boards** (with the user's ROM sets): Neo Geo (Metal Slug: 24 pieces), Capcom CPS-1 (Street Fighter II, Final Fight) and Capcom's 1942. Boards whose sound can't be driven this way (no sound-command register) fall back to "Start a game" / "Attract mode".
- **Fixed: "Start a game" didn't start games.**
  - The coin and start presses were dropped because the frame callback was garbage-collected. They're now kept alive.
  - A DIP switch called "Coin A" was being set instead of the coin slot. Inputs are now found by their type (COIN1, START1, P1_BUTTON1), and a button is tapped every few seconds to get past select screens.
- Clear error messages when a ROM set is missing a file (for example a CPS-2 game without qsound.zip, or an Atomiswave game with an older awbios.zip).
- Unplugging a board while its sound ROM is being read stops the reading.

### Arcade: ROM set support
- **Support folder:** Digi-Deck now keeps the extra files some boards need in its own support folder, so your ROM folders are never changed.
  - **qsound:** CPS-1 QSound games (Cadillacs and Dinosaurs, The Punisher, Warriors of Fate, Saturday Night Slam Masters…) and every CPS-2 game need Capcom's QSound chip file. Current MAME looks for it as `qsound_hle.zip`, so the app copies your `qsound.zip` under that name for itself.
  - **CPS-3 CD images:** MAME wants each disc as `<game>/<disc>.chd` in its current format (CHD v5). Loose CHDs in your folders are found and placed for you. Older v3 CHDs are converted with `chdman` (now bundled with MAME in every build) and checked against MAME's list; ones that don't match the current set are reported.
- **CPS-3 first-run install:** a CPS-3 board has to copy the game from its CD into its flash memory before it will run, as on the real hardware. The first time you plug in a CPS-3 game, the player does this by itself and the display shows "INSTALLING FROM CD" with a percentage (a few minutes per game, once). After that it boots straight in.
- **CPS-3 sound** can't be driven like a sound test, so these games play in Start a game / Attract mode, and the app says so instead of listing hundreds of false "tracks". Any board where most sound commands look like music gets the same treatment.
- **"Start a game" on slow-booting boards:** coins and start are now pressed again every few seconds during the first 45 s, so boards that take longer to boot (CPS-3 reads its CD first) still get credited and started. Street Fighter III 3rd Strike now plays its game music.

### Arcade: M1's database
- **Track lists from M1:** Digi-Deck now carries M1's game database and song lists (M1 is the arcade music player; its lists document about 960 games). A game on the shelf shows its music by name at once (for example "Main Theme from Metal Slug (Mission 1)" or "U.S.A. (Guile) I"), with the lengths M1 knows, instead of trying every sound command first. Pieces with a known length play that long.
- **Only playable games on the shelves:** when you add ROMs, only games in M1's database are shelved, and the toast says how many were left out. Settings > Arcade > "Only games in M1's database" turns this off to see everything MAME knows again (those games use Start a game / Attract mode, or the sound-ROM read).
- **CPS-2 and CPS-1 QSound games play tracks:** sound commands go into the RAM the 68000 shares with the Z80, the way M1 drives these boards (with each game's own stop command), so Street Fighter Alpha 3, 19XX, Cadillacs and Dinosaurs and the rest play their music one piece at a time.
- **Bundled MAME:** a copy put straight into vendor/mame (without a win-x64 folder) is now found as the bundled engine.

### Floppy deck (MIDI) - first version
- **The player:** an open 3.5" floppy drive with its top cover off - zinc-plated chassis, the main board showing through the cut-outs, spindle motor, head carriage on its guide rod and stepper-motor lead screw, the flex cable, disk holder with eject springs and the shutter lever, sensors and switches, bezel with busy light and eject button - beside an MT-90s style panel.
- **Loading a disk:** the disk slides in through the bezel, the lever pushes the metal shutter open, the holder drops it onto the spindle with a clunk, the motor spins up, and the head steps back to track 0 (with the grind) and reads. Each song is read off the disk before it plays, the head stepping across the tracks. Eject pops the disk out with the springs and the shutter snaps shut. All drive sounds are synthesized (stepper ticks, motor whir, insert slide, clunk, eject), and follow the sound effects switch.
- **The sound:** MIDI files (.mid, .midi, .kar, .rmi) are played through SpessaSynth, a SoundFont synthesizer with Roland GS support, with GeneralUser GS (a free GS SoundFont) bundled. Songs start at once: the synthesizer renders them about 20x faster than they play and the player streams them as they are made (they are kept in a cache). Settings > Floppy (MIDI) lets you choose another SoundFont / DLS.
- **The display:** a yellow-green backlit LCD with SONG, MEASure, TEMPO and BEAT, sixteen part level meters driven by the notes of each MIDI part, and a dot-matrix line for the title, status and karaoke lyrics (DISPLAY cycles parts / lyrics / title).
- **The shelf:** disks stand upright facing out, shutter down, in any colour (picked in Edit info, or one is chosen for each disk), wearing your label picture or a hand-written label with the title.

### Floppy deck: from the shelf to the drive
- **Play from the shelf:** the disk is lifted off the shelf, turned round in the hand so its shutter faces the drive (the label swaps from the shelf view to the drive view halfway through the turn), tipped to the drive's angle and carried to the slot with its front edge in. The drive then takes it: it slides in under the bezel, the lever opens the shutter, it drops onto the spindle, and the head recalibrates and reads.
- **Clear after Stop:** the disk is ejected, pulled out, turned upright again and carried away to the Library button.
- The disk now waits a little further into the slot when it is handed in, so all of it stays on screen.

### Arcade: sound tests, CPS-3 and IGS PGM track lists, DSF sets, no more disk space
- **Track lists from the game's own sound test:** for boards whose music can't be called up by a simple sound command, Digi-Deck now drives the board the way an operator would - test mode, the SOUND test, dial in a number, press play - and keeps only the numbers that are music (a few hundred bytes a game). Playing a track walks the same way again, so nothing is ever recorded.
  - **IGS PGM:** the Service Mode switch is set, TEST MENU > SOUND > SOUND CODE No. (the other menu places are tried if a game has it elsewhere). The PGM games upload each piece's music data to the sound CPU themselves, which is why sound commands alone found nothing. Ketsui comes with its list built in (12 pieces).
  - **Capcom CPS-3:** the TEST switch once the game is up, TEST MENU > 3. SOUND & VOICE. Every CPS-3 game has this menu, so all of them work, not only Street Fighter III. Street Fighter III 3rd Strike comes with its list built in (44 pieces of music, request codes 1-47, matching what CPS3 Studio found in its sound driver).
  - **Teach the sound test:** for any other game with a sound test, "Teach the sound test" opens MAME in a window; go into test mode and on to the sound test, press the key that changes the song once and the one that plays it, and close MAME. Digi-Deck remembers the way and walks it by itself.
  - **Make all track lists** (Settings > Arcade) builds the lists of every game on the shelves that needs one, one after the other; **Export sound test lists** saves them to a file to send in, so they can be built into Digi-Deck (tools/merge-soundtests.js) and nobody has to make them again. IGS PGM, CPS-3 and Atomiswave games now stay on the shelves with "Only games in M1's database" on.
- **DSF sets (Atomiswave / NAOMI music rips):** a game's panel has "Open a DSF set (zip or folder)"; the tracks (with the titles and lengths in their tags) play straight from the zip, nothing unpacked. A DSF sets folder in Settings > Arcade is searched by MAME set name or title, so the sets are found by themselves. The files are played by Highly Theoretical's Dreamcast sound core (built into the app as WebAssembly).
- **No more filling the disk:** what MAME plays is no longer kept by default - it is made again each time (MAME runs many times faster than real time, so it still starts at once). "Keep what is played" in Settings > Arcade turns the old sound cache back on. A piece also no longer loses its last seconds when MAME finishes before the player has caught up.

### Arcade: DSF sets as they come from download sites
- Tested with a real set (Knights of Valour: The Seven Spirits, 34 pieces plus a shared SAMPLE.dsflib): every piece plays, with the lengths and fades in its tags.
- **Finding a set in the DSF folder:** zip names with the site's extra words ("Knights_of_Valour_-_The_Seven_Spirits_EMU.zophar.zip") are matched to the game, and a zip with any other name is matched by the game named inside its files.
- Pieces with no title tag are named from the file name ("01 B1" rather than "01_B1"), and the sound is turned down a touch so loud passages don't distort.

## Mixtapes: the cassette deck records
- **● Record** (top bar) loads a blank C90 into the cassette deck. From any other deck the cassette deck sits underneath the deck that is playing, and records what it plays; its keys become REC, PAUSE, STOP, EJECT and FLIP, the display shows the REC lamp, the input, the level and the time left on the side.
- **AUX:** in the cassette deck's own window the recorder takes its AUX input (the INPUT knob): **System audio** (everything you hear) or **Application** - a list of the open applications (those making sound marked ♪), and only the one you pick is recorded. Recording one application uses Windows 10 (2004) / 11's per-application capture (a small helper, native/applooper); on Linux and macOS it comes in a later version, System audio works there now (Linux through PulseAudio / PipeWire's monitor input).
- **Real time, 45 minutes a side.** The music is recorded clean (192 kbps Opus, taken before the playing deck's own effects and with the volume knob undone, so the level is the same whatever the volume); the deck adds the tape sound when the mixtape is played, like every tape. If a side fills up in the middle of a song, recording stops and the playing deck pauses on that song, so you can flip the tape and carry on without losing anything.
- **A track list:** every song recorded from a Digi-Deck deck becomes a track of the mixtape (an AUX recording is one track, named after the source, to rename in Edit info). On Eject you name the tape; each side is cut at the song changes (no re-encoding) and the mixtape goes on the cassette shelf.
- **Its own art:** printed blank-tape labels (retro stripes, MIXTAPE, C-90) with the title written on in marker, and a hand-written J-card - the title and side A on the cover, side B on the back flap, the title along the spine. The shell will get its own look when the artwork arrives; it uses the clear shell until then.

### Mixtape shell
- Mixtapes now have their own shell: a silver frame round a clear figure-eight window, with green tabs, six screws and a clear head piece. The look is modelled on the reference photos, without the TDK logo.
- Blue open-reel style flanges sit on the hubs and turn with the tape. The pack shows through their three windows.
- The label is now a strip across the bottom of the window, like a real C-90: the side in a black box with "90" under it, a grid with the title and songs written in, and Noise Reduction boxes with a small MIXTAPE stripe.
- Mixtapes recorded before this update show the new strip label automatically. The J-card is unchanged.
- The tape's edges are silver too.
- Mixtapes are metal (Type IV) tape. The reels say "Bias/METAL  EQ/70µs", the label has METAL under the 90, and new J-cards say "C-90 · METAL (TYPE IV)". J-cards saved before this update keep their old text until the tape is recorded again.
- The mixtape shell now has the raised head piece along the bottom, like every cassette. It widens towards the bottom edge, its top edge catches the light, it casts a shadow on the frame, and it has square holes beside the round guide holes.
- The mixtape's hubs are now the same hub artwork as every other tape (white hubs with the drive teeth and the orange leader clip). The blue reel is built round the hub, and its windows sit further out.
- The hub now sits behind the blue reel instead of on top of it. The reel covers the hub's outer ring, and the toothed centre shows through the middle, as on a real open-reel style cassette.
- Removed the clear A/B letters moulded into the mixtape's window. The side is already shown on the label.

### Arcade: photos of the real boards
- **Settings > Arcade > Board photos:** choose a folder or a zip of board photos, in any layout. Each photo is matched to a game on the shelves by:
  - the set name in its file or folder name ("1942 - top.jpg", "bbros/front.jpg"),
  - then the parent set,
  - then the title.
- **Picking a photo:** if a game has several photos, the top, front or component side is preferred over the bottom, back or solder side, then the biggest file.
- **Later games:** the list of photos is kept, so games added later find their photo too. Photos in a zip are taken out one at a time, only when a game needs one.
- **Where it shows:** the matched photo is used for the board that slides out of the shelf and for the board plugged into the player. A picture set by hand (right-click > Board scan) still comes first.
- **Raised parts (on by default, a checkbox in Settings):**
  - Chips, ROMs, sockets, capacitors and connectors stand up off the board, lit along the top-left edge and casting a shadow down-right.
  - The board is taken to be the photo's most common colour. Anything else in a patch wider than a trace or a silkscreen line counts as a part.
- **Rotating a photo:** right-click a board > "Board photo" turns it, so the edge connector can face the player.
- **The player's marquee strip:**
  - Boards and cases show their real marquee art there. The whole picture is shown, with a blurred copy filling the sides, so the marquee's lettering isn't cropped.
  - Neo Geo MVS and IGS PGM carts show their end label (spine label) there instead.
  - The drawn title is only used when no picture is found.
- **Marquees and Cart labels scanning:** both can now be scanned from a folder or zip in any layout, the same way as board photos (Settings > Arcade), matched by set name, parent set or title.
- The arcade shelves have a **Clear shelf** button, like the other shelves. It asks first, then takes every game off the shelves. ROM files, artwork and board photos are left alone, and the photo, marquee and label scans are kept, so games added again find their pictures straight away.

### Arcade: Neo Geo music fixed for many games
- **The bug:** many Neo Geo games played silence in "Tracks". Each one was given its music code after a sound reset, but their sound drivers need more than that:
  - Older drivers (Viewpoint, Art of Fighting, Alpha Mission II, King of the Monsters, Sengoku, NAM-1975, Puzzle Bobble, Shock Troopers, Sonic Wings 2…) need the command `07` after the reset before they play anything. Newer ones (Metal Slug) go silent if they get it.
  - Some drivers (ADK's, e.g. Twinkle Star Sprites) take a lead-in byte (`FC`) just before each music code.
- **The fix:** the first time a Neo Geo game plays a track, Digi-Deck watches the game's own sound commands in a quick silent run of its boot and attract mode (a few seconds). It keeps what that game does and drives the sound board the same way.
- **Tested:** Viewpoint, Metal Slug, Art of Fighting, Alpha Mission II, King of the Monsters, Sengoku, NAM-1975, Puzzle Bobble, Windjammers, Shock Troopers, Sonic Wings 2 and Twinkle Star Sprites all play.
- **Logo stings:** pieces like "Eye Catch Sammy" are now listed under Other sounds and jingles, so a game's track list starts with real music.

### Arcade shelves: hover zoom and info windows
- **Hover zoom:** hovering a game pulls out a large, sharp copy of what faces out, like the spines on the other shelves:
  - the marquee over a board's slot,
  - an MVS or PGM cart's end label,
  - an AES box's spine,
  - a CPS case's front.
- **Info window:** clicking a game opens an info window, as on the other shelves. It shows a big picture of the board, cart, box or case, plus:
  - the title, maker and year,
  - what it is, the ROM set and the sound chips,
  - how many pieces of music it has.
- **Buttons:** ▶ Plug in and play, ✎ Edit info, a button that switches the picture to the marquee or end label, Remove and Close.
- **Right-click** still goes straight to Edit info.

### Mixtapes: add to one that still has room
- **Record button:** if any mixtape on the cassette shelf still has room, a chooser appears: **A new blank tape**, or **Add to "…"** for each mixtape with room. Each one shows its number of songs and the time left on sides A and B.
- **Cassette shelf:** a mixtape's info window has **● Record more onto it**.
- **Where it carries on:** recording picks up where the tape ends, on side A, or on side B if A is full. The reels start at that point and the 45-minute limit counts what is already on the side.
- **Saving:** on Eject the new songs are added after the old ones. The labels and the hand-written J-card are redrawn with the whole track list. Ejecting without recording anything leaves the mixtape as it was.
- A full mixtape (both sides used up) says so instead.

### Fix: MIDI files wouldn't play in the built app
- **The bug:** in a packaged build (the .exe), every MIDI file failed with "Cannot play: Failed to load because no supported source was found", whatever sound set was chosen.
- **The cause:** the MIDI synthesizer (SpessaSynth) runs from outside the app archive, but the two small libraries it needs (fflate and stb-vorbis) were left inside it, so the synthesizer couldn't start. Development copies weren't affected, which is why it slipped through.
- **The fix:** both libraries are now unpacked with the synthesizer (package.json, asarUnpack).
- **Checked:** with a packaged Linux build, the synthesizer and the MIDI worker start from the unpacked files alone, and the old packaging fails with the same error as on Windows.

### Floppy deck: label guides, the label stays on the disk, a bigger remote
- **Label guides:**
  - The label editor's Adjust tool used to show a round vinyl-record guide for floppy labels. It now shows the disk's real label shape, 70.8 × 50.6 mm, with a "▲ shutter end" marker so you know which edge goes into the drive first.
  - Create art now makes floppy labels in that same shape (it used to make them square) and shows the same guide.
- **The label stays on the disk:** the disk turns as one piece on its way from the shelf to the drive, with no separate label face swapped in halfway.
  - In the drive the label reads the right way up.
  - Standing shutter-down on the shelf, the label is upside down, the same as a real disk.
  - The shelf's info window shows the disk label side up, so you can read it there.
- **Bigger remote:** the MT-90s style remote now has its own scale and fills the space beside the drive, about twice its old size, so the LCD and keys are easy to read. The key names are bigger and bolder, and the DISPLAY key has a symbol.
- **Correction:** the label is now stuck on like a real disk's, reading the right way up with the shutter at the bottom. Disks on the shelf and in the info window read normally. In the drive, shutter first, the label is upside down. The label editor's marker now reads "▼ shutter end" along the bottom edge.

### Neo Geo artwork: MVS stays MVS, AES finds its box by name and wraps it
- **MVS carts use only their MVS label:**
  - The picture must be named for the set (or its parent), from the artwork folder or a scanned folder or zip of labels.
  - A cart never takes a picture matched only by the game's title, and never one marked "AES" in its name.
  - With no label, the cart shows the plain silver SNK end label.
- **AES carts look for the set name first, then the game's name:** "Viewpoint.jpg" or "Viewpoint AES box.jpg" will do for viewpoin. Words like AES, box, cover, front and label in a file name are ignored for matching, and pictures marked "MVS" are skipped.
  - This applies to box art and labels, in the artwork folder's covers/boxart and labels folders, and in scanned folders or zips.
- **Wraparound box scans:** a scan of the whole AES box (back | spine | front, about 1.77 : 1) now goes right round the box. The front is on the lid, the printed spine faces out on the shelf, the back is on the back of the box, and the cart's sticker shows the front.
- **Box art scanning:** Settings > Arcade has a new **Box art** row (Folder… / Zip… / Clear) next to Board photos, Marquees and Cart labels.

### User manual
- **In the app:** a new **?** button next to Settings, **F1**, and **Help > User Manual** open the Digi-Deck user manual in its own window, with a contents list down the side. It covers the decks, shelves, editing and artwork, mixtapes, the floppy (MIDI) and arcade decks, every setting, troubleshooting and credits.
- **Where it lives:** the manual is written in `docs/MANUAL.md`. `python3 tools/build-manual.py` builds the in-app copy (`assets/manual/manual.html`).
- **README:** now has setup steps for the floppy (MIDI) deck and the arcade deck (MAME, ROM sets and BIOS files, CPS-3 discs, DSF sets, artwork), and a link to the manual.

## Arcade editing, music sets, pause tapes

### Arcade: Edit info like the other decks
- **One dialog, saved once:** right-click a game (or **Edit info** in its info window). Changes wait until you press **Save**; Cancel, ✕ or Escape inside the crop tool no longer close it or throw changes away.
  - **Name** can be edited (clear it to go back to MAME's name).
  - A preview shows the cart / box / board and its marquee as you change them.
- **Every picture can be adjusted, with a guide in its real shape:** each slot has Choose…, Adjust… and Clear.
  - Guides: the marquee strip, the board with its edge connector, the CPS-3 disc with its centre hole, the box front (or the whole wrap), and the label at the size it is drawn.
  - **CPS-3 CD slot:** new, for the disc that sits in the CD case.
- **Chosen pictures are saved properly:** they are copied into Digi-Deck's own folder (`art/arcade`), so they no longer depend on the original file staying put. Pictures already chosen are copied in once, the first time the app starts.
- **The shelves keep your place:** after any change they redraw where you were, with your search kept.
- **Rescan ROMs** button on the shelves: adds new sets, finds moved ones, and takes off games whose file is gone.
- **Shelf order and size:** regular boards read A to Z from the top left, and their shelves are a little bigger.

### Arcade player
- **No more marquee flicker:** the deliberate "neon flicker" effect is gone, and the marquee is drawn once and kept instead of being redrawn whenever the window changed size.
- **Fewer buttons:** "Add ROMs" / "Add ROM folder" are gone from the arcade top bar, and the open buttons from the empty player. Adding and rescanning ROMs is done from the shelves.

### Atomiswave music sets (DSF and GENH)
- **Why yours didn't show up:** the DSF sets in the atomiswave folder (Dolphin Blue, Demolish Fist, Guilty Gear X and Isuka, The Rumble Fish, Ranger Mission, Salary Man Kintarou, Sports Shooting USA, Knights of Valour - The Seven Spirits) belong to games whose ROMs aren't on the shelf. A DSF set used to be attached only to a game that was already shelved, so they were never offered.
- **Music sets now go on the shelf on their own:** adding or rescanning a folder finds DSF sets (zips or folders) and matches them to their game by the zip name or the game named inside. This includes loose names like "Rumble Fish, The" and "Salary Man Kintarou". Such a board plays in Tracks mode; add the ROM too for Game and Attract mode.
- **GENH sets play:** some rips (Extreme Hunting) are GENH audio rather than DSF. These are now read (PCM 8 / 16-bit and Yamaha AICA ADPCM), resampled, and short looping pieces play through their loop once.
- A DSF-backed game no longer shows MAME's "may make no sound" warning.

### Mixtapes: recorded as heard, and pause tapes
- **As heard:** the recorder now takes the playing deck's sound after its effects (crackle, needle drop, wow), not the clean signal.
- **Pause tape:** pausing the deck that is being recorded holds the tape, with the REC light still on. Playing again carries on seamlessly with no gap in the recording. Tested: 4 s + 4 s of play with a 4 s pause between gives an 8 s side with no silence.

### Library folders and backups
- **Pictures by deck:** pictures saved by any deck go in their own folder (`art/vinyl`, `art/cd`, `art/cassette`, `art/arcade`…). Backups keep the same layout (`files/<deck>/`).
- **Backups include the arcade:** the shelves and their chosen pictures are saved and restored (backup format 2; older backups still restore).

### IGS PGM: findings
- **M1 has no PGM data:** M1's database contains none of the PGM games, so there was never M1 information to load for kov, ket, ddp2, olds, orlegend and the rest. All PGM games use the slower sound-test walk.
- **A PGM-only music core is possible:**
  - From the PGMTech notes: the PGM's Z80 has no ROM of its own. The 68000 copies the sound driver into the Z80's 64 KB RAM at boot, then sends commands through three latches, where latch 1 raises an NMI. The sound chip is an ICS2115 playing from the sample ROMs.
  - We confirmed this on Ketsui: we captured the driver from the Z80's RAM after boot. The 68000 releases the Z80 at frame 5.
  - A core needs: a Z80, an ICS2115, a one-time RAM snapshot from MAME per game, and each game's command codes. The codes are learned by watching the latches while the game plays.
- **Not built in this update.**

### Fixes
- Escape inside the crop tool closed the editor behind it, for every deck. It now only closes the crop tool.

## IGS PGM: Digi-Deck's own sound core

### What it is
- **A sound core of our own:** PGM music now plays through a core that is just the board's sound section, without MAME:
  - the Z80 sound CPU, using the MIT-licensed z80-emulator;
  - an ICS2115 written for Digi-Deck from the PGMTech hardware notes, following MAME's model of the chip;
  - the three sound latches with the NMI, and the chip's timers driving the Z80's interrupt.
- **How it gets a game's music:** the PGM's Z80 has no ROM, so the music has to come from what the main 68000 gives it.
  - Once per game, MAME runs the board silently. It copies the Z80's RAM the moment the sound driver is loaded, then steps through the sound test and notes everything the 68000 sends for each number: latch writes, and data written straight into the Z80's RAM.
  - Cave's games (Ketsui, Espgaluda, DoDonPachi DaiOuJou) upload each piece of music (16-21 KB) when it is asked for, and the capture records that upload too.
- **Track list:** each captured number is played in the core for up to 12 seconds. Music keeps playing and keeps striking notes; effects and voices stop.
  - Each track gets a level, so pieces play at a similar loudness.
  - Identical numbers are dropped.
- **Playing:** a piece starts in under a second and renders about 11× faster than real time. It plays in full (no more stopping where the game's sound test fades it out) and loops up to the chosen length. Effects end on their own.
- **Start a game** and **Attract mode** still use MAME.

### Checked against MAME
- **Same chip writes:** from the same RAM copy and the same input, the core makes the same sequence of writes to the sound chip as MAME, at the same microsecond, for the 10 seconds before Ketsui's first command.
  - After that the only difference is when a finished voice is noticed: MAME notices it at its next 50 Hz sound update, while the core notices it at once.
  - Over a 20-second run with music, the write counts are 38,770 (MAME) and 38,776 (core).
- **Sound:** a single sample correlates 0.89 with MAME's waveform, with the same pitch and spectrum. Music follows MAME's loudness shape (0.94 correlation) with the same spectral balance.
- **Ketsui:** the capture and the track list together took 66 seconds. They found exactly the 12 pieces of music in the list that came with the app (codes 0-10 and 12), plus 42 effects and voices. The capture is 85 KB.

### Notes
- **Sample ROMs:** read from your zips by CRC, the way MAME finds them (the PGM BIOS samples, and the game's own at MAME's offsets). Nothing big is copied.
- **Fixed on the way:** the Z80 library cleared IFF2 on an NMI, which would have left interrupts off after the driver's RETN. The core takes NMIs itself.
- **Not yet tested:** IGS's own games (Knights of Valour, Oriental Legend, Dragon World 2…). Their sound driver is different from Cave's. The capture doesn't depend on the driver, but it hasn't been tried on them yet. If a game's sound test sends nothing, Digi-Deck falls back to the older listening scan.
- **Tests:** two new ones. A tiny Z80 program drives an ICS2115 voice and is checked for pitch, pan and the NMI; and a capture log is split into codes.

## IGS PGM: all the music of IGS's own games

### Why the sound test wasn't enough
- **The test menu is the BIOS's:** on IGS's own games it is the PGM BIOS's test, not the game's. Its Music Test only plays the BIOS's tunes (`10 FF 02 00` every time, whatever you press), so walking it can't find a game's music. This is the main reason the old scan worked so badly on these games.
- **The game's music lives in banks in its program ROM:** a bank is a table (marker `0084` / `0086`, then pointer and length pairs). When a scene needs it, the 68000 copies the whole bank into the Z80's RAM from `0x8000`, puts each slot's address at `0x70`+ and the count at `0x52`, then sends `10 FF slot 00`.

### What Digi-Deck does now
- **Boot once:** MAME starts the game once, silently, for 30 seconds of game time (5 to 6 seconds of real time). That loads the game's own sound driver: the 68000 halts the Z80, replaces its whole 64 KB with the new driver, and restarts it.
- **Read the banks:** Digi-Deck copies the 68000's ROM space and finds every bank table in it.
- **Upload them in the core:** each bank and slot becomes a track. The core uploads it exactly as the game does and plays it.
- **Fallback:** Cave's games (Ketsui and others) still use the sound-test capture, which works for them.

### Results
- **Oriental Legend:** 50 pieces of music and 6 jingles from 9 banks, in 44 seconds.
- **Knights of Valour:** 36 pieces and 5 jingles from 35 banks, in 31 seconds.
- **Dragon World 2:** 6 pieces and 3 jingles from 2 banks, in 12 seconds.
- **Ketsui:** unchanged, 12 pieces by its sound test.
- Captures are 50 to 120 KB. A piece starts in 1.2 to 1.7 seconds.
- **Checked:** after a synthetic bank upload, the Z80's RAM (the count, the pointers, 32 KB of song data and the driver's own variables) matches the game's real upload byte for byte. The note count afterwards was 47 against 48 for the real upload, which is just timing.

### Fixes in the core
- **Z80 halt and restart:** the 68000 halting and restarting the Z80 (`C00008`; `5050` restarts it and resets the sound chip) is now modelled, so a game's own driver starts properly.
- **Count and pointers:** these are written on their own. One block across `0x52`–`0x7F` wiped the driver's own variables, which silenced everything.
- **Settling time:** a freshly started driver gets 3 seconds before it is sent anything.
- **Level:** pieces are levelled to a peak of 0.6, for headroom.

### Not covered yet
- **Later IGS games** (Martial Masters, The Gladiator, Puzzli 2, probably Knights of Valour 2 and others from about 2001 on) use a newer driver. Their music is stored packed (the uploads are in the ROM only as fragments at odd offsets), so reading it needs the game's unpacking routine. They keep the older listening scan for now.
- **Oriental Legend Special (`olds`) and Photo Y2K:** these sets don't start in the MAME version here. A file MAME expects is missing from the zip (`ram_dump` for olds; three ROMs for photoy2k). In the app, MAME's own message says which.

### Tests
- New: a bank table in a small test ROM is found, and the upload built for a slot (count, pointers, data, play message) is checked.

## IGS PGM: the later games, hidden tables, and Cave's other games

### The later IGS driver (about 2001 on)
- **How it was found:** reading Martial Masters' 68000 code showed how it loads music (its routine at `0x13680C`).
  - Each scene has a list of 18-byte song descriptors: a small map, a grid of sub-sequence lengths, and the body.
  - The loader rebuilds each song in the Z80's RAM from `0xA600`, as the header, the map, the grid of pointers worked out from the lengths, then the body.
  - It puts the song addresses at `0x70`+, the count at `0x52`, and the scene's instrument table (0xDC0 bytes) at `0x6840`.
  - The second byte of the play command is the volume. Pieces are played at full volume and levelled by the player.
- **Exact:** Digi-Deck now rebuilds the same thing from the ROM. Against Martial Masters' real upload it matched exactly: 19,026 bytes, none different.
- **Finding the scenes:** a scene's descriptor list either sits right before its instruments (Martial Masters, The Gladiator, Puzzli 2), or is set up in code as `PEA instruments`, `PEA count`, `PEA descriptors`, `JSR` (Knights of Valour 2, DoDonPachi II). Both are found.

### Games that hide their tables: watch mode
- **Which games:** Knights of Valour Super Heroes and Quan Huang San Guo get their music addresses from the protection chip, XOR-scrambled.
- **What happens:** for these, MAME plays the game for three minutes of game time, with coins and random play. Whatever music the game loads, Digi-Deck keeps, slot by slot. It's a partial list.

### Cave's other games
- **Espgaluda, DoDonPachi III and Dai-Ou-Jou** use the same test menu as Ketsui, so they now walk their sound test the same way. Espgaluda gives 12 pieces.
- **Cave's messages** are written as 8 bytes (the 4-byte message and 4 more bytes after it) and are now read that way.

### Fixes
- **The cut point:** the preamble now ends after the game restarts the Z80 with its own driver, and before the first music upload. Before, Puzzli 2 carried a scene that was already playing into every track.
- **Follow-up messages:** messages the game sends right after a play command are replayed too (Puzzli 2 sends `13 BF 00 00`).
- **The worker:** it boots up to where the game first loads music, so sounds from before that have ended.

### Your PGM sets (this MAME)

| Game | Music | From |
|---|---|---|
| Oriental Legend | 50 | 9 banks |
| Oriental Legend Super Plus | 35 | 8 banks |
| Knights of Valour | 36 | 35 banks |
| Knights of Valour Plus | 36 | 35 banks |
| The Killing Blade (and Plus) | 34 | 22 banks |
| Dragon World 2 | 6 | 2 banks |
| Knights of Valour 2 | 65 | 12 song sets |
| Knights of Valour 2 Plus | 46 | 15 song sets |
| Knights of Valour 2 (100) | 47 | 14 song sets |
| The Gladiator | 44 | 12 song sets |
| Demon Front | 30 | 7 song sets |
| Happy 6 | 29 | 6 song sets |
| S.V.G. | 20 | 4 song sets |
| Martial Masters | 19 | 3 song sets |
| DoDonPachi II | 19 | 9 song sets |
| Puzzli 2 | 15 | 5 song sets |
| Ketsui | 12 | sound test |
| Espgaluda | 12 | sound test |
| Knights of Valour Super Heroes | 6 | watch mode (partial) |
| Knights of Valour Quan Huang San Guo | 5 | watch mode (partial) |

- **Not covered:**
  - **Alien Challenge** isn't on the PGM sound hardware; MAME lists no ICS2115 ROMs for it.
  - **Oriental Legend Special** and **Photo Y2K** don't start in the MAME version here because files are missing from the zips.
- **Track lists** take 12 to 80 seconds to build. A piece starts in 0.7 to 2 seconds.

### Tests
- The new test checks that a song set is found in a small test ROM and rebuilt as the loader does (header, map, pointers, body, count, instruments), and that a watched load becomes one track per slot.

## .7z support for ROM sets

- **Digi-Deck can now read .7z itself, not only MAME.** MAME always read .7z sets, but Digi-Deck's own readers only understood .zip:
  - the PGM sound core's sample ROMs;
  - DSF and GENH music sets;
  - artwork packs;
  - the Q-Sound support file.
- **How:** these now open .7z through 7-Zip 24.09, compiled to WebAssembly (the 7z-wasm package, LGPL; credited in About and THIRD_PARTY_NOTICES).
  - It runs as a short child process, so the rest of the code reads a .7z exactly like a zip: by name, or by CRC the way MAME finds ROMs.
  - A .7z is unpacked once into the temporary folder (`digi-deck-7z`), keyed by its path, size and date, and reused after that. Sets unused for two weeks are cleared away.
- **Lookups:** where Digi-Deck looks for a set by name (the PGM BIOS and parent sets, DSF sets in the DSF folder, qsound / qsound_hle), it now tries `.7z` as well as `.zip`.
- **File pickers:** the DSF set and picture-pack pickers accept .7z.
- **Player label:** the info panel shows the set's real file name (`orlegend.7z`) instead of always saying `.zip`.
- **Tested:**
  - Oriental Legend and the PGM BIOS repacked as .7z gave the same 50 pieces of music, and played inside the app.
  - Dolphin Blue (DSF) and Extreme Hunting (GENH) as .7z went on the shelf and played.
  - A new test packs a small .7z and reads it back by name and by CRC.

## Arcade: picture guides, the Neo Geo spine, and straightening board photos

### Adjust guides
- **CPS-3 cart label:** Adjust now uses the label's real shape (93 % × 78 % of the 118.6 × 58.6 mm cart, about 2.41 : 1). It shades the bottom 18 %, which the CAPCOM / CP III strip covers on the cart. Before, the shape was measured from a drawing of the whole CPS-3 set (cart and disc), which could give the wrong one.
- **AES box art:** a full back · spine · front scan is cut at the box's real widths (160 + 42 + 160), shown as three outlined areas, with the spine named up its length. A front-only picture says the spine is drawn by the app.
- **The crop tool:** it can now show plain outlines (no dimming), shade parts that end up covered, and write a narrow area's name up its length.

### Neo Geo on the player
- **Always the spine:** MVS shows its end label (as before), and AES now shows its box spine, turned to read left to right, instead of the marquee. The Edit info preview shows the same strip.

### Straighten board photos (new)
- **Where:** a new button on the shelves, and **Straighten…** on the board photo in Edit info.
- **What it does:** makes photos of real boards, taken at an angle, flat and square-on, with the edge connector on the right.
- **How:**
  - **Finding the board:** the background colour comes from the photo's border. The board is whatever differs from it (Otsu's threshold on the colour distance), as the biggest patch with gaps closed.
  - **The corners:** they come from the outline (convex hull), read along the board's own axes (its tightest-fitting rectangle), so a turned board still gets the right four.
  - **Flattening:** a perspective warp (homography, bilinear sampling) takes the board to a rectangle its own size.
  - **Turning:** it turns the board so the gold connector fingers are on the right, when they can be seen.
- **Only geometry:** the photo's own pixels are moved and nothing is redrawn. That keeps chip markings, labels and traces genuine, which an AI image model (such as Nano Banana) can't promise, and it needs no account, key or cost.
- **Batch:** straighten every regular board, then check them all in a grid. A tile outlined in amber is one with no connector seen. **Adjust…** (the corner editor: four draggable corners, a live result, find again, whole photo, turn) and **Original** (put the original back) are on each tile. Originals are kept (`pcbOrig`), and straightening again starts from the original.
- **Tested** on a synthetic photo: a board tilted 12° in perspective on a wood-grain table, with a shadow and uneven light, 2400 × 1800 px.
  - **Corners:** found within 4 px of the true ones (14 px at the corner blurred by the shadow).
  - **Connector:** found and turned to the right.
  - **Speed:** detection 0.3 s, warp 0.1 s.

## Arcade: Sega NAOMI

- **Its own shelf:** NAOMI, NAOMI 2, NAOMI GD-ROM and Hikaru games (MAME lists about 330, the boards with the AICA sound chip) were sorted with the ordinary boards. They now have a **Sega NAOMI** shelf, with NAOMI chips on the drawn board and the board photo when there is one.
- **Playback:** the same as the Atomiswave. A DSF set (or a Dreamcast DSF set of the same game) plays through the Dreamcast sound core, track by track. Sets are found the usual ways: named for the game in a ROM folder, the DSF sets folder, or **Open a DSF set** in the game's panel. Without a set, the panel says so, and **Start a game** / **Attract mode** use MAME.
- **Matching names:** a set named for the game's title before its subtitle is matched now too ("Marvel vs. Capcom 2.zip" is MAME's "Marvel Vs. Capcom 2: New Age of Heroes").
- **Your Guilty Gear X set:** it was in the Atomiswave folder but is a NAOMI game. It now lands on the NAOMI shelf. Tested: all 33 tracks list, and track 2 plays (25 s rendered, normal level).
- **BIOS:** naomi, naomi2, naomigd and the other NAOMI BIOS sets are recognised as BIOS files, not shown as unknown.
- **Straighten board photos** now includes NAOMI boards.
- **Test added** (36 pass).

## Arcade: Sega Model 1, Model 2 and Model 3

- **Their own shelves:** the 160 Model 1, 2 and 3 games MAME lists (Virtua Fighter, Virtua Racing, Daytona USA, Sega Rally, House of the Dead, Virtua Fighter 3, Scud Race…) were on the ordinary boards shelf. Each system now has a shelf, with its chips on the drawn board (V60 / i960 / PowerPC 603, the 68000 and MultiPCM or SCSP) and the board photo when there is one. **Straighten board photos** includes them.
- **Model 2 music works now:** these boards take no sound latch. The main CPU sends the sound driver MIDI bytes through the SCSP, and a piece of music is AD 10 and its number (read from what Virtua Fighter 2 sends in its attract mode). Before, Digi-Deck found nothing to send to and the tracks were silent. Track lists and names come from M1's database (80 of the 88 Model 2 games, 54 of 62 Model 3, 9 of 10 Model 1).
- **Tested with your sets:**
  - Virtua Fighter 2, Rail Chase 2 and Sonic Championship all play their pieces (silent before the code, music after). Samples are included.
  - Model 3 uses the same MIDI route, but couldn't be tested: your Scud Race set is missing 5 files for MAME 0.264.
  - Model 1 couldn't be tested either: Virtua Fighter, Virtua Racing and others need `model1io.zip` / `m1comm.zip`, which aren't in your folder.
  - Several other Model 2 sets are incomplete or are clones without their parent: House of the Dead, Sega Rally, Fighting Vipers, Virtua Cop, Manx TT.
- **Device sets** (model1io, model1io2, m1comm, m2comm, segabill) are recognised, not shown as unknown.
- **tools/arcade-gamedb.py** sorts these systems by MAME source file, so a rebuilt game list keeps them.

## Arcade: NAOMI carts

- **Drawn like the real carts** (from your photos): the ivory NAOMI cart (NAOMI 2: dark grey).
  - **Shape:** the round boss across the middle, standing out past both long edges; four screw holes; two vent grilles; the rows of small square pads; the tab on the left end with the serial sticker.
  - **Label:** SEGA and © SEGA with the year, the NAOMI logo with its red O (NAOMI 2 with its 2), the part number, the red rule and the game's name in capitals. GD-ROM games show their real GD number from MAME (GDL-0008 for Capcom vs. SNK 2), the others an 840-… number.
  - **Your own label:** a label picture set in Edit info replaces the drawn label. Adjust uses the label's shape (about 2.8 : 1).
- **The NAOMI shelf** now holds these carts standing up, instead of board photos. Straighten board photos no longer includes NAOMI.
- **GD-ROM games** (87 NAOMI GD-ROM and 45 NAOMI 2 games):
  - Plugged in, the cart has a GD-ROM drive attached, matching its colour, with a lid, a round window, GD-ROM / SEGA, vents and a green light.
  - The game's disc spins in the window while music plays. It uses the disc art found for the game, or the one set in Edit info (new: "GD-ROM (disc art)"), and the title art otherwise.
- **The game list** now records which NAOMI each game is (NAOMI, NAOMI 2, GD-ROM, Sega System SP). System SP carts say SYSTEM SP on the label.

### NAOMI: the whole unit, and a closer cart
- **The NAOMI itself:** what stands on the shelf and plugs into the player is now the NAOMI unit seen from above, at its real proportions (13.4" × 10.6").
  - **The case:** ivory, with ribbed vents down the right side and the long curve sweeping from the side round to the front.
  - **The front left:** grooves, the speaker grille, the serial sticker and the NAOMI badge.
  - **On top:** the game's cart, in its tray across the back.
  - **GD-ROM games:** the drive stays attached as before, cabled to the unit, with the disc spinning.
- **The cart redrawn** to the label photos' measurements.
  - **The body:** about 2.04 : 1, with the round boss standing out past both long edges.
  - **The label:** 60 % of the width and a quarter of the height, with the red rule halfway down, and the logo and title at the photos' sizes.
  - **The details:** eight rows of vent holes each side, screw sockets in the corners, the small square pads, the end tab, and the serial sticker with its number in two lines.
  - **Adjust:** now uses the label's real shape (about 4.7 : 1).

## Arcade: system logos, and the standard F3 label

- **System logos in the player:** the hardware panel (under SOUND HARDWARE / BOARD) shows the system's logo in the space that was empty. Logos: Neo Geo MVS, PGM, Capcom (CPS-1 and other Capcom boards), CP System II, CP System III, Taito F3, Mega System 32, Atomiswave, NAOMI, Sega Model 2, Sega Model 3.
- **Fixing the logo files:**
  - **White backgrounds** (CP System II, Model 3) were made clear, flood-filled in from the edges so whites inside the logo stay.
  - **Black lettering** (NEO·GEO MVS, NAOMI, ATOMISWAVE, TAITO F3 PACKAGE SYSTEM) was turned light so it reads on the dark panel.
  - **The Model 2 SVG** keeps its artist's credit.
- **Taito F3 label:** the cart now carries the real standard label.
  - **Layout:** the F3 logo, the red bar, the game's name in heavy condensed capitals with TM, the red rule, and the Handling Precautions text.
  - **Fonts:** Windows uses Bahnschrift Condensed where it's installed.
  - **Your own label:** a label set in Edit info still replaces it.

### Logos: CPS-1 and PGM2, square banners
- **CPS-1** shows the Capcom Play System logo; Capcom's other boards keep the plain Capcom logo.
- **PGM2** shows its logo (the silver script on black, its frame kept).
- **PGM and Mega System 32** are back to their square corners.

## Arcade: Sega Model 1 music, and IGS PGM2 track lists

- **Model 1 plays now:**
  - **How it's reached:** Model 1 boards talk to their sound board through a serial port (an i8251), not a latch, so Digi-Deck found nothing to send to before. The driver underneath is the same Sega MIDI driver as Model 2. Music is AE 10 and the piece's number, read from what Virtua Fighter sends in attract mode. Digi-Deck now sends it that way.
  - **Tested on your sets:** Virtua Fighter is silent until a code is sent, then each code plays its own piece (Game start, Advertize, the short jingles). A sample is included.
  - **Still missing:** Virtua Racing and Wing War need `m1comm.zip`, which isn't in your Model 1 folder.
  - **Star Wars Arcade** runs, but M1 has no track list for it, so it builds one the usual way.
- **PGM2 track by track (new):**
  - **How it works:** PGM2 has no sound CPU. The ARM drives a Yamaha YMZ774, whose own sequencers play the music from the sound ROM. Digi-Deck starts a sequence the way the games do: page 1, sequencer 7's volume and pan, the sequence number, then the start bit (stopped with 57 00).
  - **Keeping the game out:** the game keeps writing to the chip from its interrupts even with its CPU held. Once Digi-Deck takes over, those writes are steered to an unused register.
  - **Finding the music:** sequences run from 0 to 7FF, and most are effects and voices. The first time, every one is tried for 2.5 s, and those still sounding go on to the usual 12-second music check, which drops repeats. It takes about 10 to 13 minutes, once per game.
  - **Tested with your sets:**
    - Knights of Valour 2 New Legend: 79 pieces of music, mostly 2EA to 339, plus 86 jingles and effects.
    - DoDonPachi Dai-Ou-Jou Tamashii: 17 pieces, 57 to 6A.
    - Samples are included.
  - **On the shelf by default:** PGM2 games now go on the shelf even with "Only games in M1's database" on.

## Arcade: every system shelved, full names on labels, Capcom moulded in

- **Every system with its own shelf is shown** whether or not M1 knows the game: Neo Geo, CPS-1/2/3, PGM, PGM2, F3, Mega System 32, Atomiswave, NAOMI and Model 1/2/3. The "Only games in M1's database" rule now applies only to the ordinary boards (where it still lets through games with a taught sound test or a track list).
- **Full names on labels:** every label Digi-Deck draws (CPS-1, CPS-2, CPS-3 cart and disc, Neo Geo end labels, PGM, F3, Atomiswave, Mega System 32, NAOMI and the general carts) now uses the game's full name exactly as in its Name field, no longer a shortened form. Spines and marquees keep the short form so they still fit.
- **Capcom logo moulded into the CPS shells:** the CAPCOM lettering moulded into the CPS-1 and CPS-2 cases is now the Capcom logo, taken from the logo picture and recoloured in the shell's own colour. Its outline is a shallow recess and its letters stand up out of it, lit from the top left, so it reads as part of the plastic on grey, blue and green shells alike.

## Console player, step 1: the library

A new player, **Console**, for game music from home consoles (US models): NES, Super NES, N64, GameCube, Game Boy, GBA, DS, 3DS, Master System, Genesis, Game Gear, Saturn, Dreamcast, PlayStation and PS2. Each console has its own shelf.

- **Adding music:**
  - **Formats:** NSF/NSFe, SPC, VGM/VGZ, GBS, the PSF family (PSF, PSF2, SSF, DSF, USF, GSF, 2SF) and streamed formats for GameCube, 3DS and PS2.
  - **Where from:** loose, in folders, or inside .zip, .rar/.rsn and .7z archives. RAR is read by the same 7-Zip as .7z.
  - **Which shelf:** the rip's own data decides. PSF version bytes, SPC and NSF headers, and for VGM the chips it uses and its GD3 system name, so Genesis, Master System and Game Gear go to the right shelves.
  - **Names and tracks:** names come from the tags. Tracks keep their titles and lengths. Copyright fields like "1990 Capcom" are split into year and publisher.
- **The shelves:**
  - **Spines out:** each game stands spine out at its case's size. NES, Super NES, Genesis, Game Boy/GBA, DS, 3DS and Saturn use your measurements; the others are close estimates until each console is drawn.
  - **Spine art:** the real spine scan when there is one, else a plain spine with the title.
  - **Shared tools:** the same magnifier, game card (box front / back / cart / disc, and the track list) and Edit info (name, year, publisher, console, each picture) as the other shelves.
- **Box art from the LaunchBox Games Database:**
  - **Get box art:** downloads LaunchBox's Metadata.zip once (refreshed monthly) and reads it as a stream straight out of the zip. Only the 16 platforms used here are kept, in a small index.
  - **Matching:** each game is matched by name (alternate names too, II = 2, close spellings).
  - **Pictures:** the box front, back, spine, cart and disc are fetched once, US region first, and kept in Digi-Deck's folder. Pictures set by hand are never replaced.
  - **Offline:** if LaunchBox can't be reached, you can choose a Metadata.zip you already have.
- **Not yet:** playback, the consoles themselves and the CRT TV. Those are the next steps. The player shows a placeholder for now.
- **Tests:** a new test covers sorting and tags across NSF, SPC, GBS, VGM/VGZ (Genesis and Game Gear) and a PSF set in a zip, plus LaunchBox matching and US-first picture choice (37 pass).
- **Sega Saturn case (early, from your photos):**
  - **Front:** the US long case is drawn front on, with the black ribbed hinge strip down the left, the clear margin, the lid's four round clip tabs, and a clear-plastic sheen. The cover art shows under the lid.
  - **With no cover art:** the empty case shows its tray, matching your photo: the step a third of the way down, the round disc recess and the toothed hub.
  - **Spines:** jewel-case spines (Saturn, PlayStation, Dreamcast) now look as if seen through the clear plastic edge.
  - **Your photos:** kept in docs/reference/consoles/saturn for when the Saturn itself is drawn.
- **NES box (early, from your photos):**
  - **With cover art:** the scan goes on a card box: a faint fibre texture, worn edges.
  - **Without cover art:** the black-box design the early NES games shared. Pixel art on black, the title in red heavy capitals, the red Nintendo badge with ENTERTAINMENT SYSTEM in yellow, the genre burst at the bottom left, and the gold seal at the bottom right.
  - **Spine:** without a spine scan, a black side with the title in red running down it, as in your photo.
  - **Your photos:** kept in docs/reference/consoles/nes.
- **Super NES box (early, from your photos):**
  - **Without cover art:** the design every US box shared: black, the wide art window with the title in a yellow block, the red tab on the top edge, LICENSED BY Nintendo, the dotted line down the right, the purple tab, the striped "S" logo, the seal, and SUPER NINTENDO over the red ENTERTAINMENT SYSTEM bar.
  - **Spine:** the long side, black with the title block and the striped logo, as in your photos.
  - **On the shelf:** SNES boxes stand on their short end, so the long side faces out.
  - **Your photos:** kept in docs/reference/consoles/snes.
- **Genesis case (early, from your photos):**
  - **The case:** black plastic, with the cover under a clear sleeve (sheen and bright edge).
  - **Without cover art:** the grid design of the early US releases: the art window, the SEGA GENESIS 16-BIT CARTRIDGE badge across its top edge, the title below in the pink brush-style capitals, and the gold seal.
  - **Spine:** the grid, the title running down it, and the SEGA GENESIS badge stood on end, as on Streets of Rage.
  - **Your photos:** kept in docs/reference/consoles/genesis. They also cover the cartridge and the open case for later.
- **DS and 3DS cases (early, from your photos):**
  - **The case:** the plastic shell (black for DS; white and thinner for 3DS) round the insert, under its clear sleeve.
  - **Without cover art:** the insert's white band down the left, with NINTENDO DS stood on end, the DS screens mark, and the thin blue line. On 3DS the logo is red.
  - **Spine:** white, with the logo at the top and the title running down.
  - **Shape:** the cases are now the right way round, 135 mm wide by 122 mm high.
  - **Your photos:** kept in docs/reference/consoles/ds.
- **Game Boy, Game Boy Color and Game Boy Advance boxes (early, from your photos):**
  - **Without cover art:** the silver band down the left with the red Nintendo badge and GAME BOY running up it (GAME BOY COLOR with its coloured letters for Color games), the art panel, the ORIGINAL GAME BOY GAME PAK mark, the seal and the Nintendo badge.
  - **GBA:** same box, with GAME BOY ADVANCE on its band.
  - **Spine:** the side next to the band, with the logo at the top and the title running down.
  - **Telling Color games apart:** they're picked out by LaunchBox's platform once box art has been fetched.
  - **Your photos:** kept in docs/reference/consoles/gameboy.
- **Master System:** uses the Genesis case, as you said. Without cover art it has the white grid of the US Master System covers and a SEGA MASTER SYSTEM badge, and the same spine layout.
- **Game Gear box (early, from your photos):**
  - **Box:** a tall card box, 11 × 15.6 × 2.45 cm (your measurement).
  - **Without cover art:** the early US design: the art with the title across the top in red, and the dark blue band at the foot with SEGA, GAME GEAR in big slanted white letters, PORTABLE VIDEO GAME SYSTEM and the gold seal.
  - **Spine:** the blue side, with the title running down it in red and GAME GEAR at the foot.
  - **Your photos:** kept in docs/reference/consoles/gamegear, including the later magenta-striped style and the hang tab, for when the Game Gear is done properly.
- **N64 box (early, from your photos):**
  - **Size:** your measurement, 7" × 4 7/8" × 1 1/4". It stands on end, so its long side faces out, like the SNES.
  - **Without cover art:** the art across the front with the title, the orange corner at the top right with NINTENDO64, the cube N (green, red, blue, yellow) and "Only For", and the rating box.
  - **Spine:** the art's colours, the title along it, and the white tag with the cube N at the end.
  - **Your photos:** kept in docs/reference/consoles/n64. They also cover the carts and the box trays for later.
- **PS2 and GameCube: standard DVD cases** (135 × 190 × 14 mm), as you described:
  - **The case:** black plastic, rounded corners, the cover under the clear sleeve.
  - **Disc size:** each console's disc size is recorded (5" for PS2, 3" for GameCube) for when the case opens in the player.
  - **Without cover art:** PS2 has the black band across the top with the PlayStation 2 wordmark, and a black spine with PS2 at the top. GameCube has a silver band with the cube and NINTENDO GAMECUBE. That one is drawn from memory, so a photo of a US GameCube cover and spine would confirm it.
- **PlayStation (and Dreamcast): the CD player's jewel case.** PS1 games use the same standard jewel case as the CD shelves, drawn by the same code: the case picture, the cover in its window, and the lid's highlights. US Dreamcast games came in the same case, so they use it too. When PS1 playback is built, it will use the CD player's case-opening and disc animation, as you suggested.


## Console player, step 2: sound for every console
- **Playback:** Play on a game's card (or a click on any of its tracks) plays it. Next and Previous, the transport bar, Unplug and Record work as in the other players, and the next track starts when one ends. The last game played comes back when you reopen the player.
- **Seven emulators, built in:** each format plays through the emulator made for it, built into Digi-Deck as WebAssembly. Nothing to install.
  - NES, Super NES, Genesis, Master System, Game Gear, Game Boy: Game_Music_Emu (NSF, NSFe, SPC, VGM, VGZ, GBS), with the Nuked YM2612 for the Genesis.
  - PlayStation and PlayStation 2: Audio Overload SDK (PSF, PSF2), with no BIOS needed.
  - Saturn and Dreamcast: Highly Theoretical (SSF, DSF). It's the same core as the NAOMI player, now with the Saturn's 68000 added.
  - Nintendo 64: lazyusf2 (USF).
  - Game Boy Advance: viogsf (GSF).
  - DS: vio2sf (2SF).
  - GameCube, 3DS and PS2 streams: vgmstream (DSP, HPS, ADP, AST, BCSTM, BFSTM, ADS…).
- **Lengths:** tracks play for the length and fade in their tags. Untagged tracks play for 2½ minutes and fade over 8 seconds. Mini-files load their libraries (_lib, _lib2…) from the same folder or archive.
- **For now, a plain player:** the box, the track, the engine and a level meter. The consoles themselves and the CRT TV are the next steps.
- **Tested:**
  - **With real rips:** NES, Genesis, PlayStation, PS2, Saturn and Dreamcast.
  - **With test tracks made for it:** GBA and GameCube.
  - **Not yet tested:** N64 (USF) and DS (2SF) are built but have no rips to try.
  - **New automatic test:** plays a GBA, a PSG and a GameCube track through their engines.
- **Not yet:** SNSF (Super NES in PSF form). SPC sets play.
- **Fixed:** opening the console player hid the drop area of the other players until a restart.


## Console player, step 3: the Trinitron
- **The TV:** the console player now plays through a mid-'90s Sony Trinitron.
  - **Cabinet:** charcoal plastic, with SONY above the tube and TRINITRON below it on the left. The speaker grille is in the middle and the POWER switch is on the right, with its red standby light.
- **The picture is drawn the way the tube drew it:**
  - **Resolution:** the game's picture is made at the console's own resolution (256 × 224 for a Super NES, 320 × 240 for a PlayStation and so on), then scanned out.
  - **Scanlines:** the beam spreads wider on bright lines.
  - **Phosphors:** the Trinitron's vertical red, green and blue stripes, not a dot mask.
  - **Tube shape:** curved left to right and flat top to bottom.
  - **Damper wires:** the two thin lines across the picture, a third and two thirds of the way down.
  - **Glass:** overscan at the edges, a little glow round bright parts, and the glass a dark grey with the room's reflection on it.
- **What it shows:**
  - **A game:** its title screen from LaunchBox. Failing that it shows a gameplay screenshot, then the box. Failing all three, a title card.
  - **Nothing in:** snow, with the big green 3 of channel 3.
- **The TV's own on-screen text,** in its green blocky lettering:
  - **Changing track:** VIDEO 1 and the track number and name.
  - **Changing the volume:** the volume bar and its number.
- **POWER works:**
  - **Off:** the picture folds to a line and a dot, the standby light comes on and the sound fades out, since it comes from the TV.
  - **On:** it warms back up from a line.
- **Screenshots from LaunchBox:** title screens and gameplay screenshots are now fetched with the box art.
  - **Games that already have boxes:** run Get box art again to add the screenshots.
  - **LaunchBox index:** your existing index is rebuilt once from the Metadata.zip you already have. Nothing is downloaded again.
  - **Edit info:** has two new picture slots, Title screen (TV) and Screenshot (TV).


## Console player, step 4: the Super NES
- **The console:** Super NES games now play on a US Super NES standing in front of the Trinitron. It's drawn in 3D to the real console's size (200 × 242 × 72 mm), from your photos.
  - **Shape:** the ribbed base and the seam round it, the two raised blocks over the controller ports, and the channel between them with the grey EJECT lever.
  - **Buttons:** the purple POWER and RESET sliders, with ON/OFF printed beside them.
  - **Slot:** the slot cover with SUPER NINTENDO ENTERTAINMENT SYSTEM on its sloping front, the slot and its dust flaps, and Nintendo on top at the back.
  - **Front:** the controller ports and the red power light.
- **The cartridge:** your STL model, scaled to a real cart (135 mm across), with the game's label on the front.
  - **Real label:** used when a photo of the real cart (from LaunchBox) shows its label clearly.
  - **Made label:** otherwise a US-style label is made from the box art. It's black, with the Nintendo mark and seal, the publisher's block and the red SUPER NINTENDO bar.
- **It works like the real thing:**
  - **Playing a game:** drops the cart in (the dust flaps part), slides POWER on and lights the red light. The TV goes from snow to the game.
  - **Changing games:** switches off and ejects first.
  - **POWER:** switches it off and on. Off stops the music and the TV goes back to snow.
  - **RESET:** restarts the track.
  - **EJECT, or a click on the cart:** pops the cart out.
- **Other consoles:** they still play on the TV alone, until their turn.
- **New:** three.js (MIT) draws the consoles. Your photos are kept in docs/reference/consoles/snes.


## Console player, step 5: the PlayStation
- **The console:** PlayStation games now play on a US PlayStation (SCPH-1001), drawn in 3D to its real size (270 × 188 × 60 mm) from your photos.
  - **Wings:** the two full-height wings, with the seam round the case.
  - **Lid:** the round lid set into them, with SONY and the PlayStation mark printed on it.
  - **Buttons:** RESET and POWER on the left, with the green light under POWER. OPEN is on the right.
  - **Front:** the memory card slots and controller ports, set back in the middle.
  - **Sides:** the vents down the right-hand side.
- **The jewel case, as in the CD player:** the game's case lies beside the console, with its cover in the same jewel case picture the CD shelves use.
  - **Playing a game:** the case slides in and opens. OPEN lifts the console's lid, the disc rises out of the case and drops onto the spindle, and both lids shut. POWER comes on with the green light and the game comes up on the TV.
- **The disc:** LaunchBox's disc picture when there is one. Otherwise a label is made from the box front, with the PlayStation band.
- **Buttons:**
  - **POWER:** switches off (snow on the TV) and back on.
  - **RESET:** restarts the track.
  - **OPEN, or a click on the case:** puts the disc back in its case and slides the case away.
- **Cartridge models for the coming consoles:** NES, Genesis, Master System, Game Gear, Game Boy, Game Boy Color, Game Boy Advance and N64. They're kept in assets/consoles/models, with their authors and licences in MODELS.md and the third-party notices. The Super NES cart moved to models/snes.
- **Your photos:** the PlayStation and Game Boy Advance photos are kept in docs/reference/consoles.


## Console player, step 6: the Game Boy Advance
- **The handheld:** GBA games now play on an indigo Game Boy Advance, drawn in 3D to its real size (144.5 × 82 × 24.5 mm) from your photos.
  - **Shell:** with the grips behind, the light grey end caps and the L and R shoulder buttons.
  - **Screen:** the black screen lens with GAME BOY ADVANCE under it, and the embossed Nintendo above.
  - **Controls:** the D-pad, START and SELECT, and A and B.
  - **Speaker, light and switch:** the slanted speaker slots, the green POWER light, and the power switch on the bottom edge.
- **Its own screen, no TV:**
  - **Layout:** a handheld has its own screen and speaker, so the TV is put away and the GBA fills the stage.
  - **The picture:** shown on its LCD the way the original's unlit screen looked. Blacks are lifted, colours a little washed out, and the grid shows between the pixels.
  - **Switching on:** the GAME BOY start-up screen comes first.
- **The cartridge:** your GBA cart model drops into the slot at the back, with its top standing above the shell as on the real thing.
  - **The label:** a photo of the real cart from LaunchBox when its label can be found, otherwise one made from the box art with the black GAME BOY ADVANCE strip.
- **Controls:**
  - **POWER:** the switch or the light.
  - **START:** pauses and plays.
  - **A:** restarts the track.
  - **Left and right** (or L and R): change track.
  - **A click on the cart:** takes it out.


## Tested with real rips and romsets
- **Console player:** tested with your own rips. NES, Super NES and PlayStation (PSF) sets play with their track names and lengths. Chrono Trigger shows all 92 tracks, Final Fantasy VII 90.
- **PlayStation XA streams:** PlayStation .xa (and .vag) files now play through vgmstream. Need for Speed - Porsche Unleashed and Dance Dance Revolution 2nd ReMIX show up as PlayStation games.
- **PlayStation .mib:** the DDR games' .mib files (raw PlayStation ADPCM, 44.1 kHz) play too.
- **PlayStation or PS2:** streams both consoles used (.mib, .vag, .ads...) go on the right shelf by the disc serial in the file name. SLPM-86667 is a PlayStation disc and SLUS-20312 a PS2 one.
- **GameCube case with no cover scan:** now looks like the US insert, from your Mario Kart: Double Dash!! photo. It has the black band across the top with the cube and NINTENDO GAMECUBE, the blue ONLY FOR corner, the Official Nintendo Seal and the red Nintendo mark.
- **Names from zophar.net downloads:**
  - Game names drop the "(EMU).zophar" ending.
  - Untagged tracks named like disc files (SLUS-01104_ERA1, ERA2...) lose the part they all share.
- **Arcade sets made for an older MAME:** Digi-Deck now asks MAME once whether a set is whole. If it isn't, it tries the game's other versions (its parent and clones) and runs the first one the files make whole.
  - **Example:** your 2020 Model 3 scud.zip holds the files MAME now calls Scud Race (Australia), so it plays as that instead of failing.
  - **Re-checking:** this is checked again whenever the folder is rescanned.
- **Arcade, tested on your romsets with MAME 0.289:** CPS1, CPS2, Neo Geo, IGS PGM, Model 1 (Virtua Fighter, Virtua Racing, Star Wars Arcade), Model 2 (Virtua Fighter 2), and the Atomiswave and NAOMI music sets play.
  - **Still missing files:** Daytona USA, Sega Rally and Virtua Cop (Model 2), Wing War (Model 1) and Scud Race (Model 3) need files their sets don't have. The app says which file is missing when one won't start.


## Real 3D models for the Super NES, PlayStation and Game Boy Advance
- **Super NES:** now a 3D scan of a real console, with its own photo texture: the wear, the printing and the purple buttons as they are. Your cartridge model drops into its slot.
  - **Controls:** POWER, RESET and EJECT still work. A click is placed by where it lands on the scan, since the scan is one piece.
  - **Red light:** still comes on.
  - **Button movement:** POWER no longer slides.
- **PlayStation:** now your PS1 model, scaled to 270 mm, with its own textures for the console, the lid and the buttons.
  - **Lid:** the model's own lid swings open on its back edge, showing the well and spindle the disc drops onto.
  - **Jewel case and disc:** they work as before.
- **Game Boy Advance:** now the CAD model, meshed part by part.
  - **Parts:** shell, end caps, shoulder buttons, D-pad, START, SELECT, A, B, power light and switch.
  - **Lens:** carries the model's own GAME BOY ADVANCE printing.
  - **Screen:** the LCD under the lens shows the game.
  - **Controls:** the parts are separate pieces, so clicks land on the real buttons. Left and right on the D-pad are worked out from where it's pressed.
- **DS and 3DS game cards:** the models are stored for when those consoles' turns come.
  - **DS card:** your DS card was an exploded view, so it has been put back together.
  - **3DS card:** scaled from centimetres to millimetres.
- **New:** the three.js glTF loader, and models load as .glb files.


## Super NES buttons that move; the PlayStation's lid open while it plays
- **Super NES moving parts:** POWER, RESET and the EJECT lever are now cut out of the scan as their own pieces, so they move.
  - **How they were found:** the buttons by the purple of their plastic in the scan's photo texture, and the lever by where it sits in the channel.
  - **POWER:** slides back to switch on and forward to switch off.
  - **RESET:** slides back and springs forward.
  - **EJECT:** dips at the front and the cart jumps up.
  - **The slots:** the dark slots the buttons slide in show behind them.
- **PlayStation lid:** stays up while a game plays, so you can watch the disc spin.
  - **Disc speed:** it spins up to about 300 rpm while the music plays and runs down when it stops.
  - **Lid underside:** the lid now has one, so it reads as a lid when it's up.
  - **Over the TV:** it hides a little of the TV. The console's picture now reaches up over the TV for it, and clicks on the TV still reach the TV.
- **Sega Saturn model:** your Saturn model (10 parts, about 1 GB of STL) is cut down to about 160,000 triangles and stored for the Saturn's turn.

- **Rescan library** (console shelves): now looks at everything again, for when files change.
  - **Folders:** new sets in your folders are added.
  - **Every set on the shelf:** its tracks, names and console are read again, including sets added one file or archive at a time.
  - **Gone:** sets whose files have gone are taken off.
  - **Kept:** your pictures and hand edits.
  - **Afterwards:** it says how many sets are new, updated and gone.

## A Technics turntable and a new cassette shell
- **Turntable:** now the Technics SL-1210MK2 from your model (CC-BY-4.0, by Geug), seen from above.
  - **Tonearm:** the model's S-shaped arm, with its counterweight, gimbal and knurled collar. It swings from the model's own pivot, with its real length and rest position.
  - **Headshell:** still ours, on the end of the arm.
  - **Kept:** our platter, the strobe dots, the slipmats, and the 78 setting. 33 and 45 both light for 78, and a 78 mark sits over the two keys.
  - **Keys:** START·STOP, 33 and 45 are the model's own keys. The speed lamps light green over the model's lamps.
  - **Pitch:** the model's fader and knob. It runs −8 % at the top to +8 % at the bottom, like the real deck.
  - **SIDE and FLIP:** moved to the bottom right corner.
- **Cassette shell:** now the shape of your "Cassette tapes" model (CC-BY-4.0, by FEDDYFAZBARE), for the black, white and clear shells and the colours made from them.
  - **From the model:** the outline, side steps, corner screws, label recess, the ribbed head piece with its centre screw, and the holes along the bottom.
  - **Unchanged:** our hubs, tape packs, window and paper labels sit where they were, so labels you've made still fit.
- **Master System cartridge:** the model from your SMS zip is stored (cart.glb) for the Master System's turn.

## Mixtape shell on the new cassette shape
- **Mixtape shell:** now has the cassette model's shape. The style is the same: silver, the green tabs, the clear figure-eight window, the blue reels and the strip label.
  - **From the model:** the outline with its side steps, the label recess rim, and the wider head piece with its ribs, guide holes and square holes.
  - **Screws:** the corner screws and the bottom screw are where the model has them. The top centre screw stays.
- **Fix:** the black, white and clear shells from the last update had grey filling their rounded corners and side steps. They're cut to the model's outline now, so the deck shows through around them.

## Arcade: Model 1–3 board files
- **Added on your PC:**
  - `hd44780.zip` went into Model 1 and Model 2. Virtua Cop and Wing War now start.
  - `segabill.zip` went into Model 3. Your Scud Race set now runs as the Australian version (scudau).
- **Fix: retrying sets that wouldn't run.** When no version of a game would run, the app used to remember that and never check again. Now it asks again next time, so adding a missing file fixes it without a rescan.

## Console music: two more engines, and named tracks for Game Boy and NES sets
- **libvgm:** now plays all VGM and VGZ music. It has every sound chip, so Game Boy VGM rips play too. Your four Dance Dance Revolution GB sets were silent and now play.
  - **Loops:** a looping track plays its loop twice, then fades.
  - **Genesis, Master System and Game Gear VGMs:** now play through libvgm as well.
- **NCSF (DS sequenced music):** a new player for it (SSEQPlayer from in_xsf). Burnout Legends used to be left off the shelf, and now it plays.
- **Track lists from .m3u files:** zophar's Game Boy and NES sets come with one .m3u per track. The app now uses them for track names, lengths, fades and order.
  - **Unused tracks:** tracks the playlists don't list are left out. Teenage Mutant Ninja Turtles II now has 34 named tracks instead of 229 numbered ones.
  - **Sets with two files:** Tetris and Tetris Blast each hold two music files. They're now one game each, in the playlists' order.
- **Tested on your rips:**
  - **Game Boy Advance:** all 31 sets.
  - **Game Boy:** all 26.
  - **DS:** 4 checked.

## Dreamcast streamed music: ADX and AHX
- **ADX and AHX:** Dreamcast rips in CRI's streamed formats now go on the Dreamcast shelf and play. The Dreamcast also keeps its DSF sets.
- **MP3 and MP2 decoding:** vgmstream now includes mpg123. AHX needs it, and so do other MPEG-based game streams on any console.
- **Dreamcast disc:** when the Dreamcast is built, its disc will use the CD player's disc art and jewel case, like the PlayStation's. The lid will stay open while it plays.

## Console fixes, meters on the screen, better box art, and pictures from the web
- **Meters on the screen:** while music plays, the TV shows the console's sound chips with a level meter for each voice, across the bottom of the picture. The Game Boy Advance shows them on its own screen.
  - **NES:** the 2A03's two pulse, triangle, noise and DMC voices.
  - **SNES:** the S-DSP's 8 voices.
  - **PlayStation:** the SPU's 24 voices.
  - **Game Boy Advance:** the four Game Boy voices plus Direct Sound A and B.
  - **Every other console:** has its own chips set up too.
  - **Title card:** the game's name card moves up above the meters.
- **PlayStation disc:** now spins clockwise, the way a CD turns.
- **SNES cartridge:** goes in and comes out over the TV without being cut off.
- **Folders per console:** music sorted into a folder named after its console (GBA, Gameboy, GameGear, MasterSystem, PS1, Dreamcast and so on) goes on that console's shelf. It overrides what the files suggest, so a Game Boy Color rip in a "Game Boy Color" folder goes on the Color shelf.
- **Box art for sequels:** Get box art no longer gives a sequel the first game's box.
  - **Numbers must match:** a match has to agree on any numbers in the name, and on a lone letter like the X in Mega Man X. Donkey Kong Country 2 can't take Donkey Kong Country's box.
  - **Fixing old matches:** games matched to the wrong box before get the right one next time you run Get box art.
  - **Your own pictures stay:** pictures you set yourself are never replaced.
- **Pictures from the web (Edit info, consoles and arcade):**
  - **Search:** each picture has a Web… button. It searches the web for pictures (the game, console and picture type are filled in for you), and one click uses a result.
  - **Web address:** you can paste a picture's web address there instead.
  - **Your browser:** a link opens the same search in your web browser.
  - **Drag and drop:** drop a picture on a picture's row, either a file or one dragged straight from a web page.

## Three more consoles: NES, Nintendo 64 and Game Boy
- **NES:** the front loader under the TV. The door lifts, the cartridge slides in label up and is pressed down, and the door shuts.
  - **Buttons:** POWER and RESET push in, and the red light comes on.
  - **Taking it out:** click the door or the front to take the cartridge out.
  - **Label:** shows the game's cartridge art, or its box art.
- **Nintendo 64:**
  - **Cartridge:** goes in from above, coming down over the TV, label to the front, and pushes the slot's two dust flaps down.
  - **Buttons:** POWER slides forward and lights the red light, and RESET pushes in.
  - **Controller ports:** all four are on the front.
- **Game Boy:**
  - **Look:** the original grey DMG, with its own lens printing, logo and button lettering. The cartridge goes in at the top, label to the back.
  - **Its own screen:** like the Game Boy Advance, it plays without the TV. The picture and the voice meters show in the LCD's four greens, after the Nintendo logo slides down at power-on.
  - **Game Boy Color sets:** use the same model in grape purple, with a colour screen.
- **Under the hood:** each console's file registers itself with the player, so the rest can be added one at a time.

## Your logos
- **Arcade:** the new system logos now show under the sound hardware while a board plays, and on top of each shelf.
  - **Capcom:** CPS1, CPS2 and CPS3.
  - **Sega:** Model 1 (new), Model 2 and Model 3, and NAOMI with NAOMI 2 (new, for NAOMI 2 games).
  - **Others:** Atomiswave, Neo Geo MVS, PGM and PGM2.
- **Consoles:** each console's logo now heads its shelf and shows under the track list while it plays. There's one for the NES, Super Nintendo, Game Boy, Game Boy Color, DS, 3DS, GameCube, Master System, Game Gear, Genesis, Saturn, Dreamcast, PlayStation and PlayStation 2.
- **Drawn boxes:** boxes the app draws for games with no scan use the logos too:
  - **Game Boy and Game Boy Color:** on the side band and the spine.
  - **DS and 3DS:** on the insert's band, with the DS logo printed in the band's ink.
  - **GameCube:** in the case's top band.
  - **Game Gear:** in the black band and on the spine.
- **Not used yet:** the Neo Geo AES, Virtual Boy and 32X logos are stored for when those are added.

## Turntable and cassette touch-ups
- **Pitch fader:** a little green light beside it is lit when the pitch is at 0, as on the real deck.
- **Turntable keys:** START · STOP, 33 and 45 now have clear white lettering on the keys.
- **Cassette shells:** two problems with the shells from the model are fixed.
  - **Edges:** the grey fringe left from the render around the outline is gone.
  - **Label recess:** the faint "play me" scribble from the model's surface detail no longer shows below the paper label.

## Master System, GameCube and Dreamcast
- **Master System:** the cartridge comes down over the TV into CARTRIDGE INPUT, label to the front.
  - **Label:** the cartridge scan's title band when there is one. Otherwise the black grid of the early US releases, with the title in white and SEGA in red.
  - **Buttons:** POWER (front left) lights the power light, and PAUSE on the red panel pauses.
- **GameCube:** the game comes in its case beside the console, with an 8 cm disc.
  - **Disc:** the case opens, the lid lifts, and the disc goes onto the spindle. The lid stays up while it plays, so you can see the disc turning.
  - **The lid:** the model's top was one piece, so the lid is cut from it.
  - **Buttons:** POWER lights the orange light, and OPEN takes the disc out.
- **Dreamcast:** the game comes in a jewel case. The door lifts and stays up while it plays, so the disc turns in view.
  - **Disc label:** the disc picture, or the box art with Dreamcast's orange band.
  - **Buttons:** OPEN (left) and POWER (right), with the orange light at the front.
- **Under the hood:** the PlayStation's disc handling (the case, the disc's trip, the lid) is now shared by every disc console.

## Genesis, 32X and Virtual Boy
- **Genesis:** the first-model Genesis now sits in front of the TV, full size, with its red band and 16-BIT printed on the dome.
  - **The cartridge** comes down into the slot and pushes the two dust flaps down; the light on the red band comes on.
  - **Buttons:** POWER and RESET at the front left; click the cartridge to take it out.
- **32X (new console):** 32X games get their own shelf.
  - **The console:** the 32X (from your scan) sits plugged into the Genesis, as in your photos, and the cartridge goes into the 32X's slot on top. The GENESIS 32X badge is printed on its top.
  - **Music:** VGM / VGZ rips; the 32X's PWM chip is spotted in the file, so they're shelved on their own. A folder named 32X also works.
  - **Boxes:** drawn as Genesis cases with the 32X logo; the TV's meters add the PWM channels.
- **Virtual Boy (new console):** on its stand, seen from the side you look into, with the picture and meters in red on black in both eyepieces, behind a black eyeshade.
  - **Game Pak:** goes up into the slot under the front of the head.
  - **Music:** VGM / VGZ rips (the VSU chip tells them apart), or a folder named Virtual Boy / VB.
  - **Boxes:** drawn like the Game Boy's, in black and red, with the VIRTUAL BOY logo.
- **PlayStation 2:** the fat PS2 with its tray loader; the tray slides out, takes the disc and stays out so the disc can be seen turning.

## Fixes
- **Game names that were a whole folder path:** a game in a folder on Windows could be named "C:\Users\...\F-Zero GX". Fixed, and names already on the shelf are put right when the app starts; run **Find box art** on those games again.
- **NES:** the red printing on the door now lifts with it, and the cartridge goes in through the door opening instead of through the front.
- **Nintendo 64:**
  - **Label:** now fills the cartridge's label recess, with rounded corners, the Nintendo badge and the NINTENDO 64 mark.
  - **Controller ports:** four real-size ports, two each side of the badge, set on the front (they were small, floating in front and bunched up); the power light moved under the badge.
- **Logos:** the N64 logo, both Game Boy Advance logos (the stacked one on the shelf and info panel, the long one on box spines), the Super NES spine logo, and the Neo Geo AES logo for AES games on the arcade side.

## More of your rips picked up
- **Games that weren't showing:** the shelves now take every streamed format vgmstream knows - GameCube AFC and RSD, PS2 SVAG, GENH, MP3, WAV and hundreds more - with the console taken from the folder they're in. Missing GameCube, PS2, DS, 3DS and Dreamcast games show up after **Rescan**.
- **Game Gear and Master System sets in SGC:** Columns, Sonic Chaos, Sonic Blast and the like now play, through a newer Game_Music_Emu that also knows KSS, HES, AY, SAP and GYM.
- **N64 "memory access out of bounds":** fixed (Rush 2's Menu was one). The N64 core has more room now, and if its quick audio still trips, it carries on with the full one.

## Box art
- **A picture you change now sticks:** the old one was kept on screen because the new file had the same name.
- **Adjust…** in Edit info: move, zoom and turn a picture to fit its box, spine, label or disc, with guides (the middle, thirds, a margin to keep words inside, and the disc's edge and hole).
- **TheGamesDB and MobyGames:** the Web… picture search can now look on either (buttons at the top), for the game you're editing.
- **US art first:** a US front wins over a scan from elsewhere.
- **32X and Virtual Boy:** now looked up too.
- **32X boxes:** drawn like the real ones, yellow with orange stripes, the red 32X and GENESIS down the side.
- **Japanese Saturn games:** in CD jewel cases. The app goes by the name or the file; Edit info has a Region choice to set it by hand.

## Consoles
- **Genesis:** the new model you sent, with its own cartridge, and the Genesis case lying beside it.
  - **Playing a game:** the case slides in, opens from the right, the cartridge goes across into the slot, and goes back into the case on Put Away.
  - **Also used for:** the Master System and the 32X (the 32X still sits on the Genesis).
- **Master System:** the cartridge was squared up (the model had it turned) and goes into the real slot behind the red panel; its label now covers the front.
- **GameCube, PS2 cases:** DVD cases with depth, hinged on the left so they open from the right. Jewel cases (PlayStation, Dreamcast) open the same way.
- **Disc left behind:** fixed - when a disc goes back in its case and the case goes away, the disc goes with it.
- **PS2:** a proper tray in the top half on the left, with its ribbed face, the disc bed and hub, and the dark slot behind it while it's out.
- **Dreamcast:** the disc is no longer cut off, and the two round buttons and the triangle light are filled in (the light glows orange when it's on).
- **Game Boy Color games:** play on the purple Game Boy Color with the GAME BOY COLOR logo on it, in colour. This needs Get box art to know the game is a Color one.
- **Virtual Boy:** a smoother model.
- **Meters on the screen:** a new checkbox under the track list turns them off. With them off, the TV shows the game's title screen, then after 15 seconds a gameplay screenshot.
- **Put Away:** the button that was Unplug.

## Follow-ups
- **32X:** the cartridge no longer stops in mid-air on its way to the slot. Console animations now run on the clock, so a slow frame doesn't hold them up.
- **Dreamcast:** the gaps in the shell (around the round buttons, the sides and the back) are filled. Some of the model's faces pointed inwards; both sides are drawn now.
- **PS2 tray:** where it really is - the right half of the ribbed front, left of RESET - and its face is the console's own ribs, cut out of the model so the ribbed block itself slides out, with the PlayStation mark on it. The disc sits on a black plate with its round bed and hub.
- **Virtual Boy:** the two shells and the parts now sit together as on the real one. The red top sits over the black side ends, and the grey focus slider and IPD dial are on top. The eyepieces are back at the right height, and the view is from behind and above.
- **Gameplay on the TV is animated:** with the meters off, after the title screen the TV goes through the game's gameplay screenshots (up to six from the LaunchBox database), each drifting and zooming slowly and crossfading into the next. Edit info also has a **Gameplay video** slot: give a game a video clip and that plays on the TV instead, in time with the music.

## Fixes and changes (round 1 of the latest list)
- **Adjust → Use saves now:** Adjust opens on top of Edit info instead of replacing it, so the window you were in stays and the adjusted picture goes into its slot. The zoom slider starts in the middle, so pictures zoom out as far as they zoom in (Edit info for consoles, and the album Adjust).
- **Backups:**
  - The console shelves are backed up now, with every picture.
  - The arcade backup takes every picture a game shows, including ones found in your artwork folder, board photo packs and downloaded labels.
  - Anything fetched from the internet is a file on your computer, so a backup is complete and the app works offline.
- **Track lists:** **Export track lists** (was "Export sound test lists") saves every game's track list, not only learned sound tests: M1 lists, music sets and PGM scans too. The old export only had one game in it.
- **Web picture search:**
  - Results that have nothing to do with the game are left out. When the search engine starts sending unrelated pictures after a few searches, it now tries again or switches engines.
  - **LaunchBox** is a source.
  - MobyGames (and TheGamesDB) pages are opened the way a browser would when a plain download is turned away.
- **PGM2:** Rescan now looks in every folder you added, so the pgm2 folder next to igs is found. Before, it only looked in folders where sets had already been found.
- **Arcade: one of each game.** A game's clones (other regions and revisions) share one place on the shelf.
- **NES labels:** sit where the real label does (the right side of the front, from the top edge down about two thirds) and wrap over the top edge. A full label scan with its top strip is used as it is.
- **Master System:** both labels of a US cartridge, the maroon title strip across the top and the big picture label below the grip. They come from the cartridge photo when there is one; a cartridge photo with no picture label gets one made from the box art. The model's own R-Type label no longer shows through.
- **Label previews:** Edit info for consoles shows the cartridge label (or disc) next to the box.
- **Album editor:** Artist is the left column and Track name the right, and **Artist for all tracks** sets every track's artist at once.
- **Cassette J-cards:** adding your own cover or J-card removes the artist and title Digi-Deck wrote on the generic J-card.
- **Cassettes:** the dark box round the cassette in the deck and when it slides out of its case is gone. In the case animation its thickness now follows the shell's outline.
- **CD spine:** the jewel case animation shows the spine from the right-hand side of the tray card, as the shelf does.
- **7" records:** hold up to four songs a side. Any record size can be picked whatever the playlist; if it won't fit you're warned and can use it anyway.
- **Shelves:**
  - The floppy shelf carries on onto more rows instead of one long shelf.
  - Records overlap by about a third and slide up when you hover over one.
  - 3" CDs face out and overlap the same way.
- **Turntable:** the pitch light is a short bar on the scale at 0, and 33 / 45 are a little smaller on their buttons.
- **Straighten board photos:**
  - Corners can go past the edge of the photo.
  - Guide lines carry each side across the picture, and the result has a grid.
  - Going back in starts from the corners you used last.

## Round 2: boxes and the lost consoles
- **The game's box comes out with it.** When you put a game in, its box slides in beside the console and stays there until **Put Away**, which runs it all backwards and sends the box off toward the Shelves button.
  - **NES:** the top end of the box opens, the cartridge slides out, turns over and goes in.
  - **Super NES and Nintendo 64:** the right-hand flap opens and the white tray slides out with the cartridge.
  - **Game Boy, Game Boy Color, Game Boy Advance, Game Gear and Virtual Boy:** the box stands up, its top opens and the tray slides up with the game. Each has its own tray.
  - **DS and 3DS:** the case opens from the right and the card comes out of its holder.
  - **Saturn:** the tall jewel case opens like a CD case and the disc goes onto the spindle.
- **Back again:**
  - **DS and 3DS decks:** a white DS Lite and a red New 3DS XL, open on the desk. The top screen shows the picture; the touch screen shows the meters, or the box art with the meters off.
  - **Game Gear deck:** the Game Gear, with its colour screen, the cartridge in the slot at the top of the back.
  - **Saturn deck:** the Saturn, with its lid up while it plays.
  - **Virtual Boy monitor:** the small LCD monitor on a pole beside the stand.
- The view widens a little while a box is out, so the box fits beside the console.
- **Saturn model fixed:** the top shell was turned the wrong way round. Now the cartridge slot is at the back, POWER, OPEN and RESET are along the front (power on the left, the long OPEN button in the middle, reset on the right) with the power light beside POWER, the gap along the front between the two halves is closed, and SEGA SATURN is on the lid.

## Round 3 (first part) and fixes
- **Game Boy Color** is now Teal.
- **3DS card** goes in the right way round (contacts first).
- **Game Gear cartridge** has its back half again.
- **Arcade versions:** the version of a game that plays becomes its default; if one makes no sound or won't run, the next is tried by itself. **Version** in the side panel picks one by hand (kept).
- **Missing files:** opening an album whose files have moved offers to find them; finding one moves every other missing file from that folder - in all albums, in every player.
- **Sega CD:** a new console - the Sega CD Model 2 with the Genesis Model 2 on its left, the lid open while it plays, the long jewel case opening beside it, and the SEGA CD logo. Sega CD VGM rips (RF5C164) are recognised, and a folder named SegaCD / MegaCD sorts onto its shelf.
- **CD audio (Red Book):** FLAC, MP3, WAV and OGG tracks beside a CD game's rip (or in its archive) join the same game, in their own part of the track list, for the Sega CD, Saturn, PlayStation and Dreamcast. Games can be CD audio only. Played through FFmpeg, with CD-DA meters.
- **Playlists of game music:** lists of single pieces from any games and systems, console and arcade, under the track list.
- **Download music…** on the console shelves: vgmrips.net and zophar.net, console by console (Zophar: the emulated files; MP3s only when there's nothing else).
- **Wraparound covers and tray cards** in Edit info, cut into the back, spine and front.
- **TV:** a Panasonic CRT from the 3D model you sent (now the default), or the Sony Trinitron.
- **PS2:** the tray is now just the tray (the two ribs it really is), the white mark on it is gone, and a tiny PlayStation logo sits on the tray's front.
- **Sega CD model reshaped** after your photos: the long base under both machines with its rounded right end, the CD unit level with the Genesis and rounded at its front right, the big lid hinged at the back with the oval grip and its four dots, SEGA and the CD mark at the top right, COMPACT disc at the front left, vents along the back, ACCESS on the front band and OPEN in the rounded corner.
- **One shelf entry for a game's emulated music and its CD audio**, wherever the CD tracks are: a Red-Book folder inside the zip (as in your Silpheed), loose beside the rip, in a folder inside the rip's folder, or in a folder beside it named for the game. The console's own music comes first, then the CD audio in its own section. **Rescan library** joins the ones already split on the shelf. CD track names lose prefixes such as "[data] - 02 - " and "Sega - 05 - ".
- **The real SEGA CD logo** (the one you sent) on the shelf, in the side panel and on the discs, and printed in silver on the Sega CD's lid.
- **Edit info from the player:** an **✎ Edit info** button under the game's name in the side panel, in both the console and the arcade players. Saving there updates the game where it is: the panel, the TV picture, the cartridge label and the box (console), the board and marquee (arcade) - without taking the game out.
- **Adjust everything in the console's Edit info:** every picture has Adjust… (the cartridge label now framed to the label's own shape on that console), and the wraparound cover and the tray card have their own Adjust…: drag the lines onto the spine's edges and trim the top and bottom, and the parts are cut again.
- **Sega CD and Saturn cases** are the same US long jewel case everywhere: on the shelf they already were; beside the console the case is now a clear long jewel case too (clear lid over the cover, black tray with its ribbed hinge), wearing the same front as on the shelf.
- **Cartridge colour** in Edit info (cartridge consoles): the console's own, a list of the usual colours (grey, black, gold, red, blue, clear, smoke…), or any colour - solid or see-through.
- **Gameplay video from the web:** Web… on the Gameplay video row finds clips on the Internet Archive (downloaded straight away) and on YouTube and other sites through DuckDuckGo (those download with yt-dlp, if it's installed - the dialog can point to it). A clip's address can be pasted too. Only the first 10 minutes of a YouTube clip are kept, at 480p.
- **MobyGames pictures:** the covers are now read from any of MobyGames' picture links on the page, and pictures the site won't send to a plain download are fetched through the same hidden browser that read the page. If none can be fetched, it says so instead of showing nothing.
- **New theme: 70s Retro Futurism** (Settings > General > Theme): dusk-violet sky fading to a peach horizon, a red planet, fog drifting past glowing pyramid windows, rounded Century Gothic type, glossy pill-shaped peach and magenta keys, rainbow-striped edges, decks recoloured in violet-magenta-peach, an orange LCD, and its own slipmat (the all-seeing eye in a triangle inside a 70s rainbow ring).
- **70s Retro Futurism, more 70s:** the whole window now looks like faded 70s film - matte purple-brown blacks, a warm cast, moving grain, a soft vignette. Cooper Black lettering with stacked orange, mustard and brown shadows, racing stripes in mustard, orange, rust and brown, earthier keys, a glow on the type.
- **New theme: 80s Retro Futurism** - airbrushed magazine-cover sci-fi: deep space blue, red laser beams fanning up behind a lit city skyline, a blue tech floor ruled in red, a glowing moon, chrome lettering and chrome keys, laser-red for what's on, and the window printed like a magazine page (halftone dots, paper tone, vignette). Its own slipmat.
- **New theme: 16-bit** - a Super Nintendo / Mega Drive RPG: pixel fonts (Press Start 2P and Pixelify Sans, both free), blue menu windows with the white-and-grey frame, chunky lavender keys with hard shadows and the SNES's red, blue and yellow, a pixel landscape with clouds scrolling in steps, faint scan lines. A pixel-art slipmat.
- **New theme: Liminal Space** - the Backrooms: yellow chevron wallpaper, a drop ceiling of fluorescent panels that flicker, damp tan carpet, a corridor running to an open doorway whose end slowly darkens; plain office type and beige keys; the window as old camcorder footage with a fluorescent wash, grain, soft edges and a PLAY / AUG 14 1996 / 03:33 AM stamp. A damp-carpet slipmat.
- **Liminal Space is now called The Backrooms** (your saved choice carries over).
- **80s Retro Futurism moved away from Midnight:** the sky is now the hot red-to-magenta of the airbrushed covers, with lightning crackling across it now and then, over the blue tech floor and amber glass orbs; deep red bars and panels, red side headings, blue LED displays, decks recoloured in red, rose and chrome-pink, and a new slipmat (red sky, lightning, the floor and the orbs).
- **80s Retro Futurism background:** your airbrushed megastructure under the red sky, brought to life - it drifts slowly closer; the beacon on the spire blinks, the red aviation lights flash in turn, the windows and ledges twinkle, two searchlights sweep the sky, a helicopter crosses with its light blinking, and the water shimmers.
- **80s slipmat:** your airbrushed computer with the lightning and the glass orbs, cut round with a chrome rim.
- **The Backrooms wallpaper:** the real pattern now (after your pictures) - mustard ground, darker stripes with a dashed line, double chevrons staggered down every other column, mottled. The background is a proper Backrooms corridor in it: the drop ceiling with its fluorescent panels, damp tan carpet, the hall running on to a dark doorway. The slipmat is the same wallpaper all over, with a damp stain.
- **New theme: Surrealism** - Dali's plain and Magritte's sky, all of it moving: clouds drift, an eye in the sky blinks, an elephant on stilt legs walks the horizon, bowler-hatted men float, a green apple bobs and turns, a lone door swings open onto a starry night, and a melting clock sags on a dead branch while its hands turn. Elegant serif italics, cream museum-label keys in gilt frames, gilt-framed dialogs, the window with a canvas weave, and a melting-clock slipmat.
- **New theme: Brutalist** - raw concrete: grey, heavy black rules, square corners, hard black offset shadows, Courier capitals and one signal orange. Behind the players a concrete estate under an overcast sky (a slab tower, stacked cantilevered blocks, a service tower on bridges, a plaza) where clouds pass, the sun breaks through and slides across the concrete, windows light and go dark, birds cross and someone walks the plaza. A cement grain over the window, and a board-formed concrete slipmat with tie holes and a stencilled 33⅓.
- **New slipmats for Surrealism and Brutalist.** Surrealism: a painted Magritte sky over Dali's desert in a gilt frame, a great eye at the centre whose iris is sky and whose pupil the spindle goes through, a green apple floating, a clock melting over a dead branch, a distant bowler-hatted figure with a long shadow. Brutalist: a stepped concrete tower seen from above under a low sun - five tiers of board-marked concrete, each with its slit windows and a hard shadow, and a black roof block with the signal-orange 33⅓ RPM band.
- **14 new themes, every one with an animated background and its own slipmat.**
  - **Galaxy:** graffiti space - spray-painted nebulae with drips, thousands of stars, a turning spiral galaxy, sticker sparkles, shooting stars; Permanent Marker lettering.
  - **Northern Lights:** the aurora is the background - rippling green-to-violet curtains with moving rays, behind mountains and pines, reflected in a lake.
  - **Waterfall:** an oil painting - brush-stroked cliffs and falls, painted water streaming down, churning foam, rising mist, ripples, birds; canvas weave over the window.
  - **Tropical:** waves washing up the beach and back, rolling swells, sun glitter, swaying palms, clouds, gulls.
  - **Fire:** a wall of flames over glowing coals, rising embers, smoke.
  - **Tie-Dye:** a psychedelic 70s spiral that turns while its colours cycle, Shrikhand lettering, rainbow buttons.
  - **Holidays:** New Year's (fireworks, confetti), Valentine's Day (floating hearts, bokeh), St. Patrick's Day (rainbow, pot of gold, shamrocks), Easter (meadow, eggs, butterflies, hopping bunny), 4th of July (fireworks over a city, bunting), Halloween (haunted house, bats, jack-o-lanterns, fog), Thanksgiving (harvest sunset, falling leaves), Christmas (snowy village, lit tree, falling snow).
- **Brutalist slipmat** is now a plain slab of concrete.
- Fonts added (SIL Open Font License, via Fontsource): Creepster, Mountains of Christmas, Great Vibes, Shrikhand, Pacifico, Cinzel Decorative, Alfa Slab One, Rye, Uncial Antiqua, Metal Mania, Quicksand, Cormorant Garamond, Chewy, Monoton.
- **The floppy deck plays tracker modules and PC music,** on a little PC screen that shows the song in the look of the program it came from, with its patterns scrolling up as it plays and a meter per channel.
  - ProTracker (MOD and the Amiga formats), FastTracker II (XM), Scream Tracker 3 (S3M, STM, STX), Impulse Tracker (IT, MPTM) and AHX / HivelyTracker screens.
  - Every PC tracker format in libxmp's list: 669, both AMFs, PSM (MASI), FAR, FNK, GDM, IMF (Imago Orpheus), LIQ, MDL, MTM, PTM, RTM, STIM, ULT, DMF and more, on a DOS text-mode screen titled with the tracker's name.
  - PC AdLib music through Nuked OPL3: RAD, HSC, D00, A2M, CMF, ROL, SCI, RAW, IMF (id Software), DRO and more. The FM channels' notes are worked out from the OPL registers as the song plays and scroll like a pattern.
  - Engines: libopenmpt, libxmp, the HivelyTracker replayer and AdPlug, all WebAssembly. Songs are rendered in the background and stream at once, like MIDI. The DISPLAY key shows the sample / instrument names.
- **Floppy deck:** the drive stays full size while the PC screen is up (the screen sits in the remote, where the LCD was). The remote's badge shows what is playing: General MIDI for MIDI files, the tracker logo for tracker modules, the AdLib note for AdLib music, and Sound Blaster for anything else and while no song is up (it replaces the GS badge), always in the bottom right corner.
- **Floppy deck: VGM / VGZ, MO3 and HMP / HMQ.**
  - **VGM and VGZ** play through libvgm (the console player's engine). The PC screen reads the chip log for its notes: AdLib / OPL2 / OPL3 logs (DOS game rips) get the AdLib view and badge, SN76489 logs (Tandy, PCjr) three tone channels and noise, and other chips the song's details with the Sound Blaster badge. Looping songs play the loop once more and fade.
  - **MO3** (compressed modules) plays through libopenmpt, MP3 and Vorbis samples included.
  - **HMP and HMQ** (Human Machine Interfaces' MIDI, from Descent, Descent II and other DOS games) are converted to standard MIDI as they load and play through the floppy deck's synthesizer, with the General MIDI badge and the MIDI display. Both revisions of the format are read; HMI's loop markers are dropped.
- **Floppy deck: disk images and archives open like folders.** ADF / ADZ (Amiga, OFS and FFS, read directly), DMS (Disk Masher, unpacked with the public-domain xDMS), IMG / IMA / DSK (PC FAT floppies), LHA / LZH, ZIP, 7Z and RAR: the music inside is found and played, the album named after the disk. Disks and archives inside are opened too (an ADF inside an LHA). Amiga files with no extension or a format prefix (mod.song, THX.song) are told by their contents. Unpacked once into Digi-Deck's data folder (disk-images). In a folder scan, archives over 400 MB are skipped (open one directly for any size). Amstrad CPC .dsk disks are not read.
- **Disk labels from pouet.net.** In Edit info, a floppy album that came off a disk image or archive is looked up on pouet.net by the disk's name, and the productions found are shown with their screenshots: click one to crop it as the disk label. Any name can be searched, or the web.
- `.adlib` (IMF with a title header, from Wolfenstein / Spear of Destiny rips) plays through AdPlug. Files with a music extension that can't be read (a player's data file, a game's song list) are left out of the list.

## Game videos, the Famicom, Unwarp everywhere, and a faster start
- **yt-dlp is built in.** It ships with the app and keeps itself up to date (once a week). If it is ever missing, it is downloaded from yt-dlp's GitHub the first time a YouTube clip is used. Downloads use the app's own FFmpeg.
- **Gameplay videos from ScreenScraper and EmuMovies.** With their logins in the new **Settings > Consoles - gameplay videos** (ScreenScraper: a developer ID and password from its forum, and optionally your account; EmuMovies: your forum login, through its members' FTP), Edit info > Gameplay video > Web… lists their clips first, matched to the game and its console. Older FLV / AVI snaps are turned into MP4.
- **The Cover Project and Games Database replace MobyGames** in Edit info's picture search. The Cover Project sits behind a "Verify you are human" check: the first time, a small window opens for you to tick it, and the app remembers it. Games Database (gamesdatabase.org) gives box fronts and backs, cartridges, title screens and adverts.
- **Rotate in the console player's Adjust works as everywhere else:** a slider from −180° to 180°, ⟲ ⟳ in 0.1° steps (1° with Shift, held to repeat), and quarter turns.
- **Unwarp… in every Adjust** (all players and the consoles): line up the four corners of a photo taken at an angle, then adjust as usual. The arcade's board straightener, which it uses, now shows the photo properly (it showed a blank area).
- **The Famicom.** NES games set to Japanese play on a Famicom (your model, textured, at Nintendo's real 150 × 220 × 60 mm, both controllers docked) with a Famicom cartridge (108 × 78 mm, your model). The label's Adjust frame is the cartridge's 90.6 × 51.4 mm sticker. The Famicom box (142 × 98 × 22 mm) opens at the end like the Super NES's, with no tray: the cartridge slides out of the side.
- **Sega CD reworked** to match your photos: no bigger than the Genesis Model 2 and lined up with it, level with its top, in the Genesis Model 2's black. The lid is cut out of the top, lies flush and opens on its back hinge over a round disc well, with the SEGA CD logo along its back edge.
- **32X** in the Genesis Model 1's gloss black.
- **Console Edit info** shows only the pictures the game's media has: disc games have no cartridge label or separate spine (the Tray card / Wraparound row gives the spine), and cartridge games have no disc. Each row shows a small copy of its picture.
- **Metallic cartridge colours** (gold, silver, bronze, copper, rose gold, gunmetal, blue, red, green, purple), and a metallic box for any colour.
- **Themes colour the console player's TV** (only the TV; the consoles keep their colours).
- **The library shows each entry's full name under the pointer**, on every shelf.
- **Console logos** no longer run into the play buttons.
- **Arcade:** the pulses running along the board's traces no longer cross the chips or the LED meters.
- **Faster start and shelves.** A loading screen with a progress bar shows from the moment the app opens. The shelves open at once and draw their spines as they come into view (the console shelf used to draw every game before showing anything).
- **Backups** file the arcade's and the consoles' pictures in a folder per system, named after the game and the picture.
- **Developer tools removed** (no View > Toggle Developer Tools, no shortcut).
- **Fixed:** an album with missing files froze under its out-of-the-case animation, the "Files missing" question unreachable. It is now asked before the animation.
- **Fixed:** finding moved files now finds every album from the moved folder, other artists' albums included, not just the album you opened.
- **Fixed:** Library animations off now turns off every animation, the decks' own (tape, cartridge, disc, board) included.
- **Fixed:** two games plugged into the console player at once (the last game being restored at start-up while another was picked) could mix their box and cartridge. Games now go in one at a time.

## Companion app, tape winding, a new floppy disk, and a splash that shows at once
- **Digi-Deck Remote, the companion app.** Control Digi-Deck from a phone on the same network (Wi-Fi or cable, either end). Click **📱** in the top bar and turn on **Let phones connect**, then scan the QR code or use the Android app, and pair once with the 6-digit code.
  - **Controls:** playback (play/pause, previous/next, stop, seek, volume, and ⏪ ⏩ on the tape decks), plus the playlist with the song playing highlighted.
  - **Deck selector:** switch Digi-Deck's deck from the phone.
  - **Library:** the current deck's albums or games, with pictures and search. **Play now** brings the album out of its packaging on the computer; **Play next** queues albums to play after the current one, in turn.
  - **Theme:** the phone takes Digi-Deck's theme colours and follows changes.
  - **How it runs:** the remote is served by Digi-Deck itself, so it works in any phone's browser (Add to Home Screen keeps it like an app).
  - **Android app:** `companion-android`, built by the new "Companion app (Android)" GitHub Actions workflow. It finds Digi-Deck on the network by itself.
  - **Security:** everything but the app's own files needs a paired phone's token. Paired phones can be removed, and with the link off nothing listens.
- **Fast forward and rewind** on the cassette, microcassette and DAT (⏪ ⏩ in the transport bar; the DAT's own ◀◀ ▶▶ keys). The music stops and the tape winds at about 20x, with the reels racing (backwards for rewind), the tape moving between the reels, the counter running and a winding sound. Play plays from there, Stop leaves it there, and it stops itself at the end of the side.
- **Skipping songs on a tape winds there first:** 1.5 seconds per song skipped, then the song plays. This replaces the DAT's fixed 1.5-second search.
- **Floppy disk from your 3D model:** rendered from above in its colour, using seven of your textures (black, blue, Amiga blue, green, dark green, grey, red) and tinting for the other colours. Its metal shutter slides open in the drive, and the head window lines up with the hub. Disks with no label picture get the model's blank Commodore label, written on in marker. The shelf shows the same disk.
- **Floppy: the drive's sounds never play over the music.** A song starts once the drive has read it and stopped (the motor no longer hums on into the music), and skipping songs is a short blip instead of the full read.
- **The loading screen shows the moment Digi-Deck is opened.** It used to appear only near the end of start-up, because the start-up work kept it from drawing and two slow modules loaded first. The bar now moves through the steps.

## EmuMovies login fix, Test login buttons, a video source filter, a real download bar, and animated backgrounds on the phone
- **EmuMovies login, fixed.** The members' FTP server is now **files.emumovies.com**, its TLS has been unreliable, and some older accounts sign in as `name@emumovies.com`. Digi-Deck now tries each of these until one works (TLS first, then plain FTP; your name as typed, then with @emumovies.com) and remembers the way that worked. A new **FTP server** box in Settings lets you type another server if EmuMovies moves it again.
- **Test login buttons** in Settings > Consoles for ScreenScraper and EmuMovies. They use what is typed in the boxes (no need to Save first) and say what happened. For EmuMovies they list every way that was tried and why each failed. A server that can't be reached is skipped straight away, so the test doesn't hang.
- **Source filter** in the gameplay video search: **All / ScreenScraper / EmuMovies / YouTube / Internet Archive**. Picking one searches only that site, so it's quicker too, and the choice is remembered.
- **A proper download progress bar** for gameplay videos. It shows what it's doing (finding the clip, downloading, converting, putting the video and sound together), the percent, the size, the speed and the time left. A moving stripe shows while the size isn't known yet. YouTube clips used to show no progress at all: clipping to 10 minutes makes yt-dlp hand the download to FFmpeg, which prints no percentage, so Digi-Deck now reads FFmpeg's own time report.
- **Animated theme backgrounds in the companion app.** The phone shows the same moving background as Digi-Deck: Galaxy's turning spiral and shooting stars, Northern Lights' curtains, the waterfall, the fire, the holiday scenes, and so on. Digi-Deck sends the phone the exact same pictures and animations its own themes use, so the two always match. **✦** in the remote's top bar turns it off (it starts off if the phone asks for less motion), and it pauses while the phone's screen is off.
- **The companion app's buttons follow the theme too.** Digi-Deck sends the phone its themes' button styles along with the backgrounds, so the phone's top bar, transport, tabs and pop-up sheets look like the main app's: Windows XP's beige buttons and green Play, Steampunk's brass, Cyberpunk's yellow cut corners, Synthwave's chrome, and so on. The phone keeps its own big, thumb-sized buttons, and the ⏮ ⏪ ▶ ⏩ ⏭ symbols always use a font that has them.
- **Fixed: the companion app's spinning background showed its edges** (Tie-dye's swirl). The phone forced every background layer to exactly screen size, overruling the theme. The spinning swirl is meant to be far bigger than the screen so its corners never show. Each theme now sizes and places its own layers, which also puts Galaxy's spiral and Steampunk's gears back where they belong.

## ScreenScraper with just your normal account; EmuMovies switched off for now
- **EmuMovies is switched off.** Its FTP downloads need more than a normal member's login, so it's gone from Settings, the search and the source buttons. The code is kept, so it can come back later.
- **ScreenScraper no longer asks you for a developer login.** RetroDECK, LaunchBox and Skraper each build their own developer key into the app, so their users only type their ordinary screenscraper.fr account. Digi-Deck now does the same: it reads its key from `src/main/ss-dev.local.json` (git ignores it) or `src/main/ss-dev.json`. Settings asks only for your user name and password (optional). The developer-key boxes are tucked under "Your own developer key (only if you have one)".
- **Still to do:** Digi-Deck needs its own key. ScreenScraper gives one free to each app's developer, on request on its forum. Another app's key can't be used. Until the key is in, Settings shows a ⚠ note and the search skips ScreenScraper. See the manual: "ScreenScraper key".

## The Sega CD Model 2, rebuilt from your 3D model
- **The body is your model**: the base, the steel tray, the CD unit, the front slope with ACCESS, and the OPEN button on the rounded front-right corner. It's at the real size from Sega's service manual (396 × 220 mm) and in the Genesis Model 2's own black plastic (#0f0f0f, the same roughness), with the Genesis 2 standing on the tray. The model was slightly narrow, so only the flat tray is widened to fit the Genesis; the CD unit keeps its true shape.
- **A new lid and well, built to your photos.** The model's lid was a short flap and its well a shallow dish, so both are new, made to fit the model's opening exactly (measured off it).
  - **The lid** covers nearly the whole top, hinged at the back, and opens to about 75°. Closed, it lies flush and follows the body's slope at the front. On top: a crisp SEGA CD logo at the back right, COMPACT disc on the left, and the oval grip at the front right. Underneath: the disc clamp, the ring and ribs, the edge skirt and the hinge arms.
  - **The well** has straight walls and a dark floor with a CD-sized ring. It has the turntable (steel ring, hub, three catches), the laser's slot with its sled and blue lens behind it, the CAUTION / NEVER TOUCH THE LENS label in front, and the lid switch at the back right. A raised lip runs round the opening.
- The strip behind the lid (with its vents) and the front wall are rebuilt where the model's old lid hinge and four stray bumps were.

## Clips kept with Digi-Deck's data; libraries remember what was taken off
- **Every gameplay clip is now copied into `consoles/videos`** in Digi-Deck's data folder, whether it was downloaded (ScreenScraper, YouTube, the Internet Archive, a pasted address) or chosen from your computer. Downloads used to leave a temporary copy behind, and that's now cleaned up. Clips from earlier versions, whether kept with the pictures or elsewhere, are copied into the new folder the first time the console library opens. Files you chose yourself stay where they were.
- **Scanning no longer resets things you've set up.** When an album is deleted, or a console or arcade game is removed or the whole shelf is cleared, Digi-Deck keeps a note of everything it had. Add the same one again, by scanning, adding a folder or dropping files, and it all comes back:
  - **Console games:** pictures, gameplay clip, hand edits (name, year, console…), the box-art match and which pictures you set yourself. A game is recognised by its file, or by its console and name if the file has moved. For a shelf cleared before this update, the game's pictures and clip are still found from the files in Digi-Deck's folders.
  - **Arcade games:** pictures, the board and version you picked, and its sound settings, by the ROM set's name.
  - **Music albums (every player):** cover and other art, track names and sides, colours and the rest of your edits. They aren't looked up online again. Deleting an album also makes the library scan look at its folder again, so a rescan really brings it back (before, the scan skipped the folder as "unchanged").
- The add and rescan messages say how many came back with their old pictures and edits. The "Remove ALL" prompts say the games will be remembered.

## Fixed: the build couldn't find the microcassette pre-built images
- The images are kept in **dont delete\Microcassette pre built database** in the project folder. The app already looked there, but the build's image check and the installer's copy step only looked in **assets\micro\prebuilt**, which holds just albums.json. So every build reported all 586 images missing, and the installer would have shipped the database without its pictures.
- Now the check before each build looks in both folders, plus `DIGIDECK_PREBUILT_DIR` if it's set, and gathers albums.json and the images into **build\prebuilt-micro** for the installer. Unchanged images aren't copied again, and nothing is moved out of your folders. missing-images.txt lists the folders it looked in and only the images that are really missing. Run it on its own with `npm run check-prebuilt`.

## Faster arcade and console shelves
Measured with your own libraries (537 console games with 22,498 tracks; 973 arcade sets):
- **Arcade: about 100,000 disk checks gone.** To find each game's marquee, title, snap, flyer and other pictures, the arcade tried every artwork folder, in your artwork folder and the app's own, with four file types, one file at a time. That came to 103,501 checks every time the shelves opened. Now each artwork folder is read once, and pictures are looked up by name in that list. A folder is read again only when it changes, so new artwork still shows up straight away. Opening the shelves now makes 36 checks the first time and none after that. Same pictures as before (compared game by game), and capitals in file names are matched the way Windows matches them.
- **Arcade: marquees drawn when they come into view.** Each regular board's marquee, picture included, used to be drawn for every board before the shelves appeared. Now it's drawn as it scrolls into view, like the cartridges and boxes. The shelves build in about 0.2 s instead of 0.6 s.
- **Both: game files checked all at once.** The "file missing" check went through every game's file on your X: and V: drives one at a time, which is slow on an external or network drive. Now they're checked in parallel and the answers kept for 30 seconds, so reopening the shelves doesn't check again.
- **Consoles: Digi-Deck's own pictures and clips** are checked against one read of the art and videos folders, not 4,000+ separate file checks.

## Sega CD: the Genesis right up against the CD unit
- The Genesis Model 2 now stands right up against the Sega CD's CD unit, as on the real one, with its left side in line with the end of the base.
- The model had a low shoulder running along the CD unit's left side, which kept the Genesis 15–20 mm away. The real unit has none (its wall rises straight up beside the Genesis), so it's been flattened down to the tray, under the Genesis.
- The tray is shortened to match, and the whole set moved to stay centred in front of the TV.

## Line in for recording
- **LINE IN on the recorder's INPUT knob**, from any deck's recorder: record anything plugged into the computer onto a mixtape. That covers its line-in socket, a USB audio interface (a turntable, tape deck or mixer through one), or a microphone.
- Choosing it opens a dialog listing the computer's inputs, with a live level meter. Set the **Level** (−18 to +18 dB) there before recording. **Hear it through Digi-Deck** plays the input out loud while it records; turn it off for a microphone near the speakers. The input and settings are remembered.
- The sound goes onto the tape as it comes in, with no echo cancelling, noise suppression or automatic level. The deck's display reads IN LINE IN, and the track is named after the input.
- macOS builds now include the note the system shows when it asks to allow the input.

### ScreenScraper developer key built in
- Digi-Deck now has its own ScreenScraper developer key, so gameplay video and art lookups work without anyone entering developer details. Your own ScreenScraper account in Settings is still used if you add one (it gives you more daily lookups).
- The key lives in `src/main/ss-dev.local.json`, which git ignores, so it never lands in the public repository. GitHub builds write it from the repository secrets `SS_DEVID` and `SS_DEVPASSWORD`.

### Floppy deck: modules with several songs
- MO3 files (and other modules) that hold several songs now play. Before, only the first song played, and in game soundtracks like Bejeweled 2's that is often a silent one-second "stop the music" song, so nothing seemed to happen. Now each song in the file is its own track, whether the file is loose or inside a ZIP, 7Z or other archive. Silent stubs under 3 seconds are left out.
- Songs that run past the 30-minute limit now fade out instead of stopping dead.
- For files you added before, open the archive again: it comes in as a new album with all its songs. The old one-song entry can then be removed from the shelf.

### Floppy deck: Amiga music disks with their own loaders
- ADF and DMS music disks that boot straight into their own loader (no AmigaDOS files on them) no longer fail with "root block is damaged". Digi-Deck now searches the disk's raw tracks for ProTracker modules, plain or packed with PowerPacker, and unpacks them. Anthrox's Sploosh disk 1A, for example, now plays all four of its tunes.
- Disks that pack their music in their loader's own format still can't be played, and now say exactly that instead of calling the disk damaged.

### Floppy deck: far more Amiga music disks play
- The raw-track search now understands dozens of Amiga packers through ancient (Imploder, CrunchMania, Rob Northen, StoneCracker, ByteKiller, XPK and more), not just PowerPacker. Unpacked blocks are searched again, so a packed module inside a cruncher is found too.
- Packed module formats (The Player, ProPacker, NoisePacker, Promizer, ProRunner, Unic Tracker and about 40 more) are found on the tracks and turned back into ProTracker modules, using libxmp's ProWizard.
- Found tunes are checked for real notes and sample data, so stray matches in a disk's program code are left out. Sploosh 1A now also gives up its menu tune, Carib Jive.
- Disks are only searched once: the result is kept in the library database (a new disk_scans table), matched by the disk's contents. Opening the same disk again, even renamed or moved, takes a millisecond. Disks where nothing was found are remembered too.
- New WebAssembly engine: assets/tracker/ancient.wasm (BSD 2-clause), built with LLVM's exception runtime (tools/ancient-build). xmp.wasm is rebuilt with ProWizard (MIT).

### Box art from the web
- **ScreenScraper** is now a picture source in the "from the web" window (consoles). It lists the box front, back and spine, the whole box texture, the cartridge or disc, title screen and screenshots, per region, with the kind for the slot being filled first. It uses Digi-Deck's built-in developer key and your ScreenScraper account if one is set; the pictures' addresses (which carry the keys) never leave the main process.
- **The Cover Project's "Verify you are human" loop fixed.** The app told sites it was Chrome 130 while its browser is really Chromium 138 (Electron 37), so Cloudflare kept rejecting the check after it was ticked. Every web lookup (pictures, music sites, videos) now uses the real browser identity, set on the whole web session.
- **TheGamesDB pictures:** when a picture won't download directly or through the app's browser session, it's opened in a hidden browser tab and copied from there. If all three fail, the message now says why (the server's answer).

### Unwarp works from Adjust the picture
- Edit info > a label, box or disc > Adjust > **Unwarp…** opened underneath the Adjust window, so it couldn't be used; closing Adjust uncovered it, but by then its result had nowhere to go. The picture tools (Adjust image, Unwarp) now always open on top of every dialog, and so do the web picture search and the little messages at the bottom of the screen.

### ScreenScraper login test says what went wrong
- **Test the ScreenScraper login** now checks the developer key and your account separately, and shows ScreenScraper's own reason (translated from its French) when either is refused: a developer key it doesn't accept (or one not switched on yet), a user name or password it doesn't accept (with a reminder to use the user name, not the email address), the site being busy or closed, or today's lookups used up. Before, every refusal looked the same.
- The ScreenScraper picture search reports the same reasons.

### Box art: ScreenScraper first, then LaunchBox
- **Consoles - Get box art / Find box art** now asks ScreenScraper first (box front, back, spine, cartridge or disc, title screen, screenshot - US first, Japanese first for Japanese games), and the LaunchBox Games Database only for what ScreenScraper didn't have. If ScreenScraper's lookups run out or it's busy, LaunchBox does the rest of the run and the message says why. Each picture remembers its source, so a game matched to a different entry later only loses that source's pictures.
- **Arcade - Get artwork** (new, top of the arcade shelves): the marquee, flyer, title screen, screenshot and box for games your artwork folders have nothing for - ScreenScraper by exact ROM set (or the parent's), then LaunchBox by name. Hand-picked pictures and your artwork folders still come first.
- The LaunchBox index now includes arcade marquees and flyers (it's rebuilt once from the Metadata.zip you already have).

### Cartridge labels (and every console picture): Adjust remembers
- Adjust keeps the original picture and its settings: opening it again starts from the original, where you left it (zoom, position, rotation), instead of re-cropping the already-cropped picture. Unwarp's result becomes the new original. Choosing a different picture starts afresh.
- Closing Edit info any way (Save, Cancel, ✕, Esc) now refreshes the console and shelves, so a label you adjusted shows straight away - before, only Save did, and Cancel looked as if nothing had been saved.

### Arcade boards silent with newer MAME - fixed
- Since MAME 0.278 (its new sound system), MAME records one channel per speaker: mono for most older boards (Mortal Kombat's Williams Y-Unit, CPS1 and many more), four or more channels for some, with a longer WAV header. Digi-Deck read every recording as stereo, so in Tracks mode the jump past the board's boot landed beyond the end of the recording and nothing was heard. MAME now records to its own file, and Digi-Deck keeps a stereo copy up to date from it as it plays (mono to both sides, more channels mixed down), so any MAME version works.
- **Version** in the arcade side panel now always lists every version MAME knows of the game ("Run this ROM set as"), with Automatic (MAME's file check decides, as before) and the other versions on your shelves.
- **Edit info** shows where the music files are (the ROM set, and the music set if any), with Show in folder. The consoles' Edit info does too.
- The arcade side panel scrolls, so the Playlists section and a long track list are never cut off by the player bar.

### Opens straight away (splash screen)
- The splash screen now appears the moment Digi-Deck is opened. Before, all of the app's code (the database engine, the library scanner and much more) loaded first, which could take several seconds on a cold start, especially on Windows, so it looked as if nothing was happening. A small new start-up file (src/main/boot.js) puts the splash up and only then loads the rest. The splash is also drawn solid instead of see-through, so it shows from its first frame.
- Opening Digi-Deck again while it's still loading brings the splash (or the window) to the front instead of starting a second copy.

### ROM Checker
- **Settings > Arcade > Check my ROMs… (ROM Checker)** opens Digi-Deck ROM Checker, a new companion app that checks your arcade ROM sets and CHDs against Digi-Deck's MAME. **Locate…** points to it if it's installed somewhere unusual.

### PlayStation jewel case and disc
- PlayStation games now come in a proper US PlayStation jewel case and disc, from sodaraptor's free PSX Jewel Case model: chrome hinge, black ribbed spine, clear lid and tray, booklet inside the lid, and the PlayStation's black-bottomed disc.
- Each game's own art goes into it: the cover under the lid, the back and spine in the tray (a full tray-card scan is split into back and spines; with no spine picture, a black spine with the title is made), and the disc label on the disc.
- Only the PlayStation uses it. The PS2, Dreamcast, GameCube, Saturn and Sega CD keep their own cases, and all the animations (the case sliding in, opening, the disc going across) are unchanged.

### Cartridge labels
- A cartridge label picked from a web search (or a file) now shows on the cartridge. Before, a picture that wasn't the shape of a Super NES label was ignored on most consoles, so the N64 (whose labels are tall) showed the box front or a made-up label instead, and a photo of a cartridge had its label stretched to fit.
- The label is now always fitted to the shape of that console's label by trimming the edges, never stretched: a label scan is used whole, a photo of a cartridge has its label found in it (white strip included), and any other picture is trimmed to fit.

### Arcade sound
- Mortal Kombat (every version) and the other Midway T-unit and Y-unit boards play their music in Tracks mode. Digi-Deck was sending the sound codes to the wrong half of the sound register, and with the bit that holds the sound board in reset, so the board stayed silent.
- Teenage Mutant Ninja Turtles and the Konami boards that wait for a nudge after each sound code (a sound-CPU interrupt) now get it, so they play too.
- Track recordings made before this fix are made again the first time they're played, so old silent copies aren't reused.

### Arcade sound check
- **Settings > Arcade > Check every game's sound** goes through every game on the arcade shelves by itself: it plays a piece of music from each (or Game mode for games without a track list), listens, and writes a report of which play, which stay silent, which MAME couldn't start (with its reason) and which sets are missing. It runs several games at once, a few seconds each, and can be stopped and picked up again; games that already played are skipped next time.

### MiniDisc
- The disc no longer gets left at the bottom of the player after it's handed over from the library. On a slower PC the hand-over could finish before the disc was ready for it, so the disc stayed parked below the player while the music played. If the player ever finds the disc left outside while music is playing, it now slides it in by itself.

### Arcade: more boards play their music (from the sound check)
- Taito boards with the TC0140SYT / PC060HA sound link now play: Darius, Darius II, Top Speed, Galmedes, Drift Out, PuLiRuLa, Puzzle Bobble and the rest of the Taito B / F2 / Z families. Their sound CPU is no longer restarted before a piece (that broke the link), and their watchdog is fed so the board doesn't reset every 13 seconds.
- Sega System 16A / 16B / 18, OutRun, Super Hang-On and X Board games (After Burner, Turbo OutRun, Alien Storm, Alien Syndrome, Tetris) now play: the command is handed to the sound CPU directly, since the chip that normally carries it moves around the memory map. System 18 boards get a longer boot first. X Board games, whose CPUs sit on a sub-board, are found.
- Konami boards: Gyruss, Nemesis, Salamander, Vulcan Venture, Parodius, The Simpsons and Turtles in Time now get the nudge their sound CPU waits for, and X-Men's sound chip has its volume turned up.
- Also playing now: Mortal Kombat II (DCS sound), Double Dragon II, Truxton and Zero Wing (Toaplan), Galivan (a latch on the CPU's I/O ports), and Raiden's Seibu sound link is driven the way the game does it.
- Neo Geo: games whose own sound program starts after the BIOS jingle (Blazing Star, Legend of Success Joe, Neo Bomberman and others) are now taken over after the game has set up its sound, so their music plays. Each game's timing is learnt once, the first time it's played.
- Boards that reset themselves through a watchdog that's fed by a read (Tetris, The Simpsons, Darius II) no longer reset mid-piece, and if a board does reset, playback carries on instead of stopping.
- The sound check now tries up to four pieces before calling a game silent (some first codes are a short jingle, or not music on that version of the game).

### Virtual Boy
- The monitor is bigger, stands on a two-pole stand to the left of the Virtual Boy and faces you, its panel tilted back a little toward you; its screen has the Virtual Boy's own shape, so the picture fills it.
- The game's box stands up to the right of the stand, its front square to you, and the view is pulled back a little so everything fits.

### Virtual Boy screen, boot and logos
- Title screens, screenshots and gameplay on the Virtual Boy (eyepieces and monitor) are as bright as they should be. Pictures were turned red by their overall brightness, which counts red at only 30%, so Virtual Boy captures (already red on black) showed at a third of their brightness; they now keep their full red.
- Switching on shows the real Virtual Boy boot screen (the VIRTUAL BOY logo over its dotted panel), a little longer than before.
- The boxes and labels Digi-Deck draws when a game has no scans now carry the game's own title logo instead of its name in plain type. "Get box art" fetches it (ScreenScraper's wheel logo, or LaunchBox's clear logo) for games that don't have it yet, and Edit info has a Title logo slot to set one by hand.
- The console logos on generated cartridge and disc labels (Virtual Boy, N64, Game Gear, 32X, Sega CD) are the real logo pictures again; a path mix-up had been leaving them as typed lettering.

### Simpsons TV
- A third TV for the console player: **Simpsons TV** (the TV menu under the track list). It's the purple set with the grey screen surround, the turquoise knobs and grille and the little legs, from BigBoyBob's "Simpsons TV for 3.5 inch screen" (after buba447's original, CC BY 4.0), drawn from its 3D-printing parts. The game picture shows in its rounded screen, and the top knob switches it on and off. It keeps its own colours whatever the app's theme.

### School TV
- A fourth TV for the console player: **School TV** - an old set on a school AV cart (Minh Nguyen's "Old Retro TV (2K)", CC BY-NC 4.0). The VCR is gone from the middle shelf and the console sits there instead, with the whole cart in view; the game plays on its screen and the red dial on its front panel switches it on and off. Only this TV puts the console on a shelf - the others are unchanged.

### Simpsons TV, new model
- The Simpsons TV is now drawn from a new low-poly model: the purple set with the cable box and rabbit ears on top, the two knobs and the grille on the right and the little blue legs. The upper knob is the power switch.

### The picture fills the screen
- On every TV (Panasonic, Sony, Simpsons, School) the picture now fills the whole screen. It used to be fitted inside, which left dark bars when the picture's shape didn't match the tube; now it's scaled to cover, and only a little is lost off the edges.

### School TV: console and games on the cart
- The console on the middle shelf is smaller, so it fits under the TV.
- The game now stands on the cart's bottom shelf, cover facing you. A cartridge game's box opens where it stands and the cartridge goes up into the console. A disc game's case tips back onto the shelf, opens, gives up its disc, and stands back up when the disc comes home.

### Nine more TVs
- New sets in the TV menu: **Royal Star (1950s)**, **Radiation King** (the Fallout set on its legs), **1980s Wood-Grain TV** (a Hitachi with its dials), **Red Retro TV**, **Grandma's TV**, **Sony PVM-14L2** (the studio monitor), **Old TV/VCR**, and, in your own copy only, **BioShock 2 TV** and **New Vegas TV**. Each is drawn from its 3D model with the screen cut out, and its own knob, dial or button is the power switch. The picture fills every screen.
- On every set, the console is now sized by the screen, so a small-screened set gets a smaller console, and the console never covers the screen.

### School TV: real sizes
- The console, the game boxes and the disc cases on the School TV's cart are now shown at their real sizes against the cart (the cart is 785 mm wide), measured at the front of the console where it meets the front of the shelf. They were far too big before.
- The Genesis and Master System game cases now stand on the bottom shelf too, cover facing you; they tip back, open, and the cartridge goes up to the console.

### School TV: games stand straight
- The boxes and cases standing on the cart's bottom shelf now lean back very slightly and sit a little further back on the shelf. The camera looks down on that shelf steeply, so a truly upright box looked as if it was tipping forward off the edge; now they look upright and settled.

### BioShock 2 and New Vegas TVs in every copy
- The BioShock 2 TV and New Vegas TV are now part of the app for everyone (they were only in the owner's copy). Credits are in the manual and THIRD_PARTY_NOTICES.

### Removal requests
- The README, the manual's credits and THIRD_PARTY_NOTICES now say that anyone whose work is included can ask, through the GitHub issues page, for it to be credited differently or taken out.

### Arcade: ROM repair
- Games MAME refused to start because of a missing file now start when the music doesn't need that file. Digi-Deck makes up for it from your own ROM files (the same file in another set, an older revision of the chip, or a blank for a logic, colour or protection chip), in its own data folder; your ROM files aren't touched and nothing is downloaded. Among those brought back: R-Type, R-Type II, R-Type Leo, Out Run, Hang-On, Double Dragon, Power Drift, Revolution X, Off Road Challenge, Smash TV, Night Slashers, Karnov, Gradius (Nemesis bootleg), TwinBee, INDY 500, Manx TT, Virtua Cop, X-Men, Xevious, Galaga and Dig Dug.
- A ROM file with (nearly) nothing in it is recognised, and Digi-Deck says so: "it holds 1 of the 24 files the game is made of".

### Arcade: new sound drivers
- **Midway DCS** (Mortal Kombat II and 3, Revolution X, Cruis'n USA, Cruis'n World, Off Road Challenge, Rampage World Tour): commands go as the byte pairs the board expects, with its volume turned up first. Mortal Kombat II only gave a quiet drone before, whatever track was picked. The Cruis'n games, Off Road Challenge, Rampage World Tour and Mortal Kombat 3 have track lists now (found by scanning, so without names).
- **Sega**: System 32 (Rad Mobile, Jurassic Park, Alien 3, OutRunners), Virtua Racing, Daytona USA, Virtua Cop, Sega Rally, INDY 500, Manx TT, Hang-On hardware, and the MPEG music boards (Sega Touring Car, Scud Race, Sega Rally 2, Daytona USA 2 - the last two play their music even though the games don't run in MAME yet).
- **Taito F3** (Darius Gaiden, Gunlock / RayForce, Galactic Storm), **Namco System 1** (Splatterhouse, Pac-Mania), **Namco Galaga and Mappy boards** (Galaga, Dig Dug, Xevious, Dig Dug II), **Seibu** (Raiden, Raiden II), **Konami** (X-Men, Scramble), **Bally/Midway** (Journey), Mega Man: The Power Battle, Smash TV and Night Slashers.
- **Neo Geo**: Magical Drop II, Street Hoop, Super Dodge Ball and Double Dragon, which want something extra before each piece.

### Arcade: a stricter sound check
- The check tries a second piece and wants it to sound different, tries Game mode when a game's tracks can't be picked, and lists empty and incomplete ROM sets separately. Everything is checked again once after this update, and recordings made with the old drivers are made anew.

## Digi-Deck 2.1.1

### Arcade
- **Tracks can be picked in more games**: Demon's World and Konami's System GX (Sexy Parodius).
- **ROM repair notices new files**: adding a BIOS, a board file or a fuller copy to your ROM folders makes it look again, instead of keeping the blank it had made before.
- **A repaired set stays known as repaired** the next time it's played, so it keeps being driven the right way.
- **.7z sets** are left for MAME to read, and are never called empty.
- The sound check's report says which Digi-Deck version made it.

## Digi-Deck 2.1.2

### Arcade
- **Sega Model 3 music**: Le Mans 24, Virtual On: Oratorio Tangram, Dirt Devils, The Ski Champ and L.A. Machineguns have track lists for the first time (their sound boards are driven directly, so it doesn't matter that some of these cabinets sit waiting for a network). Daytona USA 2: Power Edition uses Daytona USA 2's list.
- **Neo Geo sets aren't called repaired** any more for lacking spare BIOS versions MAME doesn't need. Over Top's tracks play again.
- **The sound check tries Attract mode** before it calls a game silent (DoDonPachi II, Martial Masters and other IGS games).

## Digi-Deck 2.1.3

### Console games
- **Get videos…** on the console shelves finds a gameplay video for every game that doesn't have one, always in the smallest version: ScreenScraper first, then a one-minute piece of a play-through from YouTube. It works in the background, can be stopped and carried on later, and lists the games it found nothing for.
- **Downloading music works again.** vgmrips.net sent its browser check instead of the file, and Zophar's downloads failed with "ERR_BLOCKED_BY_CLIENT". Both now download the way a browser does it. A download that isn't really an archive is never put on the shelves, and the line under the list shows how far it is.
- **More of vgmrips:** the NES had no list at all (its page had moved), and the Famicom, Famicom Disk System, Game Boy Color and Genesis lists were never shown. Consoles a site doesn't have (Master System and Game Gear on vgmrips; 32X, Sega CD and Virtual Boy on Zophar) aren't offered there any more.
- The consoles have their own row at the top of the shelves, so the buttons and the progress line have room.

### Other fixes
- **Pictures from the web** (Edit info > Web…) load faster: a picture kept on another server than its page was refused at first and fetched the slow way.
- The ScreenScraper videos in the search show their size.
- Closing Digi-Deck really closes it. After using the music download or the picture search it could go on running unseen, for a couple of minutes or for good.

## Digi-Deck 2.1.4

### Arcade artwork and videos
- **Get artwork & videos…** on the arcade shelves fills in what's missing: each game's marquee, title screen, screenshot and flyer, and a gameplay video in the smallest version there is. ScreenScraper first (by ROM set, so it's always the right game), then the LaunchBox database for pictures and YouTube for videos.
- **Your own always come first:** the picture chosen in Edit info, then your picture packs, then your artwork folder. What you already have is never downloaded, and a picture you add to a folder later takes over from a downloaded one.
- Settings > Arcade has new sources for **title screens, screenshots, flyers and gameplay videos**, and the artwork folder can have a videosnaps folder.
- It works in the background, can be stopped and carried on, and lists what nobody had. All the versions of a game share one set.
- Clicking a game on the shelves shows its title screen, screenshot, flyer and video too, and Edit info has a slot for each.

### Board photos
- **The raised 3D look is gone.** Boards are shown flat, exactly as photographed.
- **They're shown whole** instead of being cropped to one shape, and a cut-out photo keeps its own outline.
- **Reset** (Board photos… on the shelves, and in Edit info) undoes Straighten, Adjust and turning, for one board or all of them. It works even when the photos have moved to another folder since: the photo is found again in your board photo source.
- **Turn** in the same window gives a board a quarter turn, for one whose connector doesn't face the player.
- **Straighten all** leaves boards alone that are already cut out of their background. It used to crop and distort those.
- A straightened cut-out photo stays see-through instead of getting black corners.

## Digi-Deck 2.1.5

### A new arcade player
- **An arcade cabinet with four screens and a cartridge connector**, joined by cables. The game's marquee is lit up on the cabinet, its title screen and then its gameplay video play on the monitor, the playback buttons are on its front, and the meters are in a panel at its foot.
- **Boards and cartridges plug in from above**, just far enough to cover their contacts.
- **The left screen** shows the game's name on up to two lines, then what the board is doing, then the time. The piano roll, the sound hardware and the circuit board with the game's chips each have a screen of their own. The track and length lists are on the connector.
- **It takes the colours of every theme.** The Original theme leaves it white and blue.
- It fits any window as one piece, down to the smallest.

### Boards
- **Boards stand on their own connector.** Digi-Deck looks for the row of contacts in each photo, turns that edge down and stands the board level. For one it can't make out, **Turn** in Board photos… (or **Board photo** in Edit info) sets it by hand.
- Board photos… and Edit info show boards the way they stand in the player.
- **Boards with no photo** are drawn in more detail, upright, with the game's own chips.

### Sound chips
- The chips have their proper names and numbers of voices. The NEC uPD7759, Sega PCM, Yamaha SCSP and MultiPCM, Namco C140 and C352, Ricoh, Konami and others had a wrong count or a name cut short.
- Filters and whole sound boards, which MAME lists among the chips, no longer get a chip and a meter.

## Digi-Deck 2.1.6

### Get art and Get videos are separate
- Both the **arcade shelves** and the **console shelves** have a **Get art…** button and a **Get videos…** button. Get only the pictures, only the videos, or run both at once: each has its own window and its own line at the top of the shelves.
- On the console shelves, **Get art…** replaces Get box art. It works in the background like the videos do: a progress bar, **Stop** and carry on, new boxes appearing on the shelves as they come, and a list of the games it found no box for, each with an **Edit info** button.
- What nobody had isn't looked for again for a month, unless you tick **Look again**.

### Arcade: found by ROM name or by title
- **Get art…**, **Get videos…** and the **Web…** lookups in Edit info try a game's **ROM name** (mk.zip) or its **title**, whichever ScreenScraper and LaunchBox know. In the Web… windows you can type either one: *mslug3* works as well as *Metal Slug 3*.
- **Web… > ScreenScraper found nothing for most arcade games.** For pictures it searched for the whole name with its version, like "Mortal Kombat (rev 4.0 09/28/92)". For videos it only looked among the games ScreenScraper files under MAME, and most are filed under their maker or board (Midway Classics, Neo-Geo, Capcom Play System 2 and so on). It looks there now.
- What you type in the gameplay video search is now what ScreenScraper is asked for. It kept using the game's own name.
- When ScreenScraper sends a slightly broken answer, it's repaired instead of being taken for "not found".

### Arcade: the flyer is the main picture
- Click a game on the arcade shelves and its **flyer** comes up first, then its board, marquee, screens and video. Edit info and the phone remote show the flyer too. A game with no flyer still shows its board, and a Neo Geo AES game its box.

### Arcade: the connector marker
- A board's **Adjust…** has a yellow **connector marker**, with the board shown beside it as it will stand in the player. Drag the marker onto the connector: if that's on another side, the board turns to stand on it. Its line sets how far the board goes into the slot.
- **Straighten is gone.** **Unwarp…**, in the same window, does its job. Board photos… keeps Turn, Adjust… and Reset.

### Arcade: Neo Geo AES
- An AES game shows its **marquee** on the cabinet instead of its box's spine. (**Get art…** finds marquees; a game without one gets one drawn with its name.) MVS carts keep their end label.

### Fixes
- **LaunchBox never found any arcade pictures:** its database was read without the arcade games in it. It now fills in the flyers, marquees and screens ScreenScraper doesn't have. (The database is read once more the first time.)
- **Web…** in the arcade's Edit info offers ScreenScraper's and LaunchBox's flyers and marquees, not just screenshots and boxes.
- Get art on the console shelves tries both names of a game that has two (Streets of Rage / Bare Knuckle), as Get videos already did.
- The **Adjust** windows fit small Digi-Deck windows: the Cancel and Apply buttons could end up off the bottom of the screen.
- The previews in the console games' Edit info stand side by side again.
- The phone remote shows who made an arcade game.

## Digi-Deck 2.1.7

### Arcade: each game's real board
- The player's middle screen shows what a game's board is really made of: its **sound chips** (how many, their voices, how they make their sound, their speed), its **processors** and the **board's name**. Gyruss has its five AY-3-8910s and four processors; Mortal Kombat says T Unit or Y Unit, depending on the version you have.
- The circuit board, the boards Digi-Deck draws for games without a photo, and the cabinet's meters all use those same chips.
- It's built in for every arcade game, from MAME's own hardware list, so it needs no internet connection.
- A board's **ID numbers** come from Arcade Database the first time you open a game. Only the ROM set's name is sent, and Settings > Arcade can switch it off.

### Arcade Database
- **Get art…** asks Arcade Database last, for what ScreenScraper and LaunchBox didn't have. It also finds **photos of boards** now, from LaunchBox and Arcade Database.
- **Get videos…** uses its short gameplay clips when ScreenScraper has none, and the YouTube video it names for a game before searching YouTube.
- It's a site of its own in the **Web…** windows of an arcade game's Edit info, for pictures and for videos.
- Scraping using Arcade Database by motoschifo: https://adb.arcadeitalia.net

### More music sites
- **Arcade: Download music…** on the arcade shelves finds NAOMI and Atomiswave music on **Modland**, **Zophar** and **JoshW's archive**. Games you have without their music come first. **Find its music online…** in the player looks for the game that's plugged in.
- What you download goes onto your copy of the game, and onto its other versions that have no music. A game you don't have gets its own board on the shelf, for its music alone.
- **Consoles: Download music…** has **Modland** for every console but GameCube and 3DS. Type part of a game's or composer's name to search it.
- **JoshW's archive**, **SMS Power** (Master System, Game Gear), **Project 2612** (Genesis) and **SNESmusic** open in a window of their own. Click a download there and Digi-Deck puts it on the right shelf.

### Fixes
- A music set is matched to its game under more of the names it's found by: "Crazy Taxi (Naomi)(1999)(Hitmaker)(Sega)[DC]", "Power Stone 2 (Naomi)", "Dead Or Alive 2".
- A NAOMI or Atomiswave game without music no longer offers to read its sound ROM, which can't work on those boards. It offers to find the music instead.
- Links in notes were dark blue on dark, and hard to read.
