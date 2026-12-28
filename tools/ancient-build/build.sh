#!/bin/sh
# Builds assets/tracker/ancient.wasm: ancient (Teemu Suutari, BSD 2-clause - https://github.com/temisu/ancient), the Amiga /
# Atari / PC decompressors used to find packed music on raw floppy disks (rawmusic.js).
# ancient uses C++ exceptions. wasi-sdk's libc++abi is built without them, so LLVM's own exception runtime
# (libc++abi's cxa_* and libunwind's Unwind-wasm.c, Apache 2.0 with LLVM exception) is compiled here with -fwasm-exceptions.
# Usage: WASI=/path/to/wasi-sdk-27 ANCIENT=/path/to/ancient LLVM=/path/to/llvm-project (llvmorg-20.1.8) sh build.sh
set -e
H=$(cd "$(dirname "$0")" && pwd); OUT=$H/../../assets/tracker; S="--sysroot=$WASI/share/wasi-sysroot"; B=$(mktemp -d)
E="$S -O2 -fwasm-exceptions -I$LLVM/libcxxabi/include -I$LLVM/libunwind/include -I$LLVM/libcxx/src -D_LIBCXXABI_BUILDING_LIBRARY -D_LIBCPP_BUILDING_LIBRARY -DNDEBUG -D_LIBCXXABI_HAS_NO_THREADS -Wno-everything"
for f in cxa_exception cxa_personality cxa_exception_storage cxa_handlers abort_message fallback_malloc; do $WASI/bin/clang++ $E -std=c++20 -c $LLVM/libcxxabi/src/$f.cpp -o $B/eh-$f.o; done
$WASI/bin/clang $S -O2 -fwasm-exceptions -fdeclspec -DNDEBUG -I$LLVM/libunwind/include -c $LLVM/libunwind/src/Unwind-wasm.c -o $B/eh-unwind.o
F="$S -O2 -fwasm-exceptions -std=c++17 -I$ANCIENT/src -I$ANCIENT/api -I$ANCIENT/api/ancient -DANCIENT_API_VISIBILITY_DEFAULT -Wno-everything"
for o in $(sed -n '/^OBJS_N/,/^TEST_N/p' $ANCIENT/Makefile.unix | grep -v TEST_N | sed 's/OBJS_N\s*=//; s/\\//g' | tr ' ' '\n' | grep '\.o$'); do
  s=${o%.o}.cpp; f=$(ls $ANCIENT/src/$s $ANCIENT/src/common/$s 2>/dev/null | head -1); $WASI/bin/clang++ $F -c $f -o $B/$o; done
$WASI/bin/clang++ $F -c $H/ancient-glue.cpp -o $B/glue.o
$WASI/bin/clang++ $S -O2 -fwasm-exceptions -mexec-model=reactor $B/*.o -o $OUT/ancient.wasm
rm -rf $B
