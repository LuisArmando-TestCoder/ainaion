# The engine and the game

The goal: another game can be made on this engine without touching `src/engine`. `tests/another-game.test.ts` is that other game, still very small: two planets and a sun of its own, a flight between them, two songs. It grows with every part that crosses the border.

## The three folders

| Folder | Holds | May import |
|---|---|---|
| `src/engine` | kinds of things: what a planet, a song, a boat, a wall or a being is, and how it is drawn, moved, felt and heard | itself |
| `src/game` | what is one of a kind: these two planets, these songs, this story, these places and their numbers | the engine, through `engine/<layer>/index.ts`, and itself |
| `src/app` | the page: input, menu, sound card, threads, and the one place where engine and game are put together | both |

To decide where something belongs, ask: **would another game want it with other numbers?** Then it is a kind and belongs to the engine, and the numbers belong to the game. If another game could only copy it or leave it out, it is this game's.

## What is handed over

The game hands the engine plain tables and functions as arguments. The engine never looks for them, never has one as a default, and never lists the names there are: a name is a type parameter that the game fills in.

| The game hands | To | Stands in |
|---|---|---|
| a table of songs, `Record<Name, Song>` | `createConductor(songs)` | `game/songs.ts` |
| what the music is told, with its own names of songs and pieces | `sway`, `stepMood` | `game/told.ts` |
| a chart: the planets, what stands still, what moves | `createStarMap(chart)` | `game/space.ts` |
| how far out the gates of a planet are | `spaceGate(map, planet, arrivesAt, from)` | `game/space.ts` |
| what a planet is made of, a `PlanetRecipe` | `buildPlanet(seed, recipe)` | still `engine/world/planets` |

The engine offers, through the `index.ts` of each layer: makers (`create…`) that take such a table and give back something that steps, pure functions, and the types of what it wants to be handed.

## How the border holds

- The lint rule `ainaion/engine-knows-no-game` refuses a file of the engine that imports the page, the game or the settings, that takes something from a file of the game, or that names the game in its code or its shaders.
- `lint/game-in-engine.js` lists what is still on the wrong side. `GAME_IN_ENGINE` has the files of the game inside `src/engine`, in groups. `KNOWS_THE_GAME` has the files of the engine that still know a group.
- A file that no longer knows a group has to be struck: `npm run border -- --shrink` does it.
- At the handover `npm run border:kept` refuses a new group, a new pattern of files, or a group that more files know than before. Splitting or renaming a file is fine as long as that number does not grow.
- `npm run border` shows the map as it is now, and `npm run border -- "temple"` the files that know one group and the word that gives each away.

What no check sees: a new file that belongs to the game, names none of it and is put into the engine; and a new file inside a folder that is already listed, such as `world/hotel/`, which is allowed until that folder crosses. Comments may name the game as an example.

## To take something across

1. `npm run border -- "<group>"` and look at who knows it.
2. Write down the type of what the engine really needs. It stays in the engine, without the names.
3. Give the engine's function that as an argument. No default.
4. `git mv` the table into `src/game`, and let `src/app` hand it over.
5. Give `tests/another-game.test.ts` a table of its own for the same function.
6. `npm run border -- --shrink`, and take the files off `GAME_IN_ENGINE`.
7. Compare the answers before and after, number for number. Nothing one sees may change.

## The larger moves, in order

Each waits for the threads that write in the same files.

1. **The renderer is handed its passes.** `gpu/renderer.ts`, `gpu/view-pipeline.ts`, `gpu/view.ts` and `gpu/salt-mirror.ts` name nearly every group, because each pass is written into them by hand. With a list of passes, each saying what it needs of a frame, when it is drawn and whether a mirror shows it, the butterflies, medusas, lake house, Wendigo, great ship and white room lose most of those who know them. Every thread that adds a pass touches these files, so it needs the quietest moment: after the objects of group C in the road.
2. **The groups that are then nearly free cross**, one at a time and smallest first: white room, butterflies, medusas, Wendigo, lake house, airship. The great ship and the white giants follow. Each waits until nobody works on that thing.
3. **The numbers of the first planet are handed in.** `PLANET`, `TERRAIN`, `BIOME`, `SEA_RADIUS` and `WORLD_SEED` are read straight from a table by more than sixty files. Each of these can take the planet it is asked about instead. This needs no quiet moment: whoever works in such a file frees it.
4. **What is general comes out of the folders of the game.** The sanctuaries hold the stone and the growing that bridges and woods use, the white caves hold the book and the common cave shader, and the rift holds the loading of land and the depth of caves. These parts go into the engine under names of their own, and then the three places can cross. Here the files are many: one place, one thread.
5. **A planet's recipe takes a list of works** in place of `chalet` and `airship`, and the placement rules take the biomes they are handed. Then both planets cross.
6. **The words of the book, the walls and the clues cross** with the caves and sanctuaries that carry them.

`npm run border` also names the files of the game that nothing in the engine takes. They can cross at any time nobody works on them.

## What in the page is really engine

These files of `src/app` name nothing of this game and would serve any other. Each goes into the engine as a layer, with its settings handed in.

| To | From `src/app` |
|---|---|
| a layer for sound | `audio/falloff`, `far-sound`, `final-mix`, `placing`, `enclosed-echo`, `walls`, `voices`, `bubbles` and the voices of wind, river, water and jet; `audio/music/shapes` and `vibrato` |
| a layer for work beside the picture | `asked-thread`, `beside`, and the one pattern behind `raising`, `stones`, `close-trees`, `laid-walls`, `skull-mask` and `garments` |
| `engine/clock` | `interpolation`, `in-between`, `blended-row`, `life-tape`, `time-hand`, `frame-ledger`, `render-scale` |
| `engine/camera` | `view-heading`, `looking-round`, `point-of-view`, `own-eyes` |
| a kit for pages, beside the engine, as it needs a document | `gallery`, `sway`, `slides`, `pictures/picture-grid`, `pictures/line-form`, `hour-slider` |

Sound and the work beside the picture come first: they are the largest and nobody else writes there.
