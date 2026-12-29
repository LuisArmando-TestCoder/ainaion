/** @central Turns a block of numbers, above zero in rock and below in air, into a smooth skin of triangles: one corner in every little cell the surface passes through, placed at the middle of the crossings, and one square over every crossed edge. Two blocks that share their border numbers meet without a gap: `cells` names the little cell of every corner, so whoever joins them knows a corner by its cell and not by where it happens to round to. */

export interface NumberBlock {
  readonly across: number;
  readonly tall: number;
  readonly away: number;
  readonly values: Float32Array;
}

export interface SurfaceNet {
  readonly corners: Float32Array;
  readonly normals: Float32Array;
  readonly triangles: Uint32Array;
  readonly cells: Uint32Array;
}

export function surfaceNet({ across, tall, away, values }: NumberBlock): SurfaceNet {
  const [stepY, stepZ] = [across, across * tall];
  const steps = [1, stepY, stepZ] as const;
  const cornerOf = new Int32Array(values.length).fill(-1);
  const corners: number[] = [];
  const normals: number[] = [];
  const cells: number[] = [];
  const eight = new Float64Array(8);
  for (let k = 0; k < away - 1; k++) {
    for (let j = 0; j < tall - 1; j++) {
      for (let i = 0; i < across - 1; i++) {
        const at = i + j * stepY + k * stepZ;
        let rock = 0;
        for (let corner = 0; corner < 8; corner++) {
          eight[corner] = values[at + (corner & 1) + ((corner >> 1) & 1) * stepY + ((corner >> 2) & 1) * stepZ]!;
          if (eight[corner]! > 0) rock++;
        }
        if (rock === 0 || rock === 8) continue;
        let [x, y, z, crossed] = [0, 0, 0, 0];
        for (let corner = 0; corner < 8; corner++) {
          for (const bit of [1, 2, 4]) {
            if (corner & bit) continue;
            const [a, b] = [eight[corner]!, eight[corner | bit]!];
            if (a > 0 === b > 0) continue;
            const share = a / (a - b);
            x += (corner & 1) + (bit === 1 ? share : 0);
            y += ((corner >> 1) & 1) + (bit === 2 ? share : 0);
            z += ((corner >> 2) & 1) + (bit === 4 ? share : 0);
            crossed++;
          }
        }
        const slope = [0, 0, 0];
        for (let corner = 0; corner < 8; corner++) for (const axis of [0, 1, 2]) slope[axis]! += (corner >> axis) & 1 ? eight[corner]! : -eight[corner]!;
        const size = -Math.hypot(slope[0]!, slope[1]!, slope[2]!) || -1;
        cornerOf[at] = corners.length / 3;
        cells.push(at);
        corners.push(i + x / crossed, j + y / crossed, k + z / crossed);
        normals.push(slope[0]! / size, slope[1]! / size, slope[2]! / size);
      }
    }
  }
  const triangles: number[] = [];
  const last = [across - 2, tall - 2, away - 2];
  for (let k = 0; k < away - 1; k++) {
    for (let j = 0; j < tall - 1; j++) {
      for (let i = 0; i < across - 1; i++) {
        const at = i + j * stepY + k * stepZ;
        const isRock = values[at]! > 0;
        const here = [i, j, k];
        for (const axis of [0, 1, 2]) {
          const [second, third] = [(axis + 1) % 3, (axis + 2) % 3];
          if (here[axis]! >= last[axis]! || here[second] === 0 || here[third] === 0) continue;
          if (isRock === values[at + steps[axis]!]! > 0) continue;
          const [b, c] = [steps[second]!, steps[third]!];
          const [p, q, r, s] = [cornerOf[at - b - c]!, cornerOf[at - c]!, cornerOf[at]!, cornerOf[at - b]!];
          if (isRock) triangles.push(p, q, r, p, r, s);
          else triangles.push(p, r, q, p, s, r);
        }
      }
    }
  }
  return { corners: new Float32Array(corners), normals: new Float32Array(normals), triangles: new Uint32Array(triangles), cells: new Uint32Array(cells) };
}
