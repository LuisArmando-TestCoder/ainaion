/** @central The two giants and everything they do in one step. They share one journey: the second walks the mirror image of the first through the planet's centre, so they are always exactly opposite. A giant nobody could see, because the planet is in the way, keeps walking and keeps being heard, but its body is not worked out. */
import type { Block } from '../../math/blocks.ts';
import type { Restore } from '../../math/restore.ts';
import { rollOf, type Temper, type Throe } from '../../math/throe.ts';
import { dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Bearing, createGiantBody, keepPlaced, type PlacedGiant, WALKING } from './body.ts';
import { packGiantBones } from './bones.ts';
import { cycleOf, type Foot, type Footfall, type GiantTerrain } from './gait.ts';
import { createLooseParts } from './loose.ts';
import { GIANT, GIANT_ANSWERS, GIANT_REST, giantSpeed, LEG_NAMES, type LegName } from './plan.ts';
import { type GiantAsset, giantBone } from './rig.ts';
import { mirroredRoute, type Route } from './route.ts';
import { createGiantShape, type GiantCapsule } from './shape.ts';
import { createSkinBlocks } from './skin-blocks.ts';

const LANDED = 0.98;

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

export interface GiantTrail {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly speed: number;
}

export interface Giant {
  readonly route: Route;
  readonly travelled: () => number;
  readonly middle: () => Vec3;
  readonly beak: () => Vec3;
  readonly trail: (metresBehind: number) => GiantTrail;
  readonly stands: () => number;
  readonly steps: () => readonly GiantStep[];
  readonly lastStep: (leg: LegName) => number;
  readonly footAgo: (leg: LegName, seconds: number) => Foot;
  readonly footfall: (leg: LegName, step: number) => Footfall;
  readonly isAwake: () => boolean;
  readonly stir: (temper: Temper, lifts: LegName | null) => void;
  readonly notice: (climber: Vec3 | null) => void;
  readonly placed: () => PlacedGiant | undefined;
  readonly capsules: () => readonly GiantCapsule[];
  readonly skinBlocks: () => readonly Block[];
  readonly legsInWater: () => readonly LegInWater[];
  readonly bonesInto: (out: Float32Array) => Float32Array;
}

export interface GiantPair {
  readonly attend: (to: Vec3 | null) => void;
  readonly skip: (metres: number) => void;
  readonly giants: readonly Giant[];
  readonly keep: () => Restore;
  readonly step: (seconds: number, windAt: (at: Vec3) => Vec3, eyes: readonly Vec3[]) => void;
}

export function hiddenByPlanet(middle: Vec3, eye: Vec3): boolean {
  const ground = GIANT_SIGHT.lowestGround;
  const seenOver = Math.acos(ground / Math.max(ground, length(eye))) + Math.acos(ground / (GIANT_SIGHT.reach * GIANT.height + length(middle)));
  return Math.acos(Math.max(-1, Math.min(1, dot(normalize(middle), normalize(eye))))) > seenOver + (GIANT_SIGHT.reach * GIANT.height) / ground;
}

interface WalkingGiant extends Giant {
  readonly wantsToStand: () => boolean;
  readonly skip: (metres: number) => void;
  readonly step: (seconds: number, windAt: (at: Vec3) => Vec3, eyes: readonly Vec3[], rest: Rest) => void;
  readonly keep: () => Restore;
}

export interface Rest extends Bearing {
  readonly pace: number;
}

const ON_THE_WAY: Rest = { ...WALKING, pace: 1 };
const easedIn = (share: number): number => share * share * (3 - 2 * share);

export function createRest(): { readonly attend: (to: Vec3 | null) => void; readonly step: (seconds: number, isHeld?: boolean) => Rest; readonly keep: () => Restore } {
  let attends: Vec3 | null = null;
  let isCalled = false;
  let slowed = 0;
  let settled = 0;
  return {
    attend: (to) => {
      isCalled = to !== null;
      attends = to ?? attends;
    },
    step: (seconds, isHeld = false) => {
      if (isCalled || isHeld) {
        slowed = Math.min(1, slowed + seconds / GIANT_REST.slowsSeconds);
        if (slowed === 1) settled = Math.min(1, settled + seconds / GIANT_REST.settlesSeconds);
      } else {
        settled = Math.max(0, settled - seconds / GIANT_REST.settlesSeconds);
        if (settled === 0) slowed = Math.max(0, slowed - seconds / GIANT_REST.slowsSeconds);
      }
      if (slowed === 0) return ON_THE_WAY;
      return { ...WALKING, pace: 1 - easedIn(slowed), stands: easedIn(settled), attends };
    },
    keep: () => {
      const kept = { attends, isCalled, slowed, settled };
      return () => ({ attends, isCalled, slowed, settled } = kept);
    },
  };
}

function whereItCrosses(chain: readonly Vec3[], radius: number): Vec3 | undefined {
  const heights = chain.map((place) => length(place) - radius);
  if (heights.at(-1)! >= 0) return undefined;
  const above = heights.map((height) => height >= 0).lastIndexOf(true);
  if (above < 0) return undefined;
  return scale(normalize(mix(chain[above]!, chain[above + 1]!, heights[above]! / (heights[above]! - heights[above + 1]!))), radius);
}

interface Lifting {
  readonly leg: LegName;
  readonly share: number;
  readonly heldFor: number;
  readonly waits: number;
}

interface Watching {
  readonly at: Vec3 | null;
  readonly isWatching: boolean;
  readonly share: number;
}

function liftedOn(lifting: Lifting, mayLift: boolean, seconds: number): Lifting | null {
  const { seconds: lasts, holds } = GIANT_ANSWERS.lifts;
  const { share, heldFor } = lifting;
  if (heldFor >= holds) return share <= seconds / lasts ? null : { ...lifting, share: share - seconds / lasts };
  if (share >= 1) return { ...lifting, heldFor: heldFor + seconds };
  if (lifting.waits > 0) return { ...lifting, waits: lifting.waits - seconds };
  return mayLift ? { ...lifting, share: Math.min(1, share + seconds / lasts) } : lifting;
}

function kickOf({ heldFor }: Lifting): number {
  const { every, lasts } = GIANT_ANSWERS.lifts.kicks;
  return heldFor < lasts ? Math.sin((Math.PI * heldFor) / lasts) * Math.sin((2 * Math.PI * heldFor) / every) : 0;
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
  let stands = 0;
  let pace = 1;
  let throe: Throe | null = null;
  let lifts: Lifting | null = null;
  let watching: Watching = { at: null, isWatching: false, share: 0 };
  const beakBone = giantBone(asset, 'beak');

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
  const putDownBetween = (before: number, after: number): readonly GiantStep[] => {
    if (before < LANDED === after < LANDED) return [];
    const kind = after >= LANDED ? 'lands' : 'lifts';
    return LEG_NAMES.map((leg) => ({ leg, kind, foot: body.steps.foot(leg, travelled) }) as const).filter(({ foot }) => !foot.isDown).map(({ leg, foot }) => ({ leg, kind, at: scale(normalize(foot.toe), terrain.under(normalize(foot.toe)).radius) }));
  };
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
    beak: () => placed?.places[beakBone] ?? middle(),
    trail: (metresBehind) => {
      const { up, ahead } = route.at(travelled - metresBehind);
      return { at: scale(up, terrain.under(up).radius), heading: ahead, speed: giantSpeed * pace };
    },
    stands: () => stands,
    steps: () => steps,
    lastStep: (leg) => cycleOf(leg, travelled).step,
    footAgo: (leg, seconds) => body.steps.foot(leg, travelled - seconds * giantSpeed),
    footfall: (leg, step) => body.steps.footfall(leg, step, travelled),
    isAwake: () => placed !== undefined,
    stir: (temper, leg) => {
      throe = { ...temper, begins: elapsed };
      if (leg && !lifts) lifts = { leg, share: 0, heldFor: 0, waits: temper.tenses };
    },
    notice: (climber) => {
      watching = { ...watching, at: climber ?? watching.at, isWatching: climber !== null };
    },
    wantsToStand: () => lifts !== null,
    placed: () => placed,
    capsules: () => (placed ? shape(placed) : []),
    skinBlocks: () => (placed ? blocksOn(placed) : []),
    legsInWater: () => legs,
    bonesInto: (out) => (placed ? packGiantBones(asset, placed, GIANT.height, out) : out),
    skip: (metres) => {
      travelled += metres;
      placed = undefined;
    },
    step: (seconds, windAt, eyes, rest) => {
      const before = travelled;
      pace = rest.pace;
      travelled += giantSpeed * pace * seconds;
      elapsed += seconds;
      steps = [...stepsBetween(before, travelled), ...putDownBetween(stands, rest.stands)];
      stands = rest.stands;
      const centre = middle();
      if (eyes.every((eye) => hiddenByPlanet(centre, eye))) {
        placed = undefined;
        legs = [];
        return;
      }
      const rolls = rollOf(throe, elapsed);
      const liftedBefore = lifts;
      lifts = lifts && liftedOn(lifts, rest.stands === 1, seconds);
      if (liftedBefore && (lifts === null || liftedBefore.share === 0) && lifts?.share !== 0) steps = [...steps, { leg: liftedBefore.leg, kind: lifts ? 'lifts' : 'lands', at: body.steps.foot(liftedBefore.leg, travelled).toe }];
      watching = { ...watching, share: Math.max(0, Math.min(1, watching.share + ((watching.isWatching ? 1 : -1) * seconds) / GIANT_ANSWERS.watches.seconds)) };
      const now = body.pose(travelled, elapsed, {
        ...rest, rolls, headRolls: rolls * (throe?.head ?? 1),
        watches: watching.at && watching.share > 0 ? { at: watching.at, share: easedIn(watching.share) } : null,
        lifts: lifts && { leg: lifts.leg, share: easedIn(lifts.share), kick: kickOf(lifts) },
      });
      if (placed) loose.step(now, windAt(centre), seconds);
      else loose.settle(now);
      legs = wade(now, placed, seconds);
      placed = now;
    },
    keep: () => {
      const kept = { travelled, elapsed, legs, stands, pace, throe, lifts, watching };
      const placedKept = placed && keepPlaced(placed);
      const restoreLoose = placed && loose.keep();
      return () => {
        ({ travelled, elapsed, legs, stands, pace, throe, lifts, watching } = kept);
        placed = placedKept?.();
        steps = [];
        restoreLoose?.();
      };
    },
  };
}

export function createGiantPair(asset: GiantAsset, terrain: GiantTerrain, route: Route): GiantPair {
  const blocksOn = createSkinBlocks(asset);
  const giants = [route, mirroredRoute(route)].map((each) => createGiant(asset, each, terrain, blocksOn));
  const rest = createRest();
  return {
    giants,
    attend: rest.attend,
    skip: (metres) => giants.forEach((giant) => giant.skip(metres)),
    step: (seconds, windAt, eyes) => {
      const now = rest.step(seconds, giants.some((giant) => giant.wantsToStand()));
      giants.forEach((giant) => giant.step(seconds, windAt, eyes, now));
    },
    keep: () => {
      const restores = [rest.keep(), ...giants.map((giant) => giant.keep())];
      return () => restores.forEach((restore) => restore());
    },
  };
}
