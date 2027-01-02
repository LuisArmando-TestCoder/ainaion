/** @central What every shape of a chalet is told when it is laid, and how what it lays is turned and put in its place. A `Laying` says how wide a pixel is, which dice the solid got, what stands among the same things and where feet go; a shape answers by handing its corners to `emit`. */
import { stillStands } from '../../mappings/geometry/index.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { CHALET_FINISHES, type FinishName, type House, type Matter, type Solid } from '../../world/chalet/index.ts';

export type Pair = readonly [number, number];

const MASONRY: readonly Matter[] = ['rubble', 'soot'];
const WOODEN: readonly Matter[] = ['timber', 'bark'];
const isOneOf = (finish: FinishName, matters: readonly Matter[]): boolean => matters.includes(CHALET_FINISHES[finish].made);
export const isMasonry = (finish: FinishName): boolean => isOneOf(finish, MASONRY);
export const isWooden = (finish: FinishName): boolean => isOneOf(finish, WOODEN);

export interface Corner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly on: Pair;
  readonly grain?: Vec3;
}

export type Grained = (at: Vec3) => Vec3;

export type Emit = (corners: readonly Corner[]) => void;

export interface Laying {
  readonly house: House;
  readonly pixel: number;
  readonly own: number;
  readonly among: readonly Solid[];
  readonly trodden: (at: Vec3) => number;
  readonly emit: Emit;
}

export const isWorth = (height: number, pixel: number): boolean => stillStands(height, pixel) > 0.5;

export type Pose = Pick<Solid, 'at' | 'turn'> & { readonly leans?: number };

function wayOf({ turn = 0, leans = 0 }: Pose): (v: Vec3) => Vec3 {
  const [cos, sin, up, over] = [Math.cos(turn), Math.sin(turn), Math.cos(leans), Math.sin(leans)];
  return ([x, y, z]) => {
    const [ahead, high] = [x * up - y * over, x * over + y * up];
    return [ahead * cos - z * sin, high, ahead * sin + z * cos];
  };
}

export const placedBy = ({ at, ...pose }: Pose): ((v: Vec3) => Vec3) => {
  const way = wayOf({ at, ...pose });
  return (v) => {
    const [x, y, z] = way(v);
    return [x + at[0], y + at[1], z + at[2]];
  };
};

export function posed(pose: Pose, emit: Emit, grained?: Grained): Emit {
  const [way, place] = [wayOf(pose), placedBy(pose)];
  return (corners) => emit(corners.map(({ at, normal, on, grain = grained?.(at) }) => {
    const [placed, turned] = [place(at), way(normal)];
    return grain ? { at: placed, normal: turned, on, grain } : { at: placed, normal: turned, on };
  }));
}
