/** @central Draws everything in the caves that is written: the painted walls of the pink hall and the floating book at the end of the white rooms. Both read the one picture of signs, and neither costs anything where it cannot be seen. SCRIPT_SEEN says from how far each is drawn. */
import type { CaveLoad } from '../mesh/cave/cave-load.ts';
import { WRITING_VERTEX_FLOATS } from '../mesh/cave/writing-mesh.ts';
import { BOOK } from '../world/cave/book-measures.ts';
import { PAINTED } from './book-drawer.ts';
import type { BookShelf } from './book-shelf.ts';
import { createFloatingBookDrawer } from './floating-book-drawer.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { CAVE_WRITING_WGSL } from './shaders/cave-writing.wgsl.ts';
import { signPicture } from './sign-picture.ts';

export const SCRIPT_SEEN = { writing: 60, book: 45 } as const;

type Spot = readonly [number, number, number];
export type IsShown = (centre: Spot, radius: number, within: number) => boolean;

export interface ScriptDrawer {
  readonly open: (load: Pick<CaveLoad, 'signs' | 'writing' | 'bookShadow'>) => void;
  readonly draw: (pass: GPURenderPassEncoder, book: Float32Array | undefined, isShown: IsShown) => number;
}

interface Written {
  readonly vertices: GPUBuffer;
  readonly runs: CaveLoad['writing']['runs'];
  readonly signs: GPUBindGroup;
}

export function createScriptDrawer(device: GPUDevice, caveLayout: GPUBindGroupLayout, shelf: BookShelf): ScriptDrawer {
  const label = 'cave writing';
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } }] });
  const module = shaderOf(device, { label, code: CAVE_WRITING_WGSL });
  const paint = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [caveLayout, layout] }),
    vertex: { module, entryPoint: 'writingVertex', buffers: [{ arrayStride: WRITING_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x2' }, { shaderLocation: 2, offset: 20, format: 'float32' }] }] },
    fragment: { module, entryPoint: 'writingFragment', targets: [{ format: SCENE_FORMAT, blend: PAINTED }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater', depthBias: 4, depthBiasSlopeScale: 1 },
  });
  const floating = createFloatingBookDrawer(device, shelf, caveLayout);
  let written: Written | undefined;

  const drawWriting = (pass: GPURenderPassEncoder, isShown: IsShown): number => {
    const runs = written?.runs.filter(({ centre, radius }) => isShown(centre, radius, SCRIPT_SEEN.writing)) ?? [];
    if (!written || runs.length === 0) return 0;
    pass.setPipeline(paint.now);
    pass.setBindGroup(1, written.signs);
    pass.setVertexBuffer(0, written.vertices);
    for (const { first, count } of runs) pass.draw(count, 1, first);
    return runs.reduce((sum, { count }) => sum + count / 3, 0);
  };

  return {
    open: ({ signs, writing: { vertices, runs }, bookShadow }) => {
      const picture = signPicture(device, signs);
      const buffer = device.createBuffer({ label, size: vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(buffer, 0, vertices);
      written = { vertices: buffer, runs, signs: device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: picture }, { binding: 1, resource: shelf.sampler }] }) };
      shelf.shelve(picture);
      floating.cast(bookShadow);
    },
    draw: (pass, book, isShown) => {
      const isBookShown = book !== undefined && isShown([book[0]!, book[1]!, book[2]!], BOOK.clear, SCRIPT_SEEN.book);
      return drawWriting(pass, isShown) + (isBookShown ? floating.draw(pass, book) : 0);
    },
  };
}
