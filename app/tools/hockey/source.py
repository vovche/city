"""Reads one game of the Big Data Cup 2025 (tracking, events, shifts) into arrays in metres.

Rink space: x along the ice from the middle, y across, both as the broadcast camera sees them.
Time is the clock of the play: seconds since the start of a period while the clock runs.
"""
import csv
from collections import defaultdict
from pathlib import Path

import numpy as np

FOOT = 0.3048
PERIOD_S = 1200
FPS = 30
TEAMS = ('Home', 'Away')


def number(text):
    return 0 if text == 'Go' else int(float(text))


def clock(text):
    minutes, seconds = text.split(':')
    return PERIOD_S - 60 * int(minutes) - int(seconds)


def rows(path):
    with open(path, encoding='utf-8-sig') as file:
        yield from csv.DictReader(file)


def read_events(path):
    events = []
    for e in rows(path):
        spot = lambda a, b: [float(e[a]) * FOOT, float(e[b]) * FOOT] if e[a] and e[b] else None
        events.append(dict(
            period=int(e['Period']), t=clock(e['Clock']), kind=e['Event'],
            team=int(e['Team'] != e['Home_Team']), player=number(e['Player_Id']),
            at=spot('X_Coordinate', 'Y_Coordinate'), to=spot('X_Coordinate_2', 'Y_Coordinate_2'),
            other=number(e['Player_Id_2']) if e['Player_Id_2'] else None,
            detail=[e[f'Detail_{k}'] for k in range(1, 5)],
            score=[int(e['Home_Team_Goals']), int(e['Away_Team_Goals'])]))
    return events


def read_shifts(path, home):
    shifts = defaultdict(list)
    for s in rows(path):
        period, key = int(s['period']), (int(s['team_name'] != home), number(s['Player_Id']))
        shifts[period, key].append([clock(s['start_clock']), clock(s['end_clock'])])
    for spans in shifts.values():
        spans.sort()
    return shifts


def read_tracking(path):
    """Per period: the broadcast frame, its clock, and what was seen in it."""
    periods = defaultdict(list)
    last = None
    for r in rows(path):
        frame = int(r['Image Id'].rsplit('_', 1)[1])
        if frame != last:
            seen = dict(frame=frame, t=clock(r['Game Clock']), puck=None, bodies=defaultdict(list), goal=False)
            periods[int(r['Period'])].append(seen)
            last = frame
        if not r['Rink Location X (Feet)']:
            continue
        at = (float(r['Rink Location X (Feet)']) * FOOT, float(r['Rink Location Y (Feet)']) * FOOT)
        if r['Player or Puck'] == 'Puck':
            seen['puck'] = at
            seen['goal'] |= bool(r['Goal Score'])
        elif r['Player Id']:
            seen['bodies'][TEAMS.index(r['Team']), number(r['Player Id'])].append(at)
    return periods


def play_time(seen):
    """Seconds of the play for every frame: whole seconds of the clock made continuous."""
    frames = np.array([s['frame'] for s in seen], float)
    clocks = np.array([s['t'] for s in seen], float)
    times = np.zeros(len(seen))
    start = 0
    for i in range(1, len(seen) + 1):
        if i < len(seen):
            real = (frames[i] - frames[i - 1]) / FPS
            if real <= clocks[i] - clocks[i - 1] + 1.2:
                continue
        # One run of the clock: frames count the time, the clock only places it.
        part = slice(start, i)
        local = (frames[part] - frames[start]) / FPS
        offset = np.median(clocks[part] + 0.5 - local) if i - start > 60 else clocks[start] - local[0] + 0.5
        times[part] = local + offset
        start = i
    return np.clip(np.maximum.accumulate(times), 0, PERIOD_S)


def read_game(folder, name):
    base = Path(folder) / f'{name}.-.'.replace('.-.', '.')
    path = lambda kind: f'{base}{kind}.csv'
    events = read_events(path('Events'))
    home = next(rows(path('Events')))['Home_Team']
    return events, read_shifts(path('Shifts'), home), read_tracking(path('Tracking'))
