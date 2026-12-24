/** @central The pass that scatters and draws one set of solids, one mesh for each kind, on the shared scattered pass. */
import { SOLID_VERTEX_FLOATS, solidMeshes, solidPaints } from '../mesh/solid-mesh.ts';
import { GARDEN_FURNITURE, GARDEN_OBJECT_LAYER } from '../world/garden-objects.ts';
import { layoutOf, type GrassLayer, type GrassLayout } from '../world/grass-field.ts';
import { SNOW_WILD_LAYER, SNOW_WILD_SOLIDS } from '../world/snow-flora.ts';
import { SOLID_FLOATS, SOLIDS_EACH, type SolidSet } from '../world/solid-set.ts';
import { createLampLightPass, type LampLightPass } from './lamp-light-pass.ts';
import { createScatteredPass, type GrassPass, type ScatteredSolids } from './scattered-pass.ts';
import { gardenObjectScatterWgsl } from './shaders/garden-object.wgsl.ts';
import { snowWildScatterWgsl } from './shaders/snow-wild.wgsl.ts';
import { solidDrawWgsl } from './shaders/solid-draw.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface SolidLayer {
  readonly layout: GrassLayout;
  readonly set: SolidSet;
  readonly solids: ScatteredSolids;
  readonly scatterWgsl: (seed: number, layout: GrassLayout) => string;
}

const solidLayer = (layer: GrassLayer, set: SolidSet, scatterWgsl: SolidLayer['scatterWgsl']): SolidLayer => ({
  layout: layoutOf(layer),
  set,
  scatterWgsl,
  solids: {
    meshes: solidMeshes(set),
    table: solidPaints(set),
    instancesEach: SOLIDS_EACH,
    vertexLayout: {
      arrayStride: SOLID_VERTEX_FLOATS * 4,
      attributes: [0, 1].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })),
    },
  },
});

export const SOLID_LAYERS = {
  garden: solidLayer(GARDEN_OBJECT_LAYER, GARDEN_FURNITURE, gardenObjectScatterWgsl),
  snow: solidLayer(SNOW_WILD_LAYER, SNOW_WILD_SOLIDS, snowWildScatterWgsl),
} as const;

export interface SolidPass extends GrassPass {
  readonly lights: LampLightPass;
}

export function createSolidPass(device: GPUDevice, world: WorldResources, seed: number, { layout, set, solids, scatterWgsl }: SolidLayer): SolidPass {
  const scattered = createScatteredPass(device, world, {
    layout,
    scatterWgsl: scatterWgsl(seed, layout),
    drawWgsl: solidDrawWgsl(seed, set),
    instanceFloats: SOLID_FLOATS,
    vertices: 0,
    topology: 'triangle-list',
    vertexEntry: 'solidVertex',
    fragmentEntry: 'solidFragment',
    solids,
    casts: {},
  });
  return { ...scattered, lights: createLampLightPass(device, world, seed, set, scattered) };
}
