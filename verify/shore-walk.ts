/** @central A walk to listen to: from dry sand through the edge of the foam, deeper and deeper into the sea, and on into swimming, played through the game's own sound code into a recording. scripts/listen.mjs runs it in a browser and writes the file. */
import { NO_SHIP } from '../src/app/audio/ship-voice.ts';
import { RECORDINGS } from '../src/app/audio/music/recordings.ts';
import { createSound } from '../src/app/audio/sound.ts';
import { add, normalize, scale, sub } from '../src/engine/math/index.ts';
import { createSimulation, PACES, type Ground } from '../src/engine/physics/index.ts';
import { PLANET, PURE, TERRAIN, WHALES } from '../src/engine/world/index.ts';

const RATE = 48000;
const QUANTUM = 128;
const STEP = 1 / 60;
const SETTLES = 1;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const SHORE_PROFILE = [[0, 0.6], [7, 0.02], [10, -0.08], [19, -0.8], [23, -3]] as const;

export interface Stretch {
  readonly seconds: number;
  readonly waterDepth: number;
  readonly swimming: boolean;
}

function heightAt(metres: number): number {
  const next = SHORE_PROFILE.findIndex(([at]) => at > metres);
  if (next === 0) return SHORE_PROFILE[0][1];
  if (next < 0) return SHORE_PROFILE.at(-1)![1];
  const [from, to] = [SHORE_PROFILE[next - 1]!, SHORE_PROFILE[next]!];
  return from[1] + ((to[1] - from[1]) * (metres - from[0])) / (to[0] - from[0]);
}

const shore: Ground = { under: (direction) => ({ radius: SEA + heightAt(Math.atan2(direction[0], direction[2]) * SEA) }), sea: SEA, mixAt: () => PURE.sand };

export async function recordShoreWalk(seconds: number): Promise<{ readonly channels: readonly Float32Array[]; readonly note: readonly Stretch[] }> {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const sound = createSound(new AbortController().signal, RECORDINGS, context, () => true);
  const simulation = createSimulation(shore, [0, 0, 1], [1, 0, 0]);
  for (let settled = 0; settled < SETTLES; settled += STEP) simulation.step({ forward: 0, turn: 0 }, STEP);
  const stretches: Stretch[] = [];
  const listen = (): void => {
    simulation.step({ forward: PACES.walk, turn: 0 }, STEP);
    const { position, forward, swim } = simulation.walker();
    const up = normalize(position);
    const eye = add(position, add(scale(forward, -3), scale(up, 1.6)));
    stretches.push({ seconds: context.currentTime, waterDepth: SEA - shore.under(up).radius, swimming: swim > 0.5 });
    sound.update({ ears: { position: eye, forward: normalize(sub(simulation.body().head, eye)), up }, mouth: simulation.body().head, noises: simulation.noises(), bats: [], limbsInWater: simulation.limbsInWater(), giants: [], ship: NO_SHIP, pouring: null, rivers: [], jets: [], falls: [], shrines: [], meeting: null, snowfall: 0, cave: null, echo: null, water: null, whales: WHALES.map((whale) => ({ at: scale(up, -PLANET.radius), lengthMetres: whale.lengthMetres })), walls: { openness: 1, opening: up, behindWalls: WHALES.map(() => 0) }, ground: 'sand', windAt: () => [0, 0, 0], windOver: () => [0, 0, 0] }, STEP);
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
  return { channels: [recorded.getChannelData(0), recorded.getChannelData(1)], note: stretches };
}
