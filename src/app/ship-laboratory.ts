/** @central Opens the laboratory over the world and closes it again. While it is open the world waits, so the ship hangs where it was, and no key reaches the pilot or the menu. */
import type { Cabinet } from './laboratory/cabinet.ts';

export const LABORATORY_KEY = 'KeyL';
const CLOSING_KEYS: readonly string[] = [LABORATORY_KEY, 'Escape', 'Backquote'];

export interface ShipLaboratory {
  readonly isOpen: () => boolean;
  readonly open: () => void;
}

export function createShipLaboratory(page: HTMLElement, cabinet: Pick<Cabinet, 'open'>, mayOpen: () => boolean, signal: AbortSignal): ShipLaboratory {
  let visit: AbortController | undefined;
  const close = (): void => {
    visit?.abort();
    visit = undefined;
    page.removeAttribute('data-laboratory');
  };
  const open = (): void => {
    if (visit) return;
    visit = new AbortController();
    page.setAttribute('data-laboratory', '');
    cabinet.open(page, { canMine: false, onClose: close }, visit.signal);
  };
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat) return;
      const isAnswered = visit ? CLOSING_KEYS.includes(event.code) : event.code === LABORATORY_KEY && mayOpen();
      if (!isAnswered) return;
      event.preventDefault();
      if (visit) close();
      else open();
    },
    { signal, capture: true },
  );
  signal.addEventListener('abort', close, { once: true });
  return { isOpen: () => visit !== undefined, open };
}
