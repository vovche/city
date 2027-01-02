"""Two referees and two linesmen: nobody tracked them, so they keep the places the rules give them."""
import numpy as np

from ice import BLUE_X, HALF_X, HALF_Y, chase, inside, smooth

RATE10 = 10
WALL = HALF_Y - 1.0
OFFICIAL = 2


def officials(puck, stops, n):
    """Ways of the four, 10 samples a second; `stops` are in the same samples."""
    play = smooth(puck, 1.1, RATE10)
    x, y = play.T
    away = smooth(np.tanh(-y / 4)[:, None], 1.5, RATE10)[:, 0]
    ways = [
        np.stack([-BLUE_X + 2.2 * np.tanh((x + BLUE_X) / 6), np.full(n, WALL)], 1),
        np.stack([BLUE_X + 2.2 * np.tanh((x - BLUE_X) / 6), np.full(n, -WALL)], 1),
        np.stack([np.clip(x - 3 + 9 * np.tanh(-x / 9), -HALF_X + 3.5, -1), away * (WALL - 0.4)], 1),
        np.stack([np.clip(x + 3 + 9 * np.tanh(-x / 9), 1, HALF_X - 3.5), away * (WALL - 0.4)], 1),
    ]
    for stop in stops:
        if stop['dot'] is None:
            continue
        dot, end = np.array(stop['dot']), stop['i'] + stop['n']
        begin = max(stop['i'] + 10, end - 85)
        one = min((0, 1), key=lambda k: np.hypot(*(ways[k][end - 20] - dot)))
        side = 1 if ways[one][end - 20][1] > dot[1] else -1
        t = np.arange(begin, min(n, end + 25))
        share = np.clip(np.minimum((t - begin) / 32, (end + 22 - t) / 20), 0, 1)
        share = (share * share * (3 - 2 * share))[:, None]
        ways[one][t] = ways[one][t] * (1 - share) + (dot + [0, side * 0.92]) * share
    out = {}
    for k, way in enumerate(ways):
        for stop in stops:
            # The officials rest during the intermissions as well.
            if stop['kind'] == 'break':
                way[stop['i'] + 200:stop['i'] + stop['n'] - 300] = [-9.5 + 1.2 * k, WALL]
        out[OFFICIAL, k + 1] = inside(smooth(chase(way, 7.5, RATE10), 0.25, RATE10), 0.4)
    return out
