/** @central Turns the whales' calls into sound. `whale-choir.ts` decides who sings, `whale-calls.ts` gives the pitch and swell, `whale-loudness.ts` says how loud and how far, and this file only connects audio nodes. */
import { type Vec3 } from '../../engine/math/index.ts';
import { createRng } from '../../engine/rng/index.ts';
import { noiseLevelAt } from './final-mix.ts';
import { moveTo, placedAt } from './placing.ts';
import { callCurves, type SungCall, WHALE_CALLS } from './whale-calls.ts';
import { createChoir } from './whale-choir.ts';
import { echoTail } from './whale-echo.ts';
import { ceilingCurve, hearWhales, type HeardWhale } from './whale-loudness.ts';

export const WHALE_TIMBRE = {
  level: 0.055,
  echoLevel: 0.8,
  twinLevel: 0.18,
  wavesHertz: 0.12,
  underLevel: 0.16,
  breathLevel: 0.25,
  whisperLevel: 3,
  breathSharpness: 2,
  whisperSharpness: 9,
  opensTo: 5,
  opensFrom: 1.6,
  throat: [{ hertz: 260, decibels: 3 }, { hertz: 620, decibels: 2 }],
  throatSharpness: 1.1,
  throatAtMetres: 96,
  throatBySize: 0.35,
  followSeconds: 0.4,
  soonSeconds: 0.05,
  ceilingPoints: 8193,
  seed: 52,
} as const;

export type BehindWalls = (whale: number, voice: AudioNode) => AudioNode;
const IN_THE_OPEN: BehindWalls = (_, voice) => voice;

export interface WhaleSound {
  readonly update: (whales: readonly HeardWhale[], ears: Vec3, seconds: number) => SungCall | null;
  readonly sing: (call: SungCall) => void;
}

function wavesOf(context: BaseAudioContext, harmonics: readonly number[]): PeriodicWave {
  const imag = Float32Array.from([0, ...harmonics]);
  return context.createPeriodicWave(new Float32Array(imag.length), imag, { disableNormalization: true });
}

function echoOf(context: BaseAudioContext, random: () => number): ConvolverNode {
  const buffer = context.createBuffer(2, echoTail(context.sampleRate, random).length, context.sampleRate);
  [0, 1].forEach((side) => buffer.copyToChannel(echoTail(context.sampleRate, random), side));
  return new ConvolverNode(context, { buffer });
}

function breathOf(context: BaseAudioContext, random: () => number): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  buffer.copyToChannel(Float32Array.from({ length: buffer.length }, () => noiseLevelAt(context.sampleRate) * (random() * 2 - 1)), 0);
  return buffer;
}

function throatOf(context: BaseAudioContext, lengthMetres: number, into: AudioNode): AudioNode {
  const size = (lengthMetres / WHALE_TIMBRE.throatAtMetres) ** -WHALE_TIMBRE.throatBySize;
  return WHALE_TIMBRE.throat.reduce<AudioNode>((next, { hertz, decibels }) => {
    const chamber = new BiquadFilterNode(context, { type: 'peaking', frequency: hertz * size, gain: decibels, Q: WHALE_TIMBRE.throatSharpness });
    chamber.connect(next);
    return chamber;
  }, into);
}

export type CallThrough = (call: SungCall, into: AudioNode, start: number) => void;

export function createWhaleThroat(context: BaseAudioContext, random: () => number): CallThrough {
  const breath = breathOf(context, random);
  const waves = Object.fromEntries(Object.entries(WHALE_CALLS).map(([kind, { harmonics }]) => [kind, wavesOf(context, harmonics)])) as Record<SungCall['kind'], PeriodicWave>;
  return (call, into, start) => {
    const { hertz, level, fullness, whisper } = callCurves(call);
    const shape = WHALE_CALLS[call.kind];
    const follow = (param: AudioParam, curve: Float32Array<ArrayBuffer>): void => void param.setValueCurveAtTime(curve, start, call.seconds);
    const swell = new GainNode(context, { gain: 0 });
    follow(swell.gain, level.map((value) => value * shape.level * WHALE_TIMBRE.level));
    const mouth = new BiquadFilterNode(context, { type: 'lowpass', Q: 0.5 });
    follow(mouth.frequency, hertz.map((value, index) => value * (WHALE_TIMBRE.opensFrom + (WHALE_TIMBRE.opensTo - WHALE_TIMBRE.opensFrom) * level[index]!)));
    mouth.connect(swell).connect(into);

    const voices = [
      { wave: waves.wave, curve: hertz, gain: fullness.map((full) => 1 - full) },
      { wave: waves[call.kind], curve: hertz, gain: fullness },
      { wave: waves[call.kind], curve: hertz.map((value) => value + WHALE_TIMBRE.wavesHertz), gain: fullness.map((full) => full * WHALE_TIMBRE.twinLevel) },
      { wave: waves.wave, curve: hertz.map((value) => value / 2), gain: fullness.map((full) => full * full * WHALE_TIMBRE.underLevel) },
    ];
    voices.forEach(({ wave, curve, gain }) => {
      const voice = new OscillatorNode(context, { periodicWave: wave });
      const loudness = new GainNode(context, { gain: 0 });
      follow(voice.frequency, curve);
      follow(loudness.gain, gain);
      voice.connect(loudness).connect(mouth);
      voice.start(start);
      voice.stop(start + call.seconds);
    });

    const air = new AudioBufferSourceNode(context, { buffer: breath, loop: true });
    const tone = new BiquadFilterNode(context, { type: 'bandpass' });
    const airflow = new GainNode(context, { gain: 0 });
    follow(tone.frequency, hertz.map((value, index) => value * (1 + fullness[index]!)));
    follow(tone.Q, whisper.map((share) => WHALE_TIMBRE.breathSharpness + (WHALE_TIMBRE.whisperSharpness - WHALE_TIMBRE.breathSharpness) * share));
    follow(airflow.gain, whisper.map((share) => WHALE_TIMBRE.breathLevel + (WHALE_TIMBRE.whisperLevel - WHALE_TIMBRE.breathLevel) * share));
    air.connect(tone).connect(airflow).connect(mouth);
    air.start(start);
    air.stop(start + call.seconds);
  };
}

export function createWhaleSound(context: BaseAudioContext, into: AudioNode, lengths: readonly number[], behindWalls: BehindWalls = IN_THE_OPEN): WhaleSound {
  const random = createRng(WHALE_TIMBRE.seed);
  const choir = createChoir(lengths, WHALE_TIMBRE.seed);
  const callThrough = createWhaleThroat(context, random);
  const ceiling = new WaveShaperNode(context, { curve: ceilingCurve(WHALE_TIMBRE.ceilingPoints) });
  ceiling.connect(into);
  const echo = echoOf(context, random);
  echo.connect(new GainNode(context, { gain: WHALE_TIMBRE.echoLevel })).connect(ceiling);

  const singers = lengths.map((lengthMetres, whale) => {
    const place = placedAt(context, { panningModel: 'HRTF', distanceModel: 'linear', rolloffFactor: 0 });
    const dry = new GainNode(context, { gain: 0 });
    const wet = new GainNode(context, { gain: 0 });
    const air = new BiquadFilterNode(context, { type: 'lowpass', Q: 0.5 });
    const heard = behindWalls(whale, air);
    heard.connect(dry).connect(place).connect(ceiling);
    heard.connect(wet).connect(echo);
    return { place, dry, wet, air, throat: throatOf(context, lengthMetres, air) };
  });

  const sing = (call: SungCall): void => callThrough(call, singers[call.whale]!.throat, context.currentTime + WHALE_TIMBRE.soonSeconds);

  return {
    sing,
    update: (whales, ears, seconds) => {
      const now = context.currentTime;
      hearWhales(whales, ears).forEach((heard, index) => {
        const singer = singers[index]!;
        moveTo(singer.place, whales[index]!.heardFrom ?? whales[index]!.at, now);
        singer.dry.gain.setTargetAtTime(heard.dry, now, WHALE_TIMBRE.followSeconds);
        singer.wet.gain.setTargetAtTime(heard.wet, now, WHALE_TIMBRE.followSeconds);
        singer.air.frequency.setTargetAtTime(heard.toneHertz, now, WHALE_TIMBRE.followSeconds);
      });
      const call = choir.step(seconds, whales.map(({ beforeSun = 0 }) => beforeSun > 0));
      if (call) sing(call);
      return call;
    },
  };
}
