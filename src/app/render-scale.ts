export const RENDER_SCALE = {
  levels: [0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 2],
  startLevel: 4,
  slowFrameSeconds: 1 / 50,
  slowFramesToDrop: 12,
  firstProbeSeconds: 4,
  longestProbeSeconds: 64,
  probeGraceSeconds: 2,
} as const;

export interface RenderScale {
  readonly level: number;
  readonly slowFrames: number;
  readonly calmSeconds: number;
  readonly probeAfter: number;
  readonly sinceRaise: number;
}

export function startingScale(): RenderScale {
  return { level: RENDER_SCALE.startLevel, slowFrames: 0, calmSeconds: 0, probeAfter: RENDER_SCALE.firstProbeSeconds, sinceRaise: Infinity };
}

export function pixelRatioOf(scale: RenderScale): number {
  return RENDER_SCALE.levels[scale.level]!;
}

export function detailOf(scale: RenderScale, sparsest: number): number {
  return Math.min(1, sparsest + ((1 - sparsest) * scale.level) / RENDER_SCALE.startLevel);
}

export function strugglingScale(): RenderScale {
  return { ...startingScale(), level: 0 };
}

export function highestLevel(devicePixelRatio: number): number {
  return RENDER_SCALE.levels.reduce((best, ratio, index) => (ratio <= devicePixelRatio + 1e-6 ? index : best), 0);
}

export function nextScale(scale: RenderScale, frameSeconds: number, ceiling: number): RenderScale {
  const level = Math.min(scale.level, ceiling);
  const sinceRaise = scale.sinceRaise + frameSeconds;
  if (frameSeconds > RENDER_SCALE.slowFrameSeconds) {
    const slowFrames = scale.slowFrames + 1;
    if (slowFrames < RENDER_SCALE.slowFramesToDrop || level === 0) return { ...scale, level, slowFrames, calmSeconds: 0, sinceRaise };
    const failedProbe = sinceRaise < RENDER_SCALE.probeGraceSeconds;
    return { level: level - 1, slowFrames: 0, calmSeconds: 0, probeAfter: failedProbe ? Math.min(scale.probeAfter * 2, RENDER_SCALE.longestProbeSeconds) : scale.probeAfter, sinceRaise: Infinity };
  }
  const calmSeconds = scale.calmSeconds + frameSeconds;
  if (calmSeconds < scale.probeAfter || level >= ceiling) return { ...scale, level, slowFrames: Math.max(0, scale.slowFrames - 1), calmSeconds, sinceRaise };
  return { level: level + 1, slowFrames: 0, calmSeconds: 0, probeAfter: scale.probeAfter, sinceRaise: 0 };
}
