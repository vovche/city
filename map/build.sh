#!/usr/bin/env bash
# Rebuilds the Okhtyrka map: map/ (sources, edits, assets, generator) + map/inputs + map/region-inputs -> package.
#   map/build.sh                    everything; the finished package replaces app/public/okhtyrka
#   map/build.sh --from tiles       resume at a step (names: see `step` below)
#   map/build.sh --only data        one step
#   map/build.sh --to verify        stop after a step (the app keeps its current map)
# Env: MAP_INPUTS (inner inputs; default map/inputs), MAP_REGION_INPUTS (default map/region-inputs),
#      MAP_WORK (build dir; default <repo>/.map-work), BLENDER.
set -euo pipefail
MAP=$(cd "$(dirname "$0")" && pwd)
ROOT=$(dirname "$MAP")
INPUTS=$(realpath -m "${MAP_INPUTS:-$MAP/inputs}")
REGION_INPUTS=$(realpath -m "${MAP_REGION_INPUTS:-$MAP/region-inputs}")
WORK=$(realpath -m "${MAP_WORK:-$ROOT/.map-work}")
BLENDER=${BLENDER:-$(command -v blender || echo "$HOME/.local/blender/blender-5.3.0-linux-x64/blender")}
G=$MAP/generator
B=$WORK/build CITY=$WORK/city MERGED=$WORK/merged LOGS=$WORK/logs

FROM='' ONLY='' TO=''
while (($#)); do
  case $1 in
    --from) FROM=$2 ;; --only) ONLY=$2 ;; --to) TO=$2 ;;
    *) sed -n '2,7p' "$0"; exit 2 ;;
  esac
  shift 2
done

export OKHTYRKA_WORK=$B OKHTYRKA_OUT=$CITY PYTHONDONTWRITEBYTECODE=1 PYTHONHASHSEED=0
export OKHTYRKA_CITY_KITS=1 OKHTYRKA_BLOCK_PHOTO_TILES=1 OKH_INSTANCED_TREES=1
export OKHTYRKA_CANOPY_CHM=$INPUTS/okhtyrka-chm-v2.npz

py() { uv run -q --no-project --python 3.12 --with-requirements "$MAP/requirements.txt" python -u "$@"; }
tile() {
  bun "$G/tile_world.mjs" --input "$B/okhtyrka.glb" --out "$CITY" --grid 10 \
    --spawn-from "$CITY/world.json" --far --budget low --relief-dir "$B" "$@"
}

inputs() {
  local missing=0 f
  for f in osm.json dem okhtyrka-chm-v2.npz photo-tiles \
    microsoft-footprints-license.txt; do
    [[ -e $INPUTS/$f ]] || { echo "missing inner input: $INPUTS/$f"; missing=1; }
  done
  for f in osm-region.json region-dem.json microsoft-region.jsonl.gz region-photos.json \
    photos region-sentinel.json region-sentinel-tiles; do
    [[ -e $REGION_INPUTS/$f ]] || { echo "missing region input: $REGION_INPUTS/$f"; missing=1; }
  done
  [[ -x $BLENDER ]] || { echo "Blender not found: set BLENDER (5.3)"; missing=1; }
  ((missing == 0)) || { echo 'See "Build inputs" in map/AGENTS.md'; return 1; }
  rm -rf "$B" "$CITY" "$MERGED"
  mkdir -p "$B" "$CITY"
  # Copies, never links: the generator writes into its work directory.
  cp -r "$INPUTS"/{osm.json,dem} "$B/"
  [[ -d $MAP/node_modules ]] || (cd "$MAP" && bun install --frozen-lockfile)
}
textures() {
  py "$G/build_kit_atlas.py" --out "$B/kit-atlas.png"
  py "$G/build_house_facades.py" --out "$B"
  py "$G/build_brick_textures.py" --out "$B" --photo-dir "$INPUTS/photo-tiles" --check
  py "$G/build_ground_textures.py" --out "$B" --check
}
data() { py "$G/build_data.py" | tee "$B/data.log"; }
glb() { "$BLENDER" -b --factory-startup --python-exit-code 1 --python "$G/build_glb.py"; }
assets() { py "$G/assets.py" merge --work "$B"; }
world() { py "$G/build_world.py"; }
heroes() { py "$G/build_heroes.py" --work "$B" --package "$CITY"; }
heightfield() {
  py "$G/build_heightfield.py" --data "$B/data.json" --glb "$B/okhtyrka.glb" --out "$CITY"
  cp "$INPUTS/microsoft-footprints-license.txt" "$CITY/"
}
bed() { py "$G/build_water_bed.py" --inner "$INPUTS/osm.json" --outer "$REGION_INPUTS/osm-region.json" --out "$CITY"; }
region() {
  rm -rf "$B/region-build" "$MERGED"
  py "$G/build_region.py" --work "$REGION_INPUTS" --inner-data "$B/data.json" --out "$B/region-build"
  py "$G/merge_region_package.py" --package "$CITY" --region-build "$B/region-build" --out "$MERGED"
}
verify() {
  tile --check
  py "$G/verify_package.py" --package "$MERGED" --build-dir "$B"
  py "$G/budgets.py" --package "$MERGED" --tier low
}
install() {
  local app=$ROOT/app/public/okhtyrka
  rm -rf "$app.new"
  cp -r "$MERGED" "$app.new"
  rm -rf "$app"
  mv "$app.new" "$app"
  # The editor shows tile budgets from an index that must belong to the installed map.
  [[ -d $ROOT/app/node_modules ]] || (cd "$ROOT/app" && bun install --frozen-lockfile)
  (cd "$ROOT/app" && bun tools/city-tile-budget-index.ts && bunx prettier --write src/build/tile-budget-index.json)
}

active=1 known=0
[[ -n $FROM$ONLY ]] && active=0
mkdir -p "$LOGS"
step() {
  local name=$1 started=$SECONDS
  shift
  if [[ $name == "$FROM" || $name == "$ONLY" ]]; then active=1; fi
  [[ $name == "$TO" ]] && known=1
  if ((active)); then
    known=1
    echo "== $name"
    # A subshell with its own `set -e`: inside `||` the shell would ignore failing commands.
    set +e
    (set -euo pipefail; "$@") >"$LOGS/$name.log" 2>&1
    local code=$?
    set -e
    if ((code)); then
      tail -n 30 "$LOGS/$name.log"
      echo "map build failed at '$name'; log: $LOGS/$name.log; resume: bun run map:build --from $name"
      exit 1
    fi
    echo "   $((SECONDS - started)) s"
  fi
  if [[ $name == "$ONLY" || $name == "$TO" ]]; then exit 0; fi
}

step inputs inputs
step textures textures
step data data
step glb glb
step assets assets
step world world
step tiles tile
step heroes heroes
step heightfield heightfield
step bed bed
step region region
step verify verify
step install install
((known)) || { echo "unknown step: $FROM$ONLY$TO"; exit 2; }
echo 'Map rebuilt. Look at it (bun run dev), then: bun run map:publish, and commit map.lock.json and app/src/build/tile-budget-index.json'
