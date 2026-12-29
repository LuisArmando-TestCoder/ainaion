/** @central The one law of gravity, for every world and for the space between them. A `Mass` is a ball of even density. Outside it the pull weakens with the square of the distance; inside it only what lies deeper still pulls, so the pull fades evenly to nothing at the centre. `pullOf` and `pullOfAll` give the exact pull as an arrow, `strengthAt` its size. `liftingWork` is what it costs to lift a kilogram from one height to another. `weightAt` is what whoever walks feels: the same, but near the centre it never falls under `AT_THE_CORE.lightest` of the pull at the surface, so a jump deep inside a world is high and still ends. `pullInFreeFall` is what remains of far masses for whoever falls around them together with their home. `GRAVITY` is the pull on the ground of a world like ours. The lint rule `ainaion/one-gravity` refuses every other number for it. */
import { add, length, scale, sub, type Vec3 } from '../math/vec3.ts';

export const GRAVITY = 9.8;
export const GRAVITATION = 6.6743e-11;
export const AT_THE_CORE = { lightest: 0.1 } as const;

export interface Mass {
  readonly at: Vec3;
  readonly radius: number;
  readonly kilograms: number;
}

const NOWHERE: Vec3 = [0, 0, 0];

export const massPulling = (at: Vec3, radius: number, pullAtSurface: number): Mass => ({ at, radius, kilograms: (pullAtSurface * radius ** 2) / GRAVITATION });

export const asDenseAs = ({ radius: of, kilograms }: Mass, at: Vec3, radius: number): Mass => ({ at, radius, kilograms: kilograms * (radius / of) ** 3 });

export const circledIn = (at: Vec3, radius: number, orbitRadius: number, seconds: number): Mass => ({ at, radius, kilograms: ((2 * Math.PI) / seconds) ** 2 * orbitRadius ** 3 / GRAVITATION });

export const parameterOf = ({ kilograms }: Pick<Mass, 'kilograms'>): number => GRAVITATION * kilograms;

export function strengthAt(mass: Mass, distance: number): number {
  const parameter = parameterOf(mass);
  return distance >= mass.radius ? parameter / distance ** 2 : (parameter * distance) / mass.radius ** 3;
}

export const weightAt = (mass: Mass, distance: number): number => (distance >= mass.radius ? strengthAt(mass, distance) : Math.max(strengthAt(mass, distance), AT_THE_CORE.lightest * strengthAt(mass, mass.radius)));

export const liftingWork = (mass: Mass, from: number, to: number): number => parameterOf(mass) * (1 / Math.max(from, mass.radius) - 1 / Math.max(to, mass.radius));

export function pullOf(mass: Mass, at: Vec3): Vec3 {
  const toward = sub(mass.at, at);
  const distance = length(toward);
  return distance === 0 ? NOWHERE : scale(toward, strengthAt(mass, distance) / distance);
}

export const pullOfAll = (masses: readonly Mass[], at: Vec3): Vec3 => masses.reduce((sum, mass) => add(sum, pullOf(mass, at)), NOWHERE);

export const pullInFreeFall = (home: Mass, others: readonly Mass[], at: Vec3): Vec3 => add(pullOf(home, at), sub(pullOfAll(others, at), pullOfAll(others, home.at)));
