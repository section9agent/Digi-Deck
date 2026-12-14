// HivelyTracker / AHX replayer for Digi-Deck: load from memory, decode one 50 Hz frame at a time, read the pattern data
#include <stdlib.h>
#include <string.h>
#include "types.h"
#include "replay.h"
#define EX(n) __attribute__((export_name(#n)))
static struct hvl_tune *ht = 0; static int16 buf[44100 / 50 * 2 * 4]; static int inited = 0; static int cell[6];
EX(hv_alloc) void *hv_alloc(int n) { return malloc(n); }
EX(hv_free) void hv_free(void *p) { free(p); }
EX(hv_load) int hv_load(uint8 *p, int n, int sub) {
  if (!inited) { hvl_InitReplayer(); inited = 1; }
  if (ht) { hvl_FreeTune(ht); ht = 0; }
  ht = hvl_reset(p, n, 2, 44100, 0); if (!ht) return 0;
  if (!hvl_InitSubsong(ht, sub)) return 0; ht->ht_SongEndReached = 0; return 1;
}
EX(hv_frame) int hv_frame(void) {   // stereo frames made (0 once the song has ended)
  if (!ht || ht->ht_SongEndReached) return 0;
  int n = 44100 / 50 / ht->ht_SpeedMultiplier; hvl_DecodeFrame(ht, (int8 *)buf, (int8 *)&buf[1], 4); return n;
}
EX(hv_pcm) int16 *hv_pcm(void) { return buf; }
EX(hv_name) char *hv_name(void) { return ht ? ht->ht_Name : ""; }
EX(hv_channels) int hv_channels(void) { return ht ? ht->ht_Channels : 0; }
EX(hv_positions) int hv_positions(void) { return ht ? ht->ht_PositionNr : 0; }
EX(hv_tracklen) int hv_tracklen(void) { return ht ? ht->ht_TrackLength : 0; }
EX(hv_subsongs) int hv_subsongs(void) { return ht ? ht->ht_SubsongNr + 1 : 0; }
EX(hv_pos) int hv_pos(void) { return ht ? ht->ht_PosNr : 0; }
EX(hv_row) int hv_row(void) { return ht ? ht->ht_NoteNr : 0; }
EX(hv_version) int hv_version(void) { return ht ? ht->ht_Version : 0; }
EX(hv_voicevol) int hv_voicevol(int ch) { return ht ? ht->ht_Voices[ch].vc_VoiceVolume : 0; }
// one cell: note (with the position's transpose), instrument, fx, param, fx2, param2
EX(hv_cell) int *hv_cell(int pos, int ch, int row) {
  struct hvl_step *s = &ht->ht_Tracks[ht->ht_Positions[pos].pos_Track[ch]][row];
  int n = s->stp_Note; if (n) n += ht->ht_Positions[pos].pos_Transpose[ch];
  cell[0] = n; cell[1] = s->stp_Instrument; cell[2] = s->stp_FX; cell[3] = s->stp_FXParam; cell[4] = s->stp_FXb; cell[5] = s->stp_FXbParam; return cell;
}
EX(hv_insname) char *hv_insname(int i) { return ht && i >= 1 && i <= ht->ht_InstrumentNr ? ht->ht_Instruments[i].ins_Name : ""; }
EX(hv_instruments) int hv_instruments(void) { return ht ? ht->ht_InstrumentNr : 0; }
