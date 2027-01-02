/** @central Finds each meteorite of the strand on the CPU exactly where its shader draws it, from its number alone, so that it can be aimed at, struck and flown around. The chances and the order they are used in are those of gpu/shaders/meteorite.wgsl.ts. */
import type { Vec3 } from '../math/vec3.ts';
import { alongAt, METEORITE_COUNT, METEORITES, strandPlace } from './meteorites.ts';
import { hash3 } from './noise.ts';

export type FarRockKind = 'ice' | 'stone' | 'iron';

export interface FarRock {
  readonly number: number;
  readonly offset: number;
  readonly drifts: number;
  readonly start: number;
  readonly height: number;
  readonly radius: number;
  readonly kind: FarRockKind;
}

export const FAR_ROCK_DARKNESS = { iron: 0.1, stone: 0.42 } as const;

export const chancesOf = (number: number, salt: number): readonly [number, number, number, number] => {
  const [one, two] = [hash3(number, 17, 5, salt), hash3(number, 31, 9, salt + 1)];
  return [(one & 0xffff) / 65535, (one >>> 16) / 65535, (two & 0xffff) / 65535, (two >>> 16) / 65535];
};

export function farRock(number: number): FarRock {
  const own = chancesOf(number, 311);
  const build = chancesOf(number, 313);
  const family = chancesOf(Math.floor(number / METEORITES.familyOf), 315);
  const spread = METEORITES.familySpreadMetres;
  const drifts = (family[0] * 2 - 1) * (METEORITES.halfWidthMetres - spread);
  const [small, large] = number < METEORITES.boulders ? METEORITES.boulderMetres : METEORITES.stoneMetres;
  const pale = ((own[2] + build[3]) * 7) % 1;
  return {
    number,
    drifts,
    offset: drifts + (own[0] - 0.5) * 2 * spread,
    start: (family[1] * 2 - 1) * METEORITES.reachMetres + (own[1] - 0.5) * 2 * spread * 3,
    height: (family[2] + family[3] - 1) * METEORITES.thickMetres + (build[0] - 0.5) * 2 * spread * 0.3,
    radius: small + (large - small) * own[2] ** METEORITES.smallShare,
    kind: pale < FAR_ROCK_DARKNESS.iron ? 'iron' : pale < FAR_ROCK_DARKNESS.stone ? 'stone' : 'ice',
  };
}

export const farRocks = (): readonly FarRock[] => Array.from({ length: METEORITE_COUNT }, (_, number) => farRock(number));

export const farRockAt = ({ offset, drifts, start, height }: FarRock, seconds: number): Vec3 => strandPlace(offset, alongAt(drifts, start, seconds), height);
