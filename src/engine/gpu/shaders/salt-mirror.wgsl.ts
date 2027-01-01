/** @central The film of water on the salt flat, painted. It lies all but still: wrinkles of a few millimetres that the wind draws and the salt stops, and the rings of whatever steps in it, and those bend what it mirrors. The whole world above it is drawn once more by an eye under the water (salt-mirror.ts), and each point of the film looks up in that picture what its own mirrored ray meets. The planet is small, so the film is round: a ray is followed in growing steps until it passes behind something, and the last step is narrowed down, so feet stay joined to their mirrored feet while the far sky bends with the ground. Under the mirror lies white salt, seen best straight down. That picture already holds its own mist, midnight inks and embers, so it is laid over the finished picture and never inked twice. It has a small program of its own, saltFilmWgsl, because inside the great composite it made the aurora many times slower; the composite only paints the salt under the film. */
import { STILL_WATER_WGSL, STILL_WATERS, stillWater, wornWaterWgsl } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { eveningSkyOn } from '../../world/evening-sky.ts';
import { saltCoverWgsl } from '../../world/salt-land.ts';
import { commonWgsl } from './common.wgsl.ts';
import { LUT_BINDINGS_WGSL } from './heavens.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { ringsWgsl, SEA_WGSL, SKY, SKY_AT_WGSL } from './sea-surface.wgsl.ts';
import { SALT_GROUND, SALT_MARK_WGSL } from './salt-ground.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const SALT_MIRROR = {
  share: 0.5,
  widens: 0.82,
  steps: 12,
  firstMetres: 0.25,
  stepGrows: 1.9,
  narrows: 5,
  skyMetres: 4000,
  wetSalt: 0.62,
  waterTint: [0.86, 0.95, 1],
  ringStrength: 1.5,
  ringLight: 0.16,
  liftsOffSalt: 0.004,
} as const;

const M = SALT_MIRROR;

const SALT_WATER_WGSL = `const SALT_WATER = ${stillWater(STILL_WATERS.salt)};`;

export const mirroredRayWgsl = (radius: string): string => `
const MIRROR_WIDENS = ${f(M.widens)};

fn overMirror(p: vec3f, up: vec3f) -> vec3f {
  return p - 2.0 * (dot(p, up) - ${radius}) * up;
}

fn mirrorPlace(p: vec3f, up: vec3f) -> vec2f {
  let clip = frame.viewProjection * vec4f(overMirror(p, up), 1.0);
  let ndc = clip.xy / max(clip.w, 1e-4) * MIRROR_WIDENS;
  return vec2f(0.5 - 0.5 * ndc.x, 0.5 - 0.5 * ndc.y);
}

fn mirroredThing(place: vec2f, up: vec3f) -> vec4f {
  let size = vec2f(textureDimensions(mirrorDepth));
  let held = clamp(place, vec2f(0.0), vec2f(0.9999));
  let depth = textureLoad(mirrorDepth, vec2i(held * size), 0);
  if (depth <= 0.0) {
    return vec4f(0.0);
  }
  let ndc = vec2f(1.0 - 2.0 * held.x, 1.0 - 2.0 * held.y) / MIRROR_WIDENS;
  return vec4f(overMirror(unproject(ndc, depth), up), 1.0);
}

fn mirroredAlong(p: vec3f, toward: vec3f) -> vec3f {
  let up = normalize(frame.camera.xyz);
  let below = overMirror(frame.camera.xyz, up);
  var near = 0.0;
  var far = ${f(M.firstMetres)};
  var isMet = false;
  for (var step = 0; step < ${M.steps}; step++) {
    let along = p + toward * far;
    let thing = mirroredThing(mirrorPlace(along, up), up);
    if (thing.w > 0.0 && distance(thing.xyz, below) <= distance(along, below)) {
      isMet = true;
      break;
    }
    near = far;
    far *= ${f(M.stepGrows)};
  }
  if (isMet) {
    for (var step = 0; step < ${M.narrows}; step++) {
      let middle = 0.5 * (near + far);
      let along = p + toward * middle;
      let thing = mirroredThing(mirrorPlace(along, up), up);
      if (thing.w > 0.0 && distance(thing.xyz, below) <= distance(along, below)) {
        far = middle;
      } else {
        near = middle;
      }
    }
  } else {
    far = ${f(M.skyMetres)};
  }
  let place = mirrorPlace(p + toward * far, up);
  return textureSampleLevel(mirrorPicture, lutSampler, clamp(place, vec2f(0.001), vec2f(0.999)), 0.0).rgb;
}
`;

export const SALT_BED_WGSL = `
${SALT_WATER_WGSL}
fn saltUnderFilm(p: vec3f, direction: vec3f, bed: vec3f, column: f32, sun: vec3f) -> vec3f {
  let up = normalize(p);
  let facing = max(-dot(direction, up), 0.0);
  let salt = bed * ${f(M.wetSalt)} * ${vec3(M.waterTint)};
  let share = mirrorShare(SALT_WATER, column * facing, facing, 0.0);
  let guessed = share * (1.0 - frame.mirror.z) / (1.0 - share * frame.mirror.z + 1e-4);
  return mix(bed, mix(salt, unseenSky(p, reflect(direction, up), sun), guessed), wetShare(SALT_WATER, column * facing));
}
`;

export function saltFilmWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${LUT_BINDINGS_WGSL}
${eveningSkyOn(plan.recipe.shape.radius)}
@group(0) @binding(5) var sceneColor: texture_2d<f32>;
@group(0) @binding(6) var skyLight: texture_2d<f32>;
@group(0) @binding(7) var skyTransmittance: texture_2d<f32>;
@group(0) @binding(9) var mirrorPicture: texture_2d<f32>;
@group(0) @binding(10) var mirrorDepth: texture_depth_2d;
${SCREEN_WGSL}
${SEA_WGSL}
${saltCoverWgsl(plan)}
${SKY_AT_WGSL}
${ringsWgsl()}
${STILL_WATER_WGSL}
${SALT_WATER_WGSL}
${SALT_MARK_WGSL}
${wornWaterWgsl('salt', { lies: 'ball' })}
${mirroredRayWgsl('SEA_RADIUS')}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(clip.xy);
  let size = frame.screen.xy;
  let ndc = vec2f(clip.x / size.x * 2.0 - 1.0, 1.0 - clip.y / size.y * 2.0);
  let origin = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - origin);
  let depth = textureLoad(sceneDepth, pixel, 0);
  var limit = ${f(SKY.farthest)};
  if (depth > 0.0) {
    limit = min(length(unproject(ndc, depth) - origin), limit);
  }
  let surface = seaLimit(origin, direction, limit);
  if (isUnderSea(origin + direction * lensMetres(origin, direction)) || surface >= limit || (depth > 0.0 && textureLoad(sceneColor, pixel, 0).a > DRY_MARK_ABOVE)) {
    discard;
    return vec4f(0.0);
  }
  let p = origin + direction * surface;
  let up = normalize(p);
  let salt = saltOn(up);
  if (salt <= 0.0) {
    discard;
    return vec4f(0.0);
  }
  let sun = frame.sun.xyz;
  let rings = rippleWave(p, up, vec3f(0.0));
  let skin = saltSkinOnBall(origin, direction * surface, up, footOn(direction, up, surface * 2.0 / frame.screen.y), Stir(windShare(frame.windCentre.w), 0.0), frame.camera.w);
  let n = normalize(up - rings.slope * ${f(M.ringStrength)} - skin.slope);
  let mirrored = reflect(direction, n);
  let toward = normalize(mirrored + up * max(${f(M.liftsOffSalt)} - dot(mirrored, up), 0.0));
  let relief = saltReliefFrom(textureLoad(sceneColor, pixel, 0).a) * ${f(SALT_GROUND.reliefMetres)};
  let deep = (limit - surface) * max(-dot(direction, up), 0.0) - relief;
  let wet = salt * wetShare(SALT_WATER, deep) * frame.mirror.z;
  let share = wet * mirrorShare(SALT_WATER, deep, max(-dot(direction, n), 0.0), skin.rough);
  let sky = skyAt(pixel, surface);
  let inked = max(frame.midnightDark.w, frame.ember.w);
  let seen = mirroredAlong(p, toward) * mix(sky.transmittance, vec3f(1.0), inked) + sky.light * (1.0 - inked);
  let daylight = sunLightAt(p, sun, frame.sun.w) * max(dot(up, sun), 0.0) + skyAmbient(up, sun);
  let glint = daylight * max(rings.crest, 0.0) * ${f(M.ringLight)} * sky.transmittance * (1.0 - share) * wet;
  return vec4f(seen * share + glint, share);
}
`;
}
