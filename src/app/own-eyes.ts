/** @central Where the eye stands in first person once the body and the stone round it are heard. On foot it is at the being's eyes, as point-of-view.ts says. Whoever climbs has the chest turned to the surface, on a wall, under a roof and on a beast alike, so there the eye goes to the real head and then back from the chest, to the free side; upright over the feet it would stand in the roof. The way from one place to the other is eased, also when taking hold turns the body round in one step. Whatever the body does, standing with the face at a wall, crouching, sitting or tumbling, `engine/camera/eye-room.ts` then keeps the eye clear of everything solid. Eye and target move together, so the look never turns by it. */
import { type BodyPose, frameOf } from '../engine/body/index.ts';
import { type CameraPose, createHeldEye, type EyeAir } from '../engine/camera/index.ts';
import { add, mix, scale, sub, type Vec3 } from '../engine/math/index.ts';
import { gapToward, type Ground, solidIn } from '../engine/physics/index.ts';

export const EYES_IN_THE_HEAD = { behindTheHead: 0.35, changesPerSecond: 6, followsPerSecond: 10 } as const;

export interface EyesAmongThings {
  readonly share: number;
  readonly feet: Vec3;
  readonly body: BodyPose;
  readonly clings: boolean;
  readonly ground: Ground;
}

export interface OwnEyes {
  readonly view: (pose: CameraPose, among: EyesAmongThings, seconds: number) => CameraPose;
  readonly carry: (direction: (world: Vec3) => Vec3) => void;
  readonly forget: () => void;
}

const NOWHERE: Vec3 = [0, 0, 0];

function airOf(ground: Ground): EyeAir {
  const isSolid = solidIn(ground);
  return { isSolid, gap: (from, toward, reach) => gapToward(isSolid, from, toward, reach) };
}

export function createOwnEyes(): OwnEyes {
  const held = createHeldEye();
  let hung: Vec3 | null = null;
  let shown: Vec3 | null = null;
  let settling = NOWHERE;
  const forget = (): void => {
    held.forget();
    [hung, shown, settling] = [null, null, NOWHERE];
  };
  return {
    view: (pose, { share, feet, body, clings, ground }, seconds) => {
      if (share <= 0) {
        forget();
        return pose;
      }
      const out = scale(frameOf(body, 'chest').forward, -1);
      const behindTheHead = sub(add(body.head, scale(out, EYES_IN_THE_HEAD.behindTheHead)), feet);
      const hasChanged = clings !== (hung !== null);
      hung = clings ? mix(behindTheHead, hung ?? behindTheHead, Math.exp(-EYES_IN_THE_HEAD.followsPerSecond * seconds)) : null;
      const standing = sub(pose.eye, feet);
      const goal = hung ? mix(standing, hung, share) : standing;
      settling = scale(hasChanged && shown ? sub(shown, goal) : settling, Math.exp(-EYES_IN_THE_HEAD.changesPerSecond * seconds));
      shown = add(goal, settling);
      const eye = held.step({ wanted: add(feet, shown), body: body.chest, out }, airOf(ground), seconds);
      return { ...pose, eye, target: add(pose.target, sub(eye, pose.eye)) };
    },
    carry: (direction) => {
      held.carry(direction);
      hung = hung && direction(hung);
      shown = shown && direction(shown);
      settling = direction(settling);
    },
    forget,
  };
}
