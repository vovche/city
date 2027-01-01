"""Bakes the moves of the arena: public/people/fight.bin out of the CMU recordings (moves.py).

  python3 app/tools/people/fight/bake.py [folder with <subject>/<take>.bvh] [--only name,name] [--out file]

`sh packages/humans/build/fetch_sources.sh` fetches the recordings (.src/cmu-mocap/data is the default
folder). Needs numpy and scipy. The retargeting is the one of packages/humans, on the skeleton of its man.

File: header length (u32), header, then 16-bit frames: turns of 22 bones in their parents (x y z w), the
pelvis from its place at rest, and the way of the body over the floor, both in hip heights.
"""

import json
import struct
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as R
from scipy.spatial.transform import Slerp

from moves import CUTS, Cut

ROOT = Path(__file__).resolve().parents[4]
HUMANS = ROOT / "packages/humans"
sys.path[:0] = [str(HUMANS / "build"), str(ROOT / "app/tools/people/humans")]

import retarget as rt  # noqa: E402

VERSION = 1
FULL = 32767
# Hip heights at the full 16 bits.
RANGE = 3.0
# How smoothly the body follows the pelvis over the floor, s.
WAY_S = 0.11
# A foot this low (share of the leg) and this slow (hip heights per second) stands.
LOW, SLOW, SHORTEST_S = 0.062, 0.5, 0.07
# Nobody's knee or elbow goes so far in a frame of 1/60 s, m: the cameras lost it. It comes back within
# so many frames.
LOST_M, LOST_FRAMES = 0.24, 7
MIDDLES = ("calf_l", "calf_r", "lowerarm_l", "lowerarm_r")
# A foot folds up to the shin no further than this angle between the two, rad; cameras often lose it.
FOLDED, FOOT_SMOOTH = 1.62, 1.3
# The exact frame of a blow is looked for this far around the time in the list, s.
AROUND_S = 0.07
SIDES = [("clavicle", "Shoulder"), ("upperarm", "Arm"), ("lowerarm", "ForeArm"), ("hand", "Hand")]
LEGS = [("thigh", "UpLeg"), ("calf", "Leg"), ("foot", "Foot"), ("ball", "ToeBase")]
# PEOPLE_BONES of the game without the root, with the joints of Humans.
BONES = [
    ("pelvis", "Hips"), ("spine_01", "Spine"), ("spine_02", "Spine1"), ("spine_03", "Spine2"),
    ("neck_01", "Neck"), ("head", "Head"),
    *[(f"{a}_l", f"Left{b}") for a, b in SIDES], *[(f"{a}_r", f"Right{b}") for a, b in SIDES],
    *[(f"{a}_l", f"Left{b}") for a, b in LEGS], *[(f"{a}_r", f"Right{b}") for a, b in LEGS],
]  # fmt: skip
NAMES = [name for name, _ in BONES]
PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
# Z up, facing -Y (the recordings) to Y up, facing +Z (the game).
UP = R.from_matrix([[1, 0, 0], [0, 0, 1], [0, -1, 0]])

rt.read_bvh = lru_cache(None)(rt.read_bvh)


def skeleton():
    """Joints of the man of Humans at rest, as retarget.Rig wants them."""
    with open(HUMANS / "models/human_man.glb", "rb") as file:
        file.seek(12)
        length = struct.unpack("<I", file.read(4))[0]
        file.seek(20)
        gltf = json.loads(file.read(length))
    nodes, joints = gltf["nodes"], gltf["skins"][0]["joints"]
    at = {joint: i for i, joint in enumerate(joints)}
    parent = [-1] * len(joints)
    for joint in joints:
        for child in nodes[joint].get("children", []):
            if child in at:
                parent[at[child]] = at[joint]
    place = np.zeros((len(joints), 3))
    for i, joint in enumerate(joints):
        place[i] = np.array(nodes[joint]["translation"]) + (place[parent[i]] if parent[i] >= 0 else 0)
    return rt.Rig([nodes[j]["name"] for j in joints], parent, UP.inv().apply(place))


def flat(v):
    return np.arctan2(v[..., 0], v[..., 2])


def about_y(angle):
    return R.from_rotvec(np.multiply.outer(angle, [0, 1.0, 0]))


class Baker:
    def __init__(self, data):
        self.data = data
        self.rig = skeleton()
        self.joint = [self.rig.ix[j] for _, j in BONES]
        rest = UP.apply(self.rig.h)[self.joint]
        self.rest = rest
        self.hip = rest[0, 1]

    def places(self, turns, root):
        """Joints of every frame: turns are those in the world."""
        out = np.zeros((len(root), len(BONES), 3))
        for b, up in enumerate(PARENT):
            if up < 0:
                out[:, b] = root
            else:
                out[:, b] = out[:, up] + turns[up].apply(self.rest[b] - self.rest[up])
        return out

    def take(self, cut: Cut):
        """World turns of our bones and the way of the pelvis, feet on the floor at y = 0."""
        subject = int(cut.take.split("_")[0])
        file = f"{self.data}/{subject:03d}/{cut.take}.bvh"
        D, root, _ = rt.retarget(self.rig, file, cut.start, cut.end, cut.fps, "fist")
        if cut.face in ("supine", "prone"):
            D, root = self.grounded(D, root)
        else:
            D, root = rt.feet_fix(self.rig, D, root, fps=cut.fps)
        turns = [UP * D[j] * UP.inv() for j in self.joint]
        root = UP.apply(root)
        return self.ankled(self.mended(cut, turns, root)), root

    def mended(self, cut, turns, root):
        """Frames in which the recording lost a limb are filled in from the good ones around them."""
        P = (self.places(turns, root) - root[:, None])[:, [NAMES.index(n) for n in MIDDLES]]
        step = np.linalg.norm(np.diff(P, axis=0), axis=2).max(1) * cut.fps / 60
        jumps = np.flatnonzero(step > LOST_M)
        lost = np.zeros(len(root), bool)
        for a, b in zip(jumps, jumps[1:]):
            if b - a <= LOST_FRAMES:
                lost[a + 1 : b + 1] = True
        if not lost.any():
            return turns
        print(f"  {cut.take}: {lost.sum()} lost frames around {np.flatnonzero(lost) / cut.fps + cut.start}")
        good = np.flatnonzero(~lost)
        return [Slerp(good, t[good])(np.arange(len(root))) for t in turns]

    def ankled(self, turns):
        """Feet that the recording bent over the shin, or shook, as a person can hold them."""
        for side in "lr":
            calf, foot, ball = (NAMES.index(f"{n}_{side}") for n in ("calf", "foot", "ball"))
            shin = turns[calf].apply(self.rest[foot] - self.rest[calf])
            sole = turns[foot].apply(self.rest[ball] - self.rest[foot])
            axis = np.cross(sole, shin)
            size = np.linalg.norm(axis, axis=1)
            over = np.maximum(0, np.arctan2(size, (sole * shin).sum(1)) - FOLDED)
            turns[foot] = R.from_rotvec(axis / (size[:, None] + 1e-9) * over[:, None]) * turns[foot]
            for joint, up in ((foot, calf), (ball, foot)):
                own = (turns[up].inv() * turns[joint]).as_quat()
                flips = np.cumprod(np.r_[1, np.sign((own[1:] * own[:-1]).sum(1))])
                own = gaussian_filter1d(own * flips[:, None], FOOT_SMOOTH, axis=0, mode="nearest")
                turns[joint] = turns[up] * R.from_quat(own)
        return turns

    def grounded(self, D, root):
        """Somebody who lies touches the floor with whatever is lowest."""
        P = self.rig.fk(D, root)[:, self.joint]
        thick = [0.1 if n in ("pelvis", "spine_01", "spine_02", "spine_03") else 0.08 if n == "head" else 0.045 for n in NAMES]
        low = np.min(P[:, :, 2] - np.array(thick), 1)
        root = root.copy()
        # In the air the floor is where it was, so only what would sink is lifted.
        floor = np.percentile(low, 20)
        root[:, 2] -= floor + gaussian_filter1d(np.minimum(low - floor, 0), 2.0)
        return D, root

    def ahead(self, cut, turns, root, P):
        """The way that becomes straight ahead, rad."""
        if cut.strikes:
            limb, second = cut.strikes[cut.aim]
            frame = round((second - cut.start) * cut.fps)
            return flat(P[frame, NAMES.index(limb)] - root[0])
        if cut.face == "bow":
            # A bow goes where the head goes down to.
            head = P[:, NAMES.index("head")]
            return flat(head[np.argmin(head[:, 1])] - head[0])
        return flat(turns[NAMES.index("head")].apply([0, 0, 1.0]).mean(0))

    def turned_over(self, cut, turns, root, P):
        """A fall or a way up: whoever stands looks at the other fighter, whoever lies on the back has the
        feet towards them, on the face the head. What the recording turned in between is taken out bit by bit."""
        lying, standing = (-1, 0) if cut.falls else (0, -1)
        along = flat(P[lying, NAMES.index("head")] - P[lying, 0]) + (np.pi if cut.face == "supine" else 0)
        looks = flat(turns[0][standing].apply([0, 0, 1.0]))
        more = (looks - along + np.pi) % (2 * np.pi) - np.pi
        share = np.linspace(0, 1, len(root))
        share = share * share * (3 - 2 * share)
        turn = about_y(-along - more * ((1 - share) if cut.falls else share))
        way = np.diff(root, axis=0) * [1, 0, 1]
        flow = np.r_[np.zeros((1, 3)), np.cumsum(turn[1:].apply(way), 0)]
        return [turn * t for t in turns], flow + root * [0, 1, 0]

    def looped(self, cut, turns, root):
        """The round whose ends are most alike, with what is left spread over all of it."""
        P = self.places(turns, root) - root[:, None] * [1, 0, 1]
        V = np.gradient(P, axis=0) * cut.fps * 0.12
        low, high = (round(s * cut.fps) for s in cut.loop)
        pairs = [(i, j) for i in range(len(P) - low) for j in range(i + low, min(len(P), i + high + 1))]
        cost = [np.linalg.norm(P[i] - P[j], axis=1).mean() + np.linalg.norm(V[i] - V[j], axis=1).mean() for i, j in pairs]
        i, j = pairs[int(np.argmin(cost))]
        share = np.linspace(-0.5, 0.5, j - i + 1)
        turns = [R.from_rotvec(np.outer(share, (t[i] * t[j].inv()).as_rotvec())) * t[i : j + 1] for t in turns]
        root = root[i : j + 1]
        root = root - np.outer(share, root[-1] - root[0])
        print(f"  round of {(j - i) / cut.fps:.2f} s, ends {min(cost):.3f} m apart")
        return turns, root - root.mean(0) * [1, 0, 1]

    def planted(self, cut, P):
        """Spans in which each foot stands, s."""
        out = {}
        for side in "lr":
            ball, heel = P[:, NAMES.index(f"ball_{side}")], P[:, NAMES.index(f"foot_{side}")]
            if cut.stands or cut.loop:
                out[side] = [[0, round((len(P) - 1) / cut.fps, 3)]]
                continue
            speed = np.linalg.norm(np.gradient(ball, axis=0), axis=1) * cut.fps / self.hip
            rest = self.rest[NAMES.index(f"ball_{side}"), 1]
            stands = (ball[:, 1] - rest < LOW * self.hip) & (speed < SLOW) & (heel[:, 1] < 0.3 * self.hip)
            edges = np.flatnonzero(np.diff(np.r_[0, stands, 0]))
            out[side] = [
                [round(a / cut.fps, 3), round((b - 1) / cut.fps, 3)]
                for a, b in edges.reshape(-1, 2)
                if b - a > SHORTEST_S * cut.fps
            ]
        return out

    def bake(self, cut: Cut):
        turns, root = self.take(cut)
        P = self.places(turns, root)
        if cut.face in ("supine", "prone"):
            turns, root = self.turned_over(cut, turns, root, P)
        else:
            turn = about_y(-self.ahead(cut, turns, root, P))
            turns, root = [turn * t for t in turns], turn.apply(root)
        if cut.loop:
            turns, root = self.looped(cut, turns, root)
        if cut.returns:
            turns = [R.concatenate([t, t[:-1][::-1]]) for t in turns]
            root = np.concatenate([root, root[:-1][::-1]])
        root = root - root[0] * [1, 0, 1]
        P = self.places(turns, root)
        way = gaussian_filter1d(root[:, [0, 2]], WAY_S * cut.fps, axis=0, mode="nearest") if not cut.loop else 0 * root[:, [0, 2]]
        way = way - way[0]
        strikes = []
        for limb, second in cut.strikes:
            joint = P[:, NAMES.index(limb)]
            near = np.arange(len(P))
            near = near[np.abs(near / cut.fps - (second - cut.start)) <= AROUND_S]
            frame = int(near[np.argmax(joint[near, 2])])
            speed = np.gradient(joint, axis=0)[max(0, frame - 2)] * cut.fps
            place = joint[frame] - [way[frame, 0], 0, way[frame, 1]]
            strikes.append(
                dict(
                    limb=limb,
                    timeS=round(frame / cut.fps, 4),
                    place=np.round(place / self.hip, 4).tolist(),
                    speed=np.round(speed / self.hip, 3).tolist(),
                )
            )
        local = np.stack(
            [(t if up < 0 else turns[up].inv() * t).as_quat() for t, up in zip(turns, PARENT)], 1
        )
        offset = (root - self.rest[0]) - np.c_[way[:, 0], 0 * way[:, 0], way[:, 1]]
        block = np.hstack([local.reshape(len(local), -1), offset / self.hip / RANGE, way / self.hip / RANGE])
        assert np.abs(block).max() <= 1
        info = dict(
            frames=len(block), durationS=round((len(block) - 1) / cut.fps, 4), loop=bool(cut.loop),
            planted=self.planted(cut, P), strikes=strikes,
        )  # fmt: skip
        return block, info


def main():
    words = sys.argv[1:]
    options = {words[i]: words[i + 1] for i, w in enumerate(words) if w.startswith("--")}
    folders = [w for i, w in enumerate(words) if not w.startswith("--") and (i == 0 or not words[i - 1].startswith("--"))]
    baker = Baker(folders[0] if folders else HUMANS / ".src/cmu-mocap/data")
    only = options.get("--only", "")
    clips, data, first = {}, [], 0
    for name, cut in CUTS.items():
        if only and name not in only.split(","):
            continue
        block, info = baker.bake(cut)
        clips[name] = dict(first=first, **info)
        data.append(np.round(block * FULL).astype("<i2"))
        first += data[-1].size
        hits = ", ".join(f"{s['limb']} {s['timeS']:.2f} s at {np.round(np.array(s['place']) * baker.hip, 2)}" for s in info["strikes"])
        gone = (block[-1, -2:] * RANGE * baker.hip).round(2)
        print(f"{name:11} {info['durationS']:.2f} s, goes {gone}, {hits}")
    header = json.dumps(dict(version=VERSION, range=RANGE, clips=clips)).encode()
    header += b" " * (-len(header) % 4)
    out = options.get("--out") or ROOT / "app/public/people/fight.bin"
    with open(out, "wb") as file:
        file.write(struct.pack("<I", len(header)) + header + np.concatenate([d.ravel() for d in data]).tobytes())
    print(f"{out}: {Path(out).stat().st_size / 1000:.0f} kB")


if __name__ == "__main__":
    main()
