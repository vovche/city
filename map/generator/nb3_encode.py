"""Prepare and encode NB3 materials or cutout atlases again after their original image changed.

Reads .sources/nb3 (`bun run sources:pull`), writes the new textures there and points the
catalogs that nb3_pack.py reads at them. Every other material keeps its published bytes.
See map/art-sources.md for the whole recipe.
"""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True)+"\n",
                    encoding="utf-8")


def encode_material(tool, prod, key, decision):
    """The archived tool replaces its whole catalog, so it runs on one key and is merged here."""
    root = prod/"materials"
    before = read(root/"catalog.json")
    with TemporaryDirectory(dir=prod) as tmp:
        tool.LOCK = Path(tmp)/"lock"
        approve = Path(tmp)/"decisions.json"
        write(approve, {key: decision})
        try:
            failed = tool.run(SimpleNamespace(command="encode", approve=approve), prod, root)
            row = read(root/"catalog.json").get(key)
        finally:
            write(root/"catalog.json", before)
    if failed or not row:
        raise SystemExit(f"{key}: not encoded")
    write(root/"catalog.json", before | {key: row})
    identity = row["identity"]
    return dict(group="material", metres=identity["metres"], source="output/"+identity["source"],
                sourceSha256=decision["sha256"], file="materials/"+identity["albedo"]["file"],
                sha256=identity["albedo"]["sha256"])


def encode_atlas(tool, prod, key, decision, use):
    root = prod/"cutouts/build"
    before = read(root/"catalog.json")
    data = (prod/"output"/use["output"]).read_bytes()
    prepared = tool.prepare(data, key, use["metres"], root)
    if prepared["status"] != "needs_review":
        raise SystemExit(f"{key}: {prepared.get('issue')}")
    try:
        row = tool.run(prod, root, {key: decision})["assets"].get(key)
    finally:
        write(root/"catalog.json", before)
    if not row:
        raise SystemExit(f"{key}: not encoded")
    write(root/"catalog.json", before | {"assets": before["assets"] | {key: row}})
    fields = ("cellMetres", "canvasMetres", "canvasPixels", "edgeSpecksXYA", "featherXPx")
    cells = [{("file" if name == "path" else name): f"cutouts/build/{value}" if name == "path" else value
              for name, value in cell.items()} for cell in prepared["cells"]]
    return dict(group="atlas", metres=use["metres"], source="output/"+use["output"],
                sourceSha256=decision["sha256"], cells=cells,
                **{name: prepared[name] for name in fields if name in prepared})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("keys", nargs="+", help="keys of production/uses.json, e.g. mat-river-shingle")
    parser.add_argument("--source", type=Path, default=ROOT/".sources/nb3")
    parser.add_argument("--ktx", type=Path, default=shutil.which("ktx"), help="ktx of KTX-Software 4.4.2")
    parser.add_argument("--variant", help="candidate.png made by detile/repair.py, relative to production/")
    parser.add_argument("--note", help="what you saw when you looked at the new image")
    args = parser.parse_args()
    if not args.ktx or not args.ktx.exists():
        parser.error("ktx not found: install KTX-Software 4.4.2 or pass --ktx")
    if args.variant and len(args.keys) != 1:
        parser.error("--variant needs one key")
    prod = args.source.resolve()/"production"
    sys.dont_write_bytecode = True
    materials = load(prod/"materials/library.py", "nb3_materials")
    cutouts = load(prod/"cutouts/main.py", "nb3_cutouts")
    materials.codec.KTX = cutouts.KTX = args.ktx.resolve()
    digest = materials.codec.digest
    uses, decisions, approved = (read(prod/name) for name in ("uses.json", "decisions.json", "approved.json"))
    for key in args.keys:
        use = uses[key]
        sha = digest((prod/"output"/use["output"]).read_bytes())
        decision = dict(decisions[key], decision="use")
        if decision["sha256"] != sha:
            decision.pop("variant", None)  # it was cut from the previous original
            decision["sha256"] = sha
        if args.note:
            decision["note"] = args.note
        if args.variant:
            decision["variant"] = dict(file=args.variant, sha256=digest((prod/args.variant).read_bytes()))
        if use["category"] == "material":
            row = encode_material(materials, prod, key, decision)
        else:
            row = encode_atlas(cutouts, prod, key, decision, use)
        decisions[key], approved[key] = decision, row
        write(prod/"decisions.json", decisions)
        write(prod/"approved.json", approved)


if __name__ == "__main__":
    main()
