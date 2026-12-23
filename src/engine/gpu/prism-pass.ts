/** @central Lays the prism over the finished light while the menu is open. It keeps no texture and runs no pass while the menu is closed. */
import type { Mat4 } from '../math/mat4.ts';
import type { Vec3 } from '../math/vec3.ts';
import { createFullscreenPass } from './fullscreen.ts';
import { SCENE_FORMAT } from './scene-targets.ts';
import { PRISM_LENS, PRISM_WGSL } from './shaders/prism.wgsl.ts';
import type { PrismShown } from './view.ts';

export interface PrismShot {
  readonly prism: PrismShown;
  readonly inverseViewProjection: Mat4;
  readonly camera: Vec3;
  readonly sunOnScreen: readonly [x: number, y: number, strength: number];
  readonly frameIndex: number;
}

export interface PrismReads {
  readonly picture: GPUTextureView;
  readonly depth: GPUTextureView;
  readonly bloom: GPUTextureView;
}

export interface PrismPass {
  readonly draw: (encoder: GPUCommandEncoder, reads: PrismReads, width: number, height: number, shot: PrismShot) => GPUTextureView;
  readonly rest: () => void;
}

export function createPrismPass(device: GPUDevice): PrismPass {
  const lens = device.createBuffer({ label: 'prism lens', size: PRISM_LENS.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const lensData = new Float32Array(PRISM_LENS.floats);
  const smooth = device.createSampler({ label: 'prism', magFilter: 'linear', minFilter: 'linear' });
  const pass = createFullscreenPass(device, 'prism', PRISM_WGSL, SCENE_FORMAT, ['uniform', 'color', 'depth', 'color', 'sampler']);
  let target: GPUTexture | undefined;

  const targetOf = (width: number, height: number): GPUTexture => {
    if (target?.width === width && target.height === height) return target;
    target?.destroy();
    target = device.createTexture({ label: 'prism', size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    return target;
  };
  const describe = ({ prism, inverseViewProjection, camera, sunOnScreen, frameIndex }: PrismShot): void => {
    const put = (name: string, values: ArrayLike<number>): void => lensData.set(values, PRISM_LENS.offsets[name]);
    put('inverseViewProjection', inverseViewProjection);
    put('camera', [...camera, 0]);
    put('sun', [...sunOnScreen, 0]);
    put('menu', [prism.openness, prism.seconds, frameIndex % 64, 0]);
    device.queue.writeBuffer(lens, 0, lensData);
  };

  return {
    draw: (encoder, { picture, depth, bloom }, width, height, shot) => {
      describe(shot);
      const view = targetOf(width, height).createView();
      pass.run(encoder, pass.bind({ buffer: lens }, picture, depth, bloom, smooth), view);
      return view;
    },
    rest: () => {
      target?.destroy();
      target = undefined;
    },
  };
}
