/** @central What people have built on the mountains, as triangles: the steps and the temple of a stair rock, and the fence and log steps of one coloured range. Everything is made of flat faces: blocks that may lean inwards, roofs whose corners turn up, turned shapes and hanging cloths. A vertex holds its place, its normal, its colour and its matter. The sizes come from world/stair-rock.ts, world/shrine.ts and world/sierra-trails.ts, which are also what stops and carries a walker. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { FENCE, type SierraTrail } from '../world/sierra-trails.ts';
import { SHRINE, shrinePoint } from '../world/shrine.ts';
import { CARVED_STAIR, stairInner, stairOuter, treadHeight } from '../world/stair-rock.ts';

export const WORK_VERTEX_FLOATS = 10;
export const WORK_MATTERS = ['stone', 'plaster', 'wood', 'gold', 'cloth'] as const;
type WorkMatter = (typeof WORK_MATTERS)[number];

export const WORK_PAINT = {
  tread: [0.6, 0.5, 0.37],
  riser: [0.36, 0.29, 0.21],
  plaster: [0.86, 0.82, 0.74],
  maroon: [0.3, 0.045, 0.03],
  black: [0.035, 0.028, 0.026],
  beam: [0.36, 0.11, 0.05],
  roof: [0.78, 0.47, 0.1],
  gold: [0.95, 0.62, 0.16],
  timber: [0.33, 0.235, 0.155],
  oldTimber: [0.42, 0.35, 0.27],
  flags: [[0.03, 0.12, 0.5], [0.85, 0.84, 0.8], [0.62, 0.03, 0.025], [0.02, 0.32, 0.09], [0.85, 0.55, 0.03]],
} as const;

type Paint = readonly [number, number, number];

interface Works {
  readonly data: number[];
}

function triangle({ data }: Works, corners: readonly [Vec3, Vec3, Vec3], paint: Paint, matter: WorkMatter, normal = normalize(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0])))): void {
  for (const corner of corners) data.push(...corner, ...normal, ...paint, WORK_MATTERS.indexOf(matter));
}

function quad(works: Works, [a, b, c, d]: readonly [Vec3, Vec3, Vec3, Vec3], paint: Paint, matter: WorkMatter, outward?: Vec3): void {
  const flat = cross(sub(c, a), sub(d, b));
  if (length(flat) < 1e-7) return;
  const normal = outward && dot(flat, outward) < 0 ? scale(normalize(flat), -1) : normalize(flat);
  triangle(works, [a, b, c], paint, matter, normal);
  triangle(works, [a, c, d], paint, matter, normal);
}

type Place = (front: number, height: number, side: number) => Vec3;
const onPlaza: Place = (front, height, side) => {
  const [ahead, aside] = shrinePoint(front, side);
  return [ahead, CARVED_STAIR.tall + height, aside];
};

interface Block {
  readonly at: readonly [front: number, low: number, side: number];
  readonly half: readonly [front: number, side: number];
  readonly tall: number;
  readonly leans?: number;
}

function block(works: Works, place: Place, { at: [front, low, side], half: [deep, wide], tall, leans = 0 }: Block, paint: Paint, matter: WorkMatter): void {
  const corner = (f: number, s: number, isTop: boolean): Vec3 => place(front + f * (deep - (isTop ? leans : 0)), low + (isTop ? tall : 0), side + s * (wide - (isTop ? leans : 0)));
  const middle = place(front, low + tall / 2, side);
  const round = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
  const face = (points: readonly [Vec3, Vec3, Vec3, Vec3]): void => quad(works, points, paint, matter, sub(scale(add(points[0], points[2]), 0.5), middle));
  round.forEach(([f, s], index) => {
    const [nextF, nextS] = round[(index + 1) % 4]!;
    face([corner(f, s, false), corner(nextF, nextS, false), corner(nextF, nextS, true), corner(f, s, true)]);
  });
  const top = round.map(([f, s]) => corner(f, s, true)) as [Vec3, Vec3, Vec3, Vec3];
  face(top);
}

function turnedShape(works: Works, place: Place, [front, side]: readonly [number, number], profile: readonly (readonly [height: number, radius: number])[], sides: number, paint: Paint, matter: WorkMatter): void {
  const point = (level: number, turn: number): Vec3 => {
    const angle = (turn / sides) * 2 * Math.PI;
    return place(front + Math.cos(angle) * profile[level]![1], profile[level]![0], side + Math.sin(angle) * profile[level]![1]);
  };
  for (let level = 0; level + 1 < profile.length; level++) {
    const axis = place(front, (profile[level]![0] + profile[level + 1]![0]) / 2, side);
    for (let turn = 0; turn < sides; turn++) {
      const corners = [point(level, turn), point(level, turn + 1), point(level + 1, turn + 1), point(level + 1, turn)] as const;
      const up = profile[level + 1]![1] - profile[level]![1];
      quad(works, corners, paint, matter, add(sub(scale(add(corners[0], corners[2]), 0.5), axis), [0, up < 0 ? 0.01 : 0, 0]));
    }
  }
}

function stick(works: Works, from: Vec3, to: Vec3, thick: number, paint: Paint, matter: WorkMatter, sides = 5): void {
  const along = normalize(sub(to, from));
  const across = normalize(cross(Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], along));
  const over = cross(along, across);
  const rim = (turn: number): Vec3 => {
    const angle = ((turn + 0.5) / sides) * 2 * Math.PI;
    return add(scale(across, Math.cos(angle) * thick), scale(over, Math.sin(angle) * thick));
  };
  for (let turn = 0; turn < sides; turn++) {
    const [a, b] = [rim(turn), rim(turn + 1)];
    quad(works, [add(from, a), add(from, b), add(to, b), add(to, a)], paint, matter, add(a, b));
    triangle(works, [add(to, a), add(to, b), to], paint, matter, along);
    triangle(works, [add(from, a), add(from, b), from], paint, matter, scale(along, -1));
  }
}

function roof(works: Works, { half: [deep, wide], low, tall, turnsUp, ridge }: { readonly half: readonly [number, number]; readonly low: number; readonly tall: number; readonly turnsUp: number; readonly ridge: number }): void {
  const steps = 8;
  const rows = 4;
  const eave = (side: 0 | 1 | 2 | 3, share: number, row: number): Vec3 => {
    const out = 1 - row / rows;
    const across = share * 2 - 1;
    const isLong = side % 2 === 0;
    const sign = side < 2 ? 1 : -1;
    const [reachOut, reachAlong, ridgeAlong] = isLong ? [deep, wide, ridge] : [wide, deep, 0];
    const height = low + tall * (1 - out) ** 1.55 + turnsUp * Math.abs(across) ** 4 * out ** 2;
    const along = across * (ridgeAlong + (reachAlong - ridgeAlong) * out);
    const outward = sign * (isLong ? reachOut * out : ridge + (reachOut - ridge) * out);
    return isLong ? onPlaza(outward, height, along) : onPlaza(along, height, outward);
  };
  for (const side of [0, 1, 2, 3] as const) {
    for (let step = 0; step < steps; step++) {
      for (let row = 0; row < rows; row++) quad(works, [eave(side, step / steps, row), eave(side, (step + 1) / steps, row), eave(side, (step + 1) / steps, row + 1), eave(side, step / steps, row + 1)], WORK_PAINT.roof, 'gold', [0, 1, 0]);
      const [a, b] = [eave(side, step / steps, 0), eave(side, (step + 1) / steps, 0)];
      const down: Vec3 = [0, -0.13, 0];
      quad(works, [a, b, add(b, down), add(a, down)], WORK_PAINT.beam, 'wood', sub(scale(add(a, b), 0.5), onPlaza(0, low, 0)));
    }
  }
  const under = [[deep, wide], [deep, -wide], [-deep, -wide], [-deep, wide]].map(([front, side]) => onPlaza(front! * 0.985, low - 0.09, side! * 0.985)) as [Vec3, Vec3, Vec3, Vec3];
  quad(works, under, WORK_PAINT.maroon, 'wood', [0, -1, 0]);
}

function windows(works: Works, half: { readonly front: number; readonly side: number }, low: number, tall: number, across: readonly number[], leans: number): void {
  for (const [isSide, reach] of [[false, half.front], [true, half.side]] as const) {
    for (const sign of [1, -1]) {
      for (const at of across) {
        if (!isSide && sign === 1 && at === 0 && low < 1.5) continue;
        const pane = (out: number, wide: number, top: number, bottom: number, paint: Paint, matter: WorkMatter): void => {
          const corner = (along: number, height: number, flare: number): Vec3 => {
            const outward = sign * (reach + out - (leans * (height - SHRINE.plinth.tall)) / SHRINE.hall.tall);
            const aside = at + along * (wide + flare);
            return isSide ? onPlaza(aside, height, outward) : onPlaza(outward, height, aside);
          };
          quad(works, [corner(-1, bottom, 0.06), corner(1, bottom, 0.06), corner(1, top, 0), corner(-1, top, 0)], paint, matter, sub(corner(0, (top + bottom) / 2, 0), onPlaza(0, (top + bottom) / 2, 0)));
        };
        pane(0.025, 0.36, low + tall + 0.1, low - 0.1, WORK_PAINT.black, 'wood');
        pane(0.04, 0.22, low + tall, low, WORK_PAINT.beam, 'wood');
        pane(0.055, 0.17, low + tall - 0.07, low + 0.07, WORK_PAINT.black, 'wood');
        const lintel = at * 1;
        const [front, side] = isSide ? [lintel, sign * (reach + 0.05)] : [sign * (reach + 0.05), lintel];
        block(works, onPlaza, { at: [front, low + tall + 0.1, side], half: isSide ? [0.44, 0.13] : [0.13, 0.44], tall: 0.1 }, WORK_PAINT.beam, 'wood');
      }
    }
  }
}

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
  const { plinth, hall, upper, eaves, stupa, poles, pole } = SHRINE;
  steps(works);
  block(works, onPlaza, { at: [0, -0.3, 0], half: [plinth.front, plinth.side], tall: plinth.tall + 0.3 }, WORK_PAINT.tread, 'stone');
  const wallTop = plinth.tall + hall.tall;
  block(works, onPlaza, { at: [0, plinth.tall, 0], half: [hall.front, hall.side], tall: hall.tall - 0.62, leans: hall.leans * 0.8 }, WORK_PAINT.plaster, 'plaster');
  block(works, onPlaza, { at: [0, wallTop - 0.62, 0], half: [hall.front - hall.leans * 0.8 + 0.06, hall.side - hall.leans * 0.8 + 0.06], tall: 0.62, leans: 0.03 }, WORK_PAINT.maroon, 'plaster');
  windows(works, hall, plinth.tall + 1.25, 0.95, [-1.2, 0, 1.2], hall.leans * 0.8);
  roof(works, { half: [hall.front + eaves, hall.side + eaves], low: wallTop, tall: 0.95, turnsUp: 0.42, ridge: 0.5 });
  block(works, onPlaza, { at: [0, upper.from, 0], half: [upper.front, upper.side], tall: upper.tall - 0.4, leans: upper.leans }, WORK_PAINT.plaster, 'plaster');
  block(works, onPlaza, { at: [0, upper.from + upper.tall - 0.4, 0], half: [upper.front - upper.leans + 0.05, upper.side - upper.leans + 0.05], tall: 0.4 }, WORK_PAINT.maroon, 'plaster');
  windows(works, { front: upper.front, side: upper.side }, upper.from + 0.62, 0.62, [-0.62, 0.62], 0.09);
  const roofLow = upper.from + upper.tall;
  roof(works, { half: [upper.front + eaves * 0.95, upper.side + eaves * 0.95], low: roofLow, tall: 1, turnsUp: 0.4, ridge: 0.42 });
  turnedShape(works, onPlaza, [0, 0], [[roofLow + 0.94, 0.2], [roofLow + 1.12, 0.24], [roofLow + 1.3, 0.1], [roofLow + 1.42, 0.16], [roofLow + 1.6, 0.05], [roofLow + 2, 0]], 8, WORK_PAINT.gold, 'gold');
  const door = hall.front + 0.03;
  block(works, onPlaza, { at: [door - 0.1, plinth.tall, 0], half: [0.16, 0.86], tall: 2.15 }, WORK_PAINT.beam, 'wood');
  block(works, onPlaza, { at: [door - 0.05, plinth.tall, 0], half: [0.14, 0.62], tall: 1.9 }, WORK_PAINT.maroon, 'wood');
  for (const side of [-0.3, 0.3]) turnedShape(works, (f, h, s) => onPlaza(door + 0.09 + (h - 1.35) * 0, h, s + f * 0), [0, side], [[plinth.tall + 0.95, 0.001], [plinth.tall + 1.02, 0.07], [plinth.tall + 1.09, 0.001]], 6, WORK_PAINT.gold, 'gold');
  for (const side of [-1.35, 1.35]) {
    stick(works, onPlaza(hall.front + eaves * 0.86, plinth.tall - 0.02, side), onPlaza(hall.front + eaves * 0.86, wallTop - 0.05, side), 0.1, WORK_PAINT.maroon, 'wood', 7);
    turnedShape(works, onPlaza, [hall.front + eaves * 0.86, side], [[wallTop - 0.32, 0.1], [wallTop - 0.2, 0.2], [wallTop - 0.05, 0.22]], 7, WORK_PAINT.gold, 'gold');
  }
  const at = [stupa.front, stupa.side] as const;
  const { reach } = stupa;
  for (const [low, half, tall] of [[-0.2, reach, 0.45], [0.25, reach * 0.84, 0.25], [0.5, reach * 0.7, 0.2]] as const) block(works, onPlaza, { at: [at[0], low, at[1]], half: [half * 0.86, half * 0.86], tall }, WORK_PAINT.plaster, 'plaster');
  turnedShape(works, onPlaza, at, [[0.7, reach * 0.5], [0.95, reach * 0.62], [1.35, reach * 0.66], [1.65, reach * 0.52], [1.8, reach * 0.26]], 12, WORK_PAINT.plaster, 'plaster');
  block(works, onPlaza, { at: [at[0], 1.78, at[1]], half: [0.24, 0.24], tall: 0.32 }, WORK_PAINT.gold, 'gold');
  turnedShape(works, onPlaza, at, [[2.1, 0.2], [2.9, 0.06], [2.95, 0.19], [3.05, 0.17], [3.15, 0.05], [stupa.spire, 0]], 8, WORK_PAINT.gold, 'gold');
  const ridge = onPlaza(0, roofLow + 1.45, 0);
  poles.forEach(([front, side], index) => {
    stick(works, onPlaza(front, -0.3, side), onPlaza(front, pole.tall, side), pole.reach * 0.7, WORK_PAINT.timber, 'wood');
    flagLine(works, onPlaza(front, pole.tall - 0.1, side), ridge, 0.7, index * 2);
    const [nextFront, nextSide] = poles[(index + 1) % poles.length]!;
    if (index !== 2) flagLine(works, onPlaza(front, pole.tall - 0.35, side), onPlaza(nextFront, pole.tall - 0.35, nextSide), 0.9, index + 1);
  });
  return new Float32Array(works.data);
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
  return new Float32Array(works.data);
}
