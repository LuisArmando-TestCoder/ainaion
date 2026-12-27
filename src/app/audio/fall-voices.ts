/** @central The waterfalls that can be heard from where the ears are. A fall gets a voice when it comes within hearing and loses it when it is left behind, so at most a few sound at once and the falls of the far side of the world cost nothing. Each voice is heard from the foot of its own fall. */
import { distanceBetween, type Vec3 } from '../../engine/math/index.ts';
import type { RiverFalling } from '../../engine/world/index.ts';
import { placeFarSound } from './far-sound.ts';
import { createWaterfallVoice } from './waterfall-voice.ts';

export const FALLS_HEARD = { within: 480, leftAt: 530, atOnce: 3 } as const;

export interface FallVoices {
  readonly hear: (falls: readonly RiverFalling[], ears: Vec3, now: number) => void;
}

export function fallsWithinHearing(falls: readonly RiverFalling[], ears: Vec3, isHeard: (fall: RiverFalling) => boolean): readonly RiverFalling[] {
  return falls
    .map((fall) => ({ fall, metres: distanceBetween(fall.foot, ears) }))
    .filter(({ fall, metres }) => metres < (isHeard(fall) ? FALLS_HEARD.leftAt : FALLS_HEARD.within))
    .sort((one, other) => one.metres - other.metres)
    .slice(0, FALLS_HEARD.atOnce)
    .map(({ fall }) => fall);
}

export function createFallVoices(context: BaseAudioContext, noise: AudioBuffer, into: AudioNode): FallVoices {
  const started = (fall: RiverFalling) => {
    const voice = createWaterfallVoice(context, noise, fall);
    return { voice, place: placeFarSound(context, voice, into) };
  };
  const sounding = new Map<RiverFalling, ReturnType<typeof started>>();
  return {
    hear: (falls, ears, now) => {
      const near = fallsWithinHearing(falls, ears, (fall) => sounding.has(fall));
      [...sounding].filter(([fall]) => !near.includes(fall)).forEach(([fall, { voice }]) => {
        voice.stop();
        voice.output.disconnect();
        sounding.delete(fall);
      });
      near.forEach((fall) => {
        const heard = sounding.get(fall) ?? started(fall);
        sounding.set(fall, heard);
        heard.place.move(fall.foot, ears, now);
      });
    },
  };
}
