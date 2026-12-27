/** @central The bracket fungi of old wood: half-round shelves, dark where they hold on, ringed with ochre and pale at the lip. They stand in clusters, one above the other, on the trunks of old trees and along the flanks of fallen ones. Each shelf is a small smooth dome that a shader draws with its corner colours. */
import { add, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import type { Paint, Parts } from './parts.ts';

export const FUNGI = {
  clusters: 6, shelves: [3, 7], lowest: 0.35, highest: 5.5, apart: [0.12, 0.26], wide: [0.08, 0.3], strays: 0.75, sunk: 0.18, facets: 9,
  profile: [[0.12, 0.22], [0.62, 0.19], [0.92, 0.08], [1, 0], [0.86, -0.05], [0.12, -0.12]],
  rings: [[0.035, 0.02, 0.011], [0.085, 0.042, 0.017], [0.22, 0.115, 0.038], [0.46, 0.31, 0.145], [0.16, 0.105, 0.055], [0.055, 0.036, 0.02]],
} as const;

export interface Perch {
  readonly at: Vec3;
  readonly out: Vec3;
}

const between = ([least, most]: readonly [number, number], share: number): number => least + (most - least) * share;

export function growShelf(parts: Parts, { at, out }: Perch, wide: number, tone: number): void {
  const up: Vec3 = [0, 1, 0];
  const side = normalize(cross(up, out));
  const root = add(at, scale(out, -wide * FUNGI.sunk));
  const ways = Array.from({ length: FUNGI.facets }, (_, facet): Vec3 => {
    const angle = (facet / (FUNGI.facets - 1) - 0.5) * Math.PI;
    return add(scale(out, Math.cos(angle)), scale(side, Math.sin(angle) * 1.15));
  });
  parts.lathe(ways, FUNGI.profile.map(([far, high], ring) => ({ far: far * wide, high: high * wide, paint: FUNGI.rings[ring]!.map((part) => part * tone) as unknown as Paint })), root, up);
}

export function growFungi(parts: Parts, perchAt: (along: number, turn: number) => Perch, dice: Dice): void {
  for (let cluster = 0; cluster < FUNGI.clusters; cluster++) {
    const turn = dice() * 2 * Math.PI;
    const shelves = Math.round(between(FUNGI.shelves, dice()));
    let along = between([FUNGI.lowest, FUNGI.highest], dice() ** 1.5);
    for (let shelf = 0; shelf < shelves; shelf++) {
      growShelf(parts, perchAt(along, turn + (dice() - 0.5) * 2 * FUNGI.strays), between(FUNGI.wide, dice() ** 1.6), 0.75 + 0.5 * dice());
      along += between(FUNGI.apart, dice());
    }
  }
}
