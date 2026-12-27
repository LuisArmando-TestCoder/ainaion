/** @central The rock of the caves. Its light was baked when it was carved, so a pixel only adds grain, wet shine and the ragged edge of the moss, which glows in the colour of the light around it. Where the last hall squares itself the rock turns to clean white plaster in patches, until it is a wall of the gallery. */
import { CAVE_COMMON_WGSL, CAVE_LIGHT } from './cave-common.wgsl.ts';
import { CAVE_MEADOW } from '../../mesh/cave/cave-meadow.ts';
import { CAVE_MESH } from '../../mesh/cave/cave-mesh.ts';
import { ROOTS_LOOK } from './roots.wgsl.ts';
import { f } from './wgsl-values.ts';

export const CAVE_ROCK_LOOK = {
  broadMetres: 7.5,
  fineMetres: 1.9,
  relief: 0.95,
  bedsPerMetre: 0.7,
  ledges: 0.16,
  crackMetres: 4.3,
  crackDark: 0.45,
  step: 0.035,
  stone: [0.34, 0.33, 0.33],
  byDay: 1.3,
  wet: 0.5,
  wetSharp: 46,
  mossGain: 2.3,
  mossWhitens: 0.1,
  mossFrom: 0.42,
  mossTo: 0.62,
  mossRagged: 1.15,
  breath: 0.16,
  white: [0.86, 0.87, 0.88],
  whiteLight: 1.2,
  spill: 1.7,
  detailUntil: 34,
  runsOn: 0.12,
  ownFrom: 5,
  ownTo: 14,
  meadow: { from: -0.35, to: 0.45, share: 0.92, day: 1.6 },
  land: { from: 0.5, to: 10, share: 0.82, light: 0.8 },
} as const;

const L = CAVE_ROCK_LOOK;

export const CAVE_STONE_WGSL = `
fn roughAt(p: vec3f, near: f32) -> f32 {
  let broad = textureSampleLevel(grain, grainSampler, p / ${f(L.broadMetres)}, 0.0);
  let fine = textureSampleLevel(grain, grainSampler, p.zxy / ${f(L.fineMetres)}, 0.0);
  let bed = abs(fract(p.y * ${f(L.bedsPerMetre)} + broad.g * 2.6 + broad.a) - 0.5) * 2.0;
  let ledge = smoothstep(0.15, 0.85, bed);
  return 0.34 * broad.g + 0.2 * broad.a + ${f(L.ledges)} * ledge + (0.26 * fine.g + 0.24 * fine.b + 0.26 * fine.a) * near;
}

fn dayFacing(n: vec3f) -> f32 {
  return 0.5 + 0.5 * max(dot(n, vec3f(0.0, 0.25, -0.97)), 0.0);
}

fn stoneAt(p: vec3f, rough: f32, metres: f32) -> vec3f {
  let vein = textureSampleLevel(grain, grainSampler, p.yxz / ${f(L.crackMetres)}, 0.0);
  let crack = smoothstep(0.0, 0.02 + metres * 0.001, abs(vein.g + 0.35 * vein.a - 0.62));
  let rare = smoothstep(0.35, 0.6, vein.b);
  return ${vecOf(L.stone)} * (0.2 + 1.15 * smoothstep(0.42, 1.02, rough)) * mix(1.0, ${f(L.crackDark)} + crack * (1.0 - ${f(L.crackDark)}), rare);
}
`;

export const CAVE_ROCK_WGSL = `
${CAVE_COMMON_WGSL}
@group(0) @binding(3) var grain: texture_3d<f32>;
@group(0) @binding(4) var grainSampler: sampler;

struct RockIn {
  @location(0) at: vec3f,
  @location(1) normal: vec4f,
  @location(2) light: vec4f,
  @location(3) dress: vec4f,
  @location(4) toLight: vec4f,
}

struct RockOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) normal: vec3f,
  @location(2) light: vec4f,
  @location(3) dress: vec4f,
  @location(4) toLight: vec3f,
  @location(5) world: vec3f,
}

@vertex
fn rockVertex(in: RockIn) -> RockOut {
  let world = caveWorld(in.at);
  return RockOut(frame.viewProjection * vec4f(world, 1.0), in.at, in.normal.xyz, in.light, vec4f(in.dress.xyz, in.normal.w * 0.5 + 0.5), in.toLight.xyz, world);
}

${CAVE_STONE_WGSL}
@fragment
fn rockFragment(in: RockOut) -> @location(0) vec4f {
  if (cutAway(in.world + frame.clip.xyz * ${f(CAVE_ROCK_LOOK.runsOn)})) {
    discard;
    return vec4f(0.0);
  }
  let away = cave.eye.xyz - in.local;
  let metres = length(away);
  let view = away / max(metres, 1e-3);
  let near = 1.0 - smoothstep(${f(L.detailUntil * 0.3)}, ${f(L.detailUntil)}, metres);
  let square = in.dress.z;
  let flatN = normalize(in.normal);
  let rough = roughAt(in.local, near);
  let e = ${f(L.step)} * (1.0 + metres * 0.12);
  let slope = vec3f(roughAt(in.local + vec3f(e, 0.0, 0.0), near), roughAt(in.local + vec3f(0.0, e, 0.0), near), roughAt(in.local + vec3f(0.0, 0.0, e), near)) - rough;
  let leaning = slope - flatN * dot(slope, flatN);
  let spill = whiteReach(in.local.z - cave.gallery.z) * smoothstep(0.0, 0.25, square);
  let white = smoothstep(0.8, 1.0, square + (rough - 0.7) * 0.6 + smoothstep(-7.0, -2.0, in.local.z - cave.gallery.z) * step(0.5, square));
  let n = normalize(flatN + leaning * (${f(L.relief)} * (1.0 - white) * 0.1 / e));
  let depth = in.dress.x * DEEPEST;
  let own = mix(vec4f(${L.stone.map(f).join(', ')}, 0.0), stoneOf(depth), smoothstep(${f(L.ownFrom)}, ${f(L.ownTo)}, in.local.z));
  let baked = intoDark(in.light.rgb * in.light.rgb * ${f(CAVE_MESH.lightScale * CAVE_LIGHT.gain)}, own.w);
  let toLight = normalize(in.toLight + vec3f(1e-4));
  let turned = (0.22 + max(dot(n, toLight), 0.0)) / (0.22 + max(dot(flatN, toLight), 0.0));
  let open = in.dress.w;
  let day = in.light.a * in.light.a * cave.day.rgb * dayFacing(n);
  let stone = stoneAt(in.local, mix(rough, 1.0, 0.72 * own.w), metres) * own.rgb * ${f(1 / L.stone[0])};
  let ambient = mix(paintOf(depth, 1u), vec3f(0.5), 0.3) * ${f(CAVE_LIGHT.ambient)} * (0.3 + 0.7 * open);
  let lit = baked * turned * (0.35 + 0.65 * open) + ambient;
  let halfway = normalize(toLight + view);
  let shine = pow(max(dot(n, halfway), 0.0), ${f(L.wetSharp)}) * ${f(L.wet)} * smoothstep(0.5, 0.95, rough);
  var color = inkedLight(stone * lit * 2.6, depth, own.w) + baked * shine + stone * day * open * ${f(L.byDay)};
  let tuft = textureSampleLevel(grain, grainSampler, in.local.yzx / 0.62, 0.0);
  let edge = in.dress.y + (rough - 0.72) * ${f(L.mossRagged)} + (tuft.g - 0.5) * 0.35;
  let moss = smoothstep(${f(L.mossFrom)}, ${f(L.mossTo)}, edge) * step(0.02, in.dress.y);
  let brightest = max(max(baked.r, baked.g), max(baked.b, 1e-4));
  let neon = paintOf(depth, 3u);
  let isOwn = smoothstep(0.0, 0.4, own.w) * smoothstep(0.0, 0.2, (baked.b - baked.r * 0.7) / brightest);
  let hue = mix(baked / brightest, neon / max(neon.r, max(neon.g, neon.b)), isOwn);
  let breath = 1.0 + ${f(L.breath)} * sin(frame.camera.w * 0.9 + in.local.x * 0.35 + in.local.z * 0.27);
  let lush = 0.25 + 1.5 * smoothstep(0.25, 0.8, tuft.b) * tuft.g + 0.5 * tuft.a * near;
  let core = smoothstep(0.35, 1.0, in.dress.y);
  let hot = mix(hue, vec3f(1.0), ${f(L.mossWhitens)} * core * smoothstep(0.35, 0.8, tuft.g) * (1.0 - 0.8 * isOwn));
  color = mix(color, hot * ${f(L.mossGain)} * lush * breath * (0.3 + 0.9 * core) * (1.0 - 0.45 * isOwn), moss);
  let clean = ${vecOf(L.white)} * (${f(L.whiteLight)} * spill * (0.45 + 0.55 * open) + brightnessOf(baked) * 0.4);
  color = mix(color + stone * spill * (0.4 + 0.6 * open) * ${f(L.spill)}, clean, white);
  let toLand = (1.0 - smoothstep(${f(L.land.from)}, ${f(L.land.to)}, in.local.z)) * ${f(L.land.share)};
  let landStone = mix(${vecOf(ROOTS_LOOK.stone)}, ${vecOf(ROOTS_LOOK.seam)}, smoothstep(0.6, 1.0, rough)) * (0.7 + 0.6 * tuft.g);
  let landMoss = mix(${vecOf(ROOTS_LOOK.moss)}, ${vecOf(ROOTS_LOOK.lawn)}, tuft.b) * (0.5 + 1.1 * tuft.g);
  let landPaint = mix(landStone, landMoss, smoothstep(0.38, 0.72, n.y + (rough - 0.7) * 0.5 + 1.1 * (1.0 - smoothstep(0.1, 1.3, in.local.y + (tuft.g - 0.5) * 0.7)) * (1.0 - smoothstep(0.2, 1.4, in.local.z))));
  let landLight = cave.day.rgb * ${f(L.land.light)} * (0.35 + 0.65 * open) * dayFacing(n) + ${vecOf(ROOTS_LOOK.caveGlow.colour)} * (0.35 + 0.65 * open) * 0.8;
  let sown = 1.0 - smoothstep(${f(CAVE_MEADOW.thinsFrom)}, ${f(CAVE_MEADOW.goneAt)}, depth + (rough - 0.7) * 0.35);
  let climbs = smoothstep(${f(L.meadow.from)}, ${f(L.meadow.to)}, n.y + (rough - 0.7) * 1.6 + (tuft.g - 0.5) * 0.5);
  let meadowLight = day * ${f(L.meadow.day)} + ${vecOf(ROOTS_LOOK.caveGlow.colour)} * (${f(ROOTS_LOOK.underground.dim)} + ${f(ROOTS_LOOK.underground.lit)} * brightest * 0.5) * (0.4 + 0.6 * open);
  color = mix(color, landMoss * meadowLight, sown * climbs * (1.0 - moss) * ${f(L.meadow.share)});
  color = mix(color, landPaint * landLight, toLand);
  return vec4f(color, 1.0);
}
`;

function vecOf(values: readonly number[]): string {
  return `vec3f(${values.map(f).join(', ')})`;
}
