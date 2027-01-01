"""Which function draws which building of rows_square.py."""
import bastion_corner
import bastion_pavilion
import casemate_lab
import square_yards
import toll_booth
import trynitarska_corner
import zamkova_terraces

EXTRAS = {800123511: casemate_lab.casemate, 800122658: zamkova_terraces.pavilion, 800122642: zamkova_terraces.west,
          800122632: zamkova_terraces.edge,
          800121848: zamkova_terraces.south, 800122143: bastion_corner.corner, 800123531: bastion_pavilion.pavilion,
          585399101: toll_booth.booth, 800122587: square_yards.stand,
          170317498: zamkova_terraces.tiled, 274565502: trynitarska_corner.houses}
