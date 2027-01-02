/** @central Draws books, each wherever it is, and pages that no covers hold: its body, the text of the pages at rest, then each leaf in flight followed by its own text. The leaves come in the order they lie on one another, so the paper of a leaf covers what is written under it. Which page lies where follows from the chapters a book holds, the sheets already turned and the leaves in flight. While the writing turns from signs into words, both are drawn over each other and the shader lets one give way to the other. */
import { heldPages } from '../world/cave/cave-book.ts';
import { paintsLast } from '../world/cave/page-bend.ts';
import { BOOK_NUMBERS, bookNumbers, MOST_LEAVES, type ShownBook } from '../world/cave/shown-book.ts';
import { SPREAD_HALVES } from '../world/cave/page-net.ts';
import { BOOK_FORMATS, type BookShelf } from './book-shelf.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { TEXT_SHEETS } from './shaders/book-shape.wgsl.ts';

export const PAINTED: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

export interface Program {
  readonly floats: number;
  readonly formats: readonly GPUVertexFormat[];
  readonly isPaint: boolean;
  readonly stepMode?: GPUVertexStepMode;
}

export interface BookDrawer {
  readonly program: (name: string, program: Program) => Late<GPURenderPipeline>;
  readonly send: (books: readonly ShownBook[]) => void;
  readonly draw: (pass: GPURenderPassEncoder, which: number) => number;
}

export interface ShownPage {
  readonly page: number;
  readonly sheet: number;
}

interface SentBook extends ShownBook {
  readonly pages: readonly number[];
}

const RIGHT_BLOCK = 0;
const LEFT_BLOCK = 1;
const LEAF_FRONTS = 2;
const LEAF_BACKS = LEAF_FRONTS + MOST_LEAVES;

export function pagesShown(turned: number, flying: number, pages: number): readonly ShownPage[] {
  if (pages === 0) return [];
  const wrapped = (page: number): number => ((page % pages) + pages) % pages;
  const leaves = Array.from({ length: flying }, (_, leaf) => [
    { page: wrapped(2 * (turned + leaf)), sheet: LEAF_FRONTS + leaf },
    { page: wrapped(2 * (turned + leaf) + 1), sheet: LEAF_BACKS + leaf },
  ]).flat();
  return [{ page: wrapped(2 * turned - 1), sheet: LEFT_BLOCK }, { page: wrapped(2 * (turned + flying)), sheet: RIGHT_BLOCK }, ...leaves];
}

export const leavesInOrder = (leaves: ShownBook['leaves']): readonly number[] => leaves.map((_, index) => index).sort((a, b) => paintsLast(leaves[a]!, a) - paintsLast(leaves[b]!, b));

export function createBookDrawer(device: GPUDevice, shelf: BookShelf, scene: GPUBindGroupLayout, label: string, code: string, most: number): BookDrawer {
  const rows = Array.from({ length: most }, () => device.createBuffer({ label, size: BOOK_NUMBERS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
  const module = shaderOf(device, { label, code });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [scene, shelf.layout] });
  const program = (name: string, { floats, formats, isPaint, stepMode = 'vertex' }: Program): Late<GPURenderPipeline> => {
    const sizes = formats.map((format) => Number(/x(\d)/.exec(format)?.[1] ?? 1) * 4);
    const attributes = formats.map((format, index) => ({ shaderLocation: index, offset: sizes.slice(0, index).reduce((sum, size) => sum + size, 0), format }));
    return renderPipeline(device, {
      label: `${label} ${name}`,
      layout,
      vertex: { module, entryPoint: `${name}Vertex`, buffers: [{ arrayStride: floats * 4, stepMode, attributes }] },
      fragment: { module, entryPoint: `${name}Fragment`, targets: [{ format: SCENE_FORMAT, ...(isPaint && { blend: PAINTED }) }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: !isPaint, depthCompare: 'greater', ...(isPaint && { depthBias: 4, depthBiasSlopeScale: 1 }) },
    });
  };
  const body = program('book', { ...BOOK_FORMATS.body, isPaint: false });
  const text = program('text', { ...BOOK_FORMATS.text, isPaint: true });
  const groups: (GPUBindGroup | undefined)[] = [];
  let books: readonly SentBook[] = [];

  return {
    program,
    send: (sent) => {
      books = sent.slice(0, most).map((book) => ({ ...book, pages: heldPages(book) }));
      books.forEach((book, which) => device.queue.writeBuffer(rows[which]!, 0, bookNumbers(book)));
    },
    draw: (pass, which) => {
      const group = (groups[which] ??= shelf.groupOf(rows[which]!));
      const book = books[which];
      if (!group || !book) return 0;
      const { sheet: turned, leaves, pages, translated, spread } = book;
      const { still, leaf } = shelf.body;
      const shown = pagesShown(turned, leaves.length, pages.length);
      const writings = [{ ...shelf.pages.woven, isShown: translated > 0, from: 0 }, { ...shelf.pages.knitted, isShown: translated < 1, from: TEXT_SHEETS }].filter(({ isShown }) => isShown);
      let corners = 0;
      const drawBody = (count: number, first: number, instance: number): void => {
        pass.setPipeline(body.now);
        pass.setVertexBuffer(0, shelf.body.vertices);
        pass.draw(count, 1, first, instance);
        corners += count;
      };
      const drawText = (sheets: readonly number[]): void => {
        pass.setPipeline(text.now);
        for (const { vertices, runs, from } of writings) {
          pass.setVertexBuffer(0, vertices);
          for (const { page, sheet } of shown.filter((each) => sheets.includes(each.sheet))) {
            const run = runs[pages[page]!]!;
            if (run.count === 0) continue;
            pass.draw(run.count, 1, run.first, from + sheet);
            corners += run.count;
          }
        }
      };
      pass.setBindGroup(1, group);
      if (spread) SPREAD_HALVES.forEach((_, half) => drawBody(leaf, still, half));
      else drawBody(still, 0, 0);
      drawText([RIGHT_BLOCK, LEFT_BLOCK]);
      for (const index of leavesInOrder(leaves)) {
        drawBody(leaf, still, index);
        drawText([LEAF_FRONTS + index, LEAF_BACKS + index]);
      }
      return corners / 3;
    },
  };
}
