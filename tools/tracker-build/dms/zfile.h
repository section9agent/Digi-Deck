/* a memory-only zfile: what xDMS reads from and writes to */
#ifndef ZFILE_H
#define ZFILE_H
#include <stdlib.h>
#include <string.h>
struct zfile { unsigned char *data; long size, pos, cap; };
static inline struct zfile *zfile_mem(const unsigned char *d, long n) { struct zfile *z = (struct zfile *)calloc(1, sizeof *z); z->cap = n > 0 ? n : 1024; z->data = (unsigned char *)malloc(z->cap); if (d) { memcpy(z->data, d, n); z->size = n; } return z; }
static inline struct zfile *zfile_fopen_empty(struct zfile *p, const char *name, long size) { (void)p; (void)name; struct zfile *z = zfile_mem(0, size); memset(z->data, 0, z->cap); z->size = size; return z; }
static inline size_t zfile_fread(void *b, size_t l1, size_t l2, struct zfile *z) { long n = (long)(l1 * l2); if (z->pos >= z->size) return 0; if (n > z->size - z->pos) n = z->size - z->pos; memcpy(b, z->data + z->pos, n); z->pos += n; return l1 ? n / l1 : 0; }
static inline size_t zfile_fwrite(const void *b, size_t l1, size_t l2, struct zfile *z) { long n = (long)(l1 * l2); if (z->pos + n > z->cap) { while (z->pos + n > z->cap) z->cap *= 2; z->data = (unsigned char *)realloc(z->data, z->cap); } memcpy(z->data + z->pos, b, n); z->pos += n; if (z->pos > z->size) z->size = z->pos; return l2; }
static inline int zfile_fseek(struct zfile *z, long off, int mode) { long p = mode == 0 ? off : mode == 1 ? z->pos + off : z->size + off; if (p < 0) return -1; z->pos = p; return 0; }
static inline long zfile_ftell(struct zfile *z) { return z->pos; }
static inline long zfile_size(struct zfile *z) { return z->size; }
#endif
