/** @central Owns every GPU resource and pass, writes the per-view frame uniform, and hands views to the view pipeline. Work done once per frame is uploaded and recorded in `render`; work done once per view lives in view-pipeline.ts. */
import type { Patient } from '../math/patience.ts';
import { filmOf, pixelAngle } from '../techniques/index.ts';
import type { FigureShape } from './figure-shape.ts';
import { isReady, partLast, partLater, partOf } from './late-pipeline.ts';
import type { TreeSite } from '../world/glow-tree.ts';
import type { GroundMap } from '../world/ground-map.ts';
import { createButterflyPass } from './butterfly-pass.ts';
import { type Planet, surfaceRadius } from '../world/planet.ts';
import type { SandPillars } from '../world/sand-pillars.ts';
import type { Place } from '../mappings/places/index.ts';
import { landPlaceAt } from '../world/land-place.ts';
import { add, dot, length as metres, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { GiantAsset } from '../life/giant/rig.ts';
import type { Passage } from '../world/portal.ts';
import type { Rocks } from '../world/rocks.ts';
import type { SierraTrail } from '../world/sierra-trails.ts';
import { gardenGiant, GIANT_STATUE } from '../mesh/giant-statue.ts';
import type { Raise } from '../mesh/raised.ts';
import { courtMasses } from '../mesh/temple-courts.ts';
import { templeShell } from '../mesh/temple-shell.ts';
import type { Drape } from '../world/hangings.ts';
import type { Temple } from '../world/temple.ts';
import { templeMeadowParts } from './temple-meadow-pass.ts';
import { createTemplePass } from './temple-pass.ts';
import { createBookShelf } from './book-shelf.ts';
import { createHeldBookPass } from './held-book-pass.ts';
import { dayInCaves } from './cave-day.ts';
import { createCavePass } from './cave-pass.ts';
import { createCaveMouthPass, createMouthShade, createMouthShelf } from './cave-mouth-pass.ts';
import type { GalleryWork } from './gallery-works.ts';
import type { CaveLoad } from '../mesh/cave/cave-load.ts';
import type { CaveView } from '../world/cave/cave-view.ts';
import type { RootLand, RootLoad } from '../mesh/roots/root-load.ts';
import type { RootsView } from '../world/roots/root-view.ts';
import { VOLUNA_FILM } from './salt-mirror.ts';
import { clearedOfDistance, NOTHING_CLEARED } from '../world/roots/rift-haze.ts';
import { overFilm, surfaceLight, type SurfaceLight } from '../world/roots/surface-light.ts';
import { createRootsPass } from './roots-pass.ts';
import { underSky } from './shaders/boat-light.wgsl.ts';
import { ROOTS_LOOK } from './shaders/roots.wgsl.ts';
import { createBridgeShelf, createMasonryShelfPatiently } from './bridge-works.ts';
import { createMasonryPass } from './masonry-pass.ts';
import { createRiverPass } from './river-pass.ts';
import { createAirshipPass, layAirshipPatiently } from './airship-pass.ts';
import { createChaletPass, createChaletShelf } from './chalet-pass.ts';
import { chaletOutdoors } from './shaders/chalet-outdoors.wgsl.ts';
import { createMountainWorksPass, createTempleCasts, createTrailShelf, createWorksShade, drawnTogether } from './mountain-works-pass.ts';
import { DAY_SECONDS } from '../world/sky.ts';
import { bankOf, mistOn, type PlanetWoods } from '../world/woodland/index.ts';
import type { Whale } from '../world/space-whale.ts';
import { createRowboatShelf, isUnderStone } from './rowboat-pass.ts';
import { castingTogether, createTimberPass, createTimberShade } from './timber-pass.ts';
import { createTimberShelf } from './timber-shelf.ts';
import type { Timberwork } from '../world/timberwork.ts';
import { createRockPainter } from './rock-pass.ts';
import { createRockShade } from './rock-shade.ts';
import { createRockShelf } from './rock-shelf.ts';
import type { WhaleAsset } from '../world/whale-rig.ts';
import { createAtmosphereLuts } from './atmosphere-luts.ts';
import { CASTER_FLOATS, packBodyCasters, packSail } from './casters.ts';
import { createFlyingLensPass } from './flying-lens-pass.ts';
import { createGliderPass } from './glider-pass.ts';
import { createCloudNoise } from './cloud-noise.ts';
import { createGroundLayers } from './ground-layers.ts';
import { createGiantWeather } from './giant-weather.ts';
import { createCloudShellPatiently } from './cloudscape.ts';
import { createFireflyPass } from './firefly-pass.ts';
import { createSunwingPass } from './sunwing-pass.ts';
import { createSolidPass, SOLID_LAYERS } from './solid-pass.ts';
import { createCompositePass } from './composite-pass.ts';
import { createCreaturePass } from './creature-pass.ts';
import { createShipPass } from './ship-pass.ts';
import { createShipSkin } from './ship-skin.ts';
import { createGreatShipPass } from './great-ship-pass.ts';
import { createShipInteriorPass } from './ship-interior-pass.ts';
import { createHullDust } from './hull-dust-pass.ts';
import { createFireFluid } from './fire-fluid.ts';
import { createFirePass } from './fire-pass.ts';
import { createPlumePass } from './plume-pass.ts';
import { createTracePass } from './trace-pass.ts';
import type { LiftShown } from '../world/airship/index.ts';
import { landBelow } from '../world/sun-rays.ts';
import { createSunRaysPass } from './sun-rays-pass.ts';
import { raysOverLandWgsl } from './shaders/sun-rays.wgsl.ts';
import { createSpaceWhalePass } from './space-whale-pass.ts';
import { createPitPass } from './pit-pass.ts';
import { createSanctuaryPass } from './sanctuary-pass.ts';
import { auroraOver } from '../world/aurora.ts';
import { createEmberDusk } from '../world/ember-dusk.ts';
import { SEA_RADIUS } from '../world/sanctuary-site.ts';
import { shareInHall } from '../world/shrine.ts';
import { lightsOfAirship, lightsOfChalet } from '../world/standing-lights.ts';
import { createStandingLightPass } from './lamp-light-pass.ts';
import { type NightLight, nightOver } from '../world/night-light.ts';
import { TO_SATURN } from '../world/saturn.ts';
import { skyLightOver } from '../world/sky-light.ts';
import { meadowUnder } from '../world/biome.ts';
import { impressionOver } from '../world/impressionism.ts';
import { DUG_WINDOW_CELLS } from '../world/dug-volume.ts';
import { bedHolding, SAND_BEDS } from '../world/sand-bed.ts';
import { SAND_RIPPLE } from '../world/sand-params.ts';
import { createHyperdrivePass } from './hyperdrive-pass.ts';
import { AT_REST, isRushing } from '../world/hyperdrive.ts';
import { seenFrom } from '../world/relativity.ts';
import { createHaloPass } from './halo-pass.ts';
import { createLightTrails } from './light-trails-pass.ts';
import { createFinishPass, meadowFinish, noonUnder, NO_MEADOW } from './finish-pass.ts';
import { createOcclusionPass } from './occlusion-pass.ts';
import { offsetInView, offsetLens, type Offset } from './temporal.ts';
import { createFigurePass } from './figure-pass.ts';
import { createGarmentsPass } from './garments-pass.ts';
import { createPonchoPass } from './poncho-pass.ts';
import { ponchoWgsl } from './shaders/poncho.wgsl.ts';
import { createHumanPass } from './human-pass.ts';
import { type CarveMask, createSkullMaskDrawer } from './skull-mask-drawer.ts';
import { createWendigoPass, type WendigoMesh } from './wendigo-pass.ts';
import { createBreaPass } from './brea-pass.ts';
import { createNightwingPass } from './nightwing-pass.ts';
import { createEmberPass } from './ember-pass.ts';
import { activeViews } from './active-views.ts';
import { createMedusaPass, EVERYWHERE, IN_THE_HOTELS } from './medusa-pass.ts';
import type { Medusa } from '../world/medusa.ts';
import { createGiantPass } from './giant-pass.ts';
import { createThrownWaterPass } from './thrown-water-pass.ts';
import { createGiantWaterPass } from './giant-water-pass.ts';
import { FRAME } from './frame-layout.ts';
import { createGlowTreePass } from './glow-tree-pass.ts';
import { createFlowerPass } from './flower-pass.ts';
import { createForestPainter } from './forest-pass.ts';
import type { IndexWall } from '../mesh/laid-cells.ts';
import { createForestShelf, type LayCloser } from './forest-shelf.ts';
import { createAirLayer, FLAT_PIECE } from './air-layer.ts';
import { fallMistWgsl } from './shaders/fall-mist.wgsl.ts';
import { MOTES, motesWgsl } from './shaders/motes.wgsl.ts';
import { VAPOUR_PUFFS, wingVapourWgsl } from './shaders/wing-vapour.wgsl.ts';
import { goldenMistWgsl } from './shaders/golden-mist.wgsl.ts';
import { LEAF_FALL, leafFallWgsl } from './shaders/leaf-fall.wgsl.ts';
import { woodMistPassWgsl } from './shaders/wood-mist.wgsl.ts';
import { createGreenNear } from '../world/green-near.ts';
import { SUNWING_LAYER } from '../world/sunwings.ts';
import { createCoastSeen, createLakeSeen } from '../world/woodland/coast-seen.ts';
import { createWoodPass, createWoodShade, createWoodShelf, NO_WOODS } from './wood-pass.ts';
import { createCloudShadePass, createPassingShadeMaps, shadeLens, withoutPassingShade } from './passing-shade.ts';
import { createTreeShadeMap } from './tree-shade.ts';
import { createTreeShadePass, type ShadeSeen } from './tree-shade-pass.ts';
import { createGrassPass } from './grass-pass.ts';
import { createWildflowerPass, FLOWER_FIELDS } from './wildflower-pass.ts';
import { GRASS_LAYERS } from '../world/grass-field.ts';
import { createPortalPass } from './portal-pass.ts';
import { createMouthPass } from './mouth-pass.ts';
import { createFogPass } from './fog-pass.ts';
import { createSandPass } from './sand-pass.ts';
import { cellsPerRadius } from '../world/wind-params.ts';
import { createWindTexture } from './wind-texture.ts';
import { createViewPipelinePatiently, type Runs, type Veil } from './view-pipeline.ts';
import { ARRIVE_LAST, ARRIVE_LATER, type FrameView, type PassName, type RenderStats, worldSideOf } from './view.ts';
import { createWhiteSidePass } from './white-side-pass.ts';
import { WHITE_SIDE } from './shaders/white-side.wgsl.ts';
import { createStopwatch, type PartCosts } from './stopwatch.ts';
import { createSnowfallPass } from './snowfall-pass.ts';
import { createStormDebrisPass } from './storm-debris-pass.ts';
import { createTerrainPass } from './terrain-pass.ts';
import { createWorldResources } from './world-resources.ts';

const evenly = (light: number): readonly [number, number, number] => [light, light, light];

const CLOUDS_BEYOND = { renewedEvery: 4 } as const;

export type { FigureShot, FrameView, PassName, PortalWindow, RenderStats } from './view.ts';
export { FOUNDATION, PASSES } from './view.ts';

export interface Renderer {
  readonly render: (view: FrameView, output: GPUTexture, skipped?: ReadonlySet<PassName>, veil?: Veil) => RenderStats;
  readonly hasArrived: (name: PassName) => boolean;
  readonly furnish: () => Patient<void>;
  readonly openCaves: (load: CaveLoad) => void;
  readonly areCavesOpen: () => boolean;
  readonly layRoots: (land: RootLand) => void;
  readonly openRoots: (load: RootLoad, roads: readonly (readonly Vec3[])[]) => void;
  readonly liftGates: (lifts: readonly number[]) => void;
  readonly moveLift: (lift: LiftShown) => void;
  readonly areRootsOpen: () => boolean;
  readonly carry: (passage: Passage) => void;
  readonly settleGas: (seconds: number) => void;
  readonly showRays: (isShown: boolean) => void;
  readonly interiorHeld: () => { readonly sections: readonly string[]; readonly bytes: number };
  readonly timeParts: (isWatched: boolean) => void;
  readonly partCosts: () => PartCosts;
}

const NOWHERE_FAR: ReadonlySet<PassName> = new Set();

export interface Ways {
  readonly farFromTheStart?: ReadonlySet<PassName>;
  readonly groundMap: Pick<GroundMap, 'texels'>;
  readonly sandPillars: SandPillars;
  readonly butterflies: Float32Array<ArrayBuffer>;
  readonly woods: PlanetWoods;
  readonly layCloser?: LayCloser;
  readonly indexWall?: IndexWall;
  readonly carveMask?: CarveMask;
  readonly raise: Raise;
  readonly timber: Timberwork;
  readonly roots: RootsView;
  readonly beyondRoots: Planet;
  readonly beyondWoods: PlanetWoods;
  readonly caves: { readonly view: CaveView; readonly works: readonly GalleryWork[] };
}

const COMPILED_WITH: Partial<Record<PassName, PassName>> = { sky: 'composite', 'grass scatter': 'grass blades', 'meadow shade': 'grass blades', 'lamp light': 'grass blades', 'great ship': 'ships' };
const NO_BALL = [0, 0, 0, 0] as const;
const NOT_ADRIFT = [0, 0, 0, 0] as const;

export interface Inhabitants {
  readonly figure: FigureShape;
  readonly wendigo: WendigoMesh;
  readonly giant: GiantAsset;
  readonly whale: WhaleAsset;
  readonly herd: readonly Whale[];
  readonly medusas: readonly Medusa[];
}

const shadeSeenIn = ({ centre, sun, camera, viewProjection }: FrameView, height: number): ShadeSeen => ({ around: centre, sun, lens: camera, pixelAngle: pixelAngle(viewProjection, height) });

export function* createRendererPatiently(device: GPUDevice, format: GPUTextureFormat, planet: Planet, inhabitants: Inhabitants, treeSite: TreeSite, rocks: Pick<Rocks, 'all' | 'skins'>, ways: Ways, trails: readonly SierraTrail[] = [], temple?: Temple & { readonly cloths: readonly Drape[] }): Patient<Renderer> {
  const { seed } = planet;
  const farFromTheStart = ways.farFromTheStart ?? NOWHERE_FAR;
  const turnOf = (name: PassName): typeof partOf => (farFromTheStart.has(name) || ARRIVE_LAST.has(name) ? partLast : ARRIVE_LATER.has(name) ? partLater : partOf);
  const part = <Built>(name: PassName, build: () => Built): Built => turnOf(name)(device, name, build);
  const frameData = new Float32Array(FRAME.floats);
  const luts = createAtmosphereLuts(device);
  yield;
  const sands = part('sand', () => Array.from({ length: SAND_BEDS }, () => createSandPass(device)));
  const wind = createWindTexture(device);
  const treeShadeMap = createTreeShadeMap(device);
  const passing = createPassingShadeMaps(device);
  yield;
  const world = createWorldResources(device, planet, frameData.byteLength, luts, sands, wind, treeShadeMap, passing, ways.groundMap.texels);
  yield;
  const noise = createCloudNoise(device, seed);
  const layers = createGroundLayers(device, noise);
  const terrain = part('terrain', () => createTerrainPass(device, world, layers, planet));
  const onVoluna = world.onto(ways.beyondRoots, new Uint8Array(ways.groundMap.texels.length).fill(255));
  const beyondRoots = part('terrain', () => createTerrainPass(device, onVoluna, layers, ways.beyondRoots));
  const beyondBlades = [...GRASS_LAYERS.map((layer) => part('grass blades', () => createGrassPass(device, onVoluna, ways.beyondRoots, layer))), ...FLOWER_FIELDS.map((field) => part('grass blades', () => createWildflowerPass(device, onVoluna, ways.beyondRoots, field)))];
  const beyondWings = part('grass blades', () => createSunwingPass(device, onVoluna, ways.beyondRoots));
  const beyondFireflies = part('fireflies', () => createFireflyPass(device, onVoluna, ways.beyondRoots));
  yield;
  const halo = part('figure', () => createHaloPass(device, world.frame));
  const giantAloft = planet.recipe.sky && createGiantWeather(device, planet.recipe.sky);
  yield;
  const shell = yield* createCloudShellPatiently(device, planet);
  const cloudShade = part('cloud shade', () => createCloudShadePass(device, world.frame, noise, passing.clouds, planet, shell));
  const sunRays = createSunRaysPass(device, world, noise, landBelow(planet));
  const raysBeyond = createSunRaysPass(device, onVoluna, noise, landBelow(ways.beyondRoots));
  const whales = part('whales', () => createSpaceWhalePass(device, world, noise, planet, inhabitants.whale, inhabitants.herd));
  yield;
  const lightTrails = part('composite', () => createLightTrails(device, world.frame));
  const occlusion = part('occlusion', () => createOcclusionPass(device, world.frame));
  const fog = part('fog', () => createFogPass(device, world, planet));
  yield;
  const composite = part('composite', () => createCompositePass(device, occlusion, world.frame, world.ripples, noise, luts, sunRays, fog.volume, passing.clouds, planet, shell, giantAloft));
  yield;
  const hyperdrive = part('hyperdrive', () => createHyperdrivePass(device, world.frame, luts, planet, giantAloft));
  yield;
  const glowTree = part('glow tree', () => createGlowTreePass(device, world.frame, treeSite));
  yield;
  const whiteSide = part('white side', () => createWhiteSidePass(device, world.frame));
  const finish = part('finish', () => createFinishPass(device, format));
  yield;
  const shelf = createForestShelf(device, seed, ways.layCloser);
  const rockShelf = createRockShelf(device, rocks.skins);
  const woodShelf = createWoodShelf(device);
  const isWooded = ways.woods.names.length > 0;
  const beyondWoods = part('woods', () => createWoodPass(device, onVoluna, ways.beyondRoots, woodShelf, ways.beyondWoods, noise));
  const beyondMotes = part('woods', () => createAirLayer(device, onVoluna, 'motes', motesWgsl(ways.beyondRoots), { vertices: FLAT_PIECE, pieces: MOTES.grains }));
  const beyondGolden = part('woods', () => createAirLayer(device, onVoluna, 'golden mist', goldenMistWgsl(ways.beyondRoots)));
  const beyondVapour = part('woods', () => createAirLayer(device, onVoluna, 'wing vapour', wingVapourWgsl(ways.beyondRoots), { vertices: FLAT_PIECE, pieces: VAPOUR_PUFFS }));
  const beyondLeaves = part('woods', () => createAirLayer(device, onVoluna, 'leaf fall', leafFallWgsl(ways.beyondRoots), { vertices: FLAT_PIECE, pieces: LEAF_FALL.leaves }));
  const beyondMist = part('woods', () => createAirLayer(device, onVoluna, 'wood mist', woodMistPassWgsl(ways.beyondRoots)));
  const beyondRays = part('woods', () => createAirLayer(device, onVoluna, 'rays over land', raysOverLandWgsl(ways.beyondRoots), undefined, raysBeyond));
  const beyondFalls = part('rivers', () => createAirLayer(device, onVoluna, 'fall mist', fallMistWgsl(ways.beyondRoots), { vertices: FLAT_PIECE, pieces: ways.beyondRoots.recipe.rivers?.fallsOf(ways.beyondRoots.seed).length ?? 0 }));
  const greenNear = createGreenNear(ways.beyondRoots, SUNWING_LAYER.fadeEnd);
  const seesCoast = createCoastSeen(ways.beyondRoots);
  const seesLake = createLakeSeen(ways.beyondRoots);
  const forest = part('trees', () => createForestPainter(device, world, planet, noise.grit));
  yield;
  const timberShelf = createTimberShelf(device, ways.timber, noise.grit);
  const riftShelf = createMouthShelf(device, { up: ways.roots.space.up, across: ways.roots.space.across, foot: ways.roots.space.riftFoot });
  const masses = temple && { ...temple, shell: templeShell(), courts: courtMasses(temple), statue: gardenGiant(inhabitants.giant, GIANT_STATUE.far) };
  const trailShelf = createTrailShelf(device, trails);
  const templeCasts = masses && createTempleCasts(device, masses);
  yield;
  const placeBeyond = (up: Vec3): Place => landPlaceAt(ways.beyondRoots, up);
  const bridgeShelf = createBridgeShelf(device, ways.beyondRoots.recipe.trails?.bridgesOf(ways.beyondRoots.seed) ?? [], ways.beyondRoots.recipe.trails?.roadsOf(ways.beyondRoots.seed) ?? [], seed, placeBeyond);
  const boatShelf = createRowboatShelf(device, noise);
  const beyondBoats = part('boats', () => boatShelf.drawnIn({ label: 'rowboats beyond the roots', light: underSky(ways.beyondRoots), layout: onVoluna.layout, group: onVoluna.group, holds: (middle) => !isUnderStone(ways.roots.space, middle) }));
  const beyondRivers = part('rivers', () => createRiverPass(device, onVoluna, ways.beyondRoots));
  const masonryShelf = yield* createMasonryShelfPatiently(device, ways.beyondRoots.recipe.trails?.bridgesOf(ways.beyondRoots.seed) ?? [], seed, placeBeyond);
  const chalet = ways.beyondRoots.recipe.chalet?.chaletOf(ways.beyondRoots.seed);
  const chaletShelf = chalet && createChaletShelf(device, chalet);
  yield;
  const beyondChalet = chaletShelf && part('chalet', () => createChaletPass(device, onVoluna, chaletOutdoors(ways.beyondRoots), chaletShelf, noise));
  const airship = ways.beyondRoots.recipe.airship?.airshipOf(ways.beyondRoots.seed);
  const airshipShelf = airship && (yield* layAirshipPatiently(device, airship));
  const beyondAirship = airshipShelf && part('airship', () => createAirshipPass(device, onVoluna, ways.beyondRoots, airshipShelf));
  const lightsBeyond = [...(chalet ? lightsOfChalet(chalet) : []), ...(airship ? lightsOfAirship(airship) : [])];
  const beyondLamps = lightsBeyond.length > 0 ? part('lamp light', () => createStandingLightPass(device, onVoluna, ways.beyondRoots, lightsBeyond)) : undefined;
  const beyondBridges = part('mountain works', () => drawnTogether([createMountainWorksPass(device, onVoluna, ways.beyondRoots, bridgeShelf, noise), createMasonryPass(device, onVoluna, ways.beyondRoots, masonryShelf, noise, ways.indexWall)]));
  const works = part('mountain works', () => createMountainWorksPass(device, world, planet, trailShelf, noise));
  const bookShelf = createBookShelf(device, noise);
  const caves = part('caves', () => createCavePass(device, world, noise, ways.caves.view, ways.caves.works, bookShelf, seed, onVoluna, ways.beyondRoots));
  const { across, up: overRoots, inward } = ways.roots.space;
  const [jovesX, jovesY, jovesZ] = ROOTS_LOOK.jove.globe.toward;
  const towardJove = normalize(add(scale(across, jovesX), add(scale(overRoots, jovesY), scale(inward, jovesZ))));
  const cloudsBeyond = yield* createCloudShellPatiently(device, ways.beyondRoots);
  if (!cloudsBeyond) throw new Error('the planet beyond the roots has no clouds');
  const { sky: skyBeyond, night: nightBeyond, shape: { radius: radiusBeyond } } = ways.beyondRoots.recipe;
  if (!skyBeyond) throw new Error('the planet beyond the roots circles no giant');
  const giantBeyond = part('stone roots', () => createGiantWeather(device, skyBeyond));
  let picturesAmongRoots = 0;
  const roots = part('stone roots', () => createRootsPass(device, world, noise, luts, cloudsBeyond, giantBeyond, ways.beyondRoots, ways.roots, (sun) => dayInCaves(ways.caves.view.space.foot, sun, seed).light, treeShadeMap, boatShelf, onVoluna));
  const treeShade = part('tree shade', () => createTreeShadePass(device, treeShadeMap, shelf, castingTogether([createRockShade(device, treeShadeMap, rocks.all, rockShelf), createTimberShade(device, treeShadeMap, timberShelf, ways.timber.sites), ...[trailShelf, bridgeShelf, masonryShelf, ...(templeCasts ? [templeCasts] : []), ...(chaletShelf ? [chaletShelf.casting] : [])].map((shelved) => createWorksShade(device, treeShadeMap, shelved)), roots.shade, createMouthShade(device, treeShadeMap, [riftShelf]), ...[ways.woods, ways.beyondWoods].map((woods) => createWoodShade(device, treeShadeMap, woodShelf, woods))])));
  const mouth = part('cave mouth', () => createCaveMouthPass(device, world, noise, planet, [riftShelf]));
  const shrines = temple ? [temple.shrine] : [];
  const temples = part('temples', () => createTemplePass(device, world, planet, masses, inhabitants.giant, inhabitants.medusas, noise, ways.raise, ways.indexWall));
  const medusas = part('medusas', () => createMedusaPass(device, world.frame, noise, inhabitants.medusas, temples.air));
  const rockPainter = part('rocks', () => createRockPainter(device, world, planet, rocks.all, rockShelf, layers));
  yield;
  const wendigo = part('wendigo', () => createWendigoPass(device, world, planet, inhabitants.wendigo));
  const human = part('human', () => createHumanPass(device, world, planet, inhabitants.figure, temples.air));
  yield;
  const garments = part('garments', () =>
    createGarmentsPass({
      poncho: createPonchoPass(device, world, temples.air, noise.grit, ponchoWgsl(planet)),
      ...(ways.carveMask && { mask: createSkullMaskDrawer(device, world, planet, noise, temples.air, ways.carveMask) }),
    }),
  );
  yield;
  const figure = part('figure', () => createFigurePass(device, world, planet, inhabitants.figure));
  const giants = part('giants', () => createGiantPass(device, world, planet, inhabitants.giant, temples.air, noise.grit));
  const giantWater = part('giants', () => createGiantWaterPass(device, world, planet));
  yield;
  const brea = part('brea', () => createBreaPass(device, world, planet));
  const embers = part('embers', () => createEmberPass(device, world, planet));
  const emberDusk = createEmberDusk(seed);
  yield;
  const creatures = part('creatures', () => createCreaturePass(device, world, planet));
  yield;
  const nightwings = part('nightwings', () => createNightwingPass(device, world, planet));
  yield;
  const boats = part('boats', () => boatShelf.drawnIn({ label: 'rowboats', light: underSky(planet), layout: world.layout, group: world.group }));
  const glider = part('glider', () => createGliderPass(device, world, planet));
  const hoverboard = part('hoverboard', () => ({ draw: boats.drawBoards }));
  const thrownWater = part('hoverboard', () => createThrownWaterPass(device, world, planet));
  const flyingLens = part('flying lens', () => createFlyingLensPass(device, world, planet));
  const heldBook = part('held book', () => createHeldBookPass(device, world, bookShelf, planet));
  const timber = part('timber', () => createTimberPass(device, world, planet, timberShelf, ways.timber));
  yield;
  const shipSkin = part('ships', () => createShipSkin(device));
  const ships = part('ships', () => createShipPass(device, world, shipSkin, planet));
  yield;
  const greatShip = part('ships', () => createGreatShipPass(device, world, shipSkin, planet));
  const beyondGreatShip = part('ships', () => createGreatShipPass(device, onVoluna, shipSkin, ways.beyondRoots));
  const interior = part('ship interior', () => createShipInteriorPass(device, world, planet));
  const fireFluid = part('fires', () => createFireFluid(device));
  const fires = part('fires', () => createFirePass(device, world, noise, planet, fireFluid));
  const beyondFires = part('fires', () => createFirePass(device, onVoluna, noise, ways.beyondRoots, fireFluid));
  const plumes = part('plumes', () => createPlumePass(device, world, planet));
  const beyondPlumes = part('plumes', () => createPlumePass(device, onVoluna, ways.beyondRoots));
  const hullDust = part('plumes', () => createHullDust(device, world));
  const traces = part('traces', () => createTracePass(device, world, planet));
  yield;
  const sanctuaries = part('sanctuaries', () => createSanctuaryPass(device, world, planet, noise, ways.raise, ways.indexWall));
  yield;
  const pits = part('pits', () => createPitPass(device, world, layers, planet));
  const butterflies = part('butterflies', () => createButterflyPass(device, world, planet, ways.butterflies));
  const debris = part('storm debris', () => createStormDebrisPass(device, world, planet, treeSite.base));
  const snowfall = part('snowfall', () => createSnowfallPass(device, world, planet, (direction) => surfaceRadius(planet, direction)));
  yield;
  part('whales', () => sunRays.add(whales.silhouettes));
  part('ships', () => [ships, greatShip].forEach(({ silhouettes }) => sunRays.add(silhouettes)));
  part('giants', () => sunRays.add(giants.silhouettes));
  part('boats', () => [sunRays, raysBeyond].forEach((rays) => rays.add(boatShelf.silhouettes)));
  part('glider', () => [sunRays, raysBeyond].forEach((rays) => rays.add(glider.silhouettes)));
  if (beyondAirship) part('airship', () => raysBeyond.add(beyondAirship.silhouettes));
  yield;
  let dugShown = -1;
  const casters = new Float32Array(CASTER_FLOATS);
  const stopwatch = createStopwatch(device);
  let isTimed = false;
  let frameIndex = 0;
  let offset: Offset = [0, 0];

  const put = (name: string, values: ArrayLike<number>): void => {
    frameData.set(values, FRAME.offsets[name]);
  };

  const nightOnRoots = ({ outdoors, open }: SurfaceLight, { camera, sun }: FrameView): NightLight => nightOver(nightBeyond, camera, sun, { metresUp: metres(camera) - radiusBeyond, radius: radiusBeyond }, { giant: towardJove, share: outdoors * open });
  const nightHere = ({ camera, sun }: FrameView): NightLight => nightOver(planet.recipe.night, camera, sun, { metresUp: metres(camera) - planet.recipe.shape.radius, radius: planet.recipe.shape.radius }, { giant: TO_SATURN, share: 1 - shareInHall(shrines, camera) });

  const describe = (view: FrameView, output: GPUTexture): number => {
    const lens = offsetLens(view, offset);
    put('viewProjection', lens.viewProjection);
    put('inverseViewProjection', lens.inverseViewProjection);
    put('camera', [...view.camera, view.white?.seconds ?? view.seconds]);
    put('whiteFloor', view.white?.floor ?? [0, 0, 0, 0]);
    put('whitePaper', view.white?.isBeyond ? [...evenly(WHITE_SIDE.throughWindow), 1] : [...evenly(WHITE_SIDE.paper), WHITE_SIDE.mark]);
    put('sun', [...view.sun, view.sunIntensity]);
    const aurora = auroraOver(view.camera, view.sun, planet.seed, view.seconds);
    const impression = impressionOver(view.camera, view.sun, planet.seed);
    put('lightTint', [...impression.light, impression.veil]);
    put('shadeTint', [...impression.shade, impression.snow]);
    const among = hasArrived('stone roots') ? view.roots?.seenFrom(view.camera, view.walker) : undefined;
    const night = among ? nightOnRoots(surfaceLight(view.mirror?.isMirrored ? overFilm(among.eye, view.mirror.radius ?? VOLUNA_FILM) : among.eye), view) : nightHere(view);
    put('nightLight', [...night.falls, night.strength]);
    put('nightToward', [...night.toward, night.blueHour]);
    const ember = emberDusk.over(view.camera, view.centre, view.sun);
    put('ember', [...ember.toward, ember.strength]);
    embers.upload(ember);
    const cast = shadeLens(view.centre, view.camera, view.sun);
    const shade = among ? withoutPassingShade(cast) : cast;
    const cloudLens = cloudShade.lens();
    put('cloudRight', [...cloudLens.right, cloudLens.middle]);
    put('cloudOver', [...cloudLens.over, 0]);
    put('sunRight', [...shade.right, shade.cloudsHeld]);
    put('sunOver', [...shade.over, shade.areCloudsDrawn ? 1 : 0]);
    put('meadowShade', shade.meadow);
    const skyLight = skyLightOver(view.camera, view.sun, planet.seed);
    put('skyToward', [...skyLight.toward, 0]);
    put('skyAway', [...skyLight.away, 0]);
    put('skyAcross', [...skyLight.across, skyLight.saturn]);
    put('groundBounce', [...skyLight.bounce, 0]);
    const { rush } = view;
    put('rush', [...rush.toward, isRushing(rush) ? 1 : 0]);
    put('rushOver', [...rush.over, rush.beta]);
    put('rushDrawn', [rush.stretch, rush.shown, rush.travelled, 0]);
    const { adrift } = view;
    put('adrift', adrift ? [...adrift.metres, 1] : NOT_ADRIFT);
    put('jupiterBall', adrift ? [...adrift.jupiter.at, adrift.jupiter.radius] : NOT_ADRIFT);
    put('volunaBall', adrift ? [...adrift.voluna.at, adrift.voluna.radius] : NOT_ADRIFT);
    put('auroraLow', [...aurora.low, aurora.strength]);
    put('auroraHigh', [...aurora.high, 0]);
    put('auroraStorm', [aurora.storm.flux, aurora.storm.energy, aurora.storm.pulsing, aurora.storm.red]);
    put('walker', [...view.walker, 0]);
    put('ownBody', [view.ownBodyShown, Number(view.isOnPaper || view.white !== undefined), view.seenThroughThings, 0]);
    const { thick, top, rolls, soft } = bankOf(mistOn(view.seconds / DAY_SECONDS, planet.seed));
    put('woodMist', [thick, top, rolls, soft]);
    put('ball', view.figure?.ball ?? NO_BALL);
    put('centre', [...view.centre, 0]);
    const bed = bedHolding(view.sandBeds, view.centre, view.sandBedPressed);
    world.showSandBed(bed);
    put('sand', [...view.sandBeds[bed]!.centre, view.sandBeds[bed]!.face, view.seconds * SAND_RIPPLE.driftMetresPerSecond]);
    put('screen', [output.width, output.height, frameIndex, view.rippleCount]);
    put('clouds', [...view.cloudDrift, view.cloudCoverage]);
    put('moon', [...view.moon, view.moonRadius]);
    put('tree', [...treeSite.base, view.detail]);
    put('windCentre', [...view.windAnchor.centre, view.windAloft]);
    put('windEast', [...view.windAnchor.east, cellsPerRadius(view.windAnchor)]);
    put('clip', view.clip);
    put('dug', [...view.dug.origin, view.dug.windowCells]);
    put('mirror', [view.mirror?.isMirrored ? 1 : 0, view.mirror?.radius ?? SEA_RADIUS, view.mirror?.share ?? 0, 0]);
    device.queue.writeBuffer(world.frame, 0, frameData);
    return night.strength;
  };

  const pipeline = yield* createViewPipelinePatiently(
    device,
    { fires, beyondFires, butterflies, terrain, beyondRoots, beyondBlades, beyondWings, beyondFireflies, beyondWoods, beyondBridges, beyondChalet, beyondLamps, beyondAirship, beyondBoats, beyondRivers, beyondMist, beyondGolden, beyondVapour, beyondLeaves, beyondMotes, beyondFalls, beyondRays: { ...beyondRays, isEmpty: raysBeyond.isEmpty }, greenNear, seesCoast, seesLake, sanctuaries, pits, debris, snowfall, creatures, boats, works, temples, caves, roots, mouth, timber, glider, hoverboard, thrownWater, flyingLens, heldBook, wendigo, human, garments, giants, giantWater, nightwings, brea, embers, medusas, whales, ships, greatShip, beyondGreatShip, interior, plumes, beyondPlumes, hullDust, traces, figure, fog, composite, glowTree, occlusion, halo, lightTrails, finish, hyperdrive, whiteSide },
    { grass: (layer) => createGrassPass(device, world, planet, layer), flowers: () => createFlowerPass(device, world, planet), wildflowers: FLOWER_FIELDS.map((field) => () => createWildflowerPass(device, world, planet, field)), templeMeadow: templeMeadowParts(device, world, planet, temple, temples.air), trees: () => forest.passFor(shelf), woods: () => (isWooded ? createWoodPass(device, world, planet, woodShelf, ways.woods, noise) : NO_WOODS), rocks: rockPainter.pass, fireflies: () => createFireflyPass(device, world, planet, fog.volume), sunwings: () => createSunwingPass(device, world, planet, fog.volume), solids: () => Object.values(SOLID_LAYERS).map((layer) => createSolidPass(device, world, planet, layer, noise, ways.sandPillars)), portal: () => createPortalPass(device, world.frame), wormhole: () => createMouthPass(device, world.frame) },
    passing.meadow,
    planet.seed,
    stopwatch,
    describe,
    farFromTheStart,
  );

  const hasArrived = (name: PassName): boolean => {
    if (!isReady(device, COMPILED_WITH[name] ?? name)) return false;
    if (name === 'tree shade') return shelf.isFull() && rockShelf.isFull();
    if (name === 'trees') return shelf.isFull();
    if (name === 'woods') return woodShelf.held() !== undefined;
    if (name === 'caves') return caves.isFilled();
    return name !== 'rocks' || rockShelf.isFull();
  };

  const uploadOverLand = (view: FrameView): void => {
    giantWater.upload(view.shedding());
    ships.upload(view.flock());
    whales.upload(view.seconds, worldSideOf(view).camera);
    whales.strike(view.struck);
  };

  const upload = (view: FrameView): void => {
    wind.write(view.wind);
    device.queue.writeBuffer(world.ripples, 0, view.ripples);
    device.queue.writeBuffer(world.giantPrints, 0, view.giantPrints);
    figure.upload(view.figureBones, view.dressed.some(({ isOwn, outfit }) => isOwn && outfit.has('mask')));
    packBodyCasters(view.casting, casters);
    packSail(view.glider, casters);
    glider.upload(view.glider);
    flyingLens.upload(view.flyingLens);
    boatShelf.uploadBoards(view.hoverboards);
    thrownWater.upload(view.thrownWater);
    heldBook.upload(view.heldBook, view.loosePages);
    beyondChalet?.layThings(view.laidThings.house);
    sanctuaries.upload(view.sanctuaries, view.revealing, casters);
    device.queue.writeBuffer(world.casters, 0, casters);
    wendigo.upload(view.wendigo);
    human.upload(view.humans, view.visitors, view.crowd);
    if (hasArrived('garments')) garments.upload(view);
    giants.upload(view.giants);
    brea.upload(view.blots, view.blotCount);
    [greatShip, beyondGreatShip].forEach((pass) => pass.upload(view.pieces));
    if (hasArrived('ship interior')) interior.upload(view.interior);
    [fires, beyondFires].forEach((pass) => pass.upload(view.fires));
    [plumes, beyondPlumes].forEach((pass) => pass.upload(view.puffs, view.puffCount));
    traces.upload(view.traces);
    nightwings.upload(view.nightwings);
    creatures.upload(view.creatureCapsules, view.creatureCapsuleCount);
    boatShelf.upload(view.boats);
    timberShelf.upload(view.timber);
    if (view.dug.revision === dugShown) return;
    dugShown = view.dug.revision;
    device.queue.writeTexture({ texture: world.dug }, view.dug.cells() as Uint8Array<ArrayBuffer>, { bytesPerRow: DUG_WINDOW_CELLS, rowsPerImage: DUG_WINDOW_CELLS }, [DUG_WINDOW_CELLS, DUG_WINDOW_CELLS, DUG_WINDOW_CELLS]);
    pits.upload(view.dug.pit());
  };

  return {
    hasArrived,
    furnish: function* () {
      yield* shelf.fill();
      yield* rockShelf.fill();
      yield* woodShelf.fill();
      yield* pipeline.deepen();
    },
    openCaves: (load) => {
      riftShelf.fill(load.rift);
      caves.fill(load);
      const signs = { picture: bookShelf.signs()!, sampler: bookShelf.sampler };
      interior.ink(signs);
      sanctuaries.ink(signs);
    },
    areCavesOpen: () => hasArrived('caves') && hasArrived('cave mouth'),
    liftGates: masonryShelf.liftGates,
    layRoots: roots.lay,
    moveLift: (lift) => beyondAirship?.moveLift(lift),
    openRoots: (load, roads) => {
      roots.fill(load);
      bridgeShelf.layRoads(roads);
    },
    areRootsOpen: () => hasArrived('stone roots') && roots.isFilled(),
    carry: finish.carry,
    settleGas: whales.settle,
    showRays: (isShown) => [sunRays, raysBeyond].forEach((rays) => rays.show(isShown)),
    interiorHeld: interior.held,
    timeParts: (isWatched) => {
      isTimed = isWatched;
    },
    partCosts: stopwatch.costs,
    render: (asked, output, skipped = new Set(), veil) => {
      const view = hasArrived('hyperdrive') ? asked : { ...asked, rush: AT_REST };
      const seen = hasArrived('caves') ? view.caves?.seenFrom(view.camera, view.walker) : undefined;
      const among = hasArrived('stone roots') ? view.roots?.seenFrom(view.camera, view.walker) : undefined;
      const surface = among && surfaceLight(among.eye);
      const isAmongRoots = among !== undefined;
      const isLandShown = !(seen || isAmongRoots) || view.window !== undefined;
      const runs: Runs = (name) => {
        stopwatch.part(name);
        return !skipped.has(name) && hasArrived(name);
      };
      stopwatch.wind(isTimed);
      frameIndex += 1;
      offset = offsetInView(frameIndex, output.width, output.height);
      const isSunless = seen !== undefined || view.white !== undefined;
      const aboveGround = surface ? surface.metresUp : metres(view.camera) - surfaceRadius(planet, normalize(view.camera));
      const sheltered = surface ? 1 - surface.open : shareInHall(shrines, view.camera);
      const meadow = isSunless || isRushing(view.rush) ? NO_MEADOW : meadowFinish(surface ? surface.lands.meadow : meadowUnder(view.camera, planet.seed), dot(normalize(view.camera), view.sun), aboveGround, sheltered);
      const softness = 1 - (view.telescope?.tube ?? 0);
      const ground = (surface ? ways.beyondRoots : planet).recipe;
      const finishShot = { steady: { viewProjection: view.viewProjection, inverseViewProjection: view.inverseViewProjection }, camera: view.camera, sun: isSunless ? scale(normalize(view.camera), -1) : seenFrom(view.sun, view.rush.toward, view.rush.beta), seconds: view.seconds, frameIndex, prism: view.prism, telescope: view.telescope, lens: view.lens, ember: isSunless || surface ? 0 : emberDusk.strengthOver(view.camera, view.centre, view.sun), night: isSunless ? 0 : frameData[FRAME.offsets.nightLight! + 3]!, noon: isSunless ? 0 : noonUnder(view.camera, view.sun, aboveGround, sheltered), meadow: { ...meadow, softness: meadow.softness * softness }, haze: surface ? meadow.softness * softness : 0, cleared: among ? clearedOfDistance(among.eye) : NOTHING_CLEARED, streaksWithSpeed: ground.speedBlur === true, sweep: view.sweep, riding: view.riding, film: filmOf(ground.film), tree: { base: treeSite.base, rage: isSunless || surface ? 0 : view.treeRage }, whiteness: view.whiteness };
      const around = worldSideOf(view);
      if (isLandShown && hasArrived('cloud shade') && !skipped.has('cloud shade')) cloudShade.follow(around);
      upload(view);
      if (isLandShown) uploadOverLand(view);
      return pipeline.draw(view, output, runs, finishShot, (encoder) => {
        stopwatch.part('caves');
        if (hasArrived('caves')) caves.keepWorks(encoder, seen);
        stopwatch.part('sky');
        if (isAmongRoots && (picturesAmongRoots++) % CLOUDS_BEYOND.renewedEvery === 0) cloudsBeyond.renew(encoder, around);
        stopwatch.part('giant weather');
        if (hasArrived('stone roots') && roots.isLaid()) giantBeyond.blow(encoder, view.seconds);
        if (surface && runs('tree shade')) treeShade.renew(encoder, [], shadeSeenIn(view, output.height));
        if (runs('medusas')) medusas.step(encoder, around, activeViews(around, seed), isLandShown ? EVERYWHERE : IN_THE_HOTELS);
        const under = { seconds: view.seconds, sun: around.sun, eye: around.camera };
        stopwatch.part('sun rays');
        if (surface) raysBeyond.cast(encoder, under, hasArrived);
        if (runs('plumes')) hullDust.step(encoder, view);
        if (runs('fires')) [fires, beyondFires].forEach((pass) => pass.burn(encoder, view.camera, view.seconds));
        if (!isLandShown) return;
        stopwatch.part('sun rays');
        sunRays.cast(encoder, under, hasArrived);
        stopwatch.part('ships');
        if (hasArrived('ships')) shipSkin.bakeOnce(encoder);
        if (!surface && runs('tree shade')) treeShade.renew(encoder, around.trees, shadeSeenIn(around, output.height));
        stopwatch.part('sky');
        shell?.renew(encoder, around);
        if (runs('cloud shade')) cloudShade.draw(encoder);
        if (runs('sand')) sands[view.sandBedPressed]!.step(encoder, view.sand);
        if (runs('whales')) whales.stir(encoder, view.seconds);
        stopwatch.part('giant weather');
        giantAloft?.blow(encoder, view.seconds);
        if (runs('glow tree')) glowTree.shine(view.seconds, view.detail, view.treeRage);
      }, veil);
    },
  };
}
