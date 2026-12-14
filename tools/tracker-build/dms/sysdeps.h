#include <stdlib.h>
#include <string.h>
#include <stdio.h>
typedef unsigned char uae_u8; typedef unsigned short uae_u16; typedef unsigned int uae_u32; typedef char TCHAR;
#define _T(x) x
#define xcalloc(T, n) ((T *)calloc((n), sizeof(T)))
#define xmalloc(T, n) ((T *)malloc((n) * sizeof(T)))
#define xfree(p) free(p)
#ifndef DD_SYSDEPS
#define DD_SYSDEPS
static inline void write_log(const char *f, ...) { (void)f; }
static inline char *au(const char *s) { return strdup(s); }
#endif
#define _tcscpy strcpy
#define _tcslen strlen
#define _stprintf sprintf
