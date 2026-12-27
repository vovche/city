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
- The officers use the Humans outfit: a light blue shirt, navy vest labelled «ПОЛІЦІЯ», cargo
  trousers, boots, cap and tie. The station and street officers use the same outfit.
- The labelled vest and the service preset are unavailable in the civilian editor, presets, saved
  looks and room looks. Gameplay can issue or remove the outfit on an adult player using
  `playerCamera.setServiceUniform('police')` or `playerCamera.setServiceUniform(null)`. This override
  does not replace the saved outfit or confer police powers. No existing quest issues the uniform.
- An offence counts when the victim, a passer-by (30 m) or an officer sees it; buildings hide.
- Unseen for a few seconds the level cools, faster inside the school, lyceum or cathedral.
- Police cars appear from two stars. They follow a recorded driving trail when available.
  For a short trail, a blocked spawn or a pursuit on foot, they join on a clear nearby street
  and approach the last sighting. The car sees up to 86 metres with a clear line of sight.
  The second patrol joins at four stars.
  The patrol is a Renault Duster II and a Toyota Corolla 2017. Both cars also stand in the station
  yard. The older sedans stay in the car library and can stand in if a patrol model fails to load.
  `pursuit.ts` steers, accelerates and brakes through the same `DriveMode` as the player's car, with
  the current driving physics, road grip and ordinary city collision. Patrol bodies block walkers
  and other patrol vehicles. Their movement uses the same swept impacts as traffic for grown
  characters, and the patrol brakes for children. During detention the patrol car follows a road
  route, brakes behind traffic and appears to cars and buses as a moving obstacle.
- Rebuild the patrol models from `app/` with
  `bun tools/cars/modern/build.ts police-duster police-corolla`.
- G on the driver's side of a patrol car starts a failed takeover. The officer comes out, counters
  the adult player's attempt and restrains them. The same officer can escort the player into
  custody. The player cannot acquire a patrol car. Approaching its right side finds it locked.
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

## Roadside document checks

This is a fictional local game rule. It has no connection to real recruitment criteria,
identity records or actual locations. The character editor sets an adult hero's age under
«Хто». Older adult saves start at 28. Only the appearance saved in this browser includes
that choice. Neither version of the multiplayer appearance payload sends it.

«Гра» → «ТЦК» is off by default, including for existing players. The switch is stored on the
device and also needs «Поліція». Turning either switch off immediately removes the van, its
collision and traffic restrictions, officer, barrier, prompt and temporary uniform. Switching
off «ТЦК» leaves regular police and wanted-level responses active.

With both options enabled, the game can place a roadside van or a checkpoint on a
loaded street. A «ТЦК» inspector and a police officer check one vehicle at a time in
each direction. Traffic and scheduled buses wait at red and get separate clearances.
The patrol car parks on the opposite verge where space allows. Stop before the arm
or approach the parked «ТЦК» van. The officer walks to the car or pedestrian. Use K
or the on-screen button to show the character's card. Drive after the green light.
Each barrier waits for the vehicle's tail to clear before lowering.
A driver who passes the stop or retreats after a clear request has 3 seconds to come
back. Pedestrians must have met the officer first. The card gives 16 seconds to respond.
The clock pauses while waiting in line or using a menu. A failed walk to the window
releases the lane.

- Ignoring the warning starts a two-star pursuit. The inspector, a soldier and the van
  join regular patrols. After one last call the field team can fire at a visible target.
  Y or the surrender button stops their gunfire immediately. An officer who reaches
  a stopped driver can make an arrest. Losing sight of the player starts the usual search.
- Turning off «ТЦК» cancels the detail and its share of the wanted level. Police can
  still pursue other offences, with armoured vehicles at three stars and the tank and
  helicopter at four.

- Within 4.5 m of a visible inspector, E or «Рухи» highlights three gestures with
  a red border and an exclamation mark. Choosing «Курчатко», «67» or «Ой, леле»
  while on foot triggers an escort to the van and a short hearing in a fictional office.
  An adult hero has a 5% chance of a forced draft, flagged as unlawful in the story.
  Otherwise police arrive and the game deducts up to 60 ₴, capped at the current balance.
  K, a tap or an eight-second timeout closes the decision. Turning off «ТЦК» before
  that point cancels the scene without a charge. These are game rules.
- A hero of 25 or younger passes the check. The smallest child characters skip the encounter.
- At 26 or older the check starts a temporary «ЗСУ» shift. Follow the arrow and stop beside
  each medical crate to make three deliveries, on foot or by car. The original clothes and
  normal play return when the route is complete or the two-minute shift ends.
- Traffic and buses leave space for the van and officer. The arm is combined with existing
  rail crossing obstacles. Only contact by the locally driven vehicle counts as the
  player's driving offence.

See `src/inspection` for the rules and layout, `src/app/inspection*.ts` for the encounter
and its lifecycle and `src/render/inspection` for the van, gate and deliveries.
`src/site/intake` loads on demand. The original, locally bundled sheet
`public/assets/things/office-materials.webp` supplies surfaces and blank forms.
It uses no actual documents, addresses or personal details.

## Detention

Handcuffs → walk to the police car → ride along the roads to the station (a long way shows its first
and last 150 m) → walk to the door → duty desk → processing room (handcuffs off, photo, belongings) →
corridor → 60 s in the cell → the door opens and the player walks out through the house (90 s at most)
→ free in front of the station with no stars.

- The escort follows the player's path around parked cars. The fleet renderer opens the right
  rear door of a Duster or Corolla and seats the passenger behind the front passenger seat.
  Classic mode fades the player out during boarding. A blocked walk or a queue lasting more
  than 3.5 seconds cuts to the next safe position.
- Press K or tap «Пропустити поїздку» to skip the drive. The patrol parks in the station yard
  on the regular approach. The timer in the cell always starts at 60 seconds after intake.
- The clock pauses with a hidden tab or the settings menu. A stage that cannot finish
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

## Military pursuit

Two wheeled armoured vehicles try to join from opposite directions at three stars.
They accelerate, steer and brake independently, rolling back if blocked. Street openings
determine how many can appear. At four stars a tracked vehicle and a helicopter join.
Police keep pursuing at both levels. These responses to regular offences are independent
of the optional ТЦК encounters.

The squad heads to the last sighting. The helicopter breaks off after each 23-second pass.
Buildings hide the player from ground units. The aircraft checks the actual roof heights
along its line of sight. The minimap zooms in during pursuit, separates stacked contacts
and highlights the unit lining up an attack.

Only one unit can fire at a time. The amber mark follows briefly, then freezes and turns
red. Leave the marked area, take cover or surrender. Press Y or tap the surrender button
in a car to brake to a stop and hold. Press again to drive away. Stopping, surrendering,
losing sight or dropping below the firing unit's star threshold cancels an incoming
attack, including a shot already in flight.

| Unit         | Warning | Locked area radius | Damage on foot | Damage in a vehicle |
| ------------ | ------- | ------------------ | -------------- | ------------------- |
| Armoured car | 1.87 s  | 1.84 m             | 16             | 8                   |
| Tank         | 2.6 s   | 3.65 m             | 36             | 18                  |
| Helicopter   | 2.2 s   | 2.4 m              | 21             | 10.5                |

At four and five stars the units reload sooner. The timing and rules live in
`src/army/engagement.ts`. The collision and roof probes are in `src/app/army-world.ts`.
`window.__bell.law()?.army` shows their positions and the current attack for testing.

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

## Spike strips

At two stars or more, police who can see a moving car can close one straight lane.
A two-note warning and the distance in metres give the driver time to brake or change
lanes. A failed search for clear asphalt, a cross street or a blocked escape lane skips
deployment. A strip folds away after the pass, a detour or a timeout. No road kit is
built during ordinary driving.

Each wheel can lose pressure separately. Less grip, drive and top speed apply to the
damaged vehicle in both driving modes. A different car keeps its own tyres. Stop for
six continuous seconds to repair them. Turning police off clears the road and repairs
the tyres. The city pages also draw the flats on each affected wheel.

## Beaten people and the ambulance

- The third blow or a heavy one leaves a grown passer-by lying. It counts 30 more than the blow.
  Children run; some grown people run, some stop to look.
- After a few seconds an ambulance comes by road (siren, lamps), two medics walk up, help, carry the
  person to the van and drive away. One call at a time; who waits longer than 90 s is removed.
  It is not police: it comes with the setting off too.
