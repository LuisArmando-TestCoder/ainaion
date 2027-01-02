/** @central An airship as the feet, the head and the camera meet it. The pieces of its plan are sorted into cells once and asked one cell at a time, as every built thing is; the shell of the hull, the fins and the promenades along the flanks follow curves, so they are reckoned where one stands. Heights are asked and answered along the lines the planet pulls on, so a floor is level all the way. Whoever is not beside the ship pays for one comparison. */
import { length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { isWithin, type LayeredBody } from '../../mappings/collision/index.ts';
import { once } from '../../math/made-once.ts';
import { clearanceOf, columnsOf, type FramedGround, joined, metresToBox, type Span } from '../bridges/index.ts';
import { aboard, type Airship, ashore, axisAt, hullAt, hullShareAt, hullSideAt, isInHull } from './airship-frame.ts';
import type { AirshipWish } from './airship-measures.ts';
import { type Piece, solidOf } from './airship-pieces.ts';
import { piecesOf, standsOf } from './airship-plan.ts';
import { type AirshipLift, createLift, roomIn } from './airship-lift.ts';
import { finSpan, POD_NAMES, podPlan, podSpan } from './airship-wings.ts';

export const AIRSHIP_GROUND = { cell: 4, spare: 60, trusts: 0.8 } as const;

const isInShaft = (wish: AirshipWish, x: number, z: number): boolean => roomIn(wish, [x, -wish.hull.over, z]);

const isInWell = (wish: AirshipWish, x: number, z: number, { neck: [from, to], well } = wish.flights.grand): boolean => (x > from && x < to && Math.abs(z) < well) || isInShaft(wish, x, z);

function hullSpans(wish: AirshipWish, x: number, z: number): readonly Span[] {
  const { axis, over, aside } = hullAt(wish, x);
  if (Math.abs(z) >= aside) return [];
  const { shell } = wish.hull;
  const outer = over * Math.sqrt(1 - (z / aside) ** 2);
  const [innerAside, innerOver] = [aside - shell, over - shell];
  if (Math.abs(z) >= innerAside || innerOver <= 0) return [{ low: axis - outer, top: axis + outer }];
  const inner = innerOver * Math.sqrt(1 - (z / innerAside) ** 2);
  return [...(isInWell(wish, x, z) ? [] : [{ low: axis - outer, top: axis - inner }]), { low: axis + inner, top: axis + outer }];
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

function beneathHull(wish: AirshipWish, span: Span | undefined, x: number, z: number): Span | undefined {
  const { over, aside, shell } = wish.hull;
  const share = hullShareAt(wish, x);
  const within = 1 - (z / (aside * Math.max(share, 1e-3))) ** 2;
  if (!span || within <= 0) return span;
  const top = Math.min(span.top, axisAt(wish, x) - over * share * Math.sqrt(within) + shell / 2);
  return top > span.low ? { low: span.low, top } : undefined;
}

function wingSpans(wish: AirshipWish, x: number, z: number): readonly Span[] {
  const isOutside = Math.abs(z) > hullSideAt(wish, x, -wish.fins.sits);
  const grown = [isOutside ? finSpan(wish, x, z) : undefined, ...(isInWell(wish, x, z) ? [] : POD_NAMES.map((name) => beneathHull(wish, podSpan(wish, name, x, z), x, z)))];
  return grown.filter((span) => span !== undefined);
}

type SpansAt = (x: number, z: number) => readonly Span[];

function shellSpans(wish: AirshipWish): SpansAt {
  const tailAxis = axisAt(wish, wish.hull.tail);
  return (x, z) => [...hullSpans(wish, x, z), ...promenadeSpans(wish, x, z), ...loopSpans(wish, tailAxis, x, z), ...wingSpans(wish, x, z)];
}

const laidPieces = (wish: AirshipWish): (() => readonly Piece[]) => once(() => piecesOf(standsOf(wish)));

export function airshipSpans(wish: AirshipWish, pieces = laidPieces(wish)): SpansAt {
  let columns: ReturnType<typeof columnsOf> | undefined;
  const shell = shellSpans(wish);
  let asked: { readonly x: number; readonly z: number; readonly found: readonly Span[] } = { x: NaN, z: NaN, found: [] };
  return (x, z) => {
    if (asked.x === x && asked.z === z) return asked.found;
    columns ??= columnsOf(pieces().flatMap(solidOf), AIRSHIP_GROUND.cell);
    asked = { x, z, found: joined([...columns.spansAt(x, z), ...shell(x, z)]) };
    return asked.found;
  };
}

function metresToShell(wish: AirshipWish, [x, y, z]: Vec3): number {
  const { hull: { nose, tail, widest, over, aside, shell } } = wish;
  const guess = 0.6 * Math.abs(Math.hypot((y - axisAt(wish, x)) / over, z / aside) - hullShareAt(wish, x)) * over;
  const ends = [Math.max(tail, x - guess), Math.min(nose, x + guess)] as const;
  const near = [x, ...ends, ...(ends[0] < widest && ends[1] > widest ? [widest] : [])].map((at) => 0.6 * (Math.hypot((y - axisAt(wish, at)) / over, z / aside) - hullShareAt(wish, at)) * over);
  const isCrossing = Math.min(...near) < 0 && Math.max(...near) > 0;
  return isCrossing ? 0 : Math.max(0, Math.min(guess, ...near.map(Math.abs)) - shell);
}

function metresToWalks(wish: AirshipWish, [x, y, z]: Vec3): number {
  const { wide, off, parapet, roof, slab, between } = wish.promenade;
  const { floor } = wish.halls.terrace;
  const before = Math.max(between[0] - x, x - between[1], 0);
  const past = hullSideAt(wish, x, floor) - off - Math.abs(z);
  const aside = Math.max(-off - past, past - wide, 0) * 0.6;
  const over = Math.min(Math.max(floor - slab - y, y - floor - parapet[1], 0), Math.max(floor + roof - y, y - floor - roof - slab, 0));
  return Math.max(before, aside, over);
}

function metresToWings(wish: AirshipWish, [x, y, z]: Vec3): number {
  const { fins, tail: { loop } } = wish;
  const fin = fins.thick * (1 + fins.flares.by);
  const axis = axisAt(wish, wish.hull.tail) + loop.over;
  const leans = Math.sin(loop.leans) * loop.tall + loop.chord;
  const pods = POD_NAMES.map((name) => {
    const { middle, ahead, behind } = podPlan(wish, name);
    const { rim, below, above, wide } = wish.pods.shapes[name];
    return metresToBox([[middle - behind, rim - below[0], -wide], [middle + ahead, rim + above[0], wide]], x, y, z);
  });
  return Math.min(
    ...pods,
    isInHull(wish, [x, y, z]) ? Infinity : metresToBox([[fins.tip[0] - fins.half, -fins.sits - fins.drops - fin, fins.from], [fins.root[0] + fins.half, -fins.sits + fin, fins.tip[1]]], x, y, Math.abs(z)),
    metresToBox([[loop.at - leans, axis - loop.tall - loop.thick, -loop.aside - loop.thick], [loop.at + leans, axis + loop.tall + loop.thick, loop.aside + loop.thick]], x, y, z),
  );
}

function boundsOf(wish: AirshipWish): readonly [Vec3, Vec3] {
  const { halls: { arcade }, ramp, hull, tail: { loop }, fins } = wish;
  const low = arcade.floor - ramp.long * ramp.falls;
  return [[loop.at - loop.tall, low, -fins.tip[1]], [hull.nose, axisAt(wish, hull.tail) + loop.over + loop.tall, fins.tip[1]]];
}

export const metresToAirship = (wish: AirshipWish, spot: Vec3): number => metresToBox(boundsOf(wish), ...spot);

export type FleshOfPieces = (pieces: readonly Piece[]) => LayeredBody;

export function airshipGround(ship: Airship, lift: AirshipLift = createLift(ship.wish), fleshOf?: FleshOfPieces): FramedGround {
  const { wish, radius } = ship;
  const pieces = laidPieces(wish);
  const still = airshipSpans(wish, pieces);
  const shell = shellSpans(wish);
  const flesh = fleshOf && once(() => fleshOf(pieces()));
  const spansAt = (x: number, z: number): readonly Span[] => {
    const moving = lift.spansAt(x, z);
    return moving.length > 0 ? joined([...still(x, z), ...moving]) : still(x, z);
  };
  const spare = AIRSHIP_GROUND.spare;
  const lowest = wish.halls.arcade.floor - wish.ramp.long * wish.ramp.falls - spare;
  const highest = axisAt(wish, wish.hull.tail) + wish.tail.loop.over + wish.tail.loop.tall + spare;
  const reach = wish.tail.loop.tall - wish.tail.loop.at + spare;
  const [least, most]: readonly [Vec3, Vec3] = [[-reach, lowest, -wish.fins.tip[1] - spare], [reach, highest, wish.fins.tip[1] + spare]];
  const parts = once(() => clearanceOf(pieces().flatMap(solidOf)));
  const beside = (point: Vec3): Vec3 | undefined => {
    const over = length(point) - radius;
    if (over < lowest || over > highest + spare) return undefined;
    const spot = aboard(ship, point);
    return Math.abs(spot[0]) < reach && Math.abs(spot[2]) < wish.fins.tip[1] + spare ? spot : undefined;
  };
  const holds = (point: Vec3): boolean => {
    const spot = beside(point);
    return spot !== undefined && spansAt(spot[0], spot[2]).some(({ low, top }) => spot[1] > low && spot[1] < top);
  };
  const metresToMade = (spot: Vec3): number => Math.min(lift.metresTo(spot), metresToShell(wish, spot), metresToWalks(wish, spot), metresToWings(wish, spot));
  const touches = (point: Vec3): boolean => {
    if (!flesh) return holds(point);
    const spot = beside(point);
    return spot !== undefined && (isWithin(flesh(), spot) || [...shell(spot[0], spot[2]), ...lift.spansAt(spot[0], spot[2])].some(({ low, top }) => spot[1] > low && spot[1] < top));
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
    holds,
    touches,
    freeAt: (point, within) => {
      const spot = beside(point);
      if (!flesh || !spot) return Infinity;
      const narrows = Math.min(1, 1 + spot[1] / radius);
      return Math.min(flesh().outside(spot, within / narrows), AIRSHIP_GROUND.trusts * metresToMade(spot)) * narrows;
    },
    isHollow: () => false,
    clearOf: (point) => {
      const spot = aboard(ship, point);
      const away = metresToBox([least, most], ...spot);
      return AIRSHIP_GROUND.trusts * (away > 0 ? away : Math.min(parts()(...spot), metresToMade(spot)));
    },
    floorMoves: (standing) => {
      const spot = aboard(ship, standing);
      const risen = lift.risen();
      return risen !== 0 && lift.isAboard(spot) ? sub(ashore(ship, [spot[0], spot[1] + risen, spot[2]]), ashore(ship, spot)) : undefined;
    },
  };
}
