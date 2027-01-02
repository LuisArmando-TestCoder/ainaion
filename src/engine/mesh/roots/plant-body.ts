/** @central The workshop in which every plant of the jungle is built: tubes that close at both ends, closed skins over a grid of points, leaves with a fold along the rib, ribbons and fans, all packed into the same small vertex. On bark, whose skin hangs from no root, the second place of a vertex says where it lies in the grain of its own wood: two metres across the limb and one along it; and where other matter holds its glow, bark holds how far its relief sinks before the next body takes over. Beside its matter a vertex says how far aside from the midrib of its leaf it lies. The body of a tree is told how far its wood gives (`givesAt`), and each of its vertices then holds how many metres it gives in the wind, as a share of `span`; any other plant holds how freely it `sways`. A body remembers its wood piece by piece, so `mould` can let the pieces grow together, and whoever sets a plant on it can ask for its real skin. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Place } from '../../mappings/places/index.ts';
import type { WoodSkin } from '../../world/roots/jungle-trees.ts';
import { degrees, neededPoints, sharpestTurn } from '../curve.ts';
import { packedSink, type SeenBetween } from '../../mappings/geometry/index.ts';
import { growTogether, type Wood } from './wood-grown.ts';
import { strandPart, trunkPart, type WoodPart } from './wood-parts.ts';

export const ROUND = degrees(8);
export const JUNGLE_VERTEX_FLOATS = 8;
export const JUNGLE_MATTER = { bark: 0, leaf: 1, fern: 2, petal: 3, beard: 4, moss: 5 } as const;
export const MATTER_STEP = 32;
export const ASIDE_STEPS = 15;
export const TREE_SWAYS = { span: 1.6, dangles: 0.5 } as const;

export interface PlantBody {
  readonly vertices: ArrayBuffer;
  readonly triangles: Uint32Array<ArrayBuffer>;
}

export type Dice = () => number;

export interface Paint {
  readonly matter: keyof typeof JUNGLE_MATTER;
  readonly glow?: number;
  readonly shade?: number;
  readonly sways?: number;
  readonly gives?: number;
}

export interface LeafShape {
  readonly at: Vec3;
  readonly along: Vec3;
  readonly normal: Vec3;
  readonly long: number;
  readonly wide: number;
  readonly paint: Paint;
  readonly tipGlow?: number;
  readonly isPointed?: boolean;
}

export const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;
export const roundAt = (angle: number, reach: number, y: number): Vec3 => [Math.cos(angle) * reach, y, Math.sin(angle) * reach];

const unsigned = (share: number): number => Math.round(Math.max(0, Math.min(1, share)) * 255);
const signed = (share: number): number => Math.round(Math.max(-1, Math.min(1, share)) * 127);
const FOLD = 0.45;
const RIBBED = [1, 0.5, 0, -0.5, -1, -0.5, 0, 0.5] as const;
export const ribbedAt = (corner: number): number => RIBBED[corner % RIBBED.length]!;

export function createBody(givesAt?: (at: Vec3) => number) {
  const swaysOf = (at: Vec3, { gives, sways = 0 }: Paint): number => (givesAt ? ((gives ?? givesAt(at)) + sways * TREE_SWAYS.dangles) / TREE_SWAYS.span : sways);
  const rows: { readonly at: Vec3; readonly out: Vec3; readonly normal: Vec3; readonly paint: Paint; readonly along: number; readonly aside: number; readonly sinks?: number }[] = [];
  const triangles: number[] = [];
  const parts: WoodPart[] = [];
  const wood: Wood = { parts, triangles, rowAt: (row) => rows[row]!, lay: (row, moved) => { rows[row] = { ...rows[row]!, ...moved }; } };
  const put = (at: Vec3, out: Vec3, normal: Vec3, paint: Paint, along: number, aside = 0): number => rows.push({ at, out, normal, paint, along, aside }) - 1;
  const capped = (first: number, sides: number, tip: Vec3, way: Vec3, paint: Paint, along: number): void => {
    const end = put(tip, rows[first]!.out, way, paint, along);
    for (let side = 0; side < sides; side++) triangles.push(first + side, first + ((side + 1) % sides), end);
  };
  const bends: number[] = [];
  const tube = (line: readonly Vec3[], thick: readonly number[], sides: number, paintAt: (share: number) => Paint, mostTurn = ROUND, longest = Infinity): void => {
    const needed = neededPoints({ points: line, girths: thick }, mostTurn, longest);
    const [points, girths] = [needed.map((index) => line[index]!), needed.map((index) => thick[index]!)];
    bends.push(sharpestTurn(points));
    let right: Vec3 = [1, 0, 0];
    const start = rows.length;
    const long = [0];
    points.slice(1).forEach((point, piece) => long.push(long[piece]! + length(sub(point, points[piece]!))));
    const grainFrom = (start * 0.37) % 40;
    points.forEach((point, piece) => {
      const way = normalize(sub(points[Math.min(points.length - 1, piece + 1)]!, points[Math.max(0, piece - 1)]!));
      const flat = sub(right, scale(way, dot(right, way)));
      right = normalize(length(flat) > 0.05 ? flat : cross(way, [0, 0, 1]));
      const over = cross(way, right);
      const share = needed[piece]! / (line.length - 1);
      const first = rows.length;
      const paint = paintAt(share);
      const grainAt = (turn: number): Vec3 => (paint.matter === 'bark' ? [Math.cos(turn) * girths[piece]!, Math.sin(turn) * girths[piece]!, grainFrom + long[piece]!] : [0, 0, 0]);
      for (let side = 0; side < sides; side++) {
        const turn = (side / sides) * 2 * Math.PI;
        const out = add(scale(right, Math.cos(turn)), scale(over, Math.sin(turn)));
        const here = put(add(point, scale(out, girths[piece]!)), grainAt(turn), out, paint, share);
        if (piece === 0) continue;
        const next = here - side + ((side + 1) % sides);
        triangles.push(here - sides, next - sides, here, here, next - sides, next);
      }
      if (piece === points.length - 1) capped(first, sides, add(point, scale(way, girths[piece]! * 1.5)), way, paintAt(1), 1);
    });
    const back = normalize(sub(points[0]!, points[1]!));
    capped(start, sides, add(points[0]!, scale(back, girths[0]! * 0.6)), back, paintAt(0), 0);
    if (paintAt(0).matter === 'bark') parts.push(strandPart(points, girths, start, rows.length, 'arm'));
  };
  const skin = (rings: readonly (readonly Vec3[])[], tip: Vec3, paintAt: (ring: number, column: number) => Paint, girth = 1): void => {
    const sides = rings[0]!.length;
    const pointAt = (ring: number, column: number): Vec3 => rings[Math.max(0, Math.min(rings.length - 1, ring))]![(column + sides) % sides]!;
    const starts = rings.map((points, ring) => {
      const heart = scale(points.reduce<Vec3>((sum, point) => add(sum, point), [0, 0, 0]), 1 / sides);
      const first = rows.length;
      points.forEach((point, column) => {
        const slope = normalize(cross(sub(pointAt(ring + 1, column), pointAt(ring - 1, column)), sub(pointAt(ring, column + 1), pointAt(ring, column - 1))));
        put(point, [point[0] - heart[0], point[2] - heart[2], point[1]], dot(slope, sub(point, heart)) < 0 ? scale(slope, -1) : slope, paintAt(ring, column), ring / (rings.length - 1));
      });
      return first;
    });
    starts.slice(1).forEach((here, ring) => {
      const below = starts[ring]!;
      for (let column = 0; column < sides; column++) {
        const next = (column + 1) % sides;
        triangles.push(below + column, below + next, here + column, here + column, below + next, here + next);
      }
    });
    capped(starts.at(-1)!, sides, tip, [0, 1, 0], paintAt(rings.length - 1, 0), 1);
    parts.push(trunkPart(rings, girth, starts[0]!, rows.length, 'giant'));
  };
  const facets = (rings: readonly (readonly Vec3[])[], tip: Vec3, paintAt: (share: number) => Paint): void => {
    const sides = rings[0]!.length;
    const cornerOf = (points: readonly Vec3[], side: number): Vec3 => points[side % sides]!;
    const face = (corners: readonly { readonly at: Vec3; readonly share: number }[]): void => {
      const [one, two, three] = corners.map(({ at }) => at) as [Vec3, Vec3, Vec3];
      const heart = scale(rings[0]!.reduce<Vec3>((sum, point) => add(sum, point), [0, 0, 0]), 1 / sides);
      const flat = normalize(cross(sub(two, one), sub(three, one)));
      const normal = dot(flat, sub(one, heart)) < 0 ? scale(flat, -1) : flat;
      const first = rows.length;
      corners.forEach(({ at, share }) => put(at, [0, 0, 0], normal, paintAt(share), share));
      for (let next = 1; next < corners.length - 1; next++) triangles.push(first, first + next, first + next + 1);
    };
    for (let side = 0; side < sides; side++) {
      rings.slice(1).forEach((over, ring) => {
        const [low, high] = [ring / rings.length, (ring + 1) / rings.length];
        const under = rings[ring]!;
        face([{ at: cornerOf(under, side), share: low }, { at: cornerOf(under, side + 1), share: low }, { at: cornerOf(over, side + 1), share: high }, { at: cornerOf(over, side), share: high }]);
      });
      const share = (rings.length - 1) / rings.length;
      face([{ at: cornerOf(rings.at(-1)!, side), share }, { at: cornerOf(rings.at(-1)!, side + 1), share }, { at: tip, share: 1 }]);
    }
  };
  const leaf = ({ at, along, normal, long, wide, paint, tipGlow = paint.glow ?? 0, isPointed = false }: LeafShape): void => {
    const side = normalize(cross(along, normal));
    const half = (share: number): Vec3 => scale(side, (wide / 2) * share);
    const [left, right] = [normalize(sub(normal, scale(side, FOLD))), normalize(add(normal, scale(side, FOLD)))];
    const base = put(at, scale(along, -long / 2), normal, paint, 0);
    put(at, add(scale(along, isPointed ? -long * 0.16 : 0), half(-1)), left, paint, isPointed ? 0.34 : 0.5, -1);
    put(at, add(scale(along, isPointed ? -long * 0.16 : 0), half(1)), right, paint, isPointed ? 0.34 : 0.5, 1);
    triangles.push(base, base + 1, base + 2);
    if (isPointed) {
      put(at, add(scale(along, long * 0.2), half(-0.66)), left, paint, 0.7, -0.66);
      put(at, add(scale(along, long * 0.2), half(0.66)), right, paint, 0.7, 0.66);
      triangles.push(base + 2, base + 1, base + 3, base + 2, base + 3, base + 4);
    }
    const tip = put(at, scale(along, long / 2), normal, { ...paint, glow: tipGlow }, 1);
    triangles.push(tip - 1, tip - 2, tip);
  };
  const ribbon = (points: readonly Vec3[], sideAt: (piece: number) => Vec3, wideAt: (share: number) => number, paintAt: (share: number) => Paint, trough = 0): void => {
    points.forEach((point, piece) => {
      const share = piece / (points.length - 1);
      const side = sideAt(piece);
      const way = sub(points[Math.min(points.length - 1, piece + 1)]!, points[Math.max(0, piece - 1)]!);
      const normal = normalize(cross(side, way));
      const paint = paintAt(share);
      const [near, far] = paint.matter === 'petal' ? [share, share] : [0, 1];
      const here = put(point, scale(side, -wideAt(share) / 2), normalize(add(normal, scale(side, trough))), paint, near, -1);
      put(point, scale(side, wideAt(share) / 2), normalize(sub(normal, scale(side, trough))), paint, far, 1);
      if (piece > 0) triangles.push(here - 2, here - 1, here, here, here - 1, here + 1);
    });
  };
  const fan = (middle: Vec3, rim: readonly Vec3[], normal: Vec3, inside: Paint, outside: Paint): void => {
    const heart = put(middle, [0, 0, 0], normal, inside, 0);
    rim.forEach((at, index) => put(at, [0, 0, 0], normalize(add(normal, scale(sub(at, middle), 0.25))), outside, 1, ribbedAt(index)));
    rim.forEach((_, index) => triangles.push(heart, heart + 1 + index, heart + 1 + ((index + 1) % rim.length)));
  };
  const sheet = (middle: Vec3, offsets: readonly (readonly Vec3[])[], reaches: readonly number[], paint: Paint | ((reach: number) => Paint), asides: readonly number[] = []): void => {
    const columns = offsets[0]!.length;
    const first = rows.length;
    offsets.forEach((ring, nth) => ring.forEach((offset, column) => {
      const outer = offsets[Math.min(offsets.length - 1, nth + 1)]![column]!;
      const inner = offsets[Math.max(0, nth - 1)]![column]!;
      const facing = normalize(cross(sub(ring[Math.min(columns - 1, column + 1)]!, ring[Math.max(0, column - 1)]!), sub(outer, inner)));
      put(middle, offset, facing[1] < 0 ? scale(facing, -1) : facing, typeof paint === 'function' ? paint(reaches[nth]!) : paint, reaches[nth]!, asides[column]);
    }));
    offsets.slice(1).forEach((_, nth) => {
      for (let column = 0; column < columns - 1; column++) {
        const at = first + nth * columns + column;
        triangles.push(at, at + 1, at + columns, at + columns, at + 1, at + columns + 1);
      }
    });
  };
  const mould = (skin: WoodSkin, seen: SeenBetween, place?: Place): void => growTogether(wood, skin, seen, place);
  const packed = (): PlantBody => {
    const vertices = new ArrayBuffer(rows.length * JUNGLE_VERTEX_FLOATS * 4);
    const [metres, small, bytes] = [new Float32Array(vertices), new Int8Array(vertices), new Uint8Array(vertices)];
    rows.forEach(({ at, out, normal, paint, along, aside, sinks = 0 }, index) => {
      const { matter, glow = 0, shade = 1 } = paint;
      metres.set([...at, ...out], index * JUNGLE_VERTEX_FLOATS);
      small.set([...normal.map(signed), signed(swaysOf(at, paint))], index * JUNGLE_VERTEX_FLOATS * 4 + 24);
      bytes.set([JUNGLE_MATTER[matter] * MATTER_STEP + ASIDE_STEPS + Math.round(ASIDE_STEPS * aside), unsigned(matter === 'bark' ? packedSink(sinks) / 2 + 0.5 : glow), unsigned(shade), unsigned(along)], index * JUNGLE_VERTEX_FLOATS * 4 + 28);
    });
    return { vertices, triangles: Uint32Array.from(triangles) };
  };
  return { givesAt, tube, skin, facets, leaf, ribbon, fan, sheet, mould, packed, wood, bends };
}

export type Body = ReturnType<typeof createBody>;
