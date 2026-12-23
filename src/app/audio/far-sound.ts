/** @central Puts a voice that carries across the world in its place: from its direction, later the farther it is, softer, and duller, because air and hills keep the high notes. Every far voice goes through here, so what stands between it and the ears can be added in this one place. */
import { distanceBetween, type Vec3 } from '../../engine/math/index.ts';
import { LONGEST_TRAVEL_SECONDS, travelSeconds } from './wind-voice.ts';

export const FAR_SOUND = { fullMetres: 45, rolloff: 1.1, farthestMetres: 420, silentMetres: 520, clearHertz: 9000, dullHertz: 160, dullsOver: 90, follows: 0.12 } as const;

export interface FarVoice {
  readonly output: AudioNode;
}

export interface FarPlace {
  readonly move: (position: Vec3, ears: Vec3, now: number) => void;
}

export function farLoudness(metres: number): number {
  const spread = FAR_SOUND.fullMetres / (FAR_SOUND.fullMetres + FAR_SOUND.rolloff * Math.max(0, metres - FAR_SOUND.fullMetres));
  return spread * Math.max(0, Math.min(1, (FAR_SOUND.silentMetres - metres) / (FAR_SOUND.silentMetres - FAR_SOUND.farthestMetres)));
}

export function farHertz(metres: number): number {
  return FAR_SOUND.dullHertz + (FAR_SOUND.clearHertz - FAR_SOUND.dullHertz) * Math.exp(-metres / FAR_SOUND.dullsOver);
}

export function placeFarSound(context: BaseAudioContext, { output }: FarVoice, into: AudioNode): FarPlace {
  const travel = new DelayNode(context, { maxDelayTime: LONGEST_TRAVEL_SECONDS });
  const dulled = new BiquadFilterNode(context, { type: 'lowpass', frequency: FAR_SOUND.dullHertz, Q: 0.3 });
  const level = new GainNode(context, { gain: 0 });
  const place = new PannerNode(context, { panningModel: 'HRTF', rolloffFactor: 0 });
  output.connect(travel).connect(dulled).connect(level).connect(place).connect(into);
  return {
    move: (position, ears, now) => {
      const metres = distanceBetween(position, ears);
      const glide = (param: AudioParam, value: number): void => void param.setTargetAtTime(value, now, FAR_SOUND.follows);
      glide(travel.delayTime, Math.min(LONGEST_TRAVEL_SECONDS, travelSeconds(position, ears)));
      glide(dulled.frequency, farHertz(metres));
      glide(level.gain, farLoudness(metres));
      glide(place.positionX, position[0]);
      glide(place.positionY, position[1]);
      glide(place.positionZ, position[2]);
    },
  };
}
