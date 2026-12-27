/** @central The few shapes that everything alive in the caves is built from: tubes along a bend, turned bowls, leaves, and faceted needles. A corner carries its place, its normal, how much of its own light it gives off, and how freely it moves. */
import { add, anyPerpendicular, cross, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';

export const GROWTH_FLOATS = 8;

export interface Growth {
  readonly data: number[];
}

export interface Ring {
  readonly at: Vec3;
  readonly radius: number;
  readonly glow: number;
  readonly loose: number;
}

export const newGrowth = (): Growth => ({ data: [] });

function corner({ data }: Growth, at: Vec3, normal: Vec3, glow: number, loose: number): void {
  data.push(...at, ...normal, glow, loose);
}

export function flat(growth: Growth, [a, b, c]: readonly [Vec3, Vec3, Vec3], glow: readonly [number, number, number], loose: readonly [number, number, number], normal = normalize(cross(sub(b, a), sub(c, a)))): void {
  [a, b, c].forEach((at, index) => corner(growth, at, normal, glow[index]!, loose[index]!));
}

function around(way: Vec3): readonly [Vec3, Vec3] {
  const side = normalize(anyPerpendicular(way));
  return [side, cross(way, side)];
}

export function tube(growth: Growth, rings: readonly Ring[], sides: number): void {
  const spots = rings.map(({ at, radius }, index) => {
    const way = normalize(sub(rings[Math.min(rings.length - 1, index + 1)]!.at, rings[Math.max(0, index - 1)]!.at));
    const [right, over] = around(way);
    return Array.from({ length: sides + 1 }, (_, side) => {
      const turn = (side / sides) * 2 * Math.PI;
      const out = add(scale(right, Math.cos(turn)), scale(over, Math.sin(turn)));
      return { at: add(at, scale(out, radius)), out };
    });
  });
  for (let ring = 1; ring < rings.length; ring++) {
    const [low, high] = [rings[ring - 1]!, rings[ring]!];
    for (let side = 0; side < sides; side++) {
      const [a, b, c, d] = [spots[ring - 1]![side]!, spots[ring - 1]![side + 1]!, spots[ring]![side + 1]!, spots[ring]![side]!];
      for (const [spot, own] of [[a, low], [b, low], [c, high], [a, low], [c, high], [d, high]] as const) corner(growth, spot.at, spot.out, own.glow, own.loose);
    }
  }
}

export interface Bowl {
  readonly radius: number;
  readonly y: number;
  readonly glow: number;
  readonly loose?: number;
}

export function turned(growth: Growth, centre: Vec3, bowls: readonly Bowl[], sides: number, wave: (turn: number, index: number) => number = () => 1): void {
  const at = ({ radius, y }: Bowl, index: number, side: number): Vec3 => {
    const turn = (side / sides) * 2 * Math.PI;
    const reach = radius * wave(turn, index);
    return add(centre, [Math.cos(turn) * reach, y, Math.sin(turn) * reach]);
  };
  const normalAt = (index: number, side: number): Vec3 => {
    const [before, after] = [Math.max(0, index - 1), Math.min(bowls.length - 1, index + 1)];
    const turn = (side / sides) * 2 * Math.PI;
    const [rise, spread] = [bowls[after]!.y - bowls[before]!.y, bowls[after]!.radius - bowls[before]!.radius];
    return normalize([Math.cos(turn) * rise, -spread, Math.sin(turn) * rise]);
  };
  for (let index = 1; index < bowls.length; index++) {
    for (let side = 0; side < sides; side++) {
      const quad = [[index - 1, side], [index - 1, side + 1], [index, side + 1], [index - 1, side], [index, side + 1], [index, side]] as const;
      const from = bowls[index - 1]!.radius === 0 ? 3 : 0;
      for (const [ring, spoke] of quad.slice(from, bowls[index]!.radius === 0 ? 3 : 6)) corner(growth, at(bowls[ring]!, ring, spoke), normalAt(ring, spoke), bowls[ring]!.glow, bowls[ring]!.loose ?? 0);
    }
  }
}

export function leaf(growth: Growth, spine: readonly Vec3[], widthAt: (share: number) => number, side: Vec3, glowAt: (share: number) => number, looseAt: (share: number) => number, keel = 0.25): void {
  const last = spine.length - 1;
  for (let index = 0; index < last; index++) {
    const [near, far] = [index / last, (index + 1) / last];
    const [a, b] = [spine[index]!, spine[index + 1]!];
    const lift = scale(normalize(cross(side, sub(b, a))), keel);
    for (const hand of [-1, 1]) {
      const edge = (at: Vec3, share: number): Vec3 => add(at, scale(add(scale(side, hand), lift), widthAt(share)));
      const [p, q] = [edge(a, near), edge(b, far)];
      const [ga, gb, la, lb] = [glowAt(near), glowAt(far), looseAt(near), looseAt(far)];
      flat(growth, hand > 0 ? [a, p, q] : [a, q, p], hand > 0 ? [ga, ga, gb] : [ga, gb, ga], hand > 0 ? [la, la, lb] : [la, lb, la]);
      flat(growth, hand > 0 ? [a, q, b] : [a, b, q], [ga, gb, gb], [la, lb, lb]);
    }
  }
}

const BLADE = { widest: 0.42, keel: 0.3 } as const;

export function blade(growth: Growth, foot: Vec3, tip: Vec3, wide: number, side: Vec3, glow: readonly [foot: number, tip: number], loose: number): void {
  const way = sub(tip, foot);
  const middle = add(foot, scale(way, BLADE.widest));
  const lift = scale(normalize(cross(side, way)), wide * BLADE.keel);
  const own = glow[0] + (glow[1] - glow[0]) * BLADE.widest;
  for (const hand of [-1, 1]) {
    const edge = add(add(middle, scale(side, wide * hand)), lift);
    flat(growth, hand > 0 ? [foot, edge, middle] : [foot, middle, edge], [glow[0], own, own], [loose, loose, loose]);
    flat(growth, hand > 0 ? [middle, edge, tip] : [middle, tip, edge], hand > 0 ? [own, own, glow[1]] : [own, glow[1], own], [loose, loose, loose]);
  }
}

export function needle(growth: Growth, foot: Vec3, way: Vec3, length: number, radius: number, sides: number, glow: readonly [foot: number, tip: number]): void {
  const axis = normalize(way);
  const [right, over] = around(axis);
  const rim = (up: number, wide: number, side: number): Vec3 => {
    const turn = (side / sides) * 2 * Math.PI;
    return add(add(foot, scale(axis, up)), scale(add(scale(right, Math.cos(turn)), scale(over, Math.sin(turn))), wide));
  };
  const [shoulder, tip] = [length * 0.72, add(foot, scale(axis, length))];
  const middle = glow[0] + (glow[1] - glow[0]) * 0.7;
  for (let side = 0; side < sides; side++) {
    const [a, b, c, d] = [rim(0, radius * 0.8, side), rim(0, radius * 0.8, side + 1), rim(shoulder, radius, side + 1), rim(shoulder, radius, side)];
    flat(growth, [a, c, b], [glow[0], middle, glow[0]], [0, 0, 0]);
    flat(growth, [a, d, c], [glow[0], middle, middle], [0, 0, 0]);
    flat(growth, [d, tip, c], [middle, glow[1], middle], [0, 0, 0]);
  }
}
