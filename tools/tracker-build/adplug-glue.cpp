// AdPlug for Digi-Deck: loads a PC AdLib song from the preopened folder /d, renders 44.1 kHz 16-bit stereo through
// Nuked OPL3, and taps the register writes so the display can show what each FM channel plays.
#include <cstring>
#include <cstdlib>
#include <string>
#include "adplug.h"
#include "nemuopl.h"
#define EX(n) extern "C" __attribute__((export_name(#n)))
static const int RATE = 44100;
struct Tap : public Copl {
  CNemuopl emu; unsigned char regs[2][256]; unsigned int kon[18]; unsigned char lastOn[18][2];
  Tap() : emu(RATE) { currType = TYPE_OPL3; memset(regs, 0, sizeof regs); memset(kon, 0, sizeof kon); memset(lastOn, 0, sizeof lastOn); }
  void write(int reg, int val) { int chip = (reg & 0x100) ? 1 : currChip, r = reg & 255;
    // count every key press (a key-on bit going up), and remember the note it was pressed on, even if it goes off again in the same tick
    if (r >= 0xb0 && r <= 0xb8 && (val & 0x20) && !(regs[chip][r] & 0x20)) { int ch = chip * 9 + (r - 0xb0); kon[ch]++; lastOn[ch][0] = regs[chip][r - 0x10]; lastOn[ch][1] = (unsigned char)val; }
    regs[chip][r] = (unsigned char)val; emu.setchip(chip); emu.write(reg & 255, val); }
  void setchip(int n) { Copl::setchip(n); }
  void init() { emu.init(); memset(regs, 0, sizeof regs); }
  void update(short *buf, int n) { emu.update(buf, n); }
};
static Tap *opl = 0; static CPlayer *pl = 0; static long towrite = 0; static bool playing = true; static std::string sbuf;
static short *pcm = 0; static int pcmCap = 0; static long ticks = 0;
EX(ap_alloc) void *ap_alloc(int n) { return malloc(n); }
EX(ap_free) void ap_free(void *p) { free(p); }
EX(ap_open) int ap_open(const char *path) {
  if (pl) { delete pl; pl = 0; } if (!opl) opl = new Tap(); opl->init();
  pl = CAdPlug::factory(path, opl); if (!pl) return 0;
  towrite = 0; playing = true; ticks = 0; return 1;
}
EX(ap_songlength) int ap_songlength(int sub) { if (!pl) return 0; unsigned long ms = pl->songlength(sub); pl->rewind(sub); opl->init(); pl->rewind(sub); towrite = 0; playing = true; ticks = 0; return (int)ms; }
EX(ap_subsongs) int ap_subsongs() { return pl ? pl->getsubsongs() : 0; }
EX(ap_rewind) void ap_rewind(int sub) { if (!pl) return; opl->init(); pl->rewind(sub); towrite = 0; playing = true; ticks = 0; }
// render up to n stereo frames; returns frames made (0 at the end of the song). Each player tick is counted, and
// ap_tickflag says whether the last call crossed one (the display samples the channels per tick)
EX(ap_render) int ap_render(int n) {
  if (!pl) return 0;
  if (pcmCap < n) { free(pcm); pcm = (short *)malloc(n * 4); pcmCap = n; }
  int done = 0;
  while (done < n) {
    if (towrite <= 0) { if (!playing) break; playing = pl->update(); ticks++; float r = pl->getrefresh(); if (r < 1) r = 1; towrite = (long)(RATE / r); if (towrite < 1) towrite = 1; if (!playing) break; }
    int k = n - done; if (k > towrite) k = (int)towrite;
    opl->update(pcm + done * 2, k); done += k; towrite -= k;
  }
  return done;
}
// one tick at a time, for the display scan: returns 0 at the end
EX(ap_tick) int ap_tick() { if (!pl || !playing) return 0; playing = pl->update(); ticks++; return playing ? 1 : 0; }
EX(ap_refresh) float ap_refresh() { return pl ? pl->getrefresh() : 70; }
EX(ap_pcm) short *ap_pcm() { return pcm; }
EX(ap_regs) unsigned char *ap_regs() { return opl ? &opl->regs[0][0] : 0; }
EX(ap_kon) unsigned int *ap_kon() { return opl ? opl->kon : 0; }
EX(ap_konnote) unsigned char *ap_konnote() { return opl ? &opl->lastOn[0][0] : 0; }
EX(ap_row) int ap_row() { return pl ? pl->getrow() : 0; }
EX(ap_order) int ap_order() { return pl ? pl->getorder() : 0; }
EX(ap_pattern) int ap_pattern() { return pl ? pl->getpattern() : 0; }
EX(ap_speed) int ap_speed() { return pl ? pl->getspeed() : 0; }
EX(ap_orders) int ap_orders() { return pl ? pl->getorders() : 0; }
EX(ap_patterns) int ap_patterns() { return pl ? pl->getpatterns() : 0; }
EX(ap_instruments) int ap_instruments() { return pl ? pl->getinstruments() : 0; }
static const char *str(const std::string &s) { sbuf = s; return sbuf.c_str(); }
EX(ap_type) const char *ap_type() { return pl ? str(pl->gettype()) : ""; }
EX(ap_title) const char *ap_title() { return pl ? str(pl->gettitle()) : ""; }
EX(ap_author) const char *ap_author() { return pl ? str(pl->getauthor()) : ""; }
EX(ap_desc) const char *ap_desc() { return pl ? str(pl->getdesc()) : ""; }
EX(ap_instrument) const char *ap_instrument(int i) { return pl ? str(pl->getinstrument(i)) : ""; }
#include <cstdio>
EX(ap_probe) int ap_probe(const char *path) { FILE *f = fopen(path, "rb"); if (!f) return -1; fseek(f, 0, SEEK_END); long n = ftell(f); fclose(f); return (int)n; }
