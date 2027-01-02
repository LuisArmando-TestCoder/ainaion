/** @central What a pixel really covers of a surface. Seen straight on that is a small square, and seen aslant a long thin strip that runs away from the eye. One number for its width blurs the strip equally both ways, so ground toward the horizon smears into streaks across the line of sight. A `Footprint` keeps both: how wide the strip is, how `long`, and which way it runs `along`. A layer is then looked up as finely as the strip is wide, in as many places spread over its length as it takes, `looks` at most, and no finer than those can cover (`stride` is how much longer than wide the stretch of one look may be). Where a pixel is as wide as long, or finer than the block holds, one look is enough and only one is paid. It needs nothing. */
import { f } from '../../math/wgsl-values.ts';

export const STRIP = { looks: 3, stride: 1.3, even: 1.4, finest: 1.5 } as const;

export const FOOTPRINT_WGSL = `
struct Footprint {
  along: vec3f,
  long: f32,
  pixel: f32,
}

fn footprintOf(across: vec3f, down: vec3f) -> Footprint {
  let a = dot(across, across);
  let d = dot(down, down);
  let both = dot(across, down);
  let most = max(0.5 * (a + d) + sqrt(0.25 * (a - d) * (a - d) + both * both), 1e-20);
  let way = normalize(select(vec2f(both, most - a), vec2f(most - d, both), a >= d) + vec2f(1e-4 * most, 0.0));
  let long = sqrt(most);
  return Footprint(across * way.x + down * way.y, long, max(length(cross(across, down)) / long, long * ${f(1 / (STRIP.looks * STRIP.stride))}));
}
`;
