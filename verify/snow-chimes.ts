/** @central A minute in the falling snow to listen to, played through the game's own sound code into a recording: the chimes alone, or with the snow's song. scripts/listen-snow.mjs runs it in a browser and writes the files. */
import { NO_SHIP } from '../src/app/audio/ship-voice.ts';
import { RECORDINGS } from '../src/app/audio/music/recordings.ts';
import { createSound } from '../src/app/audio/sound.ts';
import { QUIET } from '../src/engine/music/index.ts';
import { PLANET, WHALES } from '../src/engine/world/index.ts';

const RATE = 48000;
const QUANTUM = 128;
const STEP = 1 / 30;
const HEAD = [0, PLANET.radius + 8, 0] as const;

export async function recordSnow(seconds: number, snowfall: number, windSpeed: number, hasMusic: boolean, rise = 0): Promise<{ readonly channels: readonly Float32Array[]; readonly note: string }> {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const sound = createSound(new AbortController().signal, RECORDINGS, context, () => true);
  const listen = (): void => {
    sound.score({ ...QUIET, song: 'snow', rise });
    if (hasMusic) sound.play();
    sound.update({ ears: { position: HEAD, forward: [0, 0, 1], up: [0, 1, 0] }, mouth: HEAD, noises: [], bats: [], limbsInWater: [], giants: [], ship: NO_SHIP, pouring: null, rivers: [], jets: [], falls: [], shrines: [], meeting: null, snowfall, cave: null, echo: null, water: null, whales: WHALES.map(({ lengthMetres }) => ({ at: [0, -90 * PLANET.radius, 0] as const, lengthMetres })), walls: { openness: 1, opening: [0, 1, 0], behindWalls: WHALES.map(() => 0) }, ground: 'snow', windAt: () => [windSpeed, 0, 0], windOver: () => [windSpeed, 0, 0] }, STEP);
  };
  const ticks = Math.floor(seconds / STEP) - 1;
  for (let tick = 0; tick < ticks; tick++) {
    const at = (Math.round((tick * STEP * RATE) / QUANTUM) * QUANTUM) / RATE;
    void context.suspend(at).then(() => {
      listen();
      return context.resume();
    });
  }
  const recorded = await context.startRendering();
  return { channels: [recorded.getChannelData(0), recorded.getChannelData(1)], note: 'snow' };
}
