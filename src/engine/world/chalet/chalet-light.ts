/** @central What the light of a chalet meets: the boxes that hold it back, the lamps that give it, and the room it is reckoned in. The boxes are taken from the solids that are drawn, the largest first, so no wall that is seen lets light through and no light is held back by nothing. CHALET_LIGHT says how small a solid may be before it is left out and how close together the light is reckoned. */
import type { Chalet } from './chalet-site.ts';
import type { Box, House, Spot } from './chalet-measures.ts';
import type { Lamp, Solid } from './chalet-solids.ts';

export const CHALET_LIGHT = { most: 112, burning: 48, smallest: 0.035, apart: 0.42, around: 0.6, under: 0.55, over: 0.5 } as const;

export interface LightBox {
  readonly at: Spot;
  readonly half: Spot;
  readonly ahead: Spot;
  readonly up: Spot;
}

const facingOf = ([x, y, z]: Spot): number => 4 * (x * y + y * z + z * x);
const upright = (turn: number): Pick<LightBox, 'ahead' | 'up'> => ({ ahead: [Math.cos(turn), 0, Math.sin(turn)], up: [0, 1, 0] });

function boxOfSolid(solid: Solid, house: House): LightBox | undefined {
  const { at, turn = 0 } = solid;
  switch (solid.shape) {
    case 'block':
    case 'cushion': return solid.leans ? undefined : { at, half: solid.half, ...upright(turn) };
    case 'panel': {
      const [sides, ups] = [solid.outline.map(([z]) => z), solid.outline.map(([, y]) => y)];
      const [z0, z1, y0, y1] = [Math.min(...sides), Math.max(...sides), Math.min(...ups), Math.max(...ups)];
      return { at: [at[0], at[1] + (y0 + y1) / 2, at[2] + (z0 + z1) / 2], half: [solid.thick / 2, (y1 - y0) / 2, (z1 - z0) / 2], ...upright(0) };
    }
    case 'slope': {
      const { slopeLong, topAt, plan: { roof } } = house;
      const { x, down, over, side } = solid;
      const up: Spot = [0, 1 / slopeLong, (side * roof.steep) / slopeLong];
      const [along, out] = [(down[0] + down[1]) / 2, (over[0] + over[1]) / 2];
      return {
        at: [(x[0] + x[1]) / 2, topAt(0) - (roof.steep / slopeLong) * along + up[1] * out, (side / slopeLong) * along + up[2] * out],
        half: [(x[1] - x[0]) / 2, (over[1] - over[0]) / 2, (down[1] - down[0]) / 2],
        ahead: [1, 0, 0],
        up,
      };
    }
    default: return undefined;
  }
}

export function lightBoxes({ pieces, house }: Pick<Chalet, 'pieces' | 'house'>): readonly LightBox[] {
  const { most, smallest } = CHALET_LIGHT;
  const boxes = pieces.flatMap(({ solids }) => solids.flatMap((solid) => boxOfSolid(solid, house) ?? []));
  return boxes.filter(({ half }) => facingOf(half) > smallest * 8 && half.filter((side) => side > 0.05).length > 1).toSorted((one, other) => facingOf(other.half) - facingOf(one.half)).slice(0, most);
}

export const lampsOf = ({ pieces }: Pick<Chalet, 'pieces'>): readonly Lamp[] => pieces.flatMap(({ lamps }) => lamps);

export function lightRoom({ plan: { roof, deck, room } }: House): Box {
  const { around, under, over } = CHALET_LIGHT;
  return { low: [Math.min(roof.back, room.back) - around, -under, -Math.max(roof.eaves, deck.half) - around], high: [Math.max(roof.front, deck.front) + around, roof.ridge + over, Math.max(roof.eaves, deck.half) + around] };
}
