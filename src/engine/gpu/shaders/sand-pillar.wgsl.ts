/** @central Sows the stone pillars of the open sand: a pillar is a shaft on its base, whole with a capital or broken with two drums fallen beside it, each piece one solid that solid-draw paints and lights like stone. Where one stands and how high is read from the one list of `laySandPillars`, which hands and feet meet too. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import type { GrassLayout } from '../../world/grass-field.ts';
import { FLORA_BIOMES } from '../../world/palettes.ts';
import { LANDMARK_GROUND, PILLARS, SAND_SOLIDS, SAND_SOLID_KINDS, type SandSolidKind } from '../../world/sand-landmarks.ts';
import { DRUMS, PILLAR_SALTS } from '../../world/sand-pillars.ts';
import { biomeWgsl } from './biome.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { laidListWgsl } from './laid-list.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { solidScatterWgsl } from './solid-scatter.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const kind = (name: SandSolidKind): string => `${SAND_SOLID_KINDS.indexOf(name)}u`;

export function sandPillarScatterWgsl(plan: PlanetPlan, layout: GrassLayout, laidRows: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${STANDING_SHADOW_WGSL}
${biomeWgsl(plan)}
${SCATTER_HELPERS_WGSL}
${solidScatterWgsl(layout, SAND_SOLIDS, LANDMARK_GROUND.aboveSea)}
${laidListWgsl(laidRows)}
const SAND_RULES = ${FLORA_BIOMES.indexOf('sand')}.0;

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let site = solidCell(id.x);
  if (!site.stands) {
    return;
  }
  let cell = site.cell;
  let direction = site.direction;
  let laid = laidIn(cell);
  if (!laid.stands) {
    return;
  }
  let root = groundPoint(direction);
  if (outOfReach(root)) {
    return;
  }
  let basis = tangentBasis(direction);
  let sunned = standingVisibility(root + direction * 1.2, frame.sun.xyz, SHADOW_STEPS_NEAR);
  let looks = hash3(cell, SEED + ${PILLAR_SALTS.looks}u + SALT);
  let broken = laid.measure < 0.0;
  let height = abs(laid.measure);
  let own = unitOf(looks);
  let turn = own * 2.0 * PI;
  emitStanding(${kind('pillar shaft')}, root, direction, own, SAND_RULES, turn, 1.0, Stands(height, sunned, 0.0));
  emitStanding(${kind('pillar base')}, root, direction, own, SAND_RULES, turn, 1.0, Stands(1.0, sunned, 0.0));
  if (!broken) {
    emitStanding(${kind('pillar capital')}, root + direction * height, direction, own, SAND_RULES, turn, 1.0, Stands(1.0, sunned, height));
    return;
  }
  for (var fallen = 0u; fallen < ${DRUMS.count}u; fallen++) {
    let first = hash3(cell, SEED + ${PILLAR_SALTS.drums}u + 2u * fallen + SALT);
    let second = hash3(cell, SEED + ${PILLAR_SALTS.drums + 1}u + 2u * fallen + SALT);
    let toward = turn + f32(fallen) * ${f(DRUMS.apart)} + unitOf(first) * ${f(DRUMS.strays)};
    let away = basis[0] * cos(toward) + basis[1] * sin(toward);
    let long = mix(${f(PILLARS.drumLengthMin)}, ${f(PILLARS.drumLengthMax)}, unitOf(first >> 16u));
    let lies = ${f(PILLARS.radius * PILLARS.drumLies)};
    emitStanding(${kind('fallen drum')}, root + away * mix(${f(PILLARS.drumAwayMin)}, ${f(PILLARS.drumAwayMax)}, unitOf(second)) + direction * lies, direction, own, SAND_RULES, toward + ${f(DRUMS.lies)} + unitOf(second >> 16u), 1.0, Stands(long, sunned, lies));
  }
}
`;
}
