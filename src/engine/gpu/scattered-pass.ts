/** @central One pass for anything scattered around the walker by a compute shader and drawn as instances: grass blades, grass clumps and flowers all give it their layout and shaders. */
import { normalize, type Vec3 } from '../math/vec3.ts';
import { GRASS, grassPatches, patchKey, type GrassLayout } from '../world/grass-field.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import type { WorldResources } from './world-resources.ts';

const WORKGROUP = 64;
const PARAM_FLOATS = GRASS.maxPatches * 4 + 4;

const ADDED_LIGHT: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

export interface ScatteredShape {
  readonly layout: GrassLayout;
  readonly scatterWgsl: string;
  readonly drawWgsl: string;
  readonly instanceFloats: number;
  readonly vertices: number;
  readonly topology: GPUPrimitiveTopology;
  readonly vertexEntry: string;
  readonly fragmentEntry: string;
  readonly addsLight?: boolean;
}

export interface GrassPass {
  readonly scatter: (encoder: GPUCommandEncoder, walker: Vec3, seconds: number) => void;
  readonly draw: (pass: GPURenderPassEncoder, camera: Vec3, walker: Vec3) => void;
}

export function createScatteredPass(device: GPUDevice, world: WorldResources, shape: ScatteredShape): GrassPass {
  const { layout } = shape;
  const { layer } = layout;
  const scatterLabel = `grass scatter ${layer.name}`;
  const drawLabel = `grass ${layer.name}`;
  const params = device.createBuffer({ label: 'grass params', size: PARAM_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const blades = device.createBuffer({ label: 'grass blades', size: layout.maxBlades * shape.instanceFloats * 4, usage: GPUBufferUsage.STORAGE });
  const drawArgs = device.createBuffer({ label: 'grass draw args', size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST });

  const scatterLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const scatterPipeline = device.createComputePipeline({
    label: scatterLabel,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, scatterLayout] }),
    compute: { module: device.createShaderModule({ label: scatterLabel, code: shape.scatterWgsl }), entryPoint: 'scatter' },
  });
  const scatterGroup = device.createBindGroup({
    layout: scatterLayout,
    entries: [
      { binding: 0, resource: { buffer: params } },
      { binding: 1, resource: { buffer: blades } },
      { binding: 2, resource: { buffer: drawArgs } },
    ],
  });

  const drawLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const drawModule = device.createShaderModule({ label: drawLabel, code: shape.drawWgsl });
  const drawPipeline = device.createRenderPipeline({
    label: drawLabel,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, drawLayout] }),
    vertex: { module: drawModule, entryPoint: shape.vertexEntry },
    fragment: { module: drawModule, entryPoint: shape.fragmentEntry, targets: [{ format: SCENE_FORMAT, ...(shape.addsLight ? { blend: ADDED_LIGHT } : {}) }] },
    primitive: { topology: shape.topology, cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: !shape.addsLight, depthCompare: 'greater' },
  });
  const drawGroup = device.createBindGroup({ layout: drawLayout, entries: [{ binding: 0, resource: { buffer: blades } }] });

  let scatteredKey = '';
  let scatteredAt = -Infinity;

  return {
    scatter: (encoder, walker, seconds) => {
      const patches = grassPatches(normalize(walker), layout);
      const key = patchKey(patches);
      if (key === scatteredKey && seconds - scatteredAt < GRASS.refreshSeconds) return;
      scatteredKey = key;
      scatteredAt = seconds;
      const data = new Int32Array(PARAM_FLOATS);
      patches.forEach((patch, index) => data.set([patch.face, patch.cellX, patch.cellY, 0], index * 4));
      const reference = new Float32Array(data.buffer, GRASS.maxPatches * 16, 4);
      reference.set([...walker, patches.length]);
      device.queue.writeBuffer(params, 0, data);
      device.queue.writeBuffer(drawArgs, 0, new Uint32Array([shape.vertices, 0, 0, 0]));
      const compute = encoder.beginComputePass({ label: scatterLabel });
      compute.setPipeline(scatterPipeline);
      compute.setBindGroup(0, world.group);
      compute.setBindGroup(1, scatterGroup);
      compute.dispatchWorkgroups(Math.ceil((patches.length * layout.patchSide * layout.patchSide) / WORKGROUP));
      compute.end();
    },
    draw: (pass, camera, walker) => {
      if (Math.hypot(camera[0] - walker[0], camera[1] - walker[1], camera[2] - walker[2]) > layer.visibleFrom) return;
      pass.setPipeline(drawPipeline);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, drawGroup);
      pass.drawIndirect(drawArgs, 0);
    },
  };
}
