/** @central The stage on which portals are measured: a small square picture that looks straight at a portal, and the way back from the graphics card to numbers. */
import { dot, scale } from '../src/engine/math/vec3.ts';
import type { Portal } from '../src/engine/world/portal.ts';

export const PIXELS = 448;
export const PIXEL_FLOATS = 4;
const VIEW_PER_HEIGHT = 1;

export function facing(portal: Portal): Float32Array<ArrayBuffer> {
  const half = portal.height * VIEW_PER_HEIGHT;
  const [across, over] = [scale(portal.right, 1 / half), scale(portal.up, 1 / half)];
  return new Float32Array([0, 1, 2].flatMap((axis) => [across[axis]!, over[axis]!, 0, 0]).concat([-dot(across, portal.origin), -dot(over, portal.origin), 0.5, 1]));
}

export const wide = (half: number): number => (half & 0x8000 ? -1 : 1) * ((half >> 10) & 31 ? 2 ** (((half >> 10) & 31) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);

export async function pixelsOf(device: GPUDevice, draw: (encoder: GPUCommandEncoder) => void, picture: GPUTexture): Promise<Uint16Array> {
  const bytesPerRow = PIXELS * PIXEL_FLOATS * 2;
  const buffer = device.createBuffer({ size: bytesPerRow * PIXELS, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const encoder = device.createCommandEncoder();
  draw(encoder);
  encoder.copyTextureToBuffer({ texture: picture }, { buffer, bytesPerRow }, [PIXELS, PIXELS]);
  device.queue.submit([encoder.finish()]);
  await buffer.mapAsync(GPUMapMode.READ);
  const pixels = new Uint16Array(buffer.getMappedRange().slice(0));
  buffer.destroy();
  return pixels;
}
