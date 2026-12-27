/** @central The tubular chimes of the temple. A struck tube rings in the uneven overtones of a free metal pipe, each fading in its own time. Strikes come in small flurries, now and then, a little more often when wind reaches the door. What hangs near is heard dry; the hall answers through the one echo of enclosed places (enclosed-echo.ts). The deeper one walks into the temple, the less of the tube and the more of the hall one hears. */
import { placedLiftAt } from './final-mix.ts';
import { distanceBetween, smoothstep, type Vec3 } from '../../engine/math/index.ts';
import { createRng, type Rng } from '../../engine/rng/index.ts';
import { chimesOf, inShrine, type Shrine, tubeLength } from '../../engine/world/index.ts';
import { depthMix, type EchoMix, type EnclosedEcho, HALL_ECHO } from './enclosed-echo.ts';
import { GLIDE_SECONDS, moveTo, placedAt } from './placing.ts';
import { heardShare, RUNG_OUT, SPATIAL } from './falloff.ts';

export const CHIME_VOICE = {
  lowestHertz: 622,
  level: 0.07,
  echoShare: 0.6,
  overtones: [[1, 1, 3.6], [2.756, 0.42, 1.7], [5.404, 0.2, 0.7], [8.933, 0.07, 0.28]],
  scale: [0, 2, 4, 7, 9, 12, 14],
  hardSeconds: 0.0015,
  restsSeconds: 5.5,
  windRestsSeconds: 2.2,
  strongWind: 4,
  flurry: [2, 5],
  apartSeconds: [0.09, 0.62],
  heardWithin: 48,
  fullMetres: 2.6,
  mostStrikes: 24,
  dryFrom: 12,
  deepAt: -7,
} as const;

export const hallMix = (front: number): EchoMix => depthMix(smoothstep(0, 1, (CHIME_VOICE.dryFrom - front) / (CHIME_VOICE.dryFrom - CHIME_VOICE.deepAt)));

export const tubeHertz = (tube: number): number => CHIME_VOICE.lowestHertz * 2 ** (CHIME_VOICE.scale[tube % CHIME_VOICE.scale.length]! / 12);

export interface Strike {
  readonly tube: number;
  readonly delay: number;
  readonly strength: number;
}

export function flurryOf(random: Rng, tubes: number): readonly Strike[] {
  const { flurry: [least, most], apartSeconds: [soonest, latest] } = CHIME_VOICE;
  let delay = 0;
  let tube = Math.floor(random() * tubes);
  return Array.from({ length: least + Math.floor(random() * (most - least + 1)) }, (_, index) => {
    if (index > 0) delay += soonest + (latest - soonest) * random() ** 1.6;
    tube = (tube + 1 + Math.floor(random() * 3)) % tubes;
    return { tube, delay, strength: (0.35 + 0.65 * random()) * 0.86 ** index };
  });
}

export interface ChimeVoice {
  readonly hear: (shrines: readonly Shrine[], ears: Vec3, windAt: (position: Vec3) => Vec3, seconds: number) => void;
}

const CHIME_SEED = 1723;

export function createChimeVoice(context: BaseAudioContext, into: AudioNode, echo: EnclosedEcho): ChimeVoice {
  const random = createRng(CHIME_SEED);
  const dry = new GainNode(context, { gain: 0 });
  const sent = new GainNode(context, { gain: 0 });
  dry.connect(into);
  sent.connect(echo.input);
  let sounding = 0;
  const rests: number[] = [];
  const ring = ({ tube, delay, strength }: Strike, at: Vec3, away: number, now: number): void => {
    if (sounding >= CHIME_VOICE.mostStrikes) return;
    sounding += 1;
    const start = now + delay;
    const longest = CHIME_VOICE.overtones[0][2] * (tubeLength(tube) / tubeLength(0));
    const place = placedAt(context, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: CHIME_VOICE.fullMetres, rolloffFactor: SPATIAL.rolloff, maxDistance: SPATIAL.farthestMetres });
    moveTo(place, at, now);
    [place.positionX, place.positionY, place.positionZ].forEach((axis, index) => axis.setValueAtTime(at[index]!, now));
    const reaches = new GainNode(context, { gain: Math.min(1, CHIME_VOICE.fullMetres / Math.max(away, 0.1)) ** 0.5 });
    place.connect(dry);
    reaches.connect(sent);
    CHIME_VOICE.overtones.forEach(([ratio, share, fades], index) => {
      const hertz = tubeHertz(tube) * ratio;
      if (hertz > context.sampleRate * 0.45) return;
      const level = new GainNode(context, { gain: 0 });
      const peak = CHIME_VOICE.level * strength * share / placedLiftAt(context.sampleRate);
      const lasts = longest * (fades / CHIME_VOICE.overtones[0][2]) * heardShare(peak, 1e-5);
      const tone = new OscillatorNode(context, { frequency: hertz });
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(peak, start + CHIME_VOICE.hardSeconds);
      level.gain.exponentialRampToValueAtTime(peak * RUNG_OUT, start + lasts);
      level.gain.linearRampToValueAtTime(0, start + lasts + 0.02);
      tone.connect(level);
      level.connect(place);
      level.connect(reaches);
      tone.start(start);
      tone.stop(start + lasts + 0.03);
      if (index === 0) {
        tone.onended = () => {
          sounding -= 1;
          place.disconnect();
          reaches.disconnect();
        };
      }
    });
  };
  return {
    hear: (shrines, ears, windAt, seconds) => {
      const now = context.currentTime;
      const shrine = shrines.find(({ floor }) => distanceBetween(floor, ears) < CHIME_VOICE.heardWithin);
      const fades = shrine ? 1 - smoothstep(CHIME_VOICE.heardWithin * 0.5, CHIME_VOICE.heardWithin, distanceBetween(shrine.floor, ears)) : 0;
      const mix = hallMix(shrine ? inShrine(shrine, ears)[0] : CHIME_VOICE.dryFrom);
      dry.gain.setTargetAtTime(mix.dry * fades, now, HALL_ECHO.followSeconds);
      sent.gain.setTargetAtTime(mix.wet * CHIME_VOICE.echoShare * fades, now, HALL_ECHO.followSeconds);
      if (!shrine) return;
      echo.open();
      chimesOf(shrine).forEach((at, index) => {
        const rest = (rests[index] ??= 0.6 + random() * CHIME_VOICE.restsSeconds) - seconds;
        rests[index] = rest;
        if (rest > 0) return;
        const wind = Math.min(1, Math.hypot(...windAt(at)) / CHIME_VOICE.strongWind);
        rests[index] = (CHIME_VOICE.restsSeconds + (CHIME_VOICE.windRestsSeconds - CHIME_VOICE.restsSeconds) * wind) * (0.5 + 1.4 * random());
        flurryOf(random, CHIME_VOICE.scale.length).forEach((strike) => ring(strike, at, distanceBetween(at, ears), now + GLIDE_SECONDS));
      });
    },
  };
}

