/** @central The poncho as shapes on its loom: both woven pieces as one thick, hemmed sheet with corners `spacing` metres apart, and all tassels of both, in the order in which they may be left out from afar. Each corner is its place across and down, how much of the thickness it has, and its piece. */
import { fringeAlong, hemmedSheet } from '../../mappings/geometry/index.ts';
import { PONCHO, PONCHO_EDGES, PONCHO_WOVEN } from './poncho.ts';

export const PONCHO_TASSELS = PONCHO_EDGES.flatMap((edges, panel) => fringeAlong(edges, PONCHO.tassels.apart).map((tassel) => ({ ...tassel, panel }))).toSorted((a, b) => b.outlasts - a.outlasts);

export function ponchoSheet(spacing: number): { readonly corners: Float32Array; readonly triangles: Uint32Array } {
  const sheets = PONCHO_WOVEN.map((piece) => hemmedSheet(piece, spacing));
  const firstOf = (panel: number): number => sheets.slice(0, panel).reduce((sum, { corners }) => sum + corners.length, 0);
  return {
    corners: Float32Array.from(sheets.flatMap(({ corners }, panel) => corners.flatMap((corner) => [...corner, panel]))),
    triangles: Uint32Array.from(sheets.flatMap(({ triangles }, panel) => triangles.flat().map((corner) => corner + firstOf(panel)))),
  };
}
