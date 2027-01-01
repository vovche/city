"""Who has the puck, and a puck that looks like it: on the blade of its holder, straight in a pass,
off the ice in a shot."""
import numpy as np

from ice import GOAL_X, RATE, chase, inside, smooth
from play import RELEASES

REACH = (0.8, 1.5)
SHOT_MPS = {'Slapshot': 37, 'Snapshot': 30, 'Wristshot': 28, 'Deflection': 24, 'Bat': 16, 'Fan': 14, 'Wrap around': 12}
LEFT_SHOTS = 0.62


def roll(*numbers):
    """A fixed number 0 … 1 for these numbers."""
    h = 0x9E3779B9
    for n in numbers:
        h = (h + (int(n) & 0xffffffff)) & 0xffffffff
        h = ((h ^ (h >> 16)) * 0x45D9F3B) & 0xffffffff
        h = ((h ^ (h >> 16)) * 0x45D9F3B) & 0xffffffff
        h ^= h >> 16
    return h / 0xffffffff


def shoots(key):
    """+1: the blade is on the left side of the body."""
    return 1 if roll(key[0] + 3, key[1]) < LEFT_SHOTS else -1


def find_holds(stint):
    """[key, from, to] in samples, in order and apart."""
    holds, events = [], stint.events
    gap = {key: np.nan_to_num(np.hypot(*(stint.puck - path).T), nan=99) for key, path in stint.tracks.items()}
    for n, e in enumerate(events):
        key = (e['team'], e['player'])
        if key not in gap or e['kind'] in ('Faceoff Win', 'Penalty Taken'):
            continue
        floor = (holds[-1][2] + 4) if holds else 0
        if e['kind'] in RELEASES:
            i1, i0 = e['i'], e['i']
            quick = e['kind'] in ('Shot', 'Goal') and (e['detail'][3] == 't' or e['detail'][0] in ('Deflection', 'Bat'))
            earliest = max(floor, i1 - (2 if quick else 20 * RATE))
            while i0 > earliest and gap[key][i0 - 1] < 3.1:
                i0 -= 1
            for before in events[max(0, n - 3):n]:
                if (before['team'], before['player']) == key and before['kind'] not in RELEASES and not quick:
                    i0 = min(i0, max(floor, before['i']))
        else:
            following = events[n + 1] if n + 1 < len(events) else None
            if following and (following['team'], following['player']) == key:
                continue
            last = min((following['i'] - 4) if following else stint.n - 1, e['i'] + 2 * RATE)
            i0 = i1 = max(floor, e['i'])
            while i1 < last and gap[key][i1 + 1] < 2.6:
                i1 += 1
        if i1 >= i0 >= floor:
            if holds and holds[-1][0] == key and i0 - holds[-1][2] < 8 and events[n - 1]['kind'] not in RELEASES:
                holds[-1][2] = i1
            else:
                holds.append([key, i0, i1])
    return holds


def blade_way(stint, key, i0, i1):
    """From the holder to the puck while it is held."""
    path = stint.tracks[key]
    part = slice(i0, i1 + 1)
    velocity = np.gradient(smooth(path[max(0, i0 - 9):i1 + 10], 0.2), 1 / RATE, axis=0)
    velocity = np.nan_to_num(velocity[i0 - max(0, i0 - 9):][:i1 + 1 - i0])
    way = np.nan_to_num(stint.puck[part] - path[part])
    way = smooth(way, 0.18) if len(way) > 5 else way
    far, angle = np.hypot(*way.T), np.arctan2(way[:, 1], way[:, 0])
    speed, heading = np.hypot(*velocity.T), np.arctan2(velocity[:, 1], velocity[:, 0])
    turn = np.angle(np.exp(1j * (angle - heading)))
    side = shoots(key)
    moving = np.clip((speed - 1.2) / 2, 0, 1)
    ahead = np.clip(0.45 * np.clip(turn, -1.1, 1.1) + 0.55 * side * 0.42, -0.95, 0.95)
    turn = turn * (1 - moving) + ahead * moving
    # Short touches from side to side while there is time for them.
    seconds = np.arange(i0, i1 + 1) / RATE
    room = np.clip(np.minimum(seconds - seconds[0], seconds[-1] - seconds) / 0.4, 0, 1)
    turn = turn + room * np.clip(1.25 - speed / 7, 0.25, 1) * 0.17 * np.sin(seconds * 2 * np.pi * (1.3 + 0.5 * roll(key[1], i0)))
    far = np.clip(far, *REACH)
    if len(turn) > 5:
        unit = smooth(np.stack([np.cos(heading + turn), np.sin(heading + turn)], 1), 0.07)
        far = smooth(far[:, None], 0.15)[:, 0]
    else:
        unit = np.stack([np.cos(heading + turn), np.sin(heading + turn)], 1)
    return unit / np.maximum(np.hypot(*unit.T), 1e-3)[:, None] * far[:, None]


def hold_puck(stint):
    """Moves the seen puck to the blades; between two holds the correction fades into the next."""
    stint.holds = find_holds(stint)
    n = stint.n
    stint.owner = [None] * n
    shift = np.zeros((n, 2))
    fixed = np.zeros(n, bool)
    for key, i0, i1 in stint.holds:
        place = stint.tracks[key][i0:i1 + 1] + blade_way(stint, key, i0, i1)
        good = ~np.isnan(place[:, 0])
        shift[i0:i1 + 1][good] = (place - stint.puck[i0:i1 + 1])[good]
        fixed[i0:i1 + 1] = good
        for i in np.flatnonzero(good):
            stint.owner[i0 + i] = key
    fixed[0] = True
    at = np.flatnonzero(fixed)
    for c in (0, 1):
        shift[:, c] = np.interp(np.arange(n), at, shift[at, c])
    puck = stint.puck + shift
    for e in stint.events:
        if e['kind'] == 'Play' and e['detail'][0] == 'Direct':
            to = next((h for h in stint.holds if h[1] > e['i']), None)
            if to and 3 < to[1] - e['i'] < 2 * RATE:
                a, b = e['i'], to[1]
                line = puck[a] + (puck[b] - puck[a]) * np.linspace(0, 1, b - a + 1)[:, None]
                if np.hypot(*(line - puck[a:b + 1]).T).max() < 3:
                    puck[a:b + 1] = line
    # A puck knocked along the boards stays inside them.
    stint.puck = inside(puck, 0.04)
    stint.height = np.zeros(n)
    stint.actions = []


def act(stint, i, key, kind, to=None, **more):
    stint.actions.append(dict(i=int(i), key=key, kind=kind, to=None if to is None else [float(v) for v in to], **more))


def shoot(stint, e, way):
    """Draws the flight of a shot and tells the goalkeeper when and where it comes."""
    i, n, puck = e['i'], stint.n, stint.puck
    key, style, where = (e['team'], e['player']), e['detail'][0], e['detail'][1]
    lot = lambda salt: roll(stint.period, i, salt)
    goal, guard = e['kind'] == 'Goal', (1 - e['team'], 0)
    keeper = stint.tracks.get(guard)
    start = puck[i].copy()
    line = way * GOAL_X
    saved = where == 'On Net' and not goal and keeper is not None and not np.isnan(keeper[i, 0])
    if goal:
        up = [0.05, 0.3, 0.55, 0.85][int(lot(1) * 4)] if style != 'Bat' else 0.1
        end = np.array([line, (0.62 if lot(2) > 0.5 else -0.62) * (0.7 + 0.4 * lot(3))])
    elif saved:
        up = [0.06, 0.12, 0.45, 0.75, 1.05][int(lot(1) * 5)]
        end = np.array([line - way * 1.25, np.clip(keeper[min(n - 1, i + 9), 1] + (lot(2) - 0.5) * 1.5, -1.25, 1.25)])
    elif where == 'Missed':
        later = puck[min(n - 1, i + int(0.9 * RATE)), 1]
        up = 0.2 + 1.2 * lot(1)
        end = np.array([way * 30.2, np.sign(later if abs(later) > 0.3 else lot(2) - 0.5) * np.clip(abs(later), 1.5, 5)])
    else:
        act(stint, i, key, 'slap' if style == 'Slapshot' else 'shot', [line, 0])
        return
    steps = max(3, int(np.ceil(np.hypot(*(end - start)) / SHOT_MPS.get(style, 28) * RATE)))
    act(stint, i, key, 'tip' if style in ('Deflection', 'Bat') else 'slap' if style == 'Slapshot' else 'shot', end)
    if keeper is not None:
        act(stint, i + steps, guard, 'beaten' if goal else 'save' if saved else 'watch', end, up=round(up, 2), lead=steps)
    share = np.arange(steps + 1) / steps
    last = min(n - 1, i + steps)
    count = last - i + 1
    puck[i:last + 1] = (start + (end - start) * share[:, None])[:count]
    rise = up * (share * (1.35 - 0.35 * share))
    stint.height[i:last + 1] = rise[:count]
    if goal:
        rest = np.array([line + way * 0.72, end[1] * 0.85])
        k = np.minimum(np.arange(n - last) / 6, 1)[:, None]
        puck[last:] = end + (rest - end) * k
        stint.height[last:] = up * np.clip(1 - np.arange(n - last) / 9, 0, 1) ** 2
        stint.scored = dict(i=i + steps, key=key, rest=rest.tolist(), end=end.tolist(), up=up)
        for j in range(i, n):
            stint.owner[j] = None
        return
    fall = np.arange(n - last) / RATE
    stint.height[last:] = np.maximum(stint.height[last:], np.maximum(0, up - 4.9 * fall**2))
    # After a save or the boards the puck finds its way back to where it was seen.
    following = next((h[1] for h in stint.holds if h[1] > last), n)
    until = min(n, max(last + 2, min(following, last + int(1.1 * RATE))))
    k = np.linspace(0, 1, until - last)
    puck[last:until] = end + (puck[last:until] - end) * (k * k * (3 - 2 * k))[:, None]


def finish(stint, ways):
    hold_puck(stint)
    stint.scored = None
    for e in stint.events:
        key = (e['team'], e['player'])
        if e['kind'] in ('Shot', 'Goal'):
            shoot(stint, e, ways[e['team']])
        elif e['kind'] in RELEASES:
            act(stint, e['i'], key, 'dump' if e['kind'] == 'Dump In/Out' else 'pass', e['to'] or stint.puck[min(stint.n - 1, e['i'] + 15)])
        elif e['kind'] == 'Takeaway':
            act(stint, e['i'], key, 'poke', e['at'])
        elif e['kind'] == 'Faceoff Win':
            act(stint, 0, key, 'faceoff', stint.dot)
            act(stint, 0, (1 - e['team'], e['other']), 'faceoff', stint.dot)
    shots = np.zeros(stint.n, bool)
    for a in stint.actions:
        if a['kind'] in ('shot', 'slap', 'tip'):
            shots[a['i']:a['i'] + RATE] = True
    stint.puck = np.where(shots[:, None], stint.puck, chase(stint.puck, 38))
    stint.puck = stint.puck if stint.scored else inside(stint.puck, 0.03)
