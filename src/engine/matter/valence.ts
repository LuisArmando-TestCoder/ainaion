/** @central How many electron pairs an atom can share, read from how its outer shell is filled. */
import type { Element } from './elements.ts';

const FULL_SHELL = 8;

export function outerElectrons({ block, group, shells }: Element): number {
  if (block === 'p') return group - 10;
  if (block === 's') return shells.length === 1 ? shells[0]! : group;
  return 0;
}

export const holdsNoMore = ({ symbol, block, group, period }: Element): boolean => symbol === 'He' || (block === 'p' && group === 18 && period < 4);

export function restingPairs(element: Element): number {
  const outer = outerElectrons(element);
  if (element.symbol === 'H') return 1;
  if (element.symbol === 'He') return 0;
  if (element.block === 's') return outer;
  if (element.block === 'p') return outer <= 4 ? outer : FULL_SHELL - outer;
  return Math.max(...element.charges, 0) || 2;
}

export function mostPairs(element: Element): number {
  if (holdsNoMore(element)) return 0;
  const outer = outerElectrons(element);
  if (element.block !== 'p') return restingPairs(element);
  if (element.period === 2) return outer === 3 ? 4 : Math.min(4, restingPairs(element) + (outer > 4 && outer < 7 ? 1 : 0));
  return Math.min(outer, element.group === 18 ? 6 : 7);
}
