/** @central How pages laid side by side are turned: by name, by arrow key, by wheel, by dragging with the mouse and by the browser's own swipe. It works on any track of slides, so the menu and other full pages move alike; how they look is look.css. */
export const SLIDES = { quietMilliseconds: 140, againMilliseconds: 700, leastWheel: 4, leastDrag: 48 } as const;

export interface Slides {
  readonly turn: (by: number) => void;
}

export interface SlideParts {
  readonly track: HTMLElement;
  readonly names: readonly HTMLElement[];
  readonly isShown: () => boolean;
  readonly isCalm: () => boolean;
}

export type WheelTurn = (deltaX: number, deltaY: number, milliseconds: number) => -1 | 0 | 1;

export function createWheelTurn(): WheelTurn {
  let heardAt = -Infinity;
  let turnedAt = -Infinity;
  return (deltaX, deltaY, milliseconds) => {
    const isNewPush = milliseconds - heardAt > SLIDES.quietMilliseconds || milliseconds - turnedAt > SLIDES.againMilliseconds;
    heardAt = milliseconds;
    const isUpOrDown = Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) >= SLIDES.leastWheel;
    if (!isNewPush || !isUpOrDown) return 0;
    turnedAt = milliseconds;
    return deltaY > 0 ? 1 : -1;
  };
}

export const slideAt = (scrolled: number, width: number, count: number): number => Math.max(0, Math.min(count - 1, Math.round(scrolled / Math.max(1, width))));

export function bindSlides({ track, names, isShown, isCalm }: SlideParts, signal: AbortSignal): Slides {
  const wheelTurn = createWheelTurn();
  let shown = 0;
  let pressedAt: number | undefined;
  const mark = (index: number): void => {
    shown = index;
    names.forEach((name, each) => name.setAttribute('aria-current', String(each === index)));
  };
  const goTo = (index: number): void => {
    const next = Math.max(0, Math.min(names.length - 1, index));
    track.scrollTo({ left: next * track.clientWidth, behavior: isCalm() ? 'instant' : 'smooth' });
    mark(next);
  };
  const turn = (by: number): void => {
    if (names[shown + by] && by !== 0) goTo(shown + by);
  };
  const heard = { signal };
  names.forEach((name, index) => name.addEventListener('click', () => goTo(index), heard));
  track.addEventListener('scrollend', () => mark(slideAt(track.scrollLeft, track.clientWidth, names.length)), heard);
  track.addEventListener('wheel', (event) => turn(wheelTurn(event.deltaX, event.deltaY, event.timeStamp)), { passive: true, signal });
  track.addEventListener('pointerdown', (event) => (pressedAt = event.pointerType === 'mouse' ? event.clientX : undefined), heard);
  window.addEventListener(
    'pointerup',
    (event) => {
      const dragged = pressedAt === undefined ? 0 : event.clientX - pressedAt;
      pressedAt = undefined;
      if (Math.abs(dragged) >= SLIDES.leastDrag) turn(-Math.sign(dragged));
    },
    heard,
  );
  window.addEventListener(
    'keydown',
    (event) => {
      if (!isShown()) return;
      const by = Number(event.code === 'ArrowRight') - Number(event.code === 'ArrowLeft');
      if (by === 0) return;
      event.preventDefault();
      turn(by);
    },
    heard,
  );
  mark(0);
  return { turn };
}
