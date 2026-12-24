/** @central Runs the open menu's prism on the finished light: find the lights, spread them, then see the picture through them. It keeps no texture and runs no pass while the menu is closed. Glass can also lie on the page over a clear world: then the picture is only copied, so the glass has something of its own to be drawn on. */
import { createFullscreenPass } from './fullscreen.ts';
import { SCENE_FORMAT } from './scene-targets.ts';
import { PRISM, PRISM_FLARES_WGSL, PRISM_LENS, PRISM_LIGHTS_WGSL, PRISM_WGSL } from './shaders/prism.wgsl.ts';
import type { PrismShown } from './view.ts';

export interface PrismPass {
  readonly draw: (encoder: GPUCommandEncoder, picture: GPUTextureView, width: number, height: number, prism: PrismShown, frameIndex: number) => GPUTextureView;
  readonly rest: () => void;
}

interface Targets {
  readonly width: number;
  readonly height: number;
  readonly lights: GPUTexture;
  readonly flares: GPUTexture;
  readonly seen: GPUTexture;
}

export function createPrismPass(device: GPUDevice): PrismPass {
  const lens = device.createBuffer({ label: 'prism lens', size: PRISM_LENS.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const smooth = device.createSampler({ label: 'prism', magFilter: 'linear', minFilter: 'linear' });
  const lightsPass = createFullscreenPass(device, 'prism lights', PRISM_LIGHTS_WGSL, SCENE_FORMAT, ['uniform', 'color', 'sampler']);
  const flaresPass = createFullscreenPass(device, 'prism flares', PRISM_FLARES_WGSL, SCENE_FORMAT, ['uniform', 'color', 'sampler']);
  const seenPass = createFullscreenPass(device, 'prism', PRISM_WGSL, SCENE_FORMAT, ['uniform', 'color', 'sampler', 'color', 'color']);
  let kept: Targets | undefined;

  const rest = (): void => {
    if (kept) [kept.lights, kept.flares, kept.seen].forEach((texture) => texture.destroy());
    kept = undefined;
  };
  const targetsOf = (width: number, height: number): Targets => {
    if (kept?.width === width && kept.height === height) return kept;
    rest();
    const target = (label: string, downscale: number): GPUTexture =>
      device.createTexture({ label, size: [Math.ceil(width / downscale), Math.ceil(height / downscale)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    kept = { width, height, lights: target('prism lights', PRISM.lightsDownscale), flares: target('prism flares', PRISM.flaresDownscale), seen: target('prism', 1) };
    return kept;
  };

  return {
    draw: (encoder, picture, width, height, { openness, seconds }, frameIndex) => {
      device.queue.writeBuffer(lens, 0, new Float32Array([openness, seconds, frameIndex % 64, 0]));
      const targets = targetsOf(width, height);
      const [lights, flares, seen] = [targets.lights.createView(), targets.flares.createView(), targets.seen.createView()];
      const buffer = { buffer: lens };
      if (openness > 0) {
        lightsPass.run(encoder, lightsPass.bind(buffer, picture, smooth), lights);
        flaresPass.run(encoder, flaresPass.bind(buffer, lights, smooth), flares);
      }
      seenPass.run(encoder, seenPass.bind(buffer, picture, smooth, lights, flares), seen);
      return seen;
    },
    rest,
  };
}
