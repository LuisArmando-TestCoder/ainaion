/** @central The stone of the great temple as hands and feet meet it: the slabs of the stairway, the courses of the court walls, the plinths and the carved guardians, all as they are laid for the eye (felt-walls.ts). `topAt` is how high a guardian stands over a place, for feet, read from its plain body. */
import { add, distanceBetween, dot, length, scale, sub, type Vec3 } from '../math/vec3.ts';
import { meshTops } from '../mappings/collision/index.ts';
import { MOUNT } from '../world/mount.ts';
import { onTemple, type Temple } from '../world/temple.ts';
import { CARVINGS, type PlacedCarving, turnedWith } from './carvings.ts';
import type { FeltWalls, StoneFlesh } from './felt-walls.ts';
import { localIn } from '../world/bridges/index.ts';
import { guardianPlaces } from './temple-courts.ts';

export const TEMPLE_FLESH = { stairReaches: 1.5, middle: [0, 0.72, 0], reach: 1.15 } as const;

export interface TempleFlesh extends StoneFlesh {
  readonly topAt: (direction: Vec3) => number;
}

const turnedBack = ({ at, ahead, up, aside }: PlacedCarving, point: Vec3): Vec3 => {
  const away = sub(point, at);
  return [dot(away, ahead), dot(away, up), dot(away, aside)];
};

export function createTempleFlesh(temple: Temple, walls: Pick<FeltWalls, 'of'>): TempleFlesh {
  const figures = guardianPlaces().map((placed) => {
    const carving = CARVINGS[placed.figure]();
    const topOver = meshTops(carving.plain().map(({ at }) => at));
    const middle = add(placed.at, turnedWith(placed, [...TEMPLE_FLESH.middle]));
    return { placed, topOver, middle };
  });
  return {
    outside: (at, within) => (distanceBetween(at, temple.foot) < TEMPLE_FLESH.stairReaches * MOUNT.reach ? walls.of(temple.foot)?.outside(localIn(temple, at), within) : undefined) ?? Infinity,
    topAt: (direction) => {
      const [x, z] = onTemple(temple, direction);
      const figure = figures.find(({ middle }) => Math.hypot(x - middle[0], z - middle[2]) < TEMPLE_FLESH.reach);
      if (!figure) return -Infinity;
      const { placed, topOver, middle } = figure;
      const over = localIn(temple, scale(direction, length(add(temple.foot, scale(temple.up, middle[1])))));
      const [front, , side] = turnedBack(placed, over);
      const high = topOver(front, side);
      if (high === -Infinity) return high;
      return length(add(temple.foot, add(add(scale(temple.ahead, placed.at[0]), add(scale(temple.up, placed.at[1]), scale(temple.aside, placed.at[2]))), frameWay(temple, turnedWith(placed, [front, high, side])))));
    },
  };
}

const frameWay = ({ ahead, up, aside }: Pick<Temple, 'ahead' | 'up' | 'aside'>, [x, y, z]: Vec3): Vec3 => add(scale(ahead, x), add(scale(up, y), scale(aside, z)));
