/** @central What the ground is like where the being is about to come down: whether there is room to roll or skid on, and whether it is even enough for hands, knees and feet to share it. physics/landing.ts chooses the landing by it. Nothing is probed until the ground is near. */
import { add, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { type Ground, STEP_UP } from './walker.ts';

export const LANDING_GROUND = {
  room: { strides: 3, metres: 0.6 },
  even: { reaches: [0.3, 0.6], bump: 0.18 },
} as const;

export interface LandingGround {
  readonly isClear: boolean;
  readonly isEven: boolean;
}

export const OPEN_GROUND: LandingGround = { isClear: true, isEven: true };

export function landingGround(position: Vec3, ahead: Vec3, aside: Vec3, ground: Ground): LandingGround {
  const heightAt = (along: Vec3, metres: number): number => ground.under(normalize(add(position, scale(along, metres)))).radius;
  const here = heightAt(ahead, 0);
  const { room, even } = LANDING_GROUND;
  const way = [here, ...Array.from({ length: room.strides }, (_, stride) => heightAt(ahead, (stride + 1) * room.metres))];
  const bumpAlong = (along: Vec3, metres: number): number => Math.abs(heightAt(along, metres) + heightAt(along, -metres) - 2 * here);
  return {
    isClear: way.slice(1).every((height, stride) => height - way[stride]! < STEP_UP),
    isEven: even.reaches.every((metres) => [ahead, aside].every((along) => bumpAlong(along, metres) < even.bump)),
  };
}
