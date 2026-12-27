/** @central The squeaks of the red bats, small and high like a rat's: one to three chirps, each a breath of a tone that leaps up and falls. A squeak is heard where the bat is and rings in the rock like every sound of the caves; besides that it is called back by an echo of its own, louder than the ringing, that is thrown from side to side and dies away by the same share each time, softer and duller. BAT_ECHO.outlasts says how many times longer than the ringing of the caves it lasts. */
import { type Vec3 } from '../../engine/math/index.ts';
import { createRng } from '../../engine/rng/index.ts';
import { echoGain, HALL_ECHO } from './enclosed-echo.ts';
import { audible } from './falloff.ts';
import { placedLiftAt } from './final-mix.ts';
import { placedAt } from './placing.ts';

export const BAT_VOICE = {
  hertz: 3300,
  leaps: 1.55,
  settles: 0.82,
  chirpSeconds: [0.035, 0.075],
  chirps: [1, 3],
  gapSeconds: [0.02, 0.05],
  overtone: [2.02, 0.22],
  level: 0.14,
  fullMetres: 5,
  rolloff: 0.9,
  most: 16,
  seed: 5227,
} as const;

export const BAT_ECHO = {
  outlasts: 2.5,
  delays: [0.43, 0.59],
  sent: 0.9,
  returned: 1.15,
  brightest: 13000,
  evenly: -3.01,
  lowest: 900,
} as const;

export const BAT_ECHO_FALLS_BY = HALL_ECHO.fallsBySeconds * BAT_ECHO.outlasts;

export interface HeardSqueak {
  readonly at: Vec3;
  readonly pitch: number;
  readonly loud: number;
}

export interface BatVoice {
  readonly hear: (squeaks: readonly HeardSqueak[], ears: Vec3) => void;
}

function callingBack(context: BaseAudioContext, into: AudioNode): AudioNode {
  const input = new GainNode(context, { gain: BAT_ECHO.sent });
  const thin = new BiquadFilterNode(context, { type: 'highpass', frequency: BAT_ECHO.lowest, Q: BAT_ECHO.evenly });
  const returned = new GainNode(context, { gain: BAT_ECHO.returned });
  returned.connect(into);
  input.connect(thin);
  const throws = BAT_ECHO.delays.map((seconds, side) => {
    const travels = new DelayNode(context, { delayTime: seconds, maxDelayTime: 1 });
    const dulls = new BiquadFilterNode(context, { type: 'lowpass', frequency: BAT_ECHO.brightest, Q: BAT_ECHO.evenly });
    const fades = new GainNode(context, { gain: echoGain(seconds, BAT_ECHO_FALLS_BY) });
    travels.connect(dulls).connect(fades);
    fades.connect(new StereoPannerNode(context, { pan: side === 0 ? -0.65 : 0.65 })).connect(returned);
    return { travels, fades };
  });
  thin.connect(throws[0]!.travels);
  throws.forEach(({ fades }, side) => fades.connect(throws[1 - side]!.travels));
  return input;
}

export function createBatVoice(context: BaseAudioContext, into: AudioNode): BatVoice {
  const random = createRng(BAT_VOICE.seed);
  const between = ([from, to]: readonly [number, number]): number => from + (to - from) * random();
  let echo: AudioNode | undefined;
  let sounding = 0;

  const chirp = (start: number, hertz: number, seconds: number, loud: number, place: AudioNode): OscillatorNode => {
    const { leaps, settles, overtone: [ratio, share] } = BAT_VOICE;
    const tones = [[1, 1], [ratio, share]].map(([times, level]) => {
      const tone = new OscillatorNode(context, { type: 'sine', frequency: hertz * times! });
      tone.frequency.setValueAtTime(hertz * times!, start);
      tone.frequency.exponentialRampToValueAtTime(hertz * times! * leaps, start + seconds * 0.35);
      tone.frequency.exponentialRampToValueAtTime(hertz * times! * settles, start + seconds);
      const swell = new GainNode(context, { gain: 0 });
      swell.gain.setValueAtTime(0, start);
      swell.gain.linearRampToValueAtTime(loud * level!, start + seconds * 0.22);
      swell.gain.linearRampToValueAtTime(0, start + seconds);
      tone.connect(swell).connect(place);
      tone.start(start);
      tone.stop(start + seconds);
      return tone;
    });
    return tones[0]!;
  };

  const squeak = ({ at, pitch, loud }: HeardSqueak): void => {
    echo ??= callingBack(context, into);
    sounding += 1;
    const place = placedAt(context, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: BAT_VOICE.fullMetres, rolloffFactor: BAT_VOICE.rolloff, positionX: at[0], positionY: at[1], positionZ: at[2] });
    place.connect(into);
    place.connect(echo);
    const chirps = Math.round(between(BAT_VOICE.chirps));
    let start = context.currentTime;
    let last: OscillatorNode | undefined;
    for (let index = 0; index < chirps; index++) {
      const seconds = between(BAT_VOICE.chirpSeconds);
      last = chirp(start, BAT_VOICE.hertz * pitch * (1 + 0.14 * (random() - 0.5)), seconds, BAT_VOICE.level * loud * (1 - 0.2 * index) / placedLiftAt(context.sampleRate), place);
      start += seconds + between(BAT_VOICE.gapSeconds);
    }
    last!.onended = () => {
      sounding -= 1;
      place.disconnect();
    };
  };

  return {
    hear: (squeaks, ears) => squeaks.forEach((heard) => {
      if (sounding < BAT_VOICE.most && audible(heard.at, ears, heard.loud)) squeak(heard);
    }),
  };
}
