/** @central Draws the rocks of one view: canyon formations, mossy mountains and loose stones, each run of one model in one instanced draw. What the land tells a stone is asked once, when it is first seen. */
import type { Planet } from '../world/planet.ts';
import { landPlaceAt } from '../world/land-place.ts';
import type { GroundLayers } from './ground-layers.ts';
import type { Place } from '../mappings/places/index.ts';
import { sidePlanes } from '../math/frustum.ts';
import type { Rock } from '../world/rocks.ts';
import { createGrowingBuffer } from './growing-buffer.ts';
import { createRockLists, ROCK_INSTANCE_FLOATS, type RockRun } from './rock-lists.ts';
import { ROCK_VERTEX_BUFFER, type RockShelf } from './rock-shelf.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { rockWgsl } from './shaders/rock.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface RockPass {
  readonly sort: (view: FrameView) => void;
  readonly draw: (pass: GPURenderPassEncoder) => number;
}

export interface RockPainter {
  readonly pass: () => RockPass;
}

export function createRockPainter(device: GPUDevice, world: WorldResources, planet: Planet, rocks: readonly Rock[], shelf: RockShelf, layers: GroundLayers): RockPainter {
  const label = 'rocks';
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const places = new Map<Rock, Place>();
  const placeOf = (rock: Rock): Place => {
    const place = places.get(rock) ?? landPlaceAt(planet, rock.up);
    places.set(rock, place);
    return place;
  };
  const module = shaderOf(device, { label, code: rockWgsl(planet) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layers.layout, layout] }),
    vertex: { module, entryPoint: 'rockVertex', buffers: [ROCK_VERTEX_BUFFER] },
    fragment: { module, entryPoint: 'rockFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    pass: () => {
      const lists = createRockLists(shelf, placeOf);
      const instances = createGrowingBuffer(device, label, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
      let runs: readonly RockRun[] = [];
      let group: GPUBindGroup | undefined;
      return {
        sort: (view) => {
          shelf.attend();
          runs = lists.sort(rocks, { eye: view.camera, planes: [...sidePlanes(view.viewProjection), view.clip] });
          if (runs.length === 0) return;
          const buffer = instances.atLeast(lists.count() * ROCK_INSTANCE_FLOATS * 4);
          device.queue.writeBuffer(buffer, 0, lists.data(), 0, lists.count() * ROCK_INSTANCE_FLOATS);
          group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
        },
        draw: (pass) => {
          if (runs.length === 0 || !group) return 0;
          pass.setPipeline(pipeline.now);
          pass.setBindGroup(0, world.group);
          pass.setBindGroup(1, layers.group);
          pass.setBindGroup(2, group);
          return shelf.draw(pass, runs);
        },
      };
    },
  };
}
