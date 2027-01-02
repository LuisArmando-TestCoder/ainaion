/** @central A block as a hand leaves it. `easedFaces` breaks its edges by a few millimetres, so that light runs along them; from afar, when that is lost, its corners go back to where the sharp block has them. `cushionFaces` rounds it further and lets every side swell towards its middle, which makes a seat, a pillow or a mattress out of it. Both stay within the block but for the swelling, so what meets the block also meets them. */
import { normalize, type Vec3 } from '../../math/vec3.ts';
import type { SettlingCorner } from './raised.ts';

export interface Box {
  readonly low: Vec3;
  readonly high: Vec3;
}

export interface Side {
  readonly axis: 0 | 1 | 2;
  readonly sign: 1 | -1;
}

type LayFace = (corners: readonly SettlingCorner[], side: Side) => void;

const AXES = [0, 1, 2] as const;
const ENDS = [-1, 1] as const;
const SIDES: readonly Side[] = AXES.flatMap((axis) => ENDS.map((sign) => ({ axis, sign })));

const mixOf = (each: (axis: 0 | 1 | 2) => number): Vec3 => [each(0), each(1), each(2)];
const facing = ({ axis, sign }: Side): Vec3 => mixOf((each) => (each === axis ? sign : 0));

function roundedAt({ low, high }: Box, round: number, spot: Vec3): { readonly at: Vec3; readonly normal: Vec3 } {
  const core = mixOf((axis) => Math.min(high[axis] - round, Math.max(low[axis] + round, spot[axis])));
  const normal = normalize(mixOf((axis) => spot[axis] - core[axis]));
  return { at: mixOf((axis) => core[axis] + normal[axis] * round), normal };
}

export const thinnestOf = ({ low, high }: Box): number => Math.min(...AXES.map((axis) => high[axis] - low[axis]));

export function easedFaces(box: Box, round: number, lay: LayFace, isSeen: (side: Side) => boolean = () => true): void {
  const { low, high } = box;
  for (const side of SIDES.filter(isSeen)) {
    const rests = facing(side);
    const u = AXES.find((axis) => axis !== side.axis)!;
    const spotAt = (one: number, other: number, inset: number): Vec3 => mixOf((axis) => {
      const end = axis === side.axis ? side.sign : axis === u ? one : other;
      const within = axis === side.axis ? 0 : inset;
      return end < 0 ? low[axis] + within : high[axis] - within;
    });
    const around = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    const inner = around.map(([one, other]): SettlingCorner => ({ at: spotAt(one, other, round), normal: rests, sinks: [0, 0, 0], rests, height: round }));
    const outer = around.map(([one, other]): SettlingCorner => {
      const sharp = spotAt(one, other, 0);
      const { at, normal } = roundedAt(box, round, sharp);
      return { at, normal, sinks: mixOf((axis) => sharp[axis] - at[axis]), rests, height: round };
    });
    lay(inner, side);
    around.forEach((_, nth) => lay([outer[nth]!, outer[(nth + 1) % 4]!, inner[(nth + 1) % 4]!, inner[nth]!], side));
  }
}

const CUSHION_LINES = { near: [0, 0.45, 1], plain: [0.3, 1] } as const;

export interface Cushion {
  readonly round: number;
  readonly swells: number;
}

export function cushionFaces(box: Box, { round, swells }: Cushion, lay: LayFace, isSeen: (side: Side) => boolean = () => true, fineness: keyof typeof CUSHION_LINES = 'near'): void {
  const { low, high } = box;
  const linesOn = (axis: 0 | 1 | 2): readonly number[] => {
    const from = CUSHION_LINES[fineness].map((share) => low[axis] + round * share);
    return [...from, (low[axis] + high[axis]) / 2, ...from.map((metres) => low[axis] + high[axis] - metres).reverse()];
  };
  for (const side of SIDES.filter(isSeen)) {
    const [u, v] = AXES.filter((axis) => axis !== side.axis) as [0 | 1 | 2, 0 | 1 | 2];
    const share = (axis: 0 | 1 | 2, at: number): number => (at - low[axis]) / (high[axis] - low[axis]);
    const hump = (along: number): number => 4 * along * (1 - along);
    const cornerAt = (one: number, other: number): SettlingCorner => {
      const spot = mixOf((axis) => (axis === side.axis ? (side.sign < 0 ? low[axis] : high[axis]) : axis === u ? one : other));
      const { at, normal } = roundedAt(box, round, spot);
      const [a, b] = [share(u, one), share(v, other)];
      const tilt = mixOf((axis) => (axis === side.axis ? 0 : -swells * (axis === u ? (4 * (1 - 2 * a) * hump(b)) / (high[u] - low[u]) : (4 * (1 - 2 * b) * hump(a)) / (high[v] - low[v]))));
      const swollen = swells * hump(a) * hump(b);
      return { at: mixOf((axis) => at[axis] + (axis === side.axis ? side.sign * swollen : 0)), normal: normalize(mixOf((axis) => normal[axis] + tilt[axis])), sinks: [0, 0, 0], rests: normal, height: 0 };
    };
    const grid = linesOn(u).map((one) => linesOn(v).map((other) => cornerAt(one, other)));
    grid.slice(1).forEach((row, nth) => row.slice(1).forEach((corner, over) => lay([grid[nth]![over]!, row[over]!, corner, grid[nth]![over + 1]!], side)));
  }
}
