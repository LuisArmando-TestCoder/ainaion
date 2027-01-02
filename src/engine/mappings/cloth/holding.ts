/** @central What keeps a garment on whoever wears it, through falls and somersaults. In the shape in which it came to rest some points lie on top of a limb and carry the rest; every point knows the nearest of these and how long the cloth is between them, `holdOn`. Wherever the body goes, no point may be further from where its carrier rides than the cloth is long, and a little `slack`. So it swings, flies up and folds over, and does not come off over the head. Cloth that has been pulled to the wrong side of a limb is known by threads that are drawn far too long. `strays` marks it and what lies round it; marked cloth is led back to where it rides, and the limbs, which are nothing to it at first, grow back to their full width as the mark fades. As long as threads stay too long the mark grows wider, until it holds the whole cloth, so no tangle stays. */
import { dot, mix, sub, type Vec3 } from '../../math/vec3.ts';
import type { Limb } from './cloth.ts';
import type { Threads } from './pulling.ts';

export const CLOTH_HOLDS = { rests: 0.03, upright: 0.6, slack: 0.08, gives: 1.04, strays: 2.6, spreads: 0.93, fades: 9, grows: 8, widest: 40, met: 0.04, free: 0.9 } as const;

export interface Hold {
  readonly carrier: Int32Array;
  readonly most: Float64Array;
}

function liesOnTop(at: Vec3, limbs: readonly Limb[]): boolean {
  return limbs.some(({ from, to, radiusFrom, radiusTo }) => {
    const run = sub(to, from);
    const along = Math.max(0, Math.min(1, dot(sub(at, from), run) / Math.max(1e-12, dot(run, run))));
    const off = sub(at, mix(from, to, along));
    const far = Math.sqrt(dot(off, off));
    return far < radiusFrom + (radiusTo - radiusFrom) * along + CLOTH_HOLDS.rests && off[1] > far * CLOTH_HOLDS.upright;
  });
}

export function holdOn(hung: Float64Array, { a, b, long }: Threads, limbs: readonly Limb[]): Hold {
  const points = hung.length / 3;
  const far = new Float64Array(points).fill(Infinity);
  const carrier = new Int32Array(points).fill(-1);
  for (let point = 0; point < points; point++) {
    if (!liesOnTop([hung[point * 3]!, hung[point * 3 + 1]!, hung[point * 3 + 2]!], limbs)) continue;
    far[point] = 0;
    carrier[point] = point;
  }
  const reaches = (from: number, to: number, metres: number): boolean => {
    if (far[from]! + metres >= far[to]! - 1e-9) return false;
    far[to] = far[from]! + metres;
    carrier[to] = carrier[from]!;
    return true;
  };
  for (let isLonger = true; isLonger; ) {
    isLonger = false;
    for (let thread = 0; thread < a.length; thread++) {
      const [there, back] = [reaches(a[thread]!, b[thread]!, long[thread]!), reaches(b[thread]!, a[thread]!, long[thread]!)];
      isLonger ||= there || back;
    }
  }
  return { carrier, most: far.map((metres) => metres * CLOTH_HOLDS.gives + CLOTH_HOLDS.slack) };
}

export function heldOn(at: Float64Array, light: Float64Array, { carrier, most }: Hold, was: Float64Array, now: Float64Array, share: number): void {
  for (let point = 0; point < carrier.length; point++) {
    const by = carrier[point]! * 3;
    if (by < 0 || light[point] === 0) continue;
    const k = point * 3;
    const x = was[by]! + (now[by]! - was[by]!) * share;
    const y = was[by + 1]! + (now[by + 1]! - was[by + 1]!) * share;
    const z = was[by + 2]! + (now[by + 2]! - was[by + 2]!) * share;
    const dx = at[k]! - x;
    const dy = at[k + 1]! - y;
    const dz = at[k + 2]! - z;
    const square = dx * dx + dy * dy + dz * dz;
    if (square <= most[point]! * most[point]!) continue;
    const keeps = most[point]! / Math.sqrt(square);
    at[k] = x + dx * keeps;
    at[k + 1] = y + dy * keeps;
    at[k + 2] = z + dz * keeps;
  }
}

export function straying(before: Float64Array | undefined, at: Float64Array, { a, b, long }: Threads, seconds: number, spreads: number): Float64Array | undefined {
  const keeps = Math.exp(-CLOTH_HOLDS.fades * seconds);
  const strays = before ? before.map((value) => (value * keeps > CLOTH_HOLDS.met / 2 ? value * keeps : 0)) : new Float64Array(at.length / 3);
  const grown = Math.exp((CLOTH_HOLDS.fades + CLOTH_HOLDS.grows) * seconds);
  let isAny = false;
  for (let thread = 0; thread < a.length; thread++) {
    const i = a[thread]!;
    const j = b[thread]!;
    const most = long[thread]! * CLOTH_HOLDS.strays;
    if ((at[i * 3]! - at[j * 3]!) ** 2 + (at[i * 3 + 1]! - at[j * 3 + 1]!) ** 2 + (at[i * 3 + 2]! - at[j * 3 + 2]!) ** 2 > most * most) strays[i] = strays[j] = Math.max(1, Math.min(CLOTH_HOLDS.widest, grown * Math.max(strays[i]!, strays[j]!)));
    const shared = Math.max(strays[i]!, strays[j]!) * spreads;
    isAny ||= strays[i]! + strays[j]! > 0;
    if (shared < CLOTH_HOLDS.met) continue;
    strays[i] = Math.max(strays[i]!, shared);
    strays[j] = Math.max(strays[j]!, shared);
  }
  return isAny ? strays : undefined;
}
