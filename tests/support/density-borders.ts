/** @central Looks along every face of a box, just inside and just outside of it, for a jump in a density near its skin. */
import type { Box, Corner, Density } from '../../src/engine/world/density/index.ts';

export const BORDER = { step: 0.01, jump: 0.05, nearSkin: 3, spots: 24 } as const;

export function jumpsAt(density: Density, { min, max }: Box): readonly Corner[] {
  const jumps: Corner[] = [];
  for (const axis of [0, 1, 2]) for (const side of [min, max]) for (let i = 0; i <= BORDER.spots; i++) for (let j = 0; j <= BORDER.spots; j++) {
    const shares = [i / BORDER.spots, j / BORDER.spots];
    const at = [0, 1, 2].map((of) => (of === axis ? side[of]! : min[of]! + shares[of === (axis + 1) % 3 ? 0 : 1]! * (max[of]! - min[of]!)));
    const [here, there] = [-1, 1].map((way) => density(...(at.map((metres, of) => (of === axis ? metres + way * BORDER.step : metres)) as [number, number, number])));
    if (Math.min(Math.abs(here!), Math.abs(there!)) < BORDER.nearSkin && Math.abs(here! - there!) > BORDER.jump) jumps.push(at as unknown as Corner);
  }
  return jumps;
}
