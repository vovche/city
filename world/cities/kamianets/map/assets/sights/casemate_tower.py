"""The Casemate tower (tower of the guardhouse) behind the Armenian Market: a stone rotunda with a guardroom of 1783.

Plan: OpenStreetMap way 193661531. Its round side is a circle 13 m across, its straight sides are the guardroom
towards the drive (north-east) and a wall tangent to the rotunda (south-east). On photographs: walls of split
limestone with a course under a timber eave, three arched niches and two walled-up arches on the drive, the slab with
the year 1783 beside a dark plate, a swept shingle cone with eyebrow windows, a stone drum with a brick lantern
and a vane on top of it, a hipped roof, swept as well, with a stepped chimney and a boarded dormer, a saddle between the two roofs
with metal valleys, small barred windows in deep reveals and loopholes round the rotunda.

The casemate curtain with a round tower by the river, often filed under the same name, is part of ruska-gate.
Heights are scaled from the photographs (about 0.4 m); the text of the plate is left out.

`guess`: the north-west wall, the door in the south-east wall (hidden by leaves on the photograph), the second
eyebrow being the same as the first, the depth of the guardroom.
"""
import math

from casemate_tower_parts import (CU, CV, EAVE, OLD, OUT, PALE, R, REAR, ROOF, SHINGLE, SIDES, STONE, TIMBER, at, chimney,
                                  dormer, eyebrow, lantern, roofs, year)
from ruska_gate_parts import stones
from sight_kit import DOWN, Frame, Hole, Sight

OAK, GLASS, BARS, DARK = 'door_oak__4d3f31', 'glass__20282e', 'metal_painted__26262a', 'plain__15130f'
SHADE = 'stone_rubble__6a6355'                                # the niches from afar
P, Q, BEND = (0, 0), (11.86, 0), (12.84, 5.39)               # east and north corners, bend of the north-west wall


def arc(radius, count=20):
    """Half circle of the rotunda from the north-west round to the south-east, in plan coordinates."""
    return [(CU + radius * math.cos(math.pi * k / count), CV + radius * math.sin(math.pi * k / count))
            for k in range(count + 1)]


def frame(p, q):
    return Frame(at(*p), at(*q))


def drive_wall(m, low):
    """The front of the guardroom: niches, two walled-up arches, the year."""
    f = frame(P, Q)
    h, ground = f.length / 2, EAVE - 3.9
    niches = [Hole(s - h, ground + 0.15, 0.95, 1.75, 0.25, back=STONE if m.full else SHADE, deep=0.42)
              for s in (3.35, 5.75, 8.15)]
    f.wall(m, STONE, -h, h, low, EAVE, 0, niches)
    for hole in niches:
        stones(m, f, hole, 0.34, PALE)
    if not m.full:
        return
    stones(m, f, Hole(1.15 - h, ground + 0.3, 1.35, 2.08, 0.3), 0.5, PALE)
    stones(m, f, Hole(10.1 - h, ground + 0.15, 1.1, 1.65, 0.28), 0.4, PALE)
    year(m, f, 5.1 - h, EAVE - 1.2)


def rotunda(m, low):
    """Every sixth of the narrow sides has a window in a deep reveal, a loophole in the middle between two."""
    points, centre = arc(R), at(CU, CV)
    for k, (p, q) in enumerate(zip(points, points[1:])):
        f = frame(p, q)
        holes = []
        if m.full and k % 6 == 0:
            holes = [Hole(0, EAVE - 2.35, 0.82, 1.25, 0.22, back=STONE, deep=0.45)]
        elif m.full and k % 6 == 3:
            holes = [Hole(0, EAVE - 2.1, 0.34, 0.3, deep=0.5)]
        m.panel(STONE, f.a, f.b, low, EAVE, holes, u0=(k + 0.5) * f.length, axis=centre)
        if holes and k % 6 == 0:
            y = EAVE - 2.3
            f.block(m, TIMBER, -0.31, 0.31, y, y + 0.92, -0.44, -0.38)
            f.block(m, GLASS, -0.25, 0.25, y + 0.06, y + 0.86, -0.4, -0.365)
            for s in (-0.13, 0, 0.13):
                m.beam(BARS, f.p(s, y, -0.3), f.p(s, y + 1.0, -0.3), 0.025)
    if not m.full:                                          # the four windows as dark spots
        for a in (0.08, 1.02, 1.96, 2.9):
            c, s = math.cos(a), math.sin(a)
            p, q = ((CU + 6.53 * c + w * s, CV + 6.53 * s - w * c) for w in (0.3, -0.3))
            frame(p, q).block(m, DARK, -0.3, 0.3, EAVE - 2.3, EAVE - 1.3, -0.3, 0)


def walls(m, grade):
    outline = [P, Q, BEND, *arc(R)]
    low = min(grade(*at(*p)) for p in outline) - 1.0
    drive_wall(m, low)
    for p, q in ((Q, BEND), (BEND, (CU + R, CV))):
        frame(p, q).wall(m, STONE, -math.dist(p, q) / 2, math.dist(p, q) / 2, low, EAVE)
    f = frame((0, CV), P)
    s = CV / 2 - 5.3
    foot = max(grade(*f.at(s + d, 0.3)) for d in (-0.5, 0.5))
    door = Hole(s, foot + 0.05, 1.05, min(2.0, EAVE - 0.9 - foot), 0.2, back=OAK, deep=0.35)
    f.wall(m, STONE, -CV / 2, CV / 2, low, EAVE, 0, [door])
    stones(m, f, door, 0.38, PALE)
    rotunda(m, low)
    for p, q in zip(outline, outline[1:] + outline[:1]):
        g = frame(p, q)
        half = g.length / 2
        m.solid(g.at(-half, -0.3), g.at(half, -0.3), 0.3, low, EAVE + 1)
    if m.full:
        course(m, EAVE - 0.5, EAVE - 0.36, 0.0, 0.08)
        course(m, EAVE - 0.36, EAVE - 0.03, 0.08, 0.15)


def course(m, y0, y1, inner, outer):
    """A course of stones round the building under the eave, `outer` metres proud of the wall."""
    plan = lambda o: [at(*p) for p in ((-o, -o), (Q[0] + o, -o), (BEND[0] + o, BEND[1]), *arc(R + o))]
    a, b = plan(inner), plan(outer)
    for k in range(len(a)):
        j = (k + 1) % len(a)
        m.panel(STONE, b[k], b[j], y0, y1)
        m.face(STONE, [(x, y0, z) for x, z in (a[k], a[j], b[j], b[k])], DOWN)


def eaves(m):
    """Boards under the overhang and a fascia all round, weathered on the rotunda; the shingles stand 3 cm over it."""
    def edge(d):
        side, front = SIDES[0] + d, d - OUT
        return [(side, front), (12.3 - d, front), (SIDES[1] - d, REAR), *arc(R + OUT - d), (side, REAR)]

    inner, outer = edge(0.03), edge(0)
    m.lid(TIMBER, [at(*p) for p in (*inner[:3], inner[-1])], EAVE - 0.03, DOWN)
    m.lid(OLD, [at(*p) for p in inner[2:]], EAVE - 0.03, DOWN)
    for k, p in enumerate(outer):
        j = (k + 1) % len(outer)
        f, g = frame(inner[k], inner[j]), frame(p, outer[j])
        f.wall(m, TIMBER if k in (0, 1, len(outer) - 1) else OLD, -f.length / 2, f.length / 2, EAVE - 0.03, ROOF - 0.05)
        g.wall(m, SHINGLE, -g.length / 2, g.length / 2, ROOF - 0.05, ROOF)
        low = [at(*q) for q in (p, outer[j], inner[j], inner[k])]
        m.face(SHINGLE, [(x, ROOF - 0.05, z) for x, z in low], DOWN)


def build(m, grade):
    walls(m, grade)
    eaves(m)
    roofs(m)
    for side in (-1, 1):
        eyebrow(m, side)
    dormer(m)
    chimney(m)
    lantern(m)


SIGHTS = {'casemate-tower': Sight('Казематна башта (башта гауптвахти)', 193661531, build, replaces=(193661531,), reach=30)}
