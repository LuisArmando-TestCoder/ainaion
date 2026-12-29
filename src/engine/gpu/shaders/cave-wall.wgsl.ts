/** @central The wall of a cave, as one paint for the caves and for the rift they are carved out of: the same stone, cracks, wet shine, glowing moss and grass, worked out from metres before and behind the door, so both sides give the same colour where they meet. The deep caves know their moss from what was sown and baked. Near the door and all through the rift it is mossRound that says where a patch glows and how much light it throws, one patch at most for every cell of CAVE_PATCHES. Whoever takes this in brings grain, grainSampler, paintOf and the light of the caves. */
import { CHAMBERS, lightOf } from '../../world/cave/cave-look.ts';
import { CAVE_MESH } from '../../mesh/cave/cave-mesh.ts';
import { CAVE_MEADOW } from '../../mesh/cave/cave-meadow.ts';
import { PLATEAU_LAWN } from '../../world/planets/voluna.ts';
import { linearOf } from '../../world/colour.ts';
import { CAVE_INK_WGSL, CAVE_LIGHT } from './cave-light.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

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
} as const;

export const CAVE_PATCHES = { cell: 5.6, share: 0.6, reach: [1, 1.7], tall: 0.62, power: [1.3, 2.4], lights: 3.6, wraps: 0.45, soonest: 1.5, deepest: 10 } as const;
export const CAVE_LAWN = { moss: [0.024, 0.08, 0.042], glow: [0.42, 1.25, 0.82], dim: 0.02, lit: 3.4 } as const;

const L = CAVE_ROCK_LOOK;
const P = CAVE_PATCHES;
const FIRST = CHAMBERS[0]!;

export const FIRST_CAVE_WGSL = `
const FIRST_INKS = array<vec3f, 4>(${[...FIRST.inks, FIRST.neon].map((hex) => vec3(linearOf(hex))).join(', ')});

fn paintOf(depth: f32, row: u32) -> vec3f {
  return FIRST_INKS[row];
}
${CAVE_INK_WGSL}
`;

export const MOSS_ROUND_WGSL = `
struct WallLight {
  baked: vec3f,
  toLight: vec3f,
  moss: f32,
}

fn mossRound(p: vec3f, n: vec3f) -> WallLight {
  let corner = floor(p / ${f(P.cell)} - 0.5);
  var out = WallLight(vec3f(0.0), n * 1e-4, 0.0);
  for (var which = 0u; which < 8u; which++) {
    let cell = corner + vec3f(f32(which & 1u), f32((which >> 1u) & 1u), f32(which >> 2u));
    let own = fract(sin(vec4f(dot(cell, vec3f(12.71, 31.17, 7.43)), dot(cell, vec3f(26.95, 18.33, 11.9)), dot(cell, vec3f(5.39, 41.7, 23.1)), dot(cell, vec3f(17.3, 9.71, 37.7)))) * 4375.85);
    if (own.w > ${f(P.share)}) {
      continue;
    }
    let toPatch = (cell + 0.15 + 0.7 * own.xyz) * ${f(P.cell)} - p;
    let metres = length(toPatch);
    let size = own.w * ${f(1 / P.share)};
    out.moss = max(out.moss, ${f(CAVE_MESH.mossCore)} - length(toPatch * vec3f(1.0, ${f(P.tall)}, 1.0)) / mix(${f(P.reach[0])}, ${f(P.reach[1])}, size));
    let left = max(1.0 - metres * metres * ${f(1 / P.lights ** 2)}, 0.0);
    let facing = ${f(P.wraps)} + ${f(1 - P.wraps)} * max(dot(toPatch, n), 0.0) / max(metres, 1e-3);
    let light = mix(${f(P.power[0])}, ${f(P.power[1])}, size) * facing * left * left / (${f(CAVE_MESH.lightSoftens)} + metres * metres);
    out.baked += ${vec3([...lightOf(FIRST)])} * light;
    out.toLight += toPatch * light / max(metres, 1e-3);
  }
  return out;
}

fn sownShare(z: f32) -> f32 {
  return smoothstep(${f(P.soonest)}, ${f(P.deepest)}, z);
}
`;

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
  return ${vec3([...L.stone])} * (0.2 + 1.15 * smoothstep(0.42, 1.02, rough)) * mix(1.0, ${f(L.crackDark)} + crack * (1.0 - ${f(L.crackDark)}), rare);
}
`;

export const CAVE_WALL_WGSL = `
${CAVE_STONE_WGSL}
struct WallFace {
  n: vec3f,
  rough: f32,
  tuft: vec4f,
  near: f32,
}

fn wallFaceAt(p: vec3f, smoothed: vec3f, metres: f32, relief: f32) -> WallFace {
  let near = 1.0 - smoothstep(${f(L.detailUntil * 0.3)}, ${f(L.detailUntil)}, metres);
  let rough = roughAt(p, near);
  let e = ${f(L.step)} * (1.0 + metres * 0.12);
  let slope = vec3f(roughAt(p + vec3f(e, 0.0, 0.0), near), roughAt(p + vec3f(0.0, e, 0.0), near), roughAt(p + vec3f(0.0, 0.0, e), near)) - rough;
  let n = normalize(smoothed + (slope - smoothed * dot(slope, smoothed)) * (${f(L.relief * 0.1)} * relief / e));
  return WallFace(n, rough, textureSampleLevel(grain, grainSampler, p.yzx / 0.62, 0.0), near);
}

struct Wall {
  color: vec3f,
  stone: vec3f,
  baked: vec3f,
  moss: f32,
}

fn wallLit(at: WallFace, p: vec3f, smoothed: vec3f, view: vec3f, metres: f32, depth: f32, own: vec4f, light: WallLight, day: vec3f, open: f32) -> Wall {
  let baked = intoDark(light.baked * ${f(CAVE_LIGHT.gain)}, own.w);
  let toLight = normalize(light.toLight + vec3f(1e-4));
  let turned = (0.22 + max(dot(at.n, toLight), 0.0)) / (0.22 + max(dot(smoothed, toLight), 0.0));
  let stone = stoneAt(p, mix(at.rough, 1.0, 0.72 * own.w), metres) * own.rgb * ${f(1 / L.stone[0])};
  let ambient = mix(paintOf(depth, 1u), vec3f(0.5), 0.3) * ${f(CAVE_LIGHT.ambient)} * (0.3 + 0.7 * open);
  let lit = baked * turned * (0.35 + 0.65 * open) + ambient;
  let shine = pow(max(dot(at.n, normalize(toLight + view)), 0.0), ${f(L.wetSharp)}) * ${f(L.wet)} * smoothstep(0.5, 0.95, at.rough);
  let color = inkedLight(stone * lit * 2.6, depth, own.w) + baked * shine + stone * day * open * ${f(L.byDay)};
  let edge = light.moss + (at.rough - 0.72) * ${f(L.mossRagged)} + (at.tuft.g - 0.5) * 0.35;
  let moss = smoothstep(${f(L.mossFrom)}, ${f(L.mossTo)}, edge) * step(0.02, light.moss);
  let brightest = max(max(baked.r, baked.g), max(baked.b, 1e-4));
  let neon = paintOf(depth, 3u);
  let isOwn = smoothstep(0.0, 0.4, own.w) * smoothstep(0.0, 0.2, (baked.b - baked.r * 0.7) / brightest);
  let hue = mix(baked / brightest, neon / max(neon.r, max(neon.g, neon.b)), isOwn);
  let breath = 1.0 + ${f(L.breath)} * sin(frame.camera.w * 0.9 + p.x * 0.35 + p.z * 0.27);
  let lush = 0.25 + 1.5 * smoothstep(0.25, 0.8, at.tuft.b) * at.tuft.g + 0.5 * at.tuft.a * at.near;
  let core = smoothstep(0.35, 1.0, light.moss);
  let hot = mix(hue, vec3f(1.0), ${f(L.mossWhitens)} * core * smoothstep(0.35, 0.8, at.tuft.g) * (1.0 - 0.8 * isOwn));
  return Wall(mix(color, hot * ${f(L.mossGain)} * lush * breath * (0.3 + 0.9 * core) * (1.0 - 0.45 * isOwn), moss), stone, baked, moss);
}

fn withMeadow(color: vec3f, at: WallFace, wall: Wall, depth: f32, day: vec3f, open: f32) -> vec3f {
  let sown = 1.0 - smoothstep(${f(CAVE_MEADOW.thinsFrom)}, ${f(CAVE_MEADOW.goneAt)}, depth + (at.rough - 0.7) * 0.35);
  let climbs = smoothstep(${f(L.meadow.from)}, ${f(L.meadow.to)}, at.n.y + (at.rough - 0.7) * 1.6 + (at.tuft.g - 0.5) * 0.5);
  let turf = mix(${vec3([...CAVE_LAWN.moss])}, ${vec3([...PLATEAU_LAWN.ground])}, at.tuft.b) * (0.5 + 1.1 * at.tuft.g);
  let brightest = max(max(wall.baked.r, wall.baked.g), wall.baked.b);
  let light = day * ${f(L.meadow.day)} + ${vec3([...CAVE_LAWN.glow])} * (${f(CAVE_LAWN.dim)} + ${f(CAVE_LAWN.lit * 0.5)} * brightest) * (0.4 + 0.6 * open);
  return mix(color, turf * light, sown * climbs * (1.0 - wall.moss) * ${f(L.meadow.share)});
}
`;

const source = CAVE_MESH.daySource;
export const MOUTH_DAY_WGSL = `
fn mouthDay(p: vec3f, n: vec3f) -> f32 {
  let toSource = ${vec3([...source])} - p;
  let metres = length(toSource);
  return max(0.35 + 0.65 * dot(toSource, n) / max(metres, 1e-3), 0.0) / (1.0 + metres * metres * ${f(1 / CAVE_MESH.dayHalves ** 2)}) + 0.3 * exp(-metres / ${f(CAVE_MESH.dayBounces)});
}
`;
