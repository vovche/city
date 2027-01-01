"""Hand-made map sources: one file per item in map/sources/<kind>/, read in file name order.

A file holds one object, or {"entries": [...]} for a list that was measured in one go. New items need
no number: `<slug>.json` sorts after the numbered ones, so parallel changes add files and never touch
the same line. An OSM-like item without an explicit id gets a stable negative one from its file name.

    python3 map/generator/sources.py      check every file
"""
import json
import sys
import zlib
from pathlib import Path

from world_paths import WORLD_MAP as MAP, shared
SOURCES = MAP / 'sources'
MEASURED = MAP / 'measured'
KITS = shared('sources/kits.json')

REQUIRED = {
    'roads': ('kind', 'points'),
    'buildings': ('tags', 'geometry'),
    'areas': ('tags', 'geometry'),
    'parking': ('id',),
    'canopies': ('id', 'poly'),
    'streets': ('wayIds',),
    'no-infill': ('id', 'poly', 'reason'),
    'sports-grounds': ('id', 'parts'),
    'road-exceptions': ('x', 'z', 'radius', 'reason'),
    'villages': ('id', 'name', 'x', 'z', 'radius', 'reason'),
    'embankments': ('id', 'wayIds', 'height', 'halfWidth', 'reason'),
    'footbridges': ('id', 'wayIds', 'length', 'width', 'reason'),
    'water-depths': ('id', 'mean', 'max'),
}
# Field with the OSM-like id, per kind. Session edits and private houses refer to these ids.
WAY_ID = {'roads': 'osmId', 'buildings': 'id', 'areas': 'id'}
# Generated ids stay below every other synthetic range (see the EDIT_*_WAY_ID0 constants).
GENERATED_ID0 = 10_000_000


def check_street(item, where):
    for field, allowed in (('class', ('street', 'lane')), ('walk', ('none', 'dirt', 'paved'))):
        if field in item and item[field] not in allowed:
            raise ValueError(f'{where}: {field} must be one of {", ".join(allowed)}')
    if not 0 <= item.get('gateBenches', 0) <= 1:
        raise ValueError(f'{where}: gateBenches is a share from 0 to 1')


def entries(kind, root=SOURCES):
    """Items of one kind; raises ValueError naming the file when something is wrong."""
    out, seen = [], {}
    for path in sorted((Path(root) / kind).glob('*.json')):
        try:
            data = json.loads(path.read_text(encoding='utf-8'))
        except ValueError as error:
            raise ValueError(f'{kind}/{path.name}: {error}') from None
        for item in data['entries'] if 'entries' in data else [data]:
            missing = [field for field in REQUIRED[kind] if field not in item]
            if kind == 'road-exceptions' and ('wasListed' in item or 'origin' in item):
                missing = []   # the measured baseline names its origin instead of a reason
            if missing:
                raise ValueError(f'{kind}/{path.name}: missing {", ".join(missing)}')
            if kind == 'streets':
                check_street(item, f'{kind}/{path.name}')
            field = WAY_ID.get(kind)
            if field:
                item.setdefault(field, -(GENERATED_ID0 + zlib.crc32(f'{kind}/{path.stem}'.encode())))
            key = item.get(field or 'id')
            if key is not None and key in seen:
                raise ValueError(f'{kind}/{path.name}: id {key} is already used by {seen[key]}')
            seen[key] = path.name
            out.append(item)
    return out


if __name__ == '__main__':
    try:
        for name in REQUIRED:
            print(f'{name}: {len(entries(name))}')
    except ValueError as error:
        sys.exit(f'map sources: {error}')
