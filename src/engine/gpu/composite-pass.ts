import type { AtmosphereLuts } from './atmosphere-luts.ts';
import type { CloudNoise } from './cloud-noise.ts';
import type { SceneTargets } from './scene-targets.ts';
import { compositeWgsl } from './shaders/composite.wgsl.ts';

export interface CompositePass {
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture) => void;
}

export function createCompositePass(device: GPUDevice, format: GPUTextureFormat, frame: GPUBuffer, clouds: CloudNoise, luts: AtmosphereLuts, seed: number): CompositePass {
  const module = device.createShaderModule({ label: 'composite', code: compositeWgsl(seed) });
  const pipeline = device.createRenderPipeline({
    label: 'composite',
    layout: 'auto',
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  });
  const sampler = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  let cached: { scene: SceneTargets; group: GPUBindGroup } | undefined;
  const groupFor = (scene: SceneTargets): GPUBindGroup => {
    if (cached?.scene === scene) return cached.group;
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: frame } },
        { binding: 1, resource: scene.color.createView() },
        { binding: 2, resource: scene.depth.createView() },
        { binding: 3, resource: clouds.shape.createView() },
        { binding: 4, resource: clouds.detail.createView() },
        { binding: 5, resource: sampler },
        { binding: 6, resource: luts.transmittance.createView() },
        { binding: 7, resource: luts.multiScattering.createView() },
        { binding: 8, resource: luts.sampler },
      ],
    });
    cached = { scene, group };
    return group;
  };
  return {
    draw: (encoder, scene, output) => {
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: output.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, groupFor(scene));
      pass.draw(3);
      pass.end();
    },
  };
}
