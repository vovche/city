"""The former Jesuit college of Kamianets-Podilskyi, Tatarska 14a: a long bent house of two storeys over the canyon.

Photographs: jesuit/00 the yard side and the blind north gable from the north-east; jesuit/01 the inner corner with the
south wing from the garden; jesuit/02, 03 and gymnasium/12 (00 in part) the canyon side with its three buttresses and
the north gable. No photograph shows a third storey. The windows were measured with cameras fitted to these pictures on
the mapped outline: the same places come out of 02 and 12 within half a metre. Eaves stand 8.2-8.7 m over the yard.
Pale yellow plaster with white and grey scars, cream cornice, zinc gutter and pipes, hipped roof of corrugated slate.
The slate is pale to the north and the yard, dark to the canyon; grey sheet metal covers the south end (gymnasium/12).
The canyon side stands on a grass terrace held by a rubble wall over Kuznechna street (gymnasium/12, jesuit/03).
The map cuts the house into two ways (218450277 and 218450276); they are one building with one roof and are drawn here
together. guess: the depth of the terrace, the south side, the garden side of the south wing past its first windows,
whatever the bushes and the big tree hide of the canyon side (the first window and most of the ground floor), the
chimneys on the south wing.
Outlines © OpenStreetMap contributors, ODbL.
"""
from boys_gymnasium_kit import band, guard, offset, pipe
from jesuit_college_parts import (EAVE, WALL, Run, blob, buttress, cable, chips, dormer, gate, leaf, roof, scar, stacks,
                                  window)
from jesuit_college_site import garden, pole, terrace
from sight_kit import Frame, Sight, walls

WAY, SOUTH = 218450277, 218450276
CREAM, ZINC, STONE = 'plaster_worn__e3d9ae', 'metal_painted__8b9296', 'stone_rubble__9a968a'
GABLE, SCAR, MORTAR = 'plaster_worn__c0c0b4', 'plaster_worn__e4e1d6', 'plaster_worn__a3a198'
NICHE = 'plaster_worn__c3b678'
TOP, LOW = EAVE - 2.7, EAVE - 6.35                # window heads of the upper and of the ground floor
PLINTH = 50.7
# The scars between the cornice and the windows of the canyon side, as (metres from the north corner, height).
SCARS = (
    [(10.5, 57.3), (11.0, 57.45), (11.6, 57.12), (13.1, 57.1), (13.3, 57.5), (13.9, 57.7), (13.7, 58.05), (13.9, 58.26),
     (12.9, 58.28), (12.0, 58.22), (10.4, 58.28), (10.6, 57.9), (10.3, 57.6)],
    [(19.05, 56.3), (19.25, 56.0), (19.4, 56.4), (19.42, 57.1), (20.9, 57.14), (21.3, 57.4), (22.1, 57.32), (22.7, 57.45),
     (23.3, 57.25), (23.5, 57.5), (23.0, 57.75), (22.9, 58.05), (22.4, 58.2), (21.6, 58.28), (20.3, 58.24), (19.6, 58.1),
     (19.2, 57.7), (18.95, 57.0)],
    [(26.8, 57.7), (27.3, 57.5), (27.7, 57.0), (28.2, 56.8), (28.3, 57.3), (28.0, 57.75), (27.7, 58.1), (27.0, 58.15)],
    [(26.2, 56.7), (26.35, 56.2), (26.15, 55.8), (25.85, 55.4), (25.8, 54.9), (26.3, 54.7), (26.8, 54.95), (26.95, 55.5),
     (26.7, 55.95), (26.95, 56.25), (27.25, 56.65), (27.0, 57.0), (26.5, 57.05)])


def college(m, grade):
    p = corners()
    low = min(grade(*q) for q in p.values()) - 1.4
    canyon_side(m, grade, Run([p['nw'], p['wb'], p['w2'], p['sw']], low))
    yard_side(m, grade, Run([p['s1'], p['eb'], p['ne']], low))
    north_gable(m, grade, Run([p['ne'], p['nw']], low))
    south_wing(m, grade, p, low)
    ring = [p[k] for k in ('nw', 'wb', 'w2', 'sw', 'se', 's2', 's1', 'eb', 'ne')]
    cornice(m, ring)
    roof(m, p)
    stacks(m, p)
    dormer(m, Run([p['s1'], p['eb'], p['ne']], low), 28)
    guard(m, ring, low, EAVE)
    terrace(m, grade, p)
    garden(m, grade, p)


def corners():
    """The mapped corners of both ways by name: n, s, e, w, b where the long house bends, s1 the inner corner."""
    points = walls(WAY) + walls(SOUTH)
    near = {'nw': (-212.3, -160.1), 'ne': (-200.3, -155.5), 'eb': (-211.7, -125.2), 's1': (-216.6, -107.6),
            's2': (-211.3, -107.3), 'se': (-214.5, -87.2), 'sw': (-230.5, -90.5), 'w2': (-227.9, -110.2), 'wb': (-222.9, -130.2)}
    return {k: min(points, key=lambda p: (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2) for k, q in near.items()}


def canyon_side(m, grade, run):
    """West: fourteen windows upstairs, some in white frames, and three stone buttresses up to the cornice."""
    holes = [window(m, run, s, TOP + .5, 1.0, 1.4, framed, white=s in (32.5, 35.3)) for s, framed in
             ((3.9, 0), (8.2, 0), (12.6, 1), (15.2, 1), (20.2, 1), (22.8, 0), (29.0, 0), (32.5, 1), (35.3, 1), (42.7, 1),
              (49.7, 1), (56.3, 0), (62.8, 0), (68.2, 0))]
    holes += [window(m, run, s, LOW + .3, .95, 1.5, 0) for s in (12.6, 22.8, 32.7, 69.0)]
    holes += [window(m, run, 63.2, LOW + .3, .45, .5, 0), leaf(m, run, 57.0, 1.0, LOW, 2.55, SCAR)]
    run.wall(m, WALL, holes)
    run.plinth(m, STONE, PLINTH, [(56.4, 57.6)])
    for s, wide in ((38.0, 2.9), (46.0, 4.2), (52.7, 3.4)):
        buttress(m, run, s, wide)
    for ring in SCARS:
        scar(m, run, SCAR, ring)
    for k, (s, y, w, h) in enumerate(((34.9, 54.3, 1.4, .7), (41.4, 54.8, 2.4, 1.3), (28.4, 51.3, 2.4, .8),
                                      (70.8, 51.0, 2.6, .7))):
        blob(m, run, holes, s, y, w, h, MORTAR if k in (1, 2) else SCAR, k + 4)
    chips(m, run, holes, 154, SCAR, 3)
    cable(m, run, [(5, EAVE - 1.6), (9, EAVE - 1.3), (18, EAVE - 2.0), (25, EAVE - 2.1), (27.3, EAVE - 1.4), (30.6, EAVE - 2.4),
                   (33.8, EAVE - 1.9), (36.4, EAVE - 3.4)], 'plain__2b2b2a')
    cable(m, run, [(54.6, EAVE - 4.75), (72, EAVE - 4.75)], 'metal_painted__a9924a')
    for s in (.25, 71.9):
        pipe(m, *run.frame(s), grade(*run.at(s, .3)), EAVE)


def yard_side(m, grade, run):
    """East: twelve windows upstairs; doors, small windows and the arched gate below."""
    holes = [window(m, run, s, TOP, .95, 1.55, 0, 'plain__5d2c24') for s in (1.4, 6.1)]
    holes += [window(m, run, 10.1, TOP, 1.05, 1.6, 0, 'plain__5d2c24')]
    holes += [window(m, run, s, TOP + .05, 1.0, 1.75, 1) for s in (14.0, 17.0, 22.2, 27.9, 30.6, 35.8)]
    holes += [window(m, run, 38.6, TOP + .05, 1.0, 1.8, 0, 'plain__5d2c24'), blind(m, run, 44.0), blind(m, run, 48.3)]
    holes += [leaf(m, run, 1.5, .95, LOW + .15, 2.05), window(m, run, 6.0, LOW, 1.2, 1.65, 0, 'wood_raw__8f7750'),
              gate(m, run, 10.2, LOW - .15), window(m, run, 14.2, LOW, .9, 1.3, 0),
              window(m, run, 16.7, LOW, .85, 1.5, 1, white=True), leaf(m, run, 21.0, 1.25, LOW + .15, 2.15)]
    holes += [window(m, run, s, LOW - .5, .85, 1.0, 0) for s in (30.1, 43.6, 48.1)]
    run.wall(m, WALL, holes)
    run.plinth(m, STONE, PLINTH, [(1, 2), (8.95, 11.45), (20.35, 21.65)])
    for k, (s, y, w, h) in enumerate(((3.0, 54.0, 1.7, 1.9), (3.7, 51.7, 1.5, 1.3), (11.7, 52.1, 1.0, 1.2),
                                      (10.9, 57.0, 1.1, 1.1), (9.6, 53.6, 1.6, 1.0), (5.2, 53.6, 1.6, .7), (12.7, 55.6, 1.6, .9),
                                      (25.0, 52.3, 1.3, 1.6), (.35, 53, .5, 2.4))):
        blob(m, run, holes, s, y, w, h, MORTAR if k < 2 else SCAR, k + 9)
    chips(m, run, holes, 330, SCAR, 7, 26)
    cable(m, run, [(0, EAVE - 4.62), (20, EAVE - 4.62), (27, EAVE - 4.7), (33, EAVE - 4.62)], 'metal_painted__b58a35')
    cable(m, run, [(33, EAVE - 4.62), (37, EAVE - 4.66), (41, EAVE - 5.05), (46, EAVE - 4.95), (50.5, EAVE - 4.5)],
          'metal_painted__b58a35')
    for s in (.68, 11.9, 23.3, 36.8, 50.4):
        pipe(m, *run.frame(s), grade(*run.at(s, .3)), EAVE)


def blind(m, run, s):
    """The two windows beside the gable, closed with pale board."""
    return leaf(m, run, s, .95, EAVE - 2.65, 1.9, 'plaster_worn__cbc8c0', deep=.22)


def north_gable(m, grade, run):
    """A blank wall that has lost its yellow paint, with one window in its canyon half (jesuit/02)."""
    holes = [window(m, run, 8.0, TOP + .4, .95, 1.5, 0)]
    run.wall(m, GABLE, holes)
    run.plinth(m, STONE, PLINTH - .3)
    for k, (s, y, w, h) in enumerate(((2.8, 57.4, 2.2, 1.0), (6.2, 56.6, 1.5, 1.2), (5.4, 51.4, 4.2, .9), (2.4, 51.3, 2.3, 1.0),
                                      (10.8, 56.9, 1.9, 1.4), (11.2, 53.5, 1.3, 2.0), (.7, 55.9, .7, 1.2), (3.6, 54.0, .8, 1.3))):
        blob(m, run, holes, s, y, w, h, 'plaster_worn__b9ae74', k + 20)
    chips(m, run, holes, 154, 'plaster_worn__b9ae74', 11)
    pole(m, grade, run)


def south_wing(m, grade, p, low):
    """The wider south end: two windows, a blind niche and a door towards the garden (jesuit/01)."""
    north = Run([p['s2'], p['s1']], low)
    holes = [window(m, north, s, TOP + .1, .9, 1.55, 0, 'plain__7a3a22') for s in (2.1, 4.1)]
    holes += [leaf(m, north, 2.05, .95, LOW + .1, 1.3, NICHE, .1), leaf(m, north, 4.15, 1.15, LOW + .15, 2.05)]
    north.wall(m, WALL, holes)
    north.plinth(m, STONE, PLINTH, [(3.5, 4.8)])
    blob(m, north, holes, 1.9, 57.1, 1.1, .7, SCAR, 31)
    chips(m, north, holes, 57, SCAR, 13)
    cable(m, north, [(0, EAVE - 4.6), (north.length, EAVE - 4.62)], 'metal_painted__b58a35')
    pipe(m, *north.frame(.15), grade(*north.at(.15, .3)), EAVE)
    east = Run([p['se'], p['s2']], low)
    holes = [window(m, east, s, TOP + .1, .95, 1.55, 0, 'plain__7a3a22') for s in (2.6, 6.8, 11.0, 14.6, 18.0)]
    holes += [window(m, east, s, LOW, .95, 1.4, 0) for s in (2.6, 11.0, 18.0)] + [leaf(m, east, 6.8, 1.15, LOW + .15, 2.05)]
    east.wall(m, WALL, holes)
    east.plinth(m, STONE, PLINTH + .3, [(6.2, 7.4)])
    chips(m, east, holes, 88, SCAR, 17)
    south = Run([p['sw'], p['se']], low)
    holes = [window(m, south, s, TOP + .3, 1.0, 1.45, 0) for s in (3.0, 8.2, 13.2)]
    holes += [window(m, south, 3.0, LOW + .2, .95, 1.4, 0)]
    south.wall(m, WALL, holes)
    south.plinth(m, STONE, PLINTH + .3)
    blob(m, south, holes, 10.6, 55.0, 1.9, 1.6, SCAR, 37)
    chips(m, south, holes, 79, SCAR, 19)


def cornice(m, ring):
    """Three steps of cream plaster and the zinc gutter over them; the north side has the bare edge of the slate."""
    e = EAVE
    steps = [(0, e - .66), (.07, e - .64), (.07, e - .49), (.2, e - .43), (.2, e - .28), (.44, e - .14), (.44, e - .05)]
    band(m, CREAM, ring, steps if m.full else [(0, e - .66), (.2, e - .4), (.44, e - .05)])
    rim = [(.44, e - .05), (.64, e - .05), (.64, e + .08), (.52, e + .09), (.3, e + .1)]
    loops = [offset(ring, o) for o, _ in rim]
    for i in range(len(ring) - 1):
        n = Frame(ring[i], ring[i + 1]).n
        for k in range(len(rim) - 1):
            (o0, y0), (o1, y1), low, high = rim[k], rim[k + 1], loops[k], loops[k + 1]
            m.face(ZINC, [(low[i][0], y0, low[i][1]), (low[i + 1][0], y0, low[i + 1][1]), (high[i + 1][0], y1, high[i + 1][1]),
                          (high[i][0], y1, high[i][1])], (n[0] * (y1 - y0), o0 - o1, n[1] * (y1 - y0)))
    north = Frame(ring[-1], ring[0])
    for i, t in ((-1, -1), (0, 1)):
        m.face(ZINC, [(q[i][0], y, q[i][1]) for q, (_, y) in zip(loops, rim)], (-north.d[0] * t, 0, -north.d[1] * t))
    low, high = loops[0], offset(ring, .56)
    m.face(CREAM, [(low[-1][0], e - .05, low[-1][1]), (low[0][0], e - .05, low[0][1]), (high[0][0], e + .1, high[0][1]),
                   (high[-1][0], e + .1, high[-1][1])], (north.n[0], -1, north.n[1]))


SIGHTS = {
    'jesuit-college': Sight('Колишній єзуїтський колегіум', WAY, college, replaces=(WAY, SOUTH), reach=45),
}
