#!/bin/sh
# Builds the floppy deck's tracker engines to WebAssembly with wasi-sdk 25 (https://github.com/WebAssembly/wasi-sdk).
#   adplug.wasm  AdPlug 2.4 + libbinio 1.5 (LGPL 2.1) with Nuked OPL3 - PC AdLib formats (RAD, HSC, D00, IMF, DRO, ROL, SCI, RAW...)
#   xmp.wasm     libxmp 4.7.4 (MIT) - the PC tracker formats libopenmpt has no loader for (Funktracker, Liquid Tracker, Slamtilt)
#   hively.wasm  HivelyTracker replayer (BSD 3-clause) - AHX and HVL
# libopenmpt (BSD 3-clause) comes prebuilt from the chiptune3 npm package (assets/tracker/libopenmpt.mjs).
# Usage: WASI=/path/to/wasi-sdk SRC=/path/with/adplug,libbinio,libxmp,hivelytracker checkouts sh build.sh
set -e
H=$(cd "$(dirname "$0")" && pwd); OUT=$H/../../assets/tracker; CC="$WASI/bin/clang --sysroot=$WASI/share/wasi-sysroot"; CXX="$WASI/bin/clang++ --sysroot=$WASI/share/wasi-sysroot"
B=$(mktemp -d)
# AdPlug: binio.h from its template (strings on, iostreams off), every player but the real-hardware ones
sed -e 's/@ENABLE_STRING@/1/; s/@ENABLE_IOSTREAM@/0/; s/@ISO_STDLIB@/1/; s/@WITH_MATH@/1/; s/@TYPE_INT@/long long/; s/@TYPE_FLOAT@/long double/' $SRC/libbinio/src/binio.h.in > $B/binio.h
sed 's/@VERSION@/2.4/' $SRC/adplug/src/version.h.in > $B/version.h
F="-O2 -fno-exceptions -I$B -I$SRC/adplug/src -I$SRC/libbinio/src -Dstricmp=strcasecmp -include strings.h -Wno-everything"
for f in $SRC/libbinio/src/*.cpp $SRC/adplug/src/*.cpp $SRC/adplug/src/*.c $H/adplug-glue.cpp; do b=$(basename $f)
  case $b in realopl.cpp|diskopl.cpp|binwrap.cpp|surroundopl.cpp) continue;; esac
  case $f in *.c) $CC $F -c $f -o $B/$b.o;; *) $CXX $F -std=c++14 -c $f -o $B/$b.o;; esac; done
$CXX -O2 -mexec-model=reactor $B/*.o -o $OUT/adplug.wasm; rm -f $B/*.o
# libxmp, without the depackers (ancient does those) but with ProWizard (packed ProTracker modules, for raw Amiga disks)
X=$SRC/libxmp; F="-O2 -I$X/include -I$X/src -DLIBXMP_NO_DEPACKERS -DLIBXMP_STATIC -Wno-everything"
PW=$(sed -n '/^PROWIZ_OBJS\s*=/,/noiserun/p' $X/src/loaders/prowizard/Makefile | sed 's/PROWIZ_OBJS\s*=//; s/\\//g' | tr ' \t' '\n\n' | grep '\.o$' | sed "s/\.o$/.c/; s#^#$X/src/loaders/prowizard/#")
for f in $(ls $X/src/*.c | grep -v -e win32.c -e mkstemp.c -e tempfile.c) $X/src/loaders/*.c $PW $H/xmp-glue.c; do $CC $F -c $f -o $B/$(basename $f).o; done
$CC -O2 -mexec-model=reactor $B/*.o -o $OUT/xmp.wasm; rm -f $B/*.o
# HivelyTracker
$CC -O2 -mexec-model=reactor -I$SRC/hivelytracker/hvl2wav -Wno-everything $H/hively-glue.c $SRC/hivelytracker/hvl2wav/replay.c -o $OUT/hively.wasm
rm -rf $B
