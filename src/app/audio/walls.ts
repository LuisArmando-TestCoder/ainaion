/** @central What walls do to sound. The being feels how closed in it is by sending short lines of sight out, one every other step, and keeping a running share of those that reach open air; the middle of those open ways is where outside sound comes in. A whale or another far voice is also checked along its own straight line, in the steps between, so no step ever pays for more than one line. `behindWalls` turns both into one share, and `throughWalls` turns that share into a tone and a level, so highs go first and nothing jumps when he walks in or out. */
import { add, cross, length, normalize, scale, smoothstep, sub, type Vec3 } from '../../engine/math/index.ts';
import type { Sight } from '../../engine/world/index.ts';

export const WALL_SOUND = {
  feelsMetres: 45,
  turns: 2,
  lowestLine: -0.05,
  remembersSeconds: 0.7,
  lineSettlesSeconds: 0.45,
  openFrom: 0.02,
  openAt: 0.5,
  oneWallAlone: 0.3,
  roomAlone: 0.45,
  openHertz: 15000,
  closedHertz: 240,
  closedLevel: 0.3,
  closedWind: 0.05,
  windClosedHertz: 160,
  turnsToOpening: 0.8,
  leastOpening: 0.02,
  followSeconds: 0.12,
} as const;

export interface Muffled {
  readonly hertz: number;
  readonly level: number;
}

export interface Surroundings {
  readonly openness: number;
  readonly opening: Vec3;
  readonly behindWalls: readonly number[];
}

export interface Walls {
  readonly step: (head: Vec3, voices: readonly Vec3[], seconds: number) => Surroundings;
}

const GOLDEN_SHARE = 0.6180339887;
const between = (from: Vec3, to: Vec3, share: number): Vec3 => add(from, scale(sub(to, from), share));

function lineOut(index: number, up: Vec3): Vec3 {
  const east = normalize(cross(Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], up));
  const north = cross(up, east);
  const height = WALL_SOUND.lowestLine + (1 - WALL_SOUND.lowestLine) * ((index * GOLDEN_SHARE) % 1);
  const around = 2 * Math.PI * ((index * GOLDEN_SHARE * GOLDEN_SHARE) % 1);
  const flat = Math.sqrt(1 - height * height);
  return add(scale(up, height), add(scale(east, flat * Math.cos(around)), scale(north, flat * Math.sin(around))));
}

export function createWalls(sight: Pick<Sight, 'clear'>): Walls {
  let share = 1;
  let heardShare = 1;
  let opening: Vec3 = [0, 0, 0];
  let line = 0;
  let turn = 0;
  let steps = 0;
  let blocked: number[] = [];
  const feelAround = (head: Vec3, seconds: number): void => {
    const learns = 1 - Math.exp(-seconds / WALL_SOUND.remembersSeconds);
    const way = lineOut(++line, normalize(head));
    const isOpen = sight.clear(head, add(head, scale(way, WALL_SOUND.feelsMetres)));
    share += ((isOpen ? 1 : 0) - share) * learns;
    opening = between(opening, isOpen ? way : [0, 0, 0], learns);
  };
  const lookToVoice = (head: Vec3, voices: readonly Vec3[], seconds: number): void => {
    turn = (turn + 1) % Math.max(1, voices.length);
    const voice = voices[turn];
    if (!voice) return;
    const way = normalize(sub(voice, head));
    const goal = sight.clear(head, add(head, scale(way, Math.min(WALL_SOUND.feelsMetres, length(sub(voice, head)))))) ? 0 : 1;
    blocked[turn]! += (goal - blocked[turn]!) * (1 - Math.exp((-seconds * voices.length) / WALL_SOUND.lineSettlesSeconds));
  };
  return {
    step: (head, voices, seconds) => {
      const passed = seconds * WALL_SOUND.turns;
      blocked = voices.map((_, index) => blocked[index] ?? 0);
      if (steps++ % WALL_SOUND.turns === 0) feelAround(head, passed);
      else lookToVoice(head, voices, passed);
      heardShare += (share - heardShare) * (1 - Math.exp(-seconds / WALL_SOUND.followSeconds));
      const openness = smoothstep(WALL_SOUND.openFrom, WALL_SOUND.openAt, heardShare);
      return { openness, opening, behindWalls: blocked.map((one) => Math.max(one * (1 - (1 - WALL_SOUND.oneWallAlone) * openness), WALL_SOUND.roomAlone * (1 - openness))) };
    },
  };
}

export function throughWalls(behind: number, closedHertz: number = WALL_SOUND.closedHertz, closedLevel: number = WALL_SOUND.closedLevel): Muffled {
  return { hertz: WALL_SOUND.openHertz * (closedHertz / WALL_SOUND.openHertz) ** behind, level: closedLevel ** behind };
}

export const windThroughWalls = (openness: number): Muffled => throughWalls(1 - openness, WALL_SOUND.windClosedHertz, WALL_SOUND.closedWind);

export function heardFrom(voice: Vec3, head: Vec3, behind: number, opening: Vec3): Vec3 {
  if (length(opening) < WALL_SOUND.leastOpening) return voice;
  const toVoice = sub(voice, head);
  const metres = length(toVoice);
  const way = between(scale(toVoice, 1 / Math.max(metres, 1e-6)), normalize(opening), behind * WALL_SOUND.turnsToOpening);
  return length(way) < 1e-3 ? voice : add(head, scale(normalize(way), metres));
}
