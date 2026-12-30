/** @central Before every view is drawn, picks from everything one pass has scattered around the being what that view can show, and what can throw shade near the being, so nothing behind the camera costs a vertex. The lists and the draws they feed stay on the graphics card. */
import { rolesOf, SIGHT, type SightRole, sightWgsl, type SightShape } from './shaders/sight.wgsl.ts';
import { computePipeline, shaderOf } from './late-pipeline.ts';

export type { SightRole };

export interface SightPlan {
  readonly sight: SightShape;
  readonly startArgs: Readonly<Record<SightRole, readonly number[]>>;
}

export interface Sight {
  readonly args: GPUBuffer;
  readonly stretches: readonly GPUBufferBinding[];
  readonly stretchesOf: (role: SightRole) => readonly number[];
  readonly choose: (pass: GPUComputePassEncoder) => void;
}

export function createSight(device: GPUDevice, frame: GPUBuffer, { sight, startArgs }: SightPlan, scattered: { readonly instances: GPUBuffer; readonly args: GPUBuffer }): Sight {
  const label = 'sight';
  const { STORAGE, INDIRECT, COPY_DST } = GPUBufferUsage;
  const meshes = sight.radii.length;
  const roles = rolesOf(sight);
  const bytesOf = (instances: number): number => instances * sight.vectors * 16;
  const nearEach = sight.nearEach ?? sight.each;
  const sizeOf = (stretch: number): number => bytesOf(stretch < meshes ? nearEach : sight.each);
  const startOf = (stretch: number): number => (stretch < meshes ? stretch * bytesOf(nearEach) : meshes * bytesOf(nearEach) + (stretch - meshes) * bytesOf(sight.each));
  const template = new Uint32Array(roles.flatMap((role) => startArgs[role]));
  const args = device.createBuffer({ label, size: template.byteLength, usage: STORAGE | INDIRECT | COPY_DST });
  const chosen = device.createBuffer({ label, size: startOf(roles.length * meshes), usage: STORAGE });
  const buffer = (binding: number, type: GPUBufferBindingType): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type } });
  const layout = device.createBindGroupLayout({ label, entries: [buffer(0, 'uniform'), buffer(1, 'read-only-storage'), buffer(2, 'read-only-storage'), buffer(3, 'storage'), buffer(4, 'storage')] });
  const pipeline = computePipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module: shaderOf(device, { label, code: sightWgsl(sight) }), entryPoint: 'sight' } });
  const group = device.createBindGroup({
    label,
    layout,
    entries: [frame, scattered.instances, scattered.args, chosen, args].map((buffer, binding) => ({ binding, resource: { buffer } })),
  });
  return {
    args,
    stretches: Array.from({ length: roles.length * meshes }, (_, stretch) => ({ buffer: chosen, offset: startOf(stretch), size: sizeOf(stretch) })),
    stretchesOf: (role) => (roles.includes(role) ? Array.from({ length: meshes }, (_, mesh) => roles.indexOf(role) * meshes + mesh) : []),
    choose: (pass) => {
      device.queue.writeBuffer(args, 0, template);
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(Math.ceil(sight.each / SIGHT.group), meshes);
    },
  };
}
