/** @central What every flat writing of a clue shares on the graphics card: the picture of signs, the corners of flat-ink.ts and paint that leaves the marks of the picture under it alone. */
import { WRITING_VERTEX_FLOATS } from '../mesh/cave/writing-mesh.ts';

export interface SignsShown {
  readonly picture: GPUTextureView;
  readonly sampler: GPUSampler;
}

export const INK_BLEND: GPUBlendState = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

export const INK_CORNER: GPUVertexBufferLayout = {
  arrayStride: WRITING_VERTEX_FLOATS * 4,
  attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x2' }, { shaderLocation: 2, offset: 20, format: 'float32' }],
};

export function signsLayout(device: GPUDevice): { readonly layout: GPUBindGroupLayout; readonly groupOf: (signs: SignsShown) => GPUBindGroup } {
  const label = 'clue signs';
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } }] });
  return { layout, groupOf: ({ picture, sampler }) => device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: picture }, { binding: 1, resource: sampler }] }) };
}
