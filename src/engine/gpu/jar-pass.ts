/** @central Draws the jar. It is given the atoms and rods to show and a size, and fills one texture. */
import { type GpuContext } from './context.ts';
import { JAR, jarShader } from './shaders/jar.wgsl.ts';

export type Colour = readonly [number, number, number];

export interface JarAtom {
  readonly place: readonly [number, number, number];
  readonly radius: number;
  readonly paint: Colour;
  readonly lean: number;
}

export interface JarRod {
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
  readonly radius: number;
  readonly paintFrom: Colour;
  readonly paintTo: Colour;
}

export interface JarScene {
  readonly atoms: readonly JarAtom[];
  readonly rods: readonly JarRod[];
  readonly seconds: number;
  readonly zoom: number;
  readonly centre: readonly [number, number];
  readonly busy: number;
  readonly dusk: Colour;
  readonly sand: Colour;
  readonly ember: Colour;
}

export interface JarPass {
  readonly draw: (scene: JarScene, width: number, height: number) => void;
  readonly release: () => void;
}

const SCENE_FLOATS = 24;
const ATOM_FLOATS = 8;
const ROD_FLOATS = 16;
const BYTES = 4;

export function createJarPass({ device, format, present }: GpuContext): JarPass {
  const module = device.createShaderModule({ label: 'jar', code: jarShader });
  const pipeline = device.createRenderPipeline({ label: 'jar', layout: 'auto', vertex: { module, entryPoint: 'vertexMain' }, fragment: { module, entryPoint: 'fragmentMain', targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
  const sceneFloats = new Float32Array(SCENE_FLOATS);
  const atomFloats = new Float32Array(JAR.mostAtoms * ATOM_FLOATS);
  const rodFloats = new Float32Array(JAR.mostBonds * ROD_FLOATS);
  const bufferFor = (label: string, floats: Float32Array, usage: GPUBufferUsageFlags): GPUBuffer => device.createBuffer({ label, size: floats.length * BYTES, usage: usage | GPUBufferUsage.COPY_DST });
  const sceneBuffer = bufferFor('jar scene', sceneFloats, GPUBufferUsage.UNIFORM);
  const atomBuffer = bufferFor('jar atoms', atomFloats, GPUBufferUsage.STORAGE);
  const rodBuffer = bufferFor('jar rods', rodFloats, GPUBufferUsage.STORAGE);
  const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [sceneBuffer, atomBuffer, rodBuffer].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  return {
    draw: (scene, width, height) => {
      const atoms = scene.atoms.slice(0, JAR.mostAtoms);
      const rods = scene.rods.slice(0, JAR.mostBonds);
      sceneFloats.set([width, height, scene.seconds, atoms.length, rods.length, scene.zoom, ...scene.centre, ...scene.dusk, 0, ...scene.sand, 0, ...scene.ember, 0, scene.busy, 0, 0, 0]);
      atoms.forEach((atom, index) => atomFloats.set([...atom.place, atom.radius, ...atom.paint, atom.lean], index * ATOM_FLOATS));
      rods.forEach((rod, index) => rodFloats.set([...rod.from, rod.radius, ...rod.to, 0, ...rod.paintFrom, 0, ...rod.paintTo, 0], index * ROD_FLOATS));
      device.queue.writeBuffer(sceneBuffer, 0, sceneFloats);
      device.queue.writeBuffer(atomBuffer, 0, atomFloats);
      device.queue.writeBuffer(rodBuffer, 0, rodFloats);
      const encoder = device.createCommandEncoder({ label: 'jar' });
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: present(width, height).createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
    release: () => [sceneBuffer, atomBuffer, rodBuffer].forEach((buffer) => buffer.destroy()),
  };
}
