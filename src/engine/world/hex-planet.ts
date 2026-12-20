import { buildGeodesic } from './geodesic.ts';

export interface HexGrid {
  readonly cellCount: number;
  readonly centers: Float64Array;
  readonly cornerStart: Uint32Array;
  readonly corners: Float64Array;
  readonly neighbors: Int32Array;
}

export function cellDegree(grid: HexGrid, cell: number): number {
  return grid.cornerStart[cell + 1]! - grid.cornerStart[cell]!;
}

export function cellCenter(grid: HexGrid, cell: number): [number, number, number] {
  return [grid.centers[cell * 3]!, grid.centers[cell * 3 + 1]!, grid.centers[cell * 3 + 2]!];
}

export function cellCorner(grid: HexGrid, cell: number, k: number): [number, number, number] {
  const degree = cellDegree(grid, cell);
  const index = (grid.cornerStart[cell]! + (((k % degree) + degree) % degree)) * 3;
  return [grid.corners[index]!, grid.corners[index + 1]!, grid.corners[index + 2]!];
}

export function cellNeighbor(grid: HexGrid, cell: number, k: number): number {
  const degree = cellDegree(grid, cell);
  return grid.neighbors[grid.cornerStart[cell]! + (((k % degree) + degree) % degree)]!;
}

function incidentTriangles(cellCount: number, triangles: Uint32Array): number[][] {
  const incident: number[][] = Array.from({ length: cellCount }, () => []);
  for (let t = 0; t < triangles.length / 3; t++) {
    for (let k = 0; k < 3; k++) incident[triangles[t * 3 + k]!]!.push(t);
  }
  return incident;
}

export function buildHexGrid(frequency: number): HexGrid {
  const { positions, triangles } = buildGeodesic(frequency);
  const cellCount = positions.length / 3;
  const incident = incidentTriangles(cellCount, triangles);
  const centroid = (t: number): [number, number, number] => {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let k = 0; k < 3; k++) {
      const v = triangles[t * 3 + k]! * 3;
      x += positions[v]!;
      y += positions[v + 1]!;
      z += positions[v + 2]!;
    }
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  };
  const cornerStart = new Uint32Array(cellCount + 1);
  for (let cell = 0; cell < cellCount; cell++) cornerStart[cell + 1] = cornerStart[cell]! + incident[cell]!.length;
  const corners = new Float64Array(cornerStart[cellCount]! * 3);
  const neighbors = new Int32Array(cornerStart[cellCount]!);

  for (let cell = 0; cell < cellCount; cell++) {
    const n: [number, number, number] = [positions[cell * 3]!, positions[cell * 3 + 1]!, positions[cell * 3 + 2]!];
    const helper: [number, number, number] = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const ux = n[1] * helper[2] - n[2] * helper[1];
    const uy = n[2] * helper[0] - n[0] * helper[2];
    const uz = n[0] * helper[1] - n[1] * helper[0];
    const ul = Math.hypot(ux, uy, uz);
    const u: [number, number, number] = [ux / ul, uy / ul, uz / ul];
    const v: [number, number, number] = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const fan = incident[cell]!.map((t) => {
      const c = centroid(t);
      return { t, c, angle: Math.atan2(c[0] * v[0] + c[1] * v[1] + c[2] * v[2], c[0] * u[0] + c[1] * u[1] + c[2] * u[2]) };
    });
    fan.sort((a, b) => a.angle - b.angle);
    const base = cornerStart[cell]!;
    fan.forEach((entry, k) => {
      corners.set(entry.c, (base + k) * 3);
      const next = fan[(k + 1) % fan.length]!.t;
      const shared = [0, 1, 2].map((i) => triangles[entry.t * 3 + i]!).find((vertex) => vertex !== cell && [0, 1, 2].some((i) => triangles[next * 3 + i] === vertex));
      neighbors[base + k] = shared ?? -1;
    });
  }
  return { cellCount, centers: positions, cornerStart, corners, neighbors };
}

export function nearestCell(grid: HexGrid, direction: readonly [number, number, number], hint: number): number {
  let cell = hint;
  let best = direction[0] * grid.centers[cell * 3]! + direction[1] * grid.centers[cell * 3 + 1]! + direction[2] * grid.centers[cell * 3 + 2]!;
  for (;;) {
    let improved = false;
    const start = grid.cornerStart[cell]!;
    const end = grid.cornerStart[cell + 1]!;
    for (let i = start; i < end; i++) {
      const candidate = grid.neighbors[i]!;
      const score = direction[0] * grid.centers[candidate * 3]! + direction[1] * grid.centers[candidate * 3 + 1]! + direction[2] * grid.centers[candidate * 3 + 2]!;
      if (score > best) {
        best = score;
        cell = candidate;
        improved = true;
      }
    }
    if (!improved) return cell;
  }
}

export function meanCellWidth(frequency: number, radius: number): number {
  const cellCount = 10 * frequency * frequency + 2;
  return Math.sqrt((4 * Math.PI * radius * radius) / cellCount);
}
