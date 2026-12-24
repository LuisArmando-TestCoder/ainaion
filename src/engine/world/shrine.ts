/** @central The small Himalayan temple on top of a stair rock: where its hall, its stupa and its flag poles stand on the level top, and how high each of them is for whoever walks into it. The front of the hall looks at the place where the stairway arrives. SHRINE holds every size in metres; the drawn temple in mesh/mountain-works.ts is built from the same numbers. */
import { CARVED_STAIR } from './stair-rock.ts';

export const SHRINE = {
  faces: CARVED_STAIR.turn * 0.95,
  plinth: { front: 2.75, side: 2.95, tall: 0.32 },
  hall: { front: 2.05, side: 2.3, tall: 3.3, leans: 0.22 },
  upper: { front: 1.35, side: 1.6, from: 3.75, tall: 2, leans: 0.1 },
  eaves: 0.62,
  stupa: { front: -0.7, side: 4.75, reach: 1.05, tall: 2.1, spire: 3.7 },
  poles: [[4.4, -4.3], [-3.9, -5], [-5.6, 2.2]],
  pole: { reach: 0.09, tall: 4.4 },
} as const;

const [FACE_AHEAD, FACE_ASIDE] = [Math.cos(SHRINE.faces), Math.sin(SHRINE.faces)];
const roofTop = SHRINE.upper.from + SHRINE.upper.tall + 1;

export const shrinePoint = (front: number, side: number): readonly [ahead: number, aside: number] => [front * FACE_AHEAD - side * FACE_ASIDE, front * FACE_ASIDE + side * FACE_AHEAD];

export function shrineTopAt(ahead: number, aside: number): number {
  const [front, side] = [ahead * FACE_AHEAD + aside * FACE_ASIDE, aside * FACE_AHEAD - ahead * FACE_ASIDE];
  const isWithin = (half: { readonly front: number; readonly side: number }): boolean => Math.abs(front) < half.front && Math.abs(side) < half.side;
  const isNear = (at: readonly [number, number], reach: number): boolean => (front - at[0]) ** 2 + (side - at[1]) ** 2 < reach * reach;
  if (isWithin(SHRINE.hall)) return CARVED_STAIR.tall + roofTop;
  if (isNear([SHRINE.stupa.front, SHRINE.stupa.side], SHRINE.stupa.reach)) return CARVED_STAIR.tall + SHRINE.stupa.tall;
  if (SHRINE.poles.some((at) => isNear(at, SHRINE.pole.reach))) return CARVED_STAIR.tall + SHRINE.pole.tall;
  return isWithin(SHRINE.plinth) ? CARVED_STAIR.tall + SHRINE.plinth.tall : -Infinity;
}
