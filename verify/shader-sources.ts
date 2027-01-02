import { groundLitWgsl } from '../src/engine/gpu/shaders/ground-lit.wgsl.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import type { PlanetPlan } from '../src/engine/world/planet-recipe.ts';
import { growPlanet } from '../src/engine/world/planet.ts';
import { SUNSET_TOWERS } from '../src/engine/world/cloudscape.ts';
import { cloudscapeFarWgsl, cloudscapeLightWgsl } from '../src/engine/gpu/shaders/cloudscape.wgsl.ts';
import { COMPARED } from './compared-planets.ts';
import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import { clueOnRoot } from '../src/engine/world/clues/clue-walls.ts';
import { shipInkWgsl } from '../src/engine/gpu/shaders/ship-ink.wgsl.ts';
import { FLOATING_BOOK_WGSL } from '../src/engine/gpu/shaders/book.wgsl.ts';
import { heldBookWgsl } from '../src/engine/gpu/shaders/held-book.wgsl.ts';
import { CAVE_WRITING_WGSL } from '../src/engine/gpu/shaders/cave-writing.wgsl.ts';
import { caveRockWgsl } from '../src/engine/gpu/shaders/cave-rock.wgsl.ts';
import { CAVE_GROWTH_WGSL } from '../src/engine/gpu/shaders/cave-growth.wgsl.ts';
import { LANTERN_AIR_WGSL } from '../src/engine/gpu/shaders/lantern-air.wgsl.ts';
import { LANTERN_ROOM_WGSL } from '../src/engine/gpu/shaders/lantern-room.wgsl.ts';
import { BAT_WGSL } from '../src/engine/gpu/shaders/bat.wgsl.ts';
import { rootWritingWgsl } from '../src/engine/gpu/shaders/root-writing.wgsl.ts';
import { carryWgsl, settleWgsl, spinWgsl } from '../src/engine/gpu/shaders/giant-weather.wgsl.ts';
import { VOLUNA_SKY } from '../src/engine/world/planets/voluna.ts';
import { coastBakeWgsl } from '../src/engine/gpu/coast-bake.ts';
import { RIFT_FRAME, RIFT_SALT } from '../src/engine/world/roots/salar.ts';
import { GRADIENT_NOISE_WGSL } from '../src/engine/world/world.wgsl.ts';
import { planRoots } from '../src/engine/world/roots/root-plan.ts';
import { STONE_CAST_WGSL } from '../src/engine/gpu/shaders/roots-cast.wgsl.ts';
import { HOTEL_WGSL } from '../src/engine/gpu/shaders/hotel.wgsl.ts';
import { WALL_WINDOW_WGSL, WINDOW_SHINE_WGSL } from '../src/engine/gpu/shaders/wall-windows.wgsl.ts';
import { RIFT_STREAM_WGSL } from '../src/engine/gpu/shaders/rift-stream.wgsl.ts';
import { chordWgsl } from '../src/engine/gpu/shaders/chord.wgsl.ts';
import { crystalWgsl } from '../src/engine/gpu/shaders/crystal.wgsl.ts';
import { CRYSTALS_IN_CAVES, CRYSTALS_UNDER_ROOTS } from '../src/engine/gpu/shaders/crystal-places.wgsl.ts';
import { FAR_GARDEN_WGSL } from '../src/engine/gpu/shaders/far-garden.wgsl.ts';
import { LIGHT_TREE_WGSL } from '../src/engine/gpu/shaders/light-tree.wgsl.ts';
import { FAR_SPARKS_WGSL } from '../src/engine/gpu/shaders/far-sparks.wgsl.ts';
import { riftSporesWgsl } from '../src/engine/gpu/shaders/rift-spores.wgsl.ts';
import { caveFlowersWgsl, lightFlowersWgsl, riftFlowersWgsl } from '../src/engine/gpu/shaders/root-flower.wgsl.ts';
import { CAVE_WEATHER, RIFT_WEATHER } from '../src/engine/gpu/shaders/lawn-light.wgsl.ts';
import { rootsAirWgsl, rootsStoneWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { FLOATING_WGSL, HALO_WGSL as FLOATING_HALO_WGSL } from '../src/engine/gpu/shaders/floating.wgsl.ts';
import { JUNGLE_CAST_WGSL } from '../src/engine/gpu/shaders/jungle-cast.wgsl.ts';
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
import { GRIT_BAKE_WGSL, GRIT_LEVEL_WGSL } from '../src/engine/gpu/shaders/grit-noise.wgsl.ts';
import { LUMP_BAKE_WGSL } from '../src/engine/gpu/shaders/lump-block.wgsl.ts';
import { worleyWgsl } from '../src/engine/gpu/shaders/cloud-noise.wgsl.ts';
import { compositeWgsl, skyWgsl } from '../src/engine/gpu/shaders/composite.wgsl.ts';
import { BLACKEN_WGSL, HALO_LINE_WGSL, VOID_MASK_WGSL } from '../src/engine/gpu/shaders/halo.wgsl.ts';
import { LENS_RESIDUE_WGSL } from '../src/engine/gpu/shaders/lens-residue.wgsl.ts';
import { TELESCOPE_WGSL } from '../src/engine/gpu/shaders/telescope.wgsl.ts';
import { flyingLensWgsl } from '../src/engine/gpu/shaders/flying-lens.wgsl.ts';
import { PRISM_FLARES_WGSL, PRISM_LIGHTS_WGSL, PRISM_WGSL } from '../src/engine/gpu/shaders/prism.wgsl.ts';
import { BLOOM_SPREAD_WGSL, bloomGatherWgsl, EYE_WGSL, GRADE_WGSL, SETTLE_WGSL, SHAFT_POOL_WGSL, SHAFTS_WGSL } from '../src/engine/gpu/shaders/finish.wgsl.ts';
import { OCCLUSION_POOL_WGSL, OCCLUSION_WGSL } from '../src/engine/gpu/shaders/occlusion.wgsl.ts';
import { COVER_WGSL } from '../src/engine/gpu/shaders/screen.wgsl.ts';
import { PORTAL_WGSL } from '../src/engine/gpu/shaders/portal.wgsl.ts';
import { MOUTH_WGSL } from '../src/engine/gpu/shaders/mouth.wgsl.ts';
import { TIMBER_CAST_WGSL, timberWgsl } from '../src/engine/gpu/shaders/timber.wgsl.ts';
import { gliderWgsl } from '../src/engine/gpu/shaders/glider.wgsl.ts';
import { underSky, UNDER_STONE } from '../src/engine/gpu/shaders/boat-light.wgsl.ts';
import { BOARD_AT } from '../src/engine/gpu/rowboat-pass.ts';
import { rowboatWgsl } from '../src/engine/gpu/shaders/rowboat.wgsl.ts';
import { creatureWgsl } from '../src/engine/gpu/shaders/creature.wgsl.ts';
import { pitWgsl } from '../src/engine/gpu/shaders/pit.wgsl.ts';
import { ruinInkWgsl } from '../src/engine/gpu/shaders/ruin-ink.wgsl.ts';
import { sanctuaryWgsl } from '../src/engine/gpu/shaders/sanctuary.wgsl.ts';
import { WHITE_FLOOR_WGSL, WHITE_SHOWN_WGSL } from '../src/engine/gpu/shaders/white-side.wgsl.ts';
import { WHITE_ROOM_BOX_WGSL, whiteRoomFigureWgsl } from '../src/engine/gpu/shaders/white-room.wgsl.ts';
import { figureWgsl, hiddenFigureWgsl } from '../src/engine/gpu/shaders/figure.wgsl.ts';
import { SAND_STEP_WGSL } from '../src/engine/gpu/shaders/sand.wgsl.ts';
import { glowTreeDrawWgsl } from '../src/engine/gpu/shaders/glow-tree.wgsl.ts';
import { type GrassLayer, type GrassLayout, layoutOf } from '../src/engine/world/grass-field.ts';
import { GRASS_LAYERS } from '../src/engine/world/grass-field.ts';
import { TEMPLE_FIELD, TEMPLE_FLOWERS_NEAR, TEMPLE_GRASS, templeLayoutOf } from '../src/engine/world/temple-flowers.ts';
import { butterflyWgsl } from '../src/engine/gpu/shaders/butterfly.wgsl.ts';
import { OPEN_LAND, sodsIn, TEMPLE_FLOORS, type Weather } from '../src/engine/gpu/shaders/grass-soils.wgsl.ts';
import { CAVE_SPACE } from '../src/engine/world/cave/cave-space.ts';
import { turfOf, turfUnderground } from '../src/engine/world/turf-plan.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { cloudShadeMapWgsl } from '../src/engine/gpu/shaders/cloud-shade.wgsl.ts';
import { fogWgsl } from '../src/engine/gpu/shaders/fog.wgsl.ts';
import { lampLightWgsl, standingLightWgsl } from '../src/engine/gpu/shaders/lamp-light.wgsl.ts';
import { FLOWERS } from '../src/engine/world/flora.ts';
import { FIREFLY_LAYERS } from '../src/engine/world/fireflies.ts';
import { SUNWING_LAYER } from '../src/engine/world/sunwings.ts';
import { SOLID_LAYERS } from '../src/engine/gpu/solid-pass.ts';
import { gardenObjectScatterWgsl } from '../src/engine/gpu/shaders/garden-object.wgsl.ts';
import { snowWildScatterWgsl } from '../src/engine/gpu/shaders/snow-wild.wgsl.ts';
import { spaceWhaleWgsl } from '../src/engine/gpu/shaders/space-whale.wgsl.ts';
import { fireFluidWgsl } from '../src/engine/gpu/shaders/fire-fluid.wgsl.ts';
import { fireWgsl } from '../src/engine/gpu/shaders/fire.wgsl.ts';
import { flameWgsl, shipDragWgsl, shipWgsl } from '../src/engine/gpu/shaders/ship.wgsl.ts';
import { SKIN_BAKE_WGSL, SKIN_SHRINK_WGSL } from '../src/engine/gpu/shaders/ship-skin.wgsl.ts';
import { greatShipWgsl } from '../src/engine/gpu/shaders/great-ship.wgsl.ts';
import { INTERIOR_LAY_WGSL, shipInteriorWgsl } from '../src/engine/gpu/shaders/ship-interior.wgsl.ts';
import { saltFilmWgsl } from '../src/engine/gpu/shaders/salt-mirror.wgsl.ts';
import { FINE_TRAIL_WGSL, LAID_TRAIL_WGSL, LONG_TRAIL_WGSL, SHINING_WGSL } from '../src/engine/gpu/shaders/light-trails.wgsl.ts';
import { farSkyWgsl, hyperdriveWgsl } from '../src/engine/gpu/shaders/hyperdrive.wgsl.ts';
import { plumeWgsl } from '../src/engine/gpu/shaders/plume.wgsl.ts';
import { traceWgsl } from '../src/engine/gpu/shaders/trace.wgsl.ts';
import { meteoriteWgsl } from '../src/engine/gpu/shaders/meteorite.wgsl.ts';
import { raysOverLandWgsl } from '../src/engine/gpu/shaders/sun-rays.wgsl.ts';
import { airshipSilhouetteWgsl, BOAT_SILHOUETTE_WGSL, GIANT_SILHOUETTE_WGSL, GLIDER_SILHOUETTE_WGSL, GREAT_SHIP_SILHOUETTE_WGSL, SHIP_SILHOUETTE_WGSL, whaleSilhouetteWgsl } from '../src/engine/gpu/shaders/silhouettes.wgsl.ts';
import { hullShell } from '../src/engine/world/hull-thrust.ts';
import { hullAirWgsl, hullDustLookWgsl, hullDustWgsl, pickedColoursWgsl } from '../src/engine/gpu/shaders/hull-dust.wgsl.ts';
import { boxFluidWgsl } from '../src/engine/gpu/shaders/box-fluid.wgsl.ts';
import { NEBULA } from '../src/engine/world/space-whale.ts';
import { WHALE_FLUID, whaleFluidWgsl } from '../src/engine/gpu/shaders/whale-fluid.wgsl.ts';
import { whaleNebulaWgsl } from '../src/engine/gpu/shaders/whale-nebula.wgsl.ts';
import { sightWgsl } from '../src/engine/gpu/shaders/sight.wgsl.ts';
import { solidDrawWgsl } from '../src/engine/gpu/shaders/solid-draw.wgsl.ts';
import { fireflyDrawWgsl, fireflyScatterWgsl, fireflyShowsWgsl } from '../src/engine/gpu/shaders/firefly.wgsl.ts';
import { sunwingDrawWgsl, sunwingScatterWgsl } from '../src/engine/gpu/shaders/sunwing.wgsl.ts';
import { sandPillarScatterWgsl } from '../src/engine/gpu/shaders/sand-pillar.wgsl.ts';
import { flowerDrawWgsl, flowerScatterWgsl } from '../src/engine/gpu/shaders/flower.wgsl.ts';
import { FLOWER_FIELDS, TEMPLE_FLOWER_PLANTS } from '../src/engine/gpu/wildflower-pass.ts';
import { wildflowerDrawWgsl, wildflowerScatterWgsl } from '../src/engine/gpu/shaders/wildflower.wgsl.ts';
import { skullMaskWgsl } from '../src/engine/gpu/shaders/skull-mask.wgsl.ts';
import { ponchoWgsl } from '../src/engine/gpu/shaders/poncho.wgsl.ts';
import { humanWgsl } from '../src/engine/gpu/shaders/human.wgsl.ts';
import { wendigoWgsl } from '../src/engine/gpu/shaders/wendigo.wgsl.ts';
import { GIANT } from '../src/engine/life/giant/plan.ts';
import { thrownWaterWgsl } from '../src/engine/gpu/shaders/thrown-water.wgsl.ts';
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
import { farWoodsWgsl } from '../src/engine/gpu/shaders/far-woods.wgsl.ts';
import { fallMistWgsl } from '../src/engine/gpu/shaders/fall-mist.wgsl.ts';
import { motesWgsl } from '../src/engine/gpu/shaders/motes.wgsl.ts';
import { wingVapourWgsl } from '../src/engine/gpu/shaders/wing-vapour.wgsl.ts';
import { goldenMistWgsl } from '../src/engine/gpu/shaders/golden-mist.wgsl.ts';
import { leafFallWgsl } from '../src/engine/gpu/shaders/leaf-fall.wgsl.ts';
import { woodMistPassWgsl } from '../src/engine/gpu/shaders/wood-mist.wgsl.ts';
import { WOOD_CAST_WGSL, woodDrawWgsl, woodStateWgsl } from '../src/engine/gpu/shaders/wood-plants.wgsl.ts';
import { forestDrawWgsl, forestStateWgsl } from '../src/engine/gpu/shaders/forest.wgsl.ts';
import { rockWgsl } from '../src/engine/gpu/shaders/rock.wgsl.ts';
import { riverWgsl } from '../src/engine/gpu/shaders/river.wgsl.ts';
import { templeWgsl } from '../src/engine/gpu/shaders/temple.wgsl.ts';
import { sunShaftsWgsl } from '../src/engine/gpu/shaders/hall-shafts.wgsl.ts';
import { hallDayWgsl } from '../src/engine/gpu/shaders/hall-day.wgsl.ts';
import { STAINED_GLASS_WGSL } from '../src/engine/gpu/shaders/stained-glass.wgsl.ts';
import { masonryWgsl } from '../src/engine/gpu/shaders/masonry.wgsl.ts';
import { PART_BAKE_WGSL, PART_COAT_BAKE_WGSL, PART_LEAN_WGSL } from '../src/engine/gpu/shaders/part-bake.wgsl.ts';
import { faceLeanWgsl } from '../src/engine/gpu/shaders/baked-faces.wgsl.ts';
import { airshipWgsl } from '../src/engine/gpu/shaders/airship.wgsl.ts';
import { CHALET_LIGHT_WGSL } from '../src/engine/gpu/shaders/chalet-light.wgsl.ts';
import { chaletOutdoors } from '../src/engine/gpu/shaders/chalet-outdoors.wgsl.ts';
import { chaletGlassWgsl, chaletWgsl } from '../src/engine/gpu/shaders/chalet.wgsl.ts';
import { STONE_BAKE_WGSL, STONE_LEAN_WGSL } from '../src/engine/gpu/shaders/stone-bake.wgsl.ts';
import { mountainWorksWgsl } from '../src/engine/gpu/shaders/mountain-works.wgsl.ts';
import { PLACED_CAST_WGSL, ROCK_CAST_WGSL } from '../src/engine/gpu/shaders/rock-cast.wgsl.ts';
import { TREE_CAST_WGSL } from '../src/engine/gpu/shaders/tree-cast.wgsl.ts';
import { snowfallWgsl } from '../src/engine/gpu/shaders/snowfall.wgsl.ts';
import { stormDebrisWgsl } from '../src/engine/gpu/shaders/storm-debris.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';

const SEED = 7;
const clouded = (plan: PlanetPlan): PlanetPlan => ({ ...plan, recipe: { ...plan.recipe, clouds: SUNSET_TOWERS } });

const AIRSHIP_OVER: PlanetPlan = { recipe: COMPARED.voluna, seed: SEED };

const laid = ({ recipe }: PlanetPlan, layer: GrassLayer): GrassLayout => layoutOf(layer, recipe.shape.radius);

const alone = (piece: string, asked: string): string => `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
${piece}
@fragment
fn fragmentMain(@builtin(position) at: vec4f) -> @location(0) vec4f {
  return ${asked};
}
`;

const grassOnSods = (name: string, land: PlanetPlan, weather: Weather): Readonly<Record<string, string>> => Object.fromEntries(GRASS_LAYERS.flatMap((layer) => {
  const layout = layoutOf(layer, land.recipe.shape.radius);
  return [[`${name} sown: ${layer.name}`, grassScatterWgsl(land, layout, sodsIn(weather))], [`${name}: ${layer.name}`, grassDrawWgsl(land, layout, sodsIn(weather))]];
}));

const STILL_BOX_WGSL = `
fn slipstreamAt(place: vec3f) -> vec3f {
  return vec3f(0.0);
}
${boxFluidWgsl({ ...WHALE_FLUID, least: NEBULA.least, most: NEBULA.most })}`;

export const shadersOf = (plan: PlanetPlan): Readonly<Record<string, string>> => ({
  terrain: terrainWgsl(plan),
  'terrain beyond the rift': terrainWgsl({ recipe: COMPARED.voluna, seed: plan.seed }),
  'ship skin': SKIN_BAKE_WGSL,
  'ship skin copies': SKIN_SHRINK_WGSL,
  hyperdrive: hyperdriveWgsl(plan),
  'hyperdrive sky': farSkyWgsl(plan),
  rocks: rockWgsl(plan),
  'mountain works': mountainWorksWgsl(plan),
  masonry: masonryWgsl({ recipe: COMPARED.voluna, seed: plan.seed }),
  'stone faces': STONE_BAKE_WGSL,
  'baked leans': faceLeanWgsl([{ relief: 0.01, metres: 1 }]),
  'stone leans': STONE_LEAN_WGSL,
  'part faces': PART_BAKE_WGSL,
  'part coats': PART_COAT_BAKE_WGSL,
  'part leans': PART_LEAN_WGSL,
  chalet: chaletWgsl(chaletOutdoors(plan)),
  'chalet glass': chaletGlassWgsl(chaletOutdoors(plan)),
  airship: airshipWgsl(AIRSHIP_OVER, AIRSHIP_OVER.recipe.airship!.airshipOf(AIRSHIP_OVER.seed)),
  'chalet light': CHALET_LIGHT_WGSL,
  rivers: riverWgsl(plan),
  temples: templeWgsl(plan),
  'hall shafts': sunShaftsWgsl(plan),
  'hall veils': HALL_VEILS_WGSL,
  'hall daylight': hallDayWgsl(plan),
  'cave rock': caveRockWgsl({ recipe: COMPARED.voluna, seed: plan.seed }),
  'cave writing': CAVE_WRITING_WGSL,
  'floating book': FLOATING_BOOK_WGSL,
  'held book': heldBookWgsl(plan),
  'cave growth': CAVE_GROWTH_WGSL,
  'lantern room': LANTERN_ROOM_WGSL,
  'lantern air': LANTERN_AIR_WGSL,
  'cave air': CAVE_AIR_WGSL,
  'giant weather spun': spinWgsl(VOLUNA_SKY),
  'giant weather settled': settleWgsl(VOLUNA_SKY),
  'giant weather carried': carryWgsl(VOLUNA_SKY),
  'salt coast': coastBakeWgsl(GRADIENT_NOISE_WGSL, RIFT_SALT),
  'stone roots': rootsStoneWgsl({ recipe: COMPARED.voluna, seed: plan.seed }),
  'root writing': rootWritingWgsl(clueOnRoot(planRoots()).at),
  ...grassOnSods('root grass', turfOf({ recipe: COMPARED.voluna, seed: plan.seed }), RIFT_WEATHER),
  'far garden': FAR_GARDEN_WGSL,
  'root crystals': crystalWgsl(CRYSTALS_UNDER_ROOTS),
  'cave crystals': crystalWgsl(CRYSTALS_IN_CAVES),
  'tree of light': LIGHT_TREE_WGSL,
  'straight tunnel': chordWgsl(RIFT_FRAME),
  'far sparks': FAR_SPARKS_WGSL,
  ...grassOnSods('sanctuary grass', turfOf(plan), OPEN_LAND.weather),
  ...grassOnSods('cave grass', turfUnderground({ recipe: COMPARED.voluna, seed: plan.seed }, CAVE_SPACE.radius), CAVE_WEATHER),
  'root flowers': riftFlowersWgsl(plan.seed),
  'cave flowers': caveFlowersWgsl(plan.seed),
  'light flowers': lightFlowersWgsl(plan.seed),
  jungle: JUNGLE_WGSL,
  'jungle cast': JUNGLE_CAST_WGSL,
  'stone cast': STONE_CAST_WGSL,
  floating: FLOATING_WGSL,
  halos: FLOATING_HALO_WGSL,
  'root mist': rootsAirWgsl({ recipe: COMPARED.voluna, seed: plan.seed }, { isClosing: false }),
  'rift spores': riftSporesWgsl(),
  'rift stream': RIFT_STREAM_WGSL,
  hotel: HOTEL_WGSL,
  'wall windows': WALL_WINDOW_WGSL,
  'window shine': WINDOW_SHINE_WGSL,
  'closing root mist': rootsAirWgsl({ recipe: COMPARED.voluna, seed: plan.seed }, { isClosing: true }),
  'cave bats': BAT_WGSL,
  'cave mouth': caveMouthWgsl(plan),
  gallery: GALLERY_WGSL,
  'gallery works': GALLERY_WORK_WGSL,
  'gallery works made smaller': GALLERY_SHRINK_WGSL,
  'gallery views': GALLERY_VIEW_WGSL,
  'stained glass': STAINED_GLASS_WGSL,
  'rock cast': ROCK_CAST_WGSL,
  'placed cast': PLACED_CAST_WGSL,
  snowfall: snowfallWgsl(plan),
  'storm debris': stormDebrisWgsl(plan),
  'white side': WHITE_FLOOR_WGSL,
  'white side, shown': WHITE_SHOWN_WGSL,
  'white room': WHITE_ROOM_BOX_WGSL,
  'white room being': whiteRoomFigureWgsl(FIGURE_BONES.length),
  figure: figureWgsl(plan, FIGURE_BONES.length),
  'hidden figure': hiddenFigureWgsl(plan, FIGURE_BONES.length),
  creatures: creatureWgsl(plan),
  rowboats: rowboatWgsl(underSky(plan), BOARD_AT),
  'rowboats under the stone': rowboatWgsl(UNDER_STONE, BOARD_AT),
  glider: gliderWgsl(plan),
  'flying lens': flyingLensWgsl(plan),
  timber: timberWgsl(plan),
  'timber cast': TIMBER_CAST_WGSL,
  wendigo: wendigoWgsl(plan),
  human: humanWgsl(plan, FIGURE_BONES.length),
  'skull mask': skullMaskWgsl(plan),
  poncho: ponchoWgsl(plan),
  embers: emberWgsl(plan, EMBER_DUSK.shownSites, EMBER_DUSK.embersEach),
  medusas: medusaWgsl(),
  'medusa sway': medusaStepWgsl(),
  nightwings: nightwingWgsl(plan),
  giants: giantWgsl(plan, GIANT.height),
  'giant water': shedWaterWgsl(plan),
  'thrown water': thrownWaterWgsl(plan),
  brea: breaWgsl(plan, MOST_BLOTS),
  'space whales': spaceWhaleWgsl(plan),
  meteorites: meteoriteWgsl(plan),
  ships: shipWgsl(plan),
  fires: fireWgsl(plan),
  'fires over voluna': fireWgsl({ recipe: COMPARED.voluna, seed: plan.seed }),
  'ship flames': flameWgsl(plan),
  'ship drag': shipDragWgsl(),
  'great ship': greatShipWgsl(plan),
  'ship interior': shipInteriorWgsl(plan),
  'ship interior writing': shipInkWgsl(plan),
  'ship interior laid': INTERIOR_LAY_WGSL,
  plumes: plumeWgsl(plan, 0.05),
  traces: traceWgsl(plan),
  'whale silhouette': whaleSilhouetteWgsl(plan),
  'ship silhouette': SHIP_SILHOUETTE_WGSL,
  'great ship silhouette': GREAT_SHIP_SILHOUETTE_WGSL,
  'giant silhouette': GIANT_SILHOUETTE_WGSL,
  'boat silhouette': BOAT_SILHOUETTE_WGSL,
  'glider silhouette': GLIDER_SILHOUETTE_WGSL,
  'airship silhouette': airshipSilhouetteWgsl(COMPARED.voluna.airship!.airshipOf(plan.seed)),
  'rays over land': raysOverLandWgsl({ recipe: COMPARED.voluna, seed: plan.seed }),
  'box fluid': STILL_BOX_WGSL,
  'whale fluid': whaleFluidWgsl(),
  'fire fluid': fireFluidWgsl(),
  'hull air': hullAirWgsl(),
  'hull dust': hullDustWgsl(hullShell().length),
  'picked colours': pickedColoursWgsl(),
  'hull dust look': hullDustLookWgsl(),
  'whale nebula': whaleNebulaWgsl(plan),
  sanctuary: sanctuaryWgsl(plan),
  'ruin writing': ruinInkWgsl(plan),
  forest: forestDrawWgsl(plan),
  'far woods': farWoodsWgsl(plan),
  woods: woodDrawWgsl(plan),
  'woods state': woodStateWgsl(plan),
  'woods cast': WOOD_CAST_WGSL,
  'fall mist': fallMistWgsl({ recipe: COMPARED.voluna, seed: plan.seed }) ?? '',
  motes: motesWgsl({ recipe: COMPARED.voluna, seed: plan.seed }) ?? '',
  'golden mist': goldenMistWgsl({ recipe: COMPARED.voluna, seed: plan.seed }) ?? '',
  'plumes over voluna': plumeWgsl({ recipe: COMPARED.voluna, seed: plan.seed }, 0.05),
  'wing vapour': wingVapourWgsl({ recipe: COMPARED.voluna, seed: plan.seed }) ?? '',
  'leaf fall': leafFallWgsl({ recipe: COMPARED.voluna, seed: plan.seed }) ?? '',
  'wood mist': woodMistPassWgsl({ recipe: COMPARED.voluna, seed: plan.seed }) ?? '',
  'forest state': forestStateWgsl(plan),
  'tree cast': TREE_CAST_WGSL,
  'cloud shade': cloudShadeMapWgsl(plan),
  'cloudscape light': cloudscapeLightWgsl(SUNSET_TOWERS, plan.recipe.shape.radius),
  'cloudscape sky': skyWgsl(clouded(plan)),
  'far clouds alone': alone(cloudscapeFarWgsl(SUNSET_TOWERS, plan, { group: 0, shell: 1, sampler: 2 }), 'cloudsFar(at.xyz, at.zyx, at.w, at.xzy, at.xxx, at.yyy, at.zzz, at.x)'),
  'ground light alone': alone(groundLitWgsl(plan, { group: 0, transmittance: 1, sampler: 2 }), 'vec4f(groundLit(at.xyz, at.zyx, at.xxx, at.y, at.z, at.w), 1.0)'),
  'cloudscape shade': cloudShadeMapWgsl(clouded(plan)),
  'cloudscape composite': compositeWgsl(clouded(plan)),
  pits: pitWgsl(plan),
  portal: PORTAL_WGSL,
  mouth: MOUTH_WGSL,
  composite: compositeWgsl(plan),
  sky: skyWgsl(plan),
  'salt film': saltFilmWgsl(plan),
  fog: fogWgsl(plan),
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
  telescope: TELESCOPE_WGSL,
  'lens residue': LENS_RESIDUE_WGSL,
  'black being': BLACKEN_WGSL,
  'void mask': VOID_MASK_WGSL,
  halo: HALO_LINE_WGSL,
  'light trails shining': SHINING_WGSL,
  'light trails fine': FINE_TRAIL_WGSL,
  'light trails long': LONG_TRAIL_WGSL,
  'light trails': LAID_TRAIL_WGSL,
  ...Object.fromEntries(GRASS_LAYERS.flatMap((layer) => [
    [`grass scatter ${layer.name}`, grassScatterWgsl(plan, laid(plan, layer))],
    [`grass ${layer.name}`, grassDrawWgsl(plan, laid(plan, layer))],
  ])),
  ...Object.fromEntries(TEMPLE_GRASS.map((layer) => templeLayoutOf(layer, plan.recipe.shape.radius)).flatMap((layout) => [
    [`${layout.layer.name} scatter`, grassScatterWgsl(plan, layout, TEMPLE_FLOORS)],
    [layout.layer.name, grassDrawWgsl(plan, layout, TEMPLE_FLOORS)],
  ])),
  'temple flowers scatter': wildflowerScatterWgsl(plan, templeLayoutOf(TEMPLE_FLOWERS_NEAR, plan.recipe.shape.radius), TEMPLE_FLOWER_PLANTS.shapes.meshes.length, TEMPLE_FIELD),
  'temple flowers': wildflowerDrawWgsl(plan, templeLayoutOf(TEMPLE_FLOWERS_NEAR, plan.recipe.shape.radius), TEMPLE_FIELD),
  butterflies: butterflyWgsl(plan),
  'flower scatter': flowerScatterWgsl(plan, laid(plan, FLOWERS)),
  ...Object.fromEntries(FLOWER_FIELDS.flatMap(({ layer, shapes }) => [
    [`${layer.name} scatter`, wildflowerScatterWgsl(plan, laid(plan, layer), shapes.meshes.length)],
    [layer.name, wildflowerDrawWgsl(plan, laid(plan, layer))],
  ])),
  flowers: flowerDrawWgsl(plan, laid(plan, FLOWERS)),
  'sand solid scatter': sandPillarScatterWgsl(plan, laid(plan, SOLID_LAYERS.sand.layer), 1),
  'sand solids': solidDrawWgsl(plan, SOLID_LAYERS.sand.set),
  ...Object.fromEntries(FIREFLY_LAYERS.flatMap((layer) => [
    [`${layer.name} scatter`, fireflyScatterWgsl(plan, laid(plan, layer))],
    [`sight of the ${layer.name}`, sightWgsl({ radii: [1], reaches: [100], each: 64, vectors: 2, argsEach: 4, casts: false, showsWgsl: fireflyShowsWgsl(laid(plan, layer)) })],
    [layer.name, fireflyDrawWgsl(plan, laid(plan, layer))],
    [`${layer.name} in fog`, fireflyDrawWgsl(plan, laid(plan, layer), true)],
  ])),
  'sunwing scatter': sunwingScatterWgsl(plan, laid(plan, SUNWING_LAYER)),
  sunwings: sunwingDrawWgsl(plan, laid(plan, SUNWING_LAYER)),
  'garden solid scatter': gardenObjectScatterWgsl(growPlanet(plan), laid(plan, SOLID_LAYERS.garden.layer), 1),
  sight: sightWgsl({ radii: [1, 2], reaches: [100, 60], farFrom: [12, 28], each: 64, vectors: 3, argsEach: 5, casts: true }),
  'sight of the grass': sightWgsl({ radii: [1], reaches: [30], goneFrom: 24, each: 64, nearEach: 64, farFrom: [3], vectors: 4, argsEach: 4, casts: true, followsLens: true }),
  'garden solids': solidDrawWgsl(plan, SOLID_LAYERS.garden.set),
  'snow solid scatter': snowWildScatterWgsl(plan, laid(plan, SOLID_LAYERS.snow.layer)),
  'garden lamp light': lampLightWgsl(plan, SOLID_LAYERS.garden.set),
  'snow lamp light': lampLightWgsl(plan, SOLID_LAYERS.snow.set),
  'standing lamp light': standingLightWgsl(plan),
  'snow solids': solidDrawWgsl(plan, SOLID_LAYERS.snow.set),
  'sand bed': SAND_STEP_WGSL,
  'tree strands': glowTreeDrawWgsl(),
  'height bake': bakeWgsl(plan),
  'surface bake': surfaceBakeWgsl(plan),
  'valley lid bake': valleyBakeWgsl(plan),
  transmittance: transmittanceBakeWgsl(),
  'multiple scattering': multiScatteringBakeWgsl(),
  'grit bake': GRIT_BAKE_WGSL,
  'lump bake': LUMP_BAKE_WGSL,
  'grit levels': GRIT_LEVEL_WGSL,
  worley: worleyWgsl([4, 8, 16, 32], SEED),
});

export const SHADERS = shadersOf(firstPlan(SEED));
