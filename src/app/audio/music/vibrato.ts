/** @central Vibrato as string players use it. A hand rocks five and a half to six and a half times a second, about a sixth of a semitone wide at most. At the end of a phrase it starts late and blooms while the note is held, then dies away with it; at the start of a phrase it is there at once and calms down. Several players never share one hand: each has a speed, a moment and a tuning of their own, so a group shimmers where one player sings. A note may slide up into its place from a little below, as a voice does. */
import type { Rng } from '../../../engine/rng/index.ts';

export const VIBRATO = {
  hertz: [5.4, 6.4],
  cents: [9, 17],
  closing: { waits: 0.16, blooms: 0.5, fades: 0.8 },
  opening: { arrives: 0.06, calmsBy: 0.6 },
  slidesSeconds: 0.22,
  groupCents: 9,
  groupLate: 0.035,
  pointsPerSecond: 90,
} as const;

export interface Hand {
  readonly hertz: number;
  readonly cents: number;
  readonly turn: number;
  readonly late: number;
  readonly offCents: number;
}

export type Rocking = 'opening' | 'closing';

const eased = (from: number, to: number, value: number): number => {
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

export function rockingAt(kind: Rocking, share: number): number {
  const { closing, opening } = VIBRATO;
  return kind === 'closing' ? eased(closing.waits, closing.blooms, share) * (1 - eased(closing.fades, 1, share)) : eased(0, opening.arrives, share) * (1 - eased(opening.arrives, opening.calmsBy, share));
}

export function handsOf(players: number, random: Rng): readonly Hand[] {
  const within = ([least, most]: readonly [number, number]): number => least + (most - least) * random();
  return Array.from({ length: players }, (_, index) => ({
    hertz: within(VIBRATO.hertz),
    cents: within(VIBRATO.cents),
    turn: index === 0 ? 0 : random() * 2 * Math.PI,
    late: index === 0 ? 0 : random() * VIBRATO.groupLate,
    offCents: index === 0 ? 0 : (2 * random() - 1) * VIBRATO.groupCents,
  }));
}

export function rockingCurve(hand: Hand, kind: Rocking | undefined, seconds: number, slidesCents = 0): Float32Array<ArrayBuffer> {
  const points = Math.max(2, Math.ceil(seconds * VIBRATO.pointsPerSecond));
  return Float32Array.from({ length: points }, (_, index) => {
    const share = index / (points - 1);
    const slides = -slidesCents * (1 - eased(0, VIBRATO.slidesSeconds, share * seconds));
    return hand.offCents + slides + (kind ? hand.cents * rockingAt(kind, share) * Math.sin(2 * Math.PI * hand.hertz * share * seconds + hand.turn) : 0);
  });
}
