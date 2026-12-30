/** @central Everything beyond the air, seen along one direction: stars, the moon, Saturn and its rings, the black hole, the sun's disc and the aurora. The composite looks along the plain way, the hyperdrive along ways bent by its speed, so both show one sky. That is the sky of the first planet; a planet whose recipe has a `sky` circles a giant and sees that one instead, painted by giant-sky.wgsl.ts, and `airBeforeHeavensWgsl` lets its giant show through the blue of day. `pixel` is how wide one pixel is there, in radians. */
import { AURORA_WGSL } from '../../world/aurora.ts';
import { BLACK_HOLE_WGSL } from '../../world/black-hole.ts';
import { EVENING_SKY } from '../../world/evening-sky.ts';
import { RUBBLE_WGSL } from '../../world/meteorites.ts';
import { SATURN_SKY_WGSL, SATURN_WGSL } from '../../world/saturn.ts';
import { SUN_DISC_WGSL } from '../../world/sun-disc.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import type { PlanetSky } from '../../world/planet-sky.ts';
import { DEEP_SPACE_WGSL } from './deep-space.wgsl.ts';
import { giantSkyWgsl } from './giant-sky.wgsl.ts';
import { giantWeatherReadWgsl } from './giant-weather.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const STARS_WGSL = `
const STAR_CELLS = 260.0;
fn stars(direction: vec3f) -> vec3f {
  let cell = vec3i(floor(direction * STAR_CELLS));
  let h = hash3(cell, 99u);
  if ((h & 0xffu) > 3u) {
    return vec3f(0.0);
  }
  let place = normalize(vec3f(cell) + 0.5) * STAR_CELLS;
  let edges = min(fract(place), 1.0 - fract(place));
  let room = min(edges.x, min(edges.y, edges.z));
  let away = distance(direction * STAR_CELLS, place);
  if (any(vec3i(floor(place)) != cell) || room < 0.12) {
    return vec3f(0.0);
  }
  let point = 2.4 * smoothstep(min(room, 0.42), 0.0, away);
  let brightness = f32((h >> 8u) & 0xffu) / 255.0;
  let tint = mix(vec3f(0.8, 0.85, 1.0), vec3f(1.0, 0.9, 0.75), f32((h >> 16u) & 0xffu) / 255.0);
  return tint * brightness * brightness * point;
}
`;

export const LUT_BINDINGS_WGSL = `
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var sceneDepth: texture_depth_2d;
@group(0) @binding(2) var transmittanceLut: texture_2d<f32>;
@group(0) @binding(3) var multiScatteringLut: texture_2d<f32>;
@group(0) @binding(4) var lutSampler: sampler;
`;

const LOOKING_OUT_WGSL = `${SUN_DISC_WGSL}
const AIR_IN_WHALE_SHADE = 0.8;

fn airInItsShade(cover: f32, direction: vec3f, sun: vec3f) -> f32 {
  return 1.0 - AIR_IN_WHALE_SHADE * cover * smoothstep(0.75, 0.97, dot(direction, sun));
}

fn pixelSpread(origin: vec3f) -> f32 {
  return 2.0 * length(unproject(vec2f(0.0, 1.0), 0.5) - unproject(vec2f(0.0, 0.0), 0.5)) / (frame.screen.y * length(unproject(vec2f(0.0, 0.0), 0.5) - origin));
}

struct Heavens {
  light: vec3f,
  faint: vec3f,
}

`;

export const HEAVENS_WGSL = `
const STAR_GAIN = 1.0;
${AURORA_WGSL}
${SATURN_WGSL}
${RUBBLE_WGSL}
${SATURN_SKY_WGSL}
${BLACK_HOLE_WGSL}
${STARS_WGSL}
${DEEP_SPACE_WGSL}
fn moonColor(origin: vec3f, direction: vec3f, sun: vec3f) -> vec4f {
  let hit = raySphere(origin - frame.moon.xyz, direction, frame.moon.w);
  if (hit.x < 0.0 || hit.x > 1e8) {
    return vec4f(0.0);
  }
  let p = origin + direction * hit.x;
  let n = normalize(p - frame.moon.xyz);
  let craters = 0.75 + 0.25 * fbm3(n * 6.0, 77u, 4u);
  let lit = max(dot(n, sun), 0.0) * frame.sun.w * 0.9;
  return vec4f(vec3f(0.72, 0.7, 0.68) * craters * (lit + 0.003), hit.x);
}

${LOOKING_OUT_WGSL}fn heavensAt(origin: vec3f, direction: vec3f, sun: vec3f, seconds: f32, pixel: f32, shownSun: f32) -> Heavens {
  let sunLight = SUN_COLOR * frame.sun.w;
  let ball = ballsAhead(direction, sun, sunLight, pixel);
  if (ball.a > 0.0) {
    return Heavens(ball.rgb, vec3f(0.0));
  }
  let place = origin + frame.adrift.xyz;
  let saturn = saturnHit(place, direction);
  var beyond = vec3f(0.0);
  var faint = vec3f(0.0);
  if (saturn.x > 0.0) {
    beyond = saturnSurface(place, direction, saturn, sun, sunLight, pixel);
  } else {
    let hole = holeFrom(place, direction, seconds);
    let disk = sunDisc(direction, sun, shownSun);
    let evening = eveningShare(origin, sun);
    let sunk = transmittanceToSpace(origin, sun);
    let reddened = sunk / max(max(sunk.r, max(sunk.g, sunk.b)), 1e-4) * ${f(EVENING_SKY.discDims)};
    beyond = hole.light + SUN_COLOR * disk * mix(vec3f(1.0), reddened * reddened, evening);
    faint = stars(hole.direction) * STAR_GAIN * hole.passes * mix(1.0, ${f(EVENING_SKY.starsKept)}, evening);
  }
  let rings = ringsAt(place, direction, sun, sunLight, seconds, pixel, saturn.x);
  return Heavens(beyond * rings.passes + rings.light, faint * rings.passes);
}

fn farthestLight(origin: vec3f, direction: vec3f, sun: vec3f, pixel: f32, shownSun: f32, clip: vec2f) -> Heavens {
  var far = heavensAt(origin, direction, sun, frame.camera.w, pixel, shownSun);
  let moon = moonColor(origin, direction, sun);
  if (moon.w > 0.0) {
    far = Heavens(moon.rgb, vec3f(0.0));
  }
  if (frame.auroraLow.a > 0.0) {
    let cell = vec2i(clip) & vec2i(1);
    let jitter = f32(cell.x * 2 + (cell.x ^ cell.y)) * 0.25 + 0.125;
    far.light += auroraLight(origin, direction, frame.auroraLow.rgb, frame.auroraHigh.rgb, frame.auroraStorm, frame.camera.w, jitter) * frame.auroraLow.a;
  }
  return far;
}
`;

export interface GiantBindings {
  readonly picture: number;
  readonly sampler: number;
}

export const GIANT_BINDINGS: GiantBindings = { picture: 12, sampler: 13 };

const DAYLIGHT = [-0.15, 0.25] as const;

const skyOfGiantWgsl = (sky: PlanetSky, airTall: number, at: GiantBindings): string => `
const STAR_GAIN = 1.0;
@group(0) @binding(${at.picture}) var giantPicture: texture_2d<f32>;
@group(0) @binding(${at.sampler}) var giantSampler: sampler;
${giantWeatherReadWgsl('giantPicture', 'giantSampler')}
${BLACK_HOLE_WGSL}
${STARS_WGSL}
${giantSkyWgsl(sky)}
${LOOKING_OUT_WGSL}
fn airGivesWay(direction: vec3f, origin: vec3f) -> f32 {
  let globe = giantGlobe(direction, frame.camera.w, frame.sun.xyz);
  return 1.0 - ${f(sky.globe.showsByDay)} * globe.a * clamp(dot(globe.rgb, vec3f(0.4, 0.8, 0.2)), 0.0, 1.0) * smoothstep(0.0, 0.25, dot(direction, normalize(origin)));
}

fn farthestLight(origin: vec3f, direction: vec3f, sun: vec3f, pixel: f32, shownSun: f32, clip: vec2f) -> Heavens {
  let up = normalize(origin);
  let day = smoothstep(${f(DAYLIGHT[0])}, ${f(DAYLIGHT[1])}, dot(up, sun));
  let hole = holeToward(direction, frame.camera.w);
  let globe = giantGlobe(direction, frame.camera.w, sun);
  let disk = sunDisc(direction, sun, shownSun);
  let evening = eveningShare(origin, sun);
  let sunk = transmittanceToSpace(origin, sun);
  let reddened = sunk / max(max(sunk.r, max(sunk.g, sunk.b)), 1e-4) * ${f(EVENING_SKY.discDims)};
  let beyond = hole.light * ${f(sky.hole.gain)} + SUN_COLOR * disk * mix(vec3f(1.0), reddened * reddened, evening) * hole.passes;
  let inAir = 1.0 - smoothstep(0.0, ${f(airTall)}, length(origin) - PLANET_RADIUS);
  let haze = ${vec3(sky.salmon)} * ${f(sky.haze.gain)} * exp(-abs(dot(direction, up)) / ${f(sky.haze.tall)}) * day * (1.0 - 0.7 * day) * inAir;
  let faint = stars(direction) * STAR_GAIN * hole.passes * mix(1.0, ${f(EVENING_SKY.starsKept)}, evening);
  return Heavens(mix(beyond, globe.rgb * mix(1.0, ${f(sky.globe.brighterByDay)}, day), globe.a) + haze, faint * (1.0 - globe.a));
}
`;

export const heavensWgsl = ({ recipe: { sky, shape } }: PlanetPlan, at: GiantBindings = GIANT_BINDINGS): string => (sky ? skyOfGiantWgsl(sky, shape.atmosphereHeight, at) : HEAVENS_WGSL);

export const airBeforeHeavensWgsl = ({ recipe: { sky } }: PlanetPlan, factor: string): string => (sky ? `${factor} * mix(1.0, airGivesWay(direction, origin), dot(sky.transmittance, vec3f(0.2126, 0.7152, 0.0722)))` : factor);
