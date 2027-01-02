/** @central The stone of the great temple as hands and feet meet it: the slabs of the stairway, the courses of the court walls and the plinths stone by stone (laid-flesh.ts), and the guardians by the formula they are carved by. `topAt` is how high a guardian stands over a place, for feet, read from its plain body. */
import { add, dot, length, scale, sub, type Vec3 } from '../math/vec3.ts';
import { carvedBody, type LayeredBody } from '../mappings/collision/index.ts';
import { MOUNT } from '../world/mount.ts';
import { onTemple, type Temple } from '../world/temple.ts';
import { CARVINGS, type PlacedCarving, turnedWith } from './carvings.ts';
import { createStoneFlesh, shelved, localIn, type StoneFlesh } from './laid-flesh.ts';
import { courtMasses, guardianPlaces } from './temple-courts.ts';
import { templeStones } from './temple-stones.ts';

export const TEMPLE_FLESH = { stairReaches: 1.5, middle: [0, 0.72, 0], reach: 1.15 } as const;

export interface TempleFlesh extends StoneFlesh {
  readonly topAt: (direction: Vec3) => number;
}

const turnedBack = ({ at, ahead, up, aside }: PlacedCarving, point: Vec3): Vec3 => {
  const away = sub(point, at);
  return [dot(away, ahead), dot(away, up), dot(away, aside)];
};

type Triangle = readonly [Vec3, Vec3, Vec3];

const highOver = ([a, b, c]: Triangle, x: number, z: number): number => {
  const turns = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
  const s = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / turns;
  const t = ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) / turns;
  return s >= 0 && t >= 0 && s + t <= 1 ? a[1] + (b[1] - a[1]) * s + (c[1] - a[1]) * t : -Infinity;
};

export function createTempleFlesh(temple: Temple): TempleFlesh {
  const stonesBeside = shelved(templeStones(courtMasses(temple)));
  const laid = createStoneFlesh([{ frame: temple, reach: TEMPLE_FLESH.stairReaches * MOUNT.reach, facesNear: (middle, within) => [stonesBeside(middle, within)] }]);
  const figures = guardianPlaces().map((placed) => {
    const carving = CARVINGS[placed.figure]();
    const body: LayeredBody = carvedBody(carving.skinOf('fine'), [...TEMPLE_FLESH.middle], TEMPLE_FLESH.reach);
    const corners = carving.plain();
    const triangles = Array.from({ length: corners.length / 3 }, (_, nth): Triangle => [corners[3 * nth]!.at, corners[3 * nth + 1]!.at, corners[3 * nth + 2]!.at]);
    const middle = add(placed.at, turnedWith(placed, [...TEMPLE_FLESH.middle]));
    return { placed, body, triangles, middle };
  });
  return {
    outside: (at, within) => {
      const local = localIn(temple, at);
      return figures.reduce((least, { placed, body }) => Math.min(least, body.outside(turnedBack(placed, local), within)), laid.outside(at, within));
    },
    topAt: (direction) => {
      const [x, z] = onTemple(temple, direction);
      const figure = figures.find(({ middle }) => Math.hypot(x - middle[0], z - middle[2]) < TEMPLE_FLESH.reach);
      if (!figure) return -Infinity;
      const { placed, triangles, middle } = figure;
      const over = localIn(temple, scale(direction, length(add(temple.foot, scale(temple.up, middle[1])))));
      const [front, , side] = turnedBack(placed, over);
      const high = triangles.reduce((top, triangle) => Math.max(top, highOver(triangle, front, side)), -Infinity);
      if (high === -Infinity) return high;
      return length(add(temple.foot, add(add(scale(temple.ahead, placed.at[0]), add(scale(temple.up, placed.at[1]), scale(temple.aside, placed.at[2]))), frameWay(temple, turnedWith(placed, [front, high, side])))));
    },
  };
}

const frameWay = ({ ahead, up, aside }: Pick<Temple, 'ahead' | 'up' | 'aside'>, [x, y, z]: Vec3): Vec3 => add(scale(ahead, x), add(scale(up, y), scale(aside, z)));
