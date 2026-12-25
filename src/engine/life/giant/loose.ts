/** @central Everything on a giant that hangs loose: wings, tail, feathers, plumes, ribbons. Each joint bends away from the shape the model was made in and is pulled back to it like a damped spring. What bends it is physical: the push felt when the body speeds up, slows down, tips or turns, and the air it moves through. Each joint also follows the bend of the joint before it, a moment later, so a pull at the root travels down a ribbon as a wave. A bend is measured against the solid body that carries it and never fed back into the push, so no joint can feed another one more than it was given, and nothing can whip or run away. `springs` is how fast a joint answers, in radians a second, at the root and at the tip. */
import { rotateByQuaternion, type Quaternion } from '../../math/dual-quaternion.ts';
import { keepTuples } from '../../math/packed.ts';
import type { Restore } from '../../math/restore.ts';
import { joined, turnBetween, undone } from '../../math/quaternion.ts';
import { add, cross, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { PlacedGiant } from './body.ts';
import { GIANT } from './plan.ts';
import type { GiantAsset, GiantLimb } from './rig.ts';

export interface Looseness {
  readonly springs: number;
  readonly tipSprings: number;
  readonly damping: number;
  readonly give: number;
  readonly air: number;
  readonly follows: number;
  readonly mostBend: number;
}

export const LOOSE: Readonly<Record<'wing' | 'tail' | 'feather' | 'plume' | 'ribbon', Looseness>> = {
  wing: { springs: 2.6, tipSprings: 2.2, damping: 0.75, give: 0.016, air: 0.002, follows: 0.6, mostBend: 0.14 },
  tail: { springs: 2.4, tipSprings: 1.8, damping: 0.75, give: 0.03, air: 0.004, follows: 0.8, mostBend: 0.3 },
  feather: { springs: 4.2, tipSprings: 2.6, damping: 0.72, give: 0.018, air: 0.005, follows: 0.7, mostBend: 0.16 },
  plume: { springs: 3.2, tipSprings: 2, damping: 0.72, give: 0.04, air: 0.01, follows: 0.8, mostBend: 0.32 },
  ribbon: { springs: 2.6, tipSprings: 1.8, damping: 0.72, give: 0.04, air: 0.012, follows: 0.8, mostBend: 0.36 },
};

export const FLUTTER = { gusts: 0.8, seconds: 5.3, perJoint: 0.7, perChain: 1.9 } as const;

export const WING_BREATH = { radians: 0.035, seconds: 7.4 } as const;

export interface LooseBuild {
  readonly height: number;
  readonly quickness: number;
}

export interface LooseParts {
  readonly bones: readonly number[];
  readonly settle: (placed: PlacedGiant) => void;
  readonly carry: () => void;
  readonly step: (placed: PlacedGiant, wind: Vec3, seconds: number) => void;
  readonly keep: () => Restore;
}

interface Joint extends Looseness {
  readonly bone: number;
  readonly parent: number;
  readonly carrier: number;
  readonly fromCarrier: Vec3;
  readonly seat: number;
  readonly depth: number;
  readonly rest: Vec3;
  readonly metres: number;
  readonly rate: number;
  readonly breathes: number;
}

interface Motion {
  readonly place: Vec3;
  readonly speed: Vec3;
}

type LooseLimb = keyof typeof LOOSE;

const NONE: Vec3 = [0, 0, 0];
const UP: Vec3 = [0, 1, 0];
const WEIGHT: Vec3 = [0, -GIANT.gravity, 0];
const isLoose = (limb: GiantLimb): limb is LooseLimb => limb in LOOSE;

interface Chains {
  readonly depth: readonly number[];
  readonly share: readonly number[];
  readonly seat: readonly number[];
  readonly carrier: readonly number[];
}

function chainsOf({ bones }: GiantAsset): Chains {
  const depth = bones.map(() => 0);
  const deepest = bones.map(() => 1);
  const seat = bones.map((_, index) => index);
  const carrier = bones.map((_, index) => index);
  bones.forEach(({ parent, limb }, index) => {
    if (parent < 0) return;
    if (isLoose(limb) || limb === 'end') carrier[index] = carrier[parent]!;
    if (!isLoose(bones[parent]!.limb) || (limb !== 'end' && limb !== bones[parent]!.limb)) return;
    depth[index] = depth[parent]! + 1;
    seat[index] = seat[parent]!;
  });
  depth.forEach((value, index) => (deepest[seat[index]!] = Math.max(deepest[seat[index]!]!, value)));
  return { depth, seat, carrier, share: depth.map((value, index) => value / deepest[seat[index]!]!) };
}

function jointsOf(asset: GiantAsset, { height, quickness }: LooseBuild): readonly Joint[] {
  const { depth, share, seat, carrier } = chainsOf(asset);
  return asset.bones.flatMap(({ limb, parent, at }, bone): readonly Joint[] => {
    if (parent < 0) return [];
    const above = asset.bones[parent]!.limb;
    const kind = isLoose(limb) ? limb : limb === 'end' && isLoose(above) ? above : undefined;
    if (!kind) return [];
    const looseness = LOOSE[kind];
    return [{
      ...looseness, bone, parent, carrier: carrier[bone]!, seat: seat[bone]!, depth: depth[bone]!,
      fromCarrier: scale(sub(at, asset.bones[carrier[bone]!]!.at), height),
      rest: normalize(asset.offsets[bone]!),
      metres: length(asset.offsets[bone]!) * height,
      rate: (looseness.springs + (looseness.tipSprings - looseness.springs) * share[bone]!) * quickness,
      breathes: kind === 'wing' ? WING_BREATH.radians : 0,
    }];
  });
}

function softly(bend: Vec3, most: number): Vec3 {
  const size = length(bend);
  return size > 0 ? scale(bend, (most * Math.tanh(size / most)) / size) : bend;
}

function bentBy(rest: Vec3, bend: Vec3): Quaternion {
  const size = length(bend);
  return turnBetween(rest, size > 0 ? rotateAround(rest, normalize(cross(rest, bend)), size) : rest);
}

const FULL_SIZE: LooseBuild = { height: GIANT.height, quickness: 1 };

export function createLooseParts(asset: GiantAsset, build: LooseBuild = FULL_SIZE): LooseParts {
  const joints = jointsOf(asset, build);
  let bends: Vec3[] = asset.bones.map(() => NONE);
  let speeds: Vec3[] = asset.bones.map(() => NONE);
  const motions = new Map<number, Motion>();
  let elapsed = 0;

  const carriedPlace = (placed: PlacedGiant, { carrier, fromCarrier }: Joint): Vec3 => add(placed.places[carrier]!, rotateByQuaternion(placed.turns[carrier]!, fromCarrier));

  const lay = (placed: PlacedGiant, bendOf: (joint: Joint) => Vec3): void => {
    joints.forEach((joint) => {
      const { bone, parent, depth, rest, metres } = joint;
      if (depth > 0) placed.turns[parent] = joined(placed.turns[parent]!, bentBy(rest, bendOf(joint)));
      placed.places[bone] = add(placed.places[parent]!, scale(rotateByQuaternion(placed.turns[parent]!, rest), metres));
      placed.turns[bone] = placed.turns[parent]!;
    });
  };

  const pushOn = (joint: Joint, placed: PlacedGiant, wind: Vec3, seconds: number): Vec3 => {
    const { bone, carrier, give, air, depth, seat, breathes } = joint;
    const place = carriedPlace(placed, joint);
    const was = motions.get(bone);
    const speed = was ? scale(sub(place, was.place), 1 / seconds) : NONE;
    const acceleration = was && was.speed !== NONE ? scale(sub(speed, was.speed), 1 / seconds) : NONE;
    motions.set(bone, { place, speed });
    const down = scale(normalize(place), -GIANT.gravity);
    const toCarrier = undone(placed.turns[carrier]!);
    const heft = sub(rotateByQuaternion(toCarrier, sub(down, acceleration)), WEIGHT);
    const gust = 1 + FLUTTER.gusts * Math.sin((2 * Math.PI * elapsed) / FLUTTER.seconds - depth * FLUTTER.perJoint + seat * FLUTTER.perChain);
    const breeze = scale(rotateByQuaternion(toCarrier, sub(wind, speed)), air * gust);
    return add(add(scale(heft, give), breeze), scale(UP, breathes * Math.sin((2 * Math.PI * elapsed) / WING_BREATH.seconds - depth * FLUTTER.perJoint)));
  };

  return {
    bones: joints.map(({ bone }) => bone),
    settle: (placed) => {
      motions.clear();
      [bends, speeds].forEach((state) => state.fill(NONE));
      lay(placed, () => NONE);
    },
    carry: () => motions.clear(),
    step: (placed, wind, seconds) => {
      elapsed += seconds * build.quickness;
      joints.forEach((joint) => {
        const { bone, parent, rest, rate, damping, follows, mostBend } = joint;
        const target = softly(tangentPart(add(pushOn(joint, placed, wind, seconds), scale(bends[parent]!, follows)), rest), mostBend);
        const eased = 1 / (1 + 2 * damping * rate * seconds + rate * rate * seconds * seconds);
        const speed = scale(add(speeds[bone]!, scale(sub(target, bends[bone]!), rate * rate * seconds)), eased);
        speeds[bone] = speed;
        bends[bone] = add(bends[bone]!, scale(speed, seconds));
      });
      lay(placed, ({ bone }) => bends[bone]!);
    },
    keep: () => {
      const kept = elapsed;
      const [bendsKept, speedsKept] = [keepTuples(bends), keepTuples(speeds)];
      return () => {
        [bends, speeds, elapsed] = [bendsKept(), speedsKept(), kept];
        motions.clear();
      };
    },
  };
}
