/** @central How rocks are painted. Every rock wears living stone (living-stone.wgsl.ts). Canyon rock lies in coloured beds whose edges are the very ledges of its shape; they are counted from the sea, so the same colours run from one mesa to the next. A dark varnish runs down its cliffs, and sand lies on its shelves and is blown against its foot. Meteors are rusted iron, half in sand. Meadow boulders are silver and blue-grey under deep moss. The pillars of the meadow are pale tan sandstone in thin beds, split by upright joints, streaked dark by rain and green wherever a shelf holds earth. ROCK_PAINT holds the colours and ROCK_LOOK the rest. */
import { defineStruct } from '../struct-layout.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { GROUND_COLOURS } from '../../world/ground-colours.ts';
import { ROCK_NAMES } from '../../world/rock-shapes.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { livingStoneWgsl, SANDSTONE_FLAT } from '../../mappings/textures/index.ts';
import { STONE_FORMS } from '../../mappings/geometry/index.ts';
import { GROUND_LAYERS_AT as LAYERS } from './ground-layers.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const ROCK_PAINT = {
  beds: [[0.82, 0.6, 0.41], [0.58, 0.25, 0.13], [0.72, 0.43, 0.24], [0.4, 0.13, 0.075], [0.78, 0.53, 0.35], [0.5, 0.19, 0.1], [0.66, 0.35, 0.18]],
  sand: GROUND_COLOURS.sand,
  stain: [0.2, 0.08, 0.055],
  meteor: [[0.23, 0.135, 0.09], [0.085, 0.045, 0.037]],
  silver: [[0.52, 0.57, 0.65], [0.23, 0.28, 0.37]],
  silverStain: [0.1, 0.115, 0.14],
  moss: [0.13, 0.2, 0.045],
  pillar: [[0.56, 0.46, 0.34], [0.42, 0.36, 0.29], [0.62, 0.49, 0.33], [0.5, 0.38, 0.27], [0.47, 0.43, 0.37]],
  pillarStain: [0.13, 0.11, 0.095],
  pillarFresh: [0.68, 0.46, 0.29],
  pillarGreen: [0.115, 0.185, 0.04],
} as const;

export const ROCK_LOOK = {
  bedMetres: 3.4,
  bedsBend: 2.2,
  laminaMetres: 0.42,
  laminaDeep: 0.22,
  laminaUntil: 45,
  relief: 0.07,
  sandUntil: 0.8,
  shelfSand: 0.75,
  skirt: 0.2,
  meteorSand: { until: 0.28, lies: 0.1 },
  mossy: { boulder: -0.05, sandstone: 0.06, desert: -9 },
  desertLichen: 0.12,
  thinBeds: 4,
  straying: [0.45, 0.5],
  driftsPerMetre: 0.35,
  canyonDeep: 0.62,
  canyonLit: 1.15,
  bedSoft: 0.06,
  bedsVary: [0.55, 0.5],
  bedDeep: 0.6,
  fresh: 0.22,
  wet: 0.12,
  desertWet: 0.035,
  landFelt: { above: 2.5, slope: 0.8 },
} as const;

const COURSE = STONE_FORMS.sandstone.courses.metres * SANDSTONE_FLAT;
const CANYON_COURSE = STONE_FORMS.canyon.courses.metres;

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;
const kind = (name: (typeof ROCK_NAMES)[number]): number => ROCK_NAMES.indexOf(name);

export const ROCK_INSTANCE = defineStruct('RockInstance', [
  { name: 'foot', type: 'vec4f' },
  { name: 'ahead', type: 'vec4f' },
  { name: 'look', type: 'vec4f' },
  { name: 'place', type: 'vec4f' },
]);

export const ROCK_PLACEMENT_WGSL = `
${ROCK_INSTANCE.wgsl}
fn rockTurned(rock: RockInstance, local: vec3f) -> vec3f {
  let up = normalize(rock.foot.xyz);
  return rock.ahead.xyz * local.x + up * local.y + cross(rock.ahead.xyz, up) * local.z;
}
`;

const BEDS_WGSL = `
const BEDS = array<vec3f, ${ROCK_PAINT.beds.length}>(${ROCK_PAINT.beds.map(rgb).join(', ')});

fn bedPaint(index: f32) -> vec3f {
  let pick = hash3(vec3i(i32(index), 7, 3), SEED);
  return BEDS[u32(index + 64.0) % ${ROCK_PAINT.beds.length}u] * (0.88 + 0.24 * unitOf(pick >> 6u));
}

`;

export const CANYON_STONE_WGSL = `
${BEDS_WGSL}
struct Stone {
  paint: vec3f,
  relief: f32,
}

fn canyonStone(world: vec3f, local: vec3f, rise: f32, up: vec3f, n: vec3f, near: f32) -> Stone {
  let height = length(world) - SEA_RADIUS;
  let bend = gradientNoise3(world * 0.03, 241u) * ${f(ROCK_LOOK.bedsBend)} + gradientNoise3(world * 0.4, 242u) * 0.18;
  let bed = (height + bend) / ${f(ROCK_LOOK.bedMetres)};
  let within = fract(bed);
  let soft = clamp(distance(world, frame.camera.xyz) * 3.0 / (frame.screen.y * ${f(ROCK_LOOK.bedMetres)}), 0.06, 0.5);
  let layered = mix(bedPaint(floor(bed)), bedPaint(floor(bed) + 1.0), smoothstep(1.0 - soft, 1.0, within));
  let shown = 1.0 - smoothstep(${f(ROCK_LOOK.laminaUntil * 0.3)}, ${f(ROCK_LOOK.laminaUntil)}, distance(world, frame.camera.xyz));
  let lamina = (gradientNoise3(vec3f((height + bend) * ${f(1 / ROCK_LOOK.laminaMetres)}, local.x * 0.12, local.z * 0.12), 243u) + 0.5 * gradientNoise3(vec3f((height + bend) * ${f(2.7 / ROCK_LOOK.laminaMetres)}, local.x * 0.3, local.z * 0.3), 254u)) * shown;
  let steep = 1.0 - smoothstep(0.25, 0.7, abs(dot(n, up)));
  let streak = smoothstep(0.05, 0.5, gradientNoise3(vec3f(local.x * 1.1, local.y * 0.07, local.z * 1.1), 244u)) * steep;
  let joints = pow(max(1.0 - abs(gradientNoise3(vec3f(local.x * 0.32, local.y * 0.05, local.z * 0.32), 245u)), 0.0), 18.0) * steep;
  let grit = gradientNoise3(local * 2.6, 246u);
  var paint = layered * (1.0 + ${f(ROCK_LOOK.laminaDeep)} * lamina + 0.16 * grit) * (1.0 - 0.45 * joints * near);
  paint = mix(paint, ${rgb(ROCK_PAINT.stain)}, streak * 0.5);
  let settled = smoothstep(0.62, 0.93, dot(n, up) + 0.2 * grit) * ${f(ROCK_LOOK.shelfSand)};
  let blown = 1.0 - smoothstep(0.0, ${f(ROCK_LOOK.sandUntil)}, rise + 0.5 * grit);
  paint = mix(paint, ${rgb(ROCK_PAINT.sand)}, max(settled, blown));
  let ledge = smoothstep(0.0, 0.18, within) * (1.0 - smoothstep(0.8, 1.0, within));
  return Stone(paint, (ledge * 0.9 + lamina * 0.8 + grit * 0.25 - joints * 1.1) * (1.0 - 0.8 * max(settled, blown)));
}

`;

export function rockWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${SCATTER_HELPERS_WGSL}
${livingStoneWgsl()}
${ROCK_PLACEMENT_WGSL}
${BEDS_WGSL}
@group(${LAYERS.group}) @binding(${LAYERS.grit}) var grit: texture_3d<f32>;
@group(${LAYERS.group}) @binding(${LAYERS.lumps}) var lumps: texture_3d<f32>;
@group(${LAYERS.group}) @binding(${LAYERS.sampler}) var gritSampler: sampler;
@group(2) @binding(0) var<storage, read> rocks: array<RockInstance>;

const PILLAR_BEDS = array<vec3f, ${ROCK_PAINT.pillar.length}>(${ROCK_PAINT.pillar.map(rgb).join(', ')});

fn isCanyon(kind: u32) -> bool {
  return kind == ${kind('mesa')}u || kind == ${kind('butte')}u || kind == ${kind('spire')}u;
}

struct RockOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) rise: f32,
  @location(4) @interpolate(flat) kind: u32,
  @location(5) fromLens: vec3f,
  @location(6) deep: f32,
  @location(7) course: f32,
  @location(8) @interpolate(flat) place: vec4f,
}

@vertex
fn rockVertex(@location(0) near: vec3f, @location(1) facing: vec4f, @location(2) settled: vec3f, @location(3) settledFacing: vec4f, @location(4) course: f32, @builtin(instance_index) index: u32) -> RockOut {
  var rock = rocks[index];
  let at = mix(settled, near, rock.look.y) * rock.foot.w;
  let faces = mix(settledFacing, facing, rock.look.y);
  let turned = rockTurned(rock, at);
  let world = rock.foot.xyz + turned;
  var out: RockOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.world = world;
  out.normal = rockTurned(rock, faces.xyz);
  out.local = at + vec3f(rock.ahead.w * 70.0, 0.0, rock.ahead.w * 30.0);
  out.rise = at.y;
  if (at.y < ${f(ROCK_LOOK.landFelt.above)} + ${f(ROCK_LOOK.landFelt.slope)} * length(at.xz)) {
    out.rise = length(world) - PLANET_RADIUS - terrainHeight(normalize(world));
  }
  out.kind = u32(rock.look.x);
  out.fromLens = (rock.foot.xyz - frame.camera.xyz) + turned;
  out.deep = faces.w;
  out.course = course + select(0.0, round((length(rock.foot.xyz) - SEA_RADIUS) / (${f(CANYON_COURSE)} * rock.foot.w)), isCanyon(out.kind));
  out.place = rock.place;
  return out;
}

fn pillarBed(index: f32) -> vec3f {
  let pick = hash3(vec3i(i32(index), 11, 5), SEED);
  return PILLAR_BEDS[pick % ${ROCK_PAINT.pillar.length}u] * (${f(ROCK_LOOK.bedsVary[0])} + ${f(ROCK_LOOK.bedsVary[1])} * unitOf(pick >> 6u));
}

fn courseSpot(spot: Spot, course: f32, goes: vec2f) -> Spot {
  return Spot(vec3f(spot.at.x, course, spot.at.z), vec3f(spot.across.x, goes.x, spot.across.z), vec3f(spot.down.x, goes.y, spot.down.z));
}

fn bedSoft(goes: vec2f) -> f32 {
  return clamp(length(goes) * 1.5, ${f(ROCK_LOOK.bedSoft)}, 0.5);
}

fn canyonBed(course: f32, goes: vec2f) -> vec3f {
  let soft = bedSoft(goes);
  let bed = mix(bedPaint(floor(course)), bedPaint(floor(course) + 1.0), smoothstep(1.0 - soft, 1.0, fract(course)));
  let thin = course * ${f(ROCK_LOOK.thinBeds)};
  let thinSoft = bedSoft(goes * ${f(ROCK_LOOK.thinBeds)});
  let strays = mix(strayBed(floor(thin)), strayBed(floor(thin) + 1.0), smoothstep(1.0 - thinSoft, 1.0, fract(thin)));
  return mix(bed, strays.rgb, strays.a);
}

fn strayBed(index: f32) -> vec4f {
  let pick = hash3(vec3i(i32(index), 13, 9), SEED);
  return vec4f(bedPaint(f32(pick % 61u)), ${f(ROCK_LOOK.straying[1])} * step(unitOf(pick >> 6u), ${f(ROCK_LOOK.straying[0])}));
}

fn sanded(stone: LivingStone, spot: Spot, facesUp: f32, rise: f32, n: vec3f, lies: f32, until: f32) -> LivingStone {
  let drift = gritOn(spot, ${f(ROCK_LOOK.driftsPerMetre)}).w;
  let shelf = lies * smoothstep(0.62, 0.93, facesUp + 0.35 * drift);
  let holds = mix(${f(ROCK_LOOK.skirt)}, 1.0, smoothstep(0.3, 0.7, facesUp + 0.35 * drift));
  let blown = 1.0 - smoothstep(0.0, until * holds, rise + until * drift * holds);
  let sand = max(shelf, blown);
  return LivingStone(mix(stone.paint, ${rgb(ROCK_PAINT.sand)} * (1.0 + 0.3 * drift), sand), normalize(mix(stone.normal, n, 0.8 * sand)), stone.open, stone.moss);
}

fn standingStone(in: RockOut, spot: Spot, across: vec3f, down: vec3f, goes: vec2f, n: vec3f, up: vec3f) -> LivingStone {
  let facesUp = dot(n, up);
  let stance = StoneStance(n, across, down, facesUp, in.rise, in.deep, in.place.x, shadedSide(n, up, vec3f(0.0, 1.0, 0.0), 0.0), in.place.w);
  if (in.kind == ${kind('boulder')}u) {
    return livingStone(spot, STONE_WHOLE, spot, StonePaint(${rgb(ROCK_PAINT.silver[1])}, ${rgb(ROCK_PAINT.silver[0])}, ${rgb(ROCK_PAINT.silverStain)}, ${rgb(ROCK_PAINT.moss)}, ${f(ROCK_LOOK.mossy.boulder)}, 1.0), stance);
  }
  if (in.kind == ${kind('meteor')}u) {
    return sanded(livingStone(spot, STONE_FALLEN, spot, StonePaint(${rgb(ROCK_PAINT.meteor[1])}, ${rgb(ROCK_PAINT.meteor[0])}, ${rgb(ROCK_PAINT.stain)}, ${rgb(ROCK_PAINT.moss)}, ${f(ROCK_LOOK.mossy.desert)}, ${f(ROCK_LOOK.desertLichen)}), stance), spot, facesUp, in.rise, n, ${f(ROCK_LOOK.meteorSand.lies)}, ${f(ROCK_LOOK.meteorSand.until)});
  }
  if (isCanyon(in.kind)) {
    let bed = canyonBed(in.course, goes);
    let course = courseSpot(spot, in.course * ${f(CANYON_COURSE * SANDSTONE_FLAT)}, goes * ${f(CANYON_COURSE * SANDSTONE_FLAT)});
    return sanded(livingStone(spot, STONE_BEDDED, course, StonePaint(bed * ${f(ROCK_LOOK.canyonDeep)}, bed * ${f(ROCK_LOOK.canyonLit)}, ${rgb(ROCK_PAINT.stain)}, ${rgb(ROCK_PAINT.moss)}, ${f(ROCK_LOOK.mossy.desert)}, ${f(ROCK_LOOK.desertLichen)}), stance), spot, facesUp, in.rise, n, ${f(ROCK_LOOK.shelfSand)}, ${f(ROCK_LOOK.sandUntil)});
  }
  let soft = bedSoft(goes);
  let bed = mix(pillarBed(floor(in.course)), pillarBed(floor(in.course) + 1.0), smoothstep(1.0 - soft, 1.0, fract(in.course)));
  return livingStone(spot, STONE_BEDDED, courseSpot(spot, in.course * ${f(COURSE)}, goes * ${f(COURSE)}), StonePaint(bed * ${f(ROCK_LOOK.bedDeep)}, mix(bed, ${rgb(ROCK_PAINT.pillarFresh)}, ${f(ROCK_LOOK.fresh)}), ${rgb(ROCK_PAINT.pillarStain)}, ${rgb(ROCK_PAINT.pillarGreen)}, ${f(ROCK_LOOK.mossy.sandstone)}, 1.0), stance);
}

@diagnostic(off, derivative_uniformity)
@fragment
fn rockFragment(in: RockOut) -> @location(0) vec4f {
  let up = normalize(in.world);
  let sun = frame.sun.xyz;
  let away = distance(in.world, frame.camera.xyz);
  let smoothed = normalize(in.normal);
  let across = dpdxFine(in.fromLens);
  let down = dpdyFine(in.fromLens);
  let spot = Spot(in.local, dpdxFine(in.local), dpdyFine(in.local));
  let goes = vec2f(dpdx(in.course), dpdy(in.course));
  let living = standingStone(in, spot, across, down, goes, smoothed, up);
  let n = living.normal;
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let facing = clamp((dot(n, sun) + 0.08) / 1.08, 0.0, 1.0) * smoothstep(-0.12, 0.1, dot(smoothed, sun));
  var shadow = 0.0;
  if (dot(smoothed, sun) > -0.1 && facing > 0.0) {
    shadow = sunVisibility(in.world + smoothed * 0.25, sun, shadowSteps(away));
  }
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * frame.lightTint.rgb;
  let view = normalize(frame.camera.xyz - in.world);
  let sheen = pow(clamp(dot(n, normalize(sun + view)), 0.0, 1.0), 24.0) * select(${f(ROCK_LOOK.wet)}, ${f(ROCK_LOOK.desertWet)}, isCanyon(in.kind) || in.kind == ${kind('meteor')}u);
  let ambient = skyFacing(n, up, sun) * frame.shadeTint.rgb * mix(0.55, 1.0, smoothstep(0.0, 1.5, in.rise)) * living.open;
  let bounced = groundLight(n, up, sun, sunLight);
  return vec4f(living.paint * (sunLight * facing * shadow + ambient + bounced) + sheen * sunLight * shadow, 1.0);
}
`;
}
