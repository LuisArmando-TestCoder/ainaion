/** @central The one map of a space: every body there is, where it stands and how heavy it is. It is drawn from a chart that a game hands over: `planets` names those one can walk on, `still` tells where every body that keeps its place stands, and `moving` where the others are at a time. The metres are counted from one middle that the chart chooses, and they are 64-bit numbers. A body without a `mass` is seen and goes unfelt. Whoever wants to know what is where, how far, or what pulls, asks this map. The lint rule `ainaion/one-space` refuses a second reckoning of who pulls on whom. */
import { type Mass, pullInFreeFall } from '../../gravity/pull.ts';
import { add, distanceBetween, sub, type Vec3 } from '../../math/vec3.ts';
import { type SpacePlace, spacePlace } from './frames.ts';

const NOWHERE: Vec3 = [0, 0, 0];

export interface Body<Name extends string = string> {
  readonly name: Name;
  readonly at: Vec3;
  readonly radius: number;
  readonly mass?: Mass;
}

export interface SpaceChart<Planet extends string, Other extends string> {
  readonly planets: readonly Planet[];
  readonly still: readonly Body<Planet | Other>[];
  readonly moving: (seconds: number) => readonly Body<Other>[];
}

export interface StarMap<Planet extends string, Other extends string = never> {
  readonly bodiesAt: (seconds: number) => readonly Body<Planet | Other>[];
  readonly seenIn: <Frame extends Planet>(place: SpacePlace<Planet>, frame: Frame) => SpacePlace<Frame>;
  readonly metresBetween: (one: SpacePlace<Planet>, other: SpacePlace<Planet>) => number;
  readonly pullAt: (place: SpacePlace<Planet>, seconds: number) => Vec3;
}

export const heavyBody = <Name extends string>(name: Name, mass: Mass): Body<Name> => ({ name, at: mass.at, radius: mass.radius, mass });
export const movedTo = (mass: Mass, at: Vec3): Mass => ({ ...mass, at });

export function createStarMap<Planet extends string, Other extends string>({ planets, still, moving }: SpaceChart<Planet, Other>): StarMap<Planet, Other> {
  const homeOf = (planet: Planet): Mass => {
    const mass = still.find(({ name }) => name === planet)?.mass;
    if (!mass) throw new Error(`The chart does not say where ${planet} stands and what it weighs.`);
    return mass;
  };
  const homes = Object.fromEntries(planets.map((planet) => [planet, homeOf(planet)])) as Readonly<Record<Planet, Mass>>;
  const bodiesAt = (seconds: number): readonly Body<Planet | Other>[] => [...still, ...moving(seconds)];
  const seenIn = <Frame extends Planet>({ frame: from, at }: SpacePlace<Planet>, frame: Frame): SpacePlace<Frame> => spacePlace(frame, from === frame ? at : add(at, sub(homes[from].at, homes[frame].at)));
  return {
    bodiesAt,
    seenIn,
    metresBetween: (one, other) => distanceBetween(one.at, seenIn(other, one.frame).at),
    pullAt: ({ frame, at }, seconds) => {
      const middle = homes[frame].at;
      const others = bodiesAt(seconds).flatMap(({ name, mass }) => (mass && name !== frame ? [movedTo(mass, sub(mass.at, middle))] : []));
      return pullInFreeFall(movedTo(homes[frame], NOWHERE), others, at);
    },
  };
}
