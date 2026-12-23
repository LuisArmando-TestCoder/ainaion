/** @central The ruin's vertex bytes: its blocks are voxelized, greedy-meshed, and carried into the world. Each vertex is a world position, a world normal, the look of its stone and the stone's position in the ruin's own frame (for a grain that stays with the stone). */
import type { Vec3 } from '../math/vec3.ts';
import { fromRuinFrame, ruinCells, RUINS, STONE_LOOKS, stoneInCell, type Ruin } from '../world/ruins.ts';
import { greedyQuads, type Quad } from './greedy-mesh.ts';

export const RUIN_VERTEX_FLOATS = 10;
const TRIANGLES = [0, 1, 2, 0, 2, 3] as const;

export interface RuinMesh {
  readonly vertices: Float32Array;
  readonly vertexCount: number;
  readonly quads: number;
}

function normalOf(ruin: Ruin, quad: Quad): Vec3 {
  const axes = [ruin.right, ruin.up, ruin.forward] as const;
  const along = axes[quad.axis];
  return [along[0] * quad.facing, along[1] * quad.facing, along[2] * quad.facing];
}

export function ruinMesh(ruin: Ruin): RuinMesh {
  const cells = ruinCells(ruin.blocks);
  const quads = greedyQuads((x, y, z) => stoneInCell(ruin.blocks, x, y, z), cells.min, cells.size);
  const look = STONE_LOOKS.indexOf(ruin.look);
  const vertices = new Float32Array(quads.length * TRIANGLES.length * RUIN_VERTEX_FLOATS);
  quads.forEach((quad, index) => {
    const normal = normalOf(ruin, quad);
    TRIANGLES.forEach((corner, vertex) => {
      const local: Vec3 = [quad.corners[corner][0] * RUINS.cell, quad.corners[corner][1] * RUINS.cell, quad.corners[corner][2] * RUINS.cell];
      vertices.set([...fromRuinFrame(ruin, local), ...normal, ...local, look], (index * TRIANGLES.length + vertex) * RUIN_VERTEX_FLOATS);
    });
  });
  return { vertices, vertexCount: quads.length * TRIANGLES.length, quads: quads.length };
}

export function structuresMesh(ruins: readonly Ruin[]): RuinMesh {
  const meshes = ruins.map(ruinMesh);
  const vertices = new Float32Array(meshes.reduce((floats, mesh) => floats + mesh.vertices.length, 0));
  let at = 0;
  for (const mesh of meshes) {
    vertices.set(mesh.vertices, at);
    at += mesh.vertices.length;
  }
  return { vertices, vertexCount: meshes.reduce((count, mesh) => count + mesh.vertexCount, 0), quads: meshes.reduce((count, mesh) => count + mesh.quads, 0) };
}
