/** @central The numbers in the corners: the local hour, and how fast the world is drawn. They are written only while they can be seen. */
import { type LocalClock } from '../engine/world/index.ts';

export interface FrameStats {
  readonly frameSeconds: number;
  readonly width: number;
  readonly height: number;
  readonly triangles: number;
  readonly stepMilliseconds: number;
}

export interface Readout {
  readonly record: (stats: FrameStats, clock: LocalClock, isShown: boolean) => void;
}

const REFRESH_FRAMES = 20;
const twoDigits = (value: number): string => String(value).padStart(2, '0');

export function clockLines(clock: LocalClock): readonly string[] {
  const minutes = Math.floor(clock.hour * 60);
  return [`${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`, `Day ${clock.day + 1}`];
}

export function speedLines(stats: FrameStats, averageSeconds: number): readonly string[] {
  return [
    `${Math.round(1 / averageSeconds)} fps`,
    `${(averageSeconds * 1000).toFixed(1)} ms a frame`,
    `${stats.stepMilliseconds.toFixed(1)} ms simulation`,
    `${stats.width} \u00d7 ${stats.height}`,
    `${Math.round(stats.triangles / 1000)}k triangles`,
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

export function createReadout(clockElement: HTMLElement | null, speedElement: HTMLElement | null): Readout {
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
        write(speedElement, speedLines(stats, seconds / frames));
      }
      frames = 0;
      seconds = 0;
    },
  };
}
