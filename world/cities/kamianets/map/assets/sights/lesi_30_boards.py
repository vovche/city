"""The boards on the shopping centre at Lesi Ukrainky street 30: plain pictures and words in the colours of 2015, no trade marks, no faces."""
from block_letters import write
from boys_gymnasium_kit import quad
from commercial_bank_parts import slab
from furshet_boards import curve, disc, upright

RED, WHITE, PURPLE = 'metal_painted__c33a45', 'metal_painted__f0eeea', 'metal_painted__8a3a78'
BLUE, GREY, DUSK = 'metal_painted__3558ae', 'metal_painted__c9c9c6', 'metal_painted__565783'
DARK = 'metal_painted__3b3f43'


def plate(m, f, mat, s0, s1, y0, y1, o=.14):
    """A board on a frame, `o` metres off the wall."""
    slab(m, f, mat, s0, s1, y0, y1, o)


def washer(m, f, s, y, size, o):
    """A washing machine."""
    quad(m, f, GREY, s, s + size, y, y + size * 1.25, o)
    quad(m, f, WHITE, s + size * .05, s + size * .95, y + size * .05, y + size, o + .01)
    disc(m, f, DARK, s + size / 2, y + size * .52, size * .33, o + .02)
    disc(m, f, 'metal_painted__7fa9c4', s + size / 2, y + size * .52, size * .24, o + .03)
    quad(m, f, BLUE, s + size * .1, s + size * .4, y + size * 1.08, y + size * 1.17, o + .02)


def screen(m, f, s, y, wide, o):
    """A television on its foot, a hill and a sun on it."""
    high = wide * .6
    quad(m, f, DARK, s, s + wide, y + wide * .1, y + wide * .1 + high, o)
    quad(m, f, 'metal_painted__7fb2d6', s + .06, s + wide - .06, y + wide * .1 + .06, y + wide * .1 + high - .06, o + .01)
    f.shape(m, 'metal_painted__5d9a4d', [(s + .06, y + wide * .1 + .06), (s + wide - .06, y + wide * .1 + .06), (s + wide - .06, y + wide * .3),
                                         (s + wide * .6, y + wide * .45), (s + wide * .3, y + wide * .28)], o + .02)
    disc(m, f, 'metal_painted__f0cf4a', s + wide * .25, y + wide * .55, wide * .06, o + .02)
    f.shape(m, DARK, [(s + wide * .3, y), (s + wide * .7, y), (s + wide * .6, y + wide * .1), (s + wide * .4, y + wide * .1)], o)


def technics_south(m, f, s0, s1, y0, y1):
    """The tall board of the tower to Soborna street."""
    plate(m, f, WHITE, s0, s1, y0, y1)
    o, wide = .16, s1 - s0
    quad(m, f, RED, s0, s1, y1 - 1.55, y1, o)
    write(m, f, WHITE, 'ТЕХНІКА', s0 + .6, y1 - 1.15, .52, .75, .72, o + .02)
    quad(m, f, RED, s0, s1, y0, y0 + .9, o)
    screen(m, f, s0 + .35, y0 + 2.6, 2.7, o)
    washer(m, f, s1 - 2.1, y0 + 2.6, 1.55, o)
    f.shape(m, WHITE, [(s0 + .4, y0 + .35), (s1 - .7, y0 + .35), (s1 - .5, y0 + 2.2), (s0 + .4, y0 + 2.2)], o + .02)
    f.shape(m, RED, [(s0 + .5, y0 + .45), (s1 - .82, y0 + .45), (s1 - .64, y0 + 2.1), (s0 + .5, y0 + 2.1)], o + .03)
    write(m, f, WHITE, 'СУПЕРМАРКЕТ', s0 + .72, y0 + 1.4, .27, .45, .4, o + .05)
    write(m, f, WHITE, 'ТЕХНІКИ', s0 + .72, y0 + .7, .27, .45, .4, o + .05)
    return wide


def technics_east(m, f, s0, s1, y0, y1):
    """The tall board of the tower to Lesi Ukrainky street."""
    plate(m, f, RED, s0, s1, y0, y1)
    o = .16
    for a, b, c, d in ((s0 + .4, s1 - .4, y1 - .32, y1 - .24), (s0 + .4, s1 - .4, y1 - 1.5, y1 - 1.42), (s0 + .4, s0 + .48, y1 - 1.5, y1 - .24), (s1 - .48, s1 - .4, y1 - 1.5, y1 - .24)):
        quad(m, f, WHITE, a, b, c, d, o)
    write(m, f, WHITE, 'ТЕХНІКА', s0 + .75, y1 - 1.25, .46, .78, .64, o + .01)
    write(m, f, WHITE, 'ДЛЯ ТВОГО ДОМУ', s0 + .5, y1 - 2.15, .24, .36, .34, o)
    f.shape(m, WHITE, [(s0 + .5, y0 + 2.2), (s1, y0 + 2.2), (s1, y0 + 4.45), (s0 + .5, y0 + 4.45), (s0 + .15, y0 + 3.3)], o)
    write(m, f, RED, '50%', s0 + 2.5, y0 + 3.2, .7, 1.05, .98, o + .02)
    write(m, f, 'metal_painted__7d6a94', 'ЗНИЖКИ', s0 + 1.9, y0 + 2.45, .33, .45, .46, o + .02)
    washer(m, f, s0 + .7, y0 + 3.2, .95, o + .02)
    disc(m, f, WHITE, s1 - 1.35, y0 + 1.3, .55, o)
    write(m, f, RED, '3', s1 - 1.55, y0 + .98, .4, .65, .5, o + .02)
    write(m, f, WHITE, 'ПОВЕРХ', s1 - 2.35, y0 + .2, .24, .34, .35, o)


def shoes(m, f, s0, s1, y0, y1, mat, faded=False):
    """A long purple board: a word in thin letters, the floor, a boot."""
    plate(m, f, mat, s0, s1, y0, y1)
    o, high, long = .16, y1 - y0, s1 - s0
    ink = 'metal_painted__9d9fc0' if faded else WHITE
    c = s0 + long * .05
    for k in (0, 1.4):
        f.shape(m, ink, [(c + k, y0 + high * .2), (c + k + 1.25, y0 + high * .2), (c + k + 1.25, y0 + high * .34), (c + k + .5, y0 + high * .46),
                         (c + k + .46, y0 + high * .82), (c + k, y0 + high * .82)], o)
    write(m, f, ink, 'ВЗУТТЯ', s0 + long * .33, y0 + high * .22, long * .045, high * .55, long * .06, o, bold=.12)
    write(m, f, ink, '2 ПОВЕРХ', s0 + long * .72, y0 + high * .55, long * .018, .5, long * .026, o)
    write(m, f, ink, 'ВЗУТТЯ І СУМКИ', s0 + long * .72, y0 + high * .25, long * .0105, .28, long * .0148, o)


def red_board(m, f, s0, s1, y0, y1):
    """The next board along Lesi Ukrainky street."""
    plate(m, f, RED, s0, s1, y0, y1)
    write(m, f, WHITE, 'ТЕХНІКА', s0 + (s1 - s0) * .1, y0 + (y1 - y0) * .3, (s1 - s0) * .085, (y1 - y0) * .42, (s1 - s0) * .118, .16)


def household(m, f, s0, s1, y0, y1):
    """The grey board over the shop windows."""
    plate(m, f, GREY, s0, s1, y0, y1, .2)
    write(m, f, 'metal_painted__8a4650', 'ПОБУТОВА ТЕХНІКА', s0 + .35, y1 - .8, .2, .42, .285, .22)
    write(m, f, 'metal_painted__25356b', 'ДІМ', s0 + 1.02, y0 + .42, .7, .95, 1.0, .22, bold=.24)
    write(m, f, BLUE, 'ДІМ', s0 + .95, y0 + .48, .7, .95, 1.0, .24, bold=.22)


def pharmacy(m, f, window, plaque):
    """The sticker in the narrow window and the plaque at the corner."""
    s0, s1, y0, y1 = window
    quad(m, f, RED, s0, s1, y0, y1, .03)
    s, wide = plaque
    plate(m, f, WHITE, s, s + wide, 2.03, 5.25, .1)
    for y in (2.03, 5.0):
        quad(m, f, RED, s, s + wide, y, y + .25, .11)
    for k, sign in enumerate('АПТЕКА'):                  # one letter under another
        write(m, f, RED, sign, s + wide / 2 - .15, 4.52 - .45 * k, .3, .34, .3, .11)
        write(m, f, WHITE, sign, (s0 + s1) / 2 - .22, y1 - .52 - .5 * k, .44, .4, .44, .05)
