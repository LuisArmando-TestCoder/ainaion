/** @central The space of this game: which planets one can walk on, what else hangs in the sky, and where all of it stands. Metres are counted from the middle of Terra, exact to less than a micrometre as far as Jupiter. Nothing is placed by hand. Saturn and the black hole stand where Terra's sky shows them. Voluna stands as far from the hole as its own sky says, and Jupiter as near to it as its width in that sky asks. The black hole has no weight here, for a true one of its size would swallow both planets. `SPACE_GATES` says how far from each planet the hyperdrive takes a ship away and gives it back. */
import { asDenseAs, circledIn } from '../engine/gravity/index.ts';
import { add, normalize, scale, sub, type Vec3 } from '../engine/math/index.ts';
import { BLACK_HOLE, type Body, type Contact as ContactOf, createStarMap, DAY_SECONDS, heavyBody, MOON, moonPosition, movedTo, planetMass, type PlanetRecipe, SATURN, SATURN_MASS, type SpacePlace as SpacePlaceOf, type StarMap as StarMapOf, TO_BLACK_HOLE } from '../engine/world/index.ts';

export const PLANET_NAMES = ['terra', 'voluna'] as const;
export type PlanetName = (typeof PLANET_NAMES)[number];
type OtherBody = 'moon' | 'saturn' | 'jupiter' | 'black hole';
export type BodyName = PlanetName | OtherBody;
export type ContactKind = BodyName | 'rock' | 'ship';

export type StarMap = StarMapOf<PlanetName, OtherBody>;
export type SpacePlace = SpacePlaceOf<PlanetName>;
export type Contact = ContactOf<ContactKind>;

export const frameNumber = (name: PlanetName): number => PLANET_NAMES.indexOf(name);

export const JUPITER = { equatorKilometres: 71492 } as const;
export const SPACE_GATES = {
  terra: { leavesAt: 110000, arrivesAt: 120000 },
  voluna: { leavesAt: 19000, arrivesAt: 15000 },
} as const satisfies Readonly<Record<PlanetName, { readonly leavesAt: number; readonly arrivesAt: number }>>;

const metresOf = (kilometres: number): number => kilometres * SATURN.metresPerKilometre;

type Weighed = Pick<PlanetRecipe, 'shape' | 'terrain' | 'mechanics'>;

export function starMapOf(terra: Weighed, voluna: Weighed & Pick<PlanetRecipe, 'sky'>): StarMap {
  const { sky } = voluna;
  if (!sky) throw new Error('Voluna needs a sky that says how far it is from the black hole.');
  const horizon = metresOf(sky.hole.horizonKilometres);
  const hole: Body<'black hole'> = { name: 'black hole', at: scale(TO_BLACK_HOLE, BLACK_HOLE.distance * horizon), radius: horizon };
  const volunaAt: Vec3 = sub(hole.at, scale(normalize(sky.hole.toward), metresOf(sky.hole.awayKilometres)));
  const home = planetMass(terra);
  const jupiterWide = metresOf(JUPITER.equatorKilometres);
  const jupiterAway = jupiterWide / sky.globe.reach;
  const jupiter = circledIn(add(volunaAt, scale(normalize(sky.globe.toward), jupiterAway)), jupiterWide, jupiterAway, DAY_SECONDS);
  return createStarMap<PlanetName, OtherBody>({
    planets: PLANET_NAMES,
    still: [heavyBody('terra', home), heavyBody('saturn', SATURN_MASS), hole, heavyBody('voluna', movedTo(planetMass(voluna), volunaAt)), heavyBody('jupiter', jupiter)],
    moving: (seconds) => [heavyBody('moon', asDenseAs(home, moonPosition(seconds), MOON.radius))],
  });
}
