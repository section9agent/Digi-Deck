# Console cartridge models

3D-printing models supplied by the user, converted to binary STL (millimetres, as published). All are assembled in place:
the parts of each set line up as one cartridge. Used by the console player's 3D consoles (src/renderer/*3d.js).

| Folder | Parts | Model | Author | Licence |
|---|---|---|---|---|
| snes | cart | "Large SNES Cartridge" (LG SNES CART NO BACK.stl), 1.83x scale | unknown | unknown - check before sharing |
| nes | cart, sleeve, board | "NES Game Cartridge.. Updated" | UprisingFx | CC BY-SA 4.0 |
| genesis | top, bottom, board | "Dimensionally Accurate Sega Genesis Cart Replica" | unknown | unknown - check before sharing |
| sms | top, bottom | "SEGA Master System replacement cartridge Shell" | RetroGameRevival | CC BY-NC 4.0 |
| gamegear | front, back | "SEGA game gear cartridge case" | David_liao | CC BY-NC 4.0 |
| gb | front, back | "Game Boy Cartridge Shell (Type A)" | esotericsean | unknown - check before sharing |
| gbc | front, back | "Gameboy Color Cartridge shell" (thingiverse.com/thing:5170188) | leslieslaw | CC BY-NC-SA |
| gba | cart | "Gameboy Advance" cartridge | WandererTJ | unknown - check before sharing |
| ds | front, back | Nintendo DS game card (GrabCAD "game-card-nintendo-ds-1"), assembled from its exploded STEP | unknown | unknown - check before sharing |
| 3ds | cart | 3DS game card (GrabCAD "3ds-game-cartridge-1"), scaled from cm to mm | unknown | unknown - check before sharing |
| n64 | front, back, dust-guard | "N64 Cartridge Shell Redux" | jmsaltzman | Public domain (CC0) |

The NonCommercial licences (SMS, Game Gear, Game Boy Color) allow Digi-Deck as a free app, not a paid one.

## Console models (glTF, .glb)

| File | Model | Author | Licence |
|---|---|---|---|
| snes/console.glb | "Super Nintendo Game Console" - a 3D scan (Artec) with its photo texture, cut to 2048 px | unknown | unknown - check before sharing |
| ps1/console.glb | "PlayStation 1" (PS1.fbx: console, lid and buttons, with textures), converted with assimp | unknown | unknown - check before sharing |
| gba/console.glb | "Nintendo Game Boy Advance" (GrabCAD, GBA.STEP), meshed part by part with gmsh; the lens uses the model's own "cristal frontal" artwork | unknown | unknown - check before sharing |
| nes/console.glb | "Nintendo 8 bit console" (STEP, 58 named parts), meshed part by part with gmsh and coloured from its own rendering | unknown | unknown - check before sharing |
| n64/console.glb | "Nintendo 64" with controller (N64_with_controller.fbx and its textures), converted with assimp; the controller, cable, rug and its cartridge left out | unknown | unknown - check before sharing |
| gb/console.glb, gb/print/*.png | "Nintendo Game Boy" (GrabCAD, GB.STEP), meshed part by part; the lens printing, logo and button lettering are the model's own artwork | unknown | unknown - check before sharing |
| sms/console.glb | "Sega Master System" (sega_master_system.fbx and its textures), converted with assimp; the controllers, cable, cards and floor left out, textures cut to 2048/1024 px | unknown | unknown - check before sharing |
| gamecube/console.glb | "Nintendo GameCube" (Gamecube.obj and its textures), converted, turned to face the front and scaled to 161 mm | unknown | unknown - check before sharing |
| dreamcast/console.glb | "Sega Dreamcast" (ProjectDream.fbx and its textures), converted with assimp | unknown | unknown - check before sharing |
| ps2/console.glb | "PS2 model" (PS2 model.stl, one piece), meshed and coloured black | unknown | unknown - check before sharing |
| genesis/console.glb (old) | "Sega Genesis Mini" (GrabCAD, sega_genesis_mini.stp), meshed with OpenCASCADE, brought up to the real Genesis's size (x1.806 = 280 mm wide); the red band, 16-BIT and POWER - ON painted on from above | unknown | unknown - check before sharing |
| genesis/console.glb | "GENESIS" (the-genesis.zip, GENESIS_SketchFab.fbx: the console with its textures), simplified to 30% with gltfpack | unknown (Sketchfab) | unknown - check before sharing |
| genesis/cart.glb | the same scene's Genesis cartridge (Cart_Sonic_3, its circuit board left out); the label is drawn for each game | unknown (Sketchfab) | unknown - check before sharing |
| genesis/case.glb | the same scene's Genesis case (BOX_Moonwalker), brought up to 190.5 mm; its sleeve split into front and the rest, drawn for each game; also used for the Master System and 32X | unknown (Sketchfab) | unknown - check before sharing |
| 32x/console.glb | Your 3D scan of a Sega 32X ("32X Scan": 32X Top, 32X Bottom, Cart Flap Front and Back), cut from 2.5 million faces each, the two shells put together and the flaps set in the slot | your own scan | yours |
| 32x/cart.glb | "Sega 32X cartridge shell" (sega-32x_cartridgeshell-top and -bottom, Original Repro Cart); drawn 1.85x longer for Genesis carts | unknown (Printables/Thingiverse) | unknown - check before sharing |
| virtualboy/console.glb | Virtual Boy (model 1054836: Top, Bottom, Lens (mirrored for the second eye), IPDdial, FocusSlider, SpeakerCoverL/R, StandMount), cut down from 2.5 million faces each, with the stand from model 980985 (stand_assy) under it. The bottom shell sits 22 mm lower than in its file so its posts meet the top's. | unknown | unknown - check before sharing |
| virtualboy/cart.glb | Virtual Boy Game Pak (model 981023, cart-assy), its dust cap left off | unknown | unknown - check before sharing |
| sms/cart.glb (squared up: the model's cartridge was turned 7.8 degrees) | The Sega Master System model's own game cartridge (R-Type) and Sega Card (Hang-On), from sega_master_system.fbx, with its texture (2048 px). The cartridge's label sits at u 0.471-0.550, v 0.597-1.0 of the texture (turned on its side), where a game's own label can be painted in. | unknown | unknown - check before sharing |
| gamegear/console.glb | "Sega Game Gear" (GrabCAD, Sega_Gamegear_STEP.STEP), meshed part by part with OpenCASCADE; the front parts moved 22 mm back to close the model's exploded gap, its cartridge left out | unknown | unknown - check before sharing |
| ds/console.glb | "Nintendo DS" (GrabCAD, Nintendo DS.IGS, a DS Lite), meshed with OpenCASCADE and split into body, buttons and small parts; the stylus left out | unknown | unknown - check before sharing |
| 3ds/console.glb | "New Nintendo 3DS XL" (GrabCAD, New Nintendo 3DS XL.stp: base and lid), meshed with OpenCASCADE | unknown | unknown - check before sharing |
| saturn/console.glb | The Saturn STL parts in this folder (top, bottom, lid), put together: the bottom moved to the top's outline, the top turned round (its buttons to the front, the cartridge slot to the back) and lowered 7 mm to close the gap, the lid turned so its hinge is at the back and set in the top's recess | unknown | unknown - check before sharing |
| segacd/genesis2.glb | "Sega Genesis Model 2 / Sega Mega Drive" (Sega Genesis Model 2.fbx and its textures), converted with assimp, scaled to 212 mm deep | unknown | unknown - check before sharing |
| segacd/segacd2.glb, segacd2-top.json | The user's Sega CD Model 2 model (base.obj and its textures, from the user): its lid, dish and four stray bumps on the front taken out, scaled to the service manual's 396 x 220 mm (the tray fitted to the Genesis 2, which stands right up against the CD unit; the model's low shoulder along the CD unit's left side flattened, as the real one has none), its texture made into the Genesis 2's black plastic, cut to 45% with gltfpack. segacd2-top.json is its top surface, for the lid to follow. The lid and well are built in segacd3d.js from the user's photos | the user | the user's |
| tv/crt.glb, ../tv-panasonic.png | "CRT TV" (crt-tv.zip: model.dae and textures, a Panasonic set), converted with assimp; the front drawn once into tv-panasonic.png with the screen cut out | unknown | unknown - check before sharing |
| ../logos/ps-symbol.png | ps_logo.png from playstation-2.zip's textures, its white background made clear | unknown | unknown - check before sharing |
| floppy/disk.glb, ../../floppy/disk3d/*.jpg | "eksport.obj" (twelve 3.5" disks) and Textures.zip, from the user: one disk taken out, split into body, shutter and write-protect slider, centred in millimetres, converted with assimp; seven of the colour textures, the normal and roughness maps at 2048 / 1024 px; label-c64.jpg is the blank label cut from the blue disk's render | unknown | unknown - check before sharing |
| famicom/console.glb | "mercenarys famicom" (finallow.fbx and its textures; the texture is named GAP_F_Dejaeghere_Quentin), converted with assimp, its colour, normal, roughness / metal and occlusion maps put back in (2048 / 1024 px); scaled in the app to Nintendo's 150 mm width, turned to face the front; the loose second controller and the cables hidden | Quentin Dejaeghere (by the texture's name) | unknown - check before sharing |
| famicom/cart.glb | "Famicom cartridge" (sketchfab.com/3d-models/famicom-cartridge-21220c700107410fbe543127dc49b286), its glTF packed into one file; the game's label replaces its sticker | omkommersind | CC-BY-4.0 - credit the author (see cart-license.txt and THIRD_PARTY_NOTICES.md) |
| ../logos/segacd.png, segacd-print.png | The SEGA CD logo, from the user; segacd-print.png is it in silver with the black made clear, for the lid | the user | the user's |

## Notes for the consoles still to build

- **Dreamcast:**
  - **Disc:** drawn the way the PlayStation's is, with the CD player's disc art (S.drawCD) and jewel case (S.cdCaseArt). LaunchBox's disc picture goes on the label, or one is made from the box front.
  - **Lid:** stays open while it plays, so the disc is seen spinning.
  - **Music:** DSF sets, and ADX / AHX streams.
- **Saturn and GameCube:** lid open while playing, as on the PlayStation.
- **PS2:** the tray stays out with the disc visible.

## Theme pictures
| File | From | Licence |
|---|---|---|
| assets/themes/retro80s-bg.jpg | the user's picture (airbrushed megastructure under a red sky) | unknown - check before sharing |
| assets/slipmat-retro80s.png | the user's picture (airbrushed computer with lightning), cut round | unknown - check before sharing |
| assets/themes/retro80s-lights.svg, backrooms-hall.jpg | made here | the app's |

Theme pictures for Galaxy, Northern Lights, Waterfall, Tropical, Fire, Tie-Dye and the holiday themes were drawn for Digi-Deck (generated SVG and Python-painted images). Their fonts come from Google Fonts via Fontsource, under the SIL Open Font License.
