/** @central One pass for anything scattered around the walker by a compute shader and drawn as instances: grass blades, grass clumps and flowers all give it their layout and shaders. A shape with solids is drawn from indexed meshes instead of bare vertex numbers: the scatter shader sorts its instances into one equal stretch of the buffer, and one row of draw arguments, for each solid. */
import { normalize, type Vec3 } from '../math/vec3.ts';
import { GRASS, grassPatches, patchKey, type GrassLayout } from '../world/grass-field.ts';
import type { SolidMesh } from '../mesh/solid-mesh.ts';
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
  readonly solids?: ScatteredSolids;
  readonly casts?: Casts;
}

export interface Casts {
  readonly vertices?: number;
}

export interface ScatteredSolids {
  readonly meshes: readonly SolidMesh[];
  readonly addsLight: readonly boolean[];
  readonly vertexLayout: GPUVertexBufferLayout;
  readonly instancesEach: number;
  readonly table?: Float32Array;
}

export const SOLID_ARGS = 5;
const INSTANCE_COUNT_AT = 4;

export interface GrassPass {
  readonly scatter: (encoder: GPUCommandEncoder, walker: Vec3, seconds: number) => void;
  readonly cast: (pass: GPURenderPassEncoder) => void;
  readonly draw: (pass: GPURenderPassEncoder, camera: Vec3, walker: Vec3) => void;
}

type PipelineFor = (addsLight: boolean) => GPURenderPipeline | undefined;

interface Drawing {
  readonly startArgs: Uint32Array<ArrayBuffer>;
  readonly instanceBytes: number;
  readonly tableEntry: readonly GPUBindGroupLayoutEntry[];
  readonly vertexLayouts: GPUVertexBufferLayout[];
  readonly draw: (pass: GPURenderPassEncoder, args: GPUBuffer, pipelineFor: PipelineFor) => void;
  readonly bind: (layout: GPUBindGroupLayout, instances: GPUBuffer) => void;
}

function filled(device: GPUDevice, label: string, data: Float32Array | Uint32Array, usage: GPUBufferUsageFlags): GPUBuffer {
  const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, data as Float32Array<ArrayBuffer>);
  return buffer;
}

function bareDrawing(device: GPUDevice, shape: ScatteredShape): Drawing {
  let group: GPUBindGroup;
  return {
    startArgs: new Uint32Array([shape.vertices, 0, 0, 0]),
    instanceBytes: shape.layout.maxBlades * shape.instanceFloats * 4,
    tableEntry: [],
    vertexLayouts: [],
    bind: (layout, instances) => {
      group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: instances } }] });
    },
    draw: (pass, args, pipelineFor) => {
      const pipeline = pipelineFor(shape.addsLight ?? false);
      if (!pipeline) return;
      pass.setPipeline(pipeline);
      pass.setBindGroup(1, group);
      pass.drawIndirect(args, 0);
    },
  };
}

function solidDrawing(device: GPUDevice, shape: ScatteredShape, solids: ScatteredSolids): Drawing {
  const stretch = solids.instancesEach * shape.instanceFloats * 4;
  const table = solids.table && filled(device, 'solid table', solids.table, GPUBufferUsage.STORAGE);
  const buffers = solids.meshes.map((mesh) => ({ vertices: filled(device, 'solid vertices', mesh.vertices, GPUBufferUsage.VERTEX), indices: filled(device, 'solid indices', mesh.indices, GPUBufferUsage.INDEX) }));
  let groups: readonly GPUBindGroup[] = [];
  return {
    startArgs: new Uint32Array(solids.meshes.flatMap((mesh) => [mesh.indices.length, 0, 0, 0, 0])),
    instanceBytes: stretch * solids.meshes.length,
    tableEntry: table ? [{ binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] : [],
    vertexLayouts: [solids.vertexLayout],
    bind: (layout, instances) => {
      groups = solids.meshes.map((_, index) => device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: instances, offset: index * stretch, size: stretch } }, ...(table ? [{ binding: 1, resource: { buffer: table } }] : [])] }));
    },
    draw: (pass, args, pipelineFor) =>
      buffers.forEach(({ vertices, indices }, index) => {
        const pipeline = pipelineFor(solids.addsLight[index]!);
        if (!pipeline) return;
        pass.setPipeline(pipeline);
        pass.setBindGroup(1, groups[index]!);
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, 'uint32');
        pass.drawIndexedIndirect(args, index * SOLID_ARGS * 4);
      }),
  };
}

export function createScatteredPass(device: GPUDevice, world: WorldResources, shape: ScatteredShape): GrassPass {
  const { layout } = shape;
  const { layer } = layout;
  const drawing = shape.solids ? solidDrawing(device, shape, shape.solids) : bareDrawing(device, shape);
  const scatterLabel = `grass scatter ${layer.name}`;
  const drawLabel = `grass ${layer.name}`;
  const params = device.createBuffer({ label: 'grass params', size: PARAM_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const blades = device.createBuffer({ label: 'grass blades', size: drawing.instanceBytes, usage: GPUBufferUsage.STORAGE });
  const drawArgs = device.createBuffer({ label: 'grass draw args', size: drawing.startArgs.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
  const castArgs = shape.casts?.vertices === undefined ? drawArgs : filled(device, `cast args ${layer.name}`, new Uint32Array([shape.casts.vertices, 0, 0, 0]), GPUBufferUsage.INDIRECT);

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

  const drawLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }, ...drawing.tableEntry] });
  const drawModule = device.createShaderModule({ label: drawLabel, code: shape.drawWgsl });
  const pipelineOf = (addsLight: boolean): GPURenderPipeline => device.createRenderPipeline({
    label: drawLabel,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, drawLayout] }),
    vertex: { module: drawModule, entryPoint: shape.vertexEntry, buffers: drawing.vertexLayouts },
    fragment: { module: drawModule, entryPoint: shape.fragmentEntry, targets: [{ format: SCENE_FORMAT, ...(addsLight ? { blend: ADDED_LIGHT } : {}) }] },
    primitive: { topology: shape.topology, cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: !addsLight, depthCompare: 'greater' },
  });
  const pipelines = new Map<boolean, GPURenderPipeline>();
  const pipelineFor = (addsLight: boolean): GPURenderPipeline => {
    const ready = pipelines.get(addsLight) ?? pipelineOf(addsLight);
    pipelines.set(addsLight, ready);
    return ready;
  };
  for (const addsLight of shape.solids?.addsLight ?? [shape.addsLight ?? false]) pipelineFor(addsLight);
  const castPipeline = shape.casts && device.createRenderPipeline({
    label: `cast ${layer.name}`,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, drawLayout] }),
    vertex: { module: drawModule, entryPoint: shape.vertexEntry, buffers: drawing.vertexLayouts, constants: { CASTS: 1 } },
    primitive: { topology: shape.topology, cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  drawing.bind(drawLayout, blades);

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
      device.queue.writeBuffer(drawArgs, 0, drawing.startArgs);
      const compute = encoder.beginComputePass({ label: scatterLabel });
      compute.setPipeline(scatterPipeline);
      compute.setBindGroup(0, world.group);
      compute.setBindGroup(1, scatterGroup);
      compute.dispatchWorkgroups(Math.ceil((patches.length * layout.patchSide * layout.patchSide) / WORKGROUP));
      compute.end();
      if (castArgs !== drawArgs) encoder.copyBufferToBuffer(drawArgs, INSTANCE_COUNT_AT, castArgs, INSTANCE_COUNT_AT, 4);
    },
    cast: (pass) => {
      if (!castPipeline) return;
      pass.setBindGroup(0, world.castingGroup);
      drawing.draw(pass, castArgs, (addsLight) => (addsLight ? undefined : castPipeline));
    },
    draw: (pass, camera, walker) => {
      if (Math.hypot(camera[0] - walker[0], camera[1] - walker[1], camera[2] - walker[2]) > layer.visibleFrom) return;
      pass.setBindGroup(0, world.group);
      drawing.draw(pass, drawArgs, pipelineFor);
    },
  };
}
