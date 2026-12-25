/** @central Plays one note of a blended instrument: every layer of it, for every player, through one filter into one place. How hard a note is struck changes its colour and not only its loudness: a strong note shakes its keys more and opens its filter further, and a tired being plays duller. */
import { hertzOf } from '../../../engine/music/index.ts';
import { createGrains, GRAINS, type Grains } from './grains.ts';
import { type ShapeBank, shapeBank } from './shapes.ts';
import type { Analog, Grainy, Instrument, Keys, Layer } from './timbres.ts';
import { type Hand, rockingCurve } from './vibrato.ts';
import { airiness, type Struck, VOICES } from './voices.ts';

export const BLEND = { quietest: 1e-3, sharpness: 0.8, highestHertz: 7000, softest: 0.35, energyOpens: 0.35, tiredCloses: 0.4, closesTo: 0.75 } as const;

export interface Workshop {
  readonly shapes: ShapeBank;
  readonly grains: Grains;
}

export const createWorkshop = (context: BaseAudioContext): Workshop => ({ shapes: shapeBank(context), grains: createGrains(context) });

export const intensityOf = ({ strength, mood }: Pick<Struck, 'strength' | 'mood'>): number =>
  Math.max(0, Math.min(1, strength ** 1.5 * (1 - BLEND.tiredCloses * mood.tiredness) + BLEND.energyOpens * mood.energy * strength));

export function playBlend(context: BaseAudioContext, into: AudioNode, { shapes, grains }: Workshop, instrument: Instrument, note: Struck, aside: number, hands: readonly Hand[]): void {
  const { at, pitches, strength, mood, vibrato, isLast } = note;
  const { layers, filter, attack, holds = 0, rings, level } = instrument;
  const { high } = VOICES;
  const hertz = hertzOf(pitches[0]!);
  const intensity = intensityOf(note);
  const longer = isLast ? high.lastRings : 1;
  const held = attack + holds * longer;
  const place = new StereoPannerNode(context, { pan: aside * high.aside });
  place.connect(into);
  const mouth = new BiquadFilterNode(context, { type: 'lowpass', Q: BLEND.sharpness });
  const open = Math.min(BLEND.highestHertz, hertz * (filter.rests + filter.opens * intensity));
  mouth.frequency.setValueAtTime(Math.min(open, hertz * filter.rests * BLEND.closesTo), at);
  mouth.frequency.linearRampToValueAtTime(open, at + attack);
  mouth.frequency.setTargetAtTime(Math.min(open, hertz * filter.rests * BLEND.closesTo), at + held, filter.closes * longer);
  mouth.connect(place);
  const loudness = high.level * level * strength * (1 - 0.35 * mood.tiredness);

  const sound = (layer: Layer, hand: Hand, player: number): readonly AudioScheduledSourceNode[] => {
    const starts = at + hand.late;
    const lasts = held + rings * longer * (layer.rings ?? 1);
    const ends = starts + lasts;
    const tone = hertz * 2 ** layer.octave;
    const peak = (loudness * layer.share * airiness(tone) * (player === 0 ? 1 : high.together)) / Math.sqrt(hands.length);
    const swell = new GainNode(context, { gain: 0 });
    swell.gain.setValueAtTime(0, starts);
    swell.gain.linearRampToValueAtTime(peak, starts + attack);
    swell.gain.setValueAtTime(peak, starts + held);
    swell.gain.exponentialRampToValueAtTime(BLEND.quietest * peak, ends);
    swell.connect(mouth);
    const rocks = (detune: AudioParam, apart = 0): void => {
      if (vibrato || hand.offCents !== 0) detune.setValueCurveAtTime(rockingCurve(hand, vibrato, lasts).map((value) => value + apart), starts, lasts);
      else detune.value = apart;
    };
    const run = (sources: readonly AudioScheduledSourceNode[]): readonly AudioScheduledSourceNode[] => {
      sources.forEach((source) => {
        source.start(starts);
        source.stop(ends);
      });
      return sources;
    };
    const makes = {
      keys: ({ ratio, shakes, dulls }: Keys) => {
        const string = new OscillatorNode(context, { frequency: tone });
        const hammer = new OscillatorNode(context, { frequency: tone * ratio });
        const shaking = new GainNode(context, { gain: 0 });
        const deepest = tone * ratio * shakes * (BLEND.softest + (1 - BLEND.softest) * intensity);
        shaking.gain.setValueAtTime(deepest, starts);
        shaking.gain.setTargetAtTime(deepest * 0.12, starts + attack, dulls);
        hammer.connect(shaking).connect(string.frequency);
        string.connect(swell);
        rocks(string.detune);
        return run([string, hammer]);
      },
      analog: ({ from, to, apartCents }: Analog) => {
        const pair = [from, to].map((shape, side) => {
          const oscillator = new OscillatorNode(context, { periodicWave: shapes[shape], frequency: tone });
          const balance = new GainNode(context, { gain: 1 - side });
          balance.gain.setValueAtTime(side === 0 ? 0.8 : 0.35, starts);
          balance.gain.linearRampToValueAtTime(side === 0 ? 0.35 : 0.8, starts + held + rings * 0.4);
          rocks(oscillator.detune, (side - 0.5) * apartCents);
          oscillator.connect(balance).connect(swell);
          return oscillator;
        });
        return run(pair);
      },
      grains: ({ texture }: Grainy) => {
        const buffer = grains.of(texture);
        if (!buffer) return [];
        const cloud = new AudioBufferSourceNode(context, { buffer, loop: true, playbackRate: tone / GRAINS.hertz });
        rocks(cloud.detune);
        cloud.connect(swell);
        cloud.start(starts, (starts * 0.61 + player * 0.37) % GRAINS.seconds);
        cloud.stop(ends);
        return [cloud];
      },
    };
    return layer.kind === 'keys' ? makes.keys(layer) : layer.kind === 'analog' ? makes.analog(layer) : makes.grains(layer);
  };

  const sources = hands.flatMap((hand, player) => (player === 0 ? layers : layers.slice(0, 1)).flatMap((layer) => sound(layer, hand, player)));
  let left = sources.length;
  sources.forEach((source) => (source.onended = () => void (--left === 0 && place.disconnect())));
}
