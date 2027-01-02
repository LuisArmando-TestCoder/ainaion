import { MURK, SEA_SPARKLE_WGSL, STILL_WATER_WGSL, STILL_WATERS, stillWater, THROUGH_LIGHT_WGSL, wornWaterWgsl } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { AURORA_WGSL, auroraSeenWgsl } from '../../world/aurora.ts';
import { EMBER_DUSK_WGSL } from '../../world/ember-dusk.ts';
import { eveningSkyOn, eveningSkyWgsl } from '../../world/evening-sky.ts';
import { nightWgsl, SUN_LEFT_ALOFT } from '../../world/night-light.ts';
import { airMarchWgsl } from './air-march.wgsl.ts';
import { CLOUD_LIGHT_WGSL } from './cloud-light.wgsl.ts';
import { CLOUD_LAYER, THIN_CLOUDS_WGSL } from './clouds.wgsl.ts';
import { cloudscapeWgsl } from './cloudscape.wgsl.ts';
import { commonWgsl } from './common.wgsl.ts';
import { airBeforeHeavensWgsl, heavensWgsl, LUT_BINDINGS_WGSL } from './heavens.wgsl.ts';
import { FOG_LOOKUP_WGSL } from './fog.wgsl.ts';
import { OCCLUSION } from './occlusion.wgsl.ts';
import { saltCoverWgsl } from '../../world/salt-land.ts';
import { SALT_BED_WGSL } from './salt-mirror.wgsl.ts';
import { ringsWgsl, SEA_WGSL, SKY, SKY_AT_WGSL, SKY_DOWNSCALE } from './sea-surface.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';
import { UNDERWATER_WGSL } from './underwater.wgsl.ts';
import { surfWgsl } from './surf.wgsl.ts';
import { SURF } from '../../world/surf.ts';
import { SUN_PAST_CLOUDS_WGSL } from './passing-shade.wgsl.ts';
import { SUN_RAYS } from '../../world/sun-rays.ts';
import { sunRaysWgsl } from './sun-rays.wgsl.ts';
import { VOID_MARK_WGSL } from './void-figure.wgsl.ts';

export const CLOUD_SHADE_BINDING = 14;
export const AURORA_BINDING = 15;
const EVENING_LEAVES_WITHIN = 120;

const cloudsOver = (plan: PlanetPlan): string => (plan.recipe.clouds ? cloudscapeWgsl(plan.recipe.clouds, plan) : THIN_CLOUDS_WGSL);

const cloudsMarched = ({ recipe }: PlanetPlan): string => (recipe.clouds ? 'marchCloudscape(entry, toward, reach, sun, air.light, interleaved(clip.xy, frame.screen.z))' : 'marchClouds(entry, toward, reach, sun, jitter)');

const eveningOver = ({ recipe: { clouds, shape } }: PlanetPlan): string => (clouds ? eveningSkyWgsl({ leavesFromMetres: clouds.top, goneByMetres: clouds.top + EVENING_LEAVES_WITHIN, ground: shape.radius }) : eveningSkyOn(shape.radius));

const hasAurora = ({ recipe }: PlanetPlan): boolean => !recipe.sky;

const layerOf = ({ recipe }: PlanetPlan): { readonly bottom: number; readonly top: number } => recipe.clouds ?? CLOUD_LAYER;

export function skyWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
const STAR_GAIN = 1.0;
const STAR_CELLS = 260.0;

${LUT_BINDINGS_WGSL}
${eveningOver(plan)}
@group(0) @binding(5) var cloudShape: texture_3d<f32>;
@group(0) @binding(6) var cloudDetail: texture_3d<f32>;
@group(0) @binding(7) var cloudSampler: sampler;
@group(0) @binding(8) var fogVolume: texture_3d<f32>;
${SCREEN_WGSL}${plan.recipe.clouds ? INTERLEAVED_WGSL : ''}
${SEA_WGSL}
${CLOUD_LIGHT_WGSL}
${cloudsOver(plan)}

${airMarchWgsl(plan.recipe)}
${FOG_LOOKUP_WGSL}
${sunRaysWgsl({ group: 1, ...SUN_RAYS })}
${hasAurora(plan) ? AURORA_WGSL : ''}
struct SkyOut {
  @location(0) light: vec4f,
  @location(1) transmittance: vec4f,
  @location(2) aurora: vec4f,
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> SkyOut {
  let full = vec2i(clip.xy) * ${SKY_DOWNSCALE};
  let size = frame.screen.xy;
  let centre = vec2f(full) + vec2f(0.5);
  let ndc = vec2f(centre.x / size.x * 2.0 - 1.0, 1.0 - centre.y / size.y * 2.0);
  let origin = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - origin);
  let depth = textureLoad(sceneDepth, min(full, vec2i(size) - vec2i(1)), 0);
  var limit = ${SKY.farthest.toFixed(1)};
  if (depth > 0.0) {
    limit = min(length(unproject(ndc, depth) - origin), ${SKY.farthest.toFixed(1)});
  }
  let sun = frame.sun.xyz;
  let cell = vec2i(clip.xy) & vec2i(1);
  let jitter = f32(cell.x * 2 + (cell.x ^ cell.y)) * 0.25 + 0.125;
  var fogMetres = 0.0;
  var start = entryMetres(origin, direction);
  var entry = entryPoint(origin, direction);
  var toward = direction;
  let lens = origin + direction * lensMetres(origin, direction);
  if (isUnderSea(lens)) {
    entry = seaCeiling(lens, direction);
    toward = refract(direction, -normalize(entry), WATER_TO_AIR);
    if (dot(toward, toward) < 0.5) {
      return SkyOut(vec4f(0.0, 0.0, 0.0, SKY_FARTHEST), vec4f(0.0, 0.0, 0.0, 1.0), vec4f(0.0));
    }
    start = 0.0;
    limit = SKY_FARTHEST;
  } else {
    limit = seaLimit(origin, direction, limit);
    fogMetres = max(limit - start, 0.0);
  }
  var reach = max(limit - start, 0.0);
  if (isMirrored() && depth > 0.0) {
    let thing = origin + direction * limit;
    for (var step = 0; step < 3; step++) {
      toward = normalize(thing - entry);
      entry = filmPoint(origin, toward);
    }
    reach = distance(thing, entry);
    fogMetres = reach;
  }
  let air = airAcross(origin, entry, toward, reach, depth <= 0.0, sun);
  let clouds = ${cloudsMarched(plan)};
  let mist = fogWithin(centre / size, fogMetres);
  let rays = sunRays(entry, toward, reach, sun, jitter);
  let beyond = (air.light * clouds.transmittance + clouds.light + rays.light * mix(1.0, clouds.transmittance, 0.5)) * exp(-rays.shade);
  let passes = air.transmittance * clouds.transmittance * mist.transmittance;
  var aurora = vec4f(0.0);
${hasAurora(plan) ? '  if (depth <= 0.0) {\n    aurora = vec4f(auroraPast(entry, toward, passes, jitter), 1.0);\n  }' : ''}
  return SkyOut(vec4f(beyond * mist.transmittance + mist.light, limit), vec4f(passes, clouds.transmittance), aurora);
}
`;
}

export function compositeWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${VOID_MARK_WGSL}
${LUT_BINDINGS_WGSL}
${eveningOver(plan)}
@group(0) @binding(5) var sceneColor: texture_2d<f32>;
@group(0) @binding(6) var skyLight: texture_2d<f32>;
@group(0) @binding(7) var skyTransmittance: texture_2d<f32>;
@group(0) @binding(9) var glow: texture_2d<f32>;
@group(0) @binding(10) var occlusion: texture_2d<f32>;
@group(0) @binding(11) var spaceLayer: texture_2d<f32>;
@group(0) @binding(${CLOUD_SHADE_BINDING}) var cloudShadeMap: texture_2d<f32>;
${SCREEN_WGSL}
${SEA_WGSL}
${heavensWgsl(plan)}
${SUN_PAST_CLOUDS_WGSL}
${saltCoverWgsl(plan)}
${SKY_AT_WGSL}
${auroraSeenWgsl(AURORA_BINDING)}
${ringsWgsl()}
fn openness(pixel: vec2i, limit: f32) -> f32 {
  let extent = vec2i(textureDimensions(occlusion)) - vec2i(1);
  let position = (vec2f(pixel) + vec2f(0.5)) / ${OCCLUSION.downscale}.0 - vec2f(0.5);
  let base = vec2i(floor(position));
  let blend = position - floor(position);
  var open = 0.0;
  var total = 0.0;
  for (var k = 0; k < 4; k++) {
    let corner = vec2i(k & 1, k >> 1);
    let found = textureLoad(occlusion, clamp(base + corner, vec2i(0), extent), 0);
    let across = mix(1.0 - blend.x, blend.x, f32(corner.x));
    let down = mix(1.0 - blend.y, blend.y, f32(corner.y));
    let weight = (across * down + 1e-3) / (0.02 + abs(found.g - limit) / max(limit, 1e-3));
    open += found.r * weight;
    total += weight;
  }
  return open / total;
}

const SUNLIT_KEEPS = 0.45;

fn shadedByNeighbours(color: vec3f, pixel: vec2i, limit: f32) -> vec3f {
  if (isMirrored()) {
    return color;
  }
  let brightness = dot(color, vec3f(0.2126, 0.7152, 0.0722));
  let kept = SUNLIT_KEEPS * brightness / (brightness + 0.6);
  return color * mix(openness(pixel, limit), 1.0, kept);
}

${STILL_WATER_WGSL}
const SEA_WATER = ${stillWater(STILL_WATERS.sea)};
const REFRACTION_PIXELS = 26.0;
const REFLECTION_STEPS = 12;
const REFLECTION_REFINEMENTS = 4;
const REFLECTION_FIRST_STEP = 0.25;
const REFLECTION_GROWTH = 1.5;
const FOAM_DEPTH = 0.45;
const NET_ON_BED = vec3f(0.7, 0.45, 5.0);
const WHITECAPS = vec4f(0.62, 0.82, 0.85, 1.5);
const MURKY_WIND = vec2f(0.45, 1.5);
const CREST_GLOW = 0.55;
const BEACH_SLOPE = ${f(SURF.slope)};
const SWASH_REACH = 3.0;

${SEA_SPARKLE_WGSL}
${surfWgsl((at) => `(gradientNoise3(${at}, 87u) * 0.5 + 0.5)`)}
${THROUGH_LIGHT_WGSL}
${wornWaterWgsl('sea', { lies: 'ball', focuses: { Bed: 0.15, Shaft: 1 } })}
fn seaStir() -> Stir {
  return Stir(windShare(frame.windCentre.w), 0.0);
}

fn sunEntersOver(p: vec3f, up: vec3f, deep: f32, sun: vec3f) -> vec3f {
  let bent = -refract(-sun, up, 1.0 / WATER_TO_AIR);
  return p + bent * deep / max(dot(bent, up), 0.2);
}

fn netOnBed(p: vec3f, up: vec3f, deep: f32, metresPerPixel: f32, sun: vec3f) -> f32 {
  let shines = smoothstep(0.0, 0.25, dot(up, sun)) * smoothstep(0.02, 0.25, deep) * exp(-deep * NET_ON_BED.y) * NET_ON_BED.x;
  if (shines < 0.01 || deep > NET_ON_BED.z) {
    return 1.0;
  }
  return mix(1.0, seaSkinBedFocusOnBall(frame.camera.xyz, sunEntersOver(p, up, deep, sun) - frame.camera.xyz, up, deep, metresPerPixel, seaStir(), frame.camera.w), shines);
}

struct ScreenPoint {
  pixel: vec2i,
  ndc: vec2f,
  inside: f32,
}

fn onScreen(p: vec3f) -> ScreenPoint {
  let clip = frame.viewProjection * vec4f(p, 1.0);
  let ndc = clip.xy / max(clip.w, 1e-6);
  let size = frame.screen.xy;
  let pixel = vec2i(vec2f((ndc.x * 0.5 + 0.5) * size.x, (0.5 - ndc.y * 0.5) * size.y));
  let margin = min(1.0 - abs(ndc.x), 1.0 - abs(ndc.y));
  return ScreenPoint(clamp(pixel, vec2i(0), vec2i(size) - vec2i(1)), ndc, select(0.0, smoothstep(0.0, 0.12, margin), clip.w > 0.0));
}

fn gapBehind(probe: vec3f, spot: ScreenPoint) -> f32 {
  let depth = textureLoad(sceneDepth, spot.pixel, 0);
  if (depth <= 0.0) {
    return -1.0;
  }
  let origin = frame.camera.xyz;
  return length(probe - origin) - length(unproject(spot.ndc, depth) - origin);
}

struct Traced {
  light: vec3f,
  found: f32,
  metres: f32,
}

fn tracedScene(p: vec3f, toward: vec3f) -> Traced {
  var reach = REFLECTION_FIRST_STEP;
  var travelled = 0.0;
  for (var i = 0; i < REFLECTION_STEPS; i++) {
    let probe = p + toward * (travelled + reach);
    let spot = onScreen(probe);
    if (spot.inside <= 0.0) {
      return Traced(vec3f(0.0), 0.0, 0.0);
    }
    let gap = gapBehind(probe, spot);
    if (gap > 0.0 && gap < reach + 0.3) {
      var near = travelled;
      var beyond = travelled + reach;
      for (var j = 0; j < REFLECTION_REFINEMENTS; j++) {
        let middle = 0.5 * (near + beyond);
        let between = p + toward * middle;
        if (gapBehind(between, onScreen(between)) > 0.0) {
          beyond = middle;
        } else {
          near = middle;
        }
      }
      let hit = onScreen(p + toward * beyond);
      return Traced(textureLoad(sceneColor, hit.pixel, 0).rgb, hit.inside, beyond);
    }
    travelled += reach;
    reach *= REFLECTION_GROWTH;
  }
  return Traced(vec3f(0.0), 0.0, 0.0);
}

fn skyToward(p: vec3f, toward: vec3f) -> vec4f {
  let far = onScreen(p + toward * 4000.0);
  if (far.inside <= 0.0 || textureLoad(sceneDepth, far.pixel, 0) > 0.0) {
    return vec4f(0.0);
  }
  return vec4f(skyAt(far.pixel, ${SKY.farthest.toFixed(1)}).light + nightHeaven(toward), far.inside);
}

fn unseenSky(p: vec3f, toward: vec3f, sun: vec3f) -> vec3f {
  return skyAmbient(toward, sun) * mix(2.6, 1.3, clamp(dot(toward, normalize(p)), 0.0, 1.0)) * ${SUN_LEFT_ALOFT} + nightHeaven(toward);
}

fn reflectedScene(p: vec3f, mirrored: vec3f, sun: vec3f) -> vec3f {
  let hit = tracedScene(p, mirrored);
  let sky = skyToward(p, mirrored);
  let seen = select(sky, vec4f(hit.light, hit.found), hit.found > 0.0);
  return mix(unseenSky(p, mirrored, sun), seen.rgb, seen.a);
}

fn bedAt(pixel: vec2i) -> vec3f {
  let inside = clamp(pixel, vec2i(0), vec2i(frame.screen.xy) - vec2i(1));
  let ndc = vec2f((f32(inside.x) + 0.5) / frame.screen.x * 2.0 - 1.0, 1.0 - (f32(inside.y) + 0.5) / frame.screen.y * 2.0);
  return unproject(ndc, textureLoad(sceneDepth, inside, 0));
}

fn bedFlatness(pixel: vec2i, up: vec3f) -> f32 {
  let here = bedAt(pixel);
  let facing = normalize(cross(bedAt(pixel + vec2i(1, 0)) - here, bedAt(pixel + vec2i(0, 1)) - here));
  return smoothstep(0.55, 0.85, abs(dot(facing, up)));
}

const GLOW_UNDER_WATER = 0.25;
const GLOW_HALO = 0.35;

fn glowAt(uv: vec2f) -> vec3f {
  let texel = 1.0 / vec2f(textureDimensions(glow));
  let core = textureSampleLevel(glow, lutSampler, uv, 0.0).rgb;
  let halo = textureSampleLevel(glow, lutSampler, uv + vec2f(texel.x * 3.0, 0.0), 0.0).rgb
    + textureSampleLevel(glow, lutSampler, uv - vec2f(texel.x * 3.0, 0.0), 0.0).rgb
    + textureSampleLevel(glow, lutSampler, uv + vec2f(0.0, texel.y * 3.0), 0.0).rgb
    + textureSampleLevel(glow, lutSampler, uv - vec2f(0.0, texel.y * 3.0), 0.0).rgb;
  return core + halo * 0.25 * GLOW_HALO;
}

fn mirroredGlow(p: vec3f, mirrored: vec3f) -> vec3f {
  let spot = onScreen(p + mirrored * length(frame.tree.xyz - p));
  return glowAt(spot.ndc * vec2f(0.5, -0.5) + 0.5) * spot.inside;
}

fn seaAlight(pixel: vec2i, p: vec3f, up: vec3f, direction: vec3f, rings: RippleWave, foams: f32, deep: f32, metresPerPixel: f32) -> vec3f {
  if (!isSparkling()) {
    return vec3f(0.0);
  }
  var stirred = stirredByRings(rings.crest, foams);
  if (deep < ${f(SURF.stirs.deep)}) {
    let surf = surfStirs(p, deep / BEACH_SLOPE - SWASH_REACH, BEACH_SLOPE, metresPerPixel, frame.camera.w);
    let lies = bedFlatness(pixel, up);
    stirred = stirredMost(stirred, Stirred(surf.veil * lies, surf.line * lies, surf.sparks * lies));
  }
  return seaSparkle(p, up, direction, stirred, metresPerPixel, frame.camera.w);
}

fn shadeWater(pixel: vec2i, p: vec3f, direction: vec3f, straight: vec3f, limit: f32, surface: f32, sun: vec3f) -> vec3f {
  let origin = frame.camera.xyz;
  let up = normalize(p);
  let downward = max(abs(dot(direction, up)), 0.05);
  let metresPerPixel = surface * 2.0 / frame.screen.y;
  let foot = footOn(direction, up, metresPerPixel);
  let stir = seaStir();
  let skin = seaSkinOnBall(origin, direction * surface, up, foot, stir, frame.camera.w);
  let rings = rippleWave(p, up, vec3f(0.0));
  let slope = skin.slope + rings.slope;
  let n = turnedToEye(normalize(up - slope), -direction);
  let depthHere = (limit - surface) * downward;
  let shore = wetShare(SEA_WATER, depthHere);

  let east = eastOf(up);
  let bend = vec2f(dot(slope, east), dot(slope, cross(up, east))) * REFRACTION_PIXELS * min(depthHere * 2.0, 1.0) * frame.screen.y / (720.0 * max(surface * 0.25, 1.0));
  let bentPixel = clamp(pixel + vec2i(bend), vec2i(0), vec2i(frame.screen.xy) - vec2i(1));
  let bentDepth = textureLoad(sceneDepth, bentPixel, 0);
  let bentNdc = vec2f((f32(bentPixel.x) + 0.5) / frame.screen.x * 2.0 - 1.0, 1.0 - (f32(bentPixel.y) + 0.5) / frame.screen.y * 2.0);
  let bentLimit = length(unproject(bentNdc, bentDepth) - origin);
  let submerged = bentDepth > 0.0 && bentLimit > surface;
  let seabed = select(straight, textureLoad(sceneColor, bentPixel, 0).rgb, submerged);
  let column = select(limit, bentLimit, submerged) - surface;
  let floorPoint = origin + direction * (surface + column);

  let sunLight = sunLightAt(p, sun, frame.sun.w);
  let daylight = sunLight * max(dot(up, sun), 0.0) + skyAmbient(up, sun);
  let depth = column * downward;
  let focus = max(1.0 + clamp(rings.crest, -1.0, 1.5) * CREST_FOCUS, 0.0);
  let crestGlow = SEA_WATER.shallow * sunLight * shinesThrough(dot(direction, sun), 3.0) * smoothstep(0.0, 0.08, skin.high) * smoothstep(0.1, 0.6, depth) * CREST_GLOW;
  let fresnel = mirrorShare(SEA_WATER, depth, max(dot(-direction, n), 0.0), skin.rough);
  let mirrored = reflect(direction, n);
  let lifted = normalize(mirrored + up * (max(0.02 - dot(mirrored, up), 0.0) + 0.5 * sqrt(skin.rough)));
  let glint = sunOnWater(n, -direction, sun, skin.rough) * sunLight * sunPastClouds(p);
  let reflection = reflectedScene(p, lifted, sun) + glint + mirroredGlow(p, lifted);

  var foams = smoothstep(WHITECAPS.x, WHITECAPS.y, skin.froth) * smoothstep(WHITECAPS.z, WHITECAPS.w, stir.wind) * smoothstep(0.3, 1.2, depth);
  foams = max(foams, rings.foam);
  if (rings.crest > 0.0) {
    let breakup = gradientNoise3(p * 0.9 + vec3f(frame.camera.w * 0.2), 91u) * 0.5 + 0.5;
    foams = max(foams, smoothstep(0.75, 1.5, rings.crest * (0.5 + breakup)) * 0.6);
  }
  let broken = foams;
  if (depthHere < FOAM_DEPTH) {
    let surf = swashOver(depthHere / BEACH_SLOPE - SWASH_REACH, dot(p, vec3f(0.577)), BEACH_SLOPE, frame.camera.w);
    let foam = surf.foam * surf.covers * smoothstep(FOAM_DEPTH, FOAM_DEPTH * 0.6, depthHere) * bedFlatness(pixel, up);
    foams = max(foams, foam * 0.85);
  }
  var murk = murkOf(smoothstep(MURKY_WIND.x, MURKY_WIND.y, stir.wind) + foams * 0.5, depth);
  if (murk > 0.01) {
    murk *= 0.55 + gradientNoise3(p / ${f(MURK.drifts.metres)} + vec3f(frame.camera.w * ${f(MURK.drifts.perSecond)}), 97u);
  }
  let body = throughWater(clouded(SEA_WATER, murk), seabed * mix(1.0, netOnBed(floorPoint, up, depth, metresPerPixel, sun), (1.0 - foams) * (1.0 - murk)) * focus, column, depth, daylight * focus) + crestGlow;
  let froth = frothOnBall(origin, direction * surface, up, foams, foot, frame.camera.w);
  let domed = clamp(1.0 + 0.6 * (dot(normalize(up - slope - froth.slope), sun) - dot(up, sun)), 0.5, 1.5);
  let water = mix(mix(body, reflection, fresnel), daylight * 0.85 * froth.tone * domed, froth.covers);
  return mix(straight, water, shore) + seaAlight(pixel, p, up, direction, rings, broken, depthHere, metresPerPixel);
}

${SALT_BED_WGSL}
fn isVoid(pixel: vec2i) -> bool {
  let inside = clamp(pixel, vec2i(0), vec2i(frame.screen.xy) - vec2i(1));
  return textureLoad(sceneColor, inside, 0).a < VOID_MARK_BELOW && textureLoad(sceneDepth, inside, 0) > 0.0;
}

fn beingMark(pixel: vec2i) -> f32 {
  return select(1.0, textureLoad(sceneColor, pixel, 0).a, isVoid(pixel));
}

${UNDERWATER_WGSL}
${nightWgsl(plan.recipe.night)}
${EMBER_DUSK_WGSL}
fn underClouds() -> f32 {
  return 1.0 - smoothstep(PLANET_RADIUS + ${layerOf(plan).bottom}.0, PLANET_RADIUS + ${layerOf(plan).top}.0, length(frame.camera.xyz));
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(clip.xy);
  let size = frame.screen.xy;
  let ndc = vec2f(clip.x / size.x * 2.0 - 1.0, 1.0 - clip.y / size.y * 2.0);
  let origin = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - origin);
  let depth = textureLoad(sceneDepth, pixel, 0);
  let sun = frame.sun.xyz;
  let lens = origin + direction * lensMetres(origin, direction);
  let inWater = isUnderSea(lens);

  var color = vec3f(0.0);
  var faint = vec3f(0.0);
  var limit = ${SKY.farthest.toFixed(1)};
  if (depth > 0.0) {
    color = textureLoad(sceneColor, pixel, 0).rgb;
    limit = min(length(unproject(ndc, depth) - origin), ${SKY.farthest.toFixed(1)});
    color = shadedByNeighbours(color, pixel, limit);
  } else {
    let planetHit = raySphere(origin + direction * entryMetres(origin, direction), direction, PLANET_RADIUS);
    let blocked = planetHit.x > 0.0 && planetHit.x < 1e8;
    if (!blocked && !inWater) {
      color = auroraSeen(pixel);
      if (frame.rush.w <= 0.0) {
        let shownSun = sunShown(1.0 - textureLoad(spaceLayer, pixel, 0).a, skyAt(pixel, limit).pastClouds);
        let far = farthestLight(origin, direction, sun, pixelSpread(origin), shownSun);
        color += far.light + nightHeaven(direction);
        faint = far.faint;
      }
    }
  }
  if (inWater) {
    if (isVoid(pixel)) {
      return vec4f(vec3f(0.0), beingMark(pixel));
    }
    color = shadeFromBelow(pixel, lens, direction, color, limit - lensMetres(origin, direction), sun);
    return vec4f(color * waterline(lens), 1.0);
  }
  let isDry = depth > 0.0 && textureLoad(sceneColor, pixel, 0).a > DRY_MARK_ABOVE;
  let surface = select(seaLimit(origin, direction, limit), ${SKY.farthest.toFixed(1)}, isDry);
  let submerged = surface < limit;
  let surfaceSeen = color;
  var surfaceWater = color;
  if (submerged) {
    let afloat = origin + direction * surface;
    let salt = saltOn(normalize(afloat));
    if (salt < 1.0) {
      surfaceWater = shadeWater(pixel, afloat, direction, color, limit, surface, sun);
    }
    if (salt > 0.0) {
      surfaceWater = mix(surfaceWater, saltUnderFilm(afloat, direction, color, limit - surface, sun), salt);
    }
    color = surfaceWater;
    limit = surface;
  }
  if (!submerged && isVoid(pixel)) {
    return vec4f(vec3f(0.0), beingMark(pixel));
  }
  var sky = skyAt(pixel, limit);
  let swimmer = textureLoad(spaceLayer, pixel, 0);
  if (depth <= 0.0 && !submerged) {
    sky.light *= ${airBeforeHeavensWgsl(plan, 'airInItsShade(swimmer.a, direction, sun)')};
  }
  let behindAir = swimmer * underClouds();
  color = color * (1.0 - behindAir.a) + behindAir.rgb;
  faint *= 1.0 - swimmer.a;
  if (depth <= 0.0) {
    color += faint * (1.0 - smoothstep(0.01, 0.12, dot(sky.light, vec3f(0.2126, 0.7152, 0.0722))));
  }
  color = color * sky.transmittance + sky.light + glowAt(vec2f(clip.xy) / size) * select(1.0, GLOW_UNDER_WATER, surface < ${SKY.farthest.toFixed(1)} && limit == surface);
  let beforeAir = swimmer - behindAir;
  color = color * (1.0 - beforeAir.a) + beforeAir.rgb;
  color = atMidnight(color, direction, limit, depth <= 0.0 && !submerged);
  color = atEmberDusk(color, surfaceSeen, direction, limit, depth <= 0.0 && !submerged, submerged);
  return vec4f(color * select(waterline(lens), 1.0, isMirrored()), beingMark(pixel));
}
`;
}
