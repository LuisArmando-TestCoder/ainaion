/** @central Draws the book that floats in the last cave: the book itself, its soft shadow on the floor and, while it is open, the signs that rise from it. FLOATING_LEANS holds how far it leans back toward its reader. */
import { BOOK_ROW } from '../life/floating-book.ts';
import { joined, turnAbout } from '../math/quaternion.ts';
import { RISING_FLOATS, risingSigns } from '../mesh/cave/book-mesh.ts';
import { WRITING_VERTEX_FLOATS, type WritingMesh } from '../mesh/cave/writing-mesh.ts';
import { BOUND_CHAPTERS } from '../world/script/book-text.ts';
import type { ShownBook } from '../world/cave/shown-book.ts';
import { createBookDrawer } from './book-drawer.ts';
import type { BookShelf } from './book-shelf.ts';
import { BOOK_RISING, FLOATING_BOOK_WGSL } from './shaders/book.wgsl.ts';

export const FLOATING_LEANS = { open: 0.62, shut: 0.25 } as const;

export interface FloatingBookDrawer {
  readonly cast: (shadow: WritingMesh['vertices']) => void;
  readonly draw: (pass: GPURenderPassEncoder, row: Float32Array) => number;
}

export function floatingBook(row: Float32Array): ShownBook {
  const { at, yaw, open: openAt, nod, sheet, flying, leaves } = BOOK_ROW;
  const open = row[openAt]!;
  const lean = FLOATING_LEANS.open * (FLOATING_LEANS.shut + (1 - FLOATING_LEANS.shut) * open) + row[nod]!;
  return {
    turn: joined(turnAbout([0, 1, 0], row[yaw]!), turnAbout([1, 0, 0], -lean)),
    at: [row[at]!, row[at + 1]!, row[at + 2]!],
    scale: 1,
    open,
    sheet: Math.round(row[sheet]!),
    leaves: [...row.subarray(leaves, leaves + Math.round(row[flying]!))].map((flown) => ({ flown, edge: 'trails' })),
    shown: 1,
    shaded: 1,
    chapters: BOUND_CHAPTERS,
    isBound: true,
    translated: 1,
  };
}

export function createFloatingBookDrawer(device: GPUDevice, shelf: BookShelf, caveLayout: GPUBindGroupLayout): FloatingBookDrawer {
  const book = createBookDrawer(device, shelf, caveLayout, 'floating book', FLOATING_BOOK_WGSL, 1);
  const rising = book.program('rising', { floats: RISING_FLOATS, formats: ['float32x4', 'float32x2'], isPaint: true, stepMode: 'instance' });
  const shadow = book.program('shadow', { floats: WRITING_VERTEX_FLOATS, formats: ['float32x3', 'float32x2'], isPaint: true });
  const risingRows = shelf.laid(risingSigns());
  let cast: { readonly vertices: GPUBuffer; readonly corners: number } | undefined;

  return {
    cast: (vertices) => {
      cast = { vertices: shelf.laid(vertices), corners: vertices.length / WRITING_VERTEX_FLOATS };
    },
    draw: (pass, row) => {
      const shown = floatingBook(row);
      book.send([shown]);
      const triangles = book.draw(pass, 0);
      if (triangles === 0 || !cast) return 0;
      pass.setPipeline(shadow.now);
      pass.setVertexBuffer(0, cast.vertices);
      pass.draw(cast.corners);
      if (shown.open <= 0.5) return triangles + cast.corners / 3;
      pass.setPipeline(rising.now);
      pass.setVertexBuffer(0, risingRows);
      pass.draw(6, BOOK_RISING);
      return triangles + cast.corners / 3 + 2 * BOOK_RISING;
    },
  };
}
