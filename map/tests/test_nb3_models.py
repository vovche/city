"""The rewrite of a baked model for the game (map/generator/nb3_models)."""
import json
from pathlib import Path
import struct
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"generator/nb3_models"))
from glb import model  # noqa: E402


def triangle(path):
    xyz = np.array([[0, 0, 0], [2, 0, 0], [0, 4, 0]], "<f4")
    streams = [("POSITION", "VEC3", xyz), ("NORMAL", "VEC3", np.tile(np.float32([0, 0, 1]), (3, 1))),
               ("TEXCOORD_0", "VEC2", np.float32([[0, 1], [2, 1], [0, -3]])),
               ("TEXCOORD_1", "VEC2", np.float32([[0, 0], [1, 0], [0, 1]]))]
    raw = b"".join(x.tobytes() for _, _, x in streams)
    accessors, views = [], []
    for i, (_, kind, x) in enumerate(streams):
        accessors.append(dict(type=kind, componentType=5126, count=3, bufferView=i))
        views.append(dict(buffer=0, byteOffset=sum(v["byteLength"] for v in views), byteLength=x.nbytes))
    meta = json.dumps(dict(
        asset=dict(version="2.0"), accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(raw))],
        materials=[dict(name="wall")],
        meshes=[dict(primitives=[dict(material=0, attributes={s[0]: i for i, s in enumerate(streams)})])])).encode()
    meta += b" "*(-len(meta) % 4)
    path.write_bytes(struct.pack("<4s4I", b"glTF", 2, 28+len(meta)+len(raw), len(meta), 0x4e4f534a)+meta
                     + struct.pack("<II", len(raw), 0x004e4942)+raw)


def uv(path, semantic):
    data = path.read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    g = json.loads(data[20:20+size])
    accessor = g["accessors"][g["meshes"][0]["primitives"][0]["attributes"][semantic]]
    offset = 28+size+g["bufferViews"][accessor["bufferView"]]["byteOffset"]
    return np.frombuffer(data, "<f4", 6, offset).reshape(3, 2).tolist()


def test_paint_uv_becomes_tile_repeats(tmp_path):
    triangle(tmp_path/"in.glb")
    bound, count = model(tmp_path/"in.glb", tmp_path/"out.glb", {"wall": "brick"}, {"brick": {"sizeM": [2, 4]}})
    assert (bound, count) == ({"wall": "brick"}, 1)
    assert uv(tmp_path/"out.glb", "TEXCOORD_0") == [[0, 1], [1, 1], [0, 0]]
    assert uv(tmp_path/"out.glb", "TEXCOORD_1") == [[0, 0], [1, 0], [0, 1]]


def test_unpainted_material_keeps_metres(tmp_path):
    triangle(tmp_path/"in.glb")
    bound, _ = model(tmp_path/"in.glb", tmp_path/"out.glb", {}, {})
    assert bound == {"wall": None}
    assert uv(tmp_path/"out.glb", "TEXCOORD_0") == [[0, 1], [2, 1], [0, -3]]
