/** @central The stones of the great bridges for hands and feet (mesh/laid-flesh.ts). A part of a bridge is meshed the first time somebody is near it, by the same function that draws it, and its plain faces are kept. */
import { hurried } from '../../math/patience.ts';
import { keptByPlace } from '../../math/kept-by-place.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { type Bridge, isMasonry, masonryPlan, type Part, reachOf } from '../../world/bridges/index.ts';
import { createStoneFlesh, shelved, type FleshedWork, type StoneFlesh } from '../laid-flesh.ts';
import { partsMeshPatiently } from './masonry-mesh.ts';

const SQUARE = 3;

const isNear = (part: Part, x: number, z: number, within: number): boolean => {
  const [x0, x1, z0, z1] = reachOf(part);
  return x0 < x + within && x1 > x - within && z0 < z + within && z1 > z - within;
};

function bridgeWork(bridge: Bridge): FleshedWork {
  const meshes = new Map<Part, readonly ReturnType<typeof shelved>[]>();
  let parts: readonly Part[] | undefined;
  const faced = (part: Part): readonly ReturnType<typeof shelved>[] => {
    const known = meshes.get(part);
    if (known) return known;
    const made = Object.values(hurried(partsMeshPatiently([part], 0))).filter(({ length }) => length > 0).map((mesh) => shelved({ mesh }));
    meshes.set(part, made);
    return made;
  };
  const partsNear = keptByPlace((x, z) => (parts ??= masonryPlan(bridge).parts.filter(({ isSoft }) => !isSoft)).filter((part) => isNear(part, x, z, SQUARE)));
  return {
    frame: bridge,
    reach: bridge.long,
    facesNear: (middle: Vec3, within) => partsNear(middle[0], middle[2]).filter((part) => isNear(part, middle[0], middle[2], within)).flatMap(faced).map((beside) => beside(middle, within)),
  };
}

export const createBridgeFlesh = (bridges: readonly Bridge[]): StoneFlesh => createStoneFlesh(bridges.filter(isMasonry).map(bridgeWork));
