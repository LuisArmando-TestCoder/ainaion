/** @central Draws the flakes of the falling snow, with more detail the more pixels a flake covers. Far away it is a soft dot; nearer it becomes a six-armed star; close to the eye it is a crystal of its own, with a plate, ridged arms, twigs and facets that glint in the sun. No two crystals are built alike. A flake falls the way flat things do in air: it lies almost level, rocks from side to side, slides toward the side it leans to, sinks fastest while it is tilted and turns slowly about itself; a small one rocks quicker than a large one. Every such motion has a speed of its own that never changes, so the clock may carry it. A flake is there only as far as the ground below it is cold enough for snow. At midnight it takes the palest ink of the place, like everything else. */
import { type PlanetPlan, reshapedWgsl } from '../../world/planet-recipe.ts';
import { SNOWFALL } from '../../world/snowfall.ts';
import { biomeWgsl } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const SNOWFALL_LOOK = {
  smallest: 0.013,
  largest: 0.034,
  leastAngle: 0.0017,
  thinning: 0.9,
  slides: 0.11,
  sinks: 0.03,
  rocksPerSecond: 0.62,
  rocks: 0.55,
  leans: 0.7,
  windRocks: 0.5,
  windFull: 12,
  turnsPerSecond: 0.16,
  neverEdgeOn: 0.22,
  hiddenNearEye: 0.3,
  clearOfEye: 0.75,
  fadesFrom: 0.68,
  white: [0.82, 0.88, 1],
  sunShare: 0.3,
  midnightLight: 1.1,
  softPixels: 2.5,
  starPixels: 5,
  crystalPixels: 9,
  finePixels: 18,
  thinIce: 0.5,
  ridgeLight: 0.55,
  facets: 0.24,
  glint: 1.6,
  glintSharpness: 70,
} as const;

export const FLAKE_VERTICES = 6;
export const FLAKE_LAYER_STRIDE = 65536;

const LOOK = SNOWFALL_LOOK;
const LAYERS = SNOWFALL.layers;

export const CRYSTAL_WGSL = `
struct Crystal {
  cover: f32,
  ridge: f32,
}

fn stroke(away: f32, halfWidth: f32, blur: f32) -> f32 {
  return 1.0 - smoothstep(halfWidth - blur * 0.5, halfWidth + blur, away);
}

fn foldedSixth(p: vec2f) -> vec2f {
  let sixth = TURN / 6.0;
  let turned = atan2(p.y, p.x);
  let angle = abs(turned - sixth * floor(turned / sixth + 0.5));
  return vec2f(cos(angle), sin(angle)) * length(p);
}

fn hexagonReach(q: vec2f) -> f32 {
  return dot(q, vec2f(0.8660254, 0.5));
}

fn crystalAt(p: vec2f, blur: f32, build: vec4f, detail: f32) -> Crystal {
  let q = foldedSixth(p);
  let plate = mix(0.13, 0.52, build.x * build.x);
  let armWidth = mix(0.055, 0.095, build.y) * (1.15 - 0.55 * q.x);
  let isWithin = 1.0 - smoothstep(0.95 - blur, 0.95, q.x);
  let onPlate = stroke(hexagonReach(q), plate, blur);
  var cover = max(onPlate, stroke(q.y, armWidth, blur) * isWithin);
  var ridge = stroke(q.y, armWidth * 0.3, blur) * isWithin;
  let apart = mix(0.15, 0.21, build.z);
  let reach = mix(0.2, 0.42, build.w);
  for (var twig = 0; twig < 4; twig++) {
    let share = f32(twig) / 3.0;
    let root = plate * 0.7 + 0.12 + apart * f32(twig);
    let bud = q - vec2f(root, 0.0);
    let along = dot(bud, vec2f(0.5, 0.8660254));
    let aside = abs(dot(bud, vec2f(-0.8660254, 0.5)));
    let long = reach * (0.45 + 1.1 * share) * (1.0 - share * share * 0.75);
    let lives = step(0.0, along) * (1.0 - smoothstep(long - blur, long, along)) * step(root, 0.88);
    let width = armWidth * 0.72 * (1.0 - 0.5 * along / long);
    cover = max(cover, stroke(aside, width, blur) * lives);
    ridge = max(ridge, stroke(aside, width * 0.3, blur) * lives * 0.8);
  }
  let tip = stroke(hexagonReach(foldedSixth(q - vec2f(0.84, 0.0))), mix(0.05, 0.12, build.x), blur);
  cover = max(cover, tip);
  let rim = stroke(abs(hexagonReach(q) - plate * 0.92), 0.018, blur);
  let inner = stroke(abs(hexagonReach(q) - plate * mix(0.4, 0.65, build.z)), 0.012, blur);
  ridge = max(ridge, max(rim, inner * 0.8) * onPlate);
  return Crystal(cover, ridge * detail);
}
`;

export function snowfallWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${biomeWgsl(plan)}
${SCATTER_HELPERS_WGSL}

@group(1) @binding(0) var<uniform> drifts: array<vec4f, ${LAYERS.length}>;

const TURN = 6.2831853;
const SIDES = array<f32, ${LAYERS.length}>(${LAYERS.map(({ side }) => f(side)).join(', ')});
const FLAKES_PER_CELL = array<u32, ${LAYERS.length}>(${LAYERS.map(({ flakesPerCell }) => `${flakesPerCell}u`).join(', ')});
const CELLS_ACROSS = ${SNOWFALL.cellsAcross}u;
const CORNERS = array<vec2f, ${FLAKE_VERTICES}>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

struct FlakeOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) light: vec3f,
  @location(2) @interpolate(flat) cover: f32,
  @location(3) @interpolate(flat) pixels: f32,
  @location(4) @interpolate(flat) build: vec4f,
  @location(5) @interpolate(flat) halfway: vec3f,
  @location(6) @interpolate(flat) sunLight: vec3f,
}

fn snowfallAt(direction: vec3f, groundHeight: f32) -> f32 {
  return smoothstep(SNOW_LATITUDE, SNOW_LATITUDE + SNOW_BAND, ${reshapedWgsl(plan.recipe.cover.cold, 'coldnessAt(direction, groundHeight)', 'direction')});
}

fn startOf(layer: u32, instance: u32, share: vec3f) -> vec3f {
  let cell = (instance % ${FLAKE_LAYER_STRIDE}u) / FLAKES_PER_CELL[layer];
  let corner = vec3u(cell % CELLS_ACROSS, (cell / CELLS_ACROSS) % CELLS_ACROSS, cell / (CELLS_ACROSS * CELLS_ACROSS));
  return (vec3f(corner) + share) * (SIDES[layer] / f32(CELLS_ACROSS));
}

@vertex
fn flakeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> FlakeOut {
  let layer = instance / ${FLAKE_LAYER_STRIDE}u;
  let side = SIDES[layer];
  let eye = frame.camera.xyz;
  let place = hash3(vec3i(i32(instance), 7, 23), SEED);
  let traits = hash3(vec3i(i32(instance), 11, 31), SEED);
  let shape = hash3(vec3i(i32(instance), 13, 41), SEED);
  let own = unitOf(traits >> 16u);
  let other = fract(own * 17.0 + unitOf(place));
  let build = vec4f(unitOf(shape), unitOf(shape >> 5u), unitOf(shape >> 11u), unitOf(shape >> 16u));
  let hung = startOf(layer, instance, vec3f(unitOf(place), unitOf(place >> 16u), unitOf(traits))) + drifts[layer].xyz - eye;
  let fromEye = hung - side * floor(hung / side + 0.5);
  let up = normalize(eye + fromEye);
  let basis = tangentBasis(up);
  let size = mix(${f(LOOK.smallest)}, ${f(LOOK.largest)}, own * own);

  let quickness = sqrt(${f(LOOK.largest)} / size) * (0.8 + 0.4 * build.y);
  let rocking = (frame.camera.w * ${f(LOOK.rocksPerSecond)} * quickness + other) * TURN;
  let turning = (frame.camera.w * ${f(LOOK.turnsPerSecond)} * (build.w - 0.5) * 2.0 + own) * TURN;
  let gusty = 1.0 + ${f(LOOK.windRocks)} * clamp(frame.windCentre.w / ${f(LOOK.windFull)}, 0.0, 1.0);
  let tilt = ${f(LOOK.leans)} * (build.x - 0.5) * 2.0 + ${f(LOOK.rocks)} * gusty * sin(rocking);
  let leaning = basis[0] * cos(other * TURN) + basis[1] * sin(other * TURN);
  let slide = leaning * -cos(rocking) * ${f(LOOK.slides)} * gusty / quickness - up * sin(2.0 * rocking) * ${f(LOOK.sinks)};
  let centre = eye + fromEye + slide;

  let away = distance(centre, eye);
  let toEye = (eye - centre) / max(away, 0.001);
  let groundHeight = terrainHeight(up);
  let falls = other < snowfallAt(up, groundHeight);
  let isInAir = length(centre) > max(PLANET_RADIUS + groundHeight, SEA_RADIUS) && length(eye) > SEA_RADIUS;
  let shows = smoothstep(${f(LOOK.hiddenNearEye)}, ${f(LOOK.clearOfEye)}, away) * (1.0 - smoothstep(${f(LOOK.fadesFrom / 2)}, 0.5, length(fromEye) / side));
  let shown = max(size, away * ${f(LOOK.leastAngle)});
  let pixels = shown / max(away, 0.001) * frame.screen.y * 0.5 * length(vec3f(frame.viewProjection[0].y, frame.viewProjection[1].y, frame.viewProjection[2].y));
  let isStar = smoothstep(${f(LOOK.softPixels)}, ${f(LOOK.starPixels)}, pixels);

  let lying = up * cos(tilt) + leaning * sin(tilt);
  let facing = normalize(lying * select(-1.0, 1.0, dot(lying, toEye) > 0.0) + toEye * ${f(LOOK.neverEdgeOn)});
  let level = cross(up, leaning);
  let spun = level * cos(turning) + cross(facing, level) * sin(turning);
  let first = normalize(spun - facing * dot(spun, facing));
  let second = cross(facing, first);
  let across = normalize(cross(up, toEye) + vec3f(1e-6, 0.0, 0.0));
  let corner = CORNERS[vertex];
  let reach = mix(across, first, isStar) * corner.x + mix(cross(toEye, across), second, isStar) * corner.y;

  let sun = frame.sun.xyz;
  let day = smoothstep(-0.12, 0.35, dot(up, sun));
  let halfway = normalize(sun + toEye);
  let daylit = ${vec3(LOOK.white)} * (skyAmbient(up, sun) + SUN_COLOR * frame.sun.w * ${f(LOOK.sunShare)} * day);
  var out: FlakeOut;
  out.clip = frame.viewProjection * vec4f(centre + reach * shown, 1.0);
  if (!falls || !isInAir || shows < 0.01 || cutAway(centre)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.local = corner;
  out.light = mix(daylit, frame.midnightPale.rgb * ${f(LOOK.midnightLight)}, frame.midnightDark.w);
  out.sunLight = SUN_COLOR * frame.sun.w * day * (1.0 - frame.midnightDark.w);
  out.cover = shows * pow(max(size / shown, 0.0), ${f(LOOK.thinning)});
  out.pixels = pixels;
  out.build = build;
  out.halfway = vec3f(dot(halfway, first), dot(halfway, second), dot(halfway, facing));
  return out;
}

${CRYSTAL_WGSL}
fn glintOf(local: vec2f, halfway: vec3f) -> f32 {
  let sixth = TURN / 6.0;
  let facet = (floor(atan2(local.y, local.x) / sixth) + 0.5) * sixth;
  let normal = normalize(vec3f(cos(facet) * ${f(LOOK.facets)}, sin(facet) * ${f(LOOK.facets)}, 1.0));
  return pow(max(dot(normal, halfway), 0.0), ${f(LOOK.glintSharpness)});
}

@fragment
fn flakeFragment(in: FlakeOut) -> @location(0) vec4f {
  let soft = 1.0 - smoothstep(0.35, 1.0, length(in.local));
  if (in.pixels < ${f(LOOK.softPixels)}) {
    return vec4f(in.light, 1.0) * soft * in.cover;
  }
  let star = smoothstep(${f(LOOK.softPixels)}, ${f(LOOK.starPixels)}, in.pixels);
  let detail = smoothstep(${f(LOOK.crystalPixels)}, ${f(LOOK.finePixels)}, in.pixels);
  let crystal = crystalAt(in.local, clamp(1.5 / in.pixels, 0.015, 0.3), in.build, detail);
  let ice = crystal.cover * mix(1.0, mix(${f(LOOK.thinIce)}, 1.0, crystal.ridge), detail);
  let cover = mix(soft, max(ice, soft * 0.25 * (1.0 - detail)), star) * in.cover;
  let lit = in.light * (1.0 + ${f(LOOK.ridgeLight)} * crystal.ridge) + in.sunLight * glintOf(in.local, in.halfway) * ${f(LOOK.glint)} * detail;
  return vec4f(lit * cover, cover);
}
`;
}
