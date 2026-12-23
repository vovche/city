"""Block letters for the few signs that name a public place (planetarium, bus station)."""
# Strokes on a 2 wide x 4 high grid; every stroke is one flat bar.
GLYPHS = {
    'А': ((0, 0, 1, 4), (1, 4, 2, 0), (0.4, 1.4, 1.6, 1.4)),
    'В': ((0, 0, 0, 4), (0, 4, 1.7, 3.3), (1.7, 3.3, 0, 2.2), (0, 2.2, 2, 1.2), (2, 1.2, 0, 0)),
    'Е': ((0, 0, 0, 4), (0, 4, 2, 4), (0, 2, 1.7, 2), (0, 0, 2, 0)),
    'І': ((1, 0, 1, 4),),
    'Й': ((0, 0, 0, 4), (0, 0, 2, 4), (2, 0, 2, 4), (0.5, 4.8, 1.5, 4.8)),
    'Л': ((0, 0, 0.6, 4), (0.6, 4, 2, 4), (2, 4, 2, 0)),
    'Н': ((0, 0, 0, 4), (2, 0, 2, 4), (0, 2, 2, 2)),
    'О': ((0, 0, 0, 4), (0, 4, 2, 4), (2, 4, 2, 0), (2, 0, 0, 0)),
    'П': ((0, 0, 0, 4), (0, 4, 2, 4), (2, 4, 2, 0)),
    'Р': ((0, 0, 0, 4), (0, 4, 2, 4), (2, 4, 2, 2), (2, 2, 0, 2)),
    'С': ((2, 4, 0, 4), (0, 4, 0, 0), (0, 0, 2, 0)),
    'Т': ((0, 4, 2, 4), (1, 4, 1, 0)),
    'Ц': ((0, 4, 0, 0), (0, 0, 2.3, 0), (2, 0, 2, 4), (2.3, 0, 2.3, -0.7)),
    'Я': ((2, 0, 2, 4), (2, 4, 0, 4), (0, 4, 0, 2), (0, 2, 2, 2), (1, 2, 0, 0)),
}


def text_width(text, height):
    return len(text) * height * 0.75 - height * 0.25


def write(model, mat, wall, text, s, y, height, o=0.1, weight=0.16):
    """Text centred at `s` with its baseline at `y`, `o` metres in front of the wall."""
    unit, pen = height / 4, s - text_width(text, height) / 2
    half = height * weight / 2
    for letter in text:
        for x0, y0, x1, y1 in GLYPHS[letter]:
            ax, ay, bx, by = pen + x0 * unit, y + y0 * unit, pen + x1 * unit, y + y1 * unit
            length = ((bx - ax) ** 2 + (by - ay) ** 2) ** 0.5
            dx, dy = (bx - ax) / length * half, (by - ay) / length * half
            ax, ay, bx, by = ax - dx, ay - dy, bx + dx, by + dy
            model.patch(mat, wall, [(ax - dy, ay + dx), (bx - dy, by + dx), (bx + dy, by - dx), (ax + dy, ay - dx)], o)
        pen += height * 0.75
