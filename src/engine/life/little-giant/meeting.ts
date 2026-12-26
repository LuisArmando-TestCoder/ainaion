/** @central The meeting of the little giant and a great one. It begins when the little one, already somebody's companion, comes near, and it lasts as long as their song. They meet again only after they have parted. When a song has been sung to its end, `sungWith` names the great one for that one step. */
import { distanceBetween, length, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { GIANT_MEETING } from './plan.ts';

export interface GiantMeeting {
  readonly secondsIn: number;
  readonly lasts: number;
  readonly big: Vec3;
  readonly little: Vec3;
}

export interface GreatOne {
  readonly middle: Vec3;
  readonly beak: Vec3;
}

export interface Meetings {
  readonly now: () => GiantMeeting | null;
  readonly sungWith: () => number | null;
  readonly step: (little: Vec3 | null, great: readonly GreatOne[], seconds: number) => GiantMeeting | null;
}

export function metresBetween(little: Vec3, middle: Vec3): number {
  if (Math.abs(length(little) - length(middle)) > GIANT_MEETING.realm) return Infinity;
  return distanceBetween(little, scale(normalize(middle), length(little)));
}

export function singingShare({ secondsIn, lasts }: Pick<GiantMeeting, 'secondsIn' | 'lasts'>): number {
  const share = Math.max(0, Math.min(1, secondsIn - GIANT_MEETING.singsAfter, (lasts - GIANT_MEETING.singsUntil - secondsIn) / 2));
  return share * share * (3 - 2 * share);
}

export function createMeetings(lasts: number): Meetings {
  let met: number | null = null;
  let secondsIn: number | null = null;
  let meeting: GiantMeeting | null = null;
  let sungWith: number | null = null;
  const apartNow = (little: Vec3 | null, great: readonly GreatOne[]): number => (little && met !== null ? metresBetween(little, great[met]!.middle) : Infinity);
  return {
    now: () => meeting,
    sungWith: () => sungWith,
    step: (little, great, seconds) => {
      sungWith = null;
      if (met !== null && (apartNow(little, great) > GIANT_MEETING.partsBeyond || !little)) [met, secondsIn] = [null, null];
      if (met === null && little) {
        const near = great.findIndex(({ middle }) => metresBetween(little, middle) < GIANT_MEETING.within);
        if (near >= 0) [met, secondsIn] = [near, 0];
      } else if (secondsIn !== null) {
        secondsIn = secondsIn + seconds < lasts ? secondsIn + seconds : null;
        if (secondsIn === null) sungWith = met;
      }
      meeting = little && met !== null && secondsIn !== null ? { secondsIn, lasts, big: great[met]!.beak, little } : null;
      return meeting;
    },
  };
}
