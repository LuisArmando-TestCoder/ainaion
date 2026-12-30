/** @central The two giants in this world: what their journey must keep clear of, the waves their legs make, and what is heard of them. Everything built is an obstacle: gardens, sanctuaries with their stairs and shore, the tree of light and the fields of pillars. */
import type { GiantAsset } from '../life/giant/rig.ts';
import { type Obstacle, planRoutePatiently, type Route, routeThrough } from '../life/giant/route.ts';
import { createNetPatiently } from '../math/even-net.ts';
import type { Restore } from '../math/restore.ts';
import { hurried, type Patient } from '../math/patience.ts';
import { createGiantPair, type Giant, type GiantStep, type LegInWater } from '../life/giant/pair.ts';
import { LEG_NAMES, type LegName } from '../life/giant/plan.ts';
import { sheddingFeet, type SheddingFoot, shedNow } from '../life/giant/shed-water.ts';
import { nearestOn } from '../math/capsule.ts';
import { distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { biomesOf } from '../world/biome.ts';
import { GARDENS, gardenSites } from '../world/garden-sites.ts';
import { GLOW_TREE } from '../world/glow-tree.ts';
import { clearingsOf } from '../world/sanctuary-ground.ts';
import { type Planet, surfaceRadius } from '../world/planet.ts';
import { type GroundKind, groundKindAt } from '../world/ground-kind.ts';
import { inPillarField } from '../world/sand-landmarks.ts';
import { createHeightGrid, type HeightGrid } from '../world/height-grid.ts';
import { ledRoundMount } from '../world/mount.ts';
import { sierraLift } from '../world/sierra.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { FIRST_PLANET_BEFORE_THE_MOUNT } from '../world/planets/first-planet.ts';
import { PLANET, TERRAIN } from '../world/terrain-params.ts';
import { ledCompany, type LedThing, rodAlong } from './led-bodies.ts';
import { type Being, type Company, MATTERS } from './rigid-bodies.ts';
import type { RippleField } from './ripples.ts';
import { giantPrintIn } from './trodden.ts';

export const GIANT_OBSTACLES = { hedge: 1, netSplits: 5, pillarMargin: -0.06, pillarSand: 0.6, pillarReach: 9 } as const;
export const GIANT_WAVES = {
  lands: { strength: 4, size: 13 },
  lifts: { strength: 2.4, size: 10 },
  drags: { strength: 1.8, size: 7 },
  fullDepth: 0.8,
  shallowest: 0.45,
  dragSeconds: 0.9,
  slowestDrag: 3,
} as const;

export const GIANT_BODIES = { within: 30 } as const;

export function giantsAsBodies(giants: readonly Giant[]): Company {
  return ledCompany(({ at }: Being): readonly LedThing[] => giants.flatMap((giant, own) => giant.capsules().flatMap((limb, index) => {
    if (distanceBetween(nearestOn(limb, at), at) > GIANT_BODIES.within) return [];
    const rod = rodAlong({ from: limb.from, toward: limb.to, metres: distanceBetween(limb.from, limb.to), radius: (limb.fromRadius + limb.toRadius) / 2 });
    return [{ key: `${own}:${index}`, layer: 'bulk', matter: MATTERS.flesh, ...rod }];
  })));
}

export interface GiantStepHeard {
  readonly kind: GiantStep['kind'];
  readonly at: Vec3;
  readonly waterDepth: number;
  readonly ground: GroundKind;
}

export interface GiantHeard {
  readonly position: Vec3;
  readonly steps: readonly GiantStepHeard[];
  readonly wading: number;
  readonly shed: number;
}

export interface Giants {
  readonly attend: (to: Vec3 | null) => void;
  readonly skip: (metres: number) => void;
  readonly each: readonly Giant[];
  readonly step: (seconds: number, now: number, windAt: (at: Vec3) => Vec3, eyes: readonly Vec3[]) => void;
  readonly shedding: (secondsAgo: number) => readonly SheddingFoot[];
  readonly heard: () => readonly GiantHeard[];
  readonly keep: () => Restore;
}

const beforeTheMount = (seed: number): PlanetPlan => ({ recipe: FIRST_PLANET_BEFORE_THE_MOUNT, seed });
const { biomeAt: biomeBefore } = biomesOf(FIRST_PLANET_BEFORE_THE_MOUNT);

function* pillarFields(planet: Planet, before: HeightGrid): Patient<readonly Obstacle[]> {
  const isField = (up: Vec3): boolean => {
    if (!inPillarField(up, planet.seed, GIANT_OBSTACLES.pillarMargin)) return false;
    const radius = PLANET.radius + before.heightAt(up);
    return radius > PLANET.radius + TERRAIN.seaLevel && biomeBefore(scale(up, radius), up, planet.seed).sand > GIANT_OBSTACLES.pillarSand;
  };
  const fields: Obstacle[] = [];
  for (const up of (yield* createNetPatiently(GIANT_OBSTACLES.netSplits)).places) {
    if (isField(up)) fields.push({ up, radius: GIANT_OBSTACLES.pillarReach });
    yield;
  }
  return fields;
}

export const structuresOn = (planet: Planet, tree: Vec3): readonly Obstacle[] => hurried(structuresPatiently(planet, tree, createHeightGrid(beforeTheMount(planet.seed))));

function* structuresPatiently(planet: Planet, tree: Vec3, before: HeightGrid): Patient<readonly Obstacle[]> {
  return [
    ...gardenSites(planet.seed).map(({ centre }) => ({ up: normalize(centre), radius: GARDENS.radius + GIANT_OBSTACLES.hedge })),
    ...clearingsOf(planet.seed),
    { up: tree, radius: GLOW_TREE.clearing },
    ...(yield* pillarFields(planet, before)),
  ];
}

const waterRadius = PLANET.radius + TERRAIN.seaLevel;

export const giantRoute = (planet: Planet, tree: Vec3): Route => hurried(giantRoutePatiently(planet, tree));

export function* giantRoutePatiently(planet: Planet, tree: Vec3): Patient<Route> {
  const before = createHeightGrid(beforeTheMount(planet.seed));
  const { points } = yield* planRoutePatiently({ under: (up) => ({ radius: PLANET.radius + before.heightAt(up) - sierraLift(up, planet.seed) }), waterRadius }, yield* structuresPatiently(planet, tree, before), PLANET.radius, planet.seed);
  return routeThrough(ledRoundMount(planet.seed, points));
}

export function createGiants(asset: GiantAsset, planet: Planet, tree: Vec3, ripples: RippleField, route: Route = giantRoute(planet, tree)): Giants {
  const terrain = { under: (up: Vec3) => ({ radius: surfaceRadius(planet, up) }), waterRadius, printAt: (up: Vec3) => giantPrintIn(groundKindAt(planet, up)) };
  const pair = createGiantPair(asset, terrain, route);
  let dragged: readonly Map<LegName, number>[] = pair.giants.map(() => new Map<LegName, number>());

  const wave = (at: Vec3, { strength, size }: { readonly strength: number; readonly size: number }, share: number, now: number): void => ripples.add(scale(normalize(at), waterRadius), now, strength * share, size);
  const depthAt = (at: Vec3): number => Math.max(0, waterRadius - surfaceRadius(planet, normalize(at)));
  const waveOf = (legs: readonly LegInWater[], steps: readonly GiantStep[], last: Map<LegName, number>, now: number): void => {
    steps.forEach(({ leg, at, kind }) => {
      const depth = depthAt(at);
      if (depth <= 0) return;
      last.set(leg, now);
      wave(at, GIANT_WAVES[kind], Math.max(GIANT_WAVES.shallowest, Math.min(1, depth / GIANT_WAVES.fullDepth)), now);
    });
    legs.forEach(({ leg, at, speed }) => {
      if (speed < GIANT_WAVES.slowestDrag || now - (last.get(leg) ?? -Infinity) < GIANT_WAVES.dragSeconds) return;
      last.set(leg, now);
      wave(at, GIANT_WAVES.drags, 1, now);
    });
  };
  const heardOf = ({ at, kind }: GiantStep): GiantStepHeard => ({ kind, at, waterDepth: depthAt(at), ground: groundKindAt(planet, normalize(at)) });

  return {
    each: pair.giants,
    attend: pair.attend,
    skip: pair.skip,
    keep: () => {
      const kept = dragged.map((legs) => new Map(legs));
      const restorePair = pair.keep();
      return () => {
        dragged = kept;
        restorePair();
      };
    },
    step: (seconds, now, windAt, eyes) => {
      pair.step(seconds, windAt, eyes);
      pair.giants.forEach((giant, index) => giant.isAwake() && waveOf(giant.legsInWater(), giant.steps(), dragged[index]!, now));
    },
    shedding: (secondsAgo) => pair.giants.filter((giant) => giant.isAwake()).flatMap((giant) => sheddingFeet(giant, depthAt, secondsAgo)),
    heard: () => pair.giants.map((giant) => ({
      position: giant.middle(),
      steps: giant.steps().map(heardOf),
      wading: Math.max(0, ...giant.legsInWater().map(({ speed }) => speed)),
      shed: Math.max(0, ...LEG_NAMES.map((leg) => shedNow(giant, leg, depthAt))),
    })),
  };
}

