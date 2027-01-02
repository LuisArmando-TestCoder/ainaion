/** @central Of a body made of many parts, asks only those that can come near, and never the same place twice at one moment. Whoever lies against a tree asks it thousands of times a step, each time within the same hand's breadth, and the boughs all begin at one trunk, so their boxes overlap there and every question went through every bough. Space is cut into cubes, and the first question in a cube picks out the parts that can ever reach it, however they sway. Each answer then settles a whole ball: nothing nearer to the point asked than the skin can lie on its other side. Those balls hold for one `moment`, because the next one may blow the boughs elsewhere. A question from farther off than `reaches` goes to the whole body. */
import { distanceBetween, type Vec3 } from '../../math/vec3.ts';
import { type LayeredBody, partsReaching } from './body.ts';
import { together } from './joining.ts';

export const CLOSE_BY = { cube: 0.25, reaches: 0.15, most: 4096, span: 65_536, enough: 0.5 } as const;

const ROUND_THE_CUBE = (CLOSE_BY.cube * Math.sqrt(3)) / 2 + CLOSE_BY.reaches;
const cubeAt = (metres: number): number => Math.floor(metres / CLOSE_BY.cube);
const middleOf = (cube: number): number => (cube + 0.5) * CLOSE_BY.cube;
const wrapped = (cube: number): number => cube & (CLOSE_BY.span - 1);

interface Settled {
  readonly at: Vec3;
  readonly outside: number;
}

interface Cube {
  readonly few: LayeredBody;
  moment: number;
  settled: Settled[];
}

function settledBy(balls: readonly Settled[], at: Vec3, within: number): number | undefined {
  for (const { at: middle, outside } of balls) {
    const left = Math.abs(outside) - distanceBetween(at, middle);
    if (left > 0 && left >= within * CLOSE_BY.enough) return Math.sign(outside) * left;
  }
  return undefined;
}

export function closeBy(body: LayeredBody, moment: () => number): LayeredBody {
  const known = new Map<number, Cube>();
  const cubeOf = (at: Vec3): Cube => {
    const [x, y, z] = [cubeAt(at[0]), cubeAt(at[1]), cubeAt(at[2])];
    const key = (wrapped(x) * CLOSE_BY.span + wrapped(y)) * CLOSE_BY.span + wrapped(z);
    const met = known.get(key);
    if (met) return met;
    if (known.size >= CLOSE_BY.most) known.clear();
    const made: Cube = { few: together(partsReaching(body, [middleOf(x), middleOf(y), middleOf(z)], ROUND_THE_CUBE)), moment: moment(), settled: [] };
    known.set(key, made);
    return made;
  };
  const outsideCloseBy = (at: Vec3, within: number): number => {
    const cube = cubeOf(at);
    if (cube.few.reach === 0) return CLOSE_BY.reaches;
    const now = moment();
    if (cube.moment !== now) [cube.moment, cube.settled] = [now, []];
    const settled = settledBy(cube.settled, at, within);
    if (settled !== undefined) return settled;
    const outside = Math.min(CLOSE_BY.reaches, cube.few.outside(at, CLOSE_BY.reaches));
    cube.settled.push({ at, outside });
    return outside;
  };
  return { ...body, outside: (at, within) => (within > CLOSE_BY.reaches ? body.outside(at, within) : outsideCloseBy(at, within)) };
}
