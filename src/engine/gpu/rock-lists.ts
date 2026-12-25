/** @central Which rocks a lens sees and how finely each is drawn. Rocks too small for their distance, below the horizon or outside the view are passed over; the rest are sorted into one run for each model and fineness. ROCK_SEEN holds how small is too small, and from which size on a rock is drawn finer. Mesas and pillars stay at their finest for anyone on foot and grow plainer only from the air and from space. */
import { sphereTouches, type Plane } from '../math/frustum.ts';
import { add, distanceBetween, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { Rock } from '../world/rocks.ts';
import { ROCK_KINDS, ROCK_NAMES, ROCK_VARIANTS } from '../world/rock-shapes.ts';
import { PLANET } from '../world/terrain-params.ts';

export const ROCK_SEEN = {
  smallestAngle: 0.0035,
  loose: { finestAngle: 0.09, middleAngle: 0.022 },
  giants: { finestAngle: 0.03, middleAngle: 0.016 },
  giantsFrom: 5,
} as const;

export const ROCK_FINENESS = [1, 2, 4] as const;
export const ROCK_INSTANCE_FLOATS = 12;

export interface RockLens {
  readonly eye: Vec3;
  readonly planes: readonly Plane[];
  readonly within?: number;
}

export interface RockRun {
  readonly model: number;
  readonly fineness: number;
  readonly first: number;
  readonly count: number;
}

export interface RockLists {
  readonly sort: (rocks: readonly Rock[], lens: RockLens) => readonly RockRun[];
  readonly data: () => Float32Array<ArrayBuffer>;
  readonly count: () => number;
}

const MODEL_COUNT = ROCK_NAMES.length * ROCK_VARIANTS;

export function finenessOf({ kind, reach, top }: Pick<Rock, 'kind' | 'reach' | 'top'>, metres: number): number {
  const { finestAngle, middleAngle } = ROCK_KINDS[kind].reach >= ROCK_SEEN.giantsFrom ? ROCK_SEEN.giants : ROCK_SEEN.loose;
  const angle = Math.max(reach, top / 2) / metres;
  if (angle > finestAngle) return 0;
  return angle > middleAngle ? 1 : 2;
}

function isBelowHorizon(rock: Rock, eyeUp: Vec3, eyeSees: number): boolean {
  const apart = Math.acos(Math.min(1, Math.max(-1, dot(rock.up, eyeUp))));
  return apart > eyeSees + Math.acos(Math.min(1, PLANET.radius / (length(rock.foot) + rock.top))) + rock.reach / PLANET.radius;
}

export function createRockLists(): RockLists {
  const lists = Array.from({ length: MODEL_COUNT * ROCK_FINENESS.length }, (): Rock[] => []);
  let data = new Float32Array(256 * ROCK_INSTANCE_FLOATS);
  let count = 0;
  return {
    sort: (rocks, { eye, planes, within = Infinity }) => {
      const eyeUp = normalize(eye);
      const eyeSees = Math.acos(Math.min(1, PLANET.radius / length(eye)));
      for (const list of lists) list.length = 0;
      count = 0;
      for (const rock of rocks) {
        const metres = Math.max(0.1, distanceBetween(rock.foot, eye) - rock.reach);
        if (metres > within || rock.reach < metres * ROCK_SEEN.smallestAngle || isBelowHorizon(rock, eyeUp, eyeSees)) continue;
        if (!sphereTouches(planes, add(rock.foot, scale(rock.up, rock.top / 2)), Math.hypot(rock.reach, rock.top / 2))) continue;
        lists[rock.model * ROCK_FINENESS.length + finenessOf(rock, metres)]!.push(rock);
        count += 1;
      }
      if (count * ROCK_INSTANCE_FLOATS > data.length) data = new Float32Array(count * 2 * ROCK_INSTANCE_FLOATS);
      let first = 0;
      return lists.flatMap((list, index): readonly RockRun[] => {
        if (list.length === 0) return [];
        list.forEach(({ foot, size, ahead, own, kind, reach, top }, offset) => data.set([...foot, size, ...ahead, own, ROCK_NAMES.indexOf(kind), reach, top, 0], (first + offset) * ROCK_INSTANCE_FLOATS));
        const run = { model: Math.floor(index / ROCK_FINENESS.length), fineness: index % ROCK_FINENESS.length, first, count: list.length };
        first += list.length;
        return [run];
      });
    },
    data: () => data,
    count: () => count,
  };
}
