# Покровський собор: the walkable interior

`src/site/cathedral/`. The entire interior is drawn in code (geometry, light baked per vertex, pictures
on one canvas). The client fetches the interior code near the church and builds the scene on first
entry. Inside, the client pauses town rendering with `CityRenderer.setPaused` and a camera layer mask.

| File                                                       | What                                                                          |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `plan.ts`                                                  | dimensions, walls, furniture footprints, doors; pure, walked by the unit test |
| `walker.ts`, `view.ts`, `site.ts`                          | walking, what the cameras see, entering and leaving                           |
| `sound.ts`, `belfry.ts`                                    | the nave, footsteps and the Vvedenska bell tower                              |
| `shell.ts`, `walls.ts`, `vaults.ts`, `dome.ts`, `floor.ts` | architecture                                                                  |
| `iconostasis.ts`, `furnishings.ts`                         | what stands in it                                                             |
| `paint-*.ts`, `pictures.ts`, `atlas.ts`                    | the pictures                                                                  |

In the game: walk into the west, north or south door. No running, jumping, fights or dances inside.

## Sound

Entering the cathedral fades in the room tone. Walking triggers footsteps on stone by distance
travelled. The three local recordings are listed in `public/assets/effects/CREDITS.txt`.

The Vvedenska bell tower rings daily at 08:00, 12:00 and 18:00 Kyiv time (8, 12 and 6 strikes).
The schedule follows the real clock in `Europe/Kyiv` in every lighting mode, including «Авто».
The centre of the audible circle is the Vvedenska tower's placement in
`world/map/assets/churches/vvedenska/asset.json`. The sound travels at 343 m/s. Each 800 m
halves the gain, including during a ringing stroke. The bell is still audible at 2 km in every
direction. Crossing the boundary fades out the ringing. Walls and vehicles muffle it further.

## Taken from sources

- Plan (measured drawing) and 1961 cross-section: tripartite church, octagon with four piers, narthex,
  square altar, doors west, north, south; drum with eight windows, cloister vault, lantern; about 39 m
  inside. [Ukraina Incognita](https://baroko.ukrainaincognita.com/objects/pokrovskyj-sobor-v-ohtyrczi/),
  [ВУЕ](https://vue.gov.ua/Покровського_собору_комплекс_в_Охтирці).
- Ionic pilasters, whitewash, Rococo stucco, the archangel relief over the central arch, oil paintings
  in the pendentives, iron ties: the same two pages and
  [Wikipedia](<https://uk.wikipedia.org/wiki/Покровський_собор_(Охтирка)>).
- Colours and furnishings: photographs in
  [Commons, Interior of Intercession Cathedral](https://commons.wikimedia.org/wiki/Category:Interior_of_Intercession_Cathedral,_Okhtyrka)
  (CC BY / BY-SA; looked at only, not packed): gilded ivory iconostasis in five tiers, yellow octagon
  with medallions, pale blue dome with yellow ribs, brass chandeliers, blue shrine, large veil icon,
  narthex with a painted sky and two angels, stone floor with a patterned aisle.

## Assumed or simplified

- Sizes are scaled from the drawings, not measured; the two sources' drawings are fitted to the OSM
  footprint.
- Icons, stucco and paintings are stylised originals; their subjects and order only follow the general
  arrangement in the photographs. No monograms or portraits of real people.
- Where furniture stands, and the north and south passages' open doors.
- The altar and the choir gallery over the narthex are closed.
- The outside model of the cathedral is unchanged apart from the three doors.
