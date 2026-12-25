"""One `map/sources/embankments` entry -> triangles by part, drive rows and rail boxes."""
import math

import embankments

LANE_HALF_M = 3.0


def build(entry, ways, roads, ground, keep=lambda x, z: True, water=None):
    """`ways` is {OSM id: [(x, z)]}, `roads` the vertices of every other road. Returns
    (parts, rows, boxes, decks): `decks` are the samples of the raised lines and their lanes."""
    half, shoulder = entry['halfWidth'], entry.get('shoulder', 0.0)
    crown = half + shoulder
    stops = [tuple(p) for p in entry.get('stops', ())]
    lanes = [ways[i] for i in entry.get('lanes', ()) if i in ways]
    parts, rows, boxes, decks = {}, [], [], []

    def add(more):
        for name, tris in more.items():
            parts.setdefault(name, []).extend(tris)

    taper = lambda end: entry.get('taperLength', 160.0) if any(math.dist(end, p) < 20.0 for p in entry.get('taper', ())) else 0.0
    for line in embankments.chain([ways[i] for i in entry['wayIds'] if i in ways]):
        samples = embankments.profile(line, ground, entry['height'], water,
                                      taper(line[0]), taper(line[-1]))
        decks.append(samples)
        mouths = embankments.junctions(samples, roads) + stops + [p for lane in lanes for p in (lane[0], lane[-1])]
        built, rails = embankments.highway(samples, half, shoulder, ground, keep, mouths, water)
        add(built)
        boxes.extend(rails)
        rows.extend(embankments.drive_rows(samples, crown, ground, keep))
    mains = list(decks)
    for line in lanes:
        samples = embankments.lane(line, mains)
        decks.append(samples)
        deck, slope, _ = embankments.triangles(samples, LANE_HALF_M, ground, keep)
        add({'asphalt': deck, 'slope': slope})
        rows.extend(embankments.drive_rows(samples, LANE_HALF_M, ground, keep))
    for stop in stops:
        deck = min(mains, key=lambda d: min(math.dist((n[0], n[1]), stop) for n in d))
        if min(math.dist((n[0], n[1]), stop) for n in deck) > 25.0:
            continue
        samples, apron = embankments.platform(deck, stop, crown)
        top, slope, _ = embankments.triangles(samples, apron, ground, keep)
        add({'shoulder': top, 'slope': slope})
        rows.extend(embankments.drive_rows(samples, apron, ground, keep))
    return parts, rows, boxes, decks
