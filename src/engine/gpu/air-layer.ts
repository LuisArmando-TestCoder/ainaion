/** @central Lays one more kind of air, such as the mist of a coast or the motes of a wood, over a picture in the very pass that draws its own air, so it costs no pass of its own. The shader that it is given paints with `mistFragment` and reads the depth of the picture. It covers the screen once, or draws as many small pieces as it is asked for; without a shader the air stays clear. `more` is one more group a shader may read, such as the beams of the sun rays. */
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import type { WorldResources } from './world-resources.ts';

export interface AirLayer {
  readonly draw: (pass: GPURenderPassEncoder, scene: SceneTargets) => void;
}

export interface AirMore {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
}

export interface AirPieces {
  readonly vertices: number;
  readonly pieces: number;
}

const WHOLE_SCREEN: AirPieces = { vertices: 3, pieces: 1 };
export const FLAT_PIECE = 6;

const CLEAR_AIR: AirLayer = { draw: () => undefined };

export function createAirLayer(device: GPUDevice, world: WorldResources, label: string, code: string | undefined, { vertices, pieces } = WHOLE_SCREEN, more?: AirMore): AirLayer {
  if (code === undefined) return CLEAR_AIR;
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });
  const module = shaderOf(device, { label, code });
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout, ...(more ? [more.layout] : [])] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'mistFragment', targets: [{ format: SCENE_FORMAT, blend: { color: over, alpha: over }, writeMask: GPUColorWrite.RED | GPUColorWrite.GREEN | GPUColorWrite.BLUE }] },
    primitive: { topology: 'triangle-list' },
  });
  const screens = new WeakMap<SceneTargets, GPUBindGroup>();
  const screenOf = (scene: SceneTargets): GPUBindGroup => {
    const group = screens.get(scene) ?? device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: scene.depth.createView() }] });
    screens.set(scene, group);
    return group;
  };
  return {
    draw: (pass, scene) => {
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, screenOf(scene));
      if (more) pass.setBindGroup(2, more.group);
      pass.setPipeline(pipeline.now);
      pass.draw(vertices, pieces);
    },
  };
}
