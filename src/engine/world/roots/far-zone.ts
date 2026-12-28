/** @central Which spots belong to the far caves, told as a share between zero and one. The halls lie under a lid of rock and end in the gate to the great cave; the slope in the west goes on up through the doline until the open sky takes over a little below the rim. The light, the mist and what an eye can see all ask here, the picture through the same numbers in shaders/far-cave.wgsl.ts. */
import { smoothstep } from '../../math/smoothstep.ts';
import { GORGE } from './gorge.ts';
import type { Spot } from './root-plan.ts';

export const FAR_ZONE = {
  halls: { x: [-424, 70], from: -452, gate: [28, 60], lids: { west: -118, east: -158, parts: -112 } },
  west: { x: [-426, -262], z: [-272, 528], opens: [GORGE.rim - 52, GORGE.rim - 12] },
} as const;

const between = (at: number, [from, to]: readonly [number, number]): boolean => at >= from && at <= to;

export function farShareAt([x, y, z]: Spot): number {
  const { halls, west } = FAR_ZONE;
  const isUnderLid = y < (x < halls.lids.parts ? halls.lids.west : halls.lids.east);
  const inHalls = isUnderLid && between(x, halls.x) && z > halls.from ? 1 - smoothstep(...halls.gate, z) : 0;
  const inWest = between(x, west.x) && between(z, west.z) ? 1 - smoothstep(...west.opens, y) : 0;
  return Math.max(inHalls, inWest);
}
