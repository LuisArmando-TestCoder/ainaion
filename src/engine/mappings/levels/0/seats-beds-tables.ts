/** @central Level 0: single objects. What a seat, a bed and a table accept, each from the few sizes its maker knows, so that a new one works by declaring itself in one line. A body sits near the front edge with the legs over it, however deep the seat is, and leans back into a deep one. A bed takes one body for each lane as wide as a sleeper. A table takes small things on its top. What a seat or a bed is made of says how far it gives under a body (`SOFTNESS`, in metres), and how the body comes down on it follows from that. All of them face along x, as furniture is made. */
import type { Accepting, Patch } from '../accepting.ts';

export const PERSON = 'person';
export const SMALL_THING = 'small thing';

export const SOFTNESS = { hard: 0.008, padded: 0.02, cloth: 0.025, soft: 0.05 } as const;
export type Softness = keyof typeof SOFTNESS;

export const LEVEL_0 = {
  sits: { fromFront: 0.28, backOf: 0.13, leansAt: 0.2, mostLean: 14, tall: 2.2, kilograms: 220, apart: 0.5, stepsIn: 0.58 },
  lies: { lane: 0.8, tall: 0.9, kilograms: 180 },
  stands: { most: 24, tall: 0.6, kilograms: 12, apart: 0.02, rim: 0.02 },
} as const;

interface Seat {
  readonly front: number;
  readonly back: number;
  readonly tall: number;
  readonly half: number;
  readonly on: Softness;
  readonly turn?: number;
  readonly reclined?: { readonly fromFront: number; readonly leans: number };
}

export function takesSitter({ front, back, tall, half, on, turn = 0, reclined }: Seat): Accepting {
  const { fromFront, backOf, leansAt, mostLean, apart, tall: room, kilograms } = LEVEL_0.sits;
  const inside = Math.min(reclined?.fromFront ?? fromFront, (front - back) / 2);
  const behind = front - inside - back - backOf;
  const leans = reclined?.leans ?? mostLean * Math.max(0, Math.min(1, behind / leansAt));
  return { takes: PERSON, how: { does: 'sits', leans, gives: SOFTNESS[on] }, where: { at: [(front - inside) * Math.cos(turn), 0, (front - inside) * Math.sin(turn)], tall, turn, half, deep: inside }, limits: { tall: room, kilograms, apart, most: Math.max(1, Math.floor((2 * half) / apart)) } };
}

export function takesSleeper({ tall, half, deep, on = 'soft', turn = 0, at = [0, 0, 0] }: Pick<Patch, 'tall' | 'half' | 'deep'> & Partial<Pick<Patch, 'turn' | 'at'>> & { readonly on?: Softness }): Accepting {
  const { lane, ...limits } = LEVEL_0.lies;
  return { takes: PERSON, how: { does: 'lies', gives: SOFTNESS[on] }, where: { at, tall, turn, half, deep }, limits: { ...limits, apart: lane, most: Math.max(1, Math.floor((2 * half) / lane)) } };
}

export function takesThings({ tall, half, deep, isRound = false, at = [0, 0, 0] }: Pick<Patch, 'tall' | 'half' | 'deep'> & Partial<Pick<Patch, 'isRound' | 'at'>>): Accepting {
  const { rim, ...limits } = LEVEL_0.stands;
  return { takes: SMALL_THING, how: { does: 'stands' }, where: { at, tall, turn: 0, half: half - rim, deep: deep - rim, isRound }, limits };
}
