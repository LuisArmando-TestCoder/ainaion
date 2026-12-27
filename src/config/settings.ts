/** @central Every tunable table of the project, grouped by what it shapes. A table stays defined beside the code that uses it and is listed here, so there is one place to find, read and compare every setting. tests/settings.test.ts fails when an exported table is missing from this registry. */
import { JOINT_SPRINGS, LEG_SPRING, SPRING_CUSHION } from '../engine/anim/joint-springs.ts';
import { CABIN } from '../app/ship-cabin.ts';
import { SHIP_BOARDING } from '../app/ship-boarding.ts';
import { INTO_THE_SHIP } from '../app/ship-passage.ts';
import { ABOARD } from '../app/ship-walk.ts';
import { INTERIOR_LOOK } from '../engine/gpu/shaders/ship-interior.wgsl.ts';
import { GROUND_TILES } from '../engine/world/ground-tiles.ts';
import { DECK } from '../engine/world/ship-deck.ts';
import { INTERIOR_PAINTS, PASSAGE } from '../engine/world/ship-interior.ts';
import { SHIP_OPENED } from '../engine/world/great-ship.ts';
import { BAT_ECHO, BAT_VOICE } from '../app/audio/bat-voice.ts';
import { CAVE_ECHO, CAVE_VOICE } from '../app/audio/cave-voice.ts';
import { HALL_ECHO } from '../app/audio/enclosed-echo.ts';
import { BAT_PLAY } from '../app/caves/bat-play.ts';
import { CAVE_PLAY } from '../app/caves/cave-play.ts';
import { CAVE_MIRROR } from '../engine/gpu/cave-mirror.ts';
import { CAVES_SEEN } from '../engine/gpu/cave-pass.ts';
import { MOUTH_SEEN } from '../engine/gpu/cave-mouth-pass.ts';
import { WORK_PICTURE } from '../engine/gpu/gallery-works.ts';
import { BAT_LOOK } from '../engine/gpu/shaders/bat.wgsl.ts';
import { CAVE_AIR, FALLING_DROP, POOL_RINGS, ROOT_MIST, WATER_FILM } from '../engine/gpu/shaders/cave-air.wgsl.ts';
import { CAVE_LIGHT } from '../engine/gpu/shaders/cave-common.wgsl.ts';
import { GROWTH_LOOK } from '../engine/gpu/shaders/cave-growth.wgsl.ts';
import { MOUTH_LOOK } from '../engine/gpu/shaders/cave-mouth.wgsl.ts';
import { CAVE_ROCK_LOOK } from '../engine/gpu/shaders/cave-rock.wgsl.ts';
import { VIEW_BRUSH } from '../engine/gpu/shaders/gallery-view.wgsl.ts';
import { GALLERY_LOOK } from '../engine/gpu/shaders/gallery.wgsl.ts';
import { ROOT_LOAD } from '../engine/mesh/roots/root-load.ts';
import { ROOT_MESH } from '../engine/mesh/roots/root-mesh.ts';
import { ROOT_STRANDS } from '../engine/mesh/roots/root-strands.ts';
import { ROOT_TUFTS } from '../engine/mesh/roots/root-tufts.ts';
import { RIFT_MESH } from '../engine/mesh/roots/rift-mesh.ts';
import { CARVING } from '../engine/world/roots/carving.ts';
import { ROOM_BENCH } from '../engine/mesh/roots/room-bench.ts';
import { CARVING_PLAY } from '../app/carving-play.ts';
import { EVENINGS, ROOM_THINGS, ROOMS } from '../engine/world/roots/rooms.ts';
import { ROOM_MESSAGES } from '../engine/world/script/room-messages.ts';
import { DESCENT, GREAT_CAVE } from '../engine/world/roots/great-cave.ts';
import { GREAT_CAVE_LOOK } from '../engine/gpu/shaders/great-cave.wgsl.ts';
import { HOLLOW } from '../engine/world/roots/hollow.ts';
import { RIFT } from '../engine/world/roots/rift.ts';
import { GORGE } from '../engine/world/roots/gorge.ts';
import { MYCELIUM } from '../engine/world/roots/mycelium.ts';
import { SALAR } from '../engine/world/roots/salar.ts';
import { MIST, PLATEAU, WOODS_BEYOND, FOREST_VIEW, PRAIRIE_VIEW, VOLUNA_BIOMES, VOLUNA_CLIFFS, VOLUNA_CLOUDS, VOLUNA_COVER, PLATEAU_LAWN, VOLUNA_MEADOW, VOLUNA_TURF, VOLUNA_SHAPE, VOLUNA_SKY, VOLUNA_SUN, VOLUNA_TERRAIN, VOLUNA_RANGES, VOLUNA_RIVERS, VOLUNA_CLEARINGS, VOLUNA_GRASSLANDS } from '../engine/world/planets/voluna.ts';
import { GROUND_BELOW } from '../engine/mesh/roots/ground-below.ts';
import { GROUND_SAMPLES, JUNGLE, JUNGLE_LAND } from '../engine/world/roots/jungle.ts';
import { COARSE } from '../engine/mesh/woodland/parts.ts';
import { PAINTS } from '../engine/mesh/woodland/plants.ts';
import { PINE_TWIGS, TINTS } from '../engine/mesh/woodland/valley-plants.ts';
import { WOOD_CAST } from '../engine/gpu/wood-pass.ts';
import { WOOD_SEEN } from '../engine/gpu/wood-lists.ts';
import { COAST_SEEN } from '../engine/world/woodland/coast-seen.ts';
import { WOOD_MIST } from '../engine/gpu/shaders/wood-mist.wgsl.ts';
import { GROWN_UP, PLANT_AGE, TREE_HABIT } from '../engine/world/plant-age.ts';
import { SURF } from '../engine/world/surf.ts';
import { OAK_BODY } from '../engine/physics/fallen-oaks.ts';
import { FALLEN_OAK } from '../engine/world/woodland/fallen-oak.ts';
import { BENDING_VARIES, PLANT_BENDING, STIFF } from '../engine/world/plant-bending.ts';
import { WOOD_BARK } from '../engine/gpu/shaders/bark.wgsl.ts';
import { SPRIG } from '../engine/gpu/shaders/sprig.wgsl.ts';
import { POLLEN } from '../engine/gpu/shaders/pollen.wgsl.ts';
import { FUNGI } from '../engine/mesh/woodland/fungi.ts';
import { WOOD_PAINT } from '../engine/gpu/shaders/wood-plants.wgsl.ts';
import { BUSH_BODY, BUSH_PAINTS } from '../engine/mesh/woodland/bushes.ts';
import { BUSHES, THICKET_RULES, THICKETS } from '../engine/world/woodland/thicket.ts';
import { WOOD_MODELS } from '../engine/mesh/woodland/models.ts';
import { ARRIVES, CARPET, FLORA, CLEAR_LIGHT, COAST_RULES, ECOLOGY, FOREST_KINDS, HABITAT, HABITATS, OLD_TREE, WOODS, FALLING, FOREST_DENSITY, FOREST_DRESS, FRONTIER, JOINS, MEADOW_RULES, MIST_BANK, MIST_HOURS, MIST_POOLS, MIST_SPELLS, MISTY_LIGHT, STORYBOOK_BIOMES, STREAM, TREES_KEPT, UNDERGROWTH, VALLEY_RULES, WATERSIDE, STORYBOOK_LAYERS, WOOD_GROUNDS } from '../engine/world/woodland/index.ts';
import { FALLS_HEARD } from '../app/audio/fall-voices.ts';
import { FALL_MIST } from '../engine/gpu/shaders/fall-mist.wgsl.ts';
import { MOSSED_ROCK } from '../engine/gpu/shaders/mossed-rock.wgsl.ts';
import { FALL_BANKS } from '../engine/world/rivers/index.ts';
import { RIVER_SOUND } from '../app/audio/river-voice.ts';
import { BRIDGES_SEEN } from '../engine/gpu/bridge-works.ts';
import { RIVERS_SEEN } from '../engine/gpu/river-pass.ts';
import { RIVER_LOOK } from '../engine/gpu/shaders/river.wgsl.ts';
import { ROAD } from '../engine/mesh/bridges/road.ts';
import { MASONRY_MESH, OPEN_SKY, STONE_COURSES } from '../engine/mesh/bridges/masonry-mesh.ts';
import { MASONRY } from '../engine/world/bridges/masonry-plan.ts';
import { BRIDGE_GROUND } from '../engine/world/bridges/bridge-ground.ts';
import { RIFT_LIGHT, SPAN_HAZE, TOWER_LIGHT } from '../engine/gpu/shaders/bridge-light.wgsl.ts';
import { MASONRY_LOOK, MASONRY_PAINT } from '../engine/gpu/shaders/masonry.wgsl.ts';
import { STONE_PICTURE, STONE_RELIEF } from '../engine/gpu/shaders/stone-bake.wgsl.ts';
import { PLANKS } from '../engine/mesh/bridges/timber-bridges.ts';
import { RIVER_MESH } from '../engine/mesh/river-mesh.ts';
import { BRIDGE_DECK } from '../engine/world/bridges/bridge-levels.ts';
import { MATERIAL_BORDERS } from '../engine/world/material-borders.ts';
import { LANDMARK_VIEW } from '../engine/world/planets/voluna-landmarks.ts';
import { VOLUNA_TRAILS, GREAT_BRIDGE, GREAT_ROAD } from '../engine/world/planets/voluna-ways.ts';
import { ANTS } from '../engine/world/rivers/ants.ts';
import { LINE_INDEX, LINE_ROWS } from '../engine/world/rivers/line-index.ts';
import { RIVER_EARS } from '../engine/world/rivers/river-ears.ts';
import { RIVER_LAND } from '../engine/world/rivers/river-land.ts';
import { RIVERS } from '../engine/world/rivers/river-net.ts';
import { TRAIL_LAND } from '../engine/world/trails/trail-land.ts';
import { TRAIL_LOOPS } from '../engine/world/trails/trail-loops.ts';
import { WATERFALL_SOUND } from '../app/audio/waterfall-voice.ts';
import { WATERFALL_LOOK } from '../engine/gpu/shaders/waterfall.wgsl.ts';
import { WOODLAND_LOOK } from '../engine/gpu/shaders/woodland.wgsl.ts';
import { FLOATING_SEEN } from '../engine/gpu/floating-drawer.ts';
import { BEING_MARK } from '../engine/gpu/shaders/being-mark.wgsl.ts';
import { FLOATERS_LOOK, HALO_LOOK, HALOS } from '../engine/gpu/shaders/floating.wgsl.ts';
import { FLOATING_MATTER } from '../engine/mesh/roots/floating-bodies.ts';
import { DEBRIS, FLIGHTS, HAZE_BELT } from '../engine/world/roots/floating.ts';
import { LAND_CLOSES, SURFACE_LIGHT } from '../engine/world/roots/surface-light.ts';
import { SURFACE_VIEWS } from '../engine/world/roots/surface-views.ts';
import { TRUNKS } from '../engine/world/roots/trunks.ts';
import { TREE_FERN } from '../engine/mesh/roots/jungle-plants.ts';
import { JUNGLE_MATTER } from '../engine/mesh/roots/plant-body.ts';
import { CROWN_LEAVES, EPIPHYTES } from '../engine/mesh/roots/tree-dress.ts';
import { LIMBS } from '../engine/mesh/roots/tree-limbs.ts';
import { TRUNK_LOOK } from '../engine/mesh/roots/tree-trunk.ts';
import { JUNGLE_TREES } from '../engine/world/roots/jungle-trees.ts';
import { BARK_LOOK } from '../engine/gpu/shaders/jungle-bark.wgsl.ts';
import { FOLIAGE, JUNGLE_LAWN } from '../engine/gpu/shaders/jungle-light.wgsl.ts';
import { JUNGLE_SOWN } from '../engine/mesh/roots/jungle-sown.ts';
import { JUNGLE_SEEN } from '../engine/gpu/jungle-drawer.ts';
import { JUNGLE_LOOK } from '../engine/gpu/shaders/jungle.wgsl.ts';
import { ROOT_GROUND } from '../engine/world/roots/root-ground.ts';
import { ROOTS } from '../engine/world/roots/root-plan.ts';
import { ROOT_STONE } from '../engine/world/roots/root-shape.ts';
import { ROOT_SPACE } from '../engine/world/roots/root-space.ts';
import { ROOTS_SHELTER } from '../engine/world/roots/root-view.ts';
import { HIGHLAND } from '../engine/physics/highland.ts';
import { ROOT_MEADOW } from '../engine/gpu/root-meadow.ts';
import { ROOTS_SEEN } from '../engine/gpu/roots-pass.ts';
import { ROOM_LAMP, ROOM_LOOK } from '../engine/gpu/shaders/rooms.wgsl.ts';
import { ROOTS_LOOK } from '../engine/gpu/shaders/roots.wgsl.ts';
import { BAT_MESH, BAT_WING } from '../engine/mesh/cave/bat-mesh.ts';
import { SCRIPT_SEEN } from '../engine/gpu/script-drawer.ts';
import { FLOATING_LOOK } from '../engine/gpu/shaders/book.wgsl.ts';
import { TEXT_LIES } from '../engine/gpu/shaders/book-shape.wgsl.ts';
import { BOOK_LOOK } from '../engine/gpu/shaders/book-surface.wgsl.ts';
import { HELD_LOOK } from '../engine/gpu/shaders/held-book.wgsl.ts';
import { FLOATING_LEANS } from '../engine/gpu/floating-book-drawer.ts';
import { HELD_SEEN } from '../engine/gpu/held-book-pass.ts';
import { BOOK_GRIPS } from '../engine/body/book-grip.ts';
import { BOOK_ARMS, BOOK_CARRYING, IN_HANDS, PAGE_TURNING } from '../engine/physics/index.ts';
import { PAGE_BEND } from '../engine/world/cave/page-bend.ts';
import { BOOK_PLAY } from '../app/book-play.ts';
import { WRITING_LOOK } from '../engine/gpu/shaders/cave-writing.wgsl.ts';
import { BOOK_WAYS } from '../engine/life/floating-book.ts';
import { BOOK_MESH } from '../engine/mesh/cave/book-mesh.ts';
import { WRITING_MESH } from '../engine/mesh/cave/writing-mesh.ts';
import { SIGN_ATLAS } from '../engine/mesh/script/sign-atlas.ts';
import { BOOK } from '../engine/world/cave/cave-book.ts';
import { TOWER_WRITING, WALL_WRITING } from '../engine/world/cave/cave-writing.ts';
import { DOME_WRITING } from '../engine/world/cave/dome-writing.ts';
import { LITTLE_ONES_ROOM, MEDUSA_SWIRL, MEDUSA_TOWER } from '../engine/world/cave/medusa-tower.ts';
import { KNIT } from '../engine/world/script/knit.ts';
import { PAINT } from '../engine/world/script/ink-field.ts';
import { RIBBON } from '../engine/world/script/strands.ts';
import { CAVE_DENS } from '../engine/mesh/cave/cave-dens.ts';
import { NEWT_JOINTS } from '../engine/mesh/cave/cave-growth.ts';
import { CAVE_MEADOW } from '../engine/mesh/cave/cave-meadow.ts';
import { CAVE_MESH } from '../engine/mesh/cave/cave-mesh.ts';
import { WORK_FRAME } from '../engine/mesh/cave/gallery-mesh.ts';
import { CAVE_DRIPS } from '../engine/physics/cave-drips.ts';
import { CAVERN } from '../engine/physics/caverns.ts';
import { AIR_FOLLOWS, CAVE, CAVE_CLIMATES, CAVE_FLOOR, CAVE_MOSS, CAVE_MOUTH, CAVE_ROCK, CAVE_SHELTER, CAVE_SITE, CAVE_SPACE, CAVE_WILD, CLIMBERS, CREATURES, FILM_SILL, MOSS_IN, FAR_HALL, GALLERY, GALLERY_HALL, GALLERY_SIGHT, GROWTH, HOLLOWS, PLANTING } from '../engine/world/index.ts';
import { AIRBORNE, BOARD_KEYS, FEATS, GAIT, IDLE, HANDS_IN_MOTION, RAIL_GRIP, REACHING, DODGE, KNOWN_MOVES, LEAPING, CLINGING, COUNTERPOISE, SLIDING, POSTURE_RANGE, ROWER, SHIELD, SOMERSAULT, SWIM, SWIM_LEG } from '../engine/anim/index.ts';
import { ARM_HANG, FINGER_FLESH, ARM_RANGE, ARM_ROLL, REACHING_ARM, GRIPPING, HAND_SHAPES, SHOULDER_GIRDLE, BREATH, CHEST_SWELL_SHARE, CONTACT_RADIUS, EFFORT, FITTING, HEAD_TURN_SHARE, JOINT_FLICKER, JOINT_TOP_QUICKENING, JOINT_TOP_SPEED, LIMB } from '../engine/body/index.ts';
import { ARM_LIMITS, GLIDING_POSE, HOLDING, SITTING } from '../engine/anim/index.ts';
import { BALANCE, FLIGHT, GAZE, GLIDER_ARMS, GLIDING, SEATING, TOUCHDOWN } from '../engine/physics/index.ts';
import { GLIDER, GLIDER_ROW, OPENING_OF_WINGS } from '../engine/world/glider.ts';
import { GLIDER_SEEN } from '../engine/gpu/glider-pass.ts';
import { GLIDER_LOOK } from '../engine/gpu/shaders/glider.wgsl.ts';
import { GLIDER_PLAY } from '../app/glider-play.ts';
import { PORTAL_MAKING } from '../app/portal-making.ts';
import { MOUTH_VIEW } from '../app/mouth-views.ts';
import { REVEALING } from '../app/revealing.ts';
import { GIFT } from '../engine/gpu/shaders/sanctuary.wgsl.ts';
import { REVELATION } from '../engine/physics/revelation.ts';
import { LOOSE_PETAL } from '../engine/physics/loose-petal.ts';
import { MADE_PORTAL } from '../engine/world/made-portals.ts';
import { REVEALING_TREE } from '../engine/world/revealing-tree.ts';
import { CAMERA_PROFILES, PITCH_TURNING } from '../engine/camera/index.ts';
import { GLOBES, VIEW_PIPELINE } from '../engine/gpu/index.ts';
import { METEORITE_DETAIL } from '../engine/gpu/meteorite-lists.ts';
import { STOPWATCH } from '../engine/gpu/stopwatch.ts';
import { TEMPORAL } from '../engine/gpu/temporal.ts';
import { CASTERS } from '../engine/gpu/shaders/casters.wgsl.ts';
import { GIANT_LOOK } from '../engine/gpu/shaders/giant.wgsl.ts';
import { BUTTERFLY_LOOK } from '../engine/gpu/shaders/butterfly.wgsl.ts';
import { SUNNY_MEADOW } from '../engine/world/meadow-paint.ts';
import { DUNE_GRASS_LOOK, MEADOW_GRASS_LOOK } from '../engine/gpu/shaders/grass.wgsl.ts';
import { TREAD } from '../engine/gpu/shaders/ground-map.wgsl.ts';
import { HALO_MASK } from '../engine/gpu/shaders/halo.wgsl.ts';
import { WHITE_SIDE } from '../engine/gpu/shaders/white-side.wgsl.ts';
import { FINISH } from '../engine/gpu/shaders/finish.wgsl.ts';
import { PRISM } from '../engine/gpu/shaders/prism.wgsl.ts';
import { FOREST_DRAW } from '../engine/gpu/forest-pass.ts';
import { TREE_VERTEX_BUFFER } from '../engine/gpu/forest-shelf.ts';
import { FOREST_LOOK, FOREST_WIND } from '../engine/gpu/shaders/forest.wgsl.ts';
import { BOW, PLANT_GAITS } from '../engine/gpu/shaders/plant-motion.wgsl.ts';
import { MOSS } from '../engine/gpu/shaders/moss.wgsl.ts';
import { GROUND_GRAIN } from '../engine/gpu/shaders/ground-grain.wgsl.ts';
import { LONG_SHADOWS } from '../engine/gpu/shaders/terrain-field.wgsl.ts';
import { TURF_SHADE } from '../engine/gpu/shaders/terrain.wgsl.ts';
import { GIANT_WEATHER } from '../engine/gpu/shaders/giant-weather.wgsl.ts';
import { VALLEY_MIST } from '../engine/gpu/shaders/valley-mist-look.ts';
import { TREE_SHADE } from '../engine/gpu/shaders/tree-shade.wgsl.ts';
import { CROWN_SHADE } from '../engine/mesh/forest/crown-shade.ts';
import { GREEN_SHAPES } from '../engine/mesh/forest/greenery.ts';
import { TREE_VERTEX } from '../engine/mesh/forest/tree-brush.ts';
import { TREE_DETAIL, TREE_GREEN } from '../engine/mesh/forest/tree-model.ts';
import { GREENERY, TREE_RECIPES, TREE_ROOTS } from '../engine/mesh/forest/tree-recipes.ts';
import { TREE_SKELETON } from '../engine/mesh/forest/tree-skeleton.ts';
import { TREE_GNARL } from '../engine/mesh/forest/tree-wood.ts';
import { BANDS, FOREST, KINDS } from '../engine/world/forest.ts';
import { CLIFFS, LUMPS, OUTLINES, ROCK_KINDS } from '../engine/world/rock-shapes.ts';
import { ROCK_LAND, ROCK_TIERS, ROCK_VIEW } from '../engine/world/rocks.ts';
import { CHIME_VOICE } from '../app/audio/chime-voice.ts';
import { SNOW_CHIMES } from '../app/audio/snow-chime-voice.ts';
import { DRAPE } from '../engine/physics/cloth-drape.ts';
import { OLD_WOOD } from '../engine/gpu/shaders/old-wood.wgsl.ts';
import { WORK_GRAIN } from '../engine/gpu/shaders/work-materials.wgsl.ts';
import { TEMPLE_MOSS } from '../engine/mesh/temple-moss.ts';
import { WORK_ALONG } from '../engine/mesh/work-shapes.ts';
import { CHIME, HANGINGS } from '../engine/world/hangings.ts';
import { TEMPLE } from '../engine/world/temple.ts';
import { PANE_PITCH, SHRINE, SHRINE_WINDOWS } from '../engine/world/shrine.ts';
import { RESTS } from '../engine/world/resting-places.ts';
import { GIANT_STATUE } from '../engine/mesh/giant-statue.ts';
import { HALL_THINGS } from '../engine/mesh/temple-hall.ts';
import { HALL_LIGHT, HALL_VEILS, SUN_SHAFTS } from '../engine/gpu/shaders/temple-light.wgsl.ts';
import { TEMPLE_LOOK } from '../engine/gpu/shaders/temple.wgsl.ts';
import { GLASS_COLOURS, STAINED_GLASS } from '../engine/gpu/shaders/stained-glass.wgsl.ts';
import { TEMPLES_SEEN } from '../engine/gpu/temple-pass.ts';
import { HANGING } from '../engine/world/hanging-wood.ts';
import { MOUNT } from '../engine/world/mount.ts';
import { FIRST_PLANET, FIRST_PLANET_BEFORE_THE_MOUNT } from '../engine/world/planets/first-planet.ts';
import { SIERRA, SIERRA_SITES } from '../engine/world/sierra.ts';
import { FENCE, SIERRA_TRAIL } from '../engine/world/sierra-trails.ts';
import { CROWN_ROOM, WAY_ROOM } from '../engine/world/walkways.ts';
import { WORK_PAINT } from '../engine/mesh/work-shapes.ts';
import { WORK_LOOK } from '../engine/gpu/shaders/mountain-works.wgsl.ts';
import { SIERRA_PAINT, STRIPES } from '../engine/gpu/shaders/striped-earth.wgsl.ts';
import { WORKS_SEEN } from '../engine/gpu/mountain-works-pass.ts';
import { TOWERS_KEEP_OFF } from '../app/survey.ts';
import { WAY_KEEPING } from '../app/way-keeping.ts';
import { LIFE_KEEP } from '../app/life-keep/life-keep.ts';
import { BUTTERFLIES } from '../engine/world/butterflies.ts';
import { GROUND_MAP } from '../engine/world/ground-map.ts';
import { SALT_FLAT } from '../engine/world/salt-flat.ts';
import { MIRROR_SEEN } from '../engine/gpu/salt-mirror.ts';
import { COAST } from '../engine/gpu/coast-bake.ts';
import { SALT_CRUST } from '../engine/gpu/shaders/salt-crust.wgsl.ts';
import { SALT_MIRROR } from '../engine/gpu/shaders/salt-mirror.wgsl.ts';
import { MESA } from '../engine/world/mesas.ts';
import { PATHS } from '../engine/world/paths.ts';
import { SAND_BLADES, SAND_CLUMPS, SAND_GRASS } from '../engine/world/sand-grass.ts';
import { SAND_LAND, SAND_LAND_SALT } from '../engine/world/sand-land.ts';
import { ROCK_SURFACE } from '../engine/mesh/rock-surface.ts';
import { ROCK_SEEN } from '../engine/gpu/rock-lists.ts';
import { ROCK_VERTEX_BUFFER } from '../engine/gpu/rock-shelf.ts';
import { ROCK_LOOK, ROCK_PAINT } from '../engine/gpu/shaders/rock.wgsl.ts';
import { FOREST_PAINT, GREENERY_PAINT } from '../engine/world/forest-paint.ts';
import { FLARE } from '../engine/gpu/shaders/flare.wgsl.ts';
import { OCCLUSION } from '../engine/gpu/shaders/occlusion.wgsl.ts';
import { SIGHT_VEIL } from '../engine/gpu/shaders/sight-veil.wgsl.ts';
import { SKY_LIGHT } from '../engine/world/sky-light.ts';
import { FOG } from '../engine/gpu/shaders/fog-look.ts';
import { SKY } from '../engine/gpu/shaders/sea-surface.wgsl.ts';
import { CLOUD_RENEWAL } from '../engine/gpu/cloudscape.ts';
import { CLOUDSCAPE_LOOK } from '../engine/gpu/shaders/cloudscape.wgsl.ts';
import { CLOUD_SHELL, SEA_OF_CLOUDS, SUNSET_TOWERS } from '../engine/world/cloudscape.ts';
import { CLOUD_LAYER } from '../engine/gpu/shaders/clouds.wgsl.ts';
import { PASSING_SHADE } from '../engine/gpu/shaders/passing-shade-look.ts';
import { SIGHT } from '../engine/gpu/shaders/sight.wgsl.ts';
import { CREATURE_GROUND_SHADE } from '../engine/gpu/shaders/creature.wgsl.ts';
import { PIT } from '../engine/gpu/shaders/pit.wgsl.ts';
import { SHED_LOOK } from '../engine/gpu/shaders/shed-water.wgsl.ts';
import { SHED_WATER } from '../engine/life/giant/shed-water.ts';
import { GIANT_TRAIL } from '../engine/life/giant/trail.ts';
import { POURED_WATER } from '../engine/gpu/shaders/poured-water.wgsl.ts';
import { SANCTUARY_LIFE, SANCTUARY_LOOK } from '../engine/gpu/shaders/sanctuary.wgsl.ts';
import { PIT_SHEET, SHADE_VOLUME } from '../engine/mesh/index.ts';
import { BEDS } from '../engine/mesh/sanctuary/beds.ts';
import { FALLS } from '../engine/mesh/sanctuary/stone.ts';
import { GROWTH_RULES } from '../engine/mesh/sanctuary/growth-rules.ts';
import { SEEDLING } from '../engine/mesh/sanctuary/seedling.ts';
import { TREE } from '../engine/mesh/sanctuary/tree.ts';
import { VINES } from '../engine/mesh/sanctuary/vines.ts';
import { DUNE_SKINK, FLOCK, COURSE, FORMATION, SHAPES, SHIP_PILOT, GUIDE_PILOT, STUNT, STUNTS, SWIRL, THROTTLE, RINGS, TRAIL_LIGHT, FLUTTER, GIANT, GIANT_GIRTH, GIANT_LEVELS, GIANT_SIGHT, GIANT_REST, GIANT_MEETING, LITTLE_GIANT, LITTLE_GAIT, HEEL, HOMECOMING, TOGETHER, GLIDE, HERD, LOOSE, NEWT, NEWT_LIFE, BAT, BAT_LANE, BAT_AIMS, BAT_FIGURES, BAT_TIMES, BAT_SQUEAKS, PATH_GRID, ROUTE, WADE, MONSTER, WENDIGO, WING_BREATH, BREA, COMPANION, NIGHTWING_FLIGHT, NIGHTWING_FLOCK, NIGHTWING_FRIGHT, NIGHTWING_WHIM, NIGHTWING_JOURNEY, NIGHTWING_SIGHT, NIGHTWING_SKIN, NIGHTWING_CRUISE, COLLISION, PLUME, STORY, WRECK_FALL } from '../engine/life/index.ts';
import { DODGING, ALOFT, AWAKENING, GIANT_OBSTACLES, GIANT_WAVES, BANK, BANK_MOTION, LEAN_MOTION, LEAP, HANG, MASS, MUSCLE, PACES, PARKOUR, RAGDOLL, WALLS, WALL_ROOM, SLIDE, SLOPE_EFFORT, SLOPE_MOTION, TURNING, WATER_SEARCH, HEADWIND, COMPANY, SPACEFLIGHT, STAR_HUNT, BOARDING, COMING_ALONGSIDE, HULL, STROKE, TILT, WAKE } from '../engine/physics/index.ts';
import {
  BIOME,
  BLADES,
  CLUMPS,
  DIG,
  EARTH_MEDIA_PER_KM,
  LONG_AIR,
  FOOTPRINT,
  GIANT_PRINT,
  GIANT_SOLES,
  GLOW_TREE,
  LINE_STEPS,
  TREE_VIEW,
  PALETTES,
  BIOME_STATES,
  HARMONIES,
  HARMONY_RULES,
  DAY_TURNS,
  DAY_PHASES,
  PALETTE_BLEND,
  GARDENS,
  AURORA,
  GARDEN_FURNITURE,
  FLOATING_LANTERNS,
  SPACE_WHALE,
  WHALE_SWIM,
  WHALE_ROOM,
  TREE_ROOM,
  PRISM_SIDES,
  SHIP_PAINTS,
  SUN_RAYS,
  CROSSING,
  WHITE_ROOM,
  WHITE_ROOM_LOOK,
  WHALE_CHASE,
  WHALE_HERD,
  METEORITES,
  RUBBLE,
  NEBULA,
  TWILIGHT_SHINE,
  SKY_AXIS,
  SATURN,
  RING_GRAIN,
  BLACK_HOLE,
  SOLIDS,
  LAMP_LIGHTS,
  LAMP_LIGHT_REACH,
  FIRE,
  FIRE_COLOURS,
  SNOW_WILD,
  SNOW_WILD_LAYER,
  SNOW_WILD_SOLIDS,
  LEAF_PAINTS,
  LEAF_SNOW,
  SNOWFALL,
  BROKEN_COLOUR,
  IMPRESSION,
  IMPRESSION_REACH,
  EVENING_SKY,
  EVENING_VIEW,
  TORII,
  TORII_PAINT,
  STREET_LAMP,
  DROWNED_STREET,
  GARDEN_OBJECTS,
  GARDEN_OBJECT_LAYER,
  LUSH,
  SANCTUARY,
  STONE_PAINT,
  TREE_PAINT,
  TREE_GROWTH,
  RUIN_PORTAL,
  FIREFLIES,
  NIGHTWINGS,
  NIGHTWING_PAINT,
  FIREFLY_LAYER,
  GARDEN_PORTALS,
  WAYS_IN_PLAY,
  BEHIND_LAND,
  GROUND_PALETTE,
  HALLS,
  MAZE,
  SANCTUARY_ROOM,
  SOUNDNESS,
  EMBER_DUSK,
  MEDUSA,
  MEDUSA_KINDS,
  MEDUSA_DANCE,
  MEDUSA_FLOCK,
  MEDUSA_SHOAL,
  MEDUSA_VISIT,
  MEDUSA_YIELDING,
  NIGHT_CURRENT,
  MIDNIGHT_INKS,
  MIDNIGHT_LOOK,
  NIGHT_SKY,
  AURORA_LINES,
  AURORA_STORM,
  EMISSION_SECONDS,
  LANDMARKS,
  LANDMARK_TUBES,
  LANDMARK_GROUND,
  LANDMARK_LIGHT,
  PILLARS,
  PILLAR_SEARCH,
  FLOWER_DENSITY,
  FLOWERS,
  SPRAY,
  FLOWER_DRIFTS,
  FULL_BLOOM,
  GRASS,
  HOME,
  MOORINGS,
  ROWBOAT,
  OAR,
  BOAT_PAINTS,
  MATTER,
  MOON,
  MOONLIGHT,
  PLANET,
  PORTAL,
  WORMHOLE,
  BENDING,
  PORTAL_OPENING,
  HULL_WAVES,
  RIPPLE,
  SAND,
  SAND_RIPPLE,
  SEARCH,
  STORM_DEBRIS,
  TERRAIN,
  TRAIL,
  TREE_STORM,
  VOID_FIGURE,
  WIND,
  WIND_WEATHER,
  WIND_WAVES,
  SHELTER,
  VOXEL,
  GREAT_PAINTS,
  CANNON,
  GREAT_SHIP,
  LANDING,
  SNOW_CLEAR,
} from '../engine/world/index.ts';
import { SPATIAL } from '../app/audio/falloff.ts';
import { FINAL_MIX } from '../app/audio/final-mix.ts';
import { TREE_FLARE } from '../engine/gpu/shaders/tree-flare.wgsl.ts';
import { UNDERWATER } from '../engine/gpu/shaders/underwater.wgsl.ts';
import { SHIP_LOOK } from '../engine/gpu/shaders/ship.wgsl.ts';
import { WHALE_FLUID } from '../engine/gpu/shaders/whale-fluid.wgsl.ts';
import { WENDIGO_LOOK } from '../engine/gpu/shaders/wendigo.wgsl.ts';
import { MEDUSA_DETAIL, MEDUSA_LEVELS } from '../engine/gpu/medusa-pass.ts';
import { BELL_GRID, MEDUSA_LOOK, THREAD_GRID, WING_GRID } from '../engine/gpu/shaders/medusa.wgsl.ts';
import { MEDUSA_SHAPE } from '../engine/gpu/shaders/medusa-body.wgsl.ts';
import { MEDUSA_WATER } from '../engine/gpu/shaders/medusa-step.wgsl.ts';
import { SNOWFALL_LOOK } from '../engine/gpu/shaders/snowfall.wgsl.ts';
import { NIGHTWING_LOOK } from '../engine/gpu/shaders/nightwing.wgsl.ts';
import { EMBER_LOOK } from '../engine/gpu/shaders/ember.wgsl.ts';
import { BREA_LOOK } from '../engine/gpu/shaders/brea.wgsl.ts';
import { NOISES, SLOWED } from '../app/audio/sound.ts';
import { FOOTSTEP_ON, SHORE, SOFT_STEP, WIND_OVER } from '../app/audio/voices.ts';
import { BUBBLE } from '../app/audio/bubbles.ts';
import { DEEP_TONE, DROP, WATER_STEPS } from '../app/audio/water-voice.ts';
import { POURING } from '../app/audio/pouring-voice.ts';
import { BESIDE_GIANT } from '../app/creature-camera.ts';
import { LITTLE_SHOWN } from '../app/little-giant-shown.ts';
import { SANCTUARY_PLAY } from '../app/sanctuaries.ts';
import { WALL_SOUND } from '../app/audio/walls.ts';
import { WIND_VOICE } from '../app/audio/wind-voice.ts';
import { CALL_LIFE, WHALE_CALLS } from '../app/audio/whale-calls.ts';
import { WHALE_CHOIR } from '../app/audio/whale-choir.ts';
import { WHALE_ECHO } from '../app/audio/whale-echo.ts';
import { WHALE_LOUDNESS } from '../app/audio/whale-loudness.ts';
import { WHALE_REGISTERS } from '../app/audio/whale-registers.ts';
import { WHALE_TIMBRE } from '../app/audio/whale-sound.ts';
import { NIGHTWING_OBSTACLES } from '../app/nightwing-obstacles.ts';
import { NIGHTWING_CROSSING } from '../app/nightwing-crossing.ts';
import { NIGHTWING_VIEW } from '../app/nightwing-view.ts';
import { NIGHTWING_NIGHTS } from '../app/nightwings.ts';
import { CHEAT_SUN } from '../app/cheats.ts';
import { ENDING } from '../app/ending.ts';
import { MENU_MOTION } from '../app/menu-motion.ts';
import { SLIDES } from '../app/slides.ts';
import { GALLERY_SWAY } from '../app/sway.ts';
import { FREE_SPOT } from '../app/voluna-outlooks.ts';
import { FOUND_LANDS } from '../app/ways.ts';
import { LIVE_PICTURES } from '../app/pictures/live-pictures.ts';
import { PICTURE_GRID } from '../app/pictures/picture-grid.ts';
import { GLASS_PANELS } from '../app/pictures/glass-panels.ts';
import { LINE_LOOK } from '../app/pictures/line-models.ts';
import { GLASS } from '../engine/gpu/shaders/glass.wgsl.ts';
import { FAR_SOUND } from '../app/audio/far-sound.ts';
import { GIANT_GROUNDS, GIANT_VOICE } from '../app/audio/giant-voice.ts';
import { CASCADE, LAKE_CRASH, RAIN } from '../app/audio/lake-crash.ts';
import { POINT_OF_VIEW } from '../app/point-of-view.ts';
import { WORN_BODY } from '../app/worn-body.ts';
import { INK_LOOK } from '../engine/gpu/shaders/ink.wgsl.ts';
import { RENDER_SCALE } from '../app/render-scale.ts';
import { LATCH, STEERING } from '../app/steering.ts';
import { ROWERS_EYES, ROWING_HELP } from '../app/rowing.ts';
import { RESTING_HELP } from '../app/resting.ts';
import { BOAT_DETAIL } from '../engine/mesh/rowboat-mesh.ts';
import { ROWBOATS_SEEN } from '../engine/gpu/rowboat-pass.ts';
import { ROWBOAT_LOOK } from '../engine/gpu/shaders/rowboat.wgsl.ts';
import { ENTRANCE } from '../app/entrance.ts';
import { STAIRS_VIEW } from '../app/stairs-view.ts';
import { TIMBER_SEEN } from '../engine/gpu/timber-pass.ts';
import { TIMBER_LOOK } from '../engine/gpu/shaders/timber.wgsl.ts';
import { BOARD_FALL, SHOVE } from '../engine/physics/falling-board.ts';
import { BRIDGE_SWAY, TIMBER_PLAY } from '../engine/physics/timbers.ts';
import { STEP_RIDE } from '../engine/physics/step-ride.ts';
import { FOOTHOLD } from '../engine/physics/turning.ts';
import { CANYON_ROUTE } from '../engine/world/canyon-route.ts';
import { TIMBER_PLAN } from '../engine/world/stair-plan.ts';
import { TIMBER_FLOORS } from '../engine/world/timber-floors.ts';
import { MATTER_OF, TIMBER } from '../engine/world/timberwork.ts';
import { FIRST_HINTS } from '../app/first-hints.ts';
import { HOUR_SLIDER } from '../app/hour-slider.ts';
import { TIME_ZONE } from '../engine/world/time-zone.ts';
import { LIFE_TAPE } from '../app/life-tape.ts';
import { TIME_HAND } from '../app/time-hand.ts';
import { MEETING } from '../app/first-meeting.ts';
import { HALL_MEETING } from '../app/hall-meeting.ts';
import { LOOKING_ROUND } from '../app/looking-round.ts';
import { VIEW_FOLLOW } from '../app/view-heading.ts';
import { GREAT_LOOK } from '../engine/gpu/shaders/great-ship.wgsl.ts';
import { MACHINERY, PLATES, SHIP_SKIN, SKIN_PICTURE, SKIN_WEAR, WEAR } from '../engine/gpu/shaders/ship-skin.wgsl.ts';
import { PLUME_LOOK } from '../engine/gpu/shaders/plume.wgsl.ts';
import { HYPERDRIVE_LOOK } from '../engine/gpu/shaders/hyperdrive.wgsl.ts';
import { HYPERDRIVE } from '../engine/world/hyperdrive.ts';
import { EYES, LIGHT_BANDS } from '../engine/world/relativity.ts';
import { GLANCE } from '../app/glance.ts';
import { SHIP_SOUNDS, SHIP_VOICE } from '../app/audio/ship-voice.ts';
import { MIX } from '../app/audio/music/mix.ts';
import { DUET_SOUND } from '../app/audio/duet-sound.ts';
import { MUSIC } from '../app/audio/music/music.ts';
import { BLEND } from '../app/audio/music/blend.ts';
import { GRAINS } from '../app/audio/music/grains.ts';
import { WAVE_SHAPES } from '../app/audio/music/shapes.ts';
import { SINGING, VOWELS } from '../app/audio/music/singing.ts';
import { INSTRUMENTS } from '../app/audio/music/timbres.ts';
import { VIBRATO } from '../app/audio/music/vibrato.ts';
import { VOICES } from '../app/audio/music/voices.ts';
import { LISTENING } from '../app/listening.ts';
import { PROGRAMME } from '../app/programme.ts';
import { PRESSED } from '../app/audio/music/old-pieces.ts';
import { MOMENT_SWELL, MOMENTS } from '../app/moments.ts';
import { COLOURS, CONDUCTOR, DUET, EMOTIONS, FLOW, LED, MOOD, OLD_PIECES, PHRASE, RAGAS, SCORE, SINGER, SONGS, SWAYS, TUNING } from '../engine/music/index.ts';
import { COCKPIT } from '../app/cockpit.ts';
import { SHIP_COMPANY } from '../app/ship-company.ts';
import { STICK } from '../app/input.ts';
import { CLASSROOM } from '../app/classroom/classroom.ts';
import { FIRST_LESSON } from '../app/classroom/first-lesson.ts';
import { LESSON_PLACE } from '../app/classroom/lesson-place.ts';
import { STONE_CAMERA } from '../app/classroom/stone-camera.ts';
import { STONE_TRACES } from '../app/classroom/stone-traces.ts';
import { THROWING } from '../app/classroom/throwing.ts';
import { TRACE_LOOK } from '../engine/gpu/shaders/trace.wgsl.ts';
import { STONE } from '../engine/physics/thrown-stone.ts';
import { ADVENTURE } from '../app/ship-adventure.ts';
import { MARKS } from '../app/flight-marks.ts';
import { FAR_ROCK_DARKNESS, MOUTH_OPENS, OWN_EYES, RING, STRAIGHT } from '../engine/world/index.ts';
import { JOURNEY } from '../app/ship-journey.ts';
import { ASSEMBLY, ROCK_MAKEUP, SHAPE, STONE_PARTS, TRAIT_LIMITS } from '../engine/matter/index.ts';
import { MOLECULE_PICTURE } from '../engine/gpu/shaders/molecule.wgsl.ts';
import { BENCH } from '../app/laboratory/bench.ts';
import { CHEMIST } from '../app/laboratory/chemist.ts';
import { CHEMISTRY } from '../app/laboratory/chemistry.ts';
import { ATOM_PICKER } from '../app/laboratory/atom-picker.ts';
import { LEAVES } from '../app/laboratory/leaves.ts';
import { WIRE_FORMS } from '../app/laboratory/wire-forms.ts';
import { MOLECULE_VIEW } from '../app/laboratory/molecule-view.ts';
import { INKS } from '../app/laboratory/paint.ts';
import { CLUE_PLACES } from '../app/clue-places.ts';
import { INK_BLEND, INK_CORNER } from '../engine/gpu/clue-ink.ts';
import { CLUES_SEEN } from '../engine/gpu/clue-pass.ts';
import { CLUE_INK } from '../engine/gpu/shaders/clue-ink.wgsl.ts';
import { STONE_LOOK } from '../engine/gpu/shaders/clue-stone.wgsl.ts';
import { SHIP_INK } from '../engine/gpu/shaders/ship-ink.wgsl.ts';
import { STONE_MESH } from '../engine/mesh/clue-stone-mesh.ts';
import { CLUE_STONE } from '../engine/world/clues/clue-stones.ts';
import { GALLERY_CLUES, ROOT_CLUE } from '../engine/world/clues/clue-walls.ts';
import { CLUE_MESSAGES } from '../engine/world/script/clue-messages.ts';

export const SETTINGS = {
  planets: { FIRST_PLANET, FIRST_PLANET_BEFORE_THE_MOUNT },
  world: { MATERIAL_BORDERS, WORMHOLE, BENDING, MESA, SALT_FLAT, PLANET, TERRAIN, GROUND_TILES, BIOME, MATTER, HOME, SEARCH, SAND, SAND_RIPPLE, GROUND_GRAIN, FOOTPRINT, TRAIL, RIPPLE, WIND, WIND_WEATHER, WIND_WAVES, SHELTER, GRASS, BLADES, CLUMPS, PALETTES, BIOME_STATES, HARMONIES, HARMONY_RULES, DAY_TURNS, DAY_PHASES, PALETTE_BLEND, GARDENS, TORII, TORII_PAINT, STREET_LAMP, DROWNED_STREET, FLOATING_LANTERNS, SOLIDS, FIRE, FIRE_COLOURS, SNOW_WILD, SNOW_WILD_LAYER, SNOW_WILD_SOLIDS, LEAF_PAINTS, LEAF_SNOW, SNOWFALL, BROKEN_COLOUR, IMPRESSION, IMPRESSION_REACH, GARDEN_FURNITURE, GARDEN_OBJECTS, GARDEN_OBJECT_LAYER, SANCTUARY, SANCTUARY_ROOM, HALLS, SOUNDNESS, MAZE, STONE_PAINT, TREE_PAINT, LUSH, VINES, TREE, TREE_GROWTH, GROWTH_RULES, SEEDLING, RUIN_PORTAL, BEDS, FALLS, SHADE_VOLUME, FIREFLIES, FIREFLY_LAYER, GARDEN_PORTALS, WAYS_IN_PLAY, BEHIND_LAND, GROUND_PALETTE, NIGHT_SKY, SKY_AXIS, SPACE_WHALE, WHALE_SWIM, SUN_RAYS, CROSSING, WHALE_CHASE, WHALE_HERD, NEBULA, SATURN, RING_GRAIN, METEORITES, METEORITE_DETAIL, RUBBLE, BLACK_HOLE, MIDNIGHT_LOOK, MIDNIGHT_INKS, AURORA, AURORA_LINES, AURORA_STORM, EMISSION_SECONDS, LANDMARKS, LANDMARK_TUBES, LANDMARK_GROUND, LANDMARK_LIGHT, PILLARS, PILLAR_SEARCH, FLOWER_DENSITY, FLOWERS, SPRAY, FLOWER_DRIFTS, GLOW_TREE, TREE_VIEW, LINE_STEPS, PORTAL, PORTAL_OPENING, MOON, MOONLIGHT, EARTH_MEDIA_PER_KM, LONG_AIR, VOID_FIGURE, VOXEL, DIG, EMBER_DUSK, EVENING_SKY, EVENING_VIEW, WHALE_ROOM, TREE_ROOM, PRISM_SIDES, SHIP_PAINTS, FULL_BLOOM, GIANT_PRINT, GIANT_SOLES, TREE_STORM, STORM_DEBRIS, HALO_MASK, LAMP_LIGHTS, LAMP_LIGHT_REACH, TWILIGHT_SHINE, WHITE_ROOM, WHITE_ROOM_LOOK, WHITE_SIDE, NIGHTWINGS, NIGHTWING_PAINT },
  clues: { CLUE_PLACES, CLUE_MESSAGES, CLUE_STONE, GALLERY_CLUES, ROOT_CLUE, STONE_MESH, CLUES_SEEN, STONE_LOOK, CLUE_INK, SHIP_INK, INK_BLEND, INK_CORNER },
  paths: { PATHS, GROUND_MAP, TREAD, SAND_GRASS, SAND_BLADES, SAND_CLUMPS, DUNE_GRASS_LOOK, MEADOW_GRASS_LOOK, SUNNY_MEADOW, BUTTERFLIES, BUTTERFLY_LOOK },
  rocks: { CROWN_ROOM, WAY_ROOM, ROCK_KINDS, CLIFFS, OUTLINES, LUMPS, ROCK_LAND, ROCK_TIERS, ROCK_VIEW, SAND_LAND, SAND_LAND_SALT, TEMPLE, SHRINE, SHRINE_WINDOWS, PANE_PITCH, HANGINGS, GIANT_STATUE, DRAPE, CHIME, HALL_THINGS, HALL_LIGHT, HALL_VEILS, SUN_SHAFTS, TEMPLE_LOOK, WORK_GRAIN, OLD_WOOD, WORK_ALONG, TEMPLE_MOSS, GLASS_COLOURS, STAINED_GLASS, TEMPLES_SEEN, HANGING, WORK_PAINT, WORK_LOOK, WORKS_SEEN, TOWERS_KEEP_OFF, MOUNT, SIERRA, SIERRA_SITES, SIERRA_TRAIL, FENCE, STRIPES, SIERRA_PAINT, ROCK_SURFACE, ROCK_SEEN, ROCK_PAINT, ROCK_LOOK, ROCK_VERTEX_BUFFER },
  forest: { PLANT_GAITS, BOW, FOREST, KINDS, BANDS, FOREST_PAINT, GREENERY_PAINT, TREE_RECIPES, TREE_ROOTS, TREE_SKELETON, TREE_GNARL, TREE_GREEN, TREE_DETAIL, GREENERY, GREEN_SHAPES, CROWN_SHADE, TREE_SHADE, LONG_SHADOWS, VALLEY_MIST, FOREST_DRAW, FOREST_LOOK, FOREST_WIND, MOSS, TREE_VERTEX, TREE_VERTEX_BUFFER },
  hyperdrive: { HYPERDRIVE, HYPERDRIVE_LOOK, EYES, LIGHT_BANDS, GLANCE },
  greatShip: { COMPANY, SHIP_COMPANY, GREAT_LOOK, SHIP_SKIN, PLATES, MACHINERY, SKIN_PICTURE, SKIN_WEAR, WEAR, PLUME_LOOK, SHIP_SOUNDS, SHIP_VOICE, COCKPIT, STICK, ADVENTURE, MARKS, STAR_HUNT, FAR_ROCK_DARKNESS, JOURNEY, COLLISION, PLUME, STORY, WRECK_FALL, SPACEFLIGHT, GREAT_PAINTS, CANNON, GREAT_SHIP, LANDING, SNOW_CLEAR, CABIN, SHIP_BOARDING, INTO_THE_SHIP, ABOARD, INTERIOR_LOOK, DECK, INTERIOR_PAINTS, PASSAGE, SHIP_OPENED },
  body: { FITTING, LIMB, ARM_HANG, SHOULDER_GIRDLE, JOINT_TOP_SPEED, JOINT_TOP_QUICKENING, JOINT_FLICKER, CONTACT_RADIUS, BREATH, EFFORT, CHEST_SWELL_SHARE, HEAD_TURN_SHARE, HAND_SHAPES, FINGER_FLESH, ARM_RANGE, ARM_ROLL, REACHING_ARM, GRIPPING },
  motion: { ALOFT, AWAKENING, PACES, WALL_ROOM, WALLS, SLIDE, PARKOUR, JOINT_SPRINGS, LEG_SPRING, SPRING_CUSHION, LEAP, HANG, LEAPING, CLINGING, SLIDING, BALANCE, COUNTERPOISE, SOMERSAULT, FEATS, AIRBORNE, SLOPE_EFFORT, STEP_RIDE, FOOTHOLD, GAIT, IDLE, SWIM, SWIM_LEG, SHIELD, TURNING, GAZE, RAGDOLL, MASS, MUSCLE, BANK, BANK_MOTION, LEAN_MOTION, SLOPE_MOTION, WATER_SEARCH, HEADWIND, HANDS_IN_MOTION },
  life: { BESIDE_GIANT, DUNE_SKINK, FLOCK, COURSE, FORMATION, SHAPES, SHIP_PILOT, GUIDE_PILOT, STUNT, STUNTS, SWIRL, THROTTLE, RINGS, TRAIL_LIGHT, HERD, PATH_GRID, WADE, MONSTER, WENDIGO, BREA, GIANT, GIANT_SIGHT, GIANT_REST, GIANT_MEETING, LITTLE_GIANT, LITTLE_GAIT, LITTLE_SHOWN, HEEL, HOMECOMING, TOGETHER, GIANT_LEVELS, GIANT_GIRTH, GLIDE, ROUTE, LOOSE, FLUTTER, WING_BREATH, GIANT_OBSTACLES, GIANT_WAVES, GIANT_TRAIL, SHED_WATER, COMPANION, NIGHTWING_FLIGHT, NIGHTWING_FLOCK, NIGHTWING_FRIGHT, NIGHTWING_WHIM, NIGHTWING_JOURNEY, NIGHTWING_SIGHT, NIGHTWING_SKIN, NIGHTWING_CRUISE, NIGHTWING_NIGHTS, NIGHTWING_VIEW, NIGHTWING_CROSSING, NIGHTWING_OBSTACLES },
  medusas: { MEDUSA, MEDUSA_KINDS, MEDUSA_FLOCK, MEDUSA_DANCE, MEDUSA_SHOAL, MEDUSA_VISIT, MEDUSA_YIELDING, NIGHT_CURRENT, MEDUSA_SHAPE, MEDUSA_WATER, MEDUSA_LOOK, MEDUSA_DETAIL, MEDUSA_LEVELS, BELL_GRID, WING_GRID, THREAD_GRID },
  boats: { MOORINGS, ROWBOAT, OAR, BOAT_PAINTS, BOAT_DETAIL, STROKE, HULL, TILT, BOARDING, BOARD_KEYS, RAIL_GRIP, REACHING, COMING_ALONGSIDE, WAKE, HULL_WAVES, ROWER, ROWBOATS_SEEN, ROWBOAT_LOOK, ROWERS_EYES, ROWING_HELP },
  glider: { GLIDER, OPENING_OF_WINGS, GLIDER_ROW, FLIGHT, TOUCHDOWN, GLIDER_ARMS, GLIDING, GLIDING_POSE, HOLDING, ARM_LIMITS, GLIDER_SEEN, GLIDER_LOOK, GLIDER_PLAY },
  madePortals: { REVEALING_TREE, REVEALING, REVELATION, LOOSE_PETAL, GIFT, MADE_PORTAL, PORTAL_MAKING, MOUTH_VIEW, GLOBES, MOUTH_OPENS, OWN_EYES, RING, STRAIGHT },
  seats: { RESTS, SITTING, SEATING, RESTING_HELP },
  timber: { CANYON_ROUTE, TIMBER_PLAN, TIMBER, MATTER_OF, TIMBER_FLOORS, TIMBER_PLAY, BRIDGE_SWAY, BOARD_FALL, SHOVE, TIMBER_SEEN, TIMBER_LOOK, STAIRS_VIEW },
  bats: { BAT, BAT_LANE, BAT_AIMS, BAT_FIGURES, BAT_TIMES, BAT_SQUEAKS, BAT_MESH, BAT_WING, BAT_LOOK, BAT_VOICE, BAT_ECHO, BAT_PLAY, DODGE, DODGING, KNOWN_MOVES, POSTURE_RANGE },
  caves: { ROOT_MIST, CAVE_VOICE, CAVE_ECHO, HALL_ECHO, CAVE_WILD, CAVE_SHELTER, CAVE, CAVE_ROCK, FILM_SILL, HOLLOWS, CAVE_CLIMATES, AIR_FOLLOWS, NEWT, NEWT_LIFE, CAVE_DENS, NEWT_JOINTS, CAVE_DRIPS, POOL_RINGS, FALLING_DROP, DROP, CAVE_FLOOR, CAVE_MOSS, GROWTH, PLANTING, CREATURES, MEDUSA_TOWER, LITTLE_ONES_ROOM, MEDUSA_SWIRL, CAVE_MOUTH, CAVE_SITE, CAVE_SPACE, CAVERN, CAVE_MESH, CAVE_MEADOW, CAVES_SEEN, MOUTH_SEEN, CAVE_LIGHT, CAVE_ROCK_LOOK, CAVE_MIRROR, WATER_FILM, MOSS_IN, CLIMBERS, GROWTH_LOOK, CAVE_AIR, MOUTH_LOOK, CAVE_PLAY },
  skies: { GIANT_WEATHER, TURF_SHADE },
  woodland: { STORYBOOK_LAYERS, WOOD_GROUNDS, WOODLAND_LOOK, WOODS, HABITATS, HABITAT, FOREST_KINDS, OLD_TREE, WOOD_MODELS, COARSE, WOOD_SEEN, WOOD_PAINT, WOOD_CAST, WOOD_MIST, COAST_SEEN, PAINTS, PINE_TWIGS, TINTS, FOREST_DENSITY, FOREST_DRESS, ECOLOGY, JOINS, STREAM, FRONTIER, MIST_SPELLS, MIST_BANK, MIST_POOLS, MIST_HOURS, CLEAR_LIGHT, MISTY_LIGHT, FALLING, WATERSIDE, WATERFALL_LOOK, WATERFALL_SOUND, STORYBOOK_BIOMES, UNDERGROWTH, VALLEY_RULES, COAST_RULES, MEADOW_RULES, ARRIVES, WOOD_BARK, BENDING_VARIES, CARPET, FALLEN_OAK, FLORA, FUNGI, GROWN_UP, OAK_BODY, PLANT_AGE, PLANT_BENDING, POLLEN, SPRIG, STIFF, SURF, TREE_HABIT, TREES_KEPT },
  waysAndWaters: { VOLUNA_CLIFFS, VOLUNA_CLEARINGS, RIVER_SOUND, BRIDGES_SEEN, RIVERS_SEEN, RIVER_LOOK, ROAD, MASONRY, MASONRY_MESH, OPEN_SKY, STONE_COURSES, BRIDGE_GROUND, SPAN_HAZE, RIFT_LIGHT, TOWER_LIGHT, MASONRY_LOOK, MASONRY_PAINT, STONE_PICTURE, STONE_RELIEF, PLANKS, RIVER_MESH, BRIDGE_DECK, VOLUNA_TRAILS, GREAT_BRIDGE, GREAT_ROAD, VOLUNA_RANGES, VOLUNA_RIVERS, ANTS, LINE_INDEX, LINE_ROWS, RIVER_EARS, RIVER_LAND, RIVERS, TRAIL_LAND, TRAIL_LOOPS, VOLUNA_GRASSLANDS, FALLS_HEARD, FALL_BANKS, FALL_MIST, MOSSED_ROCK },
  stoneRoots: { LAND_CLOSES, VOLUNA_SHAPE, VOLUNA_TERRAIN, VOLUNA_COVER, VOLUNA_MEADOW, VOLUNA_TURF, PLATEAU_LAWN, VOLUNA_BIOMES, VOLUNA_SKY, VOLUNA_SUN, VOLUNA_CLOUDS, MIST, PLATEAU, WOODS_BEYOND, FOREST_VIEW, PRAIRIE_VIEW, ROOTS, MYCELIUM, GORGE, SALAR, JUNGLE, JUNGLE_LAND, GROUND_BELOW, GROUND_SAMPLES, SURFACE_VIEWS, SURFACE_LIGHT, HAZE_BELT, FLIGHTS, DEBRIS, FLOATING_MATTER, FLOATING_SEEN, FLOATERS_LOOK, HALOS, HALO_LOOK, BEING_MARK, TRUNKS, JUNGLE_TREES, TRUNK_LOOK, LIMBS, CROWN_LEAVES, EPIPHYTES, BARK_LOOK, FOLIAGE, JUNGLE_LAWN, TREE_FERN, JUNGLE_MATTER, JUNGLE_SOWN, JUNGLE_SEEN, JUNGLE_LOOK, SIGHT_VEIL, ROOT_STONE, RIFT, HOLLOW, ROOMS, ROOM_THINGS, CARVING, CARVING_PLAY, ROOM_BENCH, EVENINGS, ROOM_MESSAGES, ROOM_LOOK, ROOM_LAMP, ROOT_SPACE, ROOT_GROUND, ROOTS_SHELTER, ROOT_LOAD, ROOT_TUFTS, ROOT_MEADOW, ROOT_MESH, ROOT_STRANDS, RIFT_MESH, HIGHLAND, ROOTS_SEEN, ROOTS_LOOK, GREAT_CAVE, DESCENT, GREAT_CAVE_LOOK },
  thickets: { BUSHES, THICKET_RULES, THICKETS, BUSH_BODY, BUSH_PAINTS },
  caveWriting: { WALL_WRITING, TOWER_WRITING, DOME_WRITING, WRITING_LOOK, WRITING_MESH, SCRIPT_SEEN, SIGN_ATLAS, KNIT, PAINT, RIBBON },
  floatingBook: { BOOK, BOOK_WAYS, PAGE_BEND, BOOK_LOOK, FLOATING_LEANS, FLOATING_LOOK, TEXT_LIES, BOOK_MESH },
  carriedBook: { BOOK_GRIPS, IN_HANDS, BOOK_ARMS, BOOK_CARRYING, PAGE_TURNING, HELD_SEEN, HELD_LOOK, BOOK_PLAY },
  gallery: { GALLERY, GALLERY_HALL, FAR_HALL, GALLERY_SIGHT, GALLERY_LOOK, WORK_FRAME, WORK_PICTURE, VIEW_BRUSH },
  camera: { CAMERA_PROFILES, PITCH_TURNING, VIEW_FOLLOW, LOOKING_ROUND, ENTRANCE, MEETING, FIRST_HINTS, HALL_MEETING },
  time: { HOUR_SLIDER, LIFE_TAPE, TIME_HAND, TIME_ZONE },
  picture: { COAST, MIRROR_SEEN, SALT_CRUST, SALT_MIRROR, WHALE_FLUID, WENDIGO_LOOK, BREA_LOOK, INK_LOOK, VIEW_PIPELINE, RENDER_SCALE, SKY, CLOUD_LAYER, SUNSET_TOWERS, SEA_OF_CLOUDS, CLOUD_SHELL, CLOUDSCAPE_LOOK, CLOUD_RENEWAL, SKY_LIGHT, FOG, UNDERWATER, CASTERS, PASSING_SHADE, SIGHT, OCCLUSION, FINISH, PRISM, FLARE, TEMPORAL, STOPWATCH, CREATURE_GROUND_SHADE, PIT, PIT_SHEET, SANCTUARY_LIFE, SANCTUARY_LOOK, POURED_WATER, EMBER_LOOK, SHIP_LOOK, GIANT_LOOK, SHED_LOOK, TREE_FLARE, NIGHTWING_LOOK, SNOWFALL_LOOK },
  sound: { FINAL_MIX, NOISES, SPATIAL, FOOTSTEP_ON, SOFT_STEP, WIND_OVER, WIND_VOICE, BUBBLE, WATER_STEPS, DEEP_TONE, SHORE, POURING, SLOWED, WHALE_CALLS, CALL_LIFE, WHALE_CHOIR, WHALE_REGISTERS, WHALE_ECHO, WHALE_LOUDNESS, WHALE_TIMBRE, WALL_SOUND, GIANT_VOICE, GIANT_GROUNDS, LAKE_CRASH, CHIME_VOICE, SNOW_CHIMES, RAIN, CASCADE, FAR_SOUND },
  music: { SONGS, EMOTIONS, COLOURS, RAGAS, SINGER, LED, FLOW, SINGING, VOWELS, PHRASE, SCORE, CONDUCTOR, MOOD, SWAYS, TUNING, LISTENING, MOMENTS, MOMENT_SWELL, MIX, MUSIC, INSTRUMENTS, WAVE_SHAPES, GRAINS, BLEND, VOICES, VIBRATO, DUET, DUET_SOUND, OLD_PIECES, PRESSED, PROGRAMME },
  laboratory: { ASSEMBLY, SHAPE, TRAIT_LIMITS, ROCK_MAKEUP, STONE_PARTS, BENCH, CHEMIST, CHEMISTRY, MOLECULE_PICTURE, MOLECULE_VIEW, LEAVES, ATOM_PICKER, INKS, WIRE_FORMS },
  classroom: { CLASSROOM, FIRST_LESSON, LESSON_PLACE, STONE, THROWING, STONE_CAMERA, STONE_TRACES, TRACE_LOOK },
  controls: { WORN_BODY, SANCTUARY_PLAY, STEERING, WAY_KEEPING, LIFE_KEEP, LATCH, CHEAT_SUN, POINT_OF_VIEW, MENU_MOTION, SLIDES, GALLERY_SWAY, FOUND_LANDS, FREE_SPOT, LANDMARK_VIEW, ENDING },
  menuPictures: { LIVE_PICTURES, PICTURE_GRID, LINE_LOOK, GLASS_PANELS, GLASS },
} as const;

export const NOT_SETTINGS: readonly string[] = ['NO_BRIDGES', 'FAR_SKY_GIANT', 'GIANT_BINDINGS', 'NO_WOODS', 'BUILDS', 'CROWNLESS', 'GROW', 'GROWN_BUSHES', 'RIFT_FRAME', 'LOOKING_AHEAD', 'NO_LEAP', 'RELAXED', 'NO_SKID', 'AT_EASE', 'PAINTED', 'BOOK_ROW', 'HELD_BOOK_ROW', 'BOOK_CURVES', 'BOOK_FORMATS', 'BOOK_GLIDES', 'CARRIED_AT', 'YARNDINGS', 'KNITTED', 'WOVEN', 'WOVEN_SIGNS', 'RECORDINGS', 'TREE_COILS', 'EYES_LEFT_ALONE', 'WALKING', 'VIEW_PICTURES', 'NO_ECHO', 'QUIET', 'RESTED_MOOD', 'NO_SWELLS', 'LIFE_ROW_FLOATS', 'OPEN_AIR', 'AT_REST', 'AHEAD', 'NO_SHIP', 'HANDS_OFF', 'SHIP_BREAKS', 'ADDED_LIGHT', 'FLOWER_PART', 'ASLEEP', 'SANCTUARY_VERTEX', 'DRY_LIMB', 'SOLID_LAYERS', 'SKY_FRAME', 'STILL', 'GAIT_CLIPS', 'GAIT_CLIP_SWINGS', 'GAIT_CLIP_BODIES', 'NO_LEG_CLIP', 'NO_MEADOW', 'UPRIGHT', 'UNSHIELDED', 'ON_THE_GROUND', 'CALM', 'RESTED', 'PARENT', 'FIGURE_REST', 'REST_POSE', 'REST_TOE_OUT', 'CELL_KINDS', 'MIDNIGHT', 'NOTHING_PLANNED', 'WHOLE_SCREEN', 'SETTINGS', 'SHED_FLOATS', 'TRANSOM', 'HAND_REST', 'EASY_HANDS', 'OPEN_HANDS', 'NO_LOAD', 'HANDS_STILL', 'LEFT_ALONE', 'OAR_AT_REST', 'OPEN_SIGHT', 'ROCK_NAMES', 'PAGE_TITLES', 'TRAIT_WORDS', 'REPLACING', 'HYDRIDES', 'CARRIED', 'UNMOVED', 'NO_LIFE_KEEP', 'TILE_HEADER', 'SIERRA_AND_MOUNT', 'BODIES', 'FEMALE_REST', 'FEMALE_HANDS'];
