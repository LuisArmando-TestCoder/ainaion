/** @central How sanctuaries wake, join and regrow. Coming near the outer steps of one makes it climb out of the sea, and the one farthest from it on the planet with it. Touching a mature tree opens a passage between those two: both trees let go of their paint into the sky, and only when most of it is gone do both portals open together. Until they let a body through the trunk still holds the being back, so nobody falls through by touching. The paint leaves embers over the open floor, which stay until the tree is back. A passage is for one use. It shuts at both ends once the being that crossed is past the circle of no return, or walks away without crossing. Where each tree stood a tiny plant is left, which ages only while it is watched, and once it is mature again it is the very tree it was. */
import { dot, normalize, type Vec3 } from '../math/vec3.ts';
import { letsThrough } from '../world/portal-crossing.ts';
import { RUIN_PORTAL } from '../world/ruin-portals.ts';
import { SANCTUARY } from '../world/sanctuary-plan.ts';
import { outermostOf, SEA_RADIUS, type Sanctuary, type Standing } from '../world/sanctuary-site.ts';
import { growthAt, TREE_GROWTH, trunkShareAt } from '../world/tree-growth.ts';
import { TOP_SPEED } from './walker.ts';

const TOUCH_METRES = 1.35;

export const AWAKENING = {
  stirsWithin: 38,
  forgetsBeyond: 73,
  riseSeconds: 11,
  hastiestRiseSeconds: 2.5,
  opensAfterSeconds: 5.6,
  opensSeconds: 1.9,
  opensWithin: SANCTUARY.trunkRadius + TOUCH_METRES,
  hasRisenAt: 2,
  rearmsBeyond: 3,
  dissolveSeconds: 9.5,
  embersFrom: 0.35,
  embersReturnFrom: 0.5,
  noReturnMetres: 9,
  unusedBeyond: 40,
  shutsSeconds: 2.4,
  trunkKeepsClear: 1.2,
  pourGathersSeconds: 0.8,
  pourDrainsSeconds: 4.5,
  dryingSeconds: 38,
} as const;

export interface Waking {
  readonly risen: number;
  readonly pour: number;
  readonly wet: number;
  readonly isAwake: boolean;
  readonly age: number;
  readonly isArmed: boolean;
}

export interface JoinedRuins {
  readonly from: number;
  readonly to: number;
  readonly openFor: number;
  readonly shut: number;
  readonly isCrossed: boolean;
  readonly isShutting: boolean;
}

export interface Ruins {
  readonly wakings: readonly Waking[];
  readonly joined: JoinedRuins | null;
  readonly edges: readonly number[];
}

export interface Witness {
  readonly metres: readonly number[];
  readonly edges: readonly number[];
  readonly watches: (index: number) => boolean;
  readonly hasCrossed: boolean;
  readonly mayShut: boolean;
}

export const ASLEEP: Waking = { risen: 0, pour: 0, wet: 0, isAwake: false, age: TREE_GROWTH.matureAge, isArmed: true };

const clamped = (value: number): number => Math.min(1, Math.max(0, value));
const eased = (share: number): number => share * share * share * (share * (6 * share - 15) + 10);

export function liftOf({ risen }: Pick<Waking, 'risen'>): number {
  return -SANCTUARY.sunk * (1 - eased(risen));
}

export function isMature({ age }: Pick<Waking, 'age'>): boolean {
  return age >= TREE_GROWTH.matureAge;
}

export function opennessOf(joined: JoinedRuins | null): number {
  return joined ? clamped((joined.openFor - AWAKENING.opensAfterSeconds) / AWAKENING.opensSeconds) * (1 - joined.shut) : 0;
}

export function goneOf(joined: JoinedRuins | null): number {
  return joined ? clamped(joined.openFor / AWAKENING.dissolveSeconds) : 0;
}

const isLetThrough = (joined: JoinedRuins | null): boolean => letsThrough({ ...RUIN_PORTAL, openness: opennessOf(joined), isClosing: joined?.isShutting ?? false });

export function embersOf(gone: number, age: number): number {
  if (gone > 0) return clamped((gone - AWAKENING.embersFrom) / (1 - AWAKENING.embersFrom));
  return isMature({ age }) ? 0 : 1 - clamped((growthAt(age) - AWAKENING.embersReturnFrom) / (1 - AWAKENING.embersReturnFrom));
}

const joins = (joined: JoinedRuins | null, index: number): joined is JoinedRuins => joined !== null && (joined.from === index || joined.to === index);

function climbed(waking: Waking, edge: number, before: number, seconds: number): Waking {
  const isAwake = edge < (waking.isAwake ? AWAKENING.forgetsBeyond : AWAKENING.stirsWithin);
  const speed = Math.min(TOP_SPEED, Math.max(0, before - edge) / seconds);
  const hurried = speed / Math.max(1e-3, edge - AWAKENING.hasRisenAt);
  const climb = Math.min(1 / AWAKENING.hastiestRiseSeconds, Math.max(1 / AWAKENING.riseSeconds, edge > AWAKENING.hasRisenAt ? hurried : Infinity));
  const risen = clamped(waking.risen + (isAwake ? climb : -1 / AWAKENING.riseSeconds) * seconds);
  const isMoving = risen !== waking.risen;
  const pour = isMoving ? waking.pour + (1 - waking.pour) * (1 - Math.exp(-seconds / AWAKENING.pourGathersSeconds)) : waking.pour * Math.exp(-seconds / AWAKENING.pourDrainsSeconds);
  return { ...waking, risen, isAwake, pour, wet: isMoving ? 1 : waking.wet * Math.exp(-seconds / AWAKENING.dryingSeconds) };
}

function aged(waking: Waking, metres: number, isWatched: boolean, seconds: number): Waking {
  if (isMature(waking)) return { ...waking, isArmed: waking.isArmed || metres > AWAKENING.opensWithin + AWAKENING.rearmsBeyond };
  const isSprouting = waking.age < TREE_GROWTH.sproutSeconds;
  const isInTheWay = metres < SANCTUARY.trunkRadius + AWAKENING.trunkKeepsClear;
  if (!isSprouting && (!isWatched || isInTheWay || waking.risen < 1)) return waking;
  return { ...waking, age: Math.min(TREE_GROWTH.matureAge, waking.age + seconds) };
}

function keptOpen(joined: JoinedRuins, { metres, hasCrossed, mayShut }: Witness, seconds: number): JoinedRuins {
  const isCrossed = joined.isCrossed || hasCrossed;
  const away = Math.min(metres[joined.from]!, metres[joined.to]!);
  const isShutting = joined.isShutting || (mayShut && away > (isCrossed ? AWAKENING.noReturnMetres : AWAKENING.unusedBeyond));
  return { ...joined, isCrossed, isShutting, openFor: joined.openFor + seconds, shut: isShutting ? clamped(joined.shut + seconds / AWAKENING.shutsSeconds) : 0 };
}

export function ruinsAsleep(count: number): Ruins {
  return { wakings: Array.from({ length: count }, () => ASLEEP), joined: null, edges: Array.from({ length: count }, () => Infinity) };
}

export function stepRuins(ruins: Ruins, farthest: readonly number[], witness: Witness, seconds: number): Ruins {
  const { metres, edges } = witness;
  const calls = (index: number, caller: number): boolean => farthest[caller] === index && ruins.wakings[caller]!.isArmed && isMature(ruins.wakings[caller]!);
  const reachOf = (index: number, from: readonly number[]): number => {
    if (joins(ruins.joined, index)) return Math.min(from[ruins.joined.from]!, from[ruins.joined.to]!);
    return Math.min(...from.filter((_, caller) => caller === index || calls(index, caller)));
  };
  const wakings = ruins.wakings.map((waking, index) => {
    const climbing = climbed(waking, reachOf(index, edges), reachOf(index, ruins.edges), seconds);
    return joins(ruins.joined, index) ? climbing : aged(climbing, metres[index]!, witness.watches(index), seconds);
  });
  if (ruins.joined) {
    const joined = keptOpen(ruins.joined, witness, seconds);
    if (joined.shut < 1) return { wakings, joined, edges };
    return { wakings: wakings.map((waking, index) => (joins(joined, index) ? { ...waking, age: 0, isArmed: false } : waking)), joined: null, edges };
  }
  const opener = wakings.findIndex((waking, index) => isMature(waking) && waking.isArmed && metres[index]! < AWAKENING.opensWithin && waking.risen === 1 && wakings[farthest[index]!]!.risen === 1);
  const joined = opener < 0 ? null : { from: opener, to: farthest[opener]!, openFor: 0, shut: 0, isCrossed: false, isShutting: false };
  return { wakings, joined, edges };
}

export interface RuinShown {
  readonly lift: number;
  readonly pour: number;
  readonly wet: number;
  readonly growth: number;
  readonly gone: number;
  readonly still: number;
  readonly embers: number;
}

export interface Awakenings {
  readonly step: (being: Vec3, watches: (index: number) => boolean, mayShut: boolean, seconds: number) => void;
  readonly crossed: () => void;
  readonly of: (index: number) => Waking;
  readonly shown: (index: number) => RuinShown;
  readonly joined: () => JoinedRuins | null;
  readonly standing: () => readonly Standing[];
  readonly record: () => readonly Waking[];
  readonly resume: (wakings: readonly Waking[]) => void;
}

export function createAwakenings(sanctuaries: readonly Sanctuary[], farthest: readonly number[]): Awakenings {
  let ruins = ruinsAsleep(sanctuaries.length);
  let hasCrossed = false;
  const metresTo = (being: Vec3, { up }: Sanctuary): number => Math.acos(Math.min(1, dot(normalize(being), up))) * SEA_RADIUS;
  const standingNow = (): readonly Standing[] =>
    sanctuaries.map((sanctuary, index) => ({ sanctuary, lift: liftOf(ruins.wakings[index]!), trunk: joins(ruins.joined, index) && isLetThrough(ruins.joined) ? 0 : trunkShareAt(growthAt(ruins.wakings[index]!.age)) }));
  let standing = standingNow();
  return {
    step: (being, watches, mayShut, seconds) => {
      const metres = sanctuaries.map((sanctuary) => metresTo(being, sanctuary));
      ruins = stepRuins(ruins, farthest, { metres, edges: metres.map((away, index) => away - outermostOf(sanctuaries[index]!)), watches, hasCrossed, mayShut }, seconds);
      hasCrossed = false;
      standing = standingNow();
    },
    crossed: () => {
      hasCrossed = true;
    },
    of: (index) => ruins.wakings[index]!,
    shown: (index) => {
      const waking = ruins.wakings[index]!;
      const joined = joins(ruins.joined, index) ? ruins.joined : null;
      const gone = goneOf(joined);
      return { lift: liftOf(waking), pour: waking.pour, wet: waking.wet, growth: growthAt(waking.age), gone, still: 1 - (joined?.shut ?? 0), embers: embersOf(gone, waking.age) };
    },
    joined: () => ruins.joined,
    standing: () => standing,
    record: () => ruins.wakings,
    resume: (wakings) => {
      if (wakings.length !== sanctuaries.length) return;
      ruins = { ...ruinsAsleep(sanctuaries.length), wakings };
      standing = standingNow();
    },
  };
}
