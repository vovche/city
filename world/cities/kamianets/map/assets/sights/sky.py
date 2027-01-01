"""Crosses and vanes that stand against the sky.

The game hides every connected piece of a model by its own size: a bar 6 cm thick is gone at 80 m, however long it is,
while the balls at its ends stay until 160 m as dots in the air. So the bars of a cross share their corners here and are
one piece, seen as far as the whole cross.
"""


def sky(m, width):
    """Thickness of a bar: not much under a pixel where the model is shown."""
    return max(width, .1 if m.full else .2)


def figure(m, mat, c, y, d, bars, thick):
    """One flat body in the plane along `d` over the point c: bars are (s0, s1, h0, h1) in metres from c and y."""
    flat = lambda values: sorted({round(v, 4) for v in values})
    us, vs = flat(v for b in bars for v in b[:2]), flat(v for b in bars for v in b[2:])
    full = {(i, j) for i in range(len(us) - 1) for j in range(len(vs) - 1)
            if any(a < (us[i] + us[i + 1]) / 2 < b and e < (vs[j] + vs[j + 1]) / 2 < f for a, b, e, f in bars)}
    n = (-d[1], d[0])
    half = thick / 2
    at = lambda i, j, o: (c[0] + d[0] * us[i] + n[0] * o * half, y + vs[j], c[1] + d[1] * us[i] + n[1] * o * half)
    for i, j in full:
        for o in (-1, 1):
            m.face(mat, [at(i, j, o), at(i + 1, j, o), at(i + 1, j + 1, o), at(i, j + 1, o)], (n[0] * o, 0, n[1] * o))
        for (di, dj), (a, b) in (((-1, 0), ((0, 0), (0, 1))), ((1, 0), ((1, 0), (1, 1))),
                                 ((0, -1), ((0, 0), (1, 0))), ((0, 1), ((0, 1), (1, 1)))):
            if (i + di, j + dj) not in full:
                p, q = (i + a[0], j + a[1]), (i + b[0], j + b[1])
                m.face(mat, [at(*p, -1), at(*q, -1), at(*q, 1), at(*p, 1)], (d[0] * di, dj, d[1] * di))


def crucifix(m, mat, c, y, d, height, arms, width):
    """A post with level arms, `arms` as (height of the middle, half length)."""
    t = sky(m, width)
    figure(m, mat, c, y, d, [(-t / 2, t / 2, 0, height), *((-w, w, h - t / 2, h + t / 2) for h, w in arms)], t)


def pole(m, mat, c, y, d, height, width, edge):
    """A post tied to its flag by one small triangle, so that the two are one piece. The corners of the flag are at
    `edge` = (s, h0, h1) in the plane along `d`."""
    t = sky(m, width)
    s, h0, h1 = edge
    figure(m, mat, c, y, d, [(-t / 2, t / 2, 0, height), (-t / 2, t / 2, h0, h1)], t)
    at = lambda u, h, o=0: (c[0] + d[0] * u - d[1] * o, y + h, c[1] + d[1] * u + d[0] * o)
    for o in (-1, 1):
        m.face(mat, [at(t / 2, h0, t / 2), at(s, h0), at(s, h1)], (-d[1] * o, 0, d[0] * o))


# --- lamps and domes: pieces that belong together without a common body ---
HAIR = .002                 # width of a hidden link, m: far under a pixel even at arm's length


def drawn(m):
    """How much of every material the mesh holds now: `knit` joins what came later."""
    return {mat: len(rows) for mat, rows in m.groups.items()}


def link(m, mat, p, q):
    """A strip as thin as a hair from p to q. It joins what stands at its ends into one piece."""
    m.face(mat, [p, q, tuple(v + HAIR * k for v, k in zip(p, (.6, .5, .62)))], (0, 1, 0))


def thread(m, mat, path):
    """Links inside a bar of another material, so that the glasses at its ends count as one piece with a post's height."""
    for p, q in zip(path, path[1:]):
        link(m, mat, p, q)


def knit(m, had, *mats):
    """Joins the loose pieces of each material made since `had`, every one to its nearest neighbour."""
    for mat in mats:
        loose = pieces(m.groups.get(mat, [])[had.get(mat, 0):])
        body = loose.pop(0) if loose else []
        gaps = [closest(body, piece) for piece in loose]
        while loose:
            k = min(range(len(loose)), key=lambda i: gaps[i][0])
            _, p, q = gaps.pop(k)
            link(m, mat, p, q)
            new = loose.pop(k)
            gaps = [min(gap, closest(new, piece)) for gap, piece in zip(gaps, loose)]


def closest(one, other):
    return min((sum((a - b) ** 2 for a, b in zip(p, q)), p, q) for p in one for q in other)


def pieces(rows):
    """Corners of every connected piece; the game takes corners within 2 cm for one."""
    parent, spot = {}, {}

    def root(k):
        while parent[k] != k:
            k = parent[k]
        return k
    for tri in rows:
        keys = [tuple(round(v * 50) for v in p) for p, _, _ in tri]
        for key, (p, _, _) in zip(keys, tri):
            parent.setdefault(key, key)
            spot.setdefault(key, p)
        for key in keys[1:]:
            parent[root(key)] = root(keys[0])
    out = {}
    for key, p in spot.items():
        out.setdefault(root(key), []).append(p)
    return list(out.values())
