/** @central The pass that scatters and draws one set of solids, one mesh for each kind, on the shared scattered pass. */
import { coarseLoft } from '../mesh/coarse-loft.ts';
import { meshRadius, SOLID_VERTEX_FLOATS, solidMeshes, solidPaints } from '../mesh/solid-mesh.ts';
import { FLOATING_LANTERNS } from '../world/floating-lanterns.ts';
import { furnitureRows, gardenFurnitureOn } from '../world/garden-furniture.ts';
import { GARDEN_FURNITURE, GARDEN_OBJECT_LAYER } from '../world/garden-objects.ts';
import { layoutOf, type GrassLayer, type GrassLayout } from '../world/grass-field.ts';
import type { Planet } from '../world/planet.ts';
import type { LaidList } from '../world/laid-list.ts';
import { LANDMARKS, SAND_SOLIDS } from '../world/sand-landmarks.ts';
import { pillarRows, type SandPillars } from '../world/sand-pillars.ts';
import { SNOW_WILD, SNOW_WILD_LAYER, SNOW_WILD_SOLIDS } from '../world/snow-flora.ts';
import { SOLID_FLOATS, SOLIDS_EACH, type Motion, type SolidSet } from '../world/solid-set.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { createLampLightPass, type LampLightPass } from './lamp-light-pass.ts';
import { createScatteredPass, type GrassPass, type ScatteredSolids } from './scattered-pass.ts';
import { gardenObjectScatterWgsl } from './shaders/garden-object.wgsl.ts';
import { sandPillarScatterWgsl } from './shaders/sand-pillar.wgsl.ts';
import { snowWildScatterWgsl } from './shaders/snow-wild.wgsl.ts';
import { hasStone, solidDrawWgsl } from './shaders/solid-draw.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface SolidLayer {
  readonly layer: GrassLayer;
  readonly set: SolidSet;
  readonly solids: ScatteredSolids;
  readonly scatterWgsl: (plan: Planet, layout: GrassLayout, laidRows: number) => string;
  readonly laidOn?: (planet: Planet, pillars: SandPillars) => LaidList;
}

const LARGEST_SOLID = Math.max(1, SNOW_WILD.mostSize);
const FAR_SHAPES_MOVE = 0.02;
const FAR_FROM_RADII = 14;
const MOVES_PER_METRE = FAR_SHAPES_MOVE / FAR_FROM_RADII;
const FAR_FROM_METRES = 12;
const MOVES_METRES: Readonly<Record<Motion, number>> = {
  still: 0,
  bob: 0.1,
  sway: 1,
  float: FLOATING_LANTERNS.lowestMetres + FLOATING_LANTERNS.higherMetres + FLOATING_LANTERNS.bobMetres + FLOATING_LANTERNS.driftMetres * 2,
};

export function plainerSet(set: SolidSet, moves: readonly number[]): SolidSet {
  return Object.fromEntries(Object.entries(set).map(([name, kind], index) => [name, { ...kind, parts: kind.parts.map((part) => ({ ...part, shape: coarseLoft(part.shape, moves[index]!) })) }]));
}

const solidLayer = (layer: GrassLayer, set: SolidSet, scatterWgsl: SolidLayer['scatterWgsl']): SolidLayer => {
  const meshes = solidMeshes(set);
  const kinds = Object.values(set);
  const plainRadii = meshes.map(meshRadius);
  const radii = plainRadii.map((radius, index) => radius * Math.max(1, kinds[index]!.stretches?.longest ?? 1));
  const farFrom = radii.map((radius, index) => kinds[index]!.plainFromMetres ?? Math.max(radius * FAR_FROM_RADII, FAR_FROM_METRES));
  const castMoves = plainRadii.map((radius) => radius * FAR_SHAPES_MOVE);
  const farMoves = castMoves.map((moves, index) => (kinds[index]!.plainFromMetres === undefined ? moves : farFrom[index]! * MOVES_PER_METRE));
  return {
    layer,
    set,
    scatterWgsl,
    solids: {
      meshes,
      farMeshes: solidMeshes(plainerSet(set, farMoves)),
      castMeshes: solidMeshes(plainerSet(set, castMoves)),
      farFrom,
      radii: radii.map((radius, index) => radius * LARGEST_SOLID + MOVES_METRES[kinds[index]!.motion]),
      reaches: kinds.map(({ reachMetres }) => reachMetres),
      table: solidPaints(set),
      instancesEach: SOLIDS_EACH,
      vertexLayout: {
        arrayStride: SOLID_VERTEX_FLOATS * 4,
        attributes: [...[0, 1].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })), { shaderLocation: 2, offset: 32, format: 'float32' }],
      },
    },
  };
};

export const SOLID_LAYERS = {
  garden: { ...solidLayer(GARDEN_OBJECT_LAYER, GARDEN_FURNITURE, gardenObjectScatterWgsl), laidOn: (planet) => furnitureRows(gardenFurnitureOn(planet)) },
  snow: solidLayer(SNOW_WILD_LAYER, SNOW_WILD_SOLIDS, snowWildScatterWgsl),
  sand: { ...solidLayer(LANDMARKS, SAND_SOLIDS, sandPillarScatterWgsl), laidOn: (_, pillars) => pillarRows(pillars) },
} as const satisfies Readonly<Record<string, SolidLayer>>;

export interface SolidPass extends GrassPass {
  readonly lights: readonly LampLightPass[];
}

export function createSolidPass(device: GPUDevice, world: WorldResources, plan: Planet, { layer, set, solids, scatterWgsl, laidOn }: SolidLayer, { grit, lumps }: Pick<CloudNoise, 'grit' | 'lumps'>, pillars: SandPillars): SolidPass {
  const layout = layoutOf(layer, plan.recipe.shape.radius);
  const laid = laidOn?.(plan, pillars);
  const scattered = createScatteredPass(device, world, {
    layout,
    scatterWgsl: scatterWgsl(plan, layout, laid?.count ?? 0),
    drawWgsl: solidDrawWgsl(plan, set),
    instanceFloats: SOLID_FLOATS,
    vertices: 0,
    topology: 'triangle-list',
    vertexEntry: 'solidVertex',
    fragmentEntry: 'solidFragment',
    solids,
    ...(laid && { laid: laid.words }),
    grit,
    ...(hasStone(set) && { lumps }),
    casts: {},
    boundMetres: layout.reachMetres,
  });
  const shines = Object.values(set).some(({ light }) => light);
  return { ...scattered, lights: shines ? [createLampLightPass(device, world, plan, set, scattered)] : [] };
}
