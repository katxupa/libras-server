#!/bin/sh
# Builds the server for any x86-64 Linux, and the page's WebAssembly module.
set -eu
cd "$(dirname "$0")/.."
PATH="$HOME/.blood/bin:$PATH"

# "generic" also runs on processors without AVX2.
BLOOD_CPU=generic blood build libras_app.main -o libras
blood build libras_wasm.root -o public/libras.wasm --cdylib --target wasm32-unknown-unknown

# The page has no server to ask which clips exist, so it reads this list.
{
  printf '['
  sep=
  for clip in public/signs/*.glb; do
    [ -e "$clip" ] || continue
    printf '%s"%s"' "$sep" "$(basename "$clip" .glb)"
    sep=,
  done
  printf ']\n'
} > public/clips.json
