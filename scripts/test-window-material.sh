#!/bin/sh
set -e
cd "$(dirname "$0")/.."
work=$(mktemp -d "${TMPDIR:-/tmp}/hive-material-test.XXXXXX")
trap 'rm -rf "$work"' EXIT
clang -fobjc-arc -framework AppKit src/native/window-material.test.m src/native/window-material.m -o "$work/check"
"$work/check"
