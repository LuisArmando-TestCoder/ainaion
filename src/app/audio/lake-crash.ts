/** @central What a lake does when something as heavy as a felled tree comes down in it slowly: the water is shoved aside as one deep push, breaks into white noise that opens and closes with the wave, rolls out and back in slower and duller swells, gulps shut over the hole and rains back down. `lakeCrash` decides what is heard and when, in seconds after the touch; `cascade` is the water that runs off afterwards. giant-voice.ts plays both. */
import type { Rng } from '../../engine/rng/index.ts';
import { type Bubble, drawBubble } from './bubbles.ts';

export const LAKE_CRASH = {
  fullDepth: 1.2,
  gentlest: 0.45,
  push: { level: 0.7, hertz: 58, fallsTo: 23, rises: 0.16, seconds: 2.4 },
  crash: { level: 1.7, at: 0.05, rises: 0.42, seconds: 1.9, hertz: 380, opensTo: 3800, closesTo: 420 },
  swells: { count: 3, every: 1.25, uneven: 0.25, level: 1.05, keeps: 0.62, rises: 0.62, seconds: 1.7, hertz: 240, opensTo: 1500, closesTo: 200, duller: 0.7 },
  gulps: { count: 7, from: 0.35, within: 1.5, smallest: 0.025, largest: 0.085, level: 0.34 },
  rain: { level: 0.3, after: 0.75 },
} as const;

export const RAIN = { drops: 260, within: 2.2, smallest: 0.0007, largest: 0.0035 } as const;

export const CASCADE = {
  rushHertz: 780,
  rushLevel: 0.5,
  hissHertz: 3600,
  hissLevel: 0.3,
  follows: 0.09,
  dripsPerSecond: 34,
  dripsLinger: 0.45,
  smallestDrip: 0.0011,
  largestDrip: 0.006,
  dripLevel: 0.4,
} as const;

export interface Swell {
  readonly at: number;
  readonly rises: number;
  readonly seconds: number;
  readonly level: number;
  readonly hertz: number;
  readonly opensTo: number;
  readonly closesTo: number;
}

export interface LakeCrash {
  readonly push: { readonly level: number; readonly hertz: number; readonly fallsTo: number; readonly rises: number; readonly seconds: number };
  readonly swells: readonly Swell[];
  readonly gulps: readonly Bubble[];
  readonly rain: { readonly at: number; readonly level: number };
}

export interface Cascade {
  readonly rush: number;
  readonly hiss: number;
  readonly drips: number;
}

export function lakeCrash(waterDepth: number, random: Rng): LakeCrash {
  const { push, crash, swells, gulps, rain, fullDepth, gentlest } = LAKE_CRASH;
  const weight = gentlest + (1 - gentlest) * Math.min(1, waterDepth / fullDepth);
  const uneven = (): number => 1 + (random() * 2 - 1) * swells.uneven;
  const rolling = Array.from({ length: swells.count }, (_, index): Swell => ({
    at: swells.every * (index + 0.6) * uneven(),
    rises: swells.rises * uneven(),
    seconds: swells.seconds * uneven(),
    level: swells.level * swells.keeps ** index * weight,
    hertz: swells.hertz * swells.duller ** index,
    opensTo: swells.opensTo * swells.duller ** index * uneven(),
    closesTo: swells.closesTo * swells.duller ** index,
  }));
  return {
    push: { ...push, level: push.level * weight },
    swells: [{ ...crash, level: crash.level * weight }, ...rolling],
    gulps: Array.from({ length: Math.round(gulps.count * weight) }, () => {
      const delay = gulps.from + random() * gulps.within;
      const { radius } = drawBubble(delay, gulps.smallest, gulps.largest * weight, random);
      return { delay, radius, loudness: gulps.level * weight * (0.5 + 0.5 * random()), rise: 1 };
    }),
    rain: { at: rain.after, level: rain.level * weight },
  };
}

export function rainDrops(random: Rng): readonly Bubble[] {
  return Array.from({ length: RAIN.drops }, () => drawBubble((random() + random()) * 0.5 * RAIN.within, RAIN.smallest, RAIN.largest, random));
}

export function cascade(shed: number): Cascade {
  return { rush: CASCADE.rushLevel * shed ** 1.3, hiss: CASCADE.hissLevel * shed ** 1.8, drips: shed > 0 ? CASCADE.dripsPerSecond * shed ** CASCADE.dripsLinger : 0 };
}
