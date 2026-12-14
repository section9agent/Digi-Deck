// libvgm (VGM/VGZ with every chip it emulates - the Game Boy's among them - plus S98, DRO and GYM) for the console player.
// The file comes in un-gzipped (con-worker.js does that); 16-bit stereo out at the asked rate. dd_info: total frames for two
// loops, and the loop's length in frames (0 = the track ends by itself).
#include <stdlib.h>
#include <string.h>
#include "stdtype.h"
#include "player/playerbase.hpp"
#include "player/playera.hpp"
#include "player/vgmplayer.hpp"
#include "player/s98player.hpp"
#include "player/droplayer.hpp"
#include "player/gymplayer.hpp"
#include "utils/DataLoader.h"
#include "utils/MemoryLoader.h"

static PlayerA* P = nullptr; static DATA_LOADER* L = nullptr; static UINT32 info[2];
extern "C" {
__attribute__((export_name("dd_alloc"))) void* dd_alloc(int n) { return malloc(n); }
__attribute__((export_name("dd_free"))) void dd_free(void* p) { free(p); }
__attribute__((export_name("dd_open"))) int dd_open(const UINT8* data, UINT32 len, UINT32 rate, UINT32 loops) {
  P = new PlayerA();
  P->RegisterPlayerEngine(new VGMPlayer); P->RegisterPlayerEngine(new S98Player); P->RegisterPlayerEngine(new DROPlayer); P->RegisterPlayerEngine(new GYMPlayer);
  if (P->SetOutputSettings(rate, 2, 16, 2048)) return -1;
  PlayerA::Config c = P->GetConfiguration(); c.masterVol = 0x10000; c.loopCount = loops; c.fadeSmpls = 0; c.endSilenceSmpls = 0; c.pbSpeed = 1.0; P->SetConfiguration(c);
  L = MemoryLoader_Init(data, len); if (!L) return -2;
  DataLoader_SetPreloadBytes(L, 0x100); if (DataLoader_Load(L)) return -3;
  if (P->LoadFile(L)) return -4;
  PlayerBase* e = P->GetPlayer();
  if (e->GetPlayerType() == FCC_VGM) P->SetLoopCount(dynamic_cast<VGMPlayer*>(e)->GetModifiedLoopCount(loops));
  P->Start();
  info[0] = e->Tick2Sample(e->GetTotalPlayTicks(loops)); info[1] = e->GetLoopTicks() ? e->Tick2Sample(e->GetLoopTicks()) : 0;
  return 0;
}
__attribute__((export_name("dd_info"))) UINT32* dd_info() { return info; }
__attribute__((export_name("dd_render"))) int dd_render(INT16* out, UINT32 frames) {
  if (!P) return -1; UINT32 got = 0;                    // PlayerA renders at most its buffer (2048 frames) a call
  while (got < frames) { UINT32 want = frames - got; if (want > 2048) want = 2048; UINT32 g = P->Render(want * 4, out + got * 2) / 4; got += g; if (g < want || (P->GetState() & PLAYSTATE_END)) break; }
  return (int)got;
}
}
