/** @central How things are set out in a menu picture: where they stand on the ground, how they are strewn over it, and the grass between them. Every picture of a land uses these. */
import type { Vec3 } from '../../src/engine/math/index.ts';
import { type Form, joined, listed, placed, standing } from './form.ts';
import type { Ground } from './lands.ts';
import { blade } from './things.ts';

export const TURN = 2 * Math.PI;
export const wave = (share: number): number => Math.sin(TURN * share);
export const scattered = (index: number, salt = 0): number => (((Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453) % 1) + 1) % 1;

export function strewn(count: number, salt: number, from = 0.12, to = 0.9): readonly (readonly [x: number, z: number])[] {
  return listed(count, (_, index) => {
    const [out, turn] = [from + (to - from) * Math.sqrt((index + 0.5) / count), index * 2.39996 + salt];
    return [out * Math.cos(turn), out * Math.sin(turn)] as const;
  });
}

export const on = (ground: Ground, x: number, z: number, sunk = 0): Vec3 => [x, ground.heightAt(x, z) - sunk, z];
export const stood = (form: Form, tall: number, ground: Ground, x: number, z: number, turn = 0): Form => placed(standing(form, tall), { at: on(ground, x, z, 0.01), turn });
export const grassOn = (ground: Ground, count: number, salt: number, tall: number, bend = 0.16, from = 0.1): Form =>
  joined(...strewn(count, salt, from).map(([x, z], index) => blade(on(ground, x, z), tall * (0.7 + 0.6 * scattered(index, salt)), 0.35 * scattered(index, salt + 1), TURN * scattered(index, salt + 2), scattered(index, salt + 3), bend)));
