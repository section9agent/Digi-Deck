/* Digi-Deck's front end for vgmstream (ISC licence) built to WebAssembly, without its external codec libraries: the
   streamed music of GameCube (DSP, HPS, ADP, AST), 3DS (BCSTM, BFSTM, BCWAV) and PS2 (ADS/SS2, VPK, MIB, NPSF). The file is
   read through WASI from a folder the worker opens for it; output is 16-bit interleaved, two loops and a 10 s fade. */
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include "libvgmstream.h"
#define EXPORT(n) __attribute__((export_name(#n)))

static libvgmstream_t *lib = 0;
static char text[512];
EXPORT(dd_alloc) void *dd_alloc(int n) { return malloc(n); }
EXPORT(dd_free) void dd_free(void *p) { free(p); }
EXPORT(dd_text) const char *dd_text(void) { return text; }
/* returns the number of subsongs (>= 1) or -1; dd_text(): "rate|channels|samples|loop|loopStart|loopEnd|playSamples|codec" */
EXPORT(dd_open) int dd_open(const char *path, int subsong, double loops, double fade) {
  if (lib) { libvgmstream_free(lib); lib = 0; }
  libstreamfile_t *sf = libstreamfile_open_from_stdio(path); if (!sf) { strcpy(text, "could not open the file"); return -1; }
  libvgmstream_config_t cfg; memset(&cfg, 0, sizeof cfg); cfg.loop_count = loops; cfg.fade_time = fade; cfg.force_sfmt = LIBVGMSTREAM_SFMT_PCM16; cfg.auto_downmix_channels = 2;
  lib = libvgmstream_create(sf, subsong, &cfg); libstreamfile_close(sf);
  if (!lib) { strcpy(text, "not a format vgmstream knows"); return -1; }
  libvgmstream_format_t *f = lib->format;
  snprintf(text, sizeof text, "%d|%d|%lld|%d|%lld|%lld|%lld|%s", f->sample_rate, f->channels, (long long)f->stream_samples, f->loop_flag, (long long)f->loop_start, (long long)f->loop_end, (long long)f->play_samples, f->codec_name);
  return f->subsong_count > 0 ? f->subsong_count : 1;
}
/* up to n frames into buf; returns frames made (0 at the end) */
EXPORT(dd_fill) int dd_fill(short *buf, int n) { if (!lib) return -1; if (lib->decoder->done) return 0; int r = libvgmstream_fill(lib, buf, n); return r < 0 ? -1 : lib->decoder->buf_samples; }  /* buf_samples: frames this call made */
