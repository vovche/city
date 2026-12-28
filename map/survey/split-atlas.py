"""Separate street labels from the staged navigation atlas before installing it."""
import json
from pathlib import Path
import sys


atlas, previous_streets = map(Path, sys.argv[1:])
overview = json.loads(atlas.read_text())
previous = json.loads(previous_streets.read_text()) if previous_streets.is_file() else {}

# navigation.py keeps unbuilt routes from --previous, which only has their overview.
# Preserve route and street order for ties at junctions. Never drop an unbuilt route.
streets = {
    name: route.pop("streets") if "streets" in route else previous[name]
    for name, route in overview.items()
}
for path, part in ((atlas, overview), (atlas.with_name(previous_streets.name), streets)):
    path.write_text(json.dumps(part, ensure_ascii=False, separators=(",", ":")) + "\n")
