/** @central The stone, timber and plaster of the hotel: every wall with its openings, every floor, the stairs, the gallery, the front and the terrace before it. One list serves everybody: the picture shows its faces and the feet stand on it, so nothing that can be seen can be walked through. A part without a paint of its own wears the finish of the room that looks at it. */
import { type Block, block, ceilingOf, floorOf, HOTEL } from './hotel-measures.ts';
import { HOTEL_CELLS, HOTEL_DOORWAYS } from './hotel-cells.ts';
import type { HotelPaint } from './hotel-paints.ts';

export interface Solid extends Block {
  readonly paint?: HotelPaint;
  readonly isSoft?: boolean;
  readonly shades?: boolean;
}

const { half, outer, wall, front, corridor, stairs, stairsHalf, storeys, storey: tall, slab, steps, terrace, hall, room } = HOTEL;
const TOP = storeys * tall;

const cutsBetween = (from: number, to: number, holes: readonly (readonly [number, number])[]): readonly number[] => [...new Set([from, to, ...holes.flat().filter((at) => at > from && at < to)])].sort((one, other) => one - other);

export function walled(whole: Block, holes: readonly Block[], runs: 0 | 2): readonly Block[] {
  const through = runs === 0 ? 2 : 0;
  const own = holes.filter(({ low, high }) => [0, 1, 2].every((axis) => low[axis]! < whole.high[axis]! - 1e-6 && high[axis]! > whole.low[axis]! + 1e-6));
  const along = cutsBetween(whole.low[runs], whole.high[runs], own.map(({ low, high }) => [low[runs], high[runs]]));
  return along.slice(1).flatMap((to, nth): readonly Block[] => {
    const from = along[nth]!;
    const open = own.filter(({ low, high }) => low[runs] < to - 1e-6 && high[runs] > from + 1e-6).map(({ low, high }) => [low[1], high[1]] as const).sort(([one], [other]) => one - other);
    const rises = [...open.map(([low]) => low), whole.high[1]];
    return rises.flatMap((until, which): readonly Block[] => {
      const starts = which === 0 ? whole.low[1] : open[which - 1]![1];
      if (until - starts < 1e-6) return [];
      const reach = (axis: 0 | 2): readonly [number, number] => (axis === runs ? [from, to] : [whole.low[through], whole.high[through]]);
      return [block(reach(0), [starts, until], reach(2))];
    });
  });
}

const wallAlongAside = (ahead: readonly [number, number], up: readonly [number, number], aside: readonly [number, number]): readonly Solid[] => walled(block(ahead, up, aside), HOTEL_DOORWAYS, 2);
const wallAlongAhead = (ahead: readonly [number, number], up: readonly [number, number], aside: readonly [number, number]): readonly Solid[] => walled(block(ahead, up, aside), HOTEL_DOORWAYS, 0);

const whole = half + outer;
const middleRooms = HOTEL_CELLS.filter(({ kind }) => kind === 'room');
const besideRooms = middleRooms.flatMap(({ low, high, storey }) => (middleRooms.some((other) => other.storey === storey && Math.abs(other.low[2] - high[2] - wall) < 1e-6) ? [wallAlongAhead(room, [low[1], high[1]], [high[2], high[2] + wall])] : [])).flat();

const floors: readonly Solid[] = Array.from({ length: storeys + 1 }, (_, storey): readonly Solid[] => {
  const up = [floorOf(storey) - slab, floorOf(storey)] as const;
  if (storey === 0 || storey === storeys) return [block([0, stairs[1] + outer], up, [-whole, whole])];
  const hollow = storey === 1 ? hall : 0;
  return [
    ...(hollow > 0 ? [block([0, corridor[0]], up, [-whole, -hollow]), block([0, corridor[0]], up, [hollow, whole]), block([0, front], up, [-hollow, hollow])] : [block([0, corridor[0]], up, [-whole, whole])]),
    block([corridor[0], stairs[0]], up, [-whole, whole]),
    block([stairs[0], steps.from], up, [-stairsHalf, stairsHalf]),
  ];
}).flat();

const RISE = tall / (2 * steps.each);
const LANDING = steps.from + steps.each * steps.tread;
const STAIR_GAP = 0.12;

const flights: readonly Solid[] = Array.from({ length: storeys - 1 }, (_, storey): readonly Solid[] => {
  const from = floorOf(storey);
  const step = (nth: number, isBack: boolean): Solid => {
    const at = isBack ? LANDING - (nth + 1) * steps.tread : steps.from + nth * steps.tread;
    const top = from + (nth + 1 + (isBack ? steps.each : 0)) * RISE;
    return { ...block([at, at + steps.tread], [Math.max(from, top - 2 * RISE - 0.1), top], isBack ? [-stairsHalf, -STAIR_GAP] : [STAIR_GAP, stairsHalf]), paint: 'treads' };
  };
  const rail = (nth: number, isBack: boolean): readonly Solid[] => {
    const own = step(nth, isBack);
    const aside: readonly [number, number] = isBack ? [-STAIR_GAP, -STAIR_GAP + 0.07] : [STAIR_GAP - 0.07, STAIR_GAP];
    const middle = (own.low[0] + own.high[0]) / 2;
    return [
      { ...block([middle - 0.025, middle + 0.025], [own.high[1] - 0.3, own.high[1] + 0.92], aside), paint: 'darkwood', isSoft: true },
      { ...block([own.low[0], own.high[0]], [own.high[1] + 0.86, own.high[1] + 0.86 + RISE + 0.06], [aside[0] - 0.02, aside[1] + 0.02]), paint: 'wood', isSoft: true },
    ];
  };
  const nths = Array.from({ length: steps.each }, (_step, nth) => nth);
  return [
    ...[false, true].flatMap((isBack) => nths.flatMap((nth) => [step(nth, isBack), ...rail(nth, isBack)])),
    { ...block([LANDING, stairs[1]], [from + tall / 2 - 0.25, from + tall / 2], [-stairsHalf, stairsHalf]), paint: 'treads' },
  ];
}).flat();

function railing(ahead: readonly [number, number], floor: number, aside: readonly [number, number], paint: HotelPaint): readonly Solid[] {
  const runs = aside[1] - aside[0] > ahead[1] - ahead[0] ? 2 : 0;
  const [from, to] = runs === 2 ? aside : ahead;
  const posts = Math.max(2, Math.round((to - from) / 0.28));
  const piece = (one: number, other: number, up: readonly [number, number], thin: number, isSoft: boolean): Solid => {
    const slim = (reach: readonly [number, number]): readonly [number, number] => [(reach[0] + reach[1]) / 2 - thin, (reach[0] + reach[1]) / 2 + thin];
    return { ...(runs === 2 ? block(slim(ahead), up, [one, other]) : block([one, other], up, slim(aside))), paint, isSoft };
  };
  return [
    piece(from, to, [floor + 0.94, floor + 1.04], 0.06, false),
    piece(from, to, [floor + 0.08, floor + 0.16], 0.035, false),
    ...Array.from({ length: posts + 1 }, (_, nth): Solid => {
      const at = from + 0.03 + (nth / posts) * (to - from - 0.06);
      return piece(at - 0.022, at + 0.022, [floor, floor + 0.95], 0.022, true);
    }),
  ];
}

const topFloor = floorOf(storeys - 1);
const stairwell: readonly Solid[] = railing([steps.from - 0.08, steps.from], topFloor, [STAIR_GAP, stairsHalf], 'darkwood');
const gallery: readonly Solid[] = railing([corridor[0] - 0.02, corridor[0] + 0.1], floorOf(1), [-hall, hall], 'darkwood');

const { out, from: left, to: right, thick } = terrace;
const { approach } = HOTEL;
const before: readonly Solid[] = [
  { ...block([-out, 0], [-thick, 0], [left, right]), paint: 'paving' },
  ...railing([-out, -out + 0.16], 0, [left, right - 2.6], 'carved'),
  ...Array.from({ length: approach.steps }, (_, nth): Solid => ({ ...block(approach.ahead, [(nth + 1) * approach.rise - 0.6, (nth + 1) * approach.rise], [right + nth * approach.tread, right + (nth + 1) * approach.tread]), paint: 'paving' })),
  ...railing([-out, -1.6], 0, [left, left + 0.16], 'carved'),
];

export const HOTEL_SHELL: readonly Solid[] = [
  ...floors,
  ...wallAlongAside([0, front], [0, TOP], [-whole, whole]),
  ...wallAlongAside([room[1], corridor[0]], [floorOf(1), ceilingOf(1)], [-half, -hall]),
  ...wallAlongAside([room[1], corridor[0]], [floorOf(1), ceilingOf(1)], [hall, half]),
  ...wallAlongAside([room[1], corridor[0]], [floorOf(2), TOP - slab], [-half, half]),
  ...wallAlongAside([corridor[1], stairs[0]], [0, TOP - slab], [-half, half]),
  ...[-1, 1].flatMap((side) => {
    const spans = (near: number, far: number): readonly [number, number] => (side < 0 ? [-far, -near] : [near, far]);
    return [
      ...wallAlongAhead([front, corridor[1]], [0, ceilingOf(1)], spans(hall, hall + wall)),
      ...wallAlongAhead([front, stairs[0]], [0, TOP - slab], spans(half, whole)),
      ...wallAlongAhead([stairs[0], stairs[1] + outer], [0, TOP - slab], spans(stairsHalf, stairsHalf + wall)),
    ];
  }),
  ...besideRooms,
  block([stairs[1], stairs[1] + outer], [0, TOP - slab], [-stairsHalf, stairsHalf]),
  ...flights,
  ...stairwell,
  ...gallery,
  ...before,
];
