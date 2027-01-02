/** @central The numbers in the corners: the local hour with its time zone, and how fast the world is drawn. The hour in the world follows every change at once, and the speed is written only while it can be seen. */
import type { SlowStep } from '../engine/math/index.ts';
import type { PartCosts } from '../engine/gpu/index.ts';
import { type LocalClock } from '../engine/world/index.ts';
import { nothingSpent, type SpentTime, waitedMilliseconds } from './frame-ledger.ts';
import { PART_WORDS, stepWord } from './part-words.ts';

export interface FrameStats {
  readonly frameSeconds: number;
  readonly width: number;
  readonly height: number;
  readonly triangles: number;
  readonly spent: SpentTime;
  readonly partCosts: PartCosts;
  readonly slowest?: SlowStep | null;
}

export interface ShownClock extends LocalClock {
  readonly zone: string;
}

export interface Readout {
  readonly record: (stats: FrameStats, clock: ShownClock, isShown: boolean) => void;
}

const REFRESH_FRAMES = 20;
const DEAREST_PARTS = 6;
const CHEAPEST_SHOWN = 0.05;
const twoDigits = (value: number): string => String(value).padStart(2, '0');

export function hourText(clock: LocalClock): string {
  const minutes = Math.floor(clock.hour * 60);
  return `${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`;
}

export const clockLines = (clock: LocalClock): readonly string[] => [hourText(clock), `Die ${clock.day + 1}`];

function costLines(costs: PartCosts): readonly string[] {
  const parts = Object.entries(costs).sort((a, b) => b[1] - a[1]);
  if (parts.length === 0) return [];
  const whole = parts.reduce((sum, [, spent]) => sum + spent, 0);
  const dearest = parts.slice(0, DEAREST_PARTS).filter(([, spent]) => spent >= CHEAPEST_SHOWN);
  return [['carta graphic', whole] as const, ...dearest.map(([name, spent]) => [PART_WORDS[name] ?? name, spent] as const)].map(([name, spent]) => `${spent.toFixed(1)} ms ${name}`);
}

function spentLines(spent: SpentTime, averageMilliseconds: number): readonly string[] {
  const each = spent.steps > 0 ? spent.simulation / spent.steps : 0;
  return [
    `${spent.simulation.toFixed(1)} ms de simulation (${spent.steps.toFixed(1)} \u00d7 ${each.toFixed(1)})`,
    `${spent.drawing.toFixed(1)} ms de ordines al carta`,
    `${spent.building.toFixed(1)} ms de construction`,
    `${waitedMilliseconds(averageMilliseconds, spent).toFixed(1)} ms de attender`,
  ];
}

function slowestLines(slowest: SlowStep | null | undefined): readonly string[] {
  if (!slowest) return [];
  return [
    `${Math.round(slowest.milliseconds)} ms le passo le plus lente`,
    ...slowest.dearest.map(({ part, milliseconds, questions }) => `${Math.round(milliseconds)} ms ${stepWord(part)} (${questions} questiones)`),
  ];
}

const addedUp = (one: SpentTime, other: SpentTime): SpentTime => ({ simulation: one.simulation + other.simulation, drawing: one.drawing + other.drawing, building: one.building + other.building, steps: one.steps + other.steps });
const sharedOut = ({ simulation, drawing, building, steps }: SpentTime, frames: number): SpentTime => ({ simulation: simulation / frames, drawing: drawing / frames, building: building / frames, steps: steps / frames });

export function speedLines(stats: FrameStats, averageSeconds: number): readonly string[] {
  return [
    `${Math.round(1 / averageSeconds)} imagines/s`,
    `${(averageSeconds * 1000).toFixed(1)} ms per imagine`,
    ...spentLines(stats.spent, averageSeconds * 1000),
    `${stats.width} \u00d7 ${stats.height}`,
    `${Math.round(stats.triangles / 1000)}k triangulos`,
    ...costLines(stats.partCosts),
    ...slowestLines(stats.slowest),
  ];
}

function write(element: HTMLElement | null, [first, ...rest]: readonly string[]): void {
  element?.replaceChildren(
    first!,
    ...rest.map((line) => {
      const small = document.createElement('small');
      small.textContent = line;
      return small;
    }),
  );
}

export interface ClockPlaces {
  readonly inMenu: HTMLElement | null;
  readonly inWorld: HTMLElement | null;
}

export function createReadout(clockPlaces: ClockPlaces, speedElements: readonly (HTMLElement | null)[]): Readout {
  let frames = 0;
  let seconds = 0;
  let spent = nothingSpent;
  let wasShown = false;
  let hourShown = '';
  let zoneShown = '';
  return {
    record: (stats, clock, isShown) => {
      const hour = hourText(clock);
      if (hour !== hourShown || clock.zone !== zoneShown) write(clockPlaces.inWorld, [hour, clock.zone]);
      [hourShown, zoneShown] = [hour, clock.zone];
      frames++;
      seconds += stats.frameSeconds;
      spent = addedUp(spent, stats.spent);
      const isDue = frames >= REFRESH_FRAMES || (isShown && !wasShown);
      wasShown = isShown;
      if (!isDue) return;
      write(clockPlaces.inMenu, clockLines(clock));
      if (isShown) {
        const speeds = speedLines({ ...stats, spent: sharedOut(spent, frames) }, seconds / frames);
        for (const element of speedElements) write(element, speeds);
      }
      frames = 0;
      seconds = 0;
      spent = nothingSpent;
    },
  };
}
