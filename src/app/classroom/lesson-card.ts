/** @central The card of a lesson on the page: the question, the place for an answer, the watch, what the throw showed and the idea behind it. It only writes what it is told and says what was pressed. Keys typed into the answer stay there, so an answer never moves the being, and every other key still does. */

export interface CardShown {
  readonly number: number;
  readonly title: string;
  readonly asks: string;
  readonly label: string;
  readonly unit: string;
  readonly idea: string;
  readonly formula: string;
  readonly shows: 'both' | 'answer';
  readonly answers: string;
  readonly firstTry: number | undefined;
  readonly answered: readonly boolean[];
}

export interface CardNow {
  readonly watch: string;
  readonly says: string;
  readonly tone: 'right' | 'wrong' | 'none';
  readonly isBusy: boolean;
  readonly mayGoOn: boolean;
}

export interface CardHands {
  readonly answer: (value: number | undefined) => void;
  readonly show: () => void;
  readonly goTo: (index: number) => void;
  readonly goOn: () => void;
  readonly leave: () => void;
}

export interface LessonCard {
  readonly open: (isOpen: boolean) => void;
  readonly ask: (shown: CardShown) => void;
  readonly tell: (now: CardNow) => void;
  readonly pushesAside: () => number;
}

const NUMBER_AND_UNIT = /^(\d*[.,]?\d+)\s*[^\d\s]*$/;

export const numberFrom = (written: string): number | undefined => {
  const value = Number(NUMBER_AND_UNIT.exec(written.trim())?.[1]?.replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : undefined;
};

export function bindLessonCard(page: HTMLElement, hands: CardHands, signal: AbortSignal): LessonCard {
  const part = <Found extends HTMLElement>(selector: string): Found => {
    const found = page.querySelector<Found>(`#lesson ${selector}`);
    if (!found) throw new Error(`The lesson has no ${selector}.`);
    return found;
  };
  const card = page.querySelector<HTMLElement>('#lesson');
  if (!card) throw new Error('The page has no place for a lesson.');
  const written = part<HTMLInputElement>('input');
  const hint = part('[data-hint]');
  const hints = part('[data-hints]');
  const steps = [...card.querySelectorAll<HTMLButtonElement>('[data-step]')];
  const write = (name: string, words: string): void => {
    const element = part(`[data-${name}]`);
    if (element.textContent !== words) element.textContent = words;
  };
  const on = (selector: string, press: () => void): void => part(selector).addEventListener('click', press, { signal });

  const showIdea = (isShown: boolean): void => {
    hint.hidden = !isShown;
    hints.setAttribute('aria-expanded', String(isShown));
    hints.textContent = isShown ? 'Celar le idea' : 'Monstrar le idea';
  };

  written.addEventListener('keydown', (event) => {
    if (event.code === 'Escape') written.blur();
    event.stopPropagation();
  }, { signal });
  written.addEventListener('click', () => written.select(), { signal });
  part('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const value = numberFrom(written.value);
    written.setAttribute('aria-invalid', String(value === undefined));
    if (value === undefined) written.focus();
    else written.blur();
    showIdea(false);
    hands.answer(value);
  }, { signal });
  on('[data-show]', hands.show);
  on('[data-hints]', () => showIdea(hint.hidden !== false));
  on('[data-on]', hands.goOn);
  on('[data-leave]', hands.leave);
  steps.forEach((step, index) => step.addEventListener('click', () => hands.goTo(index), { signal }));

  return {
    open: (isOpen) => {
      card.hidden = !isOpen;
    },
    ask: ({ number, title, asks, label, unit, idea: thought, formula, shows, answers, firstTry, answered }) => {
      Object.entries({ title, asks, label, unit, idea: thought, formula, answer: answers }).forEach(([name, words]) => write(name, words));
      steps.forEach((step, index) => {
        step.toggleAttribute('data-done', answered[index] === true);
        if (index === number) step.setAttribute('aria-current', 'step');
        else step.removeAttribute('aria-current');
      });
      write('on', number + 1 === steps.length ? 'Finir' : 'Sequente');
      part('[data-show]').hidden = shows !== 'both';
      written.value = firstTry === undefined ? '' : String(firstTry);
      written.setAttribute('aria-invalid', 'false');
      showIdea(false);
    },
    tell: ({ watch, says, tone, isBusy, mayGoOn }) => {
      write('watch', watch);
      write('says', says);
      if (card.dataset.tone !== tone) card.dataset.tone = tone;
      [part<HTMLButtonElement>('[data-show]'), part<HTMLButtonElement>('[data-answer]')].forEach((button) => {
        if (button.disabled !== isBusy) button.disabled = isBusy;
      });
      card.toggleAttribute('data-busy', isBusy);
      const next = part('[data-on]');
      if (next.hidden === mayGoOn) next.hidden = !mayGoOn;
    },
    pushesAside: () => (card.offsetWidth < innerWidth / 2 ? card.getBoundingClientRect().right / innerHeight : 0),
  };
}
