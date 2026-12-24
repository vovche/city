"""Draws the plants of the shore for app/src/render/city/water: reeds, bulrush, sedge, lily pads.

    python app/tools/water/draw-shore-plants.py <leaves/grass folder> <out.webp>

The reeds, the bulrush and the pads are drawn here, leaf by leaf; the sedge is the scanned tuft of the
CC0 grass sheet (materials/leaves/grass, cell "tuft"). One picture of 2 x 2 cells of CELL pixels, colour
runs on under the transparent pixels so that small mip levels keep the tone of the plant.
"""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CELL = 512
OVER = 4                       # drawn this many times larger, then shrunk
REED_M = (1.75, 2.7)           # width and height a cell shows, m
BULRUSH_M = (1.5, 2.3)
PADS_M = 1.8


def mix(a, b, t):
    return tuple(a[k] + (b[k] - a[k]) * t for k in range(3))


def jitter(rng, colour, by):
    k = 1 + rng.uniform(-by, by)
    warm = rng.uniform(-by, by) * 0.5
    return (colour[0] * (k + warm), colour[1] * k, colour[2] * (k - warm))


class Sheet:
    """A cell with metres from the middle of its lower edge as coordinates."""

    def __init__(self, width_m, height_m):
        self.size = CELL * OVER
        self.sx = self.size / width_m
        self.sy = self.size / height_m
        self.image = Image.new('RGBA', (self.size, self.size), (0, 0, 0, 0))
        self.draw = ImageDraw.Draw(self.image)

    def at(self, x, y):
        return (self.size / 2 + x * self.sx, self.size - y * self.sy)

    def ribbon(self, points, widths, colours, fold=0.16):
        """A leaf or a stem along points; its two halves differ in light like a folded blade."""
        for i in range(len(points) - 1):
            (x0, y0), (x1, y1) = points[i], points[i + 1]
            length = math.hypot(x1 - x0, y1 - y0) or 1e-6
            nx, ny = -(y1 - y0) / length, (x1 - x0) / length
            w0, w1 = widths[i] / 2, widths[i + 1] / 2
            for side, k in ((1, 1 + fold), (-1, 1 - fold)):
                quad = [self.at(x0, y0), self.at(x1, y1),
                        self.at(x1 + nx * w1 * side, y1 + ny * w1 * side),
                        self.at(x0 + nx * w0 * side, y0 + ny * w0 * side)]
                c = tuple(max(0, min(255, int(v * k))) for v in colours[i])
                self.draw.polygon(quad, fill=c + (255,), outline=c + (255,))

    def done(self):
        return self.image.resize((CELL, CELL), Image.LANCZOS)


def curve(x, y, angle, length, bend, steps):
    """Points of a blade that leaves at an angle from upright and bends down as it goes."""
    points = [(x, y)]
    for i in range(steps):
        a = angle + bend * ((i + 0.5) / steps) ** 1.6
        x += math.sin(a) * length / steps
        y += math.cos(a) * length / steps
        points.append((x, y))
    return points


def shade_at(height, top):
    """Light between the stems: little at the foot of the stand."""
    return 0.42 + 0.58 * min(1, max(0, height / top)) ** 0.8


def leaf(sheet, rng, x, y, angle, length, width, bend, tone, tip, top):
    points = curve(x, y, angle, length, bend, 12)
    widths = [width * math.sin(math.pi * min(1, 0.12 + 0.88 * i / 12)) ** 0.7 if i < 12 else 0
              for i in range(13)]
    colours = [tuple(v * shade_at(p[1], top) for v in mix(tone, tip, (i / 12) ** 2))
               for i, p in enumerate(points)]
    sheet.ribbon(points, widths, colours, 0.13)


def plume(sheet, rng, x, y, lean, tone):
    """A narrow brush that nods to one side."""
    axis = curve(x, y, lean, 0.24, lean * 1.6, 12)
    for _ in range(150):
        t = rng.random()
        px, py = axis[min(12, int(t * 13))]
        side = rng.choice((-1, 1))
        length = 0.056 * math.sin(math.pi * (0.2 + 0.72 * t)) + 0.012
        points = curve(px, py, side * rng.uniform(0.12, 0.5) + lean * 1.3, length,
                       side * rng.uniform(0.2, 0.9) + lean, 4)
        c = jitter(rng, tone, 0.24)
        sheet.ribbon(points, [0.005, 0.0065, 0.006, 0.004, 0.0015], [c] * 5, 0.05)


def reeds(seed):
    rng = random.Random(seed)
    sheet = Sheet(*REED_M)
    stems = []
    for i in range(34):
        old = rng.random() < 0.24
        stems.append((rng.gauss(0, 0.27), old, rng.uniform(1.45, 2.36) * (0.9 if old else 1)))
    # Far stems first: darker and bluer.
    for n, (x, old, height) in enumerate(stems):
        near = n / len(stems)
        x = max(-0.5, min(0.5, x))
        lean = x * 0.16 + rng.gauss(0, 0.035)
        green = mix((62, 82, 44), (104, 122, 60), near)
        tone = jitter(rng, (150, 131, 88) if old else green, 0.12)
        tip = jitter(rng, (171, 152, 104) if old else mix(green, (142, 146, 78), 0.55), 0.1)
        points = curve(x, 0, lean, height, lean * 0.8 + rng.gauss(0, 0.05), 16)
        stem = jitter(rng, (160, 142, 96) if old else (118, 124, 72), 0.1)
        sheet.ribbon(points, [0.011 - 0.005 * i / 16 for i in range(17)],
                     [tuple(v * shade_at(p[1], 1.9) * (0.75 + 0.25 * near) for v in stem) for p in points])
        side = rng.choice((-1, 1))
        for k in range(rng.randint(3, 5) if old else rng.randint(8, 11)):
            t = (k + 1.6 + rng.uniform(-0.2, 0.2)) / (12 if not old else 7)
            if t > 0.95:
                break
            p = points[min(15, int(t * 16))]
            side = -side
            leaf(sheet, rng, p[0], p[1], lean + side * rng.uniform(0.2, 0.6),
                 rng.uniform(0.22, 0.4) * (1 - 0.3 * t) * (0.8 if side * x > 0.12 else 1),
                 rng.uniform(0.02, 0.034), side * rng.uniform(0.1, 1.5), tone, tip, 1.9)
        if rng.random() < (0.55 if old else 0.3):
            plume(sheet, rng, *points[-1], lean + rng.gauss(0, 0.3),
                  (128, 110, 82) if old else (92, 78, 64))
    return sheet.done()


def bulrush(seed):
    rng = random.Random(seed)
    sheet = Sheet(*BULRUSH_M)
    for n in range(46):
        near = n / 46
        x = max(-0.4, min(0.4, rng.gauss(0, 0.19)))
        height = rng.uniform(1.15, 2.0)
        green = mix((52, 78, 46), (96, 120, 62), near)
        dry = rng.random() < 0.13
        tone = jitter(rng, (158, 138, 92) if dry else green, 0.1)
        tip = jitter(rng, (170, 150, 100) if dry else mix(green, (150, 150, 86), 0.45), 0.1)
        leaf(sheet, rng, x, 0, x * 0.35 + rng.gauss(0, 0.05), height, rng.uniform(0.014, 0.022),
             x * 0.8 + rng.gauss(0, 0.22), tone, tip, 1.5)
        if n % 6 == 3:
            sx = max(-0.36, min(0.36, rng.gauss(0, 0.2)))
            tall = rng.uniform(1.5, 1.95)
            lean = sx * 0.25
            points = curve(sx, 0, lean, tall, 0.03, 12)
            sheet.ribbon(points, [0.009] * 13,
                         [tuple(v * shade_at(p[1], 1.5) for v in (112, 122, 70)) for p in points])
            tx, ty = points[-1]
            head = curve(tx - math.sin(lean) * 0.2, ty - 0.2, lean, 0.18, 0, 8)
            brown = jitter(rng, (84, 52, 32), 0.1)
            sheet.ribbon(head, [0.012, 0.026, 0.029, 0.029, 0.029, 0.029, 0.029, 0.026, 0.012],
                         [brown] * 9, 0.22)
            sheet.ribbon(curve(tx, ty, lean, 0.11, 0, 3), [0.008, 0.007, 0.005, 0.002], [(150, 122, 72)] * 4)
    return sheet.done()


def pads(seed):
    """Yellow water lily from above: round leaves with a notch, a few flowers."""
    rng = random.Random(seed)
    size = CELL * OVER
    scale = size / PADS_M
    image = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    placed = []
    for _ in range(900):
        r = rng.uniform(0.07, 0.135)
        a, d = rng.uniform(0, 6.283), (0.86 - r) * rng.random() ** 0.6
        x, y = d * math.cos(a), d * math.sin(a)
        if any(math.hypot(x - q[0], y - q[1]) < (r + q[2]) * 0.86 for q in placed):
            continue
        placed.append((x, y, r))
        if len(placed) >= 27:
            break
    draw = ImageDraw.Draw(image)
    for x, y, r in placed:
        turn = rng.uniform(0, 6.283)
        old = rng.random() < 0.14
        base = jitter(rng, (140, 128, 58) if old else (74, 104, 48), 0.16)
        rim = [(x + r * (1 + 0.025 * math.sin(5 * t + turn)) * math.cos(turn + t),
                y + r * (0.9 + 0.02 * math.sin(3 * t)) * math.sin(turn + t))
               for t in np.linspace(0.16, 6.283 - 0.16, 48)]
        centre = (x + 0.12 * r * math.cos(turn), y + 0.12 * r * math.sin(turn))
        to = lambda p: (size / 2 + p[0] * scale, size / 2 + p[1] * scale)
        for i in range(47):
            k = 1 + 0.1 * math.sin(i * 0.95) + 0.06 * math.cos(i * 0.13 + turn)
            c = tuple(max(0, min(255, int(v * k))) for v in base)
            draw.polygon([to(centre), to(rim[i]), to(rim[i + 1])], fill=c + (255,), outline=c + (255,))
        edge = tuple(int(v * 0.72) for v in base)
        draw.line([to(p) for p in rim], fill=edge + (255,), width=OVER * 2)
        for i in range(3, 47, 5):
            vein = tuple(min(255, int(v * 1.16)) for v in base)
            q = tuple(centre[k] + (rim[i][k] - centre[k]) * 0.85 for k in (0, 1))
            draw.line([to(centre), to(q)], fill=vein + (255,), width=OVER)
    for x, y, r in placed[2::8]:
        fx, fy = x + r * 0.7, y - r * 0.5
        for i in range(6):
            a = i * 1.047
            px, py = fx + 0.016 * math.cos(a), fy + 0.016 * math.sin(a)
            box = [size / 2 + (px - 0.015) * scale, size / 2 + (py - 0.015) * scale,
                   size / 2 + (px + 0.015) * scale, size / 2 + (py + 0.015) * scale]
            draw.ellipse(box, fill=(226, 186, 38, 255))
        box = [size / 2 + (fx - 0.012) * scale, size / 2 + (fy - 0.012) * scale,
               size / 2 + (fx + 0.012) * scale, size / 2 + (fy + 0.012) * scale]
        draw.ellipse(box, fill=(176, 140, 30, 255))
    return image.resize((CELL, CELL), Image.LANCZOS)


def sedge(folder):
    """The cell 'tuft' of the grass sheet, standing on the lower edge of its new cell."""
    colour = Image.open(folder / 'albedo.png').convert('RGB')
    alpha = Image.open(folder / 'alpha.png').convert('L')
    box = (536, 732, 988, 1018)
    tuft = colour.crop(box)
    tuft.putalpha(alpha.crop(box))
    height = int(CELL * (box[3] - box[1]) / (box[2] - box[0]) * 1.35)
    tuft = tuft.resize((CELL - 8, height), Image.LANCZOS)
    cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    cell.paste(tuft, (4, CELL - height))
    return cell


def bleed(cell):
    """Runs the colours of a cell on under its transparent pixels."""
    data = np.asarray(cell, dtype=np.float32)
    alpha = data[..., 3:] / 255
    colour, weight = data[..., :3] * alpha, alpha.copy()
    out, known = colour.copy(), weight.copy()
    for radius in (2, 6, 18, 60, 200):
        pack = np.concatenate([colour, weight * 255], axis=2)
        blurred = [np.asarray(Image.fromarray(np.uint8(np.clip(pack[..., k], 0, 255)))
                              .filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32)
                   for k in range(4)]
        share = np.maximum(blurred[3] / 255, 1e-4)[..., None]
        guess = np.stack(blurred[:3], axis=2) / share
        gain = (1 - known) * np.minimum(1, share * 6)
        out += np.clip(guess, 0, 255) * gain
        known += gain
    rgb = np.clip(out / np.maximum(known, 1e-4), 0, 255)
    return Image.fromarray(np.uint8(np.concatenate([rgb, data[..., 3:]], axis=2)), 'RGBA')


def main():
    grass, out = Path(sys.argv[1]), Path(sys.argv[2])
    sheet = Image.new('RGBA', (CELL * 2, CELL * 2))
    for cell, place in ((reeds(4), (0, 0)), (bulrush(9), (CELL, 0)),
                        (sedge(grass), (0, CELL)), (pads(3), (CELL, CELL))):
        sheet.paste(bleed(cell), place)
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, 'WEBP', quality=82, alpha_quality=90, method=6, exact=True)
    print(out, out.stat().st_size)


if __name__ == '__main__':
    main()
