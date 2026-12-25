/** @central Many small vectors kept in little room. A list of them, all of one width, goes into one block of single floats, a sixth of what the list takes, and can be read back at any time. */
export function keepTuples<T extends readonly number[]>(tuples: readonly T[]): () => T[] {
  const count = tuples.length;
  const width = tuples[0]?.length ?? 0;
  const packed = new Float32Array(count * width);
  tuples.forEach((tuple, index) => packed.set(tuple, index * width));
  return () => Array.from({ length: count }, (_, index) => Array.from(packed.subarray(index * width, (index + 1) * width)) as readonly number[] as T);
}
