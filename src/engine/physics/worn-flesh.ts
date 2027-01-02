/** @central The flesh of whoever carries something, as the skin is drawn, in the two parts that matter to what hangs beside a body: the `trunk` with both legs, and each arm by itself, which can give way. The simulation does not know which body is worn, so it is asked for every body there is, and what is clear of all of them is clear of whichever is drawn. `aside` is how far the hip of that body is from the hip of the skeleton, which is how far anything worn at the hip is moved with it. `limbsOf` is all of the one body that is drawn, with the rods it carries, for what it treads on and brushes against. */
import type { Reached } from '../anim/reaching.ts';
import { SIDES, type Side } from '../body/anatomy.ts';
import type { BodyName } from '../body/bodies.ts';
import { fleshOf } from '../body/flesh.ts';
import { FLESH_ROUNDS } from '../body/flesh-rounds.ts';
import type { Capsule } from '../body/shapes.ts';
import { createWardrobe, laidOn } from '../body/wardrobe.ts';
import { sub, type Vec3 } from '../math/vec3.ts';
import type { GliderRod } from './gliding.ts';

export interface WornFlesh {
  readonly name: BodyName;
  readonly aside: Vec3;
  readonly trunk: readonly Capsule[];
  readonly feet: readonly Capsule[];
  readonly arms: Readonly<Record<Side, readonly Capsule[]>>;
}

const ARM = /^(elbow|wrist|turn|hand)[LR]$/;
const FOOT = /^(toe|ankle|knee)[LR]$/;
const BODY_NAMES = Object.keys(FLESH_ROUNDS) as readonly BodyName[];

export const limbsOf = (worn: BodyName, body: Reached, rods: readonly GliderRod[]): readonly Capsule[] => {
  const { trunk, arms } = wornFlesh(body).find(({ name }) => name === worn)!;
  return [...trunk, ...arms.L, ...arms.R, ...rods.map(({ from, to, radius }) => ({ from, to, radiusFrom: radius, radiusTo: radius }))];
};

let wardrobe: ReturnType<typeof createWardrobe> | undefined;

export function wornFlesh({ pose, hands }: Reached): readonly WornFlesh[] {
  const tailored = (wardrobe ??= createWardrobe());
  return BODY_NAMES.map((name) => {
    const fitted = laidOn(tailored[name], pose, hands, 0);
    const { skinning, fitHands } = tailored[name];
    const flesh = fleshOf(name, skinning.boneDualQuaternions(fitted, 0, 0, fitHands(hands)));
    const those = (belongs: (bone: string) => boolean): readonly Capsule[] => flesh.filter((_, round) => belongs(FLESH_ROUNDS[name][round]!.bone));
    const armOn = (side: Side): readonly Capsule[] => those((bone) => ARM.test(bone) && bone.endsWith(side));
    const [L, R] = SIDES.map(armOn) as [readonly Capsule[], readonly Capsule[]];
    return { name, aside: sub(fitted.pelvis, pose.pelvis), trunk: those((bone) => !ARM.test(bone)), feet: those((bone) => FOOT.test(bone)), arms: { L, R } };
  });
}
