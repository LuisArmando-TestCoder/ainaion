/** @central The film a planet is shot on: the tint of its shadows and of its lights, how full its colours are and how dark its corners fall. A recipe names only what differs from the plain film. When the eyes cross to another planet the picture goes over to its film within moments, never in one leap. */
type Tint = readonly [red: number, green: number, blue: number];

export interface Film {
  readonly shadowTint: Tint;
  readonly lightTint: Tint;
  readonly saturation: number;
  readonly vignette: number;
}

export const PLAIN_FILM: Film = { shadowTint: [0.985, 0.995, 1.03], lightTint: [1.025, 1.0, 0.965], saturation: 1.1, vignette: 0.24 };
export const FILM_CHANGE = { rate: 1.6 } as const;

export const filmOf = (own: Partial<Film> | undefined): Film => ({ ...PLAIN_FILM, ...own });

export const filmRow = ({ shadowTint, lightTint, saturation, vignette }: Film): readonly number[] => [...shadowTint, saturation, ...lightTint, vignette];

export function goneOver(from: Film, to: Film, seconds: number): Film {
  const share = 1 - Math.exp(-FILM_CHANGE.rate * Math.max(seconds, 0));
  const between = (one: number, other: number): number => one + (other - one) * share;
  const tint = (one: Tint, other: Tint): Tint => [between(one[0], other[0]), between(one[1], other[1]), between(one[2], other[2])];
  return {
    shadowTint: tint(from.shadowTint, to.shadowTint),
    lightTint: tint(from.lightTint, to.lightTint),
    saturation: between(from.saturation, to.saturation),
    vignette: between(from.vignette, to.vignette),
  };
}
