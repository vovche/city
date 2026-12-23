"""Rebuild the two baked NB3 models, the typical house and the station (map/art-sources.md).

geometry  house.py and station.py in Blender -> <work>/<model>-lod<N>.glb and <model>.blend
bake      light maps on them                 -> <work>/baked/
paint     tiles from two generated images    -> <work>/paint/
assemble  textures and models                -> .sources/nb3/delivery, which nb3_pack.py reads
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import os
from pathlib import Path
import shutil
import subprocess
import sys

for threads in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS"):
    os.environ.setdefault(threads, "1")  # the jobs run side by side; must be set before numpy loads

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
STAGES = ("geometry", "bake", "paint", "assemble")
MODELS = ("house", "station")
LIGHT = {0: (2048, 32), 1: (1024, 24), 2: (512, 16)}  # LOD: image side in pixels, rays per texel


def geometry(args):
    def blender(model):
        command = [os.environ.get("BLENDER", "blender"), "--background", "--factory-startup",
                   "--python-exit-code", "1", "--python", HERE/f"{model}.py", "--",
                   "--out", args.work, "--font", args.source/"models/DejaVuSans-Bold.ttf"]
        log = args.work/f"{model}.log"
        with log.open("w") as f:
            if subprocess.run(command, stdout=f, stderr=subprocess.STDOUT).returncode:
                raise SystemExit(f"{model}: Blender failed, see {log}")
        print(f"geometry {model}", flush=True)
    for model in args.models:
        blender(model)


def bake_one(source, out, size, samples):
    from bake import GLB, bake
    from verify import check_bake, check_geometry
    check_geometry(GLB(source))
    bake(source, out, size, samples)
    check_bake(GLB(source), GLB(out/"model.glb"), out)
    return source.stem


def bake(args):
    with ProcessPoolExecutor(args.jobs) as pool:
        jobs = [pool.submit(bake_one, args.work/f"{model}-lod{lod}.glb", args.work/f"baked/{model}-lod{lod}", *light)
                for lod, light in LIGHT.items() for model in args.models]
        for job in jobs:
            print(f"bake {job.result()}", flush=True)


def paint(args):
    subprocess.run(["bun", HERE/"paint.mjs", args.source/"models", args.work/"paint"], check=True)


def assemble(args):
    from assemble import assemble as run
    run(args.work/"baked", args.work/"paint", args.out or args.source/"delivery",
        args.source/"codecs/package.py", args.ktx, args.jobs)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("stages", nargs="*", metavar="stage", help="default: all, in this order")
    parser.add_argument("--models", nargs="+", choices=MODELS, default=MODELS, help="for geometry and bake")
    parser.add_argument("--source", type=Path, default=ROOT/".sources/nb3")
    parser.add_argument("--work", type=Path, default=ROOT/".cache/nb3-models")
    parser.add_argument("--out", type=Path, help="default <source>/delivery, replaced as a whole")
    parser.add_argument("--ktx", type=Path, default=shutil.which("ktx"), help="ktx of KTX-Software 4.4.2")
    parser.add_argument("--jobs", type=int, default=min(8, os.cpu_count() or 1))
    args = parser.parse_args()
    stages = args.stages or STAGES
    if unknown := set(stages)-set(STAGES):
        parser.error(f"unknown stage {', '.join(sorted(unknown))}; have {', '.join(STAGES)}")
    if "assemble" in stages and not (args.ktx and args.ktx.exists()):
        parser.error("ktx not found: install KTX-Software 4.4.2 or pass --ktx")
    for name in ("source", "work", "out", "ktx"):
        if getattr(args, name):
            setattr(args, name, getattr(args, name).resolve())
    args.work.mkdir(parents=True, exist_ok=True)
    for stage in STAGES:
        if stage in stages:
            globals()[stage](args)


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    main()
