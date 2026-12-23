/** @central Textures made from pictures that travel inside the page: a plain one to draw with at once, and the decoded one with its smaller sizes, which arrives later. A sheet that holds several pictures side by side asks for fewer sizes, so its pictures never blur into each other. */
export function plainTexture(device: GPUDevice, format: GPUTextureFormat, colour: readonly number[]): GPUTexture {
  const texture = device.createTexture({ label: 'plain picture', size: [1, 1], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture }, new Uint8Array(colour), { bytesPerRow: 4 }, [1, 1]);
  return texture;
}

export async function decodedTexture(device: GPUDevice, format: GPUTextureFormat, image: Uint8Array, mostSizes = Infinity): Promise<GPUTexture> {
  const blob = new Blob([image as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' });
  const whole = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
  const mipLevelCount = Math.min(mostSizes, Math.floor(Math.log2(Math.max(whole.width, whole.height))) + 1);
  const texture = device.createTexture({ label: 'decoded picture', size: [whole.width, whole.height], format, mipLevelCount, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
  for (let mipLevel = 0; mipLevel < mipLevelCount; mipLevel++) {
    const [width, height] = [Math.max(1, whole.width >> mipLevel), Math.max(1, whole.height >> mipLevel)];
    const source = mipLevel === 0 ? whole : await createImageBitmap(whole, { resizeWidth: width, resizeHeight: height, resizeQuality: 'medium' });
    device.queue.copyExternalImageToTexture({ source }, { texture, mipLevel }, [width, height]);
  }
  return texture;
}
