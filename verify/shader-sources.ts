import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import { clueOnRoot } from '../src/engine/world/clues/clue-walls.ts';
import { clueStoneWgsl } from '../src/engine/gpu/shaders/clue-stone.wgsl.ts';
import { shipInkWgsl } from '../src/engine/gpu/shaders/ship-ink.wgsl.ts';
import { FLOATING_BOOK_WGSL } from '../src/engine/gpu/shaders/book.wgsl.ts';
import { heldBookWgsl } from '../src/engine/gpu/shaders/held-book.wgsl.ts';
import { CAVE_WRITING_WGSL } from '../src/engine/gpu/shaders/cave-writing.wgsl.ts';
import { CAVE_ROCK_WGSL } from '../src/engine/gpu/shaders/cave-rock.wgsl.ts';
import { CAVE_GROWTH_WGSL } from '../src/engine/gpu/shaders/cave-growth.wgsl.ts';
import { BAT_WGSL } from '../src/engine/gpu/shaders/bat.wgsl.ts';
import { ROOM_CHISEL_WGSL, roomLampWgsl, roomsWgsl, roomWritingWgsl } from '../src/engine/gpu/shaders/rooms.wgsl.ts';
import { planRoots } from '../src/engine/world/roots/root-plan.ts';
import { ROOTS_AIR_WGSL, ROOTS_GRASS_WGSL, rootsStoneWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { FLOATING_WGSL, HALO_WGSL as FLOATING_HALO_WGSL } from '../src/engine/gpu/shaders/floating.wgsl.ts';
import { JUNGLE_WGSL } from '../src/engine/gpu/shaders/jungle.wgsl.ts';
import { CAVE_AIR_WGSL } from '../src/engine/gpu/shaders/cave-air.wgsl.ts';
import { caveMouthWgsl } from '../src/engine/gpu/shaders/cave-mouth.wgsl.ts';
import { GALLERY_WGSL } from '../src/engine/gpu/shaders/gallery.wgsl.ts';
import { GALLERY_VIEW_WGSL } from '../src/engine/gpu/shaders/gallery-view.wgsl.ts';
import { GALLERY_SHRINK_WGSL, GALLERY_WORK_WGSL } from '../src/engine/gpu/shaders/gallery-work.wgsl.ts';
import { mirrorShader, moleculeShader } from '../src/engine/gpu/shaders/molecule.wgsl.ts';
import { FIGURE_BONES } from '../src/engine/body/figure-rig.ts';
import { bakeWgsl } from '../src/engine/gpu/height-bake.ts';
import { surfaceBakeWgsl } from '../src/engine/gpu/surface-bake.ts';
import { valleyBakeWgsl } from '../src/engine/gpu/valley-mist.ts';
import { multiScatteringBakeWgsl, transmittanceBakeWgsl } from '../src/engine/gpu/shaders/atmosphere-bake.wgsl.ts';
import { worleyWgsl } from '../src/engine/gpu/shaders/cloud-noise.wgsl.ts';
import { compositeWgsl, skyWgsl } from '../src/engine/gpu/shaders/composite.wgsl.ts';
import { HALO_LINE_WGSL, VOID_MASK_WGSL } from '../src/engine/gpu/shaders/halo.wgsl.ts';
import { GLASS_LIGHT_WGSL, GLASS_WGSL } from '../src/engine/gpu/shaders/glass.wgsl.ts';
import { PRISM_FLARES_WGSL, PRISM_LIGHTS_WGSL, PRISM_WGSL } from '../src/engine/gpu/shaders/prism.wgsl.ts';
import { BLOOM_SPREAD_WGSL, bloomGatherWgsl, EYE_WGSL, GRADE_WGSL, SETTLE_WGSL, SHAFT_POOL_WGSL, SHAFTS_WGSL } from '../src/engine/gpu/shaders/finish.wgsl.ts';
import { OCCLUSION_POOL_WGSL, OCCLUSION_WGSL } from '../src/engine/gpu/shaders/occlusion.wgsl.ts';
import { COVER_WGSL } from '../src/engine/gpu/shaders/screen.wgsl.ts';
import { PORTAL_WGSL } from '../src/engine/gpu/shaders/portal.wgsl.ts';
import { MOUTH_WGSL } from '../src/engine/gpu/shaders/mouth.wgsl.ts';
import { TIMBER_CAST_WGSL, timberWgsl } from '../src/engine/gpu/shaders/timber.wgsl.ts';
import { gliderWgsl } from '../src/engine/gpu/shaders/glider.wgsl.ts';
import { rowboatWgsl } from '../src/engine/gpu/shaders/rowboat.wgsl.ts';
import { creatureWgsl } from '../src/engine/gpu/shaders/creature.wgsl.ts';
import { pitWgsl } from '../src/engine/gpu/shaders/pit.wgsl.ts';
import { sanctuaryWgsl } from '../src/engine/gpu/shaders/sanctuary.wgsl.ts';
import { WHITE_FLOOR_WGSL, WHITE_SHOWN_WGSL } from '../src/engine/gpu/shaders/white-side.wgsl.ts';
import { WHITE_ROOM_BOX_WGSL, whiteRoomFigureWgsl } from '../src/engine/gpu/shaders/white-room.wgsl.ts';
import { figureWgsl } from '../src/engine/gpu/shaders/figure.wgsl.ts';
import { SAND_STEP_WGSL } from '../src/engine/gpu/shaders/sand.wgsl.ts';
import { glowTreeDrawWgsl } from '../src/engine/gpu/shaders/glow-tree.wgsl.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { ALL_GRASS } from '../src/engine/world/sand-grass.ts';
import { butterflyWgsl } from '../src/engine/gpu/shaders/butterfly.wgsl.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { CLOUD_SHADE_MAP_WGSL } from '../src/engine/gpu/shaders/cloud-shade.wgsl.ts';
import { fogWgsl } from '../src/engine/gpu/shaders/fog.wgsl.ts';
import { lampLightWgsl } from '../src/engine/gpu/shaders/lamp-light.wgsl.ts';
import { FLOWER_LAYOUT } from '../src/engine/gpu/flower-pass.ts';
import { LANDMARK_LAYOUT } from '../src/engine/gpu/landmark-pass.ts';
import { FIREFLY_LAYOUT } from '../src/engine/gpu/firefly-pass.ts';
import { SOLID_LAYERS } from '../src/engine/gpu/solid-pass.ts';
import { gardenObjectScatterWgsl } from '../src/engine/gpu/shaders/garden-object.wgsl.ts';
import { snowWildScatterWgsl } from '../src/engine/gpu/shaders/snow-wild.wgsl.ts';
import { spaceWhaleWgsl } from '../src/engine/gpu/shaders/space-whale.wgsl.ts';
import { flameWgsl, shipDragWgsl, shipWgsl } from '../src/engine/gpu/shaders/ship.wgsl.ts';
import { SKIN_BAKE_WGSL, SKIN_SHRINK_WGSL } from '../src/engine/gpu/shaders/ship-skin.wgsl.ts';
import { greatShipWgsl } from '../src/engine/gpu/shaders/great-ship.wgsl.ts';
import { INTERIOR_LAY_WGSL, shipInteriorWgsl } from '../src/engine/gpu/shaders/ship-interior.wgsl.ts';
import { saltFilmWgsl } from '../src/engine/gpu/shaders/salt-mirror.wgsl.ts';
import { farSkyWgsl, hyperdriveWgsl } from '../src/engine/gpu/shaders/hyperdrive.wgsl.ts';
import { plumeWgsl } from '../src/engine/gpu/shaders/plume.wgsl.ts';
import { traceWgsl } from '../src/engine/gpu/shaders/trace.wgsl.ts';
import { meteoriteWgsl } from '../src/engine/gpu/shaders/meteorite.wgsl.ts';
import { whaleShadeWgsl } from '../src/engine/gpu/shaders/sun-rays.wgsl.ts';
import { whaleFluidWgsl } from '../src/engine/gpu/shaders/whale-fluid.wgsl.ts';
import { whaleNebulaWgsl } from '../src/engine/gpu/shaders/whale-nebula.wgsl.ts';
import { sightWgsl } from '../src/engine/gpu/shaders/sight.wgsl.ts';
import { solidDrawWgsl } from '../src/engine/gpu/shaders/solid-draw.wgsl.ts';
import { fireflyDrawWgsl, fireflyScatterWgsl } from '../src/engine/gpu/shaders/firefly.wgsl.ts';
import { landmarkDrawWgsl, landmarkScatterWgsl } from '../src/engine/gpu/shaders/landmark.wgsl.ts';
import { flowerDrawWgsl, flowerScatterWgsl } from '../src/engine/gpu/shaders/flower.wgsl.ts';
import { wendigoWgsl } from '../src/engine/gpu/shaders/wendigo.wgsl.ts';
import { GIANT } from '../src/engine/life/giant/plan.ts';
import { shedWaterWgsl } from '../src/engine/gpu/shaders/shed-water.wgsl.ts';
import { giantWgsl } from '../src/engine/gpu/shaders/giant.wgsl.ts';
import { breaWgsl } from '../src/engine/gpu/shaders/brea.wgsl.ts';
import { EMBER_DUSK } from '../src/engine/world/ember-dusk.ts';
import { nightwingWgsl } from '../src/engine/gpu/shaders/nightwing.wgsl.ts';
import { emberWgsl } from '../src/engine/gpu/shaders/ember.wgsl.ts';
import { HALL_VEILS_WGSL } from '../src/engine/gpu/shaders/hall-veils.wgsl.ts';
import { medusaWgsl } from '../src/engine/gpu/shaders/medusa.wgsl.ts';
import { medusaStepWgsl } from '../src/engine/gpu/shaders/medusa-step.wgsl.ts';
import { MOST_BLOTS } from '../src/engine/gpu/brea-pass.ts';
import { forestDrawWgsl, forestStateWgsl } from '../src/engine/gpu/shaders/forest.wgsl.ts';
import { rockWgsl } from '../src/engine/gpu/shaders/rock.wgsl.ts';
import { templeWgsl } from '../src/engine/gpu/shaders/temple.wgsl.ts';
import { sunShaftsWgsl } from '../src/engine/gpu/shaders/hall-shafts.wgsl.ts';
import { hallDayWgsl } from '../src/engine/gpu/shaders/hall-day.wgsl.ts';
import { STAINED_GLASS_WGSL } from '../src/engine/gpu/shaders/stained-glass.wgsl.ts';
import { mountainWorksWgsl } from '../src/engine/gpu/shaders/mountain-works.wgsl.ts';
import { ROCK_CAST_WGSL } from '../src/engine/gpu/shaders/rock-cast.wgsl.ts';
import { TREE_CAST_WGSL } from '../src/engine/gpu/shaders/tree-cast.wgsl.ts';
import { snowfallWgsl } from '../src/engine/gpu/shaders/snowfall.wgsl.ts';
import { stormDebrisWgsl } from '../src/engine/gpu/shaders/storm-debris.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';

const SEED = 7;
const { rooms: ROOMS_PLANNED } = planRoots();

export const SHADERS: Readonly<Record<string, string>> = {
  terrain: terrainWgsl(firstPlan(SEED)),
  'ship skin': SKIN_BAKE_WGSL,
  'ship skin copies': SKIN_SHRINK_WGSL,
  hyperdrive: hyperdriveWgsl(firstPlan(SEED)),
  'hyperdrive sky': farSkyWgsl(firstPlan(SEED)),
  rocks: rockWgsl(firstPlan(SEED)),
  'mountain works': mountainWorksWgsl(firstPlan(SEED)),
  temples: templeWgsl(firstPlan(SEED)),
  'hall shafts': sunShaftsWgsl(firstPlan(SEED)),
  'hall veils': HALL_VEILS_WGSL,
  'hall daylight': hallDayWgsl(firstPlan(SEED)),
  'cave rock': CAVE_ROCK_WGSL,
  'cave writing': CAVE_WRITING_WGSL,
  'floating book': FLOATING_BOOK_WGSL,
  'held book': heldBookWgsl(firstPlan(SEED)),
  'cave growth': CAVE_GROWTH_WGSL,
  'cave air': CAVE_AIR_WGSL,
  'stone roots': rootsStoneWgsl(roomsWgsl(ROOMS_PLANNED)),
  'room lamps': roomLampWgsl(ROOMS_PLANNED),
  'room writing': roomWritingWgsl(clueOnRoot(planRoots()).at),
  'room chisel': ROOM_CHISEL_WGSL,
  'root grass': ROOTS_GRASS_WGSL,
  jungle: JUNGLE_WGSL,
  floating: FLOATING_WGSL,
  halos: FLOATING_HALO_WGSL,
  'root mist': ROOTS_AIR_WGSL,
  'cave bats': BAT_WGSL,
  'cave mouth': caveMouthWgsl(firstPlan(SEED)),
  gallery: GALLERY_WGSL,
  'gallery works': GALLERY_WORK_WGSL,
  'gallery works made smaller': GALLERY_SHRINK_WGSL,
  'gallery views': GALLERY_VIEW_WGSL,
  'stained glass': STAINED_GLASS_WGSL,
  'rock cast': ROCK_CAST_WGSL,
  snowfall: snowfallWgsl(firstPlan(SEED)),
  'storm debris': stormDebrisWgsl(firstPlan(SEED)),
  'white side': WHITE_FLOOR_WGSL,
  'white side, shown': WHITE_SHOWN_WGSL,
  'white room': WHITE_ROOM_BOX_WGSL,
  'white room being': whiteRoomFigureWgsl(FIGURE_BONES.length),
  figure: figureWgsl(firstPlan(SEED), FIGURE_BONES.length),
  creatures: creatureWgsl(firstPlan(SEED)),
  rowboats: rowboatWgsl(firstPlan(SEED)),
  glider: gliderWgsl(firstPlan(SEED)),
  timber: timberWgsl(firstPlan(SEED)),
  'timber cast': TIMBER_CAST_WGSL,
  wendigo: wendigoWgsl(firstPlan(SEED)),
  embers: emberWgsl(firstPlan(SEED), EMBER_DUSK.shownSites, EMBER_DUSK.embersEach),
  medusas: medusaWgsl(),
  'medusa sway': medusaStepWgsl(),
  nightwings: nightwingWgsl(firstPlan(SEED)),
  giants: giantWgsl(firstPlan(SEED), GIANT.height),
  'giant water': shedWaterWgsl(firstPlan(SEED)),
  brea: breaWgsl(firstPlan(SEED), MOST_BLOTS),
  'space whales': spaceWhaleWgsl(firstPlan(SEED)),
  meteorites: meteoriteWgsl(firstPlan(SEED)),
  ships: shipWgsl(firstPlan(SEED)),
  'ship flames': flameWgsl(firstPlan(SEED)),
  'ship drag': shipDragWgsl(),
  'great ship': greatShipWgsl(firstPlan(SEED)),
  'ship interior': shipInteriorWgsl(firstPlan(SEED)),
  'ship interior writing': shipInkWgsl(firstPlan(SEED)),
  clues: clueStoneWgsl(firstPlan(SEED)),
  'ship interior laid': INTERIOR_LAY_WGSL,
  plumes: plumeWgsl(firstPlan(SEED), 0.05),
  traces: traceWgsl(firstPlan(SEED)),
  'whale shade': whaleShadeWgsl(firstPlan(SEED)),
  'whale fluid': whaleFluidWgsl(),
  'whale nebula': whaleNebulaWgsl(firstPlan(SEED)),
  sanctuary: sanctuaryWgsl(firstPlan(SEED)),
  forest: forestDrawWgsl(firstPlan(SEED)),
  'forest state': forestStateWgsl(firstPlan(SEED)),
  'tree cast': TREE_CAST_WGSL,
  'cloud shade': CLOUD_SHADE_MAP_WGSL,
  pits: pitWgsl(firstPlan(SEED)),
  portal: PORTAL_WGSL,
  mouth: MOUTH_WGSL,
  composite: compositeWgsl(firstPlan(SEED)),
  sky: skyWgsl(firstPlan(SEED)),
  'salt film': saltFilmWgsl(firstPlan(SEED)),
  fog: fogWgsl(firstPlan(SEED)),
  'screen cover': COVER_WGSL,
  occlusion: OCCLUSION_WGSL,
  'occlusion pool': OCCLUSION_POOL_WGSL,
  settle: SETTLE_WGSL,
  'bloom bright': bloomGatherWgsl(true),
  'bloom gather': bloomGatherWgsl(false),
  'bloom spread': BLOOM_SPREAD_WGSL,
  'sun shafts': SHAFTS_WGSL,
  'sun shafts pool': SHAFT_POOL_WGSL,
  eye: EYE_WGSL,
  grade: GRADE_WGSL,
  'prism lights': PRISM_LIGHTS_WGSL,
  'prism flares': PRISM_FLARES_WGSL,
  molecule: moleculeShader,
  moleculeMirror: mirrorShader,
  prism: PRISM_WGSL,
  'glass light': GLASS_LIGHT_WGSL,
  glass: GLASS_WGSL,
  'void mask': VOID_MASK_WGSL,
  halo: HALO_LINE_WGSL,
  ...Object.fromEntries(ALL_GRASS.flatMap((layer) => [
    [`grass scatter ${layer.name}`, grassScatterWgsl(firstPlan(SEED), layoutOf(layer))],
    [`grass ${layer.name}`, grassDrawWgsl(firstPlan(SEED), layoutOf(layer))],
  ])),
  butterflies: butterflyWgsl(firstPlan(SEED)),
  'flower scatter': flowerScatterWgsl(firstPlan(SEED), FLOWER_LAYOUT),
  flowers: flowerDrawWgsl(firstPlan(SEED), FLOWER_LAYOUT),
  'landmark scatter': landmarkScatterWgsl(firstPlan(SEED), LANDMARK_LAYOUT),
  landmarks: landmarkDrawWgsl(firstPlan(SEED), LANDMARK_LAYOUT),
  'firefly scatter': fireflyScatterWgsl(firstPlan(SEED), FIREFLY_LAYOUT),
  fireflies: fireflyDrawWgsl(firstPlan(SEED), FIREFLY_LAYOUT),
  'garden solid scatter': gardenObjectScatterWgsl(firstPlan(SEED), SOLID_LAYERS.garden.layout),
  sight: sightWgsl({ radii: [1, 2], reaches: [100, 60], farFrom: [12, 28], each: 64, vectors: 3, argsEach: 5, casts: true }),
  'garden solids': solidDrawWgsl(firstPlan(SEED), SOLID_LAYERS.garden.set),
  'snow solid scatter': snowWildScatterWgsl(firstPlan(SEED), SOLID_LAYERS.snow.layout),
  'garden lamp light': lampLightWgsl(firstPlan(SEED), SOLID_LAYERS.garden.set),
  'snow lamp light': lampLightWgsl(firstPlan(SEED), SOLID_LAYERS.snow.set),
  'snow solids': solidDrawWgsl(firstPlan(SEED), SOLID_LAYERS.snow.set),
  'sand bed': SAND_STEP_WGSL,
  'tree strands': glowTreeDrawWgsl(),
  'height bake': bakeWgsl(firstPlan(SEED)),
  'surface bake': surfaceBakeWgsl(firstPlan(SEED)),
  'valley lid bake': valleyBakeWgsl(firstPlan(SEED)),
  transmittance: transmittanceBakeWgsl(),
  'multiple scattering': multiScatteringBakeWgsl(),
  worley: worleyWgsl([4, 8, 16, 32], SEED),
};
