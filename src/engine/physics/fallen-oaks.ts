/** @central The fallen oaks as bodies. While the being is near, each one has weight: its two ends and its middle fall, drag over the ground and come to rest on whatever lies under them, a standing trunk stops it, and the stubs of its limbs keep it from rolling. It weighs tonnes, so nothing the being does moves it; it moves the being instead, out of its way and along with it. An oak that lies still, or that nobody is near, costs nothing. */
import { turnToBasis } from '../math/quaternion.ts';
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { endsOf, logTopAt, type Lying, lyingBetween, nearestOnLog } from '../world/woodland/fallen-oak.ts';
import { type Heavy, type HeavyThings, solidKilograms } from './heavy-things.ts';
import type { WalkerState } from './walker.ts';

export const OAK_BODY = { wakesWithin: 16, sleepsBeyond: 24, mostAwake: 4, grip: 0.45, touches: 0.02, bears: 0.15, air: 0.15, still: { speed: 0.05, seconds: 0.6 }, longest: 20, asksEvery: 2, substep: 1 / 90, being: { round: 0.28, tall: 1.7 }, pushes: 3.5, probe: 0.5, perCubicMetre: 700 } as const;

export interface OakGround {
  readonly groundAt: (up: Vec3) => number;
  readonly pullAt: (at: Vec3) => number;
  readonly isBlocked: (up: Vec3) => boolean;
}

export interface OakMotion {
  readonly lying: Lying;
  readonly speeds: readonly [Vec3, Vec3];
  readonly shift: Vec3;
  readonly stillFor: number;
  readonly awakeFor: number;
}

export interface OaksLying<Oak> {
  readonly near: (position: Vec3, metres: number) => readonly Oak[];
  readonly lieOf: (oak: Oak) => Lying;
  readonly lay: (oak: Oak, lying: Lying) => void;
}

export interface FallenOaks {
  readonly step: (position: Vec3, seconds: number) => void;
  readonly topAt: (up: Vec3) => number;
  readonly kept: (walker: WalkerState) => WalkerState;
  readonly awake: () => number;
  readonly heavies: HeavyThings;
}

export const atRest = (lying: Lying): OakMotion => ({ lying, speeds: [[0, 0, 0], [0, 0, 0]], shift: [0, 0, 0], stillFor: 0, awakeFor: 0 });

const isStill = ({ stillFor, awakeFor }: OakMotion): boolean => stillFor > OAK_BODY.still.seconds || awakeFor > OAK_BODY.longest;

function uphillAt({ groundAt }: OakGround, up: Vec3): Vec3 {
  const radius = groundAt(up);
  const axis: Vec3 = Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const east = normalize(tangentPart(axis, up));
  const north = normalize([up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]]);
  const rises = (way: Vec3): number => (groundAt(normalize(add(up, scale(way, OAK_BODY.probe / radius)))) - radius) / OAK_BODY.probe;
  return add(scale(east, rises(east)), scale(north, rises(north)));
}

function draggedOver(speed: Vec3, up: Vec3, ground: OakGround, gravity: number, seconds: number): Vec3 {
  const uphill = uphillAt(ground, up);
  const [steep, flat] = [length(uphill), tangentPart(speed, up)];
  const pulled = add(flat, scale(uphill, (-gravity * seconds) / (1 + steep * steep)));
  const [going, held] = [length(pulled), (OAK_BODY.grip * gravity * seconds) / Math.hypot(1, steep)];
  return going <= held ? [0, 0, 0] : scale(pulled, 1 - held / going);
}

function endMoved(at: Vec3, speed: Vec3, girth: number, ground: OakGround, seconds: number): readonly [Vec3, Vec3] {
  const up = normalize(at);
  const gravity = ground.pullAt(at);
  const falling = scale(add(speed, scale(up, -gravity * seconds)), Math.exp(-OAK_BODY.air * seconds));
  const reached = add(at, scale(falling, seconds));
  const under = normalize(reached);
  const floor = ground.groundAt(under) + girth;
  if (length(reached) > floor + OAK_BODY.touches) return [reached, falling];
  const dragged = draggedOver(falling, under, ground, gravity, seconds);
  const slid = add(at, scale(dragged, seconds));
  const beside = normalize(slid);
  if (ground.isBlocked(beside)) return [scale(up, Math.max(length(at), ground.groundAt(up) + girth)), [0, 0, 0]];
  return [scale(beside, ground.groundAt(beside) + girth), dragged];
}

function heldTogether([from, to]: readonly [Vec3, Vec3], half: number): readonly [Vec3, Vec3] {
  const middle = scale(add(from, to), 0.5);
  const along = scale(normalize(sub(to, from)), half);
  return [sub(middle, along), add(middle, along)];
}

function overHumps([from, to]: readonly [Vec3, Vec3], girth: number, { groundAt }: OakGround): readonly [Vec3, Vec3] {
  const middle = scale(add(from, to), 0.5);
  const up = normalize(middle);
  const lift = Math.max(0, groundAt(up) + girth - length(middle));
  return [add(from, scale(up, lift)), add(to, scale(up, lift))];
}

export function stepOak(before: OakMotion, ground: OakGround, seconds: number): OakMotion {
  const { half, girth } = before.lying;
  const steps = Math.max(1, Math.ceil(seconds / OAK_BODY.substep));
  const h = seconds / steps;
  let [ends, speeds] = [endsOf(before.lying), before.speeds];
  for (let step = 0; step < steps; step++) {
    const moved = ends.map((end, index) => endMoved(end, speeds[index]!, girth, ground, h)) as [readonly [Vec3, Vec3], readonly [Vec3, Vec3]];
    const kept = heldTogether([moved[0][0], moved[1][0]], half);
    speeds = kept.map((end, index) => scale(sub(end, ends[index]!), 1 / h)) as [Vec3, Vec3];
    ends = overHumps(kept, girth, ground);
  }
  const lying = { ...lyingBetween(...ends, girth), half };
  const begun = endsOf(before.lying);
  const isSlow = ends.every((end, index) => length(sub(end, begun[index]!)) < OAK_BODY.still.speed * seconds);
  return { lying, speeds, shift: sub(lying.middle, before.lying.middle), stillFor: isSlow ? before.stillFor + seconds : 0, awakeFor: before.awakeFor + seconds };
}

function carried(position: Vec3, shift: Vec3, lying: Lying): Vec3 {
  const up = normalize(add(position, shift));
  return scale(up, Math.max(logTopAt(lying, up), length(add(position, shift))));
}

export function pushedByOak(walker: WalkerState, { lying, speeds, shift }: OakMotion, groundAt: OakGround['groundAt']): WalkerState {
  const up = normalize(walker.position);
  const { at, share, aside } = nearestOnLog(lying, walker.position);
  const feet = length(walker.position);
  const [bottom, top] = [length(at) - lying.girth, length(at) + lying.girth];
  const isAboard = walker.grounded && aside < lying.girth && Math.abs(feet - logTopAt(lying, up)) < OAK_BODY.bears + length(shift);
  if (isAboard) return { ...walker, position: carried(walker.position, shift, lying) };
  const speed = add(scale(speeds[0], (1 - share / lying.half) / 2), scale(speeds[1], (1 + share / lying.half) / 2));
  const [reach, drift] = [lying.girth + OAK_BODY.being.round, tangentPart(speed, up)];
  const comesAt = tangentPart(sub(walker.position, at), up);
  const isStruck = length(drift) > OAK_BODY.still.speed && aside < reach && feet < top - lying.girth / 2 && feet + OAK_BODY.being.tall > bottom;
  if (!isStruck) return walker;
  const out = aside > 1e-3 ? scale(comesAt, 1 / aside) : normalize(drift);
  const way = dot(out, drift) < 0 ? normalize(drift) : out;
  const beside = normalize(add(walker.position, scale(way, Math.min(reach - aside, OAK_BODY.pushes))));
  return { ...walker, position: scale(beside, walker.grounded ? groundAt(beside) : feet) };
}

export function heavyOak({ lying: { middle, along, half, girth }, speeds: [from, to] }: OakMotion): Heavy {
  const right = normalize(cross(normalize(middle), along));
  const box: Vec3 = [girth, girth, half];
  return {
    at: middle,
    turn: turnToBasis(right, cross(along, right), along),
    half: box,
    velocity: scale(add(from, to), 0.5),
    spin: scale(cross(along, sub(to, from)), 1 / (2 * half)),
    kilograms: solidKilograms(box, OAK_BODY.perCubicMetre),
  };
}

export function createFallenOaks<Oak extends object>(oaks: OaksLying<Oak>, ground: OakGround): FallenOaks {
  const moving = new Map<Oak, OakMotion>();
  const settled = new WeakSet<Oak>();
  let around: readonly Oak[] = [];
  let asked: Vec3 | undefined;
  const metresTo = (oak: Oak, position: Vec3): number => length(sub(oaks.lieOf(oak).middle, position));

  const lookRound = (position: Vec3): void => {
    if (asked && length(sub(asked, position)) < OAK_BODY.asksEvery) return;
    around = oaks.near(position, OAK_BODY.sleepsBeyond);
    asked = around.length > 0 ? position : undefined;
  };

  return {
    step: (position, seconds) => {
      lookRound(position);
      around.filter((oak) => !settled.has(oak) && !moving.has(oak) && metresTo(oak, position) < OAK_BODY.wakesWithin).slice(0, Math.max(0, OAK_BODY.mostAwake - moving.size)).forEach((oak) => moving.set(oak, atRest(oaks.lieOf(oak))));
      [...moving].forEach(([oak, before]) => {
        const after = stepOak(before, ground, seconds);
        oaks.lay(oak, after.lying);
        if (isStill(after)) settled.add(oak);
        if (isStill(after) || metresTo(oak, position) > OAK_BODY.sleepsBeyond) moving.delete(oak);
        else moving.set(oak, after);
      });
    },
    topAt: (up) => around.reduce((most, oak) => Math.max(most, logTopAt(oaks.lieOf(oak), up)), Number.NEGATIVE_INFINITY),
    kept: (walker) => [...moving.values()].reduce((pushed, oak) => pushedByOak(pushed, oak, ground.groundAt), walker),
    heavies: () => [...moving.values()].map(heavyOak),
    awake: () => moving.size,
  };
}
