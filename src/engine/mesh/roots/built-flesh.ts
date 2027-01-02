/** @central What is built in the land of roots and the crystals that grow there, as one thing to be touched: the very stones that are drawn close by, closed where the carver left them open, every crystal by its planes and every window in the wall by its arch. */
import { ballOf, bounded, type BoxTree, createNearMesh, type LayeredBody, type Tally, together, treeOver } from '../../mappings/collision/index.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { crystalFlesh } from '../crystal/crystal-flesh.ts';
import type { CrystalField } from '../crystal/crystal-field.ts';
import type { Building } from './buildings.ts';
import { sealed } from './sealed.ts';
import { windowFlesh } from './window-flesh.ts';
import { withStones } from './with-stones.ts';

export const feltBuildings = (buildings: readonly Building[]): BoxTree => {
  const { corners, triangles } = sealed(buildings.map(({ masonry, fittings }) => withStones(masonry, [fittings])).reduce((whole, built) => withStones(whole, [built])));
  return treeOver(corners, triangles);
};

const same = (at: Vec3): Vec3 => at;

function builtBody(felt: BoxTree, tally?: Tally): LayeredBody {
  const reaches = ballOf(felt);
  const { outside } = createNearMesh(() => [{ felt, reaches, shrinks: 1, back: same, forth: same }], tally);
  return bounded(reaches.middle, reaches.reach, outside);
}

export interface StandingInRoots {
  readonly built: { readonly felt: BoxTree };
  readonly crystals: CrystalField;
  readonly windows: Float32Array;
}

export const builtFlesh = ({ built: { felt }, crystals, windows }: StandingInRoots, tally?: Tally): LayeredBody =>
  together([builtBody(felt, tally), crystalFlesh(crystals), windowFlesh(windows)]);
