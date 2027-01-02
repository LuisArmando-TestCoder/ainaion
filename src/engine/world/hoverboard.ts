/** @central The hoverboard in metres, in its own frame: y up from the deck where the feet stand, z to the nose and x to its left. Three worn planks side by side, both ends bound in an oak cap that turns up, bronze straps across, and two dark lodestones in bronze cups beneath, which are what holds it off the ground. It shines no light. HOVERBOARD gives the sizes, the same ones for the mesh, the hands that grab its edges and the body it strikes with, and HOVERBOARD_PARTS the shapes, in the paints of the rowing boat. */
import type { Vec3 } from '../math/vec3.ts';
import { along, lathe } from './loft.ts';
import type { BoatPart } from './rowboat.ts';

export const HOVERBOARD = { long: 0.86, wide: 0.24, thick: 0.03, plank: { half: [0.0365, 0.0105, 0.315], apart: 0.0775 }, stones: { at: 0.19, radius: 0.058, under: -0.05 }, rises: 0.036 } as const;

export const BOARD_ROW = { turn: 0, at: 4, own: 7 } as const;
export const BOARD_ROW_FLOATS = 8;

const ENDS = [1, -1] as const;
const { plank, stones, long, wide, rises } = HOVERBOARD;

const planks = [-1, 0, 1].map((place): BoatPart => {
  const middle: Vec3 = [place * plank.apart, -plank.half[1], 0];
  const half: Vec3 = [...plank.half];
  return {
    paint: place === 0 ? 'cedar' : 'oak',
    worn: 0.85,
    board: { middle, half, up: [0, 1, 0], along: [0, 0, 1] },
    shape: along([-1, 0, 1].map((end) => ({ at: [middle[0], middle[1], end * half[2]], wide: half[0], tall: half[1], square: 0.94 })), 8),
  };
});

export const CAP_RINGS = [0, 0.2, 0.45, 0.7, 0.88, 1].map((share) => {
  const from = plank.half[2] - 0.012;
  return { share, high: -plank.half[1] + rises * share ** 2, out: from + (long / 2 - from) * share, wide: (wide / 2) * (1 - 0.62 * share ** 3), tall: 0.0125 * (1 - 0.35 * share) };
});

const cap = (end: number): BoatPart => ({
  paint: 'oak',
  worn: 0.6,
  shape: along(CAP_RINGS.map(({ share, high, out, wide: half, tall }) => ({ at: [0, high, end * out], wide: half, tall, square: 0.5 * (1 - share) })), 14),
});

const strap = (z: number): BoatPart => ({
  paint: 'bronze',
  shape: along([-1, 0, 1].map((side) => ({ at: [side * (wide / 2), -0.024, z], wide: 0.012, tall: 0.004, square: 0.9 })), 8),
});

const stone = (end: number): readonly BoatPart[] => {
  const foot: Vec3 = [0, stones.under, end * stones.at];
  return [
    { paint: 'lodestone', shape: lathe([[0, stones.radius * 0.72], [0.006, stones.radius * 0.94], [0.018, stones.radius]], 20, foot) },
    { paint: 'bronze', shape: lathe([[0.011, stones.radius * 1.04], [0.017, stones.radius * 1.12], [0.03, stones.radius * 1.12]], 20, foot) },
  ];
};

export const HOVERBOARD_PARTS: readonly BoatPart[] = [...planks, ...ENDS.map(cap), ...[0.285, 0.085, -0.085, -0.285].map(strap), ...ENDS.flatMap(stone)];
