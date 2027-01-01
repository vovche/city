"""What the two gilded soldiers wear and hold, cut with sharp edges: lapels, shoulder straps, buckle, bag, the stick
grenade and the submachine gun with its drum (photograph c12-hrush-74/02). Places as in soldiers_memorial_figures."""
import math

from castle_kit import cross, unit

THROWER_CLOTH = (                                           # (u, h) corners of flat pieces that lie on the coat
    ((.1, 1.64), (.045, 1.53), (.15, 1.435), (.255, 1.59)), ((.27, 1.58), (.3, 1.44), (.43, 1.545), (.335, 1.64)))
KNEELER_CLOTH = (((.145, .9), (.14, .7), (.25, .72), (.235, .9)), ((.37, .87), (.345, .67), (.44, .74), (.43, .86)))
MUZZLE, STOCK = (.45, .29, .62), (.36, .41, .0)


def add(p, *steps):
    return tuple(v + sum(d[k] * s for d, s in steps) for k, v in enumerate(p))


def brick(c, axes, half):
    """A box with its own axes: rows of (points, side, no normals)."""
    out = []
    for k in range(3):
        a, b = axes[(k + 1) % 3], axes[(k + 2) % 3]
        p, q = half[(k + 1) % 3], half[(k + 2) % 3]
        for sign in (1, -1):
            mid = add(c, (axes[k], half[k] * sign))
            out.append(([add(mid, (a, p * i), (b, q * j)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
                        tuple(v * sign for v in axes[k]), None))
    return out


def rod(a, b, rows, sides=10):
    """A turned body from a to b: rows of (share of the way, radius), closed at both ends."""
    ahead = unit(tuple(q - p for p, q in zip(a, b)))
    side = unit(cross(ahead, (.3, .1, 1) if abs(ahead[2]) < .9 else (0, 1, 0)))
    up = cross(side, ahead)
    turns = [(math.cos(math.tau * k / sides), math.sin(math.tau * k / sides)) for k in range(sides)]
    around = [add((0, 0, 0), (side, c), (up, s)) for c, s in turns]
    loops = [[add(a, (tuple(q - p for p, q in zip(a, b)), t), (n, r)) for n in around] for t, r in rows]
    out = []
    for (t0, r0), (t1, r1), low, high in zip(rows, rows[1:], loops, loops[1:]):
        for k in range(sides):
            i = (k + 1) % sides
            if t1 == t0:
                out.append(([low[k], low[i], high[i], high[k]], tuple(v * (r0 - r1) for v in ahead), None))
            else:
                out.append(([low[k], low[i], high[i], high[k]], add(around[k], (around[i], 1)),
                            [around[k], around[i], around[i], around[k]]))
    return out + [(loops[0], tuple(-v for v in ahead), None), (loops[-1], ahead, None)]


def patch(corners, front, body, lift=.014, cuts=3):
    """A flat piece of cloth that lies on the coat, with an edge all round."""
    place = lambda p, d: (front(round(p[0], 4), round(p[1], 4), body) + d, p[1], p[0])
    out = []
    for k in range(1, len(corners) - 1):
        at = lambda i, j: tuple(p + (q - p) * i / cuts + (r - p) * j / cuts for p, q,
                                r in zip(corners[0], *corners[k:k + 2]))
        for i in range(cuts):
            for j in range(cuts - i):
                out.append(([place(at(*q), lift) for q in ((i, j), (i + 1, j), (i, j + 1))], (1, .2, 0), None))
                if i + j < cuts - 1:
                    out.append(([place(at(*q), lift) for q in ((i + 1, j), (i + 1, j + 1), (i, j + 1))], (1, .2, 0),
                                None))
    middle = [sum(p[k] for p in corners) / len(corners) for k in (0, 1)]
    for a, b in zip(corners, corners[1:] + corners[:1]):
        steps = [tuple(p + (q - p) * k / cuts for p, q in zip(a, b)) for k in range(cuts + 1)]
        away = (0, (a[1] + b[1]) / 2 - middle[1], (a[0] + b[0]) / 2 - middle[0])
        for p, q in zip(steps, steps[1:]):
            out.append(([place(p, lift), place(q, lift), place(q, -.03), place(p, -.03)], away, None))
    return out


def brow(f, u):
    """Height of a helmet's edge over the middle of the head: lower over the ears and the nape."""
    return .038 + .1 * max(0.0, f) - .1 * max(0.0, -f) - .3 * max(0.0, abs(u) - .07)


def helmet(head, sides=32, steps=8):
    """A steel helmet: a smooth shell, a rolled brim, closed underneath."""
    zero = head.outer(0, 0, 0)
    turned = lambda n: unit(tuple(p - q for p, q in zip(head.outer(*n), zero)))
    loops = []
    for k in range(sides):
        c, s = math.cos(math.tau * k / sides), math.sin(math.tau * k / sides)
        edge = brow(.13 * c, .11 * s)
        wide = 1.1 + .05 * c
        line = [(.9, edge + .006, (-c, -1, -s)), (wide - .012, edge - .009, (0, -1, 0)), (wide, edge - .004, (c, 0, s)),
                (wide - .012, edge + .003, (.4 * c, 1, .4 * s)), (1.0, edge + .016, (c, .6, s))]
        for j in range(steps):
            h = edge + .02 + (.177 - edge - .02) * math.sin(math.pi / 2 * j / (steps - 1))
            r = math.sqrt(max(0, 1 - ((min(h, .177) - .052) / .1251) ** 2)) if h > .052 else 1
            line.append((r, h, (r * c / .134, (h - .052) / .0156 if h > .052 else 0, r * s / .114)))
        loops.append([(head.outer(-.006 + .134 * r * c, h, .114 * r * s), turned(n)) for r, h, n in line])
    out = []
    for low, high in zip(loops, loops[1:] + loops[:1]):
        for j in range(len(low) - 1):
            four = low[j], high[j], high[j + 1], low[j + 1]
            out.append(([p for p, _ in four], tuple(sum(v) for v in zip(*(n for _, n in four))), [n for _, n in four]))
        out.append(([low[0][0], high[0][0], head.outer(0, .07, 0)], turned((0, -1, 0)), None))
    return out


def belt(body, h0, h1, lift=.013, sides=40):
    """A belt round the standing figure, laid on its coat."""
    def reach(turn, h):
        c, s, r = math.cos(turn), math.sin(turn), .06
        while body(-.15 + c * r, h, .2 + s * r) < 0 and r < .4:
            r += .004
        return r - .002
    rows = []
    for k in range(sides + 1):
        turn = math.tau * k / sides
        c, s, r = math.cos(turn), math.sin(turn), reach(turn, (h0 + h1) / 2)
        rows.append([(-.15 + c * q, h, .2 + s * q) for q, h in ((r - .04, h0), (r + lift, h0), (r + lift, h1),
                                                                (r - .04, h1))])
    out = []
    for k, (p, q) in enumerate(zip(rows, rows[1:])):
        turn = math.tau * (k + .5) / sides
        for j, away in enumerate(((0, -1, 0), (math.cos(turn), 0, math.sin(turn)), (0, 1, 0))):
            out.append(([p[j], q[j], q[j + 1], p[j + 1]], away, None))
    return out


def strap(a, b, wide, up, stripes):
    """A shoulder strap from the neck a to the shoulder b with raised stripes at its end."""
    ahead = unit(tuple(q - p for p, q in zip(a, b)))
    side = unit(cross(ahead, up))
    up = cross(side, ahead)
    up = up if up[1] > 0 else tuple(-v for v in up)
    long = math.dist(a, b) / 2
    c = add(a, (ahead, long))
    out = brick(c, (ahead, up, side), (long, .009, wide))
    for k in range(stripes):
        out += brick(add(c, (ahead, long * (.84 - .26 * k)), (up, .01)), (ahead, up, side), (.007, .006, wide * .92))
    return out


def gun(full):
    """The submachine gun: stock, receiver, slotted jacket, sights, drum."""
    ahead = unit(tuple(q - p for p, q in zip(STOCK, MUZZLE)))
    side = unit(cross(ahead, (0, 1, 0)))
    side = side if side[0] > 0 else tuple(-v for v in side)
    up = cross(side, ahead)
    up = up if up[1] > 0 else tuple(-v for v in up)
    axes, at = (ahead, up, side), lambda s, h=0.0, o=0.0: add(STOCK, (ahead, s), (up, h), (side, o))
    long = math.dist(STOCK, MUZZLE)
    drum = at(.1, -.13)
    out = brick(at(long / 2), axes, (long / 2, .028, .024))
    out += rod(add(drum, (side, -.04)), add(drum, (side, .045)), [(0, .1), (1, .1)], 20 if full else 8)
    if not full:
        return out
    out += brick(at(.12, .004), axes, (.14, .037, .03)) + brick(at(-.1, -.035), axes, (.09, .03, .02))
    out += rod(add(drum, (side, .045)), add(drum, (side, .056)), [(0, .075), (1, .07)], 20)
    out += rod(add(drum, (side, .056)), add(drum, (side, .066)), [(0, .022), (1, .018)], 10)
    for k in range(5):
        out += brick(at(.33 + .07 * k, .004, .0255), axes, (.022, .009, .003))
    out += brick(at(.2, .046), axes, (.02, .012, .012)) + brick(at(long - .03, .04), axes, (.008, .016, .005))
    return out + rod(at(long), at(long + .012), [(0, .013), (1, .013)], 8)


def grenade(full):
    """A wooden handle and the smooth can on its upper end."""
    foot, top = (-.085, 1.86, -.462), (-.08, 2.2, -.468)
    rows = [(0, .024), (.66, .029), (.68, .033), (.68, .05), (.72, .054), (.97, .052), (1, .045)]
    return rod(foot, top, rows if full else [(0, .035), (.68, .035), (.68, .055), (1, .055)], 14 if full else 6)


def gear(full, front, bodies, heads, gold, dark):
    """Rows of (material, points, side, normals)."""
    out = [(gold, *row) for row in grenade(full) + gun(full)]
    if not full:
        return out + [(gold, *row) for head in heads for row in helmet(head, 10, 4)]
    thrower, kneeler, coat, knee = bodies
    flat = [piece for head in heads for piece in helmet(head)]
    edges = []
    for shapes, body in ((THROWER_CLOTH, thrower), (KNEELER_CLOTH, kneeler)):
        for corners in shapes:
            rows = patch(corners, front, body, .034)
            flat += [row for row in rows if row[1][0]]
            edges += [row for row in rows if not row[1][0]]
    flat += strap((-.14, 1.668, .09), (-.15, 1.648, -.05), .036, (0, 1, 0), 3)
    flat += strap((-.14, 1.668, .3), (-.15, 1.648, .44), .036, (0, 1, 0), 3)
    flat += strap((.245, .94, .12), (.25, .915, -.04), .045, (.35, 1, 0), 2)
    flat += strap((.13, .925, .39), (.1, .915, .5), .036, (.3, 1, 0), 2)
    flat += belt(coat, 1.235, 1.292) + brick((front(.245, 1.264, coat) + .008, 1.264, .245),
                                             ((1, 0, 0), (0, 1, 0), (0, 0, 1)),
                                             (.016, .036, .04))
    tilt = (.0, .99, .14), (.25, -.136, .958)               # the bag on the hip: up and along
    out_ = cross(tilt[1], tilt[0])
    out_ = out_ if out_[0] > 0 else tuple(-v for v in out_)
    c = front(-.19, .36, knee), .36, -.19
    flat += brick(add(c, (out_, .01)), (out_, *tilt), (.05, .075, .095))
    edges += brick(add(c, (out_, .035), (tilt[0], .035)), (out_, *tilt), (.032, .045, .1))
    return out + [(gold, *row) for row in flat] + [(dark, *row) for row in edges]
