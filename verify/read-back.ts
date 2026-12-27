/** @central Brings what a graphics card has drawn back to the page: the bytes, how bright they get, and a picture a person can look at. */
const EXPOSURE = 0.2;

export async function readBack(device: GPUDevice, size: number, copy: (encoder: GPUCommandEncoder, into: GPUBuffer) => void): Promise<ArrayBuffer> {
  const into = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const encoder = device.createCommandEncoder();
  copy(encoder, into);
  device.queue.submit([encoder.finish()]);
  await into.mapAsync(GPUMapMode.READ);
  return into.getMappedRange().slice(0);
}

export const wide = (half: number): number => (half >> 10 ? 2 ** ((half >> 10) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);
const shown = (light: number): number => 255 * (1 - Math.exp(-light * EXPOSURE)) ** (1 / 2.2);

export const brightestOf = (halves: Uint16Array): number => halves.reduce((most, half, index) => (index % 4 === 3 ? most : Math.max(most, wide(half))), 0);

export function pictureOf(halves: Uint16Array, bytesPerRow: number, width: number, height: number): string {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d')!;
  const picture = pen.createImageData(width, height);
  for (let at = 0; at < width * height; at++) {
    const from = (Math.floor(at / width) * bytesPerRow) / 2 + (at % width) * 4;
    picture.data.set([shown(wide(halves[from]!)), shown(wide(halves[from + 1]!)), shown(wide(halves[from + 2]!)), 255], at * 4);
  }
  pen.putImageData(picture, 0, 0);
  return canvas.toDataURL('image/png');
}
