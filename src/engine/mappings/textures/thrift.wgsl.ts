/** @central How a layered texture grows thrifty with distance. By themselves bands stay until each is lost in a pixel, so a wall across the way still pays for four of them though nobody can tell. `thriftOf` says how many times wider than it is a pixel may count: once for what one could touch, and quickly more beyond a few metres, until only the coarsest band is left. `thriftily` gives the spot with such a pixel, and the climbs that come back are divided by the same number. `most` is where it ends, so the coarsest band outlives the middle distance. */
import { f } from '../../math/wgsl-values.ts';

export const THRIFT = { pixel: 0.0025, most: 12 } as const;

export const thriftOf = (pixel: number): number => Math.min(THRIFT.most, 1 + (pixel / THRIFT.pixel) ** 2);

export const THRIFTILY_WGSL = `
fn thriftily(spot: Spot, thrift: f32) -> Spot {
  return Spot(spot.at, spot.across * thrift, spot.down * thrift);
}
`;

export const THRIFT_WGSL = `${THRIFTILY_WGSL}
fn thriftOf(pixel: f32) -> f32 {
  return min(${f(THRIFT.most)}, 1.0 + pow(pixel / ${f(THRIFT.pixel)}, 2.0));
}
`;
