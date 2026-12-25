/** @central Dragging the hour on screen turns the planet: a drag as wide as the window is one whole day, later to the right and earlier to the left. */
import { DAY_SECONDS } from '../engine/world/index.ts';

export const secondsDragged = (pixels: number, windowWidth: number): number => (pixels / windowWidth) * DAY_SECONDS;

export function bindHourDrag(hour: HTMLElement, turnBy: (seconds: number) => void, signal: AbortSignal): void {
  let heldAt: number | undefined;
  const letGo = (): void => {
    heldAt = undefined;
  };
  hour.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    heldAt = event.clientX;
    hour.setPointerCapture(event.pointerId);
  }, { signal });
  hour.addEventListener('pointermove', (event) => {
    if (heldAt === undefined || !event.isPrimary) return;
    turnBy(secondsDragged(event.clientX - heldAt, window.innerWidth));
    heldAt = event.clientX;
  }, { signal });
  hour.addEventListener('lostpointercapture', letGo, { signal });
}
