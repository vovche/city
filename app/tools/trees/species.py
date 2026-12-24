"""How every species grows: sizes in metres, angles in radians.

`height, clear, radius, trunk`: whole tree, foot of the crown, half width of the crown, radius of
the trunk at the foot. `masses`: number of foliage masses, `mass`: their half width as a share of
the crown, `flat`: half height by half width. `shape`: outline from the foot of the crown (0) to
its top (1). `leader`: how far the trunk runs up. `cards`: leaf cards of the near level;
`budget`: triangles of wood of the near level, cards and triangles of wood of the middle, then of the low one. Habit: `fork` angle of a limb to its parent,
`limb_cost` how much a limb would rather leave the trunk than another limb,
`rise` least steepness, `lift` how much limbs leave upwards, `reach` how much they end upwards. Leaves:
`leaf_out, leaf_lift` how much twigs point outwards and up, `face_up, face_free` how much their upper
sides turn to the sky and how freely.
"""

import numpy as np

HABIT = dict(
    fork=0.85, rise=0.05, lift=0.25, reach=0.35, wiggle=0.06, step=0.45, twigs=26, twig_area=1.0,
    twig_step=0.30, turn_up=0.10, leafy_radius=0.02, spread=0.8, leaf_size=1.0,
    leaf_out=0.55, leaf_lift=-0.28, face_up=0.6, face_free=0.42,
    limb_cost=1.0,
)
OUTLINE = {
    'egg': [(0, 0.45), (0.12, 0.80), (0.35, 1.0), (0.6, 0.88), (0.85, 0.52), (1, 0.12)],
    'ball': [(0, 0.55), (0.15, 0.88), (0.45, 1.0), (0.75, 0.80), (0.92, 0.48), (1, 0.2)],
    'tall': [(0, 0.60), (0.12, 0.92), (0.35, 1.0), (0.65, 0.92), (0.88, 0.64), (1, 0.25)],
    'dome': [(0, 0.80), (0.2, 1.0), (0.5, 0.94), (0.8, 0.62), (1, 0.2)],
    'wide': [(0, 0.55), (0.25, 0.95), (0.5, 1.0), (0.8, 0.70), (1, 0.25)],
    'column': [(0, 0.55), (0.15, 0.95), (0.5, 1.0), (0.8, 0.72), (1, 0.12)],
    'slim': [(0, 0.55), (0.2, 0.95), (0.45, 1.0), (0.75, 0.66), (1, 0.10)],
    'vase': [(0, 0.30), (0.3, 0.70), (0.6, 1.0), (0.85, 0.80), (1, 0.3)],
    'umbrella': [(0, 0.45), (0.3, 0.8), (0.6, 1.0), (0.85, 0.85), (1, 0.4)],
}


def tree(kind, bark='rough', **values):
    habit = {**HABIT, **{k: values.pop(k) for k in list(values) if k in HABIT}}
    base = dict(
        kind=kind, bark=bark, bark_tint=0.5, whitewash=0.0, flare=0.7, lean=0.02, bow=0.10, leader=0.8,
        stems=1, engine='masses', thickening=2.2, pruned=False, budget=(3600, 360, 640, 84, 60),
    )
    return {**base, **values, 'habit': habit}


def variants(base, *changes):
    out = []
    for change in changes:
        habit = {**base['habit'], **{k: v for k, v in change.items() if k in HABIT}}
        out.append({**base, **{k: v for k, v in change.items() if k not in HABIT}, 'habit': habit})
    return out


LINDEN = tree(
    'linden', height=13, clear=2.6, radius=4.0, trunk=0.19, shape='egg', masses=28, mass=0.38, flat=0.85,
    leader=0.86, fork=0.75, limb_cost=1.7, cards=6000, leaf_size=0.86,
)
CHESTNUT = tree(
    'chestnut', height=14, clear=2.3, radius=5.0, trunk=0.30, shape='tall', masses=34, mass=0.38, flat=0.85,
    leader=0.7, fork=0.9, reach=0.5, cards=6100, bark_tint=0.46, leaf_size=1.14, leaf_out=0.9, leaf_lift=-0.35, face_up=1.0, face_free=0.3,
)
MAPLE = tree(
    'maple', height=13, clear=2.4, radius=4.6, trunk=0.21, shape='ball', masses=28, mass=0.38, flat=0.85,
    leader=0.65, fork=0.7, cards=5400, leaf_size=0.86,
)
OAK = tree(
    'oak', height=16, clear=3.0, radius=6.2, trunk=0.42, shape='wide', masses=36, mass=0.31, flat=0.68,
    leader=0.62, fork=1.05, wiggle=0.08, lift=0.1, cards=6150, leaf_size=0.99, bark_tint=0.45, flare=1.0,
)
BIRCH = tree(
    'birch', 'birch', height=14, clear=3.6, radius=2.6, trunk=0.13, shape='slim', masses=20, mass=0.36, flat=1.05,
    leader=0.95, fork=0.62, limb_cost=1.7, reach=0.1, lift=0.4, cards=1500, flare=0.4, bow=0.14,
    strands=1100, strand=(0.7, 2.2), strand_size=1.0, strand_metres=1.03, strand_end=2.2,
)
POPLAR = tree(
    'poplar', height=22, clear=1.0, radius=2.25, trunk=0.32, shape='column', masses=42, mass=0.52, flat=2.2,
    leader=0.95, fork=0.25, limb_cost=1.7, rise=0.6, lift=0.8, reach=1.4, turn_up=0.4, leaf_lift=0.5, face_up=0.2, cards=6150, leaf_size=1.12, bow=0.06,
)
WILLOW = tree(
    'willow', height=11, clear=2.6, radius=4.6, trunk=0.32, shape='dome', masses=20, mass=0.30, flat=0.7,
    leader=0.45, fork=0.75, lift=0.4, reach=0.1, wiggle=0.10, cards=500, bark_tint=0.47, flare=0.9,
    strands=2300, strand=(1.6, 5.0), strand_size=1.0, strand_metres=1.18, strand_end=0.9,
)
PINE = tree(
    'pine', 'pine', height=19, clear=9.0, radius=4.0, trunk=0.21, shape='umbrella', masses=26, mass=0.42, flat=0.36,
    leader=0.93, fork=1.25, limb_cost=1.7, lift=0.15, reach=0.25, cards=6000, leaf_size=1.15, flare=0.35, leaf_lift=0.5, bow=0.12,
)
FRUIT = tree(
    'fruit', height=4.4, clear=1.0, radius=2.2, trunk=0.10, shape='wide', masses=18, mass=0.42, flat=0.8,
    leader=0.45, fork=0.8, step=0.3, wiggle=0.12, twig_step=0.2, twig_area=0.45, cards=4300, leaf_size=0.62, bark_tint=0.46, flare=0.4,
)
ALDER = tree(
    'fruit', 'birch_old', height=14, clear=2.8, radius=2.9, trunk=0.15, shape='egg', masses=38, mass=0.40, flat=0.8,
    leader=0.95, fork=1.0, limb_cost=1.7, cards=6000, leaf_size=1.05, bark_tint=0.43, leaf_tint=-0.12,
)
LOCUST = tree(
    'locust', height=14, clear=3.0, radius=4.5, trunk=0.22, shape='ball', masses=40, mass=0.34, flat=0.74,
    leader=0.6, fork=0.65, wiggle=0.12, cards=6100, leaf_size=1.16, bark_tint=0.42,
)
WALNUT = tree(
    'walnut', height=10, clear=2.0, radius=4.3, trunk=0.21, shape='ball', masses=20, mass=0.35, flat=0.8,
    leader=0.5, fork=0.85, cards=4400, leaf_size=0.9, bark_tint=0.57,
)
LILAC = tree(
    'lilac', height=3.4, clear=0.3, radius=1.5, trunk=0.035, shape='ball', masses=20, mass=0.46, flat=0.9, stems=7,
    leader=0.6, fork=0.5, step=0.25, twig_step=0.18, twig_area=0.35, cards=3900, leaf_size=0.64, leaf_out=0.7, leaf_lift=0.15, flare=0,
)
SHRUB = tree(
    'fruit', height=1.9, clear=0.1, radius=1.15, trunk=0.02, shape='dome', masses=18, mass=0.46, flat=0.9, stems=8,
    leader=0.6, fork=0.5, step=0.2, twig_step=0.16, twig_area=0.25, leaf_size=0.5, cards=3600, leaf_out=0.8, leaf_lift=0.25, flare=0,
)
WILLOW_BUSH = tree(
    'willow', height=4.2, clear=0.3, radius=2.5, trunk=0.05, shape='dome', masses=15, mass=0.36, flat=0.9, stems=8,
    leader=0.6, fork=0.5, step=0.3, twig_step=0.22, twig_area=0.5, cards=2800, leaf_size=0.85, flare=0, leaf_lift=0.35,
    strands=250, strand=(0.6, 1.2), strand_size=0.8, strand_metres=1.18, strand_end=0.5,
)
SPRUCE = tree('spruce', 'pine', engine='spruce', height=15, clear=0.9, radius=3.3, trunk=0.18, cards=5600, flare=0.4, bark_tint=0.46)
THUJA = tree('thuja', 'pine', engine='thuja', height=4.2, clear=0.05, radius=0.62, trunk=0.05, cards=2700, leaf_size=0.82, flare=0)

WHITE = 1.3  # lime wash up to here
# In the order of src/render/forest/species.ts. Each entry: name, variants or the number to borrow from.
SPECIES = [
    ('spruce', variants(SPRUCE, {}, dict(height=12, radius=2.9), dict(height=17, radius=3.5, clear=2.2, whitewash=WHITE))),
    ('oak', variants(OAK, {}, dict(height=14, radius=5.4), dict(height=17, radius=5.6, clear=4.5, whitewash=WHITE))),
    ('birch', variants(BIRCH, {}, dict(height=12, radius=2.3), dict(height=16, clear=5.0, whitewash=0.9))),
    ('linden', variants(
        LINDEN, {}, dict(height=11, radius=3.6, whitewash=WHITE), dict(height=14.5, radius=4.4, clear=3.2),
        dict(engine='pollard', height=5.6, clear=2.4, radius=1.5, whitewash=WHITE, pruned=True, cards=2400),
        dict(height=8.2, clear=1.9, radius=2.9, masses=24, mass=0.42, whitewash=WHITE, pruned=True, shape='egg', cards=5800, leaf_size=0.76),
    )),
    ('poplar', variants(
        POPLAR, {}, dict(height=18, radius=1.8),
        dict(engine='pollard', height=9.0, clear=5.0, radius=1.6, whitewash=WHITE, pruned=True, cards=2800, trunk=0.26),
    )),
    ('willow', variants(WILLOW, {}, dict(height=9, radius=3.9, strands=1900))),
    ('pine', variants(PINE, {}, dict(height=14, clear=4.0, radius=4.4, trunk=0.24, shape='dome', leader=0.75), dict(height=21, clear=11.0, radius=4.2))),
    ('chestnut', variants(CHESTNUT, {}, dict(height=11.5, radius=4.6, shape='ball', whitewash=WHITE), dict(height=15.5, radius=5.0, clear=3.2))),
    ('maple', variants(MAPLE, {}, dict(height=11, radius=3.8, whitewash=WHITE), dict(height=15, radius=4.8))),
    ('fruit', variants(
        FRUIT, dict(stems=1, whitewash=0.8), dict(height=5.2, radius=2.2, stems=3, trunk=0.075, shape='vase'),
        dict(height=3.4, radius=1.7, whitewash=0.7, cards=3200), dict(height=6.0, clear=1.5, radius=2.0, shape='egg', leader=0.8, cards=4600),
    )),
    ('alder', variants(ALDER, {}, dict(height=11, stems=3, trunk=0.10, radius=2.9))),
    ('locust', variants(LOCUST, {}, dict(height=11.5, radius=3.7, clear=2.6, whitewash=WHITE))),
    ('blue spruce', variants({**SPRUCE, 'kind': 'spruce_blue'}, dict(height=9, radius=2.4, clear=0.4, cards=4800), dict(height=12, radius=2.8, clear=0.6))),
    ('thuja', variants(THUJA, {}, dict(height=3.0, radius=0.5, cards=2000))),
    ('lilac', variants(LILAC, {}, dict(height=2.6, radius=1.4))),
    ('shrub', variants(SHRUB, {}, dict(kind='lilac', height=1.5, radius=1.0), dict(height=2.3, radius=1.2))),
    ('walnut', variants(WALNUT, {}, dict(height=8, radius=3.6, whitewash=WHITE))),
    ('willow bush', variants(WILLOW_BUSH, {}, dict(height=3.3, radius=2.1))),
]


def outline(spec, t):
    xs, ys = zip(*OUTLINE[spec['shape']])
    return np.interp(t, xs, ys)
