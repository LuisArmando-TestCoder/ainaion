/** @central The ground of the roots, read from the very triangles that are drawn, so a foot can never sink into the picture or stand above it. A line straight up through one place meets the skin again and again, and between a face that looks down and the next that looks up there is stone. Many storeys lie over one another, so a question about the ground always says how high the one who asks stands. Where skins of different fineness overlap, each place belongs to the one of highest rank that reaches it, and a part without a reach of its own only adds stone. */
import type { Box } from '../density/density.ts';

export const ROOT_GROUND = { cell: 1.6, outside: 40, headroom: 1.75 } as const;

export interface SkinPart {
  readonly first: number;
  readonly rank: number;
  readonly within?: readonly Box[];
}

export interface RootSkin {
  readonly parts?: readonly SkinPart[];
  readonly corners: Float32Array;
  readonly triangles: Uint32Array;
}

export interface Storey {
  readonly bottom: number;
  readonly top: number;
}

export interface RootGround {
  readonly storeys: (x: number, z: number) => readonly Storey[];
  readonly topUnder: (x: number, z: number, level: number, reach: number) => number | undefined;
  readonly roofOver: (x: number, z: number, level: number) => number;
}

export interface GroundCells {
  readonly left: number;
  readonly near: number;
  readonly wide: number;
  readonly long: number;
  readonly starts: Uint32Array<ArrayBuffer>;
  readonly listed: Uint32Array<ArrayBuffer>;
}

export function groundCellsOf({ corners, triangles }: RootSkin): GroundCells {
  const { cell } = ROOT_GROUND;
  let [left, near, right, away] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let at = 0; at < corners.length; at += 3) {
    left = Math.min(left, corners[at]!);
    right = Math.max(right, corners[at]!);
    near = Math.min(near, corners[at + 2]!);
    away = Math.max(away, corners[at + 2]!);
  }
  const wide = Math.floor((right - left) / cell) + 1;
  const long = Math.floor((away - near) / cell) + 1;
  const eachCell = (visit: (cell: number, triangle: number) => void): void => {
    for (let triangle = 0; triangle < triangles.length; triangle += 3) {
      const [a, b, c] = [triangles[triangle]! * 3, triangles[triangle + 1]! * 3, triangles[triangle + 2]! * 3];
      const [ax, bx, cx, az, bz, cz] = [corners[a]!, corners[b]!, corners[c]!, corners[a + 2]!, corners[b + 2]!, corners[c + 2]!];
      const [i0, i1] = [Math.floor((Math.min(ax, bx, cx) - left) / cell), Math.floor((Math.max(ax, bx, cx) - left) / cell)];
      const [k0, k1] = [Math.floor((Math.min(az, bz, cz) - near) / cell), Math.floor((Math.max(az, bz, cz) - near) / cell)];
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) visit(k * wide + i, triangle);
    }
  };
  const starts = new Uint32Array(wide * long + 1);
  eachCell((at) => (starts[at + 1]! += 1));
  for (let at = 0; at < wide * long; at++) starts[at + 1]! += starts[at]!;
  const filled = starts.slice();
  const listed = new Uint32Array(starts[wide * long]!);
  eachCell((at, triangle) => (listed[filled[at]!++] = triangle));
  return { left, near, wide, long, starts, listed };
}

interface Crossing {
  readonly y: number;
  readonly isTop: boolean;
  readonly isLaid: boolean;
}

const depthUnder = (met: readonly Crossing[]): number => (met.find(({ isLaid }) => !isLaid)?.isTop ? 1 : 0);

export function layRootGround(skin: RootSkin, cells = groundCellsOf(skin)): RootGround {
  const { corners, triangles, parts = [] } = skin;
  const reaches = ({ within = [] }: SkinPart, x: number, y: number, z: number): boolean =>
    within.some(({ min, max }) => x >= min[0] && x < max[0] && y >= min[1] && y < max[1] && z >= min[2] && z < max[2]);
  const partOf = (corner: number): SkinPart | undefined => parts.findLast(({ first }) => first <= corner);
  const isGround = (own: SkinPart | undefined, x: number, y: number, z: number): boolean =>
    !own?.within || (reaches(own, x, y, z) && !parts.some((other) => other.rank > own.rank && reaches(other, x, y, z)));
  const { cell } = ROOT_GROUND;
  const { left, near, wide, long, starts, listed } = cells;
  const sideOf = (one: number, other: number, x: number, z: number): number => {
    const isTurned = one > other;
    const a = isTurned ? other : one;
    const b = isTurned ? one : other;
    const side = (corners[b]! - corners[a]!) * (z - corners[a + 2]!) - (corners[b + 2]! - corners[a + 2]!) * (x - corners[a]!);
    const settled = side === 0 ? 1e-12 : side;
    return isTurned ? -settled : settled;
  };

  let asked = { x: NaN, z: NaN, found: [] as readonly Storey[] };
  const storeys = (x: number, z: number): readonly Storey[] => {
    if (asked.x !== x || asked.z !== z) asked = { x, z, found: storeysOver(x, z) };
    return asked.found;
  };
  const storeysOver = (x: number, z: number): readonly Storey[] => {
    const [i, k] = [Math.floor((x - left) / cell), Math.floor((z - near) / cell)];
    if (i < 0 || k < 0 || i >= wide || k >= long) return [];
    const met: Crossing[] = [];
    for (let at = starts[k * wide + i]!; at < starts[k * wide + i + 1]!; at++) {
      const triangle = listed[at]!;
      const a = triangles[triangle]! * 3;
      const b = triangles[triangle + 1]! * 3;
      const toC = sideOf(a, b, x, z);
      const c = triangles[triangle + 2]! * 3;
      const toA = sideOf(b, c, x, z);
      const isTop = toC < 0;
      if (toA < 0 !== isTop) continue;
      const toB = sideOf(c, a, x, z);
      if (toB < 0 !== isTop) continue;
      const y = (corners[a + 1]! * toA + corners[b + 1]! * toB + corners[c + 1]! * toC) / (toA + toB + toC);
      const own = partOf(a / 3);
      if (isGround(own, x, y, z)) met.push({ y, isTop, isLaid: own !== undefined && !own.within });
    }
    met.sort((one, other) => one.y - other.y);
    const found: Storey[] = [];
    let bottom = -Infinity;
    let depth = depthUnder(met);
    for (const { y, isTop } of met) {
      depth += isTop ? -1 : 1;
      if (isTop && depth === 0) found.unshift({ bottom, top: y });
      else if (!isTop && depth === 1) bottom = y;
    }
    return found;
  };
  return {
    storeys,
    topUnder: (x, z, level, reach) => storeys(x, z).find(({ bottom }) => bottom < level + reach)?.top,
    roofOver: (x, z, level) => storeys(x, z).reduce((lowest, { bottom }) => (bottom > level && bottom < lowest ? bottom : lowest), Infinity),
  };
}
