/** @central Bends the finished picture of the world into what the ship sees in hyperdrive. While the ship flies slower than that it holds no texture, draws nothing and costs nothing. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { AtmosphereLuts } from './atmosphere-luts.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { createFullscreenPass } from './fullscreen.ts';
import { SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { FAR_SKY_DOWNSCALE, farSkyWgsl, hyperdriveWgsl } from './shaders/hyperdrive.wgsl.ts';

export interface HyperdrivePass {
  readonly pictureFor: (output: GPUTexture) => GPUTexture;
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, space: GPUTexture, output: GPUTexture) => void;
  readonly rest: () => void;
}

const SHARED_READS = ['uniform', 'depth', 'color', 'color', 'sampler'] as const;

export function createHyperdrivePass(device: GPUDevice, frame: GPUBuffer, luts: AtmosphereLuts, noise: CloudNoise, plan: PlanetPlan): HyperdrivePass {
  const label = 'hyperdrive';
  const pass = createFullscreenPass(device, label, hyperdriveWgsl(plan), SCENE_FORMAT, [...SHARED_READS, 'color', 'color', 'color']);
  const farSky = createFullscreenPass(device, 'hyperdrive sky', farSkyWgsl(plan), SCENE_FORMAT, [...SHARED_READS, ...(plan.recipe.sky ? (['volume', 'sampler'] as const) : [])]);
  const repeating = device.createSampler({ label, addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const grain = plan.recipe.sky ? [noise.shape.createView(), repeating] : [];
  let held: { readonly straight: GPUTexture; readonly sky: GPUTexture } | undefined;
  const rest = (): void => {
    held?.straight.destroy();
    held?.sky.destroy();
    held = undefined;
  };
  const target = (width: number, height: number): GPUTexture => device.createTexture({ label, size: [Math.ceil(width), Math.ceil(height)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const heldFor = ({ width, height }: GPUTexture): NonNullable<typeof held> => {
    if (held && (held.straight.width !== width || held.straight.height !== height)) rest();
    return (held ??= { straight: target(width, height), sky: target(width / FAR_SKY_DOWNSCALE, height / FAR_SKY_DOWNSCALE) });
  };
  return {
    pictureFor: (output) => heldFor(output).straight,
    rest,
    draw: (encoder, scene, space, output) => {
      const { straight, sky } = heldFor(output);
      const shared = [{ buffer: frame }, scene.depth.createView(), luts.transmittance.createView(), luts.multiScattering.createView(), luts.sampler];
      farSky.run(encoder, farSky.bind(...shared, ...grain), sky.createView());
      pass.run(encoder, pass.bind(...shared, straight.createView(), space.createView(), sky.createView()), output.createView());
    },
  };
}
