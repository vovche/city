"""python check_levels.py <work>: do the levels of every tree match at their switches?

The solver in levels.py fits four sides, so its own ratios always look good. This looks from the four sides
between them, through the pixels of the game, and prints the change of cover and light at both switches.
"""

import glob
import json
import os
import sys
from multiprocessing import Pool

import numpy as np

from build import load_level
from judge import Atlas, draw
from levels import EYE_HEIGHT, PIXELS_PER_RADIAN, SIDES
from species import SPECIES

FIRST_SIDE = 0.4 + np.pi / 4  # rad, levels.py starts at 0.4
LUMINANCE = np.array([0.2126, 0.7152, 0.0722])
ALLOWED = 0.05
PROCESSES = 7


def look(work, atlas, species, variant, level, facts, distance):
    """Pixels covered and mean light of one level, all sides together."""
    height = facts['height']
    wide = max(height, facts['crown'] * 2.2) * 1.15
    pixels = max(int(wide * PIXELS_PER_RADIAN / distance), 24)
    fov = 2 * np.degrees(np.arctan(wide / 2 / distance))
    mesh = load_level(work, species, variant, level)
    cover = light = 0.0
    for side in range(SIDES):
        turn = FIRST_SIDE + side * 2 * np.pi / SIDES
        eye = (distance * np.sin(turn), EYE_HEIGHT, distance * np.cos(turn))
        image, mask, _ = draw(
            mesh, atlas, eye, (0, height * 0.5, 0), fov, (pixels, pixels), ground=False, black=True, smooth=1
        )
        cover += mask.sum()
        light += (np.asarray(image).reshape(-1, 3) @ LUMINANCE).sum()
    return cover, light / max(cover, 1e-9)


def measure(job):
    work, path = job
    species, variant = map(int, os.path.basename(path)[:-5].split('-'))
    with open(path, encoding='utf8') as file:
        facts = json.load(file)
    atlas, changes = Atlas(work), []
    for step in (0, 1):
        fine, coarse = (look(work, atlas, species, variant, step + k, facts, facts['reach'][step]) for k in (0, 1))
        changes += [coarse[0] / fine[0] - 1, coarse[1] / fine[1] - 1]
    return f'{SPECIES[species][0]:12} {species}.{variant}', changes


if __name__ == '__main__':
    folder = sys.argv[1]
    jobs = [(folder, path) for path in sorted(glob.glob(f'{folder}/raw/*.json'))]
    rows = []
    with Pool(PROCESSES) as pool:
        for name, changes in pool.imap(measure, jobs):
            rows.append(changes)
            print(name, 'near>middle cover %+.3f light %+.3f  middle>low cover %+.3f light %+.3f' % tuple(changes))
    rows = np.abs(rows)
    print(len(rows), 'trees, worst', rows.max(0).round(3), 'mean', rows.mean(0).round(3))
    print('over', ALLOWED, (rows > ALLOWED).sum(0))
