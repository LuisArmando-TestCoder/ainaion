/** @central What a very slow step was busy with. A step is one turn of the whole world, and when one takes far too long nobody sees why afterwards. So every step writes down how long each of its parts took and how many questions about solid things each part asked, and only the slowest recent step is kept, for the stopwatch and the debug handle to show. A part within a part is counted once, in the inner one. The clock is lent by whoever turns the world. Each part costs two looks at the clock, and a question costs one addition. STEP_DIARY is the one diary of a page. */
export const STEP_DIARY = { slowFrom: 60, keepsFor: 30_000, dearest: 3 } as const;

export const STEP_PARTS = ['moving', 'room', 'feet', 'limbs', 'hands', 'holds', 'things', 'board', 'beasts', 'life', 'giants', 'hearing', 'rest'] as const;
export type StepPart = (typeof STEP_PARTS)[number];

export interface PartSpent {
  readonly part: StepPart;
  readonly milliseconds: number;
  readonly questions: number;
}

export interface SlowStep {
  readonly at: number;
  readonly milliseconds: number;
  readonly questions: number;
  readonly dearest: readonly PartSpent[];
}

export interface StepDiary {
  readonly step: (now: () => number, work: () => void) => void;
  readonly part: <Result>(part: StepPart, work: () => Result) => Result;
  readonly asks: () => void;
  readonly slowest: () => SlowStep | null;
}

export function createStepDiary(): StepDiary {
  let now = (): number => 0;
  const spent = new Map<StepPart, { milliseconds: number; questions: number }>();
  let questions = 0;
  let kept: SlowStep | null = null;
  let within = { milliseconds: 0, questions: 0 };

  const part = <Result>(name: StepPart, work: () => Result): Result => {
    const [began, asked, outer] = [now(), questions, within];
    const inner = { milliseconds: 0, questions: 0 };
    within = inner;
    try {
      return work();
    } finally {
      const whole = { milliseconds: now() - began, questions: questions - asked };
      const before = spent.get(name) ?? { milliseconds: 0, questions: 0 };
      spent.set(name, { milliseconds: before.milliseconds + whole.milliseconds - inner.milliseconds, questions: before.questions + whole.questions - inner.questions });
      outer.milliseconds += whole.milliseconds;
      outer.questions += whole.questions;
      within = outer;
    }
  };

  const slowest = (): SlowStep | null => (kept && now() - kept.at < STEP_DIARY.keepsFor ? kept : null);

  return {
    part,
    slowest,
    asks: () => {
      questions++;
    },
    step: (clock, work) => {
      now = clock;
      spent.clear();
      within = { milliseconds: 0, questions: 0 };
      questions = 0;
      part('rest', work);
      const { milliseconds } = within;
      if (milliseconds < STEP_DIARY.slowFrom || milliseconds < (slowest()?.milliseconds ?? 0)) return;
      const dearest = [...spent].map(([name, each]) => ({ part: name, ...each })).sort((one, other) => other.milliseconds - one.milliseconds).slice(0, STEP_DIARY.dearest);
      kept = { at: now(), milliseconds, questions, dearest };
    },
  };
}

export const stepDiary = createStepDiary();
