/** @central The few words the journey of the ship puts on the screen: one line, a tally of what is gathered, and a line that fills while a key is held. The page is touched only when something changed. */
import type { Words } from './ship-adventure.ts';

export interface ShipWords {
  readonly show: (words: Words) => void;
}

export function createShipWords(element: HTMLElement | null): ShipWords {
  const line = element?.querySelector('[data-line]');
  const tally = element?.querySelector('[data-tally]');
  let shown: Words = { line: '', tally: '', held: 0 };
  return {
    show: (words) => {
      if (!element || !line || !tally) return;
      element.toggleAttribute('data-shown', words.line !== '');
      if (words.line !== shown.line && words.line !== '') line.textContent = words.line;
      if (words.tally !== shown.tally) tally.textContent = words.tally;
      if (words.held !== shown.held) element.style.setProperty('--held', words.held.toFixed(3));
      shown = words;
    },
  };
}
