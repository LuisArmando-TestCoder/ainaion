/** @central How the medusas of the caves open the way before whoever walks there. The way is where the walker will be within `foresees` seconds, as it moves now, and it is as wide as the walker and the bell together. It opens softly from far ahead and closes again behind, past the eyes that follow the walker. A medusa that hangs in it picks the nearest free place, on either side of the way or above the head, and glides there like a soft spring, so it is gone before the walker comes and is never pushed; once the way is free it drifts back slowly. It never crosses the spot where the walker is, but goes round it. It goes only where no rock and no other medusa is in between. */
import { smoothstep } from '../../math/smoothstep.ts';
import { add, distanceBetween, length, scale, sub, type Vec3 } from '../../math/vec3.ts';

export const MEDUSA_PARTING = {
  foresees: 2.6,
  farthestAhead: 9,
  opensOver: 3,
  staysOpenBehind: 4.6,
  closesOver: 2.6,
  walkerWide: 0.95,
  walkerTall: 2,
  bellWide: 0.5,
  hangs: 1.25,
  domes: 0.3,
  fadesAbove: [0.2, 1.1],
  metBelow: 5,
  steepest: 0.5,
  farthestAside: 3,
  rounds: 1.25,
  costs: { away: 0.5, crowded: 2 },
  leaves: { spring: 9, damping: 6 },
  returns: { spring: 1.2, damping: 2.2 },
  fastest: 2.6,
  headingSettles: 0.25,
  slowest: 0.15,
  leaps: 3,
} as const;

const P = MEDUSA_PARTING;
const STILL: Vec3 = [0, 0, 0];
const SAMPLES_ON_THE_WAY = [1 / 3, 2 / 3, 1] as const;
const ROUND = Array.from({ length: 6 }, (_, turn) => (turn / 6) * 2 * Math.PI);

export interface WalkersWay {
  readonly from: Vec3;
  readonly velocity: Vec3;
  readonly heading: readonly [x: number, z: number];
}

export interface Parting {
  readonly aside: Vec3;
  readonly velocity: Vec3;
}

export interface Hanging {
  readonly at: Vec3;
  readonly size: number;
  readonly crowding: (place: Vec3) => number;
}

export type IsOpen = (at: Vec3) => boolean;

export const UNPARTED: Parting = { aside: STILL, velocity: STILL };

export function wayAfter(was: WalkersWay | undefined, from: Vec3, seconds: number): WalkersWay {
  if (!was || seconds <= 0 || distanceBetween(was.from, from) > P.leaps) return { from, velocity: STILL, heading: was?.heading ?? [0, 1] };
  const moved = scale(sub(from, was.from), 1 / seconds);
  const velocity = add(was.velocity, scale(sub(moved, was.velocity), 1 - Math.exp(-seconds / P.headingSettles)));
  const pace = Math.hypot(velocity[0], velocity[2]);
  return { from, velocity, heading: pace > P.slowest ? [velocity[0] / pace, velocity[2] / pace] : was.heading };
}

const clearFor = (size: number): number => P.walkerWide + P.bellWide * size;

const gapOver = (above: number, size: number): number => Math.max(above - P.hangs * size - P.walkerTall, -above - P.domes * size);

interface InTheWay {
  readonly beside: number;
  readonly half: number;
  readonly rise: number;
}

function inTheWay({ from, velocity, heading: [x, z] }: WalkersWay, { at, size }: Hanging): InTheWay | undefined {
  const start = sub(at, from);
  const along = start[0] * x + start[2] * z;
  const beside = start[0] * z - start[2] * x;
  const pace = Math.hypot(velocity[0], velocity[2]);
  const ahead = Math.min(P.farthestAhead, pace * P.foresees);
  const opened = along < 0 ? smoothstep(-P.staysOpenBehind - P.closesOver, -P.staysOpenBehind, along) : 1 - smoothstep(ahead, ahead + P.opensOver, along);
  const climb = Math.max(-P.steepest, Math.min(P.steepest, velocity[1] / Math.max(pace, 1)));
  const above = start[1] - climb * Math.max(0, Math.min(ahead, along));
  const gap = gapOver(above, size);
  const share = opened * (1 - smoothstep(P.fadesAbove[0], P.fadesAbove[1], gap));
  const half = clearFor(size) * share;
  return Math.abs(beside) < half ? { beside, half, rise: (P.fadesAbove[1] - gap) * share } : undefined;
}

const isRoomAt = (isOpen: IsOpen, [x, y, z]: Vec3, size: number): boolean =>
  ROUND.every((turn) => isOpen([x + Math.cos(turn) * P.bellWide * size, y, z + Math.sin(turn) * P.bellWide * size])) && isOpen([x, y + P.domes * size, z]);

const isReached = (isOpen: IsOpen, from: Vec3, to: Vec3, size: number): boolean =>
  SAMPLES_ON_THE_WAY.every((share) => isRoomAt(isOpen, add(from, scale(sub(to, from), share)), size));

function placeAside(now: Vec3, way: WalkersWay, hanging: Hanging, isOpen: IsOpen): Vec3 {
  const met = inTheWay(way, hanging);
  if (!met) return STILL;
  const { at, size } = hanging;
  const [x, z] = way.heading;
  const beside = (side: number): Vec3 => [z * (side * met.half - met.beside), 0, -x * (side * met.half - met.beside)];
  const costOf = (aside: Vec3): number => distanceBetween(aside, now) + P.costs.away * length(aside) + P.costs.crowded * hanging.crowding(add(at, aside));
  const free = [beside(1), beside(-1), [0, met.rise, 0] as const]
    .filter((aside) => length(aside) <= P.farthestAside)
    .map((aside) => ({ aside, cost: costOf(aside) }))
    .toSorted((one, other) => one.cost - other.cost)
    .find(({ aside }) => isReached(isOpen, add(at, now), add(at, aside), size));
  return free?.aside ?? now;
}

function roundTheWalker(now: Vec3, wanted: Vec3, { from: walker, heading: [x, z] }: WalkersWay, { at, size }: Hanging, isOpen: IsOpen): Vec3 {
  const start = sub(add(at, now), walker);
  const line = sub(wanted, now);
  const long = line[0] ** 2 + line[2] ** 2;
  const share = Math.min(1, Math.max(0, -(start[0] * line[0] + start[2] * line[2]) / Math.max(long, 1e-9)));
  const [passX, passZ] = [start[0] + line[0] * share, start[2] + line[2] * share];
  const metres = Math.hypot(passX, passZ);
  const clear = clearFor(size);
  if (share === 0 || share === 1 || metres >= clear || gapOver(start[1], size) > P.fadesAbove[0]) return wanted;
  const [outX, outZ] = metres > 1e-3 ? [passX / metres, passZ / metres] : [z, -x];
  const corner: Vec3 = [walker[0] + outX * clear * P.rounds, at[1] + now[1], walker[2] + outZ * clear * P.rounds];
  return isReached(isOpen, add(at, now), corner, size) ? sub(corner, at) : now;
}

export function parted({ aside, velocity }: Parting, way: WalkersWay | undefined, hanging: Hanging, isOpen: IsOpen, seconds: number): Parting {
  const free = way ? placeAside(aside, way, hanging, isOpen) : STILL;
  const wanted = way ? roundTheWalker(aside, free, way, hanging, isOpen) : STILL;
  const { spring, damping } = free === STILL ? P.returns : P.leaves;
  const pull = sub(wanted, aside);
  const quicker = add(velocity, scale(sub(scale(pull, spring), scale(velocity, damping)), seconds));
  const slowed = scale(quicker, Math.min(1, P.fastest / Math.max(length(quicker), 1e-9)));
  return { aside: add(aside, scale(slowed, seconds)), velocity: slowed };
}
