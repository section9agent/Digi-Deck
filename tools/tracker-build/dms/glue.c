// xDMS (public domain, Andre Rodrigues de la Rocha; WinUAE's copy) for Digi-Deck: a DMS archive in memory -> the ADF image
#include "sysdeps.h"
#include "zfile.h"
#include "cdata.h"
#include "pfile.h"
#define EX(n) __attribute__((export_name(#n)))
static struct zfile *out = 0;
EX(dms_alloc) void *dms_alloc(int n) { return malloc(n); }
EX(dms_unpack) int dms_unpack(unsigned char *p, int n) {
  struct zfile *in = zfile_mem(p, n); struct zfile *extra[DMS_EXTRA_SIZE] = { 0 };
  if (out) { free(out->data); free(out); }
  out = zfile_mem(0, 901120);
  int r = DMS_Process_File(in, out, CMD_UNPACK, OPT_QUIET, 0, 0, 0, extra);
  free(in->data); free(in); return r;
}
EX(dms_out) unsigned char *dms_out(void) { return out ? out->data : 0; }
EX(dms_outlen) int dms_outlen(void) { return out ? (int)out->size : 0; }
