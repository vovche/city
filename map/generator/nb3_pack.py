"""Build an offline NB3 package from the approved production and pilot catalogs."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import struct
from tempfile import TemporaryDirectory

from PIL import Image

if __package__:
    from .nb3_ktx import mip_tail
else:
    from nb3_ktx import mip_tail


PROFILES = {"low": 128, "medium": 256, "high": 512, "film": 1024}
CODECS = ("bc7", "astc")
used = set()  # every input file, for --list


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read(root, name, record=None):
    path = (root/name).resolve(strict=True)
    require(not Path(name).is_absolute() and ".." not in Path(name).parts
            and path.is_relative_to(root) and path.is_file(), f"unsafe input {name}")
    used.add(path)
    data = path.read_bytes()
    if record is not None:
        require(sha256(data).hexdigest() == record["sha256"], f"bad checksum {name}")
    return data


def png(data, side, alpha=False):
    image = Image.open(BytesIO(data))
    require(image.format == "PNG" and image.size == (side, side)
            and (not alpha or image.mode == "RGBA"), "unexpected PNG dimensions or alpha")
    image.load()
    return image


class Package:
    def __init__(self, src, out):
        self.prod = src/"production"
        self.delivery = src/"delivery"
        self.out = out
        self.stats = json.loads(read(self.delivery, "stats.json"))["files"]

    def store(self, data, suffix):
        name = f"data/{sha256(data).hexdigest()}.{suffix}"
        try:
            with (self.out/name).open("xb") as f:
                f.write(data)
        except FileExistsError:
            pass  # Concurrent workers can emit identical content.
        return name

    def spec(self, image, blocks, side, target, space="srgb"):
        result = dict(width=target, height=target, space=space)
        for codec in CODECS:
            payload = mip_tail(blocks[codec], codec, space, side, target)
            result[codec] = self.store(payload, codec+".ktx2")
        if image.width != target:
            image = image.resize((target, target), Image.Resampling.LANCZOS)
        buf = BytesIO()
        image.save(buf, "WEBP", lossless=space == "linear", exact=True, quality=85, method=3)
        result["webp"] = self.store(buf.getvalue(), "webp")
        return result

    def surface(self, key, approved, entry):
        root = self.prod/"materials"
        identity = entry["identity"]
        albedo = identity["albedo"]
        require(identity["key"] == key and albedo["sha256"] == approved["sha256"], key)
        image = png(read(root, albedo["file"], albedo), identity["side"])
        row = dict(metres=approved["metres"])
        for profile, size in PROFILES.items():
            side = image.width if profile == "film" else size
            blocks = {}
            for codec in CODECS:
                file = entry["files"][profile+"."+codec]
                require(file["side"] == side, key)
                blocks[codec] = read(root, file["file"], file)
            row[profile] = self.spec(image, blocks, side, side)
        return {key: row}

    def cutouts(self, key, approved, entry):
        require(approved["sha256"] == entry["sha256"] and approved["canvasPixels"] == 1024
                and len(approved["cells"]) == len(entry["cells"]) == 4, key)
        rows = {}
        for i, cell in enumerate(approved["cells"]):
            source = entry["cells"][i]
            pivot = cell["pivotUV"]
            require(pivot == source["pivotUV"] and len(pivot) == 2
                    and all(0 <= x <= 1 for x in pivot), key)
            image = png(read(self.prod, cell["file"], cell), 1024, alpha=True)
            blocks = {}
            for codec in CODECS:
                file = source["textures"][codec]
                blocks[codec] = read(self.prod/"cutouts/build", file["path"], file)
            row = dict(metres=approved["canvasMetres"], pivotUV=pivot)
            for profile, side in PROFILES.items():
                row[profile] = self.spec(image, blocks, 1024, side)
            rows[f"{key}/{i}"] = row
        return rows

    def pilot_file(self, url):
        require(url.startswith("/delivery/"), url)
        return read(self.delivery, url.removeprefix("/delivery/"), self.stats[url])

    def pilot_texture(self, key, specs):
        space = "linear" if key.startswith("light/") else "srgb"
        row = {}
        for profile in PROFILES:
            spec = specs[profile]
            side = spec["width"]
            require(spec["space"] == space and side == spec["height"], key)
            image = png(self.pilot_file(spec["png"]), side)
            blocks = {c: self.pilot_file(spec[c]) for c in CODECS}
            row[profile] = self.spec(image, blocks, side, side, space)
        return {key: row}

    def build(self):
        approved = json.loads(read(self.prod, "approved.json"))
        decisions = json.loads(read(self.prod, "decisions.json"))
        materials = json.loads(read(self.prod, "materials/catalog.json"))
        atlases = json.loads(read(self.prod, "cutouts/build/catalog.json"))["assets"]
        pilot = json.loads(read(self.delivery, "catalog.json"))
        objects = pilot["objects"]
        require(set(objects) == {"house", "station"}, "expected two pilots")
        refs = set()
        for obj in objects.values():
            require(set(obj) == {"title", "lods"} and len(obj["lods"]) == 3, "invalid pilot")
            for lod in obj["lods"]:
                require(set(lod) == {"lights", "materials", "triangles", "url"}
                        and set(lod["lights"]) == {"day", "dusk", "night"}, "invalid LOD")
                for group, prefix in (("lights", "light/"), ("materials", "paint/")):
                    for key in lod[group].values():
                        require(key.startswith(prefix) and key in pilot["textures"], key)
                        refs.add(key)
                glb = self.pilot_file(lod["url"])
                require(glb[:12] == struct.pack("<4sII", b"glTF", 2, len(glb)), "invalid GLB")
                lod["url"] = self.store(glb, "glb")

        textures = {}
        require(set(approved) == materials.keys() | atlases.keys(), "approval mismatch")
        with ThreadPoolExecutor(max_workers=4) as pool:
            tasks = []
            for key in sorted(refs):
                require(re.fullmatch(r"[a-zA-Z0-9_-]+(/[a-zA-Z0-9_-]+)+", key), key)
                tasks.append(pool.submit(self.pilot_texture, key, pilot["textures"][key]))
            for key, row in approved.items():
                decision = decisions[key]
                require(re.fullmatch("[a-zA-Z0-9_-]+", key) and decision["decision"] == "use"
                        and decision["sha256"] == row["sourceSha256"], key)
                func, table = {"material": (self.surface, materials),
                               "atlas": (self.cutouts, atlases)}[row["group"]]
                tasks.append(pool.submit(func, key, row, table[key]))
            for task in tasks:
                textures.update(task.result())
        result = dict(version=1, objects=objects, textures=textures)
        (self.out/"catalog.json").write_text(json.dumps(result, ensure_ascii=False, allow_nan=False,
            sort_keys=True, separators=(",", ":"))+"\n", encoding="utf-8")
        return len(textures)


def owned(out):
    if not out.exists() or not any(out.iterdir()):
        return
    require({p.name for p in out.iterdir()} == {"catalog.json", "data"}
            and not any(p.is_symlink() for p in out.iterdir())
            and (out/"data").is_dir(), "unrelated output")
    catalog = json.loads(read(out, "catalog.json"))
    require(set(catalog) == {"version", "objects", "textures"} and catalog["version"] == 1
            and set(catalog["objects"]) == {"station", "house"},
            "unrelated catalog")
    paths = {lod["url"] for obj in catalog["objects"].values() for lod in obj["lods"]}
    paths.update(row[p][c] for row in catalog["textures"].values()
                 for p in PROFILES for c in (*CODECS, "webp"))
    require(paths == {f"data/{p.name}" for p in (out/"data").iterdir()}, "unrelated files")
    for name in paths:
        require(re.fullmatch(r"data/[a-f0-9]{64}\.(glb|webp|(bc7|astc)\.ktx2)", name)
                and not (out/name).is_symlink(), "unsafe output")
        read(out, name, dict(sha256=Path(name).name[:64]))


def pack(source, out):
    source = source.resolve(strict=True)
    require(not out.is_symlink() and ".." not in out.parts, "unsafe output")
    out = out.resolve()
    require(not out.is_relative_to(source) and not source.is_relative_to(out)
            and not Path.cwd().is_relative_to(out), "output must be separate")
    owned(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as tmp:
        stage = Path(tmp)/"new"
        (stage/"data").mkdir(parents=True)
        count = Package(source, stage).build()
        old = Path(tmp)/"old"
        if out.exists():
            owned(out)
            out.rename(old)
        try:
            stage.rename(out)
        except OSError:
            if old.exists():
                old.rename(out)
            raise
        return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--list", type=Path, help="write the names of the source files it read")
    args = parser.parse_args()
    print(f"{pack(args.source, args.out)} textures")
    if args.list:
        source = args.source.resolve()
        args.list.write_text("".join(sorted(f"{path.relative_to(source).as_posix()}\n"
                                            for path in used if path.is_relative_to(source))))
