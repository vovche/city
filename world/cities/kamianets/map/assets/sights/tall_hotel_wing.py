"""The low wing of the tall hotel in the yard and the forecourt on Soborna street. All of it is a guess in the manner of
the low block: photographs show only that nothing here is higher than some 18 m.
"""
from commercial_bank_parts import Side
from sight_kit import Hole, flight, keep_clear
from tall_hotel_kit import (CREAM, EDGE, FRAME, GLASS, ROOF, STONE, STUCCO, cope, frame, side, spot, window)

WING = [(960.24, -226.96), (963.43, -226.88), (963.52, -230.15), (972.92, -229.89), (973.3, -243.97), (979.98, -243.79),
        (980.19, -252.09), (987.14, -251.91), (987.62, -270.63), (976.99, -270.9), (976.66, -257.8)]
TOP, FLOOR = 88.8, 80.95


def wing(m, low):
    """Two storeys with wide windows, a stone foot and a gate of the garage."""
    ring = WING + [spot(-12.2, -19.45)]                  # it ends inside the shaft of the lifts
    for k, (a, b) in enumerate(zip(ring, ring[1:])):
        f = Side(a, b)
        count = round(f.length / 3.4)
        places = [f.length * (q + .5) / count for q in range(count)] if f.length > 4 else []
        gate = k == 8
        up = [window(m, f, s, 85.3, 2.1, 1.9, 0, (-.17, .17)) for s in places]
        down = [window(m, f, s, 81.6, 2.1, 2.1, 0, (-.17, .17)) for s in places] if not gate else [garage(m, f)]
        f.panel(m, STUCCO, 0, f.length, 84.6, TOP, up, edge=STUCCO)
        f.panel(m, STUCCO, 0, f.length, low, 84.6, down, edge=STUCCO)
        for s0, s1 in ((0, 3.1), (7.5, f.length)) if gate else ((0, f.length),):
            f.block(m, STONE, s0, s1, low, 81.1, -.02, .06)
        cope(m, f, STUCCO, TOP)
    m.lid(ROOF, ring + [spot(-12.0, -13.0), (958.6, -227.0)], TOP - .5)


def garage(m, f):
    """A wide roller gate."""
    for k in range(9) if m.full else ():
        f.block(m, EDGE, 3.3, 7.3, 80.9 + .33 * k, 80.93 + .33 * k, -.35, -.27)
    return Hole(5.3, 80.55, 4.0, 3.2, back='metal_painted__8a8d8c', deep=.35)


def forecourt(m, grade):
    """The door to Soborna street under a flat canopy."""
    f, s, o = side(-12.75, -9.5, -12.75, .3), 5.2, .05
    f.block(m, EDGE, s - 2.3, s + 2.3, FLOOR, 84.0, -.1, o)
    for k in (-1.5, -.5, .5, 1.5):
        f.block(m, GLASS, s + k - .46, s + k + .46, FLOOR + .1, 83.9, 0, o + .02)
        frame(m, f, s + k, FLOOR + .05, .98, 2.95, o + .04, ())
    f.block(m, CREAM, s - 3, s + 3, 84.1, 84.5, 0, 2.9)
    f.block(m, EDGE, s - 3.05, s + 3.05, 84.5, 84.56, 0, 2.95)
    for k in (-2.7, 2.7):
        f.block(m, FRAME, s + k - .1, s + k + .1, grade(*f.at(s + k, 2.6)) - .6, 84.1, 2.5, 2.7)
        m.round_solid(f.at(s + k, 2.6), .27, 79.6, 84.1)
    ground = grade(*f.at(s, 2.9))
    if FLOOR - ground > .1:
        flight(m, 'stone_plinth__a59f92', f.at(s, 2.4), f.at(s, 1.5), 2.2, ground, FLOOR, grade=grade)
    f.block(m, 'stone_plinth__a59f92', s - 2.2, s + 2.2, ground - .8, FLOOR, 0, 1.5)
    m.deck(2.2, (*f.at(s, 1.5), FLOOR), (*f.at(s, .3), FLOOR))
    keep_clear(m, grade, [(941, -274.5), (963.4, -275), (963, -258.8), (946.5, -258.8), (946.5, -268.6), (941, -268.6)])
