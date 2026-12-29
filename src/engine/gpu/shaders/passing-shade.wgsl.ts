/** @central Shade that moves every frame, so nothing may store it: bodies, the swaying grass and flowers near the being, and clouds. The grass and flowers are a picture of their depth seen from the sun, drawn anew for every view; the clouds are one wide picture of how much sun each ray keeps. That picture is older than the sun by up to half a second, so a spot looks for its cloud where the sun stands now and then reads it where it stood when the picture was drawn: the shade glides on between two pictures instead of slipping back at each. The ground takes that shade softened; `sunPastClouds` takes it whole, for the glint of the sun on water, which goes out behind a thick cloud as its disc does. PASSING_SHADE in passing-shade-look.ts holds their reach and strength. */
import { BODY_SHADOW_WGSL, STANDING_ONLY_WGSL } from './casters.wgsl.ts';
import { PASSING_SHADE } from './passing-shade-look.ts';
import { f } from './wgsl-values.ts';

const { meadow: M, clouds: C } = PASSING_SHADE;

const CLOUD_RAY_WGSL = `
fn cloudRay(p: vec3f) -> vec2f {
  let sun = frame.sun.xyz;
  let along = dot(p, sun);
  let away = sqrt(max(along * along - dot(p, p) + frame.cloudRight.w * frame.cloudRight.w, 0.0)) - along;
  let cloud = p + sun * away;
  return vec2f(dot(cloud, frame.cloudRight.xyz), -dot(cloud, frame.cloudOver.xyz)) * ${f(0.5 / C.reach)} + 0.5;
}
`;

export const CLOUD_SHADE_WGSL = `
${CLOUD_RAY_WGSL}fn cloudShade(p: vec3f) -> f32 {
  return mix(1.0, textureSampleLevel(cloudShadeMap, lutSampler, cloudRay(p), 0.0).r, frame.sunRight.w);
}
`;

export const SUN_PAST_CLOUDS_WGSL = `
${CLOUD_RAY_WGSL}fn sunPastClouds(p: vec3f) -> f32 {
  if (frame.sunOver.w <= 0.0) {
    return 1.0;
  }
  let past = pow(max(textureSampleLevel(cloudShadeMap, lutSampler, cloudRay(p), 0.0).r, 0.0), ${f(1 / C.thickness)});
  return past * sunShown(1.0, past);
}
`;

const MEADOW_SHADE_WGSL = `
fn meadowTap(uv: vec2f, depth: f32) -> f32 {
  return textureSampleCompareLevel(meadowShadeMap, treeShadeSampler, uv, depth);
}

fn meadowShade(p: vec3f) -> f32 {
  let away = p - frame.meadowShade.xyz;
  let flat = vec2f(dot(away, frame.sunRight.xyz), dot(away, frame.sunOver.xyz)) / ${f(M.reach)};
  let edge = max(abs(flat.x), abs(flat.y));
  if (frame.meadowShade.w <= 0.0 || edge >= 1.0) {
    return 1.0;
  }
  let uv = flat * vec2f(0.5, -0.5) + 0.5;
  let depth = 0.5 + (dot(away, frame.sun.xyz) + ${f(M.bias)}) / ${f(2 * M.deep)};
  let blur = ${f(M.blurTexels / M.pixels)};
  let lit = 0.25 * (meadowTap(uv + vec2f(blur, blur * 0.4), depth) + meadowTap(uv + vec2f(-blur * 0.4, blur), depth) + meadowTap(uv + vec2f(-blur, -blur * 0.4), depth) + meadowTap(uv + vec2f(blur * 0.4, -blur), depth));
  let held = (1.0 - smoothstep(${f(M.fadesFrom)}, 1.0, edge)) * frame.meadowShade.w * ${f(1 - M.darkest)};
  return 1.0 - held * (1.0 - lit);
}
`;

const CASTING_WGSL = `
override CASTS: bool = false;

fn clipOf(world: vec3f) -> vec4f {
  let away = world - frame.meadowShade.xyz;
  let fromSun = vec4f(vec2f(dot(away, frame.sunRight.xyz), dot(away, frame.sunOver.xyz)) / ${f(M.reach)}, 0.5 + dot(away, frame.sun.xyz) / ${f(2 * M.deep)}, 1.0);
  return select(frame.viewProjection * vec4f(world, 1.0), fromSun, CASTS);
}

fn castsNowhere(root: vec3f) -> bool {
  return CASTS && distance(root, frame.meadowShade.xyz) > ${f(M.reach * Math.SQRT2 + M.tallest)};
}
`;

export const PASSING_SHADE_WGSL = `
${CASTING_WGSL}
${BODY_SHADOW_WGSL}
${CLOUD_SHADE_WGSL}
${MEADOW_SHADE_WGSL}
fn passingShade(p: vec3f, sun: vec3f) -> f32 {
  if (CASTS) {
    return 1.0;
  }
  return bodiesShadow(p, sun) * meadowShade(p) * cloudShade(p);
}
`;

export const SUN_VISIBILITY_WGSL = `
${PASSING_SHADE_WGSL}
${STANDING_ONLY_WGSL}
fn sunVisibility(origin: vec3f, sun: vec3f, steps: i32) -> f32 {
  let standing = standingVisibility(origin, sun, steps);
  if (standing <= 0.0) {
    return 0.0;
  }
  return standing * passingShade(origin, sun);
}
`;
