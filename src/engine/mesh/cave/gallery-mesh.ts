/** @central The white rooms as exact flat faces: floor, ceiling, thin walls and the frames that hold the works. The walls near the opening run on into the cave, where the rock swallows them bit by bit, so no door and no edge shows where one becomes the other. */
import type { Spot } from '../../world/cave/cave-plan.ts';
import { GALLERY, GALLERY_HALL, GALLERY_LEFT, GALLERY_METRES, type GalleryPlan } from '../../world/cave/gallery-plan.ts';

export const GALLERY_VERTEX_BYTES = 28;
export const GALLERY_MATTERS = ['wall', 'floor', 'ceiling', 'work', 'frame'] as const;
export type GalleryMatter = (typeof GALLERY_MATTERS)[number];

export const WORK_FRAME = { deep: 0.045, edge: 0.03, shadowGap: 0.012 } as const;

export interface WorkSize {
  readonly width: number;
  readonly height: number;
}

type Corners = readonly [Spot, Spot, Spot, Spot];

export function galleryMesh(plan: GalleryPlan, origin: Spot, sizes: readonly WorkSize[]): { readonly vertices: ArrayBuffer; readonly count: number } {
  const rows: { at: Spot; normal: Spot; matter: number; uv: readonly [number, number]; piece: number }[] = [];
  const face = ([a, b, c, d]: Corners, normal: Spot, matter: GalleryMatter, piece = 0): void => {
    const uv = [[0, 1], [1, 1], [1, 0], [0, 0]] as const;
    const at = [a, b, c, d];
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = at[index]!;
      rows.push({ at: [origin[0] + x, origin[1] + y, origin[2] + z], normal, matter: GALLERY_MATTERS.indexOf(matter), uv: uv[index]!, piece });
    }
  };
  const { cell, height, side, hallReaches } = GALLERY;
  const half = GALLERY.wall / 2;
  const level = (x0: number, z0: number, x1: number, z1: number): void => {
    face([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], [0, 1, 0], 'floor');
    face([[x0, height, z0], [x1, height, z0], [x1, height, z1], [x0, height, z1]], [0, -1, 0], 'ceiling');
  };
  const upright = (x0: number, z0: number, x1: number, z1: number, normal: Spot): void => face([[x0, 0, z0], [x1, 0, z1], [x1, height, z1], [x0, height, z0]], normal, 'wall');
  for (let row = 0; row < side; row++) for (let column = 0; column < side; column++) level(GALLERY_LEFT + column * cell, row * cell, GALLERY_LEFT + (column + 1) * cell, (row + 1) * cell);
  for (let step = 0; step < 3; step++) {
    const [far, near] = [-(step * hallReaches) / 3, -((step + 1) * hallReaches) / 3];
    level(-GALLERY_HALL.width, near, GALLERY_HALL.width, far);
    upright(-GALLERY_HALL.width, near, -GALLERY_HALL.width, far, [1, 0, 0]);
    upright(GALLERY_HALL.width, near, GALLERY_HALL.width, far, [-1, 0, 0]);
  }
  for (const { fromX, fromZ, toX, toZ } of plan.walls) {
    const isAcross = fromZ === toZ;
    const pieces = Math.round((isAcross ? toX - fromX : toZ - fromZ) / cell);
    for (let piece = 0; piece < pieces; piece++) {
      const from = piece * cell - (piece === 0 ? half : 0);
      const to = (piece + 1) * cell + (piece === pieces - 1 ? half : 0);
      for (const out of [-1, 1]) {
        if (isAcross) upright(fromX + from, fromZ + out * half, fromX + to, fromZ + out * half, [0, 0, out]);
        else upright(fromX + out * half, fromZ + from, fromX + out * half, fromZ + to, [out, 0, 0]);
      }
    }
    if (isAcross) {
      upright(fromX - half, fromZ - half, fromX - half, fromZ + half, [-1, 0, 0]);
      upright(toX + half, toZ - half, toX + half, toZ + half, [1, 0, 0]);
    } else {
      upright(fromX - half, fromZ - half, fromX + half, fromZ - half, [0, 0, -1]);
      upright(toX - half, toZ + half, toX + half, toZ + half, [0, 0, 1]);
    }
  }
  for (const { at, facing, piece } of plan.slots) {
    const size = sizes[piece % sizes.length]!;
    const [nx, nz] = facing;
    const [rx, rz] = [nz, -nx];
    const spot = (across: number, up: number, out: number): Spot => [at[0] + rx * across + nx * out, at[1] + up, at[2] + rz * across + nz * out];
    const board = (wide: number, tall: number, back: number, front: number, matter: GalleryMatter): void => {
      const [w, t] = [wide / 2, tall / 2];
      face([spot(-w, -t, front), spot(w, -t, front), spot(w, t, front), spot(-w, t, front)], [nx, 0, nz], matter, piece);
      face([spot(-w, -t, back), spot(-w, -t, front), spot(-w, t, front), spot(-w, t, back)], [-rx, 0, -rz], 'frame', piece);
      face([spot(w, -t, back), spot(w, -t, front), spot(w, t, front), spot(w, t, back)], [rx, 0, rz], 'frame', piece);
      face([spot(-w, t, back), spot(w, t, back), spot(w, t, front), spot(-w, t, front)], [0, 1, 0], 'frame', piece);
      face([spot(-w, -t, back), spot(w, -t, back), spot(w, -t, front), spot(-w, -t, front)], [0, -1, 0], 'frame', piece);
    };
    const { edge, deep, shadowGap } = WORK_FRAME;
    board(size.width + edge * 2, size.height + edge * 2, shadowGap, deep, 'frame');
    board(size.width, size.height, deep, deep + 0.004, 'work');
  }
  const vertices = new ArrayBuffer(rows.length * GALLERY_VERTEX_BYTES);
  const [metres, bytes, whole] = [new Float32Array(vertices), new Int8Array(vertices), new Uint32Array(vertices)];
  rows.forEach(({ at, normal, matter, uv, piece }, index) => {
    const word = (index * GALLERY_VERTEX_BYTES) / 4;
    metres.set(at, word);
    bytes.set(normal.map((part) => part * 127), word * 4 + 12);
    metres.set(uv, word + 4);
    whole[word + 6] = matter | (piece << 8);
  });
  return { vertices, count: rows.length };
}

export const isInGallery = (x: number, z: number): boolean => Math.abs(x) <= GALLERY_METRES / 2 && z >= 0 && z <= GALLERY_METRES;
