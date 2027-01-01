"""Sizes of the rink in metres and small helpers for paths on it. y < 0 is the side of the benches."""
import numpy as np

RATE = 30
HALF_X, HALF_Y, CORNER = 30.48, 12.95, 8.53
GOAL_X = 27.13
BLUE_X = 7.62
DOTS = [(0, 0)] + [(sx * x, sy * 6.71) for x in (6.1, 21.03) for sx in (-1, 1) for sy in (-1, 1)]
BENCH_Y = -HALF_Y - 0.75


def bench_door(team):
    """The door of a team in the boards: the home bench is on the left of the camera."""
    return np.array([-4.6 if team == 0 else 4.6, BENCH_Y])


def nearest_dot(at):
    return np.array(min(DOTS, key=lambda dot: np.hypot(dot[0] - at[0], dot[1] - at[1])), float)


def inside(points, margin=0.45):
    """Moves points into the rounded rink, `margin` metres from its boards, and out of the nets."""
    p = np.array(points, float)
    hx, hy, r = HALF_X - margin, HALF_Y - margin, CORNER - margin
    p[..., 0] = np.clip(p[..., 0], -hx, hx)
    p[..., 1] = np.clip(p[..., 1], -hy, hy)
    cx, cy = hx - r, hy - r
    dx, dy = np.abs(p[..., 0]) - cx, np.abs(p[..., 1]) - cy
    far = np.hypot(dx, dy)
    out = (dx > 0) & (dy > 0) & (far > r)
    scale = np.where(out, r / np.maximum(far, 1e-6), 1)
    p[..., 0] = np.where(out, np.sign(p[..., 0]) * (cx + dx * scale), p[..., 0])
    p[..., 1] = np.where(out, np.sign(p[..., 1]) * (cy + dy * scale), p[..., 1])
    return p


def around_net(points, margin=0.4):
    """Skaters go round a net, never through it: each point moves to the nearest free side."""
    p = np.array(points, float)
    side, end = np.where(p[..., 0] >= 0, 1, -1), np.abs(p[..., 0]) - GOAL_X
    half, front, back = 0.92 + margin, -0.1 - margin / 2, 1.12 + margin
    ways = np.stack([half - np.abs(p[..., 1]), end - front, back - end])
    way = np.where(ways.min(0) > 0, ways.argmin(0), -1)
    p[..., 1] = np.where(way == 0, np.where(p[..., 1] >= 0, half, -half), p[..., 1])
    p[..., 0] = np.where(way == 1, side * (GOAL_X + front), np.where(way == 2, side * (GOAL_X + back), p[..., 0]))
    return p


def smooth(values, seconds, rate=RATE):
    """Gaussian along the time axis that keeps both ends in place."""
    sigma = seconds * rate
    reach = int(np.ceil(3 * sigma))
    v = np.asarray(values, float)
    if len(v) < 3 or reach < 1:
        return v.copy()
    k = np.exp(-0.5 * (np.arange(-reach, reach + 1) / sigma) ** 2)
    k /= k.sum()
    flat = v.reshape(len(v), -1)
    first, last = flat[0], flat[-1]
    at = np.arange(-reach, len(v) + reach)
    # Odd reflection: the slope at the ends stays.
    inner = flat[np.clip(np.abs(at), 0, len(v) - 1)]
    over = at > len(v) - 1
    inner[over] = flat[np.clip(2 * (len(v) - 1) - at[over], 0, len(v) - 1)]
    inner[at < 0] = 2 * first - inner[at < 0]
    inner[over] = 2 * last - inner[over]
    out = np.stack([np.convolve(inner[:, c], k, 'valid') for c in range(flat.shape[1])], 1)
    return out.reshape(v.shape)


def chase(points, fastest, rate=RATE):
    """The same way for somebody who cannot go faster than that, m/s."""
    out, step = np.array(points, float), fastest / rate
    for i in range(1, len(out)):
        way = out[i] - out[i - 1]
        far = np.hypot(way[0], way[1])
        if far > step:
            out[i] = out[i - 1] + way * (step / far)
    return out


def hermite(p0, v0, p1, v1, n):
    """n + 1 points from p0 to p1 in n steps of the clock, with speeds in m/s at both ends."""
    t = np.linspace(0, 1, n + 1)[:, None]
    d = n / RATE
    p0, v0, p1, v1 = (np.asarray(a, float) for a in (p0, v0, p1, v1))
    return ((2 * t**3 - 3 * t**2 + 1) * p0 + (t**3 - 2 * t**2 + t) * d * v0
            + (-2 * t**3 + 3 * t**2) * p1 + (t**3 - t**2) * d * v1)


def capped(v, most):
    speed = np.hypot(*v)
    return np.asarray(v) * min(1, most / max(speed, 1e-6))


def ease(n):
    t = np.linspace(0, 1, n)
    return t * t * (3 - 2 * t)


def formation(dot, way):
    """Where a team lines up for a faceoff, the centre first; `way` is the side it attacks."""
    x, y = float(dot[0]), float(dot[1])
    side = 1 if y >= 0 else -1
    spots = [(x - way * 0.92, y), (x - way * 1.5, y + 5.1), (x - way * 1.5, y - 5.1)]
    if x * way > 15:
        # The points wait at the blue line for a puck drawn back.
        spots += [(way * 9.2, y - side * 1.5), (way * 9.2, -side * 5), (x - way * 5, y)]
    else:
        spots += [(x - way * 6.8, y + 3), (x - way * 6.8, y - 3.2), (x - way * 9.5, y)]
    return inside(np.array(spots), 0.8)


def crease(puck, side, out=1.25):
    """The goalkeeper's place between the puck and the net on `side` (±1)."""
    net = np.array([side * GOAL_X, 0.0])
    way = puck - net
    far = np.maximum(np.hypot(way[..., 0], way[..., 1]), 0.1)[..., None]
    # Out to meet a shot from far away, on the line when the puck is behind the net or beside it.
    deep = np.clip(way[..., 0] * -side / 6, 0, 1)[..., None]
    at = net + way / far * (0.35 + (out - 0.35) * deep)
    at[..., 0] = side * np.minimum(side * at[..., 0], GOAL_X - 0.3)
    at[..., 1] = np.clip(at[..., 1], -0.95, 0.95)
    return at


def calm(path, fastest=11.0, rate=10):
    """Takes out the leaps of the tracking: nobody skates faster, so the way round a leap is spread wider."""
    path = path.copy()
    for _ in range(400):
        step = np.hypot(*np.diff(path, axis=0).T) * rate
        step[np.isnan(step)] = 0
        at = int(np.argmax(step))
        if step[at] <= fastest:
            break
        here = ~np.isnan(path[:, 0])
        for wide in range(2, 60):
            a, b = at, at + 1
            while a > 0 and here[a - 1] and at - a < wide:
                a -= 1
            while b + 1 < len(path) and here[b + 1] and b - at <= wide:
                b += 1
            if np.hypot(*(path[b] - path[a])) * rate / (b - a) < 0.72 * fastest:
                break
        t = np.linspace(0, 1, b - a + 1)[:, None]
        line = path[a] + (path[b] - path[a]) * t
        path[a:b + 1] = line
    return path
