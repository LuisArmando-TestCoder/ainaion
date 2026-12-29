/** @central The mist of a hidden forest and the light that lives in it. Mist comes in micro-seasons, spells of a few days that keep no calendar and ask nothing of the hour. Where the mist lies, a low sun turns the whole air warm; without it the same hour is clear and far-sighted, and only pools of mist stay in the low valleys. Whoever wants the mist asks `daysUntilMist` how many whole days to let pass, so the hour stays as it is. The bank has a top, and whoever climbs over it looks down on a sea of clouds. */
import { smoothstep } from '../../math/smoothstep.ts';
import { mix, type Vec3 } from '../../math/vec3.ts';
import { gradientNoise3 } from '../noise.ts';

export interface AirLight {
  readonly sun: Vec3;
  readonly skyHigh: Vec3;
  readonly skyLow: Vec3;
}

export const MIST_SPELLS = { days: 5, arrives: -0.12, settles: 0.3, detail: 0.3 } as const;

export const MIST_BANK = { top: 46, rolls: 17, soft: 6, thick: 0.016, across: 105 } as const;

export const MIST_POOLS = { top: 15, rolls: 13, soft: 6, thick: 0.007, across: 90 } as const;

export const MIST_HOURS = { night: [-0.2, -0.04], day: [0.22, 0.5] } as const;

export const CLEAR_LIGHT = {
  night: { sun: [0.05, 0.09, 0.17], skyHigh: [0.012, 0.028, 0.07], skyLow: [0.016, 0.04, 0.085] },
  low: { sun: [8.2, 5, 2.6], skyHigh: [0.17, 0.165, 0.27], skyLow: [0.36, 0.25, 0.21] },
  day: { sun: [9, 7.4, 5.4], skyHigh: [0.2, 0.36, 0.72], skyLow: [0.33, 0.38, 0.44] },
} as const satisfies Record<string, AirLight>;

export const MISTY_LIGHT = {
  night: { sun: [0.07, 0.13, 0.24], skyHigh: [0.03, 0.07, 0.16], skyLow: [0.045, 0.1, 0.2] },
  low: { sun: [8.6, 4.1, 1.75], skyHigh: [0.15, 0.115, 0.25], skyLow: [0.31, 0.17, 0.2] },
  day: { sun: [7, 6.2, 5], skyHigh: [0.3, 0.36, 0.46], skyLow: [0.38, 0.4, 0.42] },
} as const satisfies Record<keyof typeof CLEAR_LIGHT, AirLight>;

export function mistOn(day: number, seed: number): number {
  const swell = gradientNoise3(day / MIST_SPELLS.days, 0.5, 0.5, seed) + MIST_SPELLS.detail * gradientNoise3((day * 3) / MIST_SPELLS.days, 7.5, 0.5, seed);
  return smoothstep(MIST_SPELLS.arrives, MIST_SPELLS.settles, swell);
}

export const MIST_WANTED = { least: 0.85, within: 60 } as const;

export function daysUntilMist(day: number, seed: number, { least, within }: { readonly least: number; readonly within: number } = MIST_WANTED): number {
  return Array.from({ length: within }, (_, days) => days).find((days) => mistOn(day + days, seed) >= least) ?? 0;
}

export function hourShares(sunHeight: number): Readonly<Record<keyof typeof CLEAR_LIGHT, number>> {
  const night = 1 - smoothstep(...MIST_HOURS.night, sunHeight);
  const day = smoothstep(...MIST_HOURS.day, sunHeight);
  return { night, day, low: 1 - night - day };
}

export function airLight(sunHeight: number, mist: number): AirLight {
  const shares = hourShares(sunHeight);
  const blended = (part: keyof AirLight): Vec3 => (Object.keys(shares) as (keyof typeof shares)[]).reduce<Vec3>((sum, hour) => {
    const paint = mix(CLEAR_LIGHT[hour][part], MISTY_LIGHT[hour][part], mist);
    return [sum[0] + paint[0] * shares[hour], sum[1] + paint[1] * shares[hour], sum[2] + paint[2] * shares[hour]];
  }, [0, 0, 0]);
  return { sun: blended('sun'), skyHigh: blended('skyHigh'), skyLow: blended('skyLow') };
}

export type MistBank = Readonly<Record<keyof typeof MIST_BANK, number>>;

export function bankOf(mist: number): MistBank {
  const between = (part: keyof MistBank): number => MIST_POOLS[part] + (MIST_BANK[part] - MIST_POOLS[part]) * mist;
  return { top: between('top'), rolls: between('rolls'), soft: between('soft'), thick: between('thick'), across: between('across') };
}

export function isAboveMist(height: number, mist: number): boolean {
  const { top, rolls } = bankOf(mist);
  return height > top + rolls;
}
