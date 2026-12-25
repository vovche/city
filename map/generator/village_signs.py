"""Signs on a highway before the turn to a village: where they stand and what they show."""
import heapq
import math

from PIL import Image, ImageDraw, ImageFont

FONT_PATH = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
AHEAD_M = 200.0          # the sign stands this far before the turn
VILLAGE_REACH_M = 2500.0


def turnoffs(roads, villages, lines):
    """For every village near the highway: (name, junction, next point towards the village).
    `roads` are polylines of all roads, `lines` the highway polylines, `villages` [(name, x, z)]."""
    key = lambda p: (round(p[0]), round(p[1]))
    on_highway = {key(p) for line in lines for p in line}
    graph = {}
    for road in roads:
        for a, b in zip(road, road[1:]):
            d = math.dist(a, b)
            graph.setdefault(key(a), []).append((key(b), d))
            graph.setdefault(key(b), []).append((key(a), d))
    out = []
    for name, x, z in villages:
        nearest = min(math.dist((x, z), p) for line in lines for p in line)
        if nearest > VILLAGE_REACH_M or not graph:
            continue
        start = min(graph, key=lambda k: math.dist(k, (x, z)))
        queue, came = [(0.0, start, None)], {}
        while queue:
            d, node, previous = heapq.heappop(queue)
            if node in came:
                continue
            came[node] = previous
            if node in on_highway:
                if previous is not None:
                    towards, walk = previous, previous
                    # a point some way up the side road gives a steadier arrow than the first vertex
                    while walk is not None and math.dist(node, walk) < 60.0:
                        towards, walk = walk, came[walk]
                    out.append((name, node, walk or towards))
                break
            for other, length in graph[node]:
                if other not in came:
                    heapq.heappush(queue, (d + length, other, node))
    return out


def places(lines, turns):
    """(x, z, dx, dz, name, arrow): right-hand roadside, facing traffic that drives along (dx, dz)."""
    out = []
    for name, junction, towards in turns:
        for line in lines:
            for points in (line, line[::-1]):
                at = min(range(len(points)), key=lambda i: math.dist(points[i], junction))
                if math.dist(points[at], junction) > 2.0:
                    continue
                left = AHEAD_M
                i = at
                while i > 0:
                    a, b = points[i - 1], points[i]
                    length = math.dist(a, b)
                    if length >= left:
                        dx, dz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
                        x, z = b[0] - dx * left, b[1] - dz * left
                        side = (towards[0] - junction[0]) * -dz + (towards[1] - junction[1]) * dx
                        out.append((x, z, dx, dz, name, 'right' if side > 0 else 'left'))
                        break
                    left -= length
                    i -= 1
    return out


def draw(name, arrow, size):
    """The sign face, `size` x `size // 2` pixels: white on blue."""
    width, height = size, size // 2
    image = Image.new('RGB', (width, height), (18, 72, 158))
    pen = ImageDraw.Draw(image)
    pen.rectangle((4, 4, width - 5, height - 5), outline=(255, 255, 255), width=max(2, size // 90))
    font_size = height * 2 // 5
    font = ImageFont.truetype(FONT_PATH, font_size)
    while pen.textlength(name, font=font) > width * 0.9:
        font_size -= 2
        font = ImageFont.truetype(FONT_PATH, font_size)
    pen.text((width / 2, height * 0.32), name, fill=(255, 255, 255), font=font, anchor='mm')
    small = ImageFont.truetype(FONT_PATH, height // 4)
    text = f'{int(AHEAD_M)} м  →' if arrow == 'right' else f'←  {int(AHEAD_M)} м'
    pen.text((width / 2, height * 0.73), text, fill=(255, 255, 255), font=small, anchor='mm')
    return image
