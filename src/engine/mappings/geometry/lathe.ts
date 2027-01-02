/** @central What a lathe turns out of wood, brass or glass: an outline of how far out it stands at every height, spun round an upright line. `latheFaces` lays it with as many sides as asked; neighbouring slopes share one normal unless they meet at a sharp `crease`, so a bead stays round and a rim stays crisp. Every corner knows where it lies on the unrolled surface, `round` metres about and `along` metres up the outline, which is where a layered texture counts from. The same outline goes to `turnedOf` in mappings/collision, so what is seen is what is touched. */
import { normalize, type Vec3 } from '../../math/vec3.ts';
import type { Profile } from './joinery.ts';

export interface LatheCorner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly round: number;
  readonly along: number;
}

type Slope = readonly [out: number, rise: number];

const CREASE = Math.cos(0.9);

const meanOf = (one: Slope, other: Slope | undefined): Slope => {
  if (other === undefined || one[0] * other[0] + one[1] * other[1] < CREASE) return one;
  const long = Math.hypot(one[0] + other[0], one[1] + other[1]);
  return [(one[0] + other[0]) / long, (one[1] + other[1]) / long];
};

export function latheFaces(outline: Profile, sides: number, lay: (corners: readonly LatheCorner[]) => void): void {
  const widest = Math.max(...outline.map(([out]) => out));
  const metres = outline.reduce<readonly number[]>((sums, [out, up], nth) => {
    const before = outline[nth - 1];
    return [...sums, before ? sums[nth - 1]! + Math.hypot(out - before[0], up - before[1]) : 0];
  }, []);
  const slopes = outline.slice(1).map(([out, up], nth): Slope => {
    const [before, under] = outline[nth]!;
    const long = Math.max(1e-6, Math.hypot(out - before, up - under));
    return [(up - under) / long, (before - out) / long];
  });
  slopes.forEach((slope, nth) => {
    const ends = [meanOf(slope, slopes[nth - 1]), meanOf(slope, slopes[nth + 1])] as const;
    const cornerAt = (side: number, end: 0 | 1): LatheCorner => {
      const [out, up] = outline[nth + end]!;
      const turn = (side / sides) * 2 * Math.PI;
      const [leans, rises] = ends[end];
      return { at: [out * Math.cos(turn), up, out * Math.sin(turn)], normal: normalize([leans * Math.cos(turn), rises, leans * Math.sin(turn)]), round: turn * widest, along: metres[nth + end]! };
    };
    for (let side = 0; side < sides; side++) lay([cornerAt(side, 0), cornerAt(side, 1), cornerAt(side + 1, 1), cornerAt(side + 1, 0)]);
  });
}
