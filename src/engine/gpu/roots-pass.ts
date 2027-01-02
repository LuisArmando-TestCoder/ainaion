/** @central Draws the land of stone roots whenever a view's eyes are in it, in place of the whole land: the stone in tiles, nearest first and only as far as the mist lets one see, the grass on the lawns close by, and then the mist itself over everything in one full-screen pass. The land can be laid again and again as more of it is grown (`lay`); what stands and grows on it comes once, with the whole (`fill`). */
import { type BallShelf, shelveBalls } from '../math/ball-shelf.ts';
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { distanceBetween, dot, length, normalize, tangentPart, type Vec3 } from '../math/vec3.ts';
import { createJungleDrawer, createJunglePipelines, type JungleDrawer } from './jungle-drawer.ts';
import { createFloatingDrawer } from './floating-drawer.ts';
import { createRootFlowers } from './root-flowers.ts';
import { createRootMeadow, type RootMeadow } from './root-meadow.ts';
import { ROOT_VERTEX_BYTES, type RootLand, type RootLoad, type RootTile } from '../mesh/roots/root-load.ts';
import { ballOf } from '../mesh/measured.ts';
import { FARTHEST_WHOLE, stoneDrawnFrom } from '../mesh/roots/whole-or-afar.ts';
import { type BuildingTile, isShown } from '../mesh/roots/buildings.ts';
import type { Strands, StrandTile } from '../mesh/roots/root-strands.ts';
import { WRITING_VERTEX_FLOATS, type WritingRun } from '../mesh/cave/writing-mesh.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { SKY_FRAME } from '../world/sky.ts';
import { sunThroughAir } from '../world/sky-light.ts';
import { ROOT_STONE } from '../world/roots/root-shape.ts';
import { ROOT_SPACE } from '../world/roots/root-space.ts';
import { GORGE } from '../world/roots/gorge.ts';
import { RIFT_SALT, SALAR } from '../world/roots/salar.ts';
import { GRADIENT_NOISE_WGSL } from '../world/world.wgsl.ts';
import { createCoastPicture } from './coast-bake.ts';
import { offMouth } from '../world/roots/rift-mouth.ts';
import { SEEN_UNTIL, surfaceLight } from '../world/roots/surface-light.ts';
import { hiddenByHazeFrom, inRift } from '../world/roots/rift-haze.ts';
import { planRoots } from '../world/roots/root-plan.ts';
import { farShareAt } from '../world/roots/far-zone.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import { hiddenFromChord, hiddenFromFar } from '../world/roots/far-sight.ts';
import { groundHidesFrom, type HidesBall } from '../world/roots/out-of-sight.ts';
import type { RootsSeen, RootsView } from '../world/roots/root-view.ts';
import type { AtmosphereLuts } from './atmosphere-luts.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { createFineSkin, PATCH_STEPS, runsDrawn, runSight } from './fine-skin.ts';
import { FINE_SKIN, SKIN_GIVES } from './shaders/fine-skin.wgsl.ts';
import type { GiantWeather } from './giant-weather.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import type { CloudShell } from './cloudscape.ts';
import { isClosingFrom, type PlanetPlan } from '../world/planet-recipe.ts';
import { riftFlowersWgsl } from './shaders/root-flower.wgsl.ts';
import { nearLamps, type StandingLamp } from '../world/near-lamps.ts';
import { lampsAmong } from '../world/roots/lit-ways.ts';
import { rootsAirWgsl, ROOTS_FRAME, rootsStoneWgsl } from './shaders/roots.wgsl.ts';
import { clueOnRoot } from '../world/clues/clue-walls.ts';
import { rootWritingWgsl } from './shaders/root-writing.wgsl.ts';
import { HOTELS } from '../world/hotel/index.ts';
import { createHotelDrawer, createHotelPipeline, hotelWindowRows } from './hotel-drawer.ts';
import { createWallWindowDrawer, createWallWindowPipelines, type WallWindowDrawer } from './wall-window-drawer.ts';
import { FARTHEST_SHELL, SPORES } from '../techniques/index.ts';
import { nightFall, nightShare } from '../world/night-light.ts';
import { RIFT_SPORES, riftSporesWgsl } from './shaders/rift-spores.wgsl.ts';
import { PAINTED } from './book-drawer.ts';
import { signPicture } from './sign-picture.ts';
import { createChordDrawer } from './chord-drawer.ts';
import { createCrystalDrawer } from './crystal-drawer.ts';
import { crystalWgsl } from './shaders/crystal.wgsl.ts';
import { CRYSTALS_UNDER_ROOTS } from './shaders/crystal-places.wgsl.ts';
import { createFarGardenDrawer } from './far-garden-drawer.ts';
import { createLightFlowerDrawer } from './light-flower-drawer.ts';
import { createLightTreeDrawer } from './light-tree-drawer.ts';
import { isUnderStone, type RowboatShelf } from './rowboat-pass.ts';
import { UNDER_STONE } from './shaders/boat-light.wgsl.ts';
import { createStreamDrawer } from './stream-drawer.ts';
import type { LevelWater } from '../world/water-in-picture.ts';
import type { MirrorHeld } from './salt-mirror.ts';
import type { FrameView } from './view.ts';
import { inPicture, planesSeen } from '../world/in-view.ts';
import { createJungleShade } from './jungle-shade.ts';
import { createStoneShade } from './stone-shade.ts';
import { castingTogether } from './timber-pass.ts';
import type { ShadeCaster } from './rock-shade.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import { turfOf } from '../world/turf-plan.ts';
import { ROOT_FLOWERS } from '../world/root-flowers.ts';
import type { GrassPass } from './scattered-pass.ts';
import { RIFT_WEATHER } from './shaders/lawn-light.wgsl.ts';
import { createSodGrass, createSodLayout, type SodLawn, sodReach } from './sod-grass.ts';
import type { SodBall } from './sower.ts';
import type { WorldResources } from './world-resources.ts';

export const ROOTS_SEEN = { shipShades: 30, stone: 1500, plain: { under: 22, paintedFrom: 330, lip: 24 }, strands: 80, writing: 34, dayFrom: -0.25, dayTo: 0.3, sunRises: [-0.03, 0.05], skyFill: [0.3, 0.36, 0.5] } as const;

const [LEAST, MOST] = [ROOT_STONE.bounds.min, ROOT_STONE.bounds.max];
const CLOSING_LAND = { centre: [(LEAST[0] + MOST[0]) / 2, GORGE.rim, (LEAST[2] + MOST[2]) / 2] as Vec3, radius: Math.hypot(MOST[0] - LEAST[0], MOST[2] - LEAST[2]) / 2 } as const;

const [, FLOWERS_GONE] = ROOT_FLOWERS.fades;

type IsBeyond = (eye: Spot, metres: number) => boolean;

function beyondAll(tiles: readonly Pick<RootTile, 'centre' | 'radius'>[]): IsBeyond {
  const { middle, reach } = ballOf(tiles.flatMap(({ centre }) => centre), 3);
  const widest = tiles.reduce((most, { radius }) => Math.max(most, radius), 0);
  return (eye, metres) => distanceBetween(eye, middle) - reach - widest > metres;
}

type OnItsGround<Tile> = Tile & { readonly isOnPlain: boolean };

const onItsGround = <Tile extends Pick<RootTile, 'centre' | 'radius'>>(tile: Tile): OnItsGround<Tile> => {
  const { centre: [x, y, z], radius } = tile;
  return { ...tile, isOnPlain: y > GORGE.rim - ROOTS_SEEN.plain.under && offMouth(x, z) > radius + ROOTS_SEEN.plain.lip };
};

interface Pieces<Tile extends StrandTile = StrandTile> {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly tiles: readonly Tile[];
  readonly shelf: BallShelf<OnItsGround<Tile>>;
  readonly isBeyond: IsBeyond;
}

interface LaidLand {
  readonly meadow: RootMeadow;
  readonly afar: Pieces;
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly fine: GPUBindGroup;
  readonly sods: GPUBindGroup;
  readonly tiles: readonly RootTile[];
  readonly shelf: BallShelf<OnItsGround<RootTile>>;
  readonly isBeyond: IsBeyond;
}

interface Dwellers {
  readonly jungle: JungleDrawer;
  readonly strands: Pieces;
  readonly built: Pieces<BuildingTile>;
  readonly windows: WallWindowDrawer;
  readonly signs: GPUBindGroup;
  readonly written: GPUBuffer;
  readonly runs: readonly WritingRun[];
}

const letGo = ({ meadow, afar, vertices, indices }: LaidLand): void => [meadow.buffer, afar.vertices, afar.indices, vertices, indices].forEach((buffer) => buffer.destroy());

export interface RootsPass {
  readonly isInhabited: boolean;
  readonly lay: (land: RootLand) => void;
  readonly isLaid: () => boolean;
  readonly fill: (load: RootLoad) => void;
  readonly isFilled: () => boolean;
  readonly shade: ShadeCaster;
  readonly look: (view: FrameView, seen: RootsSeen) => void;
  readonly lawnRound: (seen: RootsSeen, isMirrored: boolean) => readonly GrassPass[];
  readonly watersIn: (view: FrameView, seen: RootsSeen) => readonly LevelWater[];
  readonly drawSolids: (pass: GPURenderPassEncoder, view: FrameView, seen: RootsSeen, film?: number) => number;
  readonly drawWaters: (overGround: () => GPURenderPassEncoder, seen: RootsSeen, film?: number) => number;
  readonly drawCrystals: (encoder: GPUCommandEncoder, scene: SceneTargets, region: ScreenRegion | undefined) => number;
  readonly drawAir: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined, more: (pass: GPURenderPassEncoder) => void) => void;
  readonly drawOpeningMist: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined) => void;
  readonly mirrorIn: (held: MirrorHeld | undefined) => void;
  readonly forget: (scene: SceneTargets) => void;
}

export function createRootsPass(device: GPUDevice, world: WorldResources, noise: CloudNoise, luts: AtmosphereLuts, clouds: Pick<CloudShell, 'view' | 'sampler'>, giant: GiantWeather, beyond: PlanetPlan, { space }: RootsView, dayAtMouth: (sun: Vec3) => readonly number[], crownShade: TreeShadeMap, boatShelf: RowboatShelf, onBeyond: WorldResources): RootsPass {
  const label = 'stone roots';
  const plan = planRoots();
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const frame = device.createBuffer({ label, size: ROOTS_FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const frameData = new Float32Array(ROOTS_FRAME.floats);
  const put = (name: string, values: readonly number[]): void => frameData.set(values, ROOTS_FRAME.offsets[name]);
  put('up', [...space.up, ROOT_SPACE.radius]);
  const repeating = gritSampler(device);
  const ownLayout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 2, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 3, visibility: VERTEX | FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 4, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 5, visibility: VERTEX, texture: { sampleType: 'unfilterable-float' } },
      { binding: 6, visibility: VERTEX | FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 7, visibility: VERTEX | FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 8, visibility: FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 9, visibility: FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 10, visibility: FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 11, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 12, visibility: VERTEX | FRAGMENT, texture: { sampleType: 'depth', viewDimension: '2d-array' } },
      { binding: 13, visibility: VERTEX | FRAGMENT, sampler: { type: 'comparison' } },
    ],
  });
  const coast = createCoastPicture(device, GRADIENT_NOISE_WGSL, RIFT_SALT);
  const own = device.createBindGroup({ label, layout: ownLayout, entries: [{ binding: 0, resource: { buffer: world.frame } }, { binding: 1, resource: { buffer: frame } }, { binding: 2, resource: noise.shape.createView() }, { binding: 3, resource: repeating }, { binding: 4, resource: noise.lumps.createView() }, { binding: 7, resource: noise.grit.createView() }, { binding: 6, resource: coast.view }, { binding: 8, resource: { buffer: world.ripples } }, { binding: 9, resource: luts.transmittance.createView() }, { binding: 10, resource: luts.sampler }, { binding: 5, resource: world.wind }, { binding: 11, resource: { buffer: crownShade.lens } }, { binding: 12, resource: crownShade.view }, { binding: 13, resource: crownShade.sampler }] });
  const sodLayout = createSodLayout(device);
  const lawnReach = sodReach(ROOT_SPACE.radius);
  const screenLayout = device.createBindGroupLayout({ label: 'root air', entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 2, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 4, visibility: FRAGMENT, sampler: { type: 'filtering' } }, { binding: 5, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 6, visibility: FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 7, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } }, { binding: 8, visibility: FRAGMENT, sampler: { type: 'filtering' } }, { binding: 9, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 10, visibility: FRAGMENT, sampler: { type: 'filtering' } }] });
  const [stoneModule, airModule, closingModule] = [['stone roots', rootsStoneWgsl(beyond)], ['root air', rootsAirWgsl(beyond, { isClosing: false })], ['closing air', rootsAirWgsl(beyond, { isClosing: true })]].map(([name, code]) => shaderOf(device, { label: name!, code: code! })) as [GPUShaderModule, GPUShaderModule, GPUShaderModule];
  const depthStencil: GPUDepthStencilState = { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' };
  const stone = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout] }),
    vertex: { module: stoneModule, entryPoint: 'stoneVertex', buffers: [{ arrayStride: ROOT_VERTEX_BYTES, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }, { shaderLocation: 2, offset: 16, format: 'unorm8x4' }] }] },
    fragment: { module: stoneModule, entryPoint: 'stoneFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil,
  });
  const fineSkin = createFineSkin(device, FINE_SKIN);
  const fineStone = renderPipeline(device, {
    label: 'fine stone',
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout, fineSkin.layout] }),
    vertex: { module: stoneModule, entryPoint: 'finelyVertex', buffers: [PATCH_STEPS] },
    fragment: { module: stoneModule, entryPoint: 'stoneFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil,
  });
  const flowers = createRootFlowers(device, riftFlowersWgsl(beyond.seed), [ownLayout, sodLayout]);
  const jungle = createJunglePipelines(device, ownLayout);
  const boats = boatShelf.drawnIn({ label: 'rowboats under the stone', light: UNDER_STONE, layout: ownLayout, group: own, holds: (middle) => isUnderStone(space, middle), sees: inPicture });
  const stream = createStreamDrawer(device, ownLayout, repeating, space);
  const farGarden = createFarGardenDrawer(device, ownLayout, screenLayout, space);
  const crystals = createCrystalDrawer(device, { label: 'root crystals', code: crystalWgsl(CRYSTALS_UNDER_ROOTS), layout: ownLayout, worldOf: space.worldOf });
  const lightFlowers = createLightFlowerDrawer(device, beyond.seed, ownLayout, sodLayout, space);
  const lightTree = createLightTreeDrawer(device, ownLayout, space);
  const chord = createChordDrawer(device, ownLayout, space);
  const isInhabited = beyond.recipe.isUninhabited !== true;
  const floating = isInhabited ? createFloatingDrawer(device, ownLayout, screenLayout, space) : { draw: (): number => 0, drawHalos: (): void => undefined };
  const signLayout = device.createBindGroupLayout({ label: 'root writing', entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: FRAGMENT, sampler: { type: 'filtering' } }] });
  const signSampler = device.createSampler({ label: 'root writing', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
  const writingModule = shaderOf(device, { label: 'root writing', code: rootWritingWgsl(clueOnRoot(plan).at) });
  const writing = renderPipeline(device, {
    label: 'root writing',
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout, signLayout] }),
    vertex: { module: writingModule, entryPoint: 'writingVertex', buffers: [{ arrayStride: WRITING_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x2' }] }] },
    fragment: { module: writingModule, entryPoint: 'writingFragment', targets: [{ format: SCENE_FORMAT, blend: PAINTED }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater', depthBias: 4, depthBiasSlopeScale: 1 },
  });
  const [air, closingAir] = [['root air', airModule] as const, ['closing air', closingModule] as const].map(([name, module]) => renderPipeline(device, {
    label: name,
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout, screenLayout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'airFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list' },
  })) as [Late<GPURenderPipeline>, Late<GPURenderPipeline>];
  const openingMist = renderPipeline(device, {
    label: 'root opening mist',
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout, screenLayout] }),
    vertex: { module: airModule, entryPoint: 'vertexMain' },
    fragment: { module: airModule, entryPoint: 'openingFragment', targets: [{ format: SCENE_FORMAT, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] },
    primitive: { topology: 'triangle-list' },
  });
  const sporeModule = shaderOf(device, { label: 'rift spores', code: riftSporesWgsl() });
  const added: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
  const spores = renderPipeline(device, {
    label: 'rift spores',
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout, screenLayout] }),
    vertex: { module: sporeModule, entryPoint: 'sporeVertex' },
    fragment: { module: sporeModule, entryPoint: 'sporeFragment', targets: [{ format: SCENE_FORMAT, blend: added }] },
    primitive: { topology: 'triangle-list' },
  });
  const wallWindows = createWallWindowPipelines(device, ownLayout, screenLayout);
  const hotel = createHotelDrawer(device, createHotelPipeline(device, ownLayout), space);
  const blank = (format: GPUTextureFormat): GPUTexture => device.createTexture({ label: 'no mirror', size: [1, 1], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
  const noMirror = { picture: blank(SCENE_FORMAT), depth: blank(DEPTH_FORMAT) };
  let mirrored: MirrorHeld | undefined;
  const screens = new WeakMap<SceneTargets, { readonly group: GPUBindGroup; readonly mirrored: MirrorHeld | undefined }>();
  const screenOf = (scene: SceneTargets): GPUBindGroup => {
    const known = screens.get(scene);
    if (known && known.mirrored === mirrored) return known.group;
    const group = device.createBindGroup({ label: 'root air', layout: screenLayout, entries: [{ binding: 0, resource: scene.color.createView() }, { binding: 1, resource: scene.depth.createView() }, { binding: 2, resource: luts.transmittance.createView() }, { binding: 3, resource: luts.multiScattering.createView() }, { binding: 4, resource: luts.sampler }, { binding: 5, resource: (mirrored?.picture ?? noMirror.picture).createView() }, { binding: 6, resource: (mirrored?.scene.depth ?? noMirror.depth).createView() }, { binding: 7, resource: clouds.view }, { binding: 8, resource: clouds.sampler }, { binding: 9, resource: giant.view }, { binding: 10, resource: giant.sampler }] });
    screens.set(scene, { group, mirrored });
    return group;
  };
  const filled = (bytes: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: bytes.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, bytes);
    return buffer;
  };
  const shelved = <Tile extends Pick<RootTile, 'centre' | 'radius'>>(tiles: readonly Tile[]): BallShelf<OnItsGround<Tile>> => shelveBalls(tiles.map(onItsGround), ({ centre, radius }) => ({ middle: space.worldOf(centre), radius }));
  const keptIn = <Tile extends StrandTile>({ vertices, triangles, tiles }: Strands & { readonly tiles: readonly Tile[] }): Pieces<Tile> => ({ vertices: filled(vertices, GPUBufferUsage.VERTEX), indices: filled(triangles, GPUBufferUsage.INDEX), tiles, shelf: shelved(tiles), isBeyond: beyondAll(tiles) });
  const ball: SodBall = { up: space.up, across: space.across, inward: space.inward, radius: ROOT_SPACE.radius };
  const lawnNow = (): SodLawn => {
    if (!shown) throw new Error('The land of roots has no ground to grow grass on yet');
    return { group: shown.sods, ball, ...shown.meadow.field() };
  };
  const grass = createSodGrass(device, onBeyond, { plan: turfOf(beyond), weather: RIFT_WEATHER, air: { layout: ownLayout, group: own } }, sodLayout, lawnNow);
  let shown: LaidLand | undefined;
  let dwellers: Dwellers | undefined;
  let planes: readonly Plane[] = [];
  let hasLawn = false;
  let grown: readonly GrassPass[] = [];
  let isLandClosing = false;
  let isInRift = false;
  let seenFrom: Spot = [0, 0, 0];
  let floatsSpores = false;
  let lamps: readonly StandingLamp[] = [];
  const hiddenFrom = ({ eye, inChord }: Pick<RootsSeen, 'eye' | 'inChord'>, film: number | undefined): HidesBall => {
    const [groundHides, rockHides] = [groundHidesFrom(eye, film === undefined ? undefined : film - ROOT_SPACE.radius), inChord === undefined ? hiddenFromFar(eye) : hiddenFromChord(inChord)];
    return (centre, radius) => groundHides(centre, radius) || rockHides(centre, radius);
  };

  const lay = ({ vertices, skin, tiles, afar, waters }: RootLand): void => {
    const before = shown;
    if (!before) stream.fill(waters);
    const signed = new Int8Array(vertices);
    const [kept, keptTriangles] = [filled(vertices, GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE), filled(skin.triangles, GPUBufferUsage.INDEX | GPUBufferUsage.STORAGE)];
    const signedAt = (corner: number, byte: number): number => signed[corner * ROOT_VERTEX_BYTES + byte]! / 127;
    const meadow = createRootMeadow(device, { ...skin, levelAt: (corner) => signedAt(corner, 13), openAt: (corner) => signedAt(corner, 15) * 0.5 + 0.5, clue: clueOnRoot(plan).at, pass: plan.pass }, tiles, before?.meadow);
    const sods = device.createBindGroup({ label: 'root lawns', layout: sodLayout, entries: [{ binding: 0, resource: { buffer: meadow.buffer } }] });
    shown = { meadow, sods, afar: keptIn(afar), vertices: kept, indices: keptTriangles, fine: fineSkin.groupOf(kept, keptTriangles), tiles, shelf: shelved(tiles), isBeyond: beyondAll(tiles) };
    if (before) letGo(before);
  };

  return {
    isInhabited,
    isLaid: () => shown !== undefined,
    isFilled: () => dwellers !== undefined,
    shade: castingTogether([
      createJungleShade(device, crownShade, space, () => dwellers?.jungle),
      createStoneShade(device, crownShade, space, () => shown && { whole: shown, afar: shown.afar }, ROOT_VERTEX_BYTES),
    ]),
    mirrorIn: (held) => {
      mirrored = held;
      stream.mirrorIn(held);
    },
    forget: (scene) => {
      screens.delete(scene);
      crystals.forget(scene);
    },
    drawCrystals: (encoder, scene, region) => crystals.drawLarge(encoder, scene, region, own),
    lay,
    fill: (load) => {
      const { signs, writing: laid, strands, built, jungle: sown, grown, windows, garden, lightTree: tree, crystals: grownCrystals, sparks, lightFlowers: trails } = load;
      lay(load);
      crystals.fill(grownCrystals);
      farGarden.fill(garden, sparks);
      lamps = lampsAmong(sparks);
      lightTree.fill(tree);
      lightFlowers.fill(trails);
      dwellers = {
        jungle: createJungleDrawer(device, jungle, space, sown, grown),
        strands: keptIn(strands),
        built: keptIn(built),
        windows: createWallWindowDrawer(device, wallWindows, space, windows, HOTELS.map((each) => hotelWindowRows(each, space))),
        signs: device.createBindGroup({ label: 'root writing', layout: signLayout, entries: [{ binding: 0, resource: signPicture(device, signs) }, { binding: 1, resource: signSampler }] }),
        written: filled(laid.vertices, GPUBufferUsage.VERTEX),
        runs: laid.runs,
      };
    },
    look: (view, seen) => {
      coast.bake();
      planes = planesSeen(view);
      isLandClosing = isClosingFrom(beyond, view.camera) && sphereTouches(planes, space.worldOf(CLOSING_LAND.centre), CLOSING_LAND.radius);
      isInRift = inRift(seen.eye) > 0;
      hotel.layThings(view.laidThings.hotels);
      hotel.look(view.camera, planes, view.walker);
      put('pierced', hotel.pierced());
      chord.look(view);
      seenFrom = seen.eye;
      floatsSpores = seen.inChord === undefined && (isInRift || farShareAt(seen.eye) > 0) && seen.eye[1] < GORGE.rim + (SPORES.box[1] * FARTHEST_SHELL.wide) / 2;
      const night = nightShare(beyond.recipe.night);
      const day = night + (1 - night) * smoothstep(ROOTS_SEEN.dayFrom, ROOTS_SEEN.dayTo, dot(space.up, view.sun));
      put('across', [...space.across, day]);
      put('inward', [...space.inward, surfaceLight(seen.eye).open]);
      put('lamps', nearLamps(lamps, seen.eye));
      put('eye', [...seen.eye, seen.inChord ?? 0]);
      put('being', [...seen.being, 0]);
      const sun = view.sun;
      const up = normalize(view.camera);
      const height = dot(up, sun);
      const [across, inward] = [space.across, space.inward].map((axis) => normalize(tangentPart(axis, up))) as [Vec3, Vec3];
      const turned = (way: Vec3): Vec3 => [dot(way, across), dot(way, up), dot(way, inward)];
      const underShip = beyond.recipe.airship?.sunPast(space.riftFoot, sun, beyond.seed) ?? 1;
      const isBelow = 1 - smoothstep(GORGE.rim - ROOTS_SEEN.shipShades, GORGE.rim, seen.eye[1]);
      const strength = view.sunIntensity * smoothstep(...ROOTS_SEEN.sunRises, height) * (1 - isBelow * (1 - underShip));
      const light = sunThroughAir(height).map((passes, channel) => passes * beyond.recipe.sunlight[channel]! * strength);
      put('sunWay', [...turned(sun), 0]);
      const pole = tangentPart(SKY_FRAME.axis, sun);
      const aside = normalize(length(pole) > 0.05 ? pole : tangentPart(up, sun));
      put('sunAcross', [...turned(aside), 0]);
      put('sunlight', [...light, Math.max(...light) > 1e-3 ? 1 : 0]);
      const byDay = smoothstep(-0.25, 0.35, height);
      put('skyFill', [...nightFall(beyond.recipe.night).map((dark, channel) => dark + (ROOTS_SEEN.skyFill[channel]! - dark) * byDay), 0]);
      put('caveDay', [...dayAtMouth(sun), 0]);
      device.queue.writeBuffer(frame, 0, frameData);
    },
    lawnRound: ({ being }, isMirrored) => {
      if (!isMirrored) hasLawn = shown?.meadow.tend(being, lawnReach) ?? false;
      grown = !hasLawn ? [] : isMirrored ? grass.sparing : grass.layers;
      return grown;
    },
    watersIn: (view, seen) => stream.shownFrom(seen.eye, planesSeen(view), hiddenFrom(seen, undefined)),
    drawSolids: (pass, view, { eye, inChord }, film) => {
      if (!shown) return 0;
      const metresTo = ({ centre, radius }: Pick<RootTile, 'centre' | 'radius'>): number => distanceBetween(centre, eye) - radius;
      const isPainted = (tile: OnItsGround<RootTile | StrandTile>): boolean => tile.isOnPlain && metresTo(tile) > ROOTS_SEEN.plain.paintedFrom;
      const { isWhole, isAfar } = stoneDrawnFrom(eye);
      const hides = hiddenFrom({ eye, inChord }, film);
      const isInHaze = hiddenByHazeFrom(eye);
      const isInSight = ({ centre, radius }: Pick<RootTile, 'centre' | 'radius'>): boolean => !isInHaze(centre, radius) && !hides(centre, radius);
      const near = (shown.isBeyond(eye, FARTHEST_WHOLE) ? [] : shown.shelf.inView(planes)).filter((tile) => metresTo(tile) < ROOTS_SEEN.stone && isInSight(tile) && !isPainted(tile) && isWhole(tile.centre)).sort((a, b) => metresTo(a) - metresTo(b));
      pass.setBindGroup(0, own);
      let triangles = isInRift ? hotel.draw(pass) : 0;
      if (!hotel.showsRift()) return triangles;
      triangles += chord.draw(pass, space.worldOf(eye));
      if (eye[1] - SALAR.level > SEEN_UNTIL) return triangles;
      grown.forEach((layer) => layer.draw(pass, view.camera, view.centre));
      pass.setBindGroup(0, own);
      pass.setPipeline(stone.now);
      pass.setVertexBuffer(0, shown.vertices);
      pass.setIndexBuffer(shown.indices, 'uint32');
      const isRunInSight = runSight(planes, space.worldOf, hides, SKIN_GIVES);
      const drawn = near.map(({ runs }) => runsDrawn(fineSkin.levels, runs, eye, isRunInSight));
      for (const { first, count } of drawn.flatMap(({ plain }) => plain)) {
        pass.drawIndexed(count, 1, first);
        triangles += count / 3;
      }
      pass.setPipeline(fineStone.now);
      pass.setBindGroup(1, shown.fine);
      triangles += fineSkin.draw(pass, drawn.flatMap(({ fine }) => fine));
      pass.setPipeline(stone.now);
      const drawPieces = <Tile extends StrandTile>({ vertices, indices, shelf, isBeyond }: Pieces<Tile>, within: number, isWanted: (tile: OnItsGround<Tile>) => boolean): void => {
        if (isBeyond(eye, within)) return;
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, 'uint32');
        for (const tile of shelf.inView(planes)) {
          if (!isWanted(tile)) continue;
          pass.drawIndexed(tile.count, 1, tile.first);
          triangles += tile.count / 3;
        }
      };
      drawPieces(shown.afar, Infinity, (tile) => isAfar(tile.centre) && isInSight(tile) && !isPainted(tile));
      if (dwellers) drawPieces(dwellers.built, FARTHEST_WHOLE, (tile) => isWhole(tile.centre) && isInSight(tile) && isShown(tile.seen, distanceBetween(tile.centre, eye) - tile.radius));
      if (dwellers) drawPieces(dwellers.strands, ROOTS_SEEN.strands, ({ centre, radius }) => distanceBetween(centre, eye) - radius < ROOTS_SEEN.strands && !hides(centre, radius));
      triangles += dwellers?.jungle.draw(pass, eye, planes, hides) ?? 0;
      triangles += floating.draw(pass, eye, planes);
      triangles += lightTree.draw(pass, eye, planes);
      triangles += farGarden.draw(pass, eye, planes);
      triangles += crystals.drawSmall(pass, { eye, viewProjection: view.viewProjection, sees: (middle, reach) => sphereTouches(planes, middle, reach), hides, isMirrored: film !== undefined });
      triangles += boats.draw(pass, view);
      pass.setBindGroup(0, own);
      if (dwellers && isInRift) triangles += dwellers.windows.draw(pass, eye, planes);
      pass.setBindGroup(0, own);
      pass.setBindGroup(1, shown.sods);
      const plots = shown.meadow.plots().map((plot) => ({ ...plot, metres: metresTo(plot) })).filter(({ centre, radius, metres }) => metres < FLOWERS_GONE && sphereTouches(planes, space.worldOf(centre), radius + ROOT_FLOWERS.standsUnder));
      triangles += flowers.draw(pass, plots);
      triangles += lightFlowers.draw(pass, eye, planes);
      if (!dwellers) return triangles;
      for (const { centre, radius, first, count } of dwellers.runs) {
        if (distanceBetween(centre, eye) > ROOTS_SEEN.writing || !sphereTouches(planes, space.worldOf(centre), radius)) continue;
        pass.setPipeline(writing.now);
        pass.setBindGroup(1, dwellers.signs);
        pass.setVertexBuffer(0, dwellers.written);
        pass.draw(count, 1, first);
        triangles += count / 3;
      }
      return triangles;
    },
    drawWaters: (overGround, seen, film) => {
      if (!shown || !hotel.showsRift() || seen.eye[1] - SALAR.level > SEEN_UNTIL) return 0;
      return stream.draw(overGround, own, seen.eye, planes, hiddenFrom(seen, film));
    },
    drawOpeningMist: (encoder, scene, output, region) => {
      const pass = encoder.beginRenderPass({ label: 'root opening mist', colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }] });
      confine(pass, region, output);
      pass.setBindGroup(0, own);
      pass.setBindGroup(1, screenOf(scene));
      pass.setPipeline(openingMist.now);
      pass.draw(3);
      pass.end();
    },
    drawAir: (encoder, scene, output, region, more) => {
      const pass = encoder.beginRenderPass({ label: 'root air', colorAttachments: [{ view: output.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
      confine(pass, region, output);
      pass.setBindGroup(0, own);
      pass.setBindGroup(1, screenOf(scene));
      pass.setPipeline((isLandClosing ? closingAir : air).now);
      pass.draw(3);
      floating.drawHalos(pass);
      if (dwellers && isInRift) {
        dwellers.windows.drawShine(pass, seenFrom, planes);
      }
      farGarden.drawSparks(pass, seenFrom);
      if (floatsSpores && !hotel.isInside()) {
        pass.setPipeline(spores.now);
        pass.draw(6, RIFT_SPORES.grains);
      }
      more(pass);
      pass.end();
    },
  };
}
