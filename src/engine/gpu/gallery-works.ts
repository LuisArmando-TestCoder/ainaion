/** @central The works that hang in the white rooms. There are far more places on the walls than pictures in memory: one small stack of layers follows the being, and the nearest places hold them. A work is painted again when he comes back to it, always the same, because it is only a style and a seed, so the rooms can go on as far as they like and cost the same. A work is painted here, or is a view of the planet put through one of the looks of gallery-view.wgsl.ts, or is read from a picture file as it is. Until its layer is ready a work shows its ground colour. */
import type { WorkSize } from '../mesh/cave/gallery-mesh.ts';
import { linearOf } from '../world/colour.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { GALLERY_VIEW_WGSL, VIEW_LOOKS, type ViewLook } from './shaders/gallery-view.wgsl.ts';
import { GALLERY_SHRINK_WGSL, GALLERY_WORK_WGSL, WORK_PAINT_FLOATS, WORK_PICTURE_SIZE, WORK_STYLES, type WorkStyle } from './shaders/gallery-work.wgsl.ts';

export type WorkInks = readonly [ground: string, ink: string, light: string, accent: string];

export interface PaintedWork extends WorkSize {
  readonly style: WorkStyle;
  readonly seed: number;
  readonly inks: WorkInks;
}

export interface ViewWork extends WorkSize {
  readonly view: string;
  readonly look: ViewLook;
  readonly seed: number;
  readonly inks: WorkInks;
}

export interface PictureWork extends WorkSize {
  readonly picture: string;
}

export type GalleryWork = PaintedWork | ViewWork | PictureWork;

export interface HungWork {
  readonly work: GalleryWork;
  readonly at: readonly [x: number, z: number];
  readonly centre: number;
  readonly scale: number;
}

export interface GalleryWorks {
  readonly pictures: () => GPUTextureView;
  readonly rows: GPUBuffer;
  readonly sampler: GPUSampler;
  readonly hang: (encoder: GPUCommandEncoder, x: number, z: number) => void;
  readonly takeDown: () => void;
}

export const WORK_PICTURE = { width: WORK_PICTURE_SIZE[0], height: WORK_PICTURE_SIZE[1], copies: 6, layers: 48, nearest: 40, paintedAtOnce: 1, looksAgainAfter: 0.5, format: 'rgba8unorm-srgb' } as const;
export const MOST_WORKS = 254;
export const WORK_ROW_FLOATS = 8;

const PAINT_STRIDE = 256;
const PAPER = '#cfcac0';
const NO_LAYER = -1;

export function nearestFirst(places: readonly (readonly [number, number])[], x: number, z: number): number[] {
  return places.map(([atX, atZ], index) => ({ index, metres: Math.hypot(atX - x, atZ - z) })).sort((a, b) => a.metres - b.metres).map(({ index }) => index);
}

const styleOf = (work: GalleryWork): number => ('style' in work ? WORK_STYLES.indexOf(work.style) : VIEW_LOOKS.indexOf('look' in work ? work.look : 'plain'));

export function createGalleryWorks(device: GPUDevice, hung: readonly HungWork[]): GalleryWorks {
  const label = 'gallery works';
  const { width, height, copies, layers, nearest, format, paintedAtOnce } = WORK_PICTURE;
  const program = (name: string, code: string) => {
    const module = shaderOf(device, { label: name, code });
    return renderPipeline(device, { label: name, layout: 'auto', vertex: { module, entryPoint: 'vertexMain' }, fragment: { module, entryPoint: 'fragmentMain', targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
  };
  const [paint, shrink, look] = [program('gallery work', GALLERY_WORK_WGSL), program('gallery work copies', GALLERY_SHRINK_WGSL), program('gallery view', GALLERY_VIEW_WGSL)];
  const sampler = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
  const paints = device.createBuffer({ label, size: hung.length * PAINT_STRIDE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const rows = device.createBuffer({ label: 'gallery work rows', size: MOST_WORKS * WORK_ROW_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const rowData = new Float32Array(MOST_WORKS * WORK_ROW_FLOATS);
  hung.forEach(({ work, scale, centre }, index) => {
    rowData.set([work.width * scale, work.height * scale, NO_LAYER, centre, ...linearOf('inks' in work ? work.inks[0] : PAPER), 0], index * WORK_ROW_FLOATS);
    const row = new Float32Array(WORK_PAINT_FLOATS);
    if ('inks' in work) work.inks.forEach((ink, slot) => row.set(linearOf(ink), slot * 4));
    row.set([styleOf(work), 'seed' in work ? work.seed : 0, work.width / work.height, 0], 16);
    device.queue.writeBuffer(paints, index * PAINT_STRIDE, row);
  });
  device.queue.writeBuffer(rows, 0, rowData);
  const stack = (across: number, down: number, count: number, mipLevelCount: number): GPUTexture =>
    device.createTexture({ label, size: [across, down, count], format, mipLevelCount, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const whole = (texture: GPUTexture): GPUTextureView => texture.createView({ dimension: '2d-array' });
  const blank = whole(stack(1, 1, 1, 1));
  const places = hung.map(({ at }) => at);
  let wall: { readonly texture: GPUTexture; readonly view: GPUTextureView; readonly holders: Int16Array } | undefined;
  let isReading = false;
  let settledAt: readonly [number, number] | undefined;

  const show = (index: number, layer: number): void => {
    rowData[index * WORK_ROW_FLOATS + 2] = layer;
    device.queue.writeBuffer(rows, index * WORK_ROW_FLOATS * 4, rowData, index * WORK_ROW_FLOATS, WORK_ROW_FLOATS);
  };
  const cover = (encoder: GPUCommandEncoder, target: GPUTextureView, pipeline: GPURenderPipeline, entries: readonly GPUBindingResource[]): void => {
    const pass = encoder.beginRenderPass({ label, colorAttachments: [{ view: target, loadOp: 'clear', storeOp: 'store' }] });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, device.createBindGroup({ label, layout: pipeline.getBindGroupLayout(0), entries: entries.map((resource, binding) => ({ binding, resource })) }));
    pass.draw(3);
    pass.end();
  };
  const copyOf = (texture: GPUTexture, layer: number, level: number): GPUTextureView => texture.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: level, mipLevelCount: 1 });
  const shrinkDown = (encoder: GPUCommandEncoder, texture: GPUTexture, layer: number): void => {
    for (let level = 1; level < copies; level++) cover(encoder, copyOf(texture, layer, level), shrink.now, [copyOf(texture, layer, level - 1), sampler]);
  };
  const paintOf = (index: number): GPUBindingResource => ({ buffer: paints, offset: index * PAINT_STRIDE, size: WORK_PAINT_FLOATS * 4 });
  const read = async (index: number, work: ViewWork | PictureWork, layer: number, { texture, holders }: NonNullable<typeof wall>): Promise<void> => {
    const answer = await fetch('view' in work ? work.view : work.picture);
    const picture = await createImageBitmap(await answer.blob());
    if (wall?.texture === texture && holders[layer] === index) {
      const source = stack(picture.width, picture.height, 1, 1);
      device.queue.copyExternalImageToTexture({ source: picture }, { texture: source }, [picture.width, picture.height]);
      const encoder = device.createCommandEncoder({ label });
      cover(encoder, copyOf(texture, layer, 0), look.now, [paintOf(index), source.createView(), sampler]);
      shrinkDown(encoder, texture, layer);
      device.queue.submit([encoder.finish()]);
      source.destroy();
      show(index, layer);
    }
    picture.close();
  };
  const layerFor = (holders: Int16Array, order: readonly number[]): number => {
    const free = holders.indexOf(NO_LAYER);
    if (free >= 0) return free;
    const farthest = order.findLast((index) => holders.includes(index))!;
    const layer = holders.indexOf(farthest);
    show(farthest, NO_LAYER);
    return layer;
  };

  return {
    sampler,
    rows,
    pictures: () => wall?.view ?? blank,
    hang: (encoder, x, z) => {
      if (!wall) {
        const texture = stack(width, height, layers, copies);
        wall = { texture, view: whole(texture), holders: new Int16Array(layers).fill(NO_LAYER) };
      }
      if (settledAt && Math.hypot(settledAt[0] - x, settledAt[1] - z) < WORK_PICTURE.looksAgainAfter) return;
      const { texture, holders } = wall;
      const order = nearestFirst(places, x, z);
      const missing = order.slice(0, nearest).filter((near) => !holders.includes(near));
      settledAt = missing.length === 0 ? [x, z] : undefined;
      for (const index of missing.slice(0, paintedAtOnce)) {
        const { work } = hung[index]!;
        if (!('style' in work) && isReading) return;
        const layer = layerFor(holders, order);
        holders[layer] = index;
        if ('style' in work) {
          cover(encoder, copyOf(texture, layer, 0), paint.now, [paintOf(index)]);
          shrinkDown(encoder, texture, layer);
          show(index, layer);
          continue;
        }
        isReading = true;
        read(index, work, layer, wall)
          .catch(() => undefined)
          .finally(() => (isReading = false));
      }
    },
    takeDown: () => {
      wall?.holders.forEach((index) => index !== NO_LAYER && show(index, NO_LAYER));
      wall?.texture.destroy();
      wall = undefined;
      settledAt = undefined;
    },
  };
}
