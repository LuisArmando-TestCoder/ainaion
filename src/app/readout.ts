/** @central The numbers in the corners: the local hour, and how fast the world is drawn. They are written only while they can be seen. */
import type { PartCosts } from '../engine/gpu/index.ts';
import { type LocalClock } from '../engine/world/index.ts';

export interface FrameStats {
  readonly frameSeconds: number;
  readonly width: number;
  readonly height: number;
  readonly triangles: number;
  readonly stepMilliseconds: number;
  readonly partCosts: PartCosts;
}

export interface Readout {
  readonly record: (stats: FrameStats, clock: LocalClock, isShown: boolean) => void;
}

const REFRESH_FRAMES = 20;
const DEAREST_PARTS = 6;
const CHEAPEST_SHOWN = 0.05;
const twoDigits = (value: number): string => String(value).padStart(2, '0');

export function clockLines(clock: LocalClock): readonly string[] {
  const minutes = Math.floor(clock.hour * 60);
  return [`${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`, `Day ${clock.day + 1}`];
}

function costLines(costs: PartCosts): readonly string[] {
  const parts = Object.entries(costs).sort((a, b) => b[1] - a[1]);
  if (parts.length === 0) return [];
  const whole = parts.reduce((sum, [, spent]) => sum + spent, 0);
  const dearest = parts.slice(0, DEAREST_PARTS).filter(([, spent]) => spent >= CHEAPEST_SHOWN);
  return [['graphics card', whole] as const, ...dearest].map(([name, spent]) => `${spent.toFixed(1)} ms ${name}`);
}

export function speedLines(stats: FrameStats, averageSeconds: number): readonly string[] {
  return [
    `${Math.round(1 / averageSeconds)} fps`,
    `${(averageSeconds * 1000).toFixed(1)} ms a frame`,
    `${stats.stepMilliseconds.toFixed(1)} ms simulation`,
    `${stats.width} \u00d7 ${stats.height}`,
    `${Math.round(stats.triangles / 1000)}k triangles`,
    ...costLines(stats.partCosts),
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

export function createReadout(clockElement: HTMLElement | null, speedElements: readonly (HTMLElement | null)[]): Readout {
  let frames = 0;
  let seconds = 0;
  let wasShown = false;
  return {
    record: (stats, clock, isShown) => {
      frames++;
      seconds += stats.frameSeconds;
      const isDue = frames >= REFRESH_FRAMES || (isShown && !wasShown);
      wasShown = isShown;
      if (!isDue) return;
      if (isShown) {
        write(clockElement, clockLines(clock));
        const speeds = speedLines(stats, seconds / frames);
        for (const element of speedElements) write(element, speeds);
      }
      frames = 0;
      seconds = 0;
    },
  };
}
