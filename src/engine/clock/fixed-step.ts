export const STEP_SECONDS = 1 / 60;
const MAX_STEPS_PER_FRAME = 8;

export interface LoopHandlers {
  readonly step: (seconds: number) => void;
  readonly draw: () => void;
}

export function startFixedStepLoop(handlers: LoopHandlers): void {
  let previous = performance.now();
  let pending = 0;
  const frame = (now: number): void => {
    pending = Math.min(pending + (now - previous) / 1000, STEP_SECONDS * MAX_STEPS_PER_FRAME);
    previous = now;
    while (pending >= STEP_SECONDS) {
      handlers.step(STEP_SECONDS);
      pending -= STEP_SECONDS;
    }
    handlers.draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
