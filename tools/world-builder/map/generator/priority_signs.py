"""Who goes first at a junction, and which signs say so. Pure: roads in, wanted signs out.

The ranks are those of the traffic in the game (`app/src/traffic/traffic-graph.ts`), so a sign never
contradicts what the cars do. Streets of one rank are equal: the right-hand rule, and no signs in the
private sector; where a main road meets its equal, «end of the main road» warns about it.
"""
import math

import road_furniture

RANK = {'motorway': 4, 'trunk': 4, 'primary': 4, 'secondary': 3, 'tertiary': 2,
        'unclassified': 1, 'residential': 1, 'living_street': 0}
RING_RANK = 5
MAIN_RANK = 2             # from this rank on a road has the right of way over local streets
MAIN_REPEAT_M = 180.0     # beside local streets «main road» is repeated no oftener than this
SIGN_BACK_M = 3.0         # from the edge of the crossing road
NEAR_M = 10.0
TURN_COS = -0.67          # the main road bends when its arms are farther than about 48 degrees from straight
REACH_M = 34.0            # from a junction to a sign that still belongs to it
MORE_BACK_M = (0.0, 3.0, 6.0, 10.0, 14.0, 19.0)   # farther from the junction while the place is taken
FINE_M = 0.25             # then «give way» goes on back in these steps, as far as it still belongs


def key_of(point):
    return round(point[0] * 2) / 2, round(point[1] * 2) / 2


def is_ring(road):
    return bool(road.get('oneway')) and len(road['pts']) > 3 and key_of(road['pts'][0]) == key_of(road['pts'][-1])


def junctions(roads):
    """{node: [arm]} where three arms or more meet. An arm goes from the vertex `idx` to `idx + step`."""
    nodes = {}
    for number, road in enumerate(roads):
        if road['kind'] not in RANK:
            continue
        pts, ring = road['pts'], is_ring(road)
        for idx, point in enumerate(pts):
            for step in (-1, 1):
                if not 0 <= idx + step < len(pts):
                    continue
                dx, dz = pts[idx + step][0] - point[0], pts[idx + step][1] - point[1]
                length = math.hypot(dx, dz)
                if length < 1e-6:
                    continue
                nodes.setdefault(key_of(point), []).append({
                    'road': number, 'idx': idx, 'step': step, 'dir': (dx / length, dz / length), 'ring': ring,
                    'rank': RING_RANK if ring else RANK[road['kind']],
                    'arrives': not road.get('oneway') or step == -1,
                    'leaves': not road.get('oneway') or step == 1,
                })
    return {node: arms for node, arms in nodes.items() if len(arms) >= 3}


def quadrant(arm, own):
    """Where the driver who comes along `own` sees `arm`: 0 behind, 1 left, 2 ahead, 3 right."""
    hx, hz = -own['dir'][0], -own['dir'][1]
    ahead = arm['dir'][0] * hx + arm['dir'][1] * hz
    right = arm['dir'][0] * -hz + arm['dir'][1] * hx
    return round(math.atan2(-right, -ahead) / (math.pi / 2)) % 4


def turn_plate(arms, main, own):
    """(picture, clockwise quarter turns) of the plate «direction of the main road»; None: no plate.

    The pictures show the main road from below to the left and the minor arms ahead and/or on the right.
    """
    (ax, az), (bx, bz) = main[0]['dir'], main[1]['dir']
    if ax * bx + az * bz <= TURN_COS:
        return None
    seen = {quadrant(arm, own): arm in main for arm in arms}
    sides = {q for q, wide in seen.items() if wide}
    turn = next((k for k in range(4) if sides == {k, (k + 1) % 4}), None)
    if turn is None or len(seen) != len(arms):
        return None
    minor = sorted((q - turn) % 4 for q, wide in seen.items() if not wide)
    return {(2,): 'turn_ahead', (3,): 'turn_right', (2, 3): 'turn_both'}[tuple(minor)], turn


def gap_between(roads, nodes, node, arm, distance):
    """The arm is the short link between two carriageways: another junction lies within `distance`."""
    pts, i, gone = roads[arm['road']]['pts'], arm['idx'], 0.0
    while 0 <= i + arm['step'] < len(pts):
        gone += math.dist(pts[i], pts[i + arm['step']])
        i += arm['step']
        if gone >= distance:
            return False
        key = key_of(pts[i])
        if key != node and max((a['rank'] for a in nodes.get(key, ())), default=0) >= MAIN_RANK:
            return True
    return False


def plan(roads, lights=()):
    """[{'kind', 'plate', 'road', 'idx', 'step', 'back', 'node'}]: signs before the vertex `idx` of a road.

    roads: dicts with `kind`, `name`, `pts`, `drawWidth`, `oneway`, `class`; lights: junctions with signals.
    """
    nodes = junctions(roads)
    wanted, repeated = [], []
    for node, arms in sorted(nodes.items()):
        top = max(arm['rank'] for arm in arms)
        for arm in arms:   # nobody may enter a one-way street from its end; a ring has no such end
            if not arm['ring'] and not arm['leaves'] and any(other['arrives'] and other is not arm for other in arms):
                wanted.append(dict(arm, kind='no_entry', plate=None, node=node, back=back_of(roads, arms, arm)))
        if top < MAIN_RANK or any(math.dist(node, light) < 30 for light in lights):
            continue
        main = [arm for arm in arms if arm['rank'] == top]
        lower = [arm for arm in arms if arm['rank'] < top]
        divided = any(roads[arm['road']].get('oneway') for arm in main)
        for arm in arms:
            back = back_of(roads, arms, arm)
            if not arm['arrives'] or arm['ring'] or gap_between(roads, nodes, node, arm, back):
                continue
            sign = dict(arm, plate=None, node=node, back=back)
            if arm['rank'] < top:
                road = roads[arm['road']]
                if road.get('class') == 'lane' and not road['name'] and road.get('surface') == 'road_dirt':
                    continue   # leaving a dirt track one gives way without a sign
                plate = 'ring' if top == RING_RANK else turn_plate(arms, main, arm) if len(main) == 2 else None
                wanted.append(dict(sign, kind='give_way', plate=plate))
            elif len(main) > 2:
                if not divided:
                    wanted.append(dict(sign, kind='main_end'))
            elif lower:
                plate = turn_plate(arms, main, arm) if len(main) == 2 else None
                busy = plate or max(other['rank'] for other in lower) >= MAIN_RANK
                (wanted if busy else repeated).append(dict(sign, kind='main', plate=plate))
    said = [sign for sign in wanted if sign['kind'] == 'main']
    for sign in repeated:
        if not any(math.dist(sign['node'], other['node']) < MAIN_REPEAT_M
                   and sign['dir'][0] * other['dir'][0] + sign['dir'][1] * other['dir'][1] > 0.7 for other in said):
            said.append(sign)
            wanted.append(sign)
    stand_apart(roads, wanted)
    return wanted


def stand_apart(roads, wanted):
    """«Main road» never stands beside a «give way» that looks the same way: a driver could not tell
    which is theirs. It moves back from the junction."""
    def post(sign):
        road = roads[sign['road']]
        return road_furniture.beside(road['pts'], sign['idx'], sign['step'], sign['back'], road['drawWidth'] / 2 + 1.1)
    yields = [post(sign) for sign in wanted if sign['kind'] == 'give_way']

    def beside_a_give_way(sign):
        x, z, nx, nz = post(sign)
        return any(math.dist((x, z), (a, b)) < NEAR_M and nx * c + nz * d > 0.7 for a, b, c, d in yields)

    for sign in [sign for sign in wanted if sign['kind'] in ('main', 'main_end')]:
        for _ in range(3):
            if not beside_a_give_way(sign):
                break
            sign['back'] += 6.0
        if beside_a_give_way(sign):   # the arm is too short to stand apart on: the give way matters more
            wanted.remove(sign)


def places(roads, sign, aside):
    """(x, z, nx, nz) where a sign of `plan` may stand, best first: on the right of the road, facing back.

    A road that leaves the main road at a sharp angle has the main road's asphalt on its right for a long
    way: «give way» is then looked for up to the end of the junction's reach.
    """
    pts, idx, step = roads[sign['road']]['pts'], sign['idx'], sign['step']
    for more in MORE_BACK_M:
        yield road_furniture.beside(pts, idx, step, sign['back'] + more, aside)
    if sign['kind'] != 'give_way':
        return
    back = sign['back'] + MORE_BACK_M[-1] + FINE_M
    while back <= REACH_M:
        spot = road_furniture.beside(pts, idx, step, back, aside)
        if math.dist(spot[:2], sign['node']) < REACH_M:
            yield spot
        back += FINE_M


def back_of(roads, arms, arm):
    """Metres from the junction to the sign: before the edge of the widest road that crosses."""
    others = [roads[other['road']]['drawWidth'] for other in arms if other['road'] != arm['road']]
    return max(others, default=roads[arm['road']]['drawWidth']) / 2 + SIGN_BACK_M
