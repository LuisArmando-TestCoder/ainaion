/** @central The faint chimes of falling snow. Where it snows, tiny bells ring all around the ears, each where a flake might be, so softly that together they are a shimmer and none stands out. They are small cousins of the temple's tubes (chime-voice.ts), higher and far quieter, heard almost only through the long echo that every enclosed place shares. They ring only notes that the snow's song and the song now playing have in common, on the music's own tuning, so they are never out of tune with it. The higher a chime, the softer it is, by the same rule as the music's highs. The more it snows and blows, the more of them ring. */
import { heardShare, RUNG_OUT } from './falloff.ts';
import { add, normalize, scale, type Vec3 } from '../../engine/math/index.ts';
import { hertzOf, ladder, type PitchClass, sharedNotes } from '../../engine/music/index.ts';
import { type SongName, SONGS } from '../../game/songs.ts';
import { createRng, type Rng } from '../../engine/rng/index.ts';
import { type EnclosedEcho, HALL_ECHO } from './enclosed-echo.ts';
import { airiness } from './music/voices.ts';
import { placedLiftAt } from './final-mix.ts';
import { placedAt } from './placing.ts';

export const SNOW_CHIMES = {
  lowestPitch: 57,
  rungs: 11,
  highestPitch: 74,
  fewestShared: 3,
  perSecond: 3.2,
  windyPerSecond: 7,
  strongWind: 10,
  level: 0.008,
  softest: 0.25,
  dryShare: 0.22,
  echoShare: 0.85,
  overtones: [[1, 1, 1.9], [2.756, 0.16, 0.7]],
  strikeSeconds: 0.004,
  nearest: 1.5,
  farthest: 9,
  highest: 5,
  most: 28,
  seed: 1931,
} as const;

export function snowChimePitches(song: SongName): readonly number[] {
  const shared = sharedNotes(SONGS.snow.scale, SONGS[song].scale);
  const notes: readonly PitchClass[] = shared.length >= SNOW_CHIMES.fewestShared ? shared : SONGS[song].scale;
  return ladder(notes, SNOW_CHIMES.lowestPitch, SNOW_CHIMES.rungs).filter((pitch) => pitch <= SNOW_CHIMES.highestPitch);
}

export function chimesPerSecond(snowfall: number, windSpeed: number): number {
  const windy = Math.min(1, windSpeed / SNOW_CHIMES.strongWind);
  return snowfall * (SNOW_CHIMES.perSecond + (SNOW_CHIMES.windyPerSecond - SNOW_CHIMES.perSecond) * windy);
}

export const softness = (hertz: number): number => airiness(hertz) / airiness(hertzOf(SNOW_CHIMES.lowestPitch));

export const restBetween = (random: Rng, perSecond: number): number => -Math.log(1 - random()) / perSecond;

export interface SnowHeard {
  readonly snowfall: number;
  readonly windSpeed: number;
  readonly song: SongName;
}

export interface SnowChimeVoice {
  readonly hear: (snow: SnowHeard, ears: Vec3, seconds: number) => void;
}

export interface ChimesInto {
  readonly dry: AudioNode;
  readonly wet: AudioNode;
}

export function createSnowChimeVoice(context: BaseAudioContext, into: ChimesInto, echo: Pick<EnclosedEcho, 'open'>): SnowChimeVoice {
  const random = createRng(SNOW_CHIMES.seed);
  const dry = new GainNode(context, { gain: 0 });
  const wet = new GainNode(context, { gain: 0 });
  dry.connect(into.dry);
  wet.connect(into.wet);
  let sounding = 0;
  let nextIn = 0;

  const flakeAround = (ears: Vec3): Vec3 => {
    const up = normalize(ears);
    const aside = normalize([random() - 0.5, random() - 0.5, random() - 0.5]);
    const level = SNOW_CHIMES.nearest + (SNOW_CHIMES.farthest - SNOW_CHIMES.nearest) * random();
    return add(ears, add(scale(aside, level), scale(up, SNOW_CHIMES.highest * random())));
  };
  const ring = (pitch: number, at: Vec3, strength: number): void => {
    sounding += 1;
    const start = context.currentTime;
    const place = placedAt(context, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: SNOW_CHIMES.farthest, positionX: at[0], positionY: at[1], positionZ: at[2] });
    place.connect(dry);
    place.connect(wet);
    SNOW_CHIMES.overtones.forEach(([ratio, share, fades], index) => {
      const hertz = hertzOf(pitch) * ratio;
      const peak = SNOW_CHIMES.level * strength * share * softness(hertz) / placedLiftAt(context.sampleRate);
      const rings = fades * heardShare(peak, 1e-6);
      const tone = new OscillatorNode(context, { frequency: hertz });
      const level = new GainNode(context, { gain: 0 });
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(peak, start + SNOW_CHIMES.strikeSeconds);
      level.gain.exponentialRampToValueAtTime(peak * RUNG_OUT, start + rings);
      tone.connect(level).connect(place);
      tone.start(start);
      tone.stop(start + rings);
      if (index > 0) return;
      tone.onended = () => {
        sounding -= 1;
        place.disconnect();
      };
    });
  };
  return {
    hear: ({ snowfall, windSpeed, song }, ears, seconds) => {
      const now = context.currentTime;
      dry.gain.setTargetAtTime(SNOW_CHIMES.dryShare * snowfall, now, HALL_ECHO.followSeconds);
      wet.gain.setTargetAtTime(SNOW_CHIMES.echoShare * snowfall, now, HALL_ECHO.followSeconds);
      if (snowfall <= 0) return;
      echo.open();
      nextIn -= seconds;
      if (nextIn > 0) return;
      nextIn = restBetween(random, chimesPerSecond(snowfall, windSpeed));
      if (sounding >= SNOW_CHIMES.most) return;
      const pitches = snowChimePitches(song);
      ring(pitches[Math.floor(random() * pitches.length)]!, flakeAround(ears), SNOW_CHIMES.softest + (1 - SNOW_CHIMES.softest) * random() ** 2);
    },
  };
}
