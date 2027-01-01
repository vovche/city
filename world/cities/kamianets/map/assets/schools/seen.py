"""Schools described from open photographs. Sources and dates are in notes.md."""
import math

WHITE = 'plaster_smooth__e8eaee'


def frame(a, b):
    """Metres along a street front from `a` towards `b` and into the plot -> map metres."""
    length = math.dist(a, b)
    d = (b[0] - a[0]) / length, (b[1] - a[1]) / length
    return d, lambda s, o: (a[0] + d[0] * s + d[1] * o, a[1] + d[1] * s - d[0] * o)


def lyceum():
    """Lesi Ukrainky 29: rough plaster, white strips, a gabled porch and two tall stair windows."""
    porch, pitch = 21.8, 2.7
    axes = [porch + (i + .5) * pitch for i in range(-8, 7)]
    stairs = {axes[3], axes[12]}
    rows, strips = [], [[s + pitch / 2, .16, 'plaster_smooth__f4f5f3'] for s in axes[:-1]]
    for s in axes:
        if s in stairs:
            rows.append([s, .9, 1.5, 8.6])
            continue
        rows += [[s, .8 + 3.4 * i, 1.8, 2.05] for i in range(3) if i or abs(s - porch) > 3]
    _, at = frame((733.9306, -641.8), (736.7506, -599.55))
    side = dict(kind='plain', edge=0, width=1.5)
    return dict(
        storey=3.4, wall='plaster_worn__e2dccb', base='brick_red__8a4e3d', plinth=.8, sill=.8,
        window=[1.8, 2.05], bay=2.9, pipes=True, roof='hip', pitch=20, roof_mat='metal_profiled__8a8d8c',
        wings=[[at(0, 7), at(42.36, 7), 14], [at(5.9, 7), at(5.9, 19.32), 11.8, dict(joined=(True, False))],
               [at(35.1, 7), at(35.1, 19.32), 14.5, dict(joined=(True, False), pitch=18)]],
        doors=[dict(side, s=(porch - 1.25) / 42.34, gable=[3.15, 2.8, 3.0, 4.35], shift=1.25,
                    roof='metal_profiled__8a8d8c', boards='wood_planks__8a5a2a', front='plaster_smooth__d5d9d8'),
               dict(side, s=(porch + 1.25) / 42.34)],
        edges={0: dict(openings=rows, strips=strips)})


BLUE, BRICK = 'brick_silicate__3f447c', 'brick_silicate__c0b7a8'
STREET = (-404.6782, -670.2664), (-384.0266, -733.8)
STOREY = 3.95


def special(south):
    """Skoropadskoho 20 and 22 are one house: 25 axes between blue glazed piers, a gateway in the middle."""
    d, at = frame(*STREET)
    length = 32.28 if south else 34.53
    piers = [.4, 18.2, 31.85] if south else [3.75, 16.75, 34.13]
    groups = [(.8, 17.8, 7), (18.6, 31.45, 5)] if south else [(4.15, 16.35, 5), (17.15, 33.73, 7)]
    axes = [lo + (i + .5) * (hi - lo) / n for lo, hi, n in groups for i in range(n)]
    rows = []
    for s in axes:
        rows += [[s, .75, 1.15, 2.0], [s, STOREY + .75, 1.2, 2.4, .6], [s, 2 * STOREY + .7, 1.15, 2.0]]
    if not south:
        rows += [[1.75, STOREY + .75, 1.4, 2.4, .7], [1.75, 2 * STOREY + .7, 1.4, 2.0]]
    lines = [STOREY, 2 * STOREY, 3 * STOREY - .2]
    bands = [[y - .62, y - .22, BLUE] for y in lines] + [[y - .16, y + .06, 'plaster_smooth__cfc6b8'] for y in lines[:2]]
    street = dict(openings=rows, bands=bands, strips=[[s, .4, BLUE] for s in piers])
    spec = dict(floor=55.6, storey=STOREY, wall=BRICK, base='plaster_worn__6b4a42', plinth=.1, bay=2.5, sill=.75,
                window=[1.15, 2.0], panes=[2, .72], roof='hip', pitch=20, roof_mat='metal_profiled__7f9a92',
                cornice=[.3, .2], pipes=True)
    if south:
        end = [4.2, 7.0, 9.8, 12.6]
        end = [[22.35 - s, y, w, h, *arch] for s in end for y, w, h, *arch in
               [(.75, 1.15, 2.0), (STOREY + .75, 1.2, 2.4, .6), (2 * STOREY + .7, 1.15, 2.0)]]
        return dict(spec, edges={16: street, 15: dict(openings=end, bands=bands, strips=[[21.95, .4, BLUE]])},
                    doors=[dict(edge=18, s=.35, kind='main')], wings=[
            [at(0, 6.5), at(32.28, 6.5), 13, dict(joined=(False, True))],
            [at(9.4, 6.5), at(9.4, 22.3), 18.7, dict(joined=(True, False), pitch=14)],
            [at(28.8, 6.5), at(28.8, 46.9), 7, dict(joined=(True, True))],
            [at(36.4, 46.87), at(36.4, 71.15), 9.7],
            [at(22.36, 57.2), at(36.4, 57.2), 20.6, dict(joined=(False, True), pitch=12)],
            [at(20.9, 36.3), at(20.9, 52), 8.8, dict(joined=(False, True))]])
    gate = dict(edge=0, s=1.75 / length, kind='gate', width=3.0, height=4.0, arch=1.5, leaf='metal_painted__5a1f27')
    return dict(spec, edges={0: street}, doors=[gate], wings=[
        [at(32.28, 4.92), at(66.81, 4.92), 9.85, dict(joined=(True, False))],
        [at(61.6, 4.92), at(61.6, 25.95), 10.2, dict(joined=(True, False))]],
        dormers=[[at(s, 2.6), d, 'plaster_smooth__c9cccd'] for s in (42, 55)])


def sport():
    """Shevchenka 61: two tall storeys on a rubble socle, white piers over mint and pale yellow walls."""
    _, at = frame((491.5325, 576.0905), (519.8763, 577.7381))
    mint, yellow, ledge = 'plaster_smooth__9ad3bd', 'plaster_smooth__e6d29a', 'stone_plinth__55565a'
    length = 13.3
    piers = [[.35, .35], [1.05, .2], [4.7, .3], [5.35, .15]]
    piers += [[length - s, w] for s, w in piers]
    windows = []
    for c in (2.85, length - 2.85):
        windows += [[c, 4.35, 1.6, 2.0], [c - .6, .3, .8, 2.4], [c + .6, .3, .8, 2.4]]
    dress = [[0, .2, ledge], [6.55, 7.4, WHITE]]
    corners = lambda n: [[.45, .45, WHITE], [n - .45, .45, WHITE]]
    west = dict(wall=yellow, blank=True)
    return dict(
        storey=3.7, wall=mint, gable=yellow, base='stone_rubble__8f897c', plinth=.05, sill=.7, bay=3.3,
        window=[1.6, 2.0], panes=[3, .5], pilasters=WHITE, cornice=[.4, .3], bands=dress,
        frame='metal_painted__e9e9e4', roof='gable', pitch=17, raking=WHITE, roof_mat='metal_profiled__6b6e70',
        wings=[[at(-5.95, -7.09), at(-5.95, 25.71), 12.9], [at(-16.05, 9.97), at(-5.95, 9.97), 15, dict(joined=(False, True))],
               [at(-5.95, 9.33), at(28.4, 9.33), 18.66, dict(joined=(True, False))]],
        doors=[dict(edge=2, s=.5, kind='main', width=2.0)],
        edges={11: dict(openings=windows, strips=[[s, w, WHITE] for s, w in piers]),
               0: dict(west, strips=corners(8.23)), 4: dict(west, strips=corners(9.56)),
               2: dict(wall=yellow, strips=corners(15.0))})


def school1():
    """Polskyi Rynok 6a, 1957: a four-storey block and two wings with pediments, apricot and white."""
    side, west, court_n = (56.7611, 81.5262), (28.4026, 74.9028), (25.7931, 85.916)
    inner_n, inner_s, court_s = (42.8685, 89.8967), (35.2974, 121.9189), (17.0607, 117.6618)
    front, back = (14.3042, 129.2942), (43.8241, 136.194)

    def meet(a, b):
        """Where the wall of the court would reach the outer wall a-b."""
        (px, pz), (qx, qz) = inner_n, inner_s
        rx, rz, sx, sz = qx - px, qz - pz, b[0] - a[0], b[1] - a[1]
        t = ((a[0] - px) * sz - (a[1] - pz) * sx) / (rx * sz - rz * sx)
        return px + rx * t, pz + rz * t

    north, south = meet(side, west), meet(front, back)
    coat, line = 'plaster_smooth__dfa27c', 'plaster_smooth__eef0f0'
    storey, tall = 3.75, 3 * 3.75
    end = dict(blank=True, strips=[[s, .38, line] for s in (.4, 1.6, 9.72, 10.92)], bands=[[tall - 1.9, tall - 1.5, line]])
    end_s = dict(end, strips=[[s, .38, line] for s in (.4, 1.6, 10.35, 11.55)])
    wing = dict(storeys=3, roof='gable', pitch=24, raking=line, bands=[[tall - 1.0, tall - .75, line]], doors=[])
    portal = dict(edge=1, s=.5, kind='plain', width=1.9, height=3.3, arch=.95, steps=True)
    return dict(
        floor=58.3, storey=storey, wall=coat, base='plaster_worn__b5746c', plinth=.3, sill=.95, window=[1.3, 2.1], bay=3.1,
        panes=[2, .66], pilasters=line, cornice=[.45, .4], gable=coat,
        roof_mat='metal_profiled__a39c8c', doors=[],
        parts=[
            dict(ring=[back, side, north, south], storeys=4, roof='hip', pitch=14, chimneys=3,
                 bands=[[tall - .55, tall - .3, line], [tall + .1, tall + .5, line]],
                 doors=[dict(edge=3, s=.14, kind='main', columns=0)]),
            dict(wing, ring=[north, west, court_n, inner_n], edges={1: end}, doors=[portal]),
            dict(wing, ring=[inner_s, court_s, front, south], edges={1: end_s})])


def school5():
    """Lesi Ukrainky 59, 1971: a grey ground floor with white lines under three floors of orange block."""
    white, storey = 'plaster_smooth__e8e8e4', 3.3
    axes = [75.54 * (i + .5) / 29 for i in range(29)]
    rows = [[s, .85 + storey * i, 1.65, 1.9, 0, white if not i else None]
            for s in axes for i in range(4)]
    lines = [[y, y + .05, white] for y in (.55, 1.1, 1.65, 2.2, 2.75)] + [[3.2, 3.45, white], [13.0, 13.2, 'brick_red__b06f4c']]
    return dict(
        floor=84.35, storey=storey, wall='brick_silicate__d3a07e', lower=[3.3, 'plaster_worn__7f8590'], base='plaster_worn__7f8590',
        plinth=.4, sill=.85, window=[1.65, 1.9], bay=2.6, bands=lines, pipes=True, cornice=[.18, .12],
        edges={0: dict(openings=rows), 2: dict(openings=[r for r in rows if r[1] > storey or abs(r[0] - 37.77) > 2])}, doors=[dict(edge=2, s=.5, kind='main')])


def school8():
    """Shevchenka 24, the Mariinska gymnasium of 1884: 3 + 5 + 3 axes, paired pilasters, two pediments."""
    white, storey, c = 'plaster_smooth__e4e0d5', 6.0, 19.54
    yellow = 'plaster_smooth__e6cb95'
    middle, wings = (-7.95, -2.95, 0, 2.95, 7.95), (-17.3, -14.75, -12.2, 12.2, 14.75, 17.3)
    rows, hoods = [], []
    for s in middle + wings:
        rows += [[c + s, 7.4, 1.2, 2.45, 0, white]] + ([[c + s, 1.9, 1.25, 2.6, .3, white]] if s else [])
        hoods.append([c + s, 10.15, .95, .42 if s in middle else 0])
    piers = [[c + s, .36, white] for s in (-10.95, -9.95, -5.95, -4.9, 4.9, 5.95, 9.95, 10.95, -19.05, 19.05)]
    bands = [[.65, 1.55, white], [5.75, 6.15, white], [6.75, 7.0, white], [11.1, 11.35, white]]
    return dict(
        floor=63.3, storey=storey, wall=yellow, base='stone_rubble__8a8982', plinth=.6, sill=1.7, window=[1.25, 2.45], bay=3.9,
        arch=[1], bands=bands, trim=white, pilasters=None, cornice=[.5, .45], roof='hip', pitch=13,
        roof_mat='metal_profiled__8b8f90', panes=[2, .7],
        edges={7: dict(openings=rows, strips=piers, hoods=hoods, pilasters=white,
                       crest=[[c - 11.3, c + 11.3, .95, yellow], [c - 5.2, c + 5.2, 1.75, yellow]],
                       pediments=[[c + s, 3.3, 12.0, 1.35, yellow] for s in (-7.95, 7.95)]),
               0: dict(wall='plaster_worn__d2a878', strips=[[.45, .36, white], [37.2, .36, white]]),
               2: dict(wall='plaster_worn__c9bb80'), 3: dict(wall='plaster_worn__c9bb80'), 4: dict(wall='plaster_worn__c9bb80'),
               1: dict(wall='plaster_worn__c9bb80'), 5: dict(wall='plaster_worn__c9bb80')},
        doors=[dict(edge=7, s=.5, kind='main', width=2.1, height=4.0, columns=2, ridge=.8, leaf='wood_planks__6d2724')])


def school9():
    """Drahomanova 12t: light brick, the street side ribbed from the ground to over the parapet."""
    rib, panel = 'brick_silicate__dccba4', 'brick_silicate__b09a74'

    def ribbed(length, bays):
        step = length / bays
        ribs = [[min(max(i * step, .5), length - .5), .5, rib, .45, .75] for i in range(bays + 1)]
        return dict(bay=step, count=bays, first=step / 2, strips=ribs)

    return dict(storey=3.35, wall='brick_silicate__d8c7a0', window=[1.9, 2.0], sill=.95, bay=3.1, panels=panel,
                panes=[2, .75], edges={1: ribbed(39.25, 13), 3: ribbed(13.38, 4)},
                doors=[dict(edge=5, s=.5, kind='main')])


def school11():
    """Zlahody 27-B, after the photographs on the school's own site: two floors of ochre brick with thin
    white lines, a concrete slab over the front door, mosaic round both doors, wide steps. Six windows on
    each side of the door to the north; guess: as many to the south, no photograph shows that end."""
    door, bay, storey, sill, w, h = 21.075, 2.81, 3.6, .95, 1.65, 1.8
    white, mosaic, blue = 'plaster_smooth__e9e6df', 'stone_rubble__a8977c', 'metal_painted__263a86'
    rows = [[door + i * bay, sill + storey * floor, w, h] for i in range(-6, 7) for floor in (0, 1) if i or floor]
    lines = [[sill + h, sill + h + .06, white], [storey + sill - .1, storey + sill - .04, white]]

    def surround(s, half, top):
        return [[s - half - .12, .12, 0, top + .24, mosaic, .06], [s + half + .12, .12, 0, top + .24, mosaic, .06],
                [s, half, top, top + .24, mosaic, .06]]

    end = 15.09
    side = [[s, sill + storey * floor, w, h] for s in (2.3, 4.9, 10.2, 12.8) for floor in (0, 1)] + [[end / 2, storey + sill, w, h]]
    return dict(
        floor=73.85, storey=storey, wall='brick_silicate__c98d62', base='brick_silicate__b57a52', plinth=.6, sill=sill, window=[w, h],
        bay=bay, panes=[3, .68], pipes=True, roof='hip', pitch=13, roof_mat='metal_profiled__8d8f8e',
        doors=[dict(edge=2, s=door / 42.15, kind='main', width=1.4, height=2.6, landing=3.2, deep=1.8,
                    wedge=[1.85, 3.45, 4.1, 1.5]),
               dict(edge=3, s=.5, kind='main', width=1.5, height=2.6, landing=1.9, deep=1.6, ridge=.45, columns=0)],
        edges={2: dict(openings=rows, bands=lines,
                       plates=surround(door, .7, 2.6) + [[door + 1.36, .33, 1.75, 2.3, blue, .08]]
                       + [[door + k * 2.5 * bay, .06, .1, 2 * storey, 'metal_painted__8b9092', .14] for k in (-1, 1)]),
               3: dict(openings=side, bands=lines, plates=surround(end / 2, .75, 2.6))})
