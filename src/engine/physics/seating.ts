/** @central The being and the seats: which seat is in reach, the way round to where one sits down, the sitting down, the rest and the getting up. One number, `share`, runs from 0 on the feet to 1 seated, the same way back, so getting up can begin at any moment. The places come from one shared list, see world/resting-places.ts. The being sits as far along a bench as it came, and gets up where it sat down, clear of the seat. */
import { reachedPose, type Reached } from '../anim/reaching.ts';
import { type SeatSize, sittingStance, standsBy } from '../anim/sitting.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { isLowSeat, type RestingPlace } from '../world/resting-places.ts';
import { type Berth, inTheWorld } from './boating.ts';
import { type Placed } from './rowboat.ts';
import type { WalkerState } from './walker.ts';

export const SEATING = {
  reach: 1.5,
  levels: 0.45,
  fromEnd: 0.32,
  sitSeconds: 1.7,
  riseSeconds: 1.25,
  lowTakes: 1.3,
  joinsIn: 0.45,
  partsIn: 0.4,
  turns: { before: 0.3, within: 0.15, until: 0.98 },
  walksBack: 0.4,
  evensOut: 0.3,
  goesRound: { past: 0.42, to: 0.62, behind: 0.3, free: 0.12 },
} as const;

export interface Rest extends Reached {
  readonly walker: WalkerState;
  readonly hasLeft: boolean;
  readonly share: number;
}

export interface Seating {
  readonly isSeated: () => boolean;
  readonly share: () => number;
  readonly faces: () => Vec3 | null;
  readonly inReach: (position: Vec3) => boolean;
  readonly choose: (position: Vec3) => boolean;
  readonly berth: (walker: WalkerState) => Berth | null;
  readonly sit: (walker: WalkerState) => void;
  readonly rise: () => boolean;
  readonly abandon: () => void;
  readonly rest: (walker: WalkerState, elapsed: number, seconds: number) => Rest;
}

interface Chosen {
  readonly place: RestingPlace;
  readonly along: number;
}

const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

function frameOf({ at, faces }: RestingPlace): { readonly up: Vec3; readonly right: Vec3 } {
  const up = normalize(at);
  return { up, right: cross(up, faces) };
}

export function besideSeat(place: RestingPlace, position: Vec3): Vec3 {
  const { up, right } = frameOf(place);
  const away = sub(position, place.at);
  return [dot(away, right), dot(away, up), dot(away, place.faces)];
}

const inPlace = (place: RestingPlace, [x, y, z]: Vec3): Vec3 => {
  const { up, right } = frameOf(place);
  return add(place.at, add(add(scale(right, x), scale(up, y)), scale(place.faces, z)));
};

export const seatSize = (place: RestingPlace): SeatSize => ({ tall: place.tall, deep: place.deep, isLow: isLowSeat(place) });

const reachAlong = ({ half }: RestingPlace): number => Math.max(0, half - SEATING.fromEnd);

function metresFrom(place: RestingPlace, position: Vec3): number {
  const [x, y, z] = besideSeat(place, position);
  if (Math.abs(y) > SEATING.levels || (z < -place.deep && !place.isOpenBehind)) return Infinity;
  return Math.hypot(Math.max(0, Math.abs(x) - place.half), Math.max(0, Math.abs(z) - place.deep));
}

export function createSeating(places: readonly RestingPlace[]): Seating {
  let chosen: Chosen | null = null;
  let isSitting = false;
  let isRising = false;
  let share = 0;
  let slip: Vec3 = [0, 0, 0];

  const nearestTo = (position: Vec3): RestingPlace | null => {
    let [best, metres]: [RestingPlace | null, number] = [null, SEATING.reach];
    for (const place of places) {
      if (length(sub(place.at, position)) > place.half + SEATING.reach + 1) continue;
      const here = metresFrom(place, position);
      if (here < metres) [best, metres] = [place, here];
    }
    return best;
  };

  return {
    isSeated: () => isSitting,
    share: () => share,
    faces: () => (isSitting && !isRising ? chosen!.place.faces : null),
    inReach: (position) => !isSitting && nearestTo(position) !== null,
    choose: (position) => {
      const place = nearestTo(position);
      if (isSitting || !place) return false;
      const most = reachAlong(place);
      chosen = { place, along: clamp(besideSeat(place, position)[0], -most, most) };
      return true;
    },
    berth: (walker) => {
      if (!chosen || isSitting) return null;
      const { place, along } = chosen;
      const seat = seatSize(place);
      const way = seat.isLow ? -1 : 1;
      const [x, , z] = besideSeat(place, walker.position);
      const { past, to, behind, free } = SEATING.goesRound;
      const spot = (across: number, ahead: number): Berth => ({ spot: normalize(inPlace(place, [across, 0, way * ahead])), facing: place.faces });
      const stands = way * standsBy(seat);
      if (way * z > stands - free) {
        if (seat.isLow) return spot(along, stands);
        const { before, within, until } = SEATING.turns;
        const isTurned = dot(walker.forward, place.faces) > until && z < stands + before + within && Math.abs(x) < reachAlong(place) + within;
        if (!isTurned) return spot(along, stands + before);
        chosen = { place, along: clamp(x, -reachAlong(place), reachAlong(place)) };
        return { ...spot(chosen.along, stands), backs: true };
      }
      const isPast = Math.abs(x) > place.half + past;
      return spot((x < 0 ? -1 : 1) * (place.half + to), isPast ? stands : Math.max(way * z, -place.deep - behind));
    },
    sit: (walker) => {
      if (!chosen) return;
      [isSitting, isRising, share] = [true, false, 0];
      slip = sub(walker.position, inPlace(chosen.place, [chosen.along, 0, standsBy(seatSize(chosen.place))]));
    },
    rise: () => {
      if (!isSitting || isRising) return false;
      isRising = true;
      return true;
    },
    abandon: () => {
      [chosen, isSitting, isRising, share] = [null, false, false, 0];
    },
    rest: (walker, elapsed, seconds) => {
      const { place, along } = chosen!;
      const seat = seatSize(place);
      const takes = (isRising ? SEATING.riseSeconds : SEATING.sitSeconds) * (seat.isLow ? SEATING.lowTakes : 1);
      share = clamp(share + ((isRising ? -1 : 1) * seconds) / takes, 0, 1);
      const { up, right } = frameOf(place);
      const frame: Placed = { turn: turnToBasis(right, up, place.faces), at: inPlace(place, [along, 0, 0]) };
      const stands = standsBy(seat);
      const moved = share * share * (3 - 2 * share);
      const evened = Math.min(1, share / SEATING.evensOut);
      if (evened >= 1) slip = [0, 0, 0];
      const position = add(inPlace(place, [along, 0, stands - (stands - SEATING.walksBack * stands) * moved]), scale(slip, 1 - evened * evened * (3 - 2 * evened)));
      const hasLeft = isRising && share <= 0;
      const reached = inTheWorld(reachedPose(sittingStance(share, seat, elapsed)), frame);
      if (hasLeft) [chosen, isSitting, isRising] = [null, false, false];
      return { ...reached, walker: { ...walker, position, forward: place.faces, speed: 0, fallSpeed: 0, phase: 0, blocked: false, grounded: true, slope: 0, sideSlope: 0, slide: 0, swim: 0, wading: 0, landing: null }, hasLeft, share: moved };
    },
  };
}
