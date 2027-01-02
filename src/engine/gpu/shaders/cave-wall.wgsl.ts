/** @central The wall of a cave, as one paint for the caves and for the rift they are carved out of: the same stone, cracks, wet shine, glowing moss and grass, worked out from metres before and behind the door, so both sides give the same colour where they meet. The deep caves know their moss from what was sown and baked. Near the door and all through the rift it is mossRound that says where a patch glows and how much light it throws, one patch at most for every cell of CAVE_PATCHES. What the ground is made of comes from cave-ground. Whoever takes this in brings what that needs, MATERIALS_WGSL, paintOf and the light of the caves. */
import { CHAMBERS, lightOf } from '../../world/cave/cave-look.ts';
import { CAVE_MESH } from '../../mesh/cave/cave-mesh.ts';
import { CAVE_MEADOW } from '../../world/cave/cave-turf.ts';
import { PLATEAU_LAWN } from '../../world/planets/voluna.ts';
import { linearOf } from '../../world/colour.ts';
import { CAVE_INK_WGSL, CAVE_LIGHT } from './cave-light.wgsl.ts';
import { CAVE_GROUND_WGSL, MATERIALS, type OffGrassRules, offGrassWgsl } from '../../techniques/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const CAVE_ROCK_LOOK = {
  hollowed: 0.6,
  turnsMost: 1.9,
  stands: { apart: 0.5, until: [22, 36] },
  mossy: [0.12, 0.42],
  stone: [0.34, 0.33, 0.33],
  byDay: 1.3,
  mossGain: 1.5,
  mossWhitens: 0.1,
  mossFrom: 0.42,
  mossTo: 0.9,
  mossRagged: 1.15, mossFrays: 0.3, mossFurred: 1.5,
  breath: 0.16,
  white: [0.86, 0.87, 0.88],
  whiteLight: 1.2,
  spill: 1.7,
  runsOn: 0.12,
  ownFrom: 5,
  ownTo: 14,
  meadow: { from: -0.35, to: 0.45, share: 0.92, day: 1.6, bare: 0.3 },
} as const;

export const CAVE_PATCHES = { cell: 5.6, share: 0.6, reach: [1, 1.7], tall: 0.62, power: [1.3, 2.4], lights: 3.6, wraps: 0.45, soonest: 1.5, deepest: 10 } as const;
export const CAVE_LAWN = { moss: [0.024, 0.08, 0.042], glow: [0.42, 1.25, 0.82], dim: 0.02, lit: 3.4, shines: 1.6, under: 0.62 } as const;

export const glowOnGrass = (moss: string): string => `${vec3([...CAVE_LAWN.glow])} * (${f(CAVE_LAWN.dim)} + ${f(CAVE_LAWN.lit)} * min(${moss}, 1.0))`;

const L = CAVE_ROCK_LOOK;
const P = CAVE_PATCHES;
const FIRST = CHAMBERS[0]!;
const [EVEN_RED, EVEN_GREEN, EVEN_BLUE] = lightOf(FIRST);

export const MOSS_OFF_GRASS = { levelFrom: CAVE_MEADOW.levelFrom, levelOver: 0.14, dry: [0.02, 0.18], even: [EVEN_RED * 0.1, EVEN_GREEN * 0.1, EVEN_BLUE * 0.1], pools: 0.08 } as const satisfies OffGrassRules;

export const FIRST_CAVE_WGSL = `
const FIRST_INKS = array<vec3f, 4>(${[...FIRST.inks, FIRST.neon].map((hex) => vec3(linearOf(hex))).join(', ')});

fn paintOf(depth: f32, row: u32) -> vec3f {
  return FIRST_INKS[row];
}
${CAVE_INK_WGSL}
`;

export const MOSS_ROUND_WGSL = `
${offGrassWgsl(MOSS_OFF_GRASS)}struct WallLight {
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

fn mossBesideGrass(round: WallLight, grass: f32) -> WallLight {
  return WallLight(lightOnGrass(round.baked, grass), round.toLight, glowOffGrass(round.moss, grass));
}

fn sownShare(z: f32) -> f32 {
  return smoothstep(${f(P.soonest)}, ${f(P.deepest)}, z);
}
`;

export const CAVE_STONE_WGSL = `
${CAVE_GROUND_WGSL}
fn wallStands(at: vec3f, smoothed: vec3f, away: f32, yields: f32) -> f32 {
  let shown = yields * (1.0 - smoothstep(${L.stands.until.map(f).join(', ')}, away));
  if (shown <= 0.0) {
    return 0.0;
  }
  let relief = broadRelief(at, smoothed, ${f(L.stands.apart)});
  return relief.high * relief.wall * shown;
}

fn dayFacing(n: vec3f) -> f32 {
  return 0.5 + 0.5 * max(dot(n, vec3f(0.0, 0.25, -0.97)), 0.0);
}

fn mossGlowEdge(moss: f32, ground: CaveGround) -> f32 {
  return smoothstep(${f(L.mossFrom)}, ${f(L.mossTo)}, moss + (ground.tone - 0.72) * ${f(L.mossRagged)} + (ground.cushion - 0.5) * 0.35 + ground.fuzz * ${f(L.mossFrays)}) * step(0.02, moss);
}
`;

export const CAVE_WALL_WGSL = `
${CAVE_STONE_WGSL}
struct Wall {
  color: vec3f,
  stone: vec3f,
  baked: vec3f,
  moss: f32,
}

fn wallLit(ground: CaveGround, p: vec3f, smoothed: vec3f, view: vec3f, depth: f32, own: vec4f, light: WallLight, day: vec3f, open: f32) -> Wall {
  let baked = intoDark(light.baked * ${f(CAVE_LIGHT.gain)}, own.w);
  let toLight = normalize(light.toLight + vec3f(1e-4));
  let turned = min((0.22 + max(dot(ground.n, toLight), 0.0)) / (0.22 + max(dot(smoothed, toLight), 0.0)), ${f(L.turnsMost)});
  let reached = open * (1.0 - ${f(L.hollowed)} * ground.hollow);
  let stone = mix(ground.paint, vec3f(dot(ground.paint, vec3f(0.33)) * 0.5 + 0.12), 0.72 * own.w) * own.rgb * ${f(1 / L.stone[0])};
  let ambient = mix(paintOf(depth, 1u), vec3f(0.5), 0.3) * ${f(CAVE_LIGHT.ambient)} * (0.3 + 0.7 * reached);
  let lit = baked * turned * (0.35 + 0.65 * reached) + ambient;
  let made = Material(ground.polish, mix(${f(MATERIALS.bareRock.headOn)}, ${f(MATERIALS.wetRock.headOn)}, ground.wet));
  let shine = (gleamOf(made, ground.n, view, toLight) + glazed(made, ground.n, view)) * reached;
  let color = inkedLight(stone * lit * 2.6, depth, own.w) + baked * shine + stone * day * reached * ${f(L.byDay)} + day * glazed(made, ground.n, view) * reached;
  let moss = mossGlowEdge(light.moss, ground);
  let brightest = max(max(baked.r, baked.g), max(baked.b, 1e-4));
  let neon = paintOf(depth, 3u);
  let isOwn = smoothstep(0.0, 0.4, own.w) * smoothstep(0.0, 0.2, (baked.b - baked.r * 0.7) / brightest);
  let hue = mix(baked / brightest, neon / max(neon.r, max(neon.g, neon.b)), isOwn);
  let breath = 1.0 + ${f(L.breath)} * sin(frame.camera.w * 0.9 + p.x * 0.35 + p.z * 0.27);
  let lush = 0.12 + 1.35 * ground.cushion * ground.cushion + 0.6 * max(ground.tone - 0.6, 0.0);
  let furred = max(1.0 + ${f(L.mossFurred)} * ground.fuzz, 0.12);
  let core = smoothstep(0.35, 1.0, light.moss);
  let hot = mix(hue, vec3f(1.0), ${f(L.mossWhitens)} * core * smoothstep(0.5, 0.95, ground.cushion) * (1.0 - 0.8 * isOwn));
  return Wall(mix(color, hot * ${f(L.mossGain)} * lush * furred * breath * (0.22 + 0.98 * core * core) * (1.0 - 0.45 * isOwn), moss), stone, baked, moss);
}

fn lightUnderBlades(baked: vec3f, day: vec3f) -> vec3f {
  return (${glowOnGrass('baked.g')} + day) * ${f(CAVE_LAWN.shines * CAVE_LAWN.under)};
}

fn withMeadow(color: vec3f, ground: CaveGround, wall: Wall, depth: f32, day: vec3f, open: f32, grass: f32, lawn: vec3f) -> vec3f {
  let sown = 1.0 - smoothstep(${f(CAVE_MEADOW.thinsFrom)}, ${f(CAVE_MEADOW.goneAt)}, depth + (ground.tone - 0.7) * 0.35);
  let climbs = smoothstep(${f(L.meadow.from)}, ${f(L.meadow.to)}, ground.n.y + (ground.tone - 0.7) * 1.6 + (ground.cushion - 0.5) * 0.3);
  let green = mix(${vec3([...CAVE_LAWN.moss])}, ${vec3([...PLATEAU_LAWN.ground])}, ground.cushion) * (0.45 + 0.9 * ground.cushion);
  let turf = mix(mix(ground.paint, green, ${f(L.meadow.bare)} + ${f(1 - L.meadow.bare)} * ground.moss), lawn, grass) * (1.0 - ${f(L.hollowed)} * ground.hollow * (1.0 - grass));
  let brightest = max(max(wall.baked.r, wall.baked.g), wall.baked.b);
  let light = day * ${f(L.meadow.day)} + ${vec3([...CAVE_LAWN.glow])} * (${f(CAVE_LAWN.dim)} + ${f(CAVE_LAWN.lit * 0.5)} * brightest) * (0.4 + 0.6 * open);
  return mix(color, turf * mix(light, lightUnderBlades(wall.baked, day), grass), sown * max(climbs * (1.0 - wall.moss) * ${f(L.meadow.share)}, grass));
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
