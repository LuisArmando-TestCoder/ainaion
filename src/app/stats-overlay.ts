export interface FrameStats {
  readonly frameSeconds: number;
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  readonly chunks: number;
  readonly triangles: number;
  readonly stepMilliseconds: number;
}

export interface StatsOverlay {
  readonly record: (stats: FrameStats) => void;
}

const REFRESH_FRAMES = 20;

export function statsLine(stats: FrameStats, averageSeconds: number): string {
  const megapixels = ((stats.width * stats.height) / 1e6).toFixed(2);
  return [
    `${Math.round(1 / averageSeconds)} fps`,
    `${(averageSeconds * 1000).toFixed(1)} ms frame`,
    `${stats.stepMilliseconds.toFixed(1)} ms simulation`,
    `${stats.width}x${stats.height} (${megapixels} MP, scale ${stats.pixelRatio})`,
    `${stats.chunks} chunks, ${Math.round(stats.triangles / 1000)}k triangles`,
  ].join('  |  ');
}

export function createStatsOverlay(element: HTMLElement, visibleAtStart: boolean): StatsOverlay {
  let frames = 0;
  let seconds = 0;
  element.hidden = !visibleAtStart;
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyP') element.hidden = !element.hidden;
  });
  return {
    record: (stats) => {
      frames++;
      seconds += stats.frameSeconds;
      if (frames < REFRESH_FRAMES) return;
      if (!element.hidden) element.textContent = statsLine(stats, seconds / frames);
      frames = 0;
      seconds = 0;
    },
  };
}
