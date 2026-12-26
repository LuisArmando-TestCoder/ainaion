/** @central The second jump. There is nothing in the air to push on but what the body itself throws down, so it draws up, kicks both legs and arms downward, and that kick also sets it turning. From then on nothing turns it: its spin keeps its amount, so it whirls while it is folded small and slows as it opens to land. `TURNED` is that turn worked out once from the body's own inertia. */
import { arranged, armBonesOf, footPlaceOf, mixedArm, mixedFoot, type FootPlace } from '../body/arranged.ts';
import { JOINTS, LIMB, REST_POSE, type BodyPose, type Side } from '../body/anatomy.ts';
import { massCentre, turningInertia } from '../body/mass-centre.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { swungArm } from './leaping.ts';

export const SOMERSAULT = {
  seconds: 0.85,
  gathered: 0.08,
  kicked: 0.2,
  folds: [0.2, 0.42],
  opens: [0.6, 0.95],
  settles: 0.95,
  gather: { lift: 0.3, ahead: 0.12, dips: 0.3, lean: 0.25, arms: { swing: 1.1, bend: 0.5, aside: 0.3 } },
  kick: { lift: -0.02, ahead: -0.08, dips: 0.95, lean: -0.12, arms: { swing: -0.45, bend: 0.12, aside: 0.35 } },
  tuck: { lift: 0.4, ahead: -0.02, dips: 0.5, lean: 0.9, shin: 0.45, besideShin: 0.07 },
  steps: 96,
} as const;

const RIGHT: Vec3 = [1, 0, 0];

interface Shares {
  readonly gather: number;
  readonly kick: number;
  readonly tuck: number;
}

function sharesAt(progress: number): Shares {
  const { gathered, kicked, folds, opens } = SOMERSAULT;
  const gather = smoothstep(0, gathered, progress) * (1 - smoothstep(gathered, kicked, progress));
  const tuck = smoothstep(folds[0], folds[1], progress) * (1 - smoothstep(opens[0], opens[1], progress));
  const kick = smoothstep(gathered, kicked, progress) * (1 - smoothstep(folds[0], folds[1], progress));
  return { gather, kick, tuck };
}

function footAt(base: BodyPose, side: Side, { gather, kick, tuck }: Shares): FootPlace {
  const own = footPlaceOf(base, side);
  const placed = ({ lift, ahead, dips }: { readonly lift: number; readonly ahead: number; readonly dips: number }): FootPlace => ({ ankle: [own.ankle[0], LIMB.ankleHeight + lift, ahead], foot: rotateAround(footPlaceOf(REST_POSE, side).foot, RIGHT, dips) });
  return mixedFoot(mixedFoot(mixedFoot(own, placed(SOMERSAULT.gather), gather), placed(SOMERSAULT.kick), kick), placed(SOMERSAULT.tuck), tuck);
}

function holdingShin(pose: BodyPose, side: Side): ReturnType<typeof swungArm> {
  const { shin, besideShin } = SOMERSAULT.tuck;
  const sign = side === 'L' ? -1 : 1;
  const shoulder = pose[`shoulder${side}`];
  const goal = add(mix(pose[`knee${side}`], pose[`ankle${side}`], shin), [sign * besideShin, 0.02, besideShin]);
  const arm = solveTwoBone(shoulder, goal, LIMB.upperArm, LIMB.forearm, [sign, -0.4, -0.5]);
  const forearm = sub(arm.end, arm.middle);
  return { upperArm: sub(arm.middle, shoulder), forearm, hand: scale(normalize(add(normalize(forearm), [-sign * 0.5, 0, 0])), LIMB.hand) };
}

function folded(base: BodyPose, progress: number): BodyPose {
  const shares = sharesAt(progress);
  const { gather, kick, tuck } = shares;
  if (gather + kick + tuck === 0) return base;
  return arranged(base, {
    feet: { L: footAt(base, 'L', shares), R: footAt(base, 'R', shares) },
    lean: SOMERSAULT.gather.lean * gather + SOMERSAULT.kick.lean * kick + SOMERSAULT.tuck.lean * tuck,
    arms: (pose, side) => {
      const gathered = mixedArm(armBonesOf(base, side), swungArm(side, SOMERSAULT.gather.arms), gather);
      const kicked = mixedArm(gathered, swungArm(side, SOMERSAULT.kick.arms), kick);
      return tuck === 0 ? kicked : mixedArm(kicked, holdingShin(pose, side), tuck);
    },
    centre: massCentre(base),
  });
}

const spinAt = (progress: number): number => smoothstep(SOMERSAULT.gathered, SOMERSAULT.kicked, progress) * (1 - smoothstep(SOMERSAULT.settles, 1, progress));

function workedOut(): readonly number[] {
  const { steps } = SOMERSAULT;
  const turned = [0];
  for (let step = 0; step < steps; step++) {
    const progress = (step + 0.5) / steps;
    turned.push(turned[step]! + spinAt(progress) / turningInertia(folded(REST_POSE, progress), RIGHT));
  }
  return turned.map((angle) => (2 * Math.PI * angle) / turned[steps]!);
}

export const TURNED: readonly number[] = workedOut();

export function turnedAt(progress: number): number {
  const at = Math.max(0, Math.min(1, progress)) * SOMERSAULT.steps;
  const step = Math.min(SOMERSAULT.steps - 1, Math.floor(at));
  return TURNED[step]! + (TURNED[step + 1]! - TURNED[step]!) * (at - step);
}

export function somersault(base: BodyPose, progress: number): BodyPose {
  const pose = folded(base, progress);
  const angle = turnedAt(progress);
  if (angle === 0) return pose;
  const centre = massCentre(pose);
  return Object.fromEntries(JOINTS.map((joint) => [joint, add(centre, rotateAround(sub(pose[joint], centre), RIGHT, angle))])) as BodyPose;
}
