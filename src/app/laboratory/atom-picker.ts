/** @central The row of atoms under the molecule. It is a small set of slides of its own, with its own number, progress, arrows, swipe, wheel and keys, so turning through the atoms never moves the laboratory's slides and the molecule stays in view. How many atoms it shows at once is set in ATOM_PICKER alone. */
import { bindSlides, type Leaf, type Slides } from '../slides.ts';
import { rowsOf, type Sized } from './pour.ts';

export const ATOM_PICKER = { tile: 68, rows: 1, tallRows: 2, tallFrom: 640, countWide: 136, stackedBelow: 480, fewest: 3 } as const;

export interface PickerShape {
  readonly across: number;
  readonly rows: number;
  readonly isStacked: boolean;
}

export function pickerShape(wide: number, roomTall: number): PickerShape {
  const isStacked = wide < ATOM_PICKER.stackedBelow;
  const room = isStacked ? wide : wide - ATOM_PICKER.countWide;
  return { across: Math.max(ATOM_PICKER.fewest, Math.floor(room / ATOM_PICKER.tile)), rows: roomTall >= ATOM_PICKER.tallFrom ? ATOM_PICKER.tallRows : ATOM_PICKER.rows, isStacked };
}

export function pickerSlides<Tile extends Sized>(tiles: readonly Tile[], { across, rows }: PickerShape): readonly (readonly (readonly Tile[])[])[] {
  const all = rowsOf(tiles, across);
  return Array.from({ length: Math.ceil(all.length / rows) }, (_, index) => all.slice(index * rows, (index + 1) * rows));
}

export interface PickerParts {
  readonly strip: HTMLElement;
  readonly track: HTMLElement;
  readonly isCalm: () => boolean;
  readonly slides: () => number;
  readonly turned: (leaf: Leaf) => void;
}

export const isPicking = (strip: HTMLElement): boolean => strip.contains(document.activeElement);

export function bindAtomPicker({ strip, track, isCalm, slides, turned }: PickerParts, signal: AbortSignal): Slides {
  const bound = bindSlides({ track, names: [], isShown: () => isPicking(strip), isCalm, lengths: () => [slides()], turned }, signal);
  const keepsToItself = (event: Event): void => event.stopPropagation();
  strip.addEventListener('wheel', keepsToItself, { signal, passive: true });
  strip.addEventListener('pointerdown', keepsToItself, { signal });
  return bound;
}
