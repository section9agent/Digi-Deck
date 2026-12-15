/* Digi-Deck's front end for vio2sf (DeSmuME's DS core, GPL 2) built to WebAssembly. The 2SF's ROM and save state are put
   together from the file and its libraries in JavaScript (the same rules as vio2sf's loader) and handed in here. */
#include <stdlib.h>
#include <string.h>
#include "desmume/state.h"
#define EXPORT(n) __attribute__((export_name(#n)))
static NDS_state *core = 0;
EXPORT(dd_alloc) void *dd_alloc(int n) { return malloc(n); }
EXPORT(dd_free) void dd_free(void *p) { free(p); }
EXPORT(dd_open) int dd_open(u8 *rom, int romsize, u8 *st, int stsize, int frames, int arm7cd, int arm9cd, int sync) {
  if (core) { state_deinit(core); free(core); core = 0; }
  core = (NDS_state *)calloc(1, sizeof(NDS_state));
  if (state_init(core)) { state_deinit(core); free(core); core = 0; return -1; }
  core->dwInterpolation = 0; core->dwChannelMute = 0;
  core->initial_frames = frames; core->sync_type = sync; core->arm7_clockdown_level = arm7cd; core->arm9_clockdown_level = arm9cd;
  if (rom && romsize) state_setrom(core, rom, (u32)romsize, 0);
  state_loadstate(core, st, (u32)stsize);
  return 0;
}
/* n stereo frames at 44.1 kHz */
EXPORT(dd_render) int dd_render(s16 *buf, int n) { if (!core) return -1; state_render(core, buf, n); return n; }
/* mute channels (bit per channel, 16 channels) - each voice alone for the scopes */
EXPORT(dd_mute) void dd_mute(int mask) { if (core) core->dwChannelMute = mask; }
