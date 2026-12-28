import { DEPTH_FORMAT } from './scene-targets.ts';
import { TREE_SHADE, TREE_SHADE_LENS, TREE_SHADE_LENSES } from './shaders/tree-shade.wgsl.ts';

export interface TreeShadeMap {
  readonly lens: GPUBuffer;
  readonly casting: GPUBuffer;
  readonly texture: GPUTexture;
  readonly view: GPUTextureView;
  readonly sampler: GPUSampler;
}

export function createTreeShadeMap(device: GPUDevice): TreeShadeMap {
  const { pixels, reaches } = TREE_SHADE;
  const texture = device.createTexture({ label: 'tree shade', size: [pixels, pixels, reaches.length], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  return {
    lens: device.createBuffer({ label: 'tree shade lens', size: TREE_SHADE_LENSES.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
    casting: device.createBuffer({ label: 'casting lens', size: TREE_SHADE_LENS.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
    texture,
    view: texture.createView({ dimension: '2d-array' }),
    sampler: device.createSampler({ label: 'tree shade', compare: 'greater-equal', magFilter: 'linear', minFilter: 'linear' }),
  };
}
