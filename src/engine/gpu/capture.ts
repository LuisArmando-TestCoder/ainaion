export interface Capture {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
}

const ROW_ALIGNMENT = 256;

export function createCaptureTexture(device: GPUDevice, format: GPUTextureFormat, width: number, height: number): GPUTexture {
  return device.createTexture({ size: [width, height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
}

export async function readTexture(device: GPUDevice, texture: GPUTexture): Promise<Capture> {
  const { width, height } = texture;
  const rowBytes = Math.ceil((width * 4) / ROW_ALIGNMENT) * ROW_ALIGNMENT;
  const buffer = device.createBuffer({ size: rowBytes * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const encoder = device.createCommandEncoder();
  encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: rowBytes }, [width, height]);
  device.queue.submit([encoder.finish()]);
  await buffer.mapAsync(GPUMapMode.READ);
  const padded = new Uint8Array(buffer.getMappedRange());
  const rgba = new Uint8ClampedArray(width * height * 4);
  const swap = texture.format.startsWith('bgra');
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const from = row * rowBytes + column * 4;
      const to = (row * width + column) * 4;
      rgba[to] = padded[from + (swap ? 2 : 0)]!;
      rgba[to + 1] = padded[from + 1]!;
      rgba[to + 2] = padded[from + (swap ? 0 : 2)]!;
      rgba[to + 3] = 255;
    }
  }
  buffer.destroy();
  return { width, height, rgba };
}
