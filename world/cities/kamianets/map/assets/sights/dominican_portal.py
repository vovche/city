"""The portal of the Dominican church at the foot of the tower (photographs 01, 02, 03; see dominican.py)."""
import math

from dominican_kit import (GREY, LEAD, PALE, PINK, RED, STONE, arch_band, cartouche, disc, leaf, wall, y)
from sight_kit import lathe, statue

WORN, TABLET = 'plaster_worn__c99f8b', 'stone_plinth__9c8878'
SCROLL = ((.74, 5.1), (.58, 4.92), (.5, 4.65), (.56, 4.35), (.74, 4.12), (1.04, 3.99))   # beside the tablet: (s, height)


def bow(s, foot, half=.9, rise=.3):
    """Height of the cornice over the tablet: flat ends and an arch between them."""
    return foot + (rise * math.cos(math.pi / 2 * s / half) if abs(s) < half else 0)


def bowed(m, f, mat, half, foot, top, o, deep):
    """A strip of that cornice."""
    places = [-half, -.9, -.68, -.45, -.23, 0, .23, .45, .68, .9, half] if m.full else [-half, -.9, 0, .9, half]
    f.shape(m, mat, [(s, y(bow(s, foot))) for s in places] + [(s, y(bow(s, top))) for s in places[::-1]], o, deep)


def portal(m, f, low, grade):
    """Two columns on pedestals carry a broken pediment; the door under a tablet and a lunette (photos 01, 03)."""
    wall(m, PINK, f, low, y(8.0), [(0, y(.3), 1.75, 3.2, 0, 'door'), (0, y(5.6), 1.82, 1.0, .88, 'lunette')], trim=None)
    f.block(m, GREY, -.95, .95, y(.1), y(.33), -.33, .14)
    side = f.length / 2
    for a, b in ((-side - .04, -1.25), (1.25, side + .04)):
        f.block(m, GREY, a, b, low, y(.95), -.05, .09)
    f.block(m, GREY, -1.9, 1.9, low, y(.15), -.05, 1.3)
    f.block(m, GREY, -1.6, 1.6, low, y(.27), -.05, .9)
    for e in (-1, 1):
        f.block(m, WORN, min(e * .85, e * 1.22), max(e * .85, e * 1.22), y(.75), y(3.5), -.05, .16)
        f.block(m, GREY, min(e * .85, e * 1.32), max(e * .85, e * 1.32), y(.25), y(.76), -.05, .2)
        f.block(m, PALE, min(e * 1.75, e * 2.05), max(e * 1.75, e * 2.05), y(.95), y(5.3), -.05, .2)
        f.block(m, RED, min(e * 1.65, e * 2.15), max(e * 1.65, e * 2.15), y(5.3), y(5.6), -.05, .34)
        f.shape(m, WORN, [(e * s, y(h)) for s, h in ((1.22, 3.87), (1.22, 5.1), *SCROLL, (1.08, 3.87))], .08, .12)
        f.block(m, WORN, min(e * .8, e * 1.25), max(e * .8, e * 1.25), y(4.8), y(4.87), -.05, .13)
        if m.full:
            for (s0, h0), (s1, h1) in zip(SCROLL, SCROLL[1:]):
                m.beam(PALE, f.p(e * s0, y(h0), .12), f.p(e * s1, y(h1), .12), .2, .12)
            f.shape(m, PALE, disc(e * .78, y(5.0), .13, 10), .26, .25)
            f.shape(m, PALE, disc(e * 1.04, y(4.1), .15, 10), .26, .25)
            door_leaf(m, f, e)
        column(m, f, e * 2.72, low)
    f.block(m, WORN, -1.22, 1.22, y(3.47), y(3.88), -.05, .2)
    f.shape(m, TABLET, [(-1.12, y(3.87)), (1.12, y(3.87)), (1.12, y(5.15)), (.6, y(5.25)), (0, y(5.45)), (-.6, y(5.25)),
                        (-1.12, y(5.15))], .04)
    bowed(m, f, WORN, 1.28, 5.05, 5.2, .24, .29)
    bowed(m, f, PALE, 1.38, 5.19, 5.36, .38, .43)
    arch_band(m, f, PALE, 0, y(5.72), .85, .8, .22, .14, .32)
    arch_band(m, f, PALE, 0, y(5.6), 1.65, 1.42, .4, .22, .27)
    if m.full:
        f.shape(m, RED, [(-.2, y(6.97)), (.2, y(6.97)), (.28, y(7.5)), (-.28, y(7.5))], .4, .4)
        f.shape(m, PALE, [(-.13, y(5.2)), (.13, y(5.2)), (.19, y(5.72)), (-.19, y(5.72))], .46, .4)
        f.block(m, STONE, -.22, .22, y(6.56), y(6.68), .05, .22)
        for i in range(7):                                # the shell between the two arches
            leaf(m, f, STONE, 0, y(6.64), math.pi * (i + .15) / 6.3, .4, .2, .22)
    cartouche(m, f, 0, y(8.15), .72, .35 if m.full else .2)
    entablature(m, f)
    m.deck(1.6, (*f.at(0, -.35), y(.27)), (*f.at(0, .85), y(.27)), (*f.at(0, 1.7), min(y(.2), grade(*f.at(0, 1.7)))))


def door_leaf(m, f, e):
    """Three panels on each leaf."""
    for low, high in ((.55, 1.4), (1.6, 2.35), (2.5, 3.3)):
        f.block(m, 'wood_planks__37322f', min(e * .14, e * .74), max(e * .14, e * .74), y(low), y(high), -.36, -.31)


def column(m, f, s, low):
    c = f.at(s, .75)
    f.block(m, GREY, s - .68, s + .68, low, y(1.3), -.05, 1.43)
    f.block(m, GREY, s - .76, s + .76, y(1.3), y(1.5), -.05, 1.51)
    lathe(m, PALE, c, y(1.5), [(.62, 0), (.62, .14), (.52, .22), (.56, .32), (.5, .42), (.49, 2.4), (.42, 5.7), (.42, 5.75)], 18)
    lathe(m, RED, c, y(7.25), [(.43, 0), (.5, .05), (.5, .12), (.45, .16), (.62, .38)], 18)
    f.block(m, RED, s - .66, s + .66, y(7.63), y(7.85), .02, 1.41)
    m.solid(f.at(s - .7, .7), f.at(s + .7, .7), .72, low, y(8))


def entablature(m, f):
    """Frieze with triglyphs and a cornice that steps out over the columns."""
    side = f.length / 2
    f.block(m, PALE, -side - .06, side + .06, y(8.0), y(8.2), -.3, .14)
    f.block(m, PINK, -side - .03, side + .03, y(8.2), y(9.0), -.3, .08)
    f.block(m, PALE, -side - .1, side + .1, y(9.0), y(9.35), -.3, .3)
    f.block(m, PALE, -side - .25, side + .25, y(9.35), y(9.72), -.3, .55)
    for e in (-1, 1):
        s = e * 2.72
        f.block(m, PALE, s - .56, s + .56, y(7.85), y(8.2), .1, 1.31)
        f.block(m, PINK, s - .52, s + .52, y(8.2), y(9.0), .05, 1.27)
        f.block(m, PALE, s - .7, s + .7, y(9.0), y(9.37), .1, 1.45)
        f.block(m, PALE, s - .85, s + .85, y(9.35), y(9.75), .1, 1.65)
        for k in (-.3, 0, .3) if m.full else ():
            f.block(m, RED, s + k - .09, s + k + .09, y(8.25), y(8.98), 1.2, 1.33)
        high, low = s - e * .8, s + e * .85
        f.shape(m, PINK, [(low, y(9.74)), (high, y(9.74)), (high, y(10.6))], 1.45, 1.5)
        m.beam(LEAD, f.p(low + e * .1, y(9.8), .75), f.p(high, y(10.68), .75), 1.75, .16)
        f.block(m, PALE, s - .42, s + .42, y(9.8), y(10.95), -.1, .72)
        statue(m, f.at(s, .3), y(10.95), 2.1, look=f.n)
    for e in (-2.0, -1.4, 1.4, 2.0) if m.full else ():
        f.block(m, RED, e - .16, e + .16, y(8.25), y(8.98), .02, .16)
