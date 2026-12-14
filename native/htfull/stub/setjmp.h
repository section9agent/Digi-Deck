/* Digi-Deck: Musashi only needs jmp_buf for address-error emulation, which is turned off (m68kconf.h); WebAssembly has no
   setjmp without exception handling, so these stand in and are never called. */
#ifndef DD_SETJMP_STUB
#define DD_SETJMP_STUB
typedef int jmp_buf[8];
#define setjmp(b) 0
#define longjmp(b, v) __builtin_trap()
#endif
