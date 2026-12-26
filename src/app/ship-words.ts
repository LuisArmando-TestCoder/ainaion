/** @central The few words the journey of the ship puts on the screen: one line and a tally of what is gathered. The page is touched only when something changed. */
import type { Told } from '../engine/life/index.ts';

export interface ShipWords {
  readonly show: (words: Told) => void;
}

export function createShipWords(element: HTMLElement | null): ShipWords {
  const line = element?.querySelector('[data-line]');
  const tally = element?.querySelector('[data-tally]');
  let shown: Told = { line: '', tally: '' };
  return {
    show: (words) => {
      if (!element || !line || !tally) return;
      element.toggleAttribute('data-shown', words.line !== '');
      if (words.line !== shown.line && words.line !== '') line.textContent = words.line;
      if (words.tally !== shown.tally) tally.textContent = words.tally;
      shown = words;
    },
  };
}
