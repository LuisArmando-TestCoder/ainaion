/** @central Draws the book that is carried and the loose pages of it that lie about the world, on the land and in the caves alike, from the same shelf as the floating one. It reaches as far as its open pages do. HELD_SEEN says from how far they are drawn and how many at once. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { distanceBetween } from '../math/vec3.ts';
import { BOOK } from '../world/cave/cave-book.ts';
import { HELD_BOOK_ROW, heldBook, type ShownBook } from '../world/cave/shown-book.ts';
import { inPicture } from '../world/in-view.ts';
import { createBookDrawer } from './book-drawer.ts';
import type { BookShelf } from './book-shelf.ts';
import { heldBookWgsl } from './shaders/held-book.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const HELD_SEEN = { within: 120, most: 4 } as const;
export const HELD_REACH = Math.hypot(BOOK.page.wide + BOOK.overhang + BOOK.thick, BOOK.page.tall + BOOK.overhang);

export interface HeldBookPass {
  readonly upload: (row: Float32Array | undefined, loose: readonly ShownBook[]) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

export function createHeldBookPass(device: GPUDevice, world: WorldResources, shelf: BookShelf, plan: PlanetPlan): HeldBookPass {
  const drawer = createBookDrawer(device, shelf, world.layout, 'held book', heldBookWgsl(plan), HELD_SEEN.most);
  let books: readonly ShownBook[] = [];
  return {
    upload: (row, loose) => {
      books = [...(row && row[HELD_BOOK_ROW.shown]! > 0 ? [heldBook(row)] : []), ...loose].slice(0, HELD_SEEN.most);
      drawer.send(books);
    },
    draw: (pass, view) => {
      const isSeen = inPicture(view.viewProjection);
      const shown = books.flatMap(({ at, scale }, which) => (distanceBetween(at, view.camera) <= HELD_SEEN.within && isSeen(at, HELD_REACH * scale) ? [which] : []));
      if (shown.length > 0) pass.setBindGroup(0, world.group);
      return shown.reduce((triangles, which) => triangles + drawer.draw(pass, which), 0);
    },
  };
}
