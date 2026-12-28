/** @central The numbers a shader needs to draw the bare ground from one place by day: the lens, the sun and the light of the sky, and nothing of the things that live in the world. */
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite, type Mat4 } from '../src/engine/math/mat4.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { impressionOver } from '../src/engine/world/impressionism.ts';
import { skyLightOver } from '../src/engine/world/sky-light.ts';

const LENS = { fovY: 1.05, near: 0.05 } as const;
const SUN = { ahead: 0.35, behind: -0.9, up: 0.55, aside: 0.7, intensity: 20 } as const;

export interface BareSight {
  readonly camera: Vec3;
  readonly forward: Vec3;
  readonly up: Vec3;
  readonly aspect: number;
  readonly size: readonly [number, number];
  readonly seed: number;
  readonly fovY?: number;
  readonly isSunBehind?: boolean;
}

export function bareSight({ camera, forward, up, aspect, size, seed, fovY = LENS.fovY, isSunBehind = false }: BareSight): { readonly frame: Float32Array<ArrayBuffer>; readonly viewProjection: Mat4 } {
  const view = lookAt(camera, add(camera, forward), up);
  const viewProjection = multiply(perspectiveReversedInfinite(fovY, aspect, LENS.near), view);
  const right: Vec3 = [view[0]!, view[4]!, view[8]!];
  const sun = normalize(add(add(scale(forward, isSunBehind ? SUN.behind : SUN.ahead), scale(up, SUN.up)), scale(right, SUN.aside)));
  const impression = impressionOver(camera, sun, seed);
  const sky = skyLightOver(camera, sun, seed);
  const frame = new Float32Array(FRAME.floats);
  const put = (name: string, values: ArrayLike<number>): void => frame.set(values, FRAME.offsets[name]);
  put('viewProjection', viewProjection);
  put('inverseViewProjection', invert(viewProjection));
  put('camera', [...camera, 0]);
  put('sun', [...sun, SUN.intensity]);
  put('walker', [...camera, 0]);
  put('centre', [...camera, 0]);
  put('screen', [...size, 0, 0]);
  put('sand', [0, 0, -1, 0]);
  put('lightTint', [...impression.light, impression.veil]);
  put('shadeTint', [...impression.shade, impression.snow]);
  put('skyToward', [...sky.toward, 0]);
  put('skyAway', [...sky.away, 0]);
  put('skyAcross', [...sky.across, sky.saturn]);
  put('groundBounce', [...sky.bounce, 0]);
  return { frame, viewProjection };
}
