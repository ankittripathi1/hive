#!/bin/sh
# Builds the speech helper (src/native/dictation.swift) into dist-native/,
# which electrobun.config.ts copies into the app. Skips the build when the
# binary is newer than the source.
set -e
cd "$(dirname "$0")/.."
src=src/native/dictation.swift
out=dist-native/hive-dictation
if [ -f "$out" ] && [ "$out" -nt "$src" ]; then exit 0; fi
mkdir -p dist-native
swiftc -O "$src" -o "$out"
