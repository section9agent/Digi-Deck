// Digi-Deck: a tiny WebAssembly front end to Highly Theoretical's Dreamcast sound core (sega.c / dcsound.c / yam.c / arm.c)
// for playing DSF files (Dreamcast / NAOMI / Atomiswave music). The PSF container (zlib, _lib chains, tags) is read in
// JavaScript; this only holds the emulator state, takes the uploaded programs and renders 44.1 kHz stereo.
#include <stdlib.h>
#include "sega.h"
#include "dcsound.h"
#include "yam.h"

static void *state = 0;

__attribute__((export_name("ht_alloc"))) void *ht_alloc(unsigned n) { return malloc(n); }
__attribute__((export_name("ht_free"))) void ht_free(void *p) { free(p); }

__attribute__((export_name("ht_open"))) int ht_open(void) {
  if (sega_init()) return -1;
  if (state) free(state);
  state = malloc(sega_get_state_size(2));
  if (!state) return -2;
  sega_clear_state(state, 2);
  sega_enable_dry(state, 1);
  sega_enable_dsp(state, 1);
  sega_enable_dsp_dynarec(state, 0);
  return 0;
}
__attribute__((export_name("ht_upload"))) int ht_upload(void *data, unsigned size) { return state ? sega_upload_program(state, data, size) : -1; }
// render n stereo frames into buf (int16 interleaved); returns frames made or < 0
__attribute__((export_name("ht_render"))) int ht_render(short *buf, unsigned n) {
  unsigned done = 0;
  while (done < n) {
    uint32 count = n - done;
    sint32 r = sega_execute(state, 0x7fffffff, (sint16 *)(buf + done * 2), &count);
    if (r < 0) return done ? (int)done : r;
    done += count;
    if (!count) break;
  }
  return (int)done;
}
