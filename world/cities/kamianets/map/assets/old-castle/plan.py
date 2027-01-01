"""Where everything of the Old Castle stands: OpenStreetMap outlines in map metres and heights.

The outlines are survey data; the heights come from published measurements of single towers and from
the proportions on photographs (see notes.md), so they are good to about a metre.
"""
ORIGIN = (-812.0, 340.0)

# --- heights, metres of the city map ---
GATE = 39.0            # sill of the east gate
GATE_S = 10.98         # along the first side of EAST from the tower
GATE_AT = (-751.219, 367.058)      # the same place on the map
GATE_HALF = 1.5
GATE_HEIGHT = 4.2
GATE_RISE = 0.8
TICKET_OFFICE = (-743.7, 376.0)
YARD = 42.0            # middle and west of the courtyard
TERRACE = 41.0         # narrow terrace under the north wall
ROAD = 33.5            # street below it
NORTH_TOP = 51.5       # crest of the north wall
SOUTH_TOP = 50.0       # crest of the south wall under the gallery roof
WALK = 47.6            # planks of the wooden gallery
BATTERY = 50.2         # paved platform over the north-west casemates
DEEP = 24.0            # masonry goes down to here inside the hill


def yard(x, z=0.0):
    """The courtyard climbs from the gate and is level from its middle on."""
    return GATE + (YARD - GATE) * min(1.0, max(0.0, (-752.0 - x) / 48.0))


# --- towers: centre, radius ---
LANCKORON = (-808.0, 326.5)
COMMANDANT = (-834.0, 315.6)
ROZHANKA = (-857.4, 298.0)
WATER = (-809.9, 264.4)
LASKA = (-880.3, 346.7)
TENCHYN = (-853.6, 368.3)
KOVPAK = (-808.5, 386.3)
PAPAL = (-772.0, 395.3)
TURRET = (-783.7, 345.0)
NEW_EAST = [(-752.1, 346.5), (-750.8, 350.6), (-749.0, 356.3), (-738.9, 358.5), (-730.7, 346.9), (-740.4, 339.4)]
NEW_WEST = [(-898.6, 318.3), (-907.4, 317.9), (-911.6, 315.5), (-915.1, 312.0), (-917.0, 307.9), (-916.7, 304.9),
            (-915.1, 301.1), (-911.4, 298.1), (-907.2, 296.8), (-901.6, 297.3), (-897.1, 302.0), (-894.7, 308.7)]
DAY = [(-892.5, 326.8), (-880.5, 315.0), (-882.5, 313.2), (-891.1, 305.5), (-894.7, 308.7), (-898.6, 318.3)]

# --- walls, west to east; EAST runs south ---
NORTH = [(-854.3, 302.9), (-836.2, 314.4), (-832.0, 316.8), (-813.6, 327.1), (-806.1, 331.7), (-785.2, 344.3),
         (-774.2, 349.7), (-768.1, 352.5)]
TERRACE_WALL = [(-856.1, 292.3), (-845.2, 286.7), (-832.6, 298.6), (-812.1, 318.0), (-805.7, 319.7), (-799.8, 324.0),
                (-762.8, 341.4), (-752.1, 346.5)]
BATTERY_OUT = [(-862.2, 294.6), (-870.0, 295.2), (-877.5, 295.2), (-884.0, 297.2), (-888.8, 301.0), (-891.1, 305.5)]
BATTERY_IN = [(-865.5, 304.4), (-873.0, 306.2), (-882.5, 313.2)]
WEST = [(-892.5, 326.8), (-882.7, 340.5)]
SOUTH_A = [(-873.7, 347.0), (-868.9, 354.7), (-864.9, 358.1), (-854.5, 363.9)]
SOUTH_B = [(-849.1, 367.4), (-841.5, 373.3), (-827.6, 380.5), (-811.3, 383.8)]
SOUTH_C = [(-804.7, 386.0), (-793.3, 391.9), (-782.9, 395.0), (-777.0, 396.5)]
SOUTH_D = [(-767.0, 396.4), (-757.5, 397.2)]
EAST = [(-749.0, 356.3), (-753.6, 378.6), (-754.9, 385.2), (-757.5, 397.2)]     # the gate is in its first side
KARVASARY = [(-841.5, 373.3), (-857.7, 393.0), (-842.7, 418.0), (-839.2, 419.8), (-812.3, 416.3), (-778.9, 427.9),
             (-758.7, 400.2), (-757.5, 397.2)]
STREET_WALL = [(-842.4, 269.0), (-831.0, 276.2), (-776.8, 313.4), (-765.2, 317.3), (-754.0, 322.0), (-751.7, 323.9),
               (-729.7, 333.6), (-726.2, 332.4), (-702.5, 335.7)]
APPROACH = [(-753.6, 378.6), (-751.0, 382.7), (-737.3, 375.8), (-721.0, 368.4), (-700.9, 357.6)]
WATER_WALL = [(-831.0, 276.2), (-822.4, 266.6), (-815.0, 266.8)]

# --- houses of the courtyard ---
BARRACKS_EAST = [(-806.1, 331.7), (-812.7, 341.9), (-779.6, 359.6), (-774.2, 349.7), (-782.1, 345.8), (-785.2, 344.3)]
BARRACKS_WEST = [(-854.3, 302.9), (-860.7, 313.3), (-819.6, 337.2), (-813.6, 327.1), (-832.0, 316.8), (-836.2, 314.4)]
GATE_HOUSE = [(-752.1, 346.5), (-762.5, 340.7), (-768.1, 352.5), (-755.9, 357.5), (-750.8, 350.6)]
WHITE_HOUSE = [(-782.9, 395.0), (-780.5, 387.8), (-803.4, 380.1), (-805.1, 384.6), (-804.7, 386.0), (-793.3, 391.9)]
STONE_HOUSE = [(-768.8, 390.4), (-766.9, 381.7), (-754.9, 385.2), (-757.5, 397.2), (-766.3, 396.4)]
