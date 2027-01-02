export const STEP_SECONDS = 1 / 60;
export const MAX_STEPS_PER_FRAME = 4;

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

export function advanceClock(pending: number, elapsedSeconds: number, timeScale = 1): ClockAdvance {
  const owed = Math.min(pending + Math.max(elapsedSeconds, 0) * Math.max(timeScale, 0), STEP_SECONDS * MAX_STEPS_PER_FRAME);
  const steps = Math.floor(owed / STEP_SECONDS + 1e-9);
  const remaining = Math.max(owed - steps * STEP_SECONDS, 0);
  return { steps, pending: remaining, blend: remaining / STEP_SECONDS };
}

export function startFixedStepLoop(handlers: LoopHandlers, signal?: AbortSignal): void {
  let previous = performance.now();
  let pending = 0;
  const frame = (now: number): void => {
    if (signal?.aborted) return;
    const frameSeconds = (now - previous) / 1000;
    const advance = advanceClock(pending, frameSeconds, handlers.timeScale?.() ?? 1);
    previous = now;
    pending = advance.pending;
    try {
      for (let i = 0; i < advance.steps; i++) handlers.step(STEP_SECONDS, i === advance.steps - 1);
      handlers.draw(advance.blend, frameSeconds);
    } catch (error) {
      handlers.stopped(error);
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
