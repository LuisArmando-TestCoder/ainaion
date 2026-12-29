/** @central How long the page may stand still while it loads, and how a profile of the loading is read. `scriptArrives` is the time the browser needs to read the page itself, which no slicing of work can shorten, so freezes before it are not named. `whole` is the mark the page leaves when the world, its caves and every program of the card are ready. */
export const LOADING_LIMITS = { mark: 'ainaion', whole: 'ready', freeze: 700, scriptArrives: 'card', slowestShown: 12, givesUpMilliseconds: 600000 };

export function freezesOver(freezes, limit, reached) {
  const begins = reached.find(({ name }) => name === LOADING_LIMITS.scriptArrives)?.at ?? 0;
  const during = (at) => reached.find((milestone) => milestone.at >= at)?.name ?? LOADING_LIMITS.whole;
  return freezes.filter(({ at, milliseconds }) => at >= begins && milliseconds > limit).map((freeze) => ({ ...freeze, during: during(freeze.at) }));
}

export function slowestSteps(worked) {
  return Object.entries(worked).sort(([, one], [, other]) => other - one).slice(0, LOADING_LIMITS.slowestShown);
}

export function slowestPrograms(programs) {
  return [...programs].sort((one, other) => other.milliseconds - one.milliseconds).slice(0, LOADING_LIMITS.slowestShown);
}

export function hasEnded({ marks, state }) {
  return state === 'failed' || marks.includes(`${LOADING_LIMITS.mark} ${LOADING_LIMITS.whole}`);
}
