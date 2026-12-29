#!/bin/sh
# Copies the avatar, clips and dictionary from a libras-server checkout.
# The dictionary and the avatar are not ours to publish: .gitignore keeps them
# out of the repository.
set -eu
from=${1:?"uso: scripts/import-original.sh PASTA_DO_LIBRAS_SERVER"}
cd "$(dirname "$0")/.."
mkdir -p public/signs
cp "$from"/public/avatar.glb "$from"/public/idle.glb "$from"/public/preview.html public/
cp "$from"/public/signs/*.glb public/signs/
cp "$from"/data/dictionary.json public/dictionary.json
