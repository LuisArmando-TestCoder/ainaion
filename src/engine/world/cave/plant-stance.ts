/** @central How one plant of the caves stands apart from its kind: turned, leaned, swollen and warped by four shares that are its own. The card that draws it and the body that is felt read the same four shares from the same row, so what is touched is what is seen. */
import { add, cross, dot, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { diceOf } from '../sanctuary-plan.ts';
import { CAVE_WILD, type CavePlant, PLANT_KINDS } from './cave-life.ts';

export const PLANT_OWN = { shades: 4096, seed: 8117, flat: 0.97 } as const;

type Own = readonly [number, number, number, number];

const { shades, seed, flat } = PLANT_OWN;
const TAME = PLANT_KINDS.indexOf('lantern');

function rolled({ phase }: Pick<CavePlant, 'phase'>): Own {
  const dice = diceOf(seed, Math.floor(phase * shades * shades));
  return [dice(), dice(), dice(), dice()].map((share) => Math.floor(share * shades)) as unknown as Own;
}

export const ownWords = (plant: Pick<CavePlant, 'phase'>): readonly [number, number] => {
  const [a, b, c, d] = rolled(plant);
  return [a * shades + b, c * shades + d];
};

export function standsAs(plant: CavePlant): (at: Vec3) => Vec3 {
  const { kind, at: foot, size, yaw, along } = plant;
  const own = rolled(plant).map((share) => share / (shades - 1) - 0.5) as unknown as Own;
  const astray = PLANT_KINDS.indexOf(kind) >= TAME ? 0 : CAVE_WILD.amount;
  const aside: Vec3 = Math.abs(along[1]) > flat ? [1, 0, 0] : [0, 1, 0];
  const forth = normalize(add(aside, scale(along, -dot(aside, along))));
  const right = cross(along, forth);
  const swells = [own[1], own[2], own[3]].map((share) => 1 + share * 2 * CAVE_WILD.uneven * astray) as unknown as Vec3;
  return (at) => {
    const [x, y, z] = [at[0] * swells[0], at[1] * swells[1], at[2] * swells[2]];
    const turn = yaw + own[0] * CAVE_WILD.twist * astray * at[1];
    const warps = CAVE_WILD.warp * astray * Math.min(Math.abs(at[1]) * 2, 1);
    const leans = 2 * CAVE_WILD.lean * astray * at[1];
    const wave = (metres: number, share: number): number => Math.sin(metres * CAVE_WILD.waves + share * 12) * warps;
    const grown: Vec3 = [
      x * Math.cos(turn) + z * Math.sin(turn) + wave(y, own[2]) + own[3] * leans,
      y + wave(z, own[3]),
      z * Math.cos(turn) - x * Math.sin(turn) + wave(x, own[0]) + own[1] * leans,
    ];
    return add(foot, scale(add(add(scale(right, grown[0]), scale(along, grown[1])), scale(forth, grown[2])), size));
  };
}
