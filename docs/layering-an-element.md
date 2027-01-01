# How an element gets its layers

This is the way the flowers went from painted shapes to something that grows, ages and answers to its place. It is written so that the next element can follow it.

**State.** O called the second version of the flowers perfect on 1 January 2027, from drawings of them standing alone. They had not been seen in the world yet and the frame rate on a real card had not been measured. If that changes the verdict, this page changes with it.

## Before the first line

1. Read `dreams.md` and the order of the patches, and start from the last one.
2. Find every place that draws the element, also where it is called something else. Flowers were found in the meadows, the temple, the rift, the caves, a chalet, an airship, on a lake and on trees.
3. Name one home for what all of them share. For flowers that is `src/engine/gpu/shaders/flower-body.wgsl.ts`. Its settings that say how the thing lives stand apart, in `src/engine/world/flower-habit.ts`.
4. Agree with whoever works next door which files are whose. Petals and leaves are also on trees: one thread changed the shared leaf, the other took it over.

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
| Too many corners after the stems bowed | Rows added without paying for them | `tests/wildflowers.test.ts`, `tests/temple-meadow.test.ts` |

## What it cost

A near wild flower went from 315 triangles to 399 with leaves and smooth petals, and to 441 with bowed stems and finer leaves. The near stage in the meadow ends at 4.9 metres instead of 5.5, and in the temple at 3.15 instead of 3.8. Each sown flower carries four more numbers for its place.

## Still open

- Withering leaves are written twice: `leafInTime` in `src/engine/gpu/shaders/flower-body.wgsl.ts` and the leaf of the trees in `src/engine/mappings/textures/leaf-age.wgsl.ts`. They came into being at the same time in two threads. One should take over from the other.
- A little yellow of the heart shows between the front petals of a daisy.
