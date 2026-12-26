export const RENDER_SCALE = {
  levels: [0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 2],
  startLevel: 4,
  slowFrameSeconds: 1 / 50,
  slowFramesToDrop: 12,
  displayPace: { slowest: 1 / 28, allows: 1.15 },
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
  readonly slowSeconds: number;
  readonly slowFrom: number;
}

export function startingScale(): RenderScale {
  return { level: RENDER_SCALE.startLevel, slowFrames: 0, calmSeconds: 0, probeAfter: RENDER_SCALE.firstProbeSeconds, sinceRaise: Infinity, slowSeconds: 0, slowFrom: RENDER_SCALE.slowFrameSeconds };
}

export function pixelRatioOf(scale: RenderScale): number {
  return RENDER_SCALE.levels[scale.level]!;
}

export function detailOf(scale: RenderScale): number {
  return Math.min(1, scale.level / RENDER_SCALE.startLevel);
}

export function strugglingScale(): RenderScale {
  return { ...startingScale(), level: 0 };
}

export function highestLevel(devicePixelRatio: number): number {
  return RENDER_SCALE.levels.reduce((best, ratio, index) => (ratio <= devicePixelRatio + 1e-6 ? index : best), 0);
}

function paceOfDisplay(meanSeconds: number): number | undefined {
  const { slowest, allows } = RENDER_SCALE.displayPace;
  return meanSeconds <= slowest ? meanSeconds * allows : undefined;
}

function afterSlowSpell(scale: RenderScale, ceiling: number): RenderScale {
  const rested = { ...scale, slowFrames: 0, slowSeconds: 0, calmSeconds: 0, sinceRaise: Infinity };
  if (scale.level === 0) {
    const slowFrom = paceOfDisplay(scale.slowSeconds / scale.slowFrames);
    return slowFrom === undefined ? rested : { ...rested, level: Math.min(RENDER_SCALE.startLevel, ceiling), slowFrom };
  }
  const failedProbe = scale.sinceRaise < RENDER_SCALE.probeGraceSeconds;
  return { ...rested, level: scale.level - 1, probeAfter: failedProbe ? Math.min(scale.probeAfter * 2, RENDER_SCALE.longestProbeSeconds) : scale.probeAfter };
}

export function nextScale(scale: RenderScale, frameSeconds: number, ceiling: number): RenderScale {
  const now = { ...scale, level: Math.min(scale.level, ceiling), sinceRaise: scale.sinceRaise + frameSeconds };
  if (frameSeconds > scale.slowFrom) {
    const slowing = { ...now, slowFrames: scale.slowFrames + 1, slowSeconds: scale.slowSeconds + frameSeconds, calmSeconds: 0 };
    return slowing.slowFrames < RENDER_SCALE.slowFramesToDrop ? slowing : afterSlowSpell(slowing, ceiling);
  }
  const slowFrames = Math.max(0, scale.slowFrames - 1);
  const slowSeconds = slowFrames === 0 ? 0 : (scale.slowSeconds * slowFrames) / scale.slowFrames;
  const calm = { ...now, slowFrames, slowSeconds, calmSeconds: scale.calmSeconds + frameSeconds };
  if (calm.calmSeconds < scale.probeAfter || calm.level >= ceiling) return calm;
  return { ...calm, level: calm.level + 1, slowFrames: 0, slowSeconds: 0, calmSeconds: 0, sinceRaise: 0 };
}
