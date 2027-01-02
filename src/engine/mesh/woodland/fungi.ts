/** @central The bracket fungi of old wood, in several kinds: half-round shelves with a pale lip, in clusters one above the other on the trunks of old trees and along the flanks of fallen ones. A shelf runs up and down into the bark like a buttress, so it grows out of the wood and never stands on it, and its rim is never a true circle. Its corner colours run from the foot over the lip to the underside, and a shader lays rings, algae and wood over them. */
import { add, cross, mix, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import type { Paint, Parts } from './parts.ts';

type Rings = readonly Paint[];

export const FUNGI = {
  clusters: 6, lowest: 0.35, highest: 5.5, strays: 0.75, sunk: 0.18, tilts: 0.16,
  profile: [[0.06, 0.62], [0.2, 0.34], [0.42, 0.22], [0.7, 0.14], [0.92, 0.06], [1, 0], [0.9, -0.05], [0.5, -0.1], [0.22, -0.2], [0.06, -0.46]],
  kinds: [
    { like: 'a tinder polypore: a thick grey hoof that stands alone for years', shelves: [1, 2], apart: [0.3, 0.6], wide: [0.14, 0.32], thick: 1.9, facets: 21, frills: 0.03, top: [0.075, 0.066, 0.056], middle: [0.17, 0.15, 0.125], lip: [0.3, 0.2, 0.11], under: [0.16, 0.11, 0.065] },
    { like: 'a red-belted bracket: ochre with a pale wet lip', shelves: [3, 7], apart: [0.12, 0.26], wide: [0.08, 0.28], thick: 1, facets: 21, frills: 0.07, top: [0.07, 0.036, 0.016], middle: [0.22, 0.105, 0.035], lip: [0.46, 0.33, 0.17], under: [0.24, 0.17, 0.095] },
    { like: 'turkey tail: many thin frilled fans, one over the other', shelves: [9, 16], apart: [0.03, 0.075], wide: [0.045, 0.12], thick: 0.6, facets: 13, frills: 0.2, top: [0.06, 0.05, 0.046], middle: [0.15, 0.1, 0.066], lip: [0.5, 0.45, 0.35], under: [0.4, 0.36, 0.28] },
  ],
} as const;

type FungusKind = (typeof FUNGI.kinds)[number];

const ringsOf = ({ top, middle, lip, under }: FungusKind): Rings => [top, top, top, middle, mix(middle, lip, 0.5), lip, under, under, scale(under, 0.6), scale(under, 0.4)];

export interface Perch {
  readonly at: Vec3;
  readonly out: Vec3;
}

const between = ([least, most]: readonly [number, number], share: number): number => least + (most - least) * share;

export function growShelf(parts: Parts, { at, out }: Perch, kind: FungusKind, wide: number, tone: number, dice: Dice): void {
  const side = normalize(cross([0, 1, 0], out));
  const up = normalize([side[0] * (dice() - 0.5) * 2 * FUNGI.tilts, 1, side[2] * (dice() - 0.5) * 2 * FUNGI.tilts]);
  const root = add(at, scale(out, -wide * FUNGI.sunk));
  const turn = dice() * 2 * Math.PI;
  const broad = 1 + 0.35 * dice();
  const ways = Array.from({ length: kind.facets }, (_, facet): Vec3 => {
    const angle = (facet / (kind.facets - 1) - 0.5) * Math.PI;
    const reach = 1 + kind.frills * (Math.sin(angle * 3 + turn) + 0.7 * Math.sin(angle * 7 + 2 * turn));
    return add(scale(out, Math.cos(angle) * reach), scale(side, Math.sin(angle) * broad * reach));
  });
  const rings = ringsOf(kind);
  parts.lathe(ways, FUNGI.profile.map(([far, high], ring) => ({ far: far * wide, high: high * wide * kind.thick, paint: scale(rings[ring]!, tone) })), root, up);
}

export function growFungi(parts: Parts, perchAt: (along: number, turn: number) => Perch, dice: Dice): void {
  for (let cluster = 0; cluster < FUNGI.clusters; cluster++) {
    const kind = FUNGI.kinds[Math.floor(dice() * FUNGI.kinds.length)]!;
    const turn = dice() * 2 * Math.PI;
    const shelves = Math.round(between(kind.shelves, dice()));
    let along = between([FUNGI.lowest, FUNGI.highest], dice() ** 1.5);
    for (let shelf = 0; shelf < shelves; shelf++) {
      growShelf(parts, perchAt(along, turn + (dice() - 0.5) * 2 * FUNGI.strays), kind, between(kind.wide, dice() ** 1.6), 0.75 + 0.5 * dice(), dice);
      along += between(kind.apart, dice());
    }
  }
}
