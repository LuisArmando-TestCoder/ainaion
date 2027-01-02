/** @central Who bears a body's weight. A body rests on holds, each with a place and how much it is `able` to take, from 0 for one that only touches to 1 for one that stands firm. `borneBy` shares the weight among them so that it balances over them: a hold under the weight takes most, one far off takes little, none ever pulls upward, and a hold that is coming or going takes its load on or gives it up smoothly. What no hold can balance is left to whatever else carries the body, such as water. */
import { dot, sub, type Vec3 } from '../../math/vec3.ts';

export interface Hold {
  readonly at: Vec3;
  readonly able: number;
}

export interface Borne {
  readonly centre: Vec3;
  readonly share: number;
}

export const BEARING = { balances: 25, spreads: 0.05, sweeps: 14 } as const;

const flat = ([x, , z]: Vec3): Vec3 => [x, 0, z];

export function borneBy(holds: readonly Hold[], { centre, share }: Borne): readonly number[] {
  const { balances, spreads, sweeps } = BEARING;
  const arms = holds.map(({ at }) => flat(sub(at, centre)));
  const loads = holds.map(() => 0);
  for (let sweep = 0; sweep < sweeps; sweep++) {
    holds.forEach(({ able }, nth) => {
      const arm = arms[nth]!;
      const others = loads.map((load, other) => (other === nth ? 0 : load));
      const left = share - others.reduce((sum, load) => sum + load, 0);
      const turning = others.reduce((sum, load, other) => sum + load * dot(arms[other]!, arm), 0);
      const yields = 1 + balances * dot(arm, arm) + spreads / Math.max(1e-6, able);
      loads[nth] = Math.max(0, (left - balances * turning) / yields);
    });
  }
  return loads;
}
