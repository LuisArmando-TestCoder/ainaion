/** @central Turns loose triangles into shared corners and the order to join them, so each corner is worked out once. */
export interface IndexedTriangles {
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
}

export function indexed(triangles: Float32Array, floats: number): IndexedTriangles {
  const seen = new Map<string, number>();
  const kept: number[] = [];
  const indices = Array.from({ length: triangles.length / floats }, (_, corner) => {
    const place = [...triangles.subarray(corner * floats, (corner + 1) * floats)];
    const key = place.map((value) => value.toFixed(5)).join();
    const found = seen.get(key);
    if (found !== undefined) return found;
    seen.set(key, seen.size);
    kept.push(...place);
    return seen.size - 1;
  });
  return { vertices: new Float32Array(kept), indices: new Uint32Array(indices) };
}

export function gridIndices(side: number): Uint32Array {
  const corner = (x: number, y: number): number => y * (side + 1) + x;
  return new Uint32Array(Array.from({ length: side * side }, (_, quad) => {
    const [x, y] = [quad % side, Math.floor(quad / side)];
    return [corner(x, y), corner(x + 1, y), corner(x, y + 1), corner(x, y + 1), corner(x + 1, y), corner(x + 1, y + 1)];
  }).flat());
}
