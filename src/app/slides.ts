/** @central How pages laid side by side are turned: by name, by arrow key, by wheel, by dragging with the mouse and by the browser's own swipe. A name may stand for one slide, for several in a row, or for none while its slide is away. It works on any track of slides, so the menu and other full pages move alike; how they look is look.css. */
export const SLIDES = { quietMilliseconds: 140, againMilliseconds: 700, leastWheel: 4, leastDrag: 48 } as const;

export interface Leaf {
  readonly name: number;
  readonly within: number;
  readonly of: number;
}

export interface Slides {
  readonly turn: (by: number) => void;
  readonly goTo: (name: number, within?: number) => void;
  readonly settle: () => void;
}

export interface SlideParts {
  readonly track: HTMLElement;
  readonly names: readonly HTMLElement[];
  readonly isShown: () => boolean;
  readonly isCalm: () => boolean;
  readonly lengths?: () => readonly number[];
  readonly turned?: (leaf: Leaf) => void;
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

export const slidesIn = (lengths: readonly number[]): number => lengths.reduce((sum, length) => sum + length, 0);

export function leafAt(index: number, lengths: readonly number[]): Leaf {
  let before = 0;
  for (const [name, of] of lengths.entries()) {
    if (index < before + of) return { name, within: Math.max(0, index - before), of };
    before += of;
  }
  const last = lengths.length - 1;
  return { name: last, within: lengths[last]! - 1, of: lengths[last]! };
}

export const indexOfLeaf = (name: number, within: number, lengths: readonly number[]): number => slidesIn(lengths.slice(0, name)) + Math.max(0, Math.min(within, (lengths[name] ?? 1) - 1));

export function bindSlides({ track, names, isShown, isCalm, lengths = () => names.map(() => 1), turned }: SlideParts, signal: AbortSignal): Slides {
  const wheelTurn = createWheelTurn();
  let shown: Leaf = { name: 0, within: 0, of: 1 };
  let left = 0;
  let isTurning = false;
  let pressedAt: number | undefined;
  const mark = (index: number): void => {
    shown = leafAt(index, lengths());
    left = index * track.clientWidth;
    names.forEach((name, each) => name.setAttribute('aria-current', String(each === shown.name)));
    turned?.(shown);
  };
  const show = (index: number, behavior: ScrollBehavior): void => {
    mark(Math.max(0, Math.min(slidesIn(lengths()) - 1, index)));
    isTurning = behavior === 'smooth' && track.scrollLeft !== left;
    track.scrollTo({ left, behavior });
  };
  const slideTo = (index: number): void => show(index, isCalm() ? 'instant' : 'smooth');
  const goTo = (name: number, within = 0): void => slideTo(indexOfLeaf(name, within, lengths()));
  const turn = (by: number): void => {
    const next = indexOfLeaf(shown.name, shown.within, lengths()) + by;
    if (by !== 0 && next >= 0 && next < slidesIn(lengths())) slideTo(next);
  };
  const settle = (): void => {
    const index = indexOfLeaf(shown.name, shown.within, lengths());
    if (isTurning && index * track.clientWidth === left) return mark(index);
    show(index, 'instant');
  };
  const heard = { signal };
  names.forEach((name, index) => name.addEventListener('click', () => goTo(index), heard));
  track.addEventListener(
    'scrollend',
    () => {
      isTurning = false;
      mark(slideAt(track.scrollLeft, track.clientWidth, slidesIn(lengths())));
    },
    heard,
  );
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
  return { turn, goTo, settle };
}
