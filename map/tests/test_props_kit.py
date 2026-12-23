"""Geometry smoke tests for map/generator/props.py (realism street props).

Plain python (also collectable by pytest):  python3 map/tests/test_props_kit.py
"""
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import props  # noqa: E402


def emit_into():
    tris = []

    def emit(material, a, b, c):
        tris.append((material, a, b, c))

    return tris, emit


def test_cars_are_low_poly_and_complete():
    for variant, (length, width, height) in props.CAR_SPECS.items():
        tris, emit = emit_into()
        props.add_car(emit, 10.0, 20.0, 1.0, 0.0, 5.0, variant, 'car_white')
        materials = Counter(m for m, *_ in tris)
        assert 45 <= len(tris) <= 64, (variant, len(tris))
        assert materials['car_glass'] == (6 if variant == 'van' else 8), (variant, materials['car_glass'])
        assert materials['car_tyre'] == 24, (variant, materials['car_tyre'])
        assert materials['car_light'] == 4 and materials['car_light_red'] == 4
        assert materials['car_white'] >= 10
        # Every vertex is within the body envelope (no stray triangles).
        xs = [p[0] for _, *tri in tris for p in tri]
        ys = [p[1] for _, *tri in tris for p in tri]
        zs = [p[2] for _, *tri in tris for p in tri]
        assert max(xs) - min(xs) <= length + 0.2, variant
        assert max(zs) - min(zs) <= width + 0.1, variant
        assert 4.7 <= min(ys) <= 5.4 and max(ys) - 5.0 <= height + 0.02, variant


def test_street_prop_triangle_budgets():
    assert len(props.CAR_SPECS) == 4
    tris, emit = emit_into()
    props.add_pole(emit, 0, 0, 0, 8.0, 0.14, 0.085, 'pole_concrete', sides=4)
    assert len(tris) == 8
    tris, emit = emit_into()
    props.add_trunk(emit, 'tree_trunk', 3, 4, 0, 2.5, 0.15, 0.06, sides=3)
    assert len(tris) == 6
    tris, emit = emit_into()
    props.add_ribbon(emit, 'wire', 0, 7, 0, 30, 7, 0, segments=3, sag=0.5)
    assert len(tris) == 6
    tris, emit = emit_into()
    props.add_street_lamp(emit, 0, 0, 0, 1, 0, 0, -1)
    assert 12 <= len(tris) <= 18
    tris, emit = emit_into()
    props.add_bench(emit, 0, 0, 1, 0, 0)
    assert len(tris) == 16
    tris, emit = emit_into()
    props.add_bin(emit, 0, 0, 0, 1, 0)
    assert len(tris) == 18
    tris, emit = emit_into()
    props.add_kiosk(emit, 0, 0, 1, 0, 0, 'landmark_trim', 'roof_flat', 'awning_red')
    assert len(tris) == 24
    tris, emit = emit_into()
    props.add_bus_stop(emit, 0, 0, 1, 0, 0)
    assert 40 <= len(tris) <= 56, len(tris)
    assert {m for m, *_ in tris} <= {'bus_shelter', 'bus_glass', 'gate_wood', 'lamp_pole'}


def test_sample_offset_line_stays_on_one_side():
    pts = [(0.0, 0.0), (100.0, 0.0)]
    samples = props.sample_offset_line(pts, 25.0, 5.0)
    assert len(samples) == 4
    for x, z, tx, tz in samples:
        assert abs(tx - 1.0) < 1e-9 and abs(tz) < 1e-9
        assert abs(z - 5.0) < 1e-9  # left of the +x direction is +z
        assert 0 < x < 100


if __name__ == '__main__':
    test_cars_are_low_poly_and_complete()
    test_street_prop_triangle_budgets()
    test_sample_offset_line_stays_on_one_side()
    print('props-kit: all probes passed')
