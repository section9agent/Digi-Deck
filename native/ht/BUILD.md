# Building ht.wasm (the DSF player's sound core)

Needs wasi-sdk (https://github.com/WebAssembly/wasi-sdk/releases). From this folder:

    $WASI/bin/clang --target=wasm32-wasi --sysroot=$WASI/share/wasi-sysroot -O2 -DEMU_COMPILE -DEMU_LITTLE_ENDIAN -DDISABLE_SSF \
      -mexec-model=reactor -Wl,--strip-all -o ../../assets/arcade/ht.wasm ht_wasm.c yam.c arm.c dcsound.c sega.c

The result is platform independent, so it is kept built in assets/arcade/ht.wasm.
