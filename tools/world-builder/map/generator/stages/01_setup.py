import bisect, collections, hashlib, json, math, os, random, sys, time, zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
import shapely
from shapely import STRtree
from shapely.geometry import Point, Polygon, LineString, MultiPolygon, box
from shapely.ops import nearest_points, unary_union
from shapely.prepared import prep
from shapely import affinity
import statistics
import mapbox_earcut
import ground_regions
import assets
import props as props_kit
import building_parts
import building_grade
import house_textures
import city_site
import edits
import infill_ids
import near_segments
import fence_runs
import gate_patterns
import sources
import dem
from sources import MEASURED
import nb3_sites
import river_valley
import bridge_deck
import hidden_floor
import traffic_ways
import road_openings
import road_trees
import fetch_meta_canopy

ROOT = Path(os.environ.get('OKHTYRKA_WORK', '/tmp/okhtyrka'))
OKH_INSTANCED_TREES = os.environ.get('OKH_INSTANCED_TREES', '1') != '0'
house_textures.write(ROOT)
KIT_STAGE = os.environ.get('OKHTYRKA_KIT_STAGE')
KIT_CITY = os.environ.get('OKHTYRKA_CITY_KITS') == '1'
# Houses from the Microsoft building footprints; 0 builds the city without them.
MICROSOFT = city_site.MICROSOFT and os.environ.get('OKHTYRKA_MICROSOFT', '1') != '0'
KIT_RECORDS = {}
KIT_ITEMS = {}
if KIT_CITY:
    import city_kits
if KIT_STAGE:
    for line in Path(KIT_STAGE).read_text(encoding='utf-8').splitlines():
        if line.strip():
            record = json.loads(line)
            KIT_RECORDS[record['id']] = record
if KIT_STAGE or KIT_CITY:
    registry = json.loads(sources.KITS.read_text(encoding='utf-8'))
    for group in registry['items'].values():
        for item in group:
            KIT_ITEMS[item['id']] = item
KIT_SLOTS = {kit: item.get('atlas_slot') for kit, item in KIT_ITEMS.items() if item.get('atlas_slot') is not None}
OSM = ROOT / 'osm.json'
DEM = ROOT / 'dem30'
LAT0, LON0 = city_site.LAT0, city_site.LON0
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))
HALF_X = HALF_Z = city_site.HALF_M
GRID = city_site.GRID

def xy(lon, lat):
    return ((lon - LON0) * M_PER_DEG_LON, (LAT0 - lat) * M_PER_DEG_LAT)

def lonlat(x, z):
    return (LON0 + x / M_PER_DEG_LON, LAT0 - z / M_PER_DEG_LAT)
