/** @central The one place a view becomes pixels. The main view and every portal view run through the same STAGES in the same order; a view that holds a window first draws that window one level deeper. Add a stage here and every view gains it. The being's outline and the finish run once, on the main picture. */
import { dot, length, normalize } from '../math/vec3.ts';
import type { Patient } from '../math/patience.ts';
import type { ButterflyPass } from './butterfly-pass.ts';
import type { CompositePass } from './composite-pass.ts';
import type { CreaturePass } from './creature-pass.ts';
import type { FogPass } from './fog-pass.ts';
import type { HyperdrivePass } from './hyperdrive-pass.ts';
import { isRushing } from '../world/hyperdrive.ts';
import type { FinishPass, FinishShot } from './finish-pass.ts';
import { isReady, partLast, partLater } from './late-pipeline.ts';
import type { LampLightPass } from './lamp-light-pass.ts';
import type { HaloPass } from './halo-pass.ts';
import type { LightTrails } from './light-trails-pass.ts';
import { sidesSeen, type ViewingLens } from '../world/in-view.ts';
import { createSaltMirror, heldInWater, type MirrorLevel, MIRRORED, type Mirroring, mirroredBy, mirroredView, mirroringAt, type MirrorHeld, mirrorShare, riftMirror, SEA_RADIUS, VOLUNA_FILM, volunaMirror } from './salt-mirror.ts';
import { LIGHT_TRAILS } from './shaders/light-trails.wgsl.ts';
import { SALT_MIRROR } from './shaders/salt-mirror.wgsl.ts';
import { mirroredPart, waterInPicture } from '../world/water-in-picture.ts';
import type { FigurePass } from './figure-pass.ts';
import type { GarmentsPass } from './garments-pass.ts';
import type { HumanPass } from './human-pass.ts';
import type { WendigoPass } from './wendigo-pass.ts';
import type { BreaPass } from './brea-pass.ts';
import type { FirePass } from './fire-pass.ts';
import type { FireflyPass } from './firefly-pass.ts';
import type { NightwingPass } from './nightwing-pass.ts';
import type { EmberPass } from './ember-pass.ts';
import { IN_THE_HOTELS, type MedusaPass, UNDER_THE_SKY } from './medusa-pass.ts';
import type { GiantPass } from './giant-pass.ts';
import type { ThrownWaterPass } from './thrown-water-pass.ts';
import type { GiantWaterPass } from './giant-water-pass.ts';
import type { GlowTreePass } from './glow-tree-pass.ts';
import type { ForestPass } from './forest-pass.ts';
import { goldenHour } from '../techniques/index.ts';
import type { createGreenNear } from '../world/green-near.ts';
import type { createCoastSeen, createLakeSeen } from '../world/woodland/coast-seen.ts';
import type { AirLayer } from './air-layer.ts';
import type { WoodPass } from './wood-pass.ts';
import type { RiverPass } from './river-pass.ts';
import type { GrassPass } from './grass-pass.ts';
import { growAhead } from './scattered-pass.ts';
import type { PortalPass } from './portal-pass.ts';
import type { MouthPass } from './mouth-pass.ts';
import type { OcclusionPass } from './occlusion-pass.ts';
import type { SolidPass } from './solid-pass.ts';
import type { ShipPass } from './ship-pass.ts';
import type { GreatShipPass } from './great-ship-pass.ts';
import type { ShipInteriorPass } from './ship-interior-pass.ts';
import type { HullDust } from './hull-dust-pass.ts';
import type { PlumePass } from './plume-pass.ts';
import type { TracePass } from './trace-pass.ts';
import type { SpaceWhalePass } from './space-whale-pass.ts';
import type { PitPass } from './pit-pass.ts';
import type { SanctuaryPass } from './sanctuary-pass.ts';
import { confine, createSceneTargetCache, type SceneTargets } from './scene-targets.ts';
import type { CavePass } from './cave-pass.ts';
import type { CaveMouthPass } from './cave-mouth-pass.ts';
import type { CaveSeen } from '../world/cave/cave-view.ts';
import type { RootsSeen } from '../world/roots/root-view.ts';
import type { RootsPass } from './roots-pass.ts';
import type { RowboatPass } from './rowboat-pass.ts';
import type { AirshipPass } from './airship-pass.ts';
import type { ChaletPass } from './chalet-pass.ts';
import type { MountainWorksPass } from './mountain-works-pass.ts';
import type { TemplePass } from './temple-pass.ts';
import type { FlyingLensPass } from './flying-lens-pass.ts';
import { type GliderPass, isWingOpen } from './glider-pass.ts';
import { createGroundUnderWater } from './ground-under-water.ts';
import type { HeldBookPass } from './held-book-pass.ts';
import type { TimberPass } from './timber-pass.ts';
import type { RockPass } from './rock-pass.ts';
import type { SnowfallPass } from './snowfall-pass.ts';
import type { StormDebrisPass } from './storm-debris-pass.ts';
import type { TerrainPass } from './terrain-pass.ts';
import { GORGE } from '../world/roots/gorge.ts';
import { ROOT_STONE } from '../world/roots/root-shape.ts';
import { VOLUNA_SHAPE } from '../world/planets/voluna.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import { GRASS_LAYERS, layoutOf } from '../world/grass-field.ts';
import { type ScreenRegion, WHOLE_SCREEN } from '../world/portal.ts';
import { castsMeadowShade } from './passing-shade.ts';
import type { Stopwatch } from './stopwatch.ts';
import type { WhiteSidePass } from './white-side-pass.ts';
import { type FigureShot, type FrameView, type MouthShown, ON_THE_WHITE_SIDE, OUT_OF_DOORS, type PassName, type PortalWindow, type RenderStats, worldSideOf } from './view.ts';

export const VIEW_PIPELINE = { deepestWindow: 1 } as const;

export type Runs = (name: PassName) => boolean;

export interface ScenePasses {
  readonly terrain: TerrainPass;
  readonly beyondRoots: TerrainPass;
  readonly beyondBlades: readonly GrassPass[];
  readonly beyondWings: GrassPass;
  readonly beyondFireflies: FireflyPass;
  readonly beyondWoods: WoodPass;
  readonly beyondBridges: MountainWorksPass;
  readonly beyondChalet: ChaletPass | undefined;
  readonly beyondLamps: LampLightPass | undefined;
  readonly beyondAirship: AirshipPass | undefined;
  readonly beyondBoats: RowboatPass;
  readonly beyondRivers: RiverPass;
  readonly beyondMist: AirLayer;
  readonly beyondMotes: AirLayer;
  readonly beyondGolden: AirLayer;
  readonly beyondVapour: AirLayer;
  readonly beyondLeaves: AirLayer;
  readonly beyondFalls: AirLayer;
  readonly beyondRays: AirLayer & { readonly isEmpty: () => boolean };
  readonly greenNear: ReturnType<typeof createGreenNear>;
  readonly seesCoast: ReturnType<typeof createCoastSeen>;
  readonly seesLake: ReturnType<typeof createLakeSeen>;
  readonly sanctuaries: SanctuaryPass;
  readonly pits: PitPass;
  readonly debris: StormDebrisPass;
  readonly snowfall: SnowfallPass;
  readonly creatures: CreaturePass;
  readonly boats: RowboatPass;
  readonly works: MountainWorksPass;
  readonly temples: TemplePass;
  readonly caves: CavePass;
  readonly roots: RootsPass;
  readonly mouth: CaveMouthPass;
  readonly timber: TimberPass;
  readonly glider: GliderPass;
  readonly hoverboard: { readonly draw: RowboatPass['drawBoards'] };
  readonly flyingLens: FlyingLensPass;
  readonly heldBook: HeldBookPass;
  readonly wendigo: WendigoPass;
  readonly human: HumanPass;
  readonly garments: GarmentsPass;
  readonly giants: GiantPass;
  readonly giantWater: GiantWaterPass;
  readonly thrownWater: ThrownWaterPass;
  readonly brea: BreaPass;
  readonly nightwings: NightwingPass;
  readonly embers: EmberPass;
  readonly medusas: MedusaPass;
  readonly whales: SpaceWhalePass;
  readonly ships: ShipPass;
  readonly greatShip: GreatShipPass;
  readonly beyondGreatShip: Pick<GreatShipPass, 'draw'>;
  readonly interior: ShipInteriorPass;
  readonly fires: FirePass;
  readonly beyondFires: FirePass;
  readonly plumes: PlumePass;
  readonly beyondPlumes: PlumePass;
  readonly hullDust: HullDust;
  readonly traces: TracePass;
  readonly figure: FigurePass;
  readonly fog: FogPass;
  readonly composite: CompositePass;
  readonly glowTree: GlowTreePass;
  readonly butterflies: ButterflyPass;
  readonly occlusion: OcclusionPass;
  readonly halo: HaloPass;
  readonly lightTrails: LightTrails;
  readonly hyperdrive: HyperdrivePass;
  readonly finish: FinishPass;
  readonly whiteSide: WhiteSidePass;
}

export interface LevelParts {
  readonly grass: (layer: (typeof GRASS_LAYERS)[number]) => GrassPass;
  readonly flowers: () => GrassPass;
  readonly wildflowers: readonly (() => GrassPass)[];
  readonly templeMeadow: readonly (() => GrassPass)[];
  readonly fireflies: () => FireflyPass;
  readonly sunwings: () => GrassPass;
  readonly solids: () => readonly SolidPass[];
  readonly trees: () => ForestPass;
  readonly woods: () => WoodPass;
  readonly rocks: () => RockPass;
  readonly portal: () => PortalPass;
  readonly wormhole: () => MouthPass;
}

export interface ViewPipeline {
  readonly draw: (view: FrameView, output: GPUTexture, runs: Runs, finishShot: FinishShot, oncePerFrame: Recording, veil?: Veil) => RenderStats;
  readonly deepen: () => Patient<void>;
}

export type Recording = (encoder: GPUCommandEncoder) => void;
export type Veil = (encoder: GPUCommandEncoder, being: GPUTexture | undefined, settled: GPUTextureView) => void;

const WINDOWS = 'windows';

interface Level {
  readonly targets: (width: number, height: number) => SceneTargets;
  readonly blades: readonly GrassPass[];
  readonly fireflies: FireflyPass;
  readonly templeMeadow: readonly GrassPass[];
  readonly solids: readonly SolidPass[];
  readonly trees: ForestPass;
  readonly woods: WoodPass;
  readonly rocks: RockPass;
  readonly portal: PortalPass;
}

interface Shot {
  readonly view: FrameView;
  readonly level: Level;
  readonly scene: SceneTargets;
  readonly output: GPUTexture;
  readonly region: ScreenRegion | undefined;
  readonly outlook: ScreenRegion | null;
  readonly beyond: SceneTargets | undefined;
  readonly isMouthOpen: boolean;
  readonly runs: Runs;
  readonly encoder: () => GPUCommandEncoder;
}

type Stage = (shot: Shot) => Partial<RenderStats>;

const NOTHING_DRAWN: Omit<RenderStats, 'detail'> = { chunksDrawn: 0, triangles: 0 };

const outdoors = (outlook: ScreenRegion, region: ScreenRegion | undefined): ScreenRegion | undefined => (outlook === WHOLE_SCREEN ? region : outlook);
const NO_PRINTS = new Float32Array(0);
const BEYOND_ROOTS = { seenFromUnder: 6, swaySeenWithin: 160 } as const;
const BLADES_SEEN = Math.max(...GRASS_LAYERS.map((layer) => layoutOf(layer, VOLUNA_SHAPE.radius).reachMetres));
const metresInsideRoots = ([x, , z]: Spot): number => {
  const { min, max } = ROOT_STONE.bounds;
  return Math.min(x - min[0], max[0] - x, z - min[2], max[2] - z);
};

interface HollowLayers {
  readonly look: (view: FrameView) => void;
  readonly drawSolids: (pass: GPURenderPassEncoder, view: FrameView) => number;
  readonly isInhabited?: boolean;
  readonly drawWaters?: (overGround: () => GPURenderPassEncoder, view: FrameView) => number;
  readonly drawGlass?: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

export function* createViewPipelinePatiently(device: GPUDevice, passes: ScenePasses, parts: LevelParts, meadowShade: GPUTextureView, seed: number, stopwatch: Stopwatch, writeFrame: (view: FrameView, output: GPUTexture) => number, farFromTheStart: ReadonlySet<PassName>): Patient<ViewPipeline> {
  const { fires, beyondFires, butterflies, terrain, beyondRoots, beyondBlades, beyondWings, beyondFireflies, beyondWoods, beyondBridges, beyondChalet, beyondLamps, beyondAirship, beyondBoats, beyondRivers, beyondMist, beyondGolden, beyondVapour, beyondLeaves, beyondMotes, beyondFalls, beyondRays, greenNear, seesCoast, seesLake, sanctuaries, pits, debris, snowfall, creatures, boats, works, temples, caves, roots, mouth, timber, glider, hoverboard, thrownWater, flyingLens, heldBook, wendigo, human, garments, giants, giantWater, nightwings, brea, embers, medusas, whales, figure, fog, composite, glowTree, occlusion, halo, lightTrails, finish, ships, greatShip, beyondGreatShip, interior, plumes, beyondPlumes, hullDust, traces, hyperdrive, whiteSide } = passes;
  const groundUnderWater = createGroundUnderWater(device);
  const drawBeing = (pass: GPURenderPassEncoder, lens: ViewingLens, runs: Runs): void => {
    figure.draw(pass, lens);
    if (runs('garments')) garments.draw(pass, 'own', lens);
  };
  const forget = (scene: SceneTargets): void => {
    groundUnderWater.forget(scene);
    composite.forget(scene);
    ships.forget(scene);
    fires.forget(scene);
    beyondFires.forget(scene);
    plumes.forget(scene);
    beyondPlumes.forget(scene);
    interior.forget(scene);
    whales.forget(scene);
    caves.forget(scene);
    roots.forget(scene);
  };
  const createLevel = function* (part: <Built>(name: PassName, build: () => Built) => Built): Patient<Level> {
    const plants = function* (builds: readonly (() => GrassPass)[], name: PassName = 'grass blades'): Patient<GrassPass[]> {
      const built: GrassPass[] = [];
      for (const build of builds) {
        built.push(part(name, build));
        yield;
      }
      return built;
    };
    const blades = yield* plants([...GRASS_LAYERS.map((layer) => () => parts.grass(layer)), parts.flowers, ...parts.wildflowers]);
    const solids = part('grass blades', parts.solids);
    yield;
    const winged = yield* plants([parts.sunwings]);
    const templeMeadow = yield* plants(parts.templeMeadow, 'temple meadow');
    return { targets: createSceneTargetCache(device, forget), blades: [...blades, ...solids, ...winged], fireflies: part('fireflies', parts.fireflies), templeMeadow, solids, trees: part('trees', parts.trees), woods: part('woods', parts.woods), rocks: part('rocks', parts.rocks), portal: part('portal', parts.portal) };
  };
  const levels: Level[] = [yield* createLevel((name, build) => (farFromTheStart.has(name) ? partLast : partLater)(device, name, build))];
  const wormhole = partLater(device, WINDOWS, parts.wormhole);
  const levelAt = (depth: number): Level => levels[depth]!;
  const deepest = (): number => (isReady(device, WINDOWS) ? levels.length - 1 : 0);

  const cleared = (scene: SceneTargets): GPURenderPassDescriptor => ({
    colorAttachments: [{ view: scene.color.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
    depthStencilAttachment: { view: scene.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
  });
  const kept = (scene: SceneTargets): GPURenderPassDescriptor => ({
    colorAttachments: [{ view: scene.color.createView(), loadOp: 'load', storeOp: 'store' }],
    depthStencilAttachment: { view: scene.depth.createView(), depthLoadOp: 'load', depthStoreOp: 'store' },
  });
  const overSolids = (scene: SceneTargets): GPURenderPassDescriptor => ({
    label: 'hidden figure',
    colorAttachments: [{ view: scene.color.createView(), loadOp: 'load', storeOp: 'store' }],
    depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
  });
  let open: GPUCommandEncoder | undefined;
  const encoder = (): GPUCommandEncoder => (open ??= stopwatch.time(device.createCommandEncoder()));
  const submit = (): void => {
    if (open) device.queue.submit([open.finish()]);
    open = undefined;
  };
  let described: FrameView | undefined;
  let night = 0;
  const describe = (view: FrameView, output: GPUTexture): void => {
    if (view === described) return;
    submit();
    night = writeFrame(view, output);
    described = view;
  };

  const sameLens = (view: FrameView, seen: FigureShot): boolean => seen.viewProjection === view.viewProjection && seen.clip === view.clip;

  const prepare = ({ view, level, runs, encoder }: Shot): void => {
    const { centre } = view;
    const growsInTemple = runs('temple meadow');
    if (runs('trees')) level.trees.sort(view);
    if (runs('woods')) level.woods.sort(view);
    if (runs('rocks')) level.rocks.sort(view);
    const looksForBlades = runs('grass blades');
    const stirsTrees = runs('trees');
    const fillsFog = runs('fog') && !view.mirror?.share;
    const lightsHall = runs('temples');
    stopwatch.part('fog and choosing');
    const choosing = encoder().beginComputePass({ label: 'sowing, sight and fog' });
    if (runs('grass scatter')) level.blades.forEach((layer) => layer.scatter(choosing, view.camera, centre, view.seconds));
    if (runs('sanctuaries')) sanctuaries.grow(choosing, view);
    if (looksForBlades) level.blades.forEach((layer) => layer.look(choosing, view.camera, centre));
    if (runs('fireflies')) level.fireflies.sow(choosing, view);
    if (growsInTemple) growAhead(choosing, level.templeMeadow, view);
    if (stirsTrees) level.trees.stir(choosing);
    if (runs('woods')) level.woods.stir(choosing);
    if (fillsFog) fog.fill(choosing);
    if (lightsHall) temples.light(choosing, view);
    choosing.end();
  };

  const castMeadow = ({ view, level, runs, encoder }: Shot): void => {
    if (!runs('meadow shade') || !castsMeadowShade(view)) return;
    const shading = encoder().beginRenderPass({ label: 'meadow shade', colorAttachments: [], depthStencilAttachment: { view: meadowShade, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    level.blades.forEach((layer) => layer.cast(shading));
    shading.end();
  };

  const cutHole = ({ level, beyond, isMouthOpen }: Shot, pass: GPURenderPassEncoder): void => {
    if (beyond) level.portal.cutHole(pass);
    if (isMouthOpen) wormhole.cutHole(pass);
  };

  const ground: Stage = (shot) => {
    prepare(shot);
    castMeadow(shot);
    return solids(shot);
  };

  const solids: Stage = (shot) => {
    const { view, level, scene, region, outlook, runs, encoder } = shot;
    stopwatch.part('land, plants and beasts');
    const pass = encoder().beginRenderPass(cleared(scene));
    confine(pass, region, scene.color);
    if (view.white && runs('white side')) whiteSide.drawFloor(pass);
    cutHole(shot, pass);
    const isIndoors = outlook !== WHOLE_SCREEN;
    const drawTemples = (): number => (runs('temples') ? temples.draw(pass, view, outlook) : 0);
    const outside = <Drawn>(draw: () => Drawn): Drawn => {
      if (!isIndoors || !outlook) return draw();
      confine(pass, outlook, scene.color);
      const drawn = draw();
      confine(pass, region ?? WHOLE_SCREEN, scene.color);
      return drawn;
    };
    const hall = isIndoors ? drawTemples() : 0;
    const land = outside(() => {
      const wood = (runs('trees') ? level.trees.draw(pass) : 0) + (runs('woods') ? level.woods.draw(pass) : 0) + (runs('rocks') ? level.rocks.draw(pass) : 0);
      const drawn = runs('terrain') ? terrain.draw(pass, view.camera, sidesSeen(view), view.giantPrints) : { chunks: 0, triangles: 0 };
      const stone = (runs('sanctuaries') ? sanctuaries.draw(pass, view) : 0) + (runs('pits') ? pits.draw(pass, view) : 0);
      return { chunks: drawn.chunks, triangles: wood + drawn.triangles + stone };
    });
    if (runs('creatures')) creatures.draw(pass, view);
    const built = outside(() => (runs('boats') ? boats.draw(pass, view) : 0) + (runs('mountain works') ? works.draw(pass, view) : 0));
    const temple = isIndoors ? hall : drawTemples();
    const wooden = outside(() => (runs('cave mouth') ? mouth.draw(pass, view) : 0) + (runs('timber') ? timber.draw(pass, view) : 0));
    const gliderTriangles = (runs('glider') ? glider.draw(pass, view) : 0) + (runs('hoverboard') ? hoverboard.draw(pass, view) + thrownWater.draw(pass, view) : 0) + (runs('flying lens') ? flyingLens.draw(pass, view) : 0) + (runs('held book') ? heldBook.draw(pass, view) : 0);
    if (runs('wendigo')) wendigo.draw(pass, view);
    if (runs('human')) {
      human.drawNatives(pass, view);
      human.drawVisitors(pass, view);
    }
    if (runs('garments')) garments.draw(pass, 'others', view);
    const shipTriangles = outside(() => (runs('great ship') ? greatShip.draw(pass, view) : 0));
    const interiorTriangles = runs('ship interior') ? interior.drawThroughHatch(pass, view) : 0;
    const giantTriangles = runs('giants') ? giants.draw(pass, 'land', view) + giantWater.draw(pass, view) : 0;
    outside(() => {
      if (runs('grass blades')) level.blades.forEach((layer) => layer.draw(pass, view.camera, view.centre));
      if (runs('butterflies')) butterflies.draw(pass, view);
      if (runs('storm debris')) debris.draw(pass, view);
    });
    if (runs('temple meadow')) level.templeMeadow.forEach((layer) => layer.draw(pass, view.camera, view.centre));
    if (view.figure && sameLens(view, view.figure) && runs('figure')) drawBeing(pass, view.figure, runs);
    pass.end();
    return { chunksDrawn: land.chunks, triangles: land.triangles + built + temple + wooden + gliderTriangles + shipTriangles + interiorTriangles + giantTriangles };
  };

  const inPassOver = ({ scene, region, encoder }: Shot, drawn: GPURenderPassDescriptor, draw: (pass: GPURenderPassEncoder) => void): void => {
    const pass = encoder().beginRenderPass(drawn);
    confine(pass, region, scene.color);
    draw(pass);
    pass.end();
  };
  const traveller: Stage = (shot) => {
    const { view, scene, output, beyond, isMouthOpen, runs } = shot;
    const seen = view.figure;
    if (!seen || !runs('figure')) return {};
    const isElsewhere = !sameLens(view, seen);
    const hasHole = beyond !== undefined || isMouthOpen;
    if (isElsewhere) {
      describe({ ...view, ...seen }, output);
      inPassOver(shot, kept(scene), (pass) => drawBeing(pass, seen, runs));
    }
    if (!hasHole && !view.white && view.seenThroughThings > 0) inPassOver(shot, overSolids(scene), (pass) => figure.drawHidden(pass, scene, seen));
    if (isElsewhere) describe(view, output);
    return {};
  };

  const onward: Stage = ({ level, scene, beyond, isMouthOpen, encoder }) => {
    if (isMouthOpen) wormhole.deepenHole(encoder(), scene);
    if (beyond) level.portal.deepenHole(encoder(), scene, beyond);
    return {};
  };

  const atmosphere: Stage = ({ view, scene, output, region, runs, encoder }) => {
    if (view.white) {
      if (runs('white side')) whiteSide.show(encoder(), scene, output, region);
      return {};
    }
    if (runs('occlusion')) occlusion.draw(encoder(), scene, region);
    if (runs('sky')) composite.drawSky(encoder(), scene, region);
    if (runs('glow tree')) glowTree.draw(encoder(), view, scene, composite.glowFor(scene), region);
    if (runs('whales')) whales.draw(encoder(), view, scene, composite.spaceFor(scene), region);
    if (runs('ships')) ships.draw(encoder(), view, scene, { layer: composite.spaceFor(scene), depth: whales.depthFor(scene) }, region);
    const bends = isRushing(view.rush);
    if (runs('composite')) composite.draw(encoder(), scene, bends ? hyperdrive.pictureFor(output) : output, region);
    if (bends && runs('hyperdrive')) hyperdrive.draw(encoder(), scene, composite.spaceFor(scene), output);
    return {};
  };

  const mirror = createSaltMirror(device, forget);
  const fillFog = ({ runs, encoder }: Pick<Shot, 'runs' | 'encoder'>): void => {
    if (!runs('fog')) return;
    const filling = encoder().beginComputePass({ label: 'mirror fog' });
    fog.fill(filling);
    filling.end();
  };
  const whereWaterIs = (shot: Shot): Shot => ({ ...shot, region: shot.view.mirror?.shows });
  const trailsInMirror = ({ picture, scene }: MirrorHeld, view: FrameView, encoder: GPUCommandEncoder): void => {
    const water = view.mirror?.water;
    stopwatch.part('light trails');
    lightTrails.lay(encoder, { picture, depth: scene.depth, water: water && mirroredPart(water, SALT_MIRROR.widens), isMirrored: true }, view, night);
  };
  const trailsOnSea: Stage = ({ view, scene, output, runs, encoder }) => {
    const above = length(view.camera) - SEA_RADIUS;
    if (night <= 0 || !runs('composite') || view.white || isRushing(view.rush) || above <= 0 || above > LIGHT_TRAILS.seenBelow) return {};
    const water = waterInPicture(SEA_RADIUS, view, terrain.seaSeen(view.camera, sidesSeen(view)));
    if (!water) return {};
    stopwatch.part('light trails');
    lightTrails.lay(encoder(), { picture: output, depth: scene.depth, water, isMirrored: false }, view, night);
    return {};
  };
  const mirroring: Stage = ({ view, level, output, runs, encoder }) => {
    if (!view.mirror || view.mirror.share === 0) return {};
    const held = mirror.heldFor(output);
    const mirrored = mirroredView(view);
    describe(mirrored, held.picture);
    const shot: Shot = { view: mirrored, level: { ...level, blades: [], templeMeadow: [], solids: [] }, scene: held.scene, output: held.picture, region: undefined, outlook: WHOLE_SCREEN, beyond: undefined, isMouthOpen: false, runs: (name) => MIRRORED.has(name) && runs(name), encoder };
    stopwatch.within('mirrored in water', () => {
      fillFog(shot);
      solids(whereWaterIs(shot));
      [atmosphere, blackness, burning, drifting].forEach((stage) => stage(shot));
    });
    describe(view, output);
    trailsInMirror(held, view, encoder());
    fillFog({ runs, encoder });
    return {};
  };
  const film: Stage = ({ view, scene, output, region, runs, encoder }) => {
    if (!view.mirror || view.mirror.share === 0 || !runs('composite')) return {};
    const held = mirror.heldFor(output);
    composite.drawFilm(encoder(), scene, { picture: held.picture, depth: held.scene.depth }, output, region);
    return {};
  };

  const burningIn = ({ level, view, runs }: Shot): readonly LampLightPass[] => {
    const sunHeight = dot(normalize(view.centre), view.sun);
    return runs('lamp light') ? level.solids.flatMap(({ lights }) => lights).filter((lights) => lights.burnsUnder(sunHeight)) : [];
  };
  const lightOnto = (target: GPUTexture, { encoder, region }: Shot, draw: (pass: GPURenderPassEncoder) => void): void => {
    const pass = encoder().beginRenderPass({ label: 'lamp light', colorAttachments: [{ view: target.createView(), loadOp: 'load', storeOp: 'store' }] });
    confine(pass, region, target);
    draw(pass);
    pass.end();
  };

  const lamplight: Stage = (shot) => {
    const burning = burningIn(shot);
    burning.forEach((lights) => lights.count(shot.encoder()));
    if (burning.length > 0) lightOnto(shot.scene.color, shot, (pass) => burning.forEach((lights) => lights.lightSurfaces(pass, shot.view, shot.scene)));
    return {};
  };

  const flames = (burns: FirePass): Stage => ({ view, scene, output, region, runs, encoder }) => {
    if (runs('fires')) burns.draw(encoder(), view, scene, output, region);
    return {};
  };

  const lampGlow: Stage = (shot) => {
    const burning = burningIn(shot);
    if (burning.length > 0) lightOnto(shot.output, shot, (pass) => burning.forEach((lights) => lights.lightAir(pass, shot.view, shot.scene)));
    return {};
  };

  const wholeBlack: Stage = ({ view, scene, output, runs, encoder }) => {
    if (view.figure && runs('figure')) halo.blacken(encoder(), scene.color, output, view.figure, view.being ?? view.walker);
    return {};
  };

  const blackness: Stage = ({ view, scene, output, region, runs, encoder }) => {
    if (runs('brea')) brea.draw(encoder(), view, scene, output, region);
    return {};
  };

  const burning: Stage = ({ view, scene, output, region, runs, encoder }) => {
    if (runs('embers')) embers.draw(encoder(), view, scene, output, region);
    if (runs('plumes')) [plumes, hullDust].forEach((pass) => pass.draw(encoder(), view, scene, output, region));
    if (runs('traces')) traces.draw(encoder(), view, scene, output, region);
    return {};
  };

  const drifting: Stage = ({ view, level, scene, output, region, outlook, runs, encoder }) => {
    if (runs('fireflies') && outlook) level.fireflies.draw(encoder(), view, scene, output, outdoors(outlook, region));
    if (runs('nightwings')) nightwings.draw(encoder(), view, scene, output, region);
    if (runs('medusas')) medusas.draw(encoder(), view, scene, output, region, UNDER_THE_SKY);
    if (runs('snowfall')) snowfall.draw(encoder(), view, scene, output, region);
    return {};
  };

  const portals: Stage = ({ level, scene, output, isMouthOpen, runs, encoder }) => {
    if (runs('portal')) level.portal.draw(encoder(), scene, output, isMouthOpen ? wormhole.drawer(encoder(), scene, output) : undefined);
    return {};
  };

  const aboard: Stage = ({ view, level, scene, output, region, runs, encoder }) => {
    if (level === levelAt(0) && view.interior?.isInside && !view.white && runs('ship interior')) interior.drawAround(encoder(), scene, output, region);
    return {};
  };

  const hollow = (part: PassName, { look, drawSolids, isInhabited = true, drawWaters = () => 0, drawGlass = () => 0 }: HollowLayers): Stage => (shot) => {
    const { view, scene, region, runs, encoder } = shot;
    stopwatch.part(part);
    look(view);
    let pass = encoder().beginRenderPass(cleared(scene));
    confine(pass, region, scene.color);
    cutHole(shot, pass);
    const solid = drawSolids(pass, view);
    if (runs('glider')) glider.draw(pass, view);
    if (runs('hoverboard')) hoverboard.draw(pass, view);
    if (runs('hoverboard')) thrownWater.draw(pass, view);
    if (runs('flying lens')) flyingLens.draw(pass, view);
    if (runs('held book')) heldBook.draw(pass, view);
    const giantTriangles = isInhabited && runs('giants') ? giants.draw(pass, 'halls', view) : 0;
    if (isInhabited && runs('wendigo')) wendigo.draw(pass, view);
    if (isInhabited && runs('human')) human.drawNatives(pass, view);
    if (runs('human')) human.drawVisitors(pass, view);
    if (runs('garments')) garments.draw(pass, 'others', view);
    if (view.figure && sameLens(view, view.figure) && runs('figure')) drawBeing(pass, view.figure, runs);
    const openOverGround = (): GPURenderPassEncoder => {
      if (view.mirror?.isMirrored) {
        groundUnderWater.unmeasured(pass);
        return pass;
      }
      pass.end();
      pass = groundUnderWater.passOver(encoder(), scene);
      confine(pass, region, scene.color);
      return pass;
    };
    let wet: GPURenderPassEncoder | undefined;
    const waters = drawWaters(() => (wet ??= openOverGround()), view);
    const glass = drawGlass(pass, view);
    pass.end();
    return { triangles: solid + giantTriangles + waters + glass };
  };

  const caveAir = (seen: CaveSeen): Stage => ({ view, scene, output, region, encoder }) => {
    caves.drawAir(encoder(), view, seen, scene, output, region);
    return {};
  };

  const mistInOpening = (land: Pick<RootsPass | CavePass, 'drawOpeningMist'>): Stage => ({ scene, output, region, beyond, encoder }) => {
    if (beyond) land.drawOpeningMist(encoder(), scene, output, region);
    return {};
  };
  const crystals = (part: PassName, land: Pick<RootsPass | CavePass, 'drawCrystals'>): Stage => ({ scene, region, encoder }) => {
    stopwatch.part(part);
    land.drawCrystals(encoder(), scene, region);
    return {};
  };
  const growingInCaves = (seen: CaveSeen): Stage => ({ view, encoder }) => {
    caves.grow(encoder(), view, seen);
    return {};
  };
  const inCaves = (seen: CaveSeen): readonly Stage[] => [growingInCaves(seen), hollow('caves', { look: (view) => caves.look(view, seen), drawSolids: (pass, view) => caves.drawSolids(pass, view, seen) }), traveller, crystals('caves', caves), onward, caveAir(seen), blackness, flames(fires), portals, mistInOpening(caves)];

  const seesLand = (seen: RootsSeen): boolean => seen.eye[1] > GORGE.rim - BEYOND_ROOTS.seenFromUnder;
  const mistOver = (seen: RootsSeen): Stage => ({ view, scene, output, region, runs, encoder }) => {
    stopwatch.part('root air');
    roots.drawAir(encoder(), scene, output, region, (pass) => {
      if (runs('rivers')) beyondFalls.draw(pass, scene);
      if (!runs('woods')) return;
      if (seesLand(seen) && !beyondRays.isEmpty()) beyondRays.draw(pass, scene);
      if (seesCoast(view.camera, sidesSeen(view))) beyondMist.draw(pass, scene);
      if (goldenHour(dot(normalize(view.camera), view.sun)) > 0 && seesLake(view.camera, sidesSeen(view))) beyondGolden.draw(pass, scene);
      if (!view.mirror?.isMirrored) beyondMotes.draw(pass, scene);
      beyondLeaves.draw(pass, scene);
      if (isWingOpen(view.glider)) beyondVapour.draw(pass, scene);
    });
    return {};
  };
  const fromChalet = (view: FrameView): ScreenRegion | null => (beyondChalet ? beyondChalet.outlook(view) : WHOLE_SCREEN);
  const outlookOnVoluna = ({ view, runs }: Pick<Shot, 'view' | 'runs'>): ScreenRegion | null => (runs('chalet') ? fromChalet(view) : WHOLE_SCREEN);
  const rootsAhead = (seen: RootsSeen, mirrors?: Mirroring): Stage => (shot) => {
    const { view, scene, region, runs, encoder } = shot;
    const outlook = outlookOnVoluna(shot);
    const showsLand = outlook !== null && (mirrors === undefined ? seesLand(seen) : mirrors !== 'rift');
    const showsBlades = !mirrors && showsLand && runs('grass blades') && metresInsideRoots(seen.eye) < BLADES_SEEN;
    const showsWoods = mirrors !== 'salt' && showsLand && runs('woods');
    const growing = [...(showsBlades ? beyondBlades : []), ...(!mirrors && showsLand && runs('grass blades') && greenNear(view.camera) ? [beyondWings] : [])];
    const sown = [...growing, ...(outlook ? roots.lawnRound(seen, mirrors !== undefined) : [])];
    if (showsWoods) beyondWoods.sort(view);
    const swaysWoods = showsWoods && beyondWoods.hasToStir(metresInsideRoots(seen.eye) < BEYOND_ROOTS.swaySeenWithin);
    const showsFireflies = !mirrors && showsLand && runs('fireflies');
    if (sown.length > 0 || swaysWoods || showsFireflies) {
      const reckoning = encoder().beginComputePass({ label: 'sowing and sight beyond the roots' });
      growAhead(reckoning, sown, view);
      if (showsFireflies) beyondFireflies.sow(reckoning, view);
      if (swaysWoods) beyondWoods.stir(reckoning);
      reckoning.end();
    }
    const chalet = (showsLand || !outlook) && runs('chalet') ? beyondChalet : undefined;
    const airship = showsLand && runs('airship') ? beyondAirship : undefined;
    const drawSolids: HollowLayers['drawSolids'] = (pass, looking) => {
      const flown = (runs('great ship') ? beyondGreatShip.draw(pass, looking) : 0) + (runs('ship interior') && !mirrors ? interior.drawThroughHatch(pass, looking) : 0);
      const housed = flown + (chalet?.draw(pass, looking) ?? 0);
      if (!outlook) return housed;
      if (outlook !== WHOLE_SCREEN) confine(pass, outlook, scene.color);
      const stone = roots.drawSolids(pass, looking, seen, mirroredBy(looking));
      const grown = showsWoods ? beyondWoods.draw(pass) : 0;
      const built = beyondBridges.draw(pass, looking) + (runs('boats') ? beyondBoats.draw(pass, looking) : 0);
      if (!showsLand) return stone + built;
      const aloft = airship?.draw(pass, looking) ?? 0;
      const land = beyondRoots.draw(pass, looking.camera, sidesSeen(looking), NO_PRINTS, mirroredBy(looking)).triangles;
      growing.forEach((layer) => layer.draw(pass, looking.camera, looking.centre));
      if (outlook !== WHOLE_SCREEN) confine(pass, region ?? WHOLE_SCREEN, scene.color);
      return stone + grown + built + housed + aloft + land;
    };
    return hollow('stone roots', {
      look: (looking) => roots.look(looking, seen),
      drawSolids,
      isInhabited: roots.isInhabited,
      drawWaters: (overGround, looking) => (outlook ? roots.drawWaters(overGround, seen, mirroredBy(looking)) + (showsLand && !mirrors ? beyondRivers.draw(overGround, looking) : 0) : 0),
      drawGlass: (pass, looking) => (chalet?.drawGlass(pass, looking) ?? 0) + (outlook === WHOLE_SCREEN ? (airship?.drawGlass(pass, looking) ?? 0) : 0),
    })(shot);
  };
  const overVoluna = (seen: RootsSeen, view: FrameView): MirrorLevel => {
    const waters = [heldInWater(volunaMirror(seen.eye), view), heldInWater(riftMirror(seen.eye), view, () => roots.watersIn(view, seen))];
    return waters.find(({ share }) => share > 0) ?? beyondRivers.mirrorsAt(view, fromChalet(view));
  };
  const mirrorOfRoots: Stage = ({ view, level, output, runs, encoder }) => {
    if (!view.mirror?.share) {
      [roots, beyondRivers].forEach((water) => water.mirrorIn(undefined));
      return {};
    }
    const held = mirror.heldFor(output);
    const mirrored = mirroredView(view);
    const seen = view.roots?.seenFrom(mirrored.camera, mirrored.walker);
    if (!seen) return {};
    describe(mirrored, held.picture);
    roots.mirrorIn(undefined);
    const shot: Shot = { view: mirrored, level, scene: held.scene, output: held.picture, region: undefined, outlook: WHOLE_SCREEN, beyond: undefined, isMouthOpen: false, runs, encoder };
    const mirroring = mirroringAt(view.mirror.radius ?? VOLUNA_FILM);
    stopwatch.within('mirrored in water', () => {
      rootsAhead(seen, mirroring)(whereWaterIs(shot));
      mistOver(seen)(shot);
    });
    describe(view, output);
    trailsInMirror(held, view, encoder());
    [roots, beyondRivers].forEach((water) => water.mirrorIn(held));
    return {};
  };
  const airOverVoluna = (seen: RootsSeen): Stage => (shot) => {
    const { view, scene, output, region, runs, encoder } = shot;
    const outlook = outlookOnVoluna(shot);
    if (runs('fireflies') && outlook && seesLand(seen)) beyondFireflies.draw(encoder(), view, scene, output, outdoors(outlook, region));
    if (runs('plumes')) [beyondPlumes, hullDust].forEach((pass) => pass.draw(encoder(), view, scene, output, region));
    return {};
  };
  const hotelGuests: Stage = ({ view, scene, output, region, runs, encoder }) => {
    if (runs('medusas')) medusas.draw(encoder(), view, scene, output, region, IN_THE_HOTELS);
    return {};
  };
  const burnsBeyond = ({ view, runs }: Shot): boolean => runs('lamp light') && beyondLamps?.burnsUnder(dot(normalize(view.camera), view.sun)) === true;
  const lampsOnVoluna = (seen: RootsSeen): Stage => (shot) => {
    if (seesLand(seen) && burnsBeyond(shot)) lightOnto(shot.scene.color, shot, (pass) => beyondLamps?.lightSurfaces(pass, shot.view, shot.scene));
    return {};
  };
  const glowOnVoluna = (seen: RootsSeen): Stage => (shot) => {
    if (seesLand(seen) && burnsBeyond(shot)) lightOnto(shot.output, shot, (pass) => beyondLamps?.lightAir(pass, shot.view, shot.scene));
    return {};
  };
  const inRoots = (seen: RootsSeen): readonly Stage[] => [mirrorOfRoots, rootsAhead(seen), traveller, crystals('stone roots', roots), onward, lampsOnVoluna(seen), mistOver(seen), glowOnVoluna(seen), wholeBlack, blackness, flames(beyondFires), hotelGuests, airOverVoluna(seen), portals, mistInOpening(roots), aboard];

  const LAND: readonly Stage[] = [ground, traveller, onward, lamplight, mirroring, atmosphere, trailsOnSea, film, lampGlow, blackness, flames(fires), burning, drifting, portals, aboard];

  const saltFilm = (view: FrameView): MirrorLevel => heldInWater({ share: mirrorShare(view, seed), radius: SEA_RADIUS }, view);

  const drawMouthsTurn = (window: PortalWindow, shown: MouthShown, output: GPUTexture, runs: Runs, depth: number): void => {
    const turn = wormhole.turn(window, shown, output);
    if (!turn) return;
    const { side, view, target, done } = turn;
    const level = side === 'near' ? { ...levelAt(0), targets: levelAt(depth).targets } : levelAt(depth);
    stopwatch.within('through a portal', () => drawAt(view, target, undefined, runs, depth, level));
    done(encoder());
  };

  const drawAt = (view: FrameView, output: GPUTexture, region: ScreenRegion | undefined, runsAnywhere: Runs, depth: number, level: Level = levelAt(depth)): RenderStats => {
    const runsOutside: Runs = view.white ? (name) => ON_THE_WHITE_SIDE.has(name) && runsAnywhere(name) : runsAnywhere;
    const outlook = runsOutside('temples') ? temples.outlook(view) : WHOLE_SCREEN;
    const runs: Runs = outlook ? runsOutside : (name) => !OUT_OF_DOORS.has(name) && runsOutside(name);
    const window = depth < deepest() && runs('portal') ? view.window : undefined;
    const open = window?.mouth;
    if (window && open) drawMouthsTurn(window, open, output, runsAnywhere, depth + 1);
    else if (window) stopwatch.within('through a portal', () => drawAt(window.beyond, level.portal.windowFor(output), window.region, runsAnywhere, depth + 1));
    const isMirrorSeen = runsOutside('sky') && !isRushing(view.rush);
    const overSalt = runs('stone roots') ? view.roots?.seenFrom(view.camera, view.walker) : undefined;
    const film = overSalt ? overVoluna(overSalt, view) : saltFilm(view);
    const shown: FrameView = { ...view, window, mirror: { isMirrored: false, ...film, share: isMirrorSeen ? film.share : 0 } };
    describe(shown, output);
    if (runs('portal')) level.portal.place(open ? shown.portals.filter((_, index) => index !== window?.portal) : shown.portals, open ? undefined : window?.portal, shown);
    if (open) wormhole.place(open, shown.seconds);
    const beyond = window && !open ? levelAt(depth + 1).targets(output.width, output.height) : undefined;
    const shot: Shot = { view: shown, level, scene: level.targets(output.width, output.height), output, region, outlook, beyond, isMouthOpen: open !== undefined, runs, encoder };
    const seen = runs('caves') ? shown.caves?.seenFrom(shown.camera, shown.walker) : undefined;
    const among = runs('stone roots') ? shown.roots?.seenFrom(shown.camera, shown.walker) : undefined;
    const stages = seen ? inCaves(seen) : among ? inRoots(among) : LAND;
    return stages.reduce<RenderStats>((stats, stage) => ({ ...stats, ...stage(shot) }), { ...NOTHING_DRAWN, detail: view.detail });
  };

  return {
    deepen: function* () {
      while (levels.length <= VIEW_PIPELINE.deepestWindow) levels.push(yield* createLevel((_, build) => partLater(device, WINDOWS, build)));
    },
    draw: (view, output, runs, finishShot, oncePerFrame, veil) => {
      described = undefined;
      mirror.rest();
      const picture = finish.pictureFor(output);
      describe(worldSideOf(view), picture);
      oncePerFrame(encoder());
      if (!isRushing(view.rush)) hyperdrive.rest();
      const stats = drawAt(view, picture, undefined, runs, 0);
      stopwatch.part('finish');
      if (runs('figure')) halo.draw(encoder(), picture, view.viewProjection, view.camera, view.being ?? view.walker);
      if (runs('finish')) finish.draw(encoder(), levelAt(0).targets(output.width, output.height), output, finishShot);
      veil?.(encoder(), runs('figure') ? halo.marked() : undefined, finish.settled());
      stopwatch.gather(encoder());
      submit();
      stopwatch.read();
      return stats;
    },
  };
}
