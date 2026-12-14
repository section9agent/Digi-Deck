// libxmp for Digi-Deck (the PC tracker formats libopenmpt has no loader for: Funktracker, Liquid Tracker, Slamtilt...)
#include <stdlib.h>
#include <string.h>
#include "xmp.h"
#define EX(n) __attribute__((export_name(#n)))
static xmp_context c = 0; static struct xmp_module_info mi; static struct xmp_frame_info fi; static short pcm[4096 * 2]; static int cell[7]; static int loaded = 0;
EX(xm_alloc) void *xm_alloc(int n) { return malloc(n); }
EX(xm_free) void xm_free(void *p) { free(p); }
EX(xm_load) int xm_load(void *p, int n) {
  if (!c) c = xmp_create_context();
  if (loaded) { xmp_end_player(c); xmp_release_module(c); loaded = 0; }
  if (xmp_load_module_from_memory(c, p, n) != 0) return 0;
  loaded = 1; xmp_get_module_info(c, &mi);
  if (xmp_start_player(c, 44100, 0) != 0) return 0; return 1;
}
EX(xm_render) int xm_render(int frames) {   // 0 at the end of the song (no looping)
  if (!loaded || frames > 4096) return 0;
  if (xmp_play_buffer(c, pcm, frames * 4, 1) != 0) return 0;
  xmp_get_frame_info(c, &fi); return frames;
}
EX(xm_pcm) short *xm_pcm(void) { return pcm; }
EX(xm_pos) int xm_pos(void) { return fi.pos; }
EX(xm_pattern) int xm_pattern(void) { return fi.pattern; }
EX(xm_row) int xm_row(void) { return fi.row; }
EX(xm_total) int xm_total(void) { return fi.total_time; }
EX(xm_chvol) int xm_chvol(int ch) { return ch < XMP_MAX_CHANNELS ? fi.channel_info[ch].volume : 0; }
EX(xm_name) const char *xm_name(void) { return loaded ? mi.mod->name : ""; }
EX(xm_type) const char *xm_type(void) { return loaded ? mi.mod->type : ""; }
EX(xm_channels) int xm_channels(void) { return loaded ? mi.mod->chn : 0; }
EX(xm_orders) int xm_orders(void) { return loaded ? mi.mod->len : 0; }
EX(xm_order) int xm_order(int i) { return loaded ? mi.mod->xxo[i] : 0; }
EX(xm_patterns) int xm_patterns(void) { return loaded ? mi.mod->pat : 0; }
EX(xm_rows) int xm_rows(int p) { return loaded && p < mi.mod->pat ? mi.mod->xxp[p]->rows : 0; }
EX(xm_insname) const char *xm_insname(int i) { return loaded && i < mi.mod->ins ? mi.mod->xxi[i].name : ""; }
EX(xm_instruments) int xm_instruments(void) { return loaded ? mi.mod->ins : 0; }
EX(xm_cell) int *xm_cell(int p, int row, int ch) {
  memset(cell, 0, sizeof cell); if (!loaded || p >= mi.mod->pat) return cell;
  struct xmp_track *t = mi.mod->xxt[mi.mod->xxp[p]->index[ch]]; if (row >= t->rows) return cell;
  struct xmp_event *e = &t->event[row];
  cell[0] = e->note; cell[1] = e->ins; cell[2] = e->vol; cell[3] = e->fxt; cell[4] = e->fxp; cell[5] = e->f2t; cell[6] = e->f2p; return cell;
}
