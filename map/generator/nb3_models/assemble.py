"""Encode paint tiles and light maps, bind them to the models: the `delivery` folder of nb3_pack.py."""
from concurrent.futures import ProcessPoolExecutor
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image

from glb import check, model
from verify import TIMES

TITLES = {"station": "Вокзал Охтирка", "house": "Будинок із синіми віконницями"}
# Material name in the model -> paint tile. Names without a tile keep their plain colour.
PAINT = {
    "house": {"silicate": "brick-white", "concrete": "plinth", "blue": "paint-blue", "frame": "trim-white",
              "oak": "door-wood", "roof": "roof-brown", "brick": "brick-red"},
    "station": {"school_turquoise": "station-plaster", "landmark_trim": "trim-white",
                "landmark_stone": "plinth", "roof_brown": "roof-brown", "door_wood": "door-wood"},
}
PRESETS = dict(low=128, medium=256, high=512, film=1024)  # paint side at LOD0; light maps get twice that
SMALLEST_BASE = 64
URL = "/delivery/"
LODS = 3


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_codec(path):
    spec = importlib.util.spec_from_file_location("nb3_codec", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def encode(codec_path, ktx, source, side, space, target):
    """target.png, target.bc7.ktx2 and target.astc.ktx2 with full mip chains."""
    codec = load_codec(codec_path)
    codec.KTX = ktx
    srgb = space == "srgb"
    with Image.open(source) as image:
        check(image.mode == "RGB", f"{source}: expected an opaque RGB image")
        pixels = np.asarray(image)
    levels = list(codec.pyramid(pixels, side, srgb))
    height, width = levels[0].shape[:2]
    Image.fromarray(levels[0]).save(f"{target}.png")
    for name, (fmt, *_) in codec.FORMATS.items():
        path = Path(f"{target}.{name}.ktx2")
        with TemporaryDirectory(dir=path.parent) as tmp:
            mips = []
            for i, payload in enumerate(codec.compress(levels, name, srgb)):
                mips.append(Path(tmp)/str(i))
                mips[-1].write_bytes(payload)
            subprocess.run([ktx, "create", "--raw", "--format", fmt+("_SRGB_BLOCK" if srgb else "_UNORM_BLOCK"),
                            "--width", str(width), "--height", str(height), "--levels", str(len(levels)),
                            "--assign-texcoord-origin", "top-left", *mips, path], check=True)
        codec.verify(path, levels, name, srgb)


def assemble(baked, paint, out, codec_path, ktx, jobs):
    """baked/<model>-lod<N>/{model.glb,day.png,dusk.png,night.png} + paint/*.png -> out."""
    tiles = json.loads((paint/"catalog.json").read_text())
    catalog = dict(version=1, objects={}, textures={})
    tasks = {}
    out.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(f"{out}.new")
    shutil.rmtree(stage, ignore_errors=True)
    stage.mkdir()

    def texture(key, path, lod, space):
        """One image at the four quality presets; equal image and size are encoded once."""
        with Image.open(path) as image:
            largest = max(image.size)
        choices = catalog["textures"][key] = {}
        for preset, base in PRESETS.items():
            side = min(largest, max(SMALLEST_BASE, base >> lod)*(2 if space == "linear" else 1))
            name = f"{sha(path)[:32]}-{space}-{side}"
            tasks[name] = (path, side, space, stage/name)
            choices[preset] = dict(width=side, height=side, space=space, png=f"{URL}{name}.png",
                                   bc7=f"{URL}{name}.bc7.ktx2", astc=f"{URL}{name}.astc.ktx2")
        return key

    for name, title in TITLES.items():
        lods = []
        for lod in range(LODS):
            tag = f"{name}-lod{lod}"
            bound, triangles = model(baked/tag/"model.glb", stage/f"{tag}.glb", PAINT[name], tiles)
            lods.append(dict(
                url=f"{URL}{tag}.glb", triangles=triangles,
                materials={part: texture(f"paint/{tile}/{lod}", paint/tiles[tile]["file"], lod, "srgb")
                           for part, tile in bound.items() if tile},
                lights={time: texture(f"light/{tag}/{time}", baked/tag/f"{time}.png", lod, "linear")
                        for time in TIMES}))
        catalog["objects"][name] = dict(title=title, lods=lods)
    with ProcessPoolExecutor(jobs) as pool:
        for job in [pool.submit(encode, codec_path, ktx, *task) for task in tasks.values()]:
            job.result()
    files = {URL+p.name: dict(bytes=p.stat().st_size, sha256=sha(p)) for p in sorted(stage.iterdir())}
    for name, value in (("catalog.json", catalog), ("stats.json", dict(files=files))):
        (stage/name).write_text(json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True)+"\n",
                                encoding="utf-8")
    shutil.rmtree(out, ignore_errors=True)
    stage.rename(out)
    print(f"assembled {len(files)} files in {out}")
