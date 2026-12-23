/** @central Draws every meteorite of the strand from its number alone, in two draws: boulders on a fine mesh, stones on a coarse one. It clears the color and depth it is given, and the space whales are drawn into the same pair after it, so each hides the other where it is nearer. */
import { rockTriangles } from '../mesh/rock-mesh.ts';
import { METEORITE_COUNT, METEORITES } from '../world/meteorites.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { meteoriteWgsl } from './shaders/meteorite.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface MeteoritePass {
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, into: { readonly color: GPUTexture; readonly depth: GPUTexture }, region?: ScreenRegion) => void;
}

const BOULDER_SPLITS = 2;
const STONE_SPLITS = 0;
const FLOATS_EACH = 3;

export function createMeteoritePass(device: GPUDevice, world: WorldResources, seed: number): MeteoritePass {
  const label = 'meteorites';
  const [boulder, stone] = [rockTriangles(BOULDER_SPLITS), rockTriangles(STONE_SPLITS)];
  const vertices = device.createBuffer({ label, size: boulder.byteLength + stone.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vertices, 0, boulder as Float32Array<ArrayBuffer>);
  device.queue.writeBuffer(vertices, boulder.byteLength, stone as Float32Array<ArrayBuffer>);
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });
  const module = device.createShaderModule({ label, code: meteoriteWgsl(seed) });
  const pipeline = device.createRenderPipeline({
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'rockVertex', buffers: [{ arrayStride: FLOATS_EACH * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }] },
    fragment: { module, entryPoint: 'rockFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const groups = new WeakMap<SceneTargets, GPUBindGroup>();
  const groupFor = (scene: SceneTargets): GPUBindGroup => {
    const kept = groups.get(scene);
    if (kept) return kept;
    const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: scene.depth.createView() }] });
    groups.set(scene, group);
    return group;
  };
  return {
    draw: (encoder, scene, into, region) => {
      const pass = encoder.beginRenderPass({
        label,
        colorAttachments: [{ view: into.color.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        depthStencilAttachment: { view: into.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
      });
      confine(pass, region, into.color);
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, groupFor(scene));
      pass.setVertexBuffer(0, vertices);
      pass.draw(boulder.length / FLOATS_EACH, METEORITES.boulders);
      pass.draw(stone.length / FLOATS_EACH, METEORITE_COUNT - METEORITES.boulders, boulder.length / FLOATS_EACH, METEORITES.boulders);
      pass.end();
    },
  };
}
