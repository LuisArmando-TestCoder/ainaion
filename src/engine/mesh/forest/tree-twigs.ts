/** @central The twigs that carry the leaves of a tree. Every spray of leaves is tied to the nearest wood, be it a bough or a twig that was tied before it, the nearest sprays first, so twigs fork as they do in a real crown and no leaf ever floats. A twig begins as thick as what it leaves ends. */
import type { Patient } from '../../math/patience.ts';
import type { Vec3 } from '../../math/vec3.ts';

export const TWIGS = { thickest: 0.013, thins: 0.72, thinnest: 0.0028, atOnce: 60 } as const;

export interface Holder {
  readonly at: Vec3;
  readonly girth: number;
}

export interface Twig {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly girths: readonly [foot: number, tip: number];
}

const apart = (a: Vec3, b: Vec3): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

export function* twigsTo(sprays: readonly Vec3[], holders: readonly Holder[]): Patient<readonly Twig[]> {
  if (holders.length === 0) return [];
  const [nearest, metres] = [new Array<Holder>(sprays.length).fill(holders[0]!), new Float64Array(sprays.length).fill(Infinity)];
  const offer = (holder: Holder): void => sprays.forEach((spray, index) => {
    const far = apart(spray, holder.at);
    if (far < metres[index]!) [metres[index], nearest[index]] = [far, holder];
  });
  for (const [index, holder] of holders.entries()) {
    offer(holder);
    if (index % TWIGS.atOnce === 0) yield;
  }
  const waiting = new Set(sprays.keys());
  const twigs: Twig[] = [];
  while (waiting.size > 0) {
    let next = -1;
    for (const index of waiting) if (next < 0 || metres[index]! < metres[next]!) next = index;
    waiting.delete(next);
    const from = nearest[next]!;
    const foot = Math.min(TWIGS.thickest, from.girth);
    const tip = Math.max(TWIGS.thinnest, foot * TWIGS.thins);
    twigs.push({ from: from.at, to: sprays[next]!, girths: [foot, tip] });
    offer({ at: sprays[next]!, girth: tip });
    if (twigs.length % TWIGS.atOnce === 0) yield;
  }
  return twigs;
}
