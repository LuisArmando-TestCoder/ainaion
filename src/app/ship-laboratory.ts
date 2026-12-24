/** @central Opens the laboratory over the world and closes it again. While it is open the world lives on behind it as slowly as behind the menu, and no key reaches the pilot or the menu. */
import type { Cabinet } from './laboratory/cabinet.ts';
import type { Laboratory, LaboratoryParts } from './laboratory/laboratory.ts';

export const LABORATORY_KEY = 'KeyL';
const CLOSING_KEYS: readonly string[] = [LABORATORY_KEY, 'Escape', 'Backquote'];

export interface ShipLaboratory {
  readonly isOpen: () => boolean;
  readonly open: () => void;
  readonly mirror: (world: GPUTexture) => void;
  readonly glass: Laboratory['glass'];
}

export function createShipLaboratory(page: HTMLElement, cabinet: Pick<Cabinet, 'open'>, how: Pick<LaboratoryParts, 'canMine' | 'world'>, mayOpen: () => boolean, signal: AbortSignal): ShipLaboratory {
  let visit: AbortController | undefined;
  let shown: Laboratory | undefined;
  const close = (): void => {
    visit?.abort();
    visit = undefined;
    shown = undefined;
    page.removeAttribute('data-laboratory');
  };
  const open = (): void => {
    if (visit) return;
    visit = new AbortController();
    page.setAttribute('data-laboratory', '');
    shown = cabinet.open(page, { ...how, onClose: close }, visit.signal);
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
  return { isOpen: () => visit !== undefined, open, mirror: (world) => shown?.mirror(world), glass: (frameSeconds) => shown?.glass(frameSeconds) ?? [] };
}
