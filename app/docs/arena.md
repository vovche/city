# The arena

Українською: [arena.uk.md](arena.uk.md)

A ring with stands and lamps on the island of the roundabout, a few steps from where the game begins; 🥊 on
the map. G or the button «Бій» beside it opens the window: who fights, against whom, how hard. A bout goes to
two rounds of up to 60 s, seen from the side, one against one, in the manner of arcade fighting games. It is a
mode of its own: it shares nothing with the blows of the street, and nobody is arrested, robbed or hurt for
good. All fighters are grown-ups; a player who walks as a child chooses one of the six and not «Я».

| Keys                  | What they do                                                          |
| --------------------- | --------------------------------------------------------------------- |
| A D or arrows         | walk; twice quickly is a dash; back is also a guard                   |
| W, or S twice quickly | step aside, into the picture or out of it                             |
| S                     | crouch: high blows go over, and every button does something else      |
| U I J K               | left hand, right hand, left leg, right leg; in a row they make chains |
| O                     | hold; the one who is held presses it to get out                       |
| Space or L            | guard, with S a low one                                               |

On a touch screen there is a stick and the same buttons. Wins in a row and the best row are kept in
`bell.arena` (`src/fight/record.ts`); a bout that was left counts for nothing.

| Files                                                | Hold                                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------------------- |
| `src/fight/`                                         | the bout: moves, blows, rounds, holds, opponents, fighters, place; pure |
| `src/fight/body/`                                    | how two bodies move and touch; pure                                     |
| `src/app/arena.ts`, `arena-bout.ts`                  | the arena in the running game; one bout                                 |
| `src/app/arena-eye.ts`, `-sounds.ts`, `-light.ts`    | the camera, the sounds, the lamps of the evening                        |
| `src/render/arena/`, `src/render/fight/`             | ring, stands, crowd, sparks; a fighter with gloves and a shadow         |
| `src/ui/arena-hud.ts`, `arena-panel.ts`, `arena.css` | health, rounds, clock, touch buttons; the windows                       |
| `tools/people/fight/`                                | bakes `public/people/fight.bin` from the recordings                     |
| `tools/fight/lab.html`                               | the ring without the town, frame by frame                               |

## The bout and the bodies

The bout (`createBout`) counts 60 steps a second on numbers only: place, phase, the time in the recording. The
same orders give the same bout on every machine, so the tests play whole ones. A move is a cut of a recording;
its blows land at the moments and places the recording has them, and the table in `moves.ts` adds the damage,
the stun and what follows. An opponent (`mind.ts`) gives the same orders as a player and sees the other one
late; the difficulty is how late, how often they guard, and how long they think.

The bodies (`createBodies`) follow the bout and never change it. For every frame, in this order:

1. the recording of the move; what the body did before dies away on a spring, so moves have no seams;
2. breath, crouch, a look at the other one, and the springs of the blows taken (`recoil.ts`);
3. the feet: one that stands is locked to the floor until the body has gone too far, then it steps;
4. the limb of a blow is led to the head, trunk or leg it lands on, a guard to the blow it meets, hands to the
   neck in a hold (`aiming.ts`, `touch.ts`), and nothing goes into the other body;
5. no hand or foot is faster than a limb can be, and no elbow changes sides at once (`steady.ts`).

Whoever changes one of them runs `bun test ./tests/unit/fight-bodies.test.ts`, which measures sliding feet,
stretched limbs, jumps and the fist at the head, and then looks: `/tools/fight/lab.html?a=bairak&b=malva`
on the dev server, `lab.pause = true; lab.advance(3)`.

## Adding

- **A move:** a cut in `tools/people/fight/moves.py`, `python3 tools/people/fight/bake.py` (needs the CMU
  recordings, see its header), the name in `FIGHT_CLIPS`, a row in `MOVE_TABLE`, a key in `moveFor`.
- **A fighter:** an entry in `HEROES` (`roster.ts`) with clothes of the wardrobe and a temper, and a portrait
  `public/arena/<id>.webp`, 224 px. Grown-ups only, invented names only. Clothes that bare the shoulders tear
  there: the body under them has no skin.
- **A difficulty:** `TEMPERS`. A test holds the order: who presses keys at random wins most easy bouts, fewer
  medium ones and under half of the hard ones.

From the console: `__bell.arena().start({ own: 'malva', rival: 'kremin', skill: 'hard' })`, then `state()` and
`advance(seconds)`. The scenario `arena` switches all of it off.
