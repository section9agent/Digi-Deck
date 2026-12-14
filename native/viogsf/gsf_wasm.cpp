// Digi-Deck's front end for viogsf (VBA-M's GBA core, GPL 2) built to WebAssembly: the GSF's ROM (put together from the file
// and its libraries in JavaScript) is loaded at its entry point, and the core is run until enough sound has come out.
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include "vbam/gba/GBA.h"
#include "vbam/gba/Sound.h"
#define EXPORT(n) __attribute__((export_name(#n)))

struct Out : public GBASoundOut {
  uint8_t *buf = 0; size_t len = 0, cap = 0;
  void write(const void *samples, unsigned long bytes) override {
    if (len + bytes > cap) { cap = (len + bytes) * 2; buf = (uint8_t *)realloc(buf, cap); }
    memcpy(buf + len, samples, bytes); len += bytes;
  }
};
static GBASystem *sys = 0; static Out *out = 0;

extern "C" {
EXPORT(dd_alloc) void *dd_alloc(int n) { return malloc(n); }
EXPORT(dd_free) void dd_free(void *p) { free(p); }
EXPORT(dd_open) int dd_open(uint8_t *rom, int size, uint32_t entry, int rate) {
  if (sys) { soundShutdown(sys); CPUCleanUp(sys); delete sys; sys = 0; }
  if (!out) out = new Out(); out->len = 0;
  sys = new GBASystem();
  sys->cpuIsMultiBoot = (entry >> 24) == 2;
  if (!CPULoadRom(sys, rom, size)) return -1;
  soundInit(sys, out); soundSetSampleRate(sys, rate); soundReset(sys);
  CPUInit(sys); CPUReset(sys);
  return 0;
}
// n stereo frames (16-bit) into buf
EXPORT(dd_render) int dd_render(int16_t *buf, int n) {
  if (!sys) return -1;
  size_t want = (size_t)n * 4; int guard = 0;
  while (out->len < want && guard++ < 100000) CPULoop(sys, 250000);
  size_t k = out->len < want ? out->len : want;
  memcpy(buf, out->buf, k); memmove(out->buf, out->buf + k, out->len - k); out->len -= k;
  return (int)(k / 4);
}
}
