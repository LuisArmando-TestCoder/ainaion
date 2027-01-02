/** @central How much work the fires of one picture may be. The cost of a fire grows with the pixels it covers, and a body that burns before the eye covers them all, so a picture has a fixed number of rays to spend. A small fire gets a ray for every pixel. The large ones share what is left: they are walked in a smaller picture, as many times smaller as it takes, and the picture is enlarged against the depth of the scene. `raysOf` counts what an allotment spends. */
export const FIRE_BUDGET = { rays: 80_000, smallUnder: 2500, smallsTake: 0.2, leastDivisor: 2 } as const;

export interface FireAsked {
  readonly covers: number;
  readonly isCalm: boolean;
}

export interface FireAllotment {
  readonly isSharp: readonly boolean[];
  readonly divisor: number;
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

export function allottedRays(asked: readonly FireAsked[]): FireAllotment {
  let left = FIRE_BUDGET.rays * FIRE_BUDGET.smallsTake;
  const isSharp = asked.map(({ covers, isCalm }) => {
    const fits = isCalm || covers <= Math.min(left, FIRE_BUDGET.smallUnder);
    if (fits) left -= covers;
    return fits;
  });
  const large = sum(asked.filter((_, nth) => !isSharp[nth]).map(({ covers }) => covers));
  return { isSharp, divisor: Math.max(FIRE_BUDGET.leastDivisor, Math.ceil(Math.sqrt(large / (FIRE_BUDGET.rays * (1 - FIRE_BUDGET.smallsTake))))) };
}

export const raysOf = (asked: readonly FireAsked[], { isSharp, divisor }: FireAllotment): number => sum(asked.map(({ covers }, nth) => (isSharp[nth] ? covers : covers / divisor ** 2)));
