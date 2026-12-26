#!/usr/bin/env python3
"""Zebra and traffic-signal positions for the game, from the OSM extract the map is built from.

Same selection as map/generator/stages/23_crossings.py and 23_lights_signs.py, so the points
agree with the painted stripes. Run: python3 app/tools/road-rule-points.py
(then prettier on the written file).
"""
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
setup = (ROOT / 'map/generator/stages/01_setup.py').read_text()


def constant(name):
    scope = {'math': math}
    for line in setup.splitlines():
        if re.match(r'^[A-Z][A-Z0-9_, ]*=', line):
            try:
                exec(line, scope)
            except Exception:
                pass
    return scope[name]


LON0, LAT0 = constant('LON0'), constant('LAT0')
M_LON, M_LAT = constant('M_PER_DEG_LON'), constant('M_PER_DEG_LAT')


def xy(lon, lat):
    return ((lon - LON0) * M_LON, (LAT0 - lat) * M_LAT)


zebras, signals = [], []
for element in json.loads((ROOT / 'map/inputs/osm.json').read_text())['elements']:
    tags = element.get('tags') or {}
    point = None
    if element['type'] == 'node':
        if tags.get('highway') == 'traffic_signals':
            signals.append(xy(element['lon'], element['lat']))
        if tags.get('highway') == 'crossing' or 'crossing' in tags:
            point = xy(element['lon'], element['lat'])
    elif element['type'] == 'way' and 'crossing' in (tags.get('footway'), tags.get('highway')):
        line = element.get('geometry') or []
        if len(line) >= 2:
            middle = line[len(line) // 2]
            point = xy(middle['lon'], middle['lat'])
    if point and all(math.hypot(point[0] - x, point[1] - z) > 8 for x, z in zebras):
        zebras.append(point)


def rounded(points):
    return [[round(x, 3), round(z, 3)] for x, z in points]


out = ROOT / 'app/src/traffic/road-rule-points.json'
out.write_text(json.dumps({'zebras': rounded(zebras), 'signals': rounded(signals)}) + '\n')
print(len(zebras), 'zebras', len(signals), 'signal nodes')
