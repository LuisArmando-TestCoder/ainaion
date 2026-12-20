export interface Mesh {
  readonly vertices: Float32Array;
  readonly indices: Uint16Array;
}

const RINGS = 8;
const SLICES = 14;

export function createCapsuleMesh(): Mesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  const ringsTotal = RINGS * 2 + 2;
  for (let ring = 0; ring < ringsTotal; ring++) {
    const upper = ring <= RINGS;
    const latitude = upper ? Math.PI / 2 - (ring / RINGS) * (Math.PI / 2) : -((ring - RINGS - 1) / RINGS) * (Math.PI / 2);
    for (let slice = 0; slice <= SLICES; slice++) {
      const longitude = (slice / SLICES) * Math.PI * 2;
      vertices.push(Math.cos(latitude) * Math.cos(longitude), Math.sin(latitude), Math.cos(latitude) * Math.sin(longitude), upper ? 1 : 0);
    }
  }
  const stride = SLICES + 1;
  for (let ring = 0; ring < ringsTotal - 1; ring++) {
    for (let slice = 0; slice < SLICES; slice++) {
      const a = ring * stride + slice;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}
