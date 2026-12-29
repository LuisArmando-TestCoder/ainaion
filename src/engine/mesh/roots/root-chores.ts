/** @central The long pieces of work of which the land of stone roots is made, each complete in itself, so that several threads can each take one: the stone in plots, the dress of a run of corners, and whatever grows without waiting for the rest. A chore is plain data and so is its answer. `rootWorker` does any of them, and always gives the same answer. */
import type { Patient } from '../../math/patience.ts';
import { type FarSparks, sowFarSparks } from '../../world/roots/far-sparks.ts';
import { JUNGLE_LAND } from '../../world/roots/jungle.ts';
import { lightsOver } from '../../world/roots/light-flowers.ts';
import { lampsOf, lanternsOn } from '../../world/roots/lit-ways.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { shapeRoots } from '../../world/roots/root-shape.ts';
import { greatWaySpots } from '../../world/planets/voluna-ways.ts';
import { bakeSignsPatiently, type SignAtlas } from '../script/sign-atlas.ts';
import { caveSight } from './cave-sight.ts';
import { farTemple } from './far-temple-stones.ts';
import { growJunglePatiently, type GrownJungle } from './jungle-grown.ts';
import { type Jungle, sowJunglePatiently } from './jungle-sown.ts';
import { layLightTrails, type LightFlowers } from './light-trails.ts';
import { growLightTree, type LightTreeBody } from './light-tree-body.ts';
import { builtPatiently, type BuiltStones, dressedPatiently, type RootDress, type RootTile, tiled } from './root-load.ts';
import type { StonePlot } from './root-plots.ts';
import { type RootSolid, type RoughSkin, skinAfarPatiently, skinRoughPatiently } from './root-mesh.ts';
import { growStrandsPatiently, type Strands } from './root-strands.ts';
import { skinYields } from './skin-yields.ts';
import { wayLantern } from './way-lantern.ts';
import { isMixed, type StoneCube, stoneCubes } from './stone-lattice.ts';

export interface AfarSkin extends Pick<RootSolid, 'corners' | 'normals'> {
  readonly triangles: Uint32Array<ArrayBuffer>;
  readonly tiles: readonly RootTile[];
}

interface Work {
  readonly cubes: { readonly asks: StonePlot; readonly gives: readonly StoneCube[] };
  readonly dress: { readonly asks: Pick<RootSolid, 'corners' | 'normals'> & Pick<RootDress, 'wrought'> & { readonly windows: Float32Array }; readonly gives: ArrayBuffer };
  readonly strands: { readonly asks: { readonly hewn: RootSolid }; readonly gives: Strands };
  readonly jungle: { readonly asks: { readonly hewn: RootSolid }; readonly gives: Jungle };
  readonly rough: { readonly asks: object; readonly gives: RoughSkin };
  readonly afar: { readonly asks: object; readonly gives: AfarSkin };
  readonly built: { readonly asks: object; readonly gives: BuiltStones };
  readonly grown: { readonly asks: object; readonly gives: GrownJungle };
  readonly signs: { readonly asks: object; readonly gives: SignAtlas };
  readonly lightTree: { readonly asks: object; readonly gives: LightTreeBody };
  readonly lights: { readonly asks: object; readonly gives: { readonly sparks: FarSparks; readonly lightFlowers: LightFlowers } };
}

export type ChoreName = keyof Work;
export type ChoreOf<Name extends ChoreName> = { readonly does: Name } & Work[Name]['asks'];
export type AnswerTo<Name extends ChoreName> = Work[Name]['gives'];
export type RootChore = { readonly [Name in ChoreName]: ChoreOf<Name> }[ChoreName];

const NOTHING_GIVES = (): number => 0;

export function rootWorker(): (chore: RootChore) => Patient<unknown> {
  const shape = shapeRoots();
  const sightOf = caveSight(shape.stone);
  const doers: { readonly [Name in ChoreName]: (chore: ChoreOf<Name>) => Patient<AnswerTo<Name>> } = {
    *cubes({ box, voxel }) {
      const kept: StoneCube[] = [];
      for (const cube of stoneCubes(shape, box, voxel)) {
        if (cube === undefined) yield;
        else if (isMixed(cube)) kept.push({ ...cube, values: cube.values.slice() });
      }
      return kept;
    },
    dress: ({ windows, wrought, ...solid }) => dressedPatiently(shape, solid, { sightOf, yieldsAt: skinYields(shape.plan, windows), wrought }),
    strands: ({ hewn }) => growStrandsPatiently(shape, hewn),
    jungle: ({ hewn }) => sowJunglePatiently(hewn, [...shape.plan.climb.points.map(({ at }) => at), ...greatWaySpots().map(([x, z]): Spot => [x, JUNGLE_LAND.above, z])]),
    rough: () => skinRoughPatiently(shape),
    *afar() {
      const { corners, normals, triangles } = yield* skinAfarPatiently(shape);
      const { sorted, tiles } = tiled({ corners, normals, triangles }, () => 0);
      return { corners, normals, triangles: sorted, tiles };
    },
    built: () => builtPatiently(shape, [farTemple(), ...lanternsOn(shape.plan, shape.stone).map(wayLantern)], { sightOf, yieldsAt: NOTHING_GIVES }),
    grown: () => growJunglePatiently(),
    signs: () => bakeSignsPatiently(),
    *lightTree() {
      yield;
      return growLightTree();
    },
    *lights() {
      yield;
      const { flowers: lightFlowers, tufts } = layLightTrails(shape.plan, shape.stone);
      yield;
      return { sparks: sowFarSparks(shape.stone, [...lampsOf(lanternsOn(shape.plan, shape.stone)), ...lightsOver(tufts)]), lightFlowers };
    },
  };
  return (chore) => (doers[chore.does] as (chore: RootChore) => Patient<unknown>)(chore);
}
