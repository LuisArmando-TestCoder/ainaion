/** @central The net that towers round the ways of the rift. The gyroid parts all space into two labyrinths that wind through each other everywhere and never meet; three limbs leave every knot of each. One of the two is grown here as stone roots, bent by slow noise until no knot repeats another, slender below and huge above. The ways have the air of the other one: whatever comes near a way is pushed out round it, so the limbs arch over the walker and go by him, and a limb that would still cross a way is left out whole. What then ends in the air is cut back to the next knot, so a limb always runs from stone to stone; it is slimmer toward a knot, because the limbs that melt together there swell by themselves. Level limbs carry the same steps and lawns as the ways, and the eye cannot tell them from a way. The strands that lead off from the ways, and would end in the air, are led on into the nearest limb, so whoever leaves the way can wander into the net. */
import { smoothstep } from '../../math/smoothstep.ts';
import { isByHotel } from '../hotel/hotel-hollow.ts';
import { gradientNoise3 } from '../noise.ts';
import { intoWall } from './gorge.ts';
import { RIFT_RIVER } from './cave-rivers.ts';
import type { Root, RootPoint, Spot } from './root-plan.ts';

export const LABYRINTH = {
  cell: 78,
  turned: 0.61,
  starts: [17, -31, 9],
  within: { across: 215, along: [-240, 500], up: 148 },
  grows: { from: -150, flat: 0.72, by: 0.0016 },
  bends: [{ metres: 150, by: 26 }, { metres: 47, by: 7 }],
  bows: 0.17,
  girth: { low: 3.4, high: 7.2, over: [-150, 130], uneven: 0.28, atKnots: 0.58, knotReach: 0.36 },
  pieces: 9,
  anchored: { wall: 5, floor: 4, wallAway: 24 },
  clear: { middle: 6.5, pushes: 17, keeps: 12.5, pass: 46, stream: { aside: 17, over: 16 }, hotel: 6, hole: { at: [0, 118], radius: 46, below: -118 } },
  links: { within: 60, pieces: 8, turnsBack: 0.8, bends: 0.45, clearOfWays: 9 },
  level: { steepest: 0.5, lawn: 0.32 },
  noise: 1229,
} as const;

export const GYROID_KNOTS: readonly Spot[] = ([[1, 1, 1], [3, 7, 5], [7, 5, 3], [5, 3, 7]] as const).flatMap(([x, y, z]) => [0, 4].map((shift): Spot => [((x + shift) % 8) / 8, ((y + shift) % 8) / 8, ((z + shift) % 8) / 8]));
export const LIMB_SHARE = Math.SQRT2 / 4;

export interface Limb {
  readonly from: number;
  readonly to: number;
}

export interface Lattice {
  readonly knots: readonly Spot[];
  readonly limbs: readonly Limb[];
}

const L = LABYRINTH;
const apart = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function gyroidLattice(cells: readonly [Spot, Spot]): Lattice {
  const [low, high] = cells;
  const knots: Spot[] = [];
  for (let k = low[2]; k < high[2]; k++) for (let j = low[1]; j < high[1]; j++) for (let i = low[0]; i < high[0]; i++) {
    for (const [x, y, z] of GYROID_KNOTS) knots.push([i + x, j + y, k + z]);
  }
  const eighths = (knot: Spot): string => knot.map((share) => Math.round(share * 8)).join();
  const places = new Map(knots.map((knot, index) => [eighths(knot), index]));
  const limbs = knots.flatMap((knot, from): Limb[] => {
    const beside: Limb[] = [];
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) for (const one of [-0.25, 0.25]) for (const other of [-0.25, 0.25]) {
      const there: [number, number, number] = [...knot];
      there[a] += one;
      there[b] += other;
      const to = places.get(eighths(there));
      if (to !== undefined && to > from) beside.push({ from, to });
    }
    return beside;
  });
  return { knots, limbs };
}

const wandersBy = ([x, y, z]: Spot, metres: number, salt: number): Spot => [0, 1, 2].map((axis) => gradientNoise3(x / metres, y / metres, z / metres, L.noise + salt + axis * 13)) as unknown as Spot;

function bent(at: Spot): Spot {
  const [x, y, z] = at;
  const { from, flat, by } = L.grows;
  const high = Math.max(0, y - from);
  const grown: Spot = [x, y < from ? y : from + high * (flat + by * high), z];
  return L.bends.reduce((moved, { metres, by: most }, which): Spot => {
    const way = wandersBy(at, metres, which * 100);
    return [moved[0] + way[0] * most, moved[1] + way[1] * most * 0.7, moved[2] + way[2] * most];
  }, grown);
}

const placed = ([u, v, w]: Spot): Spot => {
  const [sin, cos] = [Math.sin(L.turned), Math.cos(L.turned)];
  const [x, y, z] = [u * L.cell, v * L.cell, w * L.cell];
  return [L.starts[0] + x * cos - z * sin, L.grows.from + L.starts[1] + y, 160 + L.starts[2] + x * sin + z * cos];
};

export interface Walked {
  readonly at: Spot;
  readonly top: number;
}

export const walkedOn = (ways: readonly Root[]): readonly Walked[] => ways.flatMap(({ points, lawn }) => points.map(({ at, girth }) => ({ at, top: at[1] + girth * (lawn ?? 1) })));

type Nearest = (at: Spot) => { readonly metres: number; readonly heart: Spot };

function nearestWay(walked: readonly Walked[]): Nearest {
  const square = L.clear.pushes;
  const squares = new Map<string, Spot[]>();
  const keyOf = (i: number, j: number, k: number): string => `${i},${j},${k}`;
  for (const { at, top } of walked) {
    const heart: Spot = [at[0], top + L.clear.middle, at[2]];
    const key = keyOf(...(heart.map((metres) => Math.floor(metres / square)) as [number, number, number]));
    const kept = squares.get(key);
    if (kept) kept.push(heart);
    else squares.set(key, [heart]);
  }
  return (at) => {
    const [i, j, k] = at.map((metres) => Math.floor(metres / square)) as [number, number, number];
    let nearest = { metres: Infinity, heart: at };
    for (let c = k - 1; c <= k + 1; c++) for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      for (const heart of squares.get(keyOf(a, b, c)) ?? []) {
        const metres = apart(at, heart);
        if (metres < nearest.metres) nearest = { metres, heart };
      }
    }
    return nearest;
  };
}

function pushedOut(at: Spot, nearest: Nearest): Spot {
  const { pushes } = L.clear;
  const { metres, heart } = nearest(at);
  if (metres >= pushes || metres < 1e-3) return at;
  const to = pushes * Math.sqrt(metres / pushes);
  return [0, 1, 2].map((axis) => heart[axis]! + ((at[axis]! - heart[axis]!) * to) / metres) as unknown as Spot;
}

function girthAt([x, y, z]: Spot, toKnot: number): number {
  const { low, high, over, uneven, atKnots, knotReach } = L.girth;
  const own = low + (high - low) * smoothstep(over[0], over[1], y);
  return own * (1 + uneven * gradientNoise3(x / 60, y / 60, z / 60, L.noise + 71)) * (1 + (atKnots - 1) * smoothstep(knotReach, 0, toKnot));
}

function limbBetween(from: Spot, to: Spot, nearest: Nearest): readonly Spot[] {
  const metres = apart(from, to);
  const sways = wandersBy([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], 38, 500);
  const level = 1 - Math.abs(to[1] - from[1]) / metres;
  const bow: Spot = [sways[0] * metres * L.bows * 2, (level + sways[1]) * metres * L.bows, sways[2] * metres * L.bows * 2];
  return Array.from({ length: L.pieces + 1 }, (_, piece): Spot => {
    const share = piece / L.pieces;
    const belly = Math.sin(Math.PI * share);
    return pushedOut([0, 1, 2].map((axis) => from[axis]! + (to[axis]! - from[axis]!) * share + bow[axis]! * belly) as unknown as Spot, nearest);
  });
}

type Land = (x: number, z: number) => number;

const isAnchoredIn = (floorUnder: Land) => ([x, y, z]: Spot): boolean => intoWall(x, y, z) > L.anchored.wall || y < floorUnder(x, z) - L.anchored.floor;

interface Grown extends Limb {
  readonly course: readonly Spot[];
}

function withoutLooseEnds(limbs: readonly Grown[], isAnchored: (limb: Grown, end: 'from' | 'to') => boolean): readonly Grown[] {
  let kept = limbs;
  for (;;) {
    const joins = new Map<number, number>();
    for (const { from, to } of kept) for (const knot of [from, to]) joins.set(knot, (joins.get(knot) ?? 0) + 1);
    const held = kept.filter((limb) => (['from', 'to'] as const).every((end) => joins.get(limb[end])! > 1 || isAnchored(limb, end)));
    if (held.length === kept.length) return kept;
    kept = held;
  }
}

function onlyHeldByStone(limbs: readonly Grown[], isAnchored: (limb: Grown, end: 'from' | 'to') => boolean): readonly Grown[] {
  const held = new Set(limbs.flatMap((limb) => (['from', 'to'] as const).filter((end) => isAnchored(limb, end)).map((end) => limb[end])));
  for (let before = -1; before !== held.size;) {
    before = held.size;
    for (const { from, to } of limbs) if (held.has(from) || held.has(to)) held.add(from).add(to);
  }
  return limbs.filter(({ from }) => held.has(from));
}

export function growLabyrinth(ways: readonly Root[], floorUnder: Land, pass: Spot, stepped: (y: number) => number): readonly Root[] {
  const { across, along, up } = L.within;
  const nearest = nearestWay(walkedOn(ways));
  const isAnchoredAt = isAnchoredIn(floorUnder);
  const { hole, hotel, keeps, pass: clearOfPass, stream } = L.clear;
  const isInTheWay = (at: Spot): boolean => {
    const [x, y, z] = at;
    if (nearest(at).metres < keeps || apart(at, pass) < clearOfPass || y > up) return true;
    if (y < hole.below && Math.hypot(x - hole.at[0], z - hole.at[1]) < hole.radius) return true;
    if (isByHotel(at, hotel)) return true;
    if (y < RIFT_RIVER.plan.still.level + stream.over && RIFT_RIVER.toBank(x, z) < stream.aside) return true;
    return intoWall(x, y, z) > L.anchored.wallAway || y < floorUnder(x, z) - L.anchored.wallAway;
  };
  const { knots, limbs } = gyroidLattice([[-8, -1, -8], [8, 5, 8]]);
  const places = knots.map((knot) => bent(placed(knot)));
  const isWithin = ([x, , z]: Spot): boolean => Math.abs(x) < across && z > along[0] && z < along[1];
  const grown = limbs.filter(({ from, to }) => isWithin(places[from]!) && isWithin(places[to]!)).map((limb): Grown => ({ ...limb, course: limbBetween(places[limb.from]!, places[limb.to]!, nearest) })).filter(({ course }) => !course.some(isInTheWay) && !course.every(isAnchoredAt));
  const isAnchored = (limb: Grown, end: 'from' | 'to'): boolean => isAnchoredAt(limb.course.at(end === 'from' ? 0 : -1)!);
  return onlyHeldByStone(withoutLooseEnds(grown, isAnchored), isAnchored).map(({ course }): Root => {
    const [first, last] = [course[0]!, course.at(-1)!];
    const isLevel = Math.abs(last[1] - first[1]) < L.level.steepest * Math.hypot(last[0] - first[0], last[2] - first[2]);
    const points = course.map((at, piece): RootPoint => {
      const share = piece / L.pieces;
      return { at: isLevel ? [at[0], stepped(at[1]), at[2]] : at, girth: girthAt(at, Math.min(share, 1 - share)) };
    });
    return { kind: 'limb', lawn: isLevel ? L.level.lawn : undefined, points };
  });
}

const mixed = (a: Spot, b: Spot, share: number): Spot => [0, 1, 2].map((axis) => a[axis]! + (b[axis]! - a[axis]!) * share) as unknown as Spot;

const isHeldInStone = ({ at }: RootPoint, isAnchored: (at: Spot) => boolean, others: readonly Root[]): boolean =>
  isAnchored(at) || others.some(({ points }) => points.some((point) => apart(point.at, at) < point.girth));

export function linkStrands(strands: readonly Root[], limbs: readonly Root[], ways: readonly Root[], floorUnder: Land): readonly Root[] {
  const { within, pieces, turnsBack, bends, clearOfWays } = L.links;
  const isAnchored = isAnchoredIn(floorUnder);
  const walked = walkedOn(ways);
  const isClear = (at: Spot): boolean => walked.every((way) => apart([way.at[0], way.top + L.clear.middle, way.at[2]], at) > clearOfWays);
  const places = limbs.flatMap(({ points }) => points);
  return strands.flatMap((strand): readonly Root[] => {
    const [before, tip] = strand.points.slice(-2) as [RootPoint, RootPoint];
    if (isHeldInStone(tip, isAnchored, strands.filter((other) => other !== strand))) return [];
    const long = apart(before.at, tip.at);
    const costOf = ({ at }: RootPoint): number => {
      const metres = apart(at, tip.at);
      const turn = [0, 1, 2].reduce((sum, axis) => sum + (at[axis]! - tip.at[axis]!) * (tip.at[axis]! - before.at[axis]!), 0) / Math.max(1e-6, metres * long);
      return metres * (1 + turnsBack * (1 - turn));
    };
    const courseTo = (end: RootPoint): readonly RootPoint[] => {
      const reach = apart(tip.at, end.at) * bends;
      const bend = mixed(before.at, tip.at, 1 + reach / long);
      return Array.from({ length: pieces + 1 }, (_, piece): RootPoint => {
        const share = piece / pieces;
        return { at: mixed(mixed(tip.at, bend, share), mixed(bend, end.at, share), share), girth: tip.girth };
      });
    };
    const found = places.filter(({ at }) => apart(at, tip.at) < within).sort((one, other) => costOf(one) - costOf(other)).map(courseTo).find((course) => course.every(({ at }) => isClear(at)));
    return found ? [{ kind: 'link', lawn: strand.lawn, points: found }] : [];
  });
}
