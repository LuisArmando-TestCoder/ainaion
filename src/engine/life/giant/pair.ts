/** @central The two giants and everything they do in one step. They share one journey: the second walks the mirror image of the first through the planet's centre, so they are always exactly opposite. A giant nobody could see, because the planet is in the way, keeps walking and keeps being heard, but its body is not worked out. */
import type { Block } from '../../math/blocks.ts';
import { DUAL_QUATERNION_FLOATS, dualQuaternionFromTurn, rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { createGiantBody, type PlacedGiant } from './body.ts';
import { cycleOf, type Foot, type Footfall, type GiantTerrain } from './gait.ts';
import { createLooseParts } from './loose.ts';
import { GIANT, giantSpeed, LEG_NAMES, type LegName } from './plan.ts';
import { type GiantAsset, giantBone } from './rig.ts';
import { mirroredRoute, type Route } from './route.ts';
import { createGiantShape, type GiantCapsule } from './shape.ts';
import { createSkinBlocks } from './skin-blocks.ts';

export const GIANT_SIGHT = { reach: 0.75, lowestGround: 420 } as const;

export interface GiantStep {
  readonly leg: LegName;
  readonly kind: 'lands' | 'lifts';
  readonly at: Vec3;
}

export interface LegInWater {
  readonly leg: LegName;
  readonly at: Vec3;
  readonly speed: number;
}

export interface Giant {
  readonly route: Route;
  readonly travelled: () => number;
  readonly middle: () => Vec3;
  readonly steps: () => readonly GiantStep[];
  readonly lastStep: (leg: LegName) => number;
  readonly footAgo: (leg: LegName, seconds: number) => Foot;
  readonly footfall: (leg: LegName, step: number) => Footfall;
  readonly isAwake: () => boolean;
  readonly placed: () => PlacedGiant | undefined;
  readonly capsules: () => readonly GiantCapsule[];
  readonly skinBlocks: () => readonly Block[];
  readonly legsInWater: () => readonly LegInWater[];
  readonly bonesInto: (out: Float32Array) => Float32Array;
}

export interface GiantPair {
  readonly skip: (metres: number) => void;
  readonly giants: readonly Giant[];
  readonly step: (seconds: number, windAt: (at: Vec3) => Vec3, eyes: readonly Vec3[]) => void;
}

export function hiddenByPlanet(middle: Vec3, eye: Vec3): boolean {
  const ground = GIANT_SIGHT.lowestGround;
  const seenOver = Math.acos(ground / Math.max(ground, length(eye))) + Math.acos(ground / (GIANT_SIGHT.reach * GIANT.height + length(middle)));
  return Math.acos(Math.max(-1, Math.min(1, dot(normalize(middle), normalize(eye))))) > seenOver + (GIANT_SIGHT.reach * GIANT.height) / ground;
}

interface WalkingGiant extends Giant {
  readonly skip: (metres: number) => void;
  readonly step: (seconds: number, windAt: (at: Vec3) => Vec3, eyes: readonly Vec3[]) => void;
}

function whereItCrosses(chain: readonly Vec3[], radius: number): Vec3 | undefined {
  const heights = chain.map((place) => length(place) - radius);
  if (heights.at(-1)! >= 0) return undefined;
  const above = heights.map((height) => height >= 0).lastIndexOf(true);
  if (above < 0) return undefined;
  return scale(normalize(mix(chain[above]!, chain[above + 1]!, heights[above]! / (heights[above]! - heights[above + 1]!))), radius);
}

function createGiant(asset: GiantAsset, route: Route, terrain: GiantTerrain, blocksOn: (placed: PlacedGiant) => readonly Block[]): WalkingGiant {
  const body = createGiantBody(asset, route, terrain);
  const loose = createLooseParts(asset);
  const shape = createGiantShape(asset);
  const chains = LEG_NAMES.map((leg) => ['upper', 'middle', 'lower', 'foot', 'toe'].map((part) => giantBone(asset, `${leg} ${part}`)));
  let travelled = 0;
  let elapsed = 0;
  let placed: PlacedGiant | undefined;
  let steps: readonly GiantStep[] = [];
  let legs: readonly LegInWater[] = [];

  const middle = (): Vec3 => {
    const { up } = route.at(travelled);
    return scale(up, Math.max(terrain.waterRadius, terrain.under(up).radius) + GIANT.height / 2);
  };
  const stepsBetween = (before: number, after: number): readonly GiantStep[] =>
    LEG_NAMES.flatMap((leg): readonly GiantStep[] => {
      const [was, is] = [cycleOf(leg, before), cycleOf(leg, after)];
      if (is.step !== was.step) return [{ leg, kind: 'lands', at: body.steps.foot(leg, after).toe }];
      return was.share < GIANT.onGround && is.share >= GIANT.onGround ? [{ leg, kind: 'lifts', at: body.steps.foot(leg, before).toe }] : [];
    });
  const wade = (now: PlacedGiant, before: PlacedGiant | undefined, seconds: number): readonly LegInWater[] =>
    LEG_NAMES.flatMap((leg, index) => {
      const chain = chains[index]!;
      const at = whereItCrosses(chain.map((bone) => now.places[bone]!), terrain.waterRadius);
      if (!at) return [];
      const was = before && whereItCrosses(chain.map((bone) => before.places[bone]!), terrain.waterRadius);
      return [{ leg, at, speed: was ? length(sub(at, was)) / seconds : 0 }];
    });

  return {
    route,
    travelled: () => travelled,
    middle,
    steps: () => steps,
    lastStep: (leg) => cycleOf(leg, travelled).step,
    footAgo: (leg, seconds) => body.steps.foot(leg, travelled - seconds * giantSpeed),
    footfall: (leg, step) => body.steps.footfall(leg, step, travelled),
    isAwake: () => placed !== undefined,
    placed: () => placed,
    capsules: () => (placed ? shape(placed) : []),
    skinBlocks: () => (placed ? blocksOn(placed) : []),
    legsInWater: () => legs,
    bonesInto: (out) => {
      placed?.turns.forEach((turn, bone) => {
        const { real, dual } = dualQuaternionFromTurn(turn, sub(placed!.places[bone]!, scale(rotateByQuaternion(turn, asset.bones[bone]!.at), GIANT.height)));
        out.set(real, bone * DUAL_QUATERNION_FLOATS);
        out.set(dual, bone * DUAL_QUATERNION_FLOATS + 4);
      });
      return out;
    },
    skip: (metres) => {
      travelled += metres;
      placed = undefined;
    },
    step: (seconds, windAt, eyes) => {
      const before = travelled;
      travelled += giantSpeed * seconds;
      elapsed += seconds;
      steps = stepsBetween(before, travelled);
      const centre = middle();
      if (eyes.every((eye) => hiddenByPlanet(centre, eye))) {
        placed = undefined;
        legs = [];
        return;
      }
      const now = body.pose(travelled, elapsed);
      if (placed) loose.step(now, windAt(centre), seconds);
      else loose.settle(now);
      legs = wade(now, placed, seconds);
      placed = now;
    },
  };
}

export function createGiantPair(asset: GiantAsset, terrain: GiantTerrain, route: Route): GiantPair {
  const blocksOn = createSkinBlocks(asset);
  const giants = [route, mirroredRoute(route)].map((each) => createGiant(asset, each, terrain, blocksOn));
  return { giants, skip: (metres) => giants.forEach((giant) => giant.skip(metres)), step: (seconds, windAt, eyes) => giants.forEach((giant) => giant.step(seconds, windAt, eyes)) };
}
