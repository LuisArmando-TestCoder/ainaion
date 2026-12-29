/** @central An airship as the feet, the head and the camera meet it. The pieces of its plan are sorted into cells once and asked one cell at a time, as every built thing is; the shell of the hull, the fins and the promenades along the flanks follow curves, so they are reckoned where one stands. Heights are asked and answered along the lines the planet pulls on, so a floor is level all the way. Whoever is not beside the ship pays for one comparison. */
import { length, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { columnsOf, type FramedGround, joined, type Span } from '../bridges/index.ts';
import { aboard, type Airship, ashore, axisAt, hullAt, hullSideAt } from './airship-frame.ts';
import type { AirshipWish } from './airship-measures.ts';
import { solidOf } from './airship-pieces.ts';
import { piecesOf, standsOf } from './airship-plan.ts';

export const AIRSHIP_GROUND = { cell: 4, spare: 60 } as const;

export function finSpan({ fins: { root: [front, back], tip: [tipAhead, tipAside], from, drops, thick } }: AirshipWish, x: number, z: number): Span | undefined {
  const share = (Math.abs(z) - from) / (tipAside - from);
  if (share < 0 || share > 1) return undefined;
  const [lead, trail] = [front + (tipAhead - front) * share ** 1.25, back + (tipAhead - back) * share ** 1.6];
  if (x > lead || x < trail || lead === trail) return undefined;
  const along = (lead - x) / (lead - trail);
  const half = thick * (1 - share) * Math.sin(Math.PI * along ** 0.7) + 0.2;
  const middle = -60 - drops * share ** 1.4;
  return { low: middle - half, top: middle + half };
}

function hullSpans(wish: AirshipWish, x: number, z: number): readonly Span[] {
  const { axis, over, aside } = hullAt(wish, x);
  if (Math.abs(z) >= aside) return [];
  const { shell } = wish.hull;
  const outer = over * Math.sqrt(1 - (z / aside) ** 2);
  const [innerAside, innerOver] = [aside - shell, over - shell];
  if (Math.abs(z) >= innerAside || innerOver <= 0) return [{ low: axis - outer, top: axis + outer }];
  const inner = innerOver * Math.sqrt(1 - (z / innerAside) ** 2);
  const { neck: [from, to], well } = wish.flights.grand;
  const isOpenBelow = x > from && x < to && Math.abs(z) < well;
  return [...(isOpenBelow ? [] : [{ low: axis - outer, top: axis - inner }]), { low: axis + inner, top: axis + outer }];
}

function promenadeSpans(wish: AirshipWish, x: number, z: number): readonly Span[] {
  const { wide, off, parapet: [thick, tall], roof, slab, between, bridges, bridgeHalf } = wish.promenade;
  if (x < between[0] || x > between[1]) return [];
  const { floor } = wish.halls.terrace;
  const past = hullSideAt(wish, x, floor) - off - Math.abs(z);
  if (past < -off || past > wide) return [];
  const isParapet = past > wide - thick && !bridges.some((at) => Math.abs(x - at) < bridgeHalf);
  const isEnd = Math.min(x - between[0], between[1] - x) < thick;
  return [{ low: floor - slab, top: floor + (isParapet || isEnd ? tall : 0) }, { low: floor + roof, top: floor + roof + slab }];
}

function loopSpans({ tail: { loop } }: AirshipWish, axis: number, x: number, z: number): readonly Span[] {
  const { at, over, tall, aside, leans, chord, thick } = loop;
  const across = Math.min(1, Math.abs(z) / aside);
  const rise = tall * Math.sqrt(1 - across * across);
  return Math.abs(z) > aside + thick ? [] : [-1, 1].flatMap((side): Span[] => {
    const y = axis + over + side * rise;
    const middle = at - Math.sin(leans) * side * rise;
    return Math.abs(x - middle) < chord ? [{ low: y - thick, top: y + thick }] : [];
  });
}

export function airshipSpans(wish: AirshipWish): (x: number, z: number) => readonly Span[] {
  let columns: ReturnType<typeof columnsOf> | undefined;
  const tailAxis = axisAt(wish, wish.hull.tail);
  let asked: { readonly x: number; readonly z: number; readonly found: readonly Span[] } = { x: NaN, z: NaN, found: [] };
  return (x, z) => {
    if (asked.x === x && asked.z === z) return asked.found;
    columns ??= columnsOf(piecesOf(standsOf(wish)).flatMap(solidOf), AIRSHIP_GROUND.cell);
    const fin = finSpan(wish, x, z);
    asked = { x, z, found: joined([...columns.spansAt(x, z), ...hullSpans(wish, x, z), ...promenadeSpans(wish, x, z), ...loopSpans(wish, tailAxis, x, z), ...(fin ? [fin] : [])]) };
    return asked.found;
  };
}

export function airshipGround(ship: Airship): FramedGround {
  const { wish, radius } = ship;
  const spansAt = airshipSpans(wish);
  const spare = AIRSHIP_GROUND.spare;
  const lowest = wish.halls.arcade.floor - wish.ramp.long * wish.ramp.falls - spare;
  const highest = axisAt(wish, wish.hull.tail) + wish.tail.loop.over + wish.tail.loop.tall + spare;
  const reach = wish.tail.loop.tall - wish.tail.loop.at + spare;
  const beside = (point: Vec3): Vec3 | undefined => {
    const over = length(point) - radius;
    if (over < lowest || over > highest + spare) return undefined;
    const spot = aboard(ship, point);
    return Math.abs(spot[0]) < reach && Math.abs(spot[2]) < wish.fins.tip[1] + spare ? spot : undefined;
  };
  return {
    topUnder: (direction, standing, knee) => {
      const way = normalize(direction);
      const spot = beside(scale(way, standing));
      const met = spot && spansAt(spot[0], spot[2]).findLast(({ low }) => low < spot[1] + knee);
      return met ? length(ashore(ship, [spot[0], met.top, spot[2]])) : Number.NEGATIVE_INFINITY;
    },
    roofOver: (at, over) => {
      const spot = beside(at);
      const roof = spot && spansAt(spot[0], spot[2]).find(({ low }) => low > spot[1] + over);
      return roof ? length(ashore(ship, [spot[0], roof.low, spot[2]])) : Infinity;
    },
    holds: (point) => {
      const spot = beside(point);
      return spot !== undefined && spansAt(spot[0], spot[2]).some(({ low, top }) => spot[1] > low && spot[1] < top);
    },
    isHollow: () => false,
  };
}
