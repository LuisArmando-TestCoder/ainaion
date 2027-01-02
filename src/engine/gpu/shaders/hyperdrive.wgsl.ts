/** @central The world seen from a ship in hyperdrive. Each way of looking is bent back to the way its light really came from, and everything seen there is drawn out from the point the ship flies at, brightened and blued ahead, reddened and dimmed behind. Three things lie on top of each other: the far sky, the land and rocks already in the picture, and what the ship passes at close hand, stars as long threads and walls of glowing gas, both wrapped around its path so that they slide by in true perspective. The far sky and the gas are soft, so they are drawn first and at half the size. Nothing that belongs to the ship itself is bent, because it travels along. It is the sky of the planet it leaves: where a giant hangs there, the giant hides the stars behind it. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { HYPERDRIVE } from '../../world/hyperdrive.ts';
import { RELATIVITY_WGSL } from '../../world/relativity.ts';
import { commonWgsl } from './common.wgsl.ts';
import { eveningSkyOn } from '../../world/evening-sky.ts';
import { type GiantBindings, heavensWgsl, LUT_BINDINGS_WGSL } from './heavens.wgsl.ts';
import { PIXEL_ANGLE_WGSL } from '../../techniques/index.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const HYPERDRIVE_LOOK = {
  smear: 0.22,
  unseenGround: [0.2, 0.15, 0.13],
  worldTaps: 4,
  skyTaps: 3,
  besideShip: [0.05, -0.05, 0.1, -0.1, 0.17, -0.17],
  starTaps: 7,
  starsGather: 2.6,
  threads: { shells: 7, nearest: 16, farthest: 420, around: 46, aroundMore: 30, long: 620, oneIn: 3, wide: 0.0011, strength: 2.4, fades: 0.05 },
  gas: { walls: [90, 420], long: 5.5, twist: 0.55, strength: 0.3, fades: 0.16, deep: [0.05, 0.13, 0.62], warm: [0.5, 0.1, 0.55], pale: [0.12, 0.62, 0.85] },
  glare: { strength: 0.035, tint: [0.75, 0.86, 1] },
} as const;

const { threads: T, gas: G, glare } = HYPERDRIVE_LOOK;

export const FAR_SKY_DOWNSCALE = 2;

export const FAR_SKY_GIANT: GiantBindings = { picture: 5, sampler: 6 };

const bentWgsl = (plan: PlanetPlan, giant?: GiantBindings): string => `
${commonWgsl(plan)}
${LUT_BINDINGS_WGSL}
${eveningSkyOn(plan.recipe.shape.radius)}
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
${PIXEL_ANGLE_WGSL}
${heavensWgsl(plan, giant)}
${RELATIVITY_WGSL}
fn drawnOut(rest: vec3f, toward: vec3f, by: f32) -> vec3f {
  return normalize(rest + (toward - rest * dot(rest, toward)) * by);
}

fn wayAround(rest: vec3f) -> vec2f {
  let toward = frame.rush.xyz;
  let over = frame.rushOver.xyz;
  let deep = dot(rest, toward);
  return vec2f(atan2(dot(rest, over), dot(rest, cross(toward, over))) + PI, deep / max(sqrt(max(1.0 - deep * deep, 0.0)), 1e-3));
}
`;

export function farSkyWgsl(plan: PlanetPlan): string {
  return `
${bentWgsl(plan, FAR_SKY_GIANT)}
fn gasWall(radius: f32, around: f32, ahead: f32, travelled: f32, salt: u32) -> vec3f {
  let place = (ahead * radius + travelled) / (radius * ${f(G.long)});
  let turned = around + place * ${f(G.twist)};
  let ring = vec2f(cos(turned), sin(turned));
  let bent = gradientNoise3(vec3f(ring * 1.1, place * 0.6), salt);
  let cloud = gradientNoise3(vec3f(ring * 2.1 + bent * 0.9, place), salt + 1u);
  let wisps = gradientNoise3(vec3f(ring * 6.5 + bent * 1.6, place * 1.7), salt + 2u);
  let thick = smoothstep(-0.08, 0.6, cloud + 0.42 * wisps + 0.2 * bent);
  let hue = mix(mix(${vec3(G.deep)}, ${vec3(G.warm)}, smoothstep(-0.25, 0.4, bent)), ${vec3(G.pale)}, smoothstep(0.15, 0.6, wisps + 0.5 * cloud));
  return hue * thick * thick;
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let full = clip.xy * ${FAR_SKY_DOWNSCALE}.0;
  let ndc = vec2f(full.x / frame.screen.x * 2.0 - 1.0, 1.0 - full.y / frame.screen.y * 2.0);
  let origin = frame.camera.xyz;
  let toward = frame.rush.xyz;
  let beta = frame.rushOver.w;
  let seen = normalize(unproject(ndc, 0.0001) - origin);
  let rest = restOf(seen, toward, beta);
  let pixel = pixelAngle() * dopplerAt(seen, toward, beta) * ${FAR_SKY_DOWNSCALE}.0;
  let smear = ${f(HYPERDRIVE_LOOK.smear)} * frame.rushDrawn.x;
  let start = interleaved(clip.xy, frame.screen.z % 64.0);
  var light = vec3f(0.0);
  for (var tap = 0; tap < ${HYPERDRIVE_LOOK.skyTaps}; tap++) {
    light += farthestLight(origin, drawnOut(rest, toward, smear * (f32(tap) + start) / ${f(HYPERDRIVE_LOOK.skyTaps)}), frame.sun.xyz, pixel, 1.0, clip.xy).light;
  }
  light /= ${f(HYPERDRIVE_LOOK.skyTaps)};
  let shown = frame.rushDrawn.y;
  if (shown > 0.0) {
    let way = wayAround(rest);
    let gas = gasWall(${f(G.walls[0])}, way.x, way.y, frame.rushDrawn.z, 781u) + gasWall(${f(G.walls[1])}, way.x + 2.0, way.y, frame.rushDrawn.z, 785u);
    light += (gas * ${f(G.strength)} * exp(-abs(way.y) * ${f(G.fades)}) + ${vec3(glare.tint)} * ${f(glare.strength)}) * shown;
  }
  return vec4f(light, ${plan.recipe.sky ? '1.0 - giantGlobe(rest, frame.camera.w, frame.sun.xyz).a' : '1.0'});
}
`;
}

export function hyperdriveWgsl(plan: PlanetPlan): string {
  return `
${bentWgsl(plan)}
@group(0) @binding(5) var picture: texture_2d<f32>;
@group(0) @binding(6) var spaceLayer: texture_2d<f32>;
@group(0) @binding(7) var farSky: texture_2d<f32>;
fn isShip(ndc: vec2f, depth: f32) -> bool {
  return depth > 0.0 && distance(unproject(ndc, depth), frame.camera.xyz) < ${f(HYPERDRIVE.shipWithin)};
}

fn pixelAt(ndc: vec2f) -> vec2i {
  return clamp(vec2i((ndc * vec2f(0.5, -0.5) + 0.5) * frame.screen.xy), vec2i(0), vec2i(frame.screen.xy) - vec2i(1));
}

fn behindShip(ndc: vec2f, rest: vec3f) -> vec4f {
  let planet = raySphere(frame.camera.xyz, rest, PLANET_RADIUS).x;
  if (planet <= 0.0 || planet > 1e8) {
    return vec4f(0.0);
  }
  var aside = array<f32, ${HYPERDRIVE_LOOK.besideShip.length}>(${HYPERDRIVE_LOOK.besideShip.map(f).join(', ')});
  for (var i = 0; i < ${HYPERDRIVE_LOOK.besideShip.length}; i++) {
    let near = ndc + vec2f(aside[i], 0.0);
    let depth = textureLoad(sceneDepth, pixelAt(near), 0);
    if (depth > 0.0 && !isShip(near, depth)) {
      return vec4f(textureLoad(picture, pixelAt(near), 0).rgb, 1.0);
    }
  }
  let ground = normalize(frame.camera.xyz + rest * planet);
  return vec4f(${vec3(HYPERDRIVE_LOOK.unseenGround)} * frame.sun.w * max(dot(ground, frame.sun.xyz), 0.02), 1.0);
}

fn landToward(rest: vec3f) -> vec4f {
  let clip = frame.viewProjection * vec4f(rest, 0.0);
  let ndc = clip.xy / max(clip.w, 1e-6);
  if (clip.w <= 0.0 || any(abs(ndc) >= vec2f(1.0))) {
    return vec4f(0.0);
  }
  let pixel = pixelAt(ndc);
  let depth = textureLoad(sceneDepth, pixel, 0);
  if (isShip(ndc, depth)) {
    return behindShip(ndc, rest);
  }
  return vec4f(textureLoad(picture, pixel, 0).rgb, select(textureLoad(spaceLayer, pixel, 0).a, 1.0, depth > 0.0));
}

fn farAt(uv: vec2f) -> vec3f {
  let texel = min(frame.rushDrawn.x * 8.0, 1.0) / vec2f(textureDimensions(farSky));
  var light = textureSampleLevel(farSky, lutSampler, uv, 0.0).rgb;
  for (var corner = 0; corner < 4; corner++) {
    let aside = vec2f(f32(corner & 1), f32(corner >> 1u)) * 2.0 - 1.0;
    light += textureSampleLevel(farSky, lutSampler, uv + aside * texel, 0.0).rgb;
  }
  return light / 5.0;
}

fn threads(around: f32, ahead: f32, aside: f32, stretch: f32, travelled: f32, pixel: f32) -> vec3f {
  var light = vec3f(0.0);
  for (var shell = 0; shell < ${T.shells}; shell++) {
    let share = f32(shell) / ${f(T.shells - 1)};
    let radius = mix(${f(T.nearest)}, ${f(T.farthest)}, share * share);
    let slots = ${f(T.around)} + ${f(T.aroundMore)} * f32(shell);
    let slot = around / ${f(2 * Math.PI)} * slots;
    let place = (ahead * radius + travelled) / ${f(T.long)};
    let chance = hash3(vec3i(i32(floor(slot)), i32(floor(place)), shell), 771u);
    if (chance % ${T.oneIn}u != 0u) {
      continue;
    }
    let own = vec4f(f32((chance >> 4u) & 0xffu), f32((chance >> 11u) & 0xffu), f32((chance >> 17u) & 0xffu), f32(chance >> 24u)) / 255.0;
    let across = (fract(slot) - 0.25 - 0.5 * own.x) / slots * ${f(2 * Math.PI)} * aside;
    let half = (0.03 + 0.24 * stretch) * (0.35 + 0.65 * own.y);
    let along = abs(fract(place) - 0.3 - 0.4 * own.z);
    let wide = ${f(T.wide)} * (0.5 + 1.4 * own.w * own.w) * (1.0 + 1.2 * (1.0 - share));
    let drawn = max(wide, pixel * 0.85);
    let line = exp(-across * across / (drawn * drawn)) * (1.0 - smoothstep(half * 0.1, half, along)) * wide / drawn;
    let hue = select(mix(vec3f(0.62, 0.78, 1.0), vec3f(1.0, 0.97, 0.92), own.y), vec3f(1.0, 0.66, 0.36), own.w > 0.86);
    light += hue * line * (0.25 + own.x * own.x);
  }
  return light * ${f(T.strength)} * exp(-abs(ahead) * ${f(T.fades)});
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let at = vec2i(clip.xy);
  let ndc = vec2f(clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - clip.y / frame.screen.y * 2.0);
  if (isShip(ndc, textureLoad(sceneDepth, at, 0))) {
    return vec4f(textureLoad(picture, at, 0).rgb, 1.0);
  }
  let origin = frame.camera.xyz;
  let toward = frame.rush.xyz;
  let beta = frame.rushOver.w;
  let stretch = frame.rushDrawn.x;
  let shown = frame.rushDrawn.y;
  let seen = normalize(unproject(ndc, 0.0001) - origin);
  let doppler = dopplerAt(seen, toward, beta);
  let rest = restOf(seen, toward, beta);
  let start = interleaved(clip.xy, frame.screen.z % 64.0);
  let smear = ${f(HYPERDRIVE_LOOK.smear)} * stretch;

  var land = vec4f(0.0);
  for (var tap = 0; tap < ${HYPERDRIVE_LOOK.worldTaps}; tap++) {
    land += landToward(drawnOut(rest, toward, smear * (f32(tap) + start) / ${f(HYPERDRIVE_LOOK.worldTaps)}));
  }
  land /= ${f(HYPERDRIVE_LOOK.worldTaps)};
  var trails = vec3f(0.0);
  for (var tap = 0; tap < ${HYPERDRIVE_LOOK.starTaps}; tap++) {
    trails += stars(drawnOut(rest, toward, smear * (f32(tap) + start) / ${f(HYPERDRIVE_LOOK.starTaps)}), pixelSpread(origin));
  }
  trails *= STAR_GAIN * mix(1.0, ${f(HYPERDRIVE_LOOK.starsGather)}, min(stretch * 4.0, 1.0)) / ${f(HYPERDRIVE_LOOK.starTaps)};
${plan.recipe.sky ? '  trails *= textureSampleLevel(farSky, lutSampler, clip.xy / frame.screen.xy, 0.0).a;\n' : ''}  let far = farAt(clip.xy / frame.screen.xy);
  var light = (far + trails) * (1.0 - land.a) + land.rgb;

  if (shown > 0.0) {
    let way = wayAround(rest);
    light += threads(way.x, way.y, length(cross(seen, toward)), stretch, frame.rushDrawn.z, pixelAngle()) * shown * (1.0 - land.a);
  }
  return vec4f(light * shownLight(doppler), 1.0);
}
`;
}
