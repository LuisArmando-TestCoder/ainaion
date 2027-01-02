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

export const STARS = {
  perFace: 150,
  share: 0.16,
  gathers: { per: 5, from: 0.25, to: 1.9 },
  faintest: 0.05,
  brightest: 5,
  falls: 0.72,
  narrowest: 0.00042,
  steadyPixels: 0.62,
  cool: [0.72, 0.84, 1.15],
  warm: [1.15, 0.9, 0.66],
} as const;

export const METEORS = { every: 41, lasts: 1.1, long: 0.16, runs: 0.3, wide: 0.0005, light: 0.35, lowest: 0.2, highest: 0.75 } as const;

export const STARS_WGSL = `
fn pixelSpread(origin: vec3f) -> f32 {
  return 2.0 * length(unproject(vec2f(0.0, 1.0), 0.5) - unproject(vec2f(0.0, 0.0), 0.5)) / (frame.screen.y * length(unproject(vec2f(0.0, 0.0), 0.5) - origin));
}

fn onStarCube(direction: vec3f) -> vec3f {
  let size = abs(direction);
  if (size.x >= size.y && size.x >= size.z) {
    return vec3f(direction.yz / size.x, select(0.0, 1.0, direction.x < 0.0));
  }
  if (size.y >= size.z) {
    return vec3f(direction.xz / size.y, select(2.0, 3.0, direction.y < 0.0));
  }
  return vec3f(direction.xy / size.z, select(4.0, 5.0, direction.z < 0.0));
}

fn starIn(cell: vec2i, side: i32, place: vec2f, gathered: f32, pixel: f32) -> vec3f {
  let chance = hash3(vec3i(cell, side), 99u);
  if (f32(chance & 0xfffu) / 4096.0 > ${f(STARS.share)} * gathered) {
    return vec3f(0.0);
  }
  let own = hash3(vec3i(cell, side), 163u);
  let middle = vec2f(cell) + vec2f(f32(own & 0xffu), f32((own >> 8u) & 0xffu)) / 255.0;
  let steady = max(pixel * ${f(STARS.steadyPixels)}, ${f(STARS.narrowest)});
  let away = length(place - middle) * ${f(Math.PI / 2 / STARS.perFace)} / steady;
  let rank = (f32((chance >> 12u) & 0xffffu) + 1.0) / 65536.0;
  let light = min(${f(STARS.faintest)} * pow(rank, -${f(STARS.falls)}), ${f(STARS.brightest)});
  let warmth = f32((own >> 16u) & 0xffu) / 255.0;
  return mix(${vec3(STARS.cool)}, ${vec3(STARS.warm)}, warmth * warmth) * light * exp(-away * away);
}

fn stars(direction: vec3f, pixel: f32) -> vec3f {
  let on = onStarCube(direction);
  let place = (atan(on.xy) * ${f(2 / Math.PI)} + 0.5) * ${f(STARS.perFace)};
  let gathered = mix(${f(STARS.gathers.from)}, ${f(STARS.gathers.to)}, smoothstep(-0.45, 0.45, gradientNoise3(direction * ${f(STARS.gathers.per)}, 71u)));
  let first = vec2i(floor(place - 0.5));
  var light = vec3f(0.0);
  for (var nth = 0; nth < 4; nth++) {
    light += starIn(first + vec2i(nth & 1, nth >> 1u), i32(on.z), place, gathered, pixel);
  }
  return light;
}

fn meteor(direction: vec3f, seconds: f32, pixel: f32) -> vec3f {
  let round = floor(seconds / ${f(METEORS.every)});
  let age = (seconds - round * ${f(METEORS.every)}) / ${f(METEORS.lasts)};
  if (age >= 1.0) {
    return vec3f(0.0);
  }
  let up = normalize(frame.camera.xyz);
  let own = hash3(vec3i(i32(round), 7, 3), 211u);
  let aside = vec3f(f32(own & 0x3ffu), f32((own >> 10u) & 0x3ffu), f32((own >> 5u) & 0x3ffu)) / 1023.0 - 0.498;
  let high = mix(${f(METEORS.lowest)}, ${f(METEORS.highest)}, f32(own >> 16u) / 65536.0);
  let begins = normalize(normalize(aside - up * dot(aside, up)) * sqrt(1.0 - high * high) + up * high);
  let way = normalize(cross(begins, up) * select(-1.0, 1.0, (own & 1u) == 0u) - up * 0.45);
  let along = dot(direction, normalize(way - begins * dot(way, begins)));
  let beside = abs(dot(direction, normalize(cross(begins, way))));
  let head = ${f(METEORS.runs)} * age;
  if (dot(direction, begins) < 0.5 || along > head || along < head - ${f(METEORS.long)}) {
    return vec3f(0.0);
  }
  let wide = max(pixel * 0.6, ${f(METEORS.wide)});
  let trail = 1.0 - (head - along) / ${f(METEORS.long)};
  return vec3f(0.8, 0.9, 1.0) * ${f(METEORS.light)} * trail * trail * exp(-beside * beside / (wide * wide)) * smoothstep(0.0, 0.15, age) * (1.0 - age) * step(0.0, along);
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
    faint = (stars(hole.direction, pixel) + meteor(hole.direction, seconds, pixel)) * STAR_GAIN * hole.passes * mix(1.0, ${f(EVENING_SKY.starsKept)}, evening);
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
  let faint = (stars(direction, pixel) + meteor(direction, frame.camera.w, pixel)) * STAR_GAIN * hole.passes * mix(1.0, ${f(EVENING_SKY.starsKept)}, evening);
  return Heavens(mix(beyond, globe.rgb * mix(1.0, ${f(sky.globe.brighterByDay)}, day), globe.a) + haze, faint * (1.0 - globe.a));
}
`;

export const heavensWgsl = ({ recipe: { sky, shape } }: PlanetPlan, at: GiantBindings = GIANT_BINDINGS): string => (sky ? skyOfGiantWgsl(sky, shape.atmosphereHeight, at) : HEAVENS_WGSL);

export const airBeforeHeavensWgsl = ({ recipe: { sky } }: PlanetPlan, factor: string): string => (sky ? `${factor} * mix(1.0, airGivesWay(direction, origin), dot(sky.transmittance, vec3f(0.2126, 0.7152, 0.0722)))` : factor);
