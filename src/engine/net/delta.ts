/** @central A row of whole numbers told as what has changed since a row the other side already has. The numbers go in threes, as places do. Three that stayed the same cost one bit, and three that moved cost as many bits as the largest of their moves needs. Without an earlier row everything counts from zero. */
import type { BitReader, BitWriter } from './bits.ts';

const TOGETHER = 3;
const WIDTH_BITS = 5;

const unsigned = (change: number): number => ((change << 1) ^ (change >> 31)) >>> 0;
const signed = (value: number): number => (value >>> 1) ^ -(value & 1);

export function writeDelta(writer: BitWriter, fields: Int32Array, since: Int32Array): void {
  for (let start = 0; start < fields.length; start += TOGETHER) {
    const changes = Array.from(fields.subarray(start, start + TOGETHER), (value, index) => unsigned((value - since[start + index]!) | 0));
    const width = 32 - Math.clz32(Math.max(...changes));
    writer.write(Number(width > 0), 1);
    if (width === 0) continue;
    writer.write(width - 1, WIDTH_BITS);
    changes.forEach((change) => writer.write(change, width));
  }
}

export function readDelta(reader: BitReader, since: Int32Array): Int32Array {
  const fields = new Int32Array(since);
  for (let start = 0; start < fields.length; start += TOGETHER) {
    if (reader.read(1) === 0) continue;
    const width = reader.read(WIDTH_BITS) + 1;
    for (let at = start; at < Math.min(start + TOGETHER, fields.length); at++) fields[at]! += signed(reader.read(width));
  }
  return fields;
}
