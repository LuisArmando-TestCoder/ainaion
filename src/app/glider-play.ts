/** @central Between the controls and the staff glider: which short help to show, where a visitor is set down to find it, and how its row is read for the picture. */
import { add, cross, normalize, scale, smoothstep, type Vec3 } from '../engine/math/index.ts';
import type { GliderStage, Gliding } from '../engine/physics/index.ts';
import { GLIDER_ROW, type LastCanyon } from '../engine/world/index.ts';

export const GLIDER_PLAY = { shownFor: 9, leapShownFor: 12, stands: { back: 2, aside: 0.7 }, lookUp: -0.05, leavesTheBack: [0, 0.4] } as const;

export type GliderHelp = 'none' | 'take' | 'open' | 'leap' | 'fly';

export interface GliderHint {
  readonly step: (stage: GliderStage, isNear: boolean, isFree: boolean, seconds: number) => GliderHelp;
}

const HELP_FOR: Partial<Readonly<Record<GliderStage, GliderHelp>>> = { back: 'open', hand: 'open', open: 'leap', flying: 'fly' };

export function createGliderHint(): GliderHint {
  const spent = { none: 0, take: 0, open: 0, leap: 0, fly: 0 };
  return {
    step: (stage, isNear, isFree, seconds) => {
      if (!isFree) return 'none';
      if (stage === 'waiting') return isNear ? 'take' : 'none';
      const help = stage === 'open' && spent.fly > 0 ? 'none' : (HELP_FOR[stage] ?? 'none');
      if (help === 'none') return help;
      spent[help] += seconds;
      return spent[help] < (help === 'open' ? GLIDER_PLAY.shownFor : GLIDER_PLAY.leapShownFor) ? help : 'none';
    },
  };
}

export function staffInOwnSight(row: Float32Array, { stage, carried }: Pick<Gliding, 'stage' | 'carried'>, ownBodyShown: number): Float32Array {
  if (stage() === 'waiting' || stage() === 'taking') return row;
  const drawn = smoothstep(...GLIDER_PLAY.leavesTheBack, carried());
  const seen = Float32Array.from(row);
  seen[GLIDER_ROW.shown]! *= ownBodyShown + (1 - ownBodyShown) * drawn;
  return seen;
}

export function besideTheGlider({ at, facing }: LastCanyon): { readonly at: Vec3; readonly facing: Vec3 } {
  const { back, aside } = GLIDER_PLAY.stands;
  return { at: normalize(add(at, add(scale(facing, -back), scale(cross(normalize(at), facing), -aside)))), facing };
}
