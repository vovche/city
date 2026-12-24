"""What grows on a place, as numbers over the world: noise, crops, gardens."""
import numpy as np


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def value_noise(x, z, size, seed):
    """Smooth random numbers 0..1 over the world, one per `size` metres."""
    dice = np.random.default_rng(seed).random((64, 64)).astype(np.float32)
    u, v = x / size + 4096.0, z / size + 4096.0
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    f, g = u - i, v - j
    f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    at = lambda a, b: dice[(j + b) % 64, (i + a) % 64]
    return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g


def gardens(x, z):
    """Strips of vegetable gardens and orchards behind the houses, as reflectance."""
    turn = value_noise(x, z, 900.0, 3) * 3.0
    along, across = x * np.cos(turn) + z * np.sin(turn), z * np.cos(turn) - x * np.sin(turn)
    strip = np.floor(across / 17.0) * 57 + np.floor(along / 46.0) * 131
    dice = np.random.default_rng(7).random(1009)[np.mod(strip, 1009).astype(int)]
    tones = np.array([[0.105, 0.085, 0.055], [0.05, 0.08, 0.022], [0.082, 0.1, 0.034], [0.066, 0.094, 0.026], [0.036, 0.058, 0.018]])
    return tones[np.minimum((dice * 5).astype(int), 4)]


def fields(x, z):
    """Fields of a summer: parcels of one crop each, turned with the lie of the land."""
    turn = np.floor(value_noise(x, z, 2300.0, 11) * 4) * 0.42
    along, across = x * np.cos(turn) + z * np.sin(turn), z * np.cos(turn) - x * np.sin(turn)
    parcel = np.floor(across / 230.0) * 71 + np.floor(along / 520.0 + 0.3 * np.floor(across / 230.0)) * 137
    dice = np.random.default_rng(12).random(997)[np.mod(parcel, 997).astype(int)]
    crops = np.array([[0.175, 0.15, 0.064], [0.13, 0.118, 0.052], [0.07, 0.092, 0.03], [0.21, 0.178, 0.078], [0.096, 0.1, 0.04]])
    rows = 1 + 0.12 * (value_noise(along / 9, across, 24.0, 13) - 0.5)
    return crops[np.minimum((dice * 5).astype(int), 4)] * rows[..., None]


def blur(a, radius):
    """Mean over a square of 2 * radius + 1 cells."""
    for axis in (0, 1):
        wide = [(radius + 1, radius) if k == axis else (0, 0) for k in (0, 1)]
        sums = np.cumsum(np.pad(a.astype(np.float64), wide, 'edge'), axis)
        n = a.shape[axis]
        later = np.take(sums, np.arange(2 * radius + 1, 2 * radius + 1 + n), axis)
        a = (later - np.take(sums, np.arange(n), axis)) / (2 * radius + 1)
    return a.astype(np.float32)
