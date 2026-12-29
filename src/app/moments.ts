/** @central The moments that matter, and how much. Brass and deep bass belong to them alone. A moment that happens once, such as a take-off, swells, holds and sinks by itself. A moment that is a place, such as coming nearer to the tree of light, lasts as long as it is true. `step` returns the greatest of them, and never jumps. Change here what is important. */
export const MOMENTS = {
  giantSeen: { power: 0.9, holds: 12 },
  giantMeets: { power: 1, holds: 18 },
  wendigoSeen: { power: 0.45, holds: 10 },
  sanctuaryRises: { power: 0.9, holds: 6 },
  collision: { power: 1, holds: 9 },
  shipIsWhole: { power: 0.9, holds: 8 },
  takesOff: { power: 1, holds: 12 },
  leaps: { power: 1, holds: 14 },
  staysBeyond: { power: 0.8, holds: 6 },
  wendigoTurns: { power: 1, holds: 10 },
  looksThrough: { power: 0.6, holds: 4 },
} as const satisfies Record<string, { readonly power: number; readonly holds: number }>;

export type MomentName = keyof typeof MOMENTS;

export const MOMENT_SWELL = { risesSeconds: 1.8, sinksSeconds: 5, sinksAtOnceSeconds: 0.7 } as const;

export interface Moments {
  readonly begin: (name: MomentName) => void;
  readonly step: (lasting: number, isCutShort: boolean, seconds: number) => number;
}

export function createMoments(): Moments {
  const left = new Map<MomentName, number>();
  let power = 0;
  return {
    begin: (name) => void left.set(name, MOMENTS[name].holds),
    step: (lasting, isCutShort, seconds) => {
      if (isCutShort) left.clear();
      let goal = isCutShort ? 0 : lasting;
      for (const [name, remaining] of left) {
        goal = Math.max(goal, MOMENTS[name].power);
        if (remaining > seconds) left.set(name, remaining - seconds);
        else left.delete(name);
      }
      const over = isCutShort ? MOMENT_SWELL.sinksAtOnceSeconds : goal > power ? MOMENT_SWELL.risesSeconds : MOMENT_SWELL.sinksSeconds;
      power = goal + (power - goal) * Math.exp(-seconds / over);
      return power;
    },
  };
}
