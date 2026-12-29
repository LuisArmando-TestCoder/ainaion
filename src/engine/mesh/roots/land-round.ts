/** @central The land of stone roots as far as it is grown: the true ground in a rectangle round a spot, and a rough cast of everything else, so the eye finds no hole and nobody falls out of the grown part. The rough cast is made once and used for every such land. */
import { groundCellsOf } from '../../world/roots/root-ground.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import type { RootShape } from '../../world/roots/root-shape.ts';
import { answerTo, createSewing, type Dressed, type Early, type Growing, NO_WINDOWS, type Range } from './root-asking.ts';
import type { RootField } from './root-field.ts';
import { type LawnGround, lawnUnder } from './root-lawn.ts';
import { ROOT_VERTEX_BYTES, type RootLand, settledUnderLawns, tiled } from './root-load.ts';
import { NEAR_LATTICE, type RootSolid, type RoughSkin, skinRegionPatiently, skirtedRough } from './root-mesh.ts';
import { groundRound } from './root-plots.ts';
import { caveWaters } from './stream-mesh.ts';
import { withStones } from './with-stones.ts';

const CORNERS_EACH = 15_000;

interface Backdrop {
  readonly rough: RoughSkin;
  readonly clothes: Dressed;
  readonly triangles: Uint32Array<ArrayBuffer>;
  readonly tiles: RootLand['tiles'];
  vertices?: ArrayBuffer;
}

export interface LandRoundWork {
  readonly shape: RootShape;
  readonly field: RootField;
  readonly early: Early;
  readonly footings: readonly RootSolid[];
  readonly clue: Spot;
}

export const lawnOn = ({ corners, normals, triangles }: RootSolid, bears: Pick<LawnGround, 'clue' | 'grassUntil'>): LawnGround => ({ ...bears, corners, triangles, levelAt: (corner) => normals[corner * 3 + 1]! });

export const skinOf = ({ corners, parts }: RootSolid, triangles: Uint32Array<ArrayBuffer>, grassUntil: number): RootLand['skin'] => ({ corners: corners as Float32Array<ArrayBuffer>, triangles, grassUntil, ...(parts && { parts }) });

export function createLandRound({ shape, field, early, footings, clue }: LandRoundWork): (eye: Spot, reach: number) => Growing<RootLand> {
  const sewing = createSewing(early);
  const cast = early<'rough'>({ does: 'rough' });
  let backdrop: Backdrop | undefined;

  function* castRoughly(): Growing<Backdrop> {
    const rough = yield* answerTo(cast);
    const whole = skirtedRough(rough);
    const { sorted, tiles } = tiled(whole, () => 0);
    return { rough, triangles: sorted, tiles, clothes: sewing.begin(whole, { wrought: [Infinity, Infinity], windows: NO_WINDOWS, most: CORNERS_EACH }) };
  }

  return function* (eye, reach) {
    const region = groundRound(eye, reach, NEAR_LATTICE);
    field.sow(region);
    backdrop ??= yield* castRoughly();
    yield* field.grow(region);
    const { solid: bare, rough } = yield* skinRegionPatiently(shape, region, backdrop.rough, field.cubesIn);
    const solid = withStones(bare, footings);
    const [count, grassUntil] = [solid.corners.length / 3, bare.corners.length / 3];
    const sewn = ([from, until]: Range): { readonly from: number; readonly clothes: Dressed } => {
      const [corners, normals] = [solid.corners, solid.normals].map((rows) => rows.subarray(from * 3, until * 3)) as [Float32Array, Float32Array];
      return { from, clothes: sewing.begin({ corners, normals }, { wrought: [grassUntil - from, count - from], windows: NO_WINDOWS, most: CORNERS_EACH }) };
    };
    const pieces = [sewn([0, rough.from]), sewn([rough.until, count])];
    const lawn = lawnOn(solid, { clue, grassUntil });
    const { sorted, tiles } = tiled(solid, (triangle) => lawnUnder(lawn, triangle));
    const skin = skinOf(solid, sorted, grassUntil);
    const cells = groundCellsOf(skin);
    yield;
    backdrop.vertices ??= yield* sewing.finish(backdrop.clothes);
    const vertices = new Uint8Array(count * ROOT_VERTEX_BYTES);
    vertices.set(new Uint8Array(backdrop.vertices, 0, (rough.until - rough.from) * ROOT_VERTEX_BYTES), rough.from * ROOT_VERTEX_BYTES);
    for (const { from, clothes } of pieces) vertices.set(new Uint8Array(yield* sewing.finish(clothes)), from * ROOT_VERTEX_BYTES);
    return {
      skin,
      cells,
      vertices: vertices.buffer,
      tiles: settledUnderLawns(vertices.buffer, { ...lawn, triangles: sorted }, tiles),
      afar: { vertices: backdrop.vertices.slice(), triangles: backdrop.triangles.slice(), tiles: backdrop.tiles },
      waters: caveWaters(),
    };
  };
}
