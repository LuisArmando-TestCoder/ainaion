/** @central One pass for anything scattered around the walker by a compute shader and drawn as instances: grass blades, grass clumps and flowers all give it their layout and shaders. A shape with solids is drawn from indexed meshes instead of bare vertex numbers: the scatter shader sorts its instances into one equal stretch of the buffer, and one row of draw arguments, for each solid. */
import { distanceBetween, normalize, type Vec3 } from '../math/vec3.ts';
import { GRASS, grassPatches, patchKey, type GrassLayout } from '../world/grass-field.ts';
import type { SolidMesh } from '../mesh/solid-mesh.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { createSight, type SightPlan, type SightRole } from './sight.ts';
import type { WorldResources } from './world-resources.ts';
import { computePipeline, type Late, renderPipeline } from './late-pipeline.ts';

const WORKGROUP = 64;
const NEAR_AND_FAR: readonly SightRole[] = ['near', 'far'];
const PARAM_FLOATS = GRASS.maxPatches * 4 + 4;

export const ADDED_LIGHT: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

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
  readonly boundMetres: number;
  readonly goneFrom?: number;
  readonly fog?: GPUTextureView;
  readonly place?: PlantedPlace;
}

export interface Shown {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
}

export interface PlantedPlace {
  readonly beds: Shown;
  readonly air: Shown;
}

export interface Casts {
  readonly vertices?: number;
}

export interface ScatteredSolids {
  readonly meshes: readonly SolidMesh[];
  readonly farMeshes?: readonly SolidMesh[];
  readonly castMeshes?: readonly SolidMesh[];
  readonly farFrom?: readonly number[];
  readonly radii?: readonly number[];
  readonly reaches?: readonly number[];
  readonly vertexLayout: GPUVertexBufferLayout;
  readonly instancesEach: number;
  readonly table?: Float32Array;
}

export const SOLID_ARGS = 5;
export const INSTANCE_COUNT_AT = 4;

export interface GrassPass {
  readonly scatter: (encoder: GPUCommandEncoder, camera: Vec3, walker: Vec3, seconds: number) => void;
  readonly look: (pass: GPUComputePassEncoder, camera: Vec3, walker: Vec3) => void;
  readonly cast: (pass: GPURenderPassEncoder) => void;
  readonly draw: (pass: GPURenderPassEncoder, camera: Vec3, walker: Vec3) => void;
}

export interface ScatteredPass extends GrassPass {
  readonly instances: GPUBuffer;
  readonly drawArgs: GPUBuffer;
}

interface Drawing {
  readonly startArgs: Uint32Array<ArrayBuffer>;
  readonly table: GPUBuffer | undefined;
  readonly vertexLayouts: GPUVertexBufferLayout[];
  readonly plan: SightPlan;
  readonly draw: (pass: GPURenderPassEncoder, args: GPUBuffer, stretch: number) => void;
  readonly prepare: (pass: GPURenderPassEncoder) => void;
}

const BARE_ARGS = 4;
const wholeGroups = (count: number): number => Math.ceil(count / WORKGROUP) * WORKGROUP;

function filled(device: GPUDevice, label: string, data: Float32Array | Uint32Array, usage: GPUBufferUsageFlags): GPUBuffer {
  const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, data as Float32Array<ArrayBuffer>);
  return buffer;
}

const goneFrom = ({ goneFrom }: ScatteredShape): Pick<SightPlan['sight'], 'goneFrom'> => (goneFrom === undefined ? {} : { goneFrom });

function bareDrawing(shape: ScatteredShape): Drawing {
  const args = (vertices: number): readonly number[] => [vertices, 0, 0, 0];
  return {
    startArgs: new Uint32Array(args(shape.vertices)),
    table: undefined,
    vertexLayouts: [],
    plan: {
      sight: { radii: [shape.boundMetres], reaches: [shape.layout.reachMetres * 2], each: wholeGroups(shape.layout.maxBlades), vectors: shape.instanceFloats / 4, argsEach: BARE_ARGS, casts: shape.casts !== undefined, ...goneFrom(shape) },
      startArgs: { near: args(shape.vertices), far: args(0), cast: args(shape.casts?.vertices ?? shape.vertices) },
    },
    prepare: () => {},
    draw: (pass, buffer, stretch) => pass.drawIndirect(buffer, stretch * BARE_ARGS * 4),
  };
}

function joined(meshes: readonly SolidMesh[], floats: number): SolidMesh & { readonly args: readonly (readonly number[])[] } {
  const before = (index: number, part: 'vertices' | 'indices'): number => meshes.slice(0, index).reduce((sum, mesh) => sum + mesh[part].length, 0);
  const starts = meshes.map((_, index): readonly [number, number] => [before(index, 'indices'), before(index, 'vertices') / floats]);
  const vertices = new Float32Array(meshes.reduce((sum, mesh) => sum + mesh.vertices.length, 0));
  const indices = new Uint32Array(meshes.reduce((sum, mesh) => sum + mesh.indices.length, 0));
  meshes.forEach((mesh, index) => {
    vertices.set(mesh.vertices, starts[index]![1] * floats);
    indices.set(mesh.indices, starts[index]![0]);
  });
  return { vertices, indices, args: meshes.map((mesh, index) => [mesh.indices.length, 0, ...starts[index]!, 0]) };
}

function solidDrawing(device: GPUDevice, shape: ScatteredShape, solids: ScatteredSolids): Drawing {
  const { meshes, farMeshes = meshes, castMeshes = farMeshes, table } = solids;
  const all = joined([...meshes, ...farMeshes, ...castMeshes], solids.vertexLayout.arrayStride / 4);
  const vertices = filled(device, 'solid vertices', all.vertices, GPUBufferUsage.VERTEX);
  const indices = filled(device, 'solid indices', all.indices, GPUBufferUsage.INDEX);
  const argsOf = (role: number): readonly number[] => all.args.slice(role * meshes.length, (role + 1) * meshes.length).flat();
  return {
    startArgs: new Uint32Array(meshes.flatMap((mesh) => [mesh.indices.length, 0, 0, 0, 0])),
    table: table && filled(device, 'solid table', table, GPUBufferUsage.STORAGE),
    vertexLayouts: [solids.vertexLayout],
    plan: {
      sight: {
        radii: solids.radii ?? meshes.map(() => shape.boundMetres),
        reaches: solids.reaches ?? meshes.map(() => shape.layout.reachMetres * 2),
        each: solids.instancesEach,
        vectors: shape.instanceFloats / 4,
        argsEach: SOLID_ARGS,
        ...(solids.farFrom && { farFrom: solids.farFrom }),
        casts: shape.casts !== undefined,
        ...goneFrom(shape),
      },
      startArgs: { near: argsOf(0), far: argsOf(1), cast: argsOf(2) },
    },
    prepare: (pass) => {
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
    },
    draw: (pass, buffer, stretch) => pass.drawIndexedIndirect(buffer, stretch * SOLID_ARGS * 4),
  };
}

export function createScatteredPass(device: GPUDevice, world: WorldResources, shape: ScatteredShape): ScatteredPass {
  const { layout } = shape;
  const { layer } = layout;
  const drawing = shape.solids ? solidDrawing(device, shape, shape.solids) : bareDrawing(shape);
  const scatterLabel = `grass scatter ${layer.name}`;
  const drawLabel = `grass ${layer.name}`;
  const params = device.createBuffer({ label: 'grass params', size: PARAM_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const blades = device.createBuffer({ label: 'grass blades', size: drawing.plan.sight.radii.length * drawing.plan.sight.each * shape.instanceFloats * 4, usage: GPUBufferUsage.STORAGE });
  const drawArgs = device.createBuffer({ label: 'grass draw args', size: drawing.startArgs.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
  const sight = createSight(device, world.frame, drawing.plan, { instances: blades, args: drawArgs });
  const { place } = shape;
  const withPlace = (layouts: readonly GPUBindGroupLayout[], shown: Shown | undefined): GPUPipelineLayout => device.createPipelineLayout({ bindGroupLayouts: [...layouts, ...(shown ? [shown.layout] : [])] });

  const scatterLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const scatterPipeline = computePipeline(device, {
    label: scatterLabel,
    layout: withPlace([world.layout, scatterLayout], place?.beds),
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

  const drawLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      ...(drawing.table ? [{ binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' as const } }] : []),
      ...(shape.fog ? [{ binding: 2, visibility: GPUShaderStage.VERTEX, texture: { sampleType: 'float' as const, viewDimension: '3d' as const } }] : []),
    ],
  });
  const groups = sight.stretches.map((chosen) => device.createBindGroup({ layout: drawLayout, entries: [{ binding: 0, resource: chosen }, ...(drawing.table ? [{ binding: 1, resource: { buffer: drawing.table } }] : []), ...(shape.fog ? [{ binding: 2, resource: shape.fog }] : [])] }));
  const drawModule = device.createShaderModule({ label: drawLabel, code: shape.drawWgsl });
  const { addsLight = false } = shape;
  const drawPipeline = renderPipeline(device, {
    label: drawLabel,
    layout: withPlace([world.layout, drawLayout], place?.air),
    vertex: { module: drawModule, entryPoint: shape.vertexEntry, buffers: drawing.vertexLayouts },
    fragment: { module: drawModule, entryPoint: shape.fragmentEntry, targets: [{ format: SCENE_FORMAT, ...(addsLight ? { blend: ADDED_LIGHT } : {}) }] },
    primitive: { topology: shape.topology, cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: !addsLight, depthCompare: 'greater' },
  });
  const castPipeline = shape.casts && renderPipeline(device, {
    label: `cast ${layer.name}`,
    layout: withPlace([world.layout, drawLayout], place?.air),
    vertex: { module: drawModule, entryPoint: shape.vertexEntry, buffers: drawing.vertexLayouts, constants: { CASTS: 1 } },
    primitive: { topology: shape.topology, cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const drawRoles = (pass: GPURenderPassEncoder, roles: readonly SightRole[], pipeline: Late<GPURenderPipeline>): void => {
    pass.setPipeline(pipeline.now);
    if (place) pass.setBindGroup(2, place.air.group);
    drawing.prepare(pass);
    roles.flatMap(sight.stretchesOf).forEach((stretch) => {
      pass.setBindGroup(1, groups[stretch]!);
      drawing.draw(pass, sight.args, stretch);
    });
  };
  const isSeenFrom = (camera: Vec3, walker: Vec3): boolean => distanceBetween(camera, walker) <= layer.visibleFrom;

  let scatteredKey = '';
  let scatteredAt = -Infinity;

  return {
    instances: blades,
    drawArgs,
    scatter: (encoder, camera, walker, seconds) => {
      if (shape.goneFrom !== undefined && !isSeenFrom(camera, walker)) return;
      const patches = grassPatches(normalize(walker), layout);
      const key = patchKey(patches);
      if (key === scatteredKey && Math.abs(seconds - scatteredAt) < GRASS.refreshSeconds) return;
      scatteredKey = key;
      scatteredAt = seconds;
      const data = new Int32Array(PARAM_FLOATS);
      patches.forEach((patch, index) => data.set([patch.face, patch.cellX, patch.cellY, 0], index * 4));
      const reference = new Float32Array(data.buffer, GRASS.maxPatches * 16, 4);
      reference.set([...walker, patches.length]);
      device.queue.writeBuffer(params, 0, data);
      device.queue.writeBuffer(drawArgs, 0, drawing.startArgs);
      const compute = encoder.beginComputePass({ label: scatterLabel });
      compute.setPipeline(scatterPipeline.now);
      compute.setBindGroup(0, world.group);
      compute.setBindGroup(1, scatterGroup);
      if (place) compute.setBindGroup(2, place.beds.group);
      compute.dispatchWorkgroups(Math.ceil((patches.length * layout.patchSide * layout.patchSide) / WORKGROUP));
      compute.end();
    },
    look: (pass, camera, walker) => {
      if (isSeenFrom(camera, walker)) sight.choose(pass);
    },
    cast: (pass) => {
      if (!castPipeline) return;
      pass.setBindGroup(0, world.castingGroup);
      drawRoles(pass, ['cast'], castPipeline);
    },
    draw: (pass, camera, walker) => {
      if (!isSeenFrom(camera, walker)) return;
      pass.setBindGroup(0, world.group);
      drawRoles(pass, NEAR_AND_FAR, drawPipeline);
    },
  };
}
