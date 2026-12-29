/** @central How the ground lies round every giant, as one picture the vertices read: a row for each tree, a pair of numbers for each step of its lines (ground-lay.ts). The picture of the trees and their shade hold it in the same place. */
import { LAY_FLOATS } from '../world/roots/ground-lay.ts';

export const groundLaysLayout = (device: GPUDevice): GPUBindGroupLayout =>
  device.createBindGroupLayout({ label: 'ground lays', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, texture: { sampleType: 'unfilterable-float' } }] });

export function groundLaysGroup(device: GPUDevice, lays: Float32Array<ArrayBuffer>): GPUBindGroup {
  const [width, height] = [LAY_FLOATS / 2, lays.length / LAY_FLOATS];
  const texture = device.createTexture({ label: 'ground lays', size: [width, height], format: 'rg32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture }, lays, { bytesPerRow: LAY_FLOATS * 4 }, [width, height]);
  return device.createBindGroup({ label: 'ground lays', layout: groundLaysLayout(device), entries: [{ binding: 0, resource: texture.createView() }] });
}
