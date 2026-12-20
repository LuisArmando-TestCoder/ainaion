import { FOOTPRINT } from '../world/terrain-params.ts';
import type { Footprint } from '../world/footprint.ts';
import type { FootPlant } from './walker.ts';

export interface FootprintField {
  readonly add: (plant: FootPlant, seconds: number) => void;
  readonly at: (seconds: number) => readonly Footprint[];
  readonly pack: (seconds: number, target: Float32Array) => number;
}

interface Stamp extends FootPlant {
  readonly born: number;
}

export function footprintStrength(age: number): number {
  return Math.exp(-age / FOOTPRINT.fillSeconds);
}

export function createFootprintField(): FootprintField {
  const stamps: Stamp[] = [];
  const at = (seconds: number): Footprint[] =>
    stamps.map((stamp) => ({ x: stamp.x, z: stamp.z, angle: stamp.angle, strength: footprintStrength(seconds - stamp.born) }));
  return {
    add: (plant, seconds) => {
      stamps.push({ ...plant, born: seconds });
      if (stamps.length > FOOTPRINT.capacity) stamps.shift();
    },
    at,
    pack: (seconds, target) => {
      const prints = at(seconds);
      prints.forEach((print, index) => target.set([print.x, print.z, print.angle, print.strength], index * 4));
      return prints.length;
    },
  };
}
