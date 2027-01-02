/** @central A thick cloth as a shape, for any garment, curtain or carpet whose middle surface is known by a function of its place on the loom. `hemmedSheet` lays the corners of one woven piece: evenly where the cloth only bends, and close together at the hem, where its two faces come round and meet, which is what gives it a visible thickness. `rim` says for each corner how much of half the thickness it stands off the middle surface. `spacingAt` is how far apart corners may be for an eye: it allows flat faces to cut across the tightest fold, `tightest` metres round, by no more than the eye can tell. */
import { STANDS_OUT } from './stands-out.ts';

export const HEM = { rounds: [[0, 0], [0.3, 0.72], [1, 1]] } as const;

export interface WovenPiece {
  readonly across: readonly [from: number, to: number];
  readonly down: readonly [from: number, to: number];
  readonly thick: number;
  readonly hems: { readonly left: boolean; readonly right: boolean };
}

export interface HemmedSheet {
  readonly corners: readonly (readonly [across: number, down: number, rim: number])[];
  readonly triangles: readonly (readonly [number, number, number])[];
}

type Line = readonly [at: number, rim: number];

const linesBetween = ([from, to]: readonly [number, number], thick: number, spacing: number, isHemmedFrom: boolean, isHemmedTo: boolean): readonly Line[] => {
  const hem = HEM.rounds.map(([out, rim]): Line => [out * thick, rim]);
  const [start, end] = [from + (isHemmedFrom ? thick : 0), to - (isHemmedTo ? thick : 0)];
  const pieces = Math.max(1, Math.ceil((end - start) / spacing));
  const inner = Array.from({ length: pieces + 1 }, (_, piece): Line => [start + ((end - start) * piece) / pieces, 1]);
  return [
    ...(isHemmedFrom ? hem.slice(0, -1).map(([out, rim]): Line => [from + out, rim]) : []),
    ...inner,
    ...(isHemmedTo ? hem.slice(0, -1).map(([out, rim]): Line => [to - out, rim]).toReversed() : []),
  ];
};

export const spacingAt = (metresPerPixel: number, tightest: number): number => Math.sqrt(8 * tightest * STANDS_OUT.strays * metresPerPixel);

export function hemmedSheet({ across, down, thick, hems }: WovenPiece, spacing: number): HemmedSheet {
  const columns = linesBetween(across, thick, spacing, hems.left, hems.right);
  const rows = linesBetween(down, thick, spacing, true, true);
  const corners = rows.flatMap(([v, rimDown]) => columns.map(([u, rimAcross]) => [u, v, Math.min(rimDown, rimAcross)] as const));
  const triangles = rows.slice(1).flatMap((_, row) => columns.slice(1).flatMap((__, column) => {
    const a = row * columns.length + column;
    const [b, c, d] = [a + 1, a + columns.length, a + columns.length + 1];
    return [[a, b, d], [a, d, c]] as const;
  }));
  return { corners, triangles };
}
