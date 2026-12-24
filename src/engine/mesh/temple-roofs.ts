/** @central The roofs of the temple, thick thatches of dark bark in the Japanese manner: a slope hangs softly and lifts a little at its corners, its edge shows two layers, and red rafters run under its wide eaves. `roofOver` goes round a room or a tower on four sides, `gabledRoof` has two slopes and a gable at each end, and `templeRoof` sets a gabled roof on a hipped one. No crossed finials stand on the ridges. */
import { add, scale, sub, type Vec3 } from '../math/vec3.ts';
import { block, type Paint, type Place, quad, smoothTurned, stick, WORK_PAINT, type Works } from './work-shapes.ts';

export interface Roof {
  readonly outer: readonly [front: number, side: number];
  readonly inner: readonly [front: number, side: number];
  readonly low: number;
  readonly tall: number;
  readonly turnsUp: number;
  readonly steps?: number;
  readonly paint?: Paint;
  readonly without?: number;
}

type Cover = (side: number, share: number, row: number, lift?: number, inward?: number) => Vec3;
const ROWS = 6;
const EDGE = { bark: 0.24, inset: 0.16, under: 0.12 } as const;

function laid(works: Works, cover: Cover, sides: number, steps: number, tall: number, inside: Vec3, paint: Paint, without = -1): void {
  for (let side = 0; side < sides; side++) {
    if (side === without) continue;
    for (let at = 0; at < steps; at++) {
      const [from, to] = [at / steps, (at + 1) / steps];
      for (let row = 0; row < ROWS; row++) quad(works, [cover(side, from, row), cover(side, to, row), cover(side, to, row + 1), cover(side, from, row + 1)], paint, 'bark', [0, 1, 0]);
      const [a, b] = [cover(side, from, 0), cover(side, to, 0)];
      const outward = sub(scale(add(a, b), 0.5), inside);
      const strip = (high: number, low: number, inHigh: number, inLow: number, edge: Paint, matter: 'bark' | 'lacquer'): void => quad(works, [cover(side, from, inHigh, -high), cover(side, to, inHigh, -high), cover(side, to, inLow, -low), cover(side, from, inLow, -low)], edge, matter, outward);
      strip(0, EDGE.bark, 0, 0, WORK_PAINT.barkEdge, 'bark');
      strip(EDGE.bark, EDGE.bark + 0.01, 0, EDGE.inset, WORK_PAINT.ink, 'lacquer');
      strip(EDGE.bark, EDGE.bark + EDGE.under, EDGE.inset, EDGE.inset, WORK_PAINT.vermilion, 'lacquer');
      const under = -EDGE.bark - EDGE.under;
      const deep = tall * (3 / ROWS) ** 1.5;
      quad(works, [cover(side, from, EDGE.inset, under), cover(side, to, EDGE.inset, under), cover(side, to, 3, under - deep * 0.72), cover(side, from, 3, under - deep * 0.72)], WORK_PAINT.vermilion, 'rafters', [0, -1, 0]);
    }
    for (const share of [0, 1]) for (let row = 0; row < ROWS; row++) stick(works, cover(side, share, row, 0.04), cover(side, share, row + 1, 0.04), 0.1, WORK_PAINT.ink, 'bark', 5);
  }
}

const hangs = (climbed: number, share: number, { low, tall, turnsUp }: Pick<Roof, 'low' | 'tall' | 'turnsUp'>): number => low + tall * climbed ** 1.5 + turnsUp * Math.abs(share * 2 - 1) ** 5 * (1 - climbed) ** 2;

export function roofOver(works: Works, place: Place, roof: Roof): void {
  const { outer, inner, low, tall, steps = 16, paint = WORK_PAINT.bark } = roof;
  const cover: Cover = (side, share, row, lift = 0) => {
    const climbed = row / ROWS;
    const half = outer.map((from, axis) => from + (inner[axis]! - from) * climbed);
    const across = share * 2 - 1;
    const height = hangs(climbed, share, roof) + lift;
    const sign = side < 2 ? 1 : -1;
    return side % 2 === 0 ? place(sign * half[0]!, height, across * half[1]!) : place(across * half[0]!, height, sign * half[1]!);
  };
  laid(works, cover, 4, steps, tall, place(0, low, 0), paint, roof.without);
}

export interface Gabled {
  readonly half: readonly [ridge: number, slope: number];
  readonly low: number;
  readonly tall: number;
  readonly over?: number;
  readonly frontLonger?: number;
  readonly steps?: number;
  readonly isGableOpen?: boolean;
}

export const turned = (place: Place): Place => (front, height, side) => place(side, height, front);

export function gabledRoof(works: Works, place: Place, { half: [along, slope], low, tall, over = 0.5, frontLonger = 0, steps = 10, isGableOpen = false }: Gabled): void {
  const ends = along + over;
  const cover = (sign: number, share: number, row: number, lift = 0): Vec3 => {
    const climbed = Math.min(1, row / ROWS);
    const reach = slope + (sign > 0 ? frontLonger : 0);
    const drop = sign > 0 ? frontLonger * 0.42 : 0;
    const x = (share * 2 - 1) * ends;
    const lifts = 0.12 * Math.abs(share * 2 - 1) ** 4 * (1 + climbed);
    return place(x, low - drop + (tall + drop) * climbed ** 1.28 + lifts + lift, sign * reach * (1 - climbed));
  };
  for (const sign of [1, -1]) {
    for (let step = 0; step < steps; step++) {
      const [from, to] = [step / steps, (step + 1) / steps];
      const face = (a: number, b: number, c: number, d: number, liftA: number, liftB: number, paint: Paint, matter: 'bark' | 'lacquer' | 'rafters', way: Vec3): void => quad(works, [cover(sign, a, c, liftA), cover(sign, b, c, liftA), cover(sign, b, d, liftB), cover(sign, a, d, liftB)], paint, matter, way);
      for (let row = 0; row < ROWS; row++) face(from, to, row, row + 1, 0, 0, WORK_PAINT.bark, 'bark', [0, 1, 0]);
      face(from, to, 0, 0, 0, -EDGE.bark, WORK_PAINT.barkEdge, 'bark', sub(place(0, 0, sign), place(0, 0, 0)));
      face(from, to, 0, EDGE.inset, -EDGE.bark, -EDGE.bark, WORK_PAINT.ink, 'lacquer', [0, -1, 0]);
      face(from, to, EDGE.inset, EDGE.inset, -EDGE.bark, -EDGE.bark - EDGE.under, WORK_PAINT.vermilion, 'lacquer', sub(place(0, 0, sign), place(0, 0, 0)));
      for (let row = 0; row < ROWS; row += 2) face(from, to, Math.max(EDGE.inset, row), row + 2, -EDGE.bark - EDGE.under, -EDGE.bark - EDGE.under, WORK_PAINT.vermilion, 'rafters', [0, -1, 0]);
    }
    for (const share of [0, 1]) {
      const way = sub(place(share * 2 - 1, 0, 0), place(0, 0, 0));
      const inset = 1 - (0.34 * over) / ends;
      const inner = 0.5 + (share - 0.5) * inset;
      for (let row = 0; row < ROWS; row++) {
        quad(works, [cover(sign, share, row), cover(sign, share, row + 1), cover(sign, share, row + 1, -EDGE.bark), cover(sign, share, row, -EDGE.bark)], WORK_PAINT.barkEdge, 'bark', way);
        quad(works, [cover(sign, inner, row, -EDGE.bark), cover(sign, inner, row + 1, -EDGE.bark), cover(sign, inner, row + 1, -EDGE.bark - 0.3), cover(sign, inner, row, -EDGE.bark - 0.3)], WORK_PAINT.vermilion, 'lacquer', way);
        const wall = 0.5 + ((share - 0.5) * along) / ends;
        if (!isGableOpen) quad(works, [cover(sign, wall, row, -0.3), cover(sign, wall, row + 1, -0.3), place((share * 2 - 1) * along, low - 0.3, sign * slope * (1 - (row + 1) / ROWS)), place((share * 2 - 1) * along, low - 0.3, sign * slope * (1 - row / ROWS))], WORK_PAINT.white, 'plaster', way);
      }
    }
  }
  const top = low + tall;
  for (let step = 0; step < steps; step++) {
    const at = (index: number): Vec3 => add(cover(1, index / steps, ROWS), sub(place(0, 0.12, 0), place(0, 0, 0)));
    stick(works, at(step), at(step + 1), 0.17, WORK_PAINT.ink, 'bark', 8);
  }
  for (const sign of [1, -1]) {
    const end = movedOn(place, sign * ends, top + 0.26);
    block(works, end, { at: [0, -0.3, 0], half: [0.1, 0.3], tall: 0.62, leans: 0.12 }, WORK_PAINT.ink, 'bark');
    smoothTurned(works, (a, h, b) => end(sign * (0.1 + h), 0.02 + a, b), [0, 0], [[0, 0.13], [0.03, 0.13], [0.03, 0]], 14, WORK_PAINT.gold, 'gold');
    if (isGableOpen) continue;
    const wall = (height: number, reach: number): void => block(works, movedOn(place, sign * (along + 0.03), low), { at: [0, height, 0], half: [0.05, reach], tall: 0.16 }, WORK_PAINT.vermilion, 'lacquer');
    wall(0.02, slope * 0.9);
    wall(tall * 0.4, slope * 0.46);
    for (const side of [-0.5, -0.17, 0.17, 0.5]) block(works, movedOn(place, sign * (along + 0.03), low), { at: [0, 0.1, side * slope], half: [0.045, 0.06], tall: tall * (1 - Math.abs(side)) ** 1.28 - 0.25 }, WORK_PAINT.vermilion, 'lacquer');
    smoothTurned(works, (a, h, b) => place(sign * (along + 0.09 + h), low + tall * 0.66 + a, b), [0, 0], [[0, 0.16], [0.04, 0.15], [0.05, 0]], 16, WORK_PAINT.gold, 'gold');
  }
}

const movedOn = (place: Place, front: number, height: number): Place => (a, h, b) => place(front + a, height + h, b);

export interface TempleRoof {
  readonly outer: readonly [front: number, side: number];
  readonly gable: readonly [ridge: number, slope: number];
  readonly low: number;
  readonly hip: number;
  readonly tall: number;
  readonly turnsUp: number;
  readonly ridge: 'front' | 'side';
  readonly steps?: number;
}

export function templeRoof(works: Works, place: Place, { outer, gable: [along, slope], low, hip, tall, turnsUp, ridge, steps = 16 }: TempleRoof): void {
  const inner: readonly [number, number] = ridge === 'front' ? [along, slope * 0.8] : [slope * 0.8, along];
  roofOver(works, place, { outer, inner, low, tall: hip, turnsUp, steps });
  gabledRoof(works, ridge === 'front' ? place : turned(place), { half: [along, slope], low: low + hip * 0.92, tall, over: 0.7 });
}

export function finial(works: Works, place: Place, low: number, size = 1): void {
  smoothTurned(works, place, [0, 0], ([[-0.05, 0.3], [0.25, 0.34], [0.42, 0.14], [0.62, 0.24], [0.85, 0.09], [1.4, 0]] as const).map(([height, reach]) => [low + height * size, reach * size] as const), 12, WORK_PAINT.gold, 'gold');
}

export function bracketRow(works: Works, onWall: Place, half: number, height: number, apart = 1.15): void {
  const count = Math.round((half * 2) / apart);
  for (let index = 0; index <= count; index++) {
    const along = -half + (index / count) * half * 2;
    const arm = (out: number, low: number, wide: number, deep: number, paint: Paint): void => block(works, onWall, { at: [out, low, along], half: [deep, wide], tall: 0.13 }, paint, 'lacquer');
    arm(0.12, height, 0.13, 0.14, WORK_PAINT.vermilion);
    arm(0.22, height + 0.14, 0.26, 0.24, WORK_PAINT.vermilion);
    arm(0.34, height + 0.28, 0.36, 0.36, WORK_PAINT.white);
  }
}
