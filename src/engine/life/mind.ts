import type { Rng } from '../rng/rng.ts';
import { add, distanceBetween, dot, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { loudestHeard, type Sound } from './hearing.ts';
import { dueTask, DAILY, NOTHING_PLANNED, ticked, today, type Chore, type Clock, type Routine, type Task } from './routine.ts';
import type { Species } from './species.ts';
import { cautionOf, drawOf, STILLNESS } from './stillness.ts';

export type Mood = 'rest' | 'wander' | 'investigate' | 'watch' | 'flee' | 'chore';

export interface Mind {
  readonly mood: Mood;
  readonly goal: Vec3 | null;
  readonly lookAt: Vec3 | null;
  readonly until: number;
  readonly chore: Chore | null;
  readonly routine: Routine;
}

type Reaction = Omit<Mind, 'chore' | 'routine'> & Partial<Pick<Mind, 'chore' | 'routine'>>;

export interface Stranger {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly speed: number;
  readonly calm?: number;
}

export interface Senses {
  readonly seconds: number;
  readonly position: Vec3;
  readonly arrived: boolean;
  readonly stranger: Stranger;
  readonly sounds: readonly Sound[];
  readonly clock: Clock;
  readonly wet: boolean;
  readonly findWater: () => Vec3 | null;
}

const APPROACH_SPEED = 0.3;
const APPROACH_ALIGNMENT = 0.5;
const PURSUIT_SECONDS = 20;
const CHORE_TRAVEL_SECONDS = 90;

export function calmMind(seconds: number): Mind {
  return { mood: 'rest', goal: null, lookAt: null, until: seconds, chore: null, routine: NOTHING_PLANNED };
}

function between(rng: Rng, [low, high]: readonly [number, number]): number {
  return low + (high - low) * rng();
}

function threatened(species: Species, senses: Senses): boolean {
  const { stranger, position } = senses;
  const distance = distanceBetween(stranger.position, position) / cautionOf(stranger.calm ?? 0);
  const toward = dot(stranger.forward, normalize(sub(position, stranger.position)));
  const approaching = Math.abs(stranger.speed) > APPROACH_SPEED && toward * Math.sign(stranger.speed) > APPROACH_ALIGNMENT;
  return distance < species.startleDistance || (distance < species.wariness && approaching);
}

function fleeFrom(species: Species, senses: Senses): Reaction {
  const up = normalize(senses.position);
  const away = normalize(tangentPart(sub(senses.position, senses.stranger.position), up));
  return { mood: 'flee', goal: add(senses.position, scale(away, species.safeDistance)), lookAt: null, until: senses.seconds + species.fleeSeconds };
}

function investigate(species: Species, sound: Sound, senses: Senses): Reaction {
  const offset = sub(senses.position, sound.position);
  const watch = { mood: 'watch', goal: null, lookAt: sound.position } as const;
  if (Math.hypot(...offset) <= species.curiosityDistance) return { ...watch, until: senses.seconds + species.watchSeconds[0] };
  const goal = add(sound.position, scale(normalize(offset), species.curiosityDistance));
  return { mood: 'investigate', goal, lookAt: sound.position, until: senses.seconds + PURSUIT_SECONDS };
}

function wanderGoal(species: Species, senses: Senses, rng: Rng): Vec3 {
  const up = normalize(senses.position);
  const east = normalize(tangentPart([up[1], up[2], up[0]], up));
  const direction = rotateAround(east, up, rng() * 2 * Math.PI);
  return add(senses.position, scale(direction, species.wanderRadius * (0.4 + 0.6 * rng())));
}

function drawnNearer(species: Species, { position, stranger }: Senses): Vec3 {
  const away = sub(stranger.position, position);
  const left = Math.max(0, distanceBetween(stranger.position, position) - species.curiosityDistance * STILLNESS.keepsOff);
  return add(position, scale(normalize(away), Math.min(species.wanderRadius, left)));
}

function strolls(species: Species, senses: Senses, rng: Rng): Reaction {
  const draw = drawOf(senses.stranger.calm ?? 0);
  const isBeside = distanceBetween(senses.stranger.position, senses.position) < species.curiosityDistance;
  if (draw > 0 && isBeside) return { mood: 'watch', goal: null, lookAt: senses.stranger.position, until: senses.seconds + between(rng, species.watchSeconds) };
  const isDrawn = draw > 0 && rng() < draw;
  return { mood: 'wander', goal: isDrawn ? drawnNearer(species, senses) : wanderGoal(species, senses, rng), lookAt: null, until: senses.seconds };
}

function resting(now: number, routine: Routine): Reaction {
  return { mood: 'rest', goal: null, lookAt: null, until: now, routine };
}

function setOut(species: Species, task: Task, mind: Mind, senses: Senses, rng: Rng): Reaction {
  const goal = task.chore === 'bathe' ? senses.findWater() : wanderGoal(species, senses, rng);
  if (goal === null) return resting(senses.seconds, ticked(mind.routine, task.chore));
  return { mood: 'chore', goal, lookAt: null, until: senses.seconds + CHORE_TRAVEL_SECONDS, chore: task.chore };
}

function carryOn(mind: Mind, chore: Chore, senses: Senses): Reaction {
  const now = senses.seconds;
  const finished = resting(now, ticked(mind.routine, chore));
  if (mind.goal === null) return now < mind.until ? mind : finished;
  if (!senses.arrived) return now < mind.until ? mind : finished;
  if (chore === 'bathe' && !senses.wet) return finished;
  return { mood: 'chore', goal: null, lookAt: null, until: now + DAILY.find((task) => task.chore === chore)!.seconds, chore };
}

export function think(species: Species, mind: Mind, senses: Senses, rng: Rng): Mind {
  const routine = today(mind.routine, senses.clock.day);
  const current = routine === mind.routine ? mind : { ...mind, routine };
  const reaction = react(species, current, senses, rng);
  return reaction === current ? current : { chore: null, routine, ...reaction };
}

function react(species: Species, mind: Mind, senses: Senses, rng: Rng): Reaction {
  const now = senses.seconds;
  if (threatened(species, senses)) return mind.mood === 'flee' && now < mind.until ? mind : fleeFrom(species, senses);
  if (mind.mood === 'flee') {
    const safe = distanceBetween(senses.stranger.position, senses.position) > species.safeDistance;
    if (now < mind.until && !senses.arrived) return mind;
    return safe ? { mood: 'watch', goal: null, lookAt: senses.stranger.position, until: now + between(rng, species.watchSeconds) } : fleeFrom(species, senses);
  }
  if (mind.mood === 'investigate') {
    if (senses.arrived) return { mood: 'watch', goal: null, lookAt: mind.lookAt, until: now + between(rng, species.watchSeconds) };
    return now < mind.until ? mind : strolls(species, senses, rng);
  }
  const heard = loudestHeard(senses.sounds, senses.position, species.hearingRange);
  if (mind.mood === 'watch') {
    if (heard) return { ...mind, lookAt: heard.position };
    return now < mind.until ? mind : strolls(species, senses, rng);
  }
  if (heard) return investigate(species, heard, senses);
  if (mind.mood === 'chore' && mind.chore !== null) return carryOn(mind, mind.chore, senses);
  const idle = mind.mood === 'wander' ? senses.arrived : now >= mind.until;
  const due = idle ? dueTask(mind.routine, senses.clock.hour) : null;
  if (due) return setOut(species, due, mind, senses, rng);
  if (mind.mood === 'wander') return senses.arrived ? { mood: 'rest', goal: null, lookAt: null, until: now + between(rng, species.restSeconds) } : mind;
  return now < mind.until ? mind : strolls(species, senses, rng);
}
