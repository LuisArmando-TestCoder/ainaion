/** @central What surrounds the bare rock of the rift floor and the deep caves, told to whatever is strewn there: nothing lies on a trail, in a room, before a door, in the temple or round the tree of light. `lightAt` tells how much day reaches a spot, and `wetAt` how near the water is. */
import { distanceBetween } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { toFarTrail } from '../../world/roots/far-cave.ts';
import { FAR_TEMPLE } from '../../world/roots/far-temple.ts';
import { farShareAt } from '../../world/roots/far-zone.ts';
import { GREAT_CAVE, passageAt } from '../../world/roots/great-cave.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import { CAVE_RIVER, FAR_LAKE, isUnder, RIFT_POOL, RIFT_RIVER } from '../../world/roots/cave-rivers.ts';
import type { RootPlan, Spot } from '../../world/roots/root-plan.ts';
import { roomHolding } from '../../world/roots/rooms.ts';
import type { Surroundings } from '../strewn/mesh-spots.ts';
import { DAY_LIGHTS } from './cave-sight.ts';

export const CAVE_SPOTS = { under: -112, trail: 2.6, rooms: 3, door: 9, temple: 9, tree: 14, lotuses: 48, darkest: 0.06, brightest: 0.5, inRift: 0.75, damp: { within: 9, share: 0.55 } } as const;

const C = CAVE_SPOTS;

function brightAt([x, y, z]: Spot): number {
  const { box } = GREAT_CAVE;
  const isGreat = y < box.max[1] && x > box.min[0] && x < box.max[0] && z > box.min[2] && z < box.max[2];
  if (!isGreat && farShareAt([x, y, z]) === 0) return C.inRift;
  const day = Math.max(...DAY_LIGHTS.map(({ at, shines }) => shines ** 2 / (shines ** 2 + (x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2)));
  return smoothstep(C.darkest, C.brightest, day);
}

function dampAt(at: Spot): number {
  if (isUnder(RIFT_RIVER, at) || isUnder(CAVE_RIVER, at)) return 1;
  const [x, y, z] = at;
  const past = (y < (RIFT_POOL.level + FAR_LAKE.level) / 2 ? CAVE_RIVER : RIFT_RIVER).toBank(x, z);
  return C.damp.share * (1 - smoothstep(0, C.damp.within, past));
}

function metresToTrail(plan: RootPlan, [x, , z]: Spot): number {
  const steps = [...plan.way.points, ...plan.climb.points, ...plan.descent.points].filter(({ at }) => at[1] < C.under + 20);
  const toSteps = Math.min(Infinity, ...steps.map(({ at, girth }) => Math.hypot(at[0] - x, at[2] - z) - girth));
  const { box } = GREAT_CAVE;
  const inGreat = z > box.min[2] && z < box.max[2] ? Math.abs(x - passageAt(z).x) : Infinity;
  return Math.min(toSteps, inGreat, toFarTrail(x, z));
}

export const caveSurroundings = (plan: RootPlan): Surroundings => ({
  isInReach: ([, y]) => y <= C.under,
  isKeptClear: (at) => distanceBetween(at, plan.pass) < C.door || roomHolding(plan.rooms, at, C.rooms) !== undefined || Math.hypot(at[0] - FAR_TEMPLE.at[0], at[2] - FAR_TEMPLE.at[1]) < C.temple || Math.hypot(at[0] - LIGHT_TREE.at[0], at[2] - LIGHT_TREE.at[1]) < (isUnder(CAVE_RIVER, at) ? C.lotuses : C.tree),
  toPath: (at) => metresToTrail(plan, at),
  offPath: C.trail,
  wetAt: dampAt,
  lightAt: brightAt,
});
