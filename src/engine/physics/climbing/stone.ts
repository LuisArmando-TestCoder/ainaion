/** @central Everything that stands still as something to climb: cliffs, cave walls, roofs, trunks and masonry, anything a `Ground` calls solid. Nothing is prepared; a palm feels for the stone where a hand or foot wants to be. A wall that is met on the way is climbed onto, an edge that is passed is reached round, so a wall, the roof above it and the lip at its end are one way. */
import { NO_TURN } from '../../math/quaternion.ts';
import { add, cross, dot, length, normalize, scale, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { createFeel, feltBy, solidIn, type Solids, type SurfacePoint } from '../surface.ts';
import type { Climbable } from './climbable.ts';
import type { Hide, Touched } from './hold.ts';
import { NATURES } from './plan.ts';

export const STONE_HOLDS = { lifts: [0.22, 0.1, 0.04], deepest: 0.35, wraps: 0.12, corners: 2, farthestRound: 0.95, farthestJump: 0.6, tooGentle: 0.5, feelsEvery: 6, overHull: 0.05, intoLedge: 0.45, fromLedge: 1.2 } as const;

type Way = readonly [ahead: number, up: number, aside: number];

const WAYS: readonly Way[] = [[1, 0, 0], [0.7, 0.7, 0], [0, 1, 0], [0.8, -0.6, 0]];
const WIDER_WAYS: readonly Way[] = [[0.75, 0, 0.66], [0.75, 0, -0.66], [0.5, -0.87, 0], [0.45, -0.75, 0.48], [0.45, -0.75, -0.48]];


export function createStoneHide(ground: Solids): Hide {
  const { stones, wood } = ground;
  const resting = ({ at, normal }: Pick<SurfacePoint, 'at' | 'normal'>): Touched => {
    const place = wood?.carries?.(at);
    const touched: Touched = { contact: { rest: { at, normal }, bone: 0, nowOn: () => (place ? { ...touched, at: place() } : touched) }, at, normal, turn: NO_TURN };
    return touched;
  };
  const holds = solidIn(ground);
  const isInside = stones ? feltBy((point) => holds(point) || stones.bears(point), { freeAt: ground.freeAt, isInLand: holds.isInLand && ((point) => holds.isInLand!(point) || stones.bears(point)) }) : holds;
  const feel = createFeel(isInside);
  const feelsExactly = createFeel(holds);

  const along = ({ at, normal }: Pick<SurfacePoint, 'at' | 'normal'>, moved: Vec3, within: number, corners: number): SurfacePoint | null => {
    const flat = tangentPart(moved, normal);
    const far = length(flat) > 0 ? length(moved) : 0;
    const lift = STONE_HOLDS.lifts.find((high) => !isInside(add(at, scale(normal, high))));
    if (lift === undefined) return null;
    const over = add(at, scale(normal, lift));
    if (far === 0) return feel(over, scale(normal, -1), lift + within);
    const way = normalize(flat);
    const onward = (met: SurfacePoint, toward: Vec3, left: number): SurfacePoint | null => (corners > 0 && left > 0 ? along(met, scale(normalize(tangentPart(toward, met.normal)), left), within, corners - 1) ?? met : met);
    const wall = feel(over, way, far + lift);
    if (wall) return onward(wall, normal, far - wall.gap);
    const goal = add(over, scale(way, far));
    const under = feel(goal, scale(normal, -1), lift + within);
    if (under) return under;
    const round = feel(add(goal, scale(normal, -lift - STONE_HOLDS.wraps)), scale(way, -1), far + lift);
    return round && onward(round, scale(normal, -1), round.gap - STONE_HOLDS.wraps);
  };

  const ontoHull = (under: SurfacePoint): SurfacePoint => feel(add(under.at, scale(under.normal, STONE_HOLDS.fromLedge)), scale(under.normal, -1), STONE_HOLDS.fromLedge) ?? under;

  return {
    farthestRound: STONE_HOLDS.farthestRound,
    farthestJump: STONE_HOLDS.farthestJump,
    isInside: holds,
    grips: (from, moved, within) => {
      const met = along(from, moved, Math.min(within, STONE_HOLDS.deepest), STONE_HOLDS.corners);
      if (!met || !stones) return met && resting(met);
      const exact = feelsExactly(add(met.at, scale(met.normal, STONE_HOLDS.overHull)), scale(met.normal, -1), STONE_HOLDS.overHull + STONE_HOLDS.intoLedge);
      return exact && resting(exact);
    },
    nearest: (at, within, _, facing) => {
      const up = normalize(at);
      const beside = cross(facing, up);
      const nearestOf = (ways: readonly Way[], feels = feel): SurfacePoint | undefined => {
        const felt = ways.flatMap(([ahead, rises, aside]) => feels(at, add(add(scale(facing, ahead), scale(up, rises)), scale(beside, aside)), within) ?? []);
        return felt.filter(({ normal }) => dot(normal, up) < STONE_HOLDS.tooGentle).sort((a, b) => a.gap - b.gap)[0];
      };
      const nearest = nearestOf(WAYS) ?? nearestOf(WIDER_WAYS);
      if (nearest) return resting(nearest);
      const under = stones?.near(up, within) && nearestOf(WAYS, feelsExactly);
      return under ? resting(ontoHull(under)) : null;
    },
    beside: (from, moved, within) => {
      const met = along(from, moved, Math.min(within, STONE_HOLDS.deepest), STONE_HOLDS.corners);
      return met && resting(met);
    },
  };
}

export function stoneToClimb(ground: Solids): Climbable {
  const hide = createStoneHide(ground);
  return { name: 'stone', metres: 0, nature: NATURES.stone, zoneOf: () => 'back', notices: () => undefined, limbs: () => [], coatAt: () => null, hide: { grow: () => hide }, perch: () => null, isAwake: () => true, middle: () => [0, 0, 0], bones: () => [], stir: () => undefined };
}
