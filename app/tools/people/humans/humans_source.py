"""Reads one character of the `humans` repository: chosen garments in one body shape, on our rig.

The full models carry every garment and slider. Here a look is resolved as `Avatar.set()` does it, the
sliders are baked in, the 55 joints become the 23 of the game and the fingers take a relaxed curl.
"""

import json

import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

FINGERS = ("Thumb", "Index", "Middle", "Ring", "Pinky")
# The order of PEOPLE_BONES in src/render/avatars/people-bones.ts; Root stays at the origin.
SIDE = [("clavicle", "Shoulder"), ("upperarm", "Arm"), ("lowerarm", "ForeArm"), ("hand", "Hand")]
LEG = [("thigh", "UpLeg"), ("calf", "Leg"), ("foot", "Foot"), ("ball", "ToeBase")]
BONES = [
    ("Root", None),
    ("pelvis", "Hips"),
    ("spine_01", "Spine"),
    ("spine_02", "Spine1"),
    ("spine_03", "Spine2"),
    ("neck_01", "Neck"),
    ("head", "Head"),
    *[(f"{ours}_l", f"Left{theirs}") for ours, theirs in SIDE],
    *[(f"{ours}_r", f"Right{theirs}") for ours, theirs in SIDE],
    *[(f"{ours}_l", f"Left{theirs}") for ours, theirs in LEG],
    *[(f"{ours}_r", f"Right{theirs}") for ours, theirs in LEG],
]
JOINT_OF = [joint for _, joint in BONES]


class Character:
    """One of man, woman, girl, boy with its sliders set."""

    def __init__(self, simplify, repo, name, sliders):
        self.src = simplify.Src(f"{repo}/models/human_{name}.glb")
        self.info = json.load(open(f"{repo}/models/human_{name}.json"))
        self.sliders = sliders
        g = self.src.g
        self.joints = g["skins"][0]["joints"]
        self.names = [g["nodes"][j]["name"] for j in self.joints]
        at = {j: i for i, j in enumerate(self.joints)}
        self.parent = [-1] * len(self.joints)
        for j in self.joints:
            for child in g["nodes"][j].get("children", []):
                if child in at:
                    self.parent[at[child]] = at[j]
        self.offset = np.array([g["nodes"][j]["translation"] for j in self.joints])
        self.rest = np.zeros_like(self.offset)
        for i, p in enumerate(self.parent):
            self.rest[i] = self.offset[i] + (self.rest[p] if p >= 0 else 0)
        self.bone_of = [self._bone(i) for i in range(len(self.names))]
        self.curl = self._relaxed_fingers()

    def _bone(self, i):
        """The game bone that takes over the weights of a joint."""
        while self.names[i] not in JOINT_OF:
            i = self.parent[i]
        return JOINT_OF.index(self.names[i])

    def _relaxed_fingers(self):
        """World turn and place of every joint when only the fingers follow the idle clip."""
        clip = next(a for a in self.src.g["animations"] if a["name"] == "idle")
        turns = {}
        for channel in clip["channels"]:
            if channel["target"]["path"] == "rotation":
                node = channel["target"]["node"]
                turns[node] = self.src.acc(clip["samplers"][channel["sampler"]]["output"])[0]
        world, place = [], np.zeros_like(self.rest)
        for i, p in enumerate(self.parent):
            finger = any(f in self.names[i] for f in FINGERS)
            local = Rotation.from_quat(turns[self.joints[i]]) if finger else Rotation.identity()
            world.append(world[p] * local if p >= 0 else local)
            place[i] = place[p] + world[p].apply(self.offset[i]) if p >= 0 else self.offset[i]
        return world, place

    def rest_bones(self):
        """Place of each game bone in the body, metres."""
        return np.array([self.rest[self.names.index(j)] if j else np.zeros(3) for j in JOINT_OF])

    def meshes(self, slot, item=None, morphs=None):
        """The primitives of a garment or body part: positions, faces, uv, bone weights, material."""
        out = []
        weights = {**self.sliders, **(morphs or {})}
        g = self.src.g
        for node in g["nodes"]:
            extras = node.get("extras")
            if not extras or extras["slot"] != slot or extras["item"] != (item or slot):
                continue
            mesh = g["meshes"][node["mesh"]]
            targets = mesh.get("extras", {}).get("targetNames", [])
            for primitive in mesh["primitives"]:
                out.append(self._primitive(primitive, targets, weights))
        if not out:
            raise ValueError(f"no {slot}/{item}")
        return out

    def _primitive(self, primitive, targets, weights):
        acc = self.src.acc
        a = primitive["attributes"]
        v = acc(a["POSITION"]).astype(float)
        for name, target in zip(targets, primitive.get("targets", [])):
            if weights.get(name):
                v = v + weights[name] * acc(target["POSITION"])
        full = np.zeros((len(v), len(self.joints)))
        rows = np.arange(len(v))[:, None]
        np.add.at(full, (rows, acc(a["JOINTS_0"]).astype(int)), acc(a["WEIGHTS_0"]))
        bent = np.zeros_like(v)
        turns, places = self.curl
        for j in np.where(full.any(0))[0]:
            moved = places[j] + turns[j].apply(v - self.rest[j])
            bent += full[:, j : j + 1] * moved
        ours = np.zeros((len(v), len(BONES)))
        for j, bone in enumerate(self.bone_of):
            ours[:, bone] += full[:, j]
        return dict(
            v=bent,
            f=acc(primitive["indices"]).reshape(-1, 3).astype(int),
            uv=acc(a["TEXCOORD_0"]).astype(float) if "TEXCOORD_0" in a else np.zeros((len(v), 2)),
            w=ours,
            material=self.src.g["materials"][primitive["material"]]["name"],
        )


def normals(v, f):
    n = np.zeros_like(v)
    face = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], face)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def surface(meshes):
    """Points all over the garments that may hide what lies under them."""
    import trimesh

    points = []
    for m in meshes:
        shape = trimesh.Trimesh(m["v"], m["f"], process=False)
        points.append(trimesh.sample.sample_surface(shape, 40000, seed=1)[0])
    return cKDTree(np.concatenate(points))


def covered(mesh, cover, size):
    """Faces with cloth close outside them, and how deep each vertex may sink under it."""
    v, f = mesh["v"], mesh["f"]
    centre = v[f].mean(1)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    hidden = np.zeros(len(f), bool)
    for lift in (0.008, 0.02, 0.034):
        _, i = cover.query(centre + n * lift * size)
        to = cover.data[i] - centre
        up = (to * n).sum(1)
        beside = np.linalg.norm(to - up[:, None] * n, axis=1)
        hidden |= (up > -0.002 * size) & (beside < 0.008 * size)
    return hidden


def under(mesh, cover, size, sink, rings):
    """Drops what the cloth hides, keeps a margin that sinks a little below the edge of the cloth."""
    hidden = covered(mesh, cover, size)
    f = mesh["f"]
    seen = np.zeros(len(mesh["v"]), bool)
    seen[f[~hidden].ravel()] = True
    kept = seen.copy()
    for _ in range(rings):
        kept[f[kept[f].any(1)].ravel()] = True
    n = normals(mesh["v"], f)
    depth = np.where(seen, 0, sink * size)[:, None]
    return {**mesh, "v": mesh["v"] - n * depth, "f": f[kept[f].all(1)]}
