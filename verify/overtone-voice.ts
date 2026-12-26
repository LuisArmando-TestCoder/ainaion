/** @central A voice that sounds two notes at once. The folds hum one deep note, and the mouth, narrowed to a sharp resonance, lifts single overtones out of it until they are heard as a melody of their own. `lifts` says which overtone is lifted and when. For the monks the deep note is A1 and the lifted ones the fifth and the tenth; for the steppe the hum lies higher and the whistle walks over the overtones six to twelve. */
import type { Workshop } from '../src/app/audio/music/blend.ts';
import { smoothstep } from '../src/engine/math/index.ts';

export interface Lift {
  readonly at: number;
  readonly overtone: number;
}

export interface Hum {
  readonly at: number;
  readonly seconds: number;
  readonly hertz: number;
  readonly level: number;
  readonly lifts: readonly Lift[];
  readonly glides: number;
  readonly steady: readonly (readonly [overtone: number, share: number])[];
  readonly sharpness: number;
  readonly lifted: number;
  readonly chest: number;
  readonly aside: number;
  readonly offCents: number;
}

const THROATS = [
  { deeper: 1, level: 0.075, late: 0, aside: 0.25 },
  { deeper: 2, level: 0.055, late: 0.2, aside: -0.25 },
] as const;

const POINTS_PER_SECOND = 40;
const [RISES, FALLS] = [0.12, 0.2];
const [DRIFT_HERTZ, DRIFT_CENTS] = [0.23, 6];
const CHEST_OVERTONES = 3;

const curve = (points: number, shape: (share: number) => number): Float32Array<ArrayBuffer> => Float32Array.from({ length: points }, (_, index) => shape(index / (points - 1)));

export function liftedAt(lifts: readonly Lift[], glides: number, at: number): number {
  return lifts.reduce((overtone, lift, index) => (index === 0 ? lift.overtone : overtone + (lift.overtone - overtone) * smoothstep(lift.at, lift.at + glides, at)), 0);
}

export function playHum(context: BaseAudioContext, into: AudioNode, { shapes }: Workshop, hum: Hum): void {
  const { at, seconds, hertz, level, lifts, glides, steady, sharpness, lifted, chest, aside, offCents } = hum;
  const points = Math.ceil(seconds * POINTS_PER_SECOND);
  const swell = new GainNode(context, { gain: 0 });
  swell.gain.setValueCurveAtTime(curve(points, (share) => level * smoothstep(0, RISES, share) * (1 - smoothstep(1 - FALLS, 1, share))), at, seconds);
  swell.connect(new StereoPannerNode(context, { pan: aside })).connect(into);
  const folds = new OscillatorNode(context, { periodicWave: shapes.folds, frequency: hertz });
  folds.detune.setValueCurveAtTime(curve(points, (share) => offCents + DRIFT_CENTS * Math.sin(2 * Math.PI * DRIFT_HERTZ * share * seconds + at + aside * 5)), at, seconds);
  folds.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: hertz * CHEST_OVERTONES, Q: 0.5 })).connect(new GainNode(context, { gain: chest })).connect(swell);
  const mouth = new BiquadFilterNode(context, { type: 'bandpass', Q: sharpness });
  mouth.frequency.setValueCurveAtTime(curve(points, (share) => hertz * liftedAt(lifts, glides, share * seconds)), at, seconds);
  folds.connect(mouth).connect(new GainNode(context, { gain: lifted })).connect(swell);
  steady.forEach(([overtone, share]) => folds.connect(new BiquadFilterNode(context, { type: 'bandpass', Q: sharpness, frequency: hertz * overtone })).connect(new GainNode(context, { gain: share })).connect(swell));
  folds.start(at);
  folds.stop(at + seconds);
  folds.onended = () => swell.disconnect();
}

export function playThroats(context: BaseAudioContext, into: AudioNode, workshop: Workshop, { at, seconds, hertz, strength, lifts, chest }: Pick<Hum, 'at' | 'seconds' | 'hertz' | 'lifts' | 'chest'> & { readonly strength: number }): void {
  THROATS.forEach(({ deeper, level, late, aside }) =>
    playHum(context, into, workshop, { at: at + late, seconds, hertz: hertz / deeper, level: level * strength, lifts, glides: 0.22, steady: [[3, 0.3]], sharpness: 30, lifted: 16, chest, aside, offCents: 0 }));
}
