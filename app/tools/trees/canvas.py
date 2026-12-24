"""A small painter for leaf cards: leaves and twigs laid over each other from back to front.

Everything is measured in metres; x to the right, y up, the origin at the pivot of the card.
"""

import numpy as np

SUPER = 2  # painted at twice the size, then halved
CONTACT_SHADE = 0.38  # how much a leaf darkens what lies right behind it


def blur(a, radius):
    """Three box blurs, close to a Gaussian."""
    if radius < 1:
        return a
    r = int(radius)
    for axis in (0, 1) * 2:
        pad = [(0, 0), (0, 0)]
        pad[axis] = (r + 1, r)
        c = np.cumsum(np.pad(a, pad), axis)
        n = c.shape[axis]
        a = (np.take(c, range(2 * r + 1, n), axis) - np.take(c, range(0, n - 2 * r - 1), axis)) / (2 * r + 1)
    return a


class Canvas:
    def __init__(self, width_px, height_px, metres_wide, pivot):
        """`pivot`: place of the origin as shares of the card, from the left and from the bottom."""
        self.w, self.h = width_px * SUPER, height_px * SUPER
        self.scale = self.w / metres_wide
        self.wide, self.pivot = metres_wide, pivot
        # premultiplied: colour, alpha, normal
        self.data = np.zeros((self.h, self.w, 7), np.float32)

    def to_px(self, x, y):
        return self.pivot[0] * self.w + x * self.scale, (1 - self.pivot[1]) * self.h - y * self.scale

    def _window(self, xs, ys, margin):
        a, b = max(int(min(xs) - margin), 0), min(int(max(xs) + margin) + 1, self.w)
        c, d = max(int(min(ys) - margin), 0), min(int(max(ys) + margin) + 1, self.h)
        return (a, b, c, d) if a < b and c < d else None

    def _over(self, window, top, shade):
        """Premultiplied `top` over the window; what lies under it gets a soft contact shadow."""
        a, b, c, d = window
        under = self.data[c:d, a:b]
        if shade > 0:
            reach = max(2, int(0.006 * self.scale))
            shadow = np.roll(blur(top[..., 3], reach), reach, 0)
            under[..., :3] *= 1 - shade * np.clip(shadow, 0, 1)[..., None]
        under *= 1 - top[..., 3:4]
        under += top

    def leaf(self, leaf, base, angle, length, narrow=1.0, tilt=(0.0, 0.0), light=1.0, shade=CONTACT_SHADE):
        """`angle`: direction of the leaf, 0 = up, clockwise. `narrow`: width seen from the side."""
        source = leaf.for_height(length * self.scale)
        h, w = source.shape[:2]
        along = np.array([np.sin(angle), np.cos(angle)])
        across = np.array([np.cos(angle), -np.sin(angle)])
        half = length * leaf.aspect * narrow / 2
        corners = [np.array(base) + along * v + across * u for v in (0, length) for u in (-half, half)]
        px = [self.to_px(*p) for p in corners]
        window = self._window([p[0] for p in px], [p[1] for p in px], 12)
        if window is None:
            return
        a, b, c, d = window
        gx, gy = np.meshgrid(np.arange(a, b) + 0.5, np.arange(c, d) + 0.5)
        x = (gx - self.pivot[0] * self.w) / self.scale - base[0]
        y = ((1 - self.pivot[1]) * self.h - gy) / self.scale - base[1]
        u = (x * across[0] + y * across[1]) / (2 * half) + 0.5
        v = 1 - (x * along[0] + y * along[1]) / length
        top = sample(source, u * w - 0.5, v * h - 0.5)
        n = top[..., 4:7].copy()
        top[..., 4] = n[..., 0] * across[0] + n[..., 1] * along[0] + tilt[0] * top[..., 3]
        top[..., 5] = n[..., 0] * across[1] + n[..., 1] * along[1] + tilt[1] * top[..., 3]
        top[..., :3] *= light
        self._over(window, top, shade)

    def twig(self, points, widths, colour, shade=0.25):
        """A round twig along points; widths in metres at every point."""
        points = np.asarray(points, float)
        for p, q, r0, r1 in zip(points[:-1], points[1:], widths[:-1], widths[1:]):
            (x0, y0), (x1, y1) = self.to_px(*p), self.to_px(*q)
            w0, w1 = max(r0 * self.scale, 1.3) / 2, max(r1 * self.scale, 1.3) / 2
            window = self._window((x0, x1), (y0, y1), max(w0, w1) + 6)
            if window is None:
                continue
            a, b, c, d = window
            gx, gy = np.meshgrid(np.arange(a, b) + 0.5, np.arange(c, d) + 0.5)
            dx, dy = x1 - x0, y1 - y0
            size = max(np.hypot(dx, dy), 1e-6)
            t = np.clip(((gx - x0) * dx + (gy - y0) * dy) / size**2, 0, 1)
            ex, ey = gx - x0 - t * dx, gy - y0 - t * dy
            r = w0 + (w1 - w0) * t
            far = np.hypot(ex, ey)
            alpha = np.clip(r - far + 0.5, 0, 1).astype(np.float32)
            side = ((gx - x0) * dy - (gy - y0) * dx) / size / np.maximum(r, 1)
            side = np.clip(side, -1, 1)
            top = np.zeros(alpha.shape + (7,), np.float32)
            top[..., :3] = np.asarray(colour) * (alpha * (1 - 0.35 * side**2))[..., None]
            top[..., 3] = alpha
            top[..., 4], top[..., 5] = alpha * side * dy / size * 0.8, alpha * side * dx / size * 0.8
            top[..., 6] = alpha * np.sqrt(1 - 0.64 * side**2)
            self._over(window, top, shade if t.size else 0)

    def card(self, other, base, angle, size, narrow=1.0, light=1.0, shade=0.45, tilt=(0.0, 0.0)):
        """Another finished card (premultiplied picture with its own pivot) as one piece of a cluster."""
        picture, metres, pivot = other
        h, w = picture.shape[:2]
        k = size
        along = np.array([np.sin(angle), np.cos(angle)])
        across = np.array([np.cos(angle), -np.sin(angle)]) * narrow
        wide, tall = metres * k, metres * k * h / w
        corners = [
            np.array(base) + across * u * wide + along * v * tall
            for u in (-pivot[0], 1 - pivot[0]) for v in (-pivot[1], 1 - pivot[1])
        ]
        px = [self.to_px(*p) for p in corners]
        window = self._window([p[0] for p in px], [p[1] for p in px], 8)
        if window is None:
            return
        a, b, c, d = window
        gx, gy = np.meshgrid(np.arange(a, b) + 0.5, np.arange(c, d) + 0.5)
        x = (gx - self.pivot[0] * self.w) / self.scale - base[0]
        y = ((1 - self.pivot[1]) * self.h - gy) / self.scale - base[1]
        unit = across / narrow
        u = (x * unit[0] + y * unit[1]) / narrow / wide + pivot[0]
        v = 1 - ((x * along[0] + y * along[1]) / tall + pivot[1])
        source = picture
        while source.shape[0] / (tall * self.scale) > 1.6 and min(source.shape[:2]) > 8:
            source = (source[0::2, 0::2] + source[1::2, 0::2] + source[0::2, 1::2] + source[1::2, 1::2]) / 4
        top = sample(source, u * source.shape[1] - 0.5, v * source.shape[0] - 0.5)
        n = top[..., 4:7].copy()
        top[..., 4] = n[..., 0] * unit[0] + n[..., 1] * along[0] + tilt[0] * top[..., 3]
        top[..., 5] = n[..., 0] * unit[1] + n[..., 1] * along[1] + tilt[1] * top[..., 3]
        top[..., :3] *= light
        self._over(window, top, shade)

    def finish(self):
        p = self.data
        return (p[0::2, 0::2] + p[1::2, 0::2] + p[0::2, 1::2] + p[1::2, 1::2]) / 4


def sample(source, x, y):
    """Bilinear, empty outside."""
    h, w = source.shape[:2]
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None].astype(np.float32), (y - y0)[..., None].astype(np.float32)
    out = 0
    for dy, wy in ((0, 1 - fy), (1, fy)):
        for dx, wx in ((0, 1 - fx), (1, fx)):
            xi, yi = x0 + dx, y0 + dy
            inside = ((xi >= 0) & (xi < w) & (yi >= 0) & (yi < h))[..., None]
            out = out + source[np.clip(yi, 0, h - 1), np.clip(xi, 0, w - 1)] * (wx * wy * inside)
    return out
