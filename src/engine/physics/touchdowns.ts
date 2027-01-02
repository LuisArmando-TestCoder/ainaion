/** @central What a hard landing leaves in the world, all of it from one number, the shock the ground took. The ground thuds as it is struck, and the place is remembered while its dust flies and its dent fills. Once the body has settled, every foot, knee and hand that touches the ground presses its print. */
import { CONTACT_RADIUS, SIDES, type BodyPose, type Joint } from '../body/anatomy.ts';
import type { Restore } from '../math/restore.ts';
import { length, normalize, type Vec3 } from '../math/vec3.ts';
import { PURE, type GroundMix } from '../world/ground-kind.ts';
import { pressedBy, type FootPlant, plantOf } from './footprints.ts';
import { hasSettled, hasStruck } from './landing.ts';
import { UNKNOWN_GROUND } from './noises.ts';
import { waterOver } from './water-over.ts';
import type { Ground, WalkerState } from './walker.ts';

export const TOUCHDOWN_MARKS = {
  touchesWithin: 0.05,
  pressed: { least: 0.9, most: 2.2 },
  thud: { least: 0.35, most: 1 },
  keptFor: 480,
  most: 8,
} as const;

export interface Touchdown {
  readonly at: Vec3;
  readonly since: number;
  readonly shock: number;
  readonly ground: GroundMix;
  readonly isWet: boolean;
}

export interface Struck {
  readonly touchdown: Touchdown | null;
  readonly thud: number;
  readonly plants: readonly FootPlant[];
}

export interface Touchdowns {
  readonly step: (before: WalkerState, after: WalkerState, body: BodyPose, ground: Ground, seconds: number) => Struck | null;
  readonly recent: () => readonly Touchdown[];
  readonly keep: () => Restore;
}

const MARKS_BESIDE_FEET: readonly Joint[] = SIDES.flatMap((side): Joint[] => [`knee${side}`, `hand${side}`]);
const between = ({ least, most }: { readonly least: number; readonly most: number }, share: number): number => least + (most - least) * share;

function printsOf(body: BodyPose, forward: Vec3, press: number, ground: Ground): readonly FootPlant[] {
  const touches = (joint: Joint): boolean => length(body[joint]) - ground.under(normalize(body[joint])).radius - CONTACT_RADIUS[joint] < TOUCHDOWN_MARKS.touchesWithin;
  const feet = SIDES.filter((side) => touches(`toe${side}`)).map((side) => ({ ...plantOf(body, side, ground), press }));
  return [...feet, ...MARKS_BESIDE_FEET.filter(touches).map((joint) => pressedBy(body[joint], forward, press, ground))];
}

export function createTouchdowns(): Touchdowns {
  let kept: readonly Touchdown[] = [];
  return {
    step: (before, after, body, ground, seconds) => {
      if (kept.length > 0) kept = kept.filter(({ since }) => seconds - since < TOUCHDOWN_MARKS.keptFor);
      if (after.landing === null) return null;
      const { shock } = after.landing;
      if (hasSettled(before.landing, after.landing)) return { touchdown: null, thud: 0, plants: printsOf(body, after.forward, between(TOUCHDOWN_MARKS.pressed, shock), ground) };
      if (!hasStruck(before.landing, after.landing)) return null;
      const touchdown: Touchdown = { at: after.position, since: seconds, shock, ground: ground.mixAt?.(normalize(after.position)) ?? PURE[UNKNOWN_GROUND], isWet: waterOver(ground, after.position) !== undefined };
      kept = [...kept, touchdown].slice(-TOUCHDOWN_MARKS.most);
      return { touchdown, thud: between(TOUCHDOWN_MARKS.thud, shock), plants: [] };
    },
    recent: () => kept,
    keep: () => {
      const then = kept;
      return () => {
        kept = then;
      };
    },
  };
}
