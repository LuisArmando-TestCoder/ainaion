export const FIGURE_VERTEX_BYTES = 12;

export interface FigureMesh {
  readonly vertexCount: number;
  readonly indexCount: number;
  readonly positions: Float32Array;
  readonly attributes: Uint8Array;
  readonly indices: Uint16Array | Uint32Array;
}

export function parseFigureMesh(bytes: Uint8Array): FigureMesh {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const [vertexCount, indexCount] = new Uint32Array(buffer, 0, 2) as unknown as [number, number];
  const positionsStart = 8;
  const attributesStart = positionsStart + vertexCount * 12;
  const indicesStart = attributesStart + vertexCount * FIGURE_VERTEX_BYTES;
  const indices = vertexCount < 65536 ? new Uint16Array(buffer, indicesStart, indexCount) : new Uint32Array(buffer, indicesStart, indexCount);
  return {
    vertexCount,
    indexCount,
    positions: new Float32Array(buffer, positionsStart, vertexCount * 3),
    attributes: new Uint8Array(buffer, attributesStart, vertexCount * FIGURE_VERTEX_BYTES),
    indices,
  };
}

export function firstVertexAtEachSpot(mesh: FigureMesh): Uint32Array {
  const first = new Map<string, number>();
  return Uint32Array.from({ length: mesh.vertexCount }, (_, vertex) => {
    const spot = `${mesh.positions[vertex * 3]},${mesh.positions[vertex * 3 + 1]},${mesh.positions[vertex * 3 + 2]}`;
    const known = first.get(spot);
    if (known === undefined) first.set(spot, vertex);
    return known ?? vertex;
  });
}

export function restNormals(mesh: FigureMesh): Float32Array {
  const normals = new Float32Array(mesh.vertexCount * 3);
  const p = mesh.positions;
  const sameSpot = firstVertexAtEachSpot(mesh);
  for (let t = 0; t < mesh.indexCount; t += 3) {
    const [a, b, c] = [mesh.indices[t]!, mesh.indices[t + 1]!, mesh.indices[t + 2]!];
    const e1 = [p[b * 3]! - p[a * 3]!, p[b * 3 + 1]! - p[a * 3 + 1]!, p[b * 3 + 2]! - p[a * 3 + 2]!];
    const e2 = [p[c * 3]! - p[a * 3]!, p[c * 3 + 1]! - p[a * 3 + 1]!, p[c * 3 + 2]! - p[a * 3 + 2]!];
    const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
    for (const vertex of [a, b, c]) for (let k = 0; k < 3; k++) normals[sameSpot[vertex]! * 3 + k]! += n[k]!;
  }
  for (let v = 0; v < mesh.vertexCount; v++) for (let k = 0; k < 3; k++) normals[v * 3 + k] = normals[sameSpot[v]! * 3 + k]!;
  for (let v = 0; v < mesh.vertexCount; v++) {
    const l = Math.hypot(normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!) || 1;
    for (let k = 0; k < 3; k++) normals[v * 3 + k]! /= l;
  }
  return normals;
}
