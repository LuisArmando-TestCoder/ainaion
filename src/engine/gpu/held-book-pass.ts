/** @central Draws the book that is carried, on the land and in the caves alike, from the same shelf as the floating one. It reaches as far as its open pages do, and HELD_SEEN says from how far it is drawn. */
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

export const HELD_SEEN = { within: 120 } as const;
export const HELD_REACH = Math.hypot(BOOK.page.wide + BOOK.overhang + BOOK.thick, BOOK.page.tall + BOOK.overhang);

export interface HeldBookPass {
  readonly upload: (row: Float32Array | undefined) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

export function createHeldBookPass(device: GPUDevice, world: WorldResources, shelf: BookShelf, plan: PlanetPlan): HeldBookPass {
  const drawer = createBookDrawer(device, shelf, world.layout, 'held book', heldBookWgsl(plan));
  let book: ShownBook | undefined;
  return {
    upload: (row) => {
      book = row && row[HELD_BOOK_ROW.shown]! > 0 ? heldBook(row) : undefined;
      if (book) drawer.send(book);
    },
    draw: (pass, view) => {
      if (!book || distanceBetween(book.at, view.camera) > HELD_SEEN.within) return 0;
      if (!inPicture(view.viewProjection)(book.at, HELD_REACH * book.scale)) return 0;
      pass.setBindGroup(0, world.group);
      return drawer.draw(pass, book);
    },
  };
}
