/** @central Draws the land of stone roots whenever a view's eyes are in it, in place of the whole land: the stone in tiles, nearest first and only as far as the mist lets one see, the grass on the lawns close by, and then the mist itself over everything in one full-screen pass. */
import { aheadPlane, type Plane, sidePlanes, sphereTouches } from '../math/frustum.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { distanceBetween, dot, length, normalize, tangentPart, type Vec3 } from '../math/vec3.ts';
import { createJungleDrawer, createJunglePipelines, type JungleDrawer } from './jungle-drawer.ts';
import { createFloatingDrawer } from './floating-drawer.ts';
import { createRootFlowers } from './root-flowers.ts';
import { createRootMeadow, type RootMeadow } from './root-meadow.ts';
import { ROOT_VERTEX_BYTES, type RootLoad, type RootTile } from '../mesh/roots/root-load.ts';
import { stoneDrawnFrom } from '../mesh/roots/whole-or-afar.ts';
import type { BuildingTile } from '../mesh/roots/buildings.ts';
import type { Strands, StrandTile } from '../mesh/roots/root-strands.ts';
import { WRITING_VERTEX_FLOATS, type WritingRun } from '../mesh/cave/writing-mesh.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { NIGHT_SKY } from '../world/atmosphere.ts';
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
import { inRift, isHiddenByHaze } from '../world/roots/rift-haze.ts';
import { planRoots } from '../world/roots/root-plan.ts';
import { CARVING } from '../world/roots/carving.ts';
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
import { LAWN_FROM_AFAR, lawnDrawn, type LawnSegments } from './lawn-stages.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import type { CloudShell } from './cloudscape.ts';
import { isClosingFrom, type PlanetPlan } from '../world/planet-recipe.ts';
import { RIFT_FLOWERS_WGSL } from './shaders/root-flower.wgsl.ts';
import { rootsAirWgsl, ROOTS_FRAME, ROOTS_GRASS_WGSL, ROOTS_LOOK, rootsStoneWgsl } from './shaders/roots.wgsl.ts';
import { clueOnRoot } from '../world/clues/clue-walls.ts';
import { ROOM_CHISEL_VERTICES, ROOM_CHISEL_WGSL, ROOM_LAMP_VERTICES, roomLampWgsl, roomsWgsl, roomWritingWgsl } from './shaders/rooms.wgsl.ts';
import { createHotelDrawer, createHotelPipeline, hotelWindowRows } from './hotel-drawer.ts';
import { createWallWindowDrawer, createWallWindowPipelines, type WallWindowDrawer } from './wall-window-drawer.ts';
import { FARTHEST_SHELL, SPORES } from '../techniques/index.ts';
import { midnightReign } from '../world/midnight-look.ts';
import { RIFT_SPORES, riftSporesWgsl } from './shaders/rift-spores.wgsl.ts';
import { PAINTED } from './book-drawer.ts';
import { signPicture } from './sign-picture.ts';
import { createChordDrawer } from './chord-drawer.ts';
import { createFarGardenDrawer } from './far-garden-drawer.ts';
import { isUnderStone, type RowboatShelf } from './rowboat-pass.ts';
import { UNDER_STONE } from './shaders/boat-light.wgsl.ts';
import { createStreamDrawer } from './stream-drawer.ts';
import type { MirrorHeld } from './salt-mirror.ts';
import type { FrameView } from './view.ts';
import { inPicture } from '../world/in-view.ts';
import { createJungleShade } from './jungle-shade.ts';
import { createStoneShade } from './stone-shade.ts';
import { castingTogether } from './timber-pass.ts';
import type { ShadeCaster } from './rock-shade.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import type { WorldResources } from './world-resources.ts';

export const ROOTS_SEEN = { stone: 1500, plain: { under: 22, paintedFrom: 330, lip: 24 }, strands: 80, fittings: 60, rooms: 34, dayFrom: -0.25, dayTo: 0.3, sunRises: [-0.03, 0.05], skyFill: [0.3, 0.36, 0.5] } as const;

const [LEAST, MOST] = [ROOT_STONE.bounds.min, ROOT_STONE.bounds.max];
const CLOSING_LAND = { centre: [(LEAST[0] + MOST[0]) / 2, GORGE.rim, (LEAST[2] + MOST[2]) / 2] as Vec3, radius: Math.hypot(MOST[0] - LEAST[0], MOST[2] - LEAST[2]) / 2 } as const;

interface Pieces<Tile extends StrandTile = StrandTile> {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly tiles: readonly Tile[];
}

export interface RootsPass {
  readonly isInhabited: boolean;
  readonly fill: (load: RootLoad) => void;
  readonly isFilled: () => boolean;
  readonly shade: ShadeCaster;
  readonly look: (view: FrameView, seen: RootsSeen) => void;
  readonly drawSolids: (pass: GPURenderPassEncoder, seen: RootsSeen, film?: number) => number;
  readonly drawAir: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined, more: (pass: GPURenderPassEncoder) => void) => void;
  readonly drawOpeningMist: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined) => void;
  readonly mirrorIn: (held: MirrorHeld | undefined) => void;
  readonly forget: (scene: SceneTargets) => void;
}

export function createRootsPass(device: GPUDevice, world: WorldResources, noise: CloudNoise, luts: AtmosphereLuts, clouds: Pick<CloudShell, 'view' | 'sampler'>, giant: GiantWeather, beyond: PlanetPlan, { space, carving }: RootsView, dayAtMouth: (sun: Vec3) => readonly number[], crownShade: TreeShadeMap, boatShelf: RowboatShelf): RootsPass {
  const label = 'stone roots';
  const plan = planRoots();
  const { rooms } = plan;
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
      { binding: 4, visibility: FRAGMENT, texture: { sampleType: 'float' } },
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
  const [columns, rows] = CARVING.cells;
  const carved = device.createTexture({ label: 'room carving', size: [columns, rows], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  let carvedRevision = -1;
  const own = device.createBindGroup({ label, layout: ownLayout, entries: [{ binding: 0, resource: { buffer: world.frame } }, { binding: 1, resource: { buffer: frame } }, { binding: 2, resource: noise.shape.createView() }, { binding: 3, resource: repeating }, { binding: 7, resource: noise.grit.createView() }, { binding: 4, resource: carved.createView() }, { binding: 6, resource: coast.view }, { binding: 8, resource: { buffer: world.ripples } }, { binding: 9, resource: luts.transmittance.createView() }, { binding: 10, resource: luts.sampler }, { binding: 5, resource: world.wind }, { binding: 11, resource: { buffer: crownShade.lens } }, { binding: 12, resource: crownShade.view }, { binding: 13, resource: crownShade.sampler }] });
  const tuftLayout = device.createBindGroupLayout({ label: 'root grass', entries: [{ binding: 0, visibility: VERTEX, buffer: { type: 'read-only-storage' } }] });
  const screenLayout = device.createBindGroupLayout({ label: 'root air', entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 2, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 4, visibility: FRAGMENT, sampler: { type: 'filtering' } }, { binding: 5, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 6, visibility: FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 7, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } }, { binding: 8, visibility: FRAGMENT, sampler: { type: 'filtering' } }, { binding: 9, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 10, visibility: FRAGMENT, sampler: { type: 'filtering' } }] });
  const [stoneModule, grassModule, airModule, closingModule] = [['stone roots', rootsStoneWgsl(roomsWgsl(rooms), beyond)], ['root grass', ROOTS_GRASS_WGSL], ['root air', rootsAirWgsl(beyond, { isClosing: false })], ['closing air', rootsAirWgsl(beyond, { isClosing: true })]].map(([name, code]) => shaderOf(device, { label: name!, code: code! })) as [GPUShaderModule, GPUShaderModule, GPUShaderModule, GPUShaderModule];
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
  const lawnOf = (LAWN_SEGMENTS: LawnSegments): Late<GPURenderPipeline> => renderPipeline(device, {
    label: 'root grass',
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout, tuftLayout] }),
    vertex: { module: grassModule, entryPoint: 'grassVertex', constants: { LAWN_SEGMENTS } },
    fragment: { module: grassModule, entryPoint: 'grassFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil,
  });
  const grass = { 2: lawnOf(2), 3: lawnOf(3) } as const;
  const flowers = createRootFlowers(device, RIFT_FLOWERS_WGSL, [ownLayout, tuftLayout]);
  const jungle = createJunglePipelines(device, ownLayout);
  const boats = boatShelf.drawnIn({ label: 'rowboats under the stone', light: UNDER_STONE, layout: ownLayout, group: own, holds: (middle) => isUnderStone(space, middle), sees: ({ viewProjection }) => inPicture(viewProjection) });
  const stream = createStreamDrawer(device, ownLayout, repeating, space);
  const farGarden = createFarGardenDrawer(device, ownLayout, screenLayout, space);
  const chord = createChordDrawer(device, ownLayout, space);
  const isInhabited = beyond.recipe.isUninhabited !== true;
  const floating = isInhabited ? createFloatingDrawer(device, ownLayout, screenLayout, space) : { draw: (): number => 0, drawHalos: (): void => undefined };
  const lampModule = shaderOf(device, { label: 'room lamps', code: roomLampWgsl(rooms) });
  const lamps = renderPipeline(device, {
    label: 'room lamps',
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout] }),
    vertex: { module: lampModule, entryPoint: 'lampVertex' },
    fragment: { module: lampModule, entryPoint: 'lampFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil,
  });
  const chiselModule = shaderOf(device, { label: 'room chisel', code: ROOM_CHISEL_WGSL });
  const chisel = renderPipeline(device, {
    label: 'room chisel',
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout] }),
    vertex: { module: chiselModule, entryPoint: 'chiselVertex' },
    fragment: { module: chiselModule, entryPoint: 'chiselFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil,
  });
  const signLayout = device.createBindGroupLayout({ label: 'room writing', entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: FRAGMENT, sampler: { type: 'filtering' } }] });
  const signSampler = device.createSampler({ label: 'room writing', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
  const writingModule = shaderOf(device, { label: 'room writing', code: roomWritingWgsl(clueOnRoot(plan).at) });
  const writing = renderPipeline(device, {
    label: 'room writing',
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
  const sporeModule = shaderOf(device, { label: 'rift spores', code: riftSporesWgsl(rooms) });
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
  const keptIn = <Tile extends StrandTile>({ vertices, triangles, tiles }: Strands & { readonly tiles: readonly Tile[] }): Pieces<Tile> => ({ vertices: filled(vertices, GPUBufferUsage.VERTEX), indices: filled(triangles, GPUBufferUsage.INDEX), tiles });
  let shown: { readonly meadow: RootMeadow; readonly jungle: JungleDrawer; readonly strands: Pieces; readonly built: Pieces<BuildingTile>; readonly afar: Pieces; readonly vertices: GPUBuffer; readonly indices: GPUBuffer; readonly fine: GPUBindGroup; readonly tufts: GPUBindGroup; readonly windows: WallWindowDrawer; readonly tiles: readonly RootTile[]; readonly signs: GPUBindGroup; readonly written: GPUBuffer; readonly runs: readonly WritingRun[] } | undefined;
  let planes: readonly Plane[] = [];
  let viewing: Pick<FrameView, 'camera' | 'viewProjection'> | undefined;
  let isLandClosing = false;
  let isInRift = false;
  let seenFrom: Spot = [0, 0, 0];
  let floatsSpores = false;

  return {
    isInhabited,
    isFilled: () => shown !== undefined,
    shade: castingTogether([
      createJungleShade(device, crownShade, space, () => shown?.jungle),
      createStoneShade(device, crownShade, space, () => shown && { whole: shown, afar: shown.afar }, ROOT_VERTEX_BYTES),
    ]),
    mirrorIn: (held) => {
      mirrored = held;
      stream.mirrorIn(held);
    },
    forget: (scene) => screens.delete(scene),
    fill: ({ vertices, skin, tiles, signs, writing: laid, strands, afar, built, jungle: sown, grown, windows, waters, garden, sparks }) => {
      stream.fill(waters);
      farGarden.fill(garden, sparks);
      const signed = new Int8Array(vertices);
      const [kept, keptTriangles] = [filled(vertices, GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE), filled(skin.triangles, GPUBufferUsage.INDEX | GPUBufferUsage.STORAGE)];
      const meadow = createRootMeadow(device, { ...skin, levelAt: (corner) => signed[corner * ROOT_VERTEX_BYTES + 13]! / 127, rooms, clue: clueOnRoot(plan).at });
      shown = {
        meadow,
        jungle: createJungleDrawer(device, jungle, space, sown, grown),
        strands: keptIn(strands),
        built: keptIn(built),
        afar: keptIn(afar),
        vertices: kept,
        indices: keptTriangles,
        fine: fineSkin.groupOf(kept, keptTriangles),
        tufts: device.createBindGroup({ label: 'root grass', layout: tuftLayout, entries: [{ binding: 0, resource: { buffer: meadow.buffer } }] }),
        tiles,
        windows: createWallWindowDrawer(device, wallWindows, space, windows, hotelWindowRows(space)),
        signs: device.createBindGroup({ label: 'room writing', layout: signLayout, entries: [{ binding: 0, resource: signPicture(device, signs) }, { binding: 1, resource: signSampler }] }),
        written: filled(laid.vertices, GPUBufferUsage.VERTEX),
        runs: laid.runs,
      };
    },
    look: (view, seen) => {
      coast.bake();
      viewing = view;
      planes = [...sidePlanes(view.viewProjection), aheadPlane(view.viewProjection)];
      isLandClosing = isClosingFrom(beyond, view.camera) && sphereTouches(planes, space.worldOf(CLOSING_LAND.centre), CLOSING_LAND.radius);
      isInRift = inRift(seen.eye) > 0;
      hotel.look(view.camera, planes, view.walker);
      chord.look(view.viewProjection);
      seenFrom = seen.eye;
      floatsSpores = seen.inChord === undefined && (isInRift || farShareAt(seen.eye) > 0) && seen.eye[1] < GORGE.rim + (SPORES.box[1] * FARTHEST_SHELL.wide) / 2;
      const { night } = ROOTS_LOOK.mist;
      const day = night + (1 - night) * smoothstep(ROOTS_SEEN.dayFrom, ROOTS_SEEN.dayTo, dot(space.up, view.sun));
      put('across', [...space.across, day]);
      put('inward', [...space.inward, surfaceLight(seen.eye).open]);
      put('eye', [...seen.eye, seen.inChord ?? 0]);
      put('being', [...seen.being, 0]);
      const sun = view.sun;
      const up = normalize(view.camera);
      const height = dot(up, sun);
      const [across, inward] = [space.across, space.inward].map((axis) => normalize(tangentPart(axis, up))) as [Vec3, Vec3];
      const turned = (way: Vec3): Vec3 => [dot(way, across), dot(way, up), dot(way, inward)];
      const strength = view.sunIntensity * smoothstep(...ROOTS_SEEN.sunRises, height);
      const light = sunThroughAir(height).map((passes, channel) => passes * beyond.recipe.sunlight[channel]! * strength);
      put('sunWay', [...turned(sun), midnightReign(up, sun)]);
      const pole = tangentPart(SKY_FRAME.axis, sun);
      const aside = normalize(length(pole) > 0.05 ? pole : tangentPart(up, sun));
      put('sunAcross', [...turned(aside), 0]);
      put('sunlight', [...light, Math.max(...light) > 1e-3 ? 1 : 0]);
      const byDay = smoothstep(-0.25, 0.35, height);
      put('skyFill', [...NIGHT_SKY.ambient.map((dark, channel) => dark + (ROOTS_SEEN.skyFill[channel]! - dark) * byDay), 0]);
      put('caveDay', [...dayAtMouth(sun), 0]);
      const { tip, along } = carving.chisel();
      put('chiselTip', [...tip, 0]);
      put('chiselWay', [...along, 0]);
      if (carvedRevision !== carving.revision()) {
        carvedRevision = carving.revision();
        device.queue.writeTexture({ texture: carved }, carving.cells, { bytesPerRow: columns }, [columns, rows]);
      }
      device.queue.writeBuffer(frame, 0, frameData);
    },
    drawSolids: (pass, { eye, being, inChord }, film) => {
      if (!shown) return 0;
      const metresTo = ({ centre, radius }: Pick<RootTile, 'centre' | 'radius'>): number => distanceBetween(centre, eye) - radius;
      const isPainted = (tile: Pick<RootTile, 'centre' | 'radius'>): boolean => tile.centre[1] > GORGE.rim - ROOTS_SEEN.plain.under && metresTo(tile) > ROOTS_SEEN.plain.paintedFrom && offMouth(tile.centre[0], tile.centre[2]) > tile.radius + ROOTS_SEEN.plain.lip;
      const { isWhole, isAfar } = stoneDrawnFrom(eye);
      const [groundHides, rockHides] = [groundHidesFrom(eye, film === undefined ? undefined : film - ROOT_SPACE.radius), inChord === undefined ? hiddenFromFar(eye) : hiddenFromChord(inChord)];
      const hides: HidesBall = (centre, radius) => groundHides(centre, radius) || rockHides(centre, radius);
      const isInSight = ({ centre, radius }: Pick<RootTile, 'centre' | 'radius'>): boolean => !isHiddenByHaze(eye, centre, radius) && !hides(centre, radius);
      const near = shown.tiles.filter((tile) => metresTo(tile) < ROOTS_SEEN.stone && isInSight(tile) && !isPainted(tile) && isWhole(tile.centre) && sphereTouches(planes, space.worldOf(tile.centre), tile.radius)).sort((a, b) => metresTo(a) - metresTo(b));
      pass.setBindGroup(0, own);
      let triangles = isInRift ? hotel.draw(pass) : 0;
      if (!hotel.showsRift()) return triangles;
      triangles += chord.draw(pass, space.worldOf(eye));
      if (eye[1] - SALAR.level > SEEN_UNTIL) return triangles;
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
      const drawPieces = <Tile extends StrandTile>({ vertices, indices, tiles }: Pieces<Tile>, isWanted: (tile: Tile) => boolean): void => {
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, 'uint32');
        for (const tile of tiles) {
          if (!isWanted(tile) || !sphereTouches(planes, space.worldOf(tile.centre), tile.radius)) continue;
          pass.drawIndexed(tile.count, 1, tile.first);
          triangles += tile.count / 3;
        }
      };
      drawPieces(shown.afar, (tile) => isAfar(tile.centre) && isInSight(tile) && !isPainted(tile));
      drawPieces(shown.built, (tile) => isWhole(tile.centre) && isInSight(tile) && (!tile.isFitting || distanceBetween(tile.centre, eye) - tile.radius < ROOTS_SEEN.fittings));
      drawPieces(shown.strands, ({ centre, radius }) => !hides(centre, radius) && distanceBetween(centre, eye) - radius < ROOTS_SEEN.strands);
      triangles += shown.jungle.draw(pass, eye, planes, hides);
      triangles += floating.draw(pass, eye, planes);
      triangles += farGarden.draw(pass, eye, planes);
      triangles += viewing ? boats.draw(pass, viewing) : 0;
      pass.setBindGroup(0, own);
      triangles += stream.draw(pass, eye, planes, hides);
      if (isInRift) triangles += shown.windows.draw(pass, eye, planes);
      const { meadow } = shown;
      const lawns = near.map((tile) => ({ tile, metres: metresTo(tile) })).filter(({ tile, metres }) => tile.lawn > 0 && metres < ROOTS_LOOK.grass.seen);
      meadow.tend(lawns);
      pass.setBindGroup(1, shown.tufts);
      const mostBlades = distanceBetween(eye, being) > LAWN_FROM_AFAR.metres ? LAWN_FROM_AFAR.blades : Infinity;
      const plots = lawns.flatMap(({ tile }) => meadow.plotsOn(tile)).map((plot) => ({ ...plot, metres: metresTo(plot) })).filter(({ centre, radius, metres }) => metres < ROOTS_LOOK.grass.seen && sphereTouches(planes, space.worldOf(centre), radius + ROOTS_LOOK.grass.tall));
      for (const { first, metres, tufts: sown } of plots) {
        const { segments, corners, tufts } = lawnDrawn(sown, metres, mostBlades);
        pass.setPipeline(grass[segments].now);
        pass.draw(corners, tufts, 0, first);
        triangles += (corners * tufts) / 3;
      }
      triangles += flowers.draw(pass, plots);
      rooms.forEach(({ hollow: { heart, radius } }, which) => {
        if (distanceBetween(heart, eye) > ROOTS_SEEN.rooms + radius || !sphereTouches(planes, space.worldOf(heart), radius)) return;
        pass.setPipeline(lamps.now);
        pass.draw(ROOM_LAMP_VERTICES, 1, 0, which);
        triangles += ROOM_LAMP_VERTICES / 3;
      });
      if (distanceBetween(carving.wall.heart, eye) < ROOTS_SEEN.rooms) {
        pass.setPipeline(chisel.now);
        pass.draw(ROOM_CHISEL_VERTICES);
        triangles += ROOM_CHISEL_VERTICES / 3;
      }
      for (const { centre, radius, first, count } of shown.runs) {
        if (distanceBetween(centre, eye) > ROOTS_SEEN.rooms || !sphereTouches(planes, space.worldOf(centre), radius)) continue;
        pass.setPipeline(writing.now);
        pass.setBindGroup(1, shown.signs);
        pass.setVertexBuffer(0, shown.written);
        pass.draw(count, 1, first);
        triangles += count / 3;
      }
      return triangles;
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
      if (shown && isInRift) {
        shown.windows.drawShine(pass, seenFrom, planes);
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
