/** @central How rocks are painted. Canyon rock is layered by height above the sea, so the same coloured beds run from one mesa to the next, stained by streaks down its cliffs and dusted with sand on its shelves. Meteors are brown with dark red in their hollows. Meadow boulders are silver and blue-grey under deep moss. The pillars of the meadow are pale tan sandstone in thin beds, split by upright joints, streaked dark by rain and green wherever a shelf holds earth. ROCK_PAINT holds the colours and ROCK_LOOK the rest. */
import { ROCK_NAMES } from '../../world/rock-shapes.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { MOSS_WGSL } from './moss.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const ROCK_PAINT = {
  beds: [[0.82, 0.6, 0.41], [0.58, 0.25, 0.13], [0.72, 0.43, 0.24], [0.4, 0.13, 0.075], [0.78, 0.53, 0.35], [0.5, 0.19, 0.1], [0.66, 0.35, 0.18]],
  sand: [0.8, 0.6, 0.42],
  stain: [0.2, 0.08, 0.055],
  meteor: [[0.36, 0.2, 0.12], [0.24, 0.05, 0.035]],
  silver: [[0.52, 0.57, 0.65], [0.23, 0.28, 0.37]],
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
  detailUntil: 60,
  relief: 0.07,
  sandUntil: 1.1,
  shelfSand: 0.75,
  mossUntil: 34,
  pillarBed: 1.7,
  slabMetres: 2.3,
  jointDeep: 0.55,
  wet: 0.12,
} as const;

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;
const kind = (name: (typeof ROCK_NAMES)[number]): number => ROCK_NAMES.indexOf(name);

export const ROCK_PLACEMENT_WGSL = `
struct RockInstance {
  foot: vec4f,
  ahead: vec4f,
  look: vec4f,
}

fn rockTurned(rock: RockInstance, local: vec3f) -> vec3f {
  let up = normalize(rock.foot.xyz);
  return rock.ahead.xyz * local.x + up * local.y + cross(rock.ahead.xyz, up) * local.z;
}
`;

export const CANYON_STONE_WGSL = `
const BEDS = array<vec3f, ${ROCK_PAINT.beds.length}>(${ROCK_PAINT.beds.map(rgb).join(', ')});

struct Stone {
  paint: vec3f,
  relief: f32,
}

fn bedPaint(index: f32) -> vec3f {
  let pick = hash3(vec3i(i32(index), 7, 3), SEED);
  return BEDS[u32(index + 64.0) % ${ROCK_PAINT.beds.length}u] * (0.88 + 0.24 * unitOf(pick >> 6u));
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

@diagnostic(off, derivative_uniformity)
fn rockBulge(world: vec3f, n: vec3f, relief: f32) -> vec3f {
  let across = dpdxFine(world);
  let down = dpdyFine(world);
  let r1 = cross(down, n);
  let r2 = cross(n, across);
  let area = dot(across, r1);
  let slope = sign(area) * (dpdxFine(relief) * r1 + dpdyFine(relief) * r2);
  return normalize(max(abs(area), 1e-9) * n - slope);
}
`;

export function rockWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${SUN_VISIBILITY_WGSL}
${SCATTER_HELPERS_WGSL}
${MOSS_WGSL}
${ROCK_PLACEMENT_WGSL}
${CANYON_STONE_WGSL}
@group(1) @binding(0) var<storage, read> rocks: array<RockInstance>;

const PILLAR_BEDS = array<vec3f, ${ROCK_PAINT.pillar.length}>(${ROCK_PAINT.pillar.map(rgb).join(', ')});

struct RockOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) rise: f32,
  @location(4) @interpolate(flat) kind: u32,
  @location(5) @interpolate(flat) own: f32,
}

@vertex
fn rockVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @builtin(instance_index) index: u32) -> RockOut {
  var rock = rocks[index];
  rock.foot.w *= sproutedWithin(rock.foot.xyz, frame.opening.y);
  let world = rock.foot.xyz + rockTurned(rock, at * rock.foot.w);
  var out: RockOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.world = world;
  out.normal = rockTurned(rock, normal);
  out.local = at * rock.foot.w + vec3f(rock.ahead.w * 70.0, 0.0, rock.ahead.w * 30.0);
  out.rise = length(world) - PLANET_RADIUS - terrainHeight(normalize(world));
  out.kind = u32(rock.look.x);
  out.own = rock.ahead.w;
  return out;
}

fn meteorStone(in: RockOut) -> Stone {
  let swell = gradientNoise3(in.local * 1.3, 247u);
  let pits = smoothstep(0.1, 0.55, gradientNoise3(in.local * 4.5, 248u));
  let grit = gradientNoise3(in.local * 13.0, 249u);
  let red = clamp(0.35 + 0.9 * swell + 0.6 * pits, 0.0, 1.0);
  let paint = mix(${rgb(ROCK_PAINT.meteor[0])}, ${rgb(ROCK_PAINT.meteor[1])}, red) * (1.0 + 0.3 * grit);
  let blown = 1.0 - smoothstep(0.0, 0.3, in.rise + 0.15 * swell);
  return Stone(mix(paint, ${rgb(ROCK_PAINT.sand)}, blown * 0.8), 0.8 * swell - pits + 0.25 * grit);
}

fn silverStone(in: RockOut, up: vec3f, n: vec3f, near: f32) -> Stone {
  let broad = gradientNoise3(in.local * 0.35, 250u);
  let grain = gradientNoise3(vec3f(in.local.x * 1.6, in.local.y * 5.0, in.local.z * 1.6) + broad * 2.0, 251u);
  let cracks = pow(max(1.0 - abs(gradientNoise3(in.local * 0.9, 252u)), 0.0), 14.0);
  let grit = gradientNoise3(in.local * 6.0, 253u) * near;
  let stone = mix(${rgb(ROCK_PAINT.silver[1])}, ${rgb(ROCK_PAINT.silver[0])}, clamp(0.55 + 0.7 * grain + 0.5 * broad, 0.0, 1.0)) * (1.0 + 0.15 * grit) * (1.0 - 0.55 * cracks);
  let mossy = mix(0.72, 0.12, smoothstep(0.0, ${f(ROCK_LOOK.mossUntil)}, in.rise));
  let moss = mossOver(in.local, dot(n, up), in.rise, mossy, near, ${rgb(ROCK_PAINT.moss)});
  return Stone(mix(stone, moss.paint, moss.share), (grain * 0.6 + 0.3 * grit - cracks) * (1.0 - moss.share) + moss.relief * 1.2);
}

fn pillarBed(index: f32) -> vec3f {
  let pick = hash3(vec3i(i32(index), 11, 5), SEED);
  return PILLAR_BEDS[pick % ${ROCK_PAINT.pillar.length}u] * (0.9 + 0.2 * unitOf(pick >> 6u));
}

fn pillarStone(in: RockOut, up: vec3f, n: vec3f, near: f32) -> Stone {
  let away = distance(in.world, frame.camera.xyz);
  let height = in.local.y;
  let broad = gradientNoise3(in.local * 0.12, 261u);
  let bend = broad * 1.4 + gradientNoise3(in.local * 0.7, 262u) * 0.16;
  let bed = (height + bend) / ${f(ROCK_LOOK.pillarBed)};
  let within = fract(bed);
  let soft = clamp(away * 3.0 / (frame.screen.y * ${f(ROCK_LOOK.pillarBed)}), 0.08, 0.5);
  let layered = mix(pillarBed(floor(bed)), pillarBed(floor(bed) + 1.0), smoothstep(1.0 - soft, 1.0, within));
  let steep = 1.0 - smoothstep(0.3, 0.75, abs(dot(n, up)));
  let slab = gradientNoise3(vec3f(in.local.x * ${f(1 / ROCK_LOOK.slabMetres)}, height * 0.045, in.local.z * ${f(1 / ROCK_LOOK.slabMetres)}), 263u);
  let joint = (1.0 - smoothstep(0.0, 0.055 + 0.0009 * away, abs(slab))) * steep;
  let seam = (1.0 - smoothstep(0.0, 0.09, min(within, 1.0 - within))) * steep * (1.0 - smoothstep(60.0, 160.0, away));
  let rain = smoothstep(0.02, 0.55, gradientNoise3(vec3f(in.local.x * 0.75, height * 0.05, in.local.z * 0.75), 264u)) * steep;
  let fresh = smoothstep(0.12, 0.45, gradientNoise3(in.local * vec3f(0.22, 0.11, 0.22), 265u)) * steep;
  let grit = gradientNoise3(in.local * 3.1, 266u);
  let fine = gradientNoise3(in.local * vec3f(7.0, 16.0, 7.0), 267u) * near;
  var paint = mix(layered, ${rgb(ROCK_PAINT.pillarFresh)}, 0.45 * fresh) * (1.0 + 0.15 * grit + 0.1 * fine);
  paint = mix(paint, ${rgb(ROCK_PAINT.pillarStain)}, clamp(0.48 * rain + ${f(ROCK_LOOK.jointDeep)} * joint + 0.1 * seam, 0.0, 0.8));
  let shelf = smoothstep(0.42, 0.8, dot(n, up) + 0.16 * grit);
  let hung = smoothstep(-0.02, 0.26, gradientNoise3(in.local * vec3f(0.42, 0.15, 0.42), 268u) + 0.16 * grit + 0.2 * broad) * 0.62;
  let walked = select(1.0, 0.18, in.kind == ${kind('temple')}u);
  let green = clamp(max(shelf * walked, hung), 0.0, 1.0);
  let moss = mossOver(in.local, dot(n, up), in.rise, mix(0.12, 0.9, green), near, ${rgb(ROCK_PAINT.pillarGreen)});
  return Stone(mix(paint, moss.paint, moss.share), (grit * 0.3 + fine * 0.5 - joint * 1.6 - seam * 0.5 + slab * 0.8) * (1.0 - moss.share) + moss.relief * 1.2);
}

@diagnostic(off, derivative_uniformity)
@fragment
fn rockFragment(in: RockOut) -> @location(0) vec4f {
  let up = normalize(in.world);
  let sun = frame.sun.xyz;
  let away = distance(in.world, frame.camera.xyz);
  let near = 1.0 - smoothstep(${f(ROCK_LOOK.detailUntil * 0.3)}, ${f(ROCK_LOOK.detailUntil)}, away);
  let smoothed = normalize(in.normal);
  var stone: Stone;
  if (in.kind == ${kind('meteor')}u) {
    stone = meteorStone(in);
  } else if (in.kind == ${kind('boulder')}u) {
    stone = silverStone(in, up, smoothed, near);
  } else if (in.kind == ${kind('pillar')}u || in.kind == ${kind('bluff')}u || in.kind == ${kind('temple')}u) {
    stone = pillarStone(in, up, smoothed, near);
  } else {
    stone = canyonStone(in.world, in.local, in.rise, up, smoothed, near);
  }
  let n = rockBulge(in.world, smoothed, stone.relief * ${f(ROCK_LOOK.relief)} * near);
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
  let sheen = pow(clamp(dot(n, normalize(sun + view)), 0.0, 1.0), 24.0) * ${f(ROCK_LOOK.wet)};
  let crevice = 0.72 + 0.28 * smoothstep(-0.6, 0.4, stone.relief);
  let ambient = skyFacing(n, up, sun) * frame.shadeTint.rgb * mix(0.55, 1.0, smoothstep(0.0, 1.5, in.rise)) * crevice;
  let bounced = groundLight(n, up, sun, sunLight);
  return vec4f(stone.paint * (sunLight * facing * shadow + ambient + bounced) + sheen * sunLight * shadow, 1.0);
}
`;
}
