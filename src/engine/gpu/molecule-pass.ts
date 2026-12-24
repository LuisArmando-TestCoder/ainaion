/** @central Draws the molecule and leaves everything around it clear. It is given the atoms and rods to show and a size, and fills one texture. */
import { type GpuContext } from './context.ts';
import { MOLECULE_PICTURE, moleculeShader } from './shaders/molecule.wgsl.ts';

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
  readonly backdrop: { readonly corner: readonly [number, number]; readonly size: readonly [number, number] };
}

export interface MoleculePass {
  readonly draw: (scene: MoleculeScene, width: number, height: number) => void;
  readonly release: () => void;
}

const SCENE_FLOATS = 12;
const BACKDROP_LEVELS = 6;
const ATOM_FLOATS = 8;
const ROD_FLOATS = 16;
const BYTES = 4;

function backdropTexture(device: GPUDevice, picture: HTMLImageElement): GPUTexture {
  const [width, height] = [picture.naturalWidth, picture.naturalHeight];
  const texture = device.createTexture({ label: 'molecule backdrop', size: [width, height], mipLevelCount: BACKDROP_LEVELS, format: 'rgba8unorm-srgb', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
  for (let mipLevel = 0; mipLevel < BACKDROP_LEVELS; mipLevel++) {
    const size = [Math.max(1, width >> mipLevel), Math.max(1, height >> mipLevel)] as const;
    const shrunk = new OffscreenCanvas(...size);
    shrunk.getContext('2d')?.drawImage(picture, 0, 0, ...size);
    device.queue.copyExternalImageToTexture({ source: shrunk }, { texture, mipLevel }, size);
  }
  return texture;
}

export function createMoleculePass({ device, format, present }: GpuContext, picture: HTMLImageElement): MoleculePass {
  const module = device.createShaderModule({ label: 'molecule', code: moleculeShader });
  const pipeline = device.createRenderPipeline({ label: 'molecule', layout: 'auto', vertex: { module, entryPoint: 'vertexMain' }, fragment: { module, entryPoint: 'fragmentMain', targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
  const sceneFloats = new Float32Array(SCENE_FLOATS);
  const atomFloats = new Float32Array(MOLECULE_PICTURE.mostAtoms * ATOM_FLOATS);
  const rodFloats = new Float32Array(MOLECULE_PICTURE.mostBonds * ROD_FLOATS);
  const bufferFor = (label: string, floats: Float32Array, usage: GPUBufferUsageFlags): GPUBuffer => device.createBuffer({ label, size: floats.length * BYTES, usage: usage | GPUBufferUsage.COPY_DST });
  const sceneBuffer = bufferFor('molecule scene', sceneFloats, GPUBufferUsage.UNIFORM);
  const atomBuffer = bufferFor('molecule atoms', atomFloats, GPUBufferUsage.STORAGE);
  const rodBuffer = bufferFor('molecule rods', rodFloats, GPUBufferUsage.STORAGE);
  const backdrop = backdropTexture(device, picture);
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [sceneBuffer, atomBuffer, rodBuffer].map((buffer, binding) => ({ binding, resource: { buffer } as GPUBindingResource })).concat([{ binding: 3, resource: backdrop.createView() }, { binding: 4, resource: sampler }]) });
  return {
    draw: (scene, width, height) => {
      const atoms = scene.atoms.slice(0, MOLECULE_PICTURE.mostAtoms);
      const rods = scene.rods.slice(0, MOLECULE_PICTURE.mostBonds);
      sceneFloats.set([width, height, scene.seconds, atoms.length, rods.length, scene.zoom, 0, 0, ...scene.backdrop.corner, ...scene.backdrop.size]);
      atoms.forEach((atom, index) => atomFloats.set([...atom.place, atom.radius, ...atom.paint, atom.lean], index * ATOM_FLOATS));
      rods.forEach((rod, index) => rodFloats.set([...rod.from, rod.radius, ...rod.to, 0, ...rod.paintFrom, 0, ...rod.paintTo, 0], index * ROD_FLOATS));
      device.queue.writeBuffer(sceneBuffer, 0, sceneFloats);
      device.queue.writeBuffer(atomBuffer, 0, atomFloats);
      device.queue.writeBuffer(rodBuffer, 0, rodFloats);
      const encoder = device.createCommandEncoder({ label: 'molecule' });
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: present(width, height).createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
    release: () => [sceneBuffer, atomBuffer, rodBuffer, backdrop].forEach((each) => each.destroy()),
  };
}
