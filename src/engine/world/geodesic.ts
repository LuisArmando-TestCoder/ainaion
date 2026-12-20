export interface Geodesic {
  readonly positions: Float64Array;
  readonly triangles: Uint32Array;
}

const T = (1 + Math.sqrt(5)) / 2;
const ICOSAHEDRON_VERTICES = [
  [-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0],
  [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T],
  [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1],
] as const;
const ICOSAHEDRON_FACES = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
] as const;

export function geodesicVertexCount(frequency: number): number {
  return 10 * frequency * frequency + 2;
}

export function buildGeodesic(frequency: number): Geodesic {
  const positions: number[] = [];
  const triangles: number[] = [];
  const lookup = new Map<string, number>();
  const vertexAt = (x: number, y: number, z: number): number => {
    const l = Math.hypot(x, y, z);
    const nx = x / l;
    const ny = y / l;
    const nz = z / l;
    const key = `${Math.round(nx * 1e7)},${Math.round(ny * 1e7)},${Math.round(nz * 1e7)}`;
    const known = lookup.get(key);
    if (known !== undefined) return known;
    const index = positions.length / 3;
    positions.push(nx, ny, nz);
    lookup.set(key, index);
    return index;
  };
  for (const [ia, ib, ic] of ICOSAHEDRON_FACES) {
    const a = ICOSAHEDRON_VERTICES[ia];
    const b = ICOSAHEDRON_VERTICES[ib];
    const c = ICOSAHEDRON_VERTICES[ic];
    const row: number[][] = [];
    for (let i = 0; i <= frequency; i++) {
      row.push([]);
      for (let j = 0; j <= frequency - i; j++) {
        const u = i / frequency;
        const v = j / frequency;
        row[i]!.push(
          vertexAt(
            a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v,
            a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v,
            a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v,
          ),
        );
      }
    }
    for (let i = 0; i < frequency; i++) {
      for (let j = 0; j < frequency - i; j++) {
        triangles.push(row[i]![j]!, row[i + 1]![j]!, row[i]![j + 1]!);
        if (i + j < frequency - 1) triangles.push(row[i + 1]![j]!, row[i + 1]![j + 1]!, row[i]![j + 1]!);
      }
    }
  }
  return { positions: new Float64Array(positions), triangles: new Uint32Array(triangles) };
}
