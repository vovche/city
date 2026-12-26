#!/usr/bin/env bash
# Run in a separate data directory. osmium-tool, curl, and python3 are required.
set -euo pipefail

BBOX="${BBOX:-34.58,50.25,35.14,50.99}"
PBF_URL="${PBF_URL:-https://download.geofabrik.de/europe/ukraine/ukraine-261225.osm.pbf}"
MS_LINKS_URL="${MS_LINKS_URL:-https://bfppub.blob.core.windows.net/%24web/2026-07-24/dataset-links.csv}"
HEAVY_LOCK="${HEAVY_LOCK:-../heavy.lock}"

for tool in osmium curl python3; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    if [[ "$tool" == "osmium" ]]; then
      echo "osmium-tool is required. Install with: sudo apt-get install -y osmium-tool" >&2
    else
      echo "Required command not found: $tool" >&2
    fi
    exit 1
  fi
done

download() {
  if [[ ! -s "$2" ]]; then
    curl --user-agent 'MapSurvey/1.0' -fsSL --retry 3 "$1" -o "$2.partial"
    mv "$2.partial" "$2"
  fi
}

if [[ -n "${PBF_PATH:-}" ]]; then
  if [[ ! -s "$PBF_PATH" ]]; then
    echo "PBF_PATH is set but missing or empty: $PBF_PATH" >&2
    exit 1
  fi
  SRC_PBF="$PBF_PATH"
elif [[ -s ua.osm.pbf ]]; then
  SRC_PBF="ua.osm.pbf"
elif [[ -s "$HOME/poltava-data/ua.osm.pbf" ]]; then
  echo "Reusing PBF from $HOME/poltava-data/ua.osm.pbf"
  SRC_PBF="$HOME/poltava-data/ua.osm.pbf"
else
  download "$PBF_URL" ua.osm.pbf
  SRC_PBF="ua.osm.pbf"
fi

mapfile -t DEM_TILES < <(
  python3 - "$BBOX" <<'PY'
import math, sys
min_lon, min_lat, max_lon, max_lat = map(float, sys.argv[1].split(","))
for lat in range(math.floor(min_lat), math.ceil(max_lat)):
    for lon in range(math.floor(min_lon), math.ceil(max_lon)):
        ns = "N" if lat >= 0 else "S"
        ew = "E" if lon >= 0 else "W"
        print(f"Copernicus_DSM_COG_10_{ns}{abs(lat):02d}_00_{ew}{abs(lon):03d}_00_DEM")
PY
)
echo "Copernicus DEM tiles for BBOX=$BBOX: ${DEM_TILES[*]}"
for name in "${DEM_TILES[@]}"; do
  download "https://copernicus-dem-30m.s3.amazonaws.com/${name}/${name}.tif" "${name}.tif"
done

download "$MS_LINKS_URL" links.csv
mkdir -p ms
mapfile -t MS_URLS < <(
  python3 - "$BBOX" links.csv ms/quadkeys.txt ms/manifest.txt <<'PY'
import csv, math, sys
bbox, links_path, qk_path, manifest_path = sys.argv[1:5]
min_lon, min_lat, max_lon, max_lat = map(float, bbox.split(","))

def latlon_to_tile(lat, lon, zoom):
    n = 1 << zoom
    x = int((lon + 180.0) / 360.0 * n)
    y = int((1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n)
    return max(0, min(n - 1, x)), max(0, min(n - 1, y))

def tile_to_quadkey(tx, ty, zoom):
    return "".join(str(((tx >> (i - 1)) & 1) | (((ty >> (i - 1)) & 1) << 1)) for i in range(zoom, 0, -1))

x0, y1 = latlon_to_tile(min_lat, min_lon, 9)
x1, y0 = latlon_to_tile(max_lat, max_lon, 9)
quadkeys = sorted({tile_to_quadkey(x, y, 9) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)})
with open(qk_path, "w", encoding="utf-8") as f:
    f.write("\n".join(quadkeys) + "\n")

qk_set = set(quadkeys)
urls = []
with open(links_path, newline="", encoding="utf-8-sig") as f:
    for row in csv.reader(f):
        if len(row) >= 3 and row[0].strip() == "Ukraine" and row[1].strip() in qk_set:
            urls.append(row[2].strip())
if not urls:
    raise SystemExit(f"No Microsoft Ukraine building parts matched quadkeys: {quadkeys}")

with open(manifest_path, "w", encoding="utf-8") as f:
    for url in urls:
        f.write(url.rsplit("/", 1)[-1] + "\n")
print("\n".join(urls))
PY
)
echo "Microsoft quadkeys: $(tr '\n' ' ' < ms/quadkeys.txt)(${#MS_URLS[@]} part(s))"
for url in "${MS_URLS[@]}"; do
  download "$url" "ms/${url##*/}"
done

if [[ ! -s local.osm.pbf ]]; then
  echo "Extracting BBOX=$BBOX from $SRC_PBF..."
  flock "$HEAVY_LOCK" osmium extract -b "$BBOX" --strategy=smart "$SRC_PBF" -f pbf -o local.osm.pbf.partial
  mv local.osm.pbf.partial local.osm.pbf
fi
echo "Done fetching Sumy survey inputs."
