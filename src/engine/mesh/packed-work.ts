/** @central A built work as the graphics card likes it best: every corner once, in PACKED_WORK_BYTES instead of the forty bytes it is shaped in, and the triangles as indices into them. The place and the matter code keep their full precision, the normal is folded flat onto the square of an octahedron and `unfoldedNormal` opens it again in the shader, and the colour, which must lie between none and one, takes sixteen bits a channel. The triangles keep their order. */
import { shareCorners } from './cave/shared-corners.ts';
import { WORK_VERTEX_FLOATS } from './work-shapes.ts';

export const PACKED_WORK_BYTES = 28;

const PLACE_AND_CODE = [0, 1, 2, 9] as const;
const PAINT = [6, 7, 8] as const;
const NORMAL_AT = 16;
const PAINT_AT = 20;
const SNORM_16 = 32767;
const UNORM_16 = 65535;
const MOST_IN_16_BITS = 65536;

export type CornerIndices = Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;

export interface PackedWork {
  readonly vertices: ArrayBuffer;
  readonly indices: CornerIndices;
}

const signOf = (value: number): number => (value < 0 ? -1 : 1);

export function foldedNormal(x: number, y: number, z: number): readonly [number, number] {
  const size = Math.abs(x) + Math.abs(y) + Math.abs(z);
  if (size === 0) return [0, 0];
  const [across, along] = [x / size, z / size];
  return y >= 0 ? [across, along] : [(1 - Math.abs(along)) * signOf(across), (1 - Math.abs(across)) * signOf(along)];
}

export const UNFOLDED_NORMAL_WGSL = `
fn unfoldedNormal(folded: vec2f) -> vec3f {
  let up = 1.0 - abs(folded.x) - abs(folded.y);
  let under = max(-up, 0.0);
  let flat_ = folded - select(vec2f(-under), vec2f(under), folded >= vec2f(0.0));
  return normalize(vec3f(flat_.x, up, flat_.y));
}
`;

const inFewestBytes = (indices: Uint32Array<ArrayBuffer>, corners: number): CornerIndices => (corners <= MOST_IN_16_BITS ? new Uint16Array(indices) : indices);

export function packedWork(mesh: Float32Array<ArrayBuffer>): PackedWork {
  const { vertices: shared, indices } = shareCorners(mesh, WORK_VERTEX_FLOATS);
  const corners = shared.length / WORK_VERTEX_FLOATS;
  const vertices = new ArrayBuffer(corners * PACKED_WORK_BYTES);
  const view = new DataView(vertices);
  for (let corner = 0; corner < corners; corner++) {
    const from = corner * WORK_VERTEX_FLOATS;
    const to = corner * PACKED_WORK_BYTES;
    PLACE_AND_CODE.forEach((part, index) => view.setFloat32(to + index * 4, shared[from + part]!, true));
    foldedNormal(shared[from + 3]!, shared[from + 4]!, shared[from + 5]!).forEach((value, index) => view.setInt16(to + NORMAL_AT + index * 2, Math.round(value * SNORM_16), true));
    PAINT.forEach((part, index) => view.setUint16(to + PAINT_AT + index * 2, Math.round(shared[from + part]! * UNORM_16), true));
  }
  return { vertices, indices: inFewestBytes(indices, corners) };
}

export function placesOf(mesh: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const places = new Float32Array((mesh.length / WORK_VERTEX_FLOATS) * 3);
  for (let corner = 0; corner * WORK_VERTEX_FLOATS < mesh.length; corner++) places.set(mesh.subarray(corner * WORK_VERTEX_FLOATS, corner * WORK_VERTEX_FLOATS + 3), corner * 3);
  return places;
}
