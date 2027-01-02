/** @central The firm plants of the caves as things to be touched: spires of stone, shelves of fungus and the big lamps. Each is the mesh that is drawn, bent as its own plant is bent (world/cave/plant-stance.ts) and closed where it was left open. One is only made when somebody comes near it. */
import { madeOnce } from '../../math/made-once.ts';
import { add, cross, distanceBetween, dot, sub, type Vec3 } from '../../math/vec3.ts';
import { ballOf, createNearMesh, type LayeredBody, type StandingMesh, type Tally, together, treeOver } from '../../mappings/collision/index.ts';
import { CAVE_WILD, type FirmPlant } from '../../world/cave/cave-life.ts';
import { standsAs } from '../../world/cave/plant-stance.ts';
import type { CrystalField } from '../crystal/crystal-field.ts';
import { crystalFlesh } from '../crystal/crystal-flesh.ts';
import { sealed } from '../roots/sealed.ts';
import { firmGrowth } from './cave-growth.ts';
import { GROWTH_FLOATS } from './growth-shapes.ts';

export const PLANT_FLESH = { looksOn: 2, reaches: 1.6, rooted: 0.3 } as const;

const { looksOn, reaches, rooted } = PLANT_FLESH;
const CORNERS = 3;
const NORMAL = 3;
const same = (at: Vec3): Vec3 => at;

const threeFrom = (data: readonly number[], from: number): Vec3 => [data[from]!, data[from + 1]!, data[from + 2]!];

function facingOut(data: readonly number[], face: number): readonly Vec3[] {
  const [a, b, c] = [0, 1, 2].map((corner) => threeFrom(data, (face * CORNERS + corner) * GROWTH_FLOATS)) as [Vec3, Vec3, Vec3];
  const faces = [0, 1, 2].reduce<Vec3>((sum, corner) => add(sum, threeFrom(data, (face * CORNERS + corner) * GROWTH_FLOATS + NORMAL)), [0, 0, 0]);
  return dot(cross(sub(b, a), sub(c, a)), faces) < 0 ? [a, c, b] : [a, b, c];
}

const standing = madeOnce((plant: FirmPlant): StandingMesh => {
  const { data } = firmGrowth(plant.kind, Math.floor(plant.phase * CAVE_WILD.bodies));
  const places = Array.from({ length: data.length / GROWTH_FLOATS / CORNERS }, (_, face) => facingOut(data, face)).flat().map(standsAs(plant));
  const { corners, triangles } = sealed({ corners: Float32Array.from(places.flat()), triangles: Uint32Array.from(places.keys()) });
  const felt = treeOver(corners, triangles);
  return { felt, reaches: ballOf(felt), shrinks: 1, back: same, forth: same };
});

export function plantFlesh(plants: readonly FirmPlant[], tally?: Tally): LayeredBody {
  const { outside } = createNearMesh((middle, within) => plants.filter(({ at, size }) => distanceBetween(at, middle) < within + size * reaches + rooted).map(standing), tally, looksOn);
  return { middle: [0, 0, 0], reach: Infinity, outside };
}

export const caveFlesh = ({ crystals, firm }: { readonly crystals: CrystalField; readonly firm: readonly FirmPlant[] }, tally?: Tally): LayeredBody => together([crystalFlesh(crystals), plantFlesh(firm, tally)]);
