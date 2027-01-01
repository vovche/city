"""The back of Shevchenka street 18, seen on no photograph (guess): sides to the yard, the low annex, the roofs."""
from shevchenka_18_parts import BROWN, IRON, LEDGE, WHITE, Wall, door, hips, iron_balcony, moulding, pipe, window
from shevchenka_18_walls import (BASE, DEEP, EAVE, FLOORS, HIGH, LONG, MID, OVER, PINK, PITCH, SILLS, SLATE, STONE,
                                 STRING, WEST, YARD, foot, storeys, style)
from shevchenka_18_worn import patch


def yard(m, plan, grade):
    """The sides to the yard (guess): the same storeys, doors of the stairs, a few iron balconies."""
    rows = (((YARD, LONG), (YARD, 40.67), (2.2, 5.6, 9.2, 12.6), (), (1, 1)),
            ((YARD, 40.67), (DEEP, 40.67), (), (), (1, -1)),
            ((DEEP, 40.67), (DEEP, 13.01), (2.4, 5.6, 8.8, 12.0, 15.2, 18.4, 21.6, 24.8), (8.8, 21.6), (-1, -1)),
            ((DEEP, 13.01), (MID, 13.01), (2.6, 5.8, 9.0), (5.8,), (-1, -1)),
            ((MID, 13.01), (MID, 14.45), (), (), (-1, 1)),
            ((MID, 14.45), (WEST, 14.45), (2.0, 5.4, 8.8, 12.0), (8.8,), (1, 1)),
            ((WEST, 14.45), (WEST, 0), (2.6, 11.4), (), (1, 1)))
    for a, b, axes, doors, turn in rows:
        w = plan.wall(a, b)
        storeys(m, w, axes, PINK, turn, worn=.2, skip={(0, s) for s in axes}, half=.62, first=1)
        cuts = [0, *(q for s in doors for q in (s - .85, s + .85)), w.length]
        for k, (s0, s1) in enumerate(zip(cuts, cuts[1:])):
            if k % 2:
                stair_door(m, w, (s0 + s1) / 2, grade)
                continue
            w.face(m, PINK, s0, s1, FLOORS[0], FLOORS[1],
                   [window(m, w, s, .62, SILLS[0], SILLS[0] + HIGH, style(0, s), bar=.66 * (style(0, s) == BROWN))
                                                         for s in axes if s0 < s < s1])
            foot(m, w, s0, s1)
            moulding(m, w, STONE, STRING, s0, s1, (0 if s0 else turn[0], turn[1] if s1 == w.length else 0))
        for s in [s for s in axes if s in (2.4, 15.2, 2.6, 12.0) and w.length > 11]:
            iron_balcony(m, w, s - 1.0, s + 1.0, 96.5, paint=IRON, step=.2)
        if w.length > 11:
            pipe(m, w, .5, EAVE, grade(*w.at(.5, .3)))


def stair_door(m, w, s, grade):
    """A door of the stairs that breaks through the string course, under a small roof."""
    low = grade(*w.at(s, .6)) + .14
    w.face(m, PINK, s - .85, s + .85, BASE, FLOORS[1], [door(m, w, s, .6, low, low + 2.4, light=.35)])
    w.block(m, LEDGE, s - .9, s + .9, BASE, low - .01, 0, 1.0)
    w.block(m, 'roof_tin__6d7274', s - .95, s + .95, low + 2.6, low + 2.67, -.02, 1.0)


def annex(m, plan, grade):
    """The low western part with its notches (outline from the map, height and openings guessed)."""
    ring = ((WEST, 8.07), (43.71, 8.07), (43.71, 9.07), (47.03, 9.07), (47.03, 8.25), (47.89, 8.25), (47.89, 5.28),
            (49.04, 5.28),
            (49.04, 1.11), (48.25, 1.11), (48.25, 0), (WEST, 0))
    coat, top = 'plaster_worn__cbb9a0', 94.0
    for a, b in zip(ring, ring[1:]):
        w = plan.wall(a, b)
        long, holes = w.length, []
        if long > 8:
            low = grade(*w.at(4.4, .6)) + .1
            holes = [window(m, w, s, .95, 91.0, 92.9, WHITE, bar=.7)
                     for s in (1.6, 7.2)] + [door(m, w, 4.4, .6, low, low + 2.5, light=.4)]
            w.block(m, LEDGE, 3.5, 5.3, BASE, low - .01, 0, 1.1)
        elif long > 2.5:
            holes = [window(m, w, long / 2, .7, 91.2, 92.9, WHITE)]
        w.face(m, coat, 0, long, BASE, top, holes)
        w.block(m, STONE, -.08, long + .08, top, top + .14, -.3, .1)
        w.solid(m, BASE, top)
    m.lid('roof_tin__7f8486', [plan(*p) for p in ring], top + .02)


def stack(m, plan, u, v, along, wide, y0, y1, slim=False):
    """A plastered chimney with a brick neck; `slim`: a plain peeling shaft, bricks bare in places."""
    c = plan(u, v)
    if not slim:
        m.box('plaster_worn__a39a8c', c, along, wide / 2, .28, y0, y1 - .35)
        m.box('brick_old__9a6a55', c, along, wide / 2 - .03, .25, y1 - .35, y1 - .16)
        m.box('plaster_worn__8f877b', c, along, wide / 2 + .07, .35, y1 - .16, y1, bottom=True)
        return
    m.box('plaster_worn__b9aea0', c, along, wide / 2, .28, y0, y1)
    n = (-along[1], along[0])
    for side, half in (((n, .28), wide / 2), ((tuple(-k for k in n), .28), wide / 2), ((along, wide / 2), .28),
                       ((tuple(-k for k in along), wide / 2), .28)) if m.full else ():
        q, far = side
        a, b = ((c[0] + q[0] * far + q[1] * t, c[1] + q[1] * far - q[0] * t) for t in (-half, half))
        w = Wall(a, b)
        patch(m, w, 'brick_old__9a5f4a', .02, w.length - .02, y0 + 1.0, y0 + 2.1, u + far, .02, .14)
        patch(m, w, 'plaster_worn__8f857a', .02, w.length - .02, y1 - .9, y1 - .02, u + v, .02, .14)


def roof(m, plan):
    """Hipped slate roofs, dark eaves, chimneys of 01 and 02, the dormer of 00 and 01."""
    e = OVER
    boxes = [(-e, DEEP + e, -e, LONG + e), (-e, YARD + e, 40.67 - e, LONG + e), (-e, WEST + e, -e, 13.01 + e),
             (MID - e, WEST + e, -e, 14.45 + e)]
    hips(m, SLATE, plan, boxes, EAVE, PITCH)
    for u, v, along, wide, top in ((3.3, 8.1, plan.n, .72, 107.8), (3.6, 33.0, plan.n, 1.3, 107.3),
                                   (4.3, 36.4, plan.n, .8, 107.1),
                                   (8.6, 52.0, plan.w, .8, 107.75), (10.0, 51.6, plan.w, 1.4, 107.55),
                                   (20.0, 5.2, plan.w, 1.2, 107.4),
                                   (32.0, 5.2, plan.w, 1.2, 107.4), (10.6, 22.0, plan.n, 1.2, 107.3)):
        stack(m, plan, u, v, along, wide, 104.6, top, top > 107.5)
    dormer = plan.wall((1.5, 24.0), (1.5, 26.1))
    dark = 'plain__2a2522'
    dormer.block(m, 'wood_raw__4f4238', 0, 2.1, 104.6, 105.85, -2.6, 0)
    if m.full:
        dormer.block(m, dark, .25, 1.85, 105.0, 105.7, -.1, .02)
    lift = [dormer.p(s, y, o) for s, y, o in ((-.2, 105.84, .25), (2.3, 105.84, .25), (2.3, 106.3, -3.4),
                                              (-.2, 106.3, -3.4))]
    m.face('roof_tin__57534f', lift, (0, 1, 0))
    m.face('roof_tin__57534f', [(x, y - .04, z) for x, y, z in lift], (0, -1, 0))
