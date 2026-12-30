/** @central The fallen oaks as bodies. While the being is near, each one is a body of the shared rigid world: it falls, slides, turns and comes to rest as its weight and the ground make it, a standing trunk or another oak stops it, and the stubs of its limbs keep it from rolling, which is why it is felt as a square beam. It weighs tonnes, so nothing the being does moves it; it moves the being instead, out of its way and along with it. For a limp body an oak is a body and no longer a height of the ground. An oak that lies still sleeps, and one that nobody is near costs nothing. */
import { NO_TURN, turnToBasis } from '../math/quaternion.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { logTopAt, type Lying, nearestOnLog } from '../world/woodland/fallen-oak.ts';
import { type Heavy, heavyOf, solidKilograms } from './heavy-things.ts';
import { createLedBodies, type LedThing } from './led-bodies.ts';
import { type BodyId, type BodyPlan, box, capsule, type RigidMotion } from './rigid/index.ts';
import { type Company, createRigidBodies, MATTERS, type RigidLayer } from './rigid-bodies.ts';
import { landOfFloor } from './rigid-land.ts';
import type { WalkerState } from './walker.ts';

export const OAK_BODY = { wakesWithin: 16, sleepsBeyond: 24, mostAwake: 4, bears: 0.15, drag: { through: 0.02, turning: 0.4, touching: 0.6 }, still: { speed: 0.05, metres: 0.01 }, asksEvery: 2, being: { round: 0.28, tall: 1.7 }, pushes: 3.5, perCubicMetre: 700, trunks: { deep: 1, tall: 6 } } as const;

export interface Trunk {
  readonly foot: Vec3;
  readonly radius: number;
}

export interface OakGround {
  readonly groundAt: (up: Vec3) => number;
  readonly trunksNear: (position: Vec3, metres: number) => readonly Trunk[];
}

export interface OakMotion {
  readonly lying: Lying;
  readonly velocity: Vec3;
  readonly spin: Vec3;
  readonly shift: Vec3;
}

export interface OaksLying<Oak> {
  readonly near: (position: Vec3, metres: number) => readonly Oak[];
  readonly lieOf: (oak: Oak) => Lying;
  readonly lay: (oak: Oak, lying: Lying) => void;
}

export interface FallenOaks extends Company {
  readonly topAt: (up: Vec3) => number;
  readonly kept: (walker: WalkerState) => WalkerState;
  readonly awake: () => number;
}

const STILL: Vec3 = [0, 0, 0];
const boxOf = ({ half, girth }: Lying): Vec3 => [girth, girth, half];
const ALONG: Vec3 = [0, 0, 1];

function turnOf({ middle, along }: Lying): RigidMotion['turn'] {
  const right = normalize(cross(normalize(middle), along));
  return turnToBasis(right, cross(along, right), along);
}

export const oakPlan = (lying: Lying, groundAt: OakGround['groundAt']): BodyPlan<RigidLayer> => ({
  motion: 'dynamic',
  layer: 'bulk',
  matter: MATTERS.bark,
  parts: [box(boxOf(lying))],
  kilograms: solidKilograms(boxOf(lying), OAK_BODY.perCubicMetre),
  drag: OAK_BODY.drag,
  land: landOfFloor((at) => groundAt(normalize(at))),
  at: lying.middle,
  turn: turnOf(lying),
});

const trunkThing = (trunk: Trunk): LedThing => {
  const { foot, radius } = trunk;
  const up = normalize(foot);
  const { deep, tall } = OAK_BODY.trunks;
  return { key: trunk.foot, layer: 'built', matter: MATTERS.bark, parts: [capsule(scale(up, -deep), scale(up, tall), radius)], at: foot, turn: NO_TURN };
};

function carried(position: Vec3, shift: Vec3, lying: Lying): Vec3 {
  const up = normalize(add(position, shift));
  return scale(up, Math.max(logTopAt(lying, up), length(add(position, shift))));
}

export function pushedByOak(walker: WalkerState, { lying, velocity, spin, shift }: OakMotion, groundAt: OakGround['groundAt']): WalkerState {
  const up = normalize(walker.position);
  const { at, share, aside } = nearestOnLog(lying, walker.position);
  const feet = length(walker.position);
  const [bottom, top] = [length(at) - lying.girth, length(at) + lying.girth];
  const isAboard = walker.grounded && aside < lying.girth && Math.abs(feet - logTopAt(lying, up)) < OAK_BODY.bears + length(shift);
  if (isAboard) return { ...walker, position: carried(walker.position, shift, lying) };
  const speed = add(velocity, cross(spin, scale(lying.along, share)));
  const [reach, drift] = [lying.girth + OAK_BODY.being.round, tangentPart(speed, up)];
  const comesAt = tangentPart(sub(walker.position, at), up);
  const isStruck = length(drift) > OAK_BODY.still.speed && aside < reach && feet < top - lying.girth / 2 && feet + OAK_BODY.being.tall > bottom;
  if (!isStruck) return walker;
  const out = aside > 1e-3 ? scale(comesAt, 1 / aside) : normalize(drift);
  const way = dot(out, drift) < 0 ? normalize(drift) : out;
  const beside = normalize(add(walker.position, scale(way, Math.min(reach - aside, OAK_BODY.pushes))));
  return { ...walker, position: scale(beside, walker.grounded ? groundAt(beside) : feet) };
}

export function createFallenOaks<Oak extends object>(oaks: OaksLying<Oak>, { groundAt, trunksNear }: OakGround): FallenOaks {
  const bodies = new Map<Oak, BodyId>();
  const moving = new Map<Oak, OakMotion>();
  const trunks = createLedBodies();
  let rigid = createRigidBodies();
  let around: readonly Oak[] = [];
  let standing: readonly LedThing[] = [];
  let asked: Vec3 | undefined;
  let isLimp = false;
  const metresTo = (oak: Oak, position: Vec3): number => distanceBetween(oaks.lieOf(oak).middle, position);

  const lookRound = (position: Vec3): void => {
    if (asked && distanceBetween(asked, position) < OAK_BODY.asksEvery) return;
    around = oaks.near(position, OAK_BODY.sleepsBeyond).filter((oak) => metresTo(oak, position) < OAK_BODY.sleepsBeyond);
    standing = around.length > 0 ? trunksNear(position, OAK_BODY.sleepsBeyond).map(trunkThing) : [];
    asked = around.length > 0 ? position : undefined;
  };
  const embody = (oak: Oak): void => {
    const lying = oaks.lieOf(oak);
    bodies.set(oak, rigid.add(oakPlan(lying, groundAt)));
    moving.set(oak, { lying, velocity: STILL, spin: STILL, shift: STILL });
  };
  const letGo = (oak: Oak, body: BodyId): void => {
    rigid.remove(body);
    bodies.delete(oak);
    moving.delete(oak);
  };
  const read = (oak: Oak, body: BodyId): void => {
    const { at, turn, velocity, spin } = rigid.motion(body);
    const before = oaks.lieOf(oak);
    const lying = { ...before, middle: at, along: rotateByQuaternion(turn, ALONG) };
    const shift = sub(at, moving.get(oak)?.lying.middle ?? at);
    moving.set(oak, { lying, velocity, spin, shift });
    if (distanceBetween(before.middle, at) + distanceBetween(before.along, lying.along) * before.half > OAK_BODY.still.metres) oaks.lay(oak, lying);
  };

  return {
    enter: (shared) => (rigid = shared),
    act: (being, seconds) => {
      isLimp = being.isLimp;
      lookRound(being.at);
      [...bodies].filter(([oak]) => metresTo(oak, being.at) > OAK_BODY.sleepsBeyond).forEach(([oak, body]) => letGo(oak, body));
      around.filter((oak) => !bodies.has(oak) && metresTo(oak, being.at) < OAK_BODY.wakesWithin).slice(0, Math.max(0, OAK_BODY.mostAwake - moving.size)).forEach(embody);
      trunks.lead(rigid, moving.size > 0 ? standing : [], seconds);
    },
    follow: () => {
      bodies.forEach((body, oak) => {
        if (rigid.isAsleep(body)) moving.delete(oak);
        else read(oak, body);
      });
    },
    topAt: (up) => around.reduce((most, oak) => (isLimp && bodies.has(oak) ? most : Math.max(most, logTopAt(oaks.lieOf(oak), up))), Number.NEGATIVE_INFINITY),
    kept: (walker) => [...moving.values()].reduce((pushed, oak) => pushedByOak(pushed, oak, groundAt), walker),
    heavies: () => [...bodies].filter(([oak]) => moving.has(oak)).map(([oak, body]): Heavy => heavyOf(rigid.motion(body), boxOf(oaks.lieOf(oak)), solidKilograms(boxOf(oaks.lieOf(oak)), OAK_BODY.perCubicMetre))),
    awake: () => moving.size,
  };
}
