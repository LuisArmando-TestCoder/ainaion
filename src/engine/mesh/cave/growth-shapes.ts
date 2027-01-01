/** @central The few shapes that everything alive in the caves is built from: tubes along a bend, turned bowls and leaves. A corner carries its place, its normal, how much of its own light it gives off, how freely it moves, and where it lies on its leaf: aside from the rib (-1 to 1), along from the foot (0 to 1), and which of SKINS it wears, plus a fraction that is its own chance. Round a stem or a head the rib lies at its back. */
import { add, anyPerpendicular, cross, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';

export const GROWTH_FLOATS = 11;

export const SKINS = ['bare', 'leaf', 'petal', 'stem', 'head'] as const;
export type Skin = (typeof SKINS)[number];
type OnLeaf = readonly [aside: number, along: number, skin: number];
const OFF_LEAF: OnLeaf = [0, 0, SKINS.indexOf('bare')];

const worn = (skin: Skin, [x, y, z]: Vec3): number => SKINS.indexOf(skin) + 0.05 + 0.85 * (Math.abs(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453) % 1);

interface LeafSpot {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly glow: number;
  readonly loose: number;
  readonly onLeaf: OnLeaf;
}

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

function corner({ data }: Growth, at: Vec3, normal: Vec3, glow: number, loose: number, onLeaf = OFF_LEAF): void {
  data.push(...at, ...normal, glow, loose, ...onLeaf);
}

export function flat(growth: Growth, [a, b, c]: readonly [Vec3, Vec3, Vec3], glow: readonly [number, number, number], loose: readonly [number, number, number], normal = normalize(cross(sub(b, a), sub(c, a)))): void {
  [a, b, c].forEach((at, index) => corner(growth, at, normal, glow[index]!, loose[index]!));
}

function around(way: Vec3): readonly [Vec3, Vec3] {
  const side = normalize(anyPerpendicular(way));
  return [side, cross(way, side)];
}

export function tube(growth: Growth, rings: readonly Ring[], sides: number, skin: Skin = 'bare'): void {
  const wears = worn(skin, rings.at(-1)!.at);
  const spots = rings.map(({ at, radius }, index) => {
    const way = normalize(sub(rings[Math.min(rings.length - 1, index + 1)]!.at, rings[Math.max(0, index - 1)]!.at));
    const [right, over] = around(way);
    return Array.from({ length: sides + 1 }, (_, side) => {
      const turn = (side / sides) * 2 * Math.PI;
      const out = add(scale(right, Math.cos(turn)), scale(over, Math.sin(turn)));
      return { at: add(at, scale(out, radius)), out, onLeaf: [(side / sides) * 2 - 1, index / (rings.length - 1), wears] as const };
    });
  });
  for (let ring = 1; ring < rings.length; ring++) {
    const [low, high] = [rings[ring - 1]!, rings[ring]!];
    for (let side = 0; side < sides; side++) {
      const [a, b, c, d] = [spots[ring - 1]![side]!, spots[ring - 1]![side + 1]!, spots[ring]![side + 1]!, spots[ring]![side]!];
      for (const [spot, own] of [[a, low], [b, low], [c, high], [a, low], [c, high], [d, high]] as const) corner(growth, spot.at, spot.out, own.glow, own.loose, spot.onLeaf);
    }
  }
}

export interface Bowl {
  readonly radius: number;
  readonly y: number;
  readonly glow: number;
  readonly loose?: number;
}

export function turned(growth: Growth, centre: Vec3, bowls: readonly Bowl[], sides: number, wave: (turn: number, index: number) => number = () => 1, skin: Skin = 'bare'): void {
  const wears = worn(skin, centre);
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
      for (const [ring, spoke] of quad.slice(from, bowls[index]!.radius === 0 ? 3 : 6)) corner(growth, at(bowls[ring]!, ring, spoke), normalAt(ring, spoke), bowls[ring]!.glow, bowls[ring]!.loose ?? 0, [(spoke / sides) * 2 - 1, ring / (bowls.length - 1), wears]);
    }
  }
}

export function leaf(growth: Growth, spine: readonly Vec3[], widthAt: (share: number) => number, side: Vec3, glowAt: (share: number) => number, looseAt: (share: number) => number, keel = 0.25, skin: Skin = 'leaf'): void {
  const last = spine.length - 1;
  const wears = worn(skin, spine[last]!);
  const halfOf = (hand: -1 | 1): readonly (readonly [rib: LeafSpot, rim: LeafSpot])[] => spine.map((at, index) => {
    const along = index / last;
    const way = normalize(sub(spine[Math.min(last, index + 1)]!, spine[Math.max(0, index - 1)]!));
    const across = add(scale(side, hand), scale(normalize(cross(side, way)), keel));
    const own = { normal: scale(normalize(cross(across, way)), hand), glow: glowAt(along), loose: looseAt(along) };
    return [{ ...own, at, onLeaf: [0, along, wears] }, { ...own, at: add(at, scale(across, widthAt(along))), onLeaf: [hand, along, wears] }];
  });
  for (const hand of [-1, 1] as const) {
    const half = halfOf(hand);
    for (let index = 0; index < last; index++) {
      const [[rib, rim], [nextRib, nextRim]] = [half[index]!, half[index + 1]!];
      const corners = hand > 0 ? [rib, rim, nextRim, rib, nextRim, nextRib] : [rib, nextRim, rim, rib, nextRib, nextRim];
      for (const { at, normal, glow, loose, onLeaf } of corners) corner(growth, at, normal, glow, loose, onLeaf);
    }
  }
}

const BLADE = { widest: 0.42, keel: 0.3 } as const;

export function blade(growth: Growth, foot: Vec3, tip: Vec3, wide: number, side: Vec3, glow: readonly [foot: number, tip: number], loose: number): void {
  const way = normalize(sub(tip, foot));
  const middle = add(foot, scale(sub(tip, foot), BLADE.widest));
  const wears = worn('leaf', tip);
  const own = glow[0] + (glow[1] - glow[0]) * BLADE.widest;
  for (const hand of [-1, 1]) {
    const across = add(scale(side, hand), scale(normalize(cross(side, way)), BLADE.keel));
    const normal = scale(normalize(cross(across, way)), hand);
    const [root, edge, rib, end]: readonly LeafSpot[] = ([[foot, glow[0], 0, 0], [add(middle, scale(across, wide)), own, hand, BLADE.widest], [middle, own, 0, BLADE.widest], [tip, glow[1], 0, 1]] as const)
      .map(([at, light, aside, along]) => ({ at, normal, glow: light, loose, onLeaf: [aside, along, wears] }));
    const corners = hand > 0 ? [root, edge, rib, rib, edge, end] : [root, rib, edge, rib, end, edge];
    for (const spot of corners) corner(growth, spot!.at, spot!.normal, spot!.glow, loose, spot!.onLeaf);
  }
}
