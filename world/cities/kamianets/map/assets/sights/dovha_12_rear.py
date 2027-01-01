"""The rear part of the cottage Dovha street 12, behind the mapped outline: a second, flatter layer of slates that
starts behind the second chimney with a seam down the slope, a white strip along its eave, a wall of grey blocks,
two pipes.

Seen in a-dov-12/00 over the slates and the rusty sheets, from chimney 2 (10 m behind the street) to the edge of the
picture; the pipes stand 14.5 and 15.8 m behind it. guess: the length (17.5 m), the low annexe after it, the
southern and western sides. The ground there is free in the map.
"""
from dovha_12_parts import APEX, MID, SLATE
from dovha_17_parts import Wall, chance, shade, sheet
from sight_kit import keep_clear

GREY, EDGE, OLD = 'plaster_worn__aaa7a1', 'metal_painted__e6e8e8', 'wood_planks__7d6f60'
SEAM, START, END, FAR = -10.7, -12.24, -17.5, -21.0            # metres behind the gable
LEFT, RIGHT, OVER, TOP = 1.0, 7.0, .35, APEX + .1
FALL = .56
SHED = 3.2


def height(s):
    return TOP - FALL * abs(s - MID)


def rear(m, f, grade):
    ring = ((LEFT, START), (RIGHT, START), (RIGHT, FAR), (LEFT, FAR))
    keep_clear(m, grade, [f.at(*q) for q in ring])
    walls(m, f)
    slates(m, f)
    shed(m, f)
    pipes(m, f)


def walls(m, f):
    """Grey sides under the eaves and a gable at the end; they start in the rear wall of the house."""
    low = -2.4
    north, south = Wall(f.at(RIGHT, START), f.at(RIGHT, FAR), f.y), Wall(f.at(LEFT, END), f.at(LEFT, START), f.y)
    north.panel(m, GREY, 0, START - FAR, low, SHED - .06)
    north.panel(m, GREY, 0, START - END, SHED - .06, height(RIGHT) - .05)
    window = south.hole(1.8, 2.8, 1.0, 2.1, 'glass__4a565c', .2)
    south.panel(m, GREY, 0, START - END, low, height(LEFT) - .05, [window])
    end = Wall(f.at(RIGHT, END), f.at(LEFT, END), f.y)
    long, eave = RIGHT - LEFT, height(LEFT) - .05
    end.panel(m, GREY, 0, long, low, eave)
    end.shape(m, shade(OLD, .8), [(0, eave), (long, eave), (long / 2, TOP - .06)], 0)
    for g in (north, south, end):
        g.solid(m, 0, g.length, low, 3)


def slates(m, f):
    for s0, sign in ((LEFT - OVER, 1), (RIGHT + OVER, -1)):
        ring = [f.p(s0, height(s0), SEAM), f.p(s0, height(s0), END - .3), f.p(MID, TOP, END - .3), f.p(MID, TOP, SEAM)]
        sheet(m, SLATE, ring, .05)
        for mat, s, y, o0, o1, tall in ((EDGE, s0 - .02 * sign, height(s0), SEAM + .02, END - .32, .09),
                                        (OLD, s0 + .05 * sign, height(s0) - .14, SEAM - .3, END, .15)):
            m.beam(mat, f.p(s, y, o0), f.p(s, y, o1), .05, tall)
        for o in (SEAM + .03, END - .33):                    # the seam over the older slates, the edge at the end
            m.beam(OLD, f.p(s0, height(s0) - .01, o), f.p(MID, TOP - .01, o), .05, .11)
        for k in range(round((SEAM - END) / .3) if m.full else 0):
            o = SEAM - .15 - .3 * k
            m.beam(shade(SLATE, .9 + .3 * chance(k // 3, s0)), f.p(s0 + .02 * sign, height(s0) + .012, o),
                   f.p(MID, TOP + .012, o), .13, .05)
    m.beam('roof_tin__8fa3b0', f.p(MID, TOP + .05, SEAM), f.p(MID, TOP + .05, END - .3), .28, .05)
    if m.full:                                               # a strip of rust along the seam
        mat = 'roof_tin__7d5a50'
        old = lambda s: APEX - .577 * (s - MID) + .05
        sheet(m, mat, [f.p(7.6, old(7.6), SEAM + .5), f.p(7.6, old(7.6), SEAM + .06), f.p(4.3, old(4.3), SEAM + .06),
                       f.p(4.3, old(4.3), SEAM + .5)], .02)


def shed(m, f):
    """A low annexe with a flat roof, whose white edge carries on the line of the eave."""
    a, b = 3.4, RIGHT
    end, south = Wall(f.at(b, FAR), f.at(a, FAR), f.y), Wall(f.at(a, FAR), f.at(a, END), f.y)
    for g in (end, south):
        g.panel(m, GREY, 0, g.length, -2.0, SHED - .06)
        g.solid(m, 0, g.length, -2, 3)
    ring = [(b + .2, END), (b + .2, FAR - .2), (a - .2, FAR - .2), (a - .2, END)]
    sheet(m, SLATE, [f.p(s, SHED + .03, o) for s, o in ring], .1)
    for p, q in zip(ring, ring[1:]):
        m.beam(EDGE, f.p(p[0], SHED - .01, p[1]), f.p(q[0], SHED - .01, q[1]), .06, .13)


def pipes(m, f):
    s = MID + 1
    for o, top in ((-14.5, 6.45), (-15.8, 7.0)):
        f.tube(m, 'metal_painted__c3c8ca', [(s, 4.6, o), (s, top, o)], .17)
        f.block(m, 'metal_painted__6f7475', s - .13, s + .13, top, top + .06, o - .13, o + .13)
        f.block(m, 'plaster_worn__b3a998', s - .2, s + .2, 4.6, height(s) + .13, o - .2, o + .2)
