/* Digi-Deck's front end for the Audio Overload SDK's PS1 (PSF) and PS2 (PSF2) engines, built to WebAssembly. Both emulate
   the console's BIOS themselves, so no BIOS image is needed. The PSF's libraries (_lib) are handed in first, by name, with
   dd_add_file; dd_open starts the file; dd_render makes 44.1 kHz stereo. */
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include "ao.h"
#include "eng_protos.h"
#define EXPORT(n) __attribute__((export_name(#n)))

typedef struct { char name[256]; uint8 *data; uint32 len; } dd_file;
static dd_file files[64]; static int nfiles = 0, kind = 0, inframe = 0;

static int same(const char *a, const char *b) {
  const char *sa = strrchr(a, '/'), *sb = strrchr(b, '/'); a = sa ? sa + 1 : a; b = sb ? sb + 1 : b;
  { const char *ba = strrchr(a, '\\'), *bb = strrchr(b, '\\'); a = ba ? ba + 1 : a; b = bb ? bb + 1 : b; }
  for (; *a && *b; a++, b++) if (tolower((unsigned char)*a) != tolower((unsigned char)*b)) return 0;
  return *a == *b;
}
int ao_get_lib(const char *filename, uint8 **buffer, uint64 *length) {
  for (int i = 0; i < nfiles; i++) if (same(files[i].name, filename)) {
    uint8 *b = malloc(files[i].len); if (!b) return AO_FAIL; memcpy(b, files[i].data, files[i].len);
    *buffer = b; *length = files[i].len; return AO_SUCCESS;
  }
  return AO_FAIL;
}
/* what the engines expect from the player around them */
void memory_write(uint16 addr, uint8 byte) { (void)addr; (void)byte; }
uint8 memory_read(uint16 addr) { (void)addr; return 0; }
volatile ao_bool ao_song_done;

EXPORT(dd_alloc) void *dd_alloc(int n) { return malloc(n); }
EXPORT(dd_free) void dd_free(void *p) { free(p); }
EXPORT(dd_clear) void dd_clear(void) { for (int i = 0; i < nfiles; i++) free(files[i].data); nfiles = 0; }
EXPORT(dd_add_file) int dd_add_file(const char *name, const uint8 *data, int len) {
  if (nfiles >= 64) return -1; dd_file *f = &files[nfiles++];
  strncpy(f->name, name, 255); f->name[255] = 0; f->data = malloc(len); memcpy(f->data, data, len); f->len = len; return 0;
}
/* type 1 = PSF (PS1), 2 = PSF2 (PS2) */
EXPORT(dd_open) int dd_open(uint8 *data, int len, int type) {
  if (kind == 1) psf_stop(); else if (kind == 2) psf2_stop(); kind = 0;
  int r = type == 2 ? psf2_start(data, len) : psf_start(data, len);
  if (r != AO_SUCCESS) return -1;
  kind = type; inframe = 0; return 0;
}
/* the engines run a frame (60 a second) after every 735 samples, as AO's own player does */

EXPORT(dd_render) int dd_render(stereo_sample_t *out, int n) {
  for (int i = 0; i < n; i++) {
    if (kind == 2) psf2_sample(&out[i]); else if (kind == 1) psf_sample(&out[i]); else return i;
    if (++inframe >= 44100 / 60) { inframe = 0; if (kind == 2) psf2_frame(); else psf_frame(); }
  }
  return n;
}
