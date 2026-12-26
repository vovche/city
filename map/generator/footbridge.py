"""Shapes of a footbridge and what stands around it: plank deck, post railings, gas pipe on a
truss, fences and the plain houses seen across.

`add(material, a, b, c)` receives triangles with outward winding. A frame is (x, z, ux, uz):
`s` runs along (ux, uz), `v` to its right.
"""
import math

PLANK_M = 0.2
PLANK_GAP_M = 0.015
PLANK_THICK_M = 0.07
POST_M = 0.1
POST_STEP_M = 1.5
RAIL_H_M = 1.1
WIRE_HEIGHTS_M = (0.2, 0.42, 0.64, 0.86)
PIPE_M = 0.18
TRUSS_DEPTH_M = 0.55
TRUSS_BAY_M = 1.1
BEARER_DEPTH_M = 0.28


def at(frame, s, v):
    x, z, ux, uz = frame
    return (x + ux * s - uz * v, z + uz * s + ux * v)


def quad(add, material, a, b, c, d):
    add(material, a, b, c)
    add(material, a, c, d)


def solid(add, material, bottom, top):
    """A box-like solid from four bottom and four top corners, both in (s, v) order."""
    quad(add, material, *bottom)
    quad(add, material, top[0], top[3], top[2], top[1])
    for i in range(4):
        j = (i + 1) % 4
        quad(add, material, bottom[j], bottom[i], top[i], top[j])


def beam(add, material, a, b, width, depth):
    """A bar from a to b (3D points, not vertical); `a[1]`, `b[1]` are its underside."""
    dx, dz = b[0] - a[0], b[2] - a[2]
    length = math.hypot(dx, dz) or 1.0
    rx, rz = -dz / length * width / 2, dx / length * width / 2
    ring = [(a, -1), (b, -1), (b, 1), (a, 1)]
    bottom = [(p[0] + rx * k, p[1], p[2] + rz * k) for p, k in ring]
    solid(add, material, bottom, [(x, y + depth, z) for x, y, z in bottom])


def post(add, material, x, z, base, top, size, frame):
    bottom = []
    for s, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        px, pz = at((x, z, frame[2], frame[3]), s * size / 2, v * size / 2)
        bottom.append((px, base, pz))
    solid(add, material, bottom, [(px, top, pz) for px, _, pz in bottom])


def point(frame, s, v, y):
    x, z = at(frame, s, v)
    return (x, y, z)


def deck(add, frame, length, width, height):
    """Cross planks on two bearers, railings on both sides; `height(s)` is the walking surface."""
    half = width / 2
    count = int(length / PLANK_M)
    step = length / count
    for i in range(count):
        s0 = -length / 2 + i * step
        s1 = s0 + step - PLANK_GAP_M
        corners = [(s0, -half), (s1, -half), (s1, half), (s0, half)]
        top = [point(frame, s, v, height(s)) for s, v in corners]
        # A fence material would turn each plank into a blocking panel at runtime.
        solid(add, 'balcony_board', [(x, y - PLANK_THICK_M, z) for x, y, z in top], top)
    posts = max(2, round(length / POST_STEP_M))
    marks = [-length / 2 + 0.1 + (length - 0.2) * i / posts for i in range(posts + 1)]
    for side in (1, -1):
        rail_v = side * (half - POST_M / 2)
        for a, b in zip(marks, marks[1:]):
            for offset, material, size in ([(RAIL_H_M, 'traffic_body', 0.09)]
                                           + [(h, 'traffic_body', 0.012) for h in WIRE_HEIGHTS_M]):
                beam(add, material, point(frame, a, rail_v, height(a) + offset),
                     point(frame, b, rail_v, height(b) + offset), size, size * 0.8)
            beam(add, 'door_wood', point(frame, a, side * (half - 0.35), height(a) - BEARER_DEPTH_M),
                 point(frame, b, side * (half - 0.35), height(b) - BEARER_DEPTH_M),
                 0.16, BEARER_DEPTH_M - PLANK_THICK_M)
        for s in marks:
            x, z = at(frame, s, rail_v)
            post(add, 'traffic_body', x, z, height(s) - PLANK_THICK_M, height(s) + RAIL_H_M,
                 POST_M, frame)


def pipe(add, frame, v, reach, y, ground):
    """Yellow pipe on a rusty truss between concrete posts, going into the ground at both ends."""
    supports = (-reach + 1.0, 0.0, reach - 1.0)
    for s in supports:
        x, z = at(frame, s, v)
        post(add, 'bridge_concrete', x, z, ground(x, z) - 1.0, y - 0.12, 0.32, frame)
        post(add, 'roof_metal_brown', x, z, y - 0.5, y - 0.1, 0.36, frame)
    beam(add, 'gas_pipe', point(frame, -reach, v, y), point(frame, reach, v, y), PIPE_M, PIPE_M)
    for s in (-reach, reach):
        x, z = at(frame, s, v)
        post(add, 'gas_pipe', x, z, ground(x, z) - 0.2, y + PIPE_M, PIPE_M, frame)
    low, high = y - TRUSS_DEPTH_M, y - 0.1
    for first, last in zip(supports, supports[1:]):
        bays = max(1, round((last - first) / TRUSS_BAY_M))
        step = (last - first) / bays
        for level in (low, high):
            beam(add, 'roof_metal_brown', point(frame, first, v, level),
                 point(frame, last, v, level), 0.08, 0.08)
        for i in range(bays):
            a, b = first + i * step, first + (i + 1) * step
            ends = (low, high) if i % 2 == 0 else (high, low)
            beam(add, 'roof_metal_brown', point(frame, a, v, ends[0]),
                 point(frame, b, v, ends[1]), 0.05, 0.07)


def sheet_fence(add, a, b, base_a, base_b, height, material, cap=None):
    """Corrugated sheet between two ground points: ribs every third of a metre."""
    beam(add, material, (a[0], base_a - 0.1, a[1]), (b[0], base_b - 0.1, b[1]), 0.05, height + 0.1)
    length = math.hypot(b[0] - a[0], b[1] - a[1])
    frame = (a[0], a[1], (b[0] - a[0]) / length, (b[1] - a[1]) / length)
    for i in range(int(length / 0.33) + 1):
        t = i * 0.33 / length
        x, z = at(frame, i * 0.33, 0)
        base = base_a + (base_b - base_a) * t
        post(add, material, x, z, base - 0.1, base + height, 0.09, frame)
    if cap:
        beam(add, cap, (a[0], base_a + height, a[1]), (b[0], base_b + height, b[1]), 0.5, 0.06)


def house(add, item, base):
    """A one-storey house with a hip roof and windows on every side; returns its corners."""
    frame = (item['x'], item['z'], math.cos(item['yaw']), math.sin(item['yaw']))
    hl, hw, eave = item['length'] / 2, item['width'] / 2, base + item['walls']
    ring = [(-hl, -hw), (hl, -hw), (hl, hw), (-hl, hw)]
    solid(add, item['wall'], [point(frame, s, v, base - 0.5) for s, v in ring],
          [point(frame, s, v, eave) for s, v in ring])
    over = 0.45
    low = [point(frame, s + math.copysign(over, s), v + math.copysign(over, v), eave)
           for s, v in ring]
    ridge = max(0.5, hl - hw)
    r0, r1 = point(frame, -ridge, 0, eave + hw * 0.75), point(frame, ridge, 0, eave + hw * 0.75)
    quad(add, item['roof'], low[0], r0, r1, low[1])
    quad(add, item['roof'], low[2], r1, r0, low[3])
    add(item['roof'], low[1], r1, low[2])
    add(item['roof'], low[3], r0, low[0])
    quad(add, item['roof'], *low)
    for i, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        outward = (0, -1) if i == 0 else (1, 0) if i == 1 else (0, 1) if i == 2 else (-1, 0)
        span = math.hypot(b[0] - a[0], b[1] - a[1])
        for k in range(int(span // 2.6)):
            t = (k + 0.5) / int(span // 2.6)
            s, v = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            s, v = s + outward[0] * 0.03, v + outward[1] * 0.03
            tx, tv = (b[0] - a[0]) / span, (b[1] - a[1]) / span
            for half, y0, y1, material, lift in ((0.6, 0.85, 2.15, item['trim'], 0.0),
                                                 (0.48, 0.97, 2.03, 'window_glass', 0.02)):
                corners = [(s - tx * half + outward[0] * lift, v - tv * half + outward[1] * lift),
                           (s + tx * half + outward[0] * lift, v + tv * half + outward[1] * lift)]
                p, q = [point(frame, cs, cv, base + y0) for cs, cv in corners]
                quad(add, material, p, q, (q[0], base + y1, q[2]), (p[0], base + y1, p[2]))
    return [at(frame, s, v) for s, v in ring]
