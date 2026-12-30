/** @central Numbers written with only as many bits as they need. The writer fills one byte after the other, and the reader takes the numbers out again in the same order. Whoever reads past the end gets zeros and is told so by `isWhole`, so a packet that was cut short is never taken for a true one. */
export interface BitWriter {
  readonly write: (value: number, width: number) => void;
  readonly bytes: () => Uint8Array<ArrayBuffer>;
}

export interface BitReader {
  readonly read: (width: number) => number;
  readonly isWhole: () => boolean;
}

const BYTE = 8;
const lowBits = (count: number): number => (1 << count) - 1;

export function createBitWriter(): BitWriter {
  const bytes: number[] = [];
  let room = 0;
  return {
    write: (value, width) => {
      for (let left = width; left > 0;) {
        if (room === 0) {
          bytes.push(0);
          room = BYTE;
        }
        const taken = Math.min(room, left);
        left -= taken;
        room -= taken;
        bytes[bytes.length - 1]! |= ((value >>> left) & lowBits(taken)) << room;
      }
    },
    bytes: () => new Uint8Array(bytes),
  };
}

export function createBitReader(bytes: Uint8Array): BitReader {
  let at = 0;
  return {
    read: (width) => {
      let value = 0;
      for (let left = width; left > 0;) {
        const room = BYTE - (at % BYTE);
        const taken = Math.min(room, left);
        const part = ((bytes[Math.floor(at / BYTE)] ?? 0) >>> (room - taken)) & lowBits(taken);
        value = value * 2 ** taken + part;
        left -= taken;
        at += taken;
      }
      return value;
    },
    isWhole: () => at <= bytes.length * BYTE,
  };
}
