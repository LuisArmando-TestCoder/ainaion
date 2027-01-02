/** @central Which rocks a lens sees and how finely each is drawn. Rocks too small for their distance, below the horizon or outside the view are passed over; the rest are sorted into one run for each model and level. How finely is decided by size on the screen alone (levels.ts in the geometry engine), counted from the nearest place on the stone's upright heart, so whoever hangs at the top of a cliff sees it as close as it is. Near its end a level settles into the next, and a close level that has only just been laid rises out of the one that stood in for it (`laidOf`), so nothing ever jumps. ROCK_SEEN holds how small is too small. */
import { ROCK_INSTANCE } from './shaders/rock.wgsl.ts';
import { type BodyLevel, levelSeen, type LevelSeen, pixelFrom } from '../mappings/geometry/index.ts';
import { type Place, PLACELESS } from '../mappings/places/index.ts';
import { sphereTouches, type Plane } from '../math/frustum.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Rock } from '../world/rocks.ts';
import { ROCK_NAMES } from '../world/rock-shapes.ts';
import { PLANET } from '../world/terrain-params.ts';

export const ROCK_SEEN = { smallestAngle: 0.0035 } as const;

export const ROCK_INSTANCE_FLOATS = ROCK_INSTANCE.floats;

export interface RockLens {
  readonly eye: Vec3;
  readonly planes: readonly Plane[];
  readonly within?: number;
}

export interface RockRun {
  readonly model: number;
  readonly level: number;
  readonly first: number;
  readonly count: number;
}

export interface RockLists {
  readonly sort: (rocks: readonly Rock[], lens: RockLens) => readonly RockRun[];
  readonly data: () => Float32Array<ArrayBuffer>;
  readonly count: () => number;
}

export interface RockLevels {
  readonly levels: readonly (readonly BodyLevel[])[];
  readonly laidOf: (model: number, seen: LevelSeen) => LevelSeen;
}

export const asSeen: RockLevels['laidOf'] = (_, seen) => seen;

export function metresToRock({ foot, up, top, reach }: Pick<Rock, 'foot' | 'up' | 'top' | 'reach'>, eye: Vec3): number {
  const high = Math.min(top, Math.max(0, dot(sub(eye, foot), up)));
  return Math.max(0, distanceBetween(add(foot, scale(up, high)), eye) - reach);
}

function isBelowHorizon(rock: Rock, eyeUp: Vec3, eyeSees: number): boolean {
  const apart = Math.acos(Math.min(1, Math.max(-1, dot(rock.up, eyeUp))));
  return apart > eyeSees + Math.acos(Math.min(1, PLANET.radius / (length(rock.foot) + rock.top))) + rock.reach / PLANET.radius;
}

interface ShownRock {
  readonly rock: Rock;
  readonly stands: number;
}

export function createRockLists({ levels, laidOf }: RockLevels, placeOf: (rock: Rock) => Place = () => PLACELESS): RockLists {
  const lists = levels.map((each) => each.map((): ShownRock[] => []));
  let data = new Float32Array(256 * ROCK_INSTANCE_FLOATS);
  let count = 0;
  return {
    sort: (rocks, { eye, planes, within = Infinity }) => {
      const eyeUp = normalize(eye);
      const eyeSees = Math.acos(Math.min(1, PLANET.radius / length(eye)));
      for (const list of lists.flat()) list.length = 0;
      count = 0;
      for (const rock of rocks) {
        const metres = metresToRock(rock, eye);
        if (metres > within || rock.reach < metres * ROCK_SEEN.smallestAngle || isBelowHorizon(rock, eyeUp, eyeSees)) continue;
        if (!sphereTouches(planes, add(rock.foot, scale(rock.up, rock.top / 2)), Math.hypot(rock.reach, rock.top / 2))) continue;
        const { level, stands } = laidOf(rock.model, levelSeen(levels[rock.model]!, pixelFrom(metres) / rock.size));
        lists[rock.model]![level]!.push({ rock, stands });
        count += 1;
      }
      if (count * ROCK_INSTANCE_FLOATS > data.length) data = new Float32Array(count * 2 * ROCK_INSTANCE_FLOATS);
      let first = 0;
      return lists.flatMap((ofModel, model) => ofModel.flatMap((list, level): readonly RockRun[] => {
        if (list.length === 0) return [];
        list.forEach(({ rock, stands }, offset) => {
          const { foot, size, ahead, own, kind } = rock;
          const { damp, rich, cold, aged } = placeOf(rock);
          data.set([...foot, size, ...ahead, own, ROCK_NAMES.indexOf(kind), stands, 0, 0, damp, rich, cold, aged], (first + offset) * ROCK_INSTANCE_FLOATS);
        });
        const run = { model, level, first, count: list.length };
        first += list.length;
        return [run];
      }));
    },
    data: () => data,
    count: () => count,
  };
}
