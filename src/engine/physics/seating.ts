/** @central The being and the seats and beds: which one is in reach, the way round the furniture to where one sits down, the sitting down, the rest and the getting up. One number runs from 0 on the feet to 1 seated, and on a bed a second one goes on from the edge to lying on the back; both go the same way back, so getting up can begin at any moment. The places come from one shared list, see world/resting-places.ts. Of a long seat the being takes the spot nearest to it that has room before it for the legs, and of a bed the side it can walk to. It gets up where it sat down, clear of the seat. */
import { isSinking, LYING, type Lane, ledBack, lyingStance } from '../anim/lying.ts';
import { reachedPose, type Reached } from '../anim/reaching.ts';
import { isReclined, ledDown, type SeatSize, sittingStance, standsBy } from '../anim/sitting.ts';
import { hurried, type Patient } from '../math/patience.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { add, cross, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { isLowSeat, type RestingPlace } from '../world/resting-places.ts';
import { type Berth, inTheWorld } from './boating.ts';
import type { Placed } from './rowboat.ts';
import { laidAt, settledAt, stepLaid, stepSettled, type Laid, type Seated } from './settling.ts';
import { gravityOf, type Ground, type WalkerState } from './walker.ts';
import { furthered, SEEKING } from './seeking.ts';
import { roomToStand, waysOnFoot } from './way-round.ts';

export const SEATING = {
  reach: 1.5,
  levels: 0.45,
  fromEnd: 0.32,
  sitSeconds: 1.7,
  riseSeconds: 1.25,
  lowTakes: 1.3,
  joinsIn: 0.45,
  partsIn: 0.4,
  turns: { before: 0.3, shares: [1, 0.5, 0], clear: 0.2, within: 0.15, beside: 0.06, until: 0.98 },
  walksBack: 0.4,
  evensOut: 0.3,
  tries: { apart: 0.3, most: 8 },
  passesWithin: 0.24,
  asksAgainAfter: 0.6,
  samePlace: 1e-3,
  behind: 0.7,
  lies: { seconds: 3.1, rises: 2.5, edge: { deep: 0.28, half: 0.32 }, twoLanes: 0.5, watches: 0.55, sitsShare: 0.4 },
} as const;

export interface Rest extends Reached {
  readonly walker: WalkerState;
  readonly hasLeft: boolean;
  readonly share: number;
  readonly laid: number;
  readonly setsDown: number;
}

export interface Offered {
  readonly does: 'sit' | 'lie';
  readonly name: string;
  readonly metres: number;
}

export interface Seating {
  readonly isSeated: () => boolean;
  readonly share: () => number;
  readonly faces: () => Vec3 | null;
  readonly inReach: (walker: Pick<WalkerState, 'position' | 'forward'>, ground: Ground) => Offered | null;
  readonly settle: (position: Vec3, ground: Ground) => void;
  readonly choose: (position: Vec3, ground: Ground) => boolean;
  readonly berth: (walker: WalkerState) => Berth | null;
  readonly sit: (walker: WalkerState) => void;
  readonly rise: () => boolean;
  readonly abandon: () => void;
  readonly rest: (walker: WalkerState, ground: Ground, elapsed: number, seconds: number) => Rest;
}

interface Bedded {
  readonly bed: RestingPlace;
  readonly lane: Lane;
}

interface Chosen {
  readonly place: RestingPlace;
  readonly along: number;
  readonly way: readonly Vec3[];
  readonly before: number;
  readonly bedded?: Bedded | undefined;
}

interface Asked {
  readonly place: RestingPlace;
  readonly from: Vec3;
  readonly work: Patient<Chosen | null> | null;
  readonly found: Chosen | null;
}

type Spot = Omit<Chosen, 'way' | 'before'>;

const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const eased = (share: number): number => share * share * (3 - 2 * share);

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

const placedAt = (place: RestingPlace, along: number): Placed => {
  const { up, right } = frameOf(place);
  return { turn: turnToBasis(right, up, place.faces), at: inPlace(place, [along, 0, 0]) };
};

export const seatSize = (place: RestingPlace): SeatSize => ({ tall: place.tall - place.gives, deep: place.deep, isLow: isLowSeat(place), leans: place.leans ?? 0 });

const reachAlong = ({ half }: RestingPlace): number => Math.max(0, half - SEATING.fromEnd);
const wayOut = (seat: SeatSize): 1 | -1 => (seat.isLow ? -1 : 1);

function metresFrom(place: RestingPlace, position: Vec3): number {
  const [x, y, z] = besideSeat(place, position);
  if (Math.abs(y) > SEATING.levels || (z < -place.deep && !place.isOpenBehind)) return Infinity;
  return Math.hypot(Math.max(0, Math.abs(x) - place.half), Math.max(0, Math.abs(z) - place.deep));
}

const isSamePlace = (one: RestingPlace, other: RestingPlace): boolean => one === other || (length(sub(one.at, other.at)) < SEATING.samePlace && dot(one.faces, other.faces) > 1 - SEATING.samePlace);

const isOnPlace = (place: RestingPlace) => (at: Vec3): boolean => {
  const [x, y, z] = besideSeat(place, at);
  return Math.abs(y) < 1 && Math.abs(x) < place.half && Math.abs(z) < place.deep;
};

function bedside(bed: RestingPlace, side: 1 | -1): Spot {
  const { edge, twoLanes } = SEATING.lies;
  const { right } = frameOf(bed);
  const along = LYING.hipsFromHead - bed.deep;
  const inward = bed.half - edge.deep;
  const across = (bed.lanes ?? 1) > 1 ? side * bed.half * twoLanes : 0;
  const place: RestingPlace = { ...bed, at: inPlace(bed, [side * inward, 0, along]), faces: scale(right, side), half: edge.half, deep: edge.deep, leans: 0 };
  return { place, along: 0, bedded: { bed, lane: { side, edge: inward, across, along } } };
}

function spotsOn(place: RestingPlace, position: Vec3): readonly Spot[] {
  const [x, , ] = besideSeat(place, position);
  if (place.lanes !== undefined) return [x < 0 ? -1 : 1, x < 0 ? 1 : -1].map((side) => bedside(place, side as 1 | -1));
  const most = reachAlong(place);
  const first = clamp(x, -most, most);
  const others = Array.from({ length: SEATING.tries.most }, (_, nth) => first + (nth % 2 === 0 ? 1 : -1) * Math.ceil((nth + 1) / 2) * SEATING.tries.apart);
  return [first, ...others.filter((along) => Math.abs(along) <= most)].map((along) => ({ place, along }));
}

export function createSeating(places: () => readonly RestingPlace[]): Seating {
  let chosen: Chosen | null = null;
  let isSitting = false;
  let isRising = false;
  let sat = 0;
  let lain = 0;
  let slip: Vec3 = [0, 0, 0];
  let settled: Seated | null = null;
  let laid: Laid | null = null;
  let asked: Asked | null = null;

  const nearestTo = (position: Vec3): RestingPlace | null => {
    let [best, metres]: [RestingPlace | null, number] = [null, SEATING.reach];
    for (const place of places()) {
      if (length(sub(place.at, position)) > Math.hypot(place.half, place.deep) + SEATING.reach + 1) continue;
      const here = metresFrom(place, position);
      if (here < metres) [best, metres] = [place, here];
    }
    return best;
  };

  function* wayTo(spot: Spot, position: Vec3, ground: Ground): Patient<Chosen | null> {
    const seat = seatSize(spot.place);
    const out = (ahead: number): Vec3 => inPlace(spot.place, [spot.along, 0, wayOut(seat) * (wayOut(seat) * standsBy(seat) + ahead)]);
    const isOpen = roomToStand(ground, length(spot.place.at));
    const ways = waysOnFoot(position, length(spot.place.at), ground, isOnPlace(spot.bedded?.bed ?? spot.place));
    for (const share of seat.isLow ? [0] : SEATING.turns.shares) {
      const before = share * SEATING.turns.before;
      if (share > 0 && !isOpen(out(before + SEATING.turns.clear))) continue;
      const way = yield* ways(out(before));
      if (way) return { ...spot, way, before };
    }
    return null;
  }

  function* find(place: RestingPlace, position: Vec3, ground: Ground): Patient<Chosen | null> {
    for (const spot of spotsOn(place, position)) {
      const found = yield* wayTo(spot, position, ground);
      if (found) return found;
    }
    return null;
  }

  const isAskedFrom = (place: RestingPlace, position: Vec3): boolean => asked !== null && isSamePlace(asked.place, place) && length(sub(asked.from, position)) <= SEATING.asksAgainAfter;

  const offered = (position: Vec3, ground: Ground): Chosen | null => {
    const place = nearestTo(position);
    if (!place) return null;
    const isNew = !asked || !isSamePlace(asked.place, place);
    const last = asked && !isNew ? asked : { place, from: position, work: find(place, position, ground), found: null };
    const now = last.work || isAskedFrom(place, position) ? last : { ...last, from: position, work: find(place, position, ground) };
    const step = now.work && furthered(now.work, isNew ? SEEKING.firstTurns : SEEKING.turns);
    asked = step?.done ? { ...now, work: null, found: step.value } : now;
    return asked.found;
  };

  const whole = (): number => (chosen?.bedded ? SEATING.lies.sitsShare * sat + (1 - SEATING.lies.sitsShare) * lain : sat);

  const moveOn = (seat: SeatSize, seconds: number): void => {
    const { lies, sitSeconds, riseSeconds, lowTakes } = SEATING;
    const isLying = chosen?.bedded !== undefined && (isRising ? lain > 0 : sat >= 1);
    if (isLying) lain = clamp(lain + (isRising ? -seconds / lies.rises : seconds / lies.seconds), 0, 1);
    else sat = clamp(sat + ((isRising ? -1 : 1) * seconds) / ((isRising ? riseSeconds : sitSeconds) * (seat.isLow ? lowTakes : 1)), 0, 1);
  };

  return {
    isSeated: () => isSitting,
    share: whole,
    faces: () => (isSitting && !isRising ? (chosen!.bedded?.bed ?? chosen!.place).faces : null),
    inReach: ({ position, forward }, ground) => {
      const found = isSitting ? null : offered(position, ground);
      if (!found) return null;
      const place = found.bedded?.bed ?? found.place;
      const away = sub(place.at, position);
      const facing = dot(away, forward) / Math.max(1e-6, length(away));
      return { does: found.bedded ? 'lie' : 'sit', name: found.bedded ? 'bed' : 'seat', metres: metresFrom(place, position) + SEATING.behind * (1 - facing) };
    },
    settle: (position, ground) => {
      if (isSitting) return;
      offered(position, ground);
      if (asked?.work) asked = { ...asked, work: null, found: hurried(asked.work) };
    },
    choose: (position, ground) => {
      const place = isSitting ? null : nearestTo(position);
      const isFound = place !== null && asked !== null && asked.work === null && isAskedFrom(place, position);
      const found = isFound ? asked!.found : place && hurried(find(place, position, ground));
      if (!found) return false;
      chosen = found;
      return true;
    },
    berth: (walker) => {
      if (!chosen || isSitting) return null;
      const { place, along, way, before } = chosen;
      const seat = seatSize(place);
      const [next, after] = way;
      if (next && after) {
        if (length(sub(next, walker.position)) < SEATING.passesWithin) chosen = { ...chosen, way: way.slice(1) };
        return { spot: normalize(chosen.way[0]!), facing: place.faces, passes: true };
      }
      const [x, , z] = besideSeat(place, walker.position);
      const spot = (across: number, ahead: number): Berth => ({ spot: normalize(inPlace(place, [across, 0, ahead])), facing: place.faces });
      const stands = standsBy(seat);
      if (seat.isLow) return spot(along, stands);
      const { within, until } = SEATING.turns;
      const most = reachAlong(place) + within;
      const isTurned = dot(walker.forward, place.faces) > until && z < stands + before + within && Math.abs(x) < most;
      const isBefore = z > stands + before - within && z < stands + before + within && Math.abs(x - along) < SEATING.turns.beside;
      if (!isTurned) return isBefore ? spot(x, z) : spot(along, stands + before);
      chosen = { ...chosen, along: chosen.bedded ? 0 : clamp(x, -reachAlong(place), reachAlong(place)) };
      return { ...spot(chosen.along, stands), backs: true };
    },
    sit: (walker) => {
      if (!chosen) return;
      [isSitting, isRising, sat, lain, settled, laid] = [true, false, 0, 0, null, null];
      slip = sub(walker.position, inPlace(chosen.place, [chosen.along, 0, standsBy(seatSize(chosen.place))]));
    },
    rise: () => {
      if (!isSitting || isRising) return false;
      isRising = true;
      return true;
    },
    abandon: () => {
      [chosen, isSitting, isRising, sat, lain, asked] = [null, false, false, 0, 0, null];
    },
    rest: (walker, ground, elapsed, seconds) => {
      const { place, along, bedded } = chosen!;
      const seat = seatSize(place);
      moveOn(seat, seconds);
      const stands = standsBy(seat);
      const moved = eased(sat);
      const evened = Math.min(1, sat / SEATING.evensOut);
      if (evened >= 1) slip = [0, 0, 0];
      const seated = add(inPlace(place, [along, 0, stands - (stands - SEATING.walksBack * stands) * moved]), scale(slip, 1 - eased(evened)));
      const isLying = bedded !== undefined && lain > 0;
      const surface = { gives: place.gives, gravity: gravityOf(ground, walker.position), isRising };
      const motion = ledDown(sat, seat);
      settled = stepSettled(settled ?? settledAt(motion), motion, ledDown(1, seat), { ...surface, isRising: isRising && !isLying }, seconds);
      const reclining = ledBack(lain, seat, settled.shown);
      laid = isLying ? stepLaid(laid ?? laidAt(reclining), reclining, surface, isSinking(lain), seconds) : null;
      const stance = laid && bedded ? lyingStance(lain, seat, bedded.lane, elapsed, settled.shown, laid.shown) : sittingStance(sat, seat, elapsed, settled.shown);
      const reached = inTheWorld(reachedPose(stance), isLying ? placedAt(bedded.bed, 0) : placedAt(place, along));
      const turned = eased(lain);
      const position = isLying ? mix(seated, inPlace(bedded.bed, [bedded.lane.across, 0, SEATING.lies.watches - bedded.bed.deep]), turned) : seated;
      const forward = isLying ? normalize(mix(place.faces, bedded.bed.faces, turned)) : place.faces;
      const hasLeft = isRising && sat <= 0;
      if (hasLeft) [chosen, isSitting, isRising, asked] = [null, false, false, null];
      return { ...reached, walker: { ...walker, position, forward, speed: 0, fallSpeed: 0, phase: 0, blocked: false, grounded: true, slope: 0, sideSlope: 0, slide: 0, swim: 0, wading: 0, landing: null }, hasLeft, share: moved, laid: bedded ? -bedded.lane.side * turned : 0, setsDown: isReclined(seat) ? sat : 0 };
    },
  };
}
