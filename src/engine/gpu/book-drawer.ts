/** @central Draws the floating book inside the caves: its body, the leaves in flight, the text of the pages that show, its soft shadow on the floor and the signs that rise from it. Which page lies where follows from the sheets already turned and the leaves in flight. */
import { BOOK_ROW } from '../life/floating-book.ts';
import { BOOK_VERTEX_FLOATS, bookBody, PAGE_VERTEX_FLOATS, pageText, RISING_FLOATS, risingSigns } from '../mesh/cave/book-mesh.ts';
import { WRITING_VERTEX_FLOATS, type WritingMesh } from '../mesh/cave/writing-mesh.ts';
import { BOOK, pagesOf } from '../world/cave/cave-book.ts';
import { BOOK_CHAPTERS } from '../world/script/book-text.ts';
import { renderPipeline } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { BOOK_RISING, BOOK_WGSL } from './shaders/book.wgsl.ts';

export const PAINTED: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

export interface Shelved {
  readonly signs: GPUTextureView;
  readonly shadow: WritingMesh['vertices'];
}

export interface BookDrawer {
  readonly shelve: (shelved: Shelved) => void;
  readonly draw: (pass: GPURenderPassEncoder, row: Float32Array) => number;
}

export interface ShownPage {
  readonly page: number;
  readonly sheet: number;
}

const RIGHT_BLOCK = 0;
const LEFT_BLOCK = 1;
const LEAF_FRONTS = 2;
const LEAF_BACKS = 5;

export function pagesShown(turned: number, flying: number, pages: number): readonly ShownPage[] {
  const wrapped = (page: number): number => ((page % pages) + pages) % pages;
  const leaves = Array.from({ length: flying }, (_, leaf) => [
    { page: wrapped(2 * (turned + leaf)), sheet: LEAF_FRONTS + leaf },
    { page: wrapped(2 * (turned + leaf) + 1), sheet: LEAF_BACKS + leaf },
  ]).flat();
  return [{ page: wrapped(2 * turned - 1), sheet: LEFT_BLOCK }, { page: wrapped(2 * (turned + flying)), sheet: RIGHT_BLOCK }, ...leaves];
}

export function createBookDrawer(device: GPUDevice, caveLayout: GPUBindGroupLayout, sampler: GPUSampler): BookDrawer {
  const label = 'floating book';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const row = device.createBuffer({ label, size: BOOK_ROW.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: FRAGMENT, sampler: { type: 'filtering' } }, { binding: 2, visibility: VERTEX, buffer: { type: 'uniform' } }] });
  const module = device.createShaderModule({ label, code: BOOK_WGSL });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [caveLayout, layout] });
  const program = (name: string, floats: number, formats: readonly GPUVertexFormat[], isPaint: boolean, stepMode: GPUVertexStepMode = 'vertex') => {
    const sizes = formats.map((format) => Number(/x(\d)/.exec(format)?.[1] ?? 1) * 4);
    const attributes = formats.map((format, index) => ({ shaderLocation: index, offset: sizes.slice(0, index).reduce((sum, size) => sum + size, 0), format }));
    return renderPipeline(device, {
      label: `book ${name}`,
      layout: pipelineLayout,
      vertex: { module, entryPoint: `${name}Vertex`, buffers: [{ arrayStride: floats * 4, stepMode, attributes }] },
      fragment: { module, entryPoint: `${name}Fragment`, targets: [{ format: SCENE_FORMAT, ...(isPaint && { blend: PAINTED }) }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: !isPaint, depthCompare: 'greater', ...(isPaint && { depthBias: 4, depthBiasSlopeScale: 1 }) },
    });
  };
  const body = program('book', BOOK_VERTEX_FLOATS, ['float32x3', 'float32x3'], false);
  const text = program('text', PAGE_VERTEX_FLOATS, ['float32x2', 'float32x2'], true);
  const rising = program('rising', RISING_FLOATS, ['float32x4', 'float32x2'], true, 'instance');
  const shadow = program('shadow', WRITING_VERTEX_FLOATS, ['float32x3', 'float32x2'], true);
  const laid = (values: Float32Array<ArrayBuffer>): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: Math.max(16, values.byteLength), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, values);
    return buffer;
  };
  const { vertices, still, leaf } = bookBody();
  const pages = pageText(pagesOf(BOOK_CHAPTERS));
  const pageCount = 2 * Math.max(BOOK.sheets, Math.ceil(pages.runs.length / 2));
  const [bodyVertices, pageVertices, risingRows] = [laid(vertices), laid(pages.vertices), laid(risingSigns())];
  let shelf: { readonly group: GPUBindGroup; readonly shadow: GPUBuffer; readonly corners: number } | undefined;

  return {
    shelve: ({ signs, shadow: cast }) => {
      shelf = { group: device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: signs }, { binding: 1, resource: sampler }, { binding: 2, resource: { buffer: row } }] }), shadow: laid(cast), corners: cast.length / WRITING_VERTEX_FLOATS };
    },
    draw: (pass, values) => {
      if (!shelf) return 0;
      const { at, yaw, open: openAt, nod, sheet: sheetAt, flying: flyingAt, leaves } = BOOK_ROW;
      const [turned, flying, open] = [Math.round(values[sheetAt]!), Math.round(values[flyingAt]!), values[openAt]!];
      device.queue.writeBuffer(row, 0, new Float32Array([values[at]!, values[at + 1]!, values[at + 2]!, values[yaw]!, open, values[nod]!, 0, 0, ...values.subarray(leaves, leaves + 4)]));
      pass.setBindGroup(1, shelf.group);
      pass.setPipeline(body.now);
      pass.setVertexBuffer(0, bodyVertices);
      pass.draw(still);
      if (flying > 0) pass.draw(leaf, flying, still);
      pass.setPipeline(shadow.now);
      pass.setVertexBuffer(0, shelf.shadow);
      pass.draw(shelf.corners);
      pass.setPipeline(text.now);
      pass.setVertexBuffer(0, pageVertices);
      let corners = still + flying * leaf + shelf.corners;
      for (const { page, sheet } of pagesShown(turned, flying, pageCount)) {
        const run = pages.runs[page];
        if (!run || run.count === 0) continue;
        pass.draw(run.count, 1, run.first, sheet);
        corners += run.count;
      }
      if (open > 0.5) {
        pass.setPipeline(rising.now);
        pass.setVertexBuffer(0, risingRows);
        pass.draw(6, BOOK_RISING);
        corners += 6 * BOOK_RISING;
      }
      return corners / 3;
    },
  };
}
