/** @central The sound of every jet that runs over water: a deep churn under the vessel, the roar of the jet and the hiss of its spray. Up to three jets are heard at once, each from its own place. A jet is louder and brighter the harder it thrusts, which already follows its speed, and its whole pitch rises as it comes and falls as it goes, by `dopplerShift` of placing.ts, the one rule for anything that moves and sounds. A jet that nobody rides is silent. */
import { distanceBetween, type Vec3 } from '../../engine/math/index.ts';
import { dopplerShift, moveTo, placedAt } from './placing.ts';

export const JET_SOUND = {
  most: 3,
  silentMetres: 140,
  halvesOver: 7,
  churn: { type: 'lowpass', hertz: 150, rises: 90, q: 0.8, level: 0.34 },
  roar: { type: 'bandpass', hertz: 420, rises: 700, q: 0.55, level: 0.3 },
  hiss: { type: 'highpass', hertz: 3000, rises: 1400, q: 0.4, level: 0.13 },
  flutter: { hertz: [7.3, 11.9], by: 0.22 },
  follows: 0.08,
} as const;

export interface JetHeard {
  readonly source: string;
  readonly at: Vec3;
  readonly velocity: Vec3;
  readonly force: number;
}

export interface JetVoice {
  readonly hear: (jets: readonly JetHeard[], ears: Vec3, seconds: number, now: number) => void;
}

const J = JET_SOUND;
const BANDS = [J.churn, J.roar, J.hiss] as const;

export function jetLoudness({ at, force }: Pick<JetHeard, 'at' | 'force'>, ears: Vec3): number {
  const metres = distanceBetween(at, ears);
  return Math.sqrt(force) * (J.halvesOver / (J.halvesOver + metres)) * Math.max(0, 1 - metres / J.silentMetres);
}

export function createJetVoice(context: BaseAudioContext, noise: AudioBuffer, random: () => number, into: AudioNode): JetVoice {
  const mouths = Array.from({ length: J.most }, () => {
    const place = placedAt(context, { panningModel: 'HRTF', rolloffFactor: 0 });
    place.connect(into);
    const flutter = new GainNode(context, { gain: 1 });
    flutter.connect(place);
    J.flutter.hertz.forEach((hertz) => {
      const wave = new OscillatorNode(context, { frequency: hertz * (0.85 + 0.3 * random()) });
      wave.connect(new GainNode(context, { gain: J.flutter.by / J.flutter.hertz.length })).connect(flutter.gain);
      wave.start();
    });
    const bands = BANDS.map(({ type, hertz, q }) => {
      const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
      const filter = new BiquadFilterNode(context, { type, frequency: hertz, Q: q });
      const level = new GainNode(context, { gain: 0 });
      source.connect(filter).connect(level).connect(flutter);
      source.start(0, random() * noise.duration);
      return { source, filter, level };
    });
    return { place, bands };
  });
  let earsBefore: Vec3 | null = null;
  return {
    hear: (jets, ears, seconds, now) => {
      const nearest = jets.toSorted((one, other) => jetLoudness(other, ears) - jetLoudness(one, ears));
      mouths.forEach(({ place, bands }, index) => {
        const jet = nearest[index];
        const loud = jet ? jetLoudness(jet, ears) : 0;
        const pitch = jet ? dopplerShift(jet, { at: ears, before: earsBefore, seconds }) : 1;
        if (jet) moveTo(place, jet.at, now);
        const glide = (param: AudioParam, value: number): void => void param.setTargetAtTime(value, now, J.follows);
        bands.forEach(({ source, filter, level }, band) => {
          const { hertz, rises, level: most } = BANDS[band]!;
          glide(level.gain, most * loud);
          if (!jet) return;
          glide(source.playbackRate, pitch);
          glide(filter.frequency, (hertz + rises * jet.force) * pitch);
        });
      });
      earsBefore = ears;
    },
  };
}
