"""Which streets are driven one way, read from the OSM tags. Pure."""


def one_way_rows(elements, ref):
    """`oneWay` and `roundabouts` of drive.json: contract ids (`ref`) of the ways driven only in their drawn direction.

    OSM means `junction=roundabout` to be one-way without another tag, and often cuts a ring into several open ways.
    """
    one_way, rings = [], []
    for element in elements:
        tags = element.get('tags') or {}
        if element['type'] != 'way' or 'highway' not in tags:
            continue
        ring = tags.get('junction') == 'roundabout'
        if ring:
            rings.append(ref(element['id']))
        if ring or tags.get('oneway') == 'yes':
            one_way.append(ref(element['id']))
    return {'oneWay': one_way, 'roundabouts': rings}
