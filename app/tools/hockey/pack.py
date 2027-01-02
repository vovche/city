"""Real hockey for the winter stadium: writes app/public/hockey/ from one game of the Big Data Cup 2025.

  uv run --with numpy python tools/hockey/pack.py FOLDER [NAME]      (from app/)

FOLDER holds NAME.Tracking.csv, NAME.Events.csv and NAME.Shifts.csv of
https://github.com/bigdatacup/Big-Data-Cup-2025/releases/tag/Data with the ".-." of their names
cut to "."; NAME is 2024-11-15.Team.D.@.Team.C. What the game reads is described in src/game/hockey.ts.
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np

import possession
from facing import all_looks
from ice import RATE, calm
from officials import OFFICIAL, officials
from play import cut, place_events, runs, track_players, track_puck
from source import read_game
from timeline import compose

OUT = Path(__file__).resolve().parents[2] / 'public' / 'hockey'
GAME = '2024-11-15.Team.D.@.Team.C'
SLOTS = 11
EMPTY = 255


def ways_of(period):
    """The home team attacks +x in the first and the third period, as the broadcast shows it."""
    home = 1 if period % 2 else -1
    return home, -home


def rebuild(folder, name):
    events, shifts, seen = read_game(folder, name)
    stints = []
    for period in (1, 2, 3):
        for stint in cut(period, seen[period], events):
            track_puck(stint)
            track_players(stint, shifts, ways_of(period))
            place_events(stint)
            possession.finish(stint, ways_of(period))
            stints.append(stint)
    return stints, compose(stints, ways_of)


def into_slots(tracks, team):
    """Each slot is one body at a time; a player keeps his until he sits down."""
    visits = sorted((a, b, key) for key, path in tracks.items() if key[0] == team for a, b in runs(~np.isnan(path[:, 0])))
    free, slots = [0] * SLOTS, [[] for _ in range(SLOTS)]
    for a, b, key in visits:
        order = [0] if key[1] == 0 and team < 2 else range(1 if team < 2 else 0, SLOTS)
        slot = next((k for k in order if free[k] <= a), None)
        assert slot is not None, ('too many on the ice', team, a / 10)
        slots[slot].append((a, b, key))
        free[slot] = b
    return [s for s in slots if s]


def main(folder, name=GAME):
    stints, evening = rebuild(folder, name)
    fine = evening.joined()
    n = evening.n // 3
    tracks = {key: calm(path[:n * 3:3]) for key, path in fine.items()}
    puck = np.concatenate(evening.puck)[:n * 3]
    height = np.concatenate(evening.height)[:n * 3]
    stops = [dict(s, i=s['i'] // 3, n=s['n'] // 3) for s in evening.stops]
    tracks.update(officials(puck[::3], stops, n))

    sides = np.full(n, -1.0)
    for at, period, *_ in evening.clock:
        sides[at // 3:] = -ways_of(period)[0]
    for stop in stops:
        if stop['kind'] == 'break':
            # Everybody comes back to the other end.
            sides[stop['i']:stop['i'] + stop['n'] // 2] *= -1
    looks = all_looks(tracks, puck[::3], evening.owner[:n * 3:3], sides)

    roster = sorted(tracks)
    index = {key: i for i, key in enumerate(roster)}
    slots = [slot for team in (0, 1, OFFICIAL) for slot in into_slots(tracks, team)]
    body = np.zeros((n, len(slots)), dtype=[('row', 'u1'), ('x', '<i2'), ('y', '<i2'), ('yaw', 'u1')])
    body['row'] = EMPTY
    slot_of = {}
    for s, visits in enumerate(slots):
        for a, b, key in visits:
            body['row'][a:b, s] = index[key]
            body['x'][a:b, s] = np.round(tracks[key][a:b, 0] * 100)
            body['y'][a:b, s] = np.round(tracks[key][a:b, 1] * 100)
            body['yaw'][a:b, s] = np.round(looks[key][a:b] / (2 * np.pi) * 256).astype(int) & 255
    flat = np.zeros(n * 3, dtype=[('x', '<i2'), ('y', '<i2'), ('z', 'u1'), ('owner', 'u1')])
    flat['x'], flat['y'] = np.round(puck.T * 100)
    flat['z'] = np.where(height < 0, EMPTY, np.round(np.clip(height, 0, 4) * 50))
    flat['owner'] = [EMPTY if key is None else index[key] for key in evening.owner[:n * 3]]
    OUT.mkdir(exist_ok=True)
    (OUT / 'skaters.bin').write_bytes(body.tobytes())
    (OUT / 'puck.bin').write_bytes(flat.tobytes())
    (OUT / 'match.json').write_text(json.dumps(describe(stints, evening, roster, index, len(slots), n), separators=(',', ':')) + '\n')
    print(f'{n / 600:.1f} min, {len(slots)} slots, {len(roster)} people, {len(evening.actions)} actions')


def describe(stints, evening, roster, index, slots, samples):
    seconds = lambda i: round(i / RATE, 2)
    actions = []
    for a in sorted(evening.actions, key=lambda a: a['i']):
        if a['key'] not in index:
            continue
        entry = [seconds(a['i']), index[a['key']], a['kind'], *([round(v, 2) for v in a['to']] if a['to'] else [0, 0])]
        more = [round(float(a[k]), 2) for k in ('up', 'length') if k in a]
        actions.append(entry + more)
    goals = [dict(t=seconds(s.scored['t']), row=index[s.scored['key']], team=s.scored['key'][0]) for s in stints if s.scored]
    saves = []
    for s in stints:
        for a in s.actions:
            if a['kind'] == 'save':
                shot = s.puck[max(0, a['i'] - a['lead'])]
                saves.append((np.hypot(shot[0] - a['to'][0], shot[1] - a['to'][1]), s.offset + a['i'], a['key']))
    cuts = [dict(t=seconds(i), row=index[key], goal=False) for far, i, key in sorted(saves)[:7]]
    cuts += [dict(t=g['t'], row=g['row'], goal=True) for g in goals]
    boxes = []
    for s in stints:
        for e in s.events:
            key = (e['team'], e['player'])
            if e['kind'] != 'Penalty Taken' or key not in index or e['detail'][0].startswith('Too many'):
                continue
            begin = s.offset + s.n + 6 * RATE
            boxes.append([index[key], seconds(begin), seconds(begin + 120 * RATE), e['detail'][0]])
    return dict(
        source='Stathletes Big Data Cup 2025, 2024-11-15 Team D @ Team C', samples=samples, slots=slots,
        people=[dict(team=t, number=k, goalie=k == 0 and t < 2, left=possession.shoots((t, k)) > 0) for t, k in roster],
        clock=[[seconds(i), period, round(t, 2), running, kind] for i, period, t, running, kind in evening.clock],
        goals=goals, cuts=sorted(cuts, key=lambda c: c['t']), boxes=boxes, actions=actions)


if __name__ == '__main__':
    main(*sys.argv[1:])
