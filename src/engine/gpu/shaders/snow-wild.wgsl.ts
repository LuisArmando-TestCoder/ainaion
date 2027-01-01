/** @central Scatters the open snow on the GPU: thickets of trees and bushes that gather and thin out with a slow noise, and now and then a fire and a street lamp beside it, on ground kept clear around it. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import type { GrassLayout } from '../../world/grass-field.ts';
import { landPlaceWgsl } from '../../world/land-place.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { SNOW_BUSHES, SNOW_TREES, SNOW_WILD, SNOW_WILD_SOLIDS, type SnowWildKind } from '../../world/snow-flora.ts';
import { FLORA_BIOMES } from '../../world/palettes.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { solidScatterWgsl } from './solid-scatter.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const W = SNOW_WILD;
const order = Object.keys(SNOW_WILD_SOLIDS);
const kind = (name: SnowWildKind): string => `${order.indexOf(name)}u`;

export function snowWildScatterWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${biomeWgsl(plan)}
${broadNormalWgsl(plan.recipe)}
${landPlaceWgsl(plan)}
${gardenWgsl(plan.recipe)}
${SCATTER_HELPERS_WGSL}
${solidScatterWgsl(layout, SNOW_WILD_SOLIDS, W.aboveSea)}

fn holdsFire(cell: vec3i) -> bool {
  return unitOf(traitsOf(cell)) < ${f(W.fireShare)};
}

fn besideFire(cell: vec3i) -> bool {
  for (var x = -1; x <= 1; x++) {
    for (var y = -1; y <= 1; y++) {
      if ((x != 0 || y != 0) && holdsFire(cell + vec3i(x, y, 0))) {
        return true;
      }
    }
  }
  return false;
}

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let site = solidCell(id.x);
  if (!site.stands) {
    return;
  }
  let chance = unitOf(site.traits);
  let more = hash3(site.cell, SEED + 171u);
  let own = unitOf(more);
  let pick = unitOf(more >> 16u);
  let fire = holdsFire(site.cell);
  let lamp = !fire && holdsFire(site.cell - vec3i(1, 0, 0));
  if (!fire && !lamp && chance > ${f(W.fireShare + W.treeShare + W.bushShare)}) {
    return;
  }
  let basis = tangentBasis(site.direction);
  let nudge = select((vec2f(own, pick) - 0.5) * ${f(W.nudge)}, vec2f(0.0), fire || lamp) / PLANET_RADIUS;
  let direction = normalize(site.direction + basis[0] * nudge.x + basis[1] * nudge.y);
  let root = groundPoint(direction);
  if (outOfReach(root) || gardenAt(direction * PLANET_RADIUS).x != GARDEN_OUTSIDE) {
    return;
  }
  let normal = broadNormal(root);
  let shares = biomeAt(root, normal);
  if (shares.snow < ${f(W.snowAtLeast)}) {
    return;
  }
  let snowRules = ${FLORA_BIOMES.indexOf('snow')}.0;
  let turn = own * 6.2831853;
  if (fire) {
    emit(select(${kind('camp fire')}, ${kind('fire basket')}, pick < 0.5), root, direction, own, snowRules, turn, 1.0);
    return;
  }
  if (lamp) {
    emit(${kind('lamp post')}, root, direction, own, snowRules, turn, 1.0);
    emit(${kind('lantern')}, root, direction, own, snowRules, turn, 1.0);
    return;
  }
  let thicket = mix(${f(W.sparsest)}, 1.0, smoothstep(${f(W.thicketFrom)}, ${f(W.thicketFull)}, gradientNoise3(direction * (PLANET_RADIUS / ${f(W.thicketMetres)}), SEED + 172u)));
  let tree = chance < ${f(W.fireShare + W.treeShare)};
  if (unitOf(site.traits >> 16u) > thicket || besideFire(site.cell)) {
    return;
  }
  let land = landPlace(root, normal, shares);
  let told = vec2f(land.damp, land.shaded);
  let size = mix(${f(W.leastSize)}, ${f(W.mostSize)}, own);
  if (tree) {
    emitOnLand(${kind(SNOW_TREES[0])} + min(u32(pick * ${SNOW_TREES.length}.0), ${SNOW_TREES.length - 1}u), root, direction, own, snowRules, turn, size, Stands(1.0, 1.0, 0.0), told);
  } else {
    emitOnLand(${kind(SNOW_BUSHES[0])} + min(u32(pick * ${SNOW_BUSHES.length}.0), ${SNOW_BUSHES.length - 1}u), root, direction, own, snowRules, turn, size, Stands(1.0, 1.0, 0.0), told);
  }
}
`;
}
