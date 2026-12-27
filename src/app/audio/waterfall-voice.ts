/** @central The sound of a waterfall, made from one loop of noise in the same layers as its picture: the deep rumble of the pool, the body of the falling tube, the hiss of thrown spray, and slaps of heavy water that never fall in step. A higher and wider fall is louder and deeper. far-sound.ts then takes away what distance takes; the listener behind the veil hears it through water. */
import type { FarVoice } from './far-sound.ts';

export const WATERFALL_SOUND = {
  layers: [
    { is: 'pool', type: 'lowpass', hertz: 110, q: 0.6, level: 1.5, breathes: 0.11, by: 0.18 },
    { is: 'tube', type: 'bandpass', hertz: 430, q: 0.35, level: 0.62, breathes: 0.23, by: 0.12 },
    { is: 'rush', type: 'bandpass', hertz: 1500, q: 0.5, level: 0.22, breathes: 0.37, by: 0.2 },
    { is: 'spray', type: 'highpass', hertz: 4200, q: 0.3, level: 0.07, breathes: 0.53, by: 0.35 },
  ],
  slaps: [{ hertz: 190, beats: 1.27 }, { hertz: 310, beats: 1.94 }, { hertz: 520, beats: 2.83 }, { hertz: 240, beats: 0.71 }],
  slapLevel: 0.34,
  measured: { drop: 30, half: 6.5 },
  deepens: 0.3,
  loudest: 1.6,
  veilHertz: 700,
} as const;

export interface FallSize {
  readonly half: number;
  readonly drop: number;
}

export interface WaterfallVoice extends FarVoice {
  readonly behindVeil: (share: number, now: number) => void;
  readonly stop: () => void;
}

const { measured } = WATERFALL_SOUND;

export const roarLevel = ({ half, drop }: FallSize): number => Math.min(WATERFALL_SOUND.loudest, Math.sqrt((half * drop) / (measured.half * measured.drop)));

export const roarPitch = ({ drop }: FallSize): number => (measured.drop / Math.max(drop, 1)) ** WATERFALL_SOUND.deepens;

export function createWaterfallVoice(context: BaseAudioContext, noise: AudioBuffer, size: FallSize): WaterfallVoice {
  const veil = new BiquadFilterNode(context, { type: 'lowpass', frequency: context.sampleRate / 2, Q: 0.4 });
  const output = new GainNode(context, { gain: 0.7 * roarLevel(size) });
  veil.connect(output);
  const pitch = roarPitch(size);
  const loop = (offset: number, rate: number): AudioBufferSourceNode => {
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true, playbackRate: rate });
    source.start(0, (offset * noise.duration) % noise.duration);
    return source;
  };
  const wave = (hertz: number, depth: number, into: AudioParam): OscillatorNode => {
    const slow = new OscillatorNode(context, { frequency: hertz });
    slow.connect(new GainNode(context, { gain: depth })).connect(into);
    slow.start();
    return slow;
  };
  const layers = WATERFALL_SOUND.layers.flatMap(({ type, hertz, q, level, breathes, by }, index) => {
    const source = loop(index * 0.271, 1 - 0.07 * index);
    const loudness = new GainNode(context, { gain: level });
    source.connect(new BiquadFilterNode(context, { type, frequency: hertz * pitch, Q: q })).connect(loudness).connect(veil);
    return [source, wave(breathes, level * by, loudness.gain)];
  });
  const slaps = WATERFALL_SOUND.slaps.flatMap(({ hertz, beats }, index) => {
    const source = loop(0.13 + index * 0.219, 0.9 + 0.05 * index);
    const loudness = new GainNode(context, { gain: 0 });
    source.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: hertz * pitch, Q: 1.2 })).connect(loudness).connect(veil);
    return [source, wave(beats, WATERFALL_SOUND.slapLevel * 0.6, loudness.gain), wave(beats * 1.618, WATERFALL_SOUND.slapLevel * 0.4, loudness.gain)];
  });
  return {
    output,
    behindVeil: (share, now) => void veil.frequency.setTargetAtTime(WATERFALL_SOUND.veilHertz * (context.sampleRate / 2 / WATERFALL_SOUND.veilHertz) ** (1 - share), now, 0.2),
    stop: () => [...layers, ...slaps].forEach((node) => node.stop()),
  };
}
