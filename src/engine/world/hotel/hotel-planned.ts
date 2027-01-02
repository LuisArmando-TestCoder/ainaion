/** @central A building in the wall that somebody drew, as the plan world/burrow cuts. The pictures of its floor say where its hall, its passages, its rooms and its openings lie (`floorPlanOf`), and `HOUSE_KEY` what each colour means. A locked room is the room of its colour and lies the way its lock looks. A free room takes, by dice, any room of the style that no colour names and that fits it to the centimetre. A composed room is a mapping of the levels (hotel-composed.ts) and throws dice of its own, so adding one moves nothing in the others. Each room is then furnished from its own two pictures (hotel-painted.ts). */
import { type Accepted, type ColourKey, type ColourMap, type Field, filled, floorPlanOf, type Opening, sidesOf } from '../../mappings/levels/index.ts';
import { type BurrowPlan, type BurrowRecipe, block, type Cell, floorOf, type OpeningKind, type PlannedOpening } from '../burrow/index.ts';
import { type Dice, diceOf } from '../dice.ts';
import type { HotelStyle, Theme } from './hotel-theme.ts';
import { ROOM_PICTURES } from './room-pictures.ts';

export const PLANNED_HOUSE = { metres: 0.3, salt: 733, composedSalt: 1742, fits: 0.01 } as const;

export const HOUSE_KEY: ColourKey = {
  '#1c1c1c': null,
  '#c98a5a': { takes: 'hall' },
  '#d8cfae': { takes: 'hallway' },
  '#9b4f9f': { takes: 'room', only: 'the plum bedroom' },
  '#c9582f': { takes: 'room', only: 'the kitchen' },
  '#8fb0c9': { takes: 'room' },
  '#4f3fae': { takes: 'composed', only: 'the gathering room' },
  '#e02020': { takes: 'gate' },
  '#7a4a21': { takes: 'door' },
  '#f2a5c0': { takes: 'arch' },
  '#30d0e8': { takes: 'window' },
};

const OPENINGS: readonly OpeningKind[] = ['gate', 'door', 'arch', 'window'];

interface Offer extends Accepted {
  readonly theme: Theme;
}

const offerOf = (theme: Theme): Offer => ({ id: theme.name, types: ['room'], footing: { out: [theme.room.deep / 2, theme.room.wide / 2] }, tall: 0, kilograms: 0, theme });
const fitsIn = (field: Field, { footing: { out } }: Offer): boolean => {
  const { ahead, aside } = sidesOf(field);
  return Math.abs(out[0] - ahead) < PLANNED_HOUSE.fits && Math.abs(out[1] - aside) < PLANNED_HOUSE.fits;
};

function roomsFor(places: readonly Field[], { rooms }: HotelStyle, dice: Dice): ReadonlyMap<Field, Theme> {
  const named = Object.values(HOUSE_KEY).flatMap((meaning) => meaning?.only ?? []);
  const offers = rooms.map(offerOf);
  const taken = new Map<Field, Theme>();
  for (const field of places.filter(({ accepting }) => accepting.takes === 'room')) {
    const { only } = field.accepting;
    const open = offers.filter((offer) => fitsIn(field, offer) && ![...taken.values()].includes(offer.theme) && (only === undefined ? !named.includes(offer.theme.name) : offer.theme.name === only));
    const [stood] = filled({ ...field.accepting, limits: { ...field.accepting.limits, most: 1 } }, open.map((offer): Offer => ({ ...offer, footing: { out: [0, 0] } })), { dice });
    if (!stood) throw new Error(`no room of the style fits ${only ?? 'a free room'} of ${2 * sidesOf(field).ahead} by ${2 * sidesOf(field).aside} m`);
    taken.set(field, stood.thing.theme);
  }
  for (const field of places.filter(({ accepting }) => accepting.takes === 'composed')) {
    const own = offers.find(({ id }) => id === field.accepting.only);
    if (!own || !fitsIn(field, own)) throw new Error(`the style has no ${field.accepting.only} as large as its field`);
    taken.set(field, own.theme);
  }
  return taken;
}

const doorOf = (openings: readonly Opening[], field: Field): Cell['doorAt'] => (openings.some(({ before, through, field: { accepting } }) => before === field && through === 'ahead' && accepting.takes !== 'window') ? 'far' : 'near');

export function plannedHouse(picture: 'wall-house', recipe: BurrowRecipe, style: HotelStyle): BurrowPlan {
  const map: ColourMap = { metres: PLANNED_HOUSE.metres, what: ROOM_PICTURES[`${picture}-what`], holds: ROOM_PICTURES[`${picture}-holds`] };
  const { places, openings } = floorPlanOf(map, HOUSE_KEY, OPENINGS);
  const dice = diceOf(recipe.seed, PLANNED_HOUSE.salt);
  const rooms = roomsFor(places, style, dice);
  const front = recipe.hall.front - PLANNED_HOUSE.metres;
  const floor = floorOf(recipe, 0);
  const ownDice = diceOf(recipe.seed, PLANNED_HOUSE.composedSalt);
  const passages = places.filter(({ accepting }) => accepting.takes === 'hallway');
  const cellOf = (field: Field): Cell => {
    const { accepting: { takes, where: { at: [ahead, , aside], turn } }, isLocked } = field;
    const sides = sidesOf(field);
    const theme = rooms.get(field);
    const isComposed = takes === 'composed';
    const kind = isComposed ? 'room' : (takes as Cell['kind']);
    const tall = theme?.room.tall ?? (kind === 'hall' ? recipe.hall.tall : recipe.hallway.tall);
    return {
      name: theme?.name ?? (kind === 'hall' ? 'hall' : `hallway 0.${passages.indexOf(field)}`),
      kind,
      level: 0,
      dice: (1 + (isComposed ? ownDice : dice)()) / 2,
      doorAt: isLocked ? (Math.cos(turn) > 0 ? 'far' : 'near') : doorOf(openings, field),
      ...block([front + ahead - sides.ahead, front + ahead + sides.ahead], [floor, floor + tall], [aside - sides.aside, aside + sides.aside]),
    };
  };
  const cells = new Map(places.map((field) => [field, cellOf(field)]));
  const openingOf = ({ field: { accepting: { takes, where: { at } } }, through, before, beyond }: Opening): PlannedOpening => {
    if (!beyond) throw new Error(`the ${takes} leads out through the back of the house`);
    return { kind: takes as OpeningKind, through: through === 'ahead' ? 0 : 2, at: through === 'ahead' ? at[2] : front + at[0], ...(before && { from: cells.get(before)!.name }), to: cells.get(beyond)!.name };
  };
  return { cells: [...cells.values()], openings: openings.map(openingOf) };
}
