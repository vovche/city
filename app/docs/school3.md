# Ліцей (`school-3`): the walkable interior

`src/site/lyceum/`. Procedural, no asset files. **The layout is invented on purpose**: it is a working
school in a frontline town, so do not look for or reproduce its real floor plans, room numbers or exits,
and do not add a shelter or basement. Only the storeys, the atrium with 4 × 8 skylights and the entrance
niche follow the outside model (`map/assets/schools/school-3`).

| File                                                | What                                                           |
| --------------------------------------------------- | -------------------------------------------------------------- |
| `plan.ts`, `walls.ts`, `items.ts`                   | rooms, stairs, walls, furniture; pure, walked by the unit test |
| `walkable.ts`, `walker.ts`, `doors.ts`, `view.ts`   | where a body and the camera may be, the way in and out         |
| `shell.ts`, `stairs.ts`, `furniture.ts`, `decor.ts` | drawing                                                        |
| `pictures.ts`, `palette.ts`, `light.ts`             | painted atlas, colours, light baked per vertex                 |

`src/site/indoor/` is shared with the cathedral: the triangle builder, entering and leaving, the veil and
hint, the inside-only camera layer, the calm stride.

In the game: walk south into the entrance niche (`/drive?drive=0&at=1298.5,903,3.14159&camera=third`).
Two stairwells lead to all three floors. Test: `tests/unit/lyceum-walk.test.ts`; debug API: `__bell.lyceum`.
