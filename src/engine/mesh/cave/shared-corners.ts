/** @central Finds the corners that triangles have in common, so that the graphics card moves each corner once instead of once for every triangle that touches it. The place of a corner in the indices is its place in the mesh given, so a body keeps its first and its count. */
export interface SharedCorners {
  readonly vertices: Float32Array<ArrayBuffer>;
  readonly indices: Uint32Array<ArrayBuffer>;
}

export function shareCorners(vertices: Float32Array<ArrayBuffer>, floats: number): SharedCorners {
  const count = vertices.length / floats;
  const bits = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
  const slots = new Int32Array(2 ** Math.ceil(Math.log2(count * 2 + 1))).fill(-1);
  const kept = new Float32Array(vertices.length);
  const keptBits = new Uint32Array(kept.buffer);
  const indices = new Uint32Array(count);
  let own = 0;
  for (let corner = 0; corner < count; corner++) {
    const from = corner * floats;
    let hash = 2166136261;
    for (let part = 0; part < floats; part++) hash = Math.imul(hash ^ bits[from + part]!, 16777619) ^ (hash >>> 15);
    let slot = (hash >>> 0) & (slots.length - 1);
    const isSame = (other: number): boolean => {
      for (let part = 0; part < floats; part++) if (keptBits[other * floats + part] !== bits[from + part]) return false;
      return true;
    };
    while (slots[slot]! >= 0 && !isSame(slots[slot]!)) slot = (slot + 1) & (slots.length - 1);
    if (slots[slot]! < 0) {
      slots[slot] = own;
      keptBits.set(bits.subarray(from, from + floats), own * floats);
      own += 1;
    }
    indices[corner] = slots[slot]!;
  }
  return { vertices: kept.slice(0, own * floats), indices };
}
