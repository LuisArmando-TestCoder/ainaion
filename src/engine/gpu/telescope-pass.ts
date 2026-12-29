/** @central Runs the glass of the telescope on the settled light, before its glow is gathered, so that the circuits in its tube glow like any other light. It keeps no texture and runs no pass while nobody looks through it. */
import { createFullscreenPass } from './fullscreen.ts';
import { SCENE_FORMAT } from './scene-targets.ts';
import { TELESCOPE_GLASS, TELESCOPE_WGSL } from './shaders/telescope.wgsl.ts';
import type { TelescopeShown } from './view.ts';

export interface TelescopePass {
  readonly draw: (encoder: GPUCommandEncoder, picture: GPUTextureView, width: number, height: number, shown: TelescopeShown, seconds: number) => GPUTextureView;
  readonly rest: () => void;
}

const SECONDS_KEPT = 1000;

export function createTelescopePass(device: GPUDevice): TelescopePass {
  const glass = device.createBuffer({ label: 'telescope', size: TELESCOPE_GLASS.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const smooth = device.createSampler({ label: 'telescope', magFilter: 'linear', minFilter: 'linear', addressModeU: 'mirror-repeat', addressModeV: 'mirror-repeat' });
  const seenPass = createFullscreenPass(device, 'telescope', TELESCOPE_WGSL, SCENE_FORMAT, ['uniform', 'color', 'sampler']);
  let seen: GPUTexture | undefined;

  const rest = (): void => {
    seen?.destroy();
    seen = undefined;
  };
  const targetOf = (width: number, height: number): GPUTexture => {
    if (seen?.width === width && seen.height === height) return seen;
    rest();
    return (seen = device.createTexture({ label: 'telescope', size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }));
  };

  return {
    draw: (encoder, picture, width, height, { ring, tube, travelled, flash }, seconds) => {
      device.queue.writeBuffer(glass, 0, new Float32Array([ring, tube, travelled, flash, width / height, seconds % SECONDS_KEPT, 0, 0]));
      const target = targetOf(width, height).createView();
      seenPass.run(encoder, seenPass.bind({ buffer: glass }, picture, smooth), target);
      return target;
    },
    rest,
  };
}
