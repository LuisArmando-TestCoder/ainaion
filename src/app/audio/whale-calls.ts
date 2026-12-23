/** @central The calls a space whale can sing. Each `hertz` row is the pitch of one real humpback call, read at even steps from a public domain recording by the US National Park Service (Glacier Bay, 13 November 2020). A call keeps that shape and is only sung lower, longer and smoother. */
import { createRng } from '../../engine/rng/index.ts';
import { type Opening, type Register, registerAt } from './whale-registers.ts';

export interface CallShape {
  readonly hertz: readonly number[];
  readonly seconds: number;
  readonly loudestAt: number;
  readonly bend: number;
  readonly stretch: number;
  readonly harmonics: readonly number[];
  readonly level: number;
  readonly opensHigh: number;
}

const MEASURED = {
  arch: { hertz: [297, 325, 362, 368, 367, 356, 342, 339, 336, 315, 292], seconds: 1.05, loudestAt: 0.4 },
  valley: { hertz: [221, 247, 266, 274, 256, 248, 249, 258, 273, 293, 295], seconds: 1.41, loudestAt: 0.55 },
  descent: { hertz: [573, 559, 445, 415, 415, 358, 319, 319, 319, 319, 319], seconds: 3.49, loudestAt: 0.55 },
  fall: { hertz: [1067, 1040, 1009, 1019, 989, 998, 987, 962, 950, 926, 906], seconds: 1.88, loudestAt: 0.65 },
  plateau: { hertz: [1002, 966, 978, 1003, 993, 998, 995, 985, 937, 825, 824], seconds: 1.48, loudestAt: 0.55 },
} as const;

export const WHALE_CALLS = {
  arch: { ...MEASURED.arch, bend: 1, stretch: 1.5, harmonics: [1, 0.2, 0.1, 0.04, 0.02], level: 1, opensHigh: 1 },
  valley: { ...MEASURED.valley, bend: 1, stretch: 1.35, harmonics: [1, 0.21, 0.2, 0.14, 0.03], level: 0.9, opensHigh: 1 },
  descent: { ...MEASURED.descent, bend: 1, stretch: 1, harmonics: [1, 0.16, 0.08, 0.03], level: 0.95, opensHigh: 0.45 },
  fall: { ...MEASURED.fall, bend: 1, stretch: 1.15, harmonics: [1, 0.12, 0.04], level: 0.5, opensHigh: 0 },
  plateau: { ...MEASURED.plateau, bend: 1, stretch: 1.2, harmonics: [1, 0.08, 0.02], level: 0.45, opensHigh: 0 },
  wave: { ...MEASURED.arch, bend: 0.4, stretch: 4.6, harmonics: [1, 0.05], level: 0.95, opensHigh: 0 },
} as const satisfies Record<string, CallShape>;

export type CallKind = keyof typeof WHALE_CALLS;
export const CALL_KINDS = Object.keys(WHALE_CALLS) as readonly CallKind[];

export const CALL_LIFE = {
  curvePointsPerSecond: 80,
  smoothedOver: 0.07,
  driftCents: 12,
  driftHertz: [0.13, 0.37],
  trembleCents: 4,
  trembleHertz: 2.1,
} as const;

export interface SungCall {
  readonly whale: number;
  readonly kind: CallKind;
  readonly hertz: number;
  readonly seconds: number;
  readonly seed: number;
  readonly opening: Opening | null;
}

export interface CallCurves {
  readonly hertz: Float32Array<ArrayBuffer>;
  readonly level: Float32Array<ArrayBuffer>;
  readonly fullness: Float32Array<ArrayBuffer>;
  readonly whisper: Float32Array<ArrayBuffer>;
}

const FULL_VOICE: Register = { semitonesAbove: 0, level: 0, hush: 1, fullness: 1, whisper: 0 };

const TAU = 2 * Math.PI;
const octavesOver = (hertz: number, base: number): number => Math.log2(hertz / base);

function straightOctaves(hertz: readonly number[], share: number): number {
  const at = Math.min(1, Math.max(0, share)) * (hertz.length - 1);
  const before = Math.min(hertz.length - 2, Math.floor(at));
  const from = octavesOver(hertz[before]!, hertz[0]!);
  const to = octavesOver(hertz[before + 1]!, hertz[0]!);
  return from + (to - from) * (at - before);
}

function smoothOctaves(hertz: readonly number[], share: number): number {
  const reaches = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
  const weights = reaches.map((reach) => Math.exp((-reach * reach) / 2));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return reaches.reduce((sum, reach, index) => sum + weights[index]! * straightOctaves(hertz, share + reach * CALL_LIFE.smoothedOver), 0) / total;
}

export function bendAt(kind: CallKind, share: number): number {
  const { hertz, loudestAt, bend } = WHALE_CALLS[kind];
  return bend * (smoothOctaves(hertz, share) - smoothOctaves(hertz, loudestAt));
}

export function swellAt(kind: CallKind, share: number): number {
  const { loudestAt } = WHALE_CALLS[kind];
  const risen = share < loudestAt ? share / loudestAt : (1 - share) / (1 - loudestAt);
  return Math.sin((Math.PI / 2) * Math.max(0, risen)) ** 2;
}

export function callCurves(call: SungCall): CallCurves {
  const random = createRng(call.seed);
  const [slow, slower, tremble] = [random() * TAU, random() * TAU, random() * TAU] as [number, number, number];
  const points = Math.max(2, Math.ceil(call.seconds * CALL_LIFE.curvePointsPerSecond) + 1);
  const [hertz, level, fullness, whisper] = [new Float32Array(points), new Float32Array(points), new Float32Array(points), new Float32Array(points)] as const;
  const opensFor = call.opening?.seconds ?? 0;
  for (let point = 0; point < points; point++) {
    const at = (point / (points - 1)) * call.seconds;
    const share = Math.max(0, (at - opensFor) / (call.seconds - opensFor));
    const register = call.opening ? registerAt(call.opening, at) : FULL_VOICE;
    const drift = 0.5 * (Math.sin(TAU * CALL_LIFE.driftHertz[0] * at + slower) + Math.sin(TAU * CALL_LIFE.driftHertz[1] * at + slow));
    const cents = CALL_LIFE.driftCents * drift + CALL_LIFE.trembleCents * Math.sin(TAU * CALL_LIFE.trembleHertz * at + tremble);
    hertz[point] = call.hertz * 2 ** (bendAt(call.kind, share) + register.semitonesAbove / 12 + cents / 1200);
    level[point] = Math.hypot(register.level, swellAt(call.kind, share)) * register.hush;
    fullness[point] = register.fullness;
    whisper[point] = register.whisper;
  }
  return { hertz, level, fullness, whisper };
}
