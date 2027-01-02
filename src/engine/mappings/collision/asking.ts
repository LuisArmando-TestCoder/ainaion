/** @central What is asked of a body besides how far its skin is. `metTowards` goes from a point in a direction and says after how many metres it meets the skin: the top of a seat is that question asked downward. It steps as far as the body says is free, and where that is less than `every` it goes on to the next of its marks, so a thing thinner than that may be missed. Marks that stay where they are in the world make whoever asks from a little higher or lower get the same answer. `hasRoom` says whether an upright box is free of a body, by halving the box until every part is settled. */
import { add, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Outside, TOUCHED_BODY } from './body.ts';

export const ASKING = { settles: 0.002, stride: 1, onMark: 1e-6, leastRoom: 0.02 } as const;

interface Touchable {
  readonly outside: Outside;
  readonly meets?: (from: Vec3, way: Vec3, reach: number) => number | undefined;
}

export interface Marks {
  readonly every: number;
  readonly first: number;
}

const EXACT: Marks = { every: ASKING.settles, first: 0 };

export function metTowards({ outside, meets }: Touchable, from: Vec3, way: Vec3, reach: number, { every, first }: Marks = EXACT): number | undefined {
  if (meets) return meets(from, way, reach);
  const freeAt = (metres: number, within: number): number => outside(add(from, scale(way, metres)), within);
  const settledIn = (free: number, met: number): number => {
    if (met - free <= ASKING.settles) return free;
    const middle = (free + met) / 2;
    return freeAt(middle, TOUCHED_BODY.asksNoFurther) <= 0 ? settledIn(free, middle) : settledIn(middle, met);
  };
  let last = 0;
  for (let metres = 0; metres <= reach; ) {
    const free = freeAt(metres, Math.min(ASKING.stride, reach - metres) + ASKING.settles);
    if (free <= 0) return settledIn(last, metres);
    last = metres;
    metres = free >= every ? metres + free : first + (Math.floor((metres - first) / every + ASKING.onMark) + 1) * every;
  }
  return undefined;
}

export function hasRoom(body: Touchable, at: Vec3, half: Vec3): boolean {
  const size = length(half);
  const free = body.outside(at, size);
  if (free >= size) return true;
  if (free <= 0) return false;
  if (size <= ASKING.leastRoom) return true;
  const axis = half.indexOf(Math.max(...half));
  const aside: Vec3 = [axis === 0 ? half[0] / 2 : 0, axis === 1 ? half[1] / 2 : 0, axis === 2 ? half[2] / 2 : 0];
  const piece = sub(half, aside);
  return hasRoom(body, add(at, aside), piece) && hasRoom(body, sub(at, aside), piece);
}
