/** @central Remembers what was worked out for a place, for numbers that depend only on where one asks and are asked again and again for the same spots, as when stone is asked point above point. A new place simply takes the seat of an old one, so nothing grows. The answers are the very same as without it. */
const SEATS = 2 ** 14;
const PER_METRE = 64;
const [MIXES_X, MIXES_Z] = [0x9e3779b1, 0x85ebca6b] as const;
const SPREAD = 32 - Math.log2(SEATS);

export function keptByPlace<Told>(tell: (x: number, z: number) => Told): (x: number, z: number) => Told {
  const [xs, zs] = [new Float64Array(SEATS).fill(NaN), new Float64Array(SEATS).fill(NaN)];
  const told: Told[] = [];
  return (x, z) => {
    const seat = (Math.imul(x * PER_METRE, MIXES_X) ^ Math.imul(z * PER_METRE, MIXES_Z)) >>> SPREAD;
    if (xs[seat] === x && zs[seat] === z) return told[seat]!;
    const fresh = tell(x, z);
    xs[seat] = x;
    zs[seat] = z;
    told[seat] = fresh;
    return fresh;
  };
}

export function keptAtPoint(tell: (x: number, y: number, z: number) => number): (x: number, y: number, z: number) => number {
  let [atX, atY, atZ, told] = [NaN, NaN, NaN, 0];
  return (x, y, z) => {
    if (x !== atX || y !== atY || z !== atZ) {
      told = tell(x, y, z);
      atX = x;
      atY = y;
      atZ = z;
    }
    return told;
  };
}
