/** @central Draws the caves whenever a view's eyes are in them, in place of the whole land: the rock and its glowing moss, what grows and lives there, the white rooms with their works, then the water, which over the dome's flooded floor is a true mirror from cave-mirror.ts, the haze, the light around every moss patch and the weather of the climate. Only what stands near and in the picture is drawn, nearest first. CAVES_SEEN holds how far each kind of thing is drawn. */
import { createCaveMeadowPass } from './cave-meadow-pass.ts';
import { sphereTouches, type Plane } from '../math/frustum.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { CAVE_MEDUSA_ROW } from '../world/cave/cave-medusas.ts';
import { DEN_HOME_FLOATS, NEWT_ROW_FLOATS } from '../life/newts.ts';
import { caveGrowths, creatureBody } from '../mesh/cave/cave-growth.ts';
import { shareCorners } from '../mesh/cave/shared-corners.ts';
import type { CaveLoad, LifeRun } from '../mesh/cave/cave-load.ts';
import { metresToRun, TORCH_ROW_FLOATS } from '../mesh/cave/cave-load.ts';
import { type CellRun, GALLERY_VERTEX_BYTES, galleryMesh } from '../mesh/cave/gallery-mesh.ts';
import { GROWTH_FLOATS } from '../mesh/cave/growth-shapes.ts';
import { CAVE_WILD, CREATURE_KINDS, PLANT_KINDS, type PlantKind } from '../world/cave/cave-life.ts';
import { SPORES } from '../techniques/index.ts';
import { CHAMBERS, climateAt, type StirredAir, stirredAfter } from '../world/cave/cave-look.ts';
import { CAVE_SPACE } from '../world/cave/cave-space.ts';
import type { CaveSeen, CaveView } from '../world/cave/cave-view.ts';
import { eastSlot, FAR_HALL, GALLERY, GALLERY_DEEP, GALLERY_LEFT, GALLERY_METRES, GALLERY_ROWS, type GalleryPlan, isFarHall, isGalleryCell, northSlot, planGallery } from '../world/cave/gallery-plan.ts';
import { createGallerySight, WAY_OUT } from '../world/cave/gallery-sight.ts';
import { linearOf } from '../world/colour.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { dayInCaves } from './cave-day.ts';
import { nightShare } from '../world/night-light.ts';
import { FIRST_NIGHT } from '../world/planets/first-planet.ts';
import { createBatPass } from './bat-pass.ts';
import type { BookShelf } from './book-shelf.ts';
import { caveVertexBuffer } from './cave-mouth-pass.ts';
import { planesSeen } from '../world/in-view.ts';
import { CAVE_MIRROR, createCaveMirror } from './cave-mirror.ts';
import { createCrystalDrawer } from './crystal-drawer.ts';
import { crystalWgsl } from './shaders/crystal.wgsl.ts';
import { CRYSTALS_IN_CAVES } from './shaders/crystal-places.wgsl.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { createGalleryWorks, type GalleryWork } from './gallery-works.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { CAVE_AIR, CAVE_AIR_WGSL, MOST_DROPS } from './shaders/cave-air.wgsl.ts';
import { CAVE_FRAME, INK_ROWS } from './shaders/cave-common.wgsl.ts';
import { CAVE_GROWTH_WGSL } from './shaders/cave-growth.wgsl.ts';
import { caveRockWgsl } from './shaders/cave-rock.wgsl.ts';
import { GALLERY_WGSL } from './shaders/gallery.wgsl.ts';
import { createLanternRoomPass } from './lantern-room-pass.ts';
import { ROOM_BINDING } from './shaders/lantern-room-light.wgsl.ts';
import { createScriptDrawer } from './script-drawer.ts';
import type { FrameView } from './view.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { WorldResources } from './world-resources.ts';

const CROWDS: ReadonlySet<PlantKind> = new Set(['cushion', 'liana', 'frostflower']);

export const CAVES_SEEN = { rock: 126, plants: 42, crowds: 100, coarseFrom: 12, creatures: 45, lights: 48, gallery: 70, hangsFrom: 34, takesDownFrom: 90 } as const;

export interface CavePass {
  readonly fill: (load: CaveLoad) => void;
  readonly isFilled: () => boolean;
  readonly look: (view: FrameView, seen: CaveSeen) => void;
  readonly grow: (encoder: GPUCommandEncoder, view: FrameView, seen: CaveSeen) => void;
  readonly drawSolids: (pass: GPURenderPassEncoder, view: FrameView, seen: CaveSeen) => number;
  readonly drawCrystals: (encoder: GPUCommandEncoder, scene: SceneTargets, region: ScreenRegion | undefined) => number;
  readonly drawOpeningMist: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined) => void;
  readonly drawAir: (encoder: GPUCommandEncoder, view: FrameView, seen: CaveSeen, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined) => void;
  readonly keepWorks: (encoder: GPUCommandEncoder, seen: CaveSeen | undefined) => void;
  readonly forget: (scene: SceneTargets) => void;
}

interface Skin {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly tiles: CaveLoad['rock']['tiles'];
  readonly plants: CaveLoad['plants']['runs'];
  readonly creatures: CaveLoad['creatures']['runs'];
  readonly newts: GPUBuffer;
  readonly medusas: GPUBuffer;
  readonly torches: Float32Array;
  readonly life: GPUBindGroup;
  readonly lights: GPUBindGroup;
}

const LAID_OVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };
const ADDED: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

function cellsOf(plan: GalleryPlan): Uint32Array<ArrayBuffer> {
  const { side, cell } = GALLERY;
  const cells = new Uint32Array(side * GALLERY_ROWS * 2);
  for (let row = 0; row < GALLERY_ROWS; row++) {
    for (let column = 0; column < side; column++) {
      if (!isGalleryCell(column, row)) {
        cells[(row * side + column) * 2] = 15;
        continue;
      }
      const shut = [plan.eastShut[eastSlot(column, row)]!, plan.eastShut[eastSlot(column + 1, row)]!, plan.northShut[northSlot(column, row)]!, plan.northShut[northSlot(column, row + 1)]!];
      cells[(row * side + column) * 2] = shut.reduce((bits, isShut, way) => bits | (isShut << way), 0);
    }
  }
  for (const { at, facing, piece } of plan.slots) {
    const column = Math.floor((at[0] + facing[0] * 0.5 + GALLERY_METRES / 2) / cell);
    const row = Math.floor((at[2] + facing[1] * 0.5) / cell);
    const way = facing[0] > 0 ? 0 : facing[0] < 0 ? 1 : facing[1] > 0 ? 2 : 3;
    cells[(row * side + column) * 2 + 1]! |= (piece + 1) << (way * 8);
  }
  return cells;
}

export function createCavePass(device: GPUDevice, world: WorldResources, noise: CloudNoise, cave: CaveView, works: readonly GalleryWork[], shelf: BookShelf, seed: number, onBeyond: WorldResources, beyond: PlanetPlan): CavePass {
  const label = 'caves';
  const { space, gallery } = cave;
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const both = VERTEX | FRAGMENT;
  const uniform = (size: number, name: string): GPUBuffer => device.createBuffer({ label: name, size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const filled = (name: string, bytes: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label: name, size: bytes.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, bytes);
    return buffer;
  };
  const frame = uniform(CAVE_FRAME.floats * 4, 'cave frame');
  const frameData = new Float32Array(CAVE_FRAME.floats);
  const put = (name: string, values: readonly number[]): void => frameData.set(values, CAVE_FRAME.offsets[name]);
  const inks = uniform(INK_ROWS * 16, 'cave inks');
  device.queue.writeBuffer(inks, 0, new Float32Array(CHAMBERS.flatMap(({ inks: family, neon, stone, bright }) => [...[...family, neon].flatMap((ink) => [...linearOf(ink), 0]), ...linearOf(stone), bright])));
  const mirror = createCaveMirror(device);
  const mirrorCave = uniform(CAVE_FRAME.floats * 4, 'mirrored cave frame');
  put('up', [...space.up, CAVE_SPACE.radius]);
  put('gallery', [...gallery, 0]);
  const meadow = createCaveMeadowPass(device, onBeyond, beyond, space);

  const repeating = gritSampler(device);
  const smooth = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear' });
  const caveLayout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: both, buffer: { type: 'uniform' } },
      { binding: 1, visibility: both, buffer: { type: 'uniform' } },
      { binding: 2, visibility: both, buffer: { type: 'uniform' } },
      { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 4, visibility: both, sampler: { type: 'filtering' } },
      { binding: 5, visibility: FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 6, visibility: VERTEX, buffer: { type: 'uniform' } },
      { binding: 7, visibility: both, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 8, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: ROOM_BINDING, visibility: both, buffer: { type: 'uniform' } },
    ],
  });
  const screenLayout = device.createBindGroupLayout({ label: 'cave screen', entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 2, visibility: FRAGMENT, sampler: { type: 'filtering' } }, { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float' } }] });
  const lanterns = createLanternRoomPass(device, caveLayout, screenLayout);
  const drops = uniform(MOST_DROPS * 16, 'cave drops');
  const groupOf = (lens: GPUBuffer, own: GPUBuffer): GPUBindGroup => device.createBindGroup({ label, layout: caveLayout, entries: [{ binding: 0, resource: { buffer: lens } }, { binding: 1, resource: { buffer: own } }, { binding: 2, resource: { buffer: inks } }, { binding: 3, resource: noise.shape.createView() }, { binding: 4, resource: repeating }, { binding: 5, resource: { buffer: world.ripples } }, { binding: 6, resource: { buffer: drops } }, { binding: 7, resource: noise.grit.createView() }, { binding: 8, resource: noise.lumps.createView() }, { binding: ROOM_BINDING, resource: { buffer: lanterns.frame } }] });
  const caveGroup = groupOf(world.frame, frame);
  const mirrorGroup = groupOf(mirror.frame, mirrorCave);
  const rowsLayout = device.createBindGroupLayout({ label: 'cave rows', entries: [0, 1, 2, 3].map((binding) => ({ binding, visibility: VERTEX, buffer: { type: 'read-only-storage' as const } })) });
  const galleryLayout = device.createBindGroupLayout({
    label: 'gallery',
    entries: [
      { binding: 0, visibility: FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: FRAGMENT, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d-array' } },
      { binding: 4, visibility: FRAGMENT, sampler: { type: 'filtering' } },
    ],
  });
  const [rockModule, growthModule, galleryModule, airModule] = [['cave rock', caveRockWgsl(beyond)], ['cave growth', CAVE_GROWTH_WGSL], ['gallery', GALLERY_WGSL], ['cave air', CAVE_AIR_WGSL]].map(([name, code]) => shaderOf(device, { label: name!, code: code! })) as [GPUShaderModule, GPUShaderModule, GPUShaderModule, GPUShaderModule];
  const solid = (name: string, module: GPUShaderModule, entries: readonly [string, string], layouts: readonly GPUBindGroupLayout[], buffer: GPUVertexBufferLayout): Late<GPURenderPipeline> => renderPipeline(device, {
    label: name,
    layout: device.createPipelineLayout({ bindGroupLayouts: [...layouts] }),
    vertex: { module, entryPoint: entries[0], buffers: [buffer] },
    fragment: { module, entryPoint: entries[1], targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const aired = (name: string, entries: readonly [string, string], layouts: readonly GPUBindGroupLayout[], blend?: GPUBlendState): Late<GPURenderPipeline> => renderPipeline(device, {
    label: name,
    layout: device.createPipelineLayout({ bindGroupLayouts: [...layouts] }),
    vertex: { module: airModule, entryPoint: entries[0] },
    fragment: { module: airModule, entryPoint: entries[1], targets: [{ format: SCENE_FORMAT, ...(blend && { blend }) }] },
    primitive: { topology: 'triangle-list' },
  });
  const growthBuffer: GPUVertexBufferLayout = { arrayStride: GROWTH_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }, { shaderLocation: 3, offset: 32, format: 'float32x3' }] };
  const galleryBuffer: GPUVertexBufferLayout = { arrayStride: GALLERY_VERTEX_BYTES, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }, { shaderLocation: 2, offset: 16, format: 'float32x2' }, { shaderLocation: 3, offset: 24, format: 'uint32' }] };
  const rock = solid('cave rock', rockModule, ['rockVertex', 'rockFragment'], [caveLayout], caveVertexBuffer);
  const plants = solid('cave plants', growthModule, ['plantVertex', 'growthFragment'], [caveLayout, rowsLayout], growthBuffer);
  const creatures = solid('cave creatures', growthModule, ['creatureVertex', 'growthFragment'], [caveLayout, rowsLayout], growthBuffer);
  const crystals = createCrystalDrawer(device, { label: 'cave crystals', code: crystalWgsl(CRYSTALS_IN_CAVES), layout: caveLayout, worldOf: space.worldOf });
  const bats = createBatPass(device, caveLayout, growthBuffer, space.worldOf);
  const rooms = solid('gallery', galleryModule, ['galleryVertex', 'galleryFragment'], [caveLayout, galleryLayout], galleryBuffer);
  const air = aired('cave air', ['vertexMain', 'airFragment'], [caveLayout, screenLayout]);
  const openingMist = aired('cave opening mist', ['vertexMain', 'openingFragment'], [caveLayout, screenLayout], LAID_OVER);
  const mossHalos = aired('cave moss light', ['mossHaloVertex', 'haloFragment'], [caveLayout, screenLayout, rowsLayout], ADDED);
  const creatureHalos = aired('cave creature light', ['creatureHaloVertex', 'haloFragment'], [caveLayout, screenLayout, rowsLayout], ADDED);
  const motes = aired('cave weather', ['moteVertex', 'moteFragment'], [caveLayout, screenLayout], ADDED);

  const falling = aired('cave drops', ['dropVertex', 'moteFragment'], [caveLayout, screenLayout], ADDED);

  const script = createScriptDrawer(device, caveLayout, shelf);
  const growths = caveGrowths();
  const shared = shareCorners(growths.vertices, GROWTH_FLOATS);
  const growthVertices = filled('cave growth', shared.vertices, GPUBufferUsage.VERTEX);
  const growthIndices = filled('cave growth corners', shared.indices, GPUBufferUsage.INDEX);
  const plan = planGallery();
  const roomMesh = galleryMesh(plan, gallery, works);
  const roomVertices = filled('gallery', roomMesh.vertices, GPUBufferUsage.VERTEX);
  const cells = filled('gallery cells', cellsOf(plan), GPUBufferUsage.STORAGE);
  const cellsSeenFrom = createGallerySight(plan);
  const hanging = createGalleryWorks(device, plan.slots.map(({ at, piece, scale }) => ({ work: works[piece]!, at: [at[0], at[2]], centre: at[1], scale })));
  let hungView: GPUTextureView | undefined;
  let roomGroup: GPUBindGroup | undefined;
  const roomGroupNow = (): GPUBindGroup => {
    const view = hanging.pictures();
    if (view !== hungView || !roomGroup) {
      hungView = view;
      roomGroup = device.createBindGroup({ label: 'gallery', layout: galleryLayout, entries: [{ binding: 0, resource: { buffer: world.casters } }, { binding: 1, resource: { buffer: cells } }, { binding: 2, resource: { buffer: hanging.rows } }, { binding: 3, resource: view }, { binding: 4, resource: hanging.sampler }] });
    }
    return roomGroup;
  };
  const screens = new WeakMap<SceneTargets, { readonly group: GPUBindGroup; readonly mirrored: GPUTextureView }>();
  const screenOf = (scene: SceneTargets): GPUBindGroup => {
    const known = screens.get(scene);
    const mirrored = mirror.picture();
    if (known?.mirrored === mirrored) return known.group;
    const group = device.createBindGroup({ label: 'cave screen', layout: screenLayout, entries: [{ binding: 0, resource: scene.color.createView() }, { binding: 1, resource: scene.depth.createView() }, { binding: 2, resource: smooth }, { binding: 3, resource: mirrored }] });
    screens.set(scene, { group, mirrored });
    return group;
  };
  let skin: Skin | undefined;
  let planes: readonly Plane[] = [];
  let was: { readonly at: Vec3; readonly seconds: number } | undefined;
  let speed = 0;
  let stirred: StirredAir | undefined;

  const metresOff = (seen: CaveSeen, centre: Vec3, radius: number): number => distanceBetween(centre, seen.eye) - radius;
  const isShown = (seen: CaveSeen, centre: Vec3, radius: number, within: number): boolean => metresOff(seen, centre, radius) < within && sphereTouches(planes, space.worldOf(centre), radius);
  const isInRooms = (centre: Vec3): boolean => centre[2] > gallery[2];
  const metresToGallery = ({ eye }: CaveSeen): number => Math.hypot(Math.max(0, Math.abs(eye[0] - gallery[0]) - GALLERY_METRES / 2), Math.max(0, gallery[2] - GALLERY.hallReaches - eye[2]), Math.max(0, eye[2] - gallery[2] - GALLERY_DEEP));
  const drawRuns = (pass: GPURenderPassEncoder, seen: CaveSeen, runs: readonly LifeRun[], within: (kind: number) => number, meshOf: (run: LifeRun) => { readonly first: number; readonly count: number }): number => {
    let triangles = 0;
    for (const run of runs) {
      const { kind, centre, radius, first, count } = run;
      if (!isShown(seen, centre, radius, within(kind))) continue;
      const mesh = meshOf(run);
      pass.drawIndexed(mesh.count, count, mesh.first, 0, first);
      triangles += (mesh.count / 3) * count;
    }
    return triangles;
  };

  const plantsWithin = (kind: number): number => (CROWDS.has(PLANT_KINDS[Math.floor(kind / CAVE_WILD.bodies)]!) ? CAVES_SEEN.crowds : CAVES_SEEN.plants);
  const drawMirrored = (encoder: GPUCommandEncoder, view: FrameView, seen: CaveSeen, output: GPUTexture): void => {
    const { pool } = seen;
    if (!skin || !pool?.isFilm || seen.eye[1] <= pool.at[1] || distanceBetween(seen.eye, pool.at) > pool.radius + CAVE_MIRROR.sees || !sphereTouches(planes, space.worldOf(pool.at), pool.radius)) return mirror.rest();
    const shot = mirror.aim(view, space.worldOf(pool.at), view.walker);
    const mirroredEye = [seen.eye[0], 2 * pool.at[1] - seen.eye[1], seen.eye[2]] as const;
    device.queue.writeBuffer(mirrorCave, 0, frameData);
    device.queue.writeBuffer(mirrorCave, CAVE_FRAME.offsets['eye']! * 4, new Float32Array(mirroredEye));
    const inMirror = planesSeen(shot);
    const isMirrored = (centre: Vec3, radius: number): boolean => distanceBetween(centre, pool.at) < pool.radius + radius && sphereTouches(inMirror, space.worldOf(centre), radius);
    const pass = mirror.begin(encoder, output.width, output.height);
    pass.setBindGroup(0, mirrorGroup);
    pass.setPipeline(rock.now);
    pass.setVertexBuffer(0, skin.vertices);
    pass.setIndexBuffer(skin.indices, 'uint16');
    for (const { centre, radius, count, first, baseVertex } of skin.tiles) if (isMirrored(centre, radius)) pass.drawIndexed(count, 1, first, baseVertex);
    pass.setBindGroup(1, skin.life);
    pass.setVertexBuffer(0, growthVertices);
    pass.setIndexBuffer(growthIndices, 'uint32');
    pass.setPipeline(plants.now);
    for (const { kind, centre, radius, first, count } of skin.plants) {
      const mesh = growths.afar[kind] ?? growths.plants[kind]!;
      if (isMirrored(centre, radius)) pass.drawIndexed(mesh.count, count, mesh.first, 0, first);
    }
    script.draw(pass, undefined, isMirrored);
    pass.setBindGroup(1, skin.life);
    pass.setVertexBuffer(0, growthVertices);
    pass.setIndexBuffer(growthIndices, 'uint32');
    pass.setPipeline(creatures.now);
    for (const run of skin.creatures) {
      const { kind, centre, radius, first, count } = run;
      const mesh = creatureBody(growths, CREATURE_KINDS[kind]!, metresToRun(run, mirroredEye));
      if (isMirrored(centre, radius)) pass.drawIndexed(mesh.count, count, mesh.first, 0, first);
    }
    crystals.drawSmall(pass, { eye: mirroredEye, viewProjection: shot.viewProjection, sees: (middle, reach) => sphereTouches(inMirror, middle, reach), hides: (middle, reach) => distanceBetween(middle, pool.at) > pool.radius + reach, isMirrored: true });
    pass.end();
  };

  const { cell } = GALLERY;
  const metresToCell = ({ column, row }: CellRun, x: number, z: number): number => (row < 0 ? Math.max(0, z) : Math.hypot(GALLERY_LEFT + (column + 0.5) * cell - x, (row + 0.5) * cell - z));
  const roomsInSight = ({ eye }: CaveSeen): readonly CellRun[] => {
    const [x, z] = [eye[0] - gallery[0], eye[2] - gallery[2]];
    const inSight = cellsSeenFrom(x, z);
    const isTouched = ({ column, row }: CellRun): boolean => {
      if (row < 0) return true;
      const height = isFarHall(row) ? FAR_HALL.height : GALLERY.height;
      const centre: Vec3 = [gallery[0] + GALLERY_LEFT + (column + 0.5) * cell, gallery[1] + height / 2, gallery[2] + (row + 0.5) * cell];
      return inSight.has(row * GALLERY.side + column) && sphereTouches(planes, space.worldOf(centre), Math.hypot(cell, cell, height) / 2 + GALLERY.wall);
    };
    return roomMesh.cells.filter(isTouched).sort((a, b) => metresToCell(a, x, z) - metresToCell(b, x, z));
  };
  const wayOut: Vec3 = [gallery[0], gallery[1] + GALLERY.height / 2, gallery[2]];
  const seesCaves = ({ eye }: CaveSeen): boolean => {
    const [x, z] = [eye[0] - gallery[0], eye[2] - gallery[2]];
    const isInRooms = isGalleryCell(Math.floor((x - GALLERY_LEFT) / cell), Math.floor(z / cell));
    return !isInRooms || (cellsSeenFrom(x, z).has(WAY_OUT) && sphereTouches(planes, space.worldOf(wayOut), Math.hypot(cell, GALLERY.height) / 2));
  };

  return {
    isFilled: () => skin !== undefined,
    forget: (scene) => {
      screens.delete(scene);
      crystals.forget(scene);
    },
    drawCrystals: (encoder, scene, region) => crystals.drawLarge(encoder, scene, region, caveGroup),
    fill: ({ rock: { vertices, triangles, tiles }, meadow: sown, plants: grown, crystals: grownCrystals, creatures: living, medusas: drifting, torches, dens, rooms: furnished, ...written }) => {
      lanterns.fill(furnished);
      script.open(written);
      crystals.fill(grownCrystals);
      meadow.fill(sown);
      const newts = device.createBuffer({ label: 'cave newts', size: Math.max(1, dens.homes.length / DEN_HOME_FLOATS) * NEWT_ROW_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const medusas = device.createBuffer({ label: 'cave medusas', size: Math.max(1, drifting.length) * CAVE_MEDUSA_ROW.floats * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const rows = [grown.rows, living.rows, torches].map((row, index) => filled(['cave plants', 'cave creatures', 'cave torches'][index]!, row, GPUBufferUsage.STORAGE)) as [GPUBuffer, GPUBuffer, GPUBuffer];
      const pairOf = (first: GPUBuffer, second: GPUBuffer): GPUBindGroup => device.createBindGroup({ label: 'cave rows', layout: rowsLayout, entries: [{ binding: 0, resource: { buffer: first } }, { binding: 1, resource: { buffer: second } }, { binding: 2, resource: { buffer: newts } }, { binding: 3, resource: { buffer: medusas } }] });
      skin = {
        vertices: filled('cave rock', vertices, GPUBufferUsage.VERTEX),
        indices: filled('cave rock', triangles, GPUBufferUsage.INDEX),
        tiles,
        plants: grown.runs,
        creatures: living.runs,
        newts,
        medusas,
        torches,
        life: pairOf(rows[0], rows[1]),
        lights: pairOf(rows[2], rows[1]),
      };
    },
    look: (view, seen) => {
      const { across, inward } = space;
      planes = planesSeen(view);
      if (was && view.seconds > was.seconds) speed += (Math.min(6, distanceBetween(seen.being, was.at) / (view.seconds - was.seconds)) - speed) * 0.2;
      stirred = stirredAfter(stirred, seen.depth, was ? view.seconds - was.seconds : 0);
      if (!was || view.seconds !== was.seconds) was = { at: seen.being, seconds: view.seconds };
      const climate = climateAt(seen.depth);
      const night = nightShare(FIRST_NIGHT);
      const { light, share } = dayInCaves(space.foot, view.sun, seed);
      put('across', [...across, 0]);
      put('inward', [...inward, seen.depth]);
      put('eye', [...seen.eye, seen.square]);
      put('being', [...seen.being, speed]);
      put('pool', seen.pool ? [...seen.pool.at, seen.pool.radius] : [0, 0, 0, 0]);
      put('film', [seen.pool?.isFilm ? 1 : 0, 0, 0, 0]);
      put('fall', [stirred.fallen, stirred.drift, climate.stretch, climate.size]);
      put('air', [climate.density, climate.shine, climate.hazeMetres, 1]);
      put('day', [...light, night + (1 - night) * share]);
      meadow.look(seen.eye, seen.being, frameData[CAVE_FRAME.offsets.day! + 3]!);
      device.queue.writeBuffer(frame, 0, frameData);
      if (view.drops) device.queue.writeBuffer(drops, 0, view.drops.rows as Float32Array<ArrayBuffer>);
      lanterns.look(seen, view.seconds);
      bats.look(view.bats);
      if (skin && view.newts) device.queue.writeBuffer(skin.newts, 0, view.newts as Float32Array<ArrayBuffer>);
      if (skin && view.caveMedusas) device.queue.writeBuffer(skin.medusas, 0, view.caveMedusas as Float32Array<ArrayBuffer>);
    },
    grow: (encoder, view, seen) => {
      if (!seesCaves(seen)) return;
      const sowing = encoder.beginComputePass({ label: 'sowing in the caves' });
      meadow.grow(sowing, view);
      sowing.end();
    },
    drawSolids: (pass, view, seen) => {
      if (!skin) return 0;
      let triangles = 0;
      pass.setBindGroup(0, caveGroup);
      if (metresToGallery(seen) < CAVES_SEEN.gallery) {
        pass.setPipeline(rooms.now);
        pass.setBindGroup(1, roomGroupNow());
        pass.setVertexBuffer(0, roomVertices);
        for (const { first, count } of roomsInSight(seen)) {
          pass.draw(count, 1, first);
          triangles += count / 3;
        }
      }
      if (!seesCaves(seen)) return triangles + script.draw(pass, view.book, (centre, radius, within) => isInRooms(centre) && isShown(seen, centre, radius, within));
      const near = skin.tiles.filter(({ centre, radius }) => isShown(seen, centre, radius, CAVES_SEEN.rock)).sort((a, b) => metresOff(seen, a.centre, a.radius) - metresOff(seen, b.centre, b.radius));
      pass.setPipeline(rock.now);
      pass.setVertexBuffer(0, skin.vertices);
      pass.setIndexBuffer(skin.indices, 'uint16');
      for (const { count, first, baseVertex } of near) {
        pass.drawIndexed(count, 1, first, baseVertex);
        triangles += count / 3;
      }
      triangles += meadow.draw(pass, view, seen.eye, (centre, radius, within) => isShown(seen, centre, radius, within));
      pass.setBindGroup(0, caveGroup);
      triangles += lanterns.drawThings(pass, seen, (centre, radius, within) => isShown(seen, centre, radius, within));
      pass.setBindGroup(1, skin.life);
      pass.setVertexBuffer(0, growthVertices);
      pass.setIndexBuffer(growthIndices, 'uint32');
      pass.setPipeline(plants.now);
      triangles += drawRuns(pass, seen, skin.plants, plantsWithin, ({ kind, centre, radius }) => (metresOff(seen, centre, radius) > CAVES_SEEN.coarseFrom && growths.afar[kind]) || growths.plants[kind]!);
      triangles += script.draw(pass, view.book, (centre, radius, within) => isShown(seen, centre, radius, within));
      pass.setBindGroup(1, skin.life);
      pass.setVertexBuffer(0, growthVertices);
      pass.setIndexBuffer(growthIndices, 'uint32');
      pass.setPipeline(creatures.now);
      triangles += drawRuns(pass, seen, skin.creatures, () => CAVES_SEEN.creatures, (run) => creatureBody(growths, CREATURE_KINDS[run.kind]!, metresToRun(run, seen.eye)));
      triangles += bats.draw(pass, (middle, reach) => sphereTouches(planes, middle, reach));
      return triangles + crystals.drawSmall(pass, { eye: seen.eye, viewProjection: view.viewProjection, sees: (middle, reach) => sphereTouches(planes, middle, reach), hides: (middle, reach) => metresOff(seen, middle, reach) > CAVES_SEEN.rock });
    },
    drawOpeningMist: (encoder, scene, output, region) => {
      if (!skin) return;
      const pass = encoder.beginRenderPass({ label: 'cave opening mist', colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }] });
      confine(pass, region, output);
      pass.setBindGroup(0, caveGroup);
      pass.setBindGroup(1, screenOf(scene));
      pass.setPipeline(openingMist.now);
      pass.draw(3);
      pass.end();
    },
    drawAir: (encoder, view, seen, scene, output, region) => {
      if (!skin) return;
      drawMirrored(encoder, view, seen, output);
      const pass = encoder.beginRenderPass({ label: 'cave air', colorAttachments: [{ view: output.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
      confine(pass, region, output);
      pass.setBindGroup(0, caveGroup);
      pass.setBindGroup(1, screenOf(scene));
      pass.setPipeline(air.now);
      pass.draw(3);
      if (seen.square < 1) {
        pass.setBindGroup(2, skin.lights);
        pass.setPipeline(mossHalos.now);
        for (let index = 0; index < skin.torches.length / TORCH_ROW_FLOATS; index++) {
          const at: Vec3 = [skin.torches[index * TORCH_ROW_FLOATS]!, skin.torches[index * TORCH_ROW_FLOATS + 1]!, skin.torches[index * TORCH_ROW_FLOATS + 2]!];
          if (isShown(seen, at, CAVE_AIR.haloReach, CAVES_SEEN.lights)) pass.draw(6, 1, 0, index);
        }
        pass.setPipeline(creatureHalos.now);
        for (const { centre, radius, first, count } of skin.creatures) if (isShown(seen, centre, radius, CAVES_SEEN.creatures)) pass.draw(6, count, 0, first);
        lanterns.drawAir(pass, seen, (centre, radius, within) => isShown(seen, centre, radius, within));
        pass.setPipeline(motes.now);
        pass.draw(6, Math.floor(climateAt(seen.depth).density * SPORES.close));
        if (view.drops && view.drops.count > 0) {
          pass.setPipeline(falling.now);
          pass.draw(6, view.drops.count);
        }
      }
      pass.end();
    },
    keepWorks: (encoder, seen) => {
      const metres = seen ? metresToGallery(seen) : Infinity;
      if (seen && metres < CAVES_SEEN.hangsFrom) hanging.hang(encoder, seen.eye[0] - gallery[0], seen.eye[2] - gallery[2]);
      if (metres > CAVES_SEEN.takesDownFrom) hanging.takeDown();
    },
  };
}
