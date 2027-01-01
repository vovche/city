"""What stands on a pavilion of Shevchenka street 17: the cornice, a low tin roof, four pedestals with vases, a railing."""
from boys_gymnasium_kit import band
from sight_kit import lathe
from shevchenka_17_kit import CREAM, IRON, SHADE, TIN, URN, WHITE, Wall, bracket, spiral, wire

WIDE, DEEP, STEP = 6.8, 2.8, 1.4                            # a pavilion: its front, the depth of its top, how far it stands out
CORNICE = [(0, 11.18), (.05, 11.2), (.05, 11.27), (.02, 11.3), (.03, 11.5), (.4, 11.58), (.45, 11.65), (.55, 11.72), (.58, 11.78)]
TERRACE = 12.38


def top(m, f, s0):
    """Cornice all round, a tin roof that rises to a small terrace, pedestals, vases, the wrought-iron railing."""
    at = lambda a, o: f.at(s0 + a, o)
    ring = [at(0, 0), at(WIDE, 0), at(WIDE, -DEEP), at(0, -DEEP)]
    for a, b in zip(ring[1:], ring[2:] + ring[:1]):
        m.panel(WHITE, a, b, f.y + 10.9, f.y + 11.5)
    band(m, WHITE, ring, [(o, f.y + y) for o, y in (CORNICE if m.full else [(0, 11.3), (.03, 11.5), (.5, 11.62), (.58, 11.78)])])
    band(m, TIN, ring, [(.58, f.y + 11.78), (.63, f.y + 11.8), (.63, f.y + 11.95), (-.12, f.y + TERRACE)])
    m.lid(TIN, [at(.12, -.12), at(WIDE - .12, -.12), at(WIDE - .12, .12 - DEEP), at(.12, .12 - DEEP)], f.y + TERRACE)
    if m.full:
        side = Wall(at(WIDE, 0), at(WIDE, -DEEP), f.y, f.foot) if s0 < 5 else Wall(at(0, -DEEP), at(0, 0), f.y, f.foot)
        spots = [(f, s0 + a) for a in (.14, .98, 5.82, 6.66)] + [(side, a if s0 < 5 else DEEP - a) for a in (.14, .85)]
        for wall, s in spots:
            bracket(m, wall, s, .2, 11.22, 11.57, .32)
    feet = [(a, o) for a in (.57, WIDE - .57) for o in (-.45, .45 - DEEP)]
    for a, o in feet:
        pedestal(m, f, s0 + a, o)
    railing(m, f.at(s0 + 1.0, -.45), f.at(s0 + WIDE - 1.0, -.45), f.y + TERRACE, 5)
    railing(m, f.at(s0 + 1.0, .45 - DEEP), f.at(s0 + WIDE - 1.0, .45 - DEEP), f.y + TERRACE, 5, False)
    for a in (.57, WIDE - .57):
        railing(m, f.at(s0 + a, -.88), f.at(s0 + a, .88 - DEEP), f.y + TERRACE, 1, False)


def pedestal(m, f, s, o):
    """A panelled post with a tin lid and a lidded vase with two handles."""
    b = lambda mat, half, y0, y1: f.block(m, mat, s - half, s + half, y0, y1, o - half, o + half)
    b(CREAM, .49, TERRACE - .3, TERRACE + .16)
    b(WHITE, .43, TERRACE + .16, TERRACE + .24)
    b(WHITE, .385, TERRACE + .24, 13.5)
    b(WHITE, .44, 13.5, 13.6)
    b(WHITE, .49, 13.6, 13.7)
    b(TIN, .52, 13.7, 13.76)
    if m.full:
        for d in (0, 1):
            for k in (-1, 1):
                for half, mat, out in ((.2, SHADE, .03),):
                    a, c = sorted((k * .3, k * (.385 + out)))
                    f.block(m, mat, *((s - half, s + half) if d else (s + a, s + c)), 13.05 - half, 13.05 + half,
                            *((o + a, o + c) if d else (o - half, o + half)))
    c = f.at(s, o)
    lathe(m, URN, c, f.y + 13.76, [(.13, 0), (.055, .06), (.055, .19), (.15, .25), (.235, .35), (.26, .45), (.225, .54),
                                   (.17, .57), (.19, .61), (.06, .7), (.075, .75), (.01, .84)] if m.full else
          [(.1, 0), (.055, .18), (.26, .42), (.2, .58), (.02, .84)], 10 if o > -1 else 8)
    for k in (-1, 1) if m.full else ():
        points = [(s + k * .235, 14.13), (s + k * .31, 14.24), (s + k * .23, 14.3)]
        for p, q in zip(points, points[1:]):
            m.beam(URN, f.p(*p, o), f.p(*q, o), .04)


def railing(m, a, b, y, bays, rich=True):
    """Wrought iron: spiked posts, two rails on top, in every bay a fan of scrolls (`rich`: six, else four)."""
    f = Wall(a, b, y, 0)
    wide = f.length / bays
    line = lambda points, w: wire(m, f, IRON, points, 0, w, w < .03)
    for h in (.12, .93) if not m.full else (.12, .82, .93):
        line([(0, h), (f.length, h)], .035)
    for k in range(bays + 1):
        s = min(max(wide * k, .02), f.length - .02)
        line([(s, -.03), (s, 1.12)], .035)
        if m.full:
            lathe(m, IRON, f.at(s), y, [(.015, 1.0), (.035, 1.04), (.02, 1.08), (.004, 1.18)], 4)
    for k in range(bays) if m.full else ():
        c = wide * (k + .5)
        line([(c, .12), (c, .82)], .018)
        for side in (-1, 1):
            r = wide * .115
            for end, height in ((.36, .5), (.14, .66)) if rich else ((.3, .56),):
                curl = spiral(c + side * wide * end, height, r, -side, 180, 1.1, 6 if rich else 5)
                line([(c, .14), (c + side * wide * end * .8, .24 + height * .15), *curl], .016)
            if rich:
                line(spiral(c + side * wide * .33, .23, r * .9, side, 180, 1.0, 5), .015)
