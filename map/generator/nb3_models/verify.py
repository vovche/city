"""Checks of the geometry from Blender and of the light maps baked on it."""
import json

import numpy as np
from PIL import Image
import shapely

from bake import primitives

TIMES = ("day", "dusk", "night")


def check_geometry(source):
    """Unit normals that agree with the winding, and TEXCOORD_0 in metres."""
    for p, v, f, name in primitives(source):
        a, b, c = v[f].astype(float).transpose(1, 0, 2)
        cross = np.cross(b-a, c-a)
        cross /= np.linalg.norm(cross, axis=1)[:, None]
        normals = source.get(p["attributes"]["NORMAL"])[f]
        assert (np.einsum("ik,ijk->ij", cross, normals) > .999).all(), f"{name}: normals against the winding"
        uv = source.get(p["attributes"]["TEXCOORD_0"])
        for k in range(3):
            i, j = f[:, k], f[:, k-1]
            edges = np.linalg.norm(v[i]-v[j], axis=1), np.linalg.norm(uv[i]-uv[j], axis=1)
            assert np.allclose(*edges, atol=1e-4), f"{name}: UV is not in metres"


def check_bake(source, baked, folder):
    """The bake may only add TEXCOORD_1; the three images must hold light."""
    for key in ("nodes", "scenes", "materials", "textures", "images"):
        assert json.dumps(source.g.get(key)) == json.dumps(baked.g.get(key)), key
    corners = []
    for (p, v, f, _), (q, w, h, _) in zip(primitives(source), primitives(baked), strict=True):
        assert p.get("material") == q.get("material") and np.array_equal(v[f], w[h])
        for name, accessor in p["attributes"].items():
            assert np.array_equal(source.get(accessor)[f], baked.get(q["attributes"][name])[h]), name
        corners.append(baked.get(q["attributes"]["TEXCOORD_1"])[h])
    uv = np.concatenate(corners)
    assert (uv >= 0).all() and (uv <= 1).all(), "light UV outside the image"
    polygons = shapely.polygons(uv)
    area = shapely.area(polygons)
    assert (area > 0).all() and abs(area.sum()-shapely.union_all(polygons).area) < 1e-9, "light UV overlap"
    means, sizes = [], set()
    for time in TIMES:
        with Image.open(folder/f"{time}.png") as image:
            assert image.mode == "RGB"
            sizes.add(image.size)
            x = np.asarray(image)/255
        assert x.min() > 0 and x.std() > .015, f"{time}: flat or black light"
        means.append(x.mean())
    assert len(sizes) == 1 and means[0] > means[1] > means[2], "day, dusk and night must get darker"
