/** @central Remembers what was found under the last places that were asked about. Feet, limbs, walls and the camera ask for the same spot of ground again and again within one step, and never one after the other. What lies there may not change while it is remembered: whoever lays new ground asks with a new memory. */
export const ASKED_BEFORE = { kept: 1024, spread: 4096 } as const;

const slotOf = (x: number, z: number): number => (Math.imul(Math.floor(x * ASKED_BEFORE.spread), 0x9e3779b1) ^ Math.imul(Math.floor(z * ASKED_BEFORE.spread), 0x85ebca6b)) >>> 22;

export function askedBefore<Found>(find: (x: number, z: number) => Found): (x: number, z: number) => Found {
  const askedX = new Float64Array(ASKED_BEFORE.kept).fill(NaN);
  const askedZ = new Float64Array(ASKED_BEFORE.kept).fill(NaN);
  const found: Found[] = [];
  return (x, z) => {
    const slot = slotOf(x, z);
    if (askedX[slot] !== x || askedZ[slot] !== z) {
      found[slot] = find(x, z);
      askedX[slot] = x;
      askedZ[slot] = z;
    }
    return found[slot]!;
  };
}
