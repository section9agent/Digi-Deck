// libvgm's tag text conversion without iconv: UTF-16LE to UTF-8 (VGM GD3 tags); other code pages (Shift-JIS in S98,
// CP1252 in GYM) are passed through byte for byte
#include <stdlib.h>
#include <string.h>
#include "utils/StrUtils.h"
struct _codepage_conversion { int utf16; };
UINT8 CPConv_Init(CPCONV** r, const char* from, const char* to) { CPCONV* c = (CPCONV*)malloc(sizeof(CPCONV)); c->utf16 = !strcmp(from, "UTF-16LE"); *r = c; (void)to; return 0; }
void CPConv_Deinit(CPCONV* c) { free(c); }
UINT8 CPConv_StrConvert(CPCONV* c, size_t* outSize, char** outStr, size_t inSize, const char* in) {
  if (!inSize) { if (c->utf16) { while (in[inSize] || in[inSize + 1]) inSize += 2; inSize += 2; } else inSize = strlen(in) + 1; }
  char* o = (char*)malloc(inSize * 2 + 4); size_t n = 0;
  if (c->utf16) {
    for (size_t i = 0; i + 1 < inSize; i += 2) {
      unsigned u = (unsigned char)in[i] | ((unsigned char)in[i + 1] << 8);
      if (u >= 0xD800 && u < 0xDC00 && i + 3 < inSize) { unsigned l = (unsigned char)in[i + 2] | ((unsigned char)in[i + 3] << 8); u = 0x10000 + ((u - 0xD800) << 10) + (l - 0xDC00); i += 2; }
      if (u < 0x80) o[n++] = (char)u;
      else if (u < 0x800) { o[n++] = (char)(0xC0 | (u >> 6)); o[n++] = (char)(0x80 | (u & 63)); }
      else if (u < 0x10000) { o[n++] = (char)(0xE0 | (u >> 12)); o[n++] = (char)(0x80 | ((u >> 6) & 63)); o[n++] = (char)(0x80 | (u & 63)); }
      else { o[n++] = (char)(0xF0 | (u >> 18)); o[n++] = (char)(0x80 | ((u >> 12) & 63)); o[n++] = (char)(0x80 | ((u >> 6) & 63)); o[n++] = (char)(0x80 | (u & 63)); }
    }
  } else { memcpy(o, in, inSize); n = inSize; }
  if (*outStr) { size_t k = n < *outSize ? n : *outSize; memcpy(*outStr, o, k); free(o); *outSize = k; }
  else { *outStr = o; *outSize = n; }
  return 0;
}
