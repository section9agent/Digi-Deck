// The floppy deck's bridge to ancient (Teemu Suutari, BSD 2-clause): the Amiga / Atari / PC packers it knows
// (Imploder, CrunchMania, Rob Northen, StoneCracker, ByteKiller, XPK, ICE and many more).
// scan() walks a raw disk image and unpacks the first packed block from a given offset on.
#include <ancient.hpp>
#include <cstdlib>
#include <cstring>
#define EX(n) __attribute__((export_name(#n)))
static std::vector<uint8_t> out; static size_t packed = 0; static std::string name;
EX(an_alloc) void *an_alloc(int n) { return malloc(n); }
EX(an_free) void an_free(void *p) { free(p); }
// one block at p (size known exactly or not): 1 when it unpacked and verified
EX(an_unpack) int an_unpack(const uint8_t *p, int n, int exact) {
  out.clear(); packed = 0; name.clear();
  try {
    if (!ancient::Decompressor::detect(p, n)) return 0;
    ancient::Decompressor d(p, n, exact != 0, true);
    auto ps = d.getPackedSize(); packed = ps ? *ps : 0; name = d.getName();
    out = d.decompress(true);
    return out.empty() ? 0 : 1;
  } catch (...) { out.clear(); return 0; }
}
// the next offset at or after 'from' (on 2-byte steps, as the 68000 needs) where a packed block unpacks; -1 for none.
// minOut skips blocks smaller than that once unpacked (code and graphics are usually smaller than music)
EX(an_scan) int an_scan(const uint8_t *p, int n, int from, int minOut) {
  for (int i = from & ~1; i + 16 <= n; i += 2) {
    if (!ancient::Decompressor::detect(p + i, n - i)) continue;
    if (an_unpack(p + i, n - i, 0) && (int)out.size() >= minOut) return i;
  }
  return -1;
}
EX(an_out) const uint8_t *an_out() { return out.data(); }
EX(an_outlen) int an_outlen() { return (int)out.size(); }
EX(an_packed) int an_packed() { return (int)packed; }
EX(an_name) const char *an_name() { return name.c_str(); }
