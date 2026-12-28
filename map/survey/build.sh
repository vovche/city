#!/usr/bin/env bash
# Standard City pipeline for surveyed destinations.
set -euo pipefail

source "$(dirname "$0")/../world-paths.sh"
ROOT=$CITY_ROOT
BUILDER=$WORLD_BUILDER_ROOT
if [[ ! -x "$BUILDER/map/survey/make.sh" ]]; then
  echo "World Builder survey entry point missing: $BUILDER/map/survey/make.sh" >&2
  exit 2
fi
export SURVEY_DATA=$(realpath -m "${SURVEY_DATA:-$ROOT/.survey}")
export HEAVY_LOCK=${HEAVY_LOCK:-$ROOT/../work/heavy.lock}
mkdir -p "$(dirname "$HEAVY_LOCK")" "$SURVEY_DATA"

case ${1:-} in
  poltava|sumy) targets=("$1") ;;
  survey)
    targets=()
    for manifest in "$WORLD_ROOT"/map/survey/targets/*.json; do
      target=${manifest##*/}
      targets+=("${target%.json}")
    done
    ;;
  survey:*) targets=("${1#survey:}") ;;
  *) echo "Usage: map:build poltava|sumy|survey [--check|--only=RULES]" >&2; exit 2 ;;
esac
shift
for target in "${targets[@]}"; do
  "$ROOT/map/survey/make.sh" "$target" "$@"
done

# Stage the complete set before making it visible to the dev server.
mkdir -p "$ROOT/.survey"
stage=$(mktemp -d "$ROOT/.survey/install.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT
for target in "${targets[@]}"; do
  cp -a "$SURVEY_DATA/$target/$target" "$stage/$target"
done

catalog="$ROOT/app/src/app/survey-packages.json"
atlas_args=()
while IFS= read -r target; do
  installed="$ROOT/app/public/$target"
  if [[ -f "$stage/$target/index.json" ]]; then installed="$stage/$target"; fi
  [[ -f "$installed/index.json" ]] || continue
  atlas_args+=(--package "$target=$installed")
done < <(python3 -c 'import json, sys; print(*json.load(open(sys.argv[1])), sep="\n")' "$catalog")
if (( ${#atlas_args[@]} )); then
  uv run -q --no-project --python 3.12 --with-requirements "$BUILDER/map/poltava/requirements.txt" \
    python -B "$BUILDER/map/survey/navigation.py" --world "$WORLD_ROOT" \
    --previous "$ROOT/app/src/app/corridor-atlas.json" --out "$stage/corridor-atlas.json" "${atlas_args[@]}"
  python3 -B "$ROOT/map/survey/split-atlas.py" "$stage/corridor-atlas.json" "$ROOT/app/src/app/corridor-streets.json"
fi
(cd "$WORLD_ROOT" && sha256sum map/survey/outputs/*.json) > "$stage/packages.sha256"

for target in "${targets[@]}"; do
  installed="$ROOT/app/public/$target"
  if [[ -d "$installed" ]]; then mv -- "$installed" "$stage/previous-$target"; fi
  if ! mv -- "$stage/$target" "$installed"; then
    if [[ -d "$stage/previous-$target" ]]; then mv -- "$stage/previous-$target" "$installed"; fi
    exit 1
  fi
done
if [[ -f "$stage/corridor-atlas.json" ]]; then
  mv -- "$stage/corridor-streets.json" "$ROOT/app/src/app/corridor-streets.json"
  mv -- "$stage/corridor-atlas.json" "$ROOT/app/src/app/corridor-atlas.json"
fi
mv -- "$stage/packages.sha256" "$ROOT/map/survey/packages.sha256"
