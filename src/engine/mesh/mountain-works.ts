/** @central What people have built on the mountains, as triangles: the steps, the stupas and the flags of a stair rock, and the fence and log steps of one coloured range. Everything is made of flat faces: blocks that may lean inwards, roofs whose corners turn up, turned shapes and hanging cloths. A vertex holds its place, its normal, its colour and its matter. The sizes come from world/stair-rock.ts, world/shrine.ts and world/sierra-trails.ts, which are also what stops and carries a walker. */
import { add, cross, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { FENCE, type SierraTrail } from '../world/sierra-trails.ts';
import { SHRINE } from '../world/shrine.ts';
import { CARVED_STAIR, stairInner, stairOuter, treadHeight } from '../world/stair-rock.ts';
import { block, finished, onPlaza, type Paint, quad, stick, turnedShape, WORK_PAINT, type Works } from './work-shapes.ts';

function flagLine(works: Works, from: Vec3, to: Vec3, sag: number, first: number): void {
  const metres = length(sub(to, from));
  const count = Math.max(3, Math.floor(metres / 0.42));
  const at = (share: number): Vec3 => add(add(from, scale(sub(to, from), share)), [0, -4 * sag * share * (1 - share), 0]);
  const heading = normalize(sub(to, from));
  const facing = normalize(cross(heading, [0, 1, 0]));
  for (let index = 0; index < count; index++) {
    const [a, b] = [at(index / count), at((index + 1) / count)];
    quad(works, [a, b, add(b, [0, 0.022, 0]), add(a, [0, 0.022, 0])], WORK_PAINT.oldTimber, 'cloth', facing);
    const [left, right] = [at((index + 0.12) / count), at((index + 0.88) / count)];
    const blown = scale(facing, 0.07 * Math.sin(index * 2.4 + first));
    const drop: Vec3 = [blown[0], -0.34, blown[2]];
    quad(works, [left, right, add(right, drop), add(left, drop)], WORK_PAINT.flags[(index + first) % 5]!, 'cloth', facing);
  }
}

function steps(works: Works): void {
  const { rise, tall, turn, climbs, wide, parapet } = CARVED_STAIR;
  const count = Math.round(tall / rise);
  const point = (share: number, out: number, height: number): Vec3 => [Math.cos(share * turn) * out, height, Math.sin(share * turn) * out];
  for (let index = 0; index < count; index++) {
    const [from, to] = [(index / count) * climbs, ((index + 1) / count) * climbs];
    const top = treadHeight((from + to) / 2);
    const worn = 0.05 + 0.05 * Math.abs(Math.sin(index * 5.3));
    const [inner, outer, middle] = [stairInner(from) - 0.35, stairOuter(from) - parapet + 0.05, stairOuter(from) - (wide + parapet) / 2];
    const [innerTo, outerTo, middleTo] = [stairInner(to) - 0.35, stairOuter(to) - parapet + 0.05, stairOuter(to) - (wide + parapet) / 2];
    const shade = 0.88 + 0.2 * Math.abs(Math.sin(index * 12.9898));
    const tread = WORK_PAINT.tread.map((value) => value * shade) as unknown as Paint;
    quad(works, [point(from, inner, top), point(from, middle, top - worn * 0.4), point(to, middleTo, top - worn * 0.2), point(to, innerTo, top)], tread, 'stone', [0, 1, 0]);
    quad(works, [point(from, middle, top - worn * 0.4), point(from, outer, top), point(to, outerTo, top), point(to, middleTo, top - worn * 0.2)], tread, 'stone', [0, 1, 0]);
    const back: Vec3 = [Math.sin(from * turn), 0, -Math.cos(from * turn)];
    quad(works, [point(from, inner, top - rise * 1.7), point(from, middle, top - rise * 1.7), point(from, middle, top - worn * 0.4), point(from, inner, top)], WORK_PAINT.riser, 'stone', back);
    quad(works, [point(from, middle, top - rise * 1.7), point(from, outer, top - rise * 1.7), point(from, outer, top), point(from, middle, top - worn * 0.4)], WORK_PAINT.riser, 'stone', back);
  }
}

export function templeWorks(): Float32Array<ArrayBuffer> {
  const works: Works = { data: [] };
  const { stupas, stupa: { reach, spire }, poles, pole, floor, well, upperRoof } = SHRINE;
  steps(works);
  const low = -floor;
  for (const at of stupas) {
    for (const [from, half, tall] of [[-0.2, reach, 0.45], [0.25, reach * 0.84, 0.25], [0.5, reach * 0.7, 0.2]] as const) block(works, onPlaza, { at: [at[0], low + from, at[1]], half: [half * 0.86, half * 0.86], tall }, WORK_PAINT.plaster, 'plaster');
    turnedShape(works, onPlaza, at, ([[0.7, reach * 0.5], [0.95, reach * 0.62], [1.35, reach * 0.66], [1.65, reach * 0.52], [1.8, reach * 0.26]] as const).map(([h, r]) => [low + h, r] as const), 14, WORK_PAINT.plaster, 'plaster');
    block(works, onPlaza, { at: [at[0], low + 1.78, at[1]], half: [0.24, 0.24], tall: 0.32 }, WORK_PAINT.gold, 'gold');
    turnedShape(works, onPlaza, at, ([[2.1, 0.2], [2.9, 0.06], [2.95, 0.19], [3.05, 0.17], [3.15, 0.05], [spire, 0]] as const).map(([h, r]) => [low + h, r] as const), 8, WORK_PAINT.gold, 'gold');
  }
  const ridge = onPlaza(0, well.tall + upperRoof + 0.5, 0);
  poles.forEach(([front, side], index) => {
    stick(works, onPlaza(front, low - 0.3, side), onPlaza(front, low + pole.tall, side), pole.reach * 0.7, WORK_PAINT.timber, 'wood');
    flagLine(works, onPlaza(front, low + pole.tall - 0.1, side), ridge, 1.3, index * 2);
    const [nextFront, nextSide] = poles[(index + 1) % poles.length]!;
    if (index > 0) flagLine(works, onPlaza(front, low + pole.tall - 0.35, side), onPlaza(nextFront, low + pole.tall - 0.35, nextSide), 0.9, index + 1);
  });
  return finished(works);
}

export function trailWorks({ posts, rails, logs }: Pick<SierraTrail, 'posts' | 'rails' | 'logs'>): Float32Array<ArrayBuffer> {
  const works: Works = { data: [] };
  const aged = (index: number): Paint => {
    const share = Math.abs(Math.sin(index * 7.77));
    return WORK_PAINT.timber.map((value, axis) => value + (WORK_PAINT.oldTimber[axis]! - value) * share) as unknown as Paint;
  };
  posts.forEach(({ foot, top }, index) => stick(works, foot, top, FENCE.thick * (0.85 + 0.3 * Math.abs(Math.sin(index * 3.1))), aged(index), 'wood', 6));
  rails.forEach(({ from, to, sag }, index) => {
    const middle = add(scale(add(from, to), 0.5), [0, -sag, 0]);
    const reach = scale(normalize(sub(to, from)), 0.14);
    stick(works, sub(from, reach), middle, FENCE.railThick, aged(index + 50), 'wood', 4);
    stick(works, middle, add(to, reach), FENCE.railThick * 0.9, aged(index + 50), 'wood', 4);
  });
  logs.forEach(([from, to], index) => stick(works, from, to, 0.075, aged(index + 90), 'wood', 6));
  return finished(works);
}
