import { growthLightWgsl, MATERIALS, MATERIALS_WGSL, materialWgsl, THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { IN_PICTURE_WGSL } from './in-picture.wgsl.ts';
import { BROKEN_GROUND_WGSL } from '../../world/broken-colour.ts';
import { GROUND_COLOURS, groundColour } from '../../world/ground-colours.ts';
import { GROUND_PALETTE_WGSL } from '../../world/ground-palette.ts';
import { FLORA_BIOMES, type FloraBiome } from '../../world/palettes.ts';
import { cubeSphereOf } from '../../world/cube-sphere.ts';
import { isTiled } from '../../world/ground-tiles.ts';
import { hasSand, isStillOpenWgsl, mostOfWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { GIANT_PRINT } from '../../world/giant-print.ts';
import { GARDENS } from '../../world/garden-sites.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { SILK_WGSL } from '../../world/silk.ts';
import { SAND_WGSL } from '../../world/sand.wgsl.ts';
import { SAND_RIPPLE } from '../../world/sand-params.ts';
import { farSwardWgsl } from './far-sward.wgsl.ts';
import { smoothedWgsl } from './sward-smooths.wgsl.ts';
import { turfWornWgsl } from './turf-ground.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { WILD_TURF_WGSL } from '../../world/wild-turf.ts';
import { groundLayersWgsl, PACKED } from './ground-layers.wgsl.ts';
import { HARD_GROUND, HARD_GROUND_WGSL } from './hard-ground.wgsl.ts';
import { landPlaceWgsl } from '../../world/land-place.ts';
import { GROUND_GRAIN_WGSL } from './ground-grain.wgsl.ts';
import { groundFinishedWgsl, GROUND_IMPRESSION_WGSL, GROUND_SUNNED_WGSL, TURF_SHADED_WGSL, TURF_WARMTH_WGSL } from './ground-lit.wgsl.ts';
import { cliffRockWgsl } from '../../world/cliff-rock.ts';
import { materialBordersWgsl } from '../../world/material-borders.ts';
import { groundMapWgsl, TREAD } from './ground-map.wgsl.ts';
import { hasFringe, offDryWgsl } from '../../world/salt-fringe.ts';
import { SALT_SHADE_WGSL, saltCrustWgsl } from './salt-crust.wgsl.ts';
import { SALT_GROUND_WGSL, SALT_MARK_WGSL } from './salt-ground.wgsl.ts';
import { mossedRockWgsl, wetSheenWgsl } from './mossed-rock.wgsl.ts';
import { reliefKitWgsl, reliefTiltsWgsl, reliefWgsl } from './stone-relief.wgsl.ts';
import { stripedEarthWgsl } from './striped-earth.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { LONG_SHADOWS, terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { skyLeftWgsl } from './tree-shade.wgsl.ts';

const R = SAND_RIPPLE;

const FRINGE_GRAIN_WGSL = `
fn grainAt(p: vec3f) -> f32 {
  return clamp(0.5 + 0.62 * gradientNoise3(p * 5.0, SEED + 350u), 0.0, 1.0);
}
`;

const DUNE_LAID_WGSL = `  let sandy = sand + in.wild.x * opened;
  if (sandy > 0.01) {
    let dune = duneAt(lying, n, sun);
    sandTone = dune.paint * dune.lit;
    n = normalize(mix(n, dune.n, sandy));
  }
`;

const BY_SALT_WGSL = '  let shoreOfSalt = saltShoreAt(up);\n  let bySalt = vec3f(shoreOfSalt, saltFromInland(shoreOfSalt.x));\n';
const STONE_OFF_SALT = `rock * ${offDryWgsl('bySalt.x')}`;

const fringeShownWgsl = `  let spot = saltPlace(up);
  let fringe = fringeGroundAt(spot, bySalt.xy, vec2f(dot(overX, SALT_AHEAD), dot(overX, SALT_ASIDE)), vec2f(dot(overY, SALT_AHEAD), dot(overY, SALT_ASIDE)), viewDistance, sun);
  n = normalize(n - (SALT_AHEAD * fringe.slope.x + SALT_ASIDE * fringe.slope.y) * fringe.share);
  shadow *= mix(1.0, fringe.shade, fringe.share);
`;

const POCKETS_OF_ROCK = 0.5;

const biomeIndex = (biome: FloraBiome): number => FLORA_BIOMES.indexOf(biome);

const GROUND_GLEAMS_WGSL = `
  let stoneGleam = rock * gleamOf(${materialWgsl(MATERIALS.bareRock)}, n, view, sun);
  let snowGleam = snow * gleamOf(${materialWgsl(MATERIALS.freshSnow)}, n, view, sun);
  let glaze = rock * glazed(${materialWgsl(MATERIALS.bareRock)}, n, view) + snow * glazed(${materialWgsl(MATERIALS.freshSnow)}, n, view);
  color += (sunLight * shadow * (stoneGleam + snowGleam) + skyAmbient(reflect(-view, n), sun) * hollow * glaze) * (1.0 - tended.a) * (1.0 - onCrust);
`;

export function terrainWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${plan.recipe.materials ? MATERIALS_WGSL : ''}
${SAND_WGSL}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${biomeWgsl(plan)}
${broadNormalWgsl(plan.recipe)}
${gardenWgsl(plan.recipe)}
${GROUND_PALETTE_WGSL}
${groundMapWgsl(plan)}
${materialBordersWgsl(plan.recipe.borders)}${cliffRockWgsl(plan.recipe.cliffs)}${reliefKitWgsl(plan.recipe)}
${WILD_TURF_WGSL}
${SILK_WGSL}
${THROUGH_LIGHT_WGSL}
${farSwardWgsl(plan.recipe.meadow.blades)}
${turfWornWgsl(plan.recipe.meadow)}
${growthLightWgsl(plan.recipe.meadow.grows)}

const SAND = ${vec3(GROUND_COLOURS.sand)};
const SAND_SHADOW = vec3f(0.42, 0.34, 0.42);
const ROCK = ${vec3(GROUND_COLOURS.rock)};
const ROCK_DARK = vec3f(0.36, 0.23, 0.18);
const SNOW = ${vec3(GROUND_COLOURS.snow)};
${TURF_WARMTH_WGSL}
const EARTH = ${vec3(groundColour('grass', plan.recipe.pathEarth))};
const SNOW_SHADOW = vec3f(0.2, 0.28, 0.48);
const SNOW_SCOURED = vec3f(0.1, 0.15, 0.27);
const SNOW_LOOSENESS = 0.8;
const SNOW_SPARKLE = 1.6;
const SCREE = ${vec3(GROUND_COLOURS.gravel)};
const WET_SAND = vec3f(0.55, 0.43, 0.32);
const QUAD_WIDTH = ${cubeSphereOf(plan.recipe.shape).meanQuadWidth().toFixed(4)};
const SKIRT_DEPTH = ${plan.recipe.shape.skirtDepth.toFixed(2)};

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) weights: vec4f,
  @location(3) climate: vec4f,
  @location(4) wild: vec3f,
  @location(5) sierra: f32,
  @location(6) pressed: vec4f,
  @location(7) pressLit: f32,
  @location(8) fromLens: vec3f,
}

const DETAIL_REACH = 70.0;
const SHADOW_REACH = 500.0;

fn gridPoint(chunk: u32, i: i32, j: i32) -> vec3f {
  return gridDirection(chunk, f32(i), f32(j)) * (PLANET_RADIUS + storedHeight(chunk, i, j));
}

fn wildOn(direction: vec3f, weights: vec4f, normal: vec3f, height: f32) -> vec3f {
  return wildTurfOn(direction, weights.x, weights.y, weights.w, 1.0 - dot(normal, direction), height);
}

fn turfed(weights: vec4f, wild: vec3f) -> vec4f {
  let kept = max(1.0 - dot(weights, vec4f(1.0)), 0.0);
  return weights + vec4f(kept - wild.z, -wild.y, wildShare(wild), -wild.x);
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32, @builtin(instance_index) chunk: u32) -> VertexOut {
  let gridVertices = GRID_SIDE * GRID_SIDE;
  let skirt = vertex >= gridVertices;
  let id = select(vertex, vertex - gridVertices, skirt);
  let i = i32(id % GRID_SIDE);
  let j = i32(id / GRID_SIDE);
  let across = gridPoint(chunk, i + 1, j) - gridPoint(chunk, i - 1, j);
  let along = gridPoint(chunk, i, j + 1) - gridPoint(chunk, i, j - 1);
  let normal = normalize(cross(along, across));
  let direction = gridDirection(chunk, f32(i), f32(j));
  let radius = PLANET_RADIUS + storedHeight(chunk, i, j) - select(0.0, ${isTiled(plan.recipe.shape) ? 'SKIRT_DEPTH * tileOf(chunk).w' : 'SKIRT_DEPTH'}, skirt);
  let world = direction * radius;
  let slot = (chunk * HEIGHTS_PER_CHUNK + u32(j + 1) * HEIGHT_SIDE + u32(i + 1)) * 2u;
  let weights = unpack4x8unorm(surface[slot]);
  let wild = wildOn(direction, weights, normal, storedHeight(chunk, i, j));
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal, turfed(weights, wild), unpack4x8unorm(surface[slot + 1u]), wild, stripedShare(direction), vec4f(0.0), 1.0, world - frame.camera.xyz);
}

${IN_PICTURE_WGSL}
const PATCH_SIDE = ${GIANT_PRINT.gridSide}u;
const PATCH_SKIRT = ${GIANT_PRINT.skirt.toFixed(4)};
const PATCH_OWNS = 0.94;

fn surfaceAt(place: GridPlace, word: u32) -> vec4f {
  let slot = (place.chunk * HEIGHTS_PER_CHUNK + u32(place.cell.y + 1) * HEIGHT_SIDE + u32(place.cell.x + 1)) * 2u + word;
  let top = mix(unpack4x8unorm(surface[slot]), unpack4x8unorm(surface[slot + 2u]), place.share.x);
  let below = slot + HEIGHT_SIDE * 2u;
  let bottom = mix(unpack4x8unorm(surface[below]), unpack4x8unorm(surface[below + 2u]), place.share.x);
  return mix(top, bottom, place.share.y);
}

@vertex
fn printVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> VertexOut {
  if (!inPicture(giantPrints.each[index].place.xyz, giantPrints.each[index].look.y * PRINT_REACH * 1.5)) {
    return VertexOut();
  }
  let corner = vec2u(vertex % (PATCH_SIDE + 1u), vertex / (PATCH_SIDE + 1u));
  let square = vec2f(corner) / f32(PATCH_SIDE) * 2.0 - 1.0;
  let ring = max(abs(square.x), abs(square.y));
  let round = square * ring / max(length(square), 1e-5);
  let print = giantPrints.each[index];
  let up = normalize(print.place.xyz);
  let forward = print.forward.xyz;
  let right = cross(forward, up);
  let size = print.look.y;
  let at = round * PRINT_REACH - vec2f(0.0, PRINT_CENTRE_BEHIND);
  let direction = normalize(print.place.xyz + (right * at.x + forward * at.y) * size);
  let span = 0.5 * QUAD_WIDTH / PLANET_RADIUS;
  let east = normalize(direction + right * span);
  let west = normalize(direction - right * span);
  let north = normalize(direction + forward * span);
  let south = normalize(direction - forward * span);
  let across = east * (PLANET_RADIUS + terrainHeight(east)) - west * (PLANET_RADIUS + terrainHeight(west));
  let along = north * (PLANET_RADIUS + terrainHeight(north)) - south * (PLANET_RADIUS + terrainHeight(south));
  let ground = direction * (PLANET_RADIUS + terrainHeight(direction));
  let edge = select(0.0, PATCH_SKIRT * size, ring > 0.999);
  let world = ground + direction * (giantPress(ground) - edge);
  let place = gridPlace(direction);
  let weights = surfaceAt(place, 0u);
  let coarse = pressField(world, direction);
  let normal = normalize(cross(across, along));
  let wild = wildOn(direction, weights, normal, terrainHeight(direction));
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal, turfed(weights, wild), surfaceAt(place, 1u), wild, stripedShare(direction), vec4f(coarse.slope, coarse.depth), pressSelfShadow(world, direction, frame.sun.xyz, coarse.depth), world - frame.camera.xyz);
}

fn randomUnit(cell: vec3i, salt: u32) -> vec3f {
  let h = hash3(cell, SEED + salt);
  let a = f32(h & 0x3ffu) / 1023.0 * 2.0 * PI;
  let z = f32((h >> 10u) & 0x3ffu) / 1023.0 * 2.0 - 1.0;
  let s = sqrt(1.0 - z * z);
  return vec3f(s * cos(a), s * sin(a), z);
}

struct Frame3 {
  up: vec3f,
  wind: vec3f,
  side: vec3f,
}

fn tangentFrame(up: vec3f) -> Frame3 {
  var wind = WIND - up * dot(WIND, up);
  if (dot(wind, wind) < 1e-4) {
    wind = cross(up, vec3f(0.0, 0.0, 1.0));
  }
  wind = normalize(wind);
  return Frame3(up, wind, cross(up, wind));
}

fn ripple(phase: f32) -> f32 {
  return cos(phase) + 0.4 * cos(2.0 * phase + 0.7);
}

struct PrintField {
  depth: f32,
  slope: vec3f,
}

fn sandHeight(cell: vec2f) -> f32 {
  return textureSampleLevel(sandBed, sandSampler, cell / f32(SAND_SIZE), 0.0).r;
}

const SAND_RELIEF_REACH = 30.0;
const RIPPLE_SHALLOW_PHASE = ${R.shallowPhasePerMetre.toFixed(3)};
const RIPPLE_STEEP_PHASE = ${R.steepPhasePerMetre.toFixed(3)};
const RIPPLE_STRENGTH = ${R.strength.toFixed(3)};
const RIPPLE_BEND = ${R.bendAmplitude.toFixed(3)};
const RIPPLE_BEND_FREQUENCY = ${R.bendFrequency.toFixed(3)};
const RIPPLE_FINE_BEND = ${R.fineBendAmplitude.toFixed(3)};
const RIPPLE_FINE_BEND_FREQUENCY = ${R.fineBendFrequency.toFixed(3)};
const RIPPLE_STEEP_BEND = ${R.steepBendShare.toFixed(3)};
const FACETS_SINK_BEYOND: f32 = ${isTiled(plan.recipe.shape) ? '0.0' : '40.0'};
const RIPPLE_STEEP_START = ${R.steepStart.toFixed(3)};
const RIPPLE_STEEP_END = ${R.steepEnd.toFixed(3)};
const RIPPLE_STEEP_DOWNHILL = ${R.steepDownhillShare.toFixed(3)};
const RIPPLE_ERASED_AT = ${R.erasedAtDepth.toFixed(4)};
const SAND_SHADE_TAPS = 5;
const SAND_SHADE_REACH = 0.22;

fn sandWindowFade(cell: vec3f) -> f32 {
  let edge = max(abs(cell.x - frame.sand.x), abs(cell.y - frame.sand.y));
  let reach = f32(SAND_HALF) - 2.0;
  if (cell.z != frame.sand.z || edge > reach) {
    return 0.0;
  }
  return 1.0 - smoothstep(reach * 0.75, reach, edge);
}

fn sandDepthAt(p: vec3f) -> f32 {
  let cell = sandCellOn(i32(frame.sand.z), normalize(p));
  return sandHeight(cell.xy) * sandWindowFade(cell);
}

fn sunkenPoint(p: vec3f, up: vec3f, ray: vec3f) -> vec3f {
  let steepness = max(-dot(ray, up), 0.3);
  let along = (ray - up * dot(ray, up)) / steepness;
  let first = p - along * sandDepthAt(p);
  return p - along * sandDepthAt(first);
}

fn sandSelfShadow(p: vec3f, up: vec3f, sun: vec3f) -> f32 {
  let climb = max(dot(sun, up), 0.02);
  let toward = (sun - up * dot(sun, up)) / max(length(sun - up * dot(sun, up)), 1e-4);
  let here = sandDepthAt(p);
  var lit = 1.0;
  for (var tap = 1; tap <= SAND_SHADE_TAPS; tap++) {
    let reach = SAND_SHADE_REACH * f32(tap) / f32(SAND_SHADE_TAPS);
    let ray = here + reach * climb / sqrt(max(1.0 - climb * climb, 1e-4));
    lit = min(lit, 1.0 - smoothstep(0.0, 0.012, sandDepthAt(p + toward * reach) - ray));
  }
  return lit;
}

fn sandField(p: vec3f) -> PrintField {
  let cell = sandCellOn(i32(frame.sand.z), normalize(p));
  let fade = sandWindowFade(cell);
  if (fade <= 0.0) {
    return PrintField(0.0, vec3f(0.0));
  }
  let face = i32(cell.z);
  let here = sandDirection(face, cell.xy);
  let east = (sandDirection(face, cell.xy + vec2f(1.0, 0.0)) - here) * length(p);
  let north = (sandDirection(face, cell.xy + vec2f(0.0, 1.0)) - here) * length(p);
  let rise = vec2f(
    sandHeight(cell.xy + vec2f(1.0, 0.0)) - sandHeight(cell.xy - vec2f(1.0, 0.0)),
    sandHeight(cell.xy + vec2f(0.0, 1.0)) - sandHeight(cell.xy - vec2f(0.0, 1.0)),
  ) * 0.5;
  let slope = east * rise.x / dot(east, east) + north * rise.y / dot(north, north);
  return PrintField(sandHeight(cell.xy) * fade, slope * fade);
}

const TORN_IS_DAMP = 0.4;

const PRESS_TAP = 0.12;
const PRESS_SHADE_TAPS = 6;
const TURF_ROUNDS = 0.65;
const TURF_LETS_LIGHT = 0.35;
const PRESS_SHADE_REACH = 4.0;
const PRESS_FINE_BELOW = 0.012;
const PRESS_COARSE_FROM = 0.016;

fn pressField(p: vec3f, up: vec3f) -> PrintField {
  let east = eastOf(up);
  let north = cross(up, east);
  let rise = vec2f(giantPress(p + east * PRESS_TAP) - giantPress(p - east * PRESS_TAP), giantPress(p + north * PRESS_TAP) - giantPress(p - north * PRESS_TAP)) / (2.0 * PRESS_TAP);
  return PrintField(giantPress(p), east * rise.x + north * rise.y);
}

fn pressSelfShadow(p: vec3f, up: vec3f, sun: vec3f, here: f32) -> f32 {
  let climb = max(dot(sun, up), 0.02);
  let toward = (sun - up * dot(sun, up)) / max(length(sun - up * dot(sun, up)), 1e-4);
  var lit = 1.0;
  for (var tap = 1; tap <= PRESS_SHADE_TAPS; tap++) {
    let reach = PRESS_SHADE_REACH * pow(max(f32(tap) / f32(PRESS_SHADE_TAPS), 0.0), 1.5);
    let ray = here + reach * climb / sqrt(max(1.0 - climb * climb, 1e-4));
    lit = min(lit, 1.0 - smoothstep(-0.02, 0.12, giantPress(p + toward * reach) - ray));
  }
  return lit;
}

${stripedEarthWgsl(plan.recipe)}
${hasFringe(plan.recipe) ? `${SALT_SHADE_WGSL}${FRINGE_GRAIN_WGSL}${SALT_GROUND_WGSL}${SALT_MARK_WGSL}` : saltCrustWgsl(plan.recipe)}
${GROUND_GRAIN_WGSL}
${landPlaceWgsl(plan)}
${groundLayersWgsl({ measures: false })}${HARD_GROUND_WGSL}
${BROKEN_GROUND_WGSL}
${GROUND_IMPRESSION_WGSL}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  return groundLook(in, false, insideGiantPrint(in.world, PATCH_OWNS));
}

@fragment
fn printFragment(in: VertexOut) -> @location(0) vec4f {
  return groundLook(in, true, false);
}

fn groundLook(in: VertexOut, trodden: bool, isPrintedOver: bool) -> vec4f {
  let p = in.world;
  let overX = dpdx(p);
  let overY = dpdy(p);
  let lying = groundSpot(in.fromLens, dpdx(in.fromLens), dpdy(in.fromLens));
  let metresPerPixel = min(length(overX), length(overY));
  let farField = smoothstep(QUAD_WIDTH / 4.0, QUAD_WIDTH / 1.5, length(fwidth(p)));
  let up = normalize(p);
  let rock = in.weights.x;
${hasFringe(plan.recipe) ? BY_SALT_WGSL : ''}  let salt = ${hasFringe(plan.recipe) ? 'bySalt.z' : mostOfWgsl(plan.recipe.cover.salt, 'up')};
  let stony = ${hasFringe(plan.recipe) ? STONE_OFF_SALT : 'rock * (1.0 - salt)'};
${reliefWgsl(plan.recipe)}  if (isPrintedOver || cutAway(p) || openedAt(p)${isStillOpenWgsl(plan, 'p', 'frame.camera.xyz')}) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let toCamera = frame.camera.xyz - p;
  let viewDistance = length(toCamera);
  let view = toCamera / viewDistance;
  let sun = frame.sun.xyz;
  let geometric = normalize(in.normal);
  let tf = tangentFrame(up);
  let steepness = 1.0 - dot(geometric, up);
  let height = length(p) - PLANET_RADIUS;
  let biome = Biome(in.weights.x, in.weights.y, in.weights.z, in.weights.w, in.climate.x, in.climate.y, in.climate.z, 0.0);
  let snow = biome.snow;
  let meadow = biome.meadow;
  let sand = biome.sand;
  let powder = sand + snow * SNOW_LOOSENESS;
  let soft = 1.0 - rock * (1.0 - biome.scree);
  let detailed = viewDistance < DETAIL_REACH;

  let filterFade = (1.0 - smoothstep(4.0, 70.0, viewDistance)) * (1.0 - farField);
  var downhill = tf.wind;
  let tangentSlope = geometric - up * dot(geometric, up);
  if (length(tangentSlope) > 1e-3) {
    downhill = normalize(tangentSlope);
  }
  var prints = PrintField(0.0, vec3f(0.0));
  var sandLit = 1.0;
  if (soft > 0.01 && viewDistance < SAND_RELIEF_REACH) {
    let sunken = sunkenPoint(p, up, -toCamera / viewDistance);
    prints = sandField(sunken);
    sandLit = mix(1.0, sandSelfShadow(sunken, up, sun), soft);
  }
  let steep = smoothstep(RIPPLE_STEEP_START, RIPPLE_STEEP_END, steepness);
  let steepDir = normalize(mix(tf.side, downhill, RIPPLE_STEEP_DOWNHILL));
  var rippleSlope = vec3f(0.0);
  if (detailed && sand > 0.01) {
    let bend = RIPPLE_BEND * gradientNoise3(p * RIPPLE_BEND_FREQUENCY, SEED + 9u) + RIPPLE_FINE_BEND * gradientNoise3(p * RIPPLE_FINE_BEND_FREQUENCY, SEED + 10u);
    let drifted = dot(p, tf.wind) - frame.sand.w;
    let shallow = ripple(drifted * RIPPLE_SHALLOW_PHASE + bend) * tf.wind;
    let steepRipple = ripple(dot(p, steepDir) * RIPPLE_STEEP_PHASE + bend * RIPPLE_STEEP_BEND) * steepDir;
    let undisturbed = 1.0 - smoothstep(0.0, RIPPLE_ERASED_AT, abs(prints.depth));
    rippleSlope = mix(shallow, steepRipple, steep) * RIPPLE_STRENGTH * filterFade * sand * undisturbed;
  }
  var press = PrintField(0.0, vec3f(0.0));
  var churned = 0.0;
  if (trodden) {
    let fine = 1.0 - smoothstep(PRESS_FINE_BELOW, PRESS_COARSE_FROM, metresPerPixel);
    var pressLit = in.pressLit;
    press = PrintField(in.pressed.w, in.pressed.xyz);
    if (fine > 0.0) {
      let exact = pressField(p, up);
      press = PrintField(mix(press.depth, exact.depth, fine), mix(press.slope, exact.slope, fine));
      pressLit = mix(pressLit, pressSelfShadow(p, up, sun, exact.depth), fine);
    }
    sandLit *= mix(pressLit, 1.0, TURF_LETS_LIGHT * meadow);
    churned = churnedAt(p);
  }
  let unpressed = p - up * press.depth;
${plan.recipe.cliffs ? '' : `  var strata = 0.0;
  let bedsSeen = stony * (1.0 - in.sierra) * stillSeen(${f(HARD_GROUND.beds)}, max(length(overX), length(overY)));
  if (bedsSeen > 0.0) {
    strata = bedsSeen * ripple(length(p) * 9.0 + 2.0 * gradientNoise3(p * 0.3, SEED + 11u));
  }
`}  var n = normalize(geometric - rippleSlope);
  n = normalize(n - prints.slope * soft - press.slope * (1.0 - TURF_ROUNDS * meadow));
${reliefTiltsWgsl(plan.recipe)}  let crownsLeave = 1.0${skyLeftWgsl(plan.recipe, 'p')};
  let hollow = clamp(1.0 + prints.depth * 9.0 * soft, 0.55, 1.12) * clamp(1.0 + press.depth * 0.5, 0.55, 1.12) * crownsLeave;
  let grown = untrodden(up, pathMetresAt(up, select(${f(TREAD.trailsSeen[1])}, viewDistance, meadow > 0.01))) * (1.0 - churned);
  let gardenCode = gardenAt(up * PLANET_RADIUS).x;
  let tended = gardenTint(gardenCode);
  let wildness = wildShare(in.wild);
  let bedded = select(0.0, tended.a, gardenCode == GARDEN_BED);
  let sward = swardShown(viewDistance) * step(0.01, meadow);
  let grassy = grassyFloor(grown);
  let opened = (1.0 - sward * grassy) * (1.0 - tended.a);
  let bareEarth = max(meadow - in.wild.x - in.wild.y, 0.0) * opened;
  let earthen = max(max(bareEarth, bedded), churned);
  let salty = max(salt, rock - stony);
  let snowy = (snow + in.wild.y * opened) * (1.0 - salt);
  let weathers = stillSeen(${f(HARD_GROUND.weathers)}, metresPerPixel) * step(0.01, max(max(stony, snowy), salty));
  var land = PLACELESS;
  if (max(earthen - 0.01, weathers) > 0.0) {
    land = landPlace(p, geometric, biome);
  }
  var earthTone = vec3f(1.0);
  var earthLit = 1.0;
  var earthShines = 0.0;
  if (earthen > 0.01) {
    let packed = mix(mix(${f(PACKED.path)}, ${f(PACKED.bed)}, bedded), ${f(PACKED.torn)}, churned);
    var own = PLACELESS;
    own.damp = TORN_IS_DAMP * churned;
    own.shaded = 1.0 - crownsLeave;
    let place = handedDown(land, own);
    let trodBare = max(max(1.0 - grassy, bedded), churned);
    var earth = EarthLook(vec3f(1.0), n, 1.0, 0.0);
    if (trodBare < 1.0) {
      earth = rootedAt(lying, n, view, sun, place);
    }
    if (trodBare > 0.0) {
      earth = looksMixed(earth, earthAt(lying, n, view, sun, place, packed), trodBare);
    }
    earthLit = mix(1.0, earth.lit, earthen);
    earthShines = earth.shines * earthen;
    earthTone = earth.paint;
    n = normalize(mix(n, earth.n, earthen));
  }
  var stoneTone = vec3f(1.0);
  var snowTone = vec3f(1.0);
  var saltTone = vec3f(1.0);
  var layered = vec3f(0.0);
  if (max(max(stony, snowy), salty) > 0.01 && stillSeen(${f(HARD_GROUND.widest)}, metresPerPixel) > 0.0) {
    let weather = Weather(weathers * land.damp, weathers * land.aged, weathers * land.cold);
    if (stony > 0.01) {
      let stone = rockGroundAt(lying, n, view, sun, weather, biome.scree);
      stoneTone = stone.paint;
      earthLit *= mix(1.0, stone.lit, stony);
      layered += (stone.n - n) * stony;
    }
    if (snowy > 0.01) {
      let fallen = snowGroundAt(lying, n, view, sun, weather);
      snowTone = fallen.paint;
      earthLit *= mix(1.0, fallen.lit, snowy);
      layered += (fallen.n - n) * snowy;
    }
    if (salty > 0.01) {
      let dried = saltGroundAt(lying, n, view, sun, weather);
      saltTone = dried.paint;
      earthLit *= mix(1.0, dried.lit, salty);
      layered += (dried.n - n) * salty;
    }
  }
  let smoothNormal = n;
  var sandTone = vec3f(1.0);
${hasSand(plan.recipe) ? DUNE_LAID_WGSL : ''}
  let grainStrength = 0.08 * (1.0 - smoothstep(1.0, 9.0, viewDistance));
  if (grainStrength > 0.0) {
    let grainNormal = grainNormalAt(p, metresPerPixel);
    n = normalize(n + (grainNormal - n * dot(grainNormal, n)) * grainStrength);
  }

  var shadow = 1.0;
  let facing = smoothstep(-0.15, 0.25, dot(geometric, sun));
  if (dot(geometric, sun) <= -0.1) {
    shadow = 0.0;
  } else if (viewDistance < SHADOW_REACH) {
    let sunk = select(0.0, max(PLANET_RADIUS + terrainHeight(up) - length(p), 0.0), viewDistance > FACETS_SINK_BEYOND);
    shadow = sunVisibility(unpressed + up * sunk + geometric * 0.05, sun, shadowSteps(viewDistance));
  } else {
    shadow = facing;
  }
  shadow = mix(shadow, facing, smoothstep(SHADOW_REACH * ${LONG_SHADOWS.keepsOver}, SHADOW_REACH, viewDistance)) * sandLit;
${hasFringe(plan.recipe) ? fringeShownWgsl : ''}${GROUND_SUNNED_WGSL}  n = normalize(n + layered);
  let tone = in.climate.w;
  var rockColor = mix(mix(ROCK_DARK, ROCK, clamp(tone${plan.recipe.cliffs ? '' : ' + 0.3 * strata'}, 0.0, 1.0)), SCREE * (0.85 + 0.3 * tone), biome.scree * 0.8);
${plan.recipe.cliffs ? `  if (stony > 0.01) {
    rockColor = cliffRock(p, up, dot(geometric, up), stoneStands, tone, ${plan.recipe.cover.shore ? 'bank.color' : 'rockColor'}, metresPerPixel);
  }
` : ''}${mossedRockWgsl(plan.recipe.cover)}
  let stripes = stripesOn(p, up, height, viewDistance, in.sierra);
  rockColor = mix(rockColor, mix(SIERRA_TREAD * (0.85 + 0.3 * tone), stripes.rgb, 0.25 + 0.75 * grown), stripes.a);
  rockColor *= stoneTone;
  var grassColor = MEADOW;
  var gusts = 0.0;
  if (meadow > 0.01) {
    let clumps = growthOn(p, growthShown(metresPerPixel), ${smoothedWgsl(plan.recipe.meadow, 'p')});
    grassColor = turfColor(p, biome, in.wild, meadow, stripes, clumps);
    grassColor *= mix(vec3f(1.0), scrubOn(steepness, clumps) * growthLight(clumps, up, sun), sward * clumps.afar);
    let worn = turfWorn(p, up * PLANET_RADIUS, up, tf.wind, metresPerPixel, sward);
    grassColor *= worn.tint;
    gusts = worn.gusts;
  }
  let sandColor = sandTone * mix(SAND * (0.92 + 0.16 * tone), WET_SAND, smoothstep(SEA_LEVEL + 0.4, SEA_LEVEL - 0.1, height));
  var snowColor = SNOW;
  if (detailed && snow + in.wild.y > 0.01) {
    let streak = gradientNoise3(vec3f(dot(p, tf.wind) * 0.22, dot(p, tf.side) * 1.5, height * 0.4), SEED + 31u);
    let scoured = smoothstep(-0.25, 0.45, streak) * (1.0 - smoothstep(0.5 * DETAIL_REACH, DETAIL_REACH, viewDistance));
    snowColor = mix(SNOW, SNOW_SCOURED, scoured);
  }
  snowColor *= snowTone;
  if (meadow > 0.01) {
    let earthly = mix(EARTH * (0.8 + 0.4 * tone), rockColor, ${f(POCKETS_OF_ROCK)} * in.wild.z / meadow) * earthTone;
    let ground = (earthly * max(meadow - in.wild.x - in.wild.y, 0.0) + sandColor * in.wild.x + snowColor * in.wild.y) / meadow;
    var floor = ground;
    if (sward < 1.0 && grassy > 0.0) {
      let sandyShare = in.wild.x / meadow;
      let low = ${hasSand(plan.recipe) ? 'mix(1.0 - 2.0 * earthTone.g, driftOn(lying), sandyShare)' : '1.0 - 2.0 * earthTone.g'};
      floor = thatched(lying, ground, low, grassColor, sandyShare);
    }
    grassColor = mix(ground, mix(floor, grassColor, sward), grassy) * mix(turfShade(sward), turfShade(1.0), (in.wild.x + in.wild.y) / meadow);
  }
  let crust = ${hasFringe(plan.recipe) ? 'fringe.paint' : 'saltCrust(up, salt, metresPerPixel, tone)'} * saltTone;
  let onCrust = ${hasFringe(plan.recipe) ? 'fringe.share' : 'salt'};
  let blended = mix(mix((sandColor * sand + rockColor * rock + snowColor * snow) * mix(vec3f(1.0), earthTone, churned) + grassColor * meadow, tended.rgb * mix(vec3f(1.0), earthTone, bedded), tended.a), crust, onCrust);
  let bare = (1.0 - onCrust) * (1.0 - tended.a);
  let albedo = earthLit * bordered(blended, sand * bare, rock * bare, (meadow - wildness) * bare, snow * bare, ${hasFringe(plan.recipe) ? '0.0' : 'salt'}, (1.0 - grown) * meadow * bare);
  let states = dayStateShares(sun, up);
  let shaded = mix(ruledShadow(SAND_SHADOW, ${biomeIndex('sand')}u, states) * sand + ruledShadow(rockColor * 0.7, ${biomeIndex('rock')}u, states) * rock + ${TURF_SHADED_WGSL} * meadow + ruledShadow(SNOW_SHADOW, ${biomeIndex('snow')}u, states) * snow, crust * SALT_SHADE, onCrust);
${groundFinishedWgsl(plan)}${plan.recipe.materials ? GROUND_GLEAMS_WGSL : ''}
  if (sward > 0.0) {
    let swarded = sward * meadow * bare * grassy;
    color += swarded * (albedo * swardGleam(smoothNormal, view, sun, gusts) * sunLight * shadow + ambient * swardMoonlight(up, view, turfNight, gusts));
  }
  let fresnel = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 4.0);
  color += fresnel * 0.18 * (sunLight * 0.25 + skyAmbient(up, sun)) * powder;

  let halfway = normalize(sun + view);
  color += pow(clamp(dot(smoothNormal, halfway), 0.0, 1.0), 90.0) * 0.5 * sunLight * shadow * powder;

  let sparkles = (sand + snow * SNOW_SPARKLE) * (1.0 - smoothstep(2.0, 12.0, viewDistance));
  if (sparkles > 0.0) {
    color += glintAt(p, halfway, metresPerPixel) * sparkles * 2.0 * sunLight * shadow;
  }
  if (earthShines > 0.01) {
    let glance = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 5.0);
    color += earthShines * (glance * skyAmbient(normalize(reflect(-view, n) + up * 0.2), sun) + 0.05 * sunLight * shadow * earthLit * pow(clamp(dot(n, halfway), 0.0, 1.0), 40.0));
  }
${wetSheenWgsl(plan.recipe.cover)}  if (gardenCode == GARDEN_POND) {
    let pond = pondLook(p, up, tf.wind, tf.side, view, frame.camera.w);
    let mirrored = skyAmbient(reflect(-view, pond.normal), sun) * ${GARDENS.pondMirrors.toFixed(2)};
    let glint = pow(clamp(dot(pond.normal, halfway), 0.0, 1.0), ${GARDENS.pondGlintTightness.toFixed(1)}) * ${GARDENS.pondGlint.toFixed(2)} * sunLight * shadow;
    color = mix(color, mirrored, pond.mirror) + glint;
  }

  return vec4f(color, ${hasFringe(plan.recipe) ? 'saltMarked(fringe.relief)' : '1.0'});
}
`;
}
