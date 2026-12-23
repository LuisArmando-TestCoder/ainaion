/** @central How the ships play around their places. Every ship swings through a wave that runs along the flock, and in the whirling formations it also circles the middle of its ring, so no ship ever flies straight. The wave changes gently from one place to the next, which keeps neighbours from swinging into each other. The rhythm depends only on the time, so every swing can be foreseen. Now and then a ship twirls once around its own nose. */
import { atRest, type Eased, eased } from './eased.ts';
import { add, cross, length, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const SWIRL = {
  turnsPerSecond: 0.19,
  sideMetres: 9,
  surgeMetres: 13,
  surgeRate: 0.62,
  phasePerMetre: [0.016, 0.013],
  calmInRing: 0.75,
  widestRing: 23,
  ease: 1.1,
  twirlSeconds: 1.5,
  twirlEvery: 11,
  twirlApart: 4.1,
} as const;

export interface Ring {
  readonly radius: number;
  readonly bearing: number;
}

export interface Dancer {
  readonly phase: Eased;
  readonly radius: Eased;
  readonly bearing: Eased;
}

const TURN = 2 * Math.PI;

export const rhythmAt = (seconds: number): number => TURN * SWIRL.turnsPerSecond * seconds + 0.9 * Math.sin(seconds * 0.37) + 0.5 * Math.sin(seconds * 0.71 + 1);
const phaseOf = ([aside, , onward]: Vec3): number => aside * SWIRL.phasePerMetre[0] - onward * SWIRL.phasePerMetre[1];

export function dancerAt(place: Vec3, ring: Ring): Dancer {
  return { phase: atRest(phaseOf(place)), radius: atRest(ring.radius), bearing: atRest(ring.bearing) };
}

function nearestTurn(bearing: number, to: number): number {
  return bearing + TURN * Math.round((to - bearing) / TURN);
}

export function ledTo(dancer: Dancer, place: Vec3, ring: Ring): Dancer {
  return {
    phase: { ...dancer.phase, wanted: phaseOf(place) },
    radius: { ...dancer.radius, wanted: ring.radius },
    bearing: { ...dancer.bearing, wanted: ring.radius > 0 ? nearestTurn(ring.bearing, dancer.bearing.value) : dancer.bearing.wanted },
  };
}

export function danced({ phase, radius, bearing }: Dancer, seconds: number): Dancer {
  return { phase: eased(phase, SWIRL.ease, seconds), radius: eased(radius, SWIRL.ease, seconds), bearing: eased(bearing, SWIRL.ease, seconds) };
}

export function swingOf(dancer: Dancer, seconds: number): Vec3 {
  const rhythm = rhythmAt(seconds);
  const ring = dancer.radius.value;
  const wave = 1 - (SWIRL.calmInRing * ring) / SWIRL.widestRing;
  const [around, swing] = [rhythm + dancer.bearing.value, rhythm * 1.1 + dancer.phase.value];
  return [
    ring * Math.cos(around) + wave * SWIRL.sideMetres * Math.sin(swing),
    ring * Math.sin(around) + wave * SWIRL.sideMetres * Math.cos(swing),
    wave * SWIRL.surgeMetres * Math.sin(rhythm * SWIRL.surgeRate + dancer.phase.value),
  ];
}

export function swungFrom(at: Vec3, nose: Vec3, [aside, above, onward]: Vec3): Vec3 {
  const height = length(at);
  const up = scale(at, 1 / height);
  return scale(normalize(add(at, add(scale(cross(up, nose), aside), scale(nose, onward)))), height + above);
}

export function twirlAt(index: number, seconds: number): number {
  const since = (seconds + index * SWIRL.twirlApart) % SWIRL.twirlEvery;
  const share = Math.max(0, Math.min(1, since / SWIRL.twirlSeconds));
  return TURN * share * share * (3 - 2 * share) * (index % 2 === 0 ? 1 : -1);
}
