/** @central How a space whale swims, as a pure function of time. A whale beats its flukes up and down, never sideways. One wave runs from the head to the tail: the head nods a little, the shoulders stay almost still and the flukes sweep widest. Strokes come in runs, then the whale glides. The whole body sways: it rolls and yaws slowly, and the roll reaches the tail later than the head. The spine also bends along the path it swims. Fins, spikes and fluke tips give way to the gas, so each joint of them moves later than the one before. */
import { dualQuaternionFromTurn, DUAL_QUATERNION_FLOATS, rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { rollOf } from '../math/throe.ts';
import { joined, turnAbout, turnBetween } from '../math/quaternion.ts';
import { add, cross, dot, length, scale, sub, type Vec3 } from '../math/vec3.ts';
import { type Whale, whaleAt } from './space-whale.ts';
import { SPINE_BONES, type WhaleBone } from './whale-rig.ts';

export const WHALE_SWIM = {
  strokeSeconds: 9,
  strokeAtMetres: 96,
  strokesInRun: 7,
  glideShare: 0.36,
  glideKeeps: 0.24,
  downstrokeHurry: 0.24,
  waveLengths: 1.35,
  nod: 0.034,
  still: 0.1,
  sweep: 0.175,
  pivot: 0.16,
  sway: { roll: 0.17, yaw: 0.055, pitch: 0.03, strokes: 3.1, tailLag: 1.7, throeLag: 0.9 },
  fin: { flap: 0.2, tipFlap: 0.17, feather: 0.16, jointLag: 0.75, strokes: 2, spread: 0.3 },
  fluke: { pitch: 0.34, tip: 0.3, tipLag: 0.8 },
  ridge: { sway: 0.13, jointLag: 0.6 },
} as const;

export interface SwumBone {
  readonly turn: Quaternion;
  readonly at: Vec3;
}

const TAU = 2 * Math.PI;
const AHEAD: Vec3 = [0, 0, 1];
const SIDE: Vec3 = [1, 0, 0];
const { sway: SWAY, fin: FIN, fluke: FLUKE, ridge: RIDGE } = WHALE_SWIM;

const eased = (value: number): number => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function strokesOf(whale: Whale, seconds: number): number {
  return seconds / (WHALE_SWIM.strokeSeconds * Math.sqrt(whale.lengthMetres / WHALE_SWIM.strokeAtMetres)) + whale.tint * 3.7 + 1;
}

export function effortAt(strokes: number): number {
  const run = (((strokes / WHALE_SWIM.strokesInRun) % 1) + 1) % 1;
  const gliding = eased((run - (1 - WHALE_SWIM.glideShare)) / 0.12) * eased((1 - run) / 0.12);
  return 1 - (1 - WHALE_SWIM.glideKeeps) * gliding;
}

export function heaveAt(behind: number, strokes: number): number {
  const reach = WHALE_SWIM.nod - WHALE_SWIM.still * behind + WHALE_SWIM.sweep * behind * behind;
  const phase = TAU * (strokes - behind / WHALE_SWIM.waveLengths);
  return effortAt(strokes) * reach * Math.sin(phase + WHALE_SWIM.downstrokeHurry * Math.sin(phase));
}

function bendOf(whale: Whale, seconds: number): readonly [aside: number, upward: number] {
  const [before, now, after] = [whaleAt(whale, seconds - 1), whaleAt(whale, seconds), whaleAt(whale, seconds + 1)];
  const metres = length(sub(after.at, before.at)) || 1;
  const turned = scale(sub(after.heading, before.heading), whale.lengthMetres / metres);
  return [dot(turned, cross(now.back, now.heading)), dot(turned, now.back)];
}

const swayAt = (strokes: number, lag: number): number => {
  const slow = (TAU * strokes) / SWAY.strokes;
  return 0.7 * Math.sin(slow - lag) + 0.3 * Math.sin(slow * 0.618 - lag * 0.7 + 1.9);
};

function spineAt(whale: Whale, bones: readonly WhaleBone[], strokes: number, seconds: number): SwumBone[] {
  const [aside, upward] = bendOf(whale, seconds);
  const step = 1 / (SPINE_BONES - 1);
  const aheadAt = (behind: number): Vec3 => {
    const z = 0.5 - behind;
    const slope = (heaveAt(behind - step / 2, strokes) - heaveAt(behind + step / 2, strokes)) / step;
    return [aside * z + SWAY.yaw * swayAt(strokes, 1.1 + behind * SWAY.tailLag), upward * z + slope + SWAY.pitch * swayAt(strokes, 2.6), 1];
  };
  const unitAhead = (behind: number): Vec3 => {
    const ahead = aheadAt(behind);
    return scale(ahead, 1 / length(ahead));
  };
  const pivotBehind = 0.5 - WHALE_SWIM.pivot;
  const pivotBone = Math.round(pivotBehind / step);
  const thrown = (behind: number): number => rollOf(whale.throe?.(), seconds - behind * SWAY.throeLag);
  const places: Vec3[] = [];
  places[pivotBone] = [0, heaveAt(pivotBehind, strokes), bones[pivotBone]!.at[2]];
  for (let bone = pivotBone - 1; bone >= 0; bone--) places[bone] = add(places[bone + 1]!, scale(unitAhead((bone + 0.5) * step), step));
  for (let bone = pivotBone + 1; bone < SPINE_BONES; bone++) places[bone] = sub(places[bone - 1]!, scale(unitAhead((bone - 0.5) * step), step));
  return places.map((at, bone) => {
    const behind = bone * step;
    return { at, turn: joined(turnBetween(AHEAD, unitAhead(behind)), turnAbout(AHEAD, SWAY.roll * swayAt(strokes, behind * SWAY.tailLag) + thrown(behind))) };
  });
}

const sideOf = (bone: WhaleBone): number => (Math.abs(bone.middle[0]) < 0.02 ? 0 : Math.sign(bone.middle[0]));

function finTurn(bone: WhaleBone, joint: number, strokes: number): Quaternion {
  const side = sideOf(bone);
  const phase = (TAU * strokes) / FIN.strokes - joint * FIN.jointLag;
  if (side === 0) return turnAbout(AHEAD, RIDGE.sway * swayAt(strokes, 1.2 + joint * RIDGE.jointLag) * (1 + joint));
  const flap = (joint === 0 ? FIN.flap : FIN.tipFlap) * Math.sin(phase);
  const spread = joint === 0 ? FIN.spread * (1.35 - effortAt(strokes)) : 0;
  const feather = joint === 0 ? FIN.feather * Math.cos(phase) : 0;
  return joined(turnAbout(AHEAD, side * (flap + spread)), turnAbout(SIDE, -feather));
}

function flukeTurn(bone: WhaleBone, strokes: number): Quaternion {
  const pressed = (lag: number): number => effortAt(strokes) * Math.cos(TAU * (strokes - 1 / WHALE_SWIM.waveLengths) - lag);
  const side = sideOf(bone);
  return side === 0 ? turnAbout(SIDE, FLUKE.pitch * pressed(0.3)) : turnAbout(AHEAD, -side * FLUKE.tip * pressed(FLUKE.tipLag));
}

function limbTurn(bones: readonly WhaleBone[], index: number, joint: number, strokes: number): Quaternion {
  const bone = bones[index]!;
  if (bone.limb === 'fin') return finTurn(bone, joint, strokes);
  if (bone.limb === 'fluke') return flukeTurn(bone, strokes);
  return turnAbout(AHEAD, RIDGE.sway * swayAt(strokes, 1.4 + (0.5 - bone.at[2]) * SWAY.tailLag));
}

export function swumBones(whale: Whale, bones: readonly WhaleBone[], seconds: number): readonly SwumBone[] {
  const strokes = strokesOf(whale, seconds);
  const swum = spineAt(whale, bones, strokes, seconds);
  const joints: number[] = swum.map(() => 0);
  for (let index = SPINE_BONES; index < bones.length; index++) {
    const { parent, at } = bones[index]!;
    const held = swum[parent]!;
    joints[index] = parent < SPINE_BONES ? 0 : joints[parent]! + 1;
    swum[index] = { at: add(held.at, rotateByQuaternion(held.turn, sub(at, bones[parent]!.at))), turn: joined(held.turn, limbTurn(bones, index, joints[index]!, strokes)) };
  }
  return swum;
}

export function carriedBy({ turn, at }: SwumBone, bone: WhaleBone, point: Vec3): Vec3 {
  return add(at, rotateByQuaternion(turn, sub(point, bone.at)));
}

export function packSwum(swum: readonly SwumBone[], bones: readonly WhaleBone[], target: Float32Array, start: number): void {
  swum.forEach((bone, index) => {
    const { real, dual } = dualQuaternionFromTurn(bone.turn, carriedBy(bone, bones[index]!, [0, 0, 0]));
    target.set([...real, ...dual], start + index * DUAL_QUATERNION_FLOATS);
  });
}

export const PUSHER_FLOATS = 8;
const PUSHED_OVER_SECONDS = 0.1;

export function packPushers(whale: Whale, bones: readonly WhaleBone[], seconds: number, target: Float32Array): void {
  const [before, now] = [seconds - PUSHED_OVER_SECONDS, seconds].map((at) => swumBones(whale, bones, at)) as [readonly SwumBone[], readonly SwumBone[]];
  bones.forEach((bone, index) => {
    const at = carriedBy(now[index]!, bone, bone.middle);
    const speed = scale(sub(at, carriedBy(before[index]!, bone, bone.middle)), 1 / PUSHED_OVER_SECONDS);
    target.set([...at, bone.girth, ...speed, 0], index * PUSHER_FLOATS);
  });
}
