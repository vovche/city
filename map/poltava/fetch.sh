#!/usr/bin/env bash
# Run in a separate data directory. osmium-tool is required for the final extract.
set -euo pipefail
download() {
  if [[ ! -s "$2" ]]; then
    curl --user-agent 'MapSurvey/1.0' -fsSL --retry 3 "$1" -o "$2.partial"
    mv "$2.partial" "$2"
  fi
}
download https://download.geofabrik.de/europe/ukraine/ukraine-261225.osm.pbf ua.osm.pbf
for lat in 49 50; do
  name="Copernicus_DSM_COG_10_N${lat}_00_E034_00_DEM"
  download "https://copernicus-dem-30m.s3.amazonaws.com/$name/$name.tif" "$lat.tif"
done
download 'https://bfppub.blob.core.windows.net/%24web/2026-07-24/dataset-links.csv' links.csv
mkdir -p ms
while read -r url; do
  download "$url" "ms/${url##*/}"
done < <(grep -E '^Ukraine,1203122(0[0-3]|2[01]),' links.csv | cut -d, -f3)
if [[ ! -s local.osm.pbf ]]; then
  flock "${HEAVY_LOCK:-../heavy.lock}" osmium extract -b 34.35,49.47,34.99,50.34 ua.osm.pbf -o local.osm.pbf
fi
