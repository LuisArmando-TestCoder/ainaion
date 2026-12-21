import type { AtmosphereLuts } from './atmosphere-luts.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { compositeWgsl, SKY_DOWNSCALE, skyWgsl } from './shaders/composite.wgsl.ts';
import { GLOW_DOWNSCALE } from './shaders/glow-tree.wgsl.ts';

export interface CompositePass {
  readonly drawSky: (encoder: GPUCommandEncoder, scene: SceneTargets) => void;
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture) => void;
  readonly glowFor: (scene: SceneTargets) => GPUTextureView;
}

interface SkyTargets {
  readonly light: GPUTexture;
  readonly transmittance: GPUTexture;
}

interface Bound {
  readonly scene: SceneTargets;
  readonly sky: SkyTargets;
  readonly glow: GPUTexture;
  readonly skyGroup: GPUBindGroup;
  readonly compositeGroup: GPUBindGroup;
}

export function glowSize(sceneSide: number): number {
  return Math.ceil(sceneSide / GLOW_DOWNSCALE);
}

export function skySize(sceneSide: number): number {
  return Math.ceil(sceneSide / SKY_DOWNSCALE);
}

export function createCompositePass(device: GPUDevice, format: GPUTextureFormat, frame: GPUBuffer, ripples: GPUBuffer, clouds: CloudNoise, luts: AtmosphereLuts, seed: number): CompositePass {
  const visibility = GPUShaderStage.FRAGMENT;
  const sharedLayout: GPUBindGroupLayoutEntry[] = [
    { binding: 0, visibility, buffer: { type: 'uniform' } },
    { binding: 1, visibility, texture: { sampleType: 'depth' } },
    { binding: 2, visibility, texture: { sampleType: 'float' } },
    { binding: 3, visibility, texture: { sampleType: 'float' } },
    { binding: 4, visibility, sampler: { type: 'filtering' } },
  ];
  const texture = (binding: number, viewDimension: GPUTextureViewDimension = '2d'): GPUBindGroupLayoutEntry => ({ binding, visibility, texture: { sampleType: 'float', viewDimension } });
  const skyLayout = device.createBindGroupLayout({ label: 'sky', entries: [...sharedLayout, texture(5, '3d'), texture(6, '3d'), { binding: 7, visibility, sampler: { type: 'filtering' } }] });
  const compositeLayout = device.createBindGroupLayout({ label: 'composite', entries: [...sharedLayout, texture(5), texture(6), texture(7), { binding: 8, visibility, buffer: { type: 'uniform' } }, texture(9)] });
  const fullscreen = (label: string, code: string, layout: GPUBindGroupLayout, targets: GPUColorTargetState[]): GPURenderPipeline => {
    const module = device.createShaderModule({ label, code });
    return device.createRenderPipeline({ label, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), vertex: { module, entryPoint: 'vertexMain' }, fragment: { module, entryPoint: 'fragmentMain', targets }, primitive: { topology: 'triangle-list' } });
  };
  const skyPipeline = fullscreen('sky', skyWgsl(seed), skyLayout, [{ format: SCENE_FORMAT }, { format: SCENE_FORMAT }]);
  const compositePipeline = fullscreen('composite', compositeWgsl(seed), compositeLayout, [{ format }]);
  const cloudSampler = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  let bound: Bound | undefined;

  const shared = (scene: SceneTargets): GPUBindGroupEntry[] => [
    { binding: 0, resource: { buffer: frame } },
    { binding: 1, resource: scene.depth.createView() },
    { binding: 2, resource: luts.transmittance.createView() },
    { binding: 3, resource: luts.multiScattering.createView() },
    { binding: 4, resource: luts.sampler },
  ];
  const bind = (scene: SceneTargets): Bound => {
    if (bound?.scene === scene) return bound;
    bound?.sky.light.destroy();
    bound?.sky.transmittance.destroy();
    bound?.glow.destroy();
    const target = (label: string): GPUTexture =>
      device.createTexture({ label, size: [skySize(scene.color.width), skySize(scene.color.height)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const sky = { light: target('sky light'), transmittance: target('sky transmittance') };
    const glow = device.createTexture({ label: 'glow', size: [glowSize(scene.color.width), glowSize(scene.color.height)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    bound = {
      scene,
      sky,
      glow,
      skyGroup: device.createBindGroup({
        layout: skyLayout,
        entries: [...shared(scene), { binding: 5, resource: clouds.shape.createView() }, { binding: 6, resource: clouds.detail.createView() }, { binding: 7, resource: cloudSampler }],
      }),
      compositeGroup: device.createBindGroup({
        layout: compositeLayout,
        entries: [...shared(scene), { binding: 5, resource: scene.color.createView() }, { binding: 6, resource: sky.light.createView() }, { binding: 7, resource: sky.transmittance.createView() }, { binding: 8, resource: { buffer: ripples } }, { binding: 9, resource: glow.createView() }],
      }),
    };
    return bound;
  };
  const cleared = (view: GPUTextureView): GPURenderPassColorAttachment => ({ view, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } });
  const fill = (encoder: GPUCommandEncoder, attachments: GPURenderPassColorAttachment[], pipeline: GPURenderPipeline, group: GPUBindGroup): void => {
    const pass = encoder.beginRenderPass({ colorAttachments: attachments });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
  };

  return {
    drawSky: (encoder, scene) => {
      const { sky, skyGroup } = bind(scene);
      fill(encoder, [cleared(sky.light.createView()), cleared(sky.transmittance.createView())], skyPipeline, skyGroup);
    },
    glowFor: (scene) => bind(scene).glow.createView(),
    draw: (encoder, scene, output) => fill(encoder, [cleared(output.createView())], compositePipeline, bind(scene).compositeGroup),
  };
}
