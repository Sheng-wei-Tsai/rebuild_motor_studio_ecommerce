#!/bin/sh
# Packs what build.py wrote into public/chest: sh scripts/chest/pack.sh /tmp/chest
set -e
in=$1; out=public/chest; tmp=$(mktemp -d)
cp "$in/chest.json" src/lib/chest-model.json
npx --yes @gltf-transform/cli@4 --version >/dev/null
for f in "$in"/*.glb; do
  n=$(basename "$f")
  ( npx --yes @gltf-transform/cli@4 weld "$f" "$tmp/w-$n" >/dev/null
    npx --yes @gltf-transform/cli@4 simplify "$tmp/w-$n" "$tmp/s-$n" --ratio 0 --error 0.0005 >/dev/null
    npx --yes @gltf-transform/cli@4 meshopt "$tmp/s-$n" "$out/$n" --level high >/dev/null
    echo "$n $(wc -c <"$out/$n")" ) &
done
wait
uv run --with pillow python - "$in" "$out" <<'P'
import glob, os, sys
from PIL import Image
for f in glob.glob(sys.argv[1] + "/shade-*.png"):
    im = Image.open(f).convert("L")
    im.resize((870, round(870 * im.height / im.width))).save(os.path.join(sys.argv[2], os.path.basename(f)[:-3] + "webp"), quality=62, method=6)
P
