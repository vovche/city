"""Check every tile and walk the route at 5 m intervals. Run in the data directory."""

import gzip
import json
from pathlib import Path

import numpy as np
import shapely as s

root = Path("poltava")
index = json.loads((root / "index.json").read_text())
line = s.LineString(index["route"])
samples = s.get_coordinates(s.line_interpolate_point(line, np.arange(0, line.length, 5)))
samples = np.vstack([samples, index["route"][-1]])
origins = np.floor(samples / 1000).astype(int)
seen = np.zeros(len(samples), bool)
sizes = {}
totals = np.zeros(9, int)
for key in index["tiles"]:
    i, j = map(int, key.split("_"))
    data = (root / (key + ".bin")).read_bytes()
    sizes[i, j] = len(data), len(gzip.compress(data, compresslevel=6))
    offset = 0
    for layer in range(9):
        count = int.from_bytes(data[offset : offset + 4], "little")
        assert count % 3 == 0
        totals[layer] += count // 3
        offset += 4
        xyz = np.frombuffer(data, "<u2", count=count * 3, offset=offset).reshape(-1, 3)
        assert np.all(xyz[:, [0, 2]] <= 50000) and np.all(xyz[:, 1] > 3000)
        if layer == 0:
            assert count
            ids = np.flatnonzero((origins == [i, j]).all(axis=1))
            if len(ids):
                polygons = s.polygons(xyz[:, [0, 2]].reshape(-1, 3, 2) / 50)
                pts = s.points(samples[ids] - np.array([i, j]) * 1000)
                hits, _ = s.STRtree(polygons).query(pts, predicate="intersects")
                seen[ids[hits]] = True
        offset += count * 6
    assert offset == len(data)
print("missing", samples[~seen][:20], "of", len(samples))
assert seen.all()
print("triangles", totals)
print("files, raw and gzip bytes", len(sizes), np.sum(list(sizes.values()), axis=0))


def window(i, j):
    return np.sum([sizes.get((i + u, j + v), (0, 0)) for u in range(-1, 2) for v in range(-1, 2)], axis=0)


print("centre", window(*origins[-1]), "max", np.max([window(*k) for k in sizes], axis=0))
