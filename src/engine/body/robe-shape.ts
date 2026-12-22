/** @central The cut of the robe's upper half: ROBE says how loose it hangs and how far the sleeves flare, and `robeShape` turns the body mesh into the smooth, roomy surface the robe is drawn on. */
import { FIGURE_BONES } from './figure-rig.ts';
import { FIGURE_VERTEX_BYTES, firstVertexAtEachSpot, restNormals, type FigureMesh } from './figure-mesh.ts';
import type { Joint } from './anatomy.ts';

export const ROBE = {
  ease: 0.045,
  sleeveFlare: 0.04,
  forearmShare: 0.45,
  smoothingPasses: 24,
  smoothingShare: 0.5,
  leastRoom: 0.015,
  clothed: ['belly', 'chest', 'neck', 'shoulderL', 'elbowL', 'wristL', 'shoulderR', 'elbowR', 'wristR'] as readonly Joint[],
  edge: 0.5,
  tuck: 0.3,
} as const;

export interface RobeShape {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
}

const JOINTS_AT = 4;
const WEIGHTS_AT = 8;
const FLARE_OF_BONE: readonly number[] = FIGURE_BONES.map((bone) => (bone.startsWith('wrist') ? 1 : bone.startsWith('elbow') ? ROBE.forearmShare : 0));

export function sleeveFlareOf(mesh: FigureMesh, vertex: number): number {
  const at = vertex * FIGURE_VERTEX_BYTES;
  let flare = 0;
  for (let k = 0; k < 4; k++) flare += (FLARE_OF_BONE[mesh.attributes[at + JOINTS_AT + k]!] ?? 0) * (mesh.attributes[at + WEIGHTS_AT + k]! / 255);
  return flare;
}

function neighbours(mesh: FigureMesh, spot: Uint32Array): readonly Set<number>[] {
  const around = Array.from({ length: mesh.vertexCount }, () => new Set<number>());
  for (let t = 0; t < mesh.indexCount; t += 3) {
    const corners = [spot[mesh.indices[t]!]!, spot[mesh.indices[t + 1]!]!, spot[mesh.indices[t + 2]!]!];
    corners.forEach((corner) => corners.filter((other) => other !== corner).forEach((other) => around[corner]!.add(other)));
  }
  return around;
}

function smoothed(mesh: FigureMesh, spot: Uint32Array): Float32Array {
  const around = neighbours(mesh, spot);
  let now = Float32Array.from(mesh.positions);
  for (let pass = 0; pass < ROBE.smoothingPasses; pass++) {
    const next = Float32Array.from(now);
    around.forEach((near, vertex) => {
      if (near.size === 0) return;
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        near.forEach((other) => (sum += now[other * 3 + k]!));
        next[vertex * 3 + k] = now[vertex * 3 + k]! + (sum / near.size - now[vertex * 3 + k]!) * ROBE.smoothingShare;
      }
    });
    now = next;
  }
  for (let vertex = 0; vertex < mesh.vertexCount; vertex++) for (let k = 0; k < 3; k++) now[vertex * 3 + k] = now[spot[vertex]! * 3 + k]!;
  return now;
}

export function robeShape(mesh: FigureMesh): RobeShape {
  const spot = firstVertexAtEachSpot(mesh);
  const skin = restNormals(mesh);
  const positions = smoothed(mesh, spot);
  const normals = restNormals({ ...mesh, positions: Float32Array.from(positions) });
  for (let vertex = 0; vertex < mesh.vertexCount; vertex++) {
    const at = vertex * 3;
    const loose = ROBE.ease + ROBE.sleeveFlare * sleeveFlareOf(mesh, vertex);
    for (let k = 0; k < 3; k++) positions[at + k]! += normals[at + k]! * loose;
    let room = 0;
    for (let k = 0; k < 3; k++) room += (positions[at + k]! - mesh.positions[at + k]!) * skin[at + k]!;
    if (room < ROBE.leastRoom) for (let k = 0; k < 3; k++) positions[at + k]! += skin[at + k]! * (ROBE.leastRoom - room);
  }
  return { positions, normals };
}
