"""Ground that the generator leaves without plants and graves of its own: `clearings` of site.json.

    {"ring": [[x, z], …]}                      this polygon
    {"model": "soldiers-memorial", "roomM": 2}   what a model lists in its site.json, and so many metres round it
"""
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

GRAVE_ROOM_M = 0.6


def _pairs(row):
    return list(zip(row[::2], row[1::2]))


def ground(site):
    """Floors, paths and solid parts of a model."""
    return unary_union([Polygon(_pairs(row)) for row in site.get('clear', [])]
                       + [Polygon(_pairs(row[:8])) for row in site.get('solids', [])]
                       + [LineString(zip(row[1::3], row[2::3])).buffer(row[0]) for row in site.get('decks', [])])


def shapes(items, sites):
    """One polygon per item; `sites`: {model id: its site.json}."""
    return [Polygon(item['ring']) if 'ring' in item else ground(sites[item['model']]).buffer(item['roomM'])
            for item in items]


def grave_free(items, sites, ways):
    """Where no grave lies; `ways`: (points, width) of the paths and roads. None without `items`."""
    if not items:
        return None
    return unary_union(shapes(items, sites) + [LineString(pts).buffer(width / 2 + GRAVE_ROOM_M)
                                               for pts, width in ways if len(pts) > 1])
