/** @central The medusas that visit the great temple by day, as monks do. By the clock of the hall they come down over the court from both sides of the pink tree, go in by the main door in two files, gather over the cushions at `gathers`, have settled by `settled`, and at `leaves` the last to come is the first to go, out by the same door. One cushion stays free for whoever else wants to sit. Where each one is follows from the clock alone, so the hour may be dragged anywhere: a slow drag moves them along their way, and after a leap they fade out where they were and come up where the hour wants them. They lean, trail and beat as the medusas of the night do, and slip aside for whoever walks there (medusa-yielding.ts). `tests/medusa-visit.test.ts` holds every body clear of the whole temple and of the others through all of the visit. A way is given in hall space (shrine.ts), and `sways` says how many metres it may stray there. */
import { smoothstep } from '../math/smoothstep.ts';
import { add, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Restore } from '../math/restore.ts';
import { liftAt, type Medusa, MEDUSA_KINDS, type MedusaPose } from './medusa.ts';
import { MEDUSA_DANCE, MEDUSA_FLOCKS, MEDUSA_SHOAL } from './medusa-shoal.ts';
import { fromShrine, inShrine, SHRINE, type Shrine } from './shrine.ts';
import { type FloorSpot, MEDUSA_YIELDING, UNMOVED, yielded, type Yielding } from './medusa-yielding.ts';
import { DAY_SECONDS, localClock } from './sky.ts';

export const MEDUSA_VISIT = {
  gathers: 15 + 17 / 60,
  settled: 15 + 22 / 60,
  leaves: 17,
  pace: 1.35,
  startsIn: 2.5,
  stopsIn: 5,
  apart: 0.95,
  appearsIn: 5,
  freeCushion: [2.6, 1.3],
  way: [
    { front: 38, height: 9, side: 17.5, sways: 0.5 },
    { front: 30, height: 6.2, side: 15.5, sways: 0.5 },
    { front: 23.5, height: 4.2, side: 9, sways: 0.35 },
    { front: 18, height: 2.95, side: 2.6, sways: 0.15 },
    { front: 14, height: 2.7, side: 0.75, sways: 0.06 },
    { front: 8.4, height: 2.7, side: 0.72, sways: 0.06 },
  ],
  seat: { aisle: 0.72, turnsBefore: 1.5, above: 0.26, hovers: 0.55, sways: 0.07, risesIn: 2.5 },
  leansAfter: 1.2,
  leansAside: 0.5,
  bendsOver: 0.4,
  spins: 0.1,
  leap: { quickest: 8, fadesIn: 0.4 },
} as const;

const V = MEDUSA_VISIT;
const HOUR = DAY_SECONDS / 24;
const LOOKUP_METRES = 0.1;
const SPLINE_STEPS = 60;
const settlesIn = (V.settled - V.gathers) * HOUR;
const staysFor = (V.leaves - V.gathers) * HOUR;

interface Spot {
  readonly at: Vec3;
  readonly sways: number;
}

interface Visitor {
  readonly medusa: Medusa;
  readonly own: number;
  readonly way: readonly Spot[];
  readonly metres: number;
  readonly arrives: number;
  readonly sets: number;
}

export interface MedusaVisit {
  readonly medusas: readonly Medusa[];
  readonly step: (walker: Vec3, seconds: number) => void;
  readonly poses: (blend: number) => readonly MedusaPose[];
  readonly keep: () => Restore;
}

const cushionsTaken = SHRINE.cushions.hall
  .filter(([front, side]) => front !== V.freeCushion[0] || side !== V.freeCushion[1])
  .toSorted(([frontA, sideA], [frontB, sideB]) => frontA - frontB || Math.abs(sideB) - Math.abs(sideA) || sideA - sideB);

const onCurve = ([a, b, c, d]: readonly [number, number, number, number], t: number): number => 0.5 * (2 * b + t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))));

function curveThrough(spots: readonly Spot[]): readonly Spot[] {
  const spotAt = (index: number): Spot => spots[Math.min(spots.length - 1, Math.max(0, index))]!;
  const fine = spots.slice(1).flatMap((_, leg) =>
    Array.from({ length: SPLINE_STEPS }, (_, step): Spot => {
      const around = [leg - 1, leg, leg + 1, leg + 2].map(spotAt) as [Spot, Spot, Spot, Spot];
      const along = (pick: (spot: Spot) => number): number => onCurve(around.map(pick) as [number, number, number, number], step / SPLINE_STEPS);
      return { at: [along(({ at }) => at[0]), along(({ at }) => at[1]), along(({ at }) => at[2])], sways: along(({ sways }) => sways) };
    }),
  );
  return [...fine, spots.at(-1)!];
}

function evenlySpaced(spots: readonly Spot[]): readonly Spot[] {
  const even: Spot[] = [spots[0]!];
  let left = LOOKUP_METRES;
  spots.slice(1).forEach((to, index) => {
    const from = spots[index]!;
    const metres = length(sub(to.at, from.at));
    let gone = 0;
    while (metres - gone >= left) {
      gone += left;
      left = LOOKUP_METRES;
      even.push(mixedSpot(from, to, gone / metres));
    }
    left -= metres - gone;
  });
  return [...even, spots.at(-1)!];
}

const mixedSpot = (a: Spot, b: Spot, share: number): Spot => ({ at: mix(a.at, b.at, share), sways: a.sways + (b.sways - a.sways) * share });

export function hangsBelow({ kind, radius }: Medusa): number {
  const { armsLong, threadsLong } = MEDUSA_KINDS[kind];
  return radius * Math.max(armsLong, threadsLong);
}

function visitorFor([front, side]: readonly [number, number], order: number): Visitor {
  const { seat } = V;
  const flock = MEDUSA_FLOCKS[order % MEDUSA_FLOCKS.length]!;
  const medusa = flock[order % flock.length]!;
  const hand = Math.sign(side);
  const seated = SHRINE.cushion.tall + seat.above + hangsBelow(medusa);
  const hovers = seated + seat.hovers;
  const way = evenlySpaced(curveThrough([
    ...V.way.map((spot): Spot => ({ at: [spot.front, spot.height, hand * spot.side], sways: spot.sways })),
    { at: [front + seat.turnsBefore, hovers, hand * seat.aisle], sways: seat.sways },
    { at: [front, hovers, side], sways: seat.sways },
  ]));
  const last = cushionsTaken.length - 1;
  return { medusa, own: (order * 0.618034 + 0.2) % 1, way, metres: (way.length - 1) * LOOKUP_METRES, arrives: (order - last) * V.apart, sets: staysFor + V.seat.risesIn + (last - order) * V.apart };
}

export const templeVisitors: readonly Visitor[] = cushionsTaken.map(visitorFor);

const arrivingTakes = ({ metres }: Visitor): number => metres / V.pace + V.stopsIn / 2;
const leavingTakes = ({ metres }: Visitor): number => metres / V.pace + V.startsIn / 2;

function metresFromSeat(seconds: number, gentle: number): number {
  const away = Math.max(0, seconds);
  return away < gentle ? (V.pace * away * away) / (2 * gentle) : V.pace * (away - gentle / 2);
}

export const visitFrom = Math.min(...templeVisitors.map((visitor) => visitor.arrives - arrivingTakes(visitor)));
export const visitTo = Math.max(...templeVisitors.map((visitor) => visitor.sets + leavingTakes(visitor)));

export function shareShown(visitor: Visitor, now: number): number {
  const came = now - visitor.arrives + arrivingTakes(visitor);
  const stays = visitor.sets + leavingTakes(visitor) - now;
  return smoothstep(0, V.appearsIn, came) * smoothstep(0, V.appearsIn, stays);
}

function spotAt({ way, metres }: Visitor, along: number): Spot {
  const place = Math.min(way.length - 1, Math.max(0, (along / metres) * (way.length - 1)));
  const index = Math.min(way.length - 2, Math.floor(place));
  return mixedSpot(way[index]!, way[index + 1]!, place - index);
}

function placeIn(visitor: Visitor, now: number, life: number): Vec3 {
  const { metres, arrives, sets, own } = visitor;
  const along = metres - metresFromSeat(arrives - now, V.stopsIn) - metresFromSeat(now - sets, V.startsIn);
  const { at: [front, height, side], sways } = spotAt(visitor, along);
  const sits = smoothstep(0, settlesIn, now) * (1 - smoothstep(sets - V.seat.risesIn, sets, now));
  const drift = (rate: number, turn: number): number => sways * Math.sin(life * rate + (own + turn) * 2 * Math.PI);
  return [front + drift(0.53, 0), height - V.seat.hovers * sits + 0.5 * drift(0.71, 0.3), side + drift(0.41, 0.6)];
}

export interface VisitorBody {
  readonly at: Vec3;
  readonly axis: Vec3;
  readonly bend: Vec3;
}

function axisIn(visitor: Visitor, now: number, life: number): Vec3 {
  const { leansPerPace, mostLean } = MEDUSA_DANCE;
  const [x, , z] = scale(sub(placeIn(visitor, now, life), placeIn(visitor, now - V.leansAfter, life - V.leansAfter)), 1 / V.leansAfter);
  const pace = Math.sqrt(x * x + z * z);
  const lean = mostLean * Math.tanh((pace * leansPerPace) / mostLean);
  const across = Math.sin(lean) / Math.max(pace, 1e-6);
  return [x * across, Math.cos(lean), z * across];
}

export function bodyInHall(visitor: Visitor, now: number, life: number): VisitorBody {
  const { bendSeconds, mostBend, sways } = MEDUSA_DANCE;
  const axis = axisIn(visitor, now, life);
  const turning = scale(sub(axis, axisIn(visitor, now - V.bendsOver, life - V.bendsOver)), bendSeconds / V.bendsOver);
  const swaying: Vec3 = [sways * Math.sin(life * 0.43 + visitor.own * 50), 0, sways * Math.sin(life * 0.31 + visitor.own * 50)];
  const bend = tangentPart(add(turning, swaying), axis);
  return { at: placeIn(visitor, now, life), axis, bend: scale(bend, Math.min(1, mostBend / Math.max(length(bend), 1e-9))) };
}

const onFloor = ([front, , side]: Vec3): FloorSpot => [front, side];

function mayMeet(visitor: Visitor, now: number, life: number, walkerHeight: number): boolean {
  const height = placeIn(visitor, now, life)[1];
  const isOverhead = height - hangsBelow(visitor.medusa) > walkerHeight + MEDUSA_DANCE.walker.tall;
  return !isOverhead && walkerHeight < height + visitor.medusa.radius;
}

const sinceGathering = (shrine: Shrine, sunSeconds: number): number => {
  const hours = localClock(shrine.up, sunSeconds).hour - V.gathers;
  return (hours - 24 * Math.round((hours - (staysFor / HOUR) / 2) / 24)) * HOUR;
};

const NOBODY: MedusaVisit = { medusas: [], step: () => undefined, poses: () => [], keep: () => () => undefined };

export function createMedusaVisit(shrine: Shrine | undefined, sunSecondsAt: (seconds: number) => number, seconds: number): MedusaVisit {
  if (!shrine) return NOBODY;
  const clockAt = (life: number): number => sinceGathering(shrine, sunSecondsAt(life));
  const turned = ([front, height, side]: Vec3): Vec3 => add(scale(shrine.front, front), add(scale(shrine.up, height), scale(shrine.side, side)));
  const posed = (now: number, life: number, faded: number, yieldings: readonly Yielding[]): readonly MedusaPose[] =>
    templeVisitors.map((visitor, index) => {
      const { medusa, own } = visitor;
      const body = bodyInHall(visitor, now, life);
      const { aside, velocity } = yieldings[index]!;
      const axis = turned(normalize(add(body.axis, scale([velocity[0], 0, velocity[1]], MEDUSA_DANCE.leansPerPace * V.leansAside))));
      const side = normalize(tangentPart(rotateAround(shrine.front, shrine.up, own * 2 * Math.PI + life * V.spins * (own < 0.5 ? -1 : 1)), axis));
      return { at: fromShrine(shrine, add(body.at, [aside[0], 0, aside[1]])), axis, side, bend: turned(body.bend), beat: life / medusa.beatSeconds + medusa.startsAt, presence: faded * shareShown(visitor, now) };
    });
  const isAnyoneThere = (now: number): boolean => now > visitFrom && now < visitTo;
  const farthestMove = (from: number, to: number, life: number): number => (isAnyoneThere(from) || isAnyoneThere(to) ? Math.max(...templeVisitors.map((visitor) => length(sub(placeIn(visitor, to, life), placeIn(visitor, from, life))))) : 0);

  let last = seconds;
  let now = clockAt(seconds);
  let faded = 1;
  let yieldings: readonly Yielding[] = templeVisitors.map(() => UNMOVED);
  let walked: Vec3 | undefined;
  let shown = posed(now, last, faded, yieldings);
  let before = shown;

  const lay = (life: number): void => {
    [last, now, faded, yieldings, walked] = [life, clockAt(life), 1, yieldings.map(() => UNMOVED), undefined];
    shown = posed(now, last, faded, yieldings);
    before = shown;
  };
  const follow = (wanted: number, passed: number): void => {
    const fades = passed / V.leap.fadesIn;
    if (farthestMove(now + passed, wanted, last) <= V.leap.quickest * passed) {
      [now, faded] = [wanted, Math.min(1, faded + fades)];
      return;
    }
    if (faded > 0 && isAnyoneThere(now)) {
      [now, faded] = [now + passed, Math.max(0, faded - fades)];
      return;
    }
    [now, faded] = [wanted, 0];
  };

  const giveWay = (walker: Vec3, passed: number): void => {
    const pace = scale(sub(walker, walked ?? walker), 1 / passed);
    const strides = Math.min(MEDUSA_YIELDING.foresees, 1 / Math.max(length(pace), 1e-6));
    const passer = { from: onFloor(walker), to: onFloor(add(walker, scale(pace, strides))) };
    walked = walker;
    const isThere = templeVisitors.map((visitor) => shareShown(visitor, now) > 0);
    const places = templeVisitors.map((visitor, index): FloorSpot => {
      const [front, , side] = placeIn(visitor, now, last);
      const { aside } = yieldings[index]!;
      return [front + aside[0], side + aside[1]];
    });
    yieldings = templeVisitors.map((visitor, index) => {
      if (!isThere[index]) return UNMOVED;
      const { at, axis } = bodyInHall(visitor, now, last);
      const yielder = { base: onFloor(at), tail: onFloor(scale(axis, -hangsBelow(visitor.medusa))), onward: onFloor(sub(placeIn(visitor, now + MEDUSA_YIELDING.looksOnward, last), placeIn(visitor, now, last))), others: places.filter((_, other) => other !== index && isThere[other]) };
      return yielded(yieldings[index]!, yielder, mayMeet(visitor, now, last, walker[1]) ? passer : undefined, passed);
    });
  };

  return {
    medusas: templeVisitors.map(({ medusa }) => medusa),
    step: (walker, life) => {
      const passed = life - last;
      if (passed < 0 || passed > MEDUSA_SHOAL.leapSeconds) return lay(life);
      if (passed === 0) return;
      const wasFaded = faded;
      follow(clockAt(life), passed);
      last = life;
      giveWay(inShrine(shrine, walker), passed);
      const next = posed(now, last, faded, yieldings);
      before = wasFaded === 0 ? next : shown;
      shown = next;
    },
    poses: (blend) =>
      shown.map((pose, index) => {
        const was = before[index]!;
        const axis = normalize(mix(was.axis, pose.axis, blend));
        const beat = was.beat + (pose.beat - was.beat) * blend;
        return {
          at: add(mix(was.at, pose.at, blend), scale(axis, templeVisitors[index]!.medusa.radius * liftAt(beat))),
          axis,
          side: normalize(tangentPart(mix(was.side, pose.side, blend), axis)),
          bend: mix(was.bend, pose.bend, blend),
          beat,
          presence: was.presence! + (pose.presence! - was.presence!) * blend,
        };
      }),
    keep: () => {
      const kept = { last, now, faded, yieldings };
      return () => {
        ({ last, now, faded, yieldings } = kept);
        before = shown;
        shown = posed(now, last, faded, yieldings);
      };
    },
  };
}
