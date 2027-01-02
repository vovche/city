"""What is cut out of the CMU recordings for the arena (bake.py). Times in seconds of the recording.

Everybody fights with the left foot in front; a recording of the other stance is mirrored in the game.
A strike names the limb that lands and about when: bake.py finds the exact frame and turns the clip so
that the limb lands straight ahead (+z). Clips without a strike are turned by `face`: the way the head
looks on average, or the way the body lies."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Cut:
    take: str
    start: float
    end: float
    # (limb, second) of every blow that lands, first one first.
    strikes: tuple[tuple[str, float], ...] = ()
    # Which of the blows is turned to the other fighter.
    aim: int = 0
    fps: int = 60
    face: str = "head"
    # A fall ends on the floor, a way up begins there.
    falls: bool = False
    # Shortest and longest round of a clip that goes on and on, s.
    loop: tuple[float, float] | None = None
    # Both feet stay on the floor, whatever the recording says: the game keeps them there.
    stands: bool = False
    # Plays forwards to the blow and the same way back.
    returns: bool = False


CUTS = {
    "stance": Cut("13_17", 0.3, 1.9, fps=30, loop=(0.9, 1.5), stands=True),
    "jab": Cut("13_17", 36.72, 37.14, (("hand_l", 37.0),)),
    "cross": Cut("13_17", 37.08, 37.7, (("hand_r", 37.25),)),
    "body_lead": Cut("13_17", 38.25, 38.66, (("hand_l", 38.53),)),
    "body_rear": Cut("13_17", 38.58, 39.1, (("hand_r", 38.72),)),
    "hook": Cut("14_03", 29.5, 30.25, (("hand_r", 29.76),)),
    "uppercut": Cut("17_10", 17.55, 18.3, (("hand_r", 17.98),)),
    "front_kick": Cut("86_01", 27.36, 28.36, (("foot_r", 27.9),)),
    "step_kick": Cut("135_04", 2.6, 3.75, (("foot_r", 3.11),)),
    "roundhouse": Cut("135_07", 0.42, 1.7, (("foot_r", 0.95),)),
    "side_kick": Cut("135_11", 10.45, 11.7, (("foot_l", 10.95),)),
    "low_kick": Cut("74_03", 1.58, 2.25, (("foot_r", 1.95),)),
    "tornado": Cut("88_06", 0.08, 1.15, (("foot_r", 0.54), ("foot_l", 0.66)), aim=1),
    "knee": Cut("86_01", 27.38, 27.68, (("calf_r", 27.67),), returns=True),
    "gut": Cut("76_04", 1.0, 3.1, fps=30, stands=True),
    "sway": Cut("13_17", 34.95, 35.72, fps=30, stands=True),
    "fall_back": Cut("90_18", 0.5, 1.9, face="supine", falls=True),
    "fall_front": Cut("90_16", 3.42, 4.7, face="prone", falls=True),
    "rise_back": Cut("140_08", 0.95, 5.5, fps=30, face="supine"),
    "rise_front": Cut("140_02", 0.8, 5.3, fps=30, face="prone"),
    "flex": Cut("79_94", 1.6, 5.4, fps=30),
    "salute": Cut("113_02", 0.1, 3.5, fps=30, face="bow", stands=True),
}
