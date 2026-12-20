import type { Rng } from '../rng/rng.ts';
import { add, distanceBetween, dot, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { loudestHeard, type Sound } from './hearing.ts';
import type { Species } from './species.ts';

export type Mood = 'rest' | 'wander' | 'investigate' | 'watch' | 'flee';

export interface Mind {
  readonly mood: Mood;
  readonly goal: Vec3 | null;
  readonly lookAt: Vec3 | null;
  readonly until: number;
}

export interface Stranger {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly speed: number;
}

export interface Senses {
  readonly seconds: number;
  readonly position: Vec3;
  readonly arrived: boolean;
  readonly stranger: Stranger;
  readonly sounds: readonly Sound[];
}

const APPROACH_SPEED = 0.3;
const APPROACH_ALIGNMENT = 0.5;
const PURSUIT_SECONDS = 20;

export function calmMind(seconds: number): Mind {
  return { mood: 'rest', goal: null, lookAt: null, until: seconds };
}

function between(rng: Rng, [low, high]: readonly [number, number]): number {
  return low + (high - low) * rng();
}

function threatened(species: Species, senses: Senses): boolean {
  const { stranger, position } = senses;
  const distance = distanceBetween(stranger.position, position);
  const toward = dot(stranger.forward, normalize(sub(position, stranger.position)));
  const approaching = Math.abs(stranger.speed) > APPROACH_SPEED && toward * Math.sign(stranger.speed) > APPROACH_ALIGNMENT;
  return distance < species.startleDistance || (distance < species.wariness && approaching);
}

function fleeFrom(species: Species, senses: Senses): Mind {
  const up = normalize(senses.position);
  const away = normalize(tangentPart(sub(senses.position, senses.stranger.position), up));
  return { mood: 'flee', goal: add(senses.position, scale(away, species.safeDistance)), lookAt: null, until: senses.seconds + species.fleeSeconds };
}

function investigate(species: Species, sound: Sound, senses: Senses): Mind {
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

export function think(species: Species, mind: Mind, senses: Senses, rng: Rng): Mind {
  const now = senses.seconds;
  if (threatened(species, senses)) return mind.mood === 'flee' && now < mind.until ? mind : fleeFrom(species, senses);
  if (mind.mood === 'flee') {
    const safe = distanceBetween(senses.stranger.position, senses.position) > species.safeDistance;
    if (now < mind.until && !senses.arrived) return mind;
    return safe ? { mood: 'watch', goal: null, lookAt: senses.stranger.position, until: now + between(rng, species.watchSeconds) } : fleeFrom(species, senses);
  }
  if (mind.mood === 'investigate') {
    if (senses.arrived) return { mood: 'watch', goal: null, lookAt: mind.lookAt, until: now + between(rng, species.watchSeconds) };
    return now < mind.until ? mind : { mood: 'wander', goal: wanderGoal(species, senses, rng), lookAt: null, until: now };
  }
  const heard = loudestHeard(senses.sounds, senses.position, species.hearingRange);
  if (mind.mood === 'watch') {
    if (heard) return { ...mind, lookAt: heard.position };
    return now < mind.until ? mind : { mood: 'wander', goal: wanderGoal(species, senses, rng), lookAt: null, until: now };
  }
  if (heard) return investigate(species, heard, senses);
  if (mind.mood === 'wander') return senses.arrived ? { mood: 'rest', goal: null, lookAt: null, until: now + between(rng, species.restSeconds) } : mind;
  return now < mind.until ? mind : { mood: 'wander', goal: wanderGoal(species, senses, rng), lookAt: null, until: now };
}
