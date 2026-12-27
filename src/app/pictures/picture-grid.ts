/** @central How tiles share the room they are given: the number of columns that lets every picture be as large as it can while all of them and their names fit. Pages never scroll to show a picture; they make them smaller or belong on a further slide. Every length is a whole number of pixels and the first row begins on one, so no picture is smeared into the row of pixels after it. Tiles that say they lie beside the figure leave the middle of the view free, where the being stands. While a slide turns, the tiles of a row follow one another, but never so late that a wide row still looks into the slide before it. */
export const PICTURE_GRID = { largest: 280, emptyCost: 0.035, gapShare: 0.024, leastGap: 6, letterEms: 0.52, cellShare: 1.3, padEms: 0.6, lineEms: 1.3, underEms: 0.4, besideFigure: 0.24, mostLate: 2 } as const;

export interface Room {
  readonly count: number;
  readonly width: number;
  readonly height: number;
  readonly nameHeight: number;
  readonly pad: number;
  readonly narrowest: number;
  readonly between?: number;
}

export interface Grid {
  readonly columns: number;
  readonly picture: number;
  readonly cell: number;
  readonly gap: number;
}

export function bestGrid({ count, width, height, nameHeight, pad, narrowest, between }: Room): Grid {
  const gap = Math.floor(between ?? Math.max(PICTURE_GRID.leastGap, Math.min(width, height) * PICTURE_GRID.gapShare));
  const tried = Array.from({ length: Math.max(1, count) }, (_, index): Grid & { readonly worth: number } => {
    const columns = index + 1;
    const rows = Math.ceil(count / columns);
    const room = (width - gap * (columns - 1)) / columns;
    const tall = (height - gap * (rows - 1)) / rows - nameHeight - 2 * pad;
    const picture = Math.floor(Math.max(0, Math.min(PICTURE_GRID.largest, room - 2 * pad, tall)));
    const cell = Math.floor(Math.min(room, Math.max(picture * PICTURE_GRID.cellShare, picture + 2 * pad, narrowest)));
    const empty = columns * rows - count;
    return { columns, picture, cell, gap, worth: picture * (1 - (PICTURE_GRID.emptyCost * empty) / Math.sqrt(count)) - (room < narrowest ? PICTURE_GRID.largest : 0) };
  });
  const { columns, picture, cell } = tried.reduce((best, next) => (next.worth > best.worth ? next : best));
  return { columns, picture, cell, gap };
}

export const nudgeOf = (top: number): number => Math.round(top) - top;

const nameOf = (entry: Element): string => [...entry.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent?.trim() ?? '').join('');

function fit(entries: HTMLElement, width: number, height: number): void {
  const each = [...entries.children].filter((entry) => !(entry instanceof HTMLElement && entry.hidden));
  const letter = parseFloat(getComputedStyle(entries).fontSize);
  const pad = Math.round(PICTURE_GRID.padEms * letter);
  const line = 2 * Math.round((PICTURE_GRID.lineEms / 2) * letter);
  const under = Math.ceil(PICTURE_GRID.underEms * letter);
  const lines = entries.querySelector('kbd') ? 2 : 1;
  const longest = Math.max(1, ...each.flatMap((entry) => [nameOf(entry).length, entry.querySelector('kbd')?.textContent?.length ?? 0]));
  const isBesideFigure = entries.dataset.beside === 'figure' && innerWidth > innerHeight;
  const { columns, picture, cell, gap } = bestGrid({ pad, count: each.length, width, height, nameHeight: lines * line + under, narrowest: longest * PICTURE_GRID.letterEms * letter + 0.8 * pad, ...(isBesideFigure && { between: PICTURE_GRID.besideFigure * innerHeight }) });
  const rows = Math.ceil(each.length / columns);
  const before = parseFloat(entries.style.getPropertyValue('--nudge')) || 0;
  const nudge = nudgeOf(entries.getBoundingClientRect().top - before + (height - rows * (picture + lines * line + under + 2 * pad) - (rows - 1) * gap) / 2);
  const sizes = { '--nudge': nudge, '--line-height': line, '--under': under, '--picture': picture, '--across': cell - 2 * pad, '--cell': cell, '--gap': gap, '--pad': pad, '--wide': columns * cell + (columns - 1) * gap + 1 };
  Object.entries(sizes).forEach(([name, pixels]) => entries.style.setProperty(name, `${pixels}px`));
  each.forEach((entry, index) => {
    if (!(entry instanceof HTMLElement)) return;
    entry.style.setProperty('--at', String(index));
    entry.style.setProperty('--late', String(Math.max(-PICTURE_GRID.mostLate, Math.min(PICTURE_GRID.mostLate, (index % columns) - (columns - 1) / 2))));
  });
}

export interface Grids {
  readonly refit: () => void;
}

export function bindGrids(root: ParentNode, signal: AbortSignal): Grids {
  const grids = [...root.querySelectorAll<HTMLElement>('.entries')];
  const rooms = new ResizeObserver((changes) => {
    for (const { target, borderBoxSize: [box] } of changes) if (target instanceof HTMLElement && box && box.inlineSize > 0) fit(target, box.inlineSize, box.blockSize);
  });
  grids.forEach((entries) => rooms.observe(entries, { box: 'border-box' }));
  signal.addEventListener('abort', () => rooms.disconnect(), { once: true });
  return {
    refit: () => {
      for (const entries of grids) {
        const { width, height } = getComputedStyle(entries);
        if (entries.offsetWidth > 0) fit(entries, parseFloat(width), parseFloat(height));
      }
    },
  };
}
