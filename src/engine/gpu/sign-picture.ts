/** @central Hands the signs of the cave alphabet, with their smaller copies, to the graphics card. */
import type { SignAtlas } from '../mesh/script/sign-atlas.ts';

export function signPicture(device: GPUDevice, { width, height, copies }: SignAtlas): GPUTextureView {
  const texture = device.createTexture({ label: 'cave signs', size: [width, height], format: 'r8unorm', mipLevelCount: copies.length, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  copies.forEach((texels, mipLevel) => device.queue.writeTexture({ texture, mipLevel }, texels, { bytesPerRow: width >> mipLevel }, [width >> mipLevel, height >> mipLevel]));
  return texture.createView();
}
