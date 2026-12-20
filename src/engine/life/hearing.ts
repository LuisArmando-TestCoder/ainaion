import { distanceBetween, type Vec3 } from '../math/vec3.ts';

export interface Sound {
  readonly position: Vec3;
  readonly loudness: number;
}

export function heardFrom(sound: Sound, listener: Vec3, hearingRange: number): number {
  const distance = distanceBetween(sound.position, listener);
  return distance < hearingRange * sound.loudness ? sound.loudness / Math.max(distance, 1) : 0;
}

export function loudestHeard(sounds: readonly Sound[], listener: Vec3, hearingRange: number): Sound | null {
  return sounds.reduce<{ sound: Sound | null; level: number }>(
    (best, sound) => {
      const level = heardFrom(sound, listener, hearingRange);
      return level > best.level ? { sound, level } : best;
    },
    { sound: null, level: 0 },
  ).sound;
}
