/** @central Offers spots on the bare rock of the rift floor and the deep caves, so whatever lies or grows there is strewn by one rule: on the very triangles one walks on, never on a trail, in a room, before a door, in the temple or round the tree of light. `brightAt` tells how much day reaches a spot. */
import type { Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { metresToFarTrail } from '../../world/roots/far-cave.ts';
import { FAR_TEMPLE } from '../../world/roots/far-temple.ts';
import { farShareAt } from '../../world/roots/far-zone.ts';
import { GREAT_CAVE, passageAt } from '../../world/roots/great-cave.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import type { PlacedOn } from '../../world/placement-rules.ts';
import { FAR_WATER, isUnderFarWater, pastFarWater } from '../../world/roots/far-water.ts';
import { isUnderWater, pastStream, RIFT_WATER } from '../../world/roots/rift-water.ts';
import type { RootPlan, Spot } from '../../world/roots/root-plan.ts';
import { roomHolding } from '../../world/roots/rooms.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { DAY_LIGHTS } from './cave-sight.ts';
import type { RootSolid } from './root-mesh.ts';

export const CAVE_SPOTS = { under: -112, trail: 2.6, rooms: 3, door: 9, temple: 9, tree: 14, lotuses: 48, darkest: 0.06, brightest: 0.5, inRift: 0.75, damp: { within: 9, share: 0.55 } } as const;

const C = CAVE_SPOTS;

export interface CaveSpot {
  readonly at: Spot;
  readonly on: PlacedOn;
  readonly toTrail: number;
}

export interface Strewn {
  readonly perSquare: number;
  readonly level: number;
  readonly seed: number;
}

export function brightAt([x, y, z]: Spot): number {
  const { box } = GREAT_CAVE;
  const isGreat = y < box.max[1] && x > box.min[0] && x < box.max[0] && z > box.min[2] && z < box.max[2];
  if (!isGreat && farShareAt([x, y, z]) === 0) return C.inRift;
  const day = Math.max(...DAY_LIGHTS.map(({ at, shines }) => shines ** 2 / (shines ** 2 + (x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2)));
  return smoothstep(C.darkest, C.brightest, day);
}

function dampAt(at: Spot): number {
  if (isUnderWater(at) || isUnderFarWater(at)) return 1;
  const [x, y, z] = at;
  const past = y < (RIFT_WATER.level + FAR_WATER.level) / 2 ? pastFarWater(x, z) : pastStream(x, z);
  return C.damp.share * (1 - smoothstep(0, C.damp.within, past));
}

const slopeOf = ([x, y, z]: Vec3): number => Math.acos(Math.min(1, y / Math.hypot(x, y, z)));

function metresToTrail(plan: RootPlan, [x, , z]: Spot): number {
  const steps = [...plan.way.points, ...plan.climb.points, ...plan.descent.points].filter(({ at }) => at[1] < C.under + 20);
  const toSteps = Math.min(Infinity, ...steps.map(({ at, girth }) => Math.hypot(at[0] - x, at[2] - z) - girth));
  const { box } = GREAT_CAVE;
  const inGreat = z > box.min[2] && z < box.max[2] ? Math.abs(x - passageAt(z).x) : Infinity;
  return Math.min(toSteps, inGreat, metresToFarTrail(x, z));
}

export function caveSpots(plan: RootPlan, { corners, normals, triangles }: RootSolid, { perSquare, level, seed }: Strewn): readonly CaveSpot[] {
  const dice = diceOf(seed, 3);
  const isKept = (at: Spot): boolean => Math.hypot(...at.map((metres, axis) => metres - plan.pass[axis]!)) < C.door || roomHolding(plan.rooms, at, C.rooms) !== undefined || Math.hypot(at[0] - FAR_TEMPLE.at[0], at[2] - FAR_TEMPLE.at[1]) < C.temple || Math.hypot(at[0] - LIGHT_TREE.at[0], at[2] - LIGHT_TREE.at[1]) < (isUnderFarWater(at) ? C.lotuses : C.tree);
  const spots: CaveSpot[] = [];
  for (let from = 0; from < triangles.length; from += 3) {
    const [a, b, c] = [triangles[from]! * 3, triangles[from + 1]! * 3, triangles[from + 2]! * 3];
    if (corners[a + 1]! > C.under || Math.min(normals[a + 1]!, normals[b + 1]!, normals[c + 1]!) < level) continue;
    const square = Math.abs((corners[b]! - corners[a]!) * (corners[c + 2]! - corners[a + 2]!) - (corners[b + 2]! - corners[a + 2]!) * (corners[c]! - corners[a]!)) / 2;
    const wanted = Math.floor(square * perSquare + dice());
    for (let one = 0; one < wanted; one++) {
      const [u, v] = [Math.sqrt(dice()), dice()];
      const mixed = (of: ArrayLike<number>): Spot => [0, 1, 2].map((axis) => of[a + axis]! * (1 - u) + of[b + axis]! * u * (1 - v) + of[c + axis]! * u * v) as unknown as Spot;
      const at = mixed(corners);
      const toTrail = metresToTrail(plan, at);
      if (toTrail > C.trail && !isKept(at)) spots.push({ at, on: { slope: slopeOf(mixed(normals)), wet: dampAt(at), light: brightAt(at) }, toTrail });
    }
  }
  return spots;
}
