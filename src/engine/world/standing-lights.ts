/** @central The lamps that belong to a building or a ship and light the land round them: the lanterns on the way to a lake house, what shines out through its glass front, the floodlights under an airship. Each is told from the plan of what it hangs on, so it moves with it. The lamp light pass draws them with the very light of the garden lamps (shaders/lamp-light.wgsl.ts). STANDING_LIGHTS holds their strength. */
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { type Airship, ashore } from './airship/index.ts';
import type { Chalet } from './chalet/index.ts';
import { lampsOf } from './chalet/chalet-light.ts';

export interface StandingLight {
  readonly at: Vec3;
  readonly reach: number;
  readonly colour: readonly [number, number, number];
  readonly shinesDown: boolean;
}

export const STANDING_LIGHTS = {
  colour: [1, 0.62, 0.3],
  lantern: { strength: 0.7, reach: 8 },
  window: { strength: 0.9, reach: 17, up: 2.1, out: 2.6 },
  flood: { strength: 260, reach: 170, hangs: 1.5, colour: [1, 0.8, 0.56], share: [0.25, 0.75] },
} as const;

export const STANDING_LIGHT_FLOATS = 8;

const L = STANDING_LIGHTS;
const strong = (colour: readonly [number, number, number], strength: number): StandingLight['colour'] => [colour[0] * strength, colour[1] * strength, colour[2] * strength];

export function lightsOfChalet(chalet: Chalet): readonly StandingLight[] {
  const { foot, up, ahead, aside, house: { plan: { room } } } = chalet;
  const world = ([x, y, z]: readonly [number, number, number]): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));
  const lanterns = lampsOf(chalet).filter(({ at: [x], burns }) => x > room.front && burns === 'at dusk').map(({ at, power }): StandingLight => ({ at: world(at), reach: L.lantern.reach, colour: strong(L.colour, L.lantern.strength * power), shinesDown: false }));
  return [...lanterns, { at: world([room.front + L.window.out, L.window.up, 0]), reach: L.window.reach, colour: strong(L.colour, L.window.strength), shinesDown: false }];
}

export function lightsOfAirship(ship: Airship): readonly StandingLight[] {
  const { bay, halls: { arcade } } = ship.wish;
  const [first, last] = [arcade.bays[0] * bay, arcade.bays[1] * bay];
  return L.flood.share.map((share): StandingLight => ({ at: ashore(ship, [first + (last - first) * share, arcade.floor - L.flood.hangs, 0]), reach: L.flood.reach, colour: strong(L.flood.colour, L.flood.strength), shinesDown: true }));
}

export const standingLightRows = (lights: readonly StandingLight[]): Float32Array<ArrayBuffer> => new Float32Array(lights.flatMap(({ at, reach, colour, shinesDown }) => [...at, reach, ...colour, shinesDown ? 1 : 0]));
