/** @central A gallery that sways sideways: one row of tiles whose chosen one always stands in the middle. It is swayed by the browser's own swipe, by dragging with the mouse or by the wheel, and the tile that comes to rest in the middle is the one that is chosen. Only a hand chooses; a row that moves by itself never does. */
import { createWheelTurn } from './slides.ts';

export const GALLERY_SWAY = { leastDrag: 6 } as const;

export interface Sway {
  readonly centre: (tile: HTMLElement, behavior: ScrollBehavior) => void;
  readonly wasDragged: () => boolean;
}

const middleOf = ({ offsetLeft, offsetWidth }: HTMLElement): number => offsetLeft + offsetWidth / 2;

export const nearestTo = (middle: number, middles: readonly number[]): number => middles.reduce((best, each, index) => (Math.abs(each - middle) < Math.abs(middles[best]! - middle) ? index : best), 0);

export function bindSway(track: HTMLElement, choose: (tile: HTMLElement) => void, signal: AbortSignal): Sway {
  const wheelTurn = createWheelTurn();
  let held: { readonly from: number; readonly scrolled: number } | undefined;
  let isByHand = false;
  let isDragged = false;
  const shown = (): readonly HTMLElement[] => [...track.children].filter((tile): tile is HTMLElement => tile instanceof HTMLElement && !tile.hidden);
  const inTheMiddle = (): number => nearestTo(track.scrollLeft + track.clientWidth / 2, shown().map(middleOf));
  const centre = (tile: HTMLElement, behavior: ScrollBehavior): void => track.scrollTo({ left: middleOf(tile) - track.clientWidth / 2, behavior });
  const settleOn = (index: number): void => {
    const tile = shown()[index];
    if (!tile) return;
    centre(tile, 'smooth');
    choose(tile);
  };
  const heard = { signal };
  track.addEventListener('pointerdown', ({ pointerType, clientX }) => {
    isDragged = false;
    if (pointerType === 'mouse') held = { from: clientX, scrolled: track.scrollLeft };
    else isByHand = true;
  }, heard);
  window.addEventListener('pointermove', ({ clientX }) => {
    if (!held) return;
    const moved = clientX - held.from;
    if (!isDragged && Math.abs(moved) < GALLERY_SWAY.leastDrag) return;
    isDragged = true;
    track.toggleAttribute('data-held', true);
    track.scrollLeft = held.scrolled - moved;
  }, heard);
  const letGo = (): void => {
    const wasHeld = held !== undefined;
    held = undefined;
    if (!wasHeld || !isDragged) return;
    const nearest = inTheMiddle();
    track.removeAttribute('data-held');
    settleOn(nearest);
  };
  window.addEventListener('pointerup', letGo, heard);
  window.addEventListener('pointercancel', letGo, heard);
  track.addEventListener('wheel', ({ deltaX, deltaY, timeStamp }) => {
    const by = wheelTurn(deltaX, deltaY, timeStamp);
    if (by !== 0) settleOn(Math.max(0, Math.min(shown().length - 1, inTheMiddle() + by)));
    else if (Math.abs(deltaX) > Math.abs(deltaY)) isByHand = true;
  }, { passive: true, signal });
  track.addEventListener('scrollend', () => {
    if (!isByHand || held) return;
    isByHand = false;
    const tile = shown()[inTheMiddle()];
    if (tile) choose(tile);
  }, heard);
  return { centre, wasDragged: () => isDragged };
}
