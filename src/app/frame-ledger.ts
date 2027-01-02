/** @central Where the time of each picture goes on the processor. A slow picture makes the world take several steps to catch up, so one step is never the whole of the simulation: every step, the drawing orders and the building beside them are added up picture by picture. Whatever of a picture is left after that was spent waiting, for the card, the display or the browser. `aloneSeconds` is how long a picture would take if the card needed no time at all. Whether the pictures wait for the processor is told from the last second, never from one picture, since pictures with one step and with two take turns. */
import { elapsedMilliseconds, MAX_STEPS_PER_FRAME, STEP_SECONDS } from '../engine/clock/index.ts';

export const PROCESSOR_PACE = { overSeconds: 1, holdsFrom: 0.8 } as const;

export const LEDGER_ENTRIES = ['simulation', 'drawing', 'building'] as const;
export type LedgerEntry = (typeof LEDGER_ENTRIES)[number];

export interface SpentTime extends Readonly<Record<LedgerEntry, number>> {
  readonly steps: number;
}

export interface FrameLedger {
  readonly spend: (entry: LedgerEntry, work: () => void) => void;
  readonly close: () => void;
  readonly last: () => SpentTime;
}

export const nothingSpent: SpentTime = { simulation: 0, drawing: 0, building: 0, steps: 0 };

export function createFrameLedger(measured: (work: () => void) => number = elapsedMilliseconds): FrameLedger {
  let last = nothingSpent;
  let open = nothingSpent;
  return {
    spend: (entry, work) => {
      const spent = measured(work);
      open = { ...open, [entry]: open[entry] + spent, steps: open.steps + (entry === 'simulation' ? 1 : 0) };
    },
    close: () => {
      last = open;
      open = nothingSpent;
    },
    last: () => last,
  };
}

export const waitedMilliseconds = (frameMilliseconds: number, spent: SpentTime): number => Math.max(0, frameMilliseconds - LEDGER_ENTRIES.reduce((sum, entry) => sum + spent[entry], 0));

export function aloneSeconds({ simulation, drawing, building, steps }: SpentTime): number {
  const besides = (drawing + building) / 1000;
  const eachStep = steps > 0 ? simulation / steps / 1000 : 0;
  const atMost = besides + eachStep * MAX_STEPS_PER_FRAME;
  return eachStep < STEP_SECONDS ? Math.min(atMost, besides / (1 - eachStep / STEP_SECONDS)) : atMost;
}

export interface RecentPace {
  readonly frameSeconds: number;
  readonly spent: SpentTime;
}

export const startingPace: RecentPace = { frameSeconds: 0, spent: nothingSpent };

export function paceAfter({ frameSeconds: before, spent }: RecentPace, frameSeconds: number, last: SpentTime): RecentPace {
  const share = 1 - Math.exp(-frameSeconds / PROCESSOR_PACE.overSeconds);
  const eased = (from: number, to: number): number => from + (to - from) * share;
  return {
    frameSeconds: eased(before, frameSeconds),
    spent: { simulation: eased(spent.simulation, last.simulation), drawing: eased(spent.drawing, last.drawing), building: eased(spent.building, last.building), steps: eased(spent.steps, last.steps) },
  };
}

export const isHeldByProcessor = ({ frameSeconds, spent }: RecentPace): boolean => aloneSeconds(spent) >= frameSeconds * PROCESSOR_PACE.holdsFrom;
