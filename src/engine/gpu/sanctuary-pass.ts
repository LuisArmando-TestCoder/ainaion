/** @central Draws the sanctuaries. Each is built in small chores, one a frame while the being is still far off, and all at once if it is suddenly near, so walking up to one never stalls the picture. The two that share a waking state hold the two shade slots every lit surface reads. */
import { distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { SANCTUARY_VERTEX, sanctuaryWork, SHADE_VOLUME, type SanctuaryModel, type SanctuaryWork } from '../mesh/sanctuary/model.ts';
import { floraPaintOf } from '../world/sanctuary-paint.ts';
import { SANCTUARY } from '../world/sanctuary-plan.ts';
import { SEA_RADIUS, thresholdHeight, type Sanctuary } from '../world/sanctuary-site.ts';
import { crownShadeAt } from '../world/tree-growth.ts';
import { packShade } from './casters.ts';
import { CASTERS } from './shaders/casters.wgsl.ts';
import { sanctuaryWgsl } from './shaders/sanctuary.wgsl.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import type { WorldResources } from './world-resources.ts';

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

export interface SanctuaryPass {
  readonly upload: (shown: readonly SanctuaryShown[], casters: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Vec3) => number;
}

const UNIFORM_FLOATS = 20;
const FARTHEST_DRAWN = 330;

interface Standing {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly count: number;
  readonly shade: Uint8Array;
  readonly uniform: GPUBuffer;
  readonly group: GPUBindGroup;
}

interface Building {
  readonly work: SanctuaryWork;
  next: number;
}

export function createSanctuaryPass(device: GPUDevice, world: WorldResources, seed: number): SanctuaryPass {
  const module = device.createShaderModule({ label: 'sanctuary', code: sanctuaryWgsl(seed) });
  const layout = device.createBindGroupLayout({ label: 'sanctuary', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }] });
  const pipeline = device.createRenderPipeline({
    label: 'sanctuary',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: {
      module,
      entryPoint: 'strokeVertex',
      buffers: [{
        arrayStride: SANCTUARY_VERTEX.bytes,
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x3' },
          { shaderLocation: 1, offset: SANCTUARY_VERTEX.middle, format: 'float32x3' },
          { shaderLocation: 2, offset: SANCTUARY_VERTEX.normal, format: 'snorm8x4' },
          { shaderLocation: 3, offset: SANCTUARY_VERTEX.paint, format: 'unorm8x4' },
          { shaderLocation: 4, offset: SANCTUARY_VERTEX.stroke, format: 'uint8x4' },
        ],
      }],
    },
    fragment: { module, entryPoint: 'strokeFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const buildings = new Map<Sanctuary, Building>();
  const standing = new Map<Sanctuary, Standing>();
  const slots: (Sanctuary | undefined)[] = Array.from({ length: CASTERS.sanctuaries }, () => undefined);
  let drawn: readonly SanctuaryShown[] = [];

  const filled = (label: string, data: ArrayBuffer, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const raise = ({ mesh, shade }: SanctuaryModel): Standing => {
    const uniform = device.createBuffer({ label: 'sanctuary', size: UNIFORM_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    return {
      vertices: filled('sanctuary vertices', mesh.vertices, GPUBufferUsage.VERTEX),
      indices: filled('sanctuary indices', mesh.indices.buffer as ArrayBuffer, GPUBufferUsage.INDEX),
      count: mesh.indices.length,
      shade,
      uniform,
      group: device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: uniform } }] }),
    };
  };
  const buildSome = (shown: readonly SanctuaryShown[]): void => {
    const wanted = shown.find(({ sanctuary }) => !standing.has(sanctuary));
    if (!wanted) return;
    const { sanctuary, isStirring } = wanted;
    const building = buildings.get(sanctuary) ?? { work: sanctuaryWork(sanctuary), next: 0 };
    buildings.set(sanctuary, building);
    const { chores, finished } = building.work;
    const until = isStirring ? chores.length : building.next + 1;
    while (building.next < until) chores[building.next++]!();
    if (building.next < chores.length) return;
    standing.set(sanctuary, raise(finished()));
    buildings.delete(sanctuary);
    if (isStirring) buildSome(shown);
  };
  const shadeSlot = (slot: number, sanctuary: Sanctuary, shade: Uint8Array): void => {
    if (slots[slot] === sanctuary) return;
    slots[slot] = sanctuary;
    const { across, high, channels } = SHADE_VOLUME;
    device.queue.writeTexture({ texture: world.shade, origin: [0, 0, slot * across] }, shade as Uint8Array<ArrayBuffer>, { bytesPerRow: across * channels, rowsPerImage: high }, [across, high, across]);
  };

  return {
    upload: (shown, casters) => {
      buildSome(shown);
      drawn = shown.filter(({ sanctuary, lift }) => lift > -SANCTUARY.sunk && standing.has(sanctuary));
      for (let slot = 0; slot < CASTERS.sanctuaries; slot++) {
        const each = drawn[slot];
        if (each) shadeSlot(slot, each.sanctuary, standing.get(each.sanctuary)!.shade);
        packShade(slot, each && { up: each.sanctuary.up, east: each.sanctuary.site.east, north: each.sanctuary.site.north, lift: each.lift, gone: 1 - (1 - each.gone) * crownShadeAt(each.growth) }, casters);
      }
      drawn.forEach(({ sanctuary, lift, gone, pour, wet, growth, still, embers }) => {
        const { up, site, biome } = sanctuary;
        device.queue.writeBuffer(standing.get(sanctuary)!.uniform, 0, new Float32Array([...up, lift, ...site.east, gone, ...site.north, pour, ...floraPaintOf(biome).greens[0]!, wet, growth, still, thresholdHeight(sanctuary), embers]));
      });
    },
    draw: (pass, eye) => {
      const near = drawn.filter(({ sanctuary }) => distanceBetween(scale(sanctuary.up, SEA_RADIUS), eye) < FARTHEST_DRAWN);
      if (near.length === 0) return 0;
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      return near.reduce((triangles, { sanctuary }) => {
        const { vertices, indices, count, group } = standing.get(sanctuary)!;
        pass.setBindGroup(1, group);
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, 'uint32');
        pass.drawIndexed(count);
        return triangles + count / 3;
      }, 0);
    },
  };
}
