/** @central Scatters the garden's furniture on the GPU. What stands in a cell is read from the one list of `gardenFurnitureOn`, which hands and feet meet too; a lamp post carries its lantern. The lamps of the temple and the drowned street are set where their plans say. Every lantern hangs on a lamp post. */
import type { Vec3 } from '../../math/vec3.ts';
import { drownedStreetWgsl, streetPostsOn } from '../../world/drowned-street.ts';
import { furnitureNumber, GARDEN_FURNITURE, GARDEN_OBJECTS } from '../../world/garden-objects.ts';
import { dominantFace } from '../../world/cube-sphere.ts';
import { cellOf, type GrassLayout, projectOntoFace } from '../../world/grass-field.ts';
import type { Planet } from '../../world/planet.ts';
import { lampsOf, templeOn } from '../../world/temple.ts';
import { biomeWgsl } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { laidListWgsl } from './laid-list.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { solidScatterWgsl } from './solid-scatter.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';


const KINDS = `
const LAMP_POST = ${furnitureNumber('lamp post')}u;
const LANTERN = ${furnitureNumber('lantern')}u;
`;

function cellUnder(up: Vec3, layout: GrassLayout): readonly number[] {
  const face = dominantFace(up);
  const { s, t } = projectOntoFace(face, up)!;
  return [cellOf(s, layout), cellOf(t, layout), face];
}

function templeLamps(planet: Planet, layout: GrassLayout): string {
  const temple = templeOn(planet);
  const lamps = temple ? lampsOf(temple).map(({ foot, up }) => ({ cell: cellUnder(up, layout), foot })) : [];
  const count = Math.max(1, lamps.length);
  const cells = lamps.length ? lamps.map(({ cell }) => `vec3i(${cell.join(', ')})`) : ['vec3i(-1)'];
  const feet = lamps.length ? lamps.map(({ foot }) => `vec3f(${foot.map((value) => value.toFixed(4)).join(', ')})`) : ['vec3f(0.0)'];
  const middle = temple?.up ?? [0, 0, 0];
  return `
const TEMPLE_UP = vec3f(${middle.map((value) => value.toFixed(6)).join(', ')});
const LAMP_CELLS = array<vec3i, ${count}>(${cells.join(', ')});
const LAMP_FEET = array<vec3f, ${count}>(${feet.join(', ')});

fn templeLampAt(site: SolidCell) -> vec4f {
  if (dot(site.direction, TEMPLE_UP) < 0.8) {
    return vec4f(0.0);
  }
  for (var lamp = 0; lamp < ${count}; lamp++) {
    if (all(site.cell == LAMP_CELLS[lamp])) {
      return vec4f(LAMP_FEET[lamp], 1.0);
    }
  }
  return vec4f(0.0);
}
`;
}

export function gardenObjectScatterWgsl(planet: Planet, layout: GrassLayout, laidRows: number): string {
  return `
${commonWgsl(planet)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(planet)}
${biomeWgsl(planet)}
${SCATTER_HELPERS_WGSL}
${solidScatterWgsl(layout, GARDEN_FURNITURE, GARDEN_OBJECTS.aboveSea)}
${KINDS}
${templeLamps(planet, layout)}
${drownedStreetWgsl(streetPostsOn(planet), (direction) => cellUnder(direction, layout))}
${laidListWgsl(laidRows)}
@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let site = solidCell(id.x);
  if (!site.stands) {
    return;
  }
  emitStreetLamp(site);
  let own = unitOf(site.traits >> 16u);
  let lamp = templeLampAt(site);
  if (lamp.w > 0.0 && !outOfReach(lamp.xyz)) {
    let up = normalize(lamp.xyz);
    let ruler = rulingBiome(biomeAt(lamp.xyz, up));
    emit(LAMP_POST, lamp.xyz, up, own, ruler, 0.0, 1.0);
    emit(LANTERN, lamp.xyz, up, own, ruler, 0.0, 1.0);
    return;
  }
  let laid = laidIn(site.cell);
  if (!laid.stands) {
    return;
  }
  let root = groundPoint(laid.direction);
  if (outOfReach(root)) {
    return;
  }
  let ruler = rulingBiome(biomeAt(root, laid.direction));
  emit(laid.kind, root, laid.direction, own, ruler, laid.measure, 1.0);
  if (laid.kind == LAMP_POST) {
    emit(LANTERN, root, laid.direction, own, ruler, laid.measure, 1.0);
  }
}
`;
}
