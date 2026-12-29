/** @central How much work a crystal is worth, by how large it looks and not by metres, so a tall one far off and a small one close by are judged alike and a zoomed lens asks for more. `from` is the least share of half the picture's height that the ball of its cluster fills. Each level melts into the one below it over `eases`, so nothing jumps. `spectral` sends a ray of its own for every colour, `clear` one ray that parts only where it leaves, and `plain` none: it costs as much as a painted stone and needs no copy of the picture. A cluster that was hidden behind something falls to `plain` until it shows again, and one smaller than `gone` is left out. */
import type { Vec3 } from '../../math/vec3.ts';

export const CRYSTAL_LEVELS = {
  gone: 0.0025,
  eases: 1.5,
  plain: { from: 0, hits: 0, rays: 0 },
  clear: { from: 0.09, hits: 4, rays: 1 },
  spectral: { from: 0.32, hits: 6, rays: 3 },
} as const;

export type CrystalLevel = 'plain' | 'clear' | 'spectral';

export const lensLength = (viewProjection: ArrayLike<number>): number => Math.hypot(viewProjection[1]!, viewProjection[5]!, viewProjection[9]!);

export const looksLarge = (reach: number, metres: number, lens: number): number => (reach * lens) / Math.max(metres, reach);

export function levelFor(large: number, isHidden: boolean): CrystalLevel | undefined {
  if (large < CRYSTAL_LEVELS.gone) return undefined;
  if (isHidden || large < CRYSTAL_LEVELS.clear.from) return 'plain';
  return large < CRYSTAL_LEVELS.spectral.from ? 'clear' : 'spectral';
}

export const largeFrom = (eye: Vec3, middle: Vec3, reach: number, lens: number): number => looksLarge(reach, Math.hypot(eye[0] - middle[0], eye[1] - middle[1], eye[2] - middle[2]), lens);
