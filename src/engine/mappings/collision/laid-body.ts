/** @central The stones that stand out of one face of a wall or a pavement, as hands and feet meet them (geometry/laid-stones.ts). Nothing is laid before somebody comes near: a point is brought onto the bond, the one or few stones about it are laid by the function that lays them for the eye, as fine as the closest picture, and kept. A stone has no underside, for it sits on its bed, so a point is within it when a way straight out of the wall leaves the stone. The bed itself is whatever the builder says is solid. */
import type { Vec3 } from '../../math/vec3.ts';
import { type Bond, type BondedStone, bondedStones, type LaidCorner, layStones, type Span, spotsOn, type StoneShape, standsOf, type WallFace } from '../geometry/index.ts';
import { type LayeredBody, TOUCHED_BODY } from './body.ts';
import { metresToTriangle, rayMeets } from './triangles.ts';

export const LAID_BODY = { into: 0.02, aside: 0.06 } as const;


export interface LaidWear {
  readonly bond: Bond;
  readonly shape: StoneShape;
  readonly isMine: (stone: BondedStone) => boolean;
}

const CORNER = 3;
const TRIANGLE = 3 * CORNER;

const touches = ([low, high]: Span, at: number, within: number): boolean => low - within < at && high + within > at;

export function laidBody(face: WallFace, { bond, shape, isMine }: LaidWear): Pick<LayeredBody, 'outside'> {
  const spotOf = spotsOn(face);
  const laid = new Map<string, Float64Array>();
  const most = standsOf(shape) + (shape.boss?.rough ?? 0) * 2;
  const [along, up] = ([0, 1] as const).map((axis) => face.corners.map(({ on }) => on[axis])).map((values) => [Math.min(...values), Math.max(...values)] as const) as [Span, Span];
  const isBeside = ([x, y]: readonly [number, number], within: number): boolean => touches(along, x, within) && touches(up, y, within);
  const trianglesOf = (stone: BondedStone): Float64Array => {
    const key = `${stone.along[0]} ${stone.up[0]}`;
    const known = laid.get(key);
    if (known) return known;
    const metres: number[] = [];
    layStones({ ...face, stone }, bond, shape, () => true, shape.boss ? 'rough' : 'cut', (piece: readonly LaidCorner[]) => {
      for (let nth = 2; nth < piece.length; nth++) metres.push(...piece[0]!.at, ...piece[nth - 1]!.at, ...piece[nth]!.at);
    });
    const made = new Float64Array(metres);
    laid.set(key, made);
    return made;
  };
  const near = ([x, y]: readonly [number, number], within: number): readonly Float64Array[] =>
    (face.stone ? [face.stone] : bondedStones(bond, { along: [x - within, x + within], up: [y - within, y + within] }))
      .filter((stone) => touches(stone.along, x, within) && touches(stone.up, y, within) && isMine(stone)).map(trianglesOf);
  const isUnder = (stone: Float64Array, at: Vec3, out: Vec3): boolean => {
    let leaves = 0;
    for (let corner = 0; corner < stone.length; corner += TRIANGLE) leaves += Math.sign(rayMeets(stone, at, out, corner, corner + CORNER, corner + 2 * CORNER));
    return leaves > 0;
  };
  return {
    outside: (at, within) => {
      const spot = spotOf?.(at);
      if (!spot || spot.over < -LAID_BODY.into) return Infinity;
      if (spot.over > most) return spot.over - most;
      const reach = Math.max(LAID_BODY.aside, Math.min(within, most));
      if (!isBeside(spot.on, reach + shape.deep)) return reach;
      let least = reach;
      let side = 1;
      for (const stone of near(spot.on, reach)) {
        if (isUnder(stone, at, spot.out)) side = -1;
        if (within <= TOUCHED_BODY.asksOnlySide) continue;
        for (let corner = 0; corner < stone.length; corner += TRIANGLE) least = Math.min(least, metresToTriangle(stone, ...at, corner, corner + CORNER, corner + 2 * CORNER));
      }
      return side * least;
    },
  };
}
