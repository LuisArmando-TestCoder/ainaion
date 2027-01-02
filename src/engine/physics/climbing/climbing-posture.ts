/** @central The body that climbs, posed by what it holds. One number, `upright`, runs from 0, flat against a wall with toes and fingers in the hide, over a scramble on all fours, to 1, walking on a back with free hands. The slope decides it, so there is one way of moving and no switch between two. */
import { LIMB, REST_POSE, type Side, sideSign, SIDES } from '../../body/anatomy.ts';
import { HAND_SHAPES } from '../../body/hands.ts';
import { type FootGoal, type HandGoal, type HandPlan, type Reached, reachedPose } from '../../anim/reaching.ts';
import { rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { undone } from '../../math/quaternion.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { add, dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { inTheWorld } from '../boating.ts';
import { type Placed, placedInside } from '../rowboat.ts';
import { type BodyHang, rolledBy } from './body-hang.ts';
import type { HeldSpot, Holder } from './limbs.ts';
import { CLIMBING } from './plan.ts';

export interface ClimbingBody {
  readonly frame: Placed;
  readonly up: Vec3;
  readonly normal: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
  readonly upright: number;
  readonly frees: Readonly<Record<Side, number>>;
  readonly hangs: number;
  readonly settled: number;
  readonly gathers: number;
  readonly rests: BodyHang;
  readonly speed: number;
  readonly spots: Readonly<Record<Holder, HeldSpot>>;
  readonly hips: Vec3;
  readonly dangles: { readonly share: number; readonly along: Vec3 };
}

const { body: BODY, hands: HANDS, hanging: HANGING, swing: SWING, leaps: LEAPS } = CLIMBING;
const AHEAD: Vec3 = [0, 0, 1];
const FLAT_TOES = normalize(sub(REST_POSE.toeR, REST_POSE.ankleR));
const LEG = LIMB.thigh + LIMB.shin;
const ARM_HANGS = (LIMB.upperArm + LIMB.forearm) * 0.96;
const SWEEPS = { out: 0.9, aside: 0.5 } as const;
const LOWEST = 0.3;
const SPLAYED: Vec3 = [1, 0.35, -0.2];
const STRIDING: Vec3 = [0.12, 0.05, 1];

const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const swingOf = ({ share }: HeldSpot): number => (share >= 1 ? 0 : Math.sin(Math.PI * share));

function standsOver(foot: Vec3, frame: Placed, up: Vec3): number {
  const away = sub(foot, frame.at);
  const height = dot(away, up);
  const beside = length(sub(away, scale(up, height)));
  return height + LIMB.ankleHeight + Math.sqrt(Math.max(LOWEST ** 2, (LEG * BODY.legs) ** 2 - beside ** 2));
}

export function hipsOver({ frame, up, normal, ahead, aside, upright, settled, gathers, spots }: Pick<ClimbingBody, 'frame' | 'up' | 'normal' | 'ahead' | 'aside' | 'upright' | 'settled' | 'gathers' | 'spots'>): Vec3 {
  const highestFoot = Math.min(...SIDES.map((side) => dot(sub(frame.at, spots[`foot${side}`].at), ahead)));
  const below = Math.max(BODY.below.least, Math.min(mixed(BODY.below.moving, BODY.below.resting, settled) + LEAPS.sinks * gathers, highestFoot - BODY.crouches + LEAPS.coils * gathers));
  const onWall = add(scale(normal, BODY.off), scale(ahead, -below));
  const standing = scale(up, Math.min(BODY.hips, ...SIDES.map((side) => standsOver(spots[`foot${side}`].at, frame, up))));
  const sway = BODY.sways * (swingOf(spots.footL) - swingOf(spots.footR));
  return add(add(frame.at, add(scale(onWall, 1 - upright), scale(standing, upright))), scale(aside, sway));
}

const leadOf = (side: Side, { spots, ahead }: Pick<ClimbingBody, 'spots' | 'ahead'>): number => smoothstep(HANGING.leads[0], HANGING.leads[1], -sideSign(side) * sideSign('R') * dot(sub(spots.footL.at, spots.footR.at), ahead));

function footOn(side: Side, body: ClimbingBody, within: (world: Vec3) => Vec3, along: (world: Vec3) => Vec3): FootGoal {
  const { at, normal } = body.spots[`foot${side}`];
  const { ahead, aside, upright } = body;
  const out = sideSign(side);
  const flat = add(add(scale(normal, FLAT_TOES[1]), scale(ahead, FLAT_TOES[2])), scale(aside, out * FLAT_TOES[0]));
  const hooks = body.settled * leadOf(side, body) * smoothstep(HANGING.hooks[0], HANGING.hooks[1], body.hangs);
  const dug = normalize(mix(add(scale(normal, -1), scale(ahead, 0.4)), add(scale(aside, out), scale(normal, 0.35)), hooks));
  const toes = normalize(mix(dug, flat, upright));
  const wall = add(at, mix(add(scale(dug, -LIMB.foot * 0.92), scale(normal, 0.02)), scale(normal, LIMB.ankleHeight), hooks));
  const stands = mix(wall, add(at, scale(normal, LIMB.ankleHeight)), upright);
  const { share: dangles, along: legs } = body.dangles;
  const hanging = add(add(body.hips, scale(legs, LEG * SWING.legsHang)), scale(aside, out * SWING.apart));
  const ankle = mix(stands, hanging, dangles);
  const [x, y, z] = mix(mix(SPLAYED, STRIDING, upright), STRIDING, dangles);
  return { ankle: within(ankle), toes: along(normalize(mix(toes, legs, dangles * SWING.toesDrop))), knee: [out * x, y, z] };
}

function handOn(side: Side, body: ClimbingBody, within: (world: Vec3) => Vec3, along: (world: Vec3) => Vec3): HandPlan {
  const spot = body.spots[`hand${side}`];
  const out = sideSign(side);
  const holding = (at: Vec3): HandGoal => ({ holds: { at: within(add(at, scale(spot.normal, HANDS.over))), thumbward: along(scale(body.aside, -out)), radius: HANDS.bar, lay: along(body.ahead) } });
  const lift = along(spot.normal);
  const free = body.frees[side];
  if (free === 0) return { from: holding(spot.from), to: holding(spot.to), share: spot.share, lift };
  const [x, y, z] = sub(REST_POSE[`wrist${side}`], REST_POSE[`shoulder${side}`]);
  const swings = HANDS.swings * Math.min(1, body.speed) * (swingOf(body.spots.footL) - swingOf(body.spots.footR)) * -out;
  const [hangsAcross, ...hangs] = along(body.rests.arms[side].value);
  const hangsAt: Vec3 = [hangsAcross * out, ...hangs];
  const fromShoulder = mix(scale(hangsAt, ARM_HANGS), [x * out, y, z + swings], body.upright);
  return { from: holding(spot.at), to: { free: { fromShoulder, shape: HAND_SHAPES.easy, ...(body.upright < 0.5 && { hand: [hangsAcross, ...hangs] as Vec3 }) } }, share: free, lift, ...(body.upright < 0.5 && { around: add(scale(lift, SWEEPS.out), along(scale(body.aside, out * SWEEPS.aside))) }) };
}

export function climbingPose(body: ClimbingBody): Reached {
  const { frame, upright, speed } = body;
  const within = (world: Vec3): Vec3 => placedInside(frame, world);
  const along = (world: Vec3): Vec3 => rotateByQuaternion(undone(frame.turn), world);
  const lean = BODY.lean.wall * (1 - upright) + BODY.lean.running * upright * Math.min(1, speed / CLIMBING.speed.backFast);
  const { roll, opens } = rolledBy(body.rests, upright);
  const turn = BODY.turns * (1 - upright) * (swingOf(body.spots.handL) - swingOf(body.spots.handR)) - opens;
  const [feet, hands] = [footOn, handOn].map((limb) => Object.fromEntries(SIDES.map((side) => [side, limb(side, body, within, along)]))) as unknown as [Record<Side, FootGoal>, Record<Side, HandPlan>];
  return inTheWorld(reachedPose({ hips: within(body.hips), facing: AHEAD, lean, turn, roll, hipShare: 0.4, headShare: 0.2, feet, hands }), frame);
}
