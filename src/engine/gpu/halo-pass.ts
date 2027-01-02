/** @central Draws the being's golden outline once, over the finished main picture and only in the part of the screen where the being can be. Before that, `blacken` takes from the being whatever light the air of a view laid over it, so that it stays whole black. */
import type { Mat4 } from '../math/mat4.ts';
import { add, cross, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { VOID_FIGURE } from '../world/void-figure.ts';
import { createFullscreenPass } from './fullscreen.ts';
import { SCENE_FORMAT } from './scene-targets.ts';
import { BLACKEN_WGSL, HALO_LINE_WGSL, VOID_MASK_WGSL } from './shaders/halo.wgsl.ts';

const MASK_FORMAT: GPUTextureFormat = 'r8unorm';
const LINE_OVER_PICTURE: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

const BY_ITS_MARK: GPUBlendState = { color: { srcFactor: 'zero', dstFactor: 'dst-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

interface Seen {
  readonly viewProjection: Mat4;
  readonly camera: Vec3;
}

export interface HaloPass {
  readonly blacken: (encoder: GPUCommandEncoder, scene: GPUTexture, picture: GPUTexture, seen: Seen, being: Vec3) => void;
  readonly draw: (encoder: GPUCommandEncoder, picture: GPUTexture, viewProjection: Mat4, camera: Vec3, being: Vec3) => void;
  readonly marked: () => GPUTexture | undefined;
}

function onScreen(viewProjection: Mat4, point: Vec3): readonly [x: number, y: number] | null {
  const row = (index: number): number => viewProjection[index]! * point[0] + viewProjection[4 + index]! * point[1] + viewProjection[8 + index]! * point[2] + viewProjection[12 + index]!;
  const w = row(3);
  return w > 0 ? [0.5 + (0.5 * row(0)) / w, 0.5 - (0.5 * row(1)) / w] : null;
}

export function beingOnScreen(viewProjection: Mat4, camera: Vec3, being: Vec3): ScreenRegion | null {
  const up = normalize(being);
  const middle = add(being, scale(up, VOID_FIGURE.figureMiddle));
  const aside = normalize(cross(sub(middle, camera), up));
  const above = normalize(cross(aside, sub(middle, camera)));
  const reach = VOID_FIGURE.figureReach;
  const corners = [scale(aside, reach), scale(aside, -reach), scale(above, reach), scale(above, -reach)].map((offset) => onScreen(viewProjection, add(middle, offset)));
  const seen = corners.filter((corner) => corner !== null);
  if (seen.length === 0) return null;
  const clamped = (values: readonly number[]): readonly [number, number] => [Math.max(0, Math.min(...values)), Math.min(1, Math.max(...values))];
  const [left, right] = clamped(seen.map(([x]) => x));
  const [top, bottom] = clamped(seen.map(([, y]) => y));
  return left < right && top < bottom ? { left, right, top, bottom } : null;
}

export function createHaloPass(device: GPUDevice, frame: GPUBuffer): HaloPass {
  const marking = createFullscreenPass(device, 'void mask', VOID_MASK_WGSL, MASK_FORMAT, ['color']);
  const line = createFullscreenPass(device, 'halo', HALO_LINE_WGSL, SCENE_FORMAT, ['uniform', 'color'], LINE_OVER_PICTURE);
  const blackening = createFullscreenPass(device, 'black being', BLACKEN_WGSL, SCENE_FORMAT, ['color'], BY_ITS_MARK);
  let mask: GPUTexture | undefined;
  const maskFor = ({ width, height }: GPUTexture): GPUTexture => {
    if (mask?.width === width && mask.height === height) return mask;
    mask?.destroy();
    mask = device.createTexture({ label: 'void mask', size: [width, height], format: MASK_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    return mask;
  };
  return {
    marked: () => mask,
    blacken: (encoder, scene, picture, { viewProjection, camera }, being) => {
      const region = beingOnScreen(viewProjection, camera, being);
      if (region) blackening.run(encoder, blackening.bind(scene.createView()), picture.createView(), 'load', { target: picture, region });
    },
    draw: (encoder, picture, viewProjection, camera, being) => {
      const region = beingOnScreen(viewProjection, camera, being);
      if (!region) return;
      const target = maskFor(picture);
      const [seen, marked] = [picture.createView(), target.createView()];
      marking.run(encoder, marking.bind(seen), marked, 'clear', { target, region });
      line.run(encoder, line.bind({ buffer: frame }, marked), seen, 'load', { target: picture, region });
    },
  };
}
