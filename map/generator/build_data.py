"""Builds data.json, the whole city as triangles and colliders, from map data and map/sources.

The steps are the files of stages/, run in name order in ONE namespace: a later stage reads what the
earlier ones left, and the order of statements decides ids, random seeds and therefore the result.
Add code to the stage it belongs to; add a stage only between two others. Hand-made data belongs to
map/sources, not here.
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STAGES = sorted((HERE / 'stages').glob('[0-9][0-9]_*.py'))


def source():
    """Text of all stages, for tests that check or extract single functions."""
    return '\n'.join(path.read_text(encoding='utf-8') for path in STAGES)


if __name__ == '__main__':
    sys.path.insert(0, str(HERE))
    namespace = {'__name__': 'build_data', '__builtins__': __builtins__}
    for stage in STAGES:
        exec(compile(stage.read_text(encoding='utf-8'), str(stage), 'exec'), namespace)
