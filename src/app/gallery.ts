/** @central A gallery that runs downwards: a column of things of any height that is scrolled where it stands, by wheel, swipe or keys, while the page around it keeps still. It wraps one reel, marks the ends beyond which more is waiting, and knows nothing of what it shows; how it looks is `.gallery` in look.css. */
export const galleryMarkup = (inside: string, attributes = '', kind = ''): string => `<div class="gallery ${kind}" ${attributes}><div class="reel">${inside}</div></div>`;

const reelOf = (gallery: HTMLElement): HTMLElement => {
  const reel = gallery.querySelector<HTMLElement>(':scope > .reel');
  if (!reel) throw new Error('A gallery needs a reel.');
  return reel;
};

export const reelTall = (gallery: HTMLElement): number => reelOf(gallery).offsetHeight;

export interface HiddenEnds {
  readonly above: boolean;
  readonly below: boolean;
}

export const hiddenEnds = (scrolled: number, shownTall: number, wholeTall: number): HiddenEnds => ({ above: scrolled >= 1, below: wholeTall - shownTall - scrolled >= 1 });

export function bindGallery(gallery: HTMLElement, signal: AbortSignal): void {
  const ends = (): HiddenEnds => hiddenEnds(gallery.scrollTop, gallery.clientHeight, gallery.scrollHeight);
  const mark = (): void => {
    const { above, below } = ends();
    gallery.toggleAttribute('data-above', above);
    gallery.toggleAttribute('data-below', below);
  };
  gallery.addEventListener('scroll', mark, { signal, passive: true });
  gallery.addEventListener(
    'wheel',
    (event) => {
      const { above, below } = ends();
      if (above || below) event.stopPropagation();
    },
    { signal, passive: true },
  );
  const watching = new ResizeObserver(mark);
  watching.observe(gallery);
  watching.observe(reelOf(gallery));
  signal.addEventListener('abort', () => watching.disconnect(), { once: true, signal: new AbortController().signal });
}
