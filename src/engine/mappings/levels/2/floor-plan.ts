/** @central Level 2: how places stand together in a building, told by the same two pictures as a room (1/colour-map.ts), seen from above. A field is a place or an opening: an opening is any field whose type is listed in `openings`, and it joins what lies on both sides of it. A place that is locked holds the one thing its colour names and looks the way its lock says, and a free one is for whoever fills it. It knows no walls, no style and no land. */
import { type ColourKey, type ColourMap, type Field, fieldsOf } from '../1/colour-map.ts';

export interface Opening {
  readonly field: Field;
  readonly through: 'ahead' | 'aside';
  readonly before?: Field;
  readonly beyond?: Field;
}

export interface FloorPlan {
  readonly places: readonly Field[];
  readonly openings: readonly Opening[];
}

export const sidesOf = ({ accepting: { where: { turn, deep, half } } }: Field): { readonly ahead: number; readonly aside: number } => {
  const isAcross = Math.abs(Math.sin(turn)) > 0.5;
  return { ahead: isAcross ? half : deep, aside: isAcross ? deep : half };
};

function placeAt(places: readonly Field[], ahead: number, aside: number): Field | undefined {
  return places.find((place) => {
    const { at } = place.accepting.where;
    const sides = sidesOf(place);
    return Math.abs(at[0] - ahead) < sides.ahead && Math.abs(at[2] - aside) < sides.aside;
  });
}

function joining(places: readonly Field[], field: Field, metres: number): Opening {
  const { at: [ahead, , aside] } = field.accepting.where;
  const sides = sidesOf(field);
  const beside = (way: -1 | 1, through: Opening['through']): Field | undefined => {
    const out = way * (sides[through] + metres / 2);
    return through === 'ahead' ? placeAt(places, ahead + out, aside) : placeAt(places, ahead, aside + out);
  };
  const ways = (['ahead', 'aside'] as const).map((through) => ({ through, before: beside(-1, through), beyond: beside(1, through) }));
  const joined = (['before', 'beyond'] as const);
  const [found] = ways.map((way) => ({ ...way, joins: joined.filter((side) => way[side]).length })).sort((one, other) => other.joins - one.joins);
  if (!found || found.joins === 0) throw new Error(`The ${field.accepting.takes} at ${ahead.toFixed(1)}, ${aside.toFixed(1)} leads nowhere`);
  return { field, through: found.through, ...(found.before && { before: found.before }), ...(found.beyond && { beyond: found.beyond }) };
}

export function floorPlanOf(map: ColourMap, key: ColourKey, openings: readonly string[]): FloorPlan {
  const fields = fieldsOf(map, key);
  const isOpening = ({ accepting }: Field): boolean => openings.includes(accepting.takes);
  const places = fields.filter((field) => !isOpening(field));
  return { places, openings: fields.filter(isOpening).map((field) => joining(places, field, map.metres)) };
}
