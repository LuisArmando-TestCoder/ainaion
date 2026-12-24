/** @central How the being glitches into existence in the white room: a few coarse blocks of it blink on, are torn sideways, drop out and come back finer, until the whole black figure stands there. Once it is whole it still tears for a moment now and then, until the world opens. Everything jumps from beat to beat, never glides. Lengths are metres, times are seconds. */
export const FIGURE_GLITCH = {
  within: 2.3,
  beatsPerSecond: 14,
  drops: 0.34,
  keptInDrop: 0.4,
  blocks: [0.2, 0.1, 0.05],
  finerFrom: [0.38, 0.62, 0.86],
  slice: 0.085,
  tornMetres: 0.75,
  strayShare: 0.075,
  strayWide: 0.95,
  tall: 2.05,
  twitchEvery: 2.9,
  twitchFor: 0.22,
  twitch: 0.32,
} as const;

const { within, beatsPerSecond, drops, keptInDrop, twitchEvery, twitchFor, twitch } = FIGURE_GLITCH;

export const beatAt = (seconds: number): number => Math.floor(Math.max(0, seconds) * beatsPerSecond);

function chanceOf(beat: number): number {
  const mixed = Math.sin(beat * 127.1 + 11.7) * 43758.5453;
  return mixed - Math.floor(mixed);
}

export function presenceAt(seconds: number): number {
  if (seconds <= 0) return 0;
  const share = Math.min(1, beatAt(seconds) / (within * beatsPerSecond - 1));
  return chanceOf(beatAt(seconds)) < drops * (1 - share) ? share * keptInDrop : share;
}

export function tearAt(seconds: number): number {
  if (seconds <= 0) return 0;
  if (seconds < within) return 1 - 0.75 * (seconds / within);
  return (seconds - within) % twitchEvery > twitchEvery - twitchFor ? twitch : 0;
}
