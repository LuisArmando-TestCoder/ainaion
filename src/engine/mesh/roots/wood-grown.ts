/** @central How separate pieces of wood become one living body. Trunk, roots, vines and limbs are first laid as pieces of their own; here flutes are pressed into them that run with their grain, and wherever two pieces meet the skin of both swells into the hollow between them, as bark does over a joint. Both skins swell to the same place and turn their light the same way, so no edge is left where one enters the other. It asks nothing of a tree but its pieces, so any tree can be moulded with it. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import type { WoodSkin } from '../../world/roots/jungle-trees.ts';
import { areClose, type Nearness, type WoodPart } from './wood-parts.ts';

export interface WoodRow {
  readonly at: Vec3;
  readonly out: Vec3;
  readonly normal: Vec3;
}

export interface Wood {
  readonly parts: readonly WoodPart[];
  readonly rowAt: (row: number) => WoodRow;
  readonly lay: (row: number, moved: Pick<WoodRow, 'at' | 'normal'>) => void;
  readonly triangles: readonly number[];
}

const GROWN = { salt: 611, fine: { across: 2.7, along: 2.2, share: 0.35 } } as const;

export function fluteAt([across, over, along]: Vec3, girth: number, { deep, across: wide, along: long }: WoodSkin['flutes']): number {
  const noise = (finer: number, longer: number, salt: number): number => gradientNoise3((across / wide) * finer, (over / wide) * finer, (along / long) * longer, salt);
  return deep * Math.min(girth, wide * 2) * (noise(1, 1, GROWN.salt) + GROWN.fine.share * noise(GROWN.fine.across, GROWN.fine.along, GROWN.salt + 1));
}

function meshNormals({ first, end }: WoodPart, { rowAt, triangles }: Wood, corners: readonly number[]): readonly Vec3[] {
  const sums = Array.from({ length: end - first }, (): Vec3 => [0, 0, 0]);
  for (const at of corners) {
    const [a, b, c] = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
    const face = cross(sub(rowAt(b).at, rowAt(a).at), sub(rowAt(c).at, rowAt(a).at));
    for (const corner of [a, b, c]) sums[corner - first] = add(sums[corner - first]!, face);
  }
  return sums.map((sum, index) => {
    const before = rowAt(first + index).normal;
    return length(sum) < 1e-9 ? before : scale(normalize(sum), dot(sum, before) < 0 ? -1 : 1);
  });
}

function flute(part: WoodPart, wood: Wood, { flutes }: WoodSkin, corners: readonly number[]): void {
  for (let row = part.first; row < part.end; row++) {
    const { at, out, normal } = wood.rowAt(row);
    wood.lay(row, { at: add(at, scale(normal, fluteAt(out, part.girth, flutes))), normal });
  }
  meshNormals(part, wood, corners).forEach((normal, index) => wood.lay(part.first + index, { at: wood.rowAt(part.first + index).at, normal }));
}

function swollen({ at, normal }: WoodRow, girth: number, { metres, out, girth: others }: Nearness, joins: number): Pick<WoodRow, 'at' | 'normal'> {
  const wide = joins * Math.min(girth, others);
  const close = Math.max(0, 1 - Math.abs(metres) / wide);
  const share = metres > 0 ? close / 2 : 1 - close / 2;
  const leans = add(scale(normal, 1 - share), scale(out, share));
  const way = length(leans) < 1e-3 ? normal : normalize(leans);
  return { at: add(at, scale(way, (close * close * wide) / 4)), normal: metres > -wide ? way : normal };
}

export function growTogether(wood: Wood, skin: WoodSkin): void {
  const parts = wood.parts.filter(({ girth }) => girth > skin.from);
  const cornersOf = new Map(parts.map((part) => [part, [] as number[]]));
  const owners = new Map(parts.flatMap((part) => Array.from({ length: part.end - part.first }, (_, index) => [part.first + index, part] as const)));
  for (let at = 0; at < wood.triangles.length; at += 3) {
    const owner = owners.get(wood.triangles[at]!);
    if (owner) cornersOf.get(owner)!.push(at);
  }
  if (skin.flutes.deep > 0) for (const part of parts) flute(part, wood, skin, cornersOf.get(part)!);
  if (skin.joins === 0) return;
  const swells: (readonly [row: number, moved: Pick<WoodRow, 'at' | 'normal'>])[] = [];
  for (const part of parts) {
    const others = parts.filter((other) => other !== part && areClose(part, other, skin.joins * part.girth + part.girth * skin.flutes.deep));
    for (let row = part.first; row < part.end; row++) {
      const own = wood.rowAt(row);
      let moved: Pick<WoodRow, 'at' | 'normal'> | undefined;
      for (const other of others) {
        const nearness = other.nearnessOf(own.at, skin.joins * Math.min(part.girth, other.girth));
        if (nearness) moved = swollen({ ...own, ...moved }, part.girth, nearness, skin.joins);
      }
      if (moved) swells.push([row, moved]);
    }
  }
  swells.forEach(([row, moved]) => wood.lay(row, moved));
}

export function isBuried(at: Vec3, own: WoodPart | undefined, parts: readonly WoodPart[]): boolean {
  return parts.some((part) => part !== own && (part.nearnessOf(at, 0)?.metres ?? 0) < -0.02);
}
