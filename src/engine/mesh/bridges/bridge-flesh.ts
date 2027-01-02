/** @central The stones of the great bridges for hands and feet (mesh/felt-walls.ts): a place in the world is brought into the frame of the bridge it is near. */
import { distanceBetween } from '../../math/vec3.ts';
import { type Bridge, isMasonry, localIn } from '../../world/bridges/index.ts';
import type { FeltWalls, StoneFlesh } from '../felt-walls.ts';

export function createBridgeFlesh(bridges: readonly Bridge[], walls: Pick<FeltWalls, 'of'>): StoneFlesh {
  const ofStone = bridges.filter(isMasonry);
  return {
    outside: (at, within) => {
      const bridge = ofStone.find(({ foot, long }) => distanceBetween(at, foot) < long);
      return (bridge && walls.of(bridge)?.outside(localIn(bridge, at), within)) ?? Infinity;
    },
  };
}
