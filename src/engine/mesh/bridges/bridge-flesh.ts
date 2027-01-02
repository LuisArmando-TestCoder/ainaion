/** @central The stones and the timber of the great bridges for hands and feet: a place in the world is brought into the frame of the bridge it is near. Stone is felt as its thread laid it (mesh/felt-walls.ts), wood as the sticks and planks it is drawn with (mesh/felt-works.ts). */
import { distanceBetween } from '../../math/vec3.ts';
import { type Bridge, isMasonry, localIn } from '../../world/bridges/index.ts';
import type { FeltWalls, StoneFlesh } from '../felt-walls.ts';
import { feltWorks } from '../felt-works.ts';
import { timberMesh } from './index.ts';

export function createBridgeFlesh(bridges: readonly Bridge[], walls: Pick<FeltWalls, 'of'>, seed: number): StoneFlesh {
  const ofWood = new Map(bridges.filter((bridge) => !isMasonry(bridge)).map((bridge) => [bridge, feltWorks(() => timberMesh(bridge, seed))]));
  return {
    outside: (at, within) => {
      const bridge = bridges.find(({ foot, long }) => distanceBetween(at, foot) < long);
      return (bridge && (ofWood.get(bridge) ?? walls.of(bridge))?.outside(localIn(bridge, at), within)) ?? Infinity;
    },
  };
}
