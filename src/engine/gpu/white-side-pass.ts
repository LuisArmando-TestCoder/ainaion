/** @central Draws the white side of a view: its floor and paper before anything stands on them, and afterwards the scene as it is, without sky, air or haze. */
import { DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { createFullscreenPass } from './fullscreen.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { WHITE_FLOOR_WGSL, WHITE_SHOWN_WGSL } from './shaders/white-side.wgsl.ts';

export interface WhiteSidePass {
  readonly drawFloor: (pass: GPURenderPassEncoder) => void;
  readonly show: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined) => void;
}

const LABEL = 'white side';

export function createWhiteSidePass(device: GPUDevice, frame: GPUBuffer): WhiteSidePass {
  const layout = device.createBindGroupLayout({ label: LABEL, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }] });
  const group = device.createBindGroup({ label: LABEL, layout, entries: [{ binding: 0, resource: { buffer: frame } }] });
  const module = shaderOf(device, { label: LABEL, code: WHITE_FLOOR_WGSL });
  const floor = renderPipeline(device, {
    label: LABEL,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'always' },
  });
  const shown = createFullscreenPass(device, `${LABEL}, shown`, WHITE_SHOWN_WGSL, SCENE_FORMAT, ['color']);
  return {
    drawFloor: (pass) => {
      pass.setPipeline(floor.now);
      pass.setBindGroup(0, group);
      pass.draw(3);
    },
    show: (encoder, scene, output, region) => {
      shown.run(encoder, shown.bind(scene.color.createView()), output.createView(), 'load', region && { target: output, region });
    },
  };
}
