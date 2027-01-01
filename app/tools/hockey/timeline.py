"""The whole evening on one clock: stints as they were played, and between them what the clock does
not show: whistles, line changes, goals celebrated, faceoffs, intermissions. Made up, but short."""
import numpy as np

from ice import (HALF_Y, RATE, around_net, bench_door, chase, ease, formation, hermite, inside, smooth)
from play import runs
from possession import roll

INTRO_S, BREAK_S, FINAL_S = 42, 300, 45
WHISTLE_S, FOUL_S, GOAL_S = 12.5, 17, 27


class Evening:
    def __init__(self):
        self.n, self.tracks, self.puck, self.height = 0, {}, [], []
        self.owner, self.clock, self.actions, self.stops = [], [], [], []

    def add(self, tracks, puck, height, owner):
        """Everybody's ways over the same number of samples; `height` < 0: no puck on the ice."""
        n = len(puck)
        for key, path in tracks.items():
            self.tracks.setdefault(key, []).append((self.n, path))
        self.puck.append(puck)
        self.height.append(height)
        self.owner += owner
        self.n += n

    def act(self, i, key, kind, to=None, **more):
        self.actions.append(dict(i=self.n + int(i), key=key, kind=kind, to=to, **more))

    def joined(self):
        out = {}
        for key, parts in self.tracks.items():
            out[key] = np.full((self.n, 2), np.nan)
            for at, path in parts:
                out[key][at:at + len(path)] = path
        return out


def ends(stint, last):
    """Places and speeds of everybody on the ice at the first or the last sample."""
    i, j = (stint.n - 1, max(0, stint.n - 7)) if last else (0, min(6, stint.n - 1))
    out = {}
    for key, path in stint.tracks.items():
        if np.isnan(path[i, 0]):
            continue
        v = (path[i] - path[j]) / (i - j) * RATE if i != j and not np.isnan(path[j, 0]) else np.zeros(2)
        out[key] = (path[i], v * min(1, 8 / max(np.hypot(*v), 1e-6)))
    return out


def wander(p0, v0, p1, n, salt, still=1.2):
    """Coasts after the whistle, then takes an easy curve to the next place and waits there."""
    wait = min(int(still * RATE), n // 4)
    go = n - wait
    across = np.array([-(p1 - p0)[1], (p1 - p0)[0]])
    across = across / max(np.hypot(*across), 1)
    half = int(go * 0.55)
    middle = p0 + (p1 - p0) * 0.5 + v0 * 0.35 + across * (salt - 0.5) * 4
    speed = (p1 - p0) / (go / RATE) * 1.1
    path = np.concatenate([hermite(p0, v0, middle, speed, half)[:-1],
                           hermite(middle, speed, p1, (0, 0), go - half), np.repeat(p1[None], wait, 0)])
    return path[:n]


def leave(p0, v0, door, n, pace=4.3):
    steps = min(n - 1, int((np.hypot(*(p0 - door)) / pace + 1.6) * RATE))
    path = np.full((n, 2), np.nan)
    path[:steps + 1] = hermite(p0, v0, door, (0, -1), steps)
    return path


def enter(door, p1, n, late=1.5, lap=None, pace=4.6):
    """`lap`: a place to skate round on the way in."""
    stops = [door] + ([lap] if lap is not None else []) + [p1]
    far = sum(np.hypot(*(b - a)) for a, b in zip(stops, stops[1:]))
    steps = min(n - 1 - int(late * RATE), int((far / pace + 1.8) * RATE))
    path = np.full((n, 2), np.nan)
    begin = n - 1 - int(late * RATE) - steps
    if lap is None:
        way = hermite(door, (0, 2.5), p1, (0, 0), steps)
    else:
        half = int(steps * np.hypot(*(lap - door)) / far)
        v = (p1 - door) / max(np.hypot(*(p1 - door)), 1) * pace
        way = np.concatenate([hermite(door, (0, 3), lap, v, half)[:-1], hermite(lap, v, p1, (0, 0), steps - half)])
    path[begin:begin + steps + 1] = way
    path[begin + steps + 1:] = p1
    return path


def tidy(tracks, stay=()):
    """Inside the boards, round the nets and not through each other; both ends stay in place."""
    keys = [k for k in tracks]
    n = len(next(iter(tracks.values())))
    for _ in range(3):
        block = np.stack([tracks[k] for k in keys])
        push = np.zeros_like(block)
        for a in range(len(keys)):
            for b in range(a + 1, len(keys)):
                way = block[a] - block[b]
                far = np.hypot(*way.T)
                near = np.nan_to_num(np.maximum(0, 1.05 - far), nan=0)
                move = np.nan_to_num(way / np.maximum(far, 0.05)[:, None]) * near[:, None] / 2
                push[a] += move
                push[b] -= move
        for k, key in enumerate(keys):
            path = tracks[key]
            for a, b in runs(~np.isnan(path[:, 0])):
                edge = np.minimum(np.arange(b - a) + (0 if a == 0 else 99), np.arange(b - a)[::-1] + (0 if b == n else 99))
                loose = np.clip(edge / 12, 0, 1)[:, None]
                wanted = path[a:b] + push[k, a:b]
                ice = path[a:b, 1] > -HALF_Y + 0.9
                free = around_net(inside(wanted)) if key[1] else inside(wanted)
                wanted = np.where(ice[:, None], free, wanted)
                path[a:b] = path[a:b] + (smooth(wanted, 0.12) - path[a:b]) * loose
    return tracks


def dead_puck(before, dot, n, scored):
    """Slides on after the whistle, is picked up, and falls on the dot at the end."""
    puck, height = np.repeat(dot[None], n, 0), np.full(n, -1.0)
    if before is not None:
        at, v, lies = before
        keep = min(n - RATE, int((15 if scored else 3.2) * RATE))
        t = np.arange(keep) / RATE
        puck[:keep] = at if scored else inside(at + v * (1 - np.exp(-3 * t))[:, None] / 3, 0.04)
        height[:keep] = lies
    fall = min(n, int(0.46 * RATE))
    t = np.arange(fall)[::-1] / RATE
    height[n - fall:] = np.maximum(0, 1.05 - 4.9 * (0.46 - t) ** 2)
    return puck, height


def party(first, scored, n, tracks):
    """The scorer glides to the glass, the others come to hug."""
    key, team = scored['key'], scored['key'][0]
    if key not in first:
        return []
    way = np.sign(scored['end'][0])
    side = np.sign(first[key][0][1]) or 1
    corner = np.array([way * (19 + 4 * roll(key[1], 5)), side * 11.6])
    until, happy = int(12.5 * RATE), []
    for m, (other, (p, v)) in enumerate(sorted(first.items(), key=lambda a: a[0] != key)):
        if other[0] != team or other[1] == 0:
            continue
        angle = 2.4 * m
        spot = corner if other == key else inside(corner + np.array([np.cos(angle), -side * abs(np.sin(angle))]) * 1.15, 0.4)
        come = min(until - RATE, int((1.6 + np.hypot(*(spot - p)) / 6) * RATE))
        path = tracks[other]
        ahead = path[until:].copy()
        path[:come + 1] = hermite(p, v, spot, (0, 0), come)
        path[come:until] = spot
        rest = ahead[~np.isnan(ahead[:, 0])]
        goal = rest[-1] if len(rest) else bench_door(team)
        path[until:] = wander(spot, np.zeros(2), goal, n - until, 0.5)
        happy.append((other, m))
    return happy


def between(evening, stint, following, kind, ways):
    """Everything from a whistle to the next faceoff; either side may be missing."""
    length = {'start': INTRO_S, 'whistle': WHISTLE_S + 4 * roll(evening.n), 'foul': FOUL_S,
              'goal': GOAL_S, 'break': BREAK_S, 'end': FINAL_S}[kind]
    n = int(length * RATE)
    first = ends(stint, True) if stint else {}
    last = ends(following, False) if following else {}
    tracks = {}
    for m, key in enumerate(sorted(set(first) | set(last))):
        door, salt = bench_door(key[0]), roll(evening.n, *key)
        gone = None
        if key in first and (key not in last or kind == 'break'):
            gone = leave(*first[key], door, n)
        if key in first and key in last and kind != 'break':
            tracks[key] = wander(*first[key], last[key][0], n, salt)
        elif key in last:
            home = -ways[key[0]]
            lap = np.array([home * (9 + 12 * salt), 9 * (roll(*key, 2) - 0.35)])
            come = enter(door, last[key][0], n, 1.5 + 1.5 * salt, lap if kind in ('start', 'break') else None)
            tracks[key] = come if gone is None else np.where(np.isnan(come), gone, come)
        else:
            tracks[key] = gone
    happy = []
    if kind == 'goal':
        happy = party(first, stint.scored, n, tracks)
    if kind == 'end':
        # The winners go to their goalkeeper.
        for m, (key, (p, v)) in enumerate(sorted(first.items())):
            if key[0] == 0 and key[1]:
                spot = first.get((0, 0), (np.array([-ways[0] * 25.5, 0]),))[0] + np.array([ways[0] * (1 + 0.5 * (m % 3)), (m % 4 - 1.5) * 0.9])
                come = int((1 + np.hypot(*(spot - p)) / 5.5) * RATE)
                tracks[key] = np.concatenate([hermite(p, v, spot, (0, 0), come), leave(spot, np.zeros(2), bench_door(0), n - come - 1)
                                              if n - come - 1 < 0 else np.repeat(spot[None], n - come - 1, 0)])
                tracks[key][int(25 * RATE):] = leave(spot, np.zeros(2), bench_door(0), n - int(25 * RATE))
                happy.append((key, m))
    tidy(tracks)
    for key, m in happy:
        evening.act(int((0.15 + 0.5 * (m > 0) * roll(*key)) * RATE), key, 'cheer', length=11.5 if kind == 'goal' else 23)
    if stint:
        v = (stint.puck[-1] - stint.puck[max(0, stint.n - 6)]) / min(5, stint.n - 1) * RATE
        rest = (np.array(stint.scored['rest']), v, 0.0) if stint.scored else (stint.puck[-1], v * min(1, 15 / max(np.hypot(*v), 1e-6)), 0.0)
    else:
        rest = None
    puck, height = dead_puck(rest, following.dot if following else np.zeros(2), n, bool(stint and stint.scored))
    if not following:
        height[int(4 * RATE):] = -1
    evening.stops.append(dict(i=evening.n, n=n, kind=kind, dot=following.dot.tolist() if following else None))
    evening.add(tracks, puck, height, [None] * n)


def compose(stints, ways_of):
    """`ways_of(period)`: the side each team attacks."""
    evening, before = Evening(), None
    for stint in stints:
        if before is None:
            kind = 'start'
        elif before.period != stint.period:
            kind = 'break'
        elif before.scored:
            kind = 'goal'
        else:
            kind = 'foul' if any(e['kind'] == 'Penalty Taken' for e in before.events) else 'whistle'
        evening.clock.append([evening.n, before.period if before else 1, before.end if before else 0, 0, kind])
        between(evening, before, stint, kind, ways_of(stint.period))
        evening.clock.append([evening.n, stint.period, stint.start, 1, 'play'])
        for a in stint.actions:
            evening.act(**{k: v for k, v in a.items()})
        if stint.scored:
            stint.scored['t'] = evening.n + stint.scored['i']
        stint.offset = evening.n
        evening.add(stint.tracks, stint.puck, stint.height, stint.owner)
        before = stint
    evening.clock.append([evening.n, 3, before.end, 0, 'end'])
    between(evening, before, None, 'end', ways_of(3))
    return evening
