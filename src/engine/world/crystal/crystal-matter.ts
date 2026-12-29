/** @central What crystals are made of, as numbers a physicist would know. `bends` is how strongly each colour is bent, measured at two wavelengths; Cauchy's law gives every colour between them, and the farther apart the two lie, the wider the rainbow. `takes` is the share of light swallowed on each metre, for red, green and blue, after Beer and Lambert. `film` is the skin of metal oxide a few hundred nanometres thin that makes aura quartz shimmer: `index` bends more than the body, and the colours follow from `thick` alone. `milk` is how cloudy the root is. A new sort of crystal is one more line here. */
export interface CrystalMatter {
  readonly bends: { readonly blue: number; readonly red: number };
  readonly takes: readonly [red: number, green: number, blue: number];
  readonly film: { readonly index: number; readonly thick: readonly [from: number, to: number] };
  readonly milk: number;
}

export const FRAUNHOFER = { blue: 0.4861, yellow: 0.5876, red: 0.6563 } as const;

const NO_FILM = { index: 1, thick: [0, 0] } as const;

export const CRYSTAL_MATTERS = {
  quartz: { bends: { blue: 1.5497, red: 1.5419 }, takes: [0.32, 0.12, 0.07], film: NO_FILM, milk: 0.35 },
  auraQuartz: { bends: { blue: 1.5497, red: 1.5419 }, takes: [0.75, 0.2, 0.08], film: { index: 2.4, thick: [90, 330] }, milk: 0.3 },
  amethyst: { bends: { blue: 1.5497, red: 1.5419 }, takes: [0.9, 2.1, 0.35], film: NO_FILM, milk: 0.4 },
  flint: { bends: { blue: 1.80645, red: 1.77599 }, takes: [0.3, 0.1, 0.05], film: NO_FILM, milk: 0.15 },
} as const satisfies Record<string, CrystalMatter>;

export type CrystalSort = keyof typeof CRYSTAL_MATTERS;
export const CRYSTAL_SORTS = Object.keys(CRYSTAL_MATTERS) as readonly CrystalSort[];

export interface Cauchy {
  readonly rests: number;
  readonly spreads: number;
}

export function cauchyOf({ bends: { blue, red } }: Pick<CrystalMatter, 'bends'>): Cauchy {
  const spreads = (blue - red) / (FRAUNHOFER.blue ** -2 - FRAUNHOFER.red ** -2);
  return { rests: red - spreads * FRAUNHOFER.red ** -2, spreads };
}

export const indexAt = ({ rests, spreads }: Cauchy, micrometres: number): number => rests + spreads / micrometres ** 2;
