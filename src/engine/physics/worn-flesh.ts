/** @central The flesh of whoever carries something, as the skin is drawn, in the parts that matter to what hangs beside a body: the `trunk` with both legs, and each arm by itself, which can give way. The simulation does not know which body is worn, so it is asked for every body there is, and what is clear of all of them is clear of whichever is drawn. Nothing is reckoned before it is asked for: `near` takes the ball that is asked about into the frame of each bone, at rest, and moves only the rounds that reach it, or that come within GATHERS_BEYOND of it, so that the next question, a little aside, is answered by the same ones. `aside` is how far the hip of that body is from the hip of the skeleton, which is how far anything worn at the hip is moved with it. `limbsOf` is all of the one body that is drawn, with the rods it carries, for what it treads on and brushes against. */
import type { Reached } from '../anim/reaching.ts';
import type { Side } from '../body/anatomy.ts';
import type { BodyName } from '../body/bodies.ts';
import { type Ball, type FleshPart, fleshParts } from '../body/flesh.ts';
import { FLESH_ROUNDS } from '../body/flesh-rounds.ts';
import { movedBy, unmovedBy } from '../body/hands.ts';
import type { Capsule } from '../body/shapes.ts';
import type { BoneTransform } from '../body/skinning.ts';
import { createWardrobe, laidOn } from '../body/wardrobe.ts';
import { madeOnce, once } from '../math/made-once.ts';
import { distanceBetween, sub, type Vec3 } from '../math/vec3.ts';
import type { GliderRod } from './gliding.ts';

export type FleshRegion = 'trunk' | Side;

export interface WornFlesh {
  readonly name: BodyName;
  readonly aside: Vec3;
  readonly near: (region: FleshRegion, at: Vec3, reach: number) => readonly Capsule[];
}

const ARM = /^(?:elbow|wrist|turn|hand)([LR])$/;
const REGIONS: readonly FleshRegion[] = ['trunk', 'L', 'R'];
const BODY_NAMES = Object.keys(FLESH_ROUNDS) as readonly BodyName[];
const regionOf = (bone: string): FleshRegion => (ARM.exec(bone)?.[1] as Side | undefined) ?? 'trunk';

type Regions = Readonly<Record<FleshRegion, readonly FleshPart[]>>;
const regionsOf = (parts: readonly FleshPart[]): Regions => Object.fromEntries(REGIONS.map((region) => [region, parts.filter(({ bone }) => regionOf(bone) === region)])) as unknown as Regions;
const WORN_PARTS: Readonly<Record<BodyName, Regions>> = { female: regionsOf(fleshParts(FLESH_ROUNDS.female)), male: regionsOf(fleshParts(FLESH_ROUNDS.male)) };

const isNear = ({ middle, reach }: Ball, at: Vec3, within: number): boolean => distanceBetween(middle, at) < reach + within;

interface Gathered extends Ball {
  readonly limbs: readonly Capsule[];
}

const GATHERS_BEYOND = 0.01;

function limbsNear({ rounds, ...whole }: FleshPart, bone: BoneTransform, at: Vec3, reach: number): readonly Capsule[] {
  const there = unmovedBy(bone, at);
  if (!isNear(whole, there, reach)) return [];
  return rounds.filter((round) => isNear(round, there, reach)).map(({ limb: { from, to, radiusFrom, radiusTo } }) => ({ from: movedBy(bone, from), to: movedBy(bone, to), radiusFrom, radiusTo }));
}

let wardrobe: ReturnType<typeof createWardrobe> | undefined;

function fleshWorn(name: BodyName, { pose, hands }: Reached): WornFlesh {
  const tailored = (wardrobe ??= createWardrobe())[name];
  const fitted = laidOn(tailored, pose, hands, 0);
  const drawn = once(() => tailored.skinning.boneDrawn(fitted, tailored.fitHands(hands)));
  const boneOf = madeOnce((part: FleshPart) => drawn()(part.bone));
  const gathered = (region: FleshRegion): ((at: Vec3, reach: number) => readonly Capsule[]) => {
    let kept: Gathered | undefined;
    return (at, reach) => {
      if (!kept || distanceBetween(kept.middle, at) + reach > kept.reach) {
        const wider = reach + GATHERS_BEYOND;
        kept = { middle: at, reach: wider, limbs: WORN_PARTS[name][region].flatMap((part) => limbsNear(part, boneOf(part), at, wider)) };
      }
      return kept.limbs;
    };
  };
  const regions = { trunk: gathered('trunk'), L: gathered('L'), R: gathered('R') };
  return { name, aside: sub(fitted.pelvis, pose.pelvis), near: (region, at, reach) => regions[region](at, reach) };
}

export const wornFlesh = (body: Reached): readonly WornFlesh[] => BODY_NAMES.map((name) => fleshWorn(name, body));

export const limbsOf = (worn: BodyName, body: Reached, rods: readonly GliderRod[]): readonly Capsule[] => {
  const { near } = fleshWorn(worn, body);
  return [...REGIONS.flatMap((region) => near(region, body.pose.pelvis, Infinity)), ...rods.map(({ from, to, radius }) => ({ from, to, radiusFrom: radius, radiusTo: radius }))];
};
