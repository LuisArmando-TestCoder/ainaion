/** @central How each kind of flyer stands before the sun: only where its points are, for the small pictures its sun rays are cut from. Every one ends in `seenFromSun` of sun-rays.wgsl.ts. A new kind of flyer gets its few lines here, and nothing else about the rays has to know it. */
import { TURNED_BY_WGSL } from '../../techniques/index.ts';
import { type Airship, airshipSpaceWgsl } from '../../world/airship/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { FRAME } from '../frame-layout.ts';
import { SPUN_WGSL } from './airship.wgsl.ts';
import { BONE_BLEND_WGSL, DUAL_QUATERNION_WGSL } from './figure-skin.wgsl.ts';
import { GIANT_DRAW_WGSL } from './giant.wgsl.ts';
import { GLIDER_PLACE_WGSL } from './glider.wgsl.ts';
import { PIECE_POSE_WGSL, PAINTS_EACH } from './great-ship.wgsl.ts';
import { PRISM_SHAPE_WGSL } from './prism-shape.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { ROWBOAT_PLACE_WGSL } from './rowboat.wgsl.ts';
import { SHIP_POSES_WGSL } from './ship.wgsl.ts';
import { SILHOUETTE_WGSL } from './sun-rays.wgsl.ts';
import { whaleLightWgsl } from './whale-light.wgsl.ts';

const FRAME_WGSL = `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
`;

export const whaleSilhouetteWgsl = (plan: PlanetPlan): string => `
${whaleLightWgsl(plan)}
${SILHOUETTE_WGSL}
@vertex
fn shadeVertex(@location(0) rest: vec3f, @location(3) joints: vec4u, @location(4) weights: vec4f, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let whale = whales[index];
  let held = heldBy(index, joints, weights);
  let at = turnedBy(held.real, rest) + translationOf(held);
  let fromCentre = cross(whale.back.xyz, whale.heading.xyz) * at.x + whale.back.xyz * at.y + whale.heading.xyz * at.z;
  return seenFromSun(whale.place.xyz + fromCentre * whale.place.w);
}
`;

export const SHIP_SILHOUETTE_WGSL = `
${SHIP_POSES_WGSL}
${PRISM_SHAPE_WGSL}
@group(1) @binding(1) var<storage, read> prisms: array<Prism>;
override shapeCount: u32 = 1u;
${SILHOUETTE_WGSL}
@vertex
fn shadeVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> @builtin(position) vec4f {
  let point = prismPoint(prisms[instance % shapeCount], index);
  return seenFromSun((poses[instance / shapeCount].frame * vec4f(point.local, 1.0)).xyz);
}
`;

export const GREAT_SHIP_SILHOUETTE_WGSL = `
${PIECE_POSE_WGSL}
${PRISM_SHAPE_WGSL}
@group(1) @binding(1) var<storage, read> prisms: array<Prism>;
${SILHOUETTE_WGSL}
@vertex
fn shadeVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> @builtin(position) vec4f {
  let prism = prisms[instance];
  let piece = pieces[u32(prism.rest.w) / ${PAINTS_EACH}u];
  if (piece.state.w < 0.0) {
    return vec4f(0.0, 0.0, -1.0, 1.0);
  }
  return seenFromSun((piece.frame * vec4f(prismPoint(prism, index).local, 1.0)).xyz);
}
`;

export const GIANT_SILHOUETTE_WGSL = `
${TURNED_BY_WGSL}
${DUAL_QUATERNION_WGSL}
${BONE_BLEND_WGSL}
${GIANT_DRAW_WGSL}
${SILHOUETTE_WGSL}
@vertex
fn shadeVertex(@location(0) position: vec4f, @location(3) joints: vec4u, @location(4) weights: vec4f, @builtin(instance_index) which: u32) -> @builtin(position) vec4f {
  return seenFromSun(giantStands(position.xyz, joints, weights, which));
}
`;

export const BOAT_SILHOUETTE_WGSL = `
${TURNED_BY_WGSL}
${ROWBOAT_PLACE_WGSL}
${SILHOUETTE_WGSL}
@vertex
fn shadeVertex(@location(0) at: vec4f, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  return seenFromSun(placed[index].at.xyz + turnedBy(placed[index].turn, at.xyz));
}
`;

export const GLIDER_SILHOUETTE_WGSL = `
${TURNED_BY_WGSL}
${FRAME_WGSL}
${GLIDER_PLACE_WGSL}
${SILHOUETTE_WGSL}
@vertex
fn shadeVertex(in: VertexIn) -> @builtin(position) vec4f {
  return seenFromSun(gliderStands(in));
}
`;

export const airshipSilhouetteWgsl = (ship: Airship): string => `
${FRAME_WGSL}
${ROCK_PLACEMENT_WGSL}
@group(1) @binding(0) var<storage, read> works: array<RockInstance>;
${airshipSpaceWgsl(ship)}
${SPUN_WGSL}
${SILHOUETTE_WGSL}
@vertex
fn shadeVertex(@location(0) at: vec3f, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let work = works[index];
  return seenFromSun(ashore(work.foot.xyz + spun(at, frame.camera.w * work.ahead.x, work.ahead.y)));
}
`;
