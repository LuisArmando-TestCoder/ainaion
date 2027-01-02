export const STEP_SECONDS = 1 / 60;
export const MAX_STEPS_PER_FRAME = 4;
export const STEPS_BUDGET = { seconds: 0.05, follows: 0.5 } as const;

export const stepsAfforded = (secondsPerStep: number): number => Math.max(1, Math.min(MAX_STEPS_PER_FRAME, Math.floor(STEPS_BUDGET.seconds / Math.max(secondsPerStep, 1e-6))));

export interface LoopHandlers {
  readonly step: (seconds: number, isLastBeforePicture: boolean) => void;
  readonly draw: (blend: number, frameSeconds: number) => void;
  readonly timeScale?: () => number;
  readonly stopped: (error: unknown) => void;
}

export interface ClockAdvance {
  readonly steps: number;
  readonly pending: number;
  readonly blend: number;
}

export function advanceClock(pending: number, elapsedSeconds: number, timeScale = 1, most = MAX_STEPS_PER_FRAME): ClockAdvance {
  const owed = Math.min(pending + Math.max(elapsedSeconds, 0) * Math.max(timeScale, 0), STEP_SECONDS * most);
  const steps = Math.floor(owed / STEP_SECONDS + 1e-9);
  const remaining = Math.max(owed - steps * STEP_SECONDS, 0);
  return { steps, pending: remaining, blend: remaining / STEP_SECONDS };
}

export function startFixedStepLoop(handlers: LoopHandlers, signal?: AbortSignal): void {
  let previous = performance.now();
  let pending = 0;
  let secondsPerStep = 0;
  const frame = (now: number): void => {
    if (signal?.aborted) return;
    const frameSeconds = (now - previous) / 1000;
    const advance = advanceClock(pending, frameSeconds, handlers.timeScale?.() ?? 1, stepsAfforded(secondsPerStep));
    previous = now;
    pending = advance.pending;
    try {
      const began = performance.now();
      for (let i = 0; i < advance.steps; i++) handlers.step(STEP_SECONDS, i === advance.steps - 1);
      const took = (performance.now() - began) / 1000;
      if (advance.steps > 0) secondsPerStep += (took / advance.steps - secondsPerStep) * (took / advance.steps > secondsPerStep ? 1 : STEPS_BUDGET.follows);
      handlers.draw(advance.blend, frameSeconds);
    } catch (error) {
      handlers.stopped(error);
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
