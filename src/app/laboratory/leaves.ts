/** @central Lays one page of the laboratory out on slides, with nothing to scroll but a gallery, which stays on the first slide and takes the room left in its column. Each page keeps a few things in a fixed place on its first slide, such as the molecule or the periodic table; every other piece flows around them and on to further slides. How much fits is decided by pour.ts from the real size of the window. */
import { reelTall } from '../gallery.ts';
import type { PageName } from './page.ts';
import { type Box, pour } from './pour.ts';

export const LEAVES = {
  columnWide: 340,
  lowColumnWide: 255,
  lowTall: 420,
  mostColumns: 5,
  between: 0.034,
  leastBetween: 22,
  mostBetween: 56,
  gap: 16,
  lowGap: 8,
  pictureShare: 0.4,
  leastPicture: 132,
  leastGallery: 150,
  tableWide: 560,
  tableTall: 400,
  tableRows: 9.7,
  tableShare: 0.62,
  leastCell: 25,
  mostCell: 50,
  tightCell: 40,
  leastLetter: 11,
  mostLetter: 21,
  letterShare: 0.46,
  ballRoom: 5,
  amountTall: 15,
  tablePad: 36,
} as const;

export interface PageRoom {
  readonly wide: number;
  readonly tall: number;
  readonly edge: number;
  readonly columns: number;
  readonly between: number;
  readonly columnWide: number;
  readonly gap: number;
}

export function roomFor(wide: number, tall: number, edge: number): PageRoom {
  const isLow = tall < LEAVES.lowTall;
  const between = Math.min(LEAVES.mostBetween, Math.max(LEAVES.leastBetween, wide * LEAVES.between));
  const inside = wide - 2 * edge;
  const columns = Math.max(1, Math.min(LEAVES.mostColumns, Math.floor((inside + between) / ((isLow ? LEAVES.lowColumnWide : LEAVES.columnWide) + between))));
  return { wide, tall, edge, columns, between, columnWide: (inside - (columns - 1) * between) / columns, gap: isLow ? LEAVES.lowGap : LEAVES.gap };
}

interface Fixed {
  readonly element: HTMLElement;
  readonly left: number;
  readonly top: number;
  readonly wide: number;
  readonly tall?: number;
}

interface FirstSlide {
  readonly fixed: readonly Fixed[];
  readonly boxes: readonly Box[];
}

const FLOWING: FirstSlide = { fixed: [], boxes: [] };
const leftOf = ({ edge, columnWide, between }: PageRoom, column: number): number => edge + column * (columnWide + between);
const wideOf = ({ columnWide, between }: PageRoom, columns: number): number => columns * columnWide + (columns - 1) * between;
const allColumns = (room: PageRoom, from: number, box: Omit<Box, 'column'>): readonly Box[] => Array.from({ length: room.columns - from }, (_, index) => ({ ...box, column: from + index }));

function moleculeSlide(sheet: HTMLElement, room: PageRoom): FirstSlide {
  const part = (selector: string): HTMLElement => sheet.querySelector<HTMLElement>(selector)!;
  const [picture, foot, strip] = [part('.molecule-picture'), part('.foot'), part('.strip')];
  const across = wideOf(room, room.columns);
  const footTall = foot.offsetHeight;
  const stripTop = room.tall - strip.offsetHeight;
  const footTop = stripTop - footTall;
  const free = footTop - room.gap;
  const under = [{ element: strip, left: room.edge, top: stripTop, wide: across }, { element: foot, left: room.edge, top: footTop, wide: across }];
  if (room.columns > 2) {
    const boxes = [{ column: 0, top: 0, tall: free, lanes: ['made'] }, { column: room.columns - 1, top: 0, tall: free, lanes: ['recipe'] }];
    return { fixed: [...under, { element: picture, left: leftOf(room, 1), top: 0, wide: wideOf(room, room.columns - 2), tall: free }], boxes };
  }
  if (room.columns === 2 && room.wide > room.tall) return { fixed: [...under, { element: picture, left: room.edge, top: 0, wide: room.columnWide, tall: free }], boxes: [{ column: 1, top: 0, tall: free, lanes: ['made', 'recipe'] }] };
  const pictureTall = Math.max(LEAVES.leastPicture, free * LEAVES.pictureShare);
  const below = { top: pictureTall + room.gap, tall: free - pictureTall - room.gap };
  const boxes = room.columns === 2 ? [{ column: 0, ...below, lanes: ['made'] }, { column: 1, ...below, lanes: ['recipe'] }] : [{ column: 0, ...below, lanes: ['made', 'recipe'] }];
  return { fixed: [...under, { element: picture, left: room.edge, top: 0, wide: across, tall: pictureTall }], boxes };
}

function tableSlide(sheet: HTMLElement, room: PageRoom): FirstSlide {
  const from = room.columns > 2 ? 1 : 0;
  const wide = wideOf(room, room.columns - from);
  const table = sheet.querySelector<HTMLElement>('.table')!;
  const isWhole = wide >= LEAVES.tableWide && room.tall >= LEAVES.tableTall;
  const cell = Math.floor(Math.max(LEAVES.leastCell, Math.min(LEAVES.mostCell, isWhole ? (room.tall * (from ? 1 : LEAVES.tableShare) - LEAVES.tablePad) / LEAVES.tableRows : (room.tall - LEAVES.tablePad) / 7.4)));
  const kind = isWhole ? 'whole' : 'split';
  if (sheet.dataset.table !== kind) sheet.dataset.table = kind;
  setOnce(sheet, '--cell', `${cell}px`);
  const isTight = cell < LEAVES.tightCell;
  sheet.toggleAttribute('data-tight', isTight);
  const ball = Math.floor(Math.min(cell - LEAVES.ballRoom - (isTight ? 0 : LEAVES.amountTall), (isWhole ? (wide - LEAVES.tablePad) / 18 : (room.columnWide - LEAVES.tablePad) / 10) - 2));
  setOnce(sheet, '--ball', `${ball}px`);
  setOnce(sheet, '--letter', `${Math.max(LEAVES.leastLetter, Math.min(LEAVES.mostLetter, ball * LEAVES.letterShare))}px`);
  setOnce(table, 'width', isWhole ? `${wide}px` : 'auto');
  if (!isWhole) return FLOWING;
  const top = table.offsetHeight + room.gap;
  return { fixed: [{ element: table, left: leftOf(room, from), top: 0, wide }], boxes: [...(from ? [{ column: 0, top: 0, tall: room.tall }] : []), ...allColumns(room, from, { top, tall: room.tall - top })] };
}

const FIRST_SLIDES: Readonly<Record<PageName, (sheet: HTMLElement, room: PageRoom) => FirstSlide>> = { molecule: moleculeSlide, atoms: tableSlide, pairs: tableSlide, shelf: () => FLOWING, method: () => FLOWING };

const isGallery = (element: HTMLElement): boolean => element.classList.contains('gallery');

const placed = new WeakMap<HTMLElement, Map<string, string>>();

function setOnce(element: HTMLElement, name: string, value: string): void {
  const known = placed.get(element) ?? new Map<string, string>();
  if (known.get(name) === value) return;
  placed.set(element, known.set(name, value));
  element.style.setProperty(name, value);
}

export function layPage(name: PageName, sheet: HTMLElement, room: PageRoom): number {
  setOnce(sheet, '--column', `${room.columnWide}px`);
  setOnce(sheet, '--room', `${room.tall}px`);
  setOnce(sheet, '--reel-gap', `${room.gap}px`);
  const { fixed, boxes } = FIRST_SLIDES[name](sheet, room);
  const flowing = `.piece:not(.gallery *${sheet.dataset.table === 'whole' ? ', .table *' : ''})`;
  const flowed = [...sheet.querySelectorAll<HTMLElement>(flowing)];
  for (const element of flowed) if (element.style.zoom) element.style.zoom = '';
  const talls = new Map(flowed.map((element) => [element, isGallery(element) ? Math.min(reelTall(element), room.tall) : element.offsetHeight]));
  const pieces = flowed.filter((element) => talls.get(element)! > 0);
  const { spots, slides } = pour(pieces.map((element) => ({ tall: Math.min(talls.get(element)!, room.tall), least: isGallery(element) ? LEAVES.leastGallery : undefined, lane: element.dataset.lane })), { columns: room.columns, tall: room.tall, gap: room.gap, first: boxes });
  for (const { element, left, top, wide, tall } of fixed) {
    setOnce(element, 'left', `${left}px`);
    setOnce(element, 'top', `${top}px`);
    setOnce(element, 'width', `${wide}px`);
    if (tall !== undefined) setOnce(element, 'height', `${tall}px`);
  }
  pieces.forEach((element, index) => {
    const { slide, column, top, tall } = spots[index]!;
    const shrink = Math.min(1, room.tall / talls.get(element)!);
    if (element.dataset.slide !== String(slide)) element.dataset.slide = String(slide);
    setOnce(element, 'left', `${(slide * room.wide + leftOf(room, column)) / shrink}px`);
    setOnce(element, 'top', `${top / shrink}px`);
    if (isGallery(element)) setOnce(element, 'height', `${tall}px`);
    if (shrink < 1) element.style.zoom = String(shrink);
  });
  return slides;
}
