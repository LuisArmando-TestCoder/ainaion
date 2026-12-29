/** @central Bakes, once per planet, the height up to which evening mist may fill every place: the average of the land around it. VALLEY_MIST holds the measures; VALLEY_LID_WGSL reads the result, and shares its layout with the bake so that the edges of the six faces meet. */
import { heightWgsl, type PlanetPlan } from '../world/planet-recipe.ts';
import { riverRowsIfAny } from './line-rows.ts';
import { computePipeline, shaderOf } from './late-pipeline.ts';
import { PLANET } from '../world/terrain-params.ts';
import { worldWgsl } from '../world/world.wgsl.ts';
import { cubeSphereWgsl } from './shaders/terrain-field.wgsl.ts';
import { VALLEY_MIST } from './shaders/valley-mist-look.ts';
import { f } from './shaders/wgsl-values.ts';

const FORMAT: GPUTextureFormat = 'rgba16float';
const WORKGROUP = 8;
const FACES = 6;

export function valleyBakeWgsl(plan: PlanetPlan): string {
  return `
${worldWgsl(plan.recipe)}
${heightWgsl(plan)}
${cubeSphereWgsl(plan.recipe.shape)}
@group(0) @binding(0) var lids: texture_storage_2d_array<rgba16float, write>;

@compute @workgroup_size(${WORKGROUP}, ${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= vec2u(${VALLEY_MIST.acrossFace}u))) {
    return;
  }
  let share = vec2f(id.xy) / ${f(VALLEY_MIST.acrossFace - 1)} * 2.0 - 1.0;
  let up = normalize(FACE_NORMALS[id.z] + FACE_RIGHTS[id.z] * tan(share.x * QUARTER_TURN) + FACE_DOWNS[id.z] * tan(share.y * QUARTER_TURN));
  let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(up.y) > 0.9), up));
  let north = cross(up, east);
  var sum = 0.0;
  var weights = 0.0;
  for (var ring = 0; ring < ${VALLEY_MIST.rings}; ring++) {
    let away = (f32(ring) + 0.5) / ${f(VALLEY_MIST.rings)};
    let weight = away * (1.0 - away * away);
    for (var spoke = 0; spoke < ${VALLEY_MIST.spokes}; spoke++) {
      let turn = (f32(spoke) + 0.5 * f32(ring % 2)) * ${f((2 * Math.PI) / VALLEY_MIST.spokes)};
      let place = normalize(up + (east * cos(turn) + north * sin(turn)) * away * ${f(VALLEY_MIST.widthMetres / PLANET.radius)});
      sum += weight * max(surfaceHeight(place * PLANET_RADIUS), ${f(plan.recipe.terrain.seaLevel)});
      weights += weight;
    }
  }
  textureStore(lids, id.xy, id.z, vec4f(sum / weights, 0.0, 0.0, 0.0));
}
`;
}

export interface ValleyLids {
  readonly view: GPUTextureView;
  readonly bakeOnce: (pass: GPUComputePassEncoder) => void;
}

export function createValleyLids(device: GPUDevice, plan: PlanetPlan): ValleyLids {
  const label = 'valley lid bake';
  const size = VALLEY_MIST.acrossFace;
  const texture = device.createTexture({ label: 'valley lids', size: [size, size, FACES], format: FORMAT, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const pipeline = computePipeline(device, { label, layout: 'auto', compute: { module: shaderOf(device, { label, code: valleyBakeWgsl(plan) }), entryPoint: 'main' } });
  const view = texture.createView({ dimension: '2d-array' });
  let isBaked = false;
  return {
    view,
    bakeOnce: (pass) => {
      if (isBaked) return;
      isBaked = true;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, device.createBindGroup({ label, layout: pipeline.now.getBindGroupLayout(0), entries: [{ binding: 0, resource: view }, ...riverRowsIfAny(device, plan)] }));
      pass.dispatchWorkgroups(Math.ceil(size / WORKGROUP), Math.ceil(size / WORKGROUP), FACES);
    },
  };
}

export const VALLEY_LID_WGSL = `
fn valleyLid(direction: vec3f) -> f32 {
  let face = dominantFace(direction);
  let ahead = dot(direction, FACE_NORMALS[face]);
  let share = atan(vec2f(dot(direction, FACE_RIGHTS[face]), dot(direction, FACE_DOWNS[face])) / ahead) / QUARTER_TURN * 0.5 + 0.5;
  let uv = (share * ${f(VALLEY_MIST.acrossFace - 1)} + 0.5) / ${f(VALLEY_MIST.acrossFace)};
  return textureSampleLevel(valleyLids, lutSampler, uv, face, 0.0).r + ${f(VALLEY_MIST.lidRises)};
}
`;
