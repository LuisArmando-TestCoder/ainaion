import { CHEAT_HOURS, CHEAT_KEY, isCheatHour, isCheatPlace, type CheatHour } from './cheats.ts';
import type { Place } from '../engine/world/places.ts';

export interface CheatActions {
  readonly goTo: (place: Place | 'tree') => boolean;
  readonly setHour: (hour: number) => void;
  readonly lockSprint: (locked: boolean) => void;
  readonly blowHard: (hard: boolean) => void;
}

const NOT_FOUND = 'none within reach';

export function bindCheatPanel(panel: HTMLElement, actions: CheatActions): void {
  const status = panel.querySelector<HTMLElement>('[data-status]');
  const say = (text: string): void => {
    if (status) status.textContent = text;
  };
  window.addEventListener('keydown', (event) => {
    if (event.code === CHEAT_KEY && !event.repeat) panel.hidden = !panel.hidden;
  });
  panel.addEventListener('click', (event) => {
    const button = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('button') : null;
    if (!button) return;
    const { place, hour } = button.dataset;
    if (isCheatPlace(place)) say(actions.goTo(place) ? `at ${place}` : `${place}: ${NOT_FOUND}`);
    if (isCheatHour(hour)) {
      actions.setHour(CHEAT_HOURS[hour satisfies CheatHour]);
      say(hour);
    }
    button.blur();
  });
  panel.addEventListener('change', (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    if (event.target.dataset.cheat === 'sprint') actions.lockSprint(event.target.checked);
    if (event.target.dataset.cheat === 'wind') actions.blowHard(event.target.checked);
  });
}
