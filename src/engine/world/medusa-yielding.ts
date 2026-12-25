/** @central How a medusa in the temple gives way to whoever walks there. It sees where the walker and its own way are about to be, picks the nearest free place aside, slips there like a soft spring, and slips back once the walker is well past: it never circles the walker. A free place lies within ROOMS, the half width that is open at each distance from the altar, so nobody is ever pushed into a wall, a post or the frame of the door, and it leaves room for the other medusas. Everything is counted on the floor of the hall, as front and side (shrine.ts). */
export type FloorSpot = readonly [front: number, side: number];

export const MEDUSA_YIELDING = {
  clear: 1.05,
  returnsAt: 2.1,
  isAside: 0.15,
  foresees: 0.35,
  looksOnward: 1.1,
  farther: 0.45,
  ways: 16,
  roomForOthers: 0.8,
  crosses: 0.75,
  costs: { walker: 8, others: 5, crossing: 3, away: 0.6, turning: 0.8 },
  spring: 9,
  damping: 6,
  fastest: 2.8,
  closest: -2.3,
} as const;

const ROOMS: readonly (readonly [front: number, half: number])[] = [[4.6, 3.4], [5.4, 1.75], [7.5, 1.75], [8.6, 0.93], [12.6, 0.93], [14, 2.4], [19, 3.4]];

const Y = MEDUSA_YIELDING;

export interface Yielding {
  readonly aside: FloorSpot;
  readonly velocity: FloorSpot;
}

export const UNMOVED: Yielding = { aside: [0, 0], velocity: [0, 0] };

export interface Passer {
  readonly from: FloorSpot;
  readonly to: FloorSpot;
}

export interface Yielder {
  readonly base: FloorSpot;
  readonly tail: FloorSpot;
  readonly onward: FloorSpot;
  readonly others: readonly FloorSpot[];
}

const plus = (a: FloorSpot, b: FloorSpot, share = 1): FloorSpot => [a[0] + b[0] * share, a[1] + b[1] * share];
const minus = (a: FloorSpot, b: FloorSpot): FloorSpot => plus(a, b, -1);
const size = ([front, side]: FloorSpot): number => Math.sqrt(front * front + side * side);
const apart = (a: FloorSpot, b: FloorSpot): number => size(minus(a, b));

function metresToLine(point: FloorSpot, from: FloorSpot, to: FloorSpot): number {
  const line = minus(to, from);
  const away = minus(point, from);
  const share = Math.max(0, Math.min(1, (away[0] * line[0] + away[1] * line[1]) / Math.max(line[0] ** 2 + line[1] ** 2, 1e-9)));
  return apart(away, plus([0, 0], line, share));
}

function halfRoomAt(front: number): number {
  const next = ROOMS.findIndex(([at]) => at > front);
  if (next === 0) return ROOMS[0]![1];
  if (next < 0) return ROOMS.at(-1)![1];
  const [[low, narrow], [high, wide]] = [ROOMS[next - 1]!, ROOMS[next]!];
  return narrow + ((wide - narrow) * (front - low)) / (high - low);
}

function inRoom([front, side]: FloorSpot, base: FloorSpot): FloorSpot {
  const forward = Math.max(Math.min(Y.closest, base[0]), front);
  const half = Math.max(halfRoomAt(forward), Math.abs(base[1]));
  return [forward, Math.max(-half, Math.min(half, side))];
}

const metresToPasser = (place: FloorSpot, { tail, onward }: Yielder, { from, to }: Passer): number =>
  Math.min(...[plus(place, tail), plus(place, tail, 0.5), place, plus(place, onward, 0.5), plus(place, onward)].map((spot) => metresToLine(spot, from, to)));

function placeAside(now: FloorSpot, yielder: Yielder, passer: Passer): FloorSpot {
  const { base, others } = yielder;
  const crosses = (place: FloorSpot): number => Math.max(0, Y.crosses - Math.min(metresToLine(passer.from, now, place), metresToLine(passer.to, now, place)));
  const wantsClear = apart(now, base) > Y.isAside ? Y.returnsAt : Y.clear;
  if (metresToPasser(base, yielder, passer) >= wantsClear && crosses(base) === 0) return base;
  const costOf = (place: FloorSpot): number =>
    Y.costs.walker * Math.max(0, Y.clear - metresToPasser(place, yielder, passer)) +
    Y.costs.others * others.reduce((sum, other) => sum + Math.max(0, Y.roomForOthers - apart(place, other)), 0) +
    Y.costs.crossing * crosses(place) +
    Y.costs.away * apart(place, base) +
    Y.costs.turning * apart(place, now);
  const around = Array.from({ length: Y.ways }, (_, way) => (way / Y.ways) * 2 * Math.PI).flatMap((angle) =>
    [Y.clear, Y.clear + Y.farther].flatMap((reach) => [passer.from, passer.to].map((middle) => plus(middle, [Math.cos(angle), Math.sin(angle)], reach))),
  );
  const half = halfRoomAt(base[0]);
  const free = [base, [base[0], half] as const, [base[0], -half] as const, ...around].map((place) => inRoom(place, base));
  return free.map((place) => ({ place, cost: costOf(place) })).reduce((best, each) => (each.cost < best.cost ? each : best)).place;
}

export function yielded({ aside, velocity }: Yielding, yielder: Yielder, passer: Passer | undefined, seconds: number): Yielding {
  const { base } = yielder;
  const wanted = passer ? minus(placeAside(plus(base, aside), yielder, passer), base) : UNMOVED.aside;
  const pull = minus(wanted, aside);
  const quicker = plus(plus(velocity, pull, Y.spring * seconds), velocity, -Y.damping * seconds);
  const slowed = plus([0, 0], quicker, Math.min(1, Y.fastest / Math.max(size(quicker), 1e-9)));
  return { aside: minus(inRoom(plus(plus(base, aside), slowed, seconds), base), base), velocity: slowed };
}
