# Dreams

Past mistakes and the solutions that worked. Read this before you start. When you finish, review your own work and O's corrections, and add what went wrong here with its solution. If a check can stop the mistake from coming back, add the check in the same patch and name it here. Keep one entry per mistake.

## Starting up and loading

- **"Cannot access 'volume' before initialization".** The caves loaded in the background, and their ending used a `const` that was made further down in `src/app/main.ts`. An early cave stopped the start. Make everything a background ending touches above the line that starts the work. Check: the lint rule `ainaion/ready-before-then`.
- **The picture froze for 3.6 seconds when Voluna arrived.** All its jungle was grown in one go on the main thread. Do long work on the side thread or in short steps. Check: `tests/roots-handed-over.test.ts`.
- **New visitors waited 96 seconds for the loading story, though the world was ready.** Open as soon as everything is ready, wherever the story is. Check: `npm run verify:story`.
- **The page grew from 27 to 37 MB.** Three songs were bundled into the one file, and all of it downloads before the world opens. Weigh the built page before and after adding an asset, and say the number. Loading each song when it is needed is the proposed solution, not built yet. No check yet.
- **The card read the same shader text again for every pass that asked, 55 times too many, and the thread of the caves began only after 27 seconds of building.** Hand the card each text once through `shaderOf`, and begin work that needs nothing from the world before the world is built. Check: lint refuses `createShaderModule` outside `src/engine/gpu/late-pipeline.ts`, and `tests/loading-profile.test.ts`.
- **Nobody knew where the wait went.** Guesses named the size of the page and the building; the profile named the graphics card compiling 332 programs. Run `npm run profile:loading` before and after a change to the loading, and say the numbers. No check yet: the software renderer cannot stand for a real card, so the limit waits for numbers from the Mac.

## Drawing

- **The graphics card hung and macOS reset it.** A shader loop searched ground that had not been laid yet and never ended. Lay the ground before the first draw, and give every loop an end that the code fixes. Check: `tests/bounded-loops.test.ts`.
- **A new shader was missing from the registry.** Only related tests were run, so `npm run verify:gpu` never compiled it and master stayed red. List every new shader in `verify/shader-sources.ts`, and run the registry tests below whatever you touched. Check: `tests/shader-registry.test.ts`.
- **Grass and flowers floated above the ground.** The combed waves lifted whole blades, by up to 30 cm, and tufts ignored the slope under them. Keep the foot in the ground and lift only the tip. Check: `tests/rooted.test.ts`.
- **Grass covered the table of the small temple.** Grass is sown on every level face of the skin, and built things are joined to that skin. When you join something built to it, say where grass may grow on it, tuft by tuft. Check: `tests/far-temple.test.ts`.
- **Things stood on posts that ended in mid-air.** The temple's posts had a fixed length on a slope. Measure down to the ground. Check: `tests/temple-posts.test.ts`.
- **The climb out of the caves was black.** A loop variable in the shader hid an input of its own function, so the mist was reckoned to the wrong depth. WGSL allows it without a word. Give every shader variable a name that no input has. Check: `tests/shader-names.test.ts`.
- **The far mouth of the straight tunnel was grown over.** Holes in the land closed by the one rule of the rift, which calls all land away from the rift closed. A hole of its own belongs in `shafts` of the recipe, not in `openings`. Check: `tests/chord.test.ts`.
- **Slivers of ground hung into the far mouth of the tunnel.** They were the skirts that hide the seams between tiles. The hole was cut by direction alone, and a slanted tunnel runs on under land that still stands. Cut the skin of the land by where a point really is: `hollow` of a `Shaft` in the recipe. Look closely at the rim in every picture, not only at its middle. Check: `what hangs from a tile of the ground` in `tests/chord.test.ts`.
- **A pale disc hid the straight tunnel when one looked back down it.** The mist of the woods filled the whole ball below its top, as nobody had ever looked at it from under the ground. A layer that fills a shell needs a bottom as well as a top. When a new place lets the eye go where it never was, look in all directions from there. No check yet: look at `chord8` of `scripts/shoot-roots.mjs`.
- **The camera fell 17 metres behind in the fast slide.** Its lag grew with the speed. Limit how far it may fall behind. Check: `tests/camera.test.ts`.
- **A rectangle of evening sky floated in the tunnel by the first cavern.** One number of the shader frame had two meanings, so after sunset the grass there got a colour below black, and pixels with negative red are what marks an open door. Give each number of a frame one meaning, and never let a colour go below zero. Take pictures at dusk and at night too, not only by day. Check: `tests/cave-meadow-light.test.ts`.
- **The roots of the tree of light hung in the air.** They were laid for level ground, and the tree stands on an islet. Lay roots on the ground under each point. Check: `tests/light-tree.test.ts`.
- **The caves were lit where no light reached.** Constant background terms added up. Light comes from a source, and what is left without one is all but black. Check: `tests/cave-meadow-light.test.ts`.
- **Far trees showed in front of a portal's exit.** The new shader did not cut at the exit plane, as every shader that draws the world must. Check: `tests/portal-view.test.ts`.
- **A tree without a height limit got no height at all.** Blending from one endless limit to another gives no number, and far trees would have vanished. Blend only where a second limit exists. Check: `tests/tall-groves.test.ts`.

- **The same type of thing was built again for each place.** Trees, flowers, mist and lamps each had several systems, so a fix in one never reached the others. Give the system in the type's `home` what it lacks and move the other one into it. Check: the lint rule `ainaion/one-element` and `tests/lint-one-element.test.ts`.
- **Two trees stood 12 cm too close after the wood moved to the shared rules.** A tree of planet 1 calls its stretch `wide`, and the rules read `wide` as the width it has grown to. Hand the rules only what they ask for, and compare the whole wood before and after, not one place. Check: `tests/forest.test.ts`.
- **The fireplace of the hotel reached into the way of a door, and one walked through its pillars.** Furniture was placed by eye, and only sawn blocks were solid. Give every piece the place it takes up and the body one meets. Check: `no two pieces of furniture stand in one another` and the three tests after it in `tests/hotel.test.ts`.
- **The fire of the hotel went out when its fireplace was moved.** The shader held the old place of the hearth as a bare number. Whatever two files must agree on is one setting that both read. No check yet.

## Sound and story

- **Wind was heard at the bottom of the great cave.** The sound asked for the air of the land overhead. Ask at the being's own height, not only at its place on the map. Check: `tests/great-cave.test.ts`.
- **The narrator of the book forgot things, did not know things or lost the connection.** It contradicts the story. He knows; what he is stays for the reader to notice. Check: `tests/interlingua.test.ts`.

## Tests and checks

- **An exported table was in no list of settings (`NOTHING_CLEARED`).** Add each new exported table to `SETTINGS`, or to `NOT_SETTINGS` if it is a state, in `src/config/settings.ts`. Check: `tests/settings.test.ts`.
- **A check failed though the world was right.** `npm run verify:caves` walked into the pass along the axes of the caves, not those of the rift. Before you change the world, run the check on the version without your change, and check the check. No check yet.
- **The root labyrinth was held back: 1.6% of blades hovered, and the limit is 1.5%.** The root tests were not run again after the last change of shape. Most of the counted blades were in fact hidden underground, where two skins overlap. Run the tests of what you shaped on its final form, and look at what a count really counts before you tune the world to it or loosen its limit. The solution is still being finished. Check: `tests/roots.test.ts`.
- **The border check of the density engine blamed a hollow for the steepness of the rift itself.** Rock that is steep already looks like a jump where the box of a new hollow happens to end. Look at the same spots without the hollow, and count only what it adds. Check: `the rift meets all that is added to it` in `tests/density.test.ts`.
- **Timing tests failed on a busy machine.** The limits on step length in `tests/far-woods.test.ts` and `tests/bridge-seen.test.ts` depend on load. Run the failed file again alone, and say so. If it fails alone too, it is real. No check yet.
- **A crash of the software renderer was blamed on the patch.** Without a graphics card, Voluna and the temple also crash on versions without the patch. Compare with master first, then leave the real look to the Mac, and say what was not seen.
- **A profile taken while the tests ran said 143 seconds where a quiet machine says 82, and two browser checks started together both ran out of time.** Measure on a quiet machine, and run browser checks one after the other. No check yet.
- **Every garden gate was drawn about four times in one place.** Each lattice cell near a gate set the whole gate, and lamps stood inside its pillars. A thing that is found from several cells is set only by the cell that holds it (`isInCell`), and its rules are tested on what is really sown. Check: `every gate of a garden is set once` in `tests/biome-rules.test.ts`.
- **Eight shader functions were written two or three times word for word.** Some copies had other names, so searching for the name found nothing. A function that two shaders need goes into a piece that both include. Check: `tests/shader-functions-once.test.ts`, which compares what functions do and not what they are called.

## Handing over and publishing

- **Patches conflicted in `tests/interlingua-words.txt`.** Several threads add words to the same list. Keep both sides. Check: `.gitattributes` merges it that way by itself with `git am -3`.
- **Commits carried a personal address.** This repository is public. Set `git config user.name Claude` and `git config user.email noreply@anthropic.com` before the first commit. No check yet.
- **A patch was handed over as clean, and the lint refused it.** The lint had run before the last rebase, and the new base had brought a new rule: every drawer asks `late-pipeline.ts` for `shaderOf`. A check counts only for the commit it ran on. Check: `npm run hand:over -- out.patch [base]` runs the types and the lint on the commit itself, and writes no patch if one fails.
- **Two sessions could push the same work.** Only the Mac publishing thread pushes `master` and `live`. Every other thread hands it one `git format-patch` on the newest master, and names the commit it is based on.
