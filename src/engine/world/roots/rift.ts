/** @central The openings of the land of stone roots: the rift that tears a cliff on the land from its foot upward, and the way from the end of the deep hall into the caves. The rift is one formula on both of its sides, so the torn stone runs on unbroken where the land ends and the roots begin. riftAir and passAir are above zero in the open air of a way through. */
import { smoothstep } from '../../math/smoothstep.ts';
import { CAVE_MOUTH, mouthAir } from '../cave/cave-mouth.ts';
import { fbm3 } from '../noise.ts';

export const RIFT = {
  wide: 2.75,
  tall: 9.4,
  leans: 0.3,
  jagged: 0.36,
  opensTo: 12,
  sill: { from: -5.7, to: -9.3, drops: 1 },
  noise: 733,
  ball: { onLand: -3.4, inRoots: 3.6 },
  backInRoots: 0.9,
  mound: { centre: [0.2, 1.4, 0.2], reach: [7.4, 11.6, 6.1], rough: 1.5, metres: 4.2 },
  doorway: 0.6,
  closes: { from: -1.3, to: -0.2 },
  buried: 2.6,
  clears: 17,
  awakens: 160,
  seenFrom: 19,
  lookUp: 0.09,
  holdsBack: 2.6,
  keepsFromCaves: 60,
  bare: 6.5,
} as const;

export const riftSill = (z: number): number => -RIFT.sill.drops * smoothstep(-RIFT.sill.from, -RIFT.sill.to, -z);

const airUnder = (x: number, y: number, half: number, tall: number, floor: number): number => {
  const share = Math.max(0, Math.min(1, y / tall));
  const wide = half * Math.sqrt(1 - share) * (0.86 + 0.5 * Math.sin(Math.PI * Math.min(1, share * 1.7)) * 0.4);
  return Math.max(Math.abs(x) - wide, floor - y, (y - tall) * 0.5);
};

export function riftAir(x: number, y: number, z: number): number {
  const { wide, tall, leans, jagged, noise } = RIFT;
  const lean = leans * Math.sin(y * 0.52 + 0.4) * smoothstep(1.2, 4, y);
  const torn = jagged * fbm3(x / 2.4, y / 1.7, z / 3.1, noise, 2) * smoothstep(0.2, 1.6, y);
  const opens = Math.max(0, z - 2) * 0.32;
  return -Math.max(airUnder(x - lean, y, wide + opens, tall + opens * 2, riftSill(z)) + torn, z - RIFT.opensTo);
}

export const riftIntoRoots = (x: number, y: number, z: number, open: number): number => Math.min(open, z - RIFT.backInRoots + (x * x + y * y) * 0.02);

export function passAir(x: number, y: number, z: number): number {
  const opens = 0.22 + Math.max(0, -z) * 0.42 + 0.9 * smoothstep(1.5, 0.3, y);
  return Math.min(mouthAir(x, y, opens), y + 0.02, z < CAVE_MOUTH.closesTo ? 9 : -1);
}

export function riftMound(x: number, y: number, z: number): number {
  const { centre, reach, rough, metres } = RIFT.mound;
  const round = Math.hypot((x - centre[0]) / reach[0], (y - centre[1]) / reach[1], (z - centre[2]) / reach[2]);
  return (1 - round) * reach[2] + rough * fbm3(x / metres, y / (metres * 1.8), z / metres, RIFT.noise + 5, 3);
}

export function riftOnLand(x: number, y: number, z: number): number {
  const { from, to } = RIFT.closes;
  return Math.min(riftMound(x, y, z), -riftAir(x, y, z) + 8 * smoothstep(from, to, z));
}
