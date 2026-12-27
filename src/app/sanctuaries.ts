/** @central The sanctuaries as the game runs them: which two are in play (the ones on both sides of a portal nearby, so none vanishes while the camera still follows the being through), how awake they are, where the passage between them stands, whether the being's eye rests on a growing tree, and what the picture, the ears and the water are told about it. */
import { type SanctuaryShown } from '../engine/gpu/index.ts';
import { add, distanceBetween, dot, normalize, scale, type Vec3 } from '../engine/math/index.ts';
import { AWAKENING, type Awakenings, createAwakenings, opennessOf } from '../engine/physics/index.ts';
import { diceOf, farthestRuins, FULL_TURN, fromSanctuary, inFrustum, outermostOf, type Portal, type PortalPair, ruinPortal, rampartOf, type Sanctuary, sanctuariesOf, SEA_RADIUS, type Sight, type Standing, thresholdHeight, toSanctuary } from '../engine/world/index.ts';
import type { Pouring } from './audio/pouring-voice.ts';

export const SANCTUARY_PLAY = {
  buildsWithin: 240,
  seenThroughWithin: 60,
  arrivesFrom: 17,
  ripplesPerSecond: 5,
  ripplesPast: 2.6,
  rippleStrength: 0.8,
  quake: 0.006,
  quakeFadesBy: 45,
  lookUp: 0.12,
  watchedWithin: 45,
  leastSeen: 0.3,
  treeTall: 12,
  seenAt: [0.15, 0.5, 0.9],
} as const;

export interface Watcher {
  readonly viewProjection: ArrayLike<number>;
  readonly eye: Vec3;
  readonly sight: Sight;
  readonly isCaughtUp: boolean;
}

export interface Sanctuaries extends Pick<Awakenings, 'record' | 'resume'> {
  readonly step: (being: Vec3, watcher: Watcher, seconds: number) => void;
  readonly crossed: (pair: PortalPair | null) => void;
  readonly standing: () => readonly Standing[];
  readonly pair: () => PortalPair | null;
  readonly shown: (inPlay?: PortalPair | null) => readonly SanctuaryShown[];
  readonly growths: () => readonly number[];
  readonly risen: () => readonly number[];
  readonly treeSeed: number;
  readonly portals: readonly Portal[];
  readonly pouringAt: (ears: Vec3) => Pouring | null;
  readonly newRipples: () => readonly Vec3[];
  readonly quakeAt: (being: Vec3) => number;
  readonly wayIn: (from: Vec3, radiusUnder: (direction: Vec3) => number) => { readonly at: Vec3; readonly facing: Vec3 } | undefined;
}

const metresBetween = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(normalize(a), normalize(b)))) * SEA_RADIUS;

export function seesPlant(sanctuary: Sanctuary, growth: number, { viewProjection, eye, sight }: Watcher): boolean {
  const foot = thresholdHeight(sanctuary);
  const tall = Math.max(SANCTUARY_PLAY.leastSeen, growth * SANCTUARY_PLAY.treeTall);
  const probes = SANCTUARY_PLAY.seenAt.map((share) => fromSanctuary(sanctuary, [0, foot + tall * share, 0]));
  return distanceBetween(eye, probes[0]!) < SANCTUARY_PLAY.watchedWithin && probes.some((probe) => inFrustum(viewProjection, [probe]) && sight.clear(eye, probe));
}

export function beyondThePortal(being: Vec3, { near, far }: PortalPair): Vec3 | null {
  const [here, there] = distanceBetween(being, near.origin) <= distanceBetween(being, far.origin) ? [near, far] : [far, near];
  return distanceBetween(being, here.origin) < SANCTUARY_PLAY.seenThroughWithin ? there.origin : null;
}

export function createSanctuaries(seed: number): Sanctuaries {
  const all = sanctuariesOf(seed);
  const portals = all.map(ruinPortal);
  const farthest = farthestRuins(all);
  const awakenings = createAwakenings(all, farthest);
  const dice = diceOf(all.length, 170);
  let nearest = 0;
  let stands: Vec3 | null = null;
  let owedRipples = 0;
  const wakingHere = () => awakenings.of(nearest);
  const nearestTo = (at: Vec3): number => all.reduce((best, { up }, index) => (metresBetween(at, up) < metresBetween(at, all[best]!.up) ? index : best), 0);
  const standsNear = (at: Vec3 | null): readonly number[] => (at === null || all.length === 0 ? [] : [nearestTo(at)].filter((index) => metresBetween(at, all[index]!.up) <= SANCTUARY_PLAY.buildsWithin));
  const inReach = (inPlay: PortalPair | null): readonly number[] => {
    const here = standsNear(stands);
    const beyond = standsNear(stands && inPlay && beyondThePortal(stands, inPlay));
    return [...new Set([...here, ...(beyond.length > 0 ? beyond : here.map((index) => farthest[index]!))])];
  };
  return {
    treeSeed: all[0]?.plan.seed ?? seed,
    portals,
    step: (being, watcher, seconds) => {
      if (all.length === 0) return;
      const watches = (index: number): boolean => seesPlant(all[index]!, awakenings.shown(index).growth, watcher);
      awakenings.step(being, watches, watcher.isCaughtUp, seconds);
      stands = being;
      nearest = nearestTo(being);
      owedRipples += wakingHere().pour * SANCTUARY_PLAY.ripplesPerSecond * seconds;
    },
    crossed: (pair) => {
      const joined = awakenings.joined();
      if (joined && pair?.near.origin === portals[joined.from]!.origin) awakenings.crossed();
    },
    standing: awakenings.standing,
    record: awakenings.record,
    resume: awakenings.resume,
    pair: () => {
      const joined = awakenings.joined();
      const openness = opennessOf(joined);
      const isClosing = joined?.isShutting ?? false;
      return joined && { near: { ...portals[joined.from]!, openness, isClosing }, far: { ...portals[joined.to]!, openness, isClosing } };
    },
    shown: (inPlay = null) => {
      const joined = awakenings.joined();
      return (joined && standsNear(stands).length > 0 ? [joined.from, joined.to] : inReach(inPlay)).map((index) => ({ sanctuary: all[index]!, ...awakenings.shown(index), isStirring: awakenings.of(index).risen > 0 }));
    },
    growths: () => all.map((_, index) => awakenings.shown(index).growth),
    risen: () => all.map((_, index) => awakenings.of(index).risen),
    pouringAt: (ears) => {
      const waking = all.length > 0 ? wakingHere() : undefined;
      if (!waking || waking.pour < 0.01) return null;
      const [x, , z] = toSanctuary(all[nearest]!, ears);
      const away = Math.max(1e-3, Math.sqrt(x * x + z * z));
      const { radius } = rampartOf(all[nearest]!.plan);
      return { at: fromSanctuary(all[nearest]!, [(x / away) * radius, 1.5, (z / away) * radius]), flow: waking.pour };
    },
    newRipples: () => {
      const spots: Vec3[] = [];
      for (; owedRipples >= 1; owedRipples -= 1) {
        const angle = dice() * FULL_TURN;
        const reach = outermostOf(all[nearest]!) + SANCTUARY_PLAY.ripplesPast * (0.2 + dice());
        spots.push(fromSanctuary(all[nearest]!, [Math.cos(angle) * reach, 0, Math.sin(angle) * reach]));
      }
      return spots;
    },
    quakeAt: (being) => {
      if (all.length === 0) return 0;
      const { risen } = wakingHere();
      const nearness = Math.max(0, 1 - Math.max(0, metresBetween(being, all[nearest]!.up) - outermostOf(all[nearest]!)) / SANCTUARY_PLAY.quakeFadesBy);
      return risen > 0 && risen < 1 ? SANCTUARY_PLAY.quake * nearness : 0;
    },
    wayIn: (from, radiusUnder) => {
      if (all.length === 0) return undefined;
      const target = all.reduce((best, next) => (dot(next.up, normalize(from)) > dot(best.up, normalize(from)) ? next : best));
      const reach = outermostOf(target) + Math.min(SANCTUARY_PLAY.arrivesFrom, AWAKENING.stirsWithin - 2);
      const spots = target.plan.gates.map((angle) => normalize(fromSanctuary(target, [Math.cos(angle) * reach, 0, Math.sin(angle) * reach])));
      const driest = spots.reduce((best, next) => (Math.min(radiusUnder(next), SEA_RADIUS + 1) > Math.min(radiusUnder(best), SEA_RADIUS + 1) ? next : best));
      return { at: driest, facing: add(target.up, scale(driest, -1)) };
    },
  };
}
