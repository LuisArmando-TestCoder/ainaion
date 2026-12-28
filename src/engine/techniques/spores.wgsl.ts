/** @central Spores that drift in the air around the eye. Only the air around the eye is drawn, but every spore keeps its own place in the land, so none is swept along. A close group fills the box near the eye, and the rest are strewn more thinly over a box `wide` times as large, so the far ones never fill the picture. A spore shrinks with distance all the way to where it fades: the smallest size on the screen only keeps it from flickering. The caller brings the light: a cave full of light shows them all, and the rift only those that hang in a ray. */
import { f } from '../math/wgsl-values.ts';

export const SPORES = { twinkles: 0.45, leastPixels: 0.9, close: 1500, wide: 2.4, box: [15, 9, 15], shows: [0.5, 1.4] } as const;

export const SPORE_PLACE_WGSL = `
fn dice(index: u32, salt: u32) -> f32 {
  var h = index * 747796405u + salt * 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return f32((h >> 22u) ^ h) / 4294967296.0;
}

fn sporeOwn(index: u32) -> vec3f {
  return vec3f(dice(index, 1u), dice(index, 2u), dice(index, 3u));
}

fn sporeWide(index: u32) -> f32 {
  return select(1.0, ${f(SPORES.wide)}, index >= ${SPORES.close}u);
}

fn sporeFades(start: vec3f, away: f32, wide: f32) -> f32 {
  return smoothstep(${SPORES.shows.map(f).join(', ')}, away) * (1.0 - smoothstep(${f(SPORES.box[0] * 0.3)}, ${f(SPORES.box[0] * 0.5)}, away / wide)) * (1.0 - smoothstep(${f(SPORES.box[1] * 0.4)}, ${f(SPORES.box[1] * 0.5)}, abs(start.y) / wide));
}

fn sporeFromEye(own: vec3f, eye: vec3f, fallen: f32, drift: f32, seconds: f32, wide: f32) -> vec3f {
  let box = vec3f(${SPORES.box.map(f).join(', ')});
  let wander = vec3f(sin(seconds * 0.23 + own.x * 40.0), 0.4 * sin(seconds * 0.31 + own.y * 40.0), cos(seconds * 0.19 + own.z * 40.0)) * drift / wide;
  let spread = own * box - vec3f(0.0, fallen / wide * (0.7 + 0.6 * own.x), 0.0) + wander - eye / wide;
  return (fract(spread / box + 0.5) - 0.5) * box * wide;
}
`;

export const SPORE_LOOK_WGSL = `
fn sporeSize(metres: f32, own: vec3f, wide: f32, away: f32, linesTall: f32) -> f32 {
  return max(metres * (0.6 + 0.8 * own.z) * sqrt(wide), away / linesTall * ${f(SPORES.leastPixels)});
}

fn sporeTwinkle(own: vec3f, seconds: f32) -> f32 {
  return ${f(1 - SPORES.twinkles)} + ${f(SPORES.twinkles)} * sin(seconds * (0.8 + own.x * 2.0) + own.y * 30.0);
}
`;
