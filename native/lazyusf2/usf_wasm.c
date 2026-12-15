/* Digi-Deck's front end for lazyusf2 (N64 USF; mupen64plus-based, GPL 2) built to WebAssembly: the reserved sections of the
   USF and its libraries are uploaded in psflib order, then 16-bit stereo is rendered, resampled to the rate asked for. */
#include <stdlib.h>
#include <string.h>
#include "usf/usf.h"
#define EXPORT(n) __attribute__((export_name(#n)))
static void *st = 0;
static const char *err = "";
EXPORT(dd_alloc) void *dd_alloc(int n) { return malloc(n); }
EXPORT(dd_free) void dd_free(void *p) { free(p); }
EXPORT(dd_error) const char *dd_error(void) { return err ? err : ""; }
EXPORT(dd_open) int dd_open(int compare, int fifo, int hle) {
  if (st) { usf_shutdown(st); free(st); }
  st = malloc(usf_get_state_size()); if (!st) return -1;
  usf_clear(st); usf_set_compare(st, compare); usf_set_fifo_full(st, fifo); usf_set_hle_audio(st, hle); return 0;
}
EXPORT(dd_upload) int dd_upload(const uint8_t *d, int n) { return st ? usf_upload_section(st, d, n) : -1; }
EXPORT(dd_render) int dd_render(int16_t *buf, int frames, int rate) { if (!st) return -1; err = usf_render_resampled(st, buf, frames, rate); return err ? -1 : frames; }
