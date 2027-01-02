/** @central A carpet that lies on a floor: thick wool that waves a little where it was walked on, lifts at its corners and ends in a hem. It is laid on any thin block, and every corner knows how far it lies from the ends and the sides, which is how its border is drawn (gpu/shaders/carpet.wgsl.ts). */
import { chanceOf } from '../../mappings/geometry/index.ts';
import { normalize, type Vec3 } from '../../math/vec3.ts';
import type { Block } from '../../world/burrow/index.ts';
import type { HotelSpot } from '../../world/hotel/index.ts';
import { diceAt, type Emit, type Extra, grained } from './hotel-corners.ts';

export const HOTEL_CARPET = { each: 0.5, hem: 0.03, waves: 0.011, lifts: 0.02, edge: 0.005 } as const;

export function carpetFaces({ low, high }: Block, emit: Emit): void {
  const { each, hem, waves, lifts, edge } = HOTEL_CARPET;
  const own = diceAt(low);
  const isLongAhead = high[0] - low[0] > high[2] - low[2];
  const stepsAlong = ([from, to]: readonly [number, number]): readonly number[] => {
    const count = 2 * Math.ceil((to - from) / each / 2);
    return [from, from + hem, ...Array.from({ length: count - 1 }, (_, nth) => from + ((nth + 1) / count) * (to - from)), to - hem, to];
  };
  const [aheads, asides] = [stepsAlong([low[0], high[0]]), stepsAlong([low[2], high[2]])];
  const withinOf = (from: number, to: number, at: number): number => Math.min(at - from, to - at);
  const heightAt = (ahead: number, aside: number): number => {
    const [end, side] = [withinOf(low[0], high[0], ahead), withinOf(low[2], high[2], aside)];
    const wave = Math.sin(ahead * 2.9 + own * 9 + 1.3 * Math.sin(aside * 2.1)) * Math.sin(aside * 3.7 + own * 5);
    const curls = lifts * Math.max(0, 1 - Math.hypot(end, side) / 0.35) * chanceOf(own, Math.round(ahead), Math.round(aside));
    return low[1] + (Math.min(end, side) <= 0 ? edge : high[1] - low[1] + waves * Math.max(0, wave)) + curls;
  };
  const cornerAt = (ahead: number, aside: number): { readonly at: HotelSpot; readonly normal: Vec3; readonly extra: Extra } => {
    const probe = 0.05;
    const slope = (away: HotelSpot): number => heightAt(Math.min(high[0] - hem, Math.max(low[0] + hem, ahead + away[0])), Math.min(high[2] - hem, Math.max(low[2] + hem, aside + away[2])));
    const [end, side] = [withinOf(low[0], high[0], ahead), withinOf(low[2], high[2], aside)];
    return { at: [ahead, heightAt(ahead, aside), aside], normal: normalize([slope([-probe, 0, 0]) - slope([probe, 0, 0]), 2 * probe, slope([0, 0, -probe]) - slope([0, 0, probe])]), extra: { within: isLongAhead ? [end, side] : [side, end] } };
  };
  const grid = aheads.map((ahead) => asides.map((aside) => cornerAt(ahead, aside)));
  grid.slice(1).forEach((row, nth) => row.slice(1).forEach((corner, over) => {
    const four = [grid[nth]![over]!, row[over]!, corner, grid[nth]![over + 1]!];
    emit(four.map(({ at }) => at), four.map(({ normal }) => normal), 'rug', grained(own, isLongAhead ? 'ahead' : 'aside'), four.map(({ extra }) => extra));
  }));
}
