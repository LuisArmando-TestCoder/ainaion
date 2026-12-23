/** @central The monster's stand-in body, until a modelled one replaces it: a tall stooping figure of dark capsules with a pale mask, two lit eyes and palms that glow while it works a door. Everything is measured from the monster's pose in monster.ts. */
import { solveTwoBone } from '../body/two-bone.ts';
import { add, cross, dot, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Capsule } from './creature-shape.ts';
import type { Monster } from './monster.ts';

export const MONSTER_BODY = {
  hipHeight: 1.52,
  thigh: 0.84,
  shin: 0.84,
  chestRise: 0.72,
  stoop: 0.24,
  neckRise: 0.3,
  neckReach: 0.24,
  shoulderHalfWidth: 0.27,
  upperArm: 0.68,
  foreArm: 0.72,
  fingers: 0.26,
  maskDrop: 0.3,
  hangs: 1.24,
  sway: 0.05,
  eyeGlow: 9,
  palmGlow: 7,
} as const;

const SKIN: Vec3 = [0.13, 0.11, 0.2];
const SKIN_DEEP: Vec3 = [0.07, 0.06, 0.12];
const MASK: Vec3 = [0.93, 0.9, 0.84];
const EMBER: Vec3 = [1, 0.8, 0.4];
const FINGER_SPREAD = [-0.32, 0, 0.32] as const;

const limb = (from: Vec3, to: Vec3, fromRadius: number, toRadius: number, color: Vec3 = SKIN, glow = 0): Capsule => ({ from, to, fromRadius, toRadius, fromColor: color, toColor: color, glow });

interface Frame {
  readonly ahead: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
}

const placed = (origin: Vec3, { ahead, right, up }: Frame, x: number, y: number, z: number): Vec3 => add(origin, add(scale(right, x), add(scale(up, y), scale(ahead, z))));

function legOf(monster: Monster, hips: Vec3, frame: Frame, index: 0 | 1): Capsule[] {
  const { side, at } = monster.feet[index];
  const hip = placed(hips, frame, side * 0.13, 0, 0);
  const ankle = placed(at, frame, 0, 0.1, -0.04);
  const { middle: knee, end } = solveTwoBone(hip, ankle, MONSTER_BODY.thigh, MONSTER_BODY.shin, frame.ahead);
  const toe = placed(end, frame, side * 0.03, -0.06, 0.24);
  return [limb(hip, knee, 0.115, 0.07), limb(knee, end, 0.07, 0.045, SKIN_DEEP), limb(end, toe, 0.05, 0.032, SKIN_DEEP)];
}

function armOf(monster: Monster, chest: Vec3, frame: Frame, index: 0 | 1): Capsule[] {
  const { side } = monster.feet[index];
  const opposite = monster.feet[index === 0 ? 1 : 0];
  const swing = dot(sub(opposite.at, monster.at), frame.ahead) * 0.55;
  const shoulder = placed(chest, frame, side * MONSTER_BODY.shoulderHalfWidth, 0.02, 0);
  const hanging = placed(shoulder, frame, side * 0.12, -MONSTER_BODY.hangs, 0.12 + swing);
  const raised = placed(shoulder, frame, side * 0.14, 0.2, 1.12);
  const lift = monster.reach * monster.reach * (3 - 2 * monster.reach);
  const goal = add(mix(hanging, raised, lift), scale(frame.ahead, Math.sin(lift * Math.PI) * 0.4));
  const { middle: elbow, end: wrist } = solveTwoBone(shoulder, goal, MONSTER_BODY.upperArm, MONSTER_BODY.foreArm, placed([0, 0, 0], frame, side * 0.6, -0.4, -0.8));
  const along = normalize(sub(wrist, elbow));
  const open = normalize(add(along, scale(frame.up, 0.5 * lift)));
  const palm = add(wrist, scale(open, 0.08));
  const fingers = FINGER_SPREAD.map((spread) => limb(palm, add(palm, scale(normalize(add(open, scale(frame.right, spread * (0.5 + lift)))), MONSTER_BODY.fingers)), 0.024, 0.009, SKIN_DEEP));
  return [limb(shoulder, elbow, 0.075, 0.05), limb(elbow, wrist, 0.05, 0.034, SKIN_DEEP), limb(wrist, palm, 0.036, 0.05, mix(SKIN_DEEP, EMBER, lift), lift * MONSTER_BODY.palmGlow), ...fingers];
}

function headOf(monster: Monster, neck: Vec3, up: Vec3): Capsule[] {
  const ahead = monster.face;
  const cocked = monster.errand === 'regard' ? 0.22 * Math.sin(Math.min(1, monster.spent / 4) * Math.PI * 0.5) * Math.cos(monster.spent * 0.5) : 0;
  const level = cross(ahead, up);
  const frame: Frame = { ahead, right: add(scale(level, Math.cos(cocked)), scale(up, Math.sin(cocked))), up: add(scale(up, Math.cos(cocked)), scale(level, -Math.sin(cocked))) };
  const at = (x: number, y: number, z: number): Vec3 => placed(neck, frame, x, y, z);
  const eye = (side: number): Capsule => limb(at(side * 0.047, 0.03, 0.222), at(side * 0.055, 0, 0.22), 0.023, 0.015, EMBER, MONSTER_BODY.eyeGlow);
  const horn = (side: number): Capsule[] => [limb(at(side * 0.07, 0.14, 0), at(side * 0.17, 0.27, -0.12), 0.035, 0.024, SKIN_DEEP), limb(at(side * 0.17, 0.27, -0.12), at(side * 0.12, 0.38, -0.27), 0.024, 0.006, MASK)];
  return [limb(at(0, 0.08, 0), at(0, -0.02, 0.06), 0.135, 0.11), limb(at(0, 0.06, 0.12), at(0, -MONSTER_BODY.maskDrop + 0.06, 0.15), 0.115, 0.035, MASK), eye(-1), eye(1), ...horn(-1), ...horn(1)];
}

export function monsterCapsules(monster: Monster): readonly Capsule[] {
  const up = normalize(monster.at);
  const frame: Frame = { ahead: monster.heading, right: cross(monster.heading, up), up };
  const middle = scale(up, monster.standing);
  const lifted = monster.feet.reduce((most, foot) => Math.max(most, foot.swing < 1 ? Math.sin(Math.PI * foot.swing) : 0), 0);
  const leaning = monster.feet.reduce((sum, foot) => sum + (foot.swing < 1 ? -foot.side * Math.sin(Math.PI * foot.swing) : 0), 0) * MONSTER_BODY.sway;
  const hips = placed(middle, frame, leaning, MONSTER_BODY.hipHeight + 0.03 * lifted, 0);
  const waist = placed(hips, frame, -leaning * 0.4, MONSTER_BODY.chestRise * 0.45, MONSTER_BODY.stoop * 0.25);
  const chest = placed(hips, frame, -leaning * 0.6, MONSTER_BODY.chestRise, MONSTER_BODY.stoop);
  const nape = placed(chest, frame, 0, 0.08, 0.04);
  const neck = placed(chest, frame, 0, MONSTER_BODY.neckRise, MONSTER_BODY.neckReach);
  const across = MONSTER_BODY.shoulderHalfWidth;
  return [
    limb(placed(hips, frame, -0.1, 0, 0), placed(hips, frame, 0.1, 0, 0), 0.12, 0.12),
    limb(hips, waist, 0.14, 0.115),
    limb(waist, chest, 0.115, 0.19),
    limb(placed(chest, frame, -across, 0, 0), placed(chest, frame, across, 0, 0), 0.09, 0.09),
    limb(nape, neck, 0.1, 0.065, SKIN_DEEP),
    ...headOf(monster, neck, up),
    ...legOf(monster, hips, frame, 0),
    ...legOf(monster, hips, frame, 1),
    ...armOf(monster, chest, frame, 0),
    ...armOf(monster, chest, frame, 1),
  ];
}
