/** @central A stone in the air during a lesson. It is told by the world's own seconds and nothing else, so when time is dragged backwards the stone flies backwards too. Flights longer than `THROWING.longest` are shown faster, and say so. */
import { length, scale, type Vec3 } from '../../engine/math/index.ts';
import { angleBetween, flightOf, type StoneFlight, type StoneLand, stoneAt } from '../../engine/physics/index.ts';
import type { Landed, Throw } from './first-lesson.ts';
import type { LessonPlace } from './lesson-place.ts';

export const THROWING = { longest: 75 } as const;

export interface Thrown {
  readonly flight: StoneFlight;
  readonly leftAt: number;
  readonly pace: number;
}

export function thrown({ hand, up, toward }: LessonPlace, { speed, isUpright }: Throw, land: StoneLand, now: number): Thrown {
  const flight = flightOf(hand, scale(isUpright ? up : toward, speed), land);
  return { flight, leftAt: now, pace: Math.max(1, flight.seconds / THROWING.longest) };
}

export const flownFor = ({ flight, leftAt, pace }: Thrown, now: number): number => Math.min(flight.seconds, Math.max(0, now - leftAt) * pace);
export const secondsLeft = ({ flight, leftAt, pace }: Thrown, now: number): number => leftAt + flight.seconds / pace - now;
export const isOver = (stone: Thrown, now: number): boolean => secondsLeft(stone, now) <= 0;
export const placeOf = (stone: Thrown, now: number): Vec3 => stoneAt(stone.flight, flownFor(stone, now));

export function landedOf({ flight }: Thrown): Landed {
  const last = flight.places[flight.places.length - 1]!;
  return { flight, metresAlong: angleBetween(flight.from, last) * length(last) };
}
