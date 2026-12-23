#!/usr/bin/env python3
"""Check a tiled city package against weak-hardware budgets from docs/budgets.json."""

import argparse
import json
import math
import re
import statistics
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BUDGETS = ROOT / "budgets.json"


def diagnostic(code, path, message, severity="error"):
    return {"code": code, "severity": severity, "path": str(path), "message": message}


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def spawn_point(package, chunks, spawn_tile, diagnostics):
    world = package / "world.json"
    if world.is_file():
        try:
            spawn = load_json(world)["spawn"]
            return [spawn["x"], spawn["z"]], "world.json"
        except (ValueError, KeyError, TypeError) as error:
            diagnostics.append(diagnostic("world.spawn-invalid", world, str(error), "warning"))
    return list(spawn_tile["centre"]), "spawn tile centre"


def cross_check_report(package, chunks, diagnostics):
    # tile-report.json is optional; when present it must agree with chunks.json.
    report = package / "tile-report.json"
    if not report.is_file():
        return
    try:
        rows = {row["id"]: row for row in load_json(report)}
    except (ValueError, KeyError, TypeError) as error:
        diagnostics.append(diagnostic("report.invalid", report, str(error), "warning"))
        return
    for chunk in chunks:
        row = rows.get(chunk["id"])
        if row is None or row["bytes"] != chunk["bytes"] or row["triangles"] != chunk["triangles"]:
            diagnostics.append(
                diagnostic("report.mismatch", report, f"tile {chunk['id']} differs from chunks.json", "warning")
            )


def evaluate(package, tier, limits):
    diagnostics = []
    manifest = load_json(package / "chunks.json")
    chunks = manifest["chunks"]
    by_id = {chunk["id"]: chunk for chunk in chunks}
    spawn_tile = by_id[manifest["spawn"]]
    cross_check_report(package, chunks, diagnostics)
    origin, origin_source = spawn_point(package, chunks, spawn_tile, diagnostics)
    near_set = sorted(
        chunk["id"] for chunk in chunks if math.dist(chunk["centre"], origin) <= limits["nearRadiusM"]
    )
    far_bytes = [chunk["far"]["bytes"] for chunk in chunks if chunk.get("far")]
    if not far_bytes:
        diagnostics.append(diagnostic("far.missing", package / "chunks.json", "no far LOD tiles", "warning"))
    values = {
        "tileNearBytes": max(chunk["bytes"] for chunk in chunks),
        "tileNearTriangles": max(chunk["triangles"] for chunk in chunks),
        "farMedianBytes": int(statistics.median(far_bytes)) if far_bytes else 0,
        "spawnTileBytes": spawn_tile["bytes"],
        "nearSetBytes": sum(by_id[key]["bytes"] for key in near_set),
        "nearSetTriangles": sum(by_id[key]["triangles"] for key in near_set),
        "totalBytes": manifest.get("totalBytes", sum(chunk["bytes"] for chunk in chunks)),
        "totalTriangles": manifest.get("totalTriangles", sum(chunk["triangles"] for chunk in chunks)),
    }
    rules = []
    for rule_id, value in values.items():
        limit = limits[f"{rule_id}Max"]
        rules.append({"id": rule_id, "ok": value <= limit, "value": value, "limit": limit})
    failed = [rule["id"] for rule in rules if not rule["ok"]]
    summary = {
        "tier": tier,
        "estimated": limits["estimated"],
        "quality": limits["quality"],
        "world": manifest.get("world"),
        "tiles": len(chunks),
        "nearRadiusM": limits["nearRadiusM"],
        "nearSetTiles": len(near_set),
        "spawnFrom": origin_source,
        "failed": failed,
    }
    return rules, summary, diagnostics


def compact_json(value):
    # Indented JSON, but flat objects (rules, diagnostics) stay on one line so `head -40` shows all.
    text = json.dumps(value, ensure_ascii=False, indent=2)
    return re.sub(
        r"\{\n\s+(\"(?:id|code)\"[^{}\[\]]*?)\n\s+\}",
        lambda match: "{" + re.sub(r"\n\s+", " ", match.group(1)) + "}",
        text,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", required=True, help="directory with chunks.json")
    parser.add_argument("--tier", default="medium", help="low|medium|high (default: medium)")
    parser.add_argument("--target", action="store_true", help="check tiers.<tier>.target (the milestone, not the growth guard)")
    parser.add_argument("--json", action="store_true", help="print the JSON envelope")
    args = parser.parse_args()
    command = "budgets"
    tiers = load_json(BUDGETS)["tiers"]
    if args.tier not in tiers:
        parser.exit(2, f"Budget error: unknown tier {args.tier} (expected {'|'.join(tiers)})\n")
    limits = dict(tiers[args.tier])
    if args.target:
        target = tiers[args.tier].get("target")
        if not target:
            parser.exit(2, f"Budget error: tier {args.tier} has no target\n")
        limits.update({key: value for key, value in target.items() if key.endswith("Max")})
    package = Path(args.package).expanduser()
    try:
        rules, summary, diagnostics = evaluate(package, args.tier, limits)
        ok = all(rule["ok"] for rule in rules)
        status = 0 if ok else 1
        envelope = {
            "apiVersion": 1,
            "command": command,
            "ok": ok,
            "data": {"rules": rules, "summary": summary},
            "diagnostics": diagnostics,
        }
    except (OSError, ValueError, KeyError, TypeError) as error:
        ok = False
        status = 4 if isinstance(error, OSError) else 1
        envelope = {
            "apiVersion": 1,
            "command": command,
            "ok": False,
            "data": None,
            "diagnostics": [diagnostic("package.unreadable", package / "chunks.json", str(error))],
        }
    if args.json:
        print(compact_json(envelope))
    elif envelope["data"] is None:
        print(f"Budget error: {envelope['diagnostics'][0]['message']}")
    else:
        summary = envelope["data"]["summary"]
        estimated = " (estimated)" if summary["estimated"] else ""
        print(f"Budgets {summary['tier']}{estimated} for {summary['world']}: {'OK' if ok else 'FAIL'}")
        for rule in envelope["data"]["rules"]:
            mark = "ok  " if rule["ok"] else "FAIL"
            print(f"  {mark} {rule['id']}: {rule['value']} <= {rule['limit']}")
        for item in envelope["diagnostics"]:
            print(f"  {item['severity']}: {item['code']} {item['message']}")
    raise SystemExit(status)


if __name__ == "__main__":
    main()
