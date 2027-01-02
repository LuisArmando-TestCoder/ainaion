/** @central Lays what has settled on the lens over the settled picture, after the telescope and before its glow is gathered, so a drop glows and is graded like anything else in the picture, and never enters the history that the next picture settles on. Only the finish runs it, so neither a portal nor a mirror can get it a second time. A clean lens keeps no texture and runs no pass. */
import type { LensShown } from '../mappings/lens/index.ts';
import type { Vec3 } from '../math/vec3.ts';
import { createFullscreenPass } from './fullscreen.ts';
import { SCENE_FORMAT } from './scene-targets.ts';
import { LENS_GLASS, LENS_RESIDUE_WGSL } from './shaders/lens-residue.wgsl.ts';

export interface LensResiduePass {
  readonly draw: (encoder: GPUCommandEncoder, picture: GPUTextureView, width: number, height: number, shown: LensShown) => GPUTextureView;
  readonly rest: () => void;
}

const SECONDS_KEPT = 1000;
const AS_LIT = 0.75;

function asCover(colour: Vec3): Vec3 {
  const brightest = Math.max(...colour, 1e-3);
  const lifted = brightest ** AS_LIT / brightest;
  return [colour[0] * lifted, colour[1] * lifted, colour[2] * lifted];
}

export function createLensResiduePass(device: GPUDevice): LensResiduePass {
  const label = 'lens residue';
  const glass = device.createBuffer({ label, size: LENS_GLASS.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const smooth = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear', addressModeU: 'mirror-repeat', addressModeV: 'mirror-repeat' });
  const over = createFullscreenPass(device, label, LENS_RESIDUE_WGSL, SCENE_FORMAT, ['uniform', 'color', 'sampler']);
  let covered: GPUTexture | undefined;
  const rest = (): void => {
    covered?.destroy();
    covered = undefined;
  };
  const targetOf = (width: number, height: number): GPUTexture => {
    if (covered?.width === width && covered.height === height) return covered;
    rest();
    return (covered = device.createTexture({ label, size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }));
  };
  return {
    draw: (encoder, picture, width, height, { share, dust, blades, seconds }) => {
      device.queue.writeBuffer(glass, 0, new Float32Array([share.water, share.dust, share.snow, share.frost, share.blades, width / height, seconds % SECONDS_KEPT, 0, ...asCover(dust), 0, ...asCover(blades), 0]));
      const target = targetOf(width, height).createView();
      over.run(encoder, over.bind({ buffer: glass }, picture, smooth), target);
      return target;
    },
    rest,
  };
}
