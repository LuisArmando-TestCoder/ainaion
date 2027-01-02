/** @central A paint in the three bytes a laid stone has left for it, as roots, so dark paints keep their steps. `packedPaint` writes it, `unpackedPaint` reads it on the card. */
import type { Paint } from './work-shapes.ts';

const SHADES = 255;

export const packedPaint = (paint: Paint): number => paint.reduce((packed, share, channel) => packed + Math.round(Math.sqrt(share) * SHADES) * 256 ** channel, 0);

export const UNPACKED_PAINT_WGSL = `
fn unpackedPaint(mark: u32) -> vec3f {
  let root = vec3f(vec3u(mark, mark >> 8u, mark >> 16u) & vec3u(255u)) / ${SHADES}.0;
  return root * root;
}
`;
