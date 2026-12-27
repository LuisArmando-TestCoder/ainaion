/** @central What every drawn book reads: the one mesh of its body, the text of all its pages, the picture of signs and the grain of its paper. The floating book and the one in a hand share them, so a page is laid out and sent to the graphics card once. */
import { BOOK_VERTEX_FLOATS, bookBody, PAGE_VERTEX_FLOATS, type PageRun, pageText } from '../mesh/cave/book-mesh.ts';
import { BOOK, pagesOf } from '../world/cave/cave-book.ts';
import { BOOK_CHAPTERS } from '../world/script/book-text.ts';
import type { CloudNoise } from './cloud-noise.ts';

export interface BookShelf {
  readonly layout: GPUBindGroupLayout;
  readonly sampler: GPUSampler;
  readonly body: { readonly vertices: GPUBuffer; readonly still: number; readonly leaf: number };
  readonly pages: { readonly vertices: GPUBuffer; readonly runs: readonly PageRun[]; readonly count: number };
  readonly laid: (values: Float32Array<ArrayBuffer>) => GPUBuffer;
  readonly shelve: (signs: GPUTextureView) => void;
  readonly signs: () => GPUTextureView | undefined;
  readonly groupOf: (row: GPUBuffer) => GPUBindGroup | undefined;
}

export const BOOK_FORMATS = { body: { floats: BOOK_VERTEX_FLOATS, formats: ['float32x3', 'float32x3'] }, text: { floats: PAGE_VERTEX_FLOATS, formats: ['float32x2', 'float32x2'] } } as const;

export function createBookShelf(device: GPUDevice, noise: Pick<CloudNoise, 'shape'>): BookShelf {
  const label = 'magic book';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const sampler = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
  const grain = device.createSampler({ label: 'paper grain', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 1, visibility: FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 2, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 4, visibility: FRAGMENT, sampler: { type: 'filtering' } },
    ],
  });
  const laid = (values: Float32Array<ArrayBuffer>): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: Math.max(16, values.byteLength), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, values);
    return buffer;
  };
  const { vertices, still, leaf } = bookBody();
  const text = pageText(pagesOf(BOOK_CHAPTERS));
  let picture: GPUTextureView | undefined;

  return {
    layout,
    sampler,
    laid,
    body: { vertices: laid(vertices), still, leaf },
    pages: { vertices: laid(text.vertices), runs: text.runs, count: 2 * Math.max(BOOK.sheets, Math.ceil(text.runs.length / 2)) },
    shelve: (signs) => {
      picture = signs;
    },
    signs: () => picture,
    groupOf: (row) => picture && device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: picture }, { binding: 1, resource: sampler }, { binding: 2, resource: { buffer: row } }, { binding: 3, resource: noise.shape.createView() }, { binding: 4, resource: grain }] }),
  };
}
