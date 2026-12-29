/** @central Sows the stone pillars of the open sand: a pillar is a shaft on its base, whole with a capital or broken with two drums fallen beside it, each piece one solid that solid-draw paints and lights like stone. It asks the lattice, the noise of the pillar fields and the ground, so a field is the same every time. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import type { GrassLayout } from '../../world/grass-field.ts';
import { FLORA_BIOMES } from '../../world/palettes.ts';
import { LANDMARK_GROUND, PILLAR_FIELD_SALT, PILLARS, SAND_SOLIDS, SAND_SOLID_KINDS, type SandSolidKind } from '../../world/sand-landmarks.ts';
import { SAND_LAND_WGSL } from '../../world/sand-land.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { groundMapWgsl, TREAD } from './ground-map.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { solidScatterWgsl } from './solid-scatter.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const kind = (name: SandSolidKind): string => `${SAND_SOLID_KINDS.indexOf(name)}u`;

export function sandPillarScatterWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${STANDING_SHADOW_WGSL}
${biomeWgsl(plan)}
${broadNormalWgsl(plan.recipe)}
${gardenWgsl(plan.recipe)}
${SCATTER_HELPERS_WGSL}
${groundMapWgsl(plan)}
${SAND_LAND_WGSL}
${solidScatterWgsl(layout, SAND_SOLIDS, LANDMARK_GROUND.aboveSea)}
const PROBE = 0.6;
const SAND_RULES = ${FLORA_BIOMES.indexOf('sand')}.0;

fn chanceOf(seedUnit: f32, piece: u32) -> vec3f {
  return fract(sin(vec3f(12.9898, 39.346, 73.156) * (f32(piece) + 1.0) + seedUnit * 78.233) * 43758.5453);
}

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let site = solidCell(id.x);
  if (!site.stands) {
    return;
  }
  let cell = site.cell;
  let direction = site.direction;
  let traits = hash3(cell, SEED + 81u + SALT);
  let inField = isClearOfCanyon(direction) && gradientNoise3(direction * PLANET_RADIUS * ${f(1 / PILLARS.fieldMetres)}, SEED + ${PILLAR_FIELD_SALT}u) > ${f(PILLARS.fieldAbove)};
  if (!inField || cell.x % ${PILLARS.gridCells} != 0 || cell.y % ${PILLARS.gridCells} != 0 || unitOf(traits) > ${f(PILLARS.standingShare)}) {
    return;
  }
  if (gardenAt(direction * PLANET_RADIUS).x != GARDEN_OUTSIDE) {
    return;
  }
  if (pathMetresAt(direction, 0.0) < ${f(TREAD.pillarsFrom)}) {
    return;
  }
  let root = groundPoint(direction);
  if (outOfReach(root)) {
    return;
  }
  if (biomeAt(root, broadNormal(root)).sand < ${f(LANDMARK_GROUND.sandAtLeast)}) {
    return;
  }
  let basis = tangentBasis(direction);
  let across = groundPoint(normalize(root + basis[0] * PROBE)) - groundPoint(normalize(root - basis[0] * PROBE));
  let along = groundPoint(normalize(root + basis[1] * PROBE)) - groundPoint(normalize(root - basis[1] * PROBE));
  var ground = normalize(cross(across, along));
  if (dot(ground, direction) < 0.0) {
    ground = -ground;
  }
  if (dot(ground, direction) < ${f(LANDMARK_GROUND.flattestUp)}) {
    return;
  }
  let sunned = standingVisibility(root + direction * 1.2, frame.sun.xyz, SHADOW_STEPS_NEAR);
  let looks = hash3(cell, SEED + 84u + SALT);
  let tall = unitOf(traits >> 16u);
  let broken = unitOf(looks >> 16u) < ${f(PILLARS.brokenShare)};
  let whole = mix(${f(PILLARS.heightMin)}, ${f(PILLARS.heightMax)}, gradientNoise3(direction * PLANET_RADIUS * ${f(3 / PILLARS.fieldMetres)}, SEED + 85u) * 0.5 + 0.5);
  let height = whole * select(1.0, mix(${f(PILLARS.brokenKeeps * 0.5)}, ${f(PILLARS.brokenKeeps * 1.5)}, tall), broken);
  let own = unitOf(looks);
  let turn = own * 2.0 * PI;
  emitStanding(${kind('pillar shaft')}, root, direction, own, SAND_RULES, 0.0, 1.0, Stands(height, sunned, 0.0));
  emitStanding(${kind('pillar base')}, root, direction, own, SAND_RULES, 0.0, 1.0, Stands(1.0, sunned, 0.0));
  if (!broken) {
    emitStanding(${kind('pillar capital')}, root + direction * height, direction, own, SAND_RULES, 0.0, 1.0, Stands(1.0, sunned, height));
    return;
  }
  for (var fallen = 3u; fallen < 5u; fallen++) {
    let chance = chanceOf(own, fallen);
    let toward = turn + f32(fallen) * 2.1 + chance.x * 2.0;
    let away = basis[0] * cos(toward) + basis[1] * sin(toward);
    let long = mix(${f(PILLARS.drumLengthMin)}, ${f(PILLARS.drumLengthMax)}, chance.y);
    let lies = ${f(PILLARS.radius * 0.7)};
    emitStanding(${kind('fallen drum')}, root + away * mix(${f(PILLARS.drumAwayMin)}, ${f(PILLARS.drumAwayMax)}, chance.z) + direction * lies, direction, own, SAND_RULES, toward + 1.1 + chance.y, 1.0, Stands(long, sunned, lies));
  }
}
`;
}
