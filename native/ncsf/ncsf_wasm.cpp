// NCSF (DS Nitro Composer sequences) for the console player: the SDAT and the sequence number are put together in JS from the
// PSF chain (con-worker.js), as XSFPlayer_NCSF does; this plays the sequence with SSEQPlayer (in_xsf, Naram Qashat), mixing the
// 16 channels the same way, out as 16-bit stereo
#include <cstdlib>
#include <cstring>
#include <memory>
#include <vector>
#include <string>
#include <bitset>
#include "SSEQPlayer/common.h"
#include "SSEQPlayer/consts.h"
#include "SSEQPlayer/Player.h"
#include "SSEQPlayer/SDAT.h"

static std::vector<std::uint8_t> sdatData; static std::unique_ptr<SDAT> sdat; static Player *player = nullptr;
static double secPerSample = 0, secIn = 0, secNext = 0;
static char err[256];
[[noreturn]] void ncsf_fail(const std::string &why) { std::strncpy(err, why.c_str(), sizeof(err) - 1); std::abort(); }

extern "C" {
__attribute__((export_name("dd_alloc"))) void *dd_alloc(int n) { return std::malloc(n); }
__attribute__((export_name("dd_free"))) void dd_free(void *p) { std::free(p); }
__attribute__((export_name("dd_error"))) const char *dd_error() { return err; }
__attribute__((export_name("dd_open"))) int dd_open(const std::uint8_t *data, std::uint32_t len, std::uint32_t sseq, std::uint32_t rate, std::uint32_t interp) {
  sdatData.assign(data, data + len);
  PseudoFile file; file.data = &sdatData;
  sdat.reset(new SDAT(file, sseq));
  auto *s = sdat->sseq.get(); if (!s) return -1;
  player = new Player();
  player->allowedChannels = std::bitset<16>(sdat->player.channelMask);
  player->sseqVol = Cnv_Scale(s->info.vol);
  player->sampleRate = rate;
  player->interpolation = static_cast<Interpolation>(interp);
  player->Setup(s);
  player->Timer();
  secPerSample = 1.0 / rate; secIn = 0; secNext = SecondsPerClockCycle;
  return 0;
}
__attribute__((export_name("dd_render"))) int dd_render(std::int16_t *out, std::uint32_t frames) {
  if (!player) return -1;
  for (std::uint32_t n = 0; n < frames; ++n) {
    secIn += secPerSample;
    std::int32_t L = 0, R = 0;
    for (int i = 0; i < 16; ++i) {
      Channel &c = player->channels[i];
      if (c.state > ChannelState::None) {
        std::int32_t smp = c.GenerateSample(); c.IncrementSample();
        std::uint8_t sh = c.reg.volumeDiv; if (sh == 3) sh = 4;
        smp = muldiv7(smp, c.reg.volumeMul) >> sh;
        L += muldiv7(smp, 127 - c.reg.panning); R += muldiv7(smp, c.reg.panning);
      }
    }
    out[n * 2] = static_cast<std::int16_t>(L < -32768 ? -32768 : L > 32767 ? 32767 : L);
    out[n * 2 + 1] = static_cast<std::int16_t>(R < -32768 ? -32768 : R > 32767 ? 32767 : R);
    if (secIn > secNext) { player->Timer(); secNext += SecondsPerClockCycle; }
  }
  return static_cast<int>(frames);
}
}
