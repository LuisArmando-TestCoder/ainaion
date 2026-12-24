/** @central The works that hang in the white rooms, held as one stack of pictures. They are painted a few at a time when the being comes near the rooms and let go again when it leaves, so the caves carry no pictures around. A work is either painted here from a style and a seed, or read from a picture file. */
import type { WorkSize } from '../mesh/cave/gallery-mesh.ts';
import { linearOf } from '../world/colour.ts';
import { renderPipeline } from './late-pipeline.ts';
import { GALLERY_SHRINK_WGSL, GALLERY_WORK_WGSL, WORK_PAINT_FLOATS, WORK_PICTURE_SIZE, WORK_STYLES, type WorkStyle } from './shaders/gallery-work.wgsl.ts';

export type WorkInks = readonly [ground: string, ink: string, light: string, accent: string];

export interface PaintedWork extends WorkSize {
  readonly style: WorkStyle;
  readonly seed: number;
  readonly inks: WorkInks;
}

export interface PictureWork extends WorkSize {
  readonly picture: string;
}

export type GalleryWork = PaintedWork | PictureWork;

export interface GalleryWorks {
  readonly pictures: () => GPUTextureView;
  readonly sampler: GPUSampler;
  readonly hang: (encoder: GPUCommandEncoder) => void;
  readonly takeDown: () => void;
  readonly isHung: () => boolean;
}

export const WORK_PICTURE = { width: WORK_PICTURE_SIZE[0], height: WORK_PICTURE_SIZE[1], copies: 6, paintedAtOnce: 2, format: 'rgba8unorm-srgb' } as const;

const PAINT_STRIDE = 256;
const isPicture = (work: GalleryWork): work is PictureWork => 'picture' in work;

export function createGalleryWorks(device: GPUDevice, works: readonly GalleryWork[]): GalleryWorks {
  const label = 'gallery works';
  const { width, height, copies, format, paintedAtOnce } = WORK_PICTURE;
  const program = (name: string, code: string) => {
    const module = device.createShaderModule({ label: name, code });
    return renderPipeline(device, { label: name, layout: 'auto', vertex: { module, entryPoint: 'vertexMain' }, fragment: { module, entryPoint: 'fragmentMain', targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
  };
  const [paint, shrink] = [program('gallery work', GALLERY_WORK_WGSL), program('gallery work copies', GALLERY_SHRINK_WGSL)];
  const sampler = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
  const paints = device.createBuffer({ label, size: works.length * PAINT_STRIDE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  works.forEach((work, index) => {
    if (isPicture(work)) return;
    const row = new Float32Array(WORK_PAINT_FLOATS);
    work.inks.forEach((ink, slot) => row.set(linearOf(ink), slot * 4));
    row.set([WORK_STYLES.indexOf(work.style), work.seed, work.width / work.height, 0], 16);
    device.queue.writeBuffer(paints, index * PAINT_STRIDE, row);
  });
  const stack = (across: number, down: number, layers: number, mipLevelCount: number): GPUTexture =>
    device.createTexture({ label, size: [across, down, layers], format, mipLevelCount, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const whole = (texture: GPUTexture): GPUTextureView => texture.createView({ dimension: '2d-array' });
  const blank = whole(stack(1, 1, 1, 1));
  let hung: { readonly texture: GPUTexture; readonly view: GPUTextureView; next: number } | undefined;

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
  const read = async (source: string, texture: GPUTexture, layer: number): Promise<void> => {
    const answer = await fetch(source);
    const picture = await createImageBitmap(await answer.blob(), { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
    if (hung?.texture === texture) {
      device.queue.copyExternalImageToTexture({ source: picture }, { texture, origin: [0, 0, layer] }, [width, height]);
      const encoder = device.createCommandEncoder({ label });
      shrinkDown(encoder, texture, layer);
      device.queue.submit([encoder.finish()]);
    }
    picture.close();
  };

  return {
    sampler,
    pictures: () => hung?.view ?? blank,
    isHung: () => hung !== undefined && hung.next >= works.length,
    hang: (encoder) => {
      if (!hung) {
        const texture = stack(width, height, works.length, copies);
        hung = { texture, view: whole(texture), next: 0 };
      }
      const { texture } = hung;
      for (let done = 0; done < paintedAtOnce && hung.next < works.length; done++, hung.next++) {
        const work = works[hung.next]!;
        if (isPicture(work)) {
          read(work.picture, texture, hung.next).catch(() => undefined);
          continue;
        }
        cover(encoder, copyOf(texture, hung.next, 0), paint.now, [{ buffer: paints, offset: hung.next * PAINT_STRIDE, size: WORK_PAINT_FLOATS * 4 }]);
        shrinkDown(encoder, texture, hung.next);
      }
    },
    takeDown: () => {
      hung?.texture.destroy();
      hung = undefined;
    },
  };
}
