# Ainaion

A small self-made WebGPU engine and a contemplative walk across a hex-voxel dune planet. No three.js, no Babylon.

## How the world works

- The planet is an icosahedron geodesic (frequency 96) turned into its Goldberg dual: 92,162 hexagon cells plus 12 pentagons.
- Each cell is a column of 32 half-metre layers stored as one `Uint32` bitmask. The surface comes from 3D noise (warped ridged dunes along the wind), and a thin band of 3D noise carves overhangs.
- That voxel data is the single source of truth. The mesher, the walker physics and the ray-traced sun shadows all read the same columns.
- Cells are grouped into 642 chunks. Each chunk becomes centre-fan hex caps plus merged wall runs, with ambient occlusion baked per vertex into 20-byte packed vertices in one mega buffer.
- On the GPU a cube-map lookup texture turns a direction into a cell, so shaders can march the voxel columns for shadows.
- Far-field LOD is chosen by pixel size, not distance. Once a hex cell covers less than a couple of pixels, the shader drops the voxel shading (shadows, AO, ripples) and shades the smooth skin, so the planet doesn't shimmer from space.
- Sky follows Hillaire (EGSR 2020): Earth's Rayleigh, Mie and ozone media scaled to this planet, a transmittance LUT and a multi-scattering LUT baked by compute, and a jittered ray march lit by both the sun and the moon. It also has a Worley-noise cloud shell (Beer's law, powder term, Henyey-Greenstein) and stars that fade with daylight.
- The camera is a push/pop state stack over a typed profile table (walk, rest, dig, flight, landing, space) whose fields blend continuously. The view turns without end, sideways and over the top (`pitch.ts`); only from space does the planet stop it, and an upside-down view rights itself once the walker moves. Distance follows a pitch curve, a voxel ray plus two whisker rays pull it in before it hits a dune and it recovers slowly, and footsteps and landings add a small shake. Scrolling from space down to the walker is one continuous blend. From space the camera feels for no walls, and in first person it waits close behind whatever the zoom, so neither view pays for the distance. `tests/follow-camera.test.ts` fails when one step looks along too many metres, and `npm run verify:work -- space` when too much is drawn from the farthest zoom.
- Sand follows the Journey recipe: contrast diffuse, grain normals, Fresnel rim, ocean specular, glitter, and shallow and steep ripples that follow the slope.
- Footprints are volume-conserving stamps in the walker's tangent frame and slowly fill back in.
- The being wears one of two bodies, chosen on the first page of the menu and kept between visits: the female, 1.62 m, by default, and the male, 1.72 m. `BODIES` and `FIRST_BODY` in `src/engine/body/bodies.ts` name them. The simulation moves one shared skeleton, and `src/engine/body/fitted-body.ts` lays every finished pose onto the worn body with its own limb lengths, keeping soles on the ground and hands on what they hold, so a new movement needs nothing for either. `scripts/import-figure.mjs <glb> <female|male>` and `scripts/rig-hands.mjs <female|male>` rebuild a body from its source model. `tests/fitted-body.test.ts` holds this.
- The being's joints are springs. A landing presses the trunk, neck, shoulders, elbows and legs by how hard it stops the weight, the last degrees of every range grow ever stiffer, and each joint eases back to its resting angle in ever smaller swings. `JOINT_SPRINGS`, `LEG_SPRING` and `SPRING_CUSHION` in `src/engine/anim/joint-springs.ts` hold how much they give and how fast; `LEAP.landing` in `src/engine/physics/leaping.ts` how deep the knees go and how he stands up. Ranges come from `JOINT_LIMITS` and lengths from `LIMB`, so another body needs nothing new here. `tests/joint-springs.test.ts` holds all of this.
- A hard fall ends in one of nine landings: the Iron Man landing (`ironMan`: one fist and one knee down, the other arm swept back, the head down, then a slow rise), standing straight like Superman, both fists into the ground, the spider crouch, the precision landing, the four-point tap, the sliding skid, the shoulder roll and the dive roll. `LANDINGS` in `src/engine/anim/landings.ts` holds their shapes and `src/engine/physics/landing.ts` chooses one from the speed into the ground and along it, the slope, the way the body is pitched and the room around it (`MANNERS`); when several suit a fall they take turns. What the legs cannot bear goes into the ground as one number, the shock, and dust, prints, thud and camera follow it. A hard enough shock also cracks the ground (`CRACKS` in `src/engine/physics/ground-cracks.ts`). The dust has the colour of the ground (`src/engine/world/ground-colours.ts`), as it does where a wreck comes down. Short jumps still land softly. `tests/landings.test.ts` checks each on the real body, and `node scripts/shoot-landings.mjs <folder>` takes their pictures.
- Two white giants walk around the planet, always on opposite sides, so only one is ever near enough to be drawn in full. `scripts/import-giant.mjs` rebuilds the skeleton of the source model and writes `assets/giant.bin`; `GIANT` in `src/engine/life/giant/plan.ts` sets how tall they are; `scripts/film-giant.mjs` films the walk and names every frame that flashes.
- A little white giant, a head shorter than the being, waits in the last cave, before the gallery begins (`src/engine/life/little-giant`, `src/engine/physics/little-giant.ts`). `littleGiant.befriend()` makes it his companion: it walks and runs beside him, goes through every portal after him and finds him again when it is lost. When it comes near a great giant, the great one stands still for as long as their song lasts (`DUET.seconds`), and the song and the hush follow from the same meeting. The little one stands still for the song too. When it is over it goes home with the great one, its parent, and follows it round the world (`littleGiant.goHome()`, `HOMECOMING`); it is nobody's companion any more. "Little giant" in the menu goes to it, wherever it is, or calls it while it is a friend. `node scripts/shoot-little-giant.mjs <folder>` takes its pictures. `npm run verify:little-giant` walks him through portals he opened himself and fails if it stays behind.
- The view through a portal has exactly the pixels of the picture it hangs in, so a portal costs what it covers of the screen: little from afar, and as sharp as the land around it up close. `cutHole` in `src/engine/gpu/portal-pass.ts` keeps the land hidden behind it from being painted, and `forest.plantFrom` grows the trees on its far side before anyone crosses. `npm run verify:portals` fails when the view is coarser than the picture or hidden land is painted; `node scripts/shoot-through-portal.mjs <folder> <metres>` photographs a portal and the land behind it.
- The portals of gardens and the ones the being makes are round mouths of wormholes (`mouth` on a `Portal`, its radius); ink portals, ruins, the white room and the caves keep flat doors. `WORMHOLE` in `src/engine/world/wormhole.ts` holds their three measures: `radius`, `tunnel` (its length) and `flare` (how strongly light bends outside). `src/engine/gpu/mouth-pass.ts` draws one view beyond per frame, either the look through the middle or one face of the globes around both mouths, so a mouth costs one view like any portal. Tunnel and flare draw in when anybody comes near, so the step across is seamless; the camera crosses exactly through the middle for the same reason. When the being comes close, `straightness` makes the ball show the other world straight, like a flat door, and the renderer draws the being whole over the ball it reaches into (`ball` on a `FigureShot`); `tests/whole-at-the-mouth.test.ts` fails when any part of a body is lost at a crossing or beside a ball. `npm run verify:crossing` walks him past one on both sides and into it, and fails when a picture holds less of his body than it should. Ruins stand on both sides of a portal he is near (`seenThroughWithin` in `src/app/sanctuaries.ts`), so that none vanishes as he crosses.
- The windows in the walls of the rift are openings into real rooms. `src/engine/world/roots/window-shape.ts` holds the measures of window and room, `src/engine/mesh/roots/wall-windows.ts` finds where the wall is even enough and gives each room the width its neighbours leave, and `WINDOW_ROOM` in `src/engine/gpu/shaders/window-room.wgsl.ts` holds what is inside and how bright its lantern is. The light outside (`WALL_WINDOWS.shines` and `.haze`) is reckoned from that same lantern and frame. `npm run shot:windows -- <folder> close,village` photographs one village in seconds.
- A hotel stands in the wall of the rift, where a root path comes down to it. `src/engine/world/hotel/` holds it: `hotel-cells.ts` the rooms and the doorways between them, `hotel-shell.ts` the walls, floors and stairs that are both drawn and walked on, `hotel-furniture.ts` what stands in each room, and `hotel-sight.ts` which rooms a look can reach. Only those are made and drawn, and a shut door hides what is behind it. `npm run shot:windows -- <folder> front,hall,room` pictures it in seconds, and `node scripts/shoot-roots.mjs <folder> hotel0,hotel2` in the world.
- What stands beyond an open portal is measured through the door (`src/engine/world/through-doors.ts`): give `eyesThrough(eye, pair)` to anything that is drawn, cast or detailed by its distance, never the bare eye.
- At night loose flocks of glowing red butterflies fly through the open air all over the planet as boids in three dimensions: each keeps its distance, turns with its neighbours and stays with them, a turn runs through the flock and folds it, and the whole climbs and dives along a round over the land that never stops at a garden. Come near and they dart off as one flock, then calm down and fly on. A flock knows nothing of the white giants; one that is in the way is only parted around, by its real body: `src/engine/life/giant/skin-blocks.ts` fits a box to the skin of every bone, and `tests/nightwing-giant.test.ts` fails when a butterfly comes inside one, or when a flock notices a giant before it is close enough to touch. `src/engine/life/nightwings/plan.ts` holds every knob of the flight, `NIGHTWINGS` in `src/engine/world/nightwings.ts` where the rounds go and how many fly together, `NIGHTWING_LOOK` in `src/engine/gpu/shaders/nightwing.wgsl.ts` the glow. The rules follow Craig Reynolds' boids and Sebastian Lague's MIT-licensed Boids; the code is our own.
- By day small white butterflies of light live in the rays of the sun under trees. No list says where: every spot near the being asks the shade of the trees (`treeShadeWithin`) whether the sun reaches it while the air around it is dark, so whatever casts into that shade gets them, on any planet. One is drawn only while the beam it flies in can be seen (`SUNWINGS.beam`): on Voluna under closed crowns and toward the sun, elsewhere where the view's own fog shines more than beside it. Clear air holds none. `SUNWINGS` in `src/engine/world/sunwings.ts` holds how many, how high, how small and how bright they are, and how high the sun must stand.
- The medusas of the caves open the way before the being. `MEDUSA_PARTING` in `src/engine/world/cave/medusa-parting.ts` says how many seconds ahead they read his way, how wide they open it and how calmly they leave and come back; `tests/cave-medusas.test.ts` fails when one touches him, hurries or is pushed into the rock, and `npm run shot:cave-medusas -- <folder>` photographs one making way.
- The first planet has no salt flat; any other world has one, after the Salar de Uyuni in the rains, and never a second one (`WITHOUT_SALT` names the seeds without). `src/engine/world/salt-flat.ts` finds its place from the seed and levels the land 3.5 cm under the sea, so the sea itself is the film of water; `SALT_FLAT` holds the measures. The film mirrors by drawing the world a second time at half size with an eye under the water (`src/engine/gpu/salt-mirror.ts`), only while the flat can be in sight; `SALT_MIRROR` and `SALT_CRUST` in `src/engine/gpu/shaders` hold how it looks.
- Every garden on dry land stands on a mesa: level ground out past its hedge, blending into the land around it, so both sides of a garden portal meet on even ground. `MESA` in `src/engine/world/mesas.ts` holds the measures, `ground.ts` joins the mesas into `surfaceHeight` for the CPU and the GPU, and `tests/mesas.test.ts` fails when a garden tilts, a portal shows a step or the edge of a mesa has a seam. Anything that changes the wild terrain goes into `wildHeight`, underneath the mesas.
- The fighters in the sky, the wrecks and the great ship are lists of prisms: `src/engine/world/ship.ts` holds the fighter, `src/engine/world/great-ship.ts` how two broken fighters and a forged core make the great ship, with its cockpit, cannons, legs and ramp. `GREAT_PIECES` lists every piece and where it is mounted, and `GREAT_JOINTS` which pieces hold each other and where; `tests/great-ship.test.ts` checks that any of the eight broken pieces can be the first. `SHIP_SKIN` in `src/engine/gpu/shaders/ship-skin.wgsl.ts` says for each paint whether it wears plates or bare machinery, and how dirty and chipped it is. Both are repeating pictures that `src/engine/gpu/ship-skin.ts` makes once, with their smaller copies, so a far ship stays calm. `node scripts/shoot-ship.mjs <folder> <views> <hour>` photographs the ship from set places, and `npm run verify:ship` looks for black specks on it far out in space.
- The inside of the great ship: `src/engine/world/ship-deck.ts` holds the floor, the ramp and where one may walk, `src/engine/world/ship-interior.ts` the rooms, their objects and the layers of the hull. `src/app/interior-keeper.ts` decides what of it exists: nothing far away, the shell while the hatch is open, all of it in first person, what is in view first. `node scripts/shoot-interior.mjs <folder> "<orders>"` plays keys and takes pictures of it.
- The meadow is soft because of its light, not its shapes. `MEADOW_GRASS_LOOK` in `src/engine/gpu/shaders/grass.wgsl.ts` holds the look of a blade: tufts that share a height, a lean and a hue, dark roots, light tips and the glow of the sun through them. Blades are lit as if they were the hill (`groundLight`), and `thinning` in `src/engine/world/grass-field.ts` lets the far ones stand fewer and wider. `WIND_WAVES` rolls the wind through grass and flowers alike. `COMPANIONS` and `FLOWER_DRIFTS` in `src/engine/world/flora.ts` gather blue stars and white sprays into drifts. By day in a meadow the finish warms the light and softens what is far (`softestShare`, `meadowLightTint`). `node scripts/shoot-meadow.mjs <folder> noon,dusk [views]` photographs it.
- Grass never goes because it is far. `CLUMPS.fillsIn` grows the clumps under the being as the lens rises, and `src/engine/gpu/shaders/far-sward.wgsl.ts` paints the ground itself as grass before the clumps fade: tufts, the wind waves the blades bow to, gusts, sun and moon, each in its true size until a pixel is too wide for it. `FAR_SWARD` holds the measures. Anything else that must stay in the picture from afar asks the same `stillSeen` in `src/engine/techniques/seen-from-afar.wgsl.ts`, whose head names the rule. `tests/far-sward.test.ts` holds the order of the stages, and `npm run verify:meadow -- <folder> zoom-35,handover-day` fails when grass is lost from the air or the painted grass differs from the grown.
- Meadow grass is combed. `src/engine/world/silk.ts` lays it along the wind into tresses that heap up, roll over each other and shade each other as the sun goes round; blades, strands, clumps and the bare ground far away all read the same mounds, so none moves as one comes near. `STRANDS` in `grass-field.ts` is the finest layer and exists only close to the camera. No bald ground may show from any side: `src/engine/world/grass-lean.ts` lays the blades silky where they point away from the eye, and lets them rise or part where they would point at it. `tests/grass-lean.test.ts` holds that rule all round a blade, and `npm run verify:meadow` measures the bare ground that shows along the comb, across it, against it, from above and by night.
- No plant hovers. The mounds heap up the grass and not the ground, so `rootedLift` in `src/engine/world/rooted.ts` raises only what is above the foot of a blade, and the tufts of the rift and the caves carry the slope they stand on (`packedSlope`), so every blade of a tuft has its foot on that slope. `tests/rooted.test.ts` and `tests/roots.test.ts` hold the feet against the drawn triangles, and refuse a shader that lifts a whole plant by its mound.
- Little flowers grow sparsely in the grass of every planet, the prairie of Voluna too. `WILDFLOWERS` in `src/engine/world/wildflowers.ts` lists the kinds, with their colours, sizes, forms and petal textures; `WILDFLOWER_FIELD` says how few there are. A flower keeps its place while it turns from a full bloom to a simple flower, a blot and a dot, and fewer show the farther they are (`REVEALED`), so they never crowd towards the horizon, and `WILDFLOWER_STAGES` says from how far and how many corners each stage may cost. They glow only where a ray of sun falls into the shade of trees or clouds (`SUN_TOUCH`). `npm run verify:meadow -- <folder>` photographs every distance and fails when a stage costs too much; `tests/wildflowers.test.ts` holds the same budgets for the densest field there can be.
- Snow falls wherever the ground is cold enough for snow, and thins out toward its edge. The flakes hang in the world, fall by their own weight and go with the one central wind. `SNOWFALL` in `src/engine/world/snowfall.ts` says how many there are, how fast they fall and how far the wind takes them; `SNOWFALL_LOOK` in `src/engine/gpu/shaders/snowfall.wgsl.ts` how big and bright they are. `node scripts/shoot-snowfall.mjs <folder> noon,dusk,midnight` photographs it. The nearer a flake, the more of its crystal is drawn, and cells of flakes outside the picture are never sent to the graphics card. `src/app/audio/snow-chime-voice.ts` rings the faint chimes of the snow on the notes of the song that plays; `node scripts/listen-snow.mjs <folder>` records them.
- Every portal grows from one point at the height of the being's waist to its full size. `holeOf` in `src/engine/world/portal-opening.ts` is the only place that turns openness into metres, for crossings and for the picture. The Wendigo's portals carry `outline: 'ink'`: `INK_LOOK` in `src/engine/gpu/shaders/ink.wgsl.ts` says how big the blots are, how fast they change and how far they reach. `npm run verify:portals` fails when an outline reaches the edge of the box it is drawn in at any moment of opening, or when the ink stands still.
- A thing stops being drawn only when no camera can show any part of it. `src/engine/world/in-view.ts` gives that answer for every camera, `src/engine/gpu/active-views.ts` lists the cameras of a frame (the main one, those beyond portals and wormholes, and the one under the water), and `src/engine/mesh/measured.ts` measures how far each mesh really reaches. The lint rule `ainaion/whole-view` refuses the centre of the picture, a single line of sight and a reach typed by hand; `tests/whole-view.test.ts` checks the temple stairway, the woods and the jungle.
- The old forest of Voluna has tall groves. One slow noise (`src/engine/world/woodland/tall-groves.ts`) says where they rise, and the height of the oaks near and far, the thinner grass, the dark ground and the haze between the trunks (`FOG.inGroves`) all read it, so a grove is one place and not five effects. Between the groves no tree passes nine metres. `tests/tall-groves.test.ts` holds that the paths lead through both.
- Trees never vanish because they are far. On Voluna the trees within 230 metres are grown one by one, and beyond them `src/engine/world/woodland/far-woods.ts` sows groves out to a kilometre by the same country, clearings and paths. All groves are drawn in one instanced draw (`src/engine/gpu/far-woods-painter.ts`), and `tests/far-woods.test.ts` holds that every wood inside the view draws something.
- The great mountain stands under the midnight sun. The planet's pole leans 26.7 degrees towards the sun, `mountOf` in `src/engine/world/mount.ts` puts the mountain near that pole, and the sun circles the temple without ever setting, while Saturn stands half risen on the horizon. `tests/midnight-sun.test.ts` walks through a whole turn and fails when the sun sinks below `MOUNT.lowestSun`, or when land, Saturn or the rings come before it. A world whose gardens leave no room near the pole has no great mountain.
- The floors of the temple are a prairie. `src/engine/world/temple-meadow.ts` says where it is sown, `src/engine/world/temple-flowers.ts` how thick and with which flowers, and the grass and flowers there are drawn by the very shaders of the open land, sown on `'temple floors'` instead of `'open land'`. A floor that people walk on has the matter `meadow`; `tests/temple-meadow.test.ts` fails when one is left bare or when a flower stands in a pillar. `node scripts/shoot-temple-meadow.mjs <folder>` photographs it.
- The tree of light stands exactly opposite the great mountain, where the sun never rises, and it is a drawing of a magnetic pole. `src/engine/world/coil-field.ts` holds the exact field of a round coil and follows lines through it; `SHELLS` in `src/engine/world/glow-tree.ts` says which lines the tree shows: the torus of the crown, the lines that escape to space and the roots. The lines are worked out once and only tremble and carry beats of light, so the tree needs no work of its own on the graphics card between pictures. `src/engine/world/tree-view.ts` finds the snow from which one sees it whole, and `node scripts/shoot-tree.mjs <folder> [views]` photographs it.
- Whoever comes back in the same browser goes on where they were. `src/app/life-keep` keeps the being, its belongings, the hour, the giants, sanctuaries, boats, planks, pits, the great ship and the switches; `life.ts` holds every part with its guard, and `life-parts.ts` the order in which they are put back. To keep something new, give its owner a `record` and a `resume` of plain data and add the part and its guard there. A part that no longer fits is left out, so an old record never stops the world. Whoever was in a cave whose rock has since changed shape, and would wake inside the rock, is set down on the nearest way. `Recomenciar` forgets it all. `npm run verify:coming-back` leaves, reloads and compares.
- When the system takes the graphics card away, the being goes on where it was: the loading story covers the wait, and the world is built again on a new card from the same record as above. `CARD_LOSSES` in `src/app/card-losses.ts` says how many losses in a row are too many. `npm run verify:card-loss` takes the card away in the middle of a walk and again while the world loads.
- Nothing on the graphics card may run or count without an end, because the system then resets the card for the whole computer. `tests/bounded-loops.test.ts` rejects a shader loop whose end the code does not fix, and `tests/held-within.test.ts` a list that takes more than it has room for.
- `?seed=N` in the page URL builds a different planet. The same seed always builds the same planet.

## Planets

The engine knows no planet by name. A planet is one file of code in `src/engine/world/planets`, a `PlanetRecipe` (`src/engine/world/planet-recipe.ts`):

- `shape`, `terrain` and `biome` are tables of numbers.
- `landforms` is a list of functions laid over the wild ground, in the order in which they are written. `cover` holds lists for bare rock, dryness, cold and salt.
- Each function is a `twin(name, measure, wgsl)`: `measure` for walking, `wgsl` for drawing. A form only one planet has lives beside that planet's recipe, and no other planet loads it.
- `openings` lists places where the ground is not drawn, because something else is shown through it. `isOpenAt` asks the same for walking. `stripes` and `hasGardens` are paint that only some planets have.
- `mechanics` says how strongly the planet pulls at its ground; its mass follows from that. `planetGround` hands the pull at every place, sea level and size to whatever moves.

`buildPlanet(seed, recipe)` grows the planet, and every pass and shader takes a `PlanetPlan` (`{ recipe, seed }`). To make a new planet, write its recipe and give it to `buildPlanet`; `tests/support/strange-planet.ts` is a small whole one.

A planet with more than `GROUND_TILES.wholeUpTo` chunks along a face (a power of two) is too large to keep whole. It is drawn in tiles that are fine near the eyes and broad far away (`src/engine/world/ground-tiles.ts`), and `src/engine/gpu/ground-bake.ts` bakes only the tiles that are new. Nothing else changes: shaders still ask `terrainHeight` and the being still walks on `surfaceRadius`. `world.onto(plan, texels)` in the renderer makes the ground of a second planet and shares everything else with the first.

What plants share stands apart from any planet: `plantMotionWgsl(gait)` (wind, and stepping aside for the being), `makesRoomWgsl(look)` (leaves that open between the eyes and the being), and `createSpacing()` (no plant or tree stands in another).

`clouds` in a recipe gives a planet towering clouds in place of the thin layer; without it nothing changes. `src/engine/world/cloudscape.ts` holds two to start from, `SUNSET_TOWERS` (heaps with open sky between them) and `SEA_OF_CLOUDS` (a closed deck with towers, to be seen from above), and builds them from balls that carry smaller balls. How deep every spot lies in a cloud is measured once, into one volume around the planet; the graphics card keeps beside it how much sun and sky arrive there, renewed over `CLOUD_RENEWAL.pictures` pictures, so the walk along the view reads its light instead of marching to the sun at every step. `CLOUDSCAPE_LOOK` in `src/engine/gpu/shaders/cloudscape.wgsl.ts` holds the look; the shaded sides take their colours from the sky. `npm run preview:clouds` builds a page with only sky, clouds and water, and `npm run shot:clouds -- <folder>` photographs it.

The giants of Voluna's jungle have an engine of their own. `src/engine/world/roots/jungle-trees.ts` plans each kind and form (height, girth, chaos of the trunk, buttresses, limbs) and the feet are stopped by that same plan; `src/engine/mesh/roots/tree-trunk.ts`, `tree-limbs.ts` and `tree-dress.ts` grow the wood, the crown and everything that lives on it, in three details. The bark and moss are in `src/engine/gpu/shaders/jungle-bark.wgsl.ts`, and the light and greens that leaves and lawn share are in `jungle-light.wgsl.ts`. `npm run shot:jungle -- <folder> <views>` photographs the trees on a small stage of their own in seconds.

Every biome declares its rules before anything is placed (`BiomeRules` in `src/engine/world/placement-rules.ts`, under `biomes` in the recipe): which biomes it `borders`, and for each element its `room`, the ground that `suits` it, what it `touches`, what it `keepsFrom` and which host it `needs`. `sowBiome` places by them, `problemsOf` names rules that contradict each other, and `collisionsIn` names whatever collides, also when other code placed it. A new biome gets a test with the last two, like `tests/placement-rules.test.ts`.

- `npm run verify:same -- <commit> --gpu` proves that a change left the first planet alone: its ground, cover, movement and shaders against that commit.
- `npm run verify:planet -- <folder>` stands on a planet eleven times as wide, compares the ground drawn with the ground walked on, and keeps pictures of it.
- `tests/any-planet.test.ts` grows a planet unlike the first, and fails when one more engine file leans on the first planet's numbers. `tests/support/first-planet-only.ts` lists those that still do; it may only shrink.

## Words on the screen

Orbitron (`--signs`) sets the short signs that lie over the world, and Lexend (`--reads`) sets everything that is read: hints, lessons, the menu and the laboratory. `scripts/page-look.mjs` writes both into every page. Letters have no shadow and no container: every word and picture lies straight on the world, and a sign over the open world carries `data-sign`. No button opens the menu: Esc does, or a tap on the hour, and a tap on the clock closes it. `tests/words-on-screen.test.ts` holds all of this.

Everything a person reads is in Interlingua. `tests/interlingua.test.ts` lets the page, the lesson, the laboratory and the notes on the elements use only the words in `tests/interlingua-words.txt`; look a new word up in an Interlingua dictionary before adding it. Molecule names are kept in English, the language of the naming rules and of the sources, and `src/engine/matter/naming/interlingua.ts` turns each one when it is shown. Trade names stay as they are.

## The loading story

While the page arrives, and before any script has run, the whole story of this world is told on the pale ground, one fact to a line and without a name. A line that has been told stays, and rises, smaller and fainter the farther it goes, to make room for the next. Each letter appears as its Yarndings sign and flickers into Orbitron. It is markup and style alone, written by `scripts/loading-story.mjs` while the page is built.

- The lines stand in `src/engine/world/script/loading-lines.ts`: small letters only, at most 26 to a line, so that a line fits a phone.
- `scripts/flicker.mjs` holds the rhythm. Equal letters of a line share a score and turn together, and letters already taught turn later. Every run of the build writes the same flicker, from a seed.
- The letters flicker by opacity alone, in single steps and with one animation to a part, so they do not wait for the script.
- The story can be scrolled at any time, without script. Its page grows by one line as each begins, and the scrolling is snapped to a mark at its foot, so the reader is carried along. A line becomes a place to stop once it has risen, so whoever scrolls back stays there. A view timeline makes the line in the middle whole, and `scripts/receding.mjs` lets the others slide away as if over a sphere: size, opacity and the room between lines shrink together, fast at first and ever slower, so lines never touch.
- `givesWayToRoom` lets the story go as soon as the white room, the being and the world behind it are ready, however much of it has been told. Whoever comes back to a life already begun never sees the white room: the story goes on until their own world is drawn, and `npm run verify:coming-back running` holds that.
- `tests/loading-story.test.ts` and `npm run verify:story` hold all of this, and compare every sign with the font.

## How long the world takes to load

`npm run profile:loading` opens the built page as a visitor does and says where the wait goes: when each part of the world was ready, how long the page itself worked on each, how long the graphics card took over every program, and every moment the page stood still. The page leaves a mark for each part (`performance.mark`, all beginning with `ainaion`), so the same times show in the browser's own performance panel. On a Mac it measures the real graphics card; run it twice in a row to see what the browser kept from the first time.

- The longest wait is the graphics card compiling its programs. `shaderOf` in `src/engine/gpu/late-pipeline.ts` hands the card each shader text once, however many passes ask for it, and lint refuses `createShaderModule` anywhere else.
- The thread that works out the caves starts before anything else is built, since it needs nothing from the world.
- `tests/loading-profile.test.ts` holds both, and how the profile names a freeze.

## Menu pictures

Every entry of the menu is a tile without a border that holds a slowly turning picture in white fine lines, with its name under it. The pictures are low-poly versions of the world's own meshes, drawn up while the page is built, so they always match the world.

- To add an entry, write `<button data-place="lake">Lake</button>` inside `.entries` in `src/app/index.html`, and add a recipe called `lake` to the same group in `scripts/lines/pictures.ts`. The canvas, its size and its place in the grid come by themselves.
- A recipe is `() => picture(form, { seconds, sways, beat, pitch })`. Build the form from `beings.ts` (figure, giants, whale), `things.ts` (ships, trees, furniture, stones) and `lands.ts` (ground, sea, sun, moon), or from any mesh with `lowPoly`.
- An entry without a picture fails `typecheck`, `test` and `verify:menu`. `verify:pictures` fails when a picture stands still, jumps, leaves its place, is not white or is too dear to draw. `verify:menu` measures what is drawn and fails when a picture or a name does not lie in the middle of its tile.
- `npm run pictures -- out.png 4` draws all of them on one sheet; `npm run shot:menu -- folder` photographs the menu over the living world.
- Another page uses its own table with `bindPictures(root, groups, isCalm, signal)` and `bindGrids(root, signal)`, and calls `renew()` after it writes its entries anew. `lineModel(name, form)` in `src/app/pictures/line-form.ts` makes a picture from any points, faces and lines while the page runs; `ballsAndEdges(balls, edges)` makes the form of a molecule or a graph.

## Places, planets and the ways of the T menu

The menu has one page of places. Its switch turns it between the planets in `src/app/planets.ts`, and it opens on the planet the being is on.

- To add a place to a planet, put its button inside the slide or the `.entries` that carries `data-planet="terra"` or `data-planet="voluna"` in `src/app/index.html`. A slide with `data-planet` is there only while the menu shows that planet; `showPlanet` in `planet-switch.ts` is the only code that hides and shows them.
- T opens one gallery with the places the being has visited on every planet, and its latest portals at the end. `src/app/ways.ts` notices a visit; `FOUND_LANDS` holds the planet of each kind of place and how near counts as a visit. Visits are kept with the life.
- The gallery sways sideways by finger, mouse, wheel and arrow keys, and what rests in the middle is chosen. `bindSway` in `src/app/sway.ts` does it for any row of tiles.
- A new way on Voluna needs its outlook in `src/app/voluna-outlooks.ts`; without one the types refuse it, and a name the recipe has lost is an error. `npm run verify:ways-lead` asks the real page for the outlook of every way on both planets, and visits those of Voluna.
- The landmarks of Voluna (its bridges, falls, springs, rivers, estuary, woods, thickets and peaks) are written down nowhere: `voluna-landmarks.ts` finds them in the world itself. A new bridge or river joins its tile on its own, and choosing a tile again leads to the next of its kind. A kind the world no longer holds loses its tile. They are looked for in short steps on the workbench while the world loads, as the rivers and paths are laid before them (`layPatiently`), and `tests/voluna-landmarks.test.ts` fails when a step grows long. A new kind needs its name in `VOLUNA_LANDMARKS`, and the types then ask for its finder, its picture, its reach and its tile's name.
- The caves and Voluna are still being worked out while one already plays. `src/app/far-lands.ts` alone says when they are ready, to stand on and to be drawn. A door into them is there only from then on, and a place chosen before that is gone to by itself once it is ready; until then the being stays where it is and the menu says so. A new place there needs its lands in `landsBefore`; `tests/far-lands.test.ts` fails without them.
- `tests/portal-making.test.ts` and `tests/menu.test.ts` hold these rules, and `npm run verify:menu` measures both planets at every size.

## Staff glider

A staff stands on the last canyon of the bridge route, at `survey.timber.lastCanyon`. G takes it, opens it, and later opens and folds it anywhere; J moves it between the back and the hand. Run off any edge with the wing open and it flies: A and D bank, W dives, S pulls up, Space flares. Forward held from the run does not count as a dive until it is let go once.

- `world/glider.ts` holds its size, its fans and pleats, and the order in which they open. `mesh/glider-mesh.ts` turns that into triangles, `gpu/shaders/glider.wgsl.ts` paints the silk and lets it billow.
- `physics/glider-flight.ts` is the flight model: lift, drag, stall, bank and the flare near the ground. `physics/gliding.ts` holds the staff itself. One number, `carried`, runs from 0 on the back through 1 in the hand to 2 open overhead, so stowing is drawing run backwards.
- `body/arm-joints.ts` tells an arm by its seven joint turns and holds `ARM_RANGE`, how far each goes in a person. `reachedArm` searches only inside that range. Joint points alone cannot show a wrung wrist, so test arms with `armExcess`, not `worstExcess`.
- `anim/holding.ts` moves an arm from hanging free to a hold, and from one hold to the next, joint by joint. `GLIDER_ARMS` in `physics/gliding.ts` holds the poses it passes through. With one hand on the staff, the staff follows the hand; between the hand and overhead it makes half a spin in the open hand, so the wrist never has to.
- The wings' shadow is worked out exactly from their three fans in `casters.wgsl.ts`. Keep it free of loops: a loop over the outline cost every frame 1.4 ms, even with the wing shut.
- Tests: `tests/glider-pickup`, `glider-flying`, `glider-landing`, `glider-stowing`, and `glider-joints`, which watches every joint through all of it. `arm-joints` tests the ranges and the search.

## Free fall

Choose "Cadita" in the menu to begin 6 200 m over Voluna, about three minutes from the ground. Any long enough drop into open air begins the same fall. With no key held the body lies on the air and falls as it must. W dives and glides forward, S leans back, A and D turn, C makes an arrow of the body. Space performs (with S a back flip, with A or D a roll), and Shift with Space the twisted moves; what is held longer turns again. Later moves open as earlier ones are done clean. The fall ends in one of the landings of `physics/landing.ts`: on the feet by itself, and in a dive roll for whoever still holds W. Y shows the last fall again from other places, as often as wanted.

- `gravity/pull.ts` pulls and `world/air.ts` says how dense the air is at a height. `physics/body-drag.ts` asks the air at every limb, so speed, turning and drift come from the shape of the body: 55 m/s flat and 91 m/s head first. No speed is written down.
- `anim/falling-shapes.ts` holds the shapes, `physics/air-moves.ts` the moves and what opens them, and `physics/falling.ts` alone decides when a fall begins, when moves are open and when the body makes ready for the ground.
- `life/air-past.ts` draws the air: motes part round the body, and ribbons leave the hands and feet.
- `app/fall-tape.ts` records what was shown, and `app/fall-replay.ts` plays it and places the camera.
- Tests: `tests/falling`, `fall-replay`, `air-past`. `node scripts/shoot-fall.mjs` photographs a whole fall in the real page.

## Land of stone roots

A rift in the foot of a cliff leads into a hollowed highland that floats in mist. It hangs in a space of its own above the rift, as the caves do, and at the end of the hall in its deep a pass leads into the caves. That pass is the only way in on foot: nothing on the land opens into them.

- `world/roots/root-plan.ts` lays the great roots of the rift as `spans`: smooth round lines of one girth that leave one wall, cross the gorge on a soft curve and enter the other. `root-shape.ts` melts them into one another where they cross.
- `world/roots/root-plan.ts` lays the broad roots one walks on, the deep and its hall. `rift.ts` is the torn opening, one formula for both of its sides.
- `world/roots/mycelium.ts` weaves the net the rift is made of. Giant strands set out from the old paths and are never too steep to walk, so they are paths too. Thin hyphae fill the gorge between them, and loose ends fuse. `MYCELIUM` holds how dense, how thick and how steep it grows.
- `world/roots/hollow.ts` holds rooms inside thin roots. `hollowBeside(root, { from, to, side, radius, tall })` gives a room with a way in at one share of the root and a way out at another; put it in `hollows` of the plan. The plan has none yet.
- `world/roots/great-cave.ts` is the great cave under the deep, after Han Son Dong. The roots of the tree tore the earth open there: a vine swirls down through the wide hole, gently enough to walk on, and the passage goes on under two toothed arches and a second, narrower hole to the mouth of the old caves. `GREAT_CAVE.passage` is the list of stations it runs through and everything else hangs on it. `gpu/shaders/great-cave.wgsl.ts` is its light: day only through the two holes, thickening in the mist. Its walls are painted as the first cave is.
- `world/roots/far-cave.ts` is the cave world on the far side of the great cave, away from the old caves: a river hall, the hall of the tree of light, a hall with a mountain in it, a long gallery, and a climb that comes out through a doline in the forest, never in the salt flat. `FAR_CAVE` lists the stations of the way, the halls and the mountain; `DOLINE` is the way out with its ledge, `CHIMNEY` the shaft that lets the day down on the temple, and `STONE_BOAT` the keel that hangs from the ceiling over the river. All of them are carvers in `rift-additions.ts`, so they melt into the one density of the world.
- `world/roots/cave-rivers.ts` directs the rivers under the plateau. It says where the roof drips and in which still water a river ends, and the one river simulator of `world/rivers` finds the way. The lake round the tree of light lies at one level, shallow enough to wade. `far-zone.ts` says what counts as far cave, for the light, the haze and the sounds. `far-sight.ts` says what the rock hides, so the halls cost nothing from outside and the outside costs nothing in them.
- `world/roots/light-tree.ts` grows the tree of light with its crystals and lotuses, `far-temple.ts` and `mesh/roots/far-temple-stones.ts` the small temple, carved with the mason's tools of `carved-stone.ts` and painted by `gpu/shaders/far-temple.wgsl.ts`, and `far-sparks.ts` sows the embers, the blue butterflies and the glowworms, which are dots under the ceiling and never threads. `gpu/shaders/far-cave.wgsl.ts` is the one light of all of it: `deepLit` chooses between it and the light of the great cave, and stone, grass, flowers, water and mist all ask that one function.
- `world/roots/chord.ts` is the straight tunnel through the planetoid, from the foot of the mountain hall to a wood on another side of the ball. It passes beside the middle, never through it. It knows its own metres (`aside`, `over`, `along`), its floor, where that floor is slick and how fast one may go there. `chord-mouth.ts` joins it to the land: a carver at the hall, and at the far wood a level clearing with a `shaft`, a hole in the land that stays open from every height. `physics/sliding.ts` does the ride: on slick ground nothing rubs, so the pull of the planetoid alone carries whoever walks in down to the deepest spot and up the far side, and the ends brake.
- `gpu/chord-drawer.ts` and `gpu/shaders/chord.wgsl.ts` draw it. Its rings are laid anew round the eye before every picture, fine by the eye and coarse afar, and the wall is made in the vertex program, so five kilometres cost about as much as one bush. Tests: `tests/chord` rides it both ways.
- `npm run shot:roots -- folder far0,far2,far5` takes pictures of the way, `far0` to `far11` from the gate to the doline, and `chord0` to `chord8` from the hall through the straight tunnel to the wood. Tests: `tests/far-cave` walks the whole way and looks for walls without a skin, `tests/out-of-sight` checks what is hidden, and `tests/shader-names` refuses a shader variable that hides an input of its own function.
- The first cave is carved out of the wall of the rift, so the two are one surface. `world/cave/cave-mouth.ts` is its arch and says over how many metres the wall is drawn in to it. `mouth` of `ROOT_MESH` skins that place as finely as the caves and corner to corner with them. `gpu/shaders/cave-wall.wgsl.ts` is the one paint of both sides. The rift is not measured in true metres at that depth, so whatever has to fit there goes through `world/roots/pass-metres.ts`. `tests/cave-seam.test.ts` looks through the door from both sides and allows no slit.
- The stream on the floor of the rift is one more course in `world/roots/cave-rivers.ts`: water seeps from the walls, gathers and rests in the pool where the way down ends. `world/rivers/water-course.ts` holds any such water in a cave, `mesh/river-mesh.ts` makes its smooth surface, `gpu/stream-drawer.ts` draws it, and `gpu/shaders/river-water.wgsl.ts` holds what it shares with the rivers under the sky.
- Boats float by `physics/floating.ts`, which asks the water how high it stands and how it runs. `world/river-moorings.ts` lays them on the shores. A boat rests until somebody pushes it, and then the current takes it.
- `world/roots/wall-villages.ts` says where the villages in the walls are and what a window may be cut into. `mesh/roots/wall-windows.ts` finds the spots on the skin itself.
- `gpu/stone-shade.ts` casts the walls, roots and arches under the rim into the shade pictures the trees share, so the shafts of sun in the haze are real.
- `mesh/roots/root-load.ts` bakes the skin, its light and its grass in a thread of its own, only when the being comes within `RIFT.awakens` metres or picks the rift in the menu.
- `world/roots/root-ground.ts` reads the ground from the very triangles that are drawn. Storeys lie over one another, so every question says how high the one who asks stands. `physics/highland.ts` turns that into ground, roofs, sight and the slow fall through the mist.
- `gpu/roots-pass.ts` and `shaders/roots.wgsl.ts` draw it in place of the land, never beside it. `ROOTS_LOOK` holds the colours, the mist and the grass.
- `npm run verify:roots -- folder` walks through the rift and the pass both ways; `npm run shot:roots -- folder entry,way30,hall` takes pictures. Tests: `tests/roots`, `tests/highland`, `tests/hollow`.

## Rivers, rifts, paths and bridges

- A river springs from the highest free ground of its country, and ants look for its way to the sea or into another river (`world/rivers/ants.ts`). The way is found once per seed and kept. `river-net.ts` lets it swing, gives it width, depth and speed from the water it carries, and turns every steep drop into a leap: a waterfall with a pool under it is a result, never a thing somebody places. The drawing follows Peytavie and others (2019), Leopold and Maddock (1953) and Vlachos (2010).
- `world/slopes-land.ts` holds the mountains and the faults. A fault is an ordinary slope where it lifts little and a cliff where it lifts much; `world/rifts-land.ts` pulls the same kind of break open.
- Paths do not use the ants. A walker chases one point after another, each a little further round, until it meets its own trail and bites its tail (`world/trails/trail-loops.ts`). Where the wood opens near a point, the point moves into that clearing (`world/clearings.ts`), so a path leads from one clearing to the next.
- Where a path meets water or a rift it goes straight across, and a bridge is laid. `BRIDGE_LEVELS` picks it by the width of the gap: planks, rails, a timber arch, stone with towers, and a fortress over the great rift. The wooden ones are built out of the same pieces as the works of the first planet.
- A bridge of stone is one list of parts (`world/bridges/masonry-plan.ts`): piers with cutwaters, wedges, refuges, turrets, merlons, hollow towers with their stairs. The picture (`mesh/bridges/masonry-mesh.ts`) and the feet (`world/bridges/bridge-ground.ts`) read that same list, so a new part is solid the moment it is drawn. The parts are sorted once into cells of 2 m, and a body asks only the cell it is over, as Minecraft does with its blocks.
- `gpu/shaders/stone-bake.wgsl.ts` works the faces of the stones once, `masonry.wgsl.ts` layers them, and `bridge-light.wgsl.ts` follows the sun, and at midnight the glow of the country, through the windows of the towers and between the arches. `node scripts/shoot-roots.mjs <folder> bridge0,bridge1` shows them in the world, from `bridge0` to `bridge9`.
- All of it is found on whatever relief the recipe has before it, so another relief gives other rivers. `tests/rivers.test.ts` says whether they still hold, and `npm run verify:ways -- <folder>` photographs them.
- `world/material-borders.ts` is the one table for the thin edge of another colour between two materials, for every planet.

## Hyperdrive

- `world/relativity.ts` is the physics: where light comes from at speed (aberration), how its waves shift (Doppler) and Planck's law for its colour and brightness. `EYES` squeezes that range into a screen and is the place to change how bright, dim or red it gets. `verify:gpu` holds the shader to it.
- `world/hyperdrive.ts` turns the ship's speed into the bend. `HYPERDRIVE.lightShare` is the share of light speed shown at full speed.
- `gpu/hyperdrive-pass.ts` draws it over the finished picture, and nothing at all in plain flight. `HYPERDRIVE_LOOK` in its shader holds the threads, the gas and how far things are drawn out.
- `app/glance.ts` lets the pilot look round in hyperdrive: drag, or hold C to look back.
- `app/point-of-view.ts` is the view through the being's eyes: a drag turns it all the way around, and from the sky to the feet.
- The being's body fades from its own sight on the way into first person. That is `ownBodyShown` in the FrameView of the one who looks, never part of the simulation, so anyone else still sees the whole body, and its shadow stays. `POINT_OF_VIEW.bodyFades` says when, and `node scripts/shoot-own-body.mjs <folder> <place>` photographs it.
- A page with `data-opens="hyperdrive"` on its body starts in the ship and leaps by itself.

## Music

- `engine/music/songs.ts` is the place to change the music. Each place, creature, cave climate and stage of the ship is one song: its notes, its two harmonies, its tempo, its instrument, and for each of the four sections of a theme the finest grid (up to 64), the ornaments and where the vibrato falls.
- Each song `feels` one emotion. `engine/music/emotions.ts` says what an emotion does: the shape of the melodies, how long a phrase waits before it comes home, how far the tempo breathes, the notes between the keys, the slides, the drift from a played instrument into grains, the slow shadow of the theme and the line that never arrives.
- Each song `sings` in a raga. `flow.ts` solves a small Navier-Stokes fluid once for each theme, `singer.ts` turns the path of a singer drifting in it into a line of that raga (`raga.ts`), and `app/audio/music/singing.ts` simulates the voice.
- A bar has 64 ticks. A phrase is one bar played four times, four of those make a theme and four themes make a round.
- `phrases.ts` writes the melodies, `score.ts` lays out one bar for all voices and `conductor.ts` carries one song into the next as a polyrhythm. They are pure and replay the same.
- `app/moments.ts` lists the moments that matter. Brass and full deep bass sound only in them.
- `app/listening.ts` decides which song the world asks for, how fast it goes, and where music or world fall silent. `app/audio/music` plays it. Only high voices go to the echo.
- Only the ship and the white giant may have drums. Everywhere else the type forbids them.
- His breathing makes no sound. Its rhythm and depth reach the music as tiredness.
- `engine/music/old-pieces.ts` lists the pieces that take the place of the song somewhere, with how loud each is and how it is pressed. In the caves, in the rift and in the grasslands of Voluna those are O's own songs, and `app/own-songs.ts` says where the last two reach; `npm run press:song -- <caves|prairie|rift> <recording>` puts another recording in the place of one.
- `npm run listen:music -- <folder> [names]` records every song and eight journeys to WAV files.
- Tests: `tests/music`, `tests/singing` and `tests/listening`.

## Cave writing and the floating book

- Everything written in the caves is in Interlingua, in two letterings that `world/script/lettering.ts` holds side by side. `KNITTED` is Yarndings 20, a free font of knitted patterns (`assets/yarndings`, SIL Open Font License), for the walls and for a sign that fills a page. `WOVEN` is the alphabet of `world/script/alphabet.ts`, for the text of the book.
- `npm run knit` reads the signs of Yarndings into `world/script/yarndings.ts`. Only its small letters are used, because several capitals are crosses. The page itself never loads the font.
- How a page is drawn: `pagesOf` lays the text out in metres on a flat page, and `pageText` turns it into triangles that carry a place on the page from 0 to 1 (across from the left edge, up from the foot) and a place in the one picture of signs (`mesh/script/sign-atlas.ts`). The paper is bent once, on the processor, by `world/cave/page-bend.ts`: every sheet is a chain of straight pieces between `PAGE_KNOTS`, the mesh and the text are cut at the same knots, and the shader, the fingers and the tests all read that one chain. So ink never sinks into its page and a finger never leaves it.
- Pages in flight keep a hair of air between them and are painted from the lowest up, each followed by its own text (`gpu/book-drawer.ts`). `tests/book-pages` fails if two sheets touch or cross.
- `world/script/dome-text.ts` holds the long text round the walls of the yellow dome. `world/cave/dome-writing.ts` shares it out over two rings.
- The pink cave is one great dome, 42 m in radius and 46 m high, whose walls are packed with the whole story of the world. `world/script/story-text.ts` gathers it: what the loading screen tells, every loose text, the story of the civilization and every chapter of the diary, so a new chapter of the book reaches the walls by itself. `world/cave/story-writing.ts` cuts the wall into panels like the segments of an orange, leaves the doors free, finds the largest letter with which everything fits and fills every line from edge to edge; round the crown go the five `RING_MESSAGES` in the largest letters. When the letters grow too small, `tests/story-writing` fails: enlarge the dome in `CHAMBERS`.
- `world/cave/dome-wall.ts` is the round wall that both domes are written on, and `mesh/cave/smooth-wall.ts` lays a sign on smooth rock with two triangles.
- `world/script/book-text.ts` holds the text of the book: first the thoughts it always held, then the story of the civilization before it in `world/script/civilisation-text.ts`, then the diary of the whole world in `world/script/diary-text.ts`, from the first grass to the torn earth. The book floats at the far end of the gallery's farthest hall, and the Wendigo rises when one comes to it. Changing the words is enough: `world/cave/cave-writing.ts` and `world/cave/cave-book.ts` lay them out again.
- `life/floating-book.ts` is how the book behaves. It wakes when someone comes near, returns to the last page read and turns one by itself every `BOOK_WAYS` seconds.
- `gpu/script-drawer.ts` draws both, and only in the caves where they can be seen.
- `npm run shot:caves -- <folder> words0,book0,leaf5,shut3` takes pictures of them.
- Tests: `tests/cave-script`, `tests/story-writing`, `tests/dome-writing`, `tests/floating-book` and `tests/book-pages`.

## Clues

- Short loose texts tell what happened before anyone woke here. `world/script/clue-messages.ts` holds them all, and `tests/clue-messages.txt` holds the same texts as they were approved; the test fails when the two differ.
- Nothing in the world counts them, lists them, numbers them or says that the story is found. Keep it that way.
- All of them are on the walls of the pink cave, together with the rest of the story. No stone tablets stand on the land. `tests/story-writing` fails when a clue is missing from the walls.
- `world/clues/clue-walls.ts` holds the clues that are also written elsewhere: on the broad stone root, on three white walls of the gallery and on the plates of the great ship. One of the ship's comes out only once the ship has risen. The one on the rock of the giant hallway is written by `world/cave/cave-writing.ts`.
- To add a clue: its words in `clue-messages.ts` and `clue-messages.txt`.

## The loose pages of the book

- The book holds only its first and its last chapter. Each of the others is a page that hovers at the place its story belongs to, on either planet. `R` takes a page in reach. Without the book the gathered pages open in the hands like the book, but show only the knitted signs. The book binds them when it is taken, opens at the newest, and the signs turn into words before the reader's eyes. A page gathered later goes straight into the book and turns there.
- A chapter is known by the sign it opens with, so no two may share one. `BOUND_CHAPTERS` in `world/script/book-text.ts` never left the book. A new chapter also needs a place in `PAGE_PLACES` (`app/page-places.ts`).
- `physics/page-gathering.ts` moves the pages, and `PAGE_GATHERING` holds its measures. A page is a light body on a spring that gives way to whoever walks into it. `world/clues/page-spot.ts` lays it on free, level, dry ground, or not at all.
- `gpu/held-book-pass.ts` draws the pages with the drawer of the held book, at most `HELD_SEEN.most` books and pages at once.
- Nothing says how many pages there are: the book shows no gap for a missing one.
- `npm run shot:pages -- <folder> <names>` plays it with a real keyboard and takes pictures. Tests: `tests/loose-pages` and `tests/book-pages`.

## The magic book in the hands

- Near the floating book, `R` takes it. It shuts, shrinks and comes to the right hand, and stays there while the being walks or runs with nothing held down. `R` opens and shuts it, the arrow keys turn its pages, and `K` hangs it at the hip or takes it back in the hand. On a gamepad the right arm of the cross takes, opens and shuts it. The sign on the screen can be clicked instead.
- `body/book-grip.ts` closes the fingers on a book or a page until their flesh touches it. `body/arm-joints.ts` then finds arm joints within `ARM_RANGE` that bring the hand there (`laidArm`).
- `physics/book-in-hands.ts` says where the book lies in the hands and the hands on the book, `physics/page-turning.ts` when each thing happens in a turned page, and `physics/book-carrying.ts` which of it is happening now. A swim, a climb, a boat or the wings stow the book, and a run shuts it.
- The being's own right is the side the rig calls `L`, because it faces along +z. `CARRYING_SIDE` is the one place that says so.
- `gpu/book-shelf.ts` holds the mesh, the text and the signs once for both books. `gpu/floating-book-drawer.ts` draws the one in the cave, `gpu/held-book-pass.ts` the one in the hands, anywhere in the world.
- `app/book-play.ts` brings the eye to the open page. A drag looks round it and the wheel comes closer.
- `npm run shot:book -- <folder> carried,opened,turned` plays it all with a real keyboard and takes pictures. It fails if the book is not where the keys should have brought it.
- Tests: `tests/book-carrying` measures the fingers against the edge of the page, the joints against what a person can do, and the book against the body.

## Hands on walls

- `physics/touching.ts` is the one owner of every hand on a surface. Sources only wish: `physics/fending.ts` puts hands out before he strikes a wall, `physics/brushing.ts` strokes a wall he walks along. A new way to touch is a new source and a line in `PURPOSES`, whose order says who goes first.
- `physics/surface.ts` feels for surfaces in any direction, so the same wishes serve a body that floats. A ground with storeys says what is solid through `Ground.isSolid`. `physics/nearness.ts` asks first whether anything is near, so open land costs next to nothing.
- `body/finger-rest.ts` folds each finger until its flesh meets the stone. `swungToward` in `anim/holding.ts` limits how fast an arm turns and how fast that may change.
- `physics/yielding.ts` turns and bends the body through tight places, and keeps the line he walks on at `CLEAR_WAY.radius` from a wall, where the lens of the camera has room. `camera/occluder.ts` keeps the camera off a wall without a jump.
- Hands know nothing of kinds of walls. `tests/touching-any-wall` holds shapes and `tests/touching-real-solids` the solids of the world; add each new kind there.
- Tests: also `tests/touching`, `tests/touching-in-caves`, `tests/yielding`, `tests/surface` and `tests/against-walls`. `npm run shot:walls -- <folder>` takes pictures at a cave wall and at the temple wall.

## Gravity

There is one law of gravity, in `src/engine/gravity/pull.ts`, for every planet and for space. A body is a `Mass`: a place, a radius and kilograms.

- Outside a body the pull weakens with the square of the distance. Inside, it fades evenly towards the centre, so one jumps higher the deeper one stands. `AT_THE_CORE.lightest` is the least the being ever weighs, a tenth of its weight on the ground, so every jump ends.
- `src/engine/world/masses.ts` holds the bodies: `planetMass(recipe)`, the moon as dense as its planet, and Saturn as heavy as its planet's orbit asks. A new body in space needs one more `Mass` in `massesAround`.
- Whatever falls at a place asks `gravityOf(ground, position)`. A ground that hangs in a space of its own, as the caves do, gives the pull of the depth it stands for in `pullAt`. A tunnel through a planet needs nothing: the pull follows the distance from the centre.
- `pullInSpace(planet, at, seconds)` is the pull as an arrow for anything that flies in space. The great ship feels it once it is far enough out that its engines no longer carry its weight.
- Falls of water, waves and cloth that are only looked at take `GRAVITY`, the pull on the ground.
- The lint rule `ainaion/one-gravity` refuses a pull written by hand. `tests/gravity.test.ts` holds the law, the caves, the core and space.

## Classroom

The menu's Classroom opens a lesson in the world, in the order of Susan Fowler's guide to learning physics. The learner's number is the experiment: what they type is what happens, and the card only says what the world showed.

- `src/app/classroom/first-lesson.ts` holds the questions. To add one, add an entry to `QUESTIONS` and a step to `#lesson` in the page; `tests/classroom.test.ts` then demands that it can be answered from the numbers on its own card.
- `src/engine/physics/thrown-stone.ts` moves the stone. It falls by the same law as everything else (see Gravity).
- `src/engine/gpu/trace-pass.ts` draws paths and lights in the world, for any lesson.
- `npm run verify:classroom` takes the lesson with a real keyboard and mouse, and checks that the card fits phones.

## Layout

```
src/engine/world    hex grid, voxel columns, chunks, noise, footprint shape, sky path, WGSL twin
src/engine/mesh     hexel mesher (world -> packed vertex bytes)
src/engine/anim     procedural walk cycle (pure pose math)
src/engine/camera   camera profiles, state stack, rig with collision, shake (pure math)
src/engine/physics  walker on the voxel planet, footprints, simulation
src/engine/gpu      the only code that touches WebGPU: passes, shaders, cloud noise bake
src/engine/music    the composer: songs, phrases, score and conductor (pure)
src/engine/clock    fixed 60 Hz step loop and stopwatch (the only places time is read)
src/engine/rng      seeded RNG (the only randomness)
src/engine/math     vectors and matrices
src/app             input, follow camera, page shell
tests               node:test property tests
verify              in-browser checks (CPU vs GPU noise and surface agreement)
lint                local ESLint rules
```

## Guardrails (deterministic, not prose)

- `ainaion/no-comments`: comments are banned. Fix the root cause instead.
- `no-restricted-properties`: no `Math.random`, `Date.now` or `performance.now` outside clock and rng, and no `navigator.gpu` outside `engine/gpu`.
- `no-restricted-globals`: no `setTimeout` or `setInterval`.
- `no-restricted-imports` enforces folder boundaries:
  - world imports only math.
  - mesh imports only world and math.
  - physics never imports gpu or mesh.
  - gpu never imports physics or app.
- The GPU struct layout is generated from one TypeScript schema (`gpu/struct-layout.ts`).
- Planet and terrain constants live once in `world/terrain-params.ts` and are injected into WGSL.
- Tests check that:
  - the cell count is 10F²+2 with exactly 12 pentagons;
  - neighbour links are mutual and the nearest-cell walk is exact;
  - chunks cover every cell once;
  - every triangle winds with its normal;
  - walls block the walker, ledges are climbed and cliffs are fallen from;
  - the walker never sinks below the ground;
  - runs replay deterministically;
  - footprints conserve sand.
- `verify:gpu` checks that the WGSL noise and surface twin match the CPU within 1e-4.
- `dreams.md` lists past mistakes with the solution and the check for each: read it before starting, and add to it when finishing. `tests/dreams.test.ts` holds that every check it names exists.

## Commands

```
npm install
npm run check                          # typecheck, lint, tests, build, CPU vs GPU agreement
npm run shot -- out.png 20 1.4 0       # deterministic frame: seconds walked, zoom, orbit
```

`dist/index.html` is the single-file page.
