/** @central Runs a lesson in the living world: it brings the being to the place, turns each answer into a throw, waits for the stone, and then says what the throw showed. The questions are in first-lesson.ts, the card in lesson-card.ts, the drawing in stone-traces.ts and the view in stone-camera.ts. */
import type { CameraPose } from '../../engine/camera/index.ts';
import type { TracesShown } from '../../engine/gpu/index.ts';
import { distanceBetween, type Vec3 } from '../../engine/math/index.ts';
import type { StoneFlight, StoneLand } from '../../engine/physics/index.ts';
import { LESSON_ENDS, lengthOfTime, NEEDS_NUMBER, type Question, QUESTIONS, type Throw, type Verdict } from './first-lesson.ts';
import { bindLessonCard, type CardNow } from './lesson-card.ts';
import type { LessonKeep } from './lesson-keep.ts';
import type { LessonPlace } from './lesson-place.ts';
import { createStoneCamera } from './stone-camera.ts';
import { createStoneTraces } from './stone-traces.ts';
import { flownFor, isOver, landedOf, thrown, type Thrown } from './throwing.ts';

export const CLASSROOM = { strays: 1.2, saysPaceFrom: 1.05 } as const;

export interface ClassroomParts {
  readonly page: HTMLElement;
  readonly place: LessonPlace | undefined;
  readonly land: StoneLand;
  readonly keep: LessonKeep;
  readonly standThere: (place: LessonPlace) => void;
  readonly being: () => Vec3;
  readonly now: () => number;
}

export interface Classroom {
  readonly open: () => boolean;
  readonly isOpen: () => boolean;
  readonly tell: () => void;
  readonly look: (pose: CameraPose, sun: Vec3, seconds: number) => CameraPose;
  readonly traces: (now: number) => TracesShown | undefined;
}

interface Told {
  readonly stone: Thrown;
  readonly verdict: Verdict | undefined;
}

const STOPPED_WATCH = '0.00 s';
const QUIET_CARD: CardNow = { watch: STOPPED_WATCH, says: '', tone: 'none', isBusy: false, mayGoOn: false };
const toneOf = ({ isRight }: Verdict): CardNow['tone'] => (isRight ? 'right' : 'wrong');

export function createClassroom({ page, place, land, keep, standThere, being, now }: ClassroomParts, signal: AbortSignal): Classroom {
  const camera = createStoneCamera();
  const drawing = createStoneTraces();
  let answered = new Set(keep.read());
  let isOpen = false;
  let number = 0;
  let told: Told | undefined;
  let checked: Verdict | undefined;
  let past: readonly StoneFlight[] = [];
  const question = (): Question => QUESTIONS[number]!;

  const ask = (index: number): void => {
    if (!place) return;
    [number, told, checked, past] = [index, undefined, undefined, []];
    const asked = question();
    const { title, asks, label, unit, idea, formula } = asked;
    const wording = asked.kind === 'measured' ? { shows: 'both', answers: 'Verificar', firstTry: undefined } as const : { shows: 'answer', answers: 'Jectar', firstTry: asked.firstTry } as const;
    card.ask({ number, title, asks: asks(place.facts), label, unit, idea, formula, ...wording, answered: QUESTIONS.map(({ id }) => answered.has(id)) });
    card.tell(QUIET_CARD);
  };
  const throwIt = (how: Throw, judge?: (stone: Thrown) => Verdict): void => {
    if (!place) return;
    if (distanceBetween(being(), place.feet) > CLASSROOM.strays) standThere(place);
    if (told) past = [...past, told.stone.flight];
    checked = undefined;
    const stone = thrown(place, how, land, now());
    told = { stone, verdict: judge?.(stone) };
  };
  const remember = ({ isRight }: Verdict): void => {
    const { id } = question();
    if (!isRight || answered.has(id)) return;
    answered = new Set([...answered, id]);
    keep.write([...answered]);
  };
  const answer = (value: number | undefined): void => {
    if (!place) return;
    if (value === undefined) {
      checked = NEEDS_NUMBER;
      return;
    }
    const { facts } = place;
    const asked = question();
    if (asked.kind === 'measured') {
      checked = asked.judge(value, facts);
      remember(checked);
    } else throwIt(asked.throws(value, facts), (stone) => asked.judge(value, facts, landedOf(stone)));
  };
  const leave = (): void => {
    [isOpen, told, checked, past] = [false, undefined, undefined, []];
    card.open(false);
  };
  const card = bindLessonCard(page, {
    answer,
    show: () => {
      const asked = question();
      if (asked.kind === 'measured') throwIt(asked.shows);
    },
    goTo: ask,
    goOn: () => (number + 1 < QUESTIONS.length ? ask(number + 1) : leave()),
    leave,
  }, signal);
  signal.addEventListener('abort', leave, { once: true });

  const watchOf = ({ stone }: Told): string => {
    const pace = stone.pace > CLASSROOM.saysPaceFrom ? `, monstrate ${stone.pace < 10 ? stone.pace.toFixed(1) : Math.round(stone.pace)} vices plus rapide` : '';
    const flown = flownFor(stone, now());
    return `${flown < 90 ? `${flown.toFixed(2)} s` : lengthOfTime(flown)}${pace}`;
  };
  return {
    open: () => {
      if (!place) return false;
      isOpen = true;
      standThere(place);
      card.open(true);
      ask(Math.max(0, QUESTIONS.findIndex(({ id }) => !answered.has(id))));
      return true;
    },
    isOpen: () => isOpen,
    tell: () => {
      if (!isOpen) return;
      const isFlying = told !== undefined && !isOver(told.stone, now());
      const verdict = checked ?? (isFlying ? undefined : told?.verdict);
      if (verdict) remember(verdict);
      const ends = verdict?.isRight && number === QUESTIONS.length - 1 ? ` ${LESSON_ENDS}` : '';
      card.tell({
        watch: told ? watchOf(told) : STOPPED_WATCH,
        says: verdict ? verdict.says + ends : '',
        tone: verdict ? toneOf(verdict) : 'none',
        isBusy: isFlying,
        mayGoOn: verdict?.isRight === true,
      });
    },
    look: (pose, sun, seconds) => camera.look(pose, isOpen ? told?.stone : undefined, sun, isOpen ? card.pushesAside() : 0, now(), seconds),
    traces: (seconds) => {
      const asked = question();
      return isOpen && place ? drawing.shown({ flying: told?.stone, past, light: asked.kind === 'thrown' && asked.aimsAtLight ? place.light : undefined }, seconds) : undefined;
    },
  };
}
