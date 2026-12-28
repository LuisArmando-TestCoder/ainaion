/** @central Spores that drift in the air around the eye. Only the box of air around the eye is drawn, but every spore keeps its own place in the land, so none is swept along. A spore has no light of its own: `sporeLit` takes the light that reaches it and answers nothing at all where that light is too weak, so the spores draw the shafts and the halos they float through and are gone in the dark between. The caller brings the light of its own land. */
import { f } from '../math/wgsl-values.ts';

export const SPORES = { litFrom: [0.005, 0.05], twinkles: 0.35, leastPixels: 1.8 } as const;

export const SPORE_PLACE_WGSL = `
fn dice(index: u32, salt: u32) -> f32 {
  var h = index * 747796405u + salt * 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return f32((h >> 22u) ^ h) / 4294967296.0;
}

fn sporeOwn(index: u32) -> vec3f {
  return vec3f(dice(index, 1u), dice(index, 2u), dice(index, 3u));
}

fn sporeFromEye(own: vec3f, eye: vec3f, fallen: f32, drift: f32, seconds: f32, box: vec3f) -> vec3f {
  let wander = vec3f(sin(seconds * 0.23 + own.x * 40.0), 0.4 * sin(seconds * 0.31 + own.y * 40.0), cos(seconds * 0.19 + own.z * 40.0)) * drift;
  let spread = own * box - vec3f(0.0, fallen * (0.7 + 0.6 * own.x), 0.0) + wander - eye;
  return (fract(spread / box + 0.5) - 0.5) * box;
}
`;

export const SPORE_LIGHT_WGSL = `
fn sporeSize(metres: f32, own: vec3f, away: f32, linesTall: f32) -> f32 {
  return (0.6 + 0.8 * own.z) * max(metres, away / linesTall * ${f(SPORES.leastPixels)});
}

fn sporeLit(light: vec3f) -> vec3f {
  return light * smoothstep(${SPORES.litFrom.map(f).join(', ')}, max(light.r, max(light.g, light.b)));
}

fn sporeTwinkle(own: vec3f, seconds: f32) -> f32 {
  return ${f(1 - SPORES.twinkles)} + ${f(SPORES.twinkles)} * sin(seconds * (0.8 + own.x * 2.0) + own.y * 30.0);
}
`;
