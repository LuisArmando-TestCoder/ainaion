/** @central The floor plan of the great ship, in the ship's own metres: nose along z, up along y. A ramp in the tail, a hold one walks upright in, five steps, and the cockpit above them, all inside the real hull. How far the ramp is down, where the floor is, where one may walk, and the way round the legs to the foot of the ramp are decided here. */
import type { Vec3 } from '../math/vec3.ts';

export const DECK = {
  floor: -0.78,
  half: 0.95,
  hatch: { hinge: -2, half: 0.74, long: 3.05, reaches: 5.75, dropsTo: -3.62, hullEnds: -5.9, lowerBy: 0.05, steepest: [0.55, 1.4] },
  stairs: { from: 3.4, tread: 0.3, steps: 5 },
  cockpitFloor: 0.2,
  headroom: { hold: 1.06, stairs: [1.6, 1.74], cockpit: 1.74 },
  aft: -5.05,
  fore: 8,
  aisles: [
    { half: 0.46, from: -4.6, to: 3.35 },
    { half: 0.24, from: 3.3, to: 5.1 },
    { half: 0.42, from: 5, to: 5.42 },
  ],
  spots: { inside: [0, 0.4], foot: [0, -8.1], sill: [0, -1.4], landing: [0, 3], pilot: [0, 5.35], away: [0, -10.4] },
  seatWithin: 0.75,
} as const;

export type DeckSpot = readonly [x: number, z: number];

export const HATCH_DROP = Math.asin((DECK.floor - DECK.hatch.dropsTo) / DECK.hatch.reaches);
export const hatchAngle = (openness: number): number => HATCH_DROP * openness;

export function stairFloor(z: number): number {
  const { from, tread, steps } = DECK.stairs;
  const step = Math.max(0, Math.min(steps, Math.floor((z - from) / tread) + 1));
  return DECK.floor + ((DECK.cockpitFloor - DECK.floor) * step) / steps;
}

export function headroom(z: number): number {
  const { hold, stairs, cockpit } = DECK.headroom;
  if (z < DECK.stairs.from) return hold;
  return z > 5.12 ? cockpit : stairs[0] + ((stairs[1] - stairs[0]) * (z - DECK.stairs.from)) / (5.12 - DECK.stairs.from);
}

export function deckFloor([x, z]: DeckSpot, openness: number): number | null {
  const { hatch, half, aft, fore } = DECK;
  if (z >= hatch.hinge) return Math.abs(x) > half || z > fore ? null : stairFloor(z);
  if (openness <= 0) return Math.abs(x) > half || z < aft ? null : DECK.floor;
  const angle = hatchAngle(openness);
  if (Math.abs(x) > hatch.half || hatch.hinge - z > hatch.reaches * Math.cos(angle)) return null;
  const lower = hatch.hinge - z > hatch.long * Math.cos(angle) ? hatch.lowerBy : 0;
  return DECK.floor - lower - (hatch.hinge - z) * Math.tan(angle);
}

const isInAisle = ([x, z]: DeckSpot): boolean => DECK.aisles.some(({ half, from, to }) => Math.abs(x) <= half && z >= from && z <= to);

export function keptAboard(from: DeckSpot, to: DeckSpot): DeckSpot {
  const tries: readonly DeckSpot[] = [to, [from[0], to[1]], [to[0], from[1]], [from[0] * 0.8, to[1]]];
  return tries.find(isInAisle) ?? from;
}

export const isInsideHull = ([x, y, z]: Vec3): boolean => Math.abs(x) < 1.25 && z > DECK.aft - 0.05 && z < 8.6 && y < 2.1 && y > (z < DECK.hatch.hinge ? DECK.floor : DECK.floor - 0.2);

interface Leg {
  readonly at: DeckSpot;
  readonly clear: number;
}

const LEGS: readonly Leg[] = [
  { at: [0, 9.9], clear: 1.1 },
  { at: [3.5, -2.9], clear: 1.2 },
  { at: [-3.5, -2.9], clear: 1.2 },
  ...[-2.8, -4, -5.2, -6.4].map((z): Leg => ({ at: [0, z], clear: 1.3 })),
];

const CORNERS: readonly DeckSpot[] = [1, -1].flatMap((side): DeckSpot[] => [[side * 1.7, 3], [side * 5.3, 1.5], [side * 5.3, -5.5], [side * 2.4, -8.3], [side * 1.7, 11.8], [side * 2, 8.6]]);
const metresBetween = (one: DeckSpot, other: DeckSpot): number => Math.hypot(one[0] - other[0], one[1] - other[1]);

function isClear(from: DeckSpot, to: DeckSpot): boolean {
  const [alongX, alongZ] = [to[0] - from[0], to[1] - from[1]];
  const far = Math.max(1e-6, alongX ** 2 + alongZ ** 2);
  return LEGS.every(({ at, clear }) => {
    const share = Math.max(0, Math.min(1, ((at[0] - from[0]) * alongX + (at[1] - from[1]) * alongZ) / far));
    const nearest: DeckSpot = [from[0] + alongX * share, from[1] + alongZ * share];
    return metresBetween(nearest, at) >= Math.min(clear, metresBetween(from, at) - 1e-3);
  });
}

export function wayToFoot(from: DeckSpot): DeckSpot {
  const foot: DeckSpot = DECK.spots.foot;
  if (isClear(from, foot)) return foot;
  const left = CORNERS.map((corner) => ({ corner, metres: isClear(corner, foot) ? metresBetween(corner, foot) : Infinity }));
  CORNERS.forEach(() => {
    for (const each of left) for (const other of left) if (isClear(each.corner, other.corner)) each.metres = Math.min(each.metres, metresBetween(each.corner, other.corner) + other.metres);
  });
  const seen = left.filter(({ corner }) => metresBetween(from, corner) > 0.5 && isClear(from, corner));
  return seen.reduce<{ corner: DeckSpot; metres: number }>((best, { corner, metres }) => (metres + metresBetween(from, corner) < best.metres ? { corner, metres: metres + metresBetween(from, corner) } : best), { corner: foot, metres: Infinity }).corner;
}
