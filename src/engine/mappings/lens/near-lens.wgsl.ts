/** @central How anything comes close to the lens. Before the near side of the picture could cut through it, it has dissolved: `clearOfLens` is the share of its pixels that stay, 1 from `clear` metres on and 0 by `gone`. Whoever draws it holds the share against the grain of the picture, as the leaves and the temples do, or thins its cover by it where the cover is soft. */
import { smoothstep } from '../../math/smoothstep.ts';
import { f } from '../../math/wgsl-values.ts';

export interface NearLens {
  readonly gone: number;
  readonly clear: number;
}

export const clearOfLens = ({ gone, clear }: NearLens, away: number): number => smoothstep(gone, clear, away);

export const clearOfLensWgsl = ({ gone, clear }: NearLens): string => `
fn clearOfLens(away: f32) -> f32 {
  return smoothstep(${f(gone)}, ${f(clear)}, away);
}
`;
