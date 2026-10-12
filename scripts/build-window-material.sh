#!/bin/sh
# A small AppKit bridge, loaded in-process by Bun for behind-window blur.
set -e
cd "$(dirname "$0")/.."
src=src/native/window-material.m
out=dist-native/libhive-window-material.dylib
if [ -f "$out" ] && [ "$out" -nt "$src" ]; then exit 0; fi
mkdir -p dist-native
clang -O2 -fobjc-arc -dynamiclib -framework AppKit "$src" -o "$out"
