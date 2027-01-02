/** @central Lofts: solid shapes made by joining a row of closed rings, the one way every garden object, gate, street lamp and piece of furniture is modelled. A ring is round, square or anything between, may be fluted like a column or lobed like a rope, and closes to a point where its size is zero. A ring may also carry a `relief`, how far each of its sides reaches as a share of a plain ring, which is how a limb of layered geometry becomes a loft (limb-loft.ts). A ring that `isHollow` is seen from within, like the bore of a pipe. */
import type { Vec3 } from '../math/index.ts';

export interface Ring {
  readonly at: Vec3;
  readonly wide: Vec3;
  readonly tall: Vec3;
  readonly square?: number;
  readonly flute?: number;
  readonly twist?: number;
  readonly relief?: readonly number[];
  readonly isHollow?: boolean;
}

export interface Loft {
  readonly rings: readonly Ring[];
  readonly sides: number;
}

const ROPE_STRANDS = 3;
const ROPE_DEPTH = 0.22;

export function ringPoint(ring: Ring, side: number, sides: number): Vec3 {
  const angle = (side / sides) * 2 * Math.PI;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const square = ring.square ?? 0;
  const fluted = side % 2 === 1 ? 1 - (ring.flute ?? 0) : 1;
  const lobed = ring.twist === undefined ? 1 : 1 + ROPE_DEPTH * Math.cos(ROPE_STRANDS * (angle - ring.twist));
  const reach = (1 - square + square / Math.max(Math.abs(c), Math.abs(s))) * fluted * lobed * (ring.relief?.[side] ?? 1);
  const point = (axis: 0 | 1 | 2): number => ring.at[axis] + (ring.wide[axis] * c + ring.tall[axis] * s) * reach;
  return [point(0), point(1), point(2)];
}

function closed(rings: readonly Ring[]): readonly Ring[] {
  const shut = (ring: Ring): Ring => ({ ...ring, wide: [0, 0, 0], tall: [0, 0, 0] });
  return [shut(rings[0]!), ...rings, shut(rings[rings.length - 1]!)];
}

export type Turned = readonly [height: number, radius: number, shape?: { readonly square?: number; readonly flute?: number }];

export function lathe(profile: readonly Turned[], sides: number, foot: Vec3 = [0, 0, 0], lean: readonly [number, number] = [0, 0]): Loft {
  const rings = profile.map(([height, radius, shape]): Ring => ({ at: [foot[0] + lean[0] * height, foot[1] + height, foot[2] + lean[1] * height], wide: [radius, 0, 0], tall: [0, 0, radius], ...shape }));
  return { rings: closed(rings), sides };
}

export function barrel(profile: readonly { readonly back: number; readonly radius: number; readonly isHollow?: boolean }[], sides: number, front: Vec3): Loft {
  const rings = profile.map(({ back, radius, isHollow = false }): Ring => ({ isHollow, at: [front[0], front[1], front[2] - back], wide: [-radius, 0, 0], tall: [0, radius, 0] }));
  return { rings: closed(rings), sides };
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec3): Vec3 => {
  const size = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  return [v[0] / size, v[1] / size, v[2] / size];
};
const scaled = (v: Vec3, by: number): Vec3 => [v[0] * by, v[1] * by, v[2] * by];

export interface Strip {
  readonly at: Vec3;
  readonly wide: number;
  readonly tall?: number;
  readonly square?: number;
  readonly twist?: number;
}

export function along(strips: readonly Strip[], sides: number, face: Vec3 = [0, 1, 0]): Loft {
  const rings = strips.map((strip, index): Ring => {
    const before = strips[Math.max(0, index - 1)]!.at;
    const after = strips[Math.min(strips.length - 1, index + 1)]!.at;
    const heading = unit([after[0] - before[0], after[1] - before[1], after[2] - before[2]]);
    const across = unit(cross(face, heading));
    const { at, wide, tall = wide, ...shape } = strip;
    return { at, wide: scaled(across, wide), tall: scaled(cross(heading, across), tall), ...shape };
  });
  return { rings: closed(rings), sides };
}

export function beam(halfLength: number, halfWide: number, halfTall: number, height: (z: number) => number, steps: number, flare = 0): Loft {
  const rings = Array.from({ length: steps + 1 }, (_, index): Ring => {
    const share = (index / steps) * 2 - 1;
    const z = share * halfLength;
    return { at: [0, height(z), z], wide: [halfWide, 0, 0], tall: [0, halfTall, flare * share * halfTall], square: 1 };
  });
  return { rings: closed(rings), sides: 8 };
}

export function block(half: Vec3, middle: Vec3): Loft {
  const ring = (z: number): Ring => ({ at: [middle[0], middle[1], middle[2] + z], wide: [half[0], 0, 0], tall: [0, half[1], 0], square: 1 });
  return { rings: closed([ring(-half[2]), ring(half[2])]), sides: 8 };
}

export function moved(loft: Loft, by: Vec3): Loft {
  return { ...loft, rings: loft.rings.map((ring) => ({ ...ring, at: [ring.at[0] + by[0], ring.at[1] + by[1], ring.at[2] + by[2]] })) };
}

export function loftBounds(loft: Loft): { readonly low: Vec3; readonly high: Vec3 } {
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const ring of loft.rings) {
    for (let side = 0; side < loft.sides; side++) {
      ringPoint(ring, side, loft.sides).forEach((value, axis) => {
        low[axis] = Math.min(low[axis]!, value);
        high[axis] = Math.max(high[axis]!, value);
      });
    }
  }
  return { low, high };
}
