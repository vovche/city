"""Which way everybody looks. Tracking has no poses, so it follows from the play: skaters face their
way, but turn round to keep the puck before them when they give ground. 10 samples a second."""
import numpy as np

from ice import GOAL_X, smooth
from play import runs

RATE10 = 10
TURN_COST = 2.6


def angle(v):
    return np.arctan2(v[..., 1], v[..., 0])


def apart(a, b):
    return np.abs(np.angle(np.exp(1j * (a - b))))


def backwards(cost):
    """The cheapest row of states: 0 forwards, 1 backwards; a change costs TURN_COST."""
    n = len(cost)
    best, origin = cost[0].copy(), np.zeros((n, 2), int)
    for i in range(1, n):
        other = best[::-1] + TURN_COST
        origin[i] = np.where(other < best, [1, 0], [0, 1])
        best = np.minimum(best, other) + cost[i]
    state = np.zeros(n, int)
    state[-1] = int(np.argmin(best))
    for i in range(n - 1, 0, -1):
        state[i - 1] = origin[i, state[i]]
    return state


def look(path, puck, team_has, own_side):
    """Yaw of one skater for a run of samples on the ice; 0 looks along +x."""
    velocity = smooth(np.gradient(path, 1 / RATE10, axis=0), 0.16, RATE10) if len(path) > 2 else np.zeros_like(path)
    speed, way = np.hypot(*velocity.T), angle(velocity)
    to_puck = angle(puck - path)
    far = np.hypot(*(puck - path).T)
    home = np.sign(velocity[:, 0]) == np.sign(own_side)
    forwards = apart(way, to_puck) * 0.16 * (far > 1.6)
    back = (apart(way + np.pi, to_puck) * 0.16 + 0.13 + 0.05 * np.maximum(0, speed - 5)
            + 0.35 * team_has + 0.2 * ~home + 0.3 * (far < 1.6))
    state = backwards(np.stack([forwards, back], 1) * np.clip(speed / 2, 0.05, 1)[:, None])
    going = way + state * np.pi
    still = np.clip((speed - 0.7) / 1.5, 0, 1)
    unit = lambda a: np.stack([np.cos(a), np.sin(a)], 1)
    mixed = unit(going) * still[:, None] + unit(to_puck) * (1 - still[:, None]) * (1.001 - still[:, None])
    mixed = smooth(mixed, 0.17, RATE10)
    return np.unwrap(angle(mixed))


def guard(path, puck, side):
    """A goalkeeper squares up to the puck but never turns his back to the play."""
    to_puck = angle(smooth(puck - path, 0.12, RATE10))
    out = np.pi if side > 0 else 0
    turn = np.clip(np.angle(np.exp(1j * (to_puck - out))), -1.35, 1.35)
    return out + smooth(turn, 0.1, RATE10)


def all_looks(tracks, puck, owner, sides):
    """`sides`: for every sample the side (±1) of the home team's own net."""
    out = {}
    has = np.array([-1 if key is None else key[0] for key in owner])
    for key, path in tracks.items():
        yaw = np.full(len(path), np.nan)
        for a, b in runs(~np.isnan(path[:, 0])):
            own = sides[a:b] * (1 if key[0] == 0 else -1)
            part = look(path[a:b], puck[a:b], has[a:b] == key[0], own)
            if key[1] == 0 and key[0] < 2:
                near = np.hypot(path[a:b, 0] - own * GOAL_X, path[a:b, 1]) < 4.5
                keeper = np.zeros(b - a)
                for c, d in runs(near):
                    keeper[c:d] = guard(path[a + c:a + d], puck[a + c:a + d], own[c])
                part = np.where(near, keeper, part)
                unit = smooth(np.stack([np.cos(part), np.sin(part)], 1), 0.12, RATE10)
                part = np.unwrap(angle(unit))
            yaw[a:b] = part
        out[key] = yaw
    return out
