/** @central The roughest and cheapest layer of a body that is asked again and again round the same place, as a trunk is by whoever leans on it. Space is cut into small cubes, and the first question in a cube is answered once for its middle. Nothing in the cube can be nearer to the skin than that answer less the way to the middle, so as long as some is left the cube has settled it, and only a point within a hand's breadth of the skin is worked out again. What is remembered is forgotten when it grows past `most` cubes. */
import { distanceBetween, type Vec3 } from '../../math/vec3.ts';
import { bounded, type LayeredBody } from './body.ts';

export const REMEMBERS = { cube: 0.03, enough: 0.01, most: 40_000, within: 1, span: 65_536 } as const;

const cubeAt = (metres: number): number => Math.floor(metres / REMEMBERS.cube);
const middleOf = (cube: number): number => (cube + 0.5) * REMEMBERS.cube;
const wrapped = (cube: number): number => cube & (REMEMBERS.span - 1);

export function remembered(body: LayeredBody): LayeredBody {
  const known = new Map<number, number>();
  const answerIn = (middle: Vec3, key: number): number => {
    const answer = known.get(key);
    if (answer !== undefined) return answer;
    if (known.size >= REMEMBERS.most) known.clear();
    const worked = body.outside(middle, 0, REMEMBERS.within);
    known.set(key, worked);
    return worked;
  };
  return bounded(body.middle, body.reach, (at, fine, within) => {
    const [x, y, z] = [cubeAt(at[0]), cubeAt(at[1]), cubeAt(at[2])];
    const middle: Vec3 = [middleOf(x), middleOf(y), middleOf(z)];
    const answer = answerIn(middle, (wrapped(x) * REMEMBERS.span + wrapped(y)) * REMEMBERS.span + wrapped(z));
    const left = Math.abs(answer) - distanceBetween(at, middle);
    return left > 0 && left >= Math.min(within, REMEMBERS.enough) ? Math.sign(answer) * left : body.outside(at, fine, within);
  });
}
