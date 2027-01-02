/** @central The mouth of every hotel: a short cave that leads from the open rift to its front door, as air taken out of the stone of the rift. Its floor is level with the door, its walls are as uneven as the rock they are cut in, and it widens towards the open. Nothing else of a hotel is taken out of the rift, because rooms behind closed rock need no hollow of their own. */
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3, smoothMin } from '../noise.ts';
import type { Carver } from '../density/density-field.ts';
import type { Spot } from '../roots/root-plan.ts';
import { HOTEL, type HotelSpot } from './hotel-measures.ts';
import { HOTEL_PLANS, type HotelPlan } from './hotel-plan.ts';

export const HOTEL_MOUTH = { half: 3, tall: 4.6, widens: [0.12, 0.2], until: 7.5, into: 1, sunk: [0.45, 4, 6], springs: 1.4, uneven: { metres: 2.6, by: 0.55, seed: 61 }, soft: 0.5, blends: 0.8, beyond: 4 } as const;

const M = HOTEL_MOUTH;

export function mouthAir([ahead, up, aside]: HotelSpot): number {
  const out = Math.max(0, -ahead);
  const { metres, by, seed } = M.uneven;
  const rough = by * gradientNoise3(ahead / metres, up / metres, aside / metres, seed) * Math.min(1, out);
  const [half, tall] = [M.half + M.widens[0] * out + rough, M.tall + M.widens[1] * out + rough];
  const over = Math.max(0, up - M.springs) / (tall - M.springs);
  const round = (1 - Math.hypot(aside / half, over)) * half;
  const [sunk, level, ends] = M.sunk;
  const fromFloor = up + sunk * (1 - smoothstep(level, ends, out));
  return smoothMin(Math.min(fromFloor, M.into - ahead), Math.min(round, ahead + M.until), M.blends);
}

export function mouthEdge(ahead: number, turn: number): readonly [up: number, aside: number] {
  const [up, aside] = [Math.sin(turn), Math.cos(turn)];
  let [inside, outside] = [0, M.half + M.tall];
  while (outside - inside > 0.01) {
    const far = (inside + outside) / 2;
    if (mouthAir([ahead, M.springs + up * far, aside * far]) > 0) inside = far;
    else outside = far;
  }
  return [M.springs + up * inside, aside * inside];
}

const [half, tall] = [M.half + M.widens[0] * M.until + M.beyond, M.tall + M.widens[1] * M.until + M.beyond];
const [INNER, OUTER]: readonly HotelSpot[] = [[M.into + M.beyond, -M.beyond, -half], [-M.until - M.beyond, tall, half]];

function carverOf({ name, inRift, inHotel }: HotelPlan): Carver {
  const [one, other] = [inRift(INNER!), inRift(OUTER!)];
  const box = { min: one.map((metres, axis) => Math.min(metres, other[axis]!)) as unknown as Spot, max: one.map((metres, axis) => Math.max(metres, other[axis]!)) as unknown as Spot };
  return { name: `hotel ${name}`, box, air: (x, y, z) => mouthAir(inHotel([x, y, z])), soft: M.soft };
}

export const HOTEL_CARVERS: readonly Carver[] = HOTEL_PLANS.map(carverOf);

const OPENINGS: readonly Spot[] = HOTEL_PLANS.flatMap(({ windows, inRift }) => [inRift([-M.until / 2, M.tall / 2, 0]), ...windows.map(({ at }) => inRift([at[0], at[1] + HOTEL.windowSize / 2, at[2]]))]);

export const metresToHotel = ([x, y, z]: Spot): number => Math.min(...OPENINGS.map((opening) => Math.hypot(x - opening[0], y - opening[1], z - opening[2])));
