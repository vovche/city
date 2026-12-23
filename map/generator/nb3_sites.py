"""Carry replaceable building poses through the existing material-group export."""
import math


def tag(kind, x, y, z, yaw):
    return f'static/okhtyrka/nb3/{kind}/{round(x*100)}/{round(y*100)}/{round(z*100)}/{round(yaw*10000)}'


def house_tag(x, y, z, front, *, kind, roof, standard, edited, dormer, veranda, sample):
    if (edited or not standard or dormer or veranda or sample >= .75
            or kind['name'] != 'silicate-trim' or kind['roof'] != 'hip'
            or roof not in ('roof_metal_red', 'roof_metal_brown')):
        return None
    return tag('house', x, y, z, math.atan2(*front))


def record(ranges, site, groups, before):
    """Record only appended triangles, including any new prop material."""
    for name, triangles in groups.items():
        start = before.get(name, 0)
        if len(triangles) > start:
            ranges.setdefault(name, []).append((start, len(triangles), site))


def partition(groups, ranges):
    """Split only affected groups. Keep ordinary triangles together in source order."""
    for group in groups:
        name = group['material']
        if name not in ranges:
            yield group
            continue
        keys = ('triangles', 'uvs') if 'uvs' in group else ('triangles',)
        ordinary = {key: [] for key in keys}
        cursor = 0
        for start, end, site in ranges[name]:
            if not cursor <= start < end <= len(group['triangles']):
                raise ValueError(f'Invalid triangle range for {site} in {name}')
            for key in keys:
                ordinary[key].extend(group[key][cursor:start])
            cursor = end
        for key in keys:
            ordinary[key].extend(group[key][cursor:])
        if ordinary['triangles']:
            yield dict(material=name, **ordinary)
        for start, end, site in ranges[name]:
            yield dict(material=name, site=site, **{key: group[key][start:end] for key in keys})
