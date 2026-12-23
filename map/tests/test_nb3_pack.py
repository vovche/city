import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest

from PIL import Image
if __package__:
    from .nb3_ktx import mip_tail
else:
    from nb3_ktx import mip_tail


def chain(side, codec="bc7", linear=False):
    block, vk, model = (4, 146, 134) if codec == "bc7" else (6, 166, 162)
    count = side.bit_length()
    offset = 80 + count * 24
    buf = bytearray((offset + 44 + 15) // 16 * 16)
    struct.pack_into("<12s13I2Q", buf, 0, b"\xabKTX 20\xbb\r\n\x1a\n", vk-linear,
                     1, side, side, 0, 0, 1, count, 0, offset, 44, 0, 0, 0, 0)
    struct.pack_into("<IIHH8B", buf, offset, 44, 0, 2, 40, model, 1, 2-linear,
                     0, block-1, block-1, 0, 0)
    for i in reversed(range(count)):
        length = ((side >> i) + block - 1) // block
        payload = bytes([i]) * (length**2 * 16)
        struct.pack_into("<3Q", buf, 80+i*24, len(buf), len(payload), len(payload))
        buf.extend(payload)
    return bytes(buf)


class PackTest(unittest.TestCase):
    def test_mips(self):
        for codec in ("bc7", "astc"):
            original = chain(1024, codec)
            for side in (128, 256, 512, 1024):
                result = mip_tail(original, codec, "srgb", 1024, side)
                self.assertEqual(struct.unpack_from("<II", result, 20), (side, side))
                self.assertEqual(struct.unpack_from("<I", result, 40)[0], side.bit_length())
                for i in range(side.bit_length()):
                    off, n, raw = struct.unpack_from("<3Q", result, 80+i*24)
                    self.assertEqual(off % 16, 0)
                    self.assertEqual(n, raw)
                    self.assertEqual(result[off:off+n], bytes([i+11-side.bit_length()])*n)
            for bad in (original[:-1], chain(1024, codec, True)):
                with self.assertRaises(ValueError):
                    mip_tail(bad, codec, "srgb", 1024, 128)

    def test_cli(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp)/"source"
            cache = Path(tmp)/"cache"
            cache.symlink_to(Path(tmp), target_is_directory=True)
            out = cache/"out"
            prod = src/"production"
            delivery = src/"delivery"
            for path in ("approved", "decisions", "materials/catalog", "cutouts/build/catalog"):
                f = prod/(path+".json")
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_text('{"assets":{}}' if "cutouts" in path else "{}")
            cut = prod/"cutouts/build"
            Image.new("RGBA", (1024, 1024), (23, 51, 27, 89)).save(prod/"leaf.png")
            sha = hashlib.sha256((prod/"leaf.png").read_bytes()).hexdigest()
            cell = dict(pivotUV=[0.5, 0.9], sha256=sha, file="leaf.png")
            atlas = dict(group="atlas", canvasPixels=1024, canvasMetres=2,
                         sha256=sha, sourceSha256=sha, cells=[cell]*4)
            (prod/"approved.json").write_text(json.dumps({"atlas-leaf": atlas}))
            (prod/"decisions.json").write_text(json.dumps({"atlas-leaf": dict(decision="use", sha256=sha)}))
            blocks = {}
            for codec in ("bc7", "astc"):
                blob = chain(1024, codec)
                (cut/codec).write_bytes(blob)
                blocks[codec] = dict(path=codec, sha256=hashlib.sha256(blob).hexdigest())
            cells = [dict(pivotUV=cell["pivotUV"], textures=blocks)]*4
            (cut/"catalog.json").write_text(json.dumps({"assets": {"atlas-leaf": dict(sha256=sha, cells=cells)}}))
            delivery.mkdir()
            textures = {}
            for kind in ("light", "paint"):
                linear = kind == "light"
                Image.new("RGB", (64, 64), (17, 93, 15)).save(delivery/(kind+".png"))
                spec = dict(width=64, height=64, space="linear" if linear else "srgb",
                            png="/delivery/"+kind+".png")
                for codec in ("bc7", "astc"):
                    f = delivery/f"{kind}.{codec}.ktx2"
                    f.write_bytes(chain(64, codec, linear))
                    spec[codec] = "/delivery/"+f.name
                textures[kind+"/test/0"] = dict.fromkeys(("low","medium","high","film"), spec)
            (delivery/"test.glb").write_bytes(struct.pack("<4sII", b"glTF", 2, 12))
            stats = {"/delivery/"+p.name: dict(sha256=hashlib.sha256(p.read_bytes()).hexdigest())
                     for p in delivery.iterdir()}
            (delivery/"stats.json").write_text(json.dumps(dict(files=stats)))
            lod = dict(url="/delivery/test.glb", triangles=1, materials={"wall":"paint/test/0"},
                       lights=dict.fromkeys(("day","dusk","night"),"light/test/0"))
            objects = dict.fromkeys(("station","house"), dict(title="Дім", lods=[lod]*3))
            catalog = delivery/"catalog.json"
            catalog.write_text(json.dumps(dict(objects=objects, textures=textures)))

            def run(target, ok=False):
                proc = subprocess.run([sys.executable, Path(__file__).resolve().parents[1] / "generator/nb3_pack.py",
                                       "--source", src, "--out", target], capture_output=True)
                self.assertEqual(proc.returncode == 0, ok, proc.stderr)

            run(src)
            run(src/"inside")
            run(out, True)
            before = (out/"catalog.json").read_bytes()
            result = json.loads(before)
            leaf = result["textures"]["atlas-leaf/3"]
            self.assertEqual(leaf["pivotUV"], cell["pivotUV"])
            self.assertEqual(leaf["metres"], 2)
            self.assertEqual(leaf["low"]["width"], 128)
            self.assertLess((out/leaf["low"]["bc7"]).stat().st_size, 23000)
            with Image.open(out/leaf["low"]["webp"]) as image:
                self.assertEqual(image.getpixel((0, 0))[3], 89)
            self.assertEqual(result["objects"]["house"]["lods"][0]["lights"], lod["lights"])
            spec = result["textures"]["light/test/0"]["low"]
            with Image.open(out/spec["webp"]) as image:
                self.assertEqual(image.getpixel((0,0)), (17,93,15))
            run(out, True)
            self.assertEqual(before, (out/"catalog.json").read_bytes())
            (out/"keep").touch()
            run(out)
            self.assertTrue((out/"keep").exists())
            (out/"keep").unlink()
            lod["lights"]["night"] = "light/missing/0"
            catalog.write_text(json.dumps(dict(objects=objects, textures=textures)))
            run(out)
            lod["lights"]["night"] = "light/test/0"
            catalog.write_text(json.dumps(dict(objects=objects, textures=textures)))
            (delivery/"light.png").write_bytes(b"bad")
            run(out)
            self.assertEqual(before, (out/"catalog.json").read_bytes())


if __name__ == "__main__":
    unittest.main()
