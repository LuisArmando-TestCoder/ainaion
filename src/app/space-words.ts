/** @central How everything in space is called on the screen, and how distances, speeds and times out there are written. */
import type { ContactKind } from '../engine/world/index.ts';

export const SPACE_NAMES: Readonly<Record<ContactKind, string>> = { terra: 'Casa', voluna: 'Voluna', moon: 'Luna', saturn: 'Saturno', jupiter: 'Jove', 'black hole': 'Foramen nigre', rock: 'Asteroide', ship: 'Nave' };

const KILOMETRE = 1000;
const MILLION = 1e9;

const withComma = (value: number): string => value.toFixed(1).replace('.', ',');

export function farOff(metres: number): string {
  if (metres >= MILLION) return `${withComma(metres / MILLION)} milliones km`;
  if (metres < KILOMETRE) return `${Math.round(metres)} m`;
  const kilometres = metres / KILOMETRE;
  return `${kilometres < 10 ? withComma(kilometres) : kilometres.toFixed(0)} km`;
}

export const paceOf = (metresPerSecond: number): string => `${farOff(Math.abs(metresPerSecond))}/s`;

export function timeTo(seconds: number): string {
  if (seconds < 90) return `${Math.ceil(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 90 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}
