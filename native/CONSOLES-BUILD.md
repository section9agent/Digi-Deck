# Console player sound engines - how they're built

All built with wasi-sdk 24 (clang, `--target=wasm32-wasi`, reactor modules: `-mexec-model=reactor`), run by Node's WASI in
src/main/con-worker.js. The front end for each is in this folder; the libraries are the upstream sources at these commits.

| Engine | Front end | Upstream | Commit | Notes |
|---|---|---|---|---|
| gme.wasm | gme/gme_wasm.cpp | github.com/kode54/Game_Music_Emu (with Data_Reader from github.com/kode54/File_Extractor) | master, Nov 2026 | SGC, KSS, HES, AY, SAP, GYM as well as NSF/SPC/GBS/VGM; C++14, `-fno-exceptions`, `HAVE_STDINT_H`; higan's SMP/DSP for SPC (the disassembler's `throw` made an `abort()`); Data_Reader.cpp's UTF-8 helpers renamed (blargg_common.cpp has them too); Ym2612_Emu_Gens/_MAME left out |
| ht.wasm | htfull/ht_wasm.c | github.com/kode54/Highly_Theoretical | (the copy in native/ht) | Saturn + Dreamcast; Musashi 68000 (`USE_M68K`, `LSB_FIRST`), stub setjmp.h in htfull/stub |
| ao.wasm | aosdk/ao_wasm.c | github.com/nmlgc/aosdk | e359a6e | PSF + PSF2; libraries passed in by name with dd_add_file |
| usf.wasm | lazyusf2/usf_wasm.c (dd_open takes a third argument: HLE audio on or off) | github.com/SiliconPlayer/lazyusf2 | 97e5d49 | `_WASI_EMULATED_MMAN`; the FE_* rounding constants defined as 0; zlib from aosdk |
| gsf.wasm | viogsf/gsf_wasm.cpp | github.com/joshbarrass/viogsf | 68a1a1d | GBAcpu.h: the x86 `regparm` attribute left out for wasm |
| 2sf.wasm | vio2sf/2sf_wasm.c | github.com/RGBA-CRT/vio2sf-fork | cbad664 | the ROM and save state are put together in JS (con-worker.js), as drvimpl.c does |
| vgm.wasm | libvgm/vgm_wasm.cpp | github.com/ValleyBell/libvgm | b27cbcd | source in libvgm/src; `VGM_LITTLE_ENDIAN`; ymfm built as C++14; zlib from MAME's 3rdparty; libvgm/cpconv_stub.c in place of iconv (UTF-16 GD3 tags to UTF-8) |
| ncsf.wasm | ncsf/ncsf_wasm.cpp | github.com/CyberBotX/in_xsf (src/in_ncsf/SSEQPlayer) | 74fceae | C++17; the SDAT's `throw`s call ncsf_fail() (no exceptions in wasm); ncsf/convert.h and ncsf/XSFCommon.h hold the two framework helpers it uses |
| vgmstream.wasm | vgmstream/vgm_wasm.c | github.com/vgmstream/vgmstream | 5bc6ae5 | src/base/streamfile_stdio.c: `USE_STDIO_FDUP` off for `__wasi__` (no dup()); `VGM_USE_MPEG` with libmpg123 1.33.7 (github.com/libsdl-org/mpg123) built static for wasm32-wasi: `./configure --host=wasm32-wasi --disable-components --enable-libmpg123 --with-cpu=generic_fpu --disable-shared` |

The PSF containers (the _lib chain, USF reserved sections, GSF and 2SF ROM maps) are read in JavaScript, in the same order psflib uses.

usf.wasm is linked with `-Wl,-z,stack-size=4194304` (a bigger stack than the default 64 KB); the render thread falls back to the full RSP (HLE off) if the quick one hits a memory fault.
