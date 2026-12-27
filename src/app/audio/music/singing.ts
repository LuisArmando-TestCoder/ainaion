/** @central The singer, simulated as a voice: a wave from the vocal folds passes through three resonances of the mouth, which move between the vowels o, a and e as the water pushes, with a little breath and a cloud of voices around it. The pitch never steps. `melodyAt` slides from swara to swara (meend), touches the note above when the line climbs (kan), swings slowly on the notes that the raga lets sway (andolan), shakes strongly when he has much energy (gamak) and trembles at the very end. How long each of these lasts follows measured Indian singing. A line that a hand has drawn keeps the hand's own rise, fall and pitch, and the voice adds nothing to them. The drone is a plucked string whose overtones open and sink, like the strings of a tanpura. */
import { hertzOf, type Pitches, type Sung } from '../../../engine/music/index.ts';
import { smoothstep } from '../../../engine/math/index.ts';
import type { Workshop } from './blend.ts';
import { GRAINS } from './grains.ts';
import { rockingAt } from './vibrato.ts';
import { airiness, type Struck } from './voices.ts';

type Vowel = readonly (readonly [hertz: number, decibels: number, width: number])[];

export const VOWELS = {
  o: [[450, 0, 70], [800, -9, 80], [2830, -16, 100]],
  a: [[800, 0, 80], [1150, -4, 90], [2800, -20, 120]],
  e: [[400, 0, 60], [1600, -24, 80], [2700, -30, 120]],
} as const satisfies Record<string, Vowel>;

export const SINGING = {
  level: 0.12,
  pointsPerSecond: 90,
  meend: { least: 0.45, most: 1.1, share: 0.6 },
  kan: { seconds: 0.14, heldAtLeast: 0.5, reaches: 0.8 },
  andolan: { heldAtLeast: 1, hertz: 1.6, cents: 45, arrives: 0.4 },
  gamak: { heldAtLeast: 0.7, hertz: 5, cents: 80, fromEnergy: 0.6 },
  tremble: { hertz: 5.4, cents: 14 },
  breath: { rises: 0.12, falls: 0.2 },
  widens: 2.4,
  opens: 0.7,
  chest: 0.3,
  people: 0.18,
  air: 0.1,
  drone: { level: 0.033, attack: 0.03, opensHertz: 2200, sinksHertz: 420, sharpness: 3, sinks: 1.1 },
} as const;

export function meendSeconds(held: number): number {
  const { most, share } = SINGING.meend;
  return Math.min(most, held * share);
}

const between = (values: readonly number[], share: number): number => {
  const at = Math.max(0, Math.min(1, share)) * (values.length - 1);
  const index = Math.min(values.length - 2, Math.floor(at));
  return values[index]! + (values[index + 1]! - values[index]!) * (at - index);
};

const centsOf = (pitch: number): number => 1200 * Math.log2(hertzOf(pitch) / hertzOf(0));

export function melodyAt({ swaras, bends, isDrawn = false }: Sung, seconds: number, energy: number, at: number): number {
  const { kan, andolan, gamak, tremble } = SINGING;
  const index = swaras.findLastIndex((swara) => swara.at * seconds <= at + 1e-9);
  const { at: from, pitch, sways, touches } = swaras[index]!;
  const next = swaras[index + 1];
  const starts = from * seconds;
  const ends = (next?.at ?? 1) * seconds;
  const held = ends - starts;
  const into = at - starts;
  const slides = next ? smoothstep(ends - meendSeconds(held), ends, at) * (centsOf(next.pitch) - centsOf(pitch)) : 0;
  const settled = next ? 1 - smoothstep(ends - meendSeconds(held), ends, at) : 1;
  const touched = touches !== null && held >= kan.heldAtLeast && into < kan.seconds ? kan.reaches * (centsOf(touches) - centsOf(pitch)) * Math.sin((Math.PI * into) / kan.seconds) ** 2 : 0;
  const swings = sways && held >= andolan.heldAtLeast ? andolan.cents * smoothstep(0, andolan.arrives, into) * settled * Math.sin(2 * Math.PI * andolan.hertz * into) : 0;
  const shakes = held >= gamak.heldAtLeast ? gamak.cents * smoothstep(gamak.fromEnergy, 1, energy) * smoothstep(0, 0.2, into) * settled * Math.sin(2 * Math.PI * gamak.hertz * into) : 0;
  const trembles = next || isDrawn ? 0 : tremble.cents * rockingAt('closing', into / held) * Math.sin(2 * Math.PI * tremble.hertz * into);
  return centsOf(pitch) + slides + touched + swings + shakes + trembles + between(bends, at / seconds);
}

export function mouthAt(push: number): Vowel {
  const [closed, open] = push < 0 ? [VOWELS.a, VOWELS.o] : [VOWELS.a, VOWELS.e];
  const share = SINGING.opens * Math.abs(push);
  return closed.map((resonance, index) => resonance.map((value, part) => value + (open[index]![part]! - value) * share) as unknown as Vowel[number]);
}

export function breathAt({ breaths, isDrawn = false }: Sung, share: number): number {
  if (isDrawn) return between(breaths, share);
  const { rises, falls } = SINGING.breath;
  return between(breaths, share) * smoothstep(0, rises, share) * (1 - smoothstep(1 - falls, 1, share));
}

const curve = (points: number, shape: (share: number) => number): Float32Array<ArrayBuffer> => Float32Array.from({ length: points }, (_, index) => shape(index / (points - 1)));

export function playSinger(context: BaseAudioContext, into: AudioNode, { shapes, grains }: Workshop, noise: AudioBuffer, note: Struck & { readonly sung: Sung }): void {
  const { at, seconds, strength, mood, sung } = note;
  const { level, pointsPerSecond, widens, chest, people, air } = SINGING;
  const points = Math.max(16, Math.ceil(seconds * pointsPerSecond));
  const slowly = Math.max(16, sung.mouths.length);
  const hertz = curve(points, (share) => hertzOf(0) * 2 ** (melodyAt(sung, seconds, mood.energy, share * seconds) / 1200));
  const swell = new GainNode(context, { gain: 0 });
  swell.gain.setValueCurveAtTime(curve(points, (share) => level * strength * (1 - 0.3 * mood.tiredness) * breathAt(sung, share)), at, seconds);
  swell.connect(into);
  const throat = new GainNode(context);
  throat.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: VOWELS.o[0][0], Q: 0.5 })).connect(new GainNode(context, { gain: chest })).connect(swell);
  VOWELS.a.forEach((_, index) => {
    const resonance = curve(slowly, (share) => mouthAt(between(sung.mouths, share))[index]![0]);
    const loudness = curve(slowly, (share) => {
      const [tone, decibels] = mouthAt(between(sung.mouths, share))[index]!;
      return 10 ** (decibels / 20) * Math.sqrt(airiness(tone));
    });
    const [tone, , width] = VOWELS.a[index]!;
    const mouth = new BiquadFilterNode(context, { type: 'bandpass', Q: tone / (width * widens) });
    mouth.frequency.setValueCurveAtTime(resonance, at, seconds);
    const part = new GainNode(context);
    part.gain.setValueCurveAtTime(loudness, at, seconds);
    throat.connect(mouth).connect(part).connect(swell);
  });
  const folds = new OscillatorNode(context, { periodicWave: shapes.folds });
  folds.frequency.setValueCurveAtTime(hertz, at, seconds);
  folds.connect(throat);
  const buffer = grains.of('voices');
  const crowd = new AudioBufferSourceNode(context, { ...(buffer && { buffer }), loop: true });
  crowd.playbackRate.setValueCurveAtTime(hertz.map((value) => value / GRAINS.hertz), at, seconds);
  crowd.connect(new GainNode(context, { gain: people })).connect(throat);
  const breath = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
  breath.connect(new GainNode(context, { gain: air })).connect(throat);
  [folds, crowd, breath].forEach((source) => {
    source.start(at);
    source.stop(at + seconds);
  });
  folds.onended = () => swell.disconnect();
}

export function playDrone(context: BaseAudioContext, into: AudioNode, { shapes }: Workshop, { at, seconds, pitches, strength }: Pick<Struck, 'at' | 'seconds' | 'strength'> & { readonly pitches: Pitches }): void {
  const { level, attack, opensHertz, sinksHertz, sharpness, sinks } = SINGING.drone;
  const ends = at + seconds;
  const string = new OscillatorNode(context, { periodicWave: shapes.bright, frequency: hertzOf(pitches[0]) });
  const bridge = new BiquadFilterNode(context, { type: 'lowpass', Q: sharpness, frequency: opensHertz });
  bridge.frequency.setValueAtTime(opensHertz, at);
  bridge.frequency.setTargetAtTime(sinksHertz, at + attack, sinks);
  const pluck = new GainNode(context, { gain: 0 });
  pluck.gain.setValueAtTime(0, at);
  pluck.gain.linearRampToValueAtTime(level * strength, at + attack);
  pluck.gain.exponentialRampToValueAtTime(level * strength * 1e-3, ends);
  string.connect(bridge).connect(pluck).connect(into);
  string.start(at);
  string.stop(ends);
  string.onended = () => pluck.disconnect();
}
