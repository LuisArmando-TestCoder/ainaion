import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { AtmosphereLuts } from './atmosphere-luts.ts';
import type { CloudNoise } from './cloud-noise.ts';
import type { CloudShell } from './cloudscape.ts';
import type { OcclusionPass } from './occlusion-pass.ts';
import { confine, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import type { ScreenRegion } from '../world/portal.ts';
import type { SunRays } from './sun-rays-pass.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { AURORA_BINDING, CLOUD_SHADE_BINDING, compositeWgsl, skyWgsl } from './shaders/composite.wgsl.ts';
import type { GiantWeather } from './giant-weather.ts';
import { GIANT_BINDINGS } from './shaders/heavens.wgsl.ts';
import { SKY_DOWNSCALE } from './shaders/sea-surface.wgsl.ts';
import { saltFilmWgsl } from './shaders/salt-mirror.wgsl.ts';
import { GLOW_DOWNSCALE } from './shaders/glow-tree.wgsl.ts';

export interface CompositePass {
  readonly drawSky: (encoder: GPUCommandEncoder, scene: SceneTargets, region?: ScreenRegion) => void;
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
  readonly glowFor: (scene: SceneTargets) => GPUTexture;
  readonly spaceFor: (scene: SceneTargets) => GPUTexture;
  readonly drawFilm: (encoder: GPUCommandEncoder, scene: SceneTargets, mirror: MirrorPicture, output: GPUTexture, region?: ScreenRegion) => void;
  readonly forget: (scene: SceneTargets) => void;
}

export interface MirrorPicture {
  readonly picture: GPUTexture;
  readonly depth: GPUTexture;
}

interface SkyTargets {
  readonly light: GPUTexture;
  readonly transmittance: GPUTexture;
  readonly aurora: GPUTexture;
}

interface Bound {
  readonly scene: SceneTargets;
  readonly sky: SkyTargets;
  readonly glow: GPUTexture;
  readonly space: GPUTexture;
  readonly skyGroup: GPUBindGroup;
  readonly compositeGroup: GPUBindGroup;
  readonly filmGroupWith: (mirror: MirrorPicture) => GPUBindGroup;
}

const LAID_OVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

export function glowSize(sceneSide: number): number {
  return Math.ceil(sceneSide / GLOW_DOWNSCALE);
}

export function skySize(sceneSide: number): number {
  return Math.ceil(sceneSide / SKY_DOWNSCALE);
}

export function createCompositePass(device: GPUDevice, occlusion: OcclusionPass, frame: GPUBuffer, ripples: GPUBuffer, clouds: CloudNoise, luts: AtmosphereLuts, rays: SunRays, fog: GPUTextureView, cloudShade: GPUTextureView, plan: PlanetPlan, shell?: CloudShell, giant?: GiantWeather): CompositePass {
  const visibility = GPUShaderStage.FRAGMENT;
  const sharedLayout: GPUBindGroupLayoutEntry[] = [
    { binding: 0, visibility, buffer: { type: 'uniform' } },
    { binding: 1, visibility, texture: { sampleType: 'depth' } },
    { binding: 2, visibility, texture: { sampleType: 'float' } },
    { binding: 3, visibility, texture: { sampleType: 'float' } },
    { binding: 4, visibility, sampler: { type: 'filtering' } },
  ];
  const texture = (binding: number, viewDimension: GPUTextureViewDimension = '2d'): GPUBindGroupLayoutEntry => ({ binding, visibility, texture: { sampleType: 'float', viewDimension } });
  const skyLayout = device.createBindGroupLayout({ label: 'sky', entries: [...sharedLayout, texture(5, '3d'), texture(6, '3d'), { binding: 7, visibility, sampler: { type: 'filtering' } }, texture(8, '3d'), ...(shell ? [texture(9, '3d'), { binding: 10, visibility, sampler: { type: 'filtering' as const } }] : [])] });
  const compositeLayout = device.createBindGroupLayout({ label: 'composite', entries: [...sharedLayout, texture(5), texture(6), texture(7), { binding: 8, visibility, buffer: { type: 'uniform' } }, texture(9), texture(10), texture(11), texture(CLOUD_SHADE_BINDING), texture(AURORA_BINDING), ...(giant ? [texture(GIANT_BINDINGS.picture), { binding: GIANT_BINDINGS.sampler, visibility, sampler: { type: 'filtering' } } as const] : [])] });
  const filmLayout = device.createBindGroupLayout({ label: 'salt film', entries: [...sharedLayout, texture(5), texture(6), texture(7), { binding: 8, visibility, buffer: { type: 'uniform' } }, texture(9), { binding: 10, visibility, texture: { sampleType: 'depth' } }] });
  const fullscreen = (label: string, code: string, layouts: GPUBindGroupLayout[], targets: GPUColorTargetState[]): Late<GPURenderPipeline> => {
    const module = shaderOf(device, { label, code });
    return renderPipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: layouts }), vertex: { module, entryPoint: 'vertexMain' }, fragment: { module, entryPoint: 'fragmentMain', targets }, primitive: { topology: 'triangle-list' } });
  };
  const skyPipeline = fullscreen('sky', skyWgsl(plan), [skyLayout, rays.layout], [{ format: SCENE_FORMAT }, { format: SCENE_FORMAT }, { format: SCENE_FORMAT }]);
  const compositePipeline = fullscreen('composite', compositeWgsl(plan), [compositeLayout], [{ format: SCENE_FORMAT }]);
  const filmPipeline = fullscreen('salt film', saltFilmWgsl(plan), [filmLayout], [{ format: SCENE_FORMAT, blend: LAID_OVER }]);
  const cloudSampler = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const bounds = new Map<SceneTargets, Bound>();
  const films = new Map<SceneTargets, { readonly mirror: MirrorPicture; readonly group: GPUBindGroup }>();
  const filmGroup = (scene: SceneTargets, mirror: MirrorPicture): GPUBindGroup => {
    const kept = films.get(scene);
    if (kept && kept.mirror.picture === mirror.picture && kept.mirror.depth === mirror.depth) return kept.group;
    const group = bind(scene).filmGroupWith(mirror);
    films.set(scene, { mirror, group });
    return group;
  };

  const shared = (scene: SceneTargets): GPUBindGroupEntry[] => [
    { binding: 0, resource: { buffer: frame } },
    { binding: 1, resource: scene.depth.createView() },
    { binding: 2, resource: luts.transmittance.createView() },
    { binding: 3, resource: luts.multiScattering.createView() },
    { binding: 4, resource: luts.sampler },
  ];
  const bind = (scene: SceneTargets): Bound => {
    const kept = bounds.get(scene);
    if (kept) return kept;
    const target = (label: string): GPUTexture =>
      device.createTexture({ label, size: [skySize(scene.color.width), skySize(scene.color.height)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const sky = { light: target('sky light'), transmittance: target('sky transmittance'), aurora: target('aurora veil') };
    const glow = device.createTexture({ label: 'glow', size: [glowSize(scene.color.width), glowSize(scene.color.height)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const space = device.createTexture({ label: 'space layer', size: [scene.color.width, scene.color.height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    const bound: Bound = {
      scene,
      sky,
      glow,
      space,
      skyGroup: device.createBindGroup({
        layout: skyLayout,
        entries: [...shared(scene), { binding: 5, resource: clouds.shape.createView() }, { binding: 6, resource: clouds.detail.createView() }, { binding: 7, resource: cloudSampler }, { binding: 8, resource: fog }, ...(shell ? [{ binding: 9, resource: shell.view }, { binding: 10, resource: shell.sampler }] : [])],
      }),
      compositeGroup: device.createBindGroup({
        layout: compositeLayout,
        entries: [...shared(scene), { binding: 5, resource: scene.color.createView() }, { binding: 6, resource: sky.light.createView() }, { binding: 7, resource: sky.transmittance.createView() }, { binding: 8, resource: { buffer: ripples } }, { binding: 9, resource: glow.createView() }, { binding: 10, resource: occlusion.pooledFor(scene).createView() }, { binding: 11, resource: space.createView() }, { binding: CLOUD_SHADE_BINDING, resource: cloudShade }, { binding: AURORA_BINDING, resource: sky.aurora.createView() }, ...(giant ? [{ binding: GIANT_BINDINGS.picture, resource: giant.view }, { binding: GIANT_BINDINGS.sampler, resource: giant.sampler }] : [])],
      }),
      filmGroupWith: ({ picture, depth }) => device.createBindGroup({
        layout: filmLayout,
        entries: [...shared(scene), { binding: 5, resource: scene.color.createView() }, { binding: 6, resource: sky.light.createView() }, { binding: 7, resource: sky.transmittance.createView() }, { binding: 8, resource: { buffer: ripples } }, { binding: 9, resource: picture.createView() }, { binding: 10, resource: depth.createView() }],
      }),
    };
    bounds.set(scene, bound);
    return bound;
  };
  const cleared = (texture: GPUTexture): GPURenderPassColorAttachment => ({ view: texture.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } });
  const fill = (encoder: GPUCommandEncoder, targets: GPUTexture[], pipeline: Late<GPURenderPipeline>, groups: readonly GPUBindGroup[], region: ScreenRegion | undefined): void => {
    const pass = encoder.beginRenderPass({ colorAttachments: targets.map(cleared) });
    confine(pass, region, targets[0]!);
    pass.setPipeline(pipeline.now);
    groups.forEach((group, slot) => pass.setBindGroup(slot, group));
    pass.draw(3);
    pass.end();
  };

  return {
    drawSky: (encoder, scene, region) => {
      const { sky, skyGroup } = bind(scene);
      fill(encoder, [sky.light, sky.transmittance, sky.aurora], skyPipeline, [skyGroup, rays.group], region);
    },
    glowFor: (scene) => bind(scene).glow,
    spaceFor: (scene) => bind(scene).space,
    drawFilm: (encoder, scene, mirror, output, region) => {
      const pass = encoder.beginRenderPass({ label: 'salt film', colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }] });
      confine(pass, region, output);
      pass.setPipeline(filmPipeline.now);
      pass.setBindGroup(0, filmGroup(scene, mirror));
      pass.draw(3);
      pass.end();
    },
    forget: (scene) => {
      occlusion.forget(scene);
      films.delete(scene);
      const bound = bounds.get(scene);
      if (!bound) return;
      bound.sky.light.destroy();
      bound.sky.transmittance.destroy();
      bound.sky.aurora.destroy();
      bound.glow.destroy();
      bound.space.destroy();
      bounds.delete(scene);
    },
    draw: (encoder, scene, output, region) => fill(encoder, [output], compositePipeline, [bind(scene).compositeGroup], region),
  };
}
