/** @central Where the time of each picture goes on the processor. A slow picture makes the world take several steps to catch up, so one step is never the whole of the simulation: every step, the drawing orders and the building beside them are added up picture by picture. Whatever of a picture is left after that was spent waiting, for the card, the display or the browser. `aloneSeconds` is how long a picture would take if the card needed no time at all. */
import { elapsedMilliseconds, MAX_STEPS_PER_FRAME, STEP_SECONDS } from '../engine/clock/index.ts';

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
