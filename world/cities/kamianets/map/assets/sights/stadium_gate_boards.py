"""The boards behind the stadium gate: two blue ones beside the door of the brick house and a notice on the iron leaf.

From the original of c12-stadium/00 (3840 px), where a column hides the left end of both blue boards and a passer-by
the right half of the notice. Read: `...ЕВСЬКОГО, 2.`, `...А. Т...ОЧЕЄВА`, `УВА`, `ВИЇЗД`, `УТРИ`. The boards
are completed: the name from the letters over the gate, the last figure from the number on it, the street from the map.
The notice is not: dashes for its hidden letters. guess: the whole width of the boards. They hang
14 cm farther to the right than measured, clear of the window of the model. The other lines of the upper board have
letters two pixels high: that room stays empty, like the hidden half of the notice.
"""
import math

from block_letters import write
from sight_kit import Frame

BLUE, PALE, CREAM = 'metal_painted__23309a', 'metal_painted__e6e8ee', 'metal_painted__ece7b4'
SHEET, RED = 'metal_painted__93a4b2', 'metal_painted__4a1f26'
LEFT, RIGHT = -2.82, -2.17
TRIDENT = ([(0, 1), (0, .28), (.5, .28)], [(1, 1), (1, .28), (.5, .28)], [(.5, 1), (.5, 0)],
           [(0, 1), (.25, .5), (.25, .28)], [(1, 1), (.75, .5), (.75, .28)])


def centred(m, f, mat, word, y, high, pitch, o):
    """A line in the middle of the blue boards."""
    s = (LEFT + RIGHT) / 2 - pitch * len(word) / 2
    write(m, f, mat, word, s + pitch * .11, y, pitch * .78, high, pitch, o)


def trident(m, f, u, y, wide, high, o):
    """The small arms of the state at the head of the board."""
    for line in TRIDENT:
        for (a, b), (c, d) in zip(line, line[1:]):
            (s0, y0), (s1, y1) = ((u + wide * (p - .5), y + high * q) for p, q in ((a, b), (c, d)))
            long = math.hypot(s1 - s0, y1 - y0)
            p, q = (y1 - y0) / long * .004, (s1 - s0) / long * .004
            f.shape(m, PALE, [(s0 + p, y0 - q), (s1 + p, y1 - q), (s1 - p, y1 + q), (s0 - p, y0 + q)], o)


def blue_boards(m, f, zero):
    """`f`: the front of the brick house."""
    for y0, y1 in ((2.365, 2.79), (2.14, 2.287)):
        f.block(m, BLUE, LEFT, RIGHT, zero + y0, zero + y1, -.02, .03)
    trident(m, f, (LEFT + RIGHT) / 2, zero + 2.705, .05, .062, .045)
    centred(m, f, PALE, 'ІМ. Г.А. ТОНКОЧЕЄВА', zero + 2.465, .028, .0268, .045)
    centred(m, f, CREAM, 'ГРУШЕВСЬКОГО, 29', zero + 2.19, .046, .0385, .045)


def notice(m, f, zero, hinge, o, swing):
    """A sheet on the left leaf of the middle arch, which stands open `swing` radians: it turns with the leaf."""
    at = lambda s: f.at(hinge + s * math.cos(swing), o - s * math.sin(swing))
    leaf = Frame(at(.37), at(.97))
    leaf.block(m, SHEET, -.3, .3, zero + .2, zero + .65, .03, .045)
    write(m, leaf, RED, 'УВА▮▮▮', -.111, zero + .55, .029, .045, .037, .06, bold=.0068)
    write(m, leaf, RED, 'ВИ ЗД', -.244, zero + .447, .029, .046, .0375, .06, bold=.0068)
    leaf.block(m, RED, -.159, -.151, zero + .447, zero + .479, .046, .06)
    for u in (-.168, -.15):                                     # the dots of the Ї
        leaf.block(m, RED, u, u + .008, zero + .486, zero + .494, .046, .06)
    write(m, leaf, RED, 'УТРИ▮▮▮▮▮▮▮', -.253, zero + .275, .0235, .057, .031, .06, bold=.0062)


def boards(m, f, house, zero, leaf):
    """`leaf`: hinge, place between the columns and swing of the iron leaf with the notice."""
    if m.full:
        blue_boards(m, house, zero)
        notice(m, f, zero, *leaf)
