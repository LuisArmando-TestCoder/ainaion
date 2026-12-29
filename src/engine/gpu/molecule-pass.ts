/** @central Draws the molecule and leaves everything around it clear. Its atoms mirror a tiny blurred copy of the world's own picture, taken on the same device, so nothing leaves the graphics card. It is given the atoms and rods to show and a size, and fills one texture. */
import { type GpuContext } from './context.ts';
import { createFullscreenPass } from './fullscreen.ts';
import { isReady, partOf, renderPipeline, shaderOf } from './late-pipeline.ts';
import { mirrorShader, MOLECULE_PICTURE, moleculeShader } from './shaders/molecule.wgsl.ts';

export type Colour = readonly [number, number, number];

export interface DrawnAtom {
  readonly place: readonly [number, number, number];
  readonly radius: number;
  readonly paint: Colour;
  readonly lean: number;
}

export interface DrawnRod {
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
  readonly radius: number;
  readonly paintFrom: Colour;
  readonly paintTo: Colour;
}

export interface MoleculeScene {
  readonly atoms: readonly DrawnAtom[];
  readonly rods: readonly DrawnRod[];
  readonly seconds: number;
  readonly zoom: number;
}

export interface MoleculePass {
  readonly mirror: (world: GPUTexture) => void;
  readonly draw: (scene: MoleculeScene, width: number, height: number) => void;
  readonly release: () => void;
}

const SCENE_FLOATS = 8;
const ATOM_FLOATS = 8;
const ROD_FLOATS = 16;
const BYTES = 4;
const PART = 'molecule';
const MIRROR_FORMAT = 'rgba8unorm-srgb';

export const createMoleculePass = (context: GpuContext): MoleculePass => partOf(context.device, PART, () => buildMoleculePass(context));

function buildMoleculePass({ device, format, present }: GpuContext): MoleculePass {
  const module = shaderOf(device, { label: 'molecule', code: moleculeShader });
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label: 'molecule',
    entries: [
      { binding: 0, visibility, buffer: { type: 'uniform' } },
      { binding: 1, visibility, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility, buffer: { type: 'read-only-storage' } },
      { binding: 3, visibility, texture: {} },
      { binding: 4, visibility, sampler: {} },
    ],
  });
  const pipeline = renderPipeline(device, { label: 'molecule', layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), vertex: { module, entryPoint: 'vertexMain' }, fragment: { module, entryPoint: 'fragmentMain', targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
  const sceneFloats = new Float32Array(SCENE_FLOATS);
  const atomFloats = new Float32Array(MOLECULE_PICTURE.mostAtoms * ATOM_FLOATS);
  const rodFloats = new Float32Array(MOLECULE_PICTURE.mostBonds * ROD_FLOATS);
  const bufferFor = (label: string, floats: Float32Array, usage: GPUBufferUsageFlags): GPUBuffer => device.createBuffer({ label, size: floats.length * BYTES, usage: usage | GPUBufferUsage.COPY_DST });
  const sceneBuffer = bufferFor('molecule scene', sceneFloats, GPUBufferUsage.UNIFORM);
  const atomBuffer = bufferFor('molecule atoms', atomFloats, GPUBufferUsage.STORAGE);
  const rodBuffer = bufferFor('molecule rods', rodFloats, GPUBufferUsage.STORAGE);
  const mirrored = device.createTexture({ label: 'mirrored world', size: [...MOLECULE_PICTURE.mirror], format: MIRROR_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
  const mirrorPass = createFullscreenPass(device, 'mirrored world', mirrorShader, MIRROR_FORMAT, ['color', 'sampler']);
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const group = device.createBindGroup({ layout, entries: [sceneBuffer, atomBuffer, rodBuffer].map((buffer, binding) => ({ binding, resource: { buffer } as GPUBindingResource })).concat([{ binding: 3, resource: mirrored.createView() }, { binding: 4, resource: sampler }]) });
  return {
    mirror: (world) => {
      if (!isReady(device, PART)) return;
      const encoder = device.createCommandEncoder({ label: 'mirrored world' });
      mirrorPass.run(encoder, mirrorPass.bind(world.createView(), sampler), mirrored.createView());
      device.queue.submit([encoder.finish()]);
    },
    draw: (scene, width, height) => {
      if (!isReady(device, PART)) return;
      const atoms = scene.atoms.slice(0, MOLECULE_PICTURE.mostAtoms);
      const rods = scene.rods.slice(0, MOLECULE_PICTURE.mostBonds);
      sceneFloats.set([width, height, scene.seconds, atoms.length, rods.length, scene.zoom, 0, 0]);
      atoms.forEach((atom, index) => atomFloats.set([...atom.place, atom.radius, ...atom.paint, atom.lean], index * ATOM_FLOATS));
      rods.forEach((rod, index) => rodFloats.set([...rod.from, rod.radius, ...rod.to, 0, ...rod.paintFrom, 0, ...rod.paintTo, 0], index * ROD_FLOATS));
      device.queue.writeBuffer(sceneBuffer, 0, sceneFloats);
      device.queue.writeBuffer(atomBuffer, 0, atomFloats);
      device.queue.writeBuffer(rodBuffer, 0, rodFloats);
      const encoder = device.createCommandEncoder({ label: 'molecule' });
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: present(width, height).createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
    release: () => [sceneBuffer, atomBuffer, rodBuffer, mirrored].forEach((each) => each.destroy()),
  };
}
