/** @central The woods of Voluna as the page and the thread beside it both build them, so that either grows the very same trees. `volunaWoodGrounds` says where no tree may stand: at the berths of the boats, on the bridges and round the chalet. */
import { CHALET_GROUNDS, clearOfBerths, GROUND_MAP, type Planet, riverBoats, type RiverBerth, type WoodGrounds } from '../../engine/world/index.ts';

export const berthsOfVoluna = ({ recipe: { rivers, chalet } }: Planet, seed: number): readonly RiverBerth[] => [...(rivers ? riverBoats(rivers, seed) : []), ...[chalet?.berthOf(seed)].filter((berth) => berth !== undefined)];

export function volunaWoodGrounds(voluna: Planet, seed: number): WoodGrounds {
  const { trails, chalet } = voluna.recipe;
  const isOffBerths = clearOfBerths(berthsOfVoluna(voluna, seed));
  return {
    isClear: (direction, metres) => isOffBerths(direction, metres) && (trails?.isClearOfBridges(direction, metres, seed) ?? true) && (chalet?.metresFrom(direction, seed) ?? Infinity) > CHALET_GROUNDS.keepsTreesOff + metres,
    pathMetres: () => GROUND_MAP.reach,
  };
}
