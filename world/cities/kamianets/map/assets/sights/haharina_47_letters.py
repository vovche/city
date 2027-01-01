"""The inscriptions of Haharina street 47: two blue plaques at the door, the plates with the street and the number.

- Left of the door, photograph 01 (2016; the same plaque half behind a bush in 00): in English, white on blue in a
  thin white frame. The three large lines are read; the small ones are some 3 pixels high: rows of
  strokes.
- Right of the door, photograph 00 (2017) only, the size of the other one: no word of it can be read.
  Only the lengths of its seven lines can be measured: each is a row of strokes, no letter is made up.
- On the white strip at the southern corner, 01: an enamelled plate "ул. ГАГАРИНА" and a smaller one, 47.
Both plaques bear the emblem of the university, here a plain dome. The two notice boards are in haharina_47_boards.
"""
from haharina_47_serif import line
from sight_kit import shade

BLUE, PALE, RIM = 'plain__2c3577', 'plain__e2e6ea', 'plain__d9dcdc'
ENAMEL, BLACK = 'plain__eceeea', 'plain__1c1c1e'
EDGE = shade(ENAMEL, .6)
WIDE, LOW, HIGH = .76, 1.955, 2.45                          # the plaques
# text, width of a space, from and to as shares of the width, top and bottom of the letters as shares of the height
ENGLISH = ((.03, .95, .234, .258),
           ('KAMIANETS-PODILSKY', .3, .075, .895, .34, .398), ('IVAN OHIENKO', .4, .195, .78, .464, .522),
           ('NATIONAL UNIVERSITY', .55, .035, .925, .584, .642), (.095, .88, .72, .758),
           (.335, .59, .813, .85))
# the other one cannot be read: from, to, top and bottom of its lines
UKRAINIAN = ((.145, .885, .226, .25), (.085, .91, .352, .396), (.235, .745, .454, .498), (.305, .7, .554, .598),
             (.155, .845, .664, .706), (.12, .855, .778, .816), (.385, .625, .858, .892))

# the black letters of the plates, lines from below to above in a box one unit wide and high
PLAIN = {'Г': ((0, 0, 0, 1), (0, 1, 1, 1)), 'А': ((0, 0, .36, 1), (1, 0, .64, 1), (.3, .24, .7, .24), (.36, 1, .64, 1)),
         'Р': ((0, 0, 0, 1), (0, 1, 1, 1), (1, .46, 1, 1), (0, .46, 1, .46)),
         'Н': ((0, 0, 0, 1), (1, 0, 1, 1), (0, .5, 1, .5)),
         'И': ((0, 0, 0, 1), (1, 0, 1, 1), (.1, .05, .9, .95)),
         '4': ((.72, 0, .72, .62), (0, .3, .52, 1), (0, .3, 1, .3)),
         '7': ((.3, 0, 1, 1), (0, 1, 1, 1)), 'у': ((.52, .3, 0, 1), (.3, 0, 1, 1)), '.': ((-.1, 0, -.1, .02),),
         'л': ((0, 0, .25, 1), (1, 0, 1, 1), (.25, 1, 1, 1))}


def plaque(m, f, s, rows, dome):
    """A blue plaque from `s` on. `dome`: middle, half width, top and foot of the emblem, as shares."""
    if not m.full:
        f.block(m, BLUE, s, s + WIDE, LOW, HIGH, 0, .05)
        return
    f.block(m, RIM, s, s + WIDE, LOW, HIGH, 0, .03)
    f.block(m, BLUE, s + .014, s + WIDE - .014, LOW + .014, HIGH - .014, .01, .046)
    y = lambda share: HIGH - share * (HIGH - LOW)
    for *text, a, b, top, foot in rows:
        if text:
            line(m, f, PALE, text[0], s + a * WIDE, s + b * WIDE, y(foot), y(top) - y(foot), .062, text[1])
            continue
        count = round((b - a) * WIDE / (y(top) - y(foot)) / .8)
        for k in range(count):
            x0, x1 = (s + (a + (b - a) * (k + t) / count) * WIDE for t in (0, .7))
            f.shape(m, PALE, [(x0, y(foot)), (x1, y(foot)), (x1, y(top)), (x0, y(top))], .062)
    c, half, top, foot = dome
    at = lambda u, v: (s + (c + u * half) * WIDE, y(foot) + v * (y(top) - y(foot)))
    arch = ((-1, 0), (-.94, .4), (-.62, .74), (-.2, .9), (0, 1), (.2, .9), (.62, .74), (.94, .4), (1, 0))
    inner = ((-.62, 0), (-.56, .14), (-.4, .26), (-.14, .3), (0, .3), (.14, .3), (.4, .26), (.56, .14), (.62, 0))
    for p, q, r, t in zip(arch, arch[1:], inner[1:], inner):
        f.shape(m, PALE, [at(*p), at(*q), at(*r), at(*t)], .062)


def street(m, f):
    """The plate with the name of the street, its edge bent back, and the plate with the number, two screws each."""
    for a, b, low, high, o in ((21.33, 21.975, 2.55, 2.775, .1), (22.01, 22.295, 2.54, 2.78, .096)):
        f.block(m, EDGE, a, b, low, high, .05, o - .014)
        f.block(m, ENAMEL, a + .003, b - .003, low + .006, high - .003, .05, o)
    for s, y, o in ((21.345, 2.715, .1), (21.955, 2.57, .1), (22.022, 2.662, .096), (22.283, 2.662, .096)):
        f.block(m, EDGE, s - .006, s + .006, y - .006, y + .006, o - .01, o + .012)
    for text, s, y, wide, high, pitch, bold, o in (('ГАГАРИНА', 21.45, 2.611, .047, .1, .0587, .019, .116),
                                                   ('47', 22.062, 2.585, .083, .15, .092, .03, .112),
                                                   ('ул.', 21.366, 2.611, .021, .046, .029, .0075, .116)):
        for k, sign in enumerate(text):
            for x0, y0, x1, y1 in PLAIN[sign]:
                stroke(m, f, (s + pitch * k, y, wide, high, bold), x0, y0, x1, y1, o)


def stroke(m, f, letter, x0, y0, x1, y1, o):
    """A line of a plain letter with level or upright ends, inside its box."""
    s, y, wide, high, bold = letter
    h = bold / 2
    (a, b), (c, d) = ((s + h + u * (wide - bold), y + h + v * (high - bold)) for u, v in ((x0, y0), (x1, y1)))
    if y0 == y1:
        piece = [(a - h, b - h), (c + h, b - h), (c + h, b + h), (a - h, b + h)]
    else:
        piece = [(a - h, b - h), (a + h, b - h), (c + h, d + h), (c - h, d + h)]
    f.shape(m, BLACK, piece, o)


def letters(m, f):
    """Everything written on the street front `f` of the middle."""
    plaque(m, f, 8.65, ENGLISH, (.49, .08, .08, .195))
    plaque(m, f, 13.1, UKRAINIAN, (.51, .08, .1, .175))
    if m.full:
        street(m, f)
