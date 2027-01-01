"""Parts the castle is put together of: round towers, brick crowns, shingle cones, walls, stairs."""
import math

from castle_kit import BRICK, DOWN, IRON, STONE, UP, WOOD, Hole, unit

# Share of the height at which a cone has shrunk to a share of its eave: swept out at the foot.
SWEPT = ((1.0, 0.0), (0.84, 0.065), (0.7, 0.16), (0.56, 0.3), (0.42, 0.47), (0.28, 0.66), (0.14, 0.85), (0.02, 1.0))
STRAIGHT = ((1.0, 0.0), (0.03, 1.0))


def polar(c, r, angle):
    return c[0] + r * math.cos(angle), c[1] + r * math.sin(angle)


def circle(c, r, sides, turn=0.0):
    """Clockwise on the map, so that each side is seen from outside left to right."""
    return [polar(c, r, turn - 2 * math.pi * k / sides) for k in range(sides)]


class Opening:
    """An opening of a round wall: `az` degrees from east towards south, the rest as in Hole."""

    def __init__(self, az, y, w, h, arch=0.0, **more):
        self.az, self.args, self.more = az, (y, w, h, arch), more


def ring(m, mat, c, tiers, sides, openings=(), turn=0.0, smooth=True):
    """A round or many-sided wall from [(radius, y), ...] listed bottom to top."""
    step = 2 * math.pi / sides
    for (r0, y0), (r1, y1) in zip(tiers, tiers[1:]):
        low, high = circle(c, r0, sides, turn), circle(c, r1, sides, turn)
        for k in range(sides):
            middle = turn - step * (k + 0.5)
            holes = []
            for o in openings:
                y, w, h, arch = o.args
                off = (math.radians(o.az) - middle + math.pi) % (2 * math.pi) - math.pi
                if abs(off) <= step / 2 + 1e-9 and y0 <= y < y1:
                    # Left to right on the outside is against the angle.
                    s = max(-1, min(1, -off / (step / 2))) * max(0.0, r0 * step / 2 - w / 2 - 0.06)
                    holes.append(Hole(s, y, w, h, arch, **o.more))
            m.panel(mat, low[k], low[(k + 1) % sides], y0, y1, holes, high[k], high[(k + 1) % sides],
                    u0=(k + 0.5) * step * r0, axis=c if smooth else None)


def annulus(m, mat, c, r0, r1, y, sides, out=UP, turn=0.0):
    a, b = circle(c, r0, sides, turn), circle(c, r1, sides, turn)
    for k in range(sides):
        j = (k + 1) % sides
        m.face(mat, [(a[k][0], y, a[k][1]), (a[j][0], y, a[j][1]), (b[j][0], y, b[j][1]), (b[k][0], y, b[k][1])], out)


def cone(m, mat, c, r, y, height, sides, curve=SWEPT, turn=0.0, soffit=0.0):
    """Shingle roof: courses run round it, texture metres along the slope."""
    down = 0.0
    if not m.full and len(curve) > 4:
        curve = curve[:1] + curve[2:6:2] + curve[-1:]
    if m.full:
        annulus(m, WOOD, c, soffit or r - 0.9, r, y, sides, DOWN, turn)
        annulus_edge(m, mat, c, r, y, sides, turn)
    for (s0, t0), (s1, t1) in zip(curve, curve[1:]):
        r0, r1, y0, y1 = r * s0, r * s1, y + height * t0 + 0.12, y + height * t1 + 0.12
        slope = math.hypot(r0 - r1, y1 - y0)
        low, high = circle(c, r0, sides, turn), circle(c, r1, sides, turn)
        tilt = unit((y1 - y0, r0 - r1, 0))
        for k in range(sides):
            j = (k + 1) % sides
            pts = [(low[k][0], y0, low[k][1]), (low[j][0], y0, low[j][1]),
                   (high[j][0], y1, high[j][1]), (high[k][0], y1, high[k][1])]
            out = unit((sum(p[0] for p in pts) / 4 - c[0], 0, sum(p[2] for p in pts) / 4 - c[1]))
            width = 2 * math.pi / sides
            uvs = [((k + d) * width * q, -v) for d, q, v in ((0, r0, down), (1, r0, down), (1, r1, down + slope),
                                                             (0, r1, down + slope))]
            normals = None
            if m.full and sides > 12:
                normals = [unit((math.cos(a) * tilt[0], tilt[1], math.sin(a) * tilt[0]))
                           for a in (turn - width * (k + d) for d in (0, 1, 1, 0))]
            m.face(mat, pts, (out[0] * tilt[0], tilt[1], out[2] * tilt[0]), uvs, normals)
        down += slope


def annulus_edge(m, mat, c, r, y, sides, turn):
    a = circle(c, r, sides, turn)
    for k in range(sides):
        m.panel(mat, a[k], a[(k + 1) % sides], y, y + 0.12)


def vane(m, c, y, turn=0.5, height=2.7):
    """Forged banner with a forked tail under a star."""
    m.beam(IRON, (c[0], y - 0.4, c[1]), (c[0], y + height, c[1]), 0.09)
    if not m.full:
        return
    d = (math.cos(turn), math.sin(turn))
    at = lambda s, h: (c[0] + d[0] * s, y + h, c[1] + d[1] * s)
    for out in ((-d[1], 0, d[0]), (d[1], 0, -d[0])):
        m.face(IRON, [at(0.1, 1.25), at(0.95, 1.25), at(0.95, 1.85), at(0.1, 1.85)], out)
        m.face(IRON, [at(0.95, 1.55), at(1.75, 1.42), at(1.2, 1.7), at(0.95, 1.85)], out)
    m.beam(IRON, at(-1.0, 1.4), at(0.1, 1.4), 0.05)
    for k in range(4):
        a = math.pi * k / 4
        x, h = math.cos(a) * 0.3, math.sin(a) * 0.3
        m.beam(IRON, at(-x, height - h), at(x, height + h), 0.05)
    ball(m, IRON, (c[0], y + 0.35, c[1]), 0.16)


def ball(m, mat, p, r, sides=8):
    c = (p[0], p[2])
    for a, b in ((-90, -30), (-30, 30), (30, 90)):
        (r0, y0), (r1, y1) = ((r * math.cos(math.radians(k)) + 1e-4, p[1] + r * math.sin(math.radians(k))) for k in (a, b))
        low, high = circle(c, r0, sides), circle(c, r1, sides)
        for k in range(sides):
            j = (k + 1) % sides
            pts = [(low[k][0], y0, low[k][1]), (low[j][0], y0, low[j][1]), (high[j][0], y1, high[j][1]),
                   (high[k][0], y1, high[k][1])]
            mid = tuple(sum(q[i] for q in pts) / 4 - p[i] for i in range(3))
            m.face(mat, pts, mid)


def brick_crown(m, c, r, out, y, top, sides, corbel=STONE):
    """Brick storey on an arched frieze of stone corbels: a pointed window over every second arch."""
    foot, spring = y + 0.55, y + 1.15
    if not m.full:
        ring(m, corbel, c, [(r, y), (out, spring)], sides)
        ring(m, BRICK, c, [(out, spring), (out, top)], sides,
             [Opening(math.degrees(2 * math.pi * (k + 0.5) / sides), spring + 0.6, 0.75, min(1.5, top - spring - 0.9))
              for k in range(sides)])
        return
    step = 2 * math.pi / sides
    annulus(m, corbel, c, r - 0.02, out, foot, sides, DOWN, step / 2)
    ring(m, corbel, c, [(r, y), (r, foot)], sides, turn=step / 2)
    face, half = circle(c, out, sides, step / 2), out * math.sin(step / 2)
    for k in range(sides):
        a, b = face[k], face[(k + 1) % sides]
        arch = Hole(0, foot, half * 1.35, 0.52, 0.4, back=corbel, deep=min(0.4, out - r - 0.05), trim=None)
        m.panel(corbel, a, b, foot, spring, [arch], u0=k * 2 * half)
        # Wedge under every pier of the frieze.
        angle = step / 2 - step * k
        tip, side = polar(c, r - 0.05, angle), (-math.sin(angle) * 0.2, math.cos(angle) * 0.2)
        p = polar(c, out, angle)
        near = [(tip[0] + side[0] * s, y, tip[1] + side[1] * s) for s in (-1, 1)]
        far = [(p[0] + side[0] * s, foot, p[1] + side[1] * s) for s in (-1, 1)]
        back = [(tip[0] + side[0] * s, foot, tip[1] + side[1] * s) for s in (-1, 1)]
        m.face(corbel, [near[0], near[1], far[1], far[0]], (math.cos(angle), -0.8, math.sin(angle)))
        for s in (0, 1):
            m.face(corbel, [near[s], far[s], back[s]], tuple(k * (2 * s - 1) for k in (side[0], 0, side[1])))
    high = min(1.45, top - spring - 1.05)
    windows = [Opening(math.degrees(step * (k + 0.5)), spring + 0.75, min(0.72, half), high, high / 3, pointed=True,
                       deep=0.55) for k in range(0, sides, 2)]
    ring(m, BRICK, c, [(out, spring), (out, spring + 0.3)], sides, turn=step / 2)
    ring(m, BRICK, c, [(out, spring + 0.3), (out, top)], sides,
         windows)
    annulus(m, BRICK, c, out - 0.02, out + 0.1, top - 0.2, sides, DOWN)
    ring(m, BRICK, c, [(out + 0.1, top - 0.2), (out + 0.1, top)], sides)


def band(m, mat, c, r, y, sides, height=0.22, out=0.1):
    """String course round a tower."""
    if m.full:
        annulus(m, mat, c, r - 0.05, r + out, y, sides, DOWN)
        annulus(m, mat, c, r - 0.05, r + out, y + height, sides)
        ring(m, mat, c, [(r + out, y), (r + out, y + height)], sides)
