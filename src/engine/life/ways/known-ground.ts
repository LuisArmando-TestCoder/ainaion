/** @central One piece of ground and every obstacle on it that somebody has touched. An obstacle is felt once, by the first who meets it, and looked up by all who come after, whatever creature they are. `wayOver` walks straight at the goal, asks each obstacle in its way for the way round, and then pulls the whole way tight, so nobody turns at a corner that can already be seen past. `touched` names the cells of every refused step, so whoever asked can feel whether the obstacle is still there. */
import { beside, type Cell, type Cells, isClear, isSame, walkedToward, type Way } from './cells.ts';
import { type Obstacle, obstacleAt, wayRound } from './obstacle.ts';

export const WAYS = { mostObstacles: 24 } as const;

export interface CellWay {
  readonly cells: readonly Cell[];
  readonly touched: readonly Cell[];
  readonly reaches: boolean;
}

export interface KnownGround {
  readonly wayOver: (from: Cell, to: Cell) => CellWay;
}

interface Met {
  readonly obstacle: Obstacle;
  readonly touched: number;
}

const touchKey = ({ i, j }: Cell, wall: number): string => `${i},${j},${wall}`;

function pulledTight(cells: Cells, way: readonly Cell[]): readonly Cell[] {
  const kept: Cell[] = way.slice(0, 1);
  for (let index = 1; index < way.length; index++) {
    const [before, here] = [way[index - 1]!, way[index]!];
    if (!isSame(before, kept.at(-1)!) && !isClear(cells, kept.at(-1)!, here)) kept.push(before);
  }
  const last = way.at(-1)!;
  return isSame(kept.at(-1)!, last) ? kept : [...kept, last];
}

export function createKnownGround(cells: Cells): KnownGround {
  const met = new Map<string, Met>();
  const meet = (at: Cell, wall: Way): Met => {
    const known = met.get(touchKey(at, wall));
    if (known) return known;
    const obstacle = obstacleAt(cells, at, wall);
    const touched = obstacle.rim.findIndex((touch) => touch.wall === wall && isSame(touch.at, at));
    if (obstacle.isClosed) obstacle.rim.forEach((touch, index) => met.set(touchKey(touch.at, touch.wall), { obstacle, touched: index }));
    const own = { obstacle, touched };
    met.set(touchKey(at, wall), own);
    return own;
  };
  return {
    wayOver: (from, to) => {
      const way: Cell[] = [from];
      const touched: Cell[] = [];
      for (let passed = 0; passed <= WAYS.mostObstacles; passed++) {
        const { at, refused } = walkedToward(cells, way.at(-1)!, to);
        way.push(at);
        if (refused === undefined) return { cells: pulledTight(cells, way), touched, reaches: true };
        touched.push(at, beside(at, refused));
        if (passed === WAYS.mostObstacles) break;
        const { obstacle, touched: spot } = meet(at, refused);
        const round = wayRound(obstacle, spot, to);
        way.push(...round.cells);
        if (!round.leaves) break;
      }
      return { cells: pulledTight(cells, way), touched, reaches: false };
    },
  };
}
