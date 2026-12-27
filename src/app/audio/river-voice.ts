/** @central The sound of running water, close by and all round. Up to three places of the river sound at once, each from its own direction in both ears: the nearest, and one up and one down the stream. Every place has a low murmur, a babble whose bubbles come and go, and a hiss that grows with white water. Fast water is brighter and louder, wide water is deeper. RIVER_SOUND holds every knob; which water is heard comes from world/rivers/river-ears.ts. */
import type { Vec3 } from '../../engine/math/index.ts';
import type { RiverHeard } from '../../engine/world/index.ts';
import { distanceBetween } from '../../engine/math/index.ts';
import { moveTo, placedAt } from './placing.ts';

export const RIVER_SOUND = {
  places: [1, 0.55, 0.55],
  silentMetres: 62,
  halvesOver: 8,
  murmur: { hertz: 260, q: 0.5, level: 0.16 },
  babble: { hertz: 950, q: 1.1, level: 0.2, bubbles: [3.1, 5.3], by: 0.45 },
  hiss: { hertz: 3600, q: 0.4, level: 0.16 },
  brightens: 0.35,
  runsAt: 1.6,
  wideAt: 4,
  follows: 0.3,
} as const;

export interface RiverLevels {
  readonly murmur: number;
  readonly babble: number;
  readonly hiss: number;
  readonly pitch: number;
}

export interface RiverVoice {
  readonly hear: (heard: readonly RiverHeard[], ears: Vec3, now: number) => void;
}

const R = RIVER_SOUND;
const SILENT: RiverLevels = { murmur: 0, babble: 0, hiss: 0, pitch: 1 };

export function riverLevels({ at, speed, white, half }: RiverHeard, ears: Vec3): RiverLevels {
  const metres = Math.max(0, distanceBetween(at, ears) - half);
  const near = (R.halvesOver / (R.halvesOver + metres)) * Math.max(0, 1 - metres / R.silentMetres);
  const run = Math.min(1.5, speed / R.runsAt);
  const wide = Math.min(1.5, Math.sqrt(half / R.wideAt));
  return { murmur: R.murmur.level * near * wide * (0.4 + 0.6 * run), babble: R.babble.level * near * run, hiss: R.hiss.level * near * Math.min(1, white + 0.12 * run), pitch: (1 + R.brightens * (run - 1)) / Math.max(0.7, wide) };
}

export function createRiverVoice(context: BaseAudioContext, noise: AudioBuffer, random: () => number, into: AudioNode): RiverVoice {
  const mouths = R.places.map((share) => {
    const place = placedAt(context, { panningModel: 'HRTF', rolloffFactor: 0 });
    place.connect(into);
    const band = (type: BiquadFilterType, { hertz, q }: { readonly hertz: number; readonly q: number }) => {
      const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true, playbackRate: 0.92 + 0.16 * random() });
      const filter = new BiquadFilterNode(context, { type, frequency: hertz, Q: q });
      const level = new GainNode(context, { gain: 0 });
      source.connect(filter).connect(level);
      source.start(0, random() * noise.duration);
      return { filter, level };
    };
    const [murmur, babble, hiss] = [band('lowpass', R.murmur), band('bandpass', R.babble), band('highpass', R.hiss)];
    const bubbling = new GainNode(context, { gain: 1 });
    R.babble.bubbles.forEach((hertz) => {
      const wave = new OscillatorNode(context, { frequency: hertz * (0.85 + 0.3 * random()) });
      wave.connect(new GainNode(context, { gain: R.babble.by / R.babble.bubbles.length })).connect(bubbling.gain);
      wave.start();
    });
    babble.level.connect(bubbling).connect(place);
    [murmur, hiss].forEach(({ level }) => level.connect(place));
    return { share, place, murmur, babble, hiss };
  });
  return {
    hear: (heard, ears, now) => mouths.forEach(({ share, place, murmur, babble, hiss }, index) => {
      const water = heard[index];
      const levels = water ? riverLevels(water, ears) : SILENT;
      if (water) moveTo(place, water.at, now);
      const glide = (param: AudioParam, value: number): void => void param.setTargetAtTime(value, now, R.follows);
      glide(murmur.level.gain, levels.murmur * share);
      glide(babble.level.gain, levels.babble * share);
      glide(hiss.level.gain, levels.hiss * share);
      glide(babble.filter.frequency, R.babble.hertz * levels.pitch);
    }),
  };
}
