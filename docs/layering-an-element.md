# How an element gets its layers

This is the way the flowers went from painted shapes to something that grows, ages and answers to its place. It is written so that the next element can follow it.

**State.** O called the second version of the flowers perfect on 1 January 2027, from drawings of them standing alone. They had not been seen in the world yet and the frame rate on a real card had not been measured. If that changes the verdict, this page changes with it. O called the third version of the soil perfect on the same day. Its frame rate on a real card had not been measured either.

The five steps hold for every element. Two sections after them come from the soil: one for ground, which has no edges, and one for the sense of place that all elements share.

## Before the first line

1. Read `dreams.md` and the order of the patches, and start from the last one.
2. Find every place that draws the element, also where it is called something else. Flowers were found in the meadows, the temple, the rift, the caves, a chalet, an airship, on a lake and on trees.
3. Name one home for what all of them share. For flowers that is `src/engine/gpu/shaders/flower-body.wgsl.ts`. Its settings that say how the thing lives stand apart, in `src/engine/world/flower-habit.ts`.
4. Agree with whoever works next door which files are whose. Petals and leaves are also on trees: one thread changed the shared leaf, the other took it over. Say it before either starts.
5. List the kinds from the code before you say "all". The flowers of the caves were missed, because their shader never used the word petal.

## The list every object stands on

`lint/objects.js` names every object, what surrounds it and which skills it has been through. `npm run -s objects:listed` writes it as a page.

1. List a new thing in the group it stands in, and name under `skin` and `shape` the piece of `src/engine/mappings` it wears. A thing without a list is refused by the lint, and a new one that still owes a skill is refused by `npm run hand:over`.
2. When an old thing has been through a skill, name it there too. It cannot fall back afterwards.
3. The check reads names and not pictures. It sees that a shader of the group takes the piece, not that this very thing wears it, and it does not find a thing that is only a new function in a file already listed. List those by hand.
4. Name its collision under `body` once hands and feet both meet it (What the collision taught, below). What is old may owe it, what is new may not.

## 1. Skin

1. Name the parts that differ: petal, leaf, stem, heart. Each gets a list of bands in `src/engine/mappings/textures/materials/`, from the coarsest to the finest. Every band says what it is `like` in the real thing.
2. Use the shapes that are there in `src/engine/mappings/textures/tissue.wgsl.ts` before writing a new one. Something flat and alive is a tissue, something loose is a grammar of lumps.
3. Say sizes as a share of the part where the part decides them, such as veins, and in metres where nature does, such as cells.
4. Let a finer band heed the ones above it, so that cells do not run across a vein as if it were not there.
5. Count every band from its mean, and measure that mean instead of guessing it, or the thing changes brightness as it fades.
6. Draw a swatch of each part at four distances before it goes on the real thing. Living skin wants a few hundredths of the relief of soil or bark.

## 2. Edge and body

1. Give the mesh only as many corners as its bends need, and cut the fine edge in the picture (`isOffFlower`).
2. Take every slope over a pixel first, then discard.
3. Reckon the slope of a layer on the flat face, and lean the smooth normal with it afterwards (`flowerNormal`).
4. Spend corners where something bends. A stem needed nine pieces to bow without showing them. Let the near stage end a little sooner to pay for it, so the budget in the tests stays as it is.
5. Let light through what is thin, in the colour of the thing itself.

## 3. What tells two of a kind apart

This was missing in the first version, and it was the first thing a critic saw.

1. **Kind.** Every kind names its own form. It is a required field, so a new kind cannot forget it.
2. **Chance.** What differs from one petal to the next takes its chance from the petal, not from the flower.
3. **Age.** One number for the moment in its life moves everything together: shape, edge, colour and what has fallen off. Most stand in their best days, a few come before and a few after.
4. **Place.** Read the six numbers of `src/engine/mappings/places/index.ts`, once for each thing and never for each pixel. Flowers ask `landPlaceWgsl` in `src/engine/world/land-place.ts`, from the pass that sows them. Without a place all six are nought, and the thing must look right like that too.

Decide in words what each number of the place does before writing it. For flowers: thirst makes them wither sooner, rich ground makes them tall and deep green, shade makes them reach, cold keeps them low and red.

## 4. Critique

1. Draw the thing alone with its real shader, from a hand away and from a few steps away, beside the version before.
2. List what the real thing has that the picture lacks, worst first, and post the list. Write about realism and about the layers themselves.
3. Draw the whole range in one picture: every age in a row, every kind of ground in a row. Faults in between hide when only the best moment is drawn.
4. Mend the worst first and draw again.

## 5. Hand over

1. Turn each mistake into a check where one can hold it, and write it into `dreams.md`.
2. Compile every shader, then run `npm run hand:over`.
3. Add the patch as the last line of the order. Read the file again just before and after: two threads once wrote the same number at the same moment.
4. Say what was not seen and not measured. A shader that compiles has not been looked at.

## When the element is ground

A flower is a thing with an outline. Ground goes on to the horizon, is seen from a hand away and from a hill at once, and is most of the picture. This is what that changes.

### Cover it without a seam

1. Bake one small block of lumps when the page starts, and use it again at every size (`src/engine/mappings/textures/lumps.wgsl.ts`). Each size is moved and the block lies turned, so that its rows never line up. A layer then costs one look.
2. Count places from the lens, not from the middle of the planet (`groundSpot` in `src/engine/gpu/shaders/ground-layers.wgsl.ts`). Otherwise the numbers grow too large and the grains turn to blocks.
3. That count starts anew every 96 metres, so every band has to fit into it a whole number of times. `repeatsIn` in `src/engine/mappings/textures/material-grammar.wgsl.ts` and `strewnRepeatsIn` in `src/engine/mappings/textures/strewn.wgsl.ts` say whether it does, and a test asks both.

### Make it a heap and not a pattern

1. Let small lumps gather in the hollows of large ones, and raise each layer on the one below. Layers that do not hear each other look like sheets laid on top of each other.
2. Let lumps throw shadows and hide each other (`casts` in a `FractalGrammar`). Paint alone stays flat under a low sun. Ask first whether a lump can stand high enough to hide anything, and leave when it cannot.
3. Loose things are not a layer. Stones, straw and roots each have a spot, a way they lie and a colour of their own (`strewnWgsl`). Say how `rough` a stone is and let earth cling to its foot, or it looks like a bead.
4. Cut cracks from the low places of the lumps. Along the noughts of a noise they look like worms.

### Let it go far away

1. Each band ends when a pixel is wider than its shape, by its own width and never by metres from the lens.
2. A fade may touch only the layer it belongs to. The fade of the clods once flattened the swells too, and the ground went smooth a few metres away.
3. Where a layer that darkens has gone, keep the shade it had on average (`settles`), or the ground grows brighter with distance.

### Look at it

Draw it from standing height along the ground, from knee height, and from a hand away, always beside the version before. Draw trodden ground and loose ground, and every planet.

## When one pattern would repeat at every size

**State.** Written on 2 January 2027 with the soil as the first case. Drawn outside the game on a software card. O had not judged it yet, and the frame rate on a real card had not been measured.

**Objective.** Each size has a character of its own and still belongs to the one above it, and far ground stays crisp.

**Context.** `src/engine/mappings/textures/fractal.wgsl.ts` writes the whole stack (`fractalWgsl`), `footprint.wgsl.ts` measures a pixel both ways, and `SOIL_GRAMMAR` is the list. A material moves over by calling `fractalWgsl` instead of `layeredWgsl`. It can hold `lumps`, `cracks` and `creases` only.

1. Let a large, soft band decide where the finer ones are strong (`heeds` of the patch). Real ground is smooth here and cloddy there, and this does more than any new shape.
2. Use `washes` for what a steep flank loses.
3. Use `follows` only on a coarse band that hears a much larger one. On crumbs and grains it drew stripes along every clod.
4. Mark one band with `casts`. It is met by the eye, drawn and shaded from the same lumps.
5. Before you blame a pattern for a smear, draw the picture four times as large and shrink it. If the smear goes, the blur was at fault and not the pattern.
6. Draw from a hand away with `packed` at 0.1 and at 0.85, at three places. One place hid the stripes.

**Constraints.** Measure looking down, at knee height, and along the ground. Count how much the picture changes when the lens turns by a third of a pixel, because crisp ground can shimmer.

**What it cost.** Whole pictures on a software card, 900 by 600: a hand away 148 to 129 ms, straight down 213 to 184, straight down from 9 m 417 to 336, knee height the same, along the ground from 280 to 298, from a hill 305 to 318.

**Still lacking.** A view from a hill shimmers more than before: 6.2 levels out of 255 instead of 4.9 for a turn of a third of a pixel. A picture without any fault would change by 4.5. Rings baked round the lens were not built. The shared block already gives one look for each layer, and looks for layers are only about two fifths of what soil costs.

## The shared sense of place

`src/engine/mappings/places/place.wgsl.ts` is the one way a place speaks to what is in it. It is six numbers from -1 to 1, and nought always means that nobody has said anything.

| Number | -1 | 0 | 1 |
|---|---|---|---|
| `damp` | parched | nothing said | soaked |
| `steep` | not used | level | a wall |
| `shaded` | open to the sun all day | nothing said | never lit |
| `rich` | bare ground | nothing said | deep dark earth |
| `cold` | not used | mild | frozen |
| `aged` | new and whole | nothing said | old, worn and dirty |

### To make one

1. A parent works out its own six numbers in one file, as the land does in `src/engine/world/land-place.ts`. A room, a ship or a city would get a file of its own in the same way.
2. Say only what the parent itself knows. The land knows water, slope, sun and age. It does not know the crown of a tree above it or the feet that tread it.
3. Whoever knows more adds it with `handedDown(parent, own)`. Places stack as deep as anyone likes: planet, valley, path, stone.
4. Write the processor and the card from the same settings, then compare both at some dozens of spots on every planet. Nothing does this for you yet.
5. Mix a stronger voice in by its share, and do not take the larger of two numbers. Water was first joined with `max`, and since nought is larger than any dryness, dry land could never say that it was dry.

### To read one

1. Read it once for each plant or body and store it: `landPlaceAt(planet, up)` on the processor, or `landPlaceWgsl` for a shader. Only ground itself reads it for each pixel, since it has no middle to read it from.
2. For a layered texture, name the numbers in `hears` of its grammar and let single bands heed them.
3. Keep the thing right with all six at nought. A place only bends it away from that, so anything can be made and looked at before it has a parent.
4. Something that walks goes from one place to the next with `easedToward`, so nothing changes at a border.
5. Far away, on a planet that loads its heights piece by piece, the card knows only coarse land, and `landPlaceAt` there gives slightly other numbers until the rest has come. Plant from the processor where that would show.
6. Do not ask `landPlaceWgsl` from a vertex stage on land with rivers. It reads rows that the card shows only to fragments and computing. Ask in the pass that sows, or write the land without its rivers. `scripts/card-stages.mjs` refuses it at handover.
7. Never add a second summary for one element. If a number is missing, add it to the six for everybody.

## What went wrong

| What was seen | Why | Now held by |
|---|---|---|
| Petals like leather, stems like bark | Relief as high as that of soil | Nothing yet: look from two distances |
| Specks on stems and leaves | The number of a part was blended between corners | `lint/whole-numbers-stay-whole.js` |
| Black stripes on large petals | Slope reckoned on a normal that leans away from the face | Nothing yet: use `flowerNormal` |
| Petals with straight edges | The mesh drew the edge | Nothing yet: use `isOffFlower` |
| Each shader painted flowers its own way | No shared home | `lint/flowers-wear-layers.js`, `lint/one-element.js` |
| Every plant alike, at one perfect moment | Skin was taken for realism | `tests/flower-habit.test.ts` |
| Veins like embroidered cloth | Too pale and too even | Nothing yet: veins are mostly relief and hardly colour |
| Two threads wrote how a leaf withers, at the same time | Nobody had said who owns it | Nothing yet: `src/engine/mappings/textures/leaf-age.wgsl.ts` is the one place now |
| A whole kind was forgotten | The lint read shaders, and the petals were only in the mesh | `tests/every-petal-has-a-skin.test.ts` |
| Veins drowned in strong light | They were laid on before the light was turned to ink | Nothing yet: lay the skin over the finished colour |
| Too many corners after the stems bowed | Rows added without paying for them | `tests/wildflowers.test.ts`, `tests/temple-meadow.test.ts` |
| Dry land never looked dry | `max` of nought and a number below it | `tests/place.test.ts` holds the joining of places, but not that of water: mix by share |
| Stones on soil like polished beads | Smooth ovals of one clean colour | `tests/layered-textures.test.ts` |
| Ground smooth a few metres away | One fade switched off every size | Nothing yet: look along the ground while standing |
| Cracks in soil like worms | Cut along the noughts of a noise | Nothing yet: cut them from the low places of the lumps |

## What it cost

A near wild flower went from 315 triangles to 399 with leaves and smooth petals, and to 441 with bowed stems and finer leaves. The near stage in the meadow ends at 4.9 metres instead of 5.5, and in the temple at 3.15 instead of 3.8. Each sown flower carries four more numbers for its place.

Soil was the dearest view there is. On a slow software card, a full picture of bare earth took about 0.73 seconds before it had layers, 0.83 with the first version and 1.35 with the second. Leaving out shadows that cannot fall made the third about 8% cheaper than the second when looking down, and no cheaper when looking along the ground. The times come from different runs, so read them as an order and not as a measure.

## What the giant taught: fur, horn, eyes and a body that moves

**State.** O called the second version of the giant perfect on 1 January 2027. The thread had drawn it standing still, outside the game, and had not measured the frame rate on a real card.

**Objective.** A body whose coat, horn and eyes hold from the whole silhouette down to a fibre, look used, and answer to age and land while it walks.

**Context.** The fur is `DOWN_PELT` in `src/engine/mappings/textures/materials/down.ts`, written out by `peltWgsl` in `src/engine/mappings/textures/pelt.wgsl.ts`. The horn is `BEAK_GRAMMAR` in `src/engine/mappings/textures/materials/beak.ts`, the eye `RAPTOR_EYE` in `src/engine/mappings/textures/materials/raptor-eye.ts`. Where each of them lies on the body stands in `src/engine/world/giant-coat.ts`, and `src/engine/gpu/shaders/giant.wgsl.ts` puts them together.

### Fur

1. Write a pelt from coarse to fine: lock, tuft, strand, hair, fibre. The finer a layer, the more times longer than wide it is, or it looks like wool.
2. Let a lock sink toward its border on both sides (`parts`) and fray along the comb (`ragged`). Otherwise neighbours meet in a straight cut.
3. Draw few shells and look on between them along the line of sight. Say how far one look may slide (`GIANT_DOWN.looks`), not how many looks there are: straight down on the hide one is often enough.
4. Work out on the corners of the mesh whatever changes slowly over the body, such as length and mud, and not in every pixel of every shell.
5. Past the reach of the shells the skin wears the same pelt flat. Compare the brightness on both sides of that change as a number.

### Horn

1. Give it a frame of its own that runs along the horn, so growth lines lie round it and splits run to the tip.
2. Take away what makes plastic: one clean colour and one shine. Stains gather in the hollows, the tip darkens, and the polish goes where it is dirty or worn.
3. Lines that cross evenly look like cracked leather. Keep their relief low and let most of them run one way.

### How one material grows into another

1. Look at real photographs for what lies between the two. Between feathers and horn it is the cere, a bare skin.
2. Shorten the first material over a wide band, and move the border with noise (`GIANT_BEAK.frays`, `GIANT_CERE`). Never end it along triangles or at one value.
3. Before a new material covers a picture, find what the picture showed there. The nostrils were lost that way once.
4. List who else reads the formula of the border. Climbing read the coat too, and the beak became slippery by accident. It now asks `giantHoldAt`.

### The eye

1. Carry the look on to a ball sunk behind the skin (`eyeBallMet`). Painted on the skin itself, the pupil bends with every crease.
2. Write a new eye as a list for `eyeWgsl` in `src/engine/mappings/textures/eye.wgsl.ts`. Lids, the shadow of the brow and a dark edge round the iris do more than bright colour.
3. Let the fur of the brow hang over it.

### A body that moves

1. Count every layer from the body at rest, never from the world, or the coat swims as the body walks.
2. Measure the width of a pixel and every slope from the place as seen from the lens. Counted from the middle of a planet, the numbers are too coarse for a hair.
3. Bake nothing that has to follow a skin. A parent layer costs two dice; baking in rings is for ground that lies still.
4. Ask the land once a second for each body, with `landPlaceAt` from `src/engine/world/land-place.ts`, and ease toward the answer with `easedToward` from `src/engine/mappings/places/place.wgsl.ts`. Otherwise the coat changes at a border.
5. Add what the body knows of itself with `handedDown`: one giant is older than the other.
6. Lay dirt by where it comes from. Mud climbs from the feet, higher in wet land, and mats the tufts it reaches. Rime sits on the tips, and yellow stays at the roots.

### The same way for three other beings

These show how the steps carry over. None of them has been built.

- **A boar in mud.** Two or three layers of stiff bristle with little `draws`, mud to the belly, and tusks as horn that is worn at the tip. Gum lies between tusk and skin.
- **A tortoise.** No pelt. Each plate is horn with a frame of its own, and the soft skin of the neck grows into it over a wrinkled band.
- **An owl at night.** The same pelt as the giant, shorter and softer, and an eye with a wide pupil and heavy lids.

### Constraints

- Close up, the coat may not cost more than the version before. Draw both at the same size and compare the time. Against the giant's first layered version, the second took 12 to 29 percent less on a software card, with seven shells instead of nine.
- A being without a place, all six numbers nought, must look right.
- A layer hears only what stands above it or what its being says by name.
- A new material is a list. Write new code only when no shape that exists can draw the photograph.

### What the giant still lacks

- The eye neither moves nor blinks.
- Its feathers and plumes carry no dirt or wear.
- The tip of the beak is smoother than real horn.

## What the trees taught: shape, joints, touch and lives

**State.** O called the tree shapes perfect on 1 January 2027, from grey and painted drawings of trees standing alone. Nobody had walked or climbed among them in the game yet, and the frame rate on a real card had not been measured.

**Objective.** A body whose real outline has layers, from the lean of a trunk to a rope of bark, that costs little from afar, changes detail unseen, and feels under the hand as it looks.

**Context.** Everything lives in `src/engine/mappings/geometry/`. `forms/wood.ts` and `forms/leaves.ts` are the lists, `form-grammar.ts` reads them, `limb-skin.ts` lays the mesh (`layLimb`), `joins.ts` lets limbs grow out of each other and `limb-nearness.ts` says how far a point is from a limb. The lives of a tree are in `src/engine/world/tree-lives.ts`.

### Write a form

1. Write a list from coarse to fine, as for a skin. Each layer says what it is `like`, how it is `made`, how high it `stands` and as what share of the girth at most (`ofGirth`).
2. Leave to the texture whatever is too low to change the outline. A shape is for what shows against the sky or what a hand can hold.
3. Round every crest. A sharp one looks like crumpled paper.
4. Draw the bare shape in grey first. Bark hides corners that are too few, and hides them until somebody comes close.

### Spend corners

1. Fade a layer by how many pixels tall it is, not by how wide it is or by metres (`stillStands`).
2. Space corners only as closely as the layers that still stand ask (`spacingFor`), and give every mesh a most.
3. Leave flat what the corners cannot carry (`keptByCorners`). A fold with fewer than two corners to a wave stands up as teeth.
4. Split each square along the way the folds wind. Split across it, a ridge becomes a saw, and more corners do not help.

### Change detail unseen

1. Store in every corner how far it sinks before the next level takes over (`sinks`), and lower it in the vertex stage as the distance comes near.
2. Measure that distance exactly as whoever picks the level does.
3. Lay the closest mesh in a worker, and let the one that is there stand in until it is ready.

### Let one part grow out of another

1. Add every limb of one plant to one family (`createLimbFamily`). Say nothing about who grows from whom: limbs that come near each other are found.
2. Lay each limb as if it stood alone, then lay the `joints` of the family: closed nets of the skin they share, swollen in the corners between them. Never let one limb spread its foot into another, and never count on two tubes that overlap: both leave a ragged edge.
3. Let the rim of a net slip under plain bark, and let the net rise a little over the bark as soon as they are one (`slipsUnder`, `rises`). Flat meshes cut corners, and the plain limb would show through.
4. Take the light from the shared skin itself, before it slips or rises, or the rim shows as a line.
5. Grow roots with `rootsFrom`. They leave the trunk high and wide, bend, fork inside each other, and are under the ground before they end. A tip that lies on the ground is a spike.
6. Start roots thin and inside. No lid is needed then, and no cut end shows.
7. Ask the same family for touch (`familyBody`) and for whatever sits on the bark (`skinOn` with the family).

### Let it be touched

1. Ask the same limbs for touch that are drawn, so a hand never closes on air.
2. Make that touch a layered body (What the collision taught, below), for hands and for feet.
3. Give a climber a way round whatever blocks it, or every fork is a trap.

### Give it a life

1. Do not make variants by dice alone. Make a few lives (young, sheltered, windblown, old) and let the place choose the one that fits.
2. Say in the list how each layer hears its place (`hears`). Years raise knots and ropes, shade makes a trunk slender, wind and a steep slope make it lean.
3. Share the meshes: every tree of one kind and one life wears the same one. The forest of Terra went from three shapes of each kind to four for this.

### The same way for two other things

These show how the steps carry over. Neither has been built.

- **A coral.** Limbs that fork often with knobs as layers, thick in calm water and low in a current, which is its `hears`.
- **A stone pillar in a ruin.** Flutes as `folds`, and bites of age that only an old place has.

### Constraints

- Bring the shape down when it breaks a limit, and leave the limit. Run the few tests that count what you changed by name, because the handover does not.
- With all six numbers of the place at nought the form is exactly as written.
- One way to lay a limb. `lint/shaped-trees.js` refuses a second.

### What it cost

The heaviest close tree went from 303,734 triangles in the first version to 178,730 in the second, and its near mesh from 41,377 to 36,994. Voluna's trees have about a fifth fewer near by. These are counts, not times.

### What the trees still lack

- Where several stems part at one foot, a crease still shows.
- Climbers in the jungle still hold on to plain posts.
- Around a leaning tree of the meadow, 12 of 32 places to start a climb gave no hold.

## What the wind taught: motion has layers too

A tree that bends as one stem looks like rubber. In `src/engine/mappings/swaying/` every limb moves by what its own wood allows, on top of what its parent does.

### Let wood move

1. Lay the limbs once into `createGivingWood()`, parents first, each with its stance (`src/engine/world/wood-stance.ts`): `stands`, `reaches` or `lies`. Length divided by thickness decides the rest, so a grown trunk gives exactly 0.
2. Ask `near(at)` for whatever sits on the tree. Never write by hand how far a leaf moves.
3. Keep the one number, `gives` in metres, on every corner. All corners round one ring share it, or the limb is squeezed.
4. In the shader, work out one `Breeze` for the whole plant (`src/engine/world/breeze.ts`) and shift each place by `swayedBy`.
5. To touch what moves, ask the same `swayedBy` on the processor and take the shift off the place you ask about.

### Let it go far away

`SWAY_LAYERS` has a bough, a branch and a twig layer. Each dies down where it would move its wood less than a pixel, the smallest first, and is then not reckoned. Never fade a motion by metres.

### Constraints

- A beat is the clock times a constant. If the wind changes the speed of a beat, every leaf leaps.
- A beat begins with where a place rests, never with which limb it belongs to, or a fork tears.
- A plant without wood is a soft `stem` in `src/engine/world/plant-bending.ts`.

### What it still lacks

- The large shade pictures are not drawn for every frame, so the shadow of a tree lies as the tree rests.
- Young trees are smaller copies of grown ones, so their trunks stand as firmly.

## What the collision taught: a body made of the functions that draw it

**State.** Second version, 2 January 2027, for one case: the trees of Voluna's woods. O tried the first and found that the bodies did not match the trees, small or big. Nothing else moves over before O likes the trees.

**Objective.** Whatever is drawn is also felt, by the same function and not by a second set of boxes. It is rough where nobody is and exact beside a person or the camera, and the more of the world uses it, the less the simulation costs.

**Context.** `src/engine/mappings/collision/` imports only math and the geometry beside it. `body.ts` holds the contract, `shapes.ts`, `limb-body.ts` and `column-body.ts` make bodies, `joining.ts` puts them together, `gathering.ts` and `remembering.ts` keep what was asked, `asking.ts` finds a top or a free place, and `footing.ts` says what somebody stands on. The first wearer is `src/engine/mesh/woodland/wood-flesh.ts`. The rigid core in `src/engine/physics/rigid/` stays the only one.

### Make a body

1. Take the function that draws the thing, and bring a point back into its frame by undoing each step of the shader in reverse (`carried`, `drawnInBack`). Never type the outline a second time. A step that folds space over itself cannot be undone, so the drawing takes one that can: the crown of an old tree is drawn in by one straight rule per direction (`crownDraws`).
   - The exact layer is the mesh that is drawn, not the formula behind it. Joints, flat faces between corners and folds all move the skin. `limbBody` therefore takes the same `LimbAsked` as the closest mesh, and lays it only when somebody is near.
2. Keep two promises: the sign is right, and the number is never larger than the truth. Then bodies can be joined, cut and sized without thinking again.
3. Order the layers from cheap to dear: a ball round all of it, balls or, for whatever is long and flat, boxes round its parts, the plain shape with the most its relief can stand out, and only then the relief. Stop at the first layer that settles the question.
4. Say how far the answer still matters (`within`). Whoever asks only for the side they are on lets nearly all parts be skipped.
5. Where a craftsman dresses the sides of a block with panels, mouldings, stones or books, wear what the drawing function lays there (`facedOf`), and lay it only when somebody is near.
6. Keep answers in small cubes (`remembered`). Whoever leans on a trunk asks the same few thousand places in every step.

### Prove that it matches

1. Take the corners of the drawn mesh, stand them up as the shader does, and look how far the body is from each. Do it for every kind, every life, the smallest and the largest size.
2. Name the limit and let a check hold it. It is 1 cm, wherever the camera is (`tests/drawn-and-touched.test.ts`). For rocks 2.5 of 100 faces may miss it, where slivers of the mesh fold over each other.
3. Check which side is inside as well as where the skin is. A body turned inside out has its skin in the right place.
4. Draw the body over the thing for O, near, middle and far. A picture also shows what corners cannot, such as wood without a body.

| | First version | Second version |
|---|---|---|
| Bark at the foot of a golden giant, largest gap | 9 cm | under 1 cm |
| Bark at the height of a hand, largest gap | 40 cm | under 1 cm |
| One step of the simulation while walking beside a giant | not measured | about 7 ms |

### Let somebody touch it

1. Be precise round whoever touches, never by the camera. Zooming out, turning or a camera behind a wall must not change what a hand meets. A body is always as fine as the closest picture of the thing, and it stays cheap because a question far from a skin stops at a rougher layer of the body. The picture may be coarser while the camera is far, and that small gap is fine. `ainaion/touch-heeds-no-camera` refuses an eye, a lens or a pixel in that code.
2. Give hands and feet the same body. Feet on a post and hands on bark do not meet: where the post is wider than the trunk, nobody gets near enough to take hold.
3. Measure a floor from the height of whoever stands there, so a bough bears them and the way under it stays free.
4. Make a wall only of what lies deeper in the wood than where they already stand. Whoever is caught inside can then always walk out, and is never lifted to the top.
5. Put the marks of a search at fixed heights in the world. Counted from the feet, a thin edge is found from one height and missed from the next, and the person trembles in the air.
6. Grow bodies while the world loads (`growPatiently`). One tree takes up to 40 milliseconds the first time.

### A body from the mesh itself

Where a thing is a mesh of many limbs, such as a giant of the jungle, the body is made of its very triangles. Take it for shapes that no short function describes, and keep `familyBody` for single limbs.

1. Prepare it once for each form, in the thread that grows the form: `skinsIn` finds the skins, and `feltMesh` closes them and lays a tree of boxes over them. What comes out are plain lists, so list their buffers with the others that are handed over (`buffersOf`). Tell it `facing`, the drawn normal of a corner, and, where the mesh keeps it, `heartOf`, the middle that a corner is laid round. Patches over joints are open strips, and only with their hearts are they filled.
2. Stand it up only round the player with `createNearMesh`. It asks for the meshes near a place, each with `back` and `forth`, the rule of the shader in both directions. It keeps the bark of a cube of a metre and lays the next cube ahead (`layRound`).
3. What sways gets a near mesh of its own at rest, inside `yielding`.
4. A thing that rises, sinks or grows as a whole gets one near mesh in its own frame, and the question is carried into that frame (`painted-flesh.ts`). Nothing that was laid is then lost when it moves.
5. On a ground that answers with one height, plant it with `withPlantedTrees`. Whoever only asks for a height finds posts and steps, and whoever walks there gets `underfoot`, with the way under a bough free.
6. Hand one `Tally` to all of them, and let a check hold the triangles of a step. Time changes from one machine to the next, that number does not.

For one small closed mesh, `skinOf(mesh, span)` does all of it when somebody first comes near.

A post is a body only for what somebody set up straight. Walk, climb and ride at the thing in a check, for each finds other holes.

### A rock with ledges

The first rocks were felt by asking for the highest stone over a spot. That fills in everything under a ledge, so hands stopped up to a metre short of a butte.

1. `columnBody` holds a point against the faces level with it. It is laid from the same columns as the mesh.
2. A body as tall as a person does not fit under every ledge. `hull` is the same stone with each ledge reaching 1.2 metres down. The climber's body and the feet follow the hull, the hands and the toes reach through it to the stone (`grips` in `src/engine/physics/climbing/stone.ts`).
3. Over ten rocks and forty starts, the nearer hand lay 5 cm from the drawn stone before and 1 to 2 cm after, at most 41 cm before and 18 cm after. Walking beside a rock cost about the same, 5 to 7 ms a step before and 4 to 6 ms after.
4. One start of the forty no longer gives a hold, on a bluff.

### Wood that gives way in the wind

Boughs thick enough to hold swing 2 to 25 cm in a breeze and up to 40 cm in a gale.

1. What moves is given to `createGathering` apart from what stands still, because answers about still things are remembered.
2. `yielding` takes a point back to where it would be at rest and asks the resting body there. The shift is the one the picture is moved by (`swayedBy`, with `breezeFelt`), so both always agree to within 1 cm.
3. `carries` keeps hold of one place of it. A hand that holds a bough goes where the bough goes, through `StandingWood.carries`.
4. The beat of the wind depends on how tall the tree is. Both sides take that from the wood itself (`tallOfWood`). With two numbers the picture and the touch would drift apart within seconds.

### The same way for three other things

These show how the steps carry over. None of them has been built.

- **A seat.** Its boards as `boxOf` with the same rounding as the mesh. The height to sit at is `metTowards` asked downward, and `hasRoom` says whether the knees fit under the table.
- **A hotel wall with a door.** The outline of the wall drawn along its line, and the doorway taken out with `hollowed`.
- **A boulder.** A ball with its ledges as `raised`, by the function that its mesh is laid from.

### Constraints

- One contract. No second list of boxes for a thing that is drawn by a function.
- A change of layer never moves the skin under a hand, lifts, drops or holds anybody. `tests/layered-collision.test.ts` checks that for every kind of tree.
- A thing wears `body` in `lint/objects.js` only when hands and feet both meet it.

### What went wrong

- **The plain post was the dearest thing in the woods.** To find out whether a point was in a trunk, every plant of nine plots was looked at, several hundred times a step. A post now lies in squares of two metres. Measure what is there before adding to it.
- **The golden giants could not be held any more.** Their post was 2.2 metres wide, and a young trunk of theirs is 1.1. Hands had moved to the bark and feet had not. Try every kind, not only the first.
- **A climber who stood up in a fork was thrown nine metres up.** The place they stood in counted as a wall. See steps 3 and 4 above.
- **The first exact feet cost more than the posts**, up to 30 milliseconds a step while leaning on a golden giant. Nearest part first, `within`, and the cubes brought that down to 7. Cubes of 3 centimetres were far better than 6, because fewer places are left near the skin.

### What it cost

Milliseconds of the whole simulation step, old and new, for one person on a test computer and not on O's Mac:

| Tree | Walking up to it and leaning on it | Climbing it |
|---|---|---|
| old oak | 14.0, now 7.9 | 2.3, now 2.3 |
| golden giant | 13.3, now 6.9 | 1.9, now 2.1 |
| crimson oak | 10.3, now 5.9 | 1.8, now 3.6 with standing in its fork |
| conifer | 17.8, now 5.9 | 2.6, now 1.7 |

### What the collision still lacks

- The trees of the meadow are felt by hands through it, but feet still meet a post there. The jungle giants and the fallen oaks are posts for both.
- Hands do not follow a trunk that sways in the wind.
- Nothing built by people uses it yet, so the hotels cost what they did.

## Bodies that move: rigging and anatomy

**State.** Written on 1 January 2027 with the first being, the little white giant that follows you. It was measured in numbers and drawn as a stick figure outside the game. O had not judged it yet, and nobody had seen it on a real card. Correct this part after the verdict.

**Objective.** A being whose every motion comes from its own body: joints that help each other, a trunk that has weight, feet that step to hold it, and less work the smaller its motion is on the screen.

**Context.** The engine part is `src/engine/mappings/rigging/`, with one door, `index.ts`. It imports only math and the width of a pixel from `src/engine/mappings/geometry/stands-out.ts`.

| File | What it answers |
|---|---|
| `turn-chain.ts` | Which joints share a turn, and what is left for the feet |
| `springs.ts` | How one joint answers, calm in a step of any length |
| `carriage.ts` | How a trunk with weight lags, is shoved and is pulled back |
| `balance.ts` | Whether the weight is over the feet, and which foot catches it |
| `hanging.ts` | Where the weight goes when a hold lets go, what follows it, and how a free limb swings |
| `still-moves.ts` | Whether a motion is still wider than a pixel |
| `anatomies/` | One list for each kind of body |

Who drives a body stays outside: a player, a mind or a path says where it goes and what it looks at, and never how.

### Before you move a being over

1. Find where its body is laid, who steps it and who reads its bones: the shadow, the climber, the sound of its feet, portals, and whatever keeps and restores a life.
2. Measure it first: the farthest any joint moves in one step, the hardest jerk, the time of one step, and when its feet come to rest. Run the same script on the old and the new body.
3. Draw it as sticks from the side and from above, at eight moments. Fur and feathers hide a bad pose.

### Write its anatomy

1. List the joints that turn its head, from the tip to the root, each with its lock on both sides, its rate and its damping. The tip is quick, the root slow.
2. Say how heavy each part is. Only the shares count.
3. Say how much speed the trunk keeps when the feet stop, how far it may go, and how it tips.
4. Say when a foot must catch the weight, how far it may reach, and how many feet must stay down.
5. Say how many metres each motion moves at most. The distance at which it ends follows from that.

### Lay the body

1. Ask the chain for `carriedTurns`. Each part carries the turn of everything behind it; `turnsOf` is only the bend of one joint.
2. Turn the feet round only when the chain is nearly used up (`stepsRound.from`), and go on until it is at ease again (`until`), or the body dithers at one angle.
3. Give the carriage the speed in the body's own frame, or every curve throws the being outward.
4. Hand it `leans` only while the being stands. On its way it gets null, which pulls the trunk back over the feet.
5. Measure the balance from the pose the model was built in. A bird with a long neck is not out of balance at rest.
6. Put every wish through a spring, also the lean into a curve. A clamp alone jumps.
7. Forget speeds when a being is set down elsewhere or goes through a portal.

### Let it go far away

1. Ask `stillMoves` with the metres a motion moves, never with a distance of your own.
2. Fade it with that share, and work nothing out at nought. Short feathers hold still first, long ribbons last.
3. Halve a search only as far as a fifth of a pixel (`halvingsFor`).
4. Steps, sounds and places stay the same at every distance. Only what is shown may be spared.

### The same way for three other beings

None of these has been built.

- **A jellyfish.** One carriage for the bell and no feet. Its strands are loose chains that follow the bell, so they need no bones in the rig.
- **The Wendigo.** Two feet, so `staysDown` is one, and it catches itself with every step. Its arms join the chain of the chest.
- **The great giants.** The same anatomy with slower rates: a body that is 44 times as tall answers about 6.7 times as slowly, as a pendulum does.

### Constraints

- No motion is a recorded gesture, and no being has a formula of its own. A new being is a list in `anatomies/`.
- No joint goes past its lock, and no joint of the body moves farther in one step than before.
- A being that stands comes to rest, and its feet fall silent.
- Close by, one step of the body may not cost clearly more than before.

### What it cost

One step of the little giant, with its path and its feet, on the test machine: about 0.2 ms close by, as before. From 40 m it takes about half of that, and from 140 m about a third. Before, it cost the same at every distance.

### What the rig still lacks

- Only the little giant is on it. The great giants, the Wendigo and the small creatures wait in `AWAITED` of `lint/bodies-are-rigged.js`. The person has his own balance, springs and ragdoll in `engine/anim` and `engine/physics`, and shares only the rules of `balance.ts` so far.
- Whoever climbs hangs by the rig since 2 January 2027: `hanging.ts`, the numbers in `anatomies/person.ts`, and `physics/climbing/body-hang.ts` that brings them to the climb. Hanging from a ledge goes the same way through the same file, with legs that are pendulums. Falling and swimming still have their own ways.
- Age, place and personality do not bend an anatomy yet.

## When the element is every other plant

**State.** Made on 1 January 2027 for bushes, ferns, reeds, grass, lily pads, pot plants and the giant leaves of the jungle. Drawn standing alone, not yet seen in the world by O, and the frame rate on a real card has not been measured.

1. Use the leaf that is there. `livingLeaf`, `livingNeedle` and `livingPetal` in `src/engine/mappings/textures/living-leaf.wgsl.ts` bring veins, relief, age and bites. A new plant only says where on its leaf a corner lies.
2. Give that place two numbers, across and along. A round leaf has several ribs, so count the way across from the nearest one.
3. Build from the ground up: stem, twig, leaf. Never strew leaves over a shape and add the wood later.
4. From afar only some of the leaves are drawn, each made larger, so any few of them have to cover the whole plant. The woods shuffle them for that (`shuffled` in `src/engine/mesh/woodland/models.ts`). Order them yourself where nothing does.
5. Let each leaf have its own chance, so that one is fresh and its neighbour dry.
6. Pay for grass once for each blade, in the pass that sows it, and never for each pixel. Thirst turns the tips to straw, takes the dew and lets some blades die. Rich ground makes them tall.
7. A new mesh with leaves names its shader in `tests/every-plant-is-alive.test.ts`. The test fails until it does, and until that shader wears the skin and lets it age.

## When the element is wood outdoors

**State.** Made on 2 January 2027 for the rope bridges, the wooden stairs, which share their shader, and the rowing boat. Drawn outside the game on a software renderer, not yet seen in the world by O.

1. Take the wood that is there. `weatheredWood` in `src/engine/mappings/textures/weathered-wood.wgsl.ts` lays the sawn timber and then the years over it: grey, splits, lichen, moss. `paintedWood` lays old paint on top, and `driven` a nail or a rivet with its stain. `ropeSkin` is rope of any girth.
2. Tell it a `Weather`: damp, worn, aged and open, each from 0 to 1, and how much the spot faces up. Ask the place for the damp and the years (`landPlaceAt`) and let the shader say where feet and hands go. Never paint moss or grey by hand.
3. Give it two spots, one counted from the heart of the tree (`cutFrom`) and one on the thing itself, both in metres with the grain along z.
4. Shape a plank, a beam or a seat with `wornStick` on the processor, or with `sawnFormWgsl` where pieces have no mesh. Wear only takes away, so the plain box stays good for shadows and for feet.
5. Draw only the faces that look at the eye once a box is plain: three of six are enough.
6. Number the parts of a thing by what they are and not by the order they are laid in. Its years are read from that number, and a level that leaves parts out would otherwise show another board.
7. Let the grain go whole where a pixel is wider than 14 mm. A band that is half gone costs as much as a whole one.
8. Lay what is nearest the eye first. A boat seen from its seat was painted two to three times over, and the order of its corners alone halved the cost without moving a pixel (`FROM_THE_TOP` in `src/engine/mesh/rowboat-mesh.ts`).
9. Use all four numbers of a look at the grit. One look gives clumps, and its slopes give clouds and lichen.

### What it cost

Milliseconds on a software renderer at 1280 x 720 with plain light in place of the lamps and haze of the world, before and after. They compare, they do not promise a frame rate.

| | near | middle | far |
| --- | --- | --- | --- |
| Rope bridge | 13.7 to 32 (1.6 m) | 4.0 to 3.5 (14 m) | 2.9 to 2.4 (105 m) |
| Its triangles | 4,356 to 15,098 | 4,356 to 2,424 | 4,356 to 2,424 |
| Rowing boat | 128 to 115 (on its seat), 29 to 49 (4 m) | 2.7 to 2.3 (32 m) | 1.4 to 1.2 (100 m) |
| Its triangles | 10,696 to 10,968 | 4,488 to 2,536 | 3,128 to 1,112 |

### What it still lacks

- Shadows are cast from the plain box, so the worn edge of a plank can lie a few millimetres beside its shadow.
- The oars have the skin and no worn shape.
- Nothing here has a layered body for touch yet.

## Still open

- A little yellow of the heart shows between the front petals of a daisy.
- Soil near the horizon still looks a little smeared.
- Nobody has measured what soil costs on a real card.
- No check compares the place the processor knows with the one the card knows.

## What stone taught: a body without limbs

Every rock of Terra that stands in the open is made this way: boulders, pillars, bluffs, mesas, buttes, spires and meteors. `world/rock-skin.ts` lays the stone on the plan of a rock, `mappings/geometry/forms/stone.ts` says what stone breaks like, and `mappings/textures/living-stone.wgsl.ts` is what it wears.

- Keep the plan. Where a rock stands, where stairs and trees go and what was surveyed come from the plain table in `rock-shapes.ts`, and that stays as it is. The layers lie on the plan. What was planned on it asks `seatAt` where its place has come to lie.
- Shape stops at a hand, skin begins there. Look for a size between the two that neither has, for stone without it looks like dough.
- Let paint know the shape. Each corner carries how `deep` it lies and which bed it is in (`course`), so dark seams, pale edges and the colour of a bed lie on the very ledges that are drawn, and cost no noise.
- Choose a level by pixels for each corner (`levels.ts`), never by metres. Each corner knows its place on the next level and goes there before the level changes. A close level is laid when somebody first comes near and rises out of the coarser one.
- Feet and hands ask the columns the finest mesh is drawn from (`feltAt`), and a column is worked out when somebody first touches it. `layAhead` lays one column a step on the side of every rock within `ROCK_LAND.laidWithin` of the player, so a hand finds it ready.
- Whoever asks a body how far its skin is always says how far that matters (`outside(at, within)`). There is no question without an end: on top of a mesa such a question went through the whole rock in one step.
- A built thing makes its body from the very numbers its mesh is laid from: `solidBody` in `world/chalet/chalet-body.ts` has one body for every shape a solid can have. Feet and sight keep to the plain spans of a `Framed`; hands ask its `body`. What the wood lost at its edges is read from the same stick (`stickOf`) by the picture and by the touch.
- A hand feels its way by `freeAt`, as far as nothing stands there, so it neither misses a pane of 4 millimetres nor asks every 10 centimetres of open air.
- Built stone and wild stone share the layers from `RUBBLE_GRAMMAR`. Moss is one for wood and stone (`living-moss.wgsl.ts`).

Stone that is the ground itself has no shape of its own, for the land is its shape. `gpu/shaders/hard-ground.wgsl.ts` lays the skins of bare rock, scree, snow and salt on it, each as a share of the colour the ground already has, so a planet keeps its paint. Scree is a floor of rubble with single stones strewn on it (`SCREE_LITTER`); lumps alone never look like stones. To name a new ground, write a `FractalGrammar` whose sizes divide SOIL_WRAPS and add it to the test that says so.

To give another kind of rock its layers, write its form in `forms/stone.ts`, name it in `ROCK_STONES`, and give its colours to `livingStone`. A kind without a form does not pass the type check.

A stone in the woods of Voluna is one function, `woodStone(kind, variant)` in `world/woodland/wood-stones.ts`. The mesh is laid from `reachToward`, and feet ask `topOver`, so nobody writes its shape a second time. A new kind is one line in `WOOD_STONES`. Its skin is `livingStone`, which `stoneAmongTreesWgsl` brings into a shader that already has the living wood. The shelves on old trunks wear `SHELF_GRAMMAR`.

- Lay a coloured bed on the ledge that the shape has. The beds of the canyon are counted from the sea by whole beds (`rockVertex` in `rock.wgsl.ts`), so their colours run from one mesa to the next and still change exactly at a ledge.
- Say how much relief is left on level stone (`treads`). Cliffs keep little, for feet and trees rest there; a meteor keeps nearly all.
- Each look at the grit goes with its own size (`gritStill` in `living-stone.wgsl.ts`). A mesa 250 metres off asks for one or two.

Stone that a mason turned and an age has worn is a loft with the same layers as `relief` on its rings: see the pillars of the sand in `world/sand-landmarks.ts`.

## When the element is stone under the earth

The caves are one limestone, whoever draws them: the walls of the rift and of the first caves, the mouths, the straight tunnel and the rocks that fell. It has three sizes of work, and each belongs to one piece.

- **Shape:** `mappings/geometry/bedded-rock.wgsl.ts` lays the mass, the beds, the thin courses, the upright blocks and the lumps as one formula on the card. A mesh is pushed by it and a pixel takes its slope from it, so a painted ledge is always a real one. `CAVE_GROUND` holds the numbers. A fallen rock takes its beds and split faces from `STONE_FORMS.limestone`.
- **Skin:** `LIMESTONE_GRAMMAR` goes on below the width of a hand, and shares its seams, chips, grit and dust with every other stone. A root that turned to stone wears `ROOT_STONE_GRAMMAR`, a crystal `CRYSTAL_GRAMMAR`.
- **What lies on it:** soil, moss and water are asked first. What they hide wholly is not worked out.

To give another cave this stone, hand `caveGroundWgsl` the name of a baked block of grit and its sampler, and push the mesh by `broadRelief`. Before you push a mesh, list what rests on its very triangles and let the stone keep still there (`givesWay`; `mesh/cave/cave-yields.ts` does it for words, leaves, newts, furnished rooms and the door).

- A step between two courses softens to the width of a pixel (`stepped`). A step that stays crisp is a white contour line from afar.
- Count looks at the grit for each pixel, not milliseconds of a software renderer: that one works out every branch and throws it away, so it cannot show what a branch saves.
- Ask a skin for less where the pixel is wide (`thriftiest`), and divide the slope by the same share.
- Bend beds little. Limestone that winds within its own height looks like a cut agate.

## When the element is cloth

`src/engine/mappings/cloth/` moves whatever is woven and hangs, flies or is worn. It imports only math and the contract of a layered body, so it can be taken out whole. A garment, a flag or a curtain describes itself; it never solves cloth of its own.

### Describe it

1. Cut it: flat `panels` in metres, each with `laid`, where its points begin round the wearer, and `seams` that sew edges together. An opening for a neck is an edge left unsewn. `pins` are places held by something else. `cell` is the width of a square of the finest net.
2. Lay it so that every limb already goes through the opening it belongs in. The first drape lets the body grow from thin to full, and pushes the cloth out from the middle of each limb.
3. Name its matter in real units: `weighs` and `thick`, `stretch` and `compression` apart, `shear`, `droops` (how long a strip hangs over a table's edge before it bends down), `damping`, `calms`, `friction`. What is heavier gives way less to the air, and that alone makes it flop less.

### Move it

1. `createCloth(cut, matter, pull)` once for each body, `settled` once, then `step` and `drawn`. A step never changes the state it starts from, and a state is plain data, so a thread beside the page can take it.
2. Give it `fleshOf(name, bones)` as limbs, in the pose that is drawn, and `wornFrame(pose)` as its frame. Still things of the world go in as `bodies`.
3. Give `pixel`, the width of a pixel at the cloth in metres. It alone picks the level: the full net, one half as fine, the same again in longer steps and without layers, then the cloth is only carried. What is drawn is always the finest net, laid over the coarser one with its folds, and is brought out of the body at every level. `sharedPixels` keeps many cloths within one budget.

### Constraints

- The body pushes the cloth, and the cloth does not push back. What must carry weight is a shape of its own.
- A limb may move 40 centimetres between two steps before it counts as a leap, in which the cloth is carried along.
- In somersaults, where arms and legs fold through the cloth within a few pictures, skin can still show for a picture or two. What stays caught is laid on afresh within a fraction of a second, which costs about 24 steps at once, so step cloth in a thread of its own.
