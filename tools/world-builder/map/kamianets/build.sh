#!/usr/bin/env bash
# Builds the Kamianets-Podilskyi package: world/cities/kamianets -> $MAP_WORK/city.
#   kamianets/build.sh                 every step
#   kamianets/build.sh data glb ...    only these steps
# Env: MAP_WORK (default .map-work/kamianets), BLENDER, MAP_SIGN_FONT (DejaVu Sans Bold), PYTHON.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
MAP=$(dirname "$HERE")
G=$MAP/generator
SHARED=$(realpath -m "$MAP/../../../world/map")
export WORLD_ROOT=$(realpath -m "$MAP/../../../world/cities/kamianets")
INPUTS=$WORLD_ROOT/map/inputs
WORK=$(realpath -m "${MAP_WORK:-$MAP/../.map-work/kamianets}")
BLENDER=${BLENDER:-$(command -v blender || echo "$HOME/.local/blender/blender-5.3.0-linux-x64/blender")}
B=$WORK/build CITY=$WORK/city
export OKHTYRKA_WORK=$B OKHTYRKA_OUT=$CITY PYTHONDONTWRITEBYTECODE=1 PYTHONHASHSEED=0
export MAP_SIGN_FONT=${MAP_SIGN_FONT:-${MAP_FONT:-}}
export OKHTYRKA_CITY_KITS=1 OKHTYRKA_BLOCK_PHOTO_TILES=1 OKH_INSTANCED_TREES=1
export OKHTYRKA_CANOPY_CHM=$INPUTS/kamianets-chm-v2.npz

py() {
  if [[ -n ${PYTHON:-} ]]; then "$PYTHON" -u "$@"; else
    uv run -q --no-project --python 3.12 --with-requirements "$MAP/requirements.txt" python -u "$@"
  fi
}

inputs() {
  mkdir -p "$B" "$CITY"
  cp -r "$INPUTS"/{osm.json,dem30} "$B/"
}
textures() {
  py "$G/build_kit_atlas.py" --out "$B/kit-atlas.png"
  # The wall sheets the atlas is cut from are the shared ones, not the town's.
  WORLD_ROOT=$(dirname "$SHARED") py "$G/build_house_facades.py" --out "$B"
  py "$G/build_brick_textures.py" --out "$B" --photo-dir "$SHARED/inputs/photo-tiles" --check
  py "$G/build_ground_textures.py" --out "$B" --check
}
relief() { py "$G/relief.py" --work "$B"; }
data() { py "$G/build_data.py"; }
glb() { "$BLENDER" -b --factory-startup --python-exit-code 1 --python "$G/build_glb.py"; }
assets() { py "$G/assets.py" merge --work "$B"; }
signs() { py "$HERE/signs.py" --world "$WORLD_ROOT" --work "$B"; }
world() {
  py "$G/build_world.py"
  py "$HERE/far_land.py" --work "$B" --package "$CITY"
  cp "$WORLD_ROOT/map/post-offices.json" "$CITY/"
}
tiles() {
  bun "$G/tile_world.mjs" --input "$B/okhtyrka.glb" --out "$CITY" --grid 13 --span 2990 \
    --spawn-from "$CITY/world.json" --far --budget low --relief-dir "$B"
}
plants() { bun "$HERE/pack_plants.mjs" "$CITY"; }
# The last step: the other ones read the heights in drive.json. The whole file stays in $B for `build.py --ground`.
heights() { bun "$HERE/pack_heights.mjs" "$CITY" --keep "$B/drive.json"; }
# build_world.py names the version after the one GLB. Tiles, models and heights can change without it, and
# the site keeps a versioned file for a year: name the version after every file of the package.
version() {
  local id
  id=osm-kamianets-$(cd "$CITY" && find . -type f ! -name world.version ! -name chunks.json -print0 |
    LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -c1-10)
  echo "$id" >"$CITY/world.version"
  bun -e 'const [file, id] = process.argv.slice(1);
    const chunks = await Bun.file(file).json();
    await Bun.write(file, JSON.stringify({ ...chunks, world: id }));' "$CITY/chunks.json" "$id"
}
heroes() {
  py "$G/build_heroes.py" --work "$B" --package "$CITY"
  bun "$HERE/pack_heroes.mjs" "$CITY"
}
fields() {
  py "$G/build_heightfield.py" --data "$B/data.json" --glb "$B/okhtyrka.glb" --out "$CITY"
  py "$G/build_water_bed.py" --inner "$INPUTS/osm.json" --out "$CITY"
}

mkdir -p "$WORK"
for step in ${*:-inputs textures relief data glb assets signs world tiles plants heroes fields heights version}; do
  started=$SECONDS
  echo "== $step"
  # Not `"$step" || …`: bash ignores `set -e` there, and a failed command in the middle of a step would pass.
  set +e
  (
    set -e
    "$step"
  ) >"$WORK/$step.log" 2>&1
  status=$?
  set -e
  ((status == 0)) || { tail -n 30 "$WORK/$step.log"; exit "$status"; }
  echo "   $((SECONDS - started)) s"
done
