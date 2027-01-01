"""Which function finishes which house from the Polish Market to the bridge. Rear openings are a guess."""
from monastery import cells
from pavilion import pavilion
from pink_long import long_house
from pink_narrow import narrow_house
from tatarska import tatarska_eighteen, tatarska_house
from troitska_south import troitska_one, troitska_two
from yard_houses import corner_house, dovha, plain_yard, red_roof, zarvanska_seven
from zarvanska_eight import zarvanska_eight
from zarvanska_yard import golden_house, mansard, rust_house

EXTRAS = {82674981: troitska_two, 274366878: tatarska_house, 274534614: tatarska_eighteen, 82675001: troitska_one,
          274535331: narrow_house,
          82674973: long_house, 82674984: zarvanska_eight, 82674970: golden_house, 1561147529: rust_house,
          274541145: mansard, 82674997: cells, 82675005: pavilion, 82675003: zarvanska_seven,
          343681928: corner_house, 274562422: dovha(274562422, 1, 3, 2, 6, 0), 274562406: dovha(274562406, 4, 1, 0, 7, 3),
          218450232: plain_yard, 218450229: red_roof}
