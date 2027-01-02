/** @central The two pieces of the poncho as the card reads them: for each piece one grid of points, `cell` apart, with a rim of one more point all round, which a smooth surface needs to know how it goes on. Where the pieces are sewn together the rim is the neighbour's cloth, so the surface runs over the seam without a crease; at a free edge it goes straight on. Which point comes from where is worked out once from the places of the cloth's own corners, and `ponchoNet` then only copies. `limbRows` are the limbs the poncho can touch, all but the shins and the feet, which the card keeps it out of. */
import type { BodyName } from '../../body/bodies.ts';
import { FLESH_ROUNDS } from '../../body/flesh-rounds.ts';
import type { Limb, PatternPlace } from '../../mappings/cloth/index.ts';
import type { Pose } from '../../math/pose.ts';
import { PIECES, PONCHO, sewnRows } from './poncho.ts';

const RIM = 1;

export const PONCHO_NET = { columns: Math.round(PIECES.wide / PONCHO.cell), rows: Math.round(PIECES.tall / PONCHO.cell), rim: RIM } as const;
export const PONCHO_STRIDE = { columns: PONCHO_NET.columns + 1 + 2 * RIM, rows: PONCHO_NET.rows + 1 + 2 * RIM } as const;
export const PONCHO_POINTS = 2 * PONCHO_STRIDE.columns * PONCHO_STRIDE.rows;
export const PONCHO_NET_FLOATS = 4 * PONCHO_POINTS;

export interface HungPoncho {
  readonly net: Float32Array;
  readonly limbs: Float32Array;
  readonly frame: Pose;
}

const BARE_BONES = /^(toe|ankle)/;
const coveredOf = (body: BodyName): readonly number[] => FLESH_ROUNDS[body].flatMap(({ bone }, limb) => (BARE_BONES.test(bone) ? [] : [limb]));

type Source = readonly [near: number, far: number];

const { columns, rows } = PONCHO_NET;
const keyOf = (panel: number, column: number, row: number): number => (panel * (rows + 1) + row) * (columns + 1) + column;
const SEAMS = [{ column: 0, beyond: -1, with: columns }, { column: columns, beyond: columns + 1, with: 0 }] as const;

export function ponchoNet(places: readonly PatternPlace[], size: number): (at: ArrayLike<number>) => Float32Array<ArrayBuffer> {
  const cell = PONCHO.cell * size;
  const corners = new Map(places.map(({ panel, across, down }, corner) => [keyOf(panel, Math.round(across / cell), Math.round(down / cell)), corner]));
  const across = (panel: number, column: number, row: number): number | undefined => {
    const seam = SEAMS[panel]!;
    return sewnRows(row) && column === seam.column ? corners.get(keyOf(1 - panel, seam.with, row)) : undefined;
  };
  const cornerAt = (panel: number, column: number, row: number): number => {
    const corner = corners.get(keyOf(panel, column, row)) ?? across(panel, column, row);
    if (corner === undefined) throw new Error(`the cloth of the poncho has no corner at ${panel}, ${column}, ${row}`);
    return corner;
  };
  const sourceOf = (panel: number, column: number, row: number): Source => {
    const seam = SEAMS[panel]!;
    const inner = [Math.max(0, Math.min(columns, column)), Math.max(0, Math.min(rows, row))] as const;
    if (column === seam.beyond && sewnRows(inner[1])) {
      const neighbour = seam.with + (panel === 0 ? -1 : 1);
      return [cornerAt(1 - panel, neighbour, inner[1]), cornerAt(1 - panel, neighbour, 2 * inner[1] - row)];
    }
    return [cornerAt(panel, ...inner), cornerAt(panel, 2 * inner[0] - column, 2 * inner[1] - row)];
  };
  const sources = [0, 1].flatMap((panel) => Array.from({ length: PONCHO_STRIDE.rows }, (_, row) => Array.from({ length: PONCHO_STRIDE.columns }, (__, column) => sourceOf(panel, column - RIM, row - RIM))).flat());
  return (at) => {
    const net = new Float32Array(PONCHO_NET_FLOATS);
    sources.forEach(([near, far], point) => {
      for (let axis = 0; axis < 3; axis++) net[point * 4 + axis] = 2 * at[near * 3 + axis]! - at[far * 3 + axis]!;
    });
    return net;
  };
}

export const PONCHO_COVERED = { female: coveredOf('female'), male: coveredOf('male') } as const satisfies Record<BodyName, readonly number[]>;
export const PONCHO_LIMBS = Math.max(...Object.values(PONCHO_COVERED).map(({ length }) => length));

export const limbRows = (body: BodyName, limbs: readonly Limb[]): Float32Array =>
  Float32Array.from(PONCHO_COVERED[body].flatMap((limb) => {
    const { from, to, radiusFrom, radiusTo } = limbs[limb]!;
    return [...from, radiusFrom, ...to, radiusTo];
  }));
