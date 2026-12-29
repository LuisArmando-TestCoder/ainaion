/** @central Everything that stands still as something to climb: cliffs, cave walls, roofs, trunks and masonry, anything a `Ground` calls solid. Nothing is prepared; a palm feels for the stone where a hand or foot wants to be. A wall that is met on the way is climbed onto, an edge that is passed is reached round, so a wall, the roof above it and the lip at its end are one way. */
import { NO_TURN } from '../../math/quaternion.ts';
import { add, dot, length, normalize, scale, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { createFeel, solidIn, type SurfacePoint } from '../surface.ts';
import type { Ground } from '../walker.ts';
import type { Climbable } from './climbable.ts';
import type { Hide, Touched } from './hold.ts';
import { NATURES } from './plan.ts';

export const STONE_HOLDS = { lift: 0.22, deepest: 0.35, wraps: 0.12, corners: 2, farthestRound: 0.95, farthestJump: 0.6, tooGentle: 0.5, feelsEvery: 6 } as const;

const WAYS: readonly (readonly [ahead: number, up: number])[] = [[1, 0], [0.7, 0.7], [0, 1], [0.8, -0.6]];

function resting({ at, normal }: Pick<SurfacePoint, 'at' | 'normal'>): Touched {
  const touched: Touched = { contact: { rest: { at, normal }, bone: 0, nowOn: () => touched }, at, normal, turn: NO_TURN };
  return touched;
}

export function createStoneHide(ground: Pick<Ground, 'under' | 'isSolid'>): Hide {
  const isInside = solidIn(ground);
  const feel = createFeel(isInside);

  const along = ({ at, normal }: Pick<SurfacePoint, 'at' | 'normal'>, moved: Vec3, within: number, corners: number): SurfacePoint | null => {
    const flat = tangentPart(moved, normal);
    const far = length(flat) > 0 ? length(moved) : 0;
    const over = add(at, scale(normal, STONE_HOLDS.lift));
    if (far === 0) return feel(over, scale(normal, -1), STONE_HOLDS.lift + within);
    const way = normalize(flat);
    const onward = (met: SurfacePoint, toward: Vec3, left: number): SurfacePoint | null => (corners > 0 && left > 0 ? along(met, scale(normalize(tangentPart(toward, met.normal)), left), within, corners - 1) ?? met : met);
    const wall = feel(over, way, far + STONE_HOLDS.lift);
    if (wall) return onward(wall, normal, far - wall.gap);
    const goal = add(over, scale(way, far));
    const under = feel(goal, scale(normal, -1), STONE_HOLDS.lift + within);
    if (under) return under;
    const round = feel(add(goal, scale(normal, -STONE_HOLDS.lift - STONE_HOLDS.wraps)), scale(way, -1), far + STONE_HOLDS.lift);
    return round && onward(round, scale(normal, -1), round.gap - STONE_HOLDS.wraps);
  };

  return {
    farthestRound: STONE_HOLDS.farthestRound,
    farthestJump: STONE_HOLDS.farthestJump,
    isInside,
    nearest: (at, within, _, facing) => {
      const up = normalize(at);
      const felt = WAYS.map(([ahead, rises]) => feel(at, add(scale(facing, ahead), scale(up, rises)), within)).filter((point) => point !== null && dot(point.normal, up) < STONE_HOLDS.tooGentle) as SurfacePoint[];
      const [nearest] = felt.sort((a, b) => a.gap - b.gap);
      return nearest ? resting(nearest) : null;
    },
    beside: (from, moved, within) => {
      const met = along(from, moved, Math.min(within, STONE_HOLDS.deepest), STONE_HOLDS.corners);
      return met && resting(met);
    },
  };
}

export function stoneToClimb(ground: Pick<Ground, 'under' | 'isSolid'>): Climbable {
  const hide = createStoneHide(ground);
  return { name: 'stone', metres: 0, nature: NATURES.stone, zoneOf: () => 'back', notices: () => undefined, limbs: () => [], coatAt: () => null, hide: { grow: () => hide }, perch: () => null, isAwake: () => true, middle: () => [0, 0, 0], bones: () => [], stir: () => undefined };
}
