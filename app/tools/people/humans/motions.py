"""Motion of the `humans` repository on the bones of the game, and the few clips made from it here."""

from dataclasses import dataclass

import numpy as np
from scipy.spatial.transform import Rotation, Slerp

import humans_source as source

PELVIS, HEAD = 0, 5
# How long the fallen lie before the captured way up begins, and how the two are joined, s.
FALL_S, REST_S, JOIN_S, RISE_FROM_S = 1.25, 0.25, 0.45, 1.5
# Run over by a car; drive/run-over.ts holds the same three, s. The captured get-ups are played faster.
HIT_FALL_S, HIT_LIE_S, HIT_RISE_S = 0.9, 0.8, 2.6
# Where each captured fall begins: the person still stands, or has just left the ground, s.
HIT_FALL_FROM_S = {"back": 0.2, "front": 0.0}
# Sitting on the ground: height of the pelvis, of the ankles and way to them, in hip heights.
SEAT, ANKLE, REACH = 0.13, 0.1, 0.62
SIT_DOWN_S, SIT_S = 1.1, 4.0


@dataclass
class Motion:
    """Turns of the 22 bones in their parents (frames, bones, 4), pelvis way in hip heights."""

    turns: np.ndarray
    way: np.ndarray
    duration: float
    loop: bool
    speed: float
    # A clip that ends in a pose people stay in goes round from here, s.
    loop_from: float | None = None


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def blend(a, b, share):
    """Between two sets of turns, each the shorter way."""
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b)
    mixed = a + (b - a) * share
    return mixed / np.linalg.norm(mixed, axis=-1, keepdims=True)


class Motions:
    def __init__(self, person):
        self.person = person
        names = person.names
        self.hip = person.rest[names.index("Hips")]
        self.kept = [names.index(joint) for joint in source.JOINT_OF if joint]
        self.up = [self._parent(i) for i in range(len(self.kept))]
        self.rest = person.rest[self.kept]

    def _parent(self, bone):
        joint = self.person.parent[self.kept[bone]]
        while joint >= 0 and joint not in self.kept:
            joint = self.person.parent[joint]
        return self.kept.index(joint) if joint >= 0 else -1

    def get(self, name, how):
        fps, start, end, of = (*(how if isinstance(how, tuple) else (how,)), None, None, None)[:4]
        if name in ("hit_back", "hit_front"):
            return self.hit(name.removeprefix("hit_"), fps)
        if name == "tumble":
            return self.tumble(fps)
        if name == "sit":
            return self.sit(fps)
        from boarding import CABINS, adapt

        base, _, profile = name.rpartition("_")
        variant = profile in CABINS and base in ("car_enter", "carjack_player", "carjack_npc")
        if variant:
            of = base
        info = self.person.info["clips"][of or name]
        whole = start is None
        start, end = (0, info["duration"]) if whole else (start, end)
        times = np.linspace(start, end, max(2, round((end - start) * fps) + 1))
        turns, way = self.at(of or name, times)
        if variant or name in ("car_enter", "carjack_player", "carjack_npc"):
            joints = [self.person.names[j] for j in self.kept]
            adapt(profile if variant else "saloon", of or name, joints, times, turns, way, self.rest)
        speed = info["root_speed_mps"] / self.hip[1]
        return Motion(turns, way, end - start, bool(info["loop"]) and whole, speed)

    def at(self, name, times):
        person, src = self.person, self.person.src
        animation = next(a for a in src.g["animations"] if a["name"] == name)
        turns = {}
        for channel in animation["channels"]:
            sampler = animation["samplers"][channel["sampler"]]
            keys, values = src.acc(sampler["input"])[:, 0], src.acc(sampler["output"])
            joint = person.joints.index(channel["target"]["node"])
            if channel["target"]["path"] == "translation":
                way = np.stack([np.interp(times, keys, values[:, k]) for k in range(3)], 1)
            elif len(keys) < 2:
                turns[joint] = Rotation.from_quat(np.repeat(values[:1], len(times), 0))
            else:
                turns[joint] = Slerp(keys, Rotation.from_quat(values))(np.clip(times, keys[0], keys[-1]))
        out = np.zeros((len(times), len(self.kept), 4))
        for k, joint in enumerate(self.kept):
            turn = turns[joint]
            up = person.parent[joint]
            # Joints the game has not got, such as the forearm roll, hand their turn on.
            while up >= 0 and up not in self.kept:
                turn = turns[up] * turn
                up = person.parent[up]
            out[:, k] = turn.as_quat()
        return out, (way - self.hip) / self.hip[1]

    def heading(self, turns):
        """Where the head lies from the pelvis, seen from above."""
        turn, place = [], []
        for bone, up in enumerate(self.up):
            own = Rotation.from_quat(turns[bone])
            turn.append(own if up < 0 else turn[up] * own)
            place.append(np.zeros(3) if up < 0 else place[up] + turn[up].apply(self.rest[bone] - self.rest[up]))
        return np.arctan2(place[HEAD][0], place[HEAD][2])

    def hit(self, way_of, fps):
        """Thrown on the back or on the face by a car that pushes along -z or +z, lies, gets up."""
        total = HIT_FALL_S + HIT_LIE_S + HIT_RISE_S
        times = np.linspace(0, total, round(total * fps) + 1)
        lengths = {n: self.person.info["clips"][n]["duration"] for n in (f"fall_{way_of}", f"get_up_{way_of}")}
        fall_s, rise_s = lengths[f"fall_{way_of}"], lengths[f"get_up_{way_of}"]
        start = HIT_FALL_FROM_S[way_of]
        fall, fall_way = self.at(f"fall_{way_of}", start + np.minimum(times / HIT_FALL_S, 1) * (fall_s - start))
        rise_times = np.clip((times - HIT_FALL_S - HIT_LIE_S) / HIT_RISE_S, 0, 1) * rise_s
        rise, rise_way = self.at(f"get_up_{way_of}", rise_times)
        idle, idle_way = self.at("idle", np.zeros(1))
        # The head ends up behind the feet of a body thrown back, ahead of them when thrown forward.
        want = np.pi if way_of == "back" else 0.0
        turned = Rotation.from_rotvec([0, want - self.heading(fall[-1]), 0])
        fall[:, PELVIS] = (turned * Rotation.from_quat(fall[:, PELVIS])).as_quat()
        fall_way = turned.apply(fall_way - fall_way[0] * [1, 0, 1])
        # A captured dive flies higher than somebody pushed over by a bumper.
        fall_way[:, 1] = np.minimum(fall_way[:, 1], idle_way[0, 1])
        again = Rotation.from_rotvec([0, want - self.heading(rise[0]), 0])
        rise[:, PELVIS] = (again * Rotation.from_quat(rise[:, PELVIS])).as_quat()
        rise_way = again.apply(rise_way - rise_way[0] * [1, 0, 1]) + fall_way[-1] * [1, 0, 1]
        # From standing into the fall, and from how one has landed into the way up.
        into = smooth(times / (JOIN_S * 0.6))[:, None]
        turns = blend(idle, fall, into[:, None])
        way = idle_way + (fall_way - idle_way) * into
        share = smooth((times - HIT_FALL_S - HIT_LIE_S * 0.4) / (HIT_LIE_S * 0.6 + JOIN_S * 0.5))[:, None]
        turns = blend(turns, rise, share[:, None])
        way = way + (rise_way - way) * share
        return Motion(turns, way, total, False, 0)

    def tumble(self, fps):
        """Falls on the back, rests and gets up at the same place."""
        rise_s = self.person.info["clips"]["get_up"]["duration"] - RISE_FROM_S
        join = FALL_S + REST_S
        total = join + rise_s
        times = np.linspace(0, total, round(total * fps) + 1)
        fall, fall_way = self.at("knockdown", np.minimum(times, FALL_S))
        rise, rise_way = self.at("get_up", RISE_FROM_S + np.maximum(times - join, 0))
        turned = Rotation.from_rotvec([0, self.heading(fall[-1]) - self.heading(rise[0]), 0])
        rise[:, PELVIS] = (turned * Rotation.from_quat(rise[:, PELVIS])).as_quat()
        start = rise_way[0] * [1, 0, 1]
        rise_way = turned.apply(rise_way - start) + fall_way[-1] * [1, 0, 1]
        share = smooth((times - join) / JOIN_S)
        turns = blend(fall, rise, share[:, None, None])
        way = fall_way + (rise_way - fall_way) * share[:, None]
        return Motion(turns, way, total, False, 0)

    def sit(self, fps):
        """Sits down on the ground by way of a crouch and stays there."""
        bones = [joint for joint in source.JOINT_OF if joint]
        idle, _ = self.at("idle", np.zeros(1))
        crouch, crouch_way = self.at("squat", np.full(1, 1.7))
        seated, _ = self.at("drive", np.zeros(1))
        seated = seated[0].copy()
        about_x = lambda angle: Rotation.from_rotvec([angle, 0, 0]).as_quat()
        seated[PELVIS] = about_x(-0.3)
        hip, knee, ankle = (self.rest[bones.index(b)] for b in ("LeftUpLeg", "LeftLeg", "LeftFoot"))
        thigh, shin = (np.linalg.norm(a - b) / self.hip[1] for a, b in ((hip, knee), (knee, ankle)))
        drop = SEAT - ANKLE
        far = np.hypot(REACH, drop)
        low = np.arctan2(drop, REACH)
        lift = np.arccos((thigh**2 + far**2 - shin**2) / (2 * thigh * far))
        bend = np.pi - np.arccos((thigh**2 + shin**2 - far**2) / (2 * thigh * shin))
        for side, wide in (("Left", 1), ("Right", -1)):
            spread = Rotation.from_rotvec([0, wide * 0.16, 0])
            up = spread * Rotation.from_rotvec([-(np.pi / 2 + lift - low), 0, 0])
            seated[bones.index(f"{side}UpLeg")] = (Rotation.from_quat(seated[PELVIS]).inv() * up).as_quat()
            seated[bones.index(f"{side}Leg")] = about_x(bend)
            seated[bones.index(f"{side}Foot")] = about_x(-0.35)
        total = SIT_DOWN_S + SIT_S
        times = np.linspace(0, total, round(total * fps) + 1)
        down = smooth(times / (SIT_DOWN_S * 0.55))[:, None]
        rest = smooth((times - SIT_DOWN_S * 0.5) / (SIT_DOWN_S * 0.5))[:, None]
        turns = blend(blend(idle, crouch, down[:, None]), seated[None], rest[:, None])
        seat = np.array([0, SEAT - 1, -0.12])
        way = crouch_way * down * (1 - rest) + seat * rest
        # Breathes and looks about, so that nobody turns to stone.
        sway = np.sin((times - SIT_DOWN_S) * 2 * np.pi / SIT_S)[:, None] * rest
        for bone, axis, size in (("Spine1", 0, 0.02), ("Neck", 1, 0.16)):
            turn = np.zeros((len(times), 3))
            turn[:, axis] = sway[:, 0] * size
            at = bones.index(bone)
            turns[:, at] = (Rotation.from_rotvec(turn) * Rotation.from_quat(turns[:, at])).as_quat()
        return Motion(turns, way, total, False, 0, SIT_DOWN_S)
