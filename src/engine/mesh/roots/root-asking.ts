/** @central How the growing of the roots asks for its chores. `early` says that an answer will be wanted, `answerTo` waits for it, and whoever drives the `Growing` sees to it that the answer is there when it goes on. A long dress is asked for in runs of corners, so several threads can sew at it: `createSewing`. */
import type { AnswerTo, ChoreName, ChoreOf } from './root-chores.ts';
import { ROOT_VERTEX_BYTES } from './root-load.ts';
import type { RootSolid } from './root-mesh.ts';

export interface Asked<Name extends ChoreName = ChoreName> {
  readonly chore: ChoreOf<Name>;
  answer?: AnswerTo<Name>;
}

export type Growing<Result> = Generator<Asked | undefined, Result, undefined>;
export type Announce = (asked: Asked) => void;
export type Early = <Name extends ChoreName>(chore: ChoreOf<Name>) => Asked<Name>;
export type Range = readonly [from: number, until: number];

export const NO_WINDOWS = new Float32Array();
const CORNERS_EACH = 120_000;

export function* answerTo<Name extends ChoreName>(asked: Asked<Name>): Growing<AnswerTo<Name>> {
  yield asked as Asked;
  const { answer } = asked;
  delete asked.answer;
  return answer as AnswerTo<Name>;
}

export const askedBy = (announce: Announce): Early => <Name extends ChoreName>(chore: ChoreOf<Name>): Asked<Name> => {
  const asked: Asked<Name> = { chore };
  announce(asked as Asked);
  return asked;
};

export interface Dressing {
  readonly wrought: Range;
  readonly windows: Float32Array;
  readonly most?: number;
}

export interface Dressed {
  readonly parts: readonly Asked<'dress'>[];
  readonly most: number;
  readonly count: number;
}

export interface Sewing {
  readonly begin: (solid: Pick<RootSolid, 'corners' | 'normals'>, dressing: Dressing) => Dressed;
  readonly finish: (dressed: Dressed) => Growing<ArrayBuffer>;
}

const inRanges = (whole: number, most: number): readonly Range[] => Array.from({ length: Math.ceil(whole / most) }, (_, index) => [index * most, Math.min(whole, (index + 1) * most)]);

export const createSewing = (early: Early): Sewing => ({
  begin: ({ corners, normals }, { wrought, windows, most = CORNERS_EACH }) => {
    const count = corners.length / 3;
    const parts = inRanges(count, most).map(([from, until]) => early<'dress'>({ does: 'dress', corners: corners.slice(from * 3, until * 3), normals: normals.slice(from * 3, until * 3), windows, wrought: [wrought[0] - from, wrought[1] - from] }));
    return { parts, most, count };
  },
  *finish({ parts, most, count }) {
    const whole = new Uint8Array(count * ROOT_VERTEX_BYTES);
    for (const [index, part] of parts.entries()) whole.set(new Uint8Array(yield* answerTo(part)), index * most * ROOT_VERTEX_BYTES);
    return whole.buffer;
  },
});
