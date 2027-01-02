"""The play itself: cuts a period into stints between faceoffs and lays every track on one clock."""
from dataclasses import dataclass, field

import numpy as np

from ice import (GOAL_X, RATE, around_net, bench_door, capped, chase, crease, formation, hermite, inside, nearest_dot, smooth)
from source import play_time

FASTEST = 9.5
GAP_S = 0.45
RELEASES = ('Play', 'Incomplete Play', 'Shot', 'Goal', 'Dump In/Out')


@dataclass
class Stint:
    period: int
    start: float
    end: float
    seen: list
    times: np.ndarray
    events: list
    dot: np.ndarray
    puck: np.ndarray = None
    tracks: dict = field(default_factory=dict)
    seen_share: dict = field(default_factory=dict)

    @property
    def n(self):
        return int(round((self.end - self.start) * RATE)) + 1

    def at(self, t):
        return int(np.clip(round((t - self.start) * RATE), 0, self.n - 1))


def cut(period, seen, events, length=1200):
    """One stint for every faceoff of the period."""
    times = play_time(seen)
    frames = np.array([s['frame'] for s in seen])
    stop = np.diff(frames) / RATE - np.diff(times)
    groups, current = [], None
    for e in events:
        if e['period'] != period:
            continue
        if e['kind'] == 'Faceoff Win':
            current = [e]
            groups.append(current)
        elif current is not None:
            current.append(e)
    bounds, first = [(0.0, 0)], 0
    for group in groups[1:]:
        t = group[0]['t'] + 0.5
        near = [j for j in range(first, len(stop))
                if stop[j] > 2.5 and times[j] - 2.5 < t < times[j + 1] + 2.5]
        if near:
            j = max(near, key=lambda j: stop[j])
            bounds.append((float(np.clip(t, times[j], times[j + 1])), j + 1))
        else:
            bounds.append((t, int(np.searchsorted(times, t))))
        first = bounds[-1][1]
    bounds.append((float(length), len(seen)))
    return [Stint(period, a, max(b, a + 0.5), seen[i:j], times[i:j], group, nearest_dot(group[0]['at']))
            for (a, i), (b, j), group in zip(bounds, bounds[1:], groups)]


def clean(t, xy, fastest):
    """Drops points that nobody could reach from both of their neighbours."""
    t, xy = np.asarray(t, float), np.asarray(xy, float)
    for _ in range(4):
        if len(t) < 4:
            break
        speed = np.hypot(*np.diff(xy, axis=0).T) / np.maximum(np.diff(t), 1 / RATE)
        bad = np.zeros(len(t), bool)
        bad[1:-1] = (speed[:-1] > fastest) & (speed[1:] > fastest)
        bad[0], bad[-1] = speed[0] > fastest, speed[-1] > fastest
        if not bad.any():
            break
        t, xy = t[~bad], xy[~bad]
    return t, xy


def on_grid(stint, t, xy, gap=GAP_S):
    """Places every 1/30 s and whether they were really seen."""
    grid = stint.start + np.arange(stint.n) / RATE
    t, keep = np.unique(t, return_index=True)
    xy = xy[keep]
    out = np.stack([np.interp(grid, t, xy[:, c]) for c in (0, 1)], 1)
    after = np.clip(np.searchsorted(t, grid), 0, len(t) - 1)
    before = np.clip(after - 1, 0, len(t) - 1)
    known = (t[after] - t[before] <= gap) & (grid >= t[0] - 0.02) & (grid <= t[-1] + 0.02)
    return out, known


def runs(mask):
    """Start and end (exclusive) of every run of True."""
    edge = np.flatnonzero(np.diff(np.concatenate([[0], mask.astype(int), [0]])))
    return list(zip(edge[::2], edge[1::2]))


def track_puck(stint):
    points = [(t, s['puck']) for s, t in zip(stint.seen, stint.times) if s['puck']]
    marks = [(0.0, stint.dot)]
    for e, following in zip(stint.events, stint.events[1:] + [None]):
        if e['at']:
            marks.append((e['t'] + 0.5 - stint.start, e['at']))
        if e['to'] and (following is None or following['t'] > e['t'] + 1):
            marks.append((e['t'] + 1.2 - stint.start, e['to']))
    marks = sorted([(min(max(t, 0), stint.n / RATE), p) for t, p in marks], key=lambda m: m[0])
    mt = np.array([m[0] for m in marks]) + np.arange(len(marks)) * 1e-4
    mp = np.array([m[1] for m in marks], float)
    grid = np.arange(stint.n) / RATE
    guess = np.stack([np.interp(grid, mt, mp[:, c]) for c in (0, 1)], 1)
    if len(points) < 5:
        stint.puck = inside(smooth(guess, 0.1), 0.05)
        return
    t, xy = clean([p[0] for p in points], [p[1] for p in points], 48)
    xy = np.stack([median(xy[:, c]) for c in (0, 1)], 1)
    puck, known = on_grid(stint, t, xy, 0.35)
    for a, b in runs(~known):
        # The events say where the puck was; the ends of the gap stay where it was seen.
        left = puck[a - 1] - guess[a - 1] if a else None
        right = puck[b] - guess[b] if b < len(puck) else None
        left, right = (right if left is None else left), (left if right is None else right)
        share = np.linspace(0, 1, b - a + 2)[1:-1, None]
        fade = np.exp(-np.minimum(np.arange(b - a), np.arange(b - a)[::-1]) / RATE / 0.8)[:, None]
        puck[a:b] = guess[a:b] + (left * (1 - share) + right * share) * fade
    lead = min(stint.n, 8)
    puck[:lead] += (stint.dot - puck[0]) * (1 - np.linspace(0, 1, lead))[:, None]
    stint.puck = inside(smooth(puck, 0.035), 0.04)


def median(v):
    padded = np.concatenate([[v[0]] * 2, v, [v[-1]] * 2])
    return np.median(np.stack([padded[k:k + len(v)] for k in range(5)]), 0)


def place_events(stint):
    """Finds the moment of each event: the puck and the player are at its place, and a release
    speeds the puck up."""
    speed = np.hypot(*np.gradient(stint.puck, 1 / RATE, axis=0).T)
    gain = np.array([speed[i:i + 7].mean() - speed[max(0, i - 7):i + 1].mean() for i in range(stint.n)])
    low = 0
    for e in stint.events:
        t = e['t'] + 0.5
        window = np.arange(max(low, stint.at(t - 1.3)), stint.at(t + 1.3) + 1)
        if e['kind'] == 'Faceoff Win' or not len(window) or not e['at']:
            e['i'] = min(stint.n - 1, max(low, stint.at(t) if e['kind'] != 'Faceoff Win' else 0))
        else:
            far = np.hypot(*(stint.puck[window] - e['at']).T)
            late = np.abs(window / RATE + stint.start - t)
            burst = gain[window] / 12 if e['kind'] in RELEASES else 0
            track = stint.tracks.get((e['team'], e['player']))
            reach = np.zeros(len(window)) if track is None else np.hypot(*(stint.puck[window] - track[window]).T)
            reach = np.where(np.isnan(reach), 9, reach)
            e['i'] = int(window[np.argmin(far / 2 + np.maximum(reach - 1, 0) / 1.5 + 0.6 * late - burst)])
        low = e['i'] + (e['kind'] in RELEASES)


def spans_on_ice(stint, shifts, key):
    spans = []
    for a, b in shifts.get((stint.period, key), []):
        a, b = max(a, stint.start), min(b + 0.5, stint.end)
        if b - a < 0.7:
            continue
        if spans and a - spans[-1][1] < 2.5:
            spans[-1][1] = max(b, spans[-1][1])
        else:
            spans.append([a, b])
    return spans


def follow(puck):
    """How a player nobody sees drifts with the play."""
    return smooth(puck * [0.6, 0.3], 0.9)


def track_players(stint, shifts, ways):
    drift = follow(stint.puck)
    for key in sorted({k for p, k in shifts if p == stint.period}):
        for a, b in spans_on_ice(stint, shifts, key):
            path, share = track_player(stint, key, a, b, drift, ways[key[0]])
            if path is None:
                continue
            old = stint.tracks.get(key)
            stint.tracks[key] = path if old is None else np.where(np.isnan(old), path, old)
            stint.seen_share[key] = share
    line_up(stint, ways)


def sightings(stint, key, a, b):
    t, xy, last = [], [], None
    for s, time in zip(stint.seen, stint.times):
        if key not in s['bodies'] or not a - 1.5 <= time <= b + 1.5:
            continue
        spots = s['bodies'][key]
        at = spots[0] if last is None else min(spots, key=lambda p: np.hypot(p[0] - last[0], p[1] - last[1]))
        t.append(time)
        xy.append(at)
        last = at
    return clean(t, xy, 13)


def track_player(stint, key, a, b, drift, way):
    """One player from the boards to the boards, or from faceoff to whistle; NaN while off the ice."""
    n, team = stint.n, key[0]
    door = bench_door(team)
    fresh, leaves = a > stint.start + 1.2, b < stint.end - 1.2
    if key[1] == 0:
        return track_keeper(stint, key, a, b, -way, fresh, leaves)
    t, xy = sightings(stint, key, a, b)
    path = np.full((n, 2), np.nan)
    i0, i1 = stint.at(a), stint.at(b)
    if len(t) < 4:
        if b - a < 4:
            return None, 0
        home = formation(stint.dot, way)[key[1] % 5]
        known = np.zeros(n, bool)
        middle = (i0 + i1) // 2
        path[middle] = inside(drift[middle] + [-4 * way, (key[1] % 3 - 1) * 5])
        known[middle] = True
        if not fresh:
            path[i0], known[i0] = home, True
    else:
        path, known = on_grid(stint, t, xy)
    spots = np.flatnonzero(known)
    first, last = spots[0], spots[-1]
    path[:first], path[last + 1:] = np.nan, np.nan
    speed = lambda i, j: capped((path[j] - path[i]) / max(1, j - i) * RATE, 7) if j > i else np.zeros(2)
    for g0, g1 in runs(~known[first:last + 1]):
        g0, g1 = g0 + first, g1 + first
        steps = g1 - g0 + 1
        if steps < 2.2 * RATE:
            v0, v1 = speed(max(first, g0 - 6), g0 - 1), speed(g1, min(last, g1 + 5))
            path[g0 - 1:g1 + 1] = hermite(path[g0 - 1], v0, path[g1], v1, steps)
        else:
            s = np.linspace(0, 1, steps + 1)[:, None]
            s = s * s * (3 - 2 * s)
            away0, away1 = path[g0 - 1] - drift[g0 - 1], path[g1] - drift[g1]
            path[g0 - 1:g1 + 1] = drift[g0 - 1:g1 + 1] + away0 * (1 - s) + away1 * s
    if fresh:
        need = int((np.hypot(*(path[first] - door)) / 6.2 + 0.6) * RATE)
        begin = max(0, min(i0, first - need))
        v = speed(first, min(last, first + 6))
        path[begin:first + 1] = hermite(door, (0, 2), path[first], v, first - begin) if first > begin else path[first]
    elif first > 0:
        path[:first] = drift[:first] + path[first] - drift[first]
    if leaves:
        need = int((np.hypot(*(path[last] - door)) / 5.6 + 0.6) * RATE)
        finish = min(n - 1, max(i1, last + need))
        v = speed(max(first, last - 6), last)
        if finish > last:
            path[last:finish + 1] = hermite(path[last], v, door, (0, -1.5), finish - last)
    elif last < n - 1:
        path[last + 1:] = drift[last + 1:] + path[last] - drift[last]
    on = ~np.isnan(path[:, 0])
    a0, b0 = runs(on)[0]
    free = smooth(chase(path[a0:b0], FASTEST), 0.11)
    on_bench = free[:, 1] < -12.6
    held = inside(free)
    for _ in range(3):
        held = smooth(chase(around_net(held), FASTEST), 0.1)
    path[a0:b0] = np.where(on_bench[:, None] & (np.abs(free[:, :1] - door[0]) < 2.5), free, held)
    return path, known.mean()


def track_keeper(stint, key, a, b, side, fresh, leaves):
    """A goalkeeper keeps the crease when the camera is elsewhere and where it saw him otherwise."""
    n, door = stint.n, bench_door(key[0])
    path = crease(smooth(stint.puck, 0.25), side)
    t, xy = sightings(stint, key, a, b)
    near = np.hypot(xy[:, 0] - side * GOAL_X, xy[:, 1]) < 5 if len(xy) else np.zeros(0, bool)
    share = 0
    if near.sum() > 3:
        seen, known = on_grid(stint, t[near], xy[near])
        trust = smooth(known.astype(float), 0.3)[:, None]
        path = path + (np.where(known[:, None], seen, path) - path) * np.minimum(trust, 0.75)
        share = known.mean()
    path = smooth(chase(path, 4.5), 0.14)
    path[:, 0] = side * np.minimum(side * path[:, 0], GOAL_X - 0.22)
    i0, i1 = stint.at(a), stint.at(b)
    if fresh:
        come = min(n - 1, i0 + int((np.hypot(*(path[i0] - door)) / 6 + 0.8) * RATE))
        path[i0:come + 1] = hermite(door, (0, 2), path[come], (0, 0), come - i0)
        path[:i0] = np.nan
    if leaves:
        gone = min(n - 1, i1 + int((np.hypot(*(path[i1] - door)) / 6.5 + 0.8) * RATE))
        path[i1:gone + 1] = hermite(path[i1], (0, 0), door, (0, -1), gone - i1)
        path[gone + 1:] = np.nan
    return path, share


def line_up(stint, ways):
    """Starts the stint in the places of a faceoff; the seen ways take over within two seconds."""
    first = stint.events[0]
    for team in (0, 1):
        spots = formation(stint.dot, ways[team])
        centre = (team, first['player'] if first['team'] == team else first['other'])
        keys = [k for k, path in stint.tracks.items() if k[0] == team and k[1] and not np.isnan(path[0, 0])]
        keys.sort(key=lambda k: k != centre)
        left = list(range(1, len(spots))) if centre in keys else list(range(len(spots)))
        pairs = [(centre, 0)] if centre in keys else []
        others = [k for k in keys if k != centre]
        options = sorted(((np.hypot(*(stint.tracks[k][0] - spots[s])) + (s > 4) * 9, k, s) for k in others for s in left))
        for _, k, s in options:
            if all(k != p[0] and s != p[1] for p in pairs):
                pairs.append((k, s))
        for key, s in pairs:
            path = stint.tracks[key]
            count = min(stint.n, int(2.1 * RATE))
            share = np.linspace(0, 1, count)
            share = (share * share * (3 - 2 * share))[:, None]
            path[:count] = spots[s] + (path[:count] - spots[s]) * share
