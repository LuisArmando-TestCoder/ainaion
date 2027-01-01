# Guardrails for repeating objects

What everything that is laid more than once has to hold to: columns, rails, balusters, lamps, urns, flowers, arches, tiles, steps. The rules were gathered from what O asked for across the project and from `dreams.md`. Read this before you make such a thing. Where a rule can be checked by a machine, its check is named; where it says **by eye**, somebody has to look. When O corrects something, add the rule here and its check in the same patch.

## How to make one

1. **Name the block.** A column, a baluster and a handrail are three blocks. Work on each alone, around its own middle `[0, 0, 0]`.
2. **Draw its outline** with `moulded(foot, turns)` in `src/engine/world/parts/mouldings.ts`: straight, round, hollow, ogee, quarter. Never type a row of bare points for a curve.
3. **Choose its faces** from `PART_FACES` in `src/engine/gpu/shaders/part-bake.wgsl.ts`. If none fits, add one there; do not paint in the building's shader.
4. **Lay it** with `blockOf(what, at, pieces)`. The meshes, the plainer levels, the grouping and the instances follow by themselves.
5. **Piece the blocks together** in one function that knows only lengths, like `railing`. Every place is reckoned from those lengths.
6. **Look at it** on the local run from 1 m, 20 m, 100 m and from outside.

## Shape

- **Every object goes through the skills.** Layered skin, layered shape, and layered collision once it is ready, for whatever is new. What is old and still owes one stands in `lint/objects.js`, and that list only shrinks. Check: the lint rule `ainaion/one-element` and `npm run objects:kept`, a part of the handover.
- **One system for each type of thing.** No second column, no railing of its own for one hall. Give the shared one a setting. Check: the lint rules `ainaion/one-element` and `ainaion/one-technique`.
- **Whatever is repeated is a block.** Check: the lint rule `ainaion/parts-in-blocks`, for the airship and the parts. The bridges and the chalet still merge their repeats in ways of their own and are the next to move over.
- **Nothing lies in anything else.** A cap, a lip or a bulge stays inside the room its block claims, also where two blocks meet at the end of a bay. Check: `no two faces of different looks lie in one plane` in `tests/airship.test.ts`.
- **As solid as it looks.** The body stops where the widest drawn stone is, not at its core. Check: `the rail of the palace is as wide for a body as it is for the eye` in `tests/rail-hands.test.ts`.
- **One can still walk past it.** Check: `one can walk from the ramp to the nose` in `tests/airship.test.ts`.
- **No corner without a number.** Check: `no corner of its pieces is without a number` in `tests/airship.test.ts`.
- **One name means one shape.** Meshes are kept by name. `blockOf` builds the name from the shape itself. Check: `one name stands for one shape` in `tests/airship.test.ts`.
- **Soft, not blocky.** A round thing has enough sides for its size at its distance; six-sided balusters are what O saw first. `roundness` reckons it. Check: `a plainer outline misses the true one` in `tests/parts.test.ts`.

## Surface

- **Four layers on every part:** colour, normal, roughness and metal, all reckoned by the project and none of them a picture file. Check: every face answers with one `Worked`, which a shader cannot build without all of them.
- **Metal is yes or no.** Marble, plaster, carpet and floors are not metal. Only gold, brass and steel are, and in a mixed face only their own lines. **By eye.**
- **No mirrors underfoot.** O found the floors "mirrorish, way too metallic". A floor is honed stone with a soft sheen. Check: `nothing that is honed or gilt is polished to a mirror` in `tests/parts.test.ts`.
- **Measured in metres.** A vein is as wide on a baluster as on a column. Hand `wear` lengths along the surface, never shares of it, and let a turned body close its picture without a seam. **By eye.**
- **No two copies alike, and none out of place.** The face slides by a number that comes from where the copy stands, so it is the same on every visit. No chance at run time. Check: lint refuses `Math.random`.
- **Nothing finer than a pixel.** Fine grain fades out, and what is left of the lean becomes roughness, so nothing glitters from afar. **By eye.**
- **One material, one place.** Check: `partCoats` in the lint rule `ainaion/one-technique`.

## Speed

- **One mesh for all copies, one call for a row of them.** Check: `all copies share one mesh a level` in `tests/parts.test.ts`.
- **Plainer with distance, by what a pixel hides,** never by taste. A level may miss the true shape by less than one pixel where it begins, so no swap is seen. Check: `a plainer outline misses the true one` and `a farther level is never dearer` in `tests/parts.test.ts`.
- **A level that saves nothing is left out.** `PART_WORKS.worth` says how much it must save.
- **Ask before drawing.** View, horizon, distance and mist come first. Past `AIRSHIP_MIST.reach` nothing inside the ship is drawn. Check: the lint rule `ainaion/draws-when-seen`.
- **Bake once, read often.** Anything that would work out noise for every pixel belongs in `part-bake.wgsl.ts`.
- **Count before and after.** Triangles, draw calls and memory, standing at the thing you made and not from far away. No check yet: a budget needs numbers from O's Mac.

## Way of working

- **It knows no place.** A block is told lengths and a finish, never which hall it stands in. `src/engine/world/parts` imports only math, so it could become a library. Check: lint holds the layers of the engine.
- **Every number in a table,** and the table in `src/config/settings.ts`. Check: `tests/settings.test.ts`.
- **Every shader on the list** in `verify/shader-sources.ts`. Check: `tests/shader-registry.test.ts`.
- **A correction becomes a check.** Lint or type first, a test second, a sentence here last.
