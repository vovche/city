# Signs of the shops, schools and other places

Українською: [README.uk.md](README.uk.md).

`signs.json` lists the shops, schools, cafes, hotels, pharmacies, banks, post offices, clinics, museums and offices
of the OpenStreetMap extract: the name on the map, or the trade when it has none. `sheet-N.png` are the painted
boards. Lettering, colours and emblems are drawn for this game: no logo of a real company is copied.

1. `tools/world-builder/map/kamianets/sign_list.py --world world/cities/kamianets` rewrites the list. Emblems,
   words, shortened names and the doors of the schools are in that file; `place_list.py` next to it has everything
   that is not a shop or a school, and `LEFT_OUT` with the reasons.
2. `bun tools/world-builder/map/kamianets/sign_sheets.ts world/cities/kamianets <fonts>` paints the sheets and puts
   their places back into the list. It needs Chrome and eight OFL fonts, named at the top of the script.
3. The `signs` step of `kamianets/build.sh` hangs the boards on the finished model. It looks at the walls of the
   house next to the shop, turns to the street, avoids windows, doors and trees, keeps away from places that crowns
   or other houses hide from the street (`sign_sight.py`), and adds a glazed door where the house has none within
   reach. `signs-report.json` in the work folder says where each board is, or why it has none.

Because the boards are hung on the finished walls, a new model of a house needs only a new build. A place with no
house within 6 m on the map gets no board, except the two [kiosks](../assets/kiosks/notes.md). Houses modelled from
photographs carry a board only where a photograph shows one: the pharmacy on Zarvanska 16, the hotels Kleopatra and
U Dominikana, the coffee shop on Zarvanska. Banks that closed years ago are left out.

## Post offices

`map/post-offices.json` lists the post offices of the town: the main one of Ukrposhta and the 13 branches of Nova Poshta
from its own directory (api.novaposhta.ua, December 2026), each with its number, address and coordinates. The game
gets the file with the map. A row with `entrance` stands on the map: `x`, `z` is a place before the door where one can
stand, `yaw` looks at the door. No. 12 is outside the map and has none.
A row with `town` is the branch of a village next to the town that is on the map, too: Dovzhok and Kamianka.
Where grass lies between the door and the street, `map/edits/post-paths.json` adds a footpath.

`post_fronts.py` gives a branch its red front, the canopy and a small sign across the pavement. The look and the parcel
are of this game, not of the company. Other parts of the game rely on the entrances, so a build stops when a door moves
more than 0.6 m from its point. No photograph of the branches was found: the wall and the place of each door are a guess
from the address and the coordinates. No. 11 is in the house that has its address, 15 m from its coordinates.
