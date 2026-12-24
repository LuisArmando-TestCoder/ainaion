/** @central Makes a far-off version of a surface. Vertices that share a small cell and face the same way become one, so a thin ribbon keeps both its sides and does not vanish. */
import { apart, mean } from './vectors.mjs';

function collapsed(faces, points, normals, cell) {
  const groups = new Map();
  points.forEach((point, vertex) => {
    const key = [...point.map((value) => Math.floor(value / cell)), ...normals[vertex].map((value) => (value > 0 ? 1 : 0))].join();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(vertex);
  });
  const keeper = new Uint32Array(points.length);
  groups.forEach((members) => {
    const middle = mean(members.map((vertex) => points[vertex]));
    const kept = members.reduce((best, vertex) => (apart(points[vertex], middle) < apart(points[best], middle) ? vertex : best));
    members.forEach((vertex) => (keeper[vertex] = kept));
  });
  const seen = new Set();
  return faces.map((face) => face.map((vertex) => keeper[vertex])).filter((face) => {
    const key = [...face].sort((a, b) => a - b).join();
    if (new Set(face).size < 3 || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function clusteredTo(triangles, faces, points, normals) {
  let [fine, coarse] = [0.001, 0.2];
  for (let pass = 0; pass < 14; pass++) {
    const cell = (fine + coarse) / 2;
    if (collapsed(faces, points, normals, cell).length > triangles) fine = cell;
    else coarse = cell;
  }
  return { faces: collapsed(faces, points, normals, coarse), error: coarse / 2 };
}
