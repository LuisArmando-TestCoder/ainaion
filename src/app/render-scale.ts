/** @central How many pixels are drawn. The picture shrinks while it comes too slowly and grows again when there is room. It answers only for the card: while the processor is what the pictures wait for, a smaller picture is no quicker, so such a picture counts as one the card kept up with (`cardSeconds`). How much is drawn into the picture (`detailLevel`) does cost the processor, so it does not grow with the picture while the processor is busy, and catches up once it is not. */
export const RENDER_SCALE = {
  levels: [0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 2],
  startLevel: 4,
  slowFrameSeconds: 1 / 50,
  slowFramesToDrop: 12,
  displayPace: { slowest: 1 / 28, allows: 1.15 },
  firstProbeSeconds: 4,
  longestProbeSeconds: 64,
  probeGraceSeconds: 2,
  raiseHoldsSeconds: 8,
  slowFrameCostsCalm: 0.25,
  detailCatchesUpSeconds: 4,
  paceReview: { seconds: 3, sameWithin: 0.1 },
  paceTrial: { levelsDown: 2, seconds: 0.5, quickerShare: 0.85, soonestSeconds: 15, latestSeconds: 60 },
} as const;

interface PaceTrial {
  readonly returnTo: number;
  readonly paceBefore: number;
}

export interface RenderScale {
  readonly level: number;
  readonly detailLevel: number;
  readonly slowFrames: number;
  readonly calmSeconds: number;
  readonly probeAfter: number;
  readonly sinceRaise: number;
  readonly slowSeconds: number;
  readonly slowFrom: number;
  readonly reviewedFrames: number;
  readonly reviewedSeconds: number;
  readonly displayPace: number;
  readonly sinceTrial: number;
  readonly sinceRefuted: number;
  readonly trial: PaceTrial | undefined;
}

export function startingScale(): RenderScale {
  return { level: RENDER_SCALE.startLevel, detailLevel: RENDER_SCALE.startLevel, slowFrames: 0, calmSeconds: 0, probeAfter: RENDER_SCALE.firstProbeSeconds, sinceRaise: Infinity, slowSeconds: 0, slowFrom: RENDER_SCALE.slowFrameSeconds, reviewedFrames: 0, reviewedSeconds: 0, displayPace: 0, sinceTrial: Infinity, sinceRefuted: Infinity, trial: undefined };
}

export function pixelRatioOf(scale: RenderScale): number {
  return RENDER_SCALE.levels[scale.level]!;
}

export function detailOf(scale: RenderScale): number {
  return Math.floor(scale.detailLevel) / RENDER_SCALE.startLevel;
}

export function strugglingScale(): RenderScale {
  return { ...startingScale(), level: 0, detailLevel: 0 };
}

export function highestLevel(devicePixelRatio: number): number {
  return RENDER_SCALE.levels.reduce((best, ratio, index) => (ratio <= devicePixelRatio + 1e-6 ? index : best), 0);
}

const NOTHING_COUNTED = { slowFrames: 0, slowSeconds: 0, calmSeconds: 0, reviewedFrames: 0, reviewedSeconds: 0 } as const;

function blamingTheDisplay(scale: RenderScale, ceiling: number): RenderScale {
  const { slowest, allows } = RENDER_SCALE.displayPace;
  const displayPace = scale.slowSeconds / scale.slowFrames;
  const rested = { ...scale, ...NOTHING_COUNTED, sinceRaise: Infinity };
  if (displayPace > slowest || scale.sinceRefuted < RENDER_SCALE.paceTrial.latestSeconds) return rested;
  return { ...rested, level: Math.min(RENDER_SCALE.startLevel, ceiling), slowFrom: displayPace * allows, displayPace, sinceTrial: 0 };
}

function afterSlowSpell(scale: RenderScale, ceiling: number): RenderScale {
  if (scale.level === 0) return blamingTheDisplay(scale, ceiling);
  const failedProbe = scale.sinceRaise < RENDER_SCALE.probeGraceSeconds;
  return {
    ...scale,
    ...NOTHING_COUNTED,
    level: scale.level - 1,
    sinceRaise: Infinity,
    probeAfter: failedProbe ? Math.min(scale.probeAfter * 2, RENDER_SCALE.longestProbeSeconds) : scale.probeAfter,
  };
}

function calmAfter(scale: RenderScale, frameSeconds: number): number {
  return frameSeconds <= scale.slowFrom ? scale.calmSeconds + frameSeconds : Math.max(0, scale.calmSeconds - RENDER_SCALE.slowFrameCostsCalm);
}

function isTrialDue(scale: RenderScale, pace: number): boolean {
  const { soonestSeconds, latestSeconds } = RENDER_SCALE.paceTrial;
  const isSamePace = Math.abs(pace / scale.displayPace - 1) <= RENDER_SCALE.paceReview.sameWithin;
  return scale.level > 0 && scale.sinceTrial >= (isSamePace ? latestSeconds : soonestSeconds);
}

function withDisplayPaceReviewed(scale: RenderScale): RenderScale {
  if (scale.slowFrom === RENDER_SCALE.slowFrameSeconds || scale.reviewedSeconds < RENDER_SCALE.paceReview.seconds) return scale;
  const pace = scale.reviewedSeconds / scale.reviewedFrames;
  const reviewed = { ...scale, reviewedFrames: 0, reviewedSeconds: 0 };
  if (pace < RENDER_SCALE.slowFrameSeconds) return { ...reviewed, slowFrom: RENDER_SCALE.slowFrameSeconds };
  if (!isTrialDue(scale, pace)) return reviewed;
  return { ...reviewed, level: Math.max(0, scale.level - RENDER_SCALE.paceTrial.levelsDown), trial: { returnTo: scale.level, paceBefore: pace } };
}

function afterTrial(scale: RenderScale, trial: PaceTrial, ceiling: number): RenderScale {
  if (scale.reviewedSeconds < RENDER_SCALE.paceTrial.seconds) return scale;
  const isQuicker = scale.reviewedSeconds / scale.reviewedFrames < trial.paceBefore * RENDER_SCALE.paceTrial.quickerShare;
  const ended = { ...scale, reviewedFrames: 0, reviewedSeconds: 0, sinceTrial: 0, trial: undefined };
  if (isQuicker) return { ...ended, ...NOTHING_COUNTED, slowFrom: RENDER_SCALE.slowFrameSeconds, sinceRefuted: 0, sinceRaise: Infinity };
  return { ...ended, level: Math.min(trial.returnTo, ceiling), displayPace: trial.paceBefore };
}

function withFrameCounted(scale: RenderScale, frameSeconds: number, ceiling: number): RenderScale {
  return {
    ...scale,
    level: Math.min(scale.level, ceiling),
    reviewedFrames: scale.reviewedFrames + 1,
    reviewedSeconds: scale.reviewedSeconds + frameSeconds,
    sinceTrial: scale.sinceTrial + frameSeconds,
    sinceRefuted: scale.sinceRefuted + frameSeconds,
  };
}

function withRaiseReviewed(scale: RenderScale, frameSeconds: number): RenderScale {
  const sinceRaise = scale.sinceRaise + frameSeconds;
  const justHeld = scale.sinceRaise < RENDER_SCALE.raiseHoldsSeconds && sinceRaise >= RENDER_SCALE.raiseHoldsSeconds;
  return { ...scale, sinceRaise, probeAfter: justHeld ? RENDER_SCALE.firstProbeSeconds : scale.probeAfter };
}

function withDetailFitted(scale: RenderScale, frameSeconds: number, ceiling: number): RenderScale {
  const now = { ...scale, calmSeconds: calmAfter(scale, frameSeconds) };
  if (frameSeconds > scale.slowFrom) {
    const slowing = { ...now, slowFrames: scale.slowFrames + 1, slowSeconds: scale.slowSeconds + frameSeconds };
    return slowing.slowFrames < RENDER_SCALE.slowFramesToDrop ? slowing : afterSlowSpell(slowing, ceiling);
  }
  const slowFrames = Math.max(0, scale.slowFrames - 1);
  const slowSeconds = slowFrames === 0 ? 0 : (scale.slowSeconds * slowFrames) / scale.slowFrames;
  const calm = { ...now, slowFrames, slowSeconds };
  if (calm.calmSeconds < scale.probeAfter || calm.level >= ceiling) return calm;
  return { ...calm, ...NOTHING_COUNTED, level: calm.level + 1, sinceRaise: 0 };
}

const finestDetail = ({ level }: RenderScale): number => Math.min(level, RENDER_SCALE.startLevel);

function detailAfter(before: RenderScale, now: RenderScale, frameSeconds: number, isHeldByProcessor: boolean): number {
  if (isHeldByProcessor) return Math.min(before.detailLevel, finestDetail(now));
  const isWhole = before.detailLevel >= finestDetail(before);
  return isWhole ? finestDetail(now) : Math.min(finestDetail(now), before.detailLevel + frameSeconds / RENDER_SCALE.detailCatchesUpSeconds);
}

function fitted(scale: RenderScale, frameSeconds: number, ceiling: number): RenderScale {
  const counted = withFrameCounted(scale, frameSeconds, ceiling);
  if (counted.trial) return afterTrial(counted, counted.trial, ceiling);
  const reviewed = withDisplayPaceReviewed(counted);
  return reviewed.trial ? reviewed : withDetailFitted(withRaiseReviewed(reviewed, frameSeconds), frameSeconds, ceiling);
}

const cardSeconds = (frameSeconds: number, isHeldByProcessor: boolean): number => (isHeldByProcessor ? Math.min(frameSeconds, RENDER_SCALE.slowFrameSeconds) : frameSeconds);

export function nextScale(scale: RenderScale, frameSeconds: number, ceiling: number, isHeldByProcessor = false): RenderScale {
  const next = fitted(scale, cardSeconds(frameSeconds, isHeldByProcessor), ceiling);
  return { ...next, detailLevel: detailAfter(scale, next, frameSeconds, isHeldByProcessor) };
}
