/** @central Reads the picture of the ground described by GROUND_MAP: how many metres to the nearest path and to the nearest structure. The trails of the woods are finer than that picture, so `pathMetresAt` works them out from the same field that keeps the plants off them, and only near the eyes, where a path is wide enough to be seen. It stands after `biomeWgsl`, and declares only what that has not. TREAD says how wide a path is worn bare and where the grass is whole again. */
import { GROUND_MAP } from '../../world/ground-map.ts';
import { declaredWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { hasWoods, WOODS } from '../../world/woodland/index.ts';
import { biomeReadings } from './biome.wgsl.ts';
import { f } from './wgsl-values.ts';

export const TREAD = {
  bare: 0.42,
  whole: 1.15,
  frays: 0.35,
  frayMetres: 0.9,
  flowersFrom: 1.1,
  pillarsFrom: 2.2,
  trailsSeen: [120, 220],
} as const;

const FRAYS_REACH = 1.05 * TREAD.frays;

export const trailsWgsl = ({ recipe, seed }: PlanetPlan, already: Parameters<typeof declaredWgsl>[2] = []): string => {
  const { biomes = {}, openings = [], shafts = [], woodsOpen, trails, grasslands } = recipe;
  const closedWoods = woodsOpen ? ' + noWood' : '';
  return `
${declaredWgsl([...openings, ...shafts.flatMap(({ mouth, hollow }) => [mouth, hollow]), ...(woodsOpen ? [woodsOpen] : []), ...(trails ? [trails.metres] : []), ...(grasslands ? [grasslands] : [])], seed, already)}
fn trailMetresAt(direction: vec3f) -> f32 {
${woodsOpen ? `  let noWood = (1.0 - ${woodsOpen.called}(direction)) * ${f(GROUND_MAP.reach)};\n` : ''}${trails ? `  let walked = ${trails.metres.called}(direction);
  if (walked >= 0.0) {
    return walked${closedWoods};
  }` : ''}
${hasWoods(biomes) ? `  let field = gradientNoiseDerivative3(direction * PLANET_RADIUS / ${f(WOODS.trailMetres)}, SEED + ${WOODS.trailSalt}u);
  let slope = length(field.yzw - direction * dot(field.yzw, direction)) / ${f(WOODS.trailMetres)};
  return abs(field.x) / max(slope, ${f(WOODS.trailFlattest)})${closedWoods}${grasslands ? ` + ${grasslands.called}(direction) * ${f(GROUND_MAP.reach)}` : ''};` : `  return ${f(GROUND_MAP.reach)};`}
}
`;
};

const turfedWgsl = ({ recipe: { keepsPaths } }: PlanetPlan): string => `
fn grassyFloor(grown: f32) -> f32 {
  return ${keepsPaths ? `smoothstep(0.0, ${f(keepsPaths[0])}, grown)` : 'grown'};
}

fn bladesOn(grown: f32) -> f32 {
  return ${keepsPaths ? `smoothstep(${keepsPaths.map(f).join(', ')}, grown)` : 'grown'};
}
`;

export const groundMapWgsl = (plan: PlanetPlan): string => `
${trailsWgsl(plan, biomeReadings(plan.recipe))}
${turfedWgsl(plan)}
const GROUND_SIDE = ${GROUND_MAP.side};

fn groundTexel(face: u32, cell: vec2i) -> vec2f {
  let kept = vec2u(clamp(cell, vec2i(0), vec2i(GROUND_SIDE - 1)));
  let texel = (face * u32(GROUND_SIDE) + kept.y) * u32(GROUND_SIDE) + kept.x;
  let pair = unpack4x8unorm(groundMap[texel / 2u]);
  return select(pair.xy, pair.zw, texel % 2u == 1u);
}

fn groundMapAt(direction: vec3f) -> vec2f {
  let face = dominantFace(direction);
  let facing = dot(direction, FACE_NORMALS[face]);
  let place = atan(vec2f(dot(direction, FACE_RIGHTS[face]), dot(direction, FACE_DOWNS[face])) / facing) / QUARTER_TURN;
  let texels = (place * 0.5 + 0.5) * f32(GROUND_SIDE) - 0.5;
  let cell = vec2i(floor(texels));
  let share = fract(texels);
  let above = mix(groundTexel(face, cell), groundTexel(face, cell + vec2i(1, 0)), share.x);
  let below = mix(groundTexel(face, cell + vec2i(0, 1)), groundTexel(face, cell + vec2i(1, 1)), share.x);
  return mix(above, below, share.y) * ${f(GROUND_MAP.reach)};
}

fn pathMetresAt(direction: vec3f, eyeMetres: f32) -> f32 {
  let mapped = groundMapAt(direction).x;
  if (eyeMetres >= ${f(TREAD.trailsSeen[1])}) {
    return mapped;
  }
  return min(mapped, trailMetresAt(direction) + ${f(GROUND_MAP.reach)} * smoothstep(${TREAD.trailsSeen.map(f).join(', ')}, eyeMetres));
}

fn untrodden(direction: vec3f, pathMetres: f32) -> f32 {
  if (pathMetres > ${f(TREAD.whole + FRAYS_REACH)} || pathMetres < ${f(TREAD.bare - FRAYS_REACH)}) {
    return step(${f(TREAD.bare)}, pathMetres);
  }
  let frayed = pathMetres + ${f(TREAD.frays)} * gradientNoise3(direction * PLANET_RADIUS * ${f(1 / TREAD.frayMetres)}, SEED + 246u);
  return smoothstep(${f(TREAD.bare)}, ${f(TREAD.whole)}, frayed);
}
`;
