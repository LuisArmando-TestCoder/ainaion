/** @central The medusas: glowing jellyfish that drift through the night sky. One recipe makes every kind; MEDUSA_KINDS only gives it other numbers and colours. A medusa swims by one beat: a quick squeeze that lifts it, then a slow opening in which it sinks back. Where it swims is up to medusa-shoal.ts by night, to medusa-visit.ts for those that come to the temple by day, and to hotel/hotel-guests.ts for those that live in the hotels of the rift; only the last two give their pose a `presence`, how much of them shows whatever the sun does. All lengths of a body are counted in bell radii. */
import { smoothstep } from '../math/smoothstep.ts';
import type { Vec3 } from '../math/vec3.ts';

export const MEDUSA = {
  mostShown: 200,
  arms: 5,
  wings: 3,
  threads: 40,
  threadStride: 17,
  knots: 24,
  motes: 260,
  squeezed: 0.3,
  opened: 0.96,
  liftShare: 0.17,
  hangs: 2.4,
  farthestReach: 5.4,
} as const;

export type Glow = readonly [red: number, green: number, blue: number];

export interface MedusaKind {
  readonly crown: Glow;
  readonly veil: Glow;
  readonly rim: Glow;
  readonly heart: Glow;
  readonly armRoot: Glow;
  readonly armMiddle: Glow;
  readonly armTip: Glow;
  readonly thread: Glow;
  readonly tall: number;
  readonly lobes: number;
  readonly armsLong: number;
  readonly armsWide: number;
  readonly frill: number;
  readonly threadsLong: number;
  readonly streaks: number;
  readonly spots: number;
  readonly clear: number;
}

export const MEDUSA_KINDS = {
  blossom: {
    crown: [0.1, 0.16, 1.0], veil: [1.0, 0.2, 0.72], rim: [0.16, 0.5, 1.6], heart: [2.6, 0.86, 0.2],
    armRoot: [1.7, 0.42, 0.24], armMiddle: [0.86, 0.16, 0.56], armTip: [0.1, 0.12, 0.86], thread: [0.46, 0.34, 1.1],
    tall: 0.84, lobes: 18, armsLong: 5.8, armsWide: 0.23, frill: 1, threadsLong: 5.2, streaks: 0.8, spots: 0.7, clear: 0.55,
  },
  ember: {
    crown: [0.9, 0.09, 0.02], veil: [1.3, 0.42, 0.05], rim: [1.1, 0.72, 0.3], heart: [2.2, 0.5, 0.12],
    armRoot: [1.5, 0.32, 0.12], armMiddle: [1.2, 0.46, 0.08], armTip: [0.16, 0.3, 0.42], thread: [0.5, 0.36, 0.26],
    tall: 0.74, lobes: 24, armsLong: 4.6, armsWide: 0.2, frill: 1.2, threadsLong: 3.4, streaks: 1, spots: 0.2, clear: 0.25,
  },
  violet: {
    crown: [0.16, 0.03, 0.5], veil: [0.42, 0.08, 0.72], rim: [0.42, 0.3, 1.5], heart: [1.0, 0.2, 0.34],
    armRoot: [0.8, 0.2, 0.44], armMiddle: [0.5, 0.16, 0.76], armTip: [0.22, 0.12, 0.8], thread: [0.36, 0.14, 1.0],
    tall: 0.78, lobes: 16, armsLong: 4.8, armsWide: 0.27, frill: 1.3, threadsLong: 4.6, streaks: 0.5, spots: 0.15, clear: 0.2,
  },
  lagoon: {
    crown: [0.02, 0.24, 0.8], veil: [0.04, 0.72, 0.6], rim: [0.2, 0.9, 1.2], heart: [0.6, 0.5, 0.26],
    armRoot: [0.4, 0.5, 0.5], armMiddle: [0.05, 0.5, 0.66], armTip: [0.02, 0.26, 0.6], thread: [0.16, 0.66, 0.9],
    tall: 0.72, lobes: 28, armsLong: 5.4, armsWide: 0.26, frill: 1.15, threadsLong: 3.2, streaks: 1.1, spots: 0.4, clear: 0.4,
  },
  rose: {
    crown: [0.62, 0.2, 0.26], veil: [0.95, 0.3, 0.34], rim: [0.95, 0.5, 0.5], heart: [1.5, 0.42, 0.42],
    armRoot: [1.0, 0.34, 0.4], armMiddle: [0.8, 0.28, 0.36], armTip: [0.42, 0.14, 0.24], thread: [0.46, 0.16, 0.2],
    tall: 0.7, lobes: 14, armsLong: 5, armsWide: 0.22, frill: 1.5, threadsLong: 4.8, streaks: 0.35, spots: 1.2, clear: 0.3,
  },
} as const satisfies Readonly<Record<string, MedusaKind>>;

export type MedusaKindName = keyof typeof MEDUSA_KINDS;

export interface Medusa {
  readonly kind: MedusaKindName;
  readonly radius: number;
  readonly beatSeconds: number;
  readonly startsAt: number;
  readonly lives?: 'hotel';
}

export interface MedusaPose {
  readonly at: Vec3;
  readonly axis: Vec3;
  readonly side: Vec3;
  readonly bend: Vec3;
  readonly beat: number;
  readonly presence?: number;
}

const TAU = 2 * Math.PI;

export function squeezeAt(beat: number): number {
  const share = beat - Math.floor(beat);
  return smoothstep(0, MEDUSA.squeezed, share) * (1 - smoothstep(MEDUSA.squeezed, MEDUSA.opened, share));
}

export function liftAt(beat: number): number {
  return Math.sin(TAU * (beat - MEDUSA.squeezed)) * MEDUSA.liftShare;
}
