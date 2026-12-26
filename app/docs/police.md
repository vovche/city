# Police and resistance

The game is rated 14+. Limits: no blood or gore, no real people's names, children and old people never
fight, and a child character (passer-by or player) is never shot, hit or hurt.

| What                                    | Where                                                               |
| --------------------------------------- | ------------------------------------------------------------------- |
| Who fights back, who joins              | `src/render/pedestrian-resistance.ts`                               |
| Officers' bodies and uniform            | `src/render/pedestrian-officers.ts`, `avatars/crowd-uniform`        |
| Offences, stars, cooling, arrest, sight | `src/police/` (pure)                                                |
| Officers' behaviour, police cars        | `src/police/force.ts`, `pursuit.ts`, `police-cars.ts`               |
| Detention: stages, way, the scene       | `src/police/detention.ts`, `route.ts`, `src/app/custody*.ts`        |
| The police station, inside and outside  | `src/site/police/`                                                  |
| WASTED and waking up elsewhere          | `src/app/player-impacts.ts`, `src/police/respawn-spot.ts`           |
| Weapons, warning, hit chance            | `src/police/armed.ts`, `gun-props.ts`, `src/app/gunplay.ts`         |
| Beaten people, ambulance                | `src/render/pedestrian-casualty.ts`, `src/rescue/`, `app/rescue.ts` |
| Wiring into the game                    | `src/app/law.ts`                                                    |

- One officer for every block of 4×2 city tiles; the block of the player has theirs nearby, plus one
  more for every two stars (rounded up). Officers are figures of the crowd renderer: no extra draw calls.
- An offence counts when the victim, a passer-by (30 m) or an officer sees it; buildings hide.
- Unseen for a few seconds the level cools, faster inside the school, lyceum or cathedral.
- Police cars appear from two stars while the player drives, and follow the way the player drove.
  Their turns are rounded and taken slower (`src/police/smooth-way.ts`), the ride to the station too.
- Arrest: an officer (or car) holds the player for a moment, then the detention below.
- Menu → «Гра» → «Поліція» switches it off. `window.__bell.law()`, `offend(kind)`, `arrest()` for tests.

## Water

- Police never walk or drive on water (rivers, ponds); passers-by and the ambulance neither.
- While the player floats, rows, sinks or wades, officers go to the bank nearest to them (by road,
  over the bridges, when the river is between), cars drive by road to it, and they watch and call
  from there; shooting follows the table below. Nobody is arrested before coming ashore.

## Shooting and panic

A taser or pistol shot frightens everybody within 200 m (`PANIC_RADIUS_M`): grown passers-by run or
squat, children run, every other driver stops and the rest speed away. It ends 8 s after the last
shot.

## Detention

Handcuffs → walk to the police car → ride along the roads to the station (a long way shows its first
and last 150 m) → walk to the door → duty desk → processing room (handcuffs off, photo, belongings) →
corridor → 60 s in the cell → the door opens and the player walks out through the house (90 s at most)
→ free in front of the station with no stars.

- Time passes only with the game's frames: a hidden tab serves nothing. A stage that cannot finish
  its action ends by its time limit.
- No driving, fighting, map travel or teleports meanwhile; the Escape menu works. Switching the
  police off releases at once.
- The time left is kept in `sessionStorage` (`bell.detention`): a reload puts the player back in the
  cell.
- The player's cell door swings in a yellow frame; a bolt and a lamp over it show locked (red) or
  open (green).
- In the cell: walk, look, sit on the bench (Z), lie on the bunk (X), emotes (E). A dinner comes after
  15 s: eat it on the bench (F), it adds 45 to the stomach. No skipping.

## Police station

An invented house inside the town's police building (OpenStreetMap `amenity=police`): `plan.ts` holds
its place on the front wall and every wall, door and seat in metres. A free player walks into the
lobby; the staff door is shut to them. In front: a porch with the sign, a fenced yard and two parked
police cars, solid like the town. The people inside are one crowd of their own (`figures.ts`); the
poses on furniture are clips of `moves.bin` (`sit_bench`, `sit_eat`, `lie_bunk`, `rub_wrists`, made in
Humans `build/custody.py`).

## WASTED

A player whose health is gone falls, the screen says WASTED, and they wake up on a pavement
300–900 m away (not in a building, water, a road lane or near an officer), with no stars.

## Armed police

| Stars | Officers carry | Reach, damage (health is 100) |
| ----- | -------------- | ----------------------------- |
| 1–2   | baton          | 1.7 m, 15                     |
| 3     | taser          | 7 m, 22                       |
| 4–5   | pistol         | 35 m, 14                      |

- First a shout, «Стій! Поліція!», and 2.5 s to stop.
- No strike or shot at a player who has surrendered (Y or the button) or stood still for 1.5 s; the
  officers then walk up and arrest.
- The chance to hit falls with distance, the player's speed and cover (walls hide all or part of the
  body). Shots at a car dent it and reach the driver at half strength.
- No health left = WASTED. Against a small child body the officers only walk up.
- The setting «Поліція» off removes all of it.

## Beaten people and the ambulance

- The third blow or a heavy one leaves a grown passer-by lying. It counts 30 more than the blow.
  Children run; some grown people run, some stop to look.
- After a few seconds an ambulance comes by road (siren, lamps), two medics walk up, help, carry the
  person to the van and drive away. One call at a time; who waits longer than 90 s is removed.
  It is not police: it comes with the setting off too.
