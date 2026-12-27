/** @central The one place where the world and the music become a single stereo sound. Every voice is panned where it stands, then all of them are summed here, held down by a limiter when many sound at once, and rounded off below full scale by `ceilingAt`, so the sum can never tear. `openEars` opens the audio with a longer buffer, so a busy moment has time to be worked out, and at a rate that holds every tone the world makes and costs a third less than usual. The browser plays a sound that is placed around the head softer at that rate, so the world is lifted by `placedLiftAt`, and the few voices that are placed only left and right divide by it. `createRoom` lets in only so many short sounds at a time. */
export const FINAL_MIX = {
  opens: { sampleRate: 32000, latencyHint: 'playback' },
  tunedAt: 48000,
  placedFallsBy: 0.85,
  limiter: { threshold: -6, knee: 0, ratio: 14, attack: 0.003, release: 0.25 },
  roundsFrom: 0.75,
  highest: 0.97,
  shaperReaches: 4,
  points: 4097,
} as const;

export interface FinalMix {
  readonly world: GainNode;
  readonly music: GainNode;
}

export const openEars = (): AudioContext => new AudioContext(FINAL_MIX.opens);

export const noiseLevelAt = (sampleRate: number): number => Math.sqrt(sampleRate / FINAL_MIX.tunedAt);

export const placedLiftAt = (sampleRate: number): number => (FINAL_MIX.tunedAt / sampleRate) ** FINAL_MIX.placedFallsBy;

export function ceilingAt(value: number): number {
  const { roundsFrom, highest } = FINAL_MIX;
  const loud = Math.abs(value);
  if (loud <= roundsFrom) return value;
  const above = highest - roundsFrom;
  return Math.sign(value) * (roundsFrom + above * Math.tanh((loud - roundsFrom) / above));
}

export function limiterLifts({ threshold, ratio }: { readonly threshold: number; readonly ratio: number }): number {
  return 10 ** ((-threshold * (1 - 1 / ratio) * 0.6) / 20);
}

export function createFinalMix(context: BaseAudioContext): FinalMix {
  const { limiter, shaperReaches, points } = FINAL_MIX;
  const world = new GainNode(context, { gain: placedLiftAt(context.sampleRate) });
  const music = new GainNode(context);
  const held = new DynamicsCompressorNode(context, limiter);
  const curve = Float32Array.from({ length: points }, (_, index) => ceilingAt(shaperReaches * ((2 * index) / (points - 1) - 1)));
  world.connect(held);
  music.connect(held);
  held
    .connect(new GainNode(context, { gain: 1 / limiterLifts(limiter) / shaperReaches }))
    .connect(new WaveShaperNode(context, { curve }))
    .connect(context.destination);
  return { world, music };
}

export interface Room {
  readonly admits: (now: number, until: number) => boolean;
}

export function createRoom(most: number): Room {
  let sounding: number[] = [];
  return {
    admits: (now, until) => {
      sounding = sounding.filter((ends) => ends > now);
      if (sounding.length >= most) return false;
      sounding.push(until);
      return true;
    },
  };
}
