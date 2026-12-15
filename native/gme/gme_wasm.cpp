// Digi-Deck's front end for Game_Music_Emu (libgme, LGPL 2.1) built to WebAssembly: NSF/NSFe, SPC, VGM, GBS (and GYM, HES,
// KSS, AY, SAP). One emulator at a time; samples are 16-bit stereo, interleaved.
#include "gme.h"
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#define EXPORT(n) __attribute__((export_name(#n)))

static Music_Emu* emu = 0;
static gme_info_t* info = 0;
static char text[1024];

extern "C" {
EXPORT(dd_alloc) void* dd_alloc(int n) { return malloc(n); }
EXPORT(dd_free) void dd_free(void* p) { free(p); }
EXPORT(dd_text) const char* dd_text() { return text; }
// open a file's bytes; returns the number of tracks, or -1 (dd_text() says why)
EXPORT(dd_open) int dd_open(const void* data, int size, int rate) {
  if (info) { gme_free_info(info); info = 0; }
  if (emu) { gme_delete(emu); emu = 0; }
  gme_err_t e = gme_open_data(data, size, &emu, rate);
  if (e) { strncpy(text, e, sizeof text - 1); return -1; }
  gme_ignore_silence(emu, 0);
  return gme_track_count(emu);
}
// start a track (0-based); fills dd_text() with "length|intro|loop|song|game|author|system" (ms, then text)
EXPORT(dd_start) int dd_start(int track) {
  if (!emu) return -1;
  gme_err_t e = gme_start_track(emu, track); if (e) { strncpy(text, e, sizeof text - 1); return -1; }
  if (info) { gme_free_info(info); info = 0; }
  if (!gme_track_info(emu, &info, track) && info)
    snprintf(text, sizeof text, "%d|%d|%d|%s|%s|%s|%s", info->length, info->intro_length, info->loop_length, info->song, info->game, info->author, info->system);
  return 0;
}
// n samples (n/2 stereo frames) into out
EXPORT(dd_play) int dd_play(short* out, int n) { if (!emu) return -1; gme_err_t e = gme_play(emu, n, out); return e ? -1 : 0; }
EXPORT(dd_tell) int dd_tell() { return emu ? gme_tell(emu) : 0; }
EXPORT(dd_seek) int dd_seek(int ms) { return emu && !gme_seek(emu, ms) ? 0 : -1; }
EXPORT(dd_ended) int dd_ended() { return emu ? gme_track_ended(emu) : 1; }
EXPORT(dd_voices) int dd_voices() { return emu ? gme_voice_count(emu) : 0; }
EXPORT(dd_voice_name) const char* dd_voice_name(int i) { return emu ? gme_voice_name(emu, i) : ""; }
// mute every voice but one (or -1 for all on): rendering each voice alone gives the chip's voices for the scopes
EXPORT(dd_solo) void dd_solo(int i) { if (emu) gme_mute_voices(emu, i < 0 ? 0 : ~(1 << i)); }
EXPORT(dd_tempo) void dd_tempo(double t) { if (emu) gme_set_tempo(emu, t); }
}
