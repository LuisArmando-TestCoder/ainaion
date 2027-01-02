/** @central Draws the sanctuaries. Each is built in small chores, one a frame while the being is still far off, and all at once if it is suddenly near, so walking up to one never stalls the picture. The two that share a waking state hold the two shade slots every lit surface reads. The revealing tree is the same tree on a floor of its own: it is drawn by the same pipeline from the same kind of plot, and takes a shade slot when a sanctuary leaves one free. East, up and north turn the other way round than the axes a wall is laid in, so here the back of a laid stone is what the card calls its front. */
import type { CloudNoise } from './cloud-noise.ts';
import { createLaidWalls, type IndexWall, laidVertexBuffer, type LaidWalls } from './laid-walls.ts';
import { mirroredBy } from './salt-mirror.ts';
import type { Planet } from '../world/planet.ts';
import { landPlaceAt } from '../world/land-place.ts';
import type { Place } from '../mappings/places/index.ts';
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { loneTreeWork, SANCTUARY_VERTEX, sanctuaryWork, SHADE_VOLUME, type SanctuaryModel, type SanctuaryWork } from '../mesh/sanctuary/model.ts';
import type { PetalShown } from '../world/petal.ts';
import { floraPaintOf } from '../world/sanctuary-paint.ts';
import { frameOfTree, isTreeBelowHorizon, type RevealingTree } from '../world/revealing-tree.ts';
import { SANCTUARY } from '../world/sanctuary-plan.ts';
import { fromSanctuary, isBelowHorizon, SEA_RADIUS, thresholdHeight, type Sanctuary } from '../world/sanctuary-site.ts';
import { crownShadeAt } from '../world/tree-growth.ts';
import { type CastingSanctuary, packShade } from './casters.ts';
import { CASTERS } from './shaders/casters.wgsl.ts';
import { sanctuaryWgsl } from './shaders/sanctuary.wgsl.ts';
import { gritSampler } from './grit-bake.ts';
import { createSanctuaryLawns, type PlantedLawn } from './sanctuary-lawns.ts';
import type { SodBall } from './sower.ts';
import type { FrameView } from './view.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import type { SignsShown } from './clue-ink.ts';
import { createRuinInk, type RuinWriting } from './ruin-ink.ts';
import { refrainOnRuin } from '../world/clues/refrain.ts';
import type { Writing } from '../world/writing/bare-walls.ts';

export interface SanctuaryShown {
  readonly sanctuary: Sanctuary;
  readonly lift: number;
  readonly gone: number;
  readonly pour: number;
  readonly wet: number;
  readonly growth: number;
  readonly still: number;
  readonly embers: number;
  readonly isStirring: boolean;
}

export interface GiftShown {
  readonly petal: PetalShown;
  readonly glow: number;
}

export interface RevealingTreeShown {
  readonly tree: RevealingTree;
  readonly seed: number;
  readonly gift: GiftShown;
}

export interface SanctuaryPass {
  readonly ink: (signs: SignsShown) => void;
  readonly upload: (shown: readonly SanctuaryShown[], revealing: RevealingTreeShown | undefined, casters: Float32Array) => void;
  readonly grow: (pass: GPUComputePassEncoder, view: FrameView) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

const UNIFORM_FLOATS = 28;
const LONE_TREE_BIOME = 'meadow';
const ballOf = ({ up, east, north, lift }: CastingSanctuary): SodBall => ({ up, across: east, inward: north, radius: SEA_RADIUS + lift });
const NO_GIFT = Array.from({ length: 6 }, () => 0);

const strokeBuffer: GPUVertexBufferLayout = {
  arrayStride: SANCTUARY_VERTEX.bytes,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: SANCTUARY_VERTEX.middle, format: 'float32x3' },
    { shaderLocation: 2, offset: SANCTUARY_VERTEX.normal, format: 'snorm8x4' },
    { shaderLocation: 3, offset: SANCTUARY_VERTEX.paint, format: 'unorm8x4' },
    { shaderLocation: 4, offset: SANCTUARY_VERTEX.stroke, format: 'uint8x4' },
  ],
};

interface Plot {
  readonly key: object;
  readonly work: () => SanctuaryWork;
  readonly written: () => readonly Writing[];
  readonly worldOf: (local: Vec3) => Vec3;
  readonly isStirring: boolean;
  readonly isUp: boolean;
  readonly isHidden: (eye: Vec3) => boolean;
  readonly shade: CastingSanctuary;
  readonly uniform: (land: Place) => readonly number[];
}

function sanctuaryPlot({ sanctuary, lift, gone, pour, wet, growth, still, embers, isStirring }: SanctuaryShown): Plot {
  const { up, site, biome } = sanctuary;
  return {
    key: sanctuary,
    work: () => sanctuaryWork(sanctuary),
    written: () => refrainOnRuin(sanctuary.plan),
    worldOf: ([x, y, z]) => fromSanctuary(sanctuary, [x, y + lift, z]),
    isStirring,
    isUp: lift > -SANCTUARY.sunk,
    isHidden: (eye) => isBelowHorizon(sanctuary, eye),
    shade: { up, east: site.east, north: site.north, lift, gone: 1 - (1 - gone) * crownShadeAt(growth) },
    uniform: ({ damp, shaded }) => [...up, lift, ...site.east, gone, ...site.north, pour, ...floraPaintOf(biome).greens[0]!, wet, growth, still, thresholdHeight(sanctuary), embers, ...NO_GIFT, damp, shaded],
  };
}

export function loneTreePlot({ tree, seed, gift }: RevealingTreeShown): Plot {
  const { up, east, north, floor } = frameOfTree(tree);
  const [lift, widens] = [floor - SEA_RADIUS, floor / SEA_RADIUS];
  const { petal, glow } = gift;
  return {
    key: tree,
    work: () => loneTreeWork(seed, LONE_TREE_BIOME),
    written: () => [],
    worldOf: ([x, y, z]) => add(scale(up, floor + y), add(scale(east, x), scale(north, z))),
    isStirring: false,
    isUp: true,
    isHidden: (eye) => isTreeBelowHorizon(tree, eye),
    shade: { up, east: scale(east, widens), north: scale(north, widens), lift, gone: 0 },
    uniform: ({ damp, shaded }) => [...up, lift, ...scale(east, 1 / widens), 0, ...scale(north, 1 / widens), 0, ...floraPaintOf(LONE_TREE_BIOME).greens[0]!, 0, 1, 1, 0, 0, ...petal.at, petal.open, petal.tilt, glow, damp, shaded],
  };
}

export function buildOrder<Each extends Pick<Plot, 'isStirring'>>(gardens: readonly Each[], lone: readonly Each[]): readonly Each[] {
  return [...gardens.filter(({ isStirring }) => isStirring), ...lone, ...gardens.filter(({ isStirring }) => !isStirring)];
}

interface Standing {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly count: number;
  readonly shade: Uint8Array;
  readonly lawn: PlantedLawn;
  readonly uniform: GPUBuffer;
  readonly group: GPUBindGroup;
  readonly writing: RuinWriting | undefined;
  readonly land: Place;
  readonly walls: LaidWalls;
}

interface Building {
  readonly work: SanctuaryWork;
  next: number;
}

export function createSanctuaryPass(device: GPUDevice, world: WorldResources, plan: Planet, { grit, lumps }: Pick<CloudNoise, 'grit' | 'lumps'>, indexWall?: IndexWall): SanctuaryPass {
  const module = shaderOf(device, { label: 'sanctuary', code: sanctuaryWgsl(plan) });
  const layout = device.createBindGroupLayout({ label: 'sanctuary', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } }, { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} }, { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } }] });
  const gritty = [grit.createView(), gritSampler(device), lumps.createView()].map((resource, place) => ({ binding: 1 + place, resource }));
  const painted = (entryPoint: string, buffer: GPUVertexBufferLayout, cullMode: GPUCullMode) => renderPipeline(device, {
    label: 'sanctuary',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint, buffers: [buffer] },
    fragment: { module, entryPoint: 'strokeFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const [strokes, stones] = [painted('strokeVertex', strokeBuffer, 'none'), painted('laidVertex', laidVertexBuffer, 'front')];
  const ruinInk = createRuinInk(device, world, plan, layout);
  const lawns = createSanctuaryLawns(device, world, plan);
  const buildings = new Map<object, Building>();
  const standing = new Map<object, Standing>();
  const slots: (object | undefined)[] = Array.from({ length: CASTERS.sanctuaries }, () => undefined);
  let drawn: readonly Plot[] = [];

  const filled = (label: string, data: ArrayBuffer, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const raise = ({ mesh, shade, lawn }: SanctuaryModel, { key, written, shade: { up } }: Plot): Standing => {
    const uniform = device.createBuffer({ label: 'sanctuary', size: UNIFORM_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    return {
      vertices: filled('sanctuary vertices', mesh.vertices, GPUBufferUsage.VERTEX),
      indices: filled('sanctuary indices', mesh.indices.buffer as ArrayBuffer, GPUBufferUsage.INDEX),
      count: mesh.indices.length,
      shade,
      lawn: lawns.plant(lawn),
      uniform,
      group: device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: uniform } }, ...gritty] }),
      writing: ruinInk.write(written()),
      land: landPlaceAt(plan, up),
      walls: createLaidWalls(device, [{ worldOf: (local) => drawn.find((plot) => plot.key === key)!.worldOf(local), faces: [mesh.wall], row: 0 }], indexWall),
    };
  };
  const buildSome = (shown: readonly Plot[]): void => {
    const wanted = shown.find(({ key }) => !standing.has(key));
    if (!wanted) return;
    const { key, isStirring } = wanted;
    const building = buildings.get(key) ?? { work: wanted.work(), next: 0 };
    buildings.set(key, building);
    const { chores, finished } = building.work;
    const until = isStirring ? chores.length : building.next + 1;
    while (building.next < until) chores[building.next++]!();
    if (building.next < chores.length) return;
    standing.set(key, raise(finished(), wanted));
    buildings.delete(key);
    if (isStirring) buildSome(shown);
  };
  const shadeSlot = (slot: number, key: object, shade: Uint8Array): void => {
    if (slots[slot] === key) return;
    slots[slot] = key;
    const { across, high, channels } = SHADE_VOLUME;
    device.queue.writeTexture({ texture: world.shade, origin: [0, 0, slot * across] }, shade as Uint8Array<ArrayBuffer>, { bytesPerRow: across * channels, rowsPerImage: high }, [across, high, across]);
  };

  return {
    ink: ruinInk.ink,
    upload: (shown, revealing, casters) => {
      const gardens = shown.map(sanctuaryPlot);
      const lone = revealing ? [loneTreePlot(revealing)] : [];
      const plots = [...gardens, ...lone];
      buildSome(buildOrder(gardens, lone));
      drawn = plots.filter(({ key, isUp }) => isUp && standing.has(key));
      for (let slot = 0; slot < CASTERS.sanctuaries; slot++) {
        const each = drawn[slot];
        if (each) shadeSlot(slot, each.key, standing.get(each.key)!.shade);
        packShade(slot, each?.shade, casters);
      }
      drawn.forEach(({ key, uniform }) => {
        const { uniform: buffer, land } = standing.get(key)!;
        device.queue.writeBuffer(buffer, 0, new Float32Array(uniform(land)));
      });
    },
    grow: (pass, view) => lawns.grow(pass, view, drawn.filter(({ isHidden }) => !isHidden(view.camera)).map(({ key, shade }) => ({ lawn: standing.get(key)!.lawn, ball: ballOf(shade) }))),
    draw: (pass, view) => {
      const inView = drawn.filter(({ isHidden }) => !isHidden(view.camera));
      if (inView.length === 0) return 0;
      pass.setBindGroup(0, world.group);
      pass.setPipeline(stones.now);
      const laid = mirroredBy(view) !== undefined ? 0 : inView.reduce((sum, { key }) => {
        const { walls, group } = standing.get(key)!;
        pass.setBindGroup(1, group);
        return sum + walls.draw(pass, view);
      }, 0);
      pass.setPipeline(strokes.now);
      const stone = inView.reduce((sum, { key }) => {
        const { vertices, indices, count, group } = standing.get(key)!;
        pass.setBindGroup(1, group);
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, 'uint32');
        pass.drawIndexed(count);
        return sum + count / 3;
      }, 0);
      const ink = ruinInk.draw(pass, view, inView.flatMap(({ key, worldOf }) => {
        const { group, writing } = standing.get(key)!;
        return writing ? [{ group, writing, worldOf }] : [];
      }));
      lawns.draw(pass, view);
      return laid + stone + ink;
    },
  };
}
