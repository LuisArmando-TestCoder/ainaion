/** @central What a limb does to the water, turned into bubbles. Going in, it slaps the surface, drags a pocket of air down that closes and rings low, and throws up spray. Pushing through, it stirs bubbles as fast as it moves. Coming out, it sheds water, then drips until it is dry. Deeper water holds larger bubbles, so it sounds lower; DEEP_TONE keeps the bass of a deep stroke in check and brings its middle forward. WATER_STEPS holds every knob. */
import type { LimbInWater } from '../../engine/physics/index.ts';
import { drawBubble, type Bubble, type Slap } from './bubbles.ts';

export const WATER_STEPS = {
  level: 0.42,
  hardestSpeed: 3.2,
  smallestRadius: 0.0006,
  shallowRadius: 0.0022,
  radiusPerMetre: 0.022,
  largestRadius: 0.011,
  slapLevel: 0.55,
  slapHertz: 900,
  slapHertzPerStrength: 2600,
  slapSeconds: 0.007,
  pocketDelay: 0.035,
  pocketSpread: 0.05,
  pockets: 3,
  spray: 46,
  spraySeconds: 0.075,
  stirred: 300,
  stirringSpeed: 1.8,
  stirringDepth: 0.14,
  shed: 22,
  shedSeconds: 0.12,
  drips: 24,
  dripsDrySeconds: 0.32,
  dripRadius: 0.0026,
  swishLevel: 0.07,
  swishHertz: 420,
  swishHertzPerSpeed: 260,
} as const;

export const DEEP_TONE = { fullDepth: 0.85, bassHertz: 520, bassDecibels: -15, middleHertz: 1300, middleSharpness: 0.7, middleDecibels: 3 } as const;

export interface Tone {
  readonly bassDecibels: number;
  readonly middleDecibels: number;
}

export function toneAt(waterDepth: number): Tone {
  const deep = share(waterDepth, DEEP_TONE.fullDepth);
  return { bassDecibels: DEEP_TONE.bassDecibels * deep, middleDecibels: DEEP_TONE.middleDecibels * deep };
}

export interface WaterSound {
  readonly bubbles: readonly Bubble[];
  readonly slap: Slap | null;
  readonly swishLevel: number;
  readonly swishHertz: number;
}

export interface Wetness {
  readonly dripping: number;
}

export const DRY_LIMB: Wetness = { dripping: 0 };

type Random = () => number;

const share = (value: number, full: number): number => Math.min(1, Math.max(0, value / full));

export function largestBubble(depth: number): number {
  return Math.min(WATER_STEPS.largestRadius, WATER_STEPS.shallowRadius + WATER_STEPS.radiusPerMetre * Math.max(0, depth));
}

function scattered(count: number, seconds: number, largest: number, random: Random): readonly Bubble[] {
  return Array.from({ length: Math.round(count) }, () => drawBubble(-Math.log(1 - random() * 0.98) * seconds, WATER_STEPS.smallestRadius, largest, random));
}

function wholeCount(expected: number, random: Random): number {
  return Math.floor(expected) + (random() < expected % 1 ? 1 : 0);
}

export function splash(strength: number, depth: number, random: Random): { readonly bubbles: readonly Bubble[]; readonly slap: Slap } {
  const largest = largestBubble(depth) * (0.6 + 0.4 * strength);
  const pockets = Array.from({ length: Math.round(WATER_STEPS.pockets * strength + 0.5) }, () => {
    const radius = largest * (0.7 + 0.3 * random());
    return { ...drawBubble(WATER_STEPS.pocketDelay + WATER_STEPS.pocketSpread * random(), radius, radius, random), loudness: (0.4 + 0.6 * strength) * (radius / WATER_STEPS.largestRadius) };
  });
  return {
    bubbles: [...pockets, ...scattered(WATER_STEPS.spray * (0.2 + 0.8 * strength), WATER_STEPS.spraySeconds, largest, random)],
    slap: { level: WATER_STEPS.slapLevel * strength ** 1.3, hertz: WATER_STEPS.slapHertz + WATER_STEPS.slapHertzPerStrength * strength, seconds: WATER_STEPS.slapSeconds * (1 + strength) },
  };
}

export const DROP = { radius: [0.0013, 0.0031], loudness: 1.8, sinks: 0.035, rises: 0.3, echoes: 0.45, slap: 0.09 } as const;

export function dropLanding(strength: number, depth: number, random: Random): { readonly bubbles: readonly Bubble[]; readonly slap: Slap } {
  const [smallest, largest] = DROP.radius;
  const radius = Math.min(largestBubble(depth), smallest + (largest - smallest) * random() * strength);
  const loudness = DROP.loudness * strength * (radius / largest) ** 0.75;
  const after = DROP.sinks * (0.7 + 0.6 * random());
  return {
    bubbles: [
      { delay: after, radius, loudness, rise: DROP.rises },
      ...(random() < DROP.echoes ? [{ delay: after * (2.2 + random()), radius: radius * 0.62, loudness: loudness * 0.4, rise: DROP.rises }] : []),
    ],
    slap: { level: DROP.slap * strength, hertz: 5200, seconds: 0.0025 },
  };
}

export function limbSound(limb: LimbInWater, wetness: Wetness, seconds: number, random: Random, mayDrip = true): { readonly sound: WaterSound; readonly wetness: Wetness } {
  const strength = share(limb.speed, WATER_STEPS.hardestSpeed);
  const stirring = share(limb.speed, WATER_STEPS.stirringSpeed) ** 2 * share(limb.under, WATER_STEPS.stirringDepth);
  const entry = limb.crossing === 'in' ? splash(strength, limb.waterDepth, random) : null;
  const shed = mayDrip && limb.crossing === 'out' ? scattered(WATER_STEPS.shed * (0.3 + 0.7 * strength), WATER_STEPS.shedSeconds, largestBubble(0), random) : [];
  const stirred = Array.from({ length: wholeCount(WATER_STEPS.stirred * stirring * seconds, random) }, () => drawBubble(random() * seconds, WATER_STEPS.smallestRadius, largestBubble(limb.under), random));
  const dripping = limb.under > 0 ? 0 : limb.crossing === 'out' ? 1 : wetness.dripping * Math.exp(-seconds / WATER_STEPS.dripsDrySeconds);
  const drips = mayDrip && limb.waterDepth > 0 ? Array.from({ length: wholeCount(WATER_STEPS.drips * dripping * seconds, random) }, () => drawBubble(random() * seconds, WATER_STEPS.smallestRadius, WATER_STEPS.dripRadius, random)) : [];
  return {
    wetness: { dripping },
    sound: {
      bubbles: [...(entry?.bubbles ?? []), ...shed, ...stirred, ...drips],
      slap: entry?.slap ?? null,
      swishLevel: WATER_STEPS.swishLevel * stirring,
      swishHertz: WATER_STEPS.swishHertz + WATER_STEPS.swishHertzPerSpeed * limb.speed,
    },
  };
}
