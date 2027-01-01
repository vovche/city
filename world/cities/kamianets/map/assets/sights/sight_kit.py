"""What the sights share: outlines from the map, heights of the ground, and the kits of the castle and
the Old Town (Mesh, Hole, Frame, turned bodies, statues, lanterns, roofs and houses).

Map metres throughout: x east, y up, z SOUTH. A module of a sight holds SIGHTS = {id: Sight(...)}.
"""
import json
import math
import sys
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Callable

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / 'old-town'), str(HERE.parent / 'old-castle')]

from town_kit import (DOWN, UP, Frame, Hole, Mesh, annulus, ball, balustrade, circle, cross, lantern,  # noqa: E402,F401
                      lathe, ring, statue, triangulate, vase)
from castle_glb import glb  # noqa: E402,F401
import old_houses  # noqa: E402,F401
import old_roofs  # noqa: E402,F401

OSM = HERE.parents[1] / 'inputs/osm.json'
LAT0, LON0 = 48.6765, 26.57424
SCALE = 111320 * math.cos(math.radians(LAT0))
STOUT_M = .52            # the game passes over every solid narrower than half a metre


@dataclass
class Sight:
    """`way`: the OpenStreetMap way it stands on; `replaces`: ways whose simple shapes the generator
    leaves out (the building itself is one of them); `reach`: metres of ground kept round the way."""
    name: str
    way: int
    build: Callable
    replaces: tuple = ()
    reach: float = 40.0


@lru_cache(1)
def ways():
    elements = json.loads(OSM.read_text(encoding='utf-8'))['elements']
    return {e['id']: e for e in elements if e['type'] == 'way' and e.get('geometry')}


def outline(way):
    """Points (x, z) of a way (© OpenStreetMap contributors, ODbL); a ring without its last point."""
    pts = [(round((p['lon'] - LON0) * SCALE, 2), round((LAT0 - p['lat']) * 110574, 2)) for p in ways()[way]['geometry']]
    return pts[:-1] if len(pts) > 3 and pts[0] == pts[-1] else pts


def walls(way):
    """The outline turned so that Frame(a, b) of each side looks outwards."""
    return old_roofs.outward(outline(way))


class Ground:
    """Height of the terrain, bilinear: ground(x, z)."""

    def __init__(self, path):
        self.g = json.loads(Path(path).read_text(encoding='utf-8'))

    def __call__(self, x, z):
        g, r = self.g, self.g['rows']
        fx, fz = (x - g['x0']) / g['step'], (z - g['z0']) / g['step']
        i, j = min(max(int(fx), 0), len(r[0]) - 2), min(max(int(fz), 0), len(r) - 2)
        a, b = fx - i, fz - j
        return (r[j][i] * (1 - a) + r[j][i + 1] * a) * (1 - b) + (r[j + 1][i] * (1 - a) + r[j + 1][i + 1] * a) * b


def flight(m, mat, a, b, half, y0, y1, rise=0.16, grade=None):
    """Stairs from (x, z) a at height y0 up to b at y1, with treads, sides and a deck to walk on."""
    f = Frame(a, b)
    count = max(1, round(abs(y1 - y0) / rise)) if m.full else max(1, round(abs(y1 - y0) / 0.8))
    for k in range(count):
        s0, s1 = (-f.length / 2 + f.length * q / count for q in (k, k + 1))
        top = y0 + (y1 - y0) * (k + 1) / count if y1 > y0 else y0 + (y1 - y0) * k / count
        foot = min(y0, y1, *((grade(*f.at(s)) for s in (s0, s1)) if grade else ())) - 0.5
        f.block(m, mat, s0, s1, max(foot, top - 1.2) if not grade else foot, top, -half, half)
    m.deck(half, (*a, y0), (*b, y1))


def bench(m, c, y, along, length=1.8, seat='wood_planks__7a5a3c', legs='metal_painted__26282a', back=True):
    """A park bench: slats on two iron legs; `along` is the unit direction of its length."""
    n = (-along[1], along[0])
    at = lambda s, o: (c[0] + along[0] * s + n[0] * o, c[1] + along[1] * s + n[1] * o)
    if not m.full:
        m.box(seat, c, along, length / 2, .25, y + .36, y + .46, bottom=True)
        return
    for s in (-length * .36, length * .36):
        m.box(legs, at(s, 0), along, .03, .24, y - .1, y + .4)
        if back:
            m.beam(legs, (*at(s, -.22)[:1], y + .4, at(s, -.22)[1]), (*at(s, -.34)[:1], y + .9, at(s, -.34)[1]), .05)
    for o in (-.18, -.03, .12):
        m.box(seat, at(0, o + .03), along, length / 2, .06, y + .4, y + .44, bottom=True)
    for h, o in ((.62, -.27), (.8, -.32)) if back else ():
        m.box(seat, at(0, o), along, length / 2, .02, y + h - .06, y + h + .06, bottom=True)


def stout(solids, decks):
    """The solids thick enough for the game, which passes over any narrower than half a metre. A thin one grows to both
    sides, a guard at the edge of a deck only away from the deck, so that the way keeps its width."""
    lanes = [(d[0], d[k:k + 3], d[k + 3:k + 6]) for d in decks for k in range(1, len(d) - 3, 3)]
    out = []
    for row in solids:
        p = [list(row[k:k + 2]) for k in (0, 2, 4, 6)]
        for near, far in (((0, 3), (1, 2)), ((0, 1), (3, 2))):
            wide = math.dist(p[near[0]], p[far[0]])
            if wide >= STOUT_M - .01:
                continue
            u = [(p[far[0]][k] - p[near[0]][k]) / wide for k in (0, 1)]
            share = beside(p, u, row[8:10], lanes)
            for ends, step in ((near, -(STOUT_M - wide) * share), (far, (STOUT_M - wide) * (1 - share))):
                for j in ends:
                    p[j] = [p[j][k] + u[k] * step for k in (0, 1)]
        out.append([round(v, 2) for q in p for v in q] + list(row[8:]))
    return out


def beside(p, u, heights, lanes):
    """How much of its growth against `u` a thin solid takes: all or nothing beside a deck, else a half."""
    c = [sum(q[k] for q in p) / 4 for k in (0, 1)]
    away = []
    for half, a, b in lanes:
        run = [b[k] - a[k] for k in (0, 1)]
        long = math.hypot(*run)
        if long < .1:
            continue
        t = ((c[0] - a[0]) * run[0] + (c[1] - a[1]) * run[1]) / long ** 2
        y = a[2] + (b[2] - a[2]) * min(max(t, 0), 1)
        off = [c[k] - a[k] - run[k] * t for k in (0, 1)]
        side = off[0] * u[0] + off[1] * u[1]
        if -.05 < t < 1.05 and half * .6 < abs(side) < half + .4 and abs(side) > .9 * math.hypot(*off) \
                and heights[0] < y + 1.5 and heights[1] > y + .3:
            away.append(side > 0)
    return .5 if not away or any(away) and not all(away) else 0 if away[0] else 1


def shade(mat, by):
    """The flat colour `mat` made lighter or darker."""
    name, colour = mat.split('__')
    return f'{name}__' + ''.join(f'{min(255, round(int(colour[k:k + 2], 16) * by)):02x}' for k in (0, 2, 4))


def bush(m, c, height):
    """A bush of the game itself, 1.3 to 4 m high: the generator plants it on the terrain (site.json)."""
    if m.full:
        m.bushes.append([round(c[0], 2), round(c[1], 2), round(max(height, 1.3), 2)])


def keep_clear(m, grade, ring):
    """A sheet under the ground: build.py lists floors for the generator, which plants no tree or bush of its own over them."""
    if m.full:
        centre = tuple(sum(p[k] for p in ring) / len(ring) for k in (0, 1))
        m.lid('floor_stone_plinth__6f6c62', ring, min(grade(*p) for p in (*ring, centre)) - .6)


def sprout(m, mat, c, y, radius, height, blades=5, turn=0.0):
    """A small plant: broad blades that lean out of one root, seen from both sides."""
    for k in range(blades):
        a = turn + 2.4 * k
        reach, tall = radius * (.55 + .45 * (k * .618 % 1)), height * (1 - .3 * (k * .382 % 1))
        d, w = (math.cos(a), math.sin(a)), radius * .3
        pts = [(c[0] - d[0] * w * .3, y, c[1] - d[1] * w * .3),
               (c[0] + d[0] * reach * .45 - d[1] * w, y + tall * .6, c[1] + d[1] * reach * .45 + d[0] * w),
               (c[0] + d[0] * reach, y + tall, c[1] + d[1] * reach),
               (c[0] + d[0] * reach * .45 + d[1] * w, y + tall * .6, c[1] + d[1] * reach * .45 - d[0] * w)]
        for sign in (1, -1):
            m.face(mat, pts, (-d[0] * sign * tall, reach * sign, -d[1] * sign * tall))


def leaves(m, c, y, radius, height, mat='plain__4c6b34'):
    """A low bush or a heap of a flower bed: a dark heart under leafy twigs; from afar the heap alone."""
    if not m.full:
        lathe(m, mat, c, y, [(radius * .8, 0), (radius, height * .35), (radius * .8, height * .75), (.02, height)], 5)
        return
    lathe(m, shade(mat, .72), c, y, [(radius * .6, 0), (radius * .8, height * .35), (radius * .6, height * .7),
                                     (.02, height * .86)], 6)
    count = max(12, min(72, round(44 * radius * height + 12)))
    size = .11 + .13 * min(radius, height)
    for k in range(count):
        up, a = (k + .5) / count, 2.4 * k + c[0]
        r = radius * math.sqrt(max(0, 1 - (up * 1.25 - .32) ** 2)) * (.92 if up < .85 else .6)
        d, h = (math.cos(a), math.sin(a)), y + height * (.06 + .9 * up)
        root = (c[0] + d[0] * r * .72, h - size * .2, c[1] + d[1] * r * .72)
        long, rise = size * (1.1 + .5 * (k * .618 % 1)), .25 + .9 * up
        tip = (root[0] + d[0] * long * math.cos(rise), root[1] + long * math.sin(rise), root[2] + d[1] * long * math.cos(rise))
        middle, w = [(p + 2 * q) / 3 for p, q in zip(root, tip)], size * .42
        pts = [root, (middle[0] - d[1] * w, middle[1], middle[2] + d[0] * w), tip,
               (middle[0] + d[1] * w, middle[1], middle[2] - d[0] * w)]
        for sign in (1, -1):
            m.face(shade(mat, (1.1, 1.35, .95)[k % 3]), pts, (-d[0] * sign * math.sin(rise), sign * math.cos(rise),
                                                            -d[1] * sign * math.sin(rise)))
