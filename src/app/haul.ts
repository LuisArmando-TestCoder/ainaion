/** @central What the pilot is told about a broken asteroid: its kind, its weight and the elements it gave the most of. */
import { type Atoms, elementOf } from '../engine/matter/index.ts';
import type { FarRockKind } from '../engine/world/index.ts';

export const ROCK_NAMES: Readonly<Record<FarRockKind, string>> = { ice: 'Glacie', stone: 'Petra', iron: 'Ferro' };
const RAISED = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'] as const;

export function written(count: number): string {
  if (count < 1000) return Math.round(count).toString();
  const [digits, power] = count.toExponential(1).split('e+') as [string, string];
  return `${digits} x 10${[...power].map((digit) => RAISED[Number(digit)]).join('')}`;
}

export function mostOf(atoms: Atoms, shown: number): string {
  const sorted = Object.entries(atoms).sort(([, one], [, other]) => other - one);
  const left = sorted.length - shown;
  const named = sorted.slice(0, shown).map(([symbol, count]) => `${elementOf(symbol).name} ${written(count)}`);
  return [...named, ...(left > 0 ? [`e ${left} ${left === 1 ? 'altere' : 'alteres'}`] : [])].join('   ');
}
