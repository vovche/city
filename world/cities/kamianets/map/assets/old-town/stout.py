"""Walls thick enough to stop somebody: the game passes over every solid narrower than half a metre."""
import math

LEAST_M = .52


def stout(rows):
    """Solids [four corners x, z, foot, top]; a thin one grows evenly to both sides."""
    out = []
    for row in rows:
        p = [list(row[k:k + 2]) for k in (0, 2, 4, 6)]
        for near, far in (((0, 3), (1, 2)), ((0, 1), (3, 2))):
            wide = math.dist(p[near[0]], p[far[0]])
            if wide >= LEAST_M - .01:
                continue
            step = [(p[far[0]][k] - p[near[0]][k]) / wide * (LEAST_M - wide) / 2 for k in (0, 1)]
            for i, sign in ((near, -1), (far, 1)):
                for j in i:
                    p[j] = [p[j][k] + sign * step[k] for k in (0, 1)]
        out.append([round(v, 2) for q in p for v in q] + list(row[8:]))
    return out
