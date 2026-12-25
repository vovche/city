"""Where a road joins a bridge or its ramp the parapet stays away.

A wall is drawn along both edges of a deck; a side road that leaves the ramp at ground level must
not end up behind it (the car would drive through the stone).
"""
import math

from shapely import STRtree
from shapely.geometry import LineString

from road_trees import DRIVABLE

# A way that runs along the deck is the deck's own; only one that turns off makes an opening.
TURNS_OFF_DEG = 20.0


def openings(segments):
    """segments: (kind, points, drawn width) → crosses(p0, p1): does a road go through this edge?"""
    strips, headings = [], []
    for kind, pts, width in segments:
        if kind not in DRIVABLE:
            continue
        for a, b in zip(pts, pts[1:]):
            if a != b:
                strips.append(LineString([a, b]).buffer(width / 2))
                headings.append(math.atan2(b[1] - a[1], b[0] - a[0]))
    tree = STRtree(strips) if strips else None

    def crosses(p0, p1):
        if tree is None:
            return False
        heading = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
        for index in tree.query(LineString([p0, p1]), predicate='intersects'):
            turn = math.degrees(heading - headings[int(index)]) % 180.0
            if min(turn, 180.0 - turn) > TURNS_OFF_DEG:
                return True
        return False

    return crosses
