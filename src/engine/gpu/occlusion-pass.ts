import { createFullscreenPass } from './fullscreen.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { OCCLUSION, OCCLUSION_POOL_WGSL, OCCLUSION_WGSL } from './shaders/occlusion.wgsl.ts';

export interface OcclusionPass {
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, region?: ScreenRegion) => void;
  readonly pooledFor: (scene: SceneTargets) => GPUTexture;
  readonly forget: (scene: SceneTargets) => void;
}

interface Bound {
  readonly found: GPUTexture;
  readonly pooled: GPUTexture;
  readonly searching: GPUBindGroup;
  readonly pooling: GPUBindGroup;
}

export function createOcclusionPass(device: GPUDevice, frame: GPUBuffer): OcclusionPass {
  const search = createFullscreenPass(device, 'occlusion', OCCLUSION_WGSL, SCENE_FORMAT, ['uniform', 'depth', 'color']);
  const pool = createFullscreenPass(device, 'occlusion pool', OCCLUSION_POOL_WGSL, SCENE_FORMAT, ['uniform', 'depth', 'color']);
  const nothingFound = device.createTexture({ label: 'nothing found', size: [1, 1], format: SCENE_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING });
  const bounds = new Map<SceneTargets, Bound>();
  const bind = (scene: SceneTargets): Bound => {
    const kept = bounds.get(scene);
    if (kept) return kept;
    const target = (label: string): GPUTexture =>
      device.createTexture({ label, size: [Math.ceil(scene.color.width / OCCLUSION.downscale), Math.ceil(scene.color.height / OCCLUSION.downscale)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const found = target('occlusion found');
    const depth = scene.depth.createView();
    const bound = { found, pooled: target('occlusion pooled'), searching: search.bind({ buffer: frame }, depth, nothingFound.createView()), pooling: pool.bind({ buffer: frame }, depth, found.createView()) };
    bounds.set(scene, bound);
    return bound;
  };
  return {
    draw: (encoder, scene, region) => {
      const { found, pooled, searching, pooling } = bind(scene);
      search.run(encoder, searching, found.createView(), 'clear', region && { target: found, region });
      pool.run(encoder, pooling, pooled.createView(), 'clear', region && { target: pooled, region });
    },
    pooledFor: (scene) => bind(scene).pooled,
    forget: (scene) => {
      const bound = bounds.get(scene);
      bound?.found.destroy();
      bound?.pooled.destroy();
      bounds.delete(scene);
    },
  };
}
