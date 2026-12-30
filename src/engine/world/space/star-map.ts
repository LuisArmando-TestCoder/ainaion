/** @central The one map of space: every body there is, where it stands and how heavy it is. Its metres are counted from the middle of Terra, and they are 64-bit numbers, exact to less than a micrometre as far as Jupiter. Nothing is placed by hand. Saturn and the black hole stand where Terra's sky shows them. Voluna stands as far from the hole as its own sky says, and Jupiter as near to it as its width in that sky asks. The black hole has no weight here, for a true one of its size would swallow both planets. Whoever wants to know what is where, how far, or what pulls, asks this map. The lint rule `ainaion/one-space` refuses a second reckoning of who pulls on whom. */
import { asDenseAs, circledIn, type Mass, pullInFreeFall } from '../../gravity/pull.ts';
import { add, distanceBetween, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { BLACK_HOLE, TO_BLACK_HOLE } from '../black-hole.ts';
import { planetMass, SATURN_MASS } from '../masses.ts';
import type { PlanetRecipe } from '../planet-recipe.ts';
import { SATURN } from '../saturn.ts';
import { DAY_SECONDS, MOON, moonPosition } from '../sky.ts';
import { type SpacePlace, spacePlace, type PlanetName } from './frames.ts';

export const JUPITER = { equatorKilometres: 71492 } as const;

const NOWHERE: Vec3 = [0, 0, 0];
const metresOf = (kilometres: number): number => kilometres * SATURN.metresPerKilometre;

export type BodyName = PlanetName | 'moon' | 'saturn' | 'jupiter' | 'black hole';

export interface Body {
  readonly name: BodyName;
  readonly at: Vec3;
  readonly radius: number;
  readonly mass?: Mass;
}

export interface StarMap {
  readonly bodiesAt: (seconds: number) => readonly Body[];
  readonly seenIn: <Frame extends PlanetName>(place: SpacePlace, frame: Frame) => SpacePlace<Frame>;
  readonly metresBetween: (one: SpacePlace, other: SpacePlace) => number;
  readonly pullAt: (place: SpacePlace, seconds: number) => Vec3;
}

type Weighed = Pick<PlanetRecipe, 'shape' | 'terrain' | 'mechanics'>;

const heavy = (name: BodyName, mass: Mass): Body => ({ name, at: mass.at, radius: mass.radius, mass });
const movedTo = (mass: Mass, at: Vec3): Mass => ({ ...mass, at });

export function createStarMap(terra: Weighed, voluna: Weighed & Pick<PlanetRecipe, 'sky'>): StarMap {
  const { sky } = voluna;
  if (!sky) throw new Error('Voluna needs a sky that says how far it is from the black hole.');
  const horizon = metresOf(sky.hole.horizonKilometres);
  const hole: Body = { name: 'black hole', at: scale(TO_BLACK_HOLE, BLACK_HOLE.distance * horizon), radius: horizon };
  const middles: Readonly<Record<PlanetName, Vec3>> = { terra: NOWHERE, voluna: sub(hole.at, scale(normalize(sky.hole.toward), metresOf(sky.hole.awayKilometres))) };
  const homes: Readonly<Record<PlanetName, Mass>> = { terra: planetMass(terra), voluna: movedTo(planetMass(voluna), middles.voluna) };
  const jupiterWide = metresOf(JUPITER.equatorKilometres);
  const jupiterAway = jupiterWide / sky.globe.reach;
  const jupiter = circledIn(add(middles.voluna, scale(normalize(sky.globe.toward), jupiterAway)), jupiterWide, jupiterAway, DAY_SECONDS);
  const still: readonly Body[] = [heavy('terra', homes.terra), heavy('saturn', SATURN_MASS), hole, heavy('voluna', homes.voluna), heavy('jupiter', jupiter)];

  const bodiesAt = (seconds: number): readonly Body[] => [...still, heavy('moon', asDenseAs(homes.terra, moonPosition(seconds), MOON.radius))];
  const seenIn = <Frame extends PlanetName>({ frame: from, at }: SpacePlace, frame: Frame): SpacePlace<Frame> => spacePlace(frame, from === frame ? at : add(at, sub(middles[from], middles[frame])));
  return {
    bodiesAt,
    seenIn,
    metresBetween: (one, other) => distanceBetween(one.at, seenIn(other, one.frame).at),
    pullAt: ({ frame, at }, seconds) => {
      const others = bodiesAt(seconds).flatMap(({ name, mass }) => (mass && name !== frame ? [movedTo(mass, sub(mass.at, middles[frame]))] : []));
      return pullInFreeFall(movedTo(homes[frame], NOWHERE), others, at);
    },
  };
}
