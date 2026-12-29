# What can make it more beautiful, and what can make it faster

A guide to every means we have for repeated parts, what each costs and whether it is in use. "Cost" is a guess by experience unless a number says it was measured. The rules that hold for all of them are in `guardrails.md`.

## Ballpark: procedural or not

Three ways to give one stone its look. The times were measured in Chrome with a software renderer, at 1024 by 1024 pixels, and only their order means anything on a real card.

| | Reckoned anew for every pixel (before) | Procedural, baked once (now) | Picture files |
|---|---|---|---|
| Time for a full picture | 225 ms | 161 ms | the same as baked |
| Beside an empty picture (18 ms) | 12 times | 9 times | 9 times |
| Expected on a real card | dearest, grows with each octave of noise | several times cheaper than before | the same as baked |
| Download | a few KB of code | a few KB of code | about 17 MB raw, some MB pressed |
| Memory on the card | none | about 22 MB for 8 faces | about 22 MB, or a quarter if pressed |
| When it starts | nothing | one bake, tens of ms expected | waits for the network |
| A new look | change a number | change a number | paint or buy new pictures |

In one line: **procedural does not cost speed as long as it is baked.** What costs is reckoning it again in every pixel. For shapes it is alike: a shape made by a rule and one from a file cost the card the same per triangle. The rule costs building time instead, about 2.5 s of work spread over many small steps here (measured in Node), and a file costs download.

The halls of the palace, counted from three places with everything around the eye:

| | Before | Now |
|---|---|---|
| Triangles | 818,000 to 836,000 | 458,000 to 482,000 |
| Draw calls | 328 to 335 | 253 to 357 |
| Memory of the shapes | 55.5 MB | 43.4 MB |

Balusters, columns and mouldings are rounder than before in the same count. How many pictures a second this gives is only known on O's Mac.

## For the eye

| Means | What it gives | Cost | State |
|---|---|---|---|
| Baked colour, normal, roughness, metal | stone, gold and plaster that answer the light | low | in use, `part-bake.wgsl.ts` |
| Fine grain from close by | a surface that holds at arm's length | low, none from afar | in use, `finedBy` |
| Second, wider look at the same picture | gold cracks that do not come back in a row | one more read | in use, `mendedOn` |
| Hollows darker than ridges | depth in carving | none, comes with the height | in use, `opennessOf` |
| Lean turned into roughness from afar | no glitter | none | in use, `roughOf` |
| True mouldings | light that runs along a profile | triangles, near only | in use, `moulded` |
| Own number for each copy | no two alike | none | in use |
| Soft contact shade where parts meet the floor | parts that stand and do not float | low | next: bake one per block |
| Relief that shifts with the eye | deep joints in floors and coffers | middle | worth it on floors within 10 m |
| Light through thin marble and petals | alabaster lamps, glowing flowers | low | next: `through-light` exists |
| Lacquer over gilt | a second, sharper gleam | low | possible |
| Wear where hands and feet pass | rails polished on top, floors worn in the middle | none, from position | possible |
| Worn edges | bright lines on corners | low, needs edge distance | possible |
| Baked light of the halls | colour from floor to vault | bake and memory | exists for the chalet, could be shared |
| Mirrored surroundings in gold | gold that shows its hall | middle | only on gold, never on floors |

## For the speed

| Means | What it saves | State |
|---|---|---|
| Instances | one mesh for all copies | in use, `partWorks` |
| Rows joined into one call | draw calls | in use, `inRows` |
| Four levels by pixel error | most of the triangles | in use, `PART_LEVELS` |
| Fewer, larger flowers from afar | triangles of blossoms and garlands | in use, `thins` |
| Levels that save nothing are left out | draw calls | in use, `PART_WORKS` |
| Mist that ends the drawing | everything past 480 m | in use, `AIRSHIP_MIST` |
| Halls hidden by the hull | the whole inside, from outside | in use |
| Smaller copies of each picture, eightfold sharp at a slant | glitter and memory traffic | in use |
| Depth first, colour after | pixels painted twice in dense halls | next, if the Mac is held up by pixels |
| Choosing the copies on the card | works asked one by one, about 1,500 now | next, if the Mac is held up by calls |
| Hidden behind walls | halls seen through one arch | possible, rooms and doors like the hotel |
| Flat pictures of far columns | triangles past 200 m | possible, little left to gain in the mist |
| Smaller numbers in each corner | about half the memory of shapes | possible, touches every work |
| Pressed pictures (BC7, ASTC) | three quarters of the memory of faces | only for files, not for baked faces |

## What to try first

1. Look at the halls on the Mac and read the frame rate at the rail of the throne hall. That says whether pixels or calls are the limit.
2. Soft contact shade per block. It is the largest step for the eye left, and nearly free.
3. If pixels are the limit, draw depth first. If calls are, choose the copies on the card.
