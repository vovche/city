"""Exports people of the `humans` repository for the bake (tools/people/crowd/bake.ts runs this).

  <humans>/.venv/bin/python export.py <humans> <request.json> <out dir>

The request lists shapes: {key, character, heightM, sliders, detail, parts: [{name, wear}]}. Every part
becomes one record of dense geometry in rest pose, with what colours each vertex; clips.bin and
moves.bin hold the motion. Needs numpy, scipy, trimesh, scikit-image, pillow (requirements.txt of that repository).
"""

import json
import os
import struct
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy.spatial import cKDTree

import humans_source as source
from motions import Motions
from paint import paint

WORKERS = 3
# How much deeper skin and trousers lie where cloth covers them, metres on an adult, and how many
# rings of faces go on under the edge. Coarse crowd meshes need the room, or skin shows through.
SINK = {"crowd": 0.013, "player": 0.007}
RINGS = {"crowd": 1, "player": 2}
TORSO = ("belly", "chest")
CLIPS = {
    "idle": 12, "walk": 30, "run": 30, "jump": (20, 0.45, 2.05), "talk": 15, "wave": 20, "wave_both": 20,
    "clap": 20, "cheer": 15, "think": 12, "shrug": 15, "nod_yes": 15, "point": 15, "thumbs_up": 15,
    "six_seven": 15, "dance_chicken": 15, "dance_charleston": 20, "jumping_jacks": 20,
}  # fmt: skip
# What the hero and those they meet do now and then: moves.bin, loaded after the first picture.
# A number is frames per second; with it may come the part of the clip that is kept, s, and its source.
MOVES = {
    "jab": (24, 1.6, 2.3, "boxing"), "hook": (24, 2.95, 3.75, "boxing"), "punch": (24, 0.4, 1.55),
    "kick": (24, 0.3, 1.6), "guard": 12, "hit_head": 20, "hit_body": 20, "tumble": 15,
    "carjack_player": (15, 0, 5.4), "carjack_npc": 15, "car_enter": 15, "shake_no": 15,
    "sit": 15, "squat": 12, "dance_salsa": 15, "dance_lambada": 15, "dance_moonwalk": 15, "bow": 12,
    "boat_board": 15, "row": 24, "boat_exit": 15,
    "mount": 20, "dismount": 20, "ride_wait": 10, "bike_ride": 30, "scooter_start": 20, "scooter_stop": 20,
    "scooter_ride": 10, "ladder_climb": 30, "salute": 15, "facepalm": 12, "peace": 15, "come_here": 15, "stop": 15,
    "eat_bite": 15, "eat_bowl": 15, "drink": 15,
    "sit_bench": 10, "sit_eat": 15, "lie_bunk": 10, "rub_wrists": 15,
    "swim_idle": 20, "swim": 24, "swim_fast": 24, "hit_back": 24, "hit_front": 24,
}  # fmt: skip
PELVIS_RANGE = 3.0
STAND_ON = "sneakers"
HEM = 0.011
# Half the width of the crease in the back of tops, and the height where collars begin, m.
CREASE = 0.014
SPINE_TOP = 1.36


def load_simplify(repo):
    sys.path[:0] = [repo, f"{repo}/build"]
    import simplify

    return simplify


def body(person, names, cover, fit):
    known = {n["extras"]["slot"] for n in person.src.g["nodes"] if n.get("extras")}
    return [
        source.under(mesh, cover, *fit)
        for name in names
        if name in known
        for mesh in person.meshes(name)
    ]


def hidden_by(person, slot, item):
    return person.info["items"][slot][item].get("hides", [])


def flat_spine(mesh, size):
    """Tops of the library have a sharp crease along the spine; players see their back all the time."""
    v = mesh["v"].copy()
    side = np.abs(v[:, 0]) / size
    back = (v[:, 2] < 0) & (v[:, 1] < SPINE_TOP * size)
    beside = back & (side > CREASE) & (side < CREASE * 2.5)
    crease = np.flatnonzero(back & (side <= CREASE))
    if not beside.any() or not len(crease):
        return mesh
    away, near = cKDTree(v[beside][:, 1:2] / size).query(v[crease][:, 1:2] / size, k=12)
    level = np.median(v[beside][near, 2], 1)
    # The seat of the hem and other layers are left alone.
    same = (away[:, -1] < 0.03) & (np.abs(level - v[crease, 2]) < 0.03 * size)
    share = np.clip((CREASE - side[crease]) / (CREASE * 0.4), 0, 1) * same
    v[crease, 2] += (level - v[crease, 2]) * share
    return {**mesh, "v": v}


def top(person, wear, fit):
    """A top with the arms that show; `outer` goes over it."""
    morphs = {"underOuter": 1.0} if wear.get("outer") else {}
    cloth = [flat_spine(m, fit[0]) for m in person.meshes("top", wear["top"], morphs)]
    hides = set(hidden_by(person, "top", wear["top"]))
    if wear.get("outer"):
        outer = person.meshes("outer", wear["outer"])
        hides |= set(hidden_by(person, "outer", wear["outer"]))
        cover = source.surface(outer)
        cloth = [source.under(m, cover, *fit) for m in cloth] + outer
    skin = [n for n in ("arms", "forearms", *TORSO) if n not in hides]
    return cloth + body(person, skin, source.surface(cloth), fit)


def bottom(person, wear, fit, size):
    """Trousers or a skirt with the legs that show, less what every top hides."""
    cloth = person.meshes("bottom", wear["bottom"], {"underTop": 1.0})
    for mesh in cloth:
        # Trouser legs stand off the shoes a little, or the heels come through when walking.
        low = np.clip((0.2 - mesh["v"][:, 1] / size) / 0.12, 0, 1)
        mesh["v"] = mesh["v"] + source.normals(mesh["v"], mesh["f"]) * (low * HEM * size)[:, None]
    base = {"skirt": "slip", "shorts": "bottom"}.get(wear["bottom"])
    if base:
        cover = source.surface(cloth)
        morphs = {"underTop": 1.0}
        cloth += [source.under(m, cover, *fit) for m in person.meshes("base", base, morphs)]
    skin = [n for n in ("hips", "thighs", "shins") if n not in hidden_by(person, "bottom", wear["bottom"])]
    parts = cloth + body(person, skin, source.surface(cloth), fit)
    tee = source.surface(person.meshes("top", "tee"))
    return [source.under(m, tee, *fit[:2], rings=3) for m in parts]


def shoes(person, wear, fit):
    cloth = person.meshes("shoes", wear["shoes"])
    items = person.info["items"]["shoes"]
    drop = items[STAND_ON]["lift"] - items[wear["shoes"]]["lift"]
    for mesh in cloth:
        # Everybody stands as if in sneakers: thinner soles reach down to the ground.
        low = np.clip(1 - mesh["v"][:, 1] / 0.07, 0, 1)
        mesh["v"] = mesh["v"] - np.outer(low * drop, [0, 1, 0])
    # Low shoes show the instep.
    skin = [*(["feet"] if wear["shoes"] == "flats" else []), "ankles"]
    skin = [n for n in skin if n == "feet" or n not in hidden_by(person, "shoes", wear["shoes"])]
    return cloth + body(person, skin, source.surface(cloth), fit)


def hair(person, wear, size, shell):
    """Hair as one closed volume: thin cards flicker in the distance and cost a texture."""
    under = {"underHat": 1.0} if wear.get("hat") else {}
    cards = person.meshes("hair", wear["hair"], under)
    out = [m for m in cards if m["material"] != "hair"]
    for mesh in cards:
        if mesh["material"] != "hair":
            continue
        v, f = shell(mesh["v"], mesh["f"], size)
        near = cKDTree(mesh["v"]).query(v)[1]
        out.append(dict(v=v, f=f[:, ::-1], uv=np.zeros((len(v), 2)), w=mesh["w"][near], material="hair"))
    return out


def build(person, wear, size, shell, detail):
    fit = (size, SINK[detail], RINGS[detail])
    if "head" in wear:
        collar = source.surface(person.meshes("top", "tee"))
        neck = [source.under(m, collar, *fit) for m in person.meshes("head")]
        return neck + person.meshes("eyes") + person.meshes("hands")
    if "top" in wear:
        return top(person, wear, fit)
    if "bottom" in wear:
        return bottom(person, wear, fit, size)
    if "shoes" in wear:
        return shoes(person, wear, fit)
    if "hair" in wear:
        return hair(person, wear, size, shell)
    ((slot, item),) = wear.items()
    return person.meshes(slot, item, {"overOuter": 0.6})


def export_shape(job):
    repo, shape, out = job
    simplify = load_simplify(repo)
    person = source.Character(simplify, repo, shape["character"], shape["sliders"])
    height = person.info["height"]
    scale = shape["heightM"] / height
    lift = person.info["items"]["shoes"][STAND_ON]["lift"]
    blob, records = bytearray(), []

    def put(array, kind):
        data = np.ascontiguousarray(array, dtype=kind).tobytes()
        at = len(blob)
        blob.extend(data)
        blob.extend(b"\0" * (-len(blob) % 4))
        return at

    for part in shape["parts"]:
        meshes = []
        for mesh in build(person, part["wear"], height / 1.75, simplify.shell, shape["detail"]):
            if len(mesh["f"]) == 0 or mesh["material"] == "glasses_lens":
                continue
            colour = paint(mesh, repo, part["wear"], shape.get("face", {}))
            order = np.argsort(-mesh["w"], 1)[:, :3]
            weight = np.take_along_axis(mesh["w"], order, 1)
            weight /= weight.sum(1, keepdims=True)
            v = (mesh["v"] + [0, lift, 0]) * scale
            meshes.append(
                dict(
                    material=mesh["material"],
                    vertices=len(v),
                    triangles=len(mesh["f"]),
                    position=put(v, "<f4"),
                    index=put(mesh["f"], "<u4"),
                    uv=put(mesh["uv"], "<f4"),
                    bones=put(order, "<u4"),
                    weights=put(weight, "<f4"),
                    region=put(colour["region"], "<u4"),
                    tint=put(colour["tint"], "<u4"),
                    mix=put(colour["mix"], "<f4"),
                    shade=put(colour["shade"], "<f4"),
                )
            )
        records.append(dict(name=part["name"], meshes=meshes))
    rest = (person.rest_bones() + [0, lift, 0]) * scale
    rest[0] = 0
    with open(f"{out}/{shape['key']}.bin", "wb") as file:
        file.write(blob)
    with open(f"{out}/{shape['key']}.json", "w") as file:
        json.dump(dict(rest=rest.tolist(), parts=records), file)
    return shape["key"]


def export_clips(repo, out):
    person = source.Character(load_simplify(repo), repo, "man", {})
    motions = Motions(person)
    write_clips(motions, CLIPS, f"{out}/clips.bin")
    from boarding import CABINS

    moves = dict(MOVES)
    for profile in CABINS:
        for clip in ("car_enter", "carjack_player", "carjack_npc"):
            moves[f"{clip}_{profile}"] = MOVES[clip]
    write_clips(motions, moves, f"{out}/moves.bin")


def write_clips(motions, wanted, path):
    """Turns per bone and the way of the pelvis in hip heights, 16 bits each."""
    clips, data = {}, []
    first = 0
    for name, how in wanted.items():
        motion = motions.get(name, how)
        block = np.hstack([motion.turns.reshape(len(motion.turns), -1), motion.way / PELVIS_RANGE])
        assert np.abs(block).max() <= 1, name
        data.append(np.round(block * 32767).astype("<i2"))
        clips[name] = dict(
            first=first,
            frames=len(block),
            durationS=round(motion.duration, 4),
            loop=motion.loop,
            hipsPerS=round(motion.speed, 4),
        )
        if motion.loop_from is not None:
            clips[name]["loopFromS"] = motion.loop_from
        first += block.size
    header = json.dumps(dict(version=1, pelvisRange=PELVIS_RANGE, clips=clips)).encode()
    header += b" " * (-len(header) % 4)
    with open(path, "wb") as file:
        file.write(struct.pack("<I", len(header)) + header + np.concatenate([d.ravel() for d in data]).tobytes())


def main():
    repo, request, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    export_clips(repo, out)
    with open(request) as file:
        shapes = json.load(file)
    with ProcessPoolExecutor(WORKERS) as pool:
        for key in pool.map(export_shape, [(repo, shape, out) for shape in shapes]):
            print(key, flush=True)


if __name__ == "__main__":
    main()
