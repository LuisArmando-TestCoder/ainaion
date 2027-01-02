/** @central Lays walls where a test runs, in place of the thread beside the world. `settled` waits until nobody asks for another stone. */
import { hurried } from '../../src/engine/math/patience.ts';
import { type IndexWall, indexedWallPatiently, laidMesh } from '../../src/engine/mesh/laid-cells.ts';
import { laidFelt } from '../../src/engine/mesh/laid-felt.ts';

export function layingHere(): { readonly indexWall: IndexWall; readonly settled: () => Promise<void> } {
  let felt = 0;
  const later = (): Promise<void> => new Promise((resolve) => { setImmediate(resolve); });
  return {
    indexWall: async (faces) => {
      const wall = hurried(indexedWallPatiently(faces));
      const cellOf = (key: string) => wall.cells.get(key)!;
      return {
        cells: [...wall.cells].map(([key, { kind, place }]) => ({ key, kind, place })),
        lay: async (key, level) => laidMesh(wall, cellOf(key), level),
        feel: async (key) => {
          felt += 1;
          return laidFelt(wall, cellOf(key));
        },
      };
    },
    settled: async () => {
      for (let before = -1; before !== felt;) {
        before = felt;
        await later();
      }
    },
  };
}
