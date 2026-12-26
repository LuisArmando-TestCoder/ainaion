/** @central Which cells of the white rooms can be seen from a place in them. Fine rays go out all around over the plan and stop at the first wall, so what lies behind walls is never drawn, however far the maze goes on. From the way in, they enter through its opening. A ray that leaves through that opening adds WAY_OUT, so the caves are drawn only where they can be seen. */
import { eastSlot, GALLERY, GALLERY_HALL, GALLERY_LEFT, type GalleryPlan, isGalleryCell, northSlot } from './gallery-plan.ts';

export const GALLERY_SIGHT = { rays: 1440 } as const;
export const WAY_OUT = -1;

export function createGallerySight({ eastShut, northShut }: GalleryPlan): (x: number, z: number) => ReadonlySet<number> {
  const { cell, side } = GALLERY;
  const ways = Array.from({ length: GALLERY_SIGHT.rays }, (_, index) => [Math.cos((index + 0.5) * (2 * Math.PI / GALLERY_SIGHT.rays)), Math.sin((index + 0.5) * (2 * Math.PI / GALLERY_SIGHT.rays))] as const);
  return (fromX, fromZ) => {
    const isInWay = fromZ < 0 && Math.abs(fromX) < GALLERY_HALL.width;
    const isInside = isInWay || isGalleryCell(Math.floor((fromX - GALLERY_LEFT) / cell), Math.floor(fromZ / cell));
    const [eyeX, eyeZ] = isInside ? [(fromX - GALLERY_LEFT) / cell, fromZ / cell] : [side / 2, -GALLERY.hallReaches / cell];
    const seen = new Set<number>();
    for (const [dx, dz] of ways) {
      if (eyeZ < 0 && dz <= 0) continue;
      const enters = eyeZ < 0 ? -eyeZ / dz : 0;
      const [x, z] = [eyeX + dx * enters, Math.max(eyeZ, 0)];
      if (eyeZ < 0 && Math.floor(x) !== Math.floor(side / 2)) continue;
      let [column, row] = [Math.floor(x), Math.floor(z)];
      const [stepX, stepZ] = [dx > 0 ? 1 : -1, dz > 0 ? 1 : -1];
      const [eachX, eachZ] = [Math.abs(1 / dx), Math.abs(1 / dz)];
      let toX = (dx > 0 ? column + 1 - x : x - column) * eachX;
      let toZ = (dz > 0 ? row + 1 - z : z - row) * eachZ;
      while (isGalleryCell(column, row)) {
        seen.add(row * side + column);
        const isAcross = toX < toZ;
        if (isAcross ? eastShut[eastSlot(column + Math.max(0, stepX), row)] : northShut[northSlot(column, row + Math.max(0, stepZ))]) break;
        if (isAcross) {
          column += stepX;
          toX += eachX;
        } else {
          row += stepZ;
          toZ += eachZ;
        }
      }
      if (row < 0) seen.add(WAY_OUT);
    }
    return seen;
  };
}
