"""Builds the two street kiosks of Kamianets: `python build.py`. Shares the kit of ../old-castle."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'old-castle'))

from castle_build import make
from castle_kit import DOWN, Hole

FRAME, STEEL, PLINTH, ROOF = 'metal_painted__e9e9e4', 'metal_painted__536471', 'stone_plinth__817c74', 'metal_painted__575d60'
WALL_M, ROOF_M, EAVES = 2.3, 2.95, 0.3
# id: name, node of the map, middle (x, z), side of the window, width, depth, lowest and highest ground, walls.
KIOSKS = {
    'kiosk-hunska': ('Кіоск на розі Гунської', 2681413559, (695.6, 207.2), (-1, 0), 3.6, 2.4, 73.82, 73.93, 'metal_profiled__7f9a92'),
    'kiosk-press': ('Кіоск преси на розі Героїв Небесної Сотні', 5097084521, (669.1, -1092.6), (0, -1), 4.0, 2.2, 101.22, 101.59, 'metal_painted__2f5f86'),
}


def kiosk(centre, n, width, depth, low, high, paint):
    d = (n[1], -n[0])             # to the right of someone at the window
    floor = high + 0.12

    def at(s, o):
        return centre[0] + d[0] * s + n[0] * o, centre[1] + d[1] * s + n[1] * o

    def build(m):
        w, t = width / 2, depth / 2
        m.box(PLINTH, centre, d, w + 0.04, t + 0.04, low - 0.3, floor)
        top = floor + WALL_M
        pane = lambda s, y, wide, tall: Hole(s, floor + y, wide, tall, back='window_glass', deep=0.08)
        front = [pane(-width / 4 + 0.02, 0.85, width / 2 - 0.3, 1.25), pane(width / 4 - 0.02, 0.85, width / 2 - 0.3, 1.25)]
        side = [pane(0.2, 0.85, depth - 0.8, 1.25)]
        m.panel(paint, at(-w, t), at(w, t), floor, top, front, edge=FRAME)
        m.panel(paint, at(w, t), at(w, -t), floor, top, side, edge=FRAME)
        m.panel(paint, at(w, -t), at(-w, -t), floor, top, [Hole(0.6, floor + 0.02, 0.85, 2.0, back=STEEL, deep=0.05)], edge=FRAME)
        m.panel(paint, at(-w, -t), at(-w, t), floor, top, side, edge=FRAME)
        # Frames: corners, a bar in every window, the little hatch and its shelf.
        for s, o in ((-w, t), (w, t), (w, -t), (-w, -t)):
            m.box(FRAME, at(s, o), d, 0.05, 0.05, floor, top)
        for s in (-width / 4, width / 4):
            m.box(FRAME, at(s, t - 0.05), d, 0.02, 0.03, floor + 0.85, floor + 2.1)
        m.box(FRAME, at(width / 4, t - 0.05), d, width / 4 - 0.17, 0.03, floor + 1.32, floor + 1.36)
        m.box(STEEL, at(0, t + 0.14), d, w - 0.15, 0.16, floor + 0.78, floor + 0.83, bottom=True)
        # Roof: a flat lid on a deep band that carries the board.
        ring = m.box(ROOF, centre, d, w + EAVES - 0.1, t + EAVES, top, floor + ROOF_M, bottom=True)
        m.lid(ROOF, ring, top, DOWN)
        m.box(FRAME, centre, d, w + EAVES - 0.06, t + EAVES + 0.04, floor + ROOF_M, floor + ROOF_M + 0.05, bottom=True)
        m.solid(at(-w, 0), at(w, 0), t, low - 0.3, floor + ROOF_M)
    return build


if __name__ == '__main__':
    for aid, (name, node, *shape) in KIOSKS.items():
        make(HERE, aid, (name, node, kiosk(*shape), []), whole=True)
        path = HERE / aid / 'asset.json'
        meta = json.loads(path.read_text(encoding='utf-8'))
        meta.update(osm={'type': 'node', 'id': node}, replaces=[], budget={'trianglesMax': 1000, 'bytesMax': 100000})
        meta['source']['noRefs'] = 'A plain kiosk: the map says what is sold here, no open photograph was found.'
        path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
        (cx, cz), n, width, depth, _, high, _ = shape
        front = depth / 2 + EAVES
        ends = [[round(cx + n[0] * front - n[1] * s, 2), round(cz + n[1] * front + n[0] * s, 2)] for s in (-width / 2, width / 2)]
        print(f"  board: 'front': {ends}, 'foot': {high + 0.12 + WALL_M + 0.05:.2f}, 'height': 0.55")
