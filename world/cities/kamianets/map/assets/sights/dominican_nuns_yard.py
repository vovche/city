"""The yard wall of the Dominican nuns along Frantsyskanska Street.

Photographs 05, 08, 09: rubble under brick tiles, a gate of rusty sheet, a carved pier and a little niche with a figure,
further on a low wall with a forged fence. The gravestones in the wall (09) stand without their inscriptions.
guess: the place of the niche (the pier on 09 is taken for the one of the opening on 05) and the length of the wall.
"""
from sight_kit import Frame, Hole, ball, lathe
from dominican_nuns_parts import DAMP, IRON, PALE, PLASTER, RUBBLE, RUST

END, BEND, TOP = (-262.4, 217.6), (-251.1, 197.9), (-241.75, 186.35)     # along the street, from the south
TILES = 'brick_old__8d6a5e'


def stretch(m, f, s0, s1, grade, height, cap, thick=.26, mat=RUBBLE, more=0.0):
    """A piece of rubble wall in level steps, `height` over the street; `more`: what stands on it and stops people."""
    n = max(1, round((s1 - s0) / 2.4)) if m.full else 1
    for k in range(n):
        a, b = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n
        ground = [grade(*f.at(s, o)) for s in (a, b) for o in (-.8, .5)]
        top = max(grade(*f.at(s, .5)) for s in (a, b)) + height
        f.block(m, mat, a, b, min(ground) - .9, top, -thick, thick)
        f.block(m, cap, a - .01 * (k % 2), b, top, top + .1, -thick - .06, thick + .06)
        m.solid(f.at(a), f.at(b), thick, min(ground) - .9, top + .1 + more)
        yield a, b, top + .1


def pier(m, f, s, grade, height, carved=False):
    y = grade(*f.at(s, .5))
    f.block(m, PALE if carved else RUBBLE, s - .32, s + .32, y - 2.4, y + height, -.32, .32)
    f.block(m, PALE, s - .4, s + .4, y + height, y + height + .14, -.4, .4)
    m.solid(f.at(s - .32), f.at(s + .32), .32, y - 2, y + height)
    if carved and m.full:                                  # an old door post: a sunk panel in a frame, flutes on top
        for a, b, low, high in ((-.27, -.19, .5, 1.75), (.19, .27, .5, 1.75), (-.27, .27, .4, .5), (-.27, .27, 1.75, 1.83)):
            f.block(m, PLASTER, s + a, s + b, y + low, y + high, .3, .37)
        for k in range(6):
            f.block(m, PLASTER, s - .25 + k * .09, s - .2 + k * .09, y + 1.88, y + 2.08, .3, .35)


def yard(m, grade):
    low, tall = Frame(END, BEND), Frame(BEND, TOP)
    h = tall.length / 2
    for a, b, top in stretch(m, low, -low.length / 2, low.length / 2, grade, .75, PALE, more=1.05):
        fence(m, low, a, b, top)
    pier(m, low, low.length / 2 + .1, grade, 1.95)
    pier(m, tall, -h + 3.4, grade, 2.15, carved=True)
    niche(m, tall, -h + 3.74, -h + 6.6, grade)
    sheet_gate(m, tall, -h + 6.6, -h + 8.8, grade)
    list(stretch(m, tall, -h + 8.8, h, grade, 1.9, TILES))


def fence(m, f, a, b, y):
    """Forged fence on the low wall: a post at each step, upright bars with small rings between (05)."""
    f.block(m, IRON, a - .05, a + .05, y - .05, y + 1.05, -.05, .05)
    if not m.full:
        f.wall(m, IRON, a, b, y + .8, y + .86, 0)
        return
    ball(m, IRON, f.p(a, y + 1.1, 0), .07, 6)
    for v in (.1, .72, .88):
        f.block(m, IRON, a, b, y + v, y + v + .03, -.015, .015)
    n = round((b - a) / .16)
    for k in range(1, n):
        s = a + (b - a) * k / n
        f.block(m, IRON, s - .009, s + .009, y + .1, y + (.98 if k % 2 else .88), -.009, .009)


def niche(m, f, s0, s1, grade):
    """The wall right of the carved pier: a niche with a painted figure under a white lintel, two old slabs (09)."""
    s, y = (s0 + s1) / 2 - .15, grade(*f.at((s0 + s1) / 2, .5))
    top, t, foot = y + 2.05, .26, min(grade(*f.at(v, o)) for v in (s0, s1) for o in (-.8, .5)) - .9
    f.wall(m, RUBBLE, s0, s1, foot, top, t, [Hole(s - (s0 + s1) / 2, y + .95, .34, .66, .06, back=DAMP, deep=.36)])
    m.panel(RUBBLE, f.at(s1, -t), f.at(s0, -t), foot, top)
    m.panel(RUBBLE, f.at(s1, t), f.at(s1, -t), foot, top)
    f.block(m, PALE, s0, s1, top, top + .06, -t - .05, t + .05)
    m.solid(f.at(s0), f.at(s1), t, foot, top)
    if not m.full:
        return
    f.shape(m, PALE, [(s - .34, y + 1.68), (s - .17, y + 1.62), (s + .17, y + 1.62), (s + .34, y + 1.68), (s + .42, y + 1.86),
                      (s + .16, y + 1.94), (s - .16, y + 1.94), (s - .42, y + 1.86)], t + .05, .1)
    f.block(m, PALE, s - .3, s + .3, y + .86, y + .94, t - .1, t + .1)
    f.shape(m, PALE, [(s - 1.18, y + 1.42), (s - .78, y + 1.42), (s - .62, y + 1.62), (s - .66, y + 1.98),
                      (s - 1.18, y + 1.98)], t + .03, .06)
    f.shape(m, PALE, [(s + .5, y + 1.7), (s + 1.1, y + 1.7), (s + 1.12, y + 1.98), (s + .47, y + 1.98)], t + .03, .06)
    c, foot = f.at(s, t - .17), y + .95
    lathe(m, 'metal_painted__c9a94e', c, foot, [(.1, 0), (.1, .07), (.01, .072)], 8)
    lathe(m, 'metal_painted__e6e4dc', c, foot + .07, [(.075, 0), (.06, .2), (.065, .3), (.03, .36), (.01, .37)], 8)
    m.box('metal_painted__3f7fc0', f.at(s, t - .1), f.d, .022, .012, foot + .08, foot + .29)
    ball(m, 'metal_painted__d9b08e', (c[0], foot + .465, c[1]), .032, 8)
    lathe(m, 'metal_painted__3f7f74', f.at(s, t - .2), foot + .07, [(.08, 0), (.075, .3), (.045, .4), (.045, .44), (.01, .46)], 8)


def sheet_gate(m, f, s0, s1, grade):
    """The gate of rusty ribbed sheet, shut (05, 07)."""
    y = max(grade(*f.at(s, .5)) for s in (s0, s1))
    foot = min(grade(*f.at(s, o)) for s in (s0, s1) for o in (-.8, .5))
    for a, b in ((s0 + .06, (s0 + s1) / 2 - .02), ((s0 + s1) / 2 + .02, s1 - .06)):
        f.block(m, RUST, a, b, foot - .3, y + 2.0, -.03, .03)
        for k in range(7) if m.full else ():
            s = a + .05 + (b - a - .1) * k / 6
            f.block(m, RUST, s - .025, s + .025, y + .05, y + 1.98, -.05, .055)
    for s in (s0 + .03, s1 - .03):
        f.block(m, IRON, s - .05, s + .05, foot - .9, y + 2.1, -.06, .06)
    m.solid(f.at(s0), f.at(s1), .1, foot - .9, y + 2)
