/** @central Something in the way that knows the way round itself. Whoever is refused a step has touched its rim; the rim is walked once with a hand on it, whatever its shape, so a hollow, a horseshoe or a whole maze gives its way out without a search. For every spot of the rim it keeps, for each of eight directions, whether one can let go there, so a later walker only looks it up. A spot is asked the first time a way needs it. A rim longer than RIM.longest, such as a coast, is known that far to either side. */
import { beside, type Cell, type Cells, cellsApart, turnedLeft, turnedRight, type Way } from './cells.ts';

export const RIM = { longest: 240, letsGoAfter: 2 } as const;

const DIRECTIONS = 8;
const NO_WALL = -1;
const ANSWER = { unasked: 0, open: 1, shut: 2 } as const;

interface Touch {
  readonly at: Cell;
  readonly wall: Way | typeof NO_WALL;
}

type Hand = (way: Way) => Way;

export interface Obstacle {
  readonly rim: readonly Touch[];
  readonly isClosed: boolean;
  readonly letsGo: (spot: number, direction: number) => boolean;
}

const DIAGONALS: readonly Cell[] = Array.from({ length: DIRECTIONS }, (_, turn) => {
  const angle = (turn / DIRECTIONS) * 2 * Math.PI;
  return { i: Math.round(Math.cos(angle)), j: Math.round(Math.sin(angle)) };
});

const directionOf = (from: Cell, to: Cell): number => (Math.round((Math.atan2(to.j - from.j, to.i - from.i) / (2 * Math.PI)) * DIRECTIONS) + DIRECTIONS) % DIRECTIONS;

function movedAlong(cells: Cells, { at, wall }: Touch, away: Hand, back: Hand): readonly Touch[] {
  const heading = away(wall as Way);
  if (!cells.mayStep(at, heading)) return [{ at, wall: heading }];
  const passed: Touch[] = [];
  let [here, facing] = [beside(at, heading), wall as Way];
  for (let turn = 0; turn < 3 && cells.mayStep(here, facing); turn++) {
    passed.push({ at: here, wall: NO_WALL });
    here = beside(here, facing);
    facing = back(facing);
  }
  return [...passed, { at: here, wall: facing }];
}

const isTouch = (one: Touch, { at, wall }: Touch): boolean => one.wall === wall && one.at.i === at.i && one.at.j === at.j;

function felt(cells: Cells, from: Touch, away: Hand, back: Hand): { readonly touches: readonly Touch[]; readonly isClosed: boolean } {
  const touches: Touch[] = [];
  let last = from;
  while (touches.length < RIM.longest) {
    const next = movedAlong(cells, last, away, back);
    last = next.at(-1)!;
    if (isTouch(last, from)) return { touches: [...touches, ...next.slice(0, -1)], isClosed: true };
    touches.push(...next);
  }
  return { touches, isClosed: false };
}

function canLetGo(cells: Cells, at: Cell, direction: number): boolean {
  const step = DIAGONALS[direction]!;
  const [ahead, aside]: readonly [Way, Way] = [step.i > 0 ? 0 : 2, step.j > 0 ? 1 : 3];
  let here = at;
  for (let taken = 0; taken < RIM.letsGoAfter; taken++) {
    if (step.i !== 0) {
      if (!cells.mayStep(here, ahead)) return false;
      here = beside(here, ahead);
    }
    if (step.j !== 0) {
      if (!cells.mayStep(here, aside)) return false;
      here = beside(here, aside);
    }
  }
  return true;
}

export function obstacleAt(cells: Cells, at: Cell, wall: Way): Obstacle {
  const from: Touch = { at, wall };
  const onward = felt(cells, from, turnedRight, turnedLeft);
  const backward = onward.isClosed ? [] : felt(cells, from, turnedLeft, turnedRight).touches;
  const rim = [...backward.toReversed(), from, ...onward.touches];
  const table = new Uint8Array(rim.length * DIRECTIONS);
  return {
    rim,
    isClosed: onward.isClosed,
    letsGo: (spot, direction) => {
      const slot = spot * DIRECTIONS + direction;
      if (table[slot] === ANSWER.unasked) table[slot] = canLetGo(cells, rim[spot]!.at, direction) ? ANSWER.open : ANSWER.shut;
      return table[slot] === ANSWER.open;
    },
  };
}

function between({ rim, isClosed }: Obstacle, from: number, to: number): readonly Cell[] {
  const count = rim.length;
  const onward = (to - from + count) % count;
  const isOnward = isClosed ? onward <= count - onward : to >= from;
  const steps = isClosed ? Math.min(onward, count - onward) : Math.abs(to - from);
  return Array.from({ length: steps + 1 }, (_, step) => rim[(from + (isOnward ? step : -step) + count) % count]!.at);
}

export interface WayRound {
  readonly cells: readonly Cell[];
  readonly leaves: boolean;
}

export function wayRound(obstacle: Obstacle, touched: number, goal: Cell): WayRound {
  const { rim, isClosed, letsGo } = obstacle;
  const start = cellsApart(rim[touched]!.at, goal);
  let [exit, cost, nearest, least] = [-1, Infinity, touched, start];
  rim.forEach(({ at }, index) => {
    const left = cellsApart(at, goal);
    if (left < least) [nearest, least] = [index, left];
    const straight = Math.abs(index - touched);
    const total = left + (isClosed ? Math.min(straight, rim.length - straight) : straight);
    if (total >= cost || left > start - 0.5) return;
    if (left <= RIM.letsGoAfter || letsGo(index, directionOf(at, goal))) [exit, cost] = [index, total];
  });
  return { cells: between(obstacle, touched, exit < 0 ? nearest : exit), leaves: exit >= 0 };
}
